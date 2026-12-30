import { randomBytes } from 'node:crypto';
import fs from 'node:fs';
import http, { type IncomingMessage, type ServerResponse } from 'node:http';
import path from 'node:path';
import { applyPlan } from '../apply/apply.js';
import { loadPlan, savePlan } from '../apply/journal.js';
import { undoLast } from '../apply/undo.js';
import { checkRepo } from '../core/gate.js';
import { makeSandbox } from '../core/sandbox.js';
import type { Result } from '../core/types.js';
import { findCandidates } from '../find/commits.js';
import { buildTimeline } from '../find/timeline.js';
import { buildPlans, rehearse } from '../rehearse/plans.js';
import { cleanText } from '../ui/text.js';
import { detectActiveGuide, listRescueGuides } from './guides.js';
import { listSnapshots, saveSnapshot } from './save.js';

const MIME_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.json': 'application/json; charset=utf-8',
  '.woff2': 'font/woff2',
};

function sendJson(res: ServerResponse, status: number, body: unknown): void {
  const payload = JSON.stringify(body);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
  });
  res.end(payload);
}

function isLoopbackHost(hostHeader: string | undefined): boolean {
  if (!hostHeader) return true;
  const host = hostHeader.split(':')[0]?.toLowerCase() ?? '';
  return host === '127.0.0.1' || host === 'localhost';
}

async function readJsonBody(req: IncomingMessage): Promise<Record<string, unknown>> {
  const chunks: Buffer[] = [];
  let total = 0;
  for await (const chunk of req) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    total += buf.length;
    if (total > 64 * 1024) {
      throw new Error('Request body too large.');
    }
    chunks.push(buf);
  }
  const text = Buffer.concat(chunks).toString('utf8').trim();
  if (!text) return {};
  const parsed: unknown = JSON.parse(text);
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    throw new Error('Expected a JSON object.');
  }
  return parsed as Record<string, unknown>;
}

export type UiServerOptions = {
  repoPath: string;
  port?: number;
  staticDir?: string;
};

/**
 * Starts a strictly loopback (127.0.0.1) local web server connecting the Keptwork
 * UI to a real Git repository. Read-only inspection runs automatically; every
 * mutating endpoint requires a per-session CSRF token plus explicit confirmation.
 */
export async function startLocalUiServer(options: UiServerOptions): Promise<{
  server: http.Server;
  url: string;
  port: number;
  token: string;
}> {
  const repoPath = path.resolve(options.repoPath);
  const requestedPort = options.port ?? 4173;
  const token = randomBytes(24).toString('hex');
  const staticDir = path.resolve(
    options.staticDir ?? path.join(process.cwd(), 'dist'),
  );

  const handleRequest = async (req: IncomingMessage, res: ServerResponse): Promise<void> => {
    try {
      if (!isLoopbackHost(req.headers.host)) {
        sendJson(res, 403, { ok: false, error: 'Forbidden host header.' });
        return;
      }

      const rawUrl = req.url ?? '/';
      const parsed = new URL(rawUrl, 'http://127.0.0.1');
      const pathname = parsed.pathname;

      if (pathname.startsWith('/api/')) {
        // Strict CSRF token check on every mutating call.
        if (req.method === 'POST') {
          const suppliedToken = req.headers['x-keptwork-token'];
          if (suppliedToken !== token) {
            sendJson(res, 403, { ok: false, error: 'Missing or invalid session token.' });
            return;
          }
        }

        if (req.method === 'GET' && pathname === '/api/status') {
          const gate = await checkRepo(repoPath);
          const activeGuide = detectActiveGuide(repoPath);
          sendJson(res, 200, {
            ok: true,
            mode: 'live-local',
            repoRoot: gate.repoRoot || repoPath,
            gate,
            activeGuide,
            guides: listRescueGuides(),
          });
          return;
        }

        if (req.method === 'GET' && pathname === '/api/snaps') {
          const gate = await checkRepo(repoPath);
          if (!gate.ok) {
            sendJson(res, 200, { ok: false, reasons: gate.reasons, snaps: [] });
            return;
          }
          const snaps = await listSnapshots(gate.repoRoot);
          sendJson(res, 200, { ok: true, snaps });
          return;
        }

        if (req.method === 'GET' && pathname === '/api/timeline') {
          const gate = await checkRepo(repoPath);
          if (!gate.ok) {
            sendJson(res, 200, { ok: false, reasons: gate.reasons, entries: [] });
            return;
          }
          const sandbox = await makeSandbox(gate.repoRoot);
          try {
            const entries = await buildTimeline(sandbox, 20);
            sendJson(res, 200, { ok: true, entries });
          } finally {
            sandbox.cleanup();
          }
          return;
        }

        if (req.method === 'GET' && pathname === '/api/rehearse') {
          const gate = await checkRepo(repoPath);
          if (!gate.ok) {
            sendJson(res, 200, {
              ok: false,
              reasons: gate.reasons,
              activeGuide: detectActiveGuide(repoPath),
              candidates: [],
              results: [],
            });
            return;
          }
          const sandbox = await makeSandbox(gate.repoRoot);
          try {
            const candidates = await findCandidates(sandbox);
            const results: Result[] = [];
            for (const candidate of candidates.slice(0, 3)) {
              const plans = await buildPlans(candidate, gate.repoRoot);
              for (const plan of plans) {
                savePlan(gate.repoRoot, plan);
                const result = await rehearse(plan, gate.repoRoot);
                results.push(result);
              }
            }
            sendJson(res, 200, {
              ok: true,
              repoRoot: gate.repoRoot,
              candidates,
              results,
            });
          } finally {
            sandbox.cleanup();
          }
          return;
        }

        if (req.method === 'POST' && pathname === '/api/save') {
          const gate = await checkRepo(repoPath);
          if (!gate.ok) {
            sendJson(res, 409, { ok: false, reasons: gate.reasons, message: 'Repository check refused snapshot.' });
            return;
          }
          const saved = await saveSnapshot(gate.repoRoot);
          sendJson(res, saved.ok ? 200 : 500, saved);
          return;
        }

        if (req.method === 'POST' && pathname === '/api/apply') {
          const body = await readJsonBody(req);
          const planId = typeof body.planId === 'string' ? body.planId.trim() : '';
          const confirmBranch =
            typeof body.confirmBranch === 'string' ? body.confirmBranch.trim() : '';
          if (!planId || !confirmBranch) {
            sendJson(res, 400, { ok: false, message: 'Both planId and confirmBranch are required.' });
            return;
          }
          const gate = await checkRepo(repoPath);
          if (!gate.ok) {
            sendJson(res, 409, { ok: false, exitCode: 2, reasons: gate.reasons, message: 'Safety check refused apply.' });
            return;
          }
          const stored = loadPlan(gate.repoRoot, planId);
          if (!stored) {
            sendJson(res, 404, { ok: false, exitCode: 2, message: 'Plan not found. Rehearse again first.' });
            return;
          }
          if (confirmBranch !== stored.plan.branch) {
            sendJson(res, 400, {
              ok: false,
              exitCode: 2,
              message: `Confirmation branch name did not match "${cleanText(stored.plan.branch)}".`,
            });
            return;
          }
          const outcome = await applyPlan(stored.plan, gate.repoRoot, {
            ...(stored.oldBranch ? { oldBranch: stored.oldBranch } : {}),
          });
          sendJson(res, outcome.ok ? 200 : 409, outcome);
          return;
        }

        if (req.method === 'POST' && pathname === '/api/undo') {
          const body = await readJsonBody(req);
          if (body.confirm !== 'UNDO') {
            sendJson(res, 400, { ok: false, message: 'Type UNDO to confirm reversing the last apply.' });
            return;
          }
          const gate = await checkRepo(repoPath);
          if (!gate.ok) {
            sendJson(res, 409, { ok: false, exitCode: 2, reasons: gate.reasons, message: 'Safety check refused undo.' });
            return;
          }
          const outcome = await undoLast(gate.repoRoot);
          sendJson(res, outcome.ok ? 200 : 409, outcome);
          return;
        }

        sendJson(res, 404, { ok: false, error: 'Unknown API route.' });
        return;
      }

      // Static frontend serving (SPA fallback).
      if (!fs.existsSync(staticDir)) {
        res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end(
          `Keptwork local API running at http://127.0.0.1:${requestedPort}\nRun \`npm run build\` first to serve the visual interface here.`,
        );
        return;
      }

      const rel = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
      const candidatePath = path.resolve(staticDir, rel);
      const safeRel = path.relative(staticDir, candidatePath);
      const targetFile =
        !safeRel.startsWith('..') &&
        !path.isAbsolute(safeRel) &&
        fs.existsSync(candidatePath) &&
        fs.statSync(candidatePath).isFile()
          ? candidatePath
          : path.join(staticDir, 'index.html');

      const ext = path.extname(targetFile).toLowerCase();
      res.writeHead(200, {
        'Content-Type': MIME_TYPES[ext] ?? 'application/octet-stream',
        'X-Content-Type-Options': 'nosniff',
        'Cache-Control': ext === '.html' ? 'no-cache' : 'public, max-age=3600',
      });
      fs.createReadStream(targetFile).pipe(res);
    } catch (err: unknown) {
      if (!res.headersSent) {
        const message = err instanceof Error ? err.message : String(err);
        sendJson(res, 500, { ok: false, error: cleanText(message) });
      }
    }
  };

  const server = http.createServer((req, res) => {
    void handleRequest(req, res);
  });

  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(requestedPort, '127.0.0.1', () => resolve());
  });

  const addr = server.address();
  const actualPort = typeof addr === 'object' && addr ? addr.port : requestedPort;
  const url = `http://127.0.0.1:${actualPort}/#/live?token=${token}`;
  return { server, url, port: actualPort, token };
}
