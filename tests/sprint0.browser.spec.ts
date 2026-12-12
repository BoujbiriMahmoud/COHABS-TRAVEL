import { expect, test, type Page, type TestInfo } from '@playwright/test';

const tabs = [
  { route: 'feed', name: 'Feed' },
  { route: 'house', name: 'House' },
  { route: 'community', name: 'Community' },
  { route: 'messages', name: 'Messages' },
  { route: 'you', name: 'You' },
] as const;

function collectBrowserErrors(page: Page) {
  const errors: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  page.on('pageerror', (error) => errors.push(error.message));
  return errors;
}

async function checkPage(page: Page, route: string) {
  const viewport = page.viewportSize();
  if (!viewport) throw new Error('The browser project must specify a viewport.');

  const screen = page.getByTestId(`${route}-screen`);
  await expect(screen).toBeVisible();
  await expect(screen.getByRole('heading').first()).toBeVisible();
  await expect
    .poll(() => page.evaluate(() => ({
      width: document.documentElement.clientWidth,
      overflow: Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) -
        document.documentElement.clientWidth,
    })))
    .toEqual({ width: viewport.width, overflow: 0 });

  await expect.poll(() => page.evaluate(() => Array.from(document.images)
    .filter((image) => image.getClientRects().length > 0 && (!image.complete || image.naturalWidth === 0))
    .map((image) => image.getAttribute('src') ?? '(missing source)'))).toEqual([]);
}

async function captureMobileScreen(page: Page, testInfo: TestInfo, route: string) {
  if (testInfo.project.name === 'mobile-390') {
    await page.evaluate(() => document.fonts.ready.then(() => undefined));
    await page.screenshot({ path: testInfo.outputPath(`${route}.png`), animations: 'disabled' });
  }
}

test('navigates the five primary tabs', async ({ page }, testInfo) => {
  const errors = collectBrowserErrors(page);
  await page.goto('/');
  await expect(page).toHaveURL(/\/feed\/?$/);
  await expect(page.getByTestId(/^tab-/)).toHaveCount(tabs.length);

  for (const { route, name } of tabs) {
    const tab = page.getByTestId(`tab-${route}`);
    await expect(tab).toHaveAccessibleName(name);
    await tab.click();
    await expect(page).toHaveURL(new RegExp(`/${route}/?$`));
    await expect.poll(() => tab.evaluate((element) =>
      element.getAttribute('aria-selected') === 'true' ||
      element.getAttribute('aria-current') === 'page',
    )).toBe(true);
    await checkPage(page, route);
    await captureMobileScreen(page, testInfo, route);
  }

  expect(errors).toEqual([]);
});

test('opens Travel inside Community and supports both back controls', async ({ page }, testInfo) => {
  const errors = collectBrowserErrors(page);
  await page.goto('/community');
  const travelEntry = page.getByTestId('community-travel-link');
  await expect(page.getByTestId('community-screen')).toBeVisible();
  await expect(travelEntry).toHaveAccessibleName('Travel');
  await travelEntry.focus();
  await expect(travelEntry).toBeFocused();
  await travelEntry.press('Enter');

  await expect(page).toHaveURL(/\/community\/travel\/?$/);
  await expect(page.getByTestId('travel-screen')).toBeVisible();
  await expect(page.getByTestId(/^tab-/)).toHaveCount(tabs.length);
  await checkPage(page, 'travel');
  await captureMobileScreen(page, testInfo, 'travel');

  await page.getByRole('button', { name: 'Back to Community' }).click();
  await expect(page).toHaveURL(/\/community\/?$/);
  await expect(page.getByTestId('community-screen')).toBeVisible();

  await travelEntry.click();
  await expect(page.getByTestId('travel-screen')).toBeVisible();
  await page.goBack();
  await expect(page).toHaveURL(/\/community\/?$/);
  await expect(page.getByTestId('community-screen')).toBeVisible();
  expect(errors).toEqual([]);
});

test('returns from a direct Travel link', async ({ page }) => {
  const errors = collectBrowserErrors(page);
  await page.goto('/community/travel');

  await expect(page.getByTestId('travel-screen')).toBeVisible();
  await checkPage(page, 'travel');
  await page.getByRole('button', { name: 'Back to Community' }).click();
  await expect(page).toHaveURL(/\/community\/?$/);
  await expect(page.getByTestId('community-screen')).toBeVisible();
  expect(errors).toEqual([]);
});
