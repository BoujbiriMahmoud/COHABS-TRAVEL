import { expect, test, type Page, type Route, type TestInfo } from '@playwright/test';

import { acceptedDemoTerms, demoOrigin, fixtureNow, testService } from './travel-fixture';

// Scenario 2 booking experience against the real Travel API code, in-process, with its own in-memory database.
// Fixture houses are in Europe/Brussels: check-in 18:00 local (17:00 UTC in winter), checkout 10:00 local.

type Service = Awaited<ReturnType<typeof testService>>;
type Persona = 'demo-brussels' | 'demo-paris' | 'demo-london';
type Override = (route: Route, url: URL) => Promise<boolean>;

const name: Record<Persona, string> = {
  'demo-brussels': 'Paul Publisher', 'demo-paris': 'Broke Booker', 'demo-london': 'Demo resident · London',
};

async function connect(page: Page, service: Service, override?: Override) {
  const errors: string[] = [];
  const calls: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.route('**/api/travel/**', async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    calls.push(request.method() + ' ' + url.pathname);
    if (override && await override(route, url)) return;
    await route.fulfill({ response: await route.fetch({ url: service.origin + url.pathname, maxRetries: 0 }) });
  });
  return { errors, calls };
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

async function switchAccount(page: Page, persona: Persona) {
  await page.goto('/you');
  await page.getByTestId('demo-account-' + persona).click();
  await expect(page.getByTestId('you-resident-name')).toHaveText(name[persona]);
}

/** After the server clock jumps past the 12-hour demo session, the app asks for an explicit account. */
async function resumeSession(page: Page, path: string, persona: Persona) {
  await page.goto(path);
  await expect(page.getByTestId('session-ended')).toBeVisible();
  await page.getByTestId('session-ended').getByTestId('demo-account-' + persona).click();
  await expect(page.getByTestId('session-ended')).toHaveCount(0);
  // Open the booking as the new resident after the previous resident's navigation is cleared.
  await page.goto(path);
}

async function chooseDates(page: Page, checkIn: string, checkout: string) {
  await page.getByTestId('booking-check-in-field').click();
  await page.getByTestId('check-in-' + checkIn).click();
  await page.getByTestId('checkout-' + checkout).click();
}

// The London resident's seeded stay starts on 30 December, so 26–29 December is free to publish.
function publishLondon(service: Service) {
  return service.store.publish('demo-london', { startDate: '2026-12-26', checkoutDate: '2026-12-29', hostingConfirmed: true },
    'london-scenario2', acceptedDemoTerms).stay.id;
}

test('reviews the backend deposit and confirms only after explicit acceptance and simulated funding', async ({ page }, info) => {
  const service = await testService();
  const stayId = publishLondon(service);
  try {
    const { errors, calls } = await connect(page, service);
    await page.goto('/community/stay/' + stayId);
    await chooseDates(page, '2026-12-26', '2026-12-28');
    await expect(page.getByTestId('booking-insurance')).not.toBeChecked();
    await page.getByTestId('booking-insurance').click();
    await page.getByTestId('booking-submit').click();
    await expect(page).toHaveURL(/\/community\/review\//);
    const reviewUrl = page.url();

    // Every amount and rule comes from the review the server created.
    const review = page.getByTestId('booking-review');
    await expect(review).toContainText('Destination · London');
    await expect(review).toContainText('Demo House 6');
    await expect(review).toContainText('2 nights');
    await expect(page.getByTestId('review-check-in')).toContainText('From 18:00');
    await expect(page.getByTestId('review-checkout')).toContainText('By 10:00');
    await expect(page.getByTestId('review-security-hold')).toContainText('€100.00');
    await expect(page.getByTestId('review-deposit')).toContainText('€20.00');
    await expect(page.getByTestId('review-deposit')).toContainText('€30.00');
    await expect(page.getByTestId('review-insurance')).toContainText('€5.00');
    await expect(page.getByTestId('review-total')).toContainText('€155.00');
    await expect(page.getByTestId('review-cancellation')).toContainText('24 Dec 2026, 18:00');
    await expect(page.getByTestId('review-hold')).toBeVisible();
    await expect(page.getByTestId('terms-draft-banner')).toContainText('Hackathon draft');
    // Private details stay hidden until the booking is confirmed.
    await expect(page.getByTestId('booking-review-screen')).not.toContainText('Demo resident');
    await expect(page.getByTestId('booking-review-screen')).not.toContainText('Room 6');

    // Unchecked by default; confirmation is impossible without explicit acceptance.
    const acceptance = page.getByTestId('terms-acceptance');
    const confirm = page.getByTestId('review-confirm');
    await expect(acceptance).not.toBeChecked();
    await expect(confirm).toBeDisabled();
    await confirm.click({ force: true });
    expect(calls.filter((call) => call.endsWith('/confirm'))).toEqual([]);
    await checkWidth(page);
    await capture(page, info, 'scenario2-review.png');

    // The full document opens in the app and returning keeps the review exactly as it was.
    await acceptance.click();
    await expect(acceptance).toBeChecked();
    await page.getByTestId('terms-link').click();
    await expect(page).toHaveURL(/\/community\/terms\/?$/);
    const document = page.getByTestId('terms-document');
    for (let article = 1; article <= 10; article++) {
      await expect(document.getByText(new RegExp('^ARTICLE ' + article + '\\. '))).toHaveCount(1);
    }
    await expect(document.getByText('ELECTRONIC ACCEPTANCE', { exact: true })).toBeVisible();
    await document.getByText('ELECTRONIC ACCEPTANCE', { exact: true }).scrollIntoViewIfNeeded();
    await expect(page.getByTestId('terms-screen').getByTestId('terms-draft-banner')).toContainText('legal approval pending');
    await checkWidth(page);
    await capture(page, info, 'scenario2-terms.png');
    await page.getByTestId('terms-back').click();
    await expect(page).toHaveURL(reviewUrl);
    await expect(page.getByTestId('review-total')).toContainText('€155.00');
    await expect(acceptance).toBeChecked();

    // Back to the stay: the chosen dates and insurance are kept, and reviewing again resumes the same hold.
    await page.getByRole('button', { name: 'Back to stay' }).first().click();
    await expect(page.getByTestId('booking-check-in-field')).toContainText('26 December 2026');
    await expect(page.getByTestId('booking-checkout-field')).toContainText('28 December 2026');
    await expect(page.getByTestId('booking-insurance')).toBeChecked();
    await expect(page.getByTestId('booking-held')).toBeVisible();
    await expect(page.getByTestId('booking-submit')).toHaveText('Continue review');
    await page.getByTestId('booking-submit').click();
    await expect(page).toHaveURL(reviewUrl);

    // A declined simulated deposit never confirms the booking.
    await page.getByTestId('terms-acceptance').click();
    await page.getByTestId('funding-decline').click();
    await page.getByTestId('review-confirm').click();
    await expect(page.getByTestId('review-declined')).toBeVisible();
    await expect(page.getByTestId('booking-confirmed')).toHaveCount(0);
    expect(service.store.myBookings('demo-brussels')).toEqual([]);

    await page.getByTestId('funding-succeed').click();
    await expect(page.getByTestId('review-confirm')).toBeEnabled();
    await page.getByTestId('review-confirm').click();
    await expect(page).toHaveURL(/\/community\/booking\//);
    await expect(page.getByTestId('booking-confirmed')).toBeVisible();
    await expect(page.getByTestId('travel-booking-detail')).toContainText('Hosted by Demo resident · London');
    await expect(page.getByTestId('stay-state')).toHaveText('Confirmed · upcoming');
    await expect(page.getByTestId('stay-countdown')).toContainText('Check-in in');
    await expect(page.getByTestId('stay-deposit')).toContainText('€155.00');
    await expect(page.getByTestId('stay-preparation')).toContainText('pre-stay photos');
    await expect(page.getByTestId('booking-deadline')).toContainText('24 Dec 2026, 18:00');
    await expect(page.getByTestId('cancel-booking')).toBeEnabled();
    expect(service.store.myBookings('demo-brussels')[0].status).toBe('confirmed');
    await checkWidth(page);
    await capture(page, info, 'scenario2-confirmed.png');
    expect(errors).toEqual([]);
  } finally {
    await page.close();
    await service.stop();
  }
});

test('rejects a stale terms acceptance, resets it and shows that the terms changed', async ({ page }) => {
  const service = await testService();
  const stayId = publishLondon(service);
  let superseded = false;
  try {
    const { errors } = await connect(page, service, async (route, url) => {
      if (url.pathname.endsWith('/confirm') && !superseded) {
        superseded = true;
        await problem(route, 409, 'terms_superseded', 'The Travel terms changed. Review and accept the current version.');
        return true;
      }
      if (url.pathname === '/api/travel/terms' && superseded) {
        const response = await route.fetch({ url: service.origin + url.pathname, maxRetries: 0 });
        const current = await response.json();
        await route.fulfill({ response, body: JSON.stringify({ ...current, version: '2027-01-01-hackathon-draft', checksum: 'f'.repeat(64) }) });
        return true;
      }
      return false;
    });
    await page.goto('/community/stay/' + stayId);
    await chooseDates(page, '2026-12-26', '2026-12-27');
    await page.getByTestId('booking-submit').click();
    await page.getByTestId('terms-acceptance').click();
    await page.getByTestId('review-confirm').click();

    await expect(page.getByTestId('review-error')).toContainText('terms changed');
    await expect(page.getByTestId('review-terms-changed')).toBeVisible();
    await expect(page.getByTestId('terms-acceptance')).not.toBeChecked();
    await expect(page.getByTestId('terms-acceptance')).toBeDisabled();
    await expect(page.getByTestId('review-confirm')).toBeDisabled();
    await expect(page.getByTestId('booking-confirmed')).toHaveCount(0);
    expect(service.store.myBookings('demo-brussels')).toEqual([]);
    expect(errors).toEqual([]);
  } finally {
    await page.close();
    await service.stop();
  }
});

test('opens a pre-Scenario 2 listing only after the host accepts the hosting conditions', async ({ page }, info) => {
  const service = await testService();
  try {
    const { errors } = await connect(page, service);
    await switchAccount(page, 'demo-paris');
    await page.goto('/community/travel');
    await page.getByRole('button', { name: 'My availability', exact: true }).click();
    await page.getByTestId('travel-stay').filter({ hasText: 'Demo House 2' }).click();
    const panel = page.getByTestId('host-terms');
    await expect(panel).toBeVisible();
    await expect(page.getByTestId('host-terms-submit')).toBeDisabled();
    await capture(page, info, 'scenario2-host-terms.png');
    await panel.getByTestId('terms-acceptance').click();
    await page.getByTestId('host-terms-submit').click();
    await expect(page.getByTestId('host-terms')).toHaveCount(0);
    await checkWidth(page);

    await switchAccount(page, 'demo-brussels');
    const listing = service.store.myAvailability('demo-paris').find((item) => item.stay.house.name === 'Demo House 2');
    await page.goto('/community/stay/' + listing?.stay.id);
    await expect(page.getByTestId('booking-form')).toBeVisible();
    expect(errors).toEqual([]);
  } finally {
    await page.close();
    await service.stop();
  }
});

test('follows the confirmed stay through photos, check-in, checkout, inspection and promotional credits', async ({ page }, info) => {
  let now = fixtureNow();
  const service = await testService(':memory:', () => now);
  const stayId = service.store.publish('demo-brussels', { startDate: '2026-12-26', checkoutDate: '2026-12-29', hostingConfirmed: true },
    'brussels-operations', acceptedDemoTerms).stay.id;
  const { review } = service.store.startBookingReview('demo-paris', stayId, { startDate: '2026-12-26', checkoutDate: '2026-12-28' }, false, 'ops');
  service.store.confirmBooking('demo-paris', review.id, { terms: acceptedDemoTerms, simulatedFunding: 'succeed' });
  const bookingPath = '/community/booking/' + review.id;
  try {
    const { errors } = await connect(page, service);
    await switchAccount(page, 'demo-paris');
    await page.goto(bookingPath);
    await expect(page.getByTestId('stay-state')).toHaveText('Confirmed · upcoming');
    await expect(page.getByTestId('stay-countdown')).toContainText('Check-in in');
    await expect(page.getByTestId('stay-no-actions')).toBeVisible();
    await expect(page.getByTestId('stay-housekeeping')).toHaveText('Not started');

    // Within 24 hours of check-in the host records the synthetic pre-stay photos.
    now = new Date('2026-12-25T18:00:00Z');
    await resumeSession(page, bookingPath, 'demo-brussels');
    await page.getByTestId('stay-action-host_photo').click();
    await expect(page.getByTestId('stay-action-done')).toContainText('Pre-stay photos recorded');
    await expect(page.getByTestId('stay-evidence')).toContainText('Host pre-stay photos');
    await expect(page.getByTestId('stay-evidence').getByRole('img')).toBeVisible();

    // At check-in the traveller checks in and gets simulated access.
    now = new Date('2026-12-26T17:00:00Z');
    await resumeSession(page, bookingPath, 'demo-paris');
    await page.getByTestId('stay-action-check_in').click();
    await expect(page.getByTestId('stay-state')).toHaveText('In stay');
    await expect(page.getByTestId('stay-access')).toBeVisible();
    await expect(page.getByTestId('stay-countdown')).toContainText('Checkout in');
    await expect(page.getByTestId('stay-action-report_arrival_damage')).toBeVisible();
    await checkWidth(page);
    await capture(page, info, 'scenario2-in-stay.png');

    // Before checkout: photos, then a confirmed check-out.
    now = new Date('2026-12-28T08:00:00Z');
    await resumeSession(page, bookingPath, 'demo-paris');
    await page.getByTestId('stay-action-checkout_photo').click();
    await expect(page.getByTestId('stay-evidence')).toContainText('Checkout photos');
    await page.getByTestId('stay-action-check_out').click();
    await expect(page.getByTestId('stay-action-confirmation')).toBeVisible();
    await page.getByTestId('stay-action-confirmation-confirm').click();
    await expect(page.getByTestId('stay-state')).toHaveText('Checked out · inspection pending');
    await expect(page.getByTestId('stay-housekeeping')).toHaveText('Inspection pending');

    // The host inspects; the security hold settles and promotional credits are issued.
    await switchAccount(page, 'demo-brussels');
    await page.goto(bookingPath);
    await page.getByTestId('stay-action-simulate_inspection').click();
    await expect(page.getByTestId('stay-state')).toHaveText('Completed');
    await expect(page.getByTestId('stay-housekeeping')).toHaveText('Inspected');
    await expect(page.getByTestId('stay-settlement')).toContainText('Security hold settled');
    await expect(page.getByTestId('stay-settlement')).toContainText('€100.00');
    await capture(page, info, 'scenario2-settled.png');
    await page.goto('/you');
    await expect(page.getByTestId('travel-credits-balance')).toHaveText('2');
    await expect(page.getByTestId('travel-credits')).toContainText('no cash value');
    await expect(page.getByTestId('travel-credits')).toContainText('free nights');
    expect(errors).toEqual([]);
  } finally {
    await page.close();
    await service.stop();
  }
});
