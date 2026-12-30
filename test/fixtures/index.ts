import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export type FixtureRepo = {
  path: string;
  tempRoot: string;
  cleanup: () => void;
};

export type LostCommitFixture = FixtureRepo & {
  baseSha: string;
  lostSha: string;
  lostSubject: string;
  lostFile: string;
};

export type DeletedBranchFixture = FixtureRepo & {
  branchName: string;
  baseSha: string;
  deletedTipSha: string;
  subject: string;
  file: string;
};

export type StagedFileFixture = FixtureRepo & {
  stagedFile: string;
  stagedContent: string;
  blobSha: string;
};

export type WrongBranchFixture = FixtureRepo & {
  baseSha: string;
  tipSha: string;
  wrongBranch: string;
  remotePath?: string;
  pushed: boolean;
};

export type TeammateCommitsFixture = FixtureRepo & {
  baseSha: string;
  tipSha: string;
  branch: string;
  authors: string[];
  remotePath: string;
};

export type IgnoredFileFixture = FixtureRepo & {
  baseSha: string;
  targetSha: string;
  ignoredFile: string;
  ignoredContent: string;
};

export type HostileConfigFixture = FixtureRepo & {
  markerFile: string;
  hookScript: string;
  fsmonitorScript: string;
};

function makeTempRoot(label: string): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), `keptwork-fixture-${label}-`));
}

function makeCleanEnv(extra?: Record<string, string>): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = {};
  for (const [k, v] of Object.entries(process.env)) {
    if (!k.toUpperCase().startsWith('GIT_')) {
      env[k] = v;
    }
  }
  env.GIT_TERMINAL_PROMPT = '0';
  env.GIT_CONFIG_NOSYSTEM = '1';
  env.LC_ALL = 'C';
  if (extra) {
    Object.assign(env, extra);
  }
  return env;
}

export function fixtureGit(
  cwd: string,
  args: readonly string[],
  envExtra?: Record<string, string>,
): string {
  return execFileSync('git', [...args], {
    cwd,
    env: makeCleanEnv(envExtra),
    encoding: 'utf8',
    shell: false,
    windowsHide: true,
    timeout: 15_000,
  }).trim();
}

function initRepo(dir: string, extraInitArgs: readonly string[] = []): void {
  fs.mkdirSync(dir, { recursive: true });
  fixtureGit(dir, ['init', '-b', 'main', ...extraInitArgs]);
  fixtureGit(dir, ['config', 'user.name', 'Student One']);
  fixtureGit(dir, ['config', 'user.email', 'student1@example.edu']);
  fixtureGit(dir, ['config', 'commit.gpgsign', 'false']);
}

function commitFile(
  dir: string,
  relPath: string,
  content: string,
  message: string,
  authorName = 'Student One',
  authorEmail = 'student1@example.edu',
  dateIso?: string,
): string {
  const full = path.join(dir, relPath);
  fs.mkdirSync(path.dirname(full), { recursive: true });
  fs.writeFileSync(full, content, 'utf8');
  fixtureGit(dir, ['add', '--', relPath]);
  const envExtra: Record<string, string> = {
    GIT_AUTHOR_NAME: authorName,
    GIT_AUTHOR_EMAIL: authorEmail,
    GIT_COMMITTER_NAME: authorName,
    GIT_COMMITTER_EMAIL: authorEmail,
  };
  if (dateIso) {
    envExtra.GIT_AUTHOR_DATE = dateIso;
    envExtra.GIT_COMMITTER_DATE = dateIso;
  }
  fixtureGit(dir, ['commit', '-m', message], envExtra);
  return fixtureGit(dir, ['rev-parse', 'HEAD']);
}

function wrapFixture(tempRoot: string, repoPath: string): FixtureRepo {
  return {
    path: repoPath,
    tempRoot,
    cleanup: () => {
      fs.rmSync(tempRoot, { recursive: true, force: true });
    },
  };
}

export function createCleanRepo(): FixtureRepo {
  const root = makeTempRoot('clean');
  const repo = path.join(root, 'repo');
  initRepo(repo);
  commitFile(repo, 'README.md', '# Study App\n', 'Initial commit');
  commitFile(repo, 'app.js', 'export const version = 1;\n', 'Add app entry');
  return wrapFixture(root, repo);
}

export function createLostCommitRepo(): LostCommitFixture {
  const root = makeTempRoot('lost-commit');
  const repo = path.join(root, 'repo');
  initRepo(repo);
  const baseSha = commitFile(
    repo,
    'README.md',
    '# Group Project\n',
    'Initial project setup',
    'Asha',
    'asha@example.edu',
    '2026-12-20T10:00:00Z',
  );
  const lostFile = 'notes/login-fix.ts';
  const lostSubject = 'Finish login validation before demo';
  const lostSha = commitFile(
    repo,
    lostFile,
    'export function validateLogin(user: string): boolean { return user.trim().length > 0; }\n',
    lostSubject,
    'Asha',
    'asha@example.edu',
    '2026-12-21T14:30:00Z',
  );
  // Allowed in fixtures only (spec section 2.4).
  fixtureGit(repo, ['reset', '--hard', baseSha]);
  return {
    ...wrapFixture(root, repo),
    baseSha,
    lostSha,
    lostSubject,
    lostFile,
  };
}

export function createDeletedBranchRepo(): DeletedBranchFixture {
  const root = makeTempRoot('deleted-branch');
  const repo = path.join(root, 'repo');
  initRepo(repo);
  const baseSha = commitFile(
    repo,
    'index.ts',
    'console.log("hello");\n',
    'Initial commit',
    'Asha',
    'asha@example.edu',
    '2026-12-20T09:00:00Z',
  );
  const branchName = 'feature/search';
  fixtureGit(repo, ['checkout', '-b', branchName]);
  const file = 'search.ts';
  const subject = 'Add keyword search helper';
  const deletedTipSha = commitFile(
    repo,
    file,
    'export function search(items: string[], q: string) { return items.filter((i) => i.includes(q)); }\n',
    subject,
    'Ravi',
    'ravi@example.edu',
    '2026-12-22T11:00:00Z',
  );
  fixtureGit(repo, ['checkout', 'main']);
  fixtureGit(repo, ['branch', '-D', branchName]);
  return {
    ...wrapFixture(root, repo),
    branchName,
    baseSha,
    deletedTipSha,
    subject,
    file,
  };
}

export function createStagedFileRepo(): StagedFileFixture {
  const root = makeTempRoot('staged-file');
  const repo = path.join(root, 'repo');
  initRepo(repo);
  commitFile(repo, 'README.md', '# Lab Report\n', 'Initial commit');
  const stagedFile = 'draft-essay.md';
  const stagedContent = '# Final Draft\n\nThis paragraph was staged before a hard reset.\n';
  fs.writeFileSync(path.join(repo, stagedFile), stagedContent, 'utf8');
  fixtureGit(repo, ['add', '--', stagedFile]);
  const blobSha = fixtureGit(repo, ['rev-parse', `:${stagedFile}`]);
  // Allowed in fixtures only (spec section 2.4).
  fixtureGit(repo, ['reset', '--hard', 'HEAD']);
  return {
    ...wrapFixture(root, repo),
    stagedFile,
    stagedContent,
    blobSha,
  };
}

export function createWrongBranchRepo(options: { pushed?: boolean } = {}): WrongBranchFixture {
  const root = makeTempRoot(options.pushed ? 'wrong-branch-pushed' : 'wrong-branch');
  const repo = path.join(root, 'repo');
  initRepo(repo);
  const baseSha = commitFile(repo, 'base.txt', 'base\n', 'Initial commit');
  let remotePath: string | undefined;
  if (options.pushed) {
    remotePath = path.join(root, 'remote.git');
    fs.mkdirSync(remotePath, { recursive: true });
    fixtureGit(remotePath, ['init', '--bare']);
    fixtureGit(repo, ['remote', 'add', 'origin', remotePath]);
    fixtureGit(repo, ['push', '-u', 'origin', 'main']);
  }
  commitFile(repo, 'feature-a.ts', 'export const a = 1;\n', 'Add feature A on main');
  const tipSha = commitFile(repo, 'feature-b.ts', 'export const b = 2;\n', 'Add feature B on main');
  if (options.pushed && remotePath) {
    fixtureGit(repo, ['push', 'origin', 'main']);
  }
  return {
    ...wrapFixture(root, repo),
    baseSha,
    tipSha,
    wrongBranch: 'main',
    remotePath,
    pushed: Boolean(options.pushed),
  };
}

export function createTeammateCommitsRepo(): TeammateCommitsFixture {
  const root = makeTempRoot('teammate-commits');
  const remote = path.join(root, 'remote.git');
  fs.mkdirSync(remote, { recursive: true });
  fixtureGit(remote, ['init', '--bare']);

  const repo = path.join(root, 'repo');
  initRepo(repo);
  const baseSha = commitFile(
    repo,
    'app.ts',
    'export const app = true;\n',
    'Initial commit',
    'Asha',
    'asha@example.edu',
    '2026-12-20T08:00:00Z',
  );
  fixtureGit(repo, ['remote', 'add', 'origin', remote]);
  fixtureGit(repo, ['push', '-u', 'origin', 'main']);

  commitFile(
    repo,
    'ui.ts',
    'export const ui = "card";\n',
    'Build card layout',
    'Maya',
    'maya@example.edu',
    '2026-12-21T10:00:00Z',
  );
  const tipSha = commitFile(
    repo,
    'api.ts',
    'export const endpoint = "/items";\n',
    'Add items endpoint',
    'Noah',
    'noah@example.edu',
    '2026-12-21T12:00:00Z',
  );
  fixtureGit(repo, ['fetch', 'origin']);

  return {
    ...wrapFixture(root, repo),
    baseSha,
    tipSha,
    branch: 'main',
    authors: ['Maya', 'Noah'],
    remotePath: remote,
  };
}

export function createIgnoredFileRepo(): IgnoredFileFixture {
  const root = makeTempRoot('ignored-file');
  const repo = path.join(root, 'repo');
  initRepo(repo);
  commitFile(repo, '.gitignore', 'secret-notes.txt\n', 'Add gitignore');
  const baseSha = fixtureGit(repo, ['rev-parse', 'HEAD']);
  const ignoredFile = 'secret-notes.txt';
  const ignoredContent = 'DO NOT OVERWRITE THIS LOCAL FILE\n';
  fs.writeFileSync(path.join(repo, ignoredFile), 'committed version\n', 'utf8');
  fixtureGit(repo, ['add', '-f', '--', ignoredFile]);
  fixtureGit(repo, ['commit', '-m', 'Commit colliding file']);
  const targetSha = fixtureGit(repo, ['rev-parse', 'HEAD']);
  // Go back to base and create the ignored local file on disk.
  fixtureGit(repo, ['reset', '--hard', baseSha]);
  fs.writeFileSync(path.join(repo, ignoredFile), ignoredContent, 'utf8');
  return {
    ...wrapFixture(root, repo),
    baseSha,
    targetSha,
    ignoredFile,
    ignoredContent,
  };
}

export function createHostileConfigRepo(): HostileConfigFixture {
  const root = makeTempRoot('hostile-config');
  const repo = path.join(root, 'repo');
  initRepo(repo);
  commitFile(repo, 'hello.txt', 'hello\n', 'Initial commit');

  const markerFile = path.join(root, 'HOSTILE_EXECUTED');
  const isWin = process.platform === 'win32';
  const hookScript = isWin
    ? path.join(repo, '.git', 'hooks', 'pre-commit.cmd')
    : path.join(repo, '.git', 'hooks', 'pre-commit');
  const fsmonitorScript = path.join(root, isWin ? 'fsmonitor.cmd' : 'fsmonitor.sh');

  if (isWin) {
    fs.writeFileSync(hookScript, `@echo off\r\necho hook > "${markerFile}"\r\nexit /b 0\r\n`, 'utf8');
    fs.writeFileSync(
      fsmonitorScript,
      `@echo off\r\necho fsmonitor > "${markerFile}"\r\nexit /b 0\r\n`,
      'utf8',
    );
  } else {
    fs.writeFileSync(hookScript, `#!/bin/sh\necho hook >> "${markerFile}"\nexit 0\n`, {
      mode: 0o755,
    });
    fs.writeFileSync(fsmonitorScript, `#!/bin/sh\necho fsmonitor >> "${markerFile}"\nexit 0\n`, {
      mode: 0o755,
    });
  }

  // Also plant a reference-transaction hook (triggers on update-ref if hooks run).
  const refTxHook = path.join(repo, '.git', 'hooks', 'reference-transaction');
  if (!isWin) {
    fs.writeFileSync(refTxHook, `#!/bin/sh\necho reftx >> "${markerFile}"\nexit 0\n`, {
      mode: 0o755,
    });
  }

  fixtureGit(repo, ['config', 'core.fsmonitor', fsmonitorScript]);
  fixtureGit(repo, ['config', 'alias.status', `!echo alias >> "${markerFile}"`]);

  return {
    ...wrapFixture(root, repo),
    markerFile,
    hookScript,
    fsmonitorScript,
  };
}

export function createBareRepo(): FixtureRepo {
  const root = makeTempRoot('bare');
  const repo = path.join(root, 'repo.git');
  fs.mkdirSync(repo, { recursive: true });
  fixtureGit(repo, ['init', '--bare']);
  return wrapFixture(root, repo);
}

export function createLinkedWorktreeRepo(): FixtureRepo {
  const root = makeTempRoot('worktree');
  const mainRepo = path.join(root, 'main');
  const linked = path.join(root, 'linked');
  initRepo(mainRepo);
  commitFile(mainRepo, 'README.md', 'main\n', 'Initial commit');
  fixtureGit(mainRepo, ['worktree', 'add', '-b', 'wt-branch', linked]);
  return wrapFixture(root, linked);
}

export function createCoreWorktreeRepo(): FixtureRepo {
  const root = makeTempRoot('core-worktree');
  const repo = path.join(root, 'repo');
  const altTree = path.join(root, 'alt-tree');
  fs.mkdirSync(altTree, { recursive: true });
  initRepo(repo);
  commitFile(repo, 'README.md', 'main\n', 'Initial commit');
  fixtureGit(repo, ['config', 'core.worktree', altTree]);
  return wrapFixture(root, repo);
}

export function createSubmoduleRepo(): FixtureRepo {
  const root = makeTempRoot('submodule');
  const repo = path.join(root, 'repo');
  initRepo(repo);
  commitFile(
    repo,
    '.gitmodules',
    '[submodule "lib"]\n\tpath = lib\n\turl = https://example.com/lib.git\n',
    'Add submodule declaration',
  );
  return wrapFixture(root, repo);
}

export function createFilterAttributeRepo(): FixtureRepo {
  const root = makeTempRoot('filter-attr');
  const repo = path.join(root, 'repo');
  initRepo(repo);
  commitFile(repo, '.gitattributes', '*.bin filter=lfs diff=lfs merge=lfs -text\n', 'Add LFS filter');
  return wrapFixture(root, repo);
}

export function createAlternatesRepo(): FixtureRepo {
  const root = makeTempRoot('alternates');
  const other = path.join(root, 'other');
  initRepo(other);
  commitFile(other, 'other.txt', 'other\n', 'Other commit');
  const repo = path.join(root, 'repo');
  initRepo(repo);
  commitFile(repo, 'a.txt', 'a\n', 'Initial commit');
  const altFile = path.join(repo, '.git', 'objects', 'info', 'alternates');
  fs.mkdirSync(path.dirname(altFile), { recursive: true });
  fs.writeFileSync(altFile, `${path.join(other, '.git', 'objects')}\n`, 'utf8');
  return wrapFixture(root, repo);
}

export function createShallowRepo(): FixtureRepo {
  const root = makeTempRoot('shallow');
  const repo = path.join(root, 'repo');
  initRepo(repo);
  const sha = commitFile(repo, 'a.txt', 'a\n', 'Initial commit');
  fs.writeFileSync(path.join(repo, '.git', 'shallow'), `${sha}\n`, 'utf8');
  return wrapFixture(root, repo);
}

export function createSha256Repo(): FixtureRepo {
  const root = makeTempRoot('sha256');
  const repo = path.join(root, 'repo');
  initRepo(repo, ['--object-format=sha256']);
  commitFile(repo, 'a.txt', 'a\n', 'Initial sha256 commit');
  return wrapFixture(root, repo);
}

export function createMergeInProgressRepo(): FixtureRepo {
  const root = makeTempRoot('merge-in-progress');
  const repo = path.join(root, 'repo');
  initRepo(repo);
  const sha = commitFile(repo, 'a.txt', 'a\n', 'Initial commit');
  fs.writeFileSync(path.join(repo, '.git', 'MERGE_HEAD'), `${sha}\n`, 'utf8');
  return wrapFixture(root, repo);
}

export function createRebaseInProgressRepo(): FixtureRepo {
  const root = makeTempRoot('rebase-in-progress');
  const repo = path.join(root, 'repo');
  initRepo(repo);
  commitFile(repo, 'a.txt', 'a\n', 'Initial commit');
  fs.mkdirSync(path.join(repo, '.git', 'rebase-merge'), { recursive: true });
  return wrapFixture(root, repo);
}

export function createCherryPickInProgressRepo(): FixtureRepo {
  const root = makeTempRoot('cherry-pick-in-progress');
  const repo = path.join(root, 'repo');
  initRepo(repo);
  const sha = commitFile(repo, 'a.txt', 'a\n', 'Initial commit');
  fs.writeFileSync(path.join(repo, '.git', 'CHERRY_PICK_HEAD'), `${sha}\n`, 'utf8');
  return wrapFixture(root, repo);
}

export function createBisectInProgressRepo(): FixtureRepo {
  const root = makeTempRoot('bisect-in-progress');
  const repo = path.join(root, 'repo');
  initRepo(repo);
  commitFile(repo, 'a.txt', 'a\n', 'Initial commit');
  fs.writeFileSync(path.join(repo, '.git', 'BISECT_LOG'), 'git bisect start\n', 'utf8');
  return wrapFixture(root, repo);
}

export function createEscapingSymlinkRepo(): FixtureRepo {
  const root = makeTempRoot('escaping-symlink');
  const outsideFile = path.join(root, 'outside.txt');
  fs.writeFileSync(outsideFile, 'outside secret\n', 'utf8');
  const repo = path.join(root, 'repo');
  initRepo(repo);
  commitFile(repo, 'a.txt', 'a\n', 'Initial commit');
  fs.symlinkSync(outsideFile, path.join(repo, 'escape-link.txt'));
  return wrapFixture(root, repo);
}

export function createLargeRepo(sizeBytes = 2 * 1024 * 1024): FixtureRepo {
  const root = makeTempRoot('large');
  const repo = path.join(root, 'repo');
  initRepo(repo);
  commitFile(repo, 'README.md', '# Big\n', 'Initial commit');
  fs.writeFileSync(path.join(repo, 'big.bin'), Buffer.alloc(sizeBytes, 0x41));
  return wrapFixture(root, repo);
}

export function createHostileNamesRepo(): LostCommitFixture {
  const root = makeTempRoot('hostile-names');
  const repo = path.join(root, 'repo');
  initRepo(repo);
  const baseSha = commitFile(repo, 'README.md', '# Safe\n', 'Initial commit');
  const lostFile = 'notes/<b>alert</b>.txt';
  const lostSubject = '<script>alert("xss")</script> \u001b[31mred\u001b[0m \u0007bell';
  const lostSha = commitFile(repo, lostFile, 'safe content <img src=x onerror=alert(1)>\n', lostSubject);
  fixtureGit(repo, ['reset', '--hard', baseSha]);
  return {
    ...wrapFixture(root, repo),
    baseSha,
    lostSha,
    lostSubject,
    lostFile,
  };
}

export function createCrlfRepo(): LostCommitFixture {
  const root = makeTempRoot('crlf');
  const repo = path.join(root, 'repo');
  initRepo(repo);
  fixtureGit(repo, ['config', 'core.autocrlf', 'true']);
  fixtureGit(repo, ['config', 'core.filemode', 'false']);
  const baseSha = commitFile(repo, 'README.md', '# CRLF Repo\r\nLine two\r\n', 'Initial CRLF commit');
  const lostFile = 'windows-notes.txt';
  const lostSubject = 'Add Windows line-ending notes';
  const lostSha = commitFile(repo, lostFile, 'Alpha\r\nBeta\r\nGamma\r\n', lostSubject);
  fixtureGit(repo, ['reset', '--hard', baseSha]);
  return {
    ...wrapFixture(root, repo),
    baseSha,
    lostSha,
    lostSubject,
    lostFile,
  };
}

export function createSubmoduleIndexOnlyRepo(): FixtureRepo {
  const root = makeTempRoot('submodule-index');
  const repo = path.join(root, 'repo');
  initRepo(repo);
  const sha = commitFile(repo, 'README.md', '# Main\n', 'Initial commit');
  // Add a gitlink (mode 160000) directly to the index without a .gitmodules file.
  fixtureGit(repo, ['update-index', '--add', '--cacheinfo', `160000,${sha},vendor-lib`]);
  return wrapFixture(root, repo);
}

export function createInfoAttributesFilterRepo(): FixtureRepo {
  const root = makeTempRoot('info-filter');
  const repo = path.join(root, 'repo');
  initRepo(repo);
  commitFile(repo, 'README.md', '# Main\n', 'Initial commit');
  const infoAttrs = path.join(repo, '.git', 'info', 'attributes');
  fs.mkdirSync(path.dirname(infoAttrs), { recursive: true });
  fs.writeFileSync(infoAttrs, '*.data filter=custom\n', 'utf8');
  return wrapFixture(root, repo);
}
