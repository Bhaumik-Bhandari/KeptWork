import { describe, expect, it } from 'vitest';
import type { Result } from '../../src/core/types.js';
import { renderReport } from '../../src/ui/report.js';
import { cleanText, escapeHtml, stripControlChars } from '../../src/ui/text.js';
import { createTheme } from '../../src/ui/theme.js';

describe('src/ui/ (D5, D6)', () => {
  it('strips ANSI escapes and control characters', () => {
    const raw = '\u001b[31mDanger\u001b[0m\u0007 text\r\n';
    expect(stripControlChars(raw)).toBe('Danger text');
    expect(cleanText(raw)).toBe('Danger text');
  });

  it('stays readable without color', () => {
    const plain = createTheme(false);
    expect(plain.colorEnabled).toBe(false);
    expect(plain.badge('OK')).toBe('[OK]');
    expect(plain.badge('REFUSED')).toBe('[REFUSED]');
    expect(plain.badge('RECOMMENDED')).toBe('[RECOMMENDED]');
    expect(plain.error('Oops')).toBe('Oops');
    expect(plain.error('Oops')).not.toContain('\u001b[');
  });

  it('escapes all hostile repo text in the static HTML report', () => {
    const hostileResult: Result = {
      plan: {
        id: 'id-<script>alert(1)</script>',
        kind: 'new-branch',
        target: 'a'.repeat(40),
        branch: 'feat/"><img src=x onerror=alert(2)>',
        recommended: true,
        fingerprint: 'fp',
      },
      goalMet: true,
      kept: ['safe.txt'],
      changed: ['notes/<b>evil</b>.txt\u001b[31m'],
      lost: [],
      affected: [
        {
          author: 'Mallory <script>evil()</script>',
          commits: [
            {
              sha: 'b'.repeat(40),
              author: 'Mallory',
              time: 1_700_000_000,
              subject: '<svg onload=alert(3)>boom</svg>',
              files: ['x'],
              pushed: false,
            },
          ],
        },
      ],
      warnings: ['Warning <script>bad()</script>'],
    };

    const html = renderReport([hostileResult]);
    expect(html).toContain('<!doctype html>');
    expect(html).not.toContain('<script>');
    expect(html).not.toContain('<img src=x onerror=');
    expect(html).not.toContain('<svg onload=');
    expect(html).not.toContain('\u001b[');
    expect(html).toContain(escapeHtml('Mallory <script>evil()</script>'));
    expect(html).toContain('Content-Security-Policy');
    // Self-contained: no React or external script tags.
    expect(html.toLowerCase()).not.toContain('react');
  });
});
