import { resolve } from 'node:path';
import { type Browser, expect, type Page, test } from '@playwright/test';
import { createServer, type ViteDevServer } from 'vite';

/*
 * A form that a server printed, before its script is there. Without a method
 * the browser sends the named fields in the address of the page.
 */
const app = resolve(process.cwd(), 'tests/fixtures/app');
let vite: ViteDevServer;
let markup: string;

test.beforeAll(async () => {
  test.setTimeout(120_000);
  vite = await createServer({
    configFile: resolve(app, 'vite.config.ts'),
    root: app,
    // Its own cache: the server of the page has one in the same folder.
    cacheDir: resolve(app, `node_modules/.vite-forms-${process.pid}`),
    optimizeDeps: { noDiscovery: true, include: [] },
    server: { middlewareMode: true, hmr: false, ws: false },
    appType: 'custom',
  });
  const [{ default: Forms }, { render }] = await Promise.all([
    vite.ssrLoadModule('/src/PlainForms.svelte'),
    vite.ssrLoadModule('svelte/server'),
  ]);
  markup = render(Forms).body;
});
test.afterAll(async () => {
  await vite?.close();
});

async function serve(page: Page, body: string, script = ''): Promise<void> {
  await page.route('**/__forms*', (route) =>
    route.fulfill({
      contentType: 'text/html',
      body: `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Forms</title></head><body><main id="app">${body}</main>${script}</body></html>`,
    })
  );
  await page.route('**/__search*', (route) =>
    route.fulfill({ contentType: 'text/html', body: '<h1>Found</h1>' })
  );
  await page.goto('/__forms');
}

async function withoutScript(browser: Browser, body: string, baseURL: string | undefined) {
  const context = await browser.newContext({ javaScriptEnabled: false, baseURL });
  const page = await context.newPage();
  await serve(page, body);
  const requests: string[] = [];
  page.on('request', (request) => requests.push(request.url()));
  return { context, page, requests, address: page.url() };
}

const part = (page: Page, name: string) => page.locator(`[data-form="${name}"]`);

test('without scripts, Enter and the button send nothing', async ({ browser, baseURL }) => {
  const { context, page, requests, address } = await withoutScript(browser, markup, baseURL);
  const signIn = part(page, 'sign-in');
  await signIn.locator('[name="email"]').fill('ada@example.com');
  await signIn.locator('[name="password"]').fill('harbour');
  await signIn.locator('[name="password"]').press('Enter');
  await signIn.locator('[type="submit"]').click();
  const trip = part(page, 'trip');
  await trip.getByLabel('City').fill('Harbor');
  await trip.getByLabel('City').press('Enter');
  await trip.locator('[type="submit"]').first().click({ force: true });
  // The composer's button waits for text, which only its script can see: Enter in a form it is in.
  await part(page, 'dialog').locator('[name="nick"]').fill('Ada');
  await part(page, 'dialog').locator('[name="nick"]').press('Enter');
  await page.waitForTimeout(500);
  expect(requests).toEqual([]);
  expect(page.url()).toBe(address);
  await expect(signIn.locator('[name="email"]')).toHaveValue('ada@example.com');
  await context.close();
});

test('without scripts, a form with its own action still works', async ({ browser, baseURL }) => {
  const { context, page } = await withoutScript(browser, markup, baseURL);
  await part(page, 'search').locator('[name="q"]').fill('harbor');
  await part(page, 'search').locator('[name="q"]').press('Enter');
  await expect(page).toHaveURL(/\/__search\?q=harbor$/);
  await context.close();
});

test('the same page without the method shows the fault', async ({ browser, baseURL }) => {
  const old = markup.replaceAll(' method="dialog"', '');
  expect(old).not.toBe(markup);
  const { context, page } = await withoutScript(browser, old, baseURL);
  await part(page, 'sign-in').locator('[name="password"]').fill('harbour');
  await part(page, 'sign-in').locator('[name="password"]').press('Enter');
  await expect(page).toHaveURL(/password=harbour/);
  await context.close();
});

test('with the script, forms answer as before', async ({ page }) => {
  await serve(page, markup, '<script type="module" src="/src/plain-forms-page.ts"></script>');
  await expect(page.locator('html[data-ready]')).toBeAttached({ timeout: 60_000 });
  const address = page.url();
  const sent = page.locator('[data-sent]');

  const signIn = part(page, 'sign-in');
  const email = signIn.locator('[name="email"]');
  await signIn.locator('[name="password"]').press('Enter');
  await expect
    .poll(() => email.evaluate((node: HTMLInputElement) => node.validationMessage))
    .toBe('Write your email.');
  await expect(sent).toHaveText('');
  await email.fill('ada@example.com');
  await email.press('Enter');
  await expect(sent).toHaveText('sign-in ada@example.com');
  await expect(signIn.locator('form')).toHaveAttribute('data-busy', '');
  // Still waiting for the answer: a second one is not sent.
  await signIn.locator('[type="submit"]').click();
  await expect(sent).toHaveText('sign-in ada@example.com');
  await signIn.getByRole('button', { name: 'Answer' }).click();
  await expect(signIn.locator('form')).not.toHaveAttribute('data-busy');

  await part(page, 'trip').getByLabel('City').fill('Harbor');
  await part(page, 'trip').getByLabel('City').press('Enter');
  await expect(sent).toHaveText('sign-in ada@example.com, trip');

  await part(page, 'chat').getByRole('textbox').fill('Hello');
  await part(page, 'chat').getByRole('textbox').press('Enter');
  await expect(sent).toHaveText('sign-in ada@example.com, trip, chat Hello');

  const nick = part(page, 'dialog').locator('[name="nick"]');
  await nick.fill('Ada');
  await nick.press('Enter');
  await expect(sent).toHaveText('sign-in ada@example.com, trip, chat Hello, dialog Ada');
  await part(page, 'dialog').locator('[type="submit"]').click();
  await expect(sent).toHaveText(/dialog Ada, dialog Ada$/);
  await expect(part(page, 'dialog')).toHaveAttribute('open', '');
  await expect(nick).toBeVisible();
  expect(page.url()).toBe(address);
});
