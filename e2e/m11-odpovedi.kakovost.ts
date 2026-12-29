import type { Page } from '@playwright/test';
import { expect, searchButton, snap, test } from './helpers';

// M11 – Toleranca napak: delež odpovedi, ki jih aplikacija obravnava.
// Odpovedi se simulirajo z nadomestnimi odgovori backenda (page.route), prave storitve ostanejo nedotaknjene.
// Scenarij je obravnavan, če (1) aplikacija ne pade in (2) uporabnik dobi sporočilo o napaki
// (opozorilo ali besedilo, ki pove, da je prišlo do težave). Kriterij: 5 / 5 = 100 %.

const ERROR_TEXT = /napak|ni dosegljiv|ni na voljo|poskusite znova|težav/i;

function watch(page: Page) {
  const crashes: string[] = [];
  const dialogs: string[] = [];
  page.on('pageerror', (e) => crashes.push(e.message));
  page.on('dialog', async (d) => { dialogs.push(d.message()); await d.accept(); });
  return { crashes, dialogs };
}

async function expectHandled(page: Page, w: { crashes: string[]; dialogs: string[] }, name: string) {
  await snap(page, name);
  expect(w.crashes, 'aplikacija ne sme pasti (napake JavaScript)').toEqual([]);
  await expect(page.getByRole('link', { name: 'AvtoPrimerjalnik' }), 'stran mora ostati prikazana').toBeVisible();
  const shown = w.dialogs.some((m) => ERROR_TEXT.test(m)) || (await page.getByText(ERROR_TEXT).count()) > 0;
  expect(shown, `uporabnik mora dobiti sporočilo o napaki (opozorila: ${JSON.stringify(w.dialogs)})`).toBe(true);
}

const json = (status: number, body: unknown) => ({ status, contentType: 'application/json', body: JSON.stringify(body) });

async function aiSearch(page: Page) {
  await page.goto('/');
  await page.locator('.ai-search-bar input').fill('Želim si star avto');
    await page.getByRole('button', { name: 'Išči', exact: true }).click();
  await page.waitForTimeout(1500);
}

test.describe('M11 – toleranca napak', () => {
  test('S1 – backend ni dosegljiv', async ({ page }) => {
    const w = watch(page);
    await page.route('**/api/**', (r) => r.abort('connectionrefused'));
    await page.goto('/');
    await page.waitForTimeout(3000);
    await expectHandled(page, w, 'S1 backend ni dosegljiv');
  });

  test('S2 – baza (MongoDB) ni dosegljiva', async ({ page }) => {
    const w = watch(page);
    await page.route(/\/api\/cars/, (r) =>
      r.fulfill(json(500, { message: 'Failed to fetch cars.', error: 'Operation `cars.find()` buffering timed out after 10000ms' })));
    await page.goto('/');
    await page.waitForTimeout(2000);
    await searchButton(page).click();
    await page.waitForTimeout(2000);
    await expectHandled(page, w, 'S2 baza ni dosegljiva');
  });

  test('S3 – Gemini preobremenjen (503)', async ({ page }) => {
    const w = watch(page);
    await page.route('**/api/ai/search', (r) =>
      r.fulfill(json(500, { message: 'AI search failed.', error: 'Gemini API 503 (gemini-3.8-flash): This model is currently experiencing high demand.' })));
    await aiSearch(page);
    await expectHandled(page, w, 'S3 Gemini 503');
  });

  test('S4 – model Gemini ne obstaja (404)', async ({ page }) => {
    const w = watch(page);
    await page.route('**/api/ai/search', (r) =>
      r.fulfill(json(500, { message: 'AI search failed.', error: 'Gemini API 404 (gemini-3.8-flash): model is no longer available.' })));
    await aiSearch(page);
    await expectHandled(page, w, 'S4 Gemini 404');
  });

  test('S5 – backend vrne odgovor, ki ni seznam', async ({ page }) => {
    const w = watch(page);
    await page.route(/\/api\/cars\?/, (r) => r.fulfill(json(200, { error: 'unexpected response' })));
    await page.goto('/');
    await page.waitForTimeout(2000);
    await searchButton(page).click();
    await page.waitForTimeout(2000);
    await expectHandled(page, w, 'S5 odgovor ni seznam');
  });
});