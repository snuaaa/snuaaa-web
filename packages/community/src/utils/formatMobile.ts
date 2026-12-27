/**
 * Puts the hyphens into a Korean phone number, also while it is being typed:
 * `0101234` is `010-1234`, `01012345678` is `010-1234-5678`. A number it
 * doesn't know the shape of (no leading 0, other characters, more than 11
 * digits) comes back as it is.
 */
export function formatMobile(value: string) {
  const trimmed = value.trim();
  const digits = trimmed.replace(/[-\s]/g, '');
  if (!/^0\d{0,10}$/.test(digits)) return trimmed;

  const area = digits.startsWith('02') ? 2 : 3;
  const rest = digits.slice(area);
  // 010 numbers always have eight digits after the prefix. The others may
  // have seven, split 3-4.
  const middle = digits.startsWith('010') || rest.length > 7 ? 4 : 3;
  return [digits.slice(0, area), rest.slice(0, middle), rest.slice(middle)]
    .filter(Boolean)
    .join('-');
}
