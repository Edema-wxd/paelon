import { describe, expect, it } from "vitest";
import { z } from "zod";

import { imageAltRule, imageFields } from "@/lib/admin/resources/fields";
import { RESOURCES } from "@/lib/admin/resources";

/**
 * The image field as the form really submits it.
 *
 * `ResourceImageField` renders its alt-text input only once an image is set, so
 * a row without one submits the empty id and nothing else. The per-resource
 * fixtures used to send an empty alt text as well, which is how a rule that
 * refused every row without a picture passed the whole suite.
 */

const IMAGE = { id: "photoId", alt: "photoAlt", decorative: "photoDecorative" };
const schema = z.object(imageFields(IMAGE)).check(imageAltRule(IMAGE));
const MEDIA_ID = "3f7c1f4e-5a8b-4c2d-9e10-0b6a2d3c4e5f";

describe("image fields", () => {
  it("accepts no image, with the alt text not submitted at all", () => {
    expect(schema.parse({ photoId: "" })).toMatchObject({ photoId: null, photoAlt: "" });
  });

  it("accepts an image with alt text, or one marked decorative", () => {
    expect(schema.safeParse({ photoId: MEDIA_ID, photoAlt: "The front entrance" }).success).toBe(true);
    expect(
      schema.safeParse({ photoId: MEDIA_ID, photoAlt: "", photoDecorative: "on" }).success,
    ).toBe(true);
  });

  it.each([{ photoAlt: "" }, { photoAlt: "   " }, {}])(
    "still refuses an image nobody has described: %j",
    (alt) => {
      const result = schema.safeParse({ photoId: MEDIA_ID, ...alt });
      expect(result.success).toBe(false);
      expect(result.error?.issues.map((issue) => issue.path[0])).toEqual(["photoAlt"]);
    },
  );
});

describe("every content type with an image", () => {
  const cases = Object.values(RESOURCES).flatMap((config) =>
    config.fields.flatMap((field) =>
      field.type === "image" ? [{ type: config.name, id: field.name, alt: field.altName }] : [],
    ),
  );

  it("covers the types the panel has", () => {
    expect(new Set(cases.map(({ type }) => type)).size).toBeGreaterThanOrEqual(8);
  });

  it.each(cases)("$type raises nothing about $alt when no image is set", ({ type, id, alt }) => {
    const config = RESOURCES[type as keyof typeof RESOURCES];
    const result = config.schema.safeParse({ [id]: "" });
    expect(result.error?.issues.filter((issue) => issue.path[0] === alt) ?? []).toEqual([]);
  });
});
