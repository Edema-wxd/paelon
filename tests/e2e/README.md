# End-to-end tests

Playwright, mobile Chrome only. See the reasoning in `playwright.config.ts`.

```bash
npx playwright install chromium   # once
npm run test:e2e
```

## These need a database

Every page reads content through `lib/db/queries/*`. The specs run against
`next dev`, which loads `.env.local`, so before the first run:

```bash
cp .env.example .env.local        # fill in DATABASE_URL and RATE_LIMIT_SALT
npm run db:push
npm run db:seed
```

`tests/e2e/blog.e2e.ts` asserts structure — headings, roles, URL state, link
targets — rather than copy. The only post seeded is a layout fixture that will
be deleted, so any assertion keyed to its wording would break the day real
editorial content arrives. The one exception is the direct
`/blog/preview-post-layout-fixture` navigation, which exists to exercise every
Markdown block type; when the fixture goes, point those specs at a real post.
Since 2026-11-01 the fixture is unpublished (`lib/db/fix-demo-content.ts`), so
the blog specs need a published post to run against: until a real one exists
they fail on a missing article, which is the true state of the blog, not a flake.

## Booking writes to the database

`tests/e2e/booking.e2e.ts` covers the happy path CLAUDE.md's testing floor
requires: deep-link pre-fill, back navigation without state loss, the
`aria-live` step announcement, and the `PMH-YYYY-NNNNNN` reference on
`/book/confirmed`.

The submit spec posts to the real `/api/booking`, so it inserts a `bookings` row
named "Playwright Test Patient" and advances `booking_reference_seq`. That is
the point — a mocked endpoint would test the wizard against a fiction — but it
means the suite belongs against a development database, never production. The
rate limit is 5 submissions per hour per IP, so repeated local runs will
eventually get a 429 rather than a confirmation page.

`booking_reference_seq` lives in `drizzle/0001_constraints_triggers_sequences.sql`
and **`npm run db:push` does not create it** — push only syncs what drizzle-kit
can generate from the schema, and 0001 is hand-written. On a database that was
set up with push rather than migrate, every booking insert fails on
`nextval('booking_reference_seq')`. The same migration carries the `updated_at`
triggers, the NDPR consent CHECK constraints and the HMO trigram indexes, so a
pushed database is missing all of those too.

## The admin workflow needs a signed-in account

`tests/e2e/admin-booking.e2e.ts` signs in through the real login form, opens a
booking from the queue, moves it `new → contacted` with a note, and asserts the
timeline attributes the move to the actor by name. It also needs `AUTH_SECRET`
and `AUTH_URL` in `.env.local`.

The account it signs in as is seeded by `lib/db/seed-e2e-admin.ts`, which the
spec runs as a subprocess in `beforeAll`:

- It is a **fixture, not a credential**. The address is on the reserved `.test`
  TLD, the script asserts that suffix before writing, and it refuses to run when
  `NODE_ENV=production`. The password is a literal in
  `lib/db/e2e-fixture-account.ts` precisely so nobody reuses a real one. Never
  seed it anywhere a real person can reach it.
- It is a subprocess rather than an import because Playwright does not apply the
  tsconfig `@/*` mapping to a test's transitive imports — importing the script
  directly fails on `@/lib/env` inside `lib/db/client.ts`. Running it under
  `tsx` also gets `.env.local` loaded, which the Playwright process itself never
  does.
- It is not wired into `npm run db:seed`, and nothing in the app imports it: a
  hospital's seed command must not create an account with a published password
  as a side effect.

`AUTH_URL` pins the app's post-login redirect to a specific origin, so this spec
only works on the port `AUTH_URL` names. Running the dev server elsewhere needs
both overridden together:

```bash
AUTH_URL=http://localhost:3100 NEXT_PUBLIC_SITE_URL=http://localhost:3100 \
  npx next dev -p 3100
PLAYWRIGHT_BASE_URL=http://localhost:3100 npx playwright test admin-booking
```

That is worth knowing because `webServer.reuseExistingServer` is on outside CI:
if another project's dev server already holds port 3000, Playwright will happily
run the whole suite against it. The sign-in helper asserts on the dashboard
heading, which names the fixture account, rather than on the URL for exactly
that reason — a URL pattern is satisfied by any app answering on the port. It
does not wait for the admin nav, which sits behind the Menu button on a phone.

This spec writes a `users` row, a `bookings` row, `booking_status_history` rows
and the `auth.login`, `booking.viewed` and `booking.status_changed` audit
entries. Development database only.

`tests/e2e/admin-saved-choices.e2e.ts` uses the same account and seeding. It
assigns a booking, changes a fixture contributor's role, and clears the filters
on every kind of filtered list, checking each time that the fields show what is
saved. It also writes to the database, so the same rule applies.

Its Back and Forward tests guard `components/admin/history-retry.tsx`, and the
fault that works around never shows in `next dev`. To test it, stop the dev
server, build, and serve the build on port 3000. Playwright then uses it instead
of starting `next dev`:

```bash
npm run build
npm run start
```

```bash
npx playwright test admin-saved-choices
```

`tests/e2e/admin-refused-save.e2e.ts` uses the same account and seeding. It has
a save refused on each admin form with something to type or choose, and checks
that the entries stay, then that a successful save shows the stored values. It
also presses each Save button with the keyboard and checks that focus stays on
it. It signs in once for the whole file, because five sign-ins in 15 minutes is the
limit. It puts the About page and settings back as they were, and leaves behind
a deactivated `e2e-new-…@paelon.test` account per run and a media library row
with no file, `playwright-media-fixture.png`, plus one contact message and one
corporate enquiry, both named "Playwright…". The same rule applies.
