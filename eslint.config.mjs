// ESLint flat config (revival: migrated from the legacy base-eslintrc.js +
// per-directory .eslintrc.js chain when moving to ESLint 10, which dropped
// eslintrc support). Rule set mirrors the old base config: recommended +
// recommended-type-checked TypeScript rules, Prettier integration, and the
// strict custom rules the codebase was written against.
import eslintJs from '@eslint/js';
import prettierConfig from 'eslint-config-prettier/flat';
import prettierPlugin from 'eslint-plugin-prettier';
import tseslint from 'typescript-eslint';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const rootDir = path.dirname(fileURLToPath(import.meta.url));

const customRules = {
  'no-console': 'error',
  'prettier/prettier': ['error', { endOfLine: 'auto' }],
  '@typescript-eslint/explicit-function-return-type': 'error',
  '@typescript-eslint/no-confusing-non-null-assertion': 'error',
  '@typescript-eslint/no-explicit-any': 'error',
  '@typescript-eslint/no-extraneous-class': 'error',
  '@typescript-eslint/no-invalid-void-type': 'error',
  '@typescript-eslint/prefer-ts-expect-error': 'error',
  // '@typescript-eslint/type-annotation-spacing' was removed in
  // typescript-eslint v8; Prettier owns annotation spacing now.
  '@typescript-eslint/typedef': 'error',
  '@typescript-eslint/unified-signatures': 'error',
};

function tsProjectBlock(tsconfigRelPath, files) {
  return {
    files,
    languageOptions: {
      parser: tseslint.parser,
      parserOptions: {
        tsconfigRootDir: rootDir,
        project: [tsconfigRelPath],
      },
    },
    plugins: {
      '@typescript-eslint': tseslint.plugin,
      prettier: prettierPlugin,
    },
    rules: {
      ...eslintJs.configs.recommended.rules,
      ...tseslint.configs.recommendedTypeChecked.reduce(
        (acc, cfg) => ({ ...acc, ...(cfg.rules ?? {}) }),
        {},
      ),
      ...customRules,
    },
  };
}

export default [
  {
    ignores: [
      '**/node_modules/**',
      'app/lib/**',
      'app/dist/**',
      'lib/**',
      'shared/lib/**',
      'built-tests/**',
      'coverage/**',
    ],
  },
  prettierConfig,
  tsProjectBlock('./src/tsconfig.json', ['src/**/*.ts']),
  tsProjectBlock('./shared/tsconfig.json', ['shared/**/*.ts']),
  tsProjectBlock('./app/tsconfig.json', ['app/src/**/*.ts']),
];
