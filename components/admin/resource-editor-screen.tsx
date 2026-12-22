import { ChevronRight, ExternalLink } from "lucide-react";
import { inSentence } from "@/lib/admin/resource-config";
import Link from "next/link";
import { notFound } from "next/navigation";

import { NotPermitted } from "@/components/admin/not-permitted";
import { ResourceDeleteForm } from "@/components/admin/resource-delete-form";
import { PublishedBadge } from "@/components/admin/published-badge";
import { ResourceForm } from "@/components/admin/resource-form";
import { Button } from "@/components/ui/button";
import type { SelectOption } from "@/components/admin/multi-select-field";
import type { PickableMedia } from "@/components/admin/markdown-media-picker";
import type { ImageFieldValue } from "@/components/admin/resource-image-field";
import { toDateInput } from "@/lib/admin/resources/fields";
import type { Field, ResourceConfig } from "@/lib/admin/resource-config";
import { RESOURCE_SERVER } from "@/lib/admin/resources/server";
import { getDeleteImpact, isLive } from "@/lib/admin/delete-checks";
import type { ResourceName } from "@/lib/admin/resources";
import { can, canOnRow } from "@/lib/auth/policy";
import { requireAdminUser } from "@/lib/auth/session";
import {
  getContentById,
  listContentOptions,
  listRelationIds,
  type ContentRow,
} from "@/lib/db/queries/content-crud";
import { getMediaByIds, listGalleryMedia } from "@/lib/db/queries/media";
import { hasPublishedHours } from "@/lib/locations/hours-display";
import { collectMediaIds, parseMarkdown } from "@/lib/markdown";
import {
  previewDestinationFor,
  previewHref,
  previewPathFor,
  previewUnavailableReason,
} from "@/lib/preview/target";
import { DAYS, type Hours } from "@/lib/validation/hours";

/**
 * The new / edit screen for a content type.
 *
 * One component for both, because they differ only in whether a row was loaded:
 * a separate "new" screen would be the same form with the same fields and the
 * same validation, kept in step by hand.
 *
 * ## Turning a row into form defaults
 *
 * Every control wants a string, and the row holds numbers, booleans, `null`s
 * and foreign keys. That conversion happens here rather than in the client
 * component, so the form never has to know what a `media` row is — it receives
 * the URL and the alt text already resolved.
 *
 * The same applies to the two shapes that are not columns at all:
 *
 *  - **join rows.** `service_locations` and friends are read here into a list
 *    of ids, and the rows they could point at are read into picker options. A
 *    `multiselect` is then an ordinary field with an ordinary default.
 *  - **opening hours.** The jsonb value — or `{}`, for a branch whose schedule
 *    nobody has supplied — is spread back into seven days of controls, and the
 *    "confirmed" tick is set from whether the stored value has any days in it.
 */
export async function ResourceEditorScreen<R extends ContentRow>({
  resource,
  config,
  id,
  renderAside,
  renderBelow,
}: {
  resource: ResourceName;
  config: ResourceConfig<R>;
  /** Absent for `/admin/<resource>/new`. */
  id?: string;
  /**
   * Extra server-rendered context under the publishing panel, for the saved
   * row. Not called for a new row — there is nothing saved to describe.
   */
  renderAside?: (row: R) => React.ReactNode | Promise<React.ReactNode>;
  /**
   * Server-rendered content under the form for the saved row — the page-layout
   * editor, which saves on its own. Not called for a new row: a layout belongs
   * to a row that exists.
   */
  renderBelow?: (row: R) => React.ReactNode | Promise<React.ReactNode>;
}) {
  const user = await requireAdminUser();
  const server = RESOURCE_SERVER[resource];
  const action = id ? "update" : "create";

  if (!can(user.role, action, server.permission)) {
    return <NotPermitted roleLabel={user.roleLabel} />;
  }

  const row = id ? await getContentById<R>(server.table, id) : null;
  if (id && !row) notFound();

  // The row-level check, which is what actually applies the contributor's
  // own-rows-only rule. The page must refuse here as well as the action, or an
  // editor fills in a form that was never going to save.
  if (row && !canOnRow(user, "update", server.permission, row)) {
    return <NotPermitted roleLabel={user.roleLabel} />;
  }

  const canPublish = can(user.role, "publish", server.permission);
  const canDelete = row !== null && canOnRow(user, "delete", server.permission, row);

  const imageFields = config.fields.filter(
    (field): field is Extract<Field, { type: "image" }> => field.type === "image",
  );

  // One query for every image on the row, rather than one per field.
  const mediaIds = imageFields
    .map((field) => (row ? row[field.name] : null))
    .filter((value): value is string => typeof value === "string");
  const mediaRows = row ? await getMediaByIds(mediaIds) : new Map();

  // One query per relation, and only the ones this resource declares. A
  // resource with no join tables costs nothing here.
  /**
   * The assets this row's body already references, for the editor's preview.
   *
   * Not the library — the picker queries that itself, so the whole of it is
   * reachable (see `searchMediaRows`). Only the ids actually written into the
   * stored body are resolved here, which is what the preview needs to render
   * the figures that are already there. Anything picked afterwards is added
   * client-side from what the picker returns.
   */
  const figureFields = config.fields.filter(
    (field) => field.type === "markdown" && field.figures === true,
  );

  const bodyMediaIds = row
    ? [
        ...new Set(
          figureFields.flatMap((field) => {
            const body = row[field.name];
            return typeof body === "string"
              ? collectMediaIds(parseMarkdown(body))
              : [];
          }),
        ),
      ]
    : [];

  const media =
    figureFields.length === 0
      ? undefined
      : [...(await getMediaByIds(bodyMediaIds)).values()].map((asset) => ({
          id: asset.id,
          url: asset.url,
          alt: asset.alt,
          filename: asset.filename,
          width: asset.width,
          height: asset.height,
        }));

  /**
   * Each gallery's assets, in the order they were arranged.
   *
   * Not through the `relations` loop below: that loads every candidate row as
   * `<option>`s, and the candidates for a gallery are the whole media library,
   * which the picker queries itself. Only what is already chosen is loaded
   * here, which is what the control has to render.
   */
  const galleryValues: Record<string, readonly PickableMedia[]> = {};

  for (const gallery of server.galleries ?? []) {
    const { columns } = gallery;
    const assets =
      id && columns.orderColumn
        ? await listGalleryMedia(
            columns.table,
            columns.ownColumn,
            columns.otherColumn,
            columns.orderColumn,
            id,
          )
        : [];

    galleryValues[gallery.field] = assets.map((asset) => ({
      id: asset.id,
      url: asset.url,
      alt: asset.alt,
      filename: asset.filename,
      width: asset.width,
      height: asset.height,
    }));

  }

  const relations = server.relations ?? [];
  const options: Record<string, SelectOption[]> = {};
  const selected: Record<string, string[]> = {};

  for (const relation of relations) {
    const [rows, current] = await Promise.all([
      listContentOptions(relation.columns.otherTable, relation.optionsLabel),
      id ? listRelationIds(relation.columns, id) : Promise.resolve<string[]>([]),
    ]);

    // A self-referencing join — `service_related`, `blog_post_related` — must
    // not offer the row itself. The database would take it and the page would
    // list a service as related to itself.
    const offered = rows.filter((option) => option.id !== id);

    // `publishedOptionsOnly` narrows the picker to rows the public site will
    // actually serve — `blog_post_related`, where a draft would be a link to a
    // page that 404s. Rows already joined stay in the list whatever their
    // status, because `syncRelationIn` makes the join exactly what was
    // submitted: an option the picker hides cannot be submitted, so hiding a
    // selected one would quietly delete that relation the next time anyone
    // saved the form for an unrelated reason.
    options[relation.field] = relation.publishedOptionsOnly
      ? offered.filter((option) => option.published || current.includes(option.id))
      : offered;
    selected[relation.field] = current;
  }

  // Foreign-key pickers. One query each, and only for the resource that has
  // them; the chosen id itself is an ordinary column and needs nothing here.
  for (const reference of server.references ?? []) {
    options[reference.field] = await listContentOptions(
      reference.table,
      reference.optionsLabel,
    );
  }

  const defaults: Record<string, unknown> = {};

  // A gallery's default is the id list, so the resolver validates exactly what
  // the control's hidden inputs will submit. Seeded before the field loop,
  // which has no `gallery` case of its own.
  for (const [field, assets] of Object.entries(galleryValues)) {
    defaults[field] = assets.map((asset) => asset.id);
  }
  const images: Record<string, ImageFieldValue> = {};

  // Set by the `hours` field itself, from the stored value. Skipped by the
  // generic checkbox branch, which would otherwise read a column that is not
  // there and default it to unticked.
  const hoursConfirmedNames = new Set(
    config.fields
      .filter((field): field is Extract<Field, { type: "hours" }> => field.type === "hours")
      .map((field) => field.confirmedName),
  );

  for (const field of config.fields) {
    // Already seeded from the join table above. Falling through would reach the
    // generic branch, which reads `row[field.name]` — a gallery has no such
    // column, so it would overwrite the arranged list with an empty string.
    if (field.type === "gallery") continue;

    if (field.type === "multiselect") {
      defaults[field.name] = selected[field.name] ?? [];
      continue;
    }

    if (field.type === "tags") {
      const value = row ? row[field.name] : undefined;
      defaults[field.name] = Array.isArray(value) ? value.map(String) : [];
      continue;
    }

    if (field.type === "hours") {
      const stored = row ? row[field.name] : undefined;
      defaults[field.name] = toHoursDefaults(stored);
      defaults[field.confirmedName] = hasPublishedHours(
        stored as Hours | Record<string, never> | undefined,
      );
      continue;
    }

    if (field.type === "image") {
      const mediaId = typeof row?.[field.name] === "string" ? (row[field.name] as string) : null;
      const media = mediaId ? mediaRows.get(mediaId) : undefined;
      const alt = media?.alt ?? "";
      // `''` is a recorded decision that the image is decorative; `null` means
      // nobody has described it (migration 0009), which must not arrive with
      // the box already ticked — that is how an undescribed image got saved as
      // decorative without anyone choosing it.
      const decorative = media !== undefined && media.alt === "";

      images[field.name] = {
        mediaId: media ? mediaId : null,
        url: media?.url ?? null,
        alt,
        decorative,
      };
      defaults[field.name] = media ? (mediaId as string) : "";
      defaults[field.altName] = alt;
      defaults[`${field.name}Decorative`] = decorative;
      continue;
    }

    if (field.type === "checkbox") {
      if (hoursConfirmedNames.has(field.name)) continue;
      defaults[field.name] = row ? row[field.name] === true : false;
      continue;
    }

    if (field.type === "date") {
      // `<input type="date">` takes `YYYY-MM-DD` and silently shows nothing for
      // anything else. A `date` column arrives as that string already, but a
      // `timestamptz` one — `blog_posts.published_at` — arrives as a `Date`,
      // and `String(new Date())` is "Mon Sep 28 2026 …", which the control
      // rejects without saying so. So both go through one converter.
      defaults[field.name] = toDateInput(row ? row[field.name] : undefined);
      continue;
    }

    const value = row ? row[field.name] : undefined;
    defaults[field.name] = value === null || value === undefined ? "" : String(value);
  }

  const [aside, below, deleteImpact] = await Promise.all([
    row && renderAside ? renderAside(row) : null,
    row && renderBelow ? renderBelow(row) : null,
    // Only for someone who may delete: the check reads half a dozen tables.
    canDelete && id ? getDeleteImpact(resource, id) : null,
  ]);

  const heading = row
    ? String(row[config.titleField] ?? config.singular)
    : `New ${inSentence(config.singular)}`;

  // Which marketing page this row shows up on, if any. Types whose rows have no
  // page of their own get no button — see `lib/preview/target.ts`.
  const previewPath = row ? previewPathFor(resource, row) : null;
  const previewUnavailable =
    row && !previewPath ? previewUnavailableReason(resource) : null;

  return (
    <div className="mx-auto max-w-6xl">
      {/* Not `components/site/breadcrumbs.tsx`: that one prepends a Home crumb
          pointing at the marketing site and emits `BreadcrumbList` JSON-LD,
          which is meaningless on a `noindex` back-office page. */}
      <nav aria-label="Breadcrumb">
        <ol className="flex flex-wrap items-center gap-1.5 text-sm text-muted-foreground">
          <li>
            <Link
              href={`/admin/${config.name}`}
              className="transition-colors hover:text-primary"
            >
              {config.plural}
            </Link>
          </li>
          <li aria-hidden>
            <ChevronRight className="size-3.5" />
          </li>
          <li aria-current="page" className="truncate text-primary">
            {row ? heading : `New ${inSentence(config.singular)}`}
          </li>
        </ol>
      </nav>

      <header className="mt-3 flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold tracking-tight text-primary sm:text-3xl">
            {heading}
          </h1>
          {row ? (
            <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
              <PublishedBadge published={row.published === true} scheduled={row.scheduled === true} />
              {previewUnavailable ? <span>{previewUnavailable}</span> : null}
            </div>
          ) : null}
        </div>

        {/* Preview is only meaningful for a row that exists: it opens the
            marketing site in draft mode, which reads the saved row, not the
            form. A new, unsaved row has nothing to show. */}
        {previewPath ? (
          <div className="flex flex-col items-start gap-1 sm:items-end">
            <Button asChild variant="outline">
              <a
                href={previewHref(resource, previewPath)}
                target="_blank"
                rel="noopener"
                aria-describedby="preview-hint"
              >
                <ExternalLink aria-hidden />
                Preview on site
              </a>
            </Button>
            <p id="preview-hint" className="text-xs text-muted-foreground">
              Last saved version, on {previewDestinationFor(resource)}
            </p>
          </div>
        ) : null}
      </header>

      <div className="mt-8">
        <ResourceForm
          resource={resource}
          {...(id ? { id } : {})}
          defaults={defaults}
          images={images}
          options={options}
          {...(media ? { media } : {})}
          galleryValues={galleryValues}
          canPublish={canPublish}
          aside={aside}
          {...(previewPath ? { previewUrl: previewHref(resource, previewPath) } : {})}
        />
      </div>

      {below ? <div className="mt-8">{below}</div> : null}

      {canDelete && id ? (
        <section aria-labelledby="danger-heading" className="mt-12 border-t border-border pt-6">
          <h2 id="danger-heading" className="text-base font-semibold text-primary">
            Delete this {inSentence(config.singular)}
          </h2>
          <p className="mt-1 max-w-prose text-sm text-muted-foreground">
            Takes it off the site without making it a draft. The row is kept
            and can be restored from the database. Before it goes, everything
            that points at it is checked, and anything it would break has to
            be fixed first.
          </p>
          <div className="mt-3">
            <ResourceDeleteForm
              resource={resource}
              id={id}
              live={row !== null && isLive(resource, row)}
              {...(deleteImpact ? { impact: deleteImpact } : {})}
            />
          </div>
        </section>
      ) : null}
    </div>
  );
}

/**
 * The stored schedule, spread back into the controls that produced it.
 *
 * A branch with no confirmed hours stores `{}`, and every day comes back blank
 * and unticked — which is what "nobody has told us yet" should look like in a
 * form. It is deliberately not seven ticked "Closed" boxes: that is a claim,
 * and it is the wrong one.
 */
function toHoursDefaults(
  stored: unknown,
): Record<string, { open: string; close: string; closed: boolean }> {
  const candidate = stored as Hours | Record<string, never> | undefined;
  const hours = hasPublishedHours(candidate) ? candidate : undefined;

  return Object.fromEntries(
    DAYS.map((day) => {
      const value = hours?.[day];
      if (!value) return [day, { open: "", close: "", closed: false }];
      return value.closed
        ? [day, { open: "", close: "", closed: true }]
        : [day, { open: value.open, close: value.close, closed: false }];
    }),
  );
}
