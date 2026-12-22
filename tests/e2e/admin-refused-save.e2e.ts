import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { promisify } from "node:util";

import { expect, test, type BrowserContext, type Locator, type Page } from "@playwright/test";

import {
  E2E_ADMIN,
  E2E_CONTACT,
  E2E_CONTRIBUTOR,
  E2E_ENQUIRY,
  E2E_MEDIA,
} from "@/lib/db/e2e-fixture-account";

/**
 * A refused save leaves the form as it was typed; a successful one shows what
 * was stored.
 *
 * React resets a form after its action whatever the action answered, so a
 * refusal used to put the old values back under "Check the highlighted fields."
 * See `components/admin/use-admin-form.ts`. Only a browser shows it.
 *
 * The "Focus stays" tests press each Save button with the keyboard and check it
 * still has focus afterwards, refused or saved. The buttons used to be
 * `disabled` while saving, which drops focus to `<body>`. See
 * `components/admin/busy-button.tsx`. They are in this file because they save
 * the same About page and settings, which two workers would overwrite.
 *
 * Needs the same database and fixture accounts as `admin-booking.e2e.ts`, and
 * writes to it. Development database only.
 */

// The same reasons as `admin-booking.e2e.ts`: seeding, argon2, cold compiles.
// One worker for the file, so it signs in once: sign-ins are rate limited.
test.describe.configure({ mode: "default", timeout: 120_000 });
test.use({ actionTimeout: 15_000 });

/** A well-formed id that no row has. */
const MISSING_ID = "00000000-0000-4000-8000-000000000000";

let bookingReference: string | null = null;
let session: Awaited<ReturnType<BrowserContext["storageState"]>>;

test.beforeAll(async ({ browser }) => {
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

  const page = await browser.newPage();
  await page.goto("/admin/login");
  await page.getByLabel("Email address").fill(E2E_ADMIN.email);
  await page.getByLabel("Password").fill(E2E_ADMIN.password);
  await page.getByRole("button", { name: "Sign in" }).click();
  // Not the nav, which is behind a Menu button at this width.
  await expect(page.getByRole("heading", { level: 1, name: /^Welcome back/ })).toBeVisible({
    timeout: 30_000,
  });
  session = await page.context().storageState();
  await page.close();
});

test.beforeEach(async ({ context }) => {
  await context.addCookies(session.cookies);
});

/**
 * Wait for a control to be on screen and wired up. Typing or pressing before
 * React has hydrated the form tests the browser's own behaviour, not ours.
 */
async function ready(control: Locator): Promise<void> {
  await expect(control).toBeVisible({ timeout: 30_000 });
  await expect
    .poll(
      () =>
        control.evaluate((element) =>
          Object.keys(element).some((key) => key.startsWith("__reactProps")),
        ),
      { timeout: 30_000 },
    )
    .toBe(true);
}

/** Open the seeded booking, or skip when there is none. */
async function openBooking(page: Page): Promise<void> {
  test.skip(bookingReference === null, "No branch is published, so no booking could be seeded.");
  await page.goto("/admin/bookings?sort=createdAt&dir=desc");
  await page.getByRole("link", { name: bookingReference as string }).click();
  await expect(
    page.getByRole("heading", { level: 1, name: bookingReference as string }),
  ).toBeVisible({ timeout: 30_000 });
}

/**
 * Point a form at a row that is gone, as if a colleague had removed it since
 * the page loaded. Returns a function that puts the real id back.
 */
async function pointAtMissingRow(form: Locator, name: string): Promise<() => Promise<void>> {
  const input = form.locator(`input[name="${name}"]`);
  const real = await input.inputValue();
  const set = (value: string) =>
    input.evaluate((element, next) => {
      (element as HTMLInputElement).value = next;
    }, value);
  await set(MISSING_ID);
  return () => set(real);
}

/**
 * Press a button with Enter, press it again while it works, wait for `result`,
 * and check the button never lost focus and sent one request.
 */
async function pressAndKeepFocus(page: Page, button: Locator, result: Locator): Promise<void> {
  await ready(button);
  // Held by element: its label changes while it works.
  const element = await button.elementHandle();
  if (!element) throw new Error("The button left the page.");
  const focused = () => element.evaluate((node) => node === document.activeElement);

  let posts = 0;
  await page.route("**/admin/**", async (route) => {
    if (route.request().method() === "POST") {
      posts += 1;
      // Slowed so the working state can be seen and pressed.
      await new Promise((resolve) => setTimeout(resolve, 500));
    }
    await route.continue();
  });

  await button.focus();
  await page.keyboard.press("Enter");
  await expect
    .poll(() => element.evaluate((node) => node.matches(":disabled, [aria-disabled='true']")))
    .toBe(true);
  expect(await focused(), "focus while saving").toBe(true);
  await page.keyboard.press("Enter");

  await expect(result).toBeVisible();
  await expect.poll(() => element.textContent()).not.toMatch(/…$/);
  expect(await focused(), "focus after saving").toBe(true);
  expect(posts, "requests sent").toBe(1);
  await page.unrouteAll({ behavior: "wait" });
}

test("About page: a refusal keeps the motto and tick boxes, a save shows what was stored", async ({
  page,
}) => {
  await page.goto("/admin/about");
  const motto = page.getByLabel("Motto");
  const draft = page.getByLabel("This copy is a draft nobody at Paelon has confirmed");
  const publish = page.getByLabel("Publish the About page");
  const button = page.getByRole("button", { name: "Save About page" });
  const form = page.locator("form", { has: motto });
  await ready(motto);
  const before = {
    motto: await motto.inputValue(),
    draft: await draft.isChecked(),
    publish: await publish.isChecked(),
  };

  await motto.fill("  Typed by Playwright  ");
  await draft.check();
  await publish.check();
  // Slowed so the pending state can be seen: it is what stops a second press.
  await page.route("**/admin/about", async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 500));
    await route.continue();
  }, { times: 1 });
  await motto.press("Enter");
  await expect(form.getByRole("button", { name: "Saving…" })).toBeDisabled();

  await expect(form.getByRole("alert")).toHaveText("Check the highlighted fields.");
  await expect(form.getByText("Cannot publish placeholder copy.")).toBeVisible();
  await expect(button).toBeEnabled();
  await expect(motto).toHaveValue("  Typed by Playwright  ");
  await expect(draft).toBeChecked();
  await expect(publish).toBeChecked();
  await expect(motto).toBeFocused();

  // Refused twice, still kept.
  await button.click();
  await expect(button).toBeEnabled();
  await expect(motto).toHaveValue("  Typed by Playwright  ");
  await expect(draft).toBeChecked();

  // Saved as a draft: the stored motto is trimmed, and the field says so.
  await publish.uncheck();
  await button.click();
  await expect(form.getByRole("status")).toContainText("Saved as a draft");
  await expect(motto).toHaveValue("Typed by Playwright");
  await expect(draft).toBeChecked();
  await expect(publish).not.toBeChecked();

  // Put the page back as it was.
  await motto.fill(before.motto);
  await draft.setChecked(before.draft);
  await publish.setChecked(before.publish);
  await button.click();
  await expect(button).toBeEnabled();
  await page.reload();
  await expect(motto).toHaveValue(before.motto);
  await expect(draft).toBeChecked({ checked: before.draft });
  await expect(publish).toBeChecked({ checked: before.publish });
});

test("Settings: a refusal keeps both fields, a save shows the stored number", async ({ page }) => {
  await page.goto("/admin/settings");
  const hours = page.getByLabel("Response time, in hours");
  const whatsapp = page.getByLabel("Switchboard WhatsApp number");
  const button = page.getByRole("button", { name: "Save settings" });
  const form = page.locator("form", { has: hours });
  await ready(hours);
  const before = { hours: await hours.inputValue(), whatsapp: await whatsapp.inputValue() };

  await hours.fill("999");
  await whatsapp.fill("0801 234 5678");
  await whatsapp.press("Enter");

  await expect(form.getByRole("alert")).toHaveText("Check the highlighted fields.");
  await expect(hours).toHaveValue("999");
  await expect(whatsapp).toHaveValue("0801 234 5678");
  await expect(whatsapp).toBeFocused();

  await hours.fill(before.hours);
  await button.click();
  await expect(form.getByRole("status")).toHaveText("Settings saved.");
  await expect(whatsapp).toHaveValue("+2348012345678");

  await whatsapp.fill(before.whatsapp);
  await button.click();
  await expect(button).toBeEnabled();
  await page.reload();
  await expect(whatsapp).toHaveValue(before.whatsapp);
});

test("Booking: refused notes, status and assignment stay as entered", async ({ page }) => {
  await openBooking(page);

  const notes = page.getByRole("textbox", { name: "Internal notes" });
  const notesForm = page.locator("form", { has: notes });
  await ready(notes);
  const longNotes = `Called back. ${"again ".repeat(1000)}`;
  await notes.fill(longNotes);
  await notesForm.getByRole("button", { name: "Save notes" }).click();
  await expect(notesForm.getByRole("alert")).toContainText("under 5,000 characters");
  await expect(notes).toHaveValue(longNotes);
  await notes.fill("Called back.");
  await notesForm.getByRole("button", { name: "Save notes" }).click();
  await expect(notesForm.locator("[aria-live] p")).toHaveText("Notes saved.");
  await expect(notes).toHaveValue("Called back.");

  const assignee = page.getByLabel("Assigned to");
  const assignForm = page.locator("form", { has: assignee });
  const me = await assignee
    .getByRole("option", { name: E2E_ADMIN.name, includeHidden: true })
    .getAttribute("value");
  const restore = await pointAtMissingRow(assignForm, "bookingId");
  await assignee.selectOption(me);
  await assignForm.getByRole("button", { name: "Save", exact: true }).click();
  await expect(assignForm.getByRole("alert")).toBeVisible();
  await expect(assignee).toHaveValue(me ?? "");
  await restore();
  await assignForm.getByRole("button", { name: "Save", exact: true }).click();
  await expect(assignForm.locator("[aria-live] p")).toHaveText("Booking assigned.");
  await expect(assignee).toHaveValue(me ?? "");

  const status = page.getByLabel("Move to");
  const statusForm = page.locator("form", { has: status });
  const note = statusForm.getByLabel(/^Note/);
  const longNote = `Spoke to them. ${"again ".repeat(400)}`;
  await status.selectOption("contacted");
  await note.fill(longNote);
  await statusForm.getByRole("button", { name: "Update status" }).click();
  await expect(statusForm.getByRole("alert")).toBeVisible();
  await expect(status).toHaveValue("contacted");
  await expect(note).toHaveValue(longNote);
  await note.fill("Spoke to them.");
  await statusForm.getByRole("button", { name: "Update status" }).click();
  await expect(statusForm.locator("[aria-live] p")).toHaveText("Status updated.");
  await expect(status).toHaveValue("");
  await expect(note).toHaveValue("");
});

test("New staff account: a refusal keeps the details, a save clears them", async ({ page }) => {
  await page.goto("/admin/users");
  const form = page.locator("form", { has: page.getByLabel("Full name") });
  const name = form.getByLabel("Full name");
  const email = form.getByLabel("Email address");
  const role = form.getByLabel("Role");
  const password = form.getByLabel("Initial password");
  const button = form.getByRole("button", { name: "Create account" });
  await ready(name);

  // Refused in the browser, before anything is sent.
  await name.fill("Playwright New Starter");
  await email.fill(E2E_CONTRIBUTOR.email);
  await role.selectOption("editor");
  await password.fill("short");
  await password.press("Enter");
  await expect(form.getByRole("alert")).toBeVisible();
  await expect(name).toHaveValue("Playwright New Starter");
  await expect(email).toHaveValue(E2E_CONTRIBUTOR.email);
  await expect(role).toHaveValue("editor");
  await expect(password).toBeFocused();

  // Refused by the server: the address is taken.
  await password.fill("a-long-enough-phrase-for-playwright");
  await button.click();
  await expect(form.getByRole("alert")).toHaveText("An account with that email already exists.");
  await expect(name).toHaveValue("Playwright New Starter");
  await expect(email).toHaveValue(E2E_CONTRIBUTOR.email);
  await expect(role).toHaveValue("editor");

  const address = `e2e-new-${Date.now()}@paelon.test`;
  await email.fill(address);
  await role.selectOption("contributor");
  await password.fill("a-long-enough-phrase-for-playwright");
  await button.click();
  await expect(form.locator("[aria-live] p")).toContainText(`Created ${address}`);
  await expect(name).toHaveValue("");
  await expect(email).toHaveValue("");
  await expect(role).toHaveValue("contributor");
  await expect(password).toHaveValue("");

  // Leave no working account behind.
  const row = page.getByRole("listitem").filter({ hasText: address });
  await row.getByRole("button", { name: "Deactivate" }).click();
  await expect(row.getByRole("button", { name: "Reactivate" })).toBeVisible();
});

test("Staff list: a refused role change keeps the chosen role", async ({ page }) => {
  await page.goto("/admin/users");
  const row = page.getByRole("listitem").filter({ hasText: E2E_CONTRIBUTOR.email });
  const role = row.getByLabel("Role");
  await ready(role);
  // "admin", because `admin-saved-choices.e2e.ts` saves the other two.
  await pointAtMissingRow(row.locator("form", { has: page.getByLabel("Role") }), "userId");
  await role.selectOption("admin");
  await row.getByRole("button", { name: "Save role" }).click();
  await expect(row.getByRole("alert")).toHaveText("That account no longer exists.");
  await expect(role).toHaveValue("admin");
});

test("Media library: a refusal keeps the alt text, a save shows what was stored", async ({
  page,
}) => {
  await page.goto(`/admin/media?q=${E2E_MEDIA.filename}`);
  const card = page.getByRole("article", { name: E2E_MEDIA.filename });
  const edit = card.getByRole("button", { name: /^Edit alt text/ });
  await ready(edit);
  await edit.click();
  const alt = card.getByLabel(`Alt text for ${E2E_MEDIA.filename}`);
  const save = card.getByRole("button", { name: "Save", exact: true });
  await expect(alt).toBeFocused();

  // Cleared and refused: the old text must not come back.
  await alt.fill("");
  await save.click();
  await expect(card.getByRole("alert")).toContainText("Describe the image");
  await expect(alt).toHaveValue("");

  const restore = await pointAtMissingRow(card.locator("form"), "id");
  await alt.fill("  Typed by Playwright  ");
  await save.click();
  await expect(card.getByRole("alert")).toHaveText("That item no longer exists.");
  await expect(alt).toHaveValue("  Typed by Playwright  ");

  await restore();
  await save.click();
  await expect(card.getByText("Typed by Playwright", { exact: true })).toBeVisible();
  // The editor closes and hands focus back to the button that opened it.
  await expect(edit).toBeFocused();
});

test("Focus stays, Settings: refused and saved", async ({ page }) => {
  await page.goto("/admin/settings");
  const hours = page.getByLabel("Response time, in hours");
  const form = page.locator("form", { has: hours });
  const button = page.getByRole("button", { name: "Save settings" });
  await ready(hours);
  const before = await hours.inputValue();

  await hours.fill("999");
  await pressAndKeepFocus(page, button, form.getByRole("alert"));
  await hours.fill(before);
  await pressAndKeepFocus(page, button, form.getByText("Settings saved."));

  // Enter in a field while a save is under way sends nothing either.
  let posts = 0;
  await page.route("**/admin/settings", async (route) => {
    if (route.request().method() === "POST") {
      posts += 1;
      await new Promise((resolve) => setTimeout(resolve, 500));
    }
    await route.continue();
  });
  await hours.press("Enter");
  await expect(form.getByRole("button", { name: "Saving…" })).toBeDisabled();
  await hours.press("Enter");
  await expect(button).toBeEnabled();
  expect(posts).toBe(1);
});

test("Focus stays, About page: the form and the page layout", async ({ page }) => {
  await page.goto("/admin/about");
  const form = page.locator("form", { has: page.getByLabel("Motto") });
  const publish = page.getByLabel("Publish the About page");
  const draft = page.getByLabel("This copy is a draft nobody at Paelon has confirmed");
  await ready(publish);
  const before = { publish: await publish.isChecked(), draft: await draft.isChecked() };
  const button = page.getByRole("button", { name: "Save About page" });
  await publish.check();
  await draft.check();
  await pressAndKeepFocus(page, button, form.getByRole("alert"));
  await publish.setChecked(before.publish);
  await draft.setChecked(before.draft);
  await pressAndKeepFocus(page, button, form.getByRole("status"));

  // The layout button has nothing to do until something changes, and again
  // once it has saved.
  const layout = page.getByRole("region", { name: "Page layout" });
  const save = layout.getByRole("button", { name: "Save page layout" });
  const blocks = layout.getByRole("button", { name: /^Remove block/ });
  const count = await blocks.count();
  await expect(save).toBeDisabled();
  await layout.getByRole("button", { name: "Text", exact: true }).click();
  await layout.getByRole("textbox").last().fill("Typed by Playwright.");
  await pressAndKeepFocus(page, save, layout.getByText(/^Page layout saved/));
  await expect(save).toBeDisabled();
  await blocks.last().click();
  await expect(blocks).toHaveCount(count);
  await pressAndKeepFocus(page, save, layout.getByText(/^Page layout saved/));
});

test("Focus stays, Content editor: saved", async ({ page }) => {
  await page.goto("/admin/services");
  await page.locator('main a[href^="/admin/services/"]:not([href$="/new"])').first().click();
  const panel = page.getByRole("complementary", { name: "Publishing" });
  await pressAndKeepFocus(
    page,
    panel.locator('button[type="submit"]'),
    panel.getByText("Saved.", { exact: true }),
  );
});

test("Focus stays, Booking: notes, assignment and status", async ({ page }) => {
  await openBooking(page);

  const notes = page.getByRole("textbox", { name: "Internal notes" });
  const notesForm = page.locator("form", { has: notes });
  const saveNotes = notesForm.getByRole("button", { name: "Save notes" });
  await ready(notes);
  await notes.fill("again ".repeat(1000));
  await pressAndKeepFocus(page, saveNotes, notesForm.getByRole("alert"));
  await notes.fill("Called back.");
  await pressAndKeepFocus(page, saveNotes, notesForm.getByText("Notes saved."));

  const assignForm = page.locator("form", { has: page.getByLabel("Assigned to") });
  const assign = assignForm.getByRole("button", { name: "Save", exact: true });
  const restore = await pointAtMissingRow(assignForm, "bookingId");
  await pressAndKeepFocus(page, assign, assignForm.getByRole("alert"));
  await restore();
  await page.getByLabel("Assigned to").selectOption({ label: E2E_ADMIN.name });
  await pressAndKeepFocus(page, assign, assignForm.getByText("Booking assigned."));

  const statusForm = page.locator("form", { has: page.getByLabel("Move to") });
  const update = statusForm.getByRole("button", { name: "Update status" });
  // The first move on offer: the test above may have moved this booking already.
  await page.getByLabel("Move to").selectOption({ index: 1 });
  await statusForm.getByLabel(/^Note/).fill("again ".repeat(400));
  await pressAndKeepFocus(page, update, statusForm.getByRole("alert"));
  await statusForm.getByLabel(/^Note/).fill("Spoke to them.");
  await pressAndKeepFocus(page, update, statusForm.getByText("Status updated."));
});

test("Focus stays, Bookings list: a bulk action, and one behind a confirmation", async ({ page }) => {
  test.skip(bookingReference === null, "No branch is published, so no booking could be seeded.");
  await page.goto("/admin/bookings?sort=createdAt&dir=desc");
  const tick = page.getByLabel(`Select booking ${bookingReference as string}`);
  const updated = page.getByText("Updated 1 booking.");
  await ready(tick);

  // Nothing ticked: a press sends nothing.
  const assign = page.getByRole("button", { name: "Assign to me" });
  await expect(assign).toBeDisabled();

  await tick.check();
  await pressAndKeepFocus(page, assign, updated);
  await expect(tick).not.toBeChecked();
  await expect(assign).toBeDisabled();

  await tick.check();
  const cancel = page.getByRole("button", { name: "Mark cancelled" });
  await cancel.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("button", { name: "Keep them" })).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(page.getByRole("button", { name: "Cancel booking" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(tick).not.toBeChecked();
  await expect(updated).toBeVisible();
  await expect(cancel).toBeFocused();
});

test("Focus stays, Contact message: handled, and a refused erase", async ({ page }) => {
  await page.goto(`/admin/contact/${E2E_CONTACT.id}`);
  const handled = page.getByRole("button", { name: /^Mark (not )?handled$/ });
  const form = page.locator("form", { has: handled });
  await ready(handled);
  // There and back, so the next run starts from the same place.
  for (let press = 0; press < 2; press += 1) {
    const undo = (await handled.textContent()) === "Mark not handled";
    const message = undo ? "Marked not handled." : "Marked handled.";
    await pressAndKeepFocus(page, handled, form.getByText(message));
  }

  const erase = page.getByRole("region", { name: "Erase personal data" });
  await pointAtMissingRow(erase.locator("form"), "submissionId");
  const trigger = erase.getByRole("button", { name: "Erase personal data" }).first();
  await trigger.focus();
  await page.keyboard.press("Enter");
  await page.keyboard.press("Tab");
  await page.keyboard.press("Enter");
  await expect(erase.getByRole("alert")).toBeVisible();
  await expect(trigger).toBeEnabled();
  await expect(trigger).toBeFocused();
});

test("Focus stays, Corporate enquiry: the stage just chosen keeps focus", async ({ page }) => {
  await page.goto(`/admin/corporate-enquiries/${E2E_ENQUIRY.id}`);
  const pipeline = page.getByRole("region", { name: "Pipeline" });
  // To another stage and back, wherever an earlier run left it.
  const contacted = pipeline.getByRole("button", { name: "Contacted", exact: true });
  await ready(contacted);
  const stages = ["Contacted", "New"];
  if ((await contacted.getAttribute("aria-pressed")) === "true") stages.reverse();
  for (const stage of stages) {
    const button = pipeline.getByRole("button", { name: stage, exact: true });
    await pressAndKeepFocus(page, button, pipeline.getByText(`Moved to ${stage}.`));
    await expect(button).toHaveAttribute("aria-pressed", "true");
    await expect(button).toBeDisabled();
  }
});

test("Focus stays, Staff accounts: a refused new account, and a password that closes its form", async ({
  page,
}) => {
  await page.goto("/admin/users");
  const form = page.locator("form", { has: page.getByLabel("Full name") });
  await ready(form.getByLabel("Full name"));
  await form.getByLabel("Full name").fill("Playwright New Starter");
  await form.getByLabel("Email address").fill(E2E_CONTRIBUTOR.email);
  await form.getByLabel("Initial password").fill("a-long-enough-phrase-for-playwright");
  await pressAndKeepFocus(
    page,
    form.getByRole("button", { name: "Create account" }),
    form.getByRole("alert"),
  );

  const row = page.getByRole("listitem").filter({ hasText: E2E_CONTRIBUTOR.email });
  const open = row.getByRole("button", { name: "Set password" }).first();
  await open.click();
  await row.getByLabel(/^New password/).fill(crypto.randomUUID());
  await row.getByRole("button", { name: "Set password" }).last().focus();
  await page.keyboard.press("Enter");
  await expect(row.getByText(/^Password updated/)).toBeVisible();
  await expect(row.getByLabel(/^New password/)).toBeHidden();
  await expect(open).toBeFocused();
});

test("Focus stays, Media library: refused alt text", async ({ page }) => {
  await page.goto(`/admin/media?q=${E2E_MEDIA.filename}`);
  const card = page.getByRole("article", { name: E2E_MEDIA.filename });
  const edit = card.getByRole("button", { name: /^Edit alt text/ });
  await ready(edit);
  await edit.click();
  await card.getByLabel(`Alt text for ${E2E_MEDIA.filename}`).fill("");
  await pressAndKeepFocus(
    page,
    card.getByRole("button", { name: "Save", exact: true }),
    card.getByRole("alert"),
  );
});
