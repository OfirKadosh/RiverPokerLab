/** Parses "50, 30, 20" (commas, spaces or new lines) into numbers; anything unreadable becomes NaN. */
export function parseNumbers(text: string): number[] {
  const parts = text.split(/[\s,;]+/).filter(Boolean);
  return parts.map((part) => (/^\d+(\.\d+)?$/.test(part) ? Number(part) : NaN));
}

/** Returns an error message for a list that must be positive numbers, or "" when it is fine. */
export function checkList(values: number[], label: string, { min = 1, max = 9 } = {}): string {
  if (values.length < min) return `Enter at least ${min} ${label}.`;
  if (values.length > max) return `Enter at most ${max} ${label}.`;
  if (values.some((value) => !Number.isFinite(value))) return `${label[0].toUpperCase()}${label.slice(1)} must be numbers.`;
  return "";
}
