import { beforeEach, describe, expect, it, vi } from "vitest";

import type { AdminUser } from "@/lib/auth/session";

/**
 * Where deleting a content row leaves the person who pressed the button.
 *
 * The delete action refreshes the page it was called from, and that page is the
 * editor of the row that no longer exists. Without a redirect from the server
 * the refresh renders the site's 404 (10 of 10 deletes on 2026-12-19).
 */

const mocks = vi.hoisted(() => ({
  requireAdminUser: vi.fn(),
  writeAuditEntry: vi.fn(),
  getContentOwner: vi.fn(),
  softDeleteContent: vi.fn(),
  getDeleteImpact: vi.fn(),
  revalidatePath: vi.fn(),
  redirect: vi.fn((path: string) => {
    throw new Error(`REDIRECT ${path}`);
  }),
}));

vi.mock("@/lib/auth/session", () => ({ requireAdminUser: mocks.requireAdminUser }));
vi.mock("@/lib/db/queries/users", () => ({ writeAuditEntry: mocks.writeAuditEntry }));
vi.mock("@/lib/db/queries/media", () => ({ setMediaAlt: vi.fn() }));
vi.mock("@/lib/db/queries/content-crud", () => ({
  isSlugTaken: vi.fn(),
  getContentOwner: mocks.getContentOwner,
  getContentById: vi.fn(),
  createContentWithRelations: vi.fn(),
  updateContentWithRelations: vi.fn(),
  softDeleteContent: mocks.softDeleteContent,
}));
vi.mock("@/lib/admin/delete-checks", () => ({ getDeleteImpact: mocks.getDeleteImpact }));
vi.mock("next/cache", () => ({ revalidateTag: vi.fn(), revalidatePath: mocks.revalidatePath }));
vi.mock("next/headers", () => ({ headers: async () => new Headers() }));
vi.mock("next/navigation", () => ({ redirect: mocks.redirect }));

const { RESOURCE_ACTIONS } = await import("@/lib/admin/resource-action-map");

const ROW_ID = "9c1f2a3b-4d5e-4f60-8a71-b2c3d4e5f607";

function submission(): FormData {
  const data = new FormData();
  data.append("id", ROW_ID);
  return data;
}

beforeEach(() => {
  vi.clearAllMocks();
  const user: AdminUser = {
    id: "actor-1",
    name: "Staff",
    email: "staff@example.test",
    role: "admin",
    roleLabel: "Admin",
  };
  mocks.requireAdminUser.mockResolvedValue(user);
  mocks.getContentOwner.mockResolvedValue({ id: ROW_ID, createdByUserId: null });
  mocks.getDeleteImpact.mockResolvedValue({ blockers: [], effects: [] });
  mocks.softDeleteContent.mockResolvedValue(true);
});

describe("deleting a content row", () => {
  it.each(Object.keys(RESOURCE_ACTIONS) as (keyof typeof RESOURCE_ACTIONS)[])(
    "returns to the %s list",
    async (resource) => {
      await expect(RESOURCE_ACTIONS[resource].remove(null, submission())).rejects.toThrow(
        `REDIRECT /admin/${resource}`,
      );
    },
  );

  it("records and refreshes before it leaves", async () => {
    await expect(RESOURCE_ACTIONS.doctors.remove(null, submission())).rejects.toThrow("REDIRECT");

    const left = mocks.redirect.mock.invocationCallOrder[0] ?? 0;
    expect(mocks.writeAuditEntry.mock.invocationCallOrder[0]).toBeLessThan(left);
    expect(mocks.revalidatePath.mock.invocationCallOrder[0]).toBeLessThan(left);
  });

  it("stays on the page with the reason when the delete is refused", async () => {
    mocks.getDeleteImpact.mockResolvedValue({
      blockers: [{ title: "Last branch on the site", detail: "Publish another branch first." }],
      effects: [],
    });

    const result = await RESOURCE_ACTIONS.locations.remove(null, submission());

    expect(result.ok).toBe(false);
    expect(mocks.softDeleteContent).not.toHaveBeenCalled();
    expect(mocks.redirect).not.toHaveBeenCalled();
  });

  it("stays on the page when the row has already gone", async () => {
    mocks.softDeleteContent.mockResolvedValue(false);

    const result = await RESOURCE_ACTIONS.faqs.remove(null, submission());

    expect(result.ok).toBe(false);
    expect(mocks.redirect).not.toHaveBeenCalled();
  });
});
