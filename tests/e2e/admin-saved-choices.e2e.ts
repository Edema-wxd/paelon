import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { promisify } from "node:util";

import { expect, test, type Locator, type Page } from "@playwright/test";

import { E2E_ADMIN, E2E_CONTRIBUTOR } from "@/lib/db/e2e-fixture-account";

/**
 * Admin drop-downs and tick boxes show what is saved, not what they first showed.
 *
 * React resets a form after its action, and ignores a new `defaultValue` on a
 * select and a new `defaultChecked` on a checkbox. Two faults followed: a saved
 * assignment or role jumped back on screen, so a second Save undid it, and
 * "Clear filters" cleared the list but not the fields. Only a browser shows
 * either, which is why this is here and not in the unit suite.
 *
 * The Back and Forward tests guard a third: the address changed and the list
 * and its fields did not (`components/admin/history-retry.tsx`). That fault
 * needs a production build, so against `next dev` they pass with or without
 * the fix. `README.md` has the commands.
 *
 * Needs the same database and fixture account as `admin-booking.e2e.ts`, and
 * writes to it. Development database only.
 */

// The same reasons as `admin-booking.e2e.ts`: seeding, argon2, cold compiles.
// "default" runs these one at a time: every test signs in, and a sixth sign-in
// at once from one address meets the login rate limit.
test.describe.configure({ mode: "default", timeout: 120_000 });

let bookingReference: string | null = null;

test.beforeAll(async () => {
  const envFile = ".env.local";
  const { stdout } = await promisify(execFile)(
    "node",
    [
      ...(existsSync(envFile) ? [`--env-file=${envFile}`] : []),
      "./node_modules/.bin/tsx",
      "lib/db/seed-e2e-admin.ts",
    ],
    { timeout: 60_000 },
  );
  const parsed = JSON.parse(stdout.trim().split("\n").at(-1) ?? "{}") as {
    bookingReference?: string | null;
  };
  bookingReference = parsed.bookingReference ?? null;
});

test.beforeEach(async ({ page }) => {
  await page.goto("/admin/login");
  await page.getByLabel("Email address").fill(E2E_ADMIN.email);
  await page.getByLabel("Password").fill(E2E_ADMIN.password);
  await page.getByRole("button", { name: "Sign in" }).click();
  // Not the nav, which is behind a Menu button at this width.
  await expect(page.getByRole("heading", { level: 1, name: /^Welcome back/ })).toBeVisible({
    timeout: 30_000,
  });
});

/**
 * Press a save button and wait for the answer to reach the page. `button` must
 * be found by its resting label: that returns only when the save is on screen.
 */
async function save(page: Page, button: Locator): Promise<void> {
  const answered = page.waitForResponse(
    (response) => response.request().method() === "POST" && response.ok(),
  );
  await button.click();
  await answered;
  await expect(button).toBeEnabled();
}

/** Save `value`, save again untouched, then reload: it must hold throughout. */
async function expectChoiceToHold(
  page: Page,
  select: Locator,
  button: Locator,
  message: Locator,
  value: string,
): Promise<void> {
  await select.selectOption(value);
  await save(page, button);
  await expect(message).toBeVisible({ timeout: 15_000 });
  await expect(select).toHaveValue(value);

  await save(page, button);
  await expect(select).toHaveValue(value);

  await page.reload();
  await expect(select).toHaveValue(value);
}

test("an assignment stays chosen after Save, and a second Save keeps it", async ({
  page,
}) => {
  test.skip(bookingReference === null, "No branch is published, so no booking could be seeded.");

  await page.goto("/admin/bookings?sort=createdAt&dir=desc");
  await page.getByRole("link", { name: bookingReference as string }).click();
  // The list's filters have an "Assigned to" of their own.
  await expect(
    page.getByRole("heading", { level: 1, name: bookingReference as string }),
  ).toBeVisible({ timeout: 30_000 });

  const select = page.getByLabel("Assigned to");
  const form = page.locator("form", { has: select });
  const me = await select
    .getByRole("option", { name: E2E_ADMIN.name, includeHidden: true })
    .getAttribute("value");

  for (const value of [me ?? "", ""]) {
    await expectChoiceToHold(
      page,
      select,
      form.getByRole("button", { name: "Save", exact: true }),
      form.locator("[aria-live] p"),
      value,
    );
  }
});

test("a role stays chosen after Save role, and a second save keeps it", async ({ page }) => {
  await page.goto("/admin/users");

  const row = page.getByRole("listitem").filter({ hasText: E2E_CONTRIBUTOR.email });
  const select = row.getByLabel("Role");
  const current = await select.inputValue();

  for (const role of current === "editor" ? ["contributor", "editor"] : ["editor", "contributor"]) {
    await expectChoiceToHold(
      page,
      select,
      row.getByRole("button", { name: "Save role" }),
      row.locator("[aria-live] p"),
      role,
    );
  }
});

/** One path per filter form. The other content lists share the FAQs one. */
const FILTERED_LISTS = [
  "/admin/bookings",
  "/admin/contact",
  "/admin/corporate-enquiries",
  "/admin/faqs",
  "/admin/audit",
];

/** The visible filter fields that hold anything, as `name=value`. */
function filledFields(form: Locator): Promise<string[]> {
  return form.evaluate((element) =>
    [...(element as HTMLFormElement).elements].flatMap((field) => {
      if (field instanceof HTMLSelectElement) {
        return field.value ? [`${field.name}=${field.value}`] : [];
      }
      if (!(field instanceof HTMLInputElement) || field.type === "hidden") return [];
      const filled = field.type === "checkbox" ? field.checked : field.value !== "";
      return filled ? [`${field.name}=${field.value}`] : [];
    }),
  );
}

/** Choose something in every field but the text ones, and return what was chosen. */
async function fillFilters(form: Locator): Promise<string[]> {
  for (const select of await form.locator("select").all()) {
    await select.selectOption({ index: 1 });
  }
  for (const checkbox of await form.getByRole("checkbox").all()) await checkbox.check();
  for (const date of await form.locator('input[type="date"]').all()) {
    await date.fill("2026-01-15");
  }
  const chosen = await filledFields(form);
  expect(chosen.length).toBeGreaterThan(0);
  return chosen;
}

for (const path of FILTERED_LISTS) {
  test(`Clear filters empties every field on ${path}`, async ({ page }) => {
    await page.goto(path);
    const apply = page.getByRole("button", { name: "Apply filters" });
    const form = page.locator("form", { has: apply });
    await expect(apply).toBeVisible({ timeout: 30_000 });

    const chosen = await fillFilters(form);

    await apply.click();
    const clear = form.getByRole("link", { name: "Clear filters" });
    await expect(clear).toBeVisible({ timeout: 30_000 });
    expect(await filledFields(form)).toEqual(chosen);

    await clear.click();
    await expect(clear).toBeHidden({ timeout: 15_000 });
    expect(new URL(page.url()).search).toBe("");
    expect(await filledFields(form)).toEqual([]);
  });

  test(`Back and Forward change the list and its fields on ${path}`, async ({ page }) => {
    const main = page.locator("main");
    const apply = page.getByRole("button", { name: "Apply filters" });
    const form = page.locator("form", { has: apply });
    const clear = form.getByRole("link", { name: "Clear filters" });

    await page.goto(path);
    await expect(apply).toBeVisible({ timeout: 30_000 });
    const chosen = await fillFilters(form);
    await apply.click();
    await expect(clear).toBeVisible({ timeout: 30_000 });
    const filteredUrl = page.url();

    // A new load each round: only the first Back to a loaded page stalled. Both
    // texts are read each round too, as other specs add rows meanwhile. The
    // pauses are a person's: pressed at once, Back more often worked anyway. The
    // fault is not certain even so, about one press in two here.
    for (let round = 0; round < 3; round += 1) {
      await page.goto(filteredUrl, { waitUntil: "networkidle" });
      await page.waitForTimeout(1_500);
      const filtered = await main.innerText();
      await clear.click();
      await expect(clear).toBeHidden({ timeout: 15_000 });
      const everything = await main.innerText();
      expect(everything).not.toBe(filtered);
      await page.waitForTimeout(300);

      await page.goBack({ waitUntil: "commit" });
      await expect.poll(() => main.innerText()).toBe(filtered);
      expect(page.url()).toBe(filteredUrl);
      expect(await filledFields(form)).toEqual(chosen);

      await page.goForward({ waitUntil: "commit" });
      await expect.poll(() => main.innerText()).toBe(everything);
      expect(new URL(page.url()).search).toBe("");
      expect(await filledFields(form)).toEqual([]);
    }
  });
}
