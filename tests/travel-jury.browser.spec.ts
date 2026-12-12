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

test('jury residents synchronize booking and cancellation with verified photos', async ({ browser, request }, info) => {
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
    const api = service.origin + '/api/travel';
    const session = await request.post(api + '/demo/session', { data: { persona: 'demo-milan-neighbour' } });
    expect(session.status()).toBe(201);
    const { token: thirdToken } = await session.json();
    const headers = { Authorization: 'Bearer ' + thirdToken };
    const thirdResident = await request.get(api + '/me', { headers });
    expect(thirdResident.ok()).toBe(true);
    expect(await thirdResident.json()).toMatchObject({
      displayName: 'Alex Allrounder', assignment: { house: { name: 'Dateo 5' }, room: { label: 'Room 21' } },
    });
    async function alexSeesHorta() {
      const response = await request.get(api + '/availability', { headers });
      expect(response.ok()).toBe(true);
      const { offers } = await response.json();
      return offers.some((offer: { house: { name: string } }) => offer.house.name === 'Horta 187');
    }
    await guest.getByTestId('tab-house').click();
    const guestHouse = guest.getByTestId('house-identity');
    await expect(guestHouse).toContainText('Room 11');
    await expect(guestHouse.getByTestId('house-media-photo')).toBeVisible();
    await guest.goto('/community/travel');
    const market = guest.getByTestId('travel-stay').filter({ hasText: 'Horta 187' });
    await expect(market).toHaveCount(0);
    expect(await alexSeesHorta()).toBe(false);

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
    expect(await alexSeesHorta()).toBe(true);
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
    await expect(hostStay).toContainText('No bookings');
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
    expect(await alexSeesHorta()).toBe(false);
    await expect(guest.getByTestId('travel-booking-detail').getByTestId('house-media-photo')).toBeVisible();

    await expect(hostStay).toContainText('Fully booked', { timeout: 15_000 });
    await hostStay.click();
    await expect(host.getByTestId('stay-booking')).toContainText('Broke Booker');
    await guest.goto('/community/travel');
    await guest.getByTestId('travel-view-bookings').click();
    await expect(guest.getByTestId('travel-booking')).toHaveCount(1);
    await expect(guest.getByTestId('travel-booking')).toContainText('Confirmed');
    expect([...hostTokens].every((token) => !guestTokens.has(token))).toBe(true);
    expect(service.store.resolveSession(thirdToken)).toBe('demo-milan-neighbour');
    expect(hostTokens.has(thirdToken) || guestTokens.has(thirdToken)).toBe(false);
    expect([...hostTokens].some((token) => service.store.resolveSession(token) === 'demo-brussels')).toBe(true);
    expect([...guestTokens].some((token) => service.store.resolveSession(token) === 'demo-paris')).toBe(true);
    expect(service.store.myBookings('demo-brussels')).toHaveLength(1);
    expect(service.store.myBookings('demo-paris')).toHaveLength(1);
    if (info.project.name === 'mobile-390') {
      await guest.screenshot({ path: info.outputPath('jury-traveler-confirmed.png') });
    }
    await guest.getByTestId('travel-booking').click();
    await guest.getByTestId('cancel-booking').click();
    await guest.getByTestId('cancel-confirmation-confirm').click();
    await expect.poll(alexSeesHorta, { timeout: 15_000 }).toBe(true);
  } finally {
    await hostContext.close();
    await guestContext.close();
    await service.stop();
  }
});
