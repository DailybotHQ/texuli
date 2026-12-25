import { expect, type Locator, type Page, test } from '@playwright/test';

/**
 * Two people on one shared canvas (fixture page `canvas.html?pair`): what
 * they draw at the same moment stays, both of it, and a picture that one of
 * them cannot see stays for the other.
 */

type Shape = { id: string; type: string; x: number };
type Pair = { join(): void; shapes(index: number): Shape[]; addPicture(): boolean };

async function open(page: Page) {
  await page.goto('/canvas.html?pair');
  await expect(page.locator('#canvas-status')).toHaveText('Ready', { timeout: 30_000 });
  const person = (name: string) => page.getByRole('region', { name, exact: true });
  const [ada, lin] = [person('Ada'), person('Lin')];
  await expect(shape(ada, 'start')).toBeVisible();
  await expect(shape(lin, 'start')).toBeVisible();
  return { ada, lin };
}
const shape = (person: Locator, id: string) => person.locator(`[data-tx-shape="${id}"]`);
const shapes = (page: Page, index: number) =>
  page.evaluate((i) => (window as unknown as { txPair: Pair }).txPair.shapes(i), index);
const join = (page: Page) =>
  page.evaluate(() => (window as unknown as { txPair: Pair }).txPair.join());

async function draw(page: Page, person: Locator, tool: string) {
  await person.getByRole('button', { name: tool }).click();
  const surface = person.getByRole('application');
  await surface.scrollIntoViewIfNeeded();
  const box = await surface.boundingBox();
  if (!box) throw new Error('no surface');
  const [x, y] = [box.x + box.width - 130, box.y + box.height - 130];
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 40, y + 40, { steps: 4 });
  await page.mouse.move(x + 80, y + 80, { steps: 4 });
  await page.mouse.up();
}

test('two people who draw at the same moment keep both shapes', async ({ page }) => {
  const { ada, lin } = await open(page);
  await draw(page, ada, 'Rectangle (R)');
  await draw(page, lin, 'Ellipse (O)');
  await expect.poll(async () => (await shapes(page, 0)).length).toBe(2);
  await expect.poll(async () => (await shapes(page, 1)).length).toBe(2);
  await join(page);
  for (const [index, person] of [ada, lin].entries()) {
    await expect
      .poll(async () => (await shapes(page, index)).map((each) => each.type).sort())
      .toEqual(['ellipse', 'rect', 'rect']);
    await expect(person.locator('[data-tx-shape]')).toHaveCount(3);
  }
});

test('a picture that one person cannot see stays for the other', async ({ page }) => {
  const { ada, lin } = await open(page);
  await join(page);
  expect(
    await page.evaluate(() => (window as unknown as { txPair: Pair }).txPair.addPicture())
  ).toBe(true);
  await expect(shape(ada, 'mill')).toHaveCount(1);
  await shape(lin, 'start').focus();
  await page.keyboard.press('ArrowRight');
  // Lin's move reached Ada, and took nothing away.
  await expect
    .poll(async () => (await shapes(page, 0)).find((each) => each.id === 'start')?.x)
    .toBe(24);
  await expect(shape(ada, 'mill')).toHaveCount(1);
  await expect(shape(lin, 'mill')).toHaveCount(0);
});
