import { beforeEach, describe, expect, it, vi } from "vitest";

import type { EmailMessage } from "@/lib/email/send";
import type { BookingSubmission } from "@/lib/validation/booking";

/**
 * Both booking emails state the turnaround set in `/admin/settings`, the same
 * one the site shows, and a settings read that fails never fails a booking
 * that is already saved.
 *
 * Runs the real `submitBooking` → dispatch → template path; only the database
 * reads and the outbound send are replaced.
 */

const sent = new Map<string, EmailMessage>();
const getSiteSettings = vi.hoisted(() => vi.fn());

vi.mock("@/lib/email/send", () => ({
  sendEmail: async (message: EmailMessage, context: { template: string }) => {
    sent.set(context.template, message);
    return { success: true };
  },
}));
vi.mock("@/lib/db/queries/site-settings", () => ({ getSiteSettings }));
vi.mock("@/lib/db/queries/hmos", () => ({ getHmoBySlug: async () => null }));
vi.mock("@/lib/db/queries/services", () => ({ getServiceBySlug: async () => null }));
vi.mock("@/lib/db/queries/locations", () => ({
  resolveLocationForBooking: async () => ({
    id: "00000000-0000-0000-0000-000000000002",
    name: "Victoria Island",
    slug: "victoria-island",
    bookingEmail: "vi@example.test",
    phone: "+2341234567",
  }),
}));
vi.mock("@/lib/db/queries/bookings", () => ({
  createBooking: async (values: Record<string, unknown>) => ({
    ...values,
    reference: "PMH-2026-000001",
    createdAt: new Date(),
  }),
}));

const { submitBooking } = await import("@/lib/booking/submit");

const input = {
  locationSlug: "victoria-island",
  serviceFamily: "family_healthcare",
  preferredDate: "2026-12-01",
  preferredTimeWindow: "morning",
  patientName: "Ada Obi",
  patientPhone: "+2348012345678",
  patientEmail: "ada@example.test",
  existingPatient: false,
  consentNdpr: true,
  consentMarketing: false,
} as BookingSubmission;

/** Submit a booking and return every body of both emails. */
async function bodies() {
  const result = await submitBooking(input);
  expect(result.ok).toBe(true);

  const patient = sent.get("booking-patient");
  const branch = sent.get("booking-branch");
  return {
    patient: [patient?.html, patient?.text],
    branch: [branch?.html, branch?.text],
  };
}

beforeEach(() => {
  sent.clear();
  getSiteSettings.mockReset();
});

describe("booking email response time", () => {
  it.each([
    [6, "6 business hours"],
    [1, "1 business hour"],
    [null, "4 business hours"],
  ])("with %s hours set, both emails say %s", async (hours, wording) => {
    getSiteSettings.mockResolvedValue({ response_time_hours: hours, whatsapp_number: null });
    const { patient, branch } = await bodies();

    for (const body of patient) {
      expect(body).toContain(`will contact you within ${wording} during clinic hours`);
    }
    for (const body of branch) {
      expect(body).toContain(`Please contact the patient within ${wording}.`);
    }
  });

  it("still accepts the booking and sends both emails when settings cannot be read", async () => {
    getSiteSettings.mockRejectedValue(new Error("connection reset"));
    const { patient, branch } = await bodies();

    for (const body of [...patient, ...branch]) {
      expect(body).toContain("within 4 business hours");
    }
  });
});
