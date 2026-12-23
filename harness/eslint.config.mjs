// Regra G2. Roda a partir da raiz: eslint --config harness/eslint.config.mjs api web
import js from '@eslint/js'
import tseslint from 'typescript-eslint'

export default tseslint.config(
  { ignores: ['**/node_modules/**', 'api/dist/**', 'web/dist/**'] },
  {
    files: ['**/*.{ts,tsx,mts,cts,js,jsx,mjs,cjs}'],
    extends: [js.configs.recommended, ...tseslint.configs.recommended],
    // Comentário eslint-disable não desliga nada: vira aviso, e aviso reprova.
    linterOptions: { noInlineConfig: true, reportUnusedDisableDirectives: 'error' },
    rules: {
      // O TypeScript (G1) já acusa nome inexistente, com os globais certos de cada pasta.
      'no-undef': 'off',
      '@typescript-eslint/no-explicit-any': 'error',
      // Só parâmetro pode ficar sem uso, e com "_" na frente (ex.: assinatura do Express).
      '@typescript-eslint/no-unused-vars': ['error', { args: 'all', argsIgnorePattern: '^_' }],
      '@typescript-eslint/ban-ts-comment': [
        'error',
        { 'ts-ignore': true, 'ts-expect-error': true, 'ts-nocheck': true, 'ts-check': false },
      ],
    },
  },
)
