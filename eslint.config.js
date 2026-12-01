import pluginVue from 'eslint-plugin-vue';
import { defineConfigWithVueTs, vueTsConfigs } from '@vue/eslint-config-typescript';
import globals from 'globals';

export default defineConfigWithVueTs(
  {
    ignores: [
      '**/node_modules/**',
      '**/dist/**',
      // Bản build E2E có quảng cáo giả (apps/game/playwright.config.ts)
      '**/dist-*/**',
      '**/dev-dist/**',
      '**/coverage/**',
      '**/playwright-report/**',
      '**/test-results/**',
      // Project Android sinh bởi Capacitor: bản build web chép vào assets/public, thư mục build của Gradle
      'apps/game/android/**',
      'tools/tts/.venv/**',
      '.agents/**',
      '.claude/**',
      '.cursor/**',
      '.kiro/**',
      '.github/**',
      '.codex/**',
    ],
  },
  pluginVue.configs['flat/essential'],
  vueTsConfigs.recommended,
  {
    languageOptions: { globals: { ...globals.browser, ...globals.node } },
    rules: {
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
    },
  },
);
