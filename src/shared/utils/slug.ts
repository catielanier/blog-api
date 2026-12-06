export const MAX_SLUG_LENGTH = 120;

export function generateSlug(value: string, fallback = "post"): string {
  const normalized = value
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/['’]/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, "-")
    .replace(/^-+|-+$/g, "");

  return truncateSlug(normalized || fallback, MAX_SLUG_LENGTH);
}

function truncateSlug(slug: string, length: number): string {
  return Array.from(slug).slice(0, length).join("").replace(/-+$/g, "");
}

export function slugWithSuffix(base: string, attempt: number): string {
  if (!Number.isSafeInteger(attempt) || attempt < 1) {
    throw new RangeError("Invalid slug attempt");
  }

  if (attempt === 1) {
    return truncateSlug(base, MAX_SLUG_LENGTH);
  }

  const suffix = `-${attempt}`;

  return truncateSlug(base, MAX_SLUG_LENGTH - suffix.length) + suffix;
}

export function isValidSlug(value: string): boolean {
  return (
    value.length > 0 &&
    Array.from(value).length <= MAX_SLUG_LENGTH &&
    /^[\p{L}\p{N}]+(?:-[\p{L}\p{N}]+)*$/u.test(value) &&
    value === value.toLowerCase()
  );
}

export function isDuplicateKey(error: unknown, field: string): boolean {
  if (
    typeof error !== "object" ||
    error === null ||
    !("code" in error) ||
    error.code !== 11000 ||
    !("keyPattern" in error)
  ) {
    return false;
  }

  const pattern = error.keyPattern;

  return (
    typeof pattern === "object" &&
    pattern !== null &&
    Object.hasOwn(pattern, field)
  );
}
