import { expect, test, type Browser, type BrowserContext, type Page, type TestInfo } from '@playwright/test';

import { acceptedDemoTerms, demoOrigin, testService } from './travel-fixture';

// Three independent browser contexts share the same in-memory Travel API.
// The fixture clock is 2026-12-24 11:00 UTC.

type Service = Awaited<ReturnType<typeof testService>>;
const profiles = {
  paul: { persona: 'demo-brussels', name: 'Paul Publisher', house: 'Demo House 1' },
  broke: { persona: 'demo-paris', name: 'Broke Booker', house: 'Demo House 2' },
  alex: { persona: 'demo-milan-neighbour', name: 'Alex Allrounder', house: 'Demo House 10' },
} as const;
type Profile = (typeof profiles)[keyof typeof profiles];
const live = { timeout: 15_000 };

async function openSession(browser: Browser, info: TestInfo, service: Service, { persona, name }: Profile) {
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
  await expect(page.getByTestId('you-resident-name')).toHaveText(name);
  return { context, page, errors };
}

async function reopenSession(session: Awaited<ReturnType<typeof openSession>>) {
  session.page = await session.context.newPage();
  session.page.on('pageerror', (error) => session.errors.push(error.message));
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
  await listing(page, house).click();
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

function listing(page: Page, house: string) {
  return page.getByTestId('travel-stay').filter({ has: page.getByText(house, { exact: true }) });
}

function stayOf(service: Service, persona: Profile['persona'], house: string) {
  const stay = service.store.myAvailability(persona).find((item) => item.stay.house.name === house && item.stay.source === 'demo-resident');
  if (!stay) throw new Error('Expected a published stay in ' + house);
  return stay.stay.id;
}

test('Paul publishes, Broke books, Alex sees the dates go and come back after cancellation', async ({ browser }, info) => {
  test.setTimeout(180_000);
  const service = await testService();
  const sessions: { context: BrowserContext; errors: string[] }[] = [];
  try {
    const broke = await openSession(browser, info, service, profiles.broke);
    sessions.push(broke);
    const alex = await openSession(browser, info, service, profiles.alex);
    sessions.push(alex);

    // Keep established accounts in separate contexts and park their pages when they are idle.
    await openTravel(broke.page, 'discover');
    await openTravel(alex.page, 'discover');
    const offer = (page: Page) => listing(page, profiles.paul.house);
    await expect(offer(broke.page)).toHaveCount(0);
    await expect(offer(alex.page)).toHaveCount(0);
    await alex.page.close();
    const paul = await openSession(browser, info, service, profiles.paul);
    sessions.push(paul);
    await publish(paul.page, '2026-12-26', '2026-12-30');
    await expect(offer(broke.page)).toHaveCount(1, live);
    await paul.page.close();
    await reopenSession(alex);
    await openTravel(alex.page, 'discover');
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

    // Broke sees the stay under Your trips only.
    await openTravel(broke.page, 'bookings');
    let trip = broke.page.getByTestId('travel-trips').getByTestId('travel-booking');
    await expect(trip).toHaveCount(1);
    await expect(trip).toContainText('Confirmed');
    await expect(broke.page.getByTestId('travel-guests').getByTestId('travel-booking')).toHaveCount(0);
    await broke.page.close();

    // Paul sees the confirmed guest on the publication and under Guests in your room.
    await reopenSession(paul);
    await openTravel(paul.page, 'mine');
    let published = listing(paul.page, profiles.paul.house);
    await expect(published).toContainText('Partly booked', live);
    await expect(published.getByTestId('travel-stay-guests')).toContainText('Broke Booker · 26 Dec – 28 Dec 2026');
    await paul.page.getByTestId('travel-view-bookings').click();
    await expect(paul.page.getByTestId('travel-guests').getByTestId('travel-booking')).toHaveCount(1);
    await expect(paul.page.getByTestId('travel-trips').getByTestId('travel-booking')).toHaveCount(0);

    await paul.page.close();
    await reopenSession(broke);
    await openTravel(broke.page, 'bookings');
    trip = broke.page.getByTestId('travel-trips').getByTestId('travel-booking');

    // Broke cancels before the deadline and Alex's open calendar follows without reloading.
    await trip.click();
    await broke.page.getByTestId('cancel-booking').click();
    await broke.page.getByTestId('cancel-confirmation-confirm').click();
    await expect(broke.page.getByTestId('cancel-success')).toBeVisible();
    await expect(alex.page.getByTestId('stay-booked-dates')).toHaveCount(0, live);
    await expect(alex.page.getByTestId('check-in-2026-12-26')).toBeEnabled(live);
    await broke.page.close();
    await reopenSession(paul);
    await openTravel(paul.page, 'mine');
    published = listing(paul.page, profiles.paul.house);
    await expect(published).toContainText('No bookings');
    await expect(published.getByTestId('travel-stay-guests')).toHaveCount(0);

    for (const session of sessions) expect(session.errors).toEqual([]);
  } finally {
    for (const session of sessions) await session.context.close();
    await service.stop();
  }
});

test('Alex hosts and travels at once, and Broke can recover after losing the same dates', async ({ browser }, info) => {
  test.setTimeout(180_000);
  const service = await testService();
  service.store.publish('demo-brussels', { startDate: '2026-12-26', checkoutDate: '2026-12-30', hostingConfirmed: true }, 'paul', acceptedDemoTerms);
  const sessions: { context: BrowserContext; errors: string[] }[] = [];
  try {
    const alex = await openSession(browser, info, service, profiles.alex);
    const broke = await openSession(browser, info, service, profiles.broke);
    sessions.push(alex, broke);

    // Alex publishes his own room, and Broke books a night there (set up through the API).
    await publish(alex.page, '2026-12-25', '2026-12-29');
    const alexStay = stayOf(service, profiles.alex.persona, profiles.alex.house);
    const { review: incoming } = service.store.startBookingReview('demo-paris', alexStay, { startDate: '2026-12-25', checkoutDate: '2026-12-26' }, false, 'broke-at-alex');
    service.store.confirmBooking('demo-paris', incoming.id, { terms: acceptedDemoTerms, simulatedFunding: 'succeed' });

    // Both residents reach review for the same dates before either confirms.
    await bookFromStay(broke.page, profiles.paul.house, '2026-12-28', '2026-12-30');
    await bookFromStay(alex.page, profiles.paul.house, '2026-12-28', '2026-12-30');
    await broke.page.getByTestId('terms-acceptance').click();
    await confirmReview(alex.page);
    await broke.page.getByTestId('review-confirm').click();
    await expect(broke.page.getByTestId('review-error')).toContainText('choose other dates');
    await expect(broke.page.getByTestId('review-confirm')).toBeDisabled();
    await broke.page.getByRole('button', { name: 'Choose other dates' }).click();
    await expect(broke.page).toHaveURL(/\/community\/stay\//);
    expect(service.store.myBookings('demo-paris').filter((booking) => booking.house.name === profiles.paul.house)).toEqual([]);

    // Alex's outgoing trip and incoming guest stay in separate sections.
    await openTravel(alex.page, 'bookings');
    const trips = alex.page.getByTestId('travel-trips');
    const guests = alex.page.getByTestId('travel-guests');
    await expect(trips.getByTestId('travel-booking')).toHaveCount(1);
    await expect(trips.getByTestId('travel-booking')).toContainText(profiles.paul.house);
    await expect(trips.getByTestId('travel-booking')).toContainText('Your stay');
    await expect(guests.getByTestId('travel-booking')).toHaveCount(1);
    await expect(guests.getByTestId('travel-booking')).toContainText('Guest in your room');
    await expect(guests.getByTestId('travel-booking')).toContainText('Broke Booker is staying in your room');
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
  const broke = await openSession(browser, info, service, profiles.broke);
  try {
    // Broke opens a review, then goes back to the stay before switching accounts.
    await bookFromStay(broke.page, profiles.paul.house, '2026-12-26', '2026-12-28');
    await broke.page.getByRole('button', { name: 'Back to stay' }).first().click();
    await expect(broke.page.getByTestId('booking-submit')).toHaveText('Continue review');

    // On the same device, switch to Alex from You.
    await broke.page.getByTestId('tab-you').click();
    await broke.page.getByTestId('demo-account-demo-milan-neighbour').click();
    await expect(broke.page.getByTestId('you-resident-name')).toHaveText('Alex Allrounder');

    // Community is back at its root; nothing from Broke's session remains.
    await broke.page.getByTestId('tab-community').click();
    await expect(broke.page).toHaveURL(/\/community\/?$/);
    await expect(broke.page.getByTestId('booking-form')).toHaveCount(0);
    await expect(broke.page.getByTestId('community-screen').getByText('Broke Booker')).toHaveCount(0);

    // Alex sees Alex's own (empty) bookings and a clean booking form on the same stay.
    await openTravel(broke.page, 'bookings');
    await expect(broke.page.getByTestId('travel-trips')).toContainText('No trips booked yet');
    await openTravel(broke.page, 'discover');
    await listing(broke.page, profiles.paul.house).click();
    await expect(broke.page.getByTestId('booking-submit')).toHaveText('Review booking');
    await expect(broke.page.getByTestId('booking-check-in-field')).toContainText('Select check-in');
    expect(broke.errors).toEqual([]);
  } finally {
    await broke.context.close();
    await service.stop();
  }
});
