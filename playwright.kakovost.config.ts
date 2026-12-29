import base from './playwright.config';
import { defineConfig } from '@playwright/test';

// Meritve presoje kakovosti (naloga 8): M1 in M11.
// Ločeno od E2E testov v cevovodu, ker nekatere meritve namenoma pokažejo neizpolnjene kriterije.
// Zagon: npx playwright test -c playwright.kakovost.config.ts
export default defineConfig({
  ...base,
  testMatch: '**/*.kakovost.ts',
  retries: 0,
  reporter: [
    ['list'],
    ['html', { open: 'never', outputFolder: 'playwright-report-kakovost' }],
    ['junit', { outputFile: 'test-results/junit-kakovost.xml' }],
  ],
});