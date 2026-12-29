import { describe, expect, it } from "vitest";

import privacy from "@/content/legal/privacy.json";
import { DPO_DEFAULT_EMAIL, DPO_PHONE } from "@/lib/dpo";

describe("DPO contact", () => {
  it("matches the contact in the published privacy policy", () => {
    const policy = JSON.stringify(privacy);
    expect(policy).toContain(DPO_DEFAULT_EMAIL);
    expect(policy).toContain(DPO_PHONE);
  });
});
