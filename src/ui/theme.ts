import { stripControlChars } from './text.js';

export type Theme = {
  colorEnabled: boolean;
  bold: (s: string) => string;
  dim: (s: string) => string;
  ok: (s: string) => string;
  warn: (s: string) => string;
  error: (s: string) => string;
  accent: (s: string) => string;
  heading: (s: string) => string;
  badge: (label: 'OK' | 'REFUSED' | 'WARN' | 'RECOMMENDED' | 'INFO') => string;
};

function wrap(code: string, enabled: boolean, text: string): string {
  const safe = stripControlChars(text, true);
  if (!enabled) {
    return safe;
  }
  return `\u001b[${code}m${safe}\u001b[0m`;
}

export function supportsColor(
  env: NodeJS.ProcessEnv = process.env,
  isTTY: boolean = Boolean(process.stdout.isTTY),
): boolean {
  if ('NO_COLOR' in env && env.NO_COLOR !== '') {
    return false;
  }
  if (env.TERM === 'dumb') {
    return false;
  }
  return isTTY;
}

/**
 * Creates a terminal theme that stays fully readable without color (task D5).
 * Meaning is always conveyed through words and labels, never color alone.
 */
export function createTheme(colorEnabled: boolean = supportsColor()): Theme {
  return {
    colorEnabled,
    bold: (s) => wrap('1', colorEnabled, s),
    dim: (s) => wrap('2', colorEnabled, s),
    ok: (s) => wrap('32', colorEnabled, s),
    warn: (s) => wrap('33', colorEnabled, s),
    error: (s) => wrap('31', colorEnabled, s),
    accent: (s) => wrap('36', colorEnabled, s),
    heading: (s) => wrap('1;36', colorEnabled, s),
    badge: (label) => {
      switch (label) {
        case 'OK':
          return wrap('32;1', colorEnabled, '[OK]');
        case 'REFUSED':
          return wrap('31;1', colorEnabled, '[REFUSED]');
        case 'WARN':
          return wrap('33;1', colorEnabled, '[WARN]');
        case 'RECOMMENDED':
          return wrap('36;1', colorEnabled, '[RECOMMENDED]');
        default:
          return wrap('1', colorEnabled, '[INFO]');
      }
    },
  };
}
