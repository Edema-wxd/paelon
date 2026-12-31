import { expect, test } from "@playwright/test";

/**
 * `/hmo-check` and `/for-corporates` (spec §6). The last test writes a real
 * row to `corporate_enquiries`, so run this against a development database.
 */
test.describe("HMO check", () => {
  test("filters the list and offers contact when nothing matches", async ({
    page,
  }) => {
    await page.goto("/hmo-check");
    const search = page.getByLabel("Which HMO are you with?");

    await search.fill("AXA");
    await expect(
      page.getByRole("heading", { name: "AXA Mansard" }),
    ).toBeVisible();
    await expect(page.getByRole("heading", { name: "Leadway" })).toHaveCount(0);

    await search.fill("zzzzqqq");
    await expect(page.getByText("No match in our list")).toBeVisible();
    await expect(
      page.getByRole("link", { name: "Contact us about your cover" }),
    ).toHaveAttribute("href", "/contact");
  });
});

test.describe("corporate enquiry", () => {
  test("names what is missing and does not submit", async ({ page }) => {
    await page.goto("/for-corporates");
    await page.getByRole("button", { name: "Send enquiry" }).click();

    await expect(page.getByText("Enter your company name.")).toBeVisible();
    await expect(page.getByText("Choose a company size.")).toBeVisible();
    await expect(page).toHaveURL(/\/for-corporates/);
  });

  test("submits and lands on the thank-you page", async ({ page }) => {
    await page.goto("/for-corporates");
    await page.getByLabel("Company name").fill("E2E Test Company");
    await page.getByLabel("Number of employees").selectOption("51_200");
    await page.getByLabel("Sector").fill("Testing");
    await page.getByLabel("Your name").fill("Test Contact");
    await page.getByLabel("Work email").fill("corporate@example.test");
    await page.getByLabel("Phone number").fill("08012345678");
    await page
      .getByLabel("What do your staff need?")
      .fill("Automated test enquiry, please ignore.");
    await page.getByRole("checkbox", { name: /I agree/ }).check();
    // The spam guard discards forms completed faster than a person could.
    await page.waitForTimeout(3500);
    await page.getByRole("button", { name: "Send enquiry" }).click();

    await expect(page).toHaveURL(/\/corporate\/thank-you/);
    await expect(
      page.getByRole("heading", { level: 1, name: /we have your enquiry/i }),
    ).toBeVisible();
  });
});
