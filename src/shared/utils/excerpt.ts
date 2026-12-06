export const MAX_EXCERPT_LENGTH = 300;

export function generateExcerpt(
  markdown: string,
  maxLength = MAX_EXCERPT_LENGTH,
): string {
  if (!Number.isSafeInteger(maxLength) || maxLength < 1) {
    throw new RangeError("Invalid excerpt length");
  }

  const text = markdown
    // Fenced code blocks
    .replace(/```[\s\S]*?(?:```|$)/g, " ")
    .replace(/~~~[\s\S]*?(?:~~~|$)/g, " ")

    // Markdown images
    .replace(/!\[[^\]]*\]\([^)]*\)/g, " ")

    // Markdown links: preserve the label
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")

    // HTML comments and tags
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<[^>]*>/g, " ")

    // Heading and blockquote markers
    .replace(/^\s{0,3}#{1,6}\s+/gm, "")
    .replace(/^\s*>\s?/gm, "")

    // List markers
    .replace(/^\s*[-+*]\s+/gm, "")
    .replace(/^\s*\d+\.\s+/gm, "")

    // Basic Markdown formatting
    .replace(/[*_`~]/g, "")

    // Normalize whitespace
    .replace(/\s+/g, " ")
    .trim();

  const characters = Array.from(text);

  if (characters.length <= maxLength) {
    return text;
  }

  const shortened = characters.slice(0, maxLength - 1).join("");

  const lastSpace = shortened.lastIndexOf(" ");

  const excerpt =
    lastSpace > shortened.length * 0.75
      ? shortened.slice(0, lastSpace)
      : shortened;

  return `${excerpt.trimEnd()}…`;
}
