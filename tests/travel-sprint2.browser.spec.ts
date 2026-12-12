import { expect, test, type Page, type Route, type TestInfo } from '@playwright/test';

import { acceptedDemoTerms, demoOrigin, testService } from './travel-fixture';

// Every test drives the real Travel API code in-process against its own in-memory database.
// The fixture clock is 2026-12-24 11:00 UTC; every fixture house is in Europe/Brussels with 18:00 check-in.

type Service = Awaited<ReturnType<typeof testService>>;
type Override = (route: Route, url: URL) => Promise<boolean>;

async function connect(page: Page, service: Service, override?: Override) {
  const calls: string[] = [];
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.route('**/api/travel/**', async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    calls.push(request.method() + ' ' + url.pathname);
    if (override && await override(route, url)) return;
    const response = await route.fetch({ url: service.origin + url.pathname, maxRetries: 0 });
    await route.fulfill({ response });
  });
  return { calls, errors };
}

function problem(route: Route, status: number, code: string, message: string) {
  return route.fulfill({
    status,
    headers: { 'Access-Control-Allow-Origin': demoOrigin, 'Content-Type': 'application/json' },
    body: JSON.stringify({ code, message }),
  });
}

async function checkWidth(page: Page) {
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toEqual(page.viewportSize()?.width);
}

async function capture(page: Page, info: TestInfo, file: string) {
  if (info.project.name !== 'mobile-390') return;
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  await page.screenshot({ path: info.outputPath(file), animations: 'disabled', fullPage: true });
}

async function switchAccount(page: Page, persona: 'demo-brussels' | 'demo-paris' | 'demo-london', city: string) {
  await page.getByTestId('tab-you').click();
  await page.getByTestId('demo-account-' + persona).click();
  await expect(page.getByTestId('you-resident-name')).toHaveText('Demo resident · ' + city);
}

async function openTravel(page: Page, view: 'Available stays' | 'My availability' | 'My bookings') {
  await page.goto('/community/travel');
  await page.getByRole('button', { name: view, exact: true }).click();
}

/** Seeded listings predate Scenario 2: their hosts must accept the current terms before residents can book. */
function openSeededListing(service: Service, host: string, house: string) {
  const listing = service.store.myAvailability(host).find((item) => item.stay.house.name === house);
  if (!listing) throw new Error('Expected the seeded stay in ' + house);
  service.store.acceptHostingTerms(host, listing.stay.id, acceptedDemoTerms);
  return listing.stay.id;
}

/** "Review booking" opens the review; the booking exists only after explicit acceptance and confirmation. */
async function confirmOnReview(page: Page) {
  await expect(page).toHaveURL(/\/community\/review\//);
  await expect(page.getByTestId('review-confirm')).toBeDisabled();
  await page.getByTestId('terms-acceptance').click();
  await page.getByTestId('review-confirm').click();
  await expect(page).toHaveURL(/\/community\/booking\//);
  await expect(page.getByTestId('booking-confirmed')).toBeVisible();
}

async function chooseDates(page: Page, prefix: 'travel' | 'booking', checkIn: string, checkout: string) {
  await page.getByTestId(prefix + '-check-in-field').click();
  await page.getByTestId('check-in-' + checkIn).click();
  await page.getByTestId('checkout-' + checkout).click();
}

test('keeps one resident across tabs, publishes, books as another persona and shows the host the booking', async ({ page }, info) => {
  const service = await testService();
  try {
    const { calls, errors } = await connect(page, service);
    const sessions = () => calls.filter((call) => call === 'POST /api/travel/demo/session').length;

    await page.goto('/feed');
    await expect(page.getByTestId('feed-screen')).toContainText('Demo House 1 · Brussels');
    await page.getByTestId('tab-house').click();
    await expect(page.getByTestId('house-identity')).toContainText('Demo House 1');
    await expect(page.getByTestId('house-identity')).toContainText('Room 1');
    await page.getByTestId('tab-you').click();
    await expect(page.getByTestId('you-resident-name')).toHaveText('Demo resident · Brussels');
    await expect(page.getByTestId('you-resident-house')).toHaveText('Demo House 1 · Brussels');
    await page.reload();
    await expect(page.getByTestId('you-resident-house')).toHaveText('Demo House 1 · Brussels');
    await expect(page.getByText('Juniper House')).toHaveCount(0);
    expect(sessions()).toBe(1);

    // Publish as the Brussels resident.
    await page.goto('/community');
    await page.getByTestId('community-travel-link').click();
    await page.getByTestId('travel-publish-action').click();
    await expect(page.getByTestId('travel-assigned-room')).toContainText('Demo House 1');
    await chooseDates(page, 'travel', '2026-12-26', '2026-12-31');
    await expect(page.getByTestId('travel-nights')).toHaveText('5 nights');
    await page.getByTestId('travel-hosting-confirmation').click();
    await page.getByTestId('terms-acceptance').click();
    await page.getByTestId('travel-submit').click();
    await expect(page.getByTestId('travel-published')).toBeVisible();

    await page.getByTestId('travel-stay').filter({ hasText: 'Demo House 1' }).click();
    await expect(page).toHaveURL(/\/community\/stay\//);
    const detail = page.getByTestId('travel-stay-detail');
    await expect(detail).toContainText('Your room · Room 1');
    await expect(detail).toContainText('Open for booking');
    await expect(detail).toContainText('No bookings');
    await expect(page.getByTestId('stay-no-bookings')).toBeVisible();
    await expect(page.getByTestId('withdraw-availability')).toBeEnabled();
    await expect(page.getByTestId('booking-form')).toHaveCount(0);
    await checkWidth(page);

    // Switch deliberately to the Paris resident: every tab now shows Paris.
    await switchAccount(page, 'demo-paris', 'Paris');
    await expect(page.getByTestId('you-resident-house')).toHaveText('Demo House 2 · Paris');
    await page.getByTestId('tab-house').click();
    await expect(page.getByTestId('house-identity')).toContainText('Demo House 2');
    await page.getByTestId('tab-feed').click();
    await expect(page.getByTestId('feed-screen')).toContainText('Demo House 2 · Paris');

    await openTravel(page, 'Available stays');
    const offer = page.getByTestId('travel-stay').filter({ hasText: 'Demo House 1' });
    await expect(offer).toHaveCount(1);
    await expect(page.getByTestId('travel-stay').filter({ hasText: 'Demo House 2' })).toHaveCount(0);
    await offer.click();
    await expect(page.getByTestId('travel-stay-detail')).not.toContainText('Room 1');
    await page.getByTestId('booking-check-in-field').click();
    await expect(page.getByTestId('check-in-2026-12-25')).toBeDisabled();
    await expect(page.getByTestId('check-in-2026-12-31')).toBeDisabled();
    await page.getByTestId('check-in-2026-12-27').click();
    await expect(page.getByTestId('booking-nights')).toHaveText('1 night');
    await expect(page.getByTestId('checkout-2026-12-27')).toBeDisabled();
    await page.getByTestId('checkout-2026-12-30').click();
    await expect(page.getByTestId('booking-nights')).toHaveText('3 nights');
    await checkWidth(page);
    await capture(page, info, 'sprint2-booking-form.png');

    await page.getByTestId('booking-submit').click();
    await confirmOnReview(page);
    const booking = page.getByTestId('travel-booking-detail');
    await expect(booking).toContainText('Demo House 1');
    await expect(booking).toContainText('Hosted by Demo resident · Brussels');
    await expect(booking).toContainText('3 nights');
    await expect(page.getByTestId('booking-check-in-at')).toContainText('27 Dec 2026, 18:00');
    await expect(page.getByTestId('booking-deadline')).toContainText('25 Dec 2026, 18:00');
    await expect(page.getByTestId('cancel-booking')).toBeEnabled();
    await checkWidth(page);
    await capture(page, info, 'sprint2-booking-detail.png');

    await openTravel(page, 'My bookings');
    await expect(page.getByTestId('travel-booking')).toHaveCount(1);
    await expect(page.getByTestId('travel-booking')).toContainText('Confirmed');

    // Back as the host: the published stay shows the booking from the API.
    await switchAccount(page, 'demo-brussels', 'Brussels');
    await openTravel(page, 'My availability');
    const mine = page.getByTestId('travel-stay').filter({ hasText: 'Demo House 1' });
    await expect(mine).toContainText('Partly booked');
    await mine.click();
    await expect(page.getByTestId('stay-booking')).toContainText('Demo resident · Paris is staying in your room');
    await expect(page.getByTestId('stay-remaining-dates')).toContainText('26 Dec – 27 Dec 2026');
    await expect(page.getByTestId('stay-booked-dates')).toContainText('27 Dec – 30 Dec 2026');
    await expect(page.getByTestId('withdraw-blocked')).toContainText('confirmed booking');
    await expect(page.getByTestId('withdraw-availability')).toHaveCount(0);
    await checkWidth(page);
    await capture(page, info, 'sprint2-host-detail.png');

    await page.reload();
    await expect(page.getByTestId('stay-booking')).toContainText('Demo resident · Paris');
    expect(sessions()).toBe(3);
    expect(errors).toEqual([]);
  } finally {
    await service.stop();
  }
});

test('allows cancellation only before the deadline and never shows success before the API confirms', async ({ page }, info) => {
  const service = await testService();
  const paris = service.store.publish('demo-paris', { startDate: '2026-12-24', checkoutDate: '2026-12-26', hostingConfirmed: true }, 'paris-short-stay', acceptedDemoTerms);
  openSeededListing(service, 'demo-madrid', 'Demo House 3');
  let failNextCancel = true;
  try {
    const { errors } = await connect(page, service, async (route, url) => {
      if (route.request().method() === 'POST' && url.pathname.endsWith('/cancel') && failNextCancel) {
        failNextCancel = false;
        await problem(route, 503, 'server_error', 'Travel is temporarily unavailable. Try again.');
        return true;
      }
      return false;
    });

    // Check-in today at 18:00: the deadline passed 48 hours earlier, so the API refuses cancellation.
    await page.goto('/community/stay/' + paris.stay.id);
    await chooseDates(page, 'booking', '2026-12-24', '2026-12-25');
    await page.getByTestId('booking-submit').click();
    await confirmOnReview(page);
    await expect(page.getByTestId('booking-deadline')).toContainText('22 Dec 2026, 18:00');
    await expect(page.getByTestId('cancel-blocked')).toContainText(
      'This stay can no longer be cancelled because check-in is less than 48 hours away or the cancellation deadline has passed.');
    await expect(page.getByTestId('cancel-booking')).toBeDisabled();
    await capture(page, info, 'sprint2-cancel-closed.png');

    // A seeded Madrid stay checks in on 27 December, so cancellation is still open.
    await openTravel(page, 'Available stays');
    await page.getByTestId('travel-stay').filter({ hasText: 'Demo House 3' }).click();
    await chooseDates(page, 'booking', '2026-12-27', '2026-12-30');
    await page.getByTestId('booking-submit').click();
    await confirmOnReview(page);
    await expect(page.getByTestId('booking-deadline')).toContainText('25 Dec 2026, 18:00');

    await page.getByTestId('cancel-booking').click();
    await expect(page.getByTestId('cancel-confirmation')).toBeVisible();
    await page.getByTestId('cancel-confirmation-keep').click();
    await expect(page.getByTestId('cancel-confirmation')).toHaveCount(0);
    await expect(page.getByTestId('travel-booking-detail')).toContainText('Confirmed');

    await page.getByTestId('cancel-booking').click();
    await page.getByTestId('cancel-confirmation-confirm').click();
    await expect(page.getByTestId('cancel-error')).toContainText('Try again.');
    await expect(page.getByTestId('cancel-success')).toHaveCount(0);
    await expect(page.getByTestId('travel-booking-detail')).toContainText('Confirmed');
    expect(service.store.myBookings('demo-madrid')[0].status).toBe('confirmed');
    await capture(page, info, 'sprint2-cancel-confirm.png');

    await page.getByTestId('cancel-confirmation-confirm').click();
    await expect(page.getByTestId('cancel-success')).toBeVisible();
    await expect(page.getByTestId('travel-booking-detail')).toContainText('Cancelled');
    await expect(page.getByTestId('cancel-state')).toHaveText('This booking was cancelled.');
    expect(service.store.myBookings('demo-madrid')[0].status).toBe('cancelled');
    await expect(page.getByTestId('stay-settlement')).toContainText('Deposit refunded');
    await expect(page.getByTestId('stay-settlement')).toContainText('€150.00');

    await openTravel(page, 'My bookings');
    await expect(page.getByTestId('travel-booking').filter({ hasText: 'Demo House 3' })).toContainText('Cancelled');
    await expect(page.getByTestId('travel-booking').filter({ hasText: 'Demo House 2' })).toContainText('Cancellation closed');
    expect(errors).toEqual([]);
  } finally {
    await service.stop();
  }
});

test('keeps chosen dates after a booking conflict, blocks repeated taps and refreshes the listing', async ({ page }) => {
  const service = await testService();
  const listing = { id: openSeededListing(service, 'demo-paris', 'Demo House 2') };
  let bookingRequests = 0;
  let releaseBooking: () => void = () => undefined;
  const held = new Promise<void>((resolve) => { releaseBooking = resolve; });
  try {
    const { errors } = await connect(page, service, async (route, url) => {
      if (route.request().method() === 'POST' && url.pathname.endsWith('/bookings')) {
        bookingRequests++;
        if (bookingRequests === 2) await held;
      }
      return false;
    });

    await page.goto('/community/stay/' + listing.id);
    await chooseDates(page, 'booking', '2026-12-26', '2026-12-28');
    // Another resident books the same nights while this screen is open.
    const london = service.store.startBookingReview('demo-london', listing.id, { startDate: '2026-12-27', checkoutDate: '2026-12-29' }, false, 'london-first');
    service.store.confirmBooking('demo-london', london.review.id, { terms: acceptedDemoTerms, simulatedFunding: 'succeed' });
    await page.getByTestId('booking-submit').click();
    await expect(page.getByTestId('booking-error')).toContainText('already booked');
    await expect(page.getByTestId('booking-check-in-field')).toContainText('26 December 2026');
    await expect(page.getByTestId('booking-checkout-field')).toContainText('28 December 2026');
    await expect(page.getByTestId('stay-booked-dates')).toContainText('27 Dec – 29 Dec 2026');
    await expect(page.getByTestId('booking-submit')).toBeDisabled();

    // Pick the remaining night and tap twice: only one request leaves the app.
    await chooseDates(page, 'booking', '2026-12-26', '2026-12-27');
    await expect(page.getByTestId('booking-date-problem')).toHaveCount(0);
    await page.getByTestId('booking-submit').click();
    await expect(page.getByTestId('booking-submit')).toBeDisabled();
    await page.getByTestId('booking-submit').click({ force: true });
    releaseBooking();
    await expect(page).toHaveURL(/\/community\/review\//);
    expect(bookingRequests).toBe(2);
    // A review only holds the room: nothing is booked until the resident confirms.
    expect(service.store.myBookings('demo-brussels')).toHaveLength(0);
    await confirmOnReview(page);
    expect(service.store.myBookings('demo-brussels')).toHaveLength(1);
    expect(errors).toEqual([]);
  } finally {
    releaseBooking();
    await service.stop();
  }
});

test('asks for an explicit demo account when the session ends', async ({ page }) => {
  const service = await testService();
  let expired = true;
  try {
    const { errors } = await connect(page, service, async (route, url) => {
      if (url.pathname === '/api/travel/demo/session') {
        if (route.request().postData()?.includes('persona')) expired = false;
        return false;
      }
      if (!expired) return false;
      await problem(route, 401, 'unauthenticated', 'Start a valid Travel session to continue.');
      return true;
    });
    await page.goto('/you');
    await expect(page.getByTestId('session-ended')).toBeVisible();
    await expect(page.getByTestId('session-ended')).toContainText('Choose a demo account');
    await page.getByTestId('session-ended').getByTestId('demo-account-demo-london').click();
    await expect(page.getByTestId('session-ended')).toHaveCount(0);
    await expect(page.getByTestId('you-resident-name')).toHaveText('Demo resident · London');
    await expect(page.getByTestId('you-resident-house')).toHaveText('Demo House 6 · London');
    expect(errors).toEqual([]);
  } finally {
    await service.stop();
  }
});

test('states honestly when the Travel service has no Sprint 2 routes', async ({ page }) => {
  const service = await testService();
  const sprint2 = /^\/api\/travel\/(me|my-availability|bookings)(\/|$)|^\/api\/travel\/availability\/[^/]+/;
  try {
    const { errors } = await connect(page, service, async (route, url) => {
      if (sprint2.test(url.pathname)) {
        await problem(route, 404, 'not_found', 'This Travel action is unavailable.');
        return true;
      }
      if (url.pathname === '/api/travel/demo/session' && route.request().postData()?.includes('persona')) {
        await problem(route, 400, 'invalid_fields', 'The server assigns the demo resident.');
        return true;
      }
      return false;
    });
    await page.goto('/house');
    await expect(page.getByTestId('house-identity')).toContainText('Demo House 1');
    await page.getByTestId('tab-you').click();
    await expect(page.getByTestId('you-resident-name')).toHaveText('Demo resident');
    await page.getByTestId('demo-account-demo-paris').click();
    await expect(page.getByTestId('demo-account-error')).toContainText('can’t switch to that demo account');
    await expect(page.getByTestId('you-resident-house')).toHaveText('Demo House 1 · Brussels');

    await openTravel(page, 'My bookings');
    await expect(page.getByText('Bookings aren’t available yet')).toBeVisible();
    await page.getByRole('button', { name: 'Available stays', exact: true }).click();
    await page.getByTestId('travel-stay').first().click();
    await expect(page.getByText('Stay details aren’t available yet')).toBeVisible();
    await expect(page.getByTestId('booking-form')).toHaveCount(0);
    expect(errors).toEqual([]);
  } finally {
    await service.stop();
  }
});
