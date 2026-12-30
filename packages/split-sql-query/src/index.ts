import sql, {SqlPart, SqlPartType, SqlQuery} from '@databases/sql/web';

/**
 * Test whether the query has any parameters, or whether it is just a static
 * string. Returns `true` if there are parameters.
 */
export function hasValues(query: SqlQuery): boolean {
  return query.parts.some((q) => q.type === SqlPartType.VALUE);
}

/**
 * A faster test for whether an SqlQuery is likely to contain multiple statements
 *
 * It is possible for a single query to return `true` if it has a `;` in a comment
 * or in a string literal/identifier name. If `hasSemicolonBeforeEnd` returns `false`
 * you can trust that the query is a single statement.
 */
export function hasSemicolonBeforeEnd(query: SqlQuery): boolean {
  return query.parts.some((q, i, parts) => {
    if (q.type !== SqlPartType.RAW) return false;
    if (i === parts.length - 1) {
      const text = q.value.trim();
      const index = text.indexOf(';');
      return index !== -1 && index < text.length - 1;
    }
    return q.value.includes(';');
  });
}

function isIdentifierStart(char: string): boolean {
  // we allow letters with diacritical marks
  return char === '_' || char.toLowerCase() !== char.toUpperCase();
}

function isIdentifierChar(char: string): boolean {
  return isIdentifierStart(char) || /[0-9$]/.test(char);
}

function splitSqlQueryParts(query: readonly SqlPart[]): SqlPart[][] {
  let parts: SqlPart[] = [];
  const queries: SqlPart[][] = [parts];
  let quoteChar: undefined | string;
  // In a PostgreSQL escape string constant (E'...'), a backslash escapes
  // the following character, so \' does not end the literal.
  let isEscapeString = false;
  let isEscapedChar = false;
  let lineCommentStart = false;
  let isLineComment = false;
  let blockCommentStart = false;
  let isBlockComment = false;
  let isBlockCommentPrinted = false;
  let isBlockCommentFirstChar = false;
  // Block comments nest in PostgreSQL, so track how deep we are.
  let blockCommentDepth = 0;
  let blockCommentPrevChar = '';
  // The previous characters, used to spot an E'...' prefix and to avoid
  // starting a dollar-quoted string in the middle of an identifier
  // ($ is allowed inside unquoted identifiers after the first character).
  let prevChar = '';
  let prevPrevChar = '';
  let isInIdentifier = false;
  // https://www.postgresql.org/docs/current/sql-syntax-lexical.html#SQL-SYNTAX-DOLLAR-QUOTING
  // The tag, if any, of a dollar-quoted string follows the same rules as an unquoted identifier,
  // except that it cannot contain a dollar sign. Tags are case sensitive, so $tag$String content$tag$
  // is correct, but $TAG$String content$tag$ is not.
  let dollarQuoteStart = ``;
  let dollarQuote = ``;
  for (const part of query) {
    if (part.type === SqlPartType.RAW) {
      let str = '';
      for (const char of part.value) {
        if (lineCommentStart) {
          lineCommentStart = false;
          if (char === '-') {
            isLineComment = true;
          } else {
            str += '-';
          }
        }

        if (blockCommentStart) {
          blockCommentStart = false;
          if (char === '*') {
            isBlockCommentFirstChar = true;
            isBlockComment = true;
            blockCommentDepth = 1;
            blockCommentPrevChar = '*';
          } else {
            str += '/';
          }
        }

        if (dollarQuoteStart && !dollarQuote) {
          if (char === `$`) {
            dollarQuote = `${dollarQuoteStart}$`;
            dollarQuoteStart = ``;
            str += char;
            prevPrevChar = prevChar;
            prevChar = char;
            isInIdentifier = false;
            continue;
          } else if (
            /[0-9_]/i.test(char) ||
            // we allow letters with diacritical marks
            char.toLowerCase() !== char.toUpperCase()
          ) {
            dollarQuoteStart += char;
          } else {
            dollarQuoteStart = ``;
          }
        }

        if (isBlockCommentFirstChar) {
          isBlockCommentFirstChar = false;
          if (char !== '*' && !/\s/.test(char)) {
            isBlockCommentPrinted = true;
            str += '/*' + char;
          }
          // The '*' of the opening /* cannot pair with a following '/'
          // to close the comment (/*/ is not a complete comment).
          blockCommentPrevChar = '';
        } else if (isBlockComment) {
          if (isBlockCommentPrinted) {
            str += char;
          }
          if (blockCommentPrevChar === '/' && char === '*') {
            blockCommentDepth++;
          } else if (blockCommentPrevChar === '*' && char === '/') {
            blockCommentDepth--;
            if (blockCommentDepth === 0) {
              isBlockComment = false;
              isBlockCommentPrinted = false;
            }
          }
          blockCommentPrevChar = char;
        } else if (isLineComment) {
          if (char === '\n') {
            str += '\n';
            isLineComment = false;
          }
        } else if (quoteChar && isEscapeString && isEscapedChar) {
          isEscapedChar = false;
          str += char;
        } else if (quoteChar && isEscapeString && char === '\\') {
          isEscapedChar = true;
          str += char;
        } else if (char === quoteChar) {
          quoteChar = undefined;
          isEscapeString = false;
          str += char;
        } else if (quoteChar) {
          str += char;
        } else if (dollarQuote) {
          if (dollarQuoteStart) {
            dollarQuoteStart += char;
            if (dollarQuoteStart === dollarQuote) {
              dollarQuote = ``;
              dollarQuoteStart = ``;
            }
          }
          if (dollarQuote && char === `$`) {
            dollarQuoteStart = `$`;
          }
          str += char;
        } else {
          switch (char) {
            case `'`:
              quoteChar = char;
              // E'...' (but not an identifier ending in e, e.g. name'...')
              isEscapeString =
                (prevChar === 'e' || prevChar === 'E') &&
                !isIdentifierChar(prevPrevChar);
              str += char;
              break;
            case `"`:
            case '`':
              quoteChar = char;
              str += char;
              break;
            case `$`:
              // A dollar quote can only start where a new token starts,
              // not in the middle of an identifier like a$b$c.
              if (!isInIdentifier) {
                dollarQuoteStart = `$`;
              }
              str += char;
              break;
            case `-`:
              lineCommentStart = true;
              break;
            case `/`:
              blockCommentStart = true;
              break;
            case `;`:
              if (str.trim()) {
                parts.push(sql.parts.__dangerous__raw(str));
                str = '';
              }
              if (parts.length) {
                parts = [];
                queries.push(parts);
              }
              break;
            default:
              str += char;
              break;
          }
        }
        isInIdentifier =
          !quoteChar &&
          !isBlockComment &&
          !isLineComment &&
          !dollarQuote &&
          !dollarQuoteStart &&
          (isIdentifierStart(char) ||
            (isInIdentifier && isIdentifierChar(char)));
        prevPrevChar = prevChar;
        prevChar = char;
      }
      if (lineCommentStart) {
        str += '-';
      }
      if (blockCommentStart) {
        str += '/';
      }
      if (parts.length || str.trim()) {
        parts.push(sql.parts.__dangerous__raw(str));
      }
    } else {
      parts.push(part);
      prevChar = '';
      prevPrevChar = '';
      isInIdentifier = false;
    }
  }
  return queries.filter((parts) => parts.length);
}

/**
 * Split an SqlQuery into an array of statements
 */
export default function splitSqlQuery(query: SqlQuery): SqlQuery[] {
  if (!hasSemicolonBeforeEnd(query)) return [query];
  const split = splitSqlQueryParts(query.parts);
  if (split.length <= 1) {
    return [query];
  } else {
    return split.map((parts) => sql.__dangerous__constructFromParts(parts));
  }
}
