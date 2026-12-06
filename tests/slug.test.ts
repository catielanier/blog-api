import { describe, expect, it } from "vitest";

import {
  generateSlug,
  slugWithSuffix,
  isValidSlug,
  isDuplicateKey,
  MAX_SLUG_LENGTH,
} from "../src/shared/utils/slug.js";

describe("Slug generation", () => {
  it.each([
    ["Why I Returned to Gentoo!", "why-i-returned-to-gentoo"],
    ["React & Go", "react-and-go"],
    ["What's New in Portico?", "whats-new-in-portico"],
    ["Café Culture", "cafe-culture"],
    ["  Multiple   Spaces  ", "multiple-spaces"],
    ["Linux---Wayland", "linux-wayland"],
    ["学习中文", "学习中文"],
    ["!!!", "post"],
    ["🌸", "post"],
  ])('converts "%s" to "%s"', (input, expected) => {
    expect(generateSlug(input)).toBe(expected);
  });

  it("supports custom fallbacks", () => {
    expect(generateSlug("!!!", "tag")).toBe("tag");
  });

  it("limits slug length", () => {
    expect(generateSlug("a".repeat(200))).toHaveLength(MAX_SLUG_LENGTH);
  });

  it("does not suffix the first attempt", () => {
    expect(slugWithSuffix("gentoo", 1)).toBe("gentoo");
  });

  it("suffixes duplicate slugs", () => {
    expect(slugWithSuffix("gentoo", 2)).toBe("gentoo-2");
  });

  it("keeps suffixed slugs within the limit", () => {
    const slug = slugWithSuffix("a".repeat(MAX_SLUG_LENGTH), 100);

    expect(slug).toHaveLength(MAX_SLUG_LENGTH);

    expect(slug.endsWith("-100")).toBe(true);
  });

  it("rejects invalid attempts", () => {
    expect(() => slugWithSuffix("gentoo", 0)).toThrow();
  });
});

describe("Slug validation", () => {
  it.each(["gentoo", "street-fighter-6", "学习中文", "linux-2"])(
    "accepts %s",
    (slug) => {
      expect(isValidSlug(slug)).toBe(true);
    },
  );

  it.each([
    "",
    "-linux",
    "linux-",
    "linux--wayland",
    "Linux",
    "linux/wayland",
    "linux?query",
    "linux wayland",
    "a".repeat(121),
  ])("rejects %s", (slug) => {
    expect(isValidSlug(slug)).toBe(false);
  });
});

describe("Duplicate key detection", () => {
  it("identifies duplicate slugs", () => {
    expect(
      isDuplicateKey(
        {
          code: 11000,
          keyPattern: { slug: 1 },
        },
        "slug",
      ),
    ).toBe(true);
  });

  it("does not confuse unrelated duplicate keys", () => {
    expect(
      isDuplicateKey(
        {
          code: 11000,
          keyPattern: { email: 1 },
        },
        "slug",
      ),
    ).toBe(false);
  });

  it("rejects unrelated errors", () => {
    expect(isDuplicateKey(new Error("Unknown error"), "slug")).toBe(false);
  });
});
