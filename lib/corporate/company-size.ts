import type { CorporateEnquiryInput } from "@/lib/validation/corporate";

/**
 * Company-size labels, shared by the enquiry form and the notification email.
 * The import is type-only, so the form does not pull Zod into its bundle.
 */
export const COMPANY_SIZE_LABELS: Record<
  CorporateEnquiryInput["companySize"],
  string
> = {
  "1_50": "1–50 employees",
  "51_200": "51–200 employees",
  "201_500": "201–500 employees",
  "501_1000": "501–1,000 employees",
  "1000_plus": "1,000+ employees",
};
