import { describe, expect, it } from "vitest";

import {
  generateExcerpt,
  MAX_EXCERPT_LENGTH,
} from "../src/shared/utils/excerpt.js";

describe("Excerpt generation", () => {
  it("preserves plain text", () => {
    expect(generateExcerpt("Hello world")).toBe("Hello world");
  });

  it("removes heading markers", () => {
    expect(generateExcerpt("# Introduction\n\nHello world")).toBe(
      "Introduction Hello world",
    );
  });

  it("removes Markdown formatting", () => {
    expect(generateExcerpt("**Bold** and *italic*")).toBe("Bold and italic");
  });

  it("preserves Markdown link labels", () => {
    expect(generateExcerpt("Visit [Gentoo](https://gentoo.org)")).toBe(
      "Visit Gentoo",
    );
  });

  it("removes Markdown images", () => {
    expect(generateExcerpt("Before ![Image](image.png) after")).toBe(
      "Before after",
    );
  });

  it("removes fenced code blocks", () => {
    expect(
      generateExcerpt("Before\n```typescript\nconst x = 1;\n```\nAfter"),
    ).toBe("Before After");
  });

  it("removes HTML tags", () => {
    expect(generateExcerpt("<p>Hello <strong>world</strong></p>")).toBe(
      "Hello world",
    );
  });

  it("normalizes whitespace", () => {
    expect(generateExcerpt("Hello\n\n   world")).toBe("Hello world");
  });

  it("truncates long articles", () => {
    const excerpt = generateExcerpt("Gentoo Linux ".repeat(100));

    expect(excerpt.length).toBeLessThanOrEqual(MAX_EXCERPT_LENGTH);

    expect(excerpt.endsWith("…")).toBe(true);
  });

  it("respects custom lengths", () => {
    expect(generateExcerpt("abcdefghijk", 5)).toBe("abcd…");
  });

  it("handles empty articles", () => {
    expect(generateExcerpt("")).toBe("");
  });

  it("rejects invalid length limits", () => {
    expect(() => generateExcerpt("Hello", 0)).toThrow();
  });
});
