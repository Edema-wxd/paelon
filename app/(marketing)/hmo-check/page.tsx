import { Phone } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { Breadcrumbs } from "@/components/site/breadcrumbs";
import { FaqSection } from "@/components/site/faq-section";
import { HmoCoverageChecker } from "@/components/site/hmo-coverage-checker";
import { PendingNote } from "@/components/site/pending-note";
import { Button } from "@/components/ui/button";
import {
  getFaqs,
  getHmoCoverage,
  getPrimaryLocation,
  toTelHref,
} from "@/lib/content";
import { clientEnv } from "@/lib/env";
import { OG_IMAGES, TWITTER_IMAGES } from "@/lib/seo";

const DESCRIPTION =
  "Search the HMOs accepted at Paelon Memorial Hospital in Lagos, and see what to confirm before your visit.";
const SHARE_TITLE = "Check your HMO | Paelon Memorial Hospital";

export const metadata: Metadata = {
  title: "Check your HMO",
  description: DESCRIPTION,
  alternates: { canonical: "/hmo-check" },
  openGraph: {
    type: "website",
    url: new URL("/hmo-check", clientEnv.NEXT_PUBLIC_SITE_URL).toString(),
    siteName: "Paelon Memorial Hospital",
    title: SHARE_TITLE,
    description: DESCRIPTION,
    images: OG_IMAGES,
  },
  twitter: {
    card: "summary_large_image",
    title: SHARE_TITLE,
    description: DESCRIPTION,
    images: TWITTER_IMAGES,
  },
};

export const revalidate = 3600;

/** HMO coverage check `/hmo-check` (spec §6). */
export default async function HmoCheckPage() {
  const [hmos, location, faqs] = await Promise.all([
    getHmoCoverage(),
    getPrimaryLocation(),
    getFaqs("insurance"),
  ]);

  return (
    <>
      <section className="bg-primary px-4 py-12 text-center sm:px-6 sm:py-16 lg:py-20">
        <h1 className="text-4xl font-bold text-primary-foreground sm:text-5xl lg:text-6xl">
          Check Your HMO
        </h1>
        <p className="mx-auto mt-4 max-w-2xl text-base text-primary-foreground/85 sm:mt-6 sm:text-lg">
          Find out whether we accept your HMO before you book.
        </p>
      </section>

      <div className="mx-auto max-w-360 px-4 pt-8 pb-16 sm:px-6 lg:px-25 lg:pb-24">
        <Breadcrumbs trail={[{ label: "Check your HMO" }]} />

        <div className="mt-10 grid gap-12 lg:grid-cols-[minmax(0,1fr)_20rem] lg:gap-16">
          <section aria-labelledby="hmo-list-heading">
            <h2 id="hmo-list-heading" className="sr-only">
              HMOs we accept
            </h2>
            {hmos.length > 0 ? (
              <HmoCoverageChecker hmos={hmos} />
            ) : (
              <PendingNote>
                Our HMO list is not available here at the moment. Please call us
                to check your cover.
              </PendingNote>
            )}
          </section>

          <aside
            aria-labelledby="hmo-next-heading"
            className="rounded-xl bg-secondary p-6 lg:sticky lg:top-28 lg:self-start"
          >
            <h2 id="hmo-next-heading" className="text-2xl text-primary">
              Before you visit
            </h2>
            <p className="mt-4 text-base">
              Accepting an HMO does not mean every plan covers every treatment.
              Ask your HMO what your own plan includes.
            </p>
            <div className="mt-6 flex flex-col gap-3">
              <Button asChild variant="accent" size="pill">
                <Link href="/book">Book an appointment</Link>
              </Button>
              {location?.phone ? (
                <a
                  href={toTelHref(location.phone)}
                  className="inline-flex items-center justify-center gap-2 rounded-md py-2 text-base font-medium text-accent underline underline-offset-4 hover:no-underline"
                >
                  <Phone className="size-4" aria-hidden />
                  Call {location.phone}
                </a>
              ) : null}
            </div>
          </aside>
        </div>
      </div>

      <FaqSection faqs={faqs} heading="Insurance questions" />
    </>
  );
}
