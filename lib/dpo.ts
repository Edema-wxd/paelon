import { serverEnv } from "@/lib/env";

/**
 * The Data Protection Officer contact shown in the footer (spec §14, NDPR).
 *
 * The defaults are the contact Paelon publishes in its own privacy policy
 * (`content/legal/privacy.json`, "Contact"). `DPO_EMAIL` overrides the address
 * per environment; an unset variable must not leave a hospital site telling
 * patients that the contact is pending. If the policy's contact changes,
 * change it here too: `tests/dpo.test.ts` fails when the two disagree.
 */
export const DPO_DEFAULT_EMAIL = "privacy@paelonmemorial.com";
export const DPO_PHONE = "+234 809 888 8978";

/** Address and phone number for data protection questions. */
export function dpoContact(): { email: string; phone: string } {
  return { email: serverEnv().DPO_EMAIL ?? DPO_DEFAULT_EMAIL, phone: DPO_PHONE };
}
