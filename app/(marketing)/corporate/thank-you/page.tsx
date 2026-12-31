import { CheckCircle2 } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { Breadcrumbs } from "@/components/site/breadcrumbs";
import { getSiteSettings } from "@/lib/content";
import { responseTimePromise } from "@/lib/response-time";

/** `noindex`: a per-visit confirmation. `app/robots.ts` disallows it too. */
export const metadata: Metadata = {
  title: "Enquiry sent",
  description:
    "Your corporate healthcare enquiry has reached Paelon Memorial Hospital. Here is what happens next.",
  robots: { index: false, follow: false },
};

/**
 * `/corporate/thank-you` (conversion baseline item 1). Reached only after the
 * enquiry is stored, so a refresh never re-submits it.
 */
export default async function CorporateThankYouPage() {
  const { response_time_hours } = await getSiteSettings();

  return (
    <div className="mx-auto max-w-360 px-4 py-10 sm:px-6 lg:px-25 lg:py-16">
      <Breadcrumbs
        trail={[
          { label: "Corporate healthcare", href: "/for-corporates" },
          { label: "Enquiry sent" },
        ]}
      />

      <div className="mx-auto mt-8 max-w-3xl">
        <p className="flex items-center gap-2 text-base font-medium text-accent">
          <CheckCircle2 className="size-5" aria-hidden />
          Enquiry sent
        </p>

        <h1 className="mt-4 text-4xl font-bold uppercase text-primary lg:text-5xl">
          Thank you, we have your enquiry
        </h1>

        <p className="mt-6 text-base">
          {responseTimePromise(response_time_hours)}
        </p>

        <h2 className="mt-12 text-2xl text-primary">What happens next</h2>
        <ol className="mt-4 list-decimal space-y-3 pl-6 text-base">
          <li>Our team reads what you told us about your company.</li>
          <li>
            We contact you on the email address or phone number you gave us.
          </li>
          <li>We discuss what your staff need and what an agreement could cover.</li>
        </ol>

        <p className="mt-12 text-base">
          <Link
            href="/services"
            className="rounded-md font-medium text-accent underline underline-offset-4"
          >
            See the medical services we offer
          </Link>
        </p>
      </div>
    </div>
  );
}
