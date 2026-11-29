// The column filters on tables with a search box (decision 6, and Routine
// choices, Q22 and Q26), checked on the filters sample page. sortable sorts a
// moment after a click, so every check on the rows waits for them with
// expect.poll.

import { type Locator, type Page } from '@playwright/test';
import { expect, test } from './fixtures';

function tables(page: Page) {
  const withHeader = (text: string) => page.locator('table', { has: page.locator('th', { hasText: new RegExp(`^${text}$`) }) });
  return {
    kit: withHeader('Condition'),
    rings: withHeader('Ring'),
    numbers: withHeader('Counts as'),
  };
}

/** The element right before a table, where its search box and Filters button sit. */
function toolbar(table: Locator) {
  return table.locator('xpath=preceding-sibling::*[1]');
}

function searchBox(table: Locator) {
  return toolbar(table).getByRole('searchbox');
}

function filtersButton(table: Locator) {
  return toolbar(table).getByRole('button', { name: /^Filters/ });
}

function count(table: Locator) {
  return toolbar(table).getByRole('status');
}

/** The row of filters under a table's header row. */
function filterRow(table: Locator) {
  return table.locator('thead > tr.table-filters');
}

/** Every control in a table's filter row, in column order. */
function filterControls(table: Locator) {
  return filterRow(table).locator('input, select');
}

/** The filter for the column whose header is `header`. */
function filter(table: Locator, header: string) {
  return table.getByLabel(`Filter ${header}`, { exact: true });
}

function header(table: Locator, text: string) {
  return table.locator('thead th', { hasText: new RegExp(`^${text}$`) });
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

/** Every item in the kit table, in each row group, as the Org file lists them. */
const allKit = [
  ['Tide gauge', 'Staff gauge', 'Pressure logger', 'Rain logger R2'],
  ['Marker post', 'Buoy marker', 'Mooring rope', 'Throw line'],
  ['Mist net', 'Hand net', 'Quadrat frame', '10-pin quadrat'],
];

/** The rings from SR-<first> to SR-<last>, the first cells of the rings table's rows. */
function rings(first: number, last: number) {
  return Array.from({ length: last - first + 1 }, (_, index) => `SR-${first + index}`);
}

/** Types `text` into the filter for a column, and checks the rows that show. */
async function expectFiltered(table: Locator, column: string, text: string, rows: (string[] | null)[]) {
  await filter(table, column).fill(text);
  await expect.poll(shown(table), `${column} filtered by ${JSON.stringify(text)}`).toEqual(rows);
}

test.describe('on the search page', () => {
  test.beforeEach(async ({ openSample }) => {
    await openSample('search');
  });

  test('a table with a search box gets a Filters button and a filter row, and other tables do not', async ({ page }) => {
    const withHeader = (text: string) => page.locator('table', { has: page.locator('th', { hasText: text }) });
    // A long table and a short one marked filterable have a search box.
    for (const text of ['Family', 'Visits']) {
      await expect(filtersButton(withHeader(text))).toHaveCount(1);
      await expect(filterRow(withHeader(text))).toHaveCount(1);
    }
    // A table with 10 rows and a long one marked plain have none.
    for (const text of ['Coast', 'Force']) {
      await expect(filterRow(withHeader(text))).toHaveCount(0);
    }
    await expect(page.getByRole('button', { name: /^Filters/ })).toHaveCount(2);
  });
});

test.describe('on the filters page', () => {
  test.beforeEach(async ({ openSample }) => {
    await openSample('filters');
  });

  test('the filter row starts closed, and the Filters button opens and closes it', async ({ page }) => {
    const { kit } = tables(page);
    const button = filtersButton(kit);
    await expect(button).toHaveText('Filters');
    await expect(button).toHaveAttribute('aria-expanded', 'false');
    await expect(filterRow(kit)).toBeHidden();
    // The button names the row that it opens.
    const id = await filterRow(kit).getAttribute('id');
    expect(id).toBeTruthy();
    await expect(button).toHaveAttribute('aria-controls', id!);

    await button.click();
    await expect(button).toHaveAttribute('aria-expanded', 'true');
    await expect(filterRow(kit)).toBeVisible();
    await expect(filterControls(kit)).toHaveCount(6);

    await button.click();
    await expect(button).toHaveAttribute('aria-expanded', 'false');
    await expect(filterRow(kit)).toBeHidden();
    // The other table's row is its own.
    await expect(filtersButton(tables(page).rings)).toHaveAttribute('aria-expanded', 'false');
  });

  test('the filter row sits under the header row, where sortable does not treat it as a header', async ({ page }) => {
    const { kit } = tables(page);
    await filtersButton(kit).click();
    // Its cells are <td>, never <th>, and it comes after the header row.
    await expect(filterRow(kit).locator('th')).toHaveCount(0);
    expect(await kit.evaluate((table) => [...(table as HTMLTableElement).tHead!.rows].map((row) => row.className)))
      .toEqual(['', 'table-filters']);
    // A click on a filter does not sort.
    await filter(kit, 'Kind').click();
    await page.keyboard.press('Escape');
    await filter(kit, 'Stock').click();
    await expect(kit.locator('th[aria-sort]')).toHaveCount(0);
  });

  test('a column with few values gets a dropdown of them, and every other column gets a text box', async ({ page }) => {
    const { kit, rings: ringsTable } = tables(page);
    await filtersButton(kit).click();
    await filtersButton(ringsTable).click();
    const options = (control: Locator) => control.locator('option').allTextContents();

    // Kind has 6 values in 12 rows, exactly half, so it gets a dropdown.
    await expect(kit.getByRole('combobox', { name: 'Filter Kind' })).toHaveCount(1);
    expect(await options(filter(kit, 'Kind'))).toEqual(['All', 'Gauge', 'Logger', 'Marker', 'Net', 'Quadrat', 'Rope']);
    // Empty cells are not a value.
    expect(await options(filter(kit, 'Condition'))).toEqual(['All', 'Good', 'Repair', 'Worn']);
    // Store has 7 values in 12 rows, more than half, and Item has 12.
    await expect(kit.getByRole('textbox', { name: 'Filter Store' })).toHaveCount(1);
    await expect(kit.getByRole('textbox', { name: 'Filter Item' })).toHaveCount(1);
    await expect(kit.getByRole('combobox')).toHaveCount(2);

    // Site has 10 values in 22 rows, as many as a dropdown takes.
    await expect(ringsTable.getByRole('combobox', { name: 'Filter Site' })).toHaveCount(1);
    expect(await options(filter(ringsTable, 'Site'))).toHaveLength(11);
    // Bird has 11 values in 22 rows: no more than half, but one too many.
    await expect(ringsTable.getByRole('textbox', { name: 'Filter Bird' })).toHaveCount(1);
    await expect(ringsTable.getByRole('combobox', { name: 'Filter Age' })).toHaveCount(1);
  });

  test('a dropdown shows the rows whose cell holds the value picked', async ({ page }) => {
    const { kit } = tables(page);
    await filtersButton(kit).click();
    await expect(filter(kit, 'Condition')).toHaveValue('');

    await filter(kit, 'Condition').selectOption('Good');
    await expect.poll(shown(kit)).toEqual([['Tide gauge', 'Pressure logger'], ['Marker post', 'Throw line'], ['Quadrat frame']]);

    await filter(kit, 'Condition').selectOption('All');
    await expect.poll(shown(kit)).toEqual(allKit);
  });

  test('a text box matches a substring in any case, and a text column takes no comparisons', async ({ page }) => {
    const { kit } = tables(page);
    await filtersButton(kit).click();
    await expect(filter(kit, 'Item')).toHaveAttribute('placeholder', 'Filter');
    await expect(filter(kit, 'Store')).toHaveAttribute('placeholder', 'Filter');

    await expectFiltered(kit, 'Item', 'NET', [null, null, ['Mist net', 'Hand net']]);
    await expectFiltered(kit, 'Item', '', allKit);
    await expectFiltered(kit, 'Store', '  shed ', [['Tide gauge'], null, ['Mist net', 'Hand net']]);
    await expectFiltered(kit, 'Store', '', allKit);
    // Two of Item's 12 cells hold a number, so it is not a number column.
    await expectFiltered(kit, 'Item', '>1', [null, null, null]);
    await expectFiltered(kit, 'Item', '', allKit);
  });

  test('a number column takes every comparison and the range form', async ({ page }) => {
    const { kit } = tables(page);
    await filtersButton(kit).click();
    await expect(filter(kit, 'Stock')).toHaveAttribute('placeholder', 'e.g. >100');

    await expectFiltered(kit, 'Stock', '>100', [null, ['Marker post', 'Throw line'], null]);
    await expectFiltered(kit, 'Stock', '>=100', [['Pressure logger'], ['Marker post', 'Throw line'], null]);
    await expectFiltered(kit, 'Stock', '<3', [['Rain logger R2'], null, ['Mist net']]);
    await expectFiltered(kit, 'Stock', '<=3', [['Tide gauge', 'Rain logger R2'], null, ['Mist net']]);
    await expectFiltered(kit, 'Stock', '10..20', [['Staff gauge'], ['Mooring rope'], null]);
    // Both ends of a range count, in either order, and spaces do not.
    await expectFiltered(kit, 'Stock', '20..10', [['Staff gauge'], ['Mooring rope'], null]);
    await expectFiltered(kit, 'Stock', ' 10 .. 20 ', [['Staff gauge'], ['Mooring rope'], null]);
    await expectFiltered(kit, 'Stock', '> 100', [null, ['Marker post', 'Throw line'], null]);
    // A thousands separator is part of the number, in a cell and in a filter.
    await expectFiltered(kit, 'Stock', '>1000', [null, ['Marker post'], null]);
    await expectFiltered(kit, 'Stock', '>1,000', [null, ['Marker post'], null]);
  });

  test('a number filter tests the first number in each cell', async ({ page }) => {
    const { kit } = tables(page);
    await filtersButton(kit).click();
    await expect(filter(kit, 'Size')).toHaveAttribute('placeholder', 'e.g. >100');

    // 2 x 300 mm counts as 2, so it is not over 100, and it is 2 or less.
    await expectFiltered(kit, 'Size', '>100', [['Rain logger R2'], ['Marker post'], null]);
    await expectFiltered(kit, 'Size', '<=2', [['Tide gauge', 'Staff gauge'], ['Buoy marker'], ['Quadrat frame', '10-pin quadrat']]);
    await expectFiltered(kit, 'Size', '1..2', [['Tide gauge', 'Staff gauge'], null, ['Quadrat frame', '10-pin quadrat']]);
  });

  test('other input in a number column matches as a substring', async ({ page }) => {
    const { kit } = tables(page);
    await filtersButton(kit).click();
    // A bare number is a substring, so 10 finds 100 and 101.
    await expectFiltered(kit, 'Stock', '10', [['Pressure logger'], ['Throw line'], null]);
    await expectFiltered(kit, 'Stock', '=12', [null, null, null]);
    await expectFiltered(kit, 'Stock', '>abc', [null, null, null]);
    await expectFiltered(kit, 'Stock', '', allKit);
    await expectFiltered(kit, 'Size', 'X 300', [['Tide gauge'], null, null]);
  });

  test('a minus sign counts, but not a dash after a letter', async ({ page }) => {
    const { rings: ringsTable } = tables(page);
    await filtersButton(ringsTable).click();
    await expectFiltered(ringsTable, 'Weight change (g)', '<0', [
      ['SR-202', 'SR-205', 'SR-207', 'SR-209', 'SR-212', 'SR-214', 'SR-217', 'SR-220', 'SR-222'],
    ]);
    await expectFiltered(ringsTable, 'Weight change (g)', '-2..-1', [['SR-205', 'SR-209', 'SR-222']]);
    await expectFiltered(ringsTable, 'Weight change (g)', '', [rings(201, 222)]);
    // SR-204 counts as 204, not minus 204.
    await expectFiltered(ringsTable, 'Ring', '<=205', [rings(201, 205)]);
    await expectFiltered(ringsTable, 'Ring', '>220', [rings(221, 222)]);
  });

  test('each cell counts as the number that its row says', async ({ page }) => {
    const { numbers } = tables(page);
    await filtersButton(numbers).click();
    const rows = await numbers.locator('tbody tr').evaluateAll((trs) => trs.map(
      (tr) => [...(tr as HTMLTableRowElement).cells].map((cell) => cell.textContent!.trim()),
    ));
    expect(rows).toHaveLength(10);
    // A range from a number to itself finds the cells that count as it.
    for (const [label, , countsAs] of rows) {
      await filter(numbers, 'Cell').fill(`${countsAs}..${countsAs}`);
      await expect.poll(async () => (await shown(numbers)())[0], `${label} counts as ${countsAs}`).toContain(label);
    }
  });

  test('a number is read with any sign, with no zero before its point, and with real thousands separators only', async ({ page }) => {
    const { numbers } = tables(page);
    await filtersButton(numbers).click();
    // - and the Unicode minus sign − both make a number negative, in a cell and in a filter.
    await expectFiltered(numbers, 'Cell', '<0', [['A minus sign', 'A Unicode minus sign']]);
    await expectFiltered(numbers, 'Cell', '<−3', [['A minus sign', 'A Unicode minus sign']]);
    // A plus sign is taken in a filter, as it is in a cell.
    await expectFiltered(numbers, 'Cell', '>+5', [['A dash after a letter', 'A plus sign', 'A thousands separator']]);
    await expectFiltered(numbers, 'Cell', '+12..+12', [['A plus sign']]);
    // .5 counts as 0.5, but No.5 counts as 5, because a letter comes before its point.
    await expectFiltered(numbers, 'Cell', '<1', [['A minus sign', 'A Unicode minus sign', 'A decimal with no zero']]);
    await expectFiltered(numbers, 'Cell', '.5..1', [['A decimal with no zero', 'A comma before four digits']]);
    // ...5 counts as 5 too, because a point right after another point starts no number.
    await expectFiltered(numbers, 'Cell', '5..5', [['A decimal after a letter', 'Three dots before a digit']]);
    // So 10...20, a range with a dot too many, is no range from 0.2 to 10, and
    // matches as a substring, as ...5 does.
    await expectFiltered(numbers, 'Cell', '10...20', [null]);
    await expectFiltered(numbers, 'Cell', '...5', [['Three dots before a digit']]);
    // 1,2000 counts as 1: a comma separates thousands only before exactly three digits.
    await expectFiltered(numbers, 'Cell', '>1000', [['A thousands separator']]);
  });

  test('a filter whose column has no header text is named for its place', async ({ page }) => {
    const { numbers } = tables(page);
    await filtersButton(numbers).click();
    await expect(filterControls(numbers)).toHaveCount(3);
    await expect(filterControls(numbers).nth(0)).toHaveAccessibleName('Filter column 1');
    await expect(filterControls(numbers).nth(1)).toHaveAccessibleName('Filter Cell');
    await expect(filterControls(numbers).nth(2)).toHaveAccessibleName('Filter Counts as');
    await expectFiltered(numbers, 'column 1', 'sign', [['A minus sign', 'A Unicode minus sign', 'A plus sign']]);
  });

  test('the search box and the filters combine, and the count says how many rows they leave', async ({ page }) => {
    const { kit } = tables(page);
    await filtersButton(kit).click();
    await searchBox(kit).fill('north');
    await expect.poll(shown(kit)).toEqual([['Tide gauge'], null, ['Hand net']]);
    await expect(count(kit)).toHaveText('2 of 12 rows');

    await filter(kit, 'Kind').selectOption('Net');
    await expect.poll(shown(kit)).toEqual([null, null, ['Hand net']]);
    await expect(count(kit)).toHaveText('1 of 12 rows');

    await searchBox(kit).fill('');
    await expect.poll(shown(kit)).toEqual([null, null, ['Mist net', 'Hand net']]);
    await expect(count(kit)).toHaveText('2 of 12 rows');

    // Every filter must match: each one added leaves fewer rows.
    await filter(kit, 'Condition').selectOption('Repair');
    await filter(kit, 'Stock').fill('<10');
    await expect.poll(shown(kit)).toEqual([null, null, ['Mist net']]);
    await expect(count(kit)).toHaveText('1 of 12 rows');
    await filter(kit, 'Stock').fill('>10');
    await expect.poll(shown(kit)).toEqual([null, null, null]);
    await expect(count(kit)).toHaveText('0 of 12 rows');

    // Row groups that the filters emptied come back.
    await filter(kit, 'Stock').fill('<10');
    await filter(kit, 'Kind').selectOption('All');
    await expect.poll(shown(kit)).toEqual([null, ['Buoy marker'], ['Mist net']]);
    await expect(count(kit)).toHaveText('2 of 12 rows');
  });

  test('while the row is closed, the Filters button shows how many filters are active', async ({ page }) => {
    const { kit } = tables(page);
    const button = filtersButton(kit);
    await button.click();
    await filter(kit, 'Kind').selectOption('Rope');
    await filter(kit, 'Stock').fill('>10');
    await expect(button).toHaveText('Filters');

    // The filters stay applied while the row is closed.
    await button.click();
    await expect(button).toHaveText('Filters (2)');
    await expect(button).toHaveAccessibleName('Filters (2)');
    await expect.poll(shown(kit)).toEqual([null, ['Mooring rope', 'Throw line'], null]);
    await expect(count(kit)).toHaveText('2 of 12 rows');

    // A text box that holds only spaces is not an active filter.
    await button.click();
    await expect(button).toHaveText('Filters');
    await filter(kit, 'Stock').fill('   ');
    await button.click();
    await expect(button).toHaveText('Filters (1)');

    await button.click();
    await filter(kit, 'Kind').selectOption('All');
    await button.click();
    await expect(button).toHaveText('Filters');
    await expect.poll(shown(kit)).toEqual(allKit);
  });

  test('the filters stay applied when the table sorts', async ({ page }) => {
    const { kit } = tables(page);
    await filtersButton(kit).click();
    await filter(kit, 'Kind').selectOption('Rope');
    await expect.poll(shown(kit)).toEqual([null, ['Mooring rope', 'Throw line'], null]);

    const stock = header(kit, 'Stock');
    await stock.click();
    await expect(stock).toHaveAttribute('aria-sort', 'ascending');
    await stock.click();
    await expect(stock).toHaveAttribute('aria-sort', 'descending');
    await expect.poll(shown(kit)).toEqual([null, ['Throw line', 'Mooring rope'], null]);

    // sortable replaced every row group with a sorted copy, and a new filter reaches the copies.
    await filter(kit, 'Kind').selectOption('Gauge');
    await expect.poll(shown(kit)).toEqual([['Staff gauge', 'Tide gauge'], null, null]);
  });

  test('every filter control is named for its column', async ({ page }) => {
    const { kit, rings: ringsTable } = tables(page);
    const names = {
      kit: ['Filter Item', 'Filter Kind', 'Filter Store', 'Filter Size', 'Filter Stock', 'Filter Condition'],
      rings: ['Filter Ring', 'Filter Bird', 'Filter Site', 'Filter Age', 'Filter Weight change (g)'],
    };
    for (const [table, expected] of [[kit, names.kit], [ringsTable, names.rings]] as const) {
      await filtersButton(table).click();
      await expect(filterControls(table)).toHaveCount(expected.length);
      for (const [index, name] of expected.entries()) {
        await expect(filterControls(table).nth(index)).toHaveAccessibleName(name);
      }
    }
  });

  test('the Filters button comes between the search box and the header cells, and works from the keyboard', async ({ page }) => {
    const { kit } = tables(page);
    const button = filtersButton(kit);
    await searchBox(kit).focus();
    await page.keyboard.press('Tab');
    await expect(button).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(header(kit, 'Item')).toBeFocused();
    await page.keyboard.press('Shift+Tab');
    await expect(button).toBeFocused();

    await page.keyboard.press('Enter');
    await expect(button).toHaveAttribute('aria-expanded', 'true');
    await expect(filterRow(kit)).toBeVisible();
    await expect(button).toBeFocused();
    await page.keyboard.press(' ');
    await expect(button).toHaveAttribute('aria-expanded', 'false');
    await expect(filterRow(kit)).toBeHidden();
  });

  test('the toolbar reads in the order that it shows: search box, Filters button, count', async ({ page }) => {
    const { kit } = tables(page);
    // Elements in document order, which a screen reader follows, with where each one starts on screen.
    const parts = await toolbar(kit).evaluate((tools) => [...tools.querySelectorAll('input, button, [role="status"]')].map((element) => ({
      part: element.matches('input') ? 'search box' : element.matches('button') ? 'Filters button' : 'count',
      left: element.getBoundingClientRect().left,
    })));
    expect(parts.map(({ part }) => part)).toEqual(['search box', 'Filters button', 'count']);
    const lefts = parts.map(({ left }) => left);
    expect(lefts, 'each part shows right of the one before').toEqual([...lefts].sort((a, b) => a - b));
  });

  test('every filter opts out of form restoring, so a reload shows no filter that the rows do not apply', async ({ page }) => {
    const { kit } = tables(page);
    await filtersButton(kit).click();
    // Firefox puts back form values on a reload without firing input, so a
    // dropdown it restored would show a filter that hides no rows.
    const controls = filterControls(kit);
    for (let index = 0; index < await controls.count(); index += 1) {
      await expect(controls.nth(index)).toHaveAttribute('autocomplete', 'off');
    }

    await filter(kit, 'Kind').selectOption('Rope');
    await filter(kit, 'Stock').fill('>10');
    await expect.poll(shown(kit)).toEqual([null, ['Mooring rope', 'Throw line'], null]);
    await page.reload();
    await expect(filtersButton(kit)).toHaveText('Filters');
    await filtersButton(kit).click();
    await expect(filter(kit, 'Kind')).toHaveValue('');
    await expect(filter(kit, 'Stock')).toHaveValue('');
    await expect.poll(shown(kit)).toEqual(allKit);
  });

  test('the filters come after the header cells in the tab order, and work from the keyboard', async ({ page }) => {
    const { kit } = tables(page);
    await filtersButton(kit).click();
    await header(kit, 'Condition').focus();

    await page.keyboard.press('Tab');
    await expect(filter(kit, 'Item')).toBeFocused();
    await page.keyboard.type('gauge');
    await expect.poll(shown(kit)).toEqual([['Tide gauge', 'Staff gauge'], null, null]);

    // Arrow keys pick a dropdown's values in turn.
    await page.keyboard.press('Tab');
    await expect(filter(kit, 'Kind')).toBeFocused();
    await page.keyboard.press('ArrowDown');
    await expect(filter(kit, 'Kind')).toHaveValue('Gauge');
    await expect.poll(shown(kit)).toEqual([['Tide gauge', 'Staff gauge'], null, null]);
    await page.keyboard.press('ArrowDown');
    await expect(filter(kit, 'Kind')).toHaveValue('Logger');
    await expect.poll(shown(kit)).toEqual([null, null, null]);

    await page.keyboard.press('Tab');
    await expect(filter(kit, 'Store')).toBeFocused();
  });

  for (const colorScheme of ['light', 'dark'] as const) {
    test(`in ${colorScheme} mode a filtered table matches its baselines with the row open and closed`, async ({ page }) => {
      await page.setViewportSize({ width: 1280, height: 800 });
      await page.emulateMedia({ colorScheme });
      const { kit } = tables(page);
      const section = page.locator('.outline-2', { has: kit });
      await filtersButton(kit).click();
      await filter(kit, 'Kind').selectOption('Rope');
      // The Stock box keeps its focus ring.
      await filter(kit, 'Stock').fill('>10');
      await expect.poll(shown(kit)).toEqual([null, ['Mooring rope', 'Throw line'], null]);
      await page.mouse.move(0, 0);
      await expect(section).toHaveScreenshot(`open-${colorScheme}.png`);

      await filtersButton(kit).click();
      await page.mouse.move(0, 0);
      await expect(filtersButton(kit)).toHaveText('Filters (2)');
      await expect(section).toHaveScreenshot(`closed-${colorScheme}.png`);
    });
  }
});
