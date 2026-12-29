import { Phone } from "lucide-react";
import type { Metadata } from "next";

import { BlogPostCard } from "@/components/site/blog-post-card";
import { Breadcrumbs } from "@/components/site/breadcrumbs";
import { CorporateForm } from "@/components/site/corporate-form";
import { Button } from "@/components/ui/button";
import {
  getBlogPostsByCategory,
  getPrimaryLocation,
  getSiteSettings,
  toTelHref,
} from "@/lib/content";
import { clientEnv } from "@/lib/env";
import { responseTimePromise } from "@/lib/response-time";
import { OG_IMAGES, TWITTER_IMAGES } from "@/lib/seo";

const DESCRIPTION =
  "Corporate retainer healthcare for your staff at Paelon Memorial Hospital, Lagos: health assessments, primary care, specialists and wellness programmes.";
const SHARE_TITLE = "Corporate healthcare | Paelon Memorial Hospital";

export const metadata: Metadata = {
  title: "Corporate healthcare",
  description: DESCRIPTION,
  alternates: { canonical: "/for-corporates" },
  openGraph: {
    type: "website",
    url: new URL("/for-corporates", clientEnv.NEXT_PUBLIC_SITE_URL).toString(),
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

/** Case studies shown before the reader is better served by the blog. */
const CASE_STUDY_LIMIT = 3;

/**
 * What the programme includes, condensed from Paelon's own page
 * (paelonmemorial.com/service/corporate-healthcare/, read 2026-12-29).
 *
 * TODO(seed): Paelon to confirm this is current. That page also promises
 * "priority access to medical facilities and specialists"; it is left out
 * because it is a service commitment nobody has confirmed still stands. No
 * price, contract term or staff minimum is published, so none is stated.
 */
const PROGRAMME = [
  {
    name: "Health assessments",
    detail:
      "Assessments and screenings that look for health risks in your staff early, so they can be acted on in time.",
  },
  {
    name: "Primary healthcare",
    detail:
      "General practitioners for everyday care, prevention and the management of long-term conditions.",
  },
  {
    name: "Specialist care",
    detail: "Access to specialists across a wide range of medical fields.",
  },
  {
    name: "Occupational health",
    detail:
      "Help with managing work-related injuries and keeping your workplace safe and healthy.",
  },
  {
    name: "Wellness programmes",
    detail:
      "Programmes designed around your team, which can include health education, fitness and stress management.",
  },
  {
    name: "Workshops and events",
    detail:
      "Health workshops, seminars and events that involve your staff in looking after their own health.",
  },
] as const;

/** For Corporates `/for-corporates` (spec §6). */
export default async function ForCorporatesPage() {
  const [settings, location, posts] = await Promise.all([
    getSiteSettings(),
    getPrimaryLocation(),
    getBlogPostsByCategory("corporate_wellness"),
  ]);
  const caseStudies = posts.slice(0, CASE_STUDY_LIMIT);

  return (
    <>
      <section className="bg-primary px-4 py-12 text-center sm:px-6 sm:py-16 lg:py-20">
        <h1 className="text-4xl font-bold text-primary-foreground sm:text-5xl lg:text-6xl">
          Corporate Healthcare
        </h1>
        <p className="mx-auto mt-4 max-w-2xl text-base text-primary-foreground/85 sm:mt-6 sm:text-lg">
          Healthcare for your staff, under one agreement with your company.
        </p>
        <Button asChild variant="secondary" size="pill" className="mt-8">
          <a href="#enquiry">Send an enquiry</a>
        </Button>
      </section>

      <div className="mx-auto max-w-360 px-4 pt-8 pb-16 sm:px-6 lg:px-25 lg:pb-24">
        <Breadcrumbs trail={[{ label: "Corporate healthcare" }]} />

        <div className="mt-10 grid gap-14 lg:grid-cols-2 lg:gap-16">
          <section aria-labelledby="programme-heading">
            <h2
              id="programme-heading"
              className="text-3xl text-primary lg:text-4xl"
            >
              The retainer programme
            </h2>
            <p className="mt-6 max-w-2xl text-lg">
              With a corporate retainer, Paelon looks after your employees under
              an approved agreement with your company. These are the services it
              can draw on.
            </p>

            <dl className="mt-8 divide-y divide-border border-y border-border">
              {PROGRAMME.map((item) => (
                <div key={item.name} className="py-5">
                  <dt className="text-lg font-medium text-primary">
                    {item.name}
                  </dt>
                  <dd className="mt-1 max-w-2xl text-base">{item.detail}</dd>
                </div>
              ))}
            </dl>
          </section>

          <section
            id="enquiry"
            aria-labelledby="enquiry-heading"
            className="scroll-mt-28 rounded-xl bg-secondary p-6 lg:self-start lg:p-10"
          >
            <h2 id="enquiry-heading" className="text-3xl text-primary">
              Tell us about your company
            </h2>
            <p className="mt-4 text-base">
              Share a few details and we will contact you to discuss an
              agreement.
            </p>
            <div className="mt-8">
              <CorporateForm
                promise={responseTimePromise(settings.response_time_hours)}
              />
            </div>
            {location?.phone ? (
              <p className="mt-6 text-base">
                Prefer to talk?{" "}
                <a
                  href={toTelHref(location.phone)}
                  className="inline-flex items-center gap-2 rounded-md font-medium text-accent underline underline-offset-4 hover:no-underline"
                >
                  <Phone className="size-4" aria-hidden />
                  Call {location.phone}
                </a>
              </p>
            ) : null}
          </section>
        </div>
      </div>

      {/* Nothing renders until a post is published under Corporate wellness. */}
      {caseStudies.length > 0 ? (
        <section
          aria-labelledby="case-studies-heading"
          className="bg-surface py-16 lg:py-24"
        >
          <div className="mx-auto max-w-360 px-4 sm:px-6 lg:px-25">
            <h2
              id="case-studies-heading"
              className="text-3xl text-primary lg:text-4xl"
            >
              Corporate wellness at work
            </h2>
            <ul className="mt-10 grid gap-8 sm:grid-cols-2 lg:grid-cols-3">
              {caseStudies.map((post) => (
                <li key={post.id} className="grid">
                  <BlogPostCard post={post} />
                </li>
              ))}
            </ul>
          </div>
        </section>
      ) : null}
    </>
  );
}
