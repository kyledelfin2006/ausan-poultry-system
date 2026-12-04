// Lint TypeScript, React hooks and accessibility rules; generated API types are skipped.
import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import reactHooks from 'eslint-plugin-react-hooks';
import jsxA11y from 'eslint-plugin-jsx-a11y';
import globals from 'globals';

export default tseslint.config(
  { ignores: ['dist', 'coverage', 'src/api/schema.d.ts'] },
  {
    files: ['**/*.{ts,tsx}'],
    extends: [js.configs.recommended, ...tseslint.configs.recommended, jsxA11y.flatConfigs.strict],
    languageOptions: { globals: globals.browser },
    plugins: { 'react-hooks': reactHooks },
    rules: {
      ...reactHooks.configs.recommended.rules,
      // Choice cards nest the label text in spans (title and description); look a little deeper for it.
      'jsx-a11y/label-has-associated-control': ['error', { depth: 4 }],
      // Clocks must be injectable in tests, matching the backend rule against bare now().
      'no-restricted-syntax': [
        'error',
        { selector: "NewExpression[callee.name='Date'][arguments.length=0]", message: 'Use the clock from src/lib/clock.ts.' },
        { selector: "CallExpression[callee.object.name='Date'][callee.property.name='now']", message: 'Use the clock from src/lib/clock.ts.' },
      ],
    },
  },
  // The clock module is the one place allowed to read the system time.
  { files: ['src/lib/clock.ts'], rules: { 'no-restricted-syntax': 'off' } },
  { files: ['scripts/**/*.mjs'], languageOptions: { globals: globals.node } },
);
