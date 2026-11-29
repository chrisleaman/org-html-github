// The search box on long tables (Routine choices, Q13), checked on the
// search sample page. sortable sorts a moment after a click, so every check
// on the rows waits for them with expect.poll.

import { type Locator, type Page } from '@playwright/test';
import * as esbuild from 'esbuild';
import { fileURLToPath } from 'node:url';
import { expect, test } from './fixtures';

function tables(page: Page) {
  const withHeader = (text: string) => page.locator('table', { has: page.locator('th', { hasText: text }) });
  return {
    birds: withHeader('Family'),
    stations: withHeader('Coast'),
    hides: withHeader('Hide'),
    plain: withHeader('Force'),
  };
}

/** The element right before a table, where its search box sits. */
function before(table: Locator) {
  return table.locator('xpath=preceding-sibling::*[1]');
}

function searchBox(table: Locator) {
  return before(table).getByRole('searchbox');
}

function count(table: Locator) {
  return before(table).getByRole('status');
}

/**
 * What each row group shows: the first cell of each row on screen, or null
 * for a row group that is hidden.
 */
function shown(table: Locator) {
  return () => table.evaluate((element) => [...(element as HTMLTableElement).tBodies].map((body) => (
    body.checkVisibility()
      ? [...body.rows].filter((row) => row.checkVisibility()).map((row) => row.cells[0].textContent!.trim())
      : null
  )));
}

function bodyRows(table: Locator) {
  return table.locator('tbody tr').count();
}

/** Every bird in the table, in each row group, as the Org file lists them. */
const allBirds = [
  ['Curlew', 'Redshank', 'Dunlin', 'Grey Plover'],
  ['Brent Goose', 'Shelduck', 'Wigeon', 'Teal'],
  ['Little Egret', 'Grey Heron', 'Black-headed Gull'],
];

test.beforeEach(async ({ openSample }) => {
  await openSample('search');
});

test('a table with 11 body rows gets a search box, and a table with 10 does not', async ({ page }) => {
  const { birds, stations } = tables(page);
  expect(await bodyRows(birds)).toBe(11);
  expect(await bodyRows(stations)).toBe(10);

  await expect(searchBox(birds)).toHaveCount(1);
  await expect(searchBox(stations)).toHaveCount(0);
});

test('a short table marked filterable gets a search box, and a long table marked plain does not', async ({ page }) => {
  const { hides, plain } = tables(page);
  expect(await bodyRows(hides)).toBe(3);
  expect(await bodyRows(plain)).toBe(11);

  await expect(searchBox(hides)).toHaveCount(1);
  await expect(searchBox(plain)).toHaveCount(0);
  await expect(page.getByRole('searchbox')).toHaveCount(2);
});

test('the search box\'s name starts with the words it shows, and adds the table\'s caption', async ({ page }) => {
  const { birds, hides } = tables(page);
  await expect(searchBox(birds)).toHaveAttribute('placeholder', 'Search rows');
  await expect(searchBox(birds)).toHaveAccessibleName('Search rows');
  await expect(searchBox(hides)).toHaveAttribute('placeholder', 'Search rows');
  await expect(searchBox(hides)).toHaveAccessibleName('Search rows of Table 1: Bird hides along the marsh.');
});

test('the count says how many rows show, and a screen reader hears it change', async ({ page }) => {
  const { birds, hides } = tables(page);
  await expect(count(birds)).toHaveText('11 of 11 rows');
  await expect(count(hides)).toHaveText('3 of 3 rows');

  await searchBox(birds).fill('waders');
  await expect(count(birds)).toHaveText('4 of 11 rows');
  // The other table's count is its own.
  await expect(count(hides)).toHaveText('3 of 3 rows');
});

test('the search matches a substring of any cell, in any case', async ({ page }) => {
  const { birds } = tables(page);
  // Heron is in a bird's name, a family and a station.
  const herons = [['Redshank'], ['Teal'], ['Little Egret', 'Grey Heron']];

  await searchBox(birds).fill('hERON');
  await expect.poll(shown(birds)).toEqual(herons);
  await expect(count(birds)).toHaveText('4 of 11 rows');

  await searchBox(birds).fill('eron');
  await expect.poll(shown(birds)).toEqual(herons);

  // A number is text like any other.
  await searchBox(birds).fill('12');
  await expect.poll(shown(birds)).toEqual([['Dunlin'], null, null]);
});

test('spaces around a search do not count, and a search does not run across cells', async ({ page }) => {
  const { birds } = tables(page);
  await searchBox(birds).fill('  dunlin ');
  await expect.poll(shown(birds)).toEqual([['Dunlin'], null, null]);

  await searchBox(birds).fill('Curlew Waders');
  await expect.poll(shown(birds)).toEqual([null, null, null]);
  await expect(count(birds)).toHaveText('0 of 11 rows');
});

test('row groups that a search empties hide, and come back when the search is cleared', async ({ page }) => {
  const { birds } = tables(page);
  await searchBox(birds).fill('waders');
  await expect.poll(shown(birds)).toEqual([allBirds[0], null, null]);

  await searchBox(birds).fill('');
  await expect.poll(shown(birds)).toEqual(allBirds);
  await expect(count(birds)).toHaveText('11 of 11 rows');
});

test('sorting still works on a searched table, and the search stays applied', async ({ page }) => {
  const { birds } = tables(page);
  const header = birds.locator('th', { hasText: 'Bird' });
  await searchBox(birds).fill('north');
  await expect.poll(shown(birds)).toEqual([['Curlew', 'Dunlin'], null, ['Little Egret', 'Black-headed Gull']]);

  await header.click();
  await expect(header).toHaveAttribute('aria-sort', 'ascending');
  await expect.poll(shown(birds)).toEqual([['Curlew', 'Dunlin'], null, ['Black-headed Gull', 'Little Egret']]);
  await expect(count(birds)).toHaveText('4 of 11 rows');

  await header.click();
  await expect(header).toHaveAttribute('aria-sort', 'descending');
  await expect.poll(shown(birds)).toEqual([['Dunlin', 'Curlew'], null, ['Little Egret', 'Black-headed Gull']]);

  // sortable replaced every row group with a sorted copy, and a new search
  // reaches the copies.
  await searchBox(birds).fill('heron');
  await expect.poll(shown(birds)).toEqual([['Redshank'], ['Teal'], ['Little Egret', 'Grey Heron']]);

  await searchBox(birds).fill('');
  await expect.poll(shown(birds)).toEqual([
    ['Redshank', 'Grey Plover', 'Dunlin', 'Curlew'],
    ['Wigeon', 'Teal', 'Shelduck', 'Brent Goose'],
    ['Little Egret', 'Grey Heron', 'Black-headed Gull'],
  ]);
});

test('the search box comes first in its toolbar\'s tab order, right before the Filters button', async ({ page }) => {
  const { birds } = tables(page);
  await searchBox(birds).focus();
  await page.keyboard.type('gull');
  await expect.poll(shown(birds)).toEqual([['Grey Plover'], null, ['Black-headed Gull']]);

  // tests/filters.spec.ts checks that the header cells come after the button.
  const filters = before(birds).getByRole('button', { name: /^Filters/ });
  await page.keyboard.press('Tab');
  await expect(filters).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await expect(searchBox(birds)).toBeFocused();
});

/** What src/js/lib/tables.js exports, as the slot-order test uses it. */
type TablesLib = { toolbarSlot: (table: Element, name: string) => HTMLElement };

/**
 * Puts src/js/lib/tables.js on the page as window.tablesLib, bundled with
 * esbuild as the build bundles it, so that a test can call it as a feature
 * module would. It finds a toolbar by its place before the table, so it
 * shares the toolbars that the theme's own copy made.
 */
async function loadTablesLib(page: Page) {
  const { outputFiles } = await esbuild.build({
    stdin: { contents: 'export * from \'./src/js/lib/tables.js\';', resolveDir: fileURLToPath(new URL('..', import.meta.url)) },
    bundle: true,
    write: false,
    format: 'iife',
    globalName: 'tablesLib',
  });
  await page.addScriptTag({ content: outputFiles[0].text });
}

/** The slots in the toolbar before a table, in their order on the page. */
function slots(table: Locator) {
  return before(table).evaluate((tools) => [...tools.children].map((slot) => (slot as HTMLElement).dataset.slot));
}

test('the toolbar\'s slots keep the order search, filters, count, whichever a feature asks for first', async ({ page }) => {
  await loadTablesLib(page);
  const { birds, stations } = tables(page);

  // The page's own features made the birds table's slots when it loaded,
  // and the search box and its count went in slots of their own.
  await birds.evaluate((table) => (window as unknown as { tablesLib: TablesLib }).tablesLib.toolbarSlot(table, 'filters'));
  expect(await slots(birds)).toEqual(['search', 'filters', 'count']);
  await expect(before(birds).locator('[data-slot="search"]').getByRole('searchbox')).toHaveCount(1);
  await expect(before(birds).locator('[data-slot="count"]').getByRole('status')).toHaveCount(1);

  // A table with no toolbar yet, asked for its slots in reverse order.
  const same = await stations.evaluate((table) => {
    const { toolbarSlot } = (window as unknown as { tablesLib: TablesLib }).tablesLib;
    const count = toolbarSlot(table, 'count');
    const filters = toolbarSlot(table, 'filters');
    const search = toolbarSlot(table, 'search');
    return toolbarSlot(table, 'count') === count && toolbarSlot(table, 'filters') === filters && toolbarSlot(table, 'search') === search;
  });
  expect(same, 'a second request returns the same slot').toBe(true);
  expect(await slots(stations)).toEqual(['search', 'filters', 'count']);
  await expect(page.locator('.table-tools')).toHaveCount(3);

  const error = await stations.evaluate((table) => {
    try {
      (window as unknown as { tablesLib: TablesLib }).tablesLib.toolbarSlot(table, 'other');
      return '';
    } catch (thrown) {
      return (thrown as Error).message;
    }
  });
  expect(error).toBe('A table\'s toolbar has no slot called other');
});

/** The background colour of each row on screen, in each row group that shows. */
function stripes(table: Locator) {
  return table.evaluate((element) => [...(element as HTMLTableElement).tBodies]
    .filter((body) => body.checkVisibility())
    .map((body) => [...body.rows].filter((row) => row.checkVisibility()).map((row) => getComputedStyle(row).backgroundColor)));
}

/** The top border of each row group that shows. */
function groupRules(table: Locator) {
  return table.evaluate((element) => [...(element as HTMLTableElement).tBodies]
    .filter((body) => body.checkVisibility())
    .map((body) => {
      const style = getComputedStyle(body);
      return `${style.borderTopWidth} ${style.borderTopStyle}`;
    }));
}

test('the rows that show keep alternating stripes', async ({ page }) => {
  const { birds } = tables(page);
  const [[plainRow, stripedRow]] = await stripes(birds);
  expect(plainRow).not.toBe(stripedRow);

  // Dunlin and Black-headed Gull are the third rows of their groups, which
  // are not striped while every row shows.
  await searchBox(birds).fill('north');
  await expect.poll(shown(birds)).toEqual([['Curlew', 'Dunlin'], null, ['Little Egret', 'Black-headed Gull']]);
  expect(await stripes(birds)).toEqual([[plainRow, stripedRow], [plainRow, stripedRow]]);
});

test('no heavier rule sits above the first row group that shows', async ({ page }) => {
  const { birds } = tables(page);
  const none = '0px none';
  const heavier = '2px solid';
  expect(await groupRules(birds)).toEqual([none, heavier, heavier]);

  await searchBox(birds).fill('saltings');
  await expect.poll(shown(birds)).toEqual([null, ['Brent Goose', 'Wigeon'], null]);
  expect(await groupRules(birds)).toEqual([none]);

  // A group after one that shows keeps its rule, past a hidden group too.
  await searchBox(birds).fill('gull');
  await expect.poll(shown(birds)).toEqual([['Grey Plover'], null, ['Black-headed Gull']]);
  expect(await groupRules(birds)).toEqual([none, heavier]);
});

for (const colorScheme of ['light', 'dark'] as const) {
  test(`in ${colorScheme} mode a searched table matches its baseline`, async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.emulateMedia({ colorScheme });
    const { birds } = tables(page);
    // The search box keeps its focus ring, and two row groups are left with
    // rows that were not next to each other.
    await searchBox(birds).fill('north');
    await expect.poll(shown(birds)).toEqual([['Curlew', 'Dunlin'], null, ['Little Egret', 'Black-headed Gull']]);
    const section = page.locator('.outline-2', { has: birds });
    await expect(section).toHaveScreenshot(`searched-${colorScheme}.png`);
  });
}
