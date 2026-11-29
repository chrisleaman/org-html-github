// Checkboxes (Routine choices, Q7), checked on the checkboxes sample page.
// Each Org checkbox becomes the disabled checkbox of a GitHub task-list item,
// its list item and its list get GitHub's task-list classes, and without JS
// the [X] text stays.

import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test } from './fixtures';

const root = fileURLToPath(new URL('..', import.meta.url));

type Mark = 'X' | ' ' | '-';

const org = readFileSync(path.join(root, 'samples', 'checkboxes.org'), 'utf8');

/**
 * Each item in samples/checkboxes.org that starts with a checkbox, in order:
 * its mark, the first line of its text after the checkbox, and whether it is
 * in a description list (`- [X] term :: text`).
 */
const allOrgItems = [...org.matchAll(/^[ \t]*(?:-|\+|\d+[.)])[ \t]+\[([ X-])\][ \t]+(.*?)\r?$/gm)]
  .map(([, mark, text]) => ({ mark: mark as Mark, text, description: /\s::(\s|$)/.test(text) }));

/** The items in plain and numbered lists, which become task-list items. */
const orgItems = allOrgItems.filter(({ description }) => !description).map(({ mark, text }) => ({ mark, text }));

/** The items in description lists, which GitHub has nothing like, so they keep their Org text. */
const descriptionItems = allOrgItems.filter(({ description }) => description);

/** The class that ox-html gives a list item for each mark. */
const classOf: Record<Mark, string> = { 'X': 'on', ' ': 'off', '-': 'trans' };

/** The checkbox state that each mark becomes. */
const stateOf: Record<Mark, { checked: boolean; indeterminate: boolean }> = {
  'X': { checked: true, indeterminate: false },
  ' ': { checked: false, indeterminate: false },
  '-': { checked: false, indeterminate: true },
};

test('the sample page holds every mark, a nested list and statistics cookies', () => {
  expect(new Set(orgItems.map(({ mark }) => mark))).toEqual(new Set(['X', ' ', '-']));
  expect(org, 'a nested checkbox list').toMatch(/^[ \t]+- \[[ X-]\]/m);
  expect(org, 'a heading with a statistics cookie').toMatch(/^\*+ .*\[\d+\/\d+\]\s*$/m);
  expect(org, 'an item with a statistics cookie').toMatch(/^[ \t]*- \[[ X-]\] .*\[\d+\/\d+\]\s*$/m);
  expect(descriptionItems, 'a checkbox in a description list').not.toHaveLength(0);
});

test.describe('with JS', () => {
  test.beforeEach(async ({ openSample }) => {
    await openSample('checkboxes');
  });

  test('each checkbox item gets a disabled checkbox in the state of its mark, in front of its text', async ({ page }) => {
    const items = await page.locator('#content li.task-list-item').evaluateAll((elements) => elements.map((item) => {
      const box = item.querySelector(':scope > input, :scope > p:first-of-type > input');
      return {
        className: item.className,
        text: (item as HTMLElement).innerText.split('\n')[0].trim(),
        box: box && {
          type: box.getAttribute('type'),
          className: box.className,
          disabled: (box as HTMLInputElement).disabled,
          checked: (box as HTMLInputElement).checked,
          indeterminate: (box as HTMLInputElement).indeterminate,
          first: box === item.firstChild || box === item.querySelector(':scope > p')?.firstChild,
        },
      };
    }));
    expect(items).toEqual(orgItems.map(({ mark, text }) => ({
      className: `${classOf[mark]} task-list-item`,
      text,
      box: { type: 'checkbox', className: 'task-list-item-checkbox', disabled: true, ...stateOf[mark], first: true },
    })));
  });

  test('every checkbox on the page is disabled, so a click changes nothing', async ({ page }) => {
    const boxes = page.locator('#content input[type=checkbox]');
    await expect(boxes).toHaveCount(orgItems.length);
    for (const box of await boxes.all()) await expect(box).toBeDisabled();
    const unchecked = page.locator('li.off > input').first();
    await unchecked.click({ force: true });
    await expect(unchecked).not.toBeChecked();
  });

  // GitHub names its boxes "Completed task" and "Incomplete task". It has no
  // partly checked box, so that name is the theme's own.
  const assistive = [
    { className: 'on', name: 'Completed task', state: { checked: true } },
    { className: 'off', name: 'Incomplete task', state: { checked: false } },
    { className: 'trans', name: 'Partly completed task', state: { indeterminate: true } },
  ];

  for (const { className, name, state } of assistive) {
    test(`each ${className} checkbox reports its state to assistive technology, named "${name}"`, async ({ page }) => {
      const boxes = page.locator(`li.${className} > input, li.${className} > p:first-of-type > input`);
      await expect(boxes).not.toHaveCount(0);
      for (const box of await boxes.all()) {
        await expect(box).toBeChecked(state);
        await expect(box).toHaveAccessibleName(name);
      }
    });
  }

  test('no checkbox mark is left as text', async ({ page }) => {
    await expect(page.locator('li:is(.on, .off, .trans) > code:first-child')).toHaveCount(0);
  });

  test('each list that holds a checkbox item is a task list, and no other list is', async ({ page }) => {
    const lists = await page.locator('#content :is(ul, ol, dl)').evaluateAll((elements) => elements.map((list) => ({
      hasTask: list.querySelector(':scope > li.task-list-item') !== null,
      isTaskList: list.classList.contains('contains-task-list'),
    })));
    expect(lists.filter(({ hasTask }) => hasTask)).toHaveLength(5);
    for (const list of lists) expect(list.isTaskList).toBe(list.hasTask);
  });

  test('a task item loses its bullet, and an item without a checkbox in the same list keeps it', async ({ page }) => {
    const listStyle = (text: string) => page.locator('li', { hasText: text })
      .evaluate((item) => getComputedStyle(item).listStyleType);
    expect(await listStyle('Write the survey number on each frame')).toBe('none');
    expect(await listStyle('The store has spare frames.')).toBe('disc');
    await expect(page.locator('li', { hasText: 'The store has spare frames.' })).not.toHaveClass(/task-list-item/);
  });

  test('a nested checkbox list is a task list inside a task item', async ({ page }) => {
    const nested = page.locator('li.task-list-item > ul.contains-task-list > li.task-list-item');
    await expect(nested).toHaveText(['Patch the left knee', 'Borrow a second pair']);
  });

  test('in an item of several paragraphs, the checkbox opens the first paragraph, as on GitHub', async ({ page }) => {
    const item = page.locator('li.task-list-item', { hasText: 'Record each quadrat along the transect.' });
    await expect(item.locator(':scope > p')).toHaveCount(2);
    await expect(item.locator(':scope > p:first-of-type > input:first-child')).toHaveCount(1);
    await expect(item.locator(':scope > input')).toHaveCount(0);
  });

  test('statistics cookies stay as code, in headings and in items', async ({ page }) => {
    await expect(page.locator('h2', { hasText: 'Before the survey' }).locator('code')).toHaveText('[2/3]');
    await expect(page.locator('h2', { hasText: 'On the marsh' }).locator('code')).toHaveText('[33%]');
    await expect(page.locator('li.trans', { hasText: 'Waders' }).locator(':scope > code')).toHaveText('[1/2]');
  });

  test('a mark written as code in a paragraph stays as code', async ({ page }) => {
    await expect(page.locator('p', { hasText: 'In Org, a list item starts with' }).locator('code')).toHaveText(['[X]', '[ ]', '[-]']);
  });

  test('a checkbox in a description list keeps its Org text, because GitHub has nothing like it', async ({ page }) => {
    const terms = page.locator('#content dt');
    await expect(terms.locator(':scope > code:first-child')).toHaveText(descriptionItems.map(({ mark }) => `[${mark}]`));
    await expect(page.locator('#content dl input')).toHaveCount(0);
    await expect(page.locator('#content dl.contains-task-list, #content dt.task-list-item')).toHaveCount(0);
  });
});

test.describe('without JS', () => {
  test.use({ javaScriptEnabled: false });

  test.beforeEach(async ({ openSample }) => {
    await openSample('checkboxes');
  });

  test('each checkbox item shows its mark as text, and no checkbox', async ({ page }) => {
    await expect(page.locator('#content input')).toHaveCount(0);
    await expect(page.locator('.task-list-item, .contains-task-list')).toHaveCount(0);
    const marks = page.locator('li:is(.on, .off, .trans) > code:first-child');
    await expect(marks).toHaveText(orgItems.map(({ mark }) => `[${mark}]`));
    for (const mark of await marks.all()) await expect(mark).toBeVisible();
  });
});
