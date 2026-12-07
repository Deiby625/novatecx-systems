import js from '@eslint/js';
import tseslint from 'typescript-eslint';
export default tseslint.config({ ignores: ['**/node_modules/**','**/dist/**','coverage/**','playwright-report/**','test-results/**','.agents/**','.specify/**'] }, js.configs.recommended, ...tseslint.configs.recommended, { files: ['**/*.{js,mjs,ts,tsx}'], languageOptions: { globals: { process: 'readonly', console: 'readonly', URL: 'readonly' } } });

