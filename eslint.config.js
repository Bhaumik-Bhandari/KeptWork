import js from '@eslint/js';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  {
    ignores: [
      'node_modules/**',
      'dist/**',
      'dist-cli/**',
      'public/**',
      'vite.config.ts',
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ['src/**/*.ts', 'src/**/*.tsx', 'test/**/*.ts'],
    rules: {
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
      ],
      'no-restricted-imports': [
        'error',
        {
          paths: [
            {
              name: 'node:child_process',
              importNames: ['exec', 'execSync'],
              message:
                'Use execFile, execFileSync, or spawn with an argument array instead of a shell string (spec section 2 & 6.1).',
            },
            {
              name: 'child_process',
              importNames: ['exec', 'execSync'],
              message:
                'Use execFile, execFileSync, or spawn with an argument array instead of a shell string (spec section 2 & 6.1).',
            },
          ],
        },
      ],
      'no-restricted-syntax': [
        'error',
        {
          selector: "Property[key.name='shell'][value.value=true]",
          message:
            'Do not pass shell: true when running child processes (spec section 2 & 6.1).',
        },
      ],
    },
  },
);
