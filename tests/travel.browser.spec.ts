import { expect, test, type Page, type TestInfo } from '@playwright/test';

import { demoOrigin, testService } from './travel-fixture';

async function checkWidth(page: Page) {
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toEqual(page.viewportSize()?.width);
}

async function capture(page: Page, info: TestInfo, file: string) {
  if (info.project.name !== 'mobile-390') return;
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  await page.screenshot({ path: info.outputPath(file), animations: 'disabled' });
}

test('preserves marketplace and date selection and publishes only after explicit terms acceptance', async ({ page }, info) => {
  const service = await testService();
  let failNextPublication = true;
  let enrollments = 0;
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  try {
    await page.route('**/api/travel/**', async (route) => {
      const request = route.request();
      const local = new URL(request.url());
      if (local.pathname === '/api/travel/demo/session' && request.method() === 'POST') enrollments++;
      if (request.method() === 'POST' && local.pathname === '/api/travel/availability' && failNextPublication) {
        failNextPublication = false;
        await route.fulfill({
          status: 503,
          headers: { 'Access-Control-Allow-Origin': demoOrigin, 'Content-Type': 'application/json' },
          body: JSON.stringify({ code: 'server_error', message: 'Travel is temporarily unavailable. Try again.' }),
        });
        return;
      }
      const response = await route.fetch({ url: service.origin + local.pathname, maxRetries: 0 });
      await route.fulfill({ response });
    });

    await page.goto('/community');
    await page.getByTestId('community-travel-link').click();
    await expect(page).toHaveURL(/\/community\/travel\/?$/);
    await expect(page.getByTestId('travel-stay').first()).toBeVisible();
    await expect(page.getByTestId('house-media-fallback').first()).toBeVisible();
    await expect.poll(() => page.getByTestId('tab-community').evaluate((element) =>
      element.getAttribute('aria-selected') === 'true' || element.getAttribute('aria-current') === 'page',
    )).toBe(true);
    const allOffers = await page.getByTestId('travel-stay').count();
    await page.getByRole('button', { name: 'Paris', exact: true }).click();
    await expect(page.getByTestId('travel-stay')).toHaveCount(1);
    await page.getByRole('button', { name: 'All cities', exact: true }).click();
    await expect(page.getByTestId('travel-stay')).toHaveCount(allOffers);
    await checkWidth(page);
    await capture(page, info, 'travel-marketplace.png');

    const plus = page.getByTestId('travel-publish-action');
    await expect(plus).toHaveAccessibleName('Publish availability');
    expect((await plus.boundingBox())?.width).toBeGreaterThanOrEqual(44);
    await plus.focus();
    await plus.press('Enter');
    await expect(page).toHaveURL(/\/community\/publish-availability\/?$/);
    const assigned = page.getByTestId('travel-assigned-room');
    await expect(assigned).toContainText('Demo House 1');
    await expect(assigned).toContainText('Room 1');
    await page.reload();
    await expect(assigned).toContainText('Demo House 1');
    await expect(assigned).toContainText('Room 1');
    expect(enrollments).toBe(1);
    await expect(assigned.locator('input, select, [contenteditable=true]')).toHaveCount(0);
    await checkWidth(page);

    await page.getByTestId('travel-check-in-field').click();
    await expect(page.getByTestId('check-in-2026-12-23')).toBeDisabled();
    await page.getByTestId('check-in-2026-12-24').click();
    await expect(page.getByTestId('checkout-2026-12-23')).toBeDisabled();
    await expect(page.getByTestId('checkout-2026-12-24')).toBeDisabled();
    await expect(page.getByTestId('travel-nights')).toHaveText('1 night');
    await page.getByTestId('checkout-2026-12-28').click();
    await expect(page.getByTestId('travel-nights')).toHaveText('4 nights');
    await page.getByTestId('travel-check-in-field').click();
    await page.getByTestId('check-in-2026-12-29').click();
    await expect(page.getByTestId('travel-checkout-field')).toContainText('30 December 2026');
    await expect(page.getByTestId('travel-nights')).toHaveText('1 night');
    await page.getByTestId('checkout-2026-12-30').click();
    await checkWidth(page);
    await capture(page, info, 'travel-publish.png');

    const submit = page.getByTestId('travel-submit');
    await expect(submit).toBeDisabled();
    await page.getByTestId('travel-hosting-confirmation').click();
    await expect(submit).toBeDisabled();
    await expect(page.getByTestId('terms-acceptance')).not.toBeChecked();
    await page.getByTestId('terms-acceptance').click();
    await expect(page.getByTestId('terms-acceptance')).toBeChecked();
    await submit.click();
    await expect(page.getByTestId('travel-publish-error')).toContainText('Try again.');
    await expect(page.getByTestId('travel-check-in-field')).toContainText('29 December 2026');
    await expect(page.getByTestId('travel-nights')).toHaveText('1 night');
    await expect(page.getByTestId('travel-published')).toHaveCount(0);
    await submit.click();
    await expect(page.getByTestId('travel-published')).toBeVisible();

    const otherResident = service.store.issueSession('demo-paris');
    const discovery = await fetch(service.origin + '/api/travel/availability', {
      headers: { Authorization: 'Bearer ' + otherResident.token },
    });
    expect(discovery.status).toBe(200);
    expect((await discovery.json()).offers).toEqual(expect.arrayContaining([
      expect.objectContaining({ startDate: '2026-12-29', checkoutDate: '2026-12-30', nights: 1 }),
    ]));
    expect(errors).toEqual([]);
  } finally {
    await service.stop();
  }
});
test('shares the selected resident across House, You and Travel, and keeps it through reload', async ({ context, page }) => {
  const service = await testService();
  let enrollments = 0;
  try {
    await context.route('**/api/travel/**', async (route) => {
      const request = route.request();
      const path = new URL(request.url()).pathname;
      if (path.endsWith('/demo/session') && request.method() === 'POST') enrollments++;
      await route.fulfill({ response: await route.fetch({ url: service.origin + path, maxRetries: 0 }) });
    });
    await page.goto('/you');
    await expect(page.getByTestId('you-residence')).toContainText('Demo House 1');
    await page.getByText('Paris demo resident', { exact: true }).click();
    await expect(page.getByTestId('you-residence')).toContainText('Demo House 2');
    await page.reload();
    await expect(page.getByTestId('you-residence')).toContainText('Demo House 2');
    await page.getByTestId('tab-house').click();
    await expect(page.getByTestId('house-residence')).toContainText('Demo House 2');
    await expect(page.getByTestId('house-residence')).toContainText('Room 2');
    const restarted = await context.newPage();
    await restarted.goto('/community/publish-availability');
    await expect(restarted.getByTestId('travel-assigned-room')).toContainText('Demo House 2');
    await expect(restarted.getByTestId('travel-assigned-room')).toContainText('Room 2');
    expect(enrollments).toBe(2);
    service.store.db.exec('UPDATE travel_sessions SET expires_at=0');
    await restarted.goto('/you');
    await expect(restarted.getByTestId('you-residence')).toContainText('Your demo session expired');
    expect(enrollments).toBe(2);
  } finally { await service.stop(); }
});
