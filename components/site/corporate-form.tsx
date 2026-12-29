"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { useForm } from "react-hook-form";
import type { z } from "zod";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { COMPANY_SIZE_LABELS } from "@/lib/corporate/company-size";
import { lazyZodResolver } from "@/lib/forms/lazy-zod-resolver";
import type {
  CorporateEnquiryInput,
  corporateSchema,
} from "@/lib/validation/corporate";

type CorporateFormValues = z.input<typeof corporateSchema>;

type Status = "idle" | "submitting" | "error";

/** Zod arrives on first focus, not in the page's first-load JS. */
const validation = lazyZodResolver(() =>
  Promise.all([
    import("@hookform/resolvers/zod"),
    import("@/lib/validation/corporate"),
  ]).then(([{ zodResolver }, { corporateSchema: schema }]) =>
    zodResolver(schema),
  ),
);

/** Fields the server may pin an error to. */
const FIELD_NAMES = [
  "companyName",
  "contactName",
  "contactEmail",
  "contactPhone",
  "companySize",
  "sector",
  "currentProvider",
  "requirements",
  "consentNdpr",
] as const;

type FieldName = (typeof FIELD_NAMES)[number];

function isFieldName(value: string): value is FieldName {
  return (FIELD_NAMES as readonly string[]).includes(value);
}

const LABEL_CLASS = "text-base font-medium";
const FIELD_CLASS = "mt-2 bg-surface";
const ERROR_CLASS = "mt-2 text-sm text-destructive";
const GENERIC_ERROR = "We could not send your enquiry just now. Please try again.";

/**
 * Corporate enquiry form (spec §6 `/for-corporates`), posting to
 * `/api/corporate`. Validation is `corporateSchema`, here for UX and again in
 * the route handler for truth.
 *
 * @param promise the site-wide response-time sentence, from `lib/response-time`
 */
export function CorporateForm({ promise }: { promise: string }) {
  const router = useRouter();
  const [status, setStatus] = useState<Status>("idle");
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<CorporateFormValues, unknown, CorporateEnquiryInput>({
    resolver: validation.resolver,
    defaultValues: {
      companyName: "",
      contactName: "",
      contactEmail: "",
      contactPhone: "",
      // An unchosen select and an unticked box are not valid values, and must
      // not look like answers. The casts are the cost of starting there.
      companySize: "" as unknown as CorporateFormValues["companySize"],
      sector: "",
      currentProvider: "",
      requirements: "",
      consentNdpr: false as unknown as true,
      website: "",
      formRenderedAt: Date.now(),
    },
  });

  async function onSubmit(values: CorporateEnquiryInput) {
    setStatus("submitting");
    setServerError(null);

    try {
      const response = await fetch("/api/corporate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(values),
      });

      if (!response.ok) {
        const body: unknown = await response.json().catch(() => null);
        const error =
          body && typeof body === "object" && "error" in body
            ? (body.error as {
                message?: string;
                fields?: Record<string, string[]>;
              })
            : null;

        for (const [field, messages] of Object.entries(error?.fields ?? {})) {
          if (isFieldName(field) && messages[0]) {
            setError(field, { type: "server", message: messages[0] });
          }
        }

        setServerError(error?.message ?? GENERIC_ERROR);
        setStatus("error");
        return;
      }

      // `replace`, so Back does not return to a filled-in form.
      router.replace("/corporate/thank-you");
    } catch {
      setServerError("We could not reach the server. Please try again.");
      setStatus("error");
    }
  }

  /** id, error wiring and registration shared by every control. */
  function control(name: FieldName, hintId?: string) {
    const id = `corporate-${name}`;
    return {
      id,
      "aria-invalid": Boolean(errors[name]),
      "aria-describedby": errors[name] ? `${id}-error` : hintId,
      ...register(name),
    };
  }

  function field(name: FieldName, label: ReactNode, input: ReactNode) {
    const message = errors[name]?.message;
    return (
      <div>
        <label htmlFor={`corporate-${name}`} className={LABEL_CLASS}>
          {label}
        </label>
        {input}
        {message ? (
          <p id={`corporate-${name}-error`} className={ERROR_CLASS}>
            {message}
          </p>
        ) : null}
      </div>
    );
  }

  return (
    <form
      noValidate
      onSubmit={handleSubmit(onSubmit)}
      onFocus={validation.preload}
    >
      {/* Honeypot: never visible, focusable or announced (see contact-form). */}
      <div className="hidden" aria-hidden="true">
        <label htmlFor="corporate-website">Leave this field empty</label>
        <input
          id="corporate-website"
          type="text"
          tabIndex={-1}
          autoComplete="off"
          {...register("website")}
        />
      </div>
      <input
        type="hidden"
        {...register("formRenderedAt", { valueAsNumber: true })}
      />

      <div className="space-y-6">
        {field(
          "companyName",
          "Company name",
          <Input
            autoComplete="organization"
            required
            className={FIELD_CLASS}
            {...control("companyName")}
          />,
        )}

        <div className="grid gap-6 sm:grid-cols-2">
          {field(
            "companySize",
            "Number of employees",
            <select
              required
              className="mt-2 h-9 w-full rounded-md border border-input bg-surface px-3 text-base shadow-xs aria-invalid:border-destructive md:text-sm"
              {...control("companySize")}
            >
              <option value="">Choose a size</option>
              {Object.entries(COMPANY_SIZE_LABELS).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>,
          )}
          {field(
            "sector",
            "Sector",
            <Input required className={FIELD_CLASS} {...control("sector")} />,
          )}
        </div>

        {field(
          "contactName",
          "Your name",
          <Input
            autoComplete="name"
            required
            className={FIELD_CLASS}
            {...control("contactName")}
          />,
        )}

        <div className="grid gap-6 sm:grid-cols-2">
          {field(
            "contactEmail",
            "Work email",
            <Input
              type="email"
              autoComplete="email"
              required
              className={FIELD_CLASS}
              {...control("contactEmail")}
            />,
          )}
          {field(
            "contactPhone",
            "Phone number",
            <Input
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              required
              className={FIELD_CLASS}
              {...control("contactPhone")}
            />,
          )}
        </div>

        {field(
          "currentProvider",
          <>
            Current healthcare provider{" "}
            <span className="font-normal text-muted-foreground">
              (optional)
            </span>
          </>,
          <Input className={FIELD_CLASS} {...control("currentProvider")} />,
        )}

        <div>
          {field(
            "requirements",
            "What do your staff need?",
            <Textarea
              rows={5}
              required
              className={FIELD_CLASS}
              {...control("requirements", "corporate-requirements-hint")}
            />,
          )}
          <p
            id="corporate-requirements-hint"
            className="mt-2 text-sm text-muted-foreground"
          >
            Please leave out medical details about individual employees.
          </p>
        </div>

        <div className="flex items-start gap-3">
          <input
            type="checkbox"
            required
            className="mt-1 size-5 shrink-0 accent-accent"
            {...control("consentNdpr")}
          />
          <div>
            <label htmlFor="corporate-consentNdpr" className="text-sm">
              I agree that Paelon Memorial Hospital may store these details and
              contact me about this enquiry, and I have read the{" "}
              <Link
                href="/privacy"
                className="rounded-md underline underline-offset-4 hover:no-underline"
              >
                privacy policy
              </Link>
              .
            </label>
            {errors.consentNdpr ? (
              <p id="corporate-consentNdpr-error" className={ERROR_CLASS}>
                {errors.consentNdpr.message}
              </p>
            ) : null}
          </div>
        </div>

        <div>
          <Button
            type="submit"
            variant="accent"
            size="pill"
            disabled={status === "submitting"}
            className="w-full"
          >
            {status === "submitting" ? "Sending…" : "Send enquiry"}
          </Button>
          <p className="mt-3 text-sm text-muted-foreground">{promise}</p>
        </div>
      </div>

      <div aria-live="polite" className="mt-4">
        {status === "error" && serverError ? (
          <p className="rounded-md bg-surface px-4 py-3 text-base text-destructive">
            {serverError}
          </p>
        ) : null}
      </div>
    </form>
  );
}
