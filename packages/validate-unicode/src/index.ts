/* oxlint-disable unicorn/prefer-code-point */
/**
 * Replace any un-matched surrogate pairs with \uFFFD so that
 * the string is guaranteed to be a valid utf8 string.
 */
export function removeInvalidUnicode(str: string): string {
  return str.replaceAll(/[\uD800-\uDFFF]/g, (chr: string, pos: number) => {
    if (chr.charCodeAt(0) <= 0xDB_FF) {
      return pos < str.length &&
        str.charCodeAt(pos + 1) >= 0xDC_00 &&
        str.charCodeAt(pos + 1) <= 0xDF_FF
        ? chr
        : '\uFFFD';
    } else {
      return pos > 0 &&
        str.charCodeAt(pos - 1) >= 0xD8_00 &&
        str.charCodeAt(pos - 1) <= 0xDB_FF
        ? chr
        : '\uFFFD';
    }
  });
}

/**
 * Return true if there are no un-matched surrogate pairs, otherwise
 * return false.
 */
export function isValidUnicode(str: string): boolean {
  if (typeof str !== 'string') return false;
  const pattern = /[\uD800-\uDFFF]/g;
  let match;
  while ((match = pattern.exec(str))) {
    const pos = match.index;
    if (str.charCodeAt(pos) <= 0xDB_FF) {
      if (
        pos === str.length - 1 ||
        str.charCodeAt(pos + 1) < 0xDC_00 ||
        str.charCodeAt(pos + 1) > 0xDF_FF
      ) {
        return false;
      }
    } else if (
      pos === 0 ||
      str.charCodeAt(pos - 1) < 0xD8_00 ||
      str.charCodeAt(pos - 1) > 0xDB_FF
    ) {
      return false;
    }
  }
  return true;
}

/**
 * Throw an error if the string has unmatched surrogate pairs
 */
export default function assertValidUnicode(str: string): string {
  if (!isValidUnicode(str)) {
    throw new Error(
      `This string contains unmatched surrogate pairs: ${JSON.stringify(str)}`,
    );
  }
  return str;
}
