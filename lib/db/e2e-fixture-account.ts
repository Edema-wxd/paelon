/**
 * The fixture staff account `tests/e2e/admin-booking.e2e.ts` signs in as.
 *
 * Deliberately a module with **no imports at all**. Playwright transforms the
 * spec that reads these constants and does not apply the tsconfig `@/*` mapping
 * to a test's transitive imports, so anything reachable from here would fail to
 * resolve under `npm run test:e2e`. The seeding that uses them runs in a
 * separate `tsx` process — see `lib/db/seed-e2e-admin.ts`.
 *
 * **The password below is not a credential.** It is a literal in the repository
 * precisely so that nobody is tempted to reuse a real one for the E2E, and it
 * unlocks nothing but a fixture row on a development database. The address is on
 * the reserved `.test` TLD, which cannot resolve anywhere; the seeding script
 * asserts that suffix before it writes, so this path can never overwrite a real
 * member of staff's account. Never seed it where a real person can reach it.
 */
export const E2E_ADMIN = {
  name: "Playwright Test Admin",
  email: "e2e-admin@paelon.test",
  password: "playwright-e2e-admin-not-a-real-password",
  role: "admin",
} as const;

/** Patient name on the fixture booking, so a stray row is obvious in the queue. */
export const E2E_BOOKING_PATIENT = "Playwright Admin Fixture";

/** The staff account `admin-saved-choices.e2e.ts` changes the role of. */
export const E2E_CONTRIBUTOR = {
  name: "Playwright Test Contributor",
  email: "e2e-contributor@paelon.test",
  role: "contributor",
} as const;

/**
 * The media library file `admin-refused-save.e2e.ts` describes. A row with no
 * file behind it: it has no dimensions, so the library never requests the URL.
 */
export const E2E_MEDIA = {
  key: "e2e-media-fixture",
  url: "https://media.paelon.test/e2e-media-fixture.png",
  filename: "playwright-media-fixture.png",
  alt: "Playwright fixture",
} as const;

/** A contact message and a corporate enquiry for `admin-refused-save.e2e.ts` to work through. */
export const E2E_CONTACT = {
  id: "e2e00000-0000-4000-8000-000000000001",
  name: "Playwright Contact Fixture",
  email: "e2e-contact@paelon.test",
  subject: "Playwright fixture",
  message: "Fixture message for the admin E2E.",
} as const;

export const E2E_ENQUIRY = {
  id: "e2e00000-0000-4000-8000-000000000002",
  companyName: "Playwright Fixture Company",
  contactName: "Playwright Enquiry Fixture",
  contactEmail: "e2e-enquiry@paelon.test",
  companySize: "1_50",
  sector: "Testing",
  requirements: "Fixture enquiry for the admin E2E.",
} as const;
