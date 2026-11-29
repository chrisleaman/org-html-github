// Sorting tables (decision 9 and Routine choices, Q13), checked on the sort
// sample page. sortable sorts a moment after the click, so every check on the
// rows waits for them with expect.poll.

import { readFileSync } from 'node:fs';
import { type Locator, type Page } from '@playwright/test';
import { expect, test } from './fixtures';

/** The text of one column in each row group: one array per <tbody>. */
function columnByGroup(table: Locator, index: number) {
  return () => table.locator('tbody').evaluateAll(
    (bodies, cell) => bodies.map((body) => [...(body as HTMLTableSectionElement).rows]
      .map((row) => row.cells[cell].textContent!.trim())),
    index,
  );
}

function tables(page: Page) {
  const withHeader = (text: string) => page.locator('table', { has: page.locator('th', { hasText: text }) });
  return {
    stations: withHeader('Station'),
    plain: withHeader('Symbol'),
    noHeader: page.locator('table', { has: page.locator('td', { hasText: 'High water' }) }),
  };
}

/** Where each column of the stations table sits. */
const column = { station: 0, range: 2, lowestTide: 3, records: 4, since: 5, lastVisit: 6 };

test.beforeEach(async ({ openSample }) => {
  await openSample('sort');
});

test('a table with a header row is marked sortable, in ascending order first', async ({ page }) => {
  await expect(tables(page).stations).toContainClass('sortable asc');
});

test('a header click sorts ascending, and a second click descending', async ({ page }) => {
  const { stations } = tables(page);
  const header = stations.locator('th', { hasText: 'Station' });

  await header.click();
  await expect(header).toHaveAttribute('aria-sort', 'ascending');
  await expect.poll(columnByGroup(stations, column.station)).toEqual([
    ['Gull Point', 'Heron Creek', 'North Spit'],
    ['Cormorant Rock', 'Mudflat End', 'Saltings Quay'],
  ]);

  await header.click();
  await expect(header).toHaveAttribute('aria-sort', 'descending');
  await expect.poll(columnByGroup(stations, column.station)).toEqual([
    ['North Spit', 'Heron Creek', 'Gull Point'],
    ['Saltings Quay', 'Mudflat End', 'Cormorant Rock'],
  ]);
});

test('numbers sort as numbers, negative and decimal ones too', async ({ page }) => {
  const { stations } = tables(page);

  await stations.locator('th', { hasText: 'Records' }).click();
  // As text, 1200 would come before 9.
  await expect.poll(columnByGroup(stations, column.records)).toEqual([
    ['9', '100', '1200'],
    ['12', '45', '3000'],
  ]);

  await stations.locator('th', { hasText: 'Lowest tide' }).click();
  await expect.poll(columnByGroup(stations, column.lowestTide)).toEqual([
    ['-0.45', '-0.3', '0.2'],
    ['-0.6', '-0.1', '0.05'],
  ]);
});

test('ISO dates sort in date order', async ({ page }) => {
  const { stations } = tables(page);
  await stations.locator('th', { hasText: 'Since' }).click();
  await expect.poll(columnByGroup(stations, column.since)).toEqual([
    ['2019-04-02', '2021-01-15', '2025-11-30'],
    ['2018-09-21', '2023-06-09', '2024-02-28'],
  ]);
});

test('Org timestamps sort by date and time, active and inactive ones together', async ({ page }) => {
  const { stations } = tables(page);
  const header = stations.locator('th', { hasText: 'Last visit' });

  // As text, every inactive [...] timestamp would come before every active <...> one.
  await header.click();
  await expect.poll(columnByGroup(stations, column.lastVisit)).toEqual([
    ['<2026-01-20 Tue>', '<2026-02-11 Wed 09:30>', '[2026-03-05 Thu]'],
    ['<2025-12-08 Mon>', '[2026-01-09 Fri]', '[2026-03-30 Mon]'],
  ]);

  await header.click();
  await expect.poll(columnByGroup(stations, column.lastVisit)).toEqual([
    ['[2026-03-05 Thu]', '<2026-02-11 Wed 09:30>', '<2026-01-20 Tue>'],
    ['[2026-03-30 Mon]', '[2026-01-09 Fri]', '<2025-12-08 Mon>'],
  ]);
});

test('each row group sorts on its own and keeps its rows', async ({ page }) => {
  const { stations } = tables(page);
  const before = await columnByGroup(stations, column.station)();

  await stations.locator('th', { hasText: 'Range (m)' }).click();
  await expect.poll(columnByGroup(stations, column.range)).toEqual([
    ['2.4', '3.75', '10.1'],
    ['0.85', '1.2', '4.6'],
  ]);
  const after = await columnByGroup(stations, column.station)();
  expect(after).toHaveLength(before.length);
  expect(after.map((group) => [...group].sort())).toEqual(before.map((group) => [...group].sort()));
});

test('only the sorted column carries aria-sort', async ({ page }) => {
  const { stations } = tables(page);
  await expect(stations.locator('th[aria-sort]')).toHaveCount(0);

  await stations.locator('th', { hasText: 'Station' }).click();
  await stations.locator('th', { hasText: 'Records' }).click();
  await expect(stations.locator('th[aria-sort]')).toHaveCount(1);
  await expect(stations.locator('th', { hasText: 'Records' })).toHaveAttribute('aria-sort', 'ascending');
});

test('header cells are in the tab order and sort on Enter', async ({ page }) => {
  const { stations } = tables(page);
  const first = stations.locator('th', { hasText: 'Station' });
  const second = stations.locator('th', { hasText: 'Coast' });

  // Nothing on the page comes before the first table in the tab order.
  await page.keyboard.press('Tab');
  await expect(first).toBeFocused();
  await expect(first).toHaveAccessibleName('Click to sort table by Station in ascending order');

  await page.keyboard.press('Enter');
  await expect(first).toHaveAttribute('aria-sort', 'ascending');
  await expect.poll(columnByGroup(stations, column.station)).toEqual([
    ['Gull Point', 'Heron Creek', 'North Spit'],
    ['Cormorant Rock', 'Mudflat End', 'Saltings Quay'],
  ]);
  await expect(first).toHaveAccessibleName('Click to sort table by Station in descending order');

  await page.keyboard.press('Enter');
  await expect(first).toHaveAttribute('aria-sort', 'descending');
  await expect.poll(columnByGroup(stations, column.station)).toEqual([
    ['North Spit', 'Heron Creek', 'Gull Point'],
    ['Saltings Quay', 'Mudflat End', 'Cormorant Rock'],
  ]);

  await page.keyboard.press('Tab');
  await expect(second).toBeFocused();
});

test('a header cell sorts on Space too, and the page does not scroll', async ({ page }) => {
  const { stations } = tables(page);
  const header = stations.locator('th', { hasText: 'Station' });
  await page.keyboard.press('Tab');
  await expect(header).toBeFocused();
  const scrollY = await page.evaluate(() => window.scrollY);

  await page.keyboard.press('Space');
  await expect(header).toHaveAttribute('aria-sort', 'ascending');
  await expect.poll(columnByGroup(stations, column.station)).toEqual([
    ['Gull Point', 'Heron Creek', 'North Spit'],
    ['Cormorant Rock', 'Mudflat End', 'Saltings Quay'],
  ]);

  await page.keyboard.press('Space');
  await expect(header).toHaveAttribute('aria-sort', 'descending');
  // Space scrolls the page smoothly, so wait for a scroll that would have
  // started before checking that none did.
  await page.waitForTimeout(500);
  expect(await page.evaluate(() => window.scrollY)).toBe(scrollY);
});

test('a table marked plain does not sort', async ({ page }) => {
  const { plain } = tables(page);
  const unsorted = await columnByGroup(plain, 0)();
  // The theme's JS added no class.
  await expect(plain).toHaveClass('plain');

  const header = plain.locator('th', { hasText: 'Unit' });
  await header.click();
  await expect(header).not.toHaveAttribute('aria-sort');
  await expect(header).not.toHaveAttribute('tabindex');
  // sortable sorts 1 ms after a click, so wait well past that before checking
  // that no row moved.
  await page.waitForTimeout(100);
  expect(await columnByGroup(plain, 0)()).toEqual(unsorted);
});

test('in a table with two header rows, only the first row is focusable, labelled and sorts', async ({ page }) => {
  const gauges = page.locator('table', { has: page.locator('th', { hasText: 'Gauge' }) });
  const firstRow = gauges.locator('thead tr:nth-child(1) th');
  const secondRow = gauges.locator('thead tr:nth-child(2) th');
  const depth = firstRow.filter({ hasText: 'Depth' });
  const minutes = secondRow.filter({ hasText: 'min' });
  const sortedByDepth = [['2.8', '4.5', '12']];

  for (const cell of await firstRow.all()) {
    await expect(cell).toHaveAttribute('tabindex', '0');
    await expect(cell).toHaveAttribute('aria-label', /^Click to sort table by /);
  }
  for (const cell of await secondRow.all()) {
    await expect(cell).toHaveAttribute('tabindex', '-1');
    await expect(cell).not.toHaveAttribute('aria-label');
  }

  // Tab leaves the table after the first row's last cell.
  await firstRow.filter({ hasText: 'Interval' }).focus();
  await page.keyboard.press('Tab');
  await expect(gauges.locator(':focus')).toHaveCount(0);

  await depth.click();
  await expect.poll(columnByGroup(gauges, 1)).toEqual(sortedByDepth);

  // A click, Enter or Space on a second-row cell changes nothing.
  await minutes.click();
  await page.keyboard.press('Enter');
  await page.keyboard.press('Space');
  // sortable sorts 1 ms after a click, so wait well past that before checking
  // that no row moved.
  await page.waitForTimeout(100);
  await expect(gauges.locator('th[aria-sort]')).toHaveCount(1);
  await expect(depth).toHaveAttribute('aria-sort', 'ascending');
  expect(await columnByGroup(gauges, 1)()).toEqual(sortedByDepth);
});

test('a table with no header row stays plain', async ({ page }) => {
  const { noHeader } = tables(page);
  await expect(noHeader.locator('thead')).toHaveCount(0);
  await expect(noHeader).not.toHaveClass(/sortable/);
  await expect(noHeader.locator('[tabindex]')).toHaveCount(0);
});

test('an indicator takes no room, so no header cell grows or moves when one shows', async ({ page }) => {
  // At phone width the header cells are narrow, so an indicator that took
  // room would wrap onto a line of its own.
  await page.setViewportSize({ width: 390, height: 844 });
  const { stations } = tables(page);
  // Each cell's box within the table, which scrolls sideways at this width,
  // and its text's box within the cell. An indicator on a line of its own
  // makes the cell's content taller, which moves the text up.
  const boxes = () => stations.locator('th').evaluateAll((cells) => cells.map((cell) => {
    const { offsetLeft, offsetTop, offsetWidth, offsetHeight } = cell as HTMLElement;
    const range = document.createRange();
    range.selectNodeContents(cell);
    const text = range.getBoundingClientRect();
    const box = cell.getBoundingClientRect();
    return {
      offsetLeft, offsetTop, offsetWidth, offsetHeight,
      text: { left: text.left - box.left, top: text.top - box.top, width: text.width, height: text.height },
    };
  }));
  const noIndicators = await page.addStyleTag({ content: 'table.sortable th::after { display: none !important; }' });
  const without = await boxes();
  await noIndicators.evaluate((style) => style.remove());

  await stations.locator('th', { hasText: 'Station' }).click();
  await expect(stations.locator('th', { hasText: 'Station' })).toHaveAttribute('aria-sort', 'ascending');
  await stations.locator('th', { hasText: 'Coast' }).hover();
  expect(await boxes()).toEqual(without);
});

test('a row that a later feature adds under the header row is not styled as sortable', async ({ page }) => {
  const { stations } = tables(page);
  // A row such as a filter row, with a header cell in it: the worst case,
  // because src/js/lib/tables.js asks features for <td> cells.
  await stations.evaluate((table) => {
    const cell = document.createElement('th');
    cell.textContent = 'Added';
    (table as HTMLTableElement).tHead!.insertRow().append(cell);
  });
  const added = stations.locator('thead tr:nth-child(2) th');
  await added.hover();
  expect(await added.evaluate((cell) => ({
    indicator: getComputedStyle(cell, '::after').content,
    cursor: getComputedStyle(cell).cursor,
  }))).toEqual({ indicator: 'none', cursor: 'auto' });
});

/** The value of an upstream colour variable, resolved inside the content. */
function upstreamColour(page: Page, variable: string) {
  return page.evaluate((name) => {
    const probe = document.createElement('span');
    probe.style.color = `var(${name})`;
    document.getElementById('content')!.append(probe);
    const colour = getComputedStyle(probe).color;
    probe.remove();
    return colour;
  }, variable);
}

/** The colour and opacity of a header cell's sort indicator. */
function indicator(header: Locator) {
  return header.evaluate((element) => {
    const style = getComputedStyle(element, '::after');
    return { colour: style.backgroundColor, opacity: style.opacity };
  });
}

for (const colorScheme of ['light', 'dark'] as const) {
  test(`in ${colorScheme} mode the indicator takes its colours from the upstream CSS`, async ({ page }) => {
    await page.emulateMedia({ colorScheme });
    const { stations } = tables(page);
    const station = stations.locator('th', { hasText: 'Station' });
    const coast = stations.locator('th', { hasText: 'Coast' });
    const muted = await upstreamColour(page, '--fgColor-muted');
    const text = await upstreamColour(page, '--fgColor-default');
    expect(muted).not.toBe(text);

    expect(await indicator(station)).toEqual({ colour: muted, opacity: '0' });
    await station.hover();
    expect(await indicator(station)).toEqual({ colour: muted, opacity: '1' });

    await station.click();
    await expect(station).toHaveAttribute('aria-sort', 'ascending');
    await coast.hover();
    expect(await indicator(station)).toEqual({ colour: text, opacity: '1' });
    expect(await indicator(coast)).toEqual({ colour: muted, opacity: '1' });
  });

  test(`in ${colorScheme} mode the indicators and the focus ring match their baseline`, async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.emulateMedia({ colorScheme });
    const { stations } = tables(page);
    const records = stations.locator('th', { hasText: 'Records' });

    // A column sorted from the keyboard, so it has the focus ring, and the
    // mouse over another column, so its indicator shows too.
    await records.focus();
    await page.keyboard.press('Enter');
    await expect.poll(columnByGroup(stations, column.records)).toEqual([['9', '100', '1200'], ['12', '45', '3000']]);
    await stations.locator('th', { hasText: 'Station' }).hover();
    await expect(stations).toHaveScreenshot(`indicators-${colorScheme}.png`);
  });
}

test('the built script carries sortable\'s notice, because jsDelivr serves it alone', () => {
  const script = readFileSync(new URL('../dist/github.js', import.meta.url), 'utf8');
  expect(script.split('\n')[0]).toContain('Bundles sortable, Unlicense.');
});
