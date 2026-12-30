import type { Result } from '../core/types.js';
import { escapeHtml, formatShortSha, formatTimestamp } from './text.js';

function planKindLabel(kind: Result['plan']['kind']): string {
  switch (kind) {
    case 'new-branch':
      return 'Create a new branch at the lost commit';
    case 'restore':
      return 'Move current branch forward to the lost commit';
    case 'wrong-branch':
      return 'Move recent commits to a new branch';
  }
}

function renderList(items: readonly string[], emptyText: string, itemClass: string): string {
  if (items.length === 0) {
    return `<p class="empty">${escapeHtml(emptyText)}</p>`;
  }
  const lis = items.map((item) => `<li class="${itemClass}">${escapeHtml(item)}</li>`).join('\n');
  return `<ul>${lis}</ul>`;
}

function renderDiffsHtml(diffs: Result['diffs']): string {
  if (!diffs || diffs.length === 0) {
    return '';
  }
  const items = diffs
    .map((file) => {
      const counts = `<span class="diff-stat"><span class="diff-add-num">+${file.added}</span> <span class="diff-del-num">-${file.removed}</span></span>`;
      const status = `<span class="diff-status">${escapeHtml(file.status)}</span>`;
      let body: string;
      if (file.binary) {
        body = '<p class="empty diff-pad">Binary file — line preview hidden.</p>';
      } else if (file.hunks.length === 0) {
        body = '<p class="empty diff-pad">No textual line changes.</p>';
      } else {
        const rows = file.hunks
          .flatMap((hunk) => [
            `<div class="diff-line diff-hunk">${escapeHtml(hunk.header)}</div>`,
            ...hunk.lines.map((line) => {
              const cls =
                line.kind === 'add'
                  ? 'diff-line diff-add'
                  : line.kind === 'del'
                    ? 'diff-line diff-del'
                    : line.kind === 'meta'
                      ? 'diff-line diff-hunk'
                      : 'diff-line';
              const prefix = line.kind === 'add' ? '+' : line.kind === 'del' ? '-' : ' ';
              const oldCol = line.oldLine !== undefined ? String(line.oldLine) : '';
              const newCol = line.newLine !== undefined ? String(line.newLine) : '';
              return `<div class="${cls}"><span class="diff-num">${escapeHtml(oldCol)}</span><span class="diff-num">${escapeHtml(newCol)}</span><span class="diff-sign">${prefix}</span><span class="diff-code">${escapeHtml(line.text)}</span></div>`;
            }),
          ])
          .join('\n');
        const truncNote = file.truncated
          ? '<p class="empty diff-pad">Diff truncated after 120 lines for readability.</p>'
          : '';
        body = `<div class="diff-scroll">${rows}</div>${truncNote}`;
      }
      return `<details class="diff-file"><summary><span class="diff-path">${escapeHtml(file.path)}</span><span class="diff-meta">${status}${counts}</span></summary>${body}</details>`;
    })
    .join('\n');

  return `<div class="panel"><h3>Before / after diffs (${diffs.length})</h3><div class="diff-list">${items}</div></div>`;
}

function renderResultCard(result: Result, index: number): string {
  const { plan } = result;
  const statusBadge = result.goalMet
    ? '<span class="badge badge-ok">Goal met</span>'
    : '<span class="badge badge-fail">Goal not met</span>';
  const recBadge = plan.recommended
    ? '<span class="badge badge-rec">Recommended</span>'
    : '';

  const affectedHtml =
    result.affected.length === 0
      ? '<p class="empty">No affected teammate commits found as of last fetch.</p>'
      : result.affected
          .map((group) => {
            const commitsHtml = group.commits
              .map(
                (c) =>
                  `<li><code>${escapeHtml(formatShortSha(c.sha))}</code> ${escapeHtml(c.subject)} <span class="muted">(${escapeHtml(formatTimestamp(c.time))}${c.pushed ? ', pushed' : ''})</span></li>`,
              )
              .join('\n');
            return `<div class="author-group"><h4>${escapeHtml(group.author)} (${group.commits.length})</h4><ul>${commitsHtml}</ul></div>`;
          })
          .join('\n');

  const warningsHtml =
    result.warnings.length === 0
      ? ''
      : `<div class="panel panel-warn"><h3>Warnings</h3>${renderList(result.warnings, '', 'warn-item')}</div>`;

  return `
    <article class="card${plan.recommended ? ' card-rec' : ''}">
      <header class="card-head">
        <div>
          <span class="plan-num">Plan ${index + 1}</span>
          <h2>${escapeHtml(planKindLabel(plan.kind))}</h2>
        </div>
        <div class="badges">${recBadge}${statusBadge}</div>
      </header>
      <dl class="meta">
        <div><dt>Branch</dt><dd><code>${escapeHtml(plan.branch)}</code></dd></div>
        <div><dt>Target</dt><dd><code>${escapeHtml(formatShortSha(plan.target))}</code></dd></div>
        <div><dt>Plan ID</dt><dd><code>${escapeHtml(plan.id)}</code></dd></div>
      </dl>
      <div class="grid">
        <div class="panel panel-kept">
          <h3>Kept (${result.kept.length})</h3>
          ${renderList(result.kept, 'None', 'kept-item')}
        </div>
        <div class="panel panel-changed">
          <h3>Added / Changed (${result.changed.length})</h3>
          ${renderList(result.changed, 'None', 'changed-item')}
        </div>
        <div class="panel panel-lost">
          <h3>Lost (${result.lost.length})</h3>
          ${renderList(result.lost, 'None', 'lost-item')}
        </div>
      </div>
      ${renderDiffsHtml(result.diffs)}
      <div class="panel">
        <h3>Who is affected</h3>
        ${affectedHtml}
      </div>
      ${warningsHtml}
    </article>`;
}

/**
 * Renders rehearsal results into a single self-contained static HTML file with
 * inline CSS, no React, no external assets, and full HTML escaping (F5, task D6).
 */
export function renderReport(results: readonly Result[]): string {
  const generatedAt = new Date().toISOString().replace('T', ' ').slice(0, 19) + ' UTC';
  const cards =
    results.length === 0
      ? '<article class="card"><p class="empty">No rehearsal plans were generated.</p></article>'
      : results.map((result, idx) => renderResultCard(result, idx)).join('\n');

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline';" />
  <title>Keptwork Rehearsal Report</title>
  <style>
    :root {
      color-scheme: light dark;
      --bg: #f6f7f9;
      --card: #ffffff;
      --border: #d7dce3;
      --text: #1c2430;
      --muted: #5a6678;
      --accent: #0f5f7a;
      --ok-bg: #e8f5ee;
      --ok-fg: #145a32;
      --warn-bg: #fef5e7;
      --warn-fg: #7e5109;
      --lost-bg: #fdedec;
      --lost-fg: #78281f;
      --code-bg: #eef1f5;
    }
    @media (prefers-color-scheme: dark) {
      :root {
        --bg: #12161c;
        --card: #1a2029;
        --border: #2e3744;
        --text: #e6ebf2;
        --muted: #9aa6b8;
        --accent: #56b6d6;
        --ok-bg: #142c1e;
        --ok-fg: #7dcea0;
        --warn-bg: #332711;
        --warn-fg: #f5cba7;
        --lost-bg: #341816;
        --lost-fg: #f1948a;
        --code-bg: #252d39;
      }
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 1rem;
      font-family: system-ui, -apple-system, Segoe UI, Roboto, sans-serif;
      background: var(--bg);
      color: var(--text);
      line-height: 1.5;
    }
    .wrap { max-width: 960px; margin: 0 auto; }
    header.page-head {
      margin-bottom: 1.25rem;
      padding-bottom: 0.75rem;
      border-bottom: 2px solid var(--border);
    }
    h1 { margin: 0 0 0.25rem; font-size: 1.5rem; }
    .subtitle { margin: 0; color: var(--muted); font-size: 0.95rem; }
    .card {
      background: var(--card);
      border: 1px solid var(--border);
      border-radius: 10px;
      padding: 1rem;
      margin-bottom: 1rem;
    }
    .card-rec { border-color: var(--accent); border-width: 2px; }
    .card-head {
      display: flex;
      flex-wrap: wrap;
      justify-content: space-between;
      align-items: flex-start;
      gap: 0.5rem;
      margin-bottom: 0.75rem;
    }
    .plan-num {
      font-size: 0.75rem;
      text-transform: uppercase;
      letter-spacing: 0.05em;
      color: var(--muted);
    }
    h2 { margin: 0.1rem 0 0; font-size: 1.15rem; }
    h3 { margin: 0 0 0.4rem; font-size: 0.95rem; }
    h4 { margin: 0.4rem 0 0.2rem; font-size: 0.9rem; }
    .badges { display: flex; gap: 0.4rem; flex-wrap: wrap; }
    .badge {
      display: inline-block;
      padding: 0.15rem 0.55rem;
      border-radius: 6px;
      font-size: 0.78rem;
      font-weight: 600;
      border: 1px solid transparent;
    }
    .badge-ok { background: var(--ok-bg); color: var(--ok-fg); border-color: var(--ok-fg); }
    .badge-fail { background: var(--lost-bg); color: var(--lost-fg); border-color: var(--lost-fg); }
    .badge-rec { background: var(--code-bg); color: var(--accent); border-color: var(--accent); }
    dl.meta {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
      gap: 0.5rem;
      margin: 0 0 0.75rem;
    }
    dl.meta dt { font-size: 0.75rem; color: var(--muted); }
    dl.meta dd { margin: 0; overflow-wrap: anywhere; }
    code {
      font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      background: var(--code-bg);
      padding: 0.08rem 0.3rem;
      border-radius: 4px;
      font-size: 0.88em;
      word-break: break-word;
    }
    .grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
      gap: 0.75rem;
      margin-bottom: 0.75rem;
    }
    .panel {
      border: 1px solid var(--border);
      border-radius: 8px;
      padding: 0.7rem;
      margin-bottom: 0.6rem;
    }
    .panel-kept { background: var(--ok-bg); color: var(--ok-fg); }
    .panel-lost { background: var(--lost-bg); color: var(--lost-fg); }
    .panel-warn { background: var(--warn-bg); color: var(--warn-fg); }
    ul { margin: 0.25rem 0 0; padding-left: 1.2rem; overflow-wrap: anywhere; }
    .empty { margin: 0; color: var(--muted); font-size: 0.9rem; }
    .muted { color: var(--muted); font-size: 0.85rem; }
    .diff-list { display: flex; flex-direction: column; gap: 0.45rem; }
    details.diff-file {
      border: 1px solid var(--border);
      border-radius: 6px;
      overflow: hidden;
      background: var(--card);
    }
    details.diff-file summary {
      cursor: pointer;
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 0.75rem;
      padding: 0.45rem 0.65rem;
      font-size: 0.85rem;
      background: var(--code-bg);
      list-style: none;
    }
    .diff-path { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-weight: 600; word-break: break-all; }
    .diff-meta { display: inline-flex; gap: 0.5rem; align-items: center; flex-shrink: 0; font-size: 0.78rem; }
    .diff-status { text-transform: uppercase; letter-spacing: 0.04em; color: var(--muted); }
    .diff-add-num { color: var(--ok-fg); font-weight: 600; }
    .diff-del-num { color: var(--lost-fg); font-weight: 600; }
    .diff-scroll { overflow-x: auto; font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 0.78rem; line-height: 1.45; }
    .diff-line { display: grid; grid-template-columns: 2.5rem 2.5rem 1.1rem 1fr; padding: 0 0.5rem; white-space: pre; }
    .diff-add { background: var(--ok-bg); color: var(--ok-fg); }
    .diff-del { background: var(--lost-bg); color: var(--lost-fg); }
    .diff-hunk { background: var(--code-bg); color: var(--muted); }
    .diff-num { opacity: 0.65; text-align: right; padding-right: 0.45rem; user-select: none; }
    .diff-sign { opacity: 0.8; user-select: none; }
    .diff-pad { padding: 0.55rem 0.65rem; }
    footer {
      margin-top: 1.5rem;
      padding-top: 0.75rem;
      border-top: 1px solid var(--border);
      font-size: 0.82rem;
      color: var(--muted);
    }
  </style>
</head>
<body>
  <div class="wrap">
    <header class="page-head">
      <h1>Keptwork Rehearsal Report</h1>
      <p class="subtitle">Rehearsed on isolated copies — your repository has not been changed. Generated ${escapeHtml(generatedAt)}.</p>
    </header>
    <main>
      ${cards}
    </main>
    <footer>
      Keptwork never executes <code>git reset --hard</code>. Teammate impact is based on your local copy as of the last fetch. All repository text is escaped before rendering.
    </footer>
  </div>
</body>
</html>
`;
}
