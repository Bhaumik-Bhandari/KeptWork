import { execFileSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';

function parseMajorMinor(raw: string): [number, number] {
  const match = raw.match(/(\d+)\.(\d+)/);
  if (!match) {
    throw new Error(`Could not parse version from: ${raw}`);
  }
  return [Number(match[1]), Number(match[2])];
}

describe('A-F1 environment baseline', () => {
  it('runs on Node.js 22 or newer', () => {
    const [major] = parseMajorMinor(process.versions.node);
    expect(major).toBeGreaterThanOrEqual(22);
  });

  it('has system Git 2.32 or newer available without using a shell', () => {
    const output = execFileSync('git', ['--version'], {
      encoding: 'utf8',
      shell: false,
      timeout: 5000,
    }).trim();

    const [major, minor] = parseMajorMinor(output);
    const meetsMinimum = major > 2 || (major === 2 && minor >= 32);
    expect(meetsMinimum, `Expected Git >= 2.32, got "${output}"`).toBe(true);
  });
});
