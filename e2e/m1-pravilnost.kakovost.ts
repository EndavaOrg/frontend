import { expect, resultCount, searchButton, setFilter, snap, test, waitForResults } from './helpers';

// M1 – Funkcionalna pravilnost: delež pravilnih rezultatov iskanja.
// 5 znamk × 4 nabori filtrov = 20 kombinacij; preveri se vsaka kartica na 1. strani rezultatov.
// Kriterij: 100 % pravilnih kartic.

const MAKES = (process.env.E2E_M1_MAKES || 'Volkswagen,Audi,BMW,Renault,Peugeot').split(',').map((m) => m.trim());

type Card = { title: string; year: number | null; price: number | null; kw: number | null; km: number | null };
type FilterSet = { name: string; filters: [string, string][]; ok: (c: Card) => boolean };

const FILTER_SETS: FilterSet[] = [
  {
    name: 'letnik ≥ 2015, cena ≤ 20.000 €',
    filters: [['yearFrom', '2015'], ['priceTo', '20000']],
    ok: (c) => c.year !== null && c.year >= 2015 && (c.price === null || c.price <= 20000),
  },
  {
    name: 'letnik ≥ 2010, cena ≤ 10.000 €',
    filters: [['yearFrom', '2010'], ['priceTo', '10000']],
    ok: (c) => c.year !== null && c.year >= 2010 && (c.price === null || c.price <= 10000),
  },
  {
    name: 'moč 137–204 HP (101–150 kW)',
    filters: [['powerUnit', 'HP'], ['powerFrom', '137'], ['powerTo', '204']],
    ok: (c) => c.kw !== null && c.kw >= 101 && c.kw <= 150,
  },
  {
    name: 'km ≤ 100.000, cena ≥ 5.000 €',
    filters: [['mileageTo', '100000'], ['priceFrom', '5000']],
    ok: (c) => c.km !== null && c.km <= 100000 && c.price !== null && c.price >= 5000,
  },
];

const rows: { make: string; set: string; zadetkov: number; pravilnih: number; preverjenih: number }[] = [];

function readCards(page: import('@playwright/test').Page): Promise<Card[]> {
  return page.locator('.card').evaluateAll((cards) =>
    cards.map((card) => {
      const title = Array.from(card.querySelector('.card-title')?.childNodes ?? [])
        .filter((n) => n.nodeType === Node.TEXT_NODE)
        .map((n) => n.textContent)
        .join('')
        .trim();
      const li = (label: string) =>
        Array.from(card.querySelectorAll('li')).find((el) => el.textContent?.startsWith(label))?.textContent ?? '';
      const digits = (s: string) => (/\d/.test(s) ? Number(s.replace(/\D/g, '')) : null);
      const kw = li('Moč:').match(/(\d+)\s*kW/);
      return {
        title,
        year: digits(li('Letnik:')),
        price: digits(card.querySelector('h6')?.textContent ?? ''),
        kw: kw ? Number(kw[1]) : null,
        km: digits(li('Kilometri:')),
      };
    }),
  );
}

test.describe('M1 – pravilnost rezultatov iskanja', () => {
  for (const make of MAKES) {
    for (const set of FILTER_SETS) {
      test(`${make} | ${set.name}`, async ({ page }) => {
        await page.goto('/');
        await resultCount(page);

        const hasMake = await page.locator(`form.glass-form select[name="make"] option[value="${make}"]`).count();
        test.skip(!hasMake, `Znamke ${make} ni v bazi – nastavi E2E_M1_MAKES.`);

        await setFilter(page, 'make', make);
        let count = 0;
        for (const [name, value] of set.filters) count = await setFilter(page, name, value);

        if (count === 0) {
          rows.push({ make, set: set.name, zadetkov: 0, pravilnih: 0, preverjenih: 0 });
          test.info().annotations.push({ type: 'opomba', description: 'Kombinacija nima zadetkov.' });
          return;
        }

        await searchButton(page).click();
        await waitForResults(page);
        const cards = await readCards(page);
        const wrong = cards.filter((c) => !(c.title.toLowerCase().includes(make.toLowerCase()) && set.ok(c)));
        rows.push({ make, set: set.name, zadetkov: count, pravilnih: cards.length - wrong.length, preverjenih: cards.length });
        await snap(page, `M1 ${make} – ${set.name}`);

        expect(wrong, `Napačne kartice: ${JSON.stringify(wrong)}`).toEqual([]);
      });
    }
  }

  test.afterAll(() => {
    const ok = rows.reduce((s, r) => s + r.pravilnih, 0);
    const all = rows.reduce((s, r) => s + r.preverjenih, 0);
    console.log('\nM1 | znamka | filtri | zadetkov | pravilnih / preverjenih');
    rows.forEach((r) => console.log(`M1 | ${r.make} | ${r.set} | ${r.zadetkov} | ${r.pravilnih} / ${r.preverjenih}`));
    console.log(`M1 SKUPAJ: ${ok} / ${all} pravilnih kartic = ${all ? ((ok / all) * 100).toFixed(1) : '–'} % (kriterij: 100 %)\n`);
  });
});