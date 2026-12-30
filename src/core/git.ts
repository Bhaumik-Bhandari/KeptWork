import { execFile } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { MinimumVersions } from './types.js';

export type GitOptions = {
  cwd: string;
  sandbox?: boolean;
  timeoutMs?: number;
  env?: Record<string, string | undefined>;
  input?: string | Buffer;
  maxBuffer?: number;
  allowFailure?: boolean;
};

export type GitResult = {
  stdout: string;
  stderr: string;
  exitCode: number;
};

export type GitBufferResult = {
  stdout: Buffer;
  stderr: string;
  exitCode: number;
};

export class GitError extends Error {
  readonly exitCode: number;
  readonly stderr: string;
  readonly args: readonly string[];

  constructor(message: string, exitCode: number, stderr: string, args: readonly string[]) {
    super(message);
    this.name = 'GitError';
    this.exitCode = exitCode;
    this.stderr = stderr;
    this.args = args;
  }
}

const DEFAULT_TIMEOUT_MS = 15_000;
const DEFAULT_MAX_BUFFER = 32 * 1024 * 1024;

let sharedTempDir: string | null = null;
let sharedEmptyHooksDir: string | null = null;
let sharedEmptyConfigFile: string | null = null;
let exitHookRegistered = false;

function ensureSharedTempResources(): { hooksDir: string; emptyConfig: string } {
  if (!sharedTempDir || !fs.existsSync(sharedTempDir)) {
    sharedTempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'keptwork-git-safe-'));
    try {
      fs.chmodSync(sharedTempDir, 0o700);
    } catch {
      // Windows ACLs handle user temp dirs differently.
    }
    sharedEmptyHooksDir = path.join(sharedTempDir, 'empty-hooks');
    fs.mkdirSync(sharedEmptyHooksDir, { recursive: true, mode: 0o700 });
    sharedEmptyConfigFile = path.join(sharedTempDir, 'empty-gitconfig');
    fs.writeFileSync(sharedEmptyConfigFile, '', { mode: 0o600 });
  }
  if (!sharedEmptyHooksDir || !sharedEmptyConfigFile) {
    throw new Error('Failed to initialize isolated Git config resources.');
  }
  if (!exitHookRegistered) {
    exitHookRegistered = true;
    process.once('exit', () => {
      cleanupGitTempResources();
    });
  }
  return { hooksDir: sharedEmptyHooksDir, emptyConfig: sharedEmptyConfigFile };
}

export function getEmptyHooksDir(): string {
  return ensureSharedTempResources().hooksDir;
}

export function getEmptyConfigFile(): string {
  return ensureSharedTempResources().emptyConfig;
}

export function cleanupGitTempResources(): void {
  if (sharedTempDir && fs.existsSync(sharedTempDir)) {
    try {
      fs.rmSync(sharedTempDir, { recursive: true, force: true });
    } catch {
      // Best-effort cleanup on exit.
    }
  }
  sharedTempDir = null;
  sharedEmptyHooksDir = null;
  sharedEmptyConfigFile = null;
}

/**
 * Strips all inherited GIT_* environment variables and adds sandbox isolation
 * flags when requested (spec section 6.1).
 */
export function buildSafeGitEnv(
  sandbox: boolean,
  extraEnv?: Record<string, string | undefined>,
  baseEnv: NodeJS.ProcessEnv = process.env,
): NodeJS.ProcessEnv {
  const clean: NodeJS.ProcessEnv = {};
  for (const [key, value] of Object.entries(baseEnv)) {
    if (key.toUpperCase().startsWith('GIT_')) {
      continue;
    }
    clean[key] = value;
  }
  // Prevent interactive credential or editor prompts from hanging CLI commands.
  clean.GIT_TERMINAL_PROMPT = '0';
  clean.LC_ALL = 'C';
  if (sandbox) {
    clean.GIT_CONFIG_NOSYSTEM = '1';
    clean.GIT_CONFIG_GLOBAL = getEmptyConfigFile();
  }
  if (extraEnv) {
    for (const [key, value] of Object.entries(extraEnv)) {
      if (value === undefined) {
        delete clean[key];
      } else {
        clean[key] = value;
      }
    }
  }
  return clean;
}

/**
 * Prepends mandatory safety flags before every Git subcommand (spec section 6.1).
 */
export function buildSafeGitArgs(args: readonly string[], hooksDir: string = getEmptyHooksDir()): string[] {
  return [
    '--no-optional-locks',
    '-c',
    `core.hooksPath=${hooksDir}`,
    '-c',
    'core.fsmonitor=false',
    '-c',
    'merge.autostash=false',
    ...args,
  ];
}

function executeGitRaw(
  args: readonly string[],
  options: GitOptions,
): Promise<GitBufferResult> {
  const fullArgs = buildSafeGitArgs(args);
  const env = buildSafeGitEnv(Boolean(options.sandbox), options.env);
  const timeout = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const maxBuffer = options.maxBuffer ?? DEFAULT_MAX_BUFFER;

  return new Promise((resolve, reject) => {
    const child = execFile(
      'git',
      fullArgs,
      {
        cwd: options.cwd,
        env,
        timeout,
        maxBuffer,
        shell: false,
        windowsHide: true,
        encoding: 'buffer',
      },
      (error, stdout, stderr) => {
        const outBuf = Buffer.isBuffer(stdout) ? stdout : Buffer.from(stdout ?? '');
        const errText = Buffer.isBuffer(stderr) ? stderr.toString('utf8') : String(stderr ?? '');

        if (!error) {
          resolve({ stdout: outBuf, stderr: errText, exitCode: 0 });
          return;
        }

        const errWithCode = error as NodeJS.ErrnoException & {
          code?: number | string;
          killed?: boolean;
        };
        if (errWithCode.killed) {
          reject(
            new GitError(
              `Git command timed out after ${timeout}ms: git ${args[0] ?? ''}`,
              124,
              errText,
              args,
            ),
          );
          return;
        }

        const exitCode = typeof errWithCode.code === 'number' ? errWithCode.code : 1;
        if (options.allowFailure) {
          resolve({ stdout: outBuf, stderr: errText, exitCode });
          return;
        }
        const detail = errText.trim() || error.message;
        reject(new GitError(`Git command failed (${exitCode}): ${detail}`, exitCode, errText, args));
      },
    );

    if (options.input !== undefined && child.stdin) {
      child.stdin.write(options.input);
      child.stdin.end();
    }
  });
}

export async function runGit(args: readonly string[], options: GitOptions): Promise<GitResult> {
  const result = await executeGitRaw(args, options);
  return {
    stdout: result.stdout.toString('utf8'),
    stderr: result.stderr,
    exitCode: result.exitCode,
  };
}

export async function runGitBuffer(
  args: readonly string[],
  options: GitOptions,
): Promise<GitBufferResult> {
  return executeGitRaw(args, options);
}

export function parseMajorMinor(raw: string): [number, number] | null {
  const match = raw.match(/(\d+)\.(\d+)/);
  if (!match) {
    return null;
  }
  return [Number(match[1]), Number(match[2])];
}

export async function gitVersion(cwd: string = os.tmpdir()): Promise<string> {
  const res = await runGit(['--version'], { cwd, sandbox: true, timeoutMs: 5000 });
  return res.stdout.trim();
}

export async function checkMinimumVersions(cwd: string = os.tmpdir()): Promise<MinimumVersions> {
  const reasons: string[] = [];
  const nodeVersion = process.versions.node;
  const nodeParsed = parseMajorMinor(nodeVersion);
  if (!nodeParsed || nodeParsed[0] < 22) {
    reasons.push(`Node.js 22 or newer is required (found ${nodeVersion}).`);
  }

  let gitVer = 'not found';
  try {
    gitVer = await gitVersion(cwd);
    const gitParsed = parseMajorMinor(gitVer);
    if (!gitParsed || gitParsed[0] < 2 || (gitParsed[0] === 2 && gitParsed[1] < 32)) {
      reasons.push(`Git 2.32 or newer is required (found ${gitVer}).`);
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    reasons.push(`System Git could not be executed: ${message}`);
  }

  return {
    ok: reasons.length === 0,
    nodeVersion,
    gitVersion: gitVer,
    reasons,
  };
}

export async function isValidBranchName(name: string, cwd: string): Promise<boolean> {
  if (!name || name.trim() !== name || name === '@' || name.startsWith('-')) {
    return false;
  }
  const res = await runGit(['check-ref-format', '--branch', name], {
    cwd,
    sandbox: true,
    allowFailure: true,
  });
  return res.exitCode === 0;
}
