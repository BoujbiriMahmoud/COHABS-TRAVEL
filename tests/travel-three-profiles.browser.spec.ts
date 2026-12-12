import { expect, test, type Browser, type BrowserContext, type Page, type TestInfo } from '@playwright/test';

import { acceptedDemoTerms, demoOrigin, testService } from './travel-fixture';

// Three independent sessions against one in-memory Travel API, each in its own browser context (its own storage
// and bearer token, like separate phones). The demo profiles map to the backend's residents in the agreed cities:
// Paul Publisher → Brussels, Broke Booker → Paris, Alex Allrounder → London. Swap the persona keys here when Codex
// publishes the final mapping; nothing below depends on the alias text.
// Fixture clock: 2026-12-24 11:00 UTC. Fixture houses: Brussels "Demo House 1", Paris "Demo House 2", London "Demo House 6".

type Service = Awaited<ReturnType<typeof testService>>;
type Persona = 'demo-brussels' | 'demo-paris' | 'demo-london';
const profiles = {
  paul: { persona: 'demo-brussels', city: 'Brussels', house: 'Demo House 1' },
  broke: { persona: 'demo-paris', city: 'Paris', house: 'Demo House 2' },
  alex: { persona: 'demo-london', city: 'London', house: 'Demo House 6' },
} as const;
const live = { timeout: 15_000 };

async function openSession(browser: Browser, info: TestInfo, service: Service, persona: Persona, city: string) {
  const { viewport, isMobile, hasTouch } = info.project.use;
  const context: BrowserContext = await browser.newContext({ baseURL: demoOrigin, viewport, isMobile, hasTouch });
  await context.route('**/api/travel/**', async (route) => {
    const path = new URL(route.request().url()).pathname;
    await route.fulfill({ response: await route.fetch({ url: service.origin + path, maxRetries: 0 }) });
  });
  const page = await context.newPage();
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/you');
  await expect(page.getByTestId('you-resident-name')).toBeVisible();
  if (persona !== 'demo-brussels') await page.getByTestId('demo-account-' + persona).click();
  await expect(page.getByTestId('you-resident-name')).toHaveText('Demo resident · ' + city);
  return { context, page, errors };
}

async function openTravel(page: Page, view: 'discover' | 'mine' | 'bookings') {
  await page.goto('/community/travel');
  await page.getByTestId('travel-view-' + view).click();
}

async function chooseDates(page: Page, prefix: 'travel' | 'booking', checkIn: string, checkout: string) {
  await page.getByTestId(prefix + '-check-in-field').click();
  await page.getByTestId('check-in-' + checkIn).click();
  await page.getByTestId('checkout-' + checkout).click();
}

async function publish(page: Page, checkIn: string, checkout: string) {
  await page.goto('/community/travel');
  await page.getByTestId('travel-publish-action').click();
  await chooseDates(page, 'travel', checkIn, checkout);
  await page.getByTestId('travel-hosting-confirmation').click();
  await page.getByTestId('terms-acceptance').click();
  await page.getByTestId('travel-submit').click();
  await expect(page.getByTestId('travel-published')).toBeVisible();
}

async function bookFromStay(page: Page, house: string, checkIn: string, checkout: string) {
  await openTravel(page, 'discover');
  await page.getByTestId('travel-stay').filter({ hasText: house }).click();
  await chooseDates(page, 'booking', checkIn, checkout);
  await page.getByTestId('booking-submit').click();
  await expect(page).toHaveURL(/\/community\/review\//);
}

async function confirmReview(page: Page) {
  await expect(page.getByTestId('review-confirm')).toBeDisabled();
  await page.getByTestId('terms-acceptance').click();
  await page.getByTestId('review-confirm').click();
  await expect(page.getByTestId('booking-confirmed')).toBeVisible();
}

function stayOf(service: Service, persona: Persona, house: string) {
  const stay = service.store.myAvailability(persona).find((item) => item.stay.house.name === house && item.stay.source === 'demo-resident');
  if (!stay) throw new Error('Expected a published stay in ' + house);
  return stay.stay.id;
}

test('Paul publishes, Broke books, Alex sees the dates go and come back after cancellation', async ({ browser }, info) => {
  test.setTimeout(180_000);
  const service = await testService();
  const sessions: { context: BrowserContext; errors: string[] }[] = [];
  try {
    const paul = await openSession(browser, info, service, profiles.paul.persona, profiles.paul.city);
    const broke = await openSession(browser, info, service, profiles.broke.persona, profiles.broke.city);
    const alex = await openSession(browser, info, service, profiles.alex.persona, profiles.alex.city);
    sessions.push(paul, broke, alex);

    // Broke and Alex keep the marketplace open while Paul publishes.
    await openTravel(broke.page, 'discover');
    await openTravel(alex.page, 'discover');
    const offer = (page: Page) => page.getByTestId('travel-stay').filter({ hasText: profiles.paul.house });
    await expect(offer(broke.page)).toHaveCount(0);
    await publish(paul.page, '2026-12-26', '2026-12-30');
    await expect(offer(broke.page)).toHaveCount(1, live);
    await expect(offer(alex.page)).toHaveCount(1, live);

    // Alex leaves Paul's stay open; Broke books the first two nights.
    await offer(alex.page).click();
    await expect(alex.page.getByTestId('booking-form')).toBeVisible();
    await bookFromStay(broke.page, profiles.paul.house, '2026-12-26', '2026-12-28');
    await confirmReview(broke.page);

    // Alex's open stay screen refreshes: the booked nights can no longer be chosen.
    await expect(alex.page.getByTestId('stay-booked-dates')).toContainText('26 Dec – 28 Dec 2026', live);
    await alex.page.getByTestId('booking-check-in-field').click();
    await expect(alex.page.getByTestId('check-in-2026-12-26')).toBeDisabled();
    await expect(alex.page.getByTestId('check-in-2026-12-27')).toBeDisabled();
    await expect(alex.page.getByTestId('check-in-2026-12-28')).toBeEnabled();

    // Paul sees the confirmed guest on the publication and under Guests in your room.
    await openTravel(paul.page, 'mine');
    const published = paul.page.getByTestId('travel-stay').filter({ hasText: profiles.paul.house });
    await expect(published).toContainText('Partly booked', live);
    await expect(published.getByTestId('travel-stay-guests')).toContainText('Demo resident · Paris · 26 Dec – 28 Dec 2026');
    await paul.page.getByTestId('travel-view-bookings').click();
    await expect(paul.page.getByTestId('travel-guests').getByTestId('travel-booking')).toHaveCount(1);
    await expect(paul.page.getByTestId('travel-trips').getByTestId('travel-booking')).toHaveCount(0);

    // Broke sees the stay under Your trips only.
    await openTravel(broke.page, 'bookings');
    const trip = broke.page.getByTestId('travel-trips').getByTestId('travel-booking');
    await expect(trip).toHaveCount(1);
    await expect(trip).toContainText('Confirmed');
    await expect(broke.page.getByTestId('travel-guests').getByTestId('travel-booking')).toHaveCount(0);

    // Broke cancels before the deadline; Paul and Alex follow without reloading.
    await trip.click();
    await broke.page.getByTestId('cancel-booking').click();
    await broke.page.getByTestId('cancel-confirmation-confirm').click();
    await expect(broke.page.getByTestId('cancel-success')).toBeVisible();
    await expect(published.getByTestId('travel-stay-guests')).toHaveCount(0, live);
    await expect(alex.page.getByTestId('stay-booked-dates')).toHaveCount(0, live);
    await expect(alex.page.getByTestId('check-in-2026-12-26')).toBeEnabled(live);

    for (const session of sessions) expect(session.errors).toEqual([]);
  } finally {
    for (const session of sessions) await session.context.close();
    await service.stop();
  }
});

test('Alex hosts and travels at once, and a competing hold is refused with the dates kept', async ({ browser }, info) => {
  test.setTimeout(180_000);
  const service = await testService();
  service.store.publish('demo-brussels', { startDate: '2026-12-26', checkoutDate: '2026-12-30', hostingConfirmed: true }, 'paul', acceptedDemoTerms);
  const sessions: { context: BrowserContext; errors: string[] }[] = [];
  try {
    const alex = await openSession(browser, info, service, profiles.alex.persona, profiles.alex.city);
    const broke = await openSession(browser, info, service, profiles.broke.persona, profiles.broke.city);
    sessions.push(alex, broke);

    // Alex publishes his own room, and Broke books a night there (set up through the API).
    await publish(alex.page, '2026-12-25', '2026-12-29');
    const alexStay = stayOf(service, 'demo-london', profiles.alex.house);
    const { review: incoming } = service.store.startBookingReview('demo-paris', alexStay, { startDate: '2026-12-28', checkoutDate: '2026-12-29' }, false, 'broke-at-alex');
    service.store.confirmBooking('demo-paris', incoming.id, { terms: acceptedDemoTerms, simulatedFunding: 'succeed' });

    // Broke picks the same nights on Paul's stay, then Alex opens a review first and holds them.
    await openTravel(broke.page, 'discover');
    await broke.page.getByTestId('travel-stay').filter({ hasText: profiles.paul.house }).click();
    await chooseDates(broke.page, 'booking', '2026-12-28', '2026-12-30');
    await bookFromStay(alex.page, profiles.paul.house, '2026-12-28', '2026-12-30');

    // Broke's attempt fails clearly: either the server refuses the held nights, or the refreshed stay already shows
    // them as taken. Either way Broke's dates stay selected and nothing is booked for Broke.
    const submit = broke.page.getByTestId('booking-submit');
    // A background refresh may disable the button first; that is the second accepted outcome.
    if (await submit.isEnabled()) await submit.click({ timeout: 2_000 }).catch(() => undefined);
    await expect(broke.page.getByTestId(/^booking-(error|date-problem)$/)).toBeVisible(live);
    await expect(broke.page).toHaveURL(/\/community\/stay\//);
    await expect(broke.page.getByTestId('booking-check-in-field')).toContainText('28 December 2026');
    await expect(broke.page.getByTestId('booking-checkout-field')).toContainText('30 December 2026');
    expect(service.store.myBookings('demo-paris').filter((booking) => booking.house.name === profiles.paul.house)).toEqual([]);

    await confirmReview(alex.page);

    // Alex's outgoing trip and incoming guest stay in separate sections.
    await openTravel(alex.page, 'bookings');
    const trips = alex.page.getByTestId('travel-trips');
    const guests = alex.page.getByTestId('travel-guests');
    await expect(trips.getByTestId('travel-booking')).toHaveCount(1);
    await expect(trips.getByTestId('travel-booking')).toContainText(profiles.paul.house);
    await expect(trips.getByTestId('travel-booking')).toContainText('Your stay');
    await expect(guests.getByTestId('travel-booking')).toHaveCount(1);
    await expect(guests.getByTestId('travel-booking')).toContainText('Guest in your room');
    await expect(guests.getByTestId('travel-booking')).toContainText('Demo resident · Paris is staying in your room');
    await expect(trips).toContainText('1 upcoming stay');
    await expect(guests).toContainText('1 upcoming guest');

    for (const session of sessions) expect(session.errors).toEqual([]);
  } finally {
    for (const session of sessions) await session.context.close();
    await service.stop();
  }
});

test('switching profiles closes the previous resident’s Travel screens and pending review', async ({ browser }, info) => {
  const service = await testService();
  service.store.publish('demo-brussels', { startDate: '2026-12-26', checkoutDate: '2026-12-30', hostingConfirmed: true }, 'paul', acceptedDemoTerms);
  const broke = await openSession(browser, info, service, profiles.broke.persona, profiles.broke.city);
  try {
    // Broke chooses dates and opens a review, then goes back to the stay with the hold active.
    await bookFromStay(broke.page, profiles.paul.house, '2026-12-26', '2026-12-28');
    await broke.page.getByRole('button', { name: 'Back to stay' }).first().click();
    await expect(broke.page.getByTestId('booking-submit')).toHaveText('Continue review');

    // On the same device, switch to Alex from You.
    await broke.page.getByTestId('tab-you').click();
    await broke.page.getByTestId('demo-account-demo-london').click();
    await expect(broke.page.getByTestId('you-resident-name')).toHaveText('Demo resident · London');

    // Community is back at its root; nothing from Broke's session remains.
    await broke.page.getByTestId('tab-community').click();
    await expect(broke.page).toHaveURL(/\/community\/?$/);
    await expect(broke.page.getByTestId('booking-form')).toHaveCount(0);
    await expect(broke.page.getByText('Demo resident · Paris')).toHaveCount(0);

    // Alex sees Alex's own (empty) bookings and a clean booking form on the same stay.
    await openTravel(broke.page, 'bookings');
    await expect(broke.page.getByTestId('travel-trips')).toContainText('No trips booked yet');
    await openTravel(broke.page, 'discover');
    await broke.page.getByTestId('travel-stay').filter({ hasText: profiles.paul.house }).click();
    await expect(broke.page.getByTestId('booking-submit')).toHaveText('Review booking');
    await expect(broke.page.getByTestId('booking-check-in-field')).toContainText('Select check-in');
    expect(broke.errors).toEqual([]);
  } finally {
    await broke.context.close();
    await service.stop();
  }
});
