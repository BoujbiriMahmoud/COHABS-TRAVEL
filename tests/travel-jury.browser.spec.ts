import { expect, test, type BrowserContext, type Page } from '@playwright/test';

import { loadCatalogue } from '../server/travel/catalogue';
import { demoOrigin, testService } from './travel-fixture';

const cataloguePath = process.env.COHABS_JURY_CATALOGUE;
const arrival = '2026-12-19';
const departure = '2026-12-21';

async function connect(context: BrowserContext, origin: string) {
  const credentials = new Set<string>();
  await context.route('**/api/travel/**', async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    const token = request.headers().authorization?.match(/^Bearer (.+)$/)?.[1];
    if (path === '/api/travel/me' && token) credentials.add(token);
    await route.fulfill({ response: await route.fetch({ url: origin + path, maxRetries: 0 }) });
  });
  return credentials;
}

async function selectResident(page: Page, persona: string, house: string) {
  await page.goto('/you');
  await expect(page.getByTestId('you-resident-house')).toBeVisible();
  if (persona !== 'demo-brussels') await page.getByTestId('demo-account-' + persona).click();
  await expect(page.getByTestId('you-resident-house')).toContainText(house);
}

async function chooseDates(page: Page, prefix: string) {
  await page.getByTestId(prefix + '-check-in-field').click();
  await page.getByTestId('check-in-' + arrival).click();
  await page.getByTestId('checkout-' + departure).click();
}

test('jury demo works with independent Brussels and Paris sessions and authorized property photos', async ({ browser }, info) => {
  test.skip(!cataloguePath, 'The licensed jury assets and organizer snapshot are local to the demonstration machine.');
  test.setTimeout(120_000);
  const catalogue = loadCatalogue(cataloguePath!);
  expect([...catalogue.houses.values()].filter((house) => house.media.coverUrl)).toHaveLength(24);
  const service = await testService(':memory:', () => new Date('2026-12-12T12:00:00Z'), catalogue);
  const options = { baseURL: demoOrigin, viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true };
  const hostContext = await browser.newContext(options);
  const guestContext = await browser.newContext(options);
  hostContext.setDefaultTimeout(15_000);
  guestContext.setDefaultTimeout(15_000);
  try {
    const hostTokens = await connect(hostContext, service.origin);
    const guestTokens = await connect(guestContext, service.origin);
    const host = await hostContext.newPage();
    const guest = await guestContext.newPage();
    await selectResident(host, 'demo-brussels', 'Horta 187');
    await selectResident(guest, 'demo-paris', 'Buttes Chaumont 10');
    await guest.getByTestId('tab-house').click();
    const guestHouse = guest.getByTestId('house-identity');
    await expect(guestHouse).toContainText('Room 11');
    await expect(guestHouse.getByTestId('house-media-photo')).toBeVisible();
    await guest.goto('/community/travel');
    const market = guest.getByTestId('travel-stay').filter({ hasText: 'Horta 187' });
    await expect(market).toHaveCount(0);

    await host.goto('/community/travel');
    await host.getByTestId('travel-publish-action').click();
    const assigned = host.getByTestId('travel-assigned-room');
    await expect(assigned).toContainText('Horta 187');
    await expect(assigned).toContainText('Room 3');
    await expect(assigned.getByTestId('house-media-photo')).toBeVisible();
    await chooseDates(host, 'travel');
    await host.getByTestId('travel-hosting-confirmation').click();
    await expect(host.getByTestId('travel-submit')).toBeDisabled();
    await host.getByTestId('terms-acceptance').click();
    await host.getByTestId('travel-submit').click();
    await expect(host.getByTestId('travel-published')).toBeVisible();

    await expect(market).toHaveCount(1, { timeout: 15_000 });
    await expect(market.getByTestId('house-media-photo')).toBeVisible();
    await market.click();
    const detail = guest.getByTestId('travel-stay-detail');
    await expect(detail).not.toContainText('Room 3');
    await expect(detail.getByTestId('house-media-photo')).toBeVisible();
    await detail.getByRole('button', { name: 'Next house photo' }).click();
    await expect(detail.getByTestId('house-media-photo')).toBeVisible();
    await chooseDates(guest, 'booking');
    await guest.getByTestId('booking-submit').click();
    await expect(guest.getByTestId('booking-review').getByTestId('house-media-photo')).toBeVisible();
    await expect(guest.getByTestId('review-total')).toContainText(/150/);
    const hostStay = host.getByTestId('travel-stay').filter({ hasText: 'Horta 187' });
    await expect(hostStay).toContainText('Review in progress', { timeout: 15_000 });
    const confirm = guest.getByTestId('review-confirm');
    await expect(confirm).toBeDisabled();
    await guest.getByTestId('terms-link').click();
    await expect(guest.getByTestId('terms-document')).toContainText('SUPPLEMENTAL TERMS AND CONDITIONS');
    await guest.getByTestId('terms-back').click();
    await expect(confirm).toBeDisabled();
    await guest.getByTestId('terms-acceptance').click();
    await expect(confirm).toBeEnabled();
    await confirm.click();
    await expect(guest.getByTestId('booking-confirmed')).toBeVisible();
    await expect(guest.getByTestId('travel-booking-detail').getByTestId('house-media-photo')).toBeVisible();

    await expect(hostStay).toContainText('Fully booked', { timeout: 15_000 });
    await hostStay.click();
    await expect(host.getByTestId('stay-booking')).toContainText('Demo resident · Paris');
    await guest.goto('/community/travel');
    await guest.getByTestId('travel-view-bookings').click();
    await expect(guest.getByTestId('travel-booking')).toHaveCount(1);
    await expect(guest.getByTestId('travel-booking')).toContainText('Confirmed');
    expect([...hostTokens].every((token) => !guestTokens.has(token))).toBe(true);
    expect([...hostTokens].some((token) => service.store.resolveSession(token) === 'demo-brussels')).toBe(true);
    expect([...guestTokens].some((token) => service.store.resolveSession(token) === 'demo-paris')).toBe(true);
    expect(service.store.myBookings('demo-brussels')).toHaveLength(1);
    expect(service.store.myBookings('demo-paris')).toHaveLength(1);
    if (info.project.name === 'mobile-390') {
      await guest.screenshot({ path: info.outputPath('jury-traveler-confirmed.png') });
    }
  } finally {
    await hostContext.close();
    await guestContext.close();
    await service.stop();
  }
});
