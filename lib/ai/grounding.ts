/**
 * Number grounding for model prose: every numeric claim must be traceable to
 * the facts or inputs the model was given. Numbers are compared by value, so
 * "4.0" matches "4.00"; words ("two points") are not checked.
 */

const NUMBER = /\d+(?:[.,]\d+)?/g;

function toNumber(token: string): number {
  // "1,200" is a thousands separator; "4,5" is a decimal comma.
  if (/^\d{1,3}(,\d{3})+$/.test(token)) return Number(token.replace(/,/g, ""));
  return Number(token.replace(",", "."));
}

export function extractNumbers(text: string): number[] {
  return (text.match(NUMBER) ?? []).map(toNumber);
}

/** Numbers in `text` that do not appear in any of the source texts. */
export function findUngroundedNumbers(
  text: string,
  sources: readonly string[],
): number[] {
  const available = new Set(sources.flatMap(extractNumbers));
  const missing = new Set<number>();
  for (const value of extractNumbers(text)) {
    if (!available.has(value)) missing.add(value);
  }
  return [...missing];
}

/** Throws when the text asserts a number none of the sources contain. */
export function assertGroundedNumbers(
  text: string,
  sources: readonly string[],
  context: string,
): void {
  const missing = findUngroundedNumbers(text, sources);
  if (missing.length > 0) {
    const plural = missing.length === 1 ? "" : "s";
    throw new Error(`${context} cites ungrounded number${plural} ${missing.join(", ")}`);
  }
}
