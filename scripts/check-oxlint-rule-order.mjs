// Checks that every `rules: {...}` block in oxlint.config.mts is sorted
// alphabetically within each group, ignoring plugin prefixes such as
// `typescript/` or `unicorn/` (so `typescript/array-type` sorts as
// `array-type`). Groups are separated by blank lines and usually start with a
// `// Category` comment, e.g.
//
//   rules: {
//     // Correctness
//     'import/default': 'off',
//     'no-unused-vars': 'error',
//
//     // Style
//     'typescript/array-type': 'error',
//     'arrow-body-style': 'off',
//   },
//
// Usage: node scripts/check-oxlint-rule-order.mjs [--fix]

import * as fs from 'fs';
import * as path from 'path';

const CONFIG_FILE = path.resolve(
  import.meta.dirname,
  '..',
  'oxlint.config.mts',
);
const fix = process.argv.includes('--fix');

const lines = fs.readFileSync(CONFIG_FILE, 'utf8').split('\n');
const relativePath = path.relative(process.cwd(), CONFIG_FILE);

const KEY_PATTERN = /^\s*(?:'([^']+)'|"([^"]+)"|([\w-]+)):/;
const ruleName = (entry) => {
  const match = KEY_PATTERN.exec(entry.keyLine);
  return match[1] ?? match[2] ?? match[3];
};
// The name used for sorting: the rule name without any plugin prefix
const sortName = (entry) => ruleName(entry).replace(/^.*\//, '');
const compareEntries = (a, b) =>
  sortName(a).localeCompare(sortName(b)) ||
  ruleName(a).localeCompare(ruleName(b));

function fail(lineIndex, message) {
  console.error(`${relativePath}:${lineIndex + 1}: ${message}`);
  process.exit(1);
}

const problems = [];
const output = [];
let i = 0;
while (i < lines.length) {
  output.push(lines[i]);
  const blockStart = /^(\s*)rules: \{$/.exec(lines[i++]);
  if (!blockStart) continue;

  const indent = blockStart[1] + '  ';
  const blockEnd = blockStart[1] + '}';

  // Split the block into groups separated by blank lines. Each group is any
  // heading comment, followed by entries. An entry is a line starting
  // with a key at the block's indentation, plus any more deeply indented
  // lines (and closing brackets) that follow it. Comment lines between
  // entries stay with the entry below them.
  const groups = [{header: [], entries: []}];
  let pendingComments = [];
  for (; !lines[i].startsWith(blockEnd); i++) {
    if (i === lines.length - 1)
      fail(i, 'Could not find the end of a rules block');
    const line = lines[i];
    const group = groups.at(-1);
    if (line.trim() === '') {
      if (pendingComments.length) fail(i, 'Comment is not attached to a rule');
      groups.push({header: [], entries: []});
    } else if (line.startsWith(indent + '//')) {
      // The first comment in a group is its heading (e.g. `// Style`); any
      // other comments belong to the rule below them
      if (group.entries.length || group.header.length)
        pendingComments.push(line);
      else group.header.push(line);
    } else if (!line.startsWith(indent + ' ') && KEY_PATTERN.test(line)) {
      group.entries.push({
        lines: [...pendingComments, line],
        keyLine: line,
        lineIndex: i,
      });
      pendingComments = [];
    } else if (group.entries.length && line.startsWith(indent)) {
      group.entries.at(-1).lines.push(line);
    } else {
      fail(
        i,
        'Unexpected line in rules block (try formatting the file with prettier first): ' +
          line.trim(),
      );
    }
  }

  for (const group of groups) {
    const label = group.header[0]?.trim().replace(/^\/\/\s*/, '') ?? 'rules';
    const sorted = [...group.entries].sort(compareEntries);
    for (let j = 0; j < group.entries.length; j++) {
      if (group.entries[j] !== sorted[j]) {
        const entry = sorted[j];
        const previous = sorted[j - 1];
        problems.push(
          `${relativePath}:${entry.lineIndex + 1}: in "${label}", '${ruleName(entry)}' should come ` +
            (previous ? `after '${ruleName(previous)}'` : 'first'),
        );
        break;
      }
    }
    group.entries = sorted;
  }

  output.push(
    ...groups.flatMap((group, index) => [
      ...(index ? [''] : []),
      ...group.header,
      ...group.entries.flatMap((entry) => entry.lines),
    ]),
  );
}

if (!problems.length) {
  console.log(`${relativePath}: rules are sorted`);
} else if (fix) {
  fs.writeFileSync(CONFIG_FILE, output.join('\n'));
  console.log(`${relativePath}: sorted rules in ${problems.length} group(s)`);
} else {
  for (const problem of problems) console.error(problem);
  console.error(
    '\nRules must be sorted alphabetically within each group, ignoring plugin prefixes like `typescript/`.' +
      '\nRun `node scripts/check-oxlint-rule-order.mjs --fix` to sort them.',
  );
  process.exit(1);
}
