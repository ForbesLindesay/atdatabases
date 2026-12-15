// Checks oxlint.config.mts for two things:
//
// 1. Redundant rules: the top-level `rules` must not explicitly enable a rule
//    that an enabled category already enables with the same settings. For
//    example, with `categories: {style: 'error'}` this entry is redundant:
//
//      'prefer-const': 'error',
//
//    Entries that change something are allowed: a different severity
//    (`'warn'`), options (`['error', {allowNamedFunctions: true}]`), or turning
//    the rule off. `overrides` are not checked for this.
//
// 2. Rule order: every `rules: {...}` block (including in `overrides`) must be
//    sorted alphabetically within each group, ignoring plugin prefixes such as
//    `typescript/` or `unicorn/` (so `typescript/array-type` sorts as
//    `array-type`). Groups are separated by blank lines and usually start with
//    a `// Category` comment, e.g.
//
//      rules: {
//        // Correctness
//        'import/default': 'off',
//        'no-unused-vars': ['error', {ignoreRestSiblings: true}],
//
//        // Style
//        'typescript/array-type': ['error', {default: 'generic'}],
//        'arrow-body-style': 'off',
//      },
//
// Usage: node scripts/check-oxlint-config.mjs [--fix]
//
// --fix removes redundant rules that fit on a single line, then sorts the
// rules.

import {spawnSync} from 'child_process';
import * as fs from 'fs';
import * as path from 'path';

const ROOT = path.resolve(import.meta.dirname, '..');
const CONFIG_FILE = path.join(ROOT, 'oxlint.config.mts');
const relativePath = path.relative(process.cwd(), CONFIG_FILE);
const fix = process.argv.includes('--fix');

const location = (lineIndex) => `${relativePath}:${lineIndex + 1}`;

function fail(lineIndex, message) {
  console.error(`${location(lineIndex)}: ${message}`);
  process.exit(1);
}

function oxlintJson(args) {
  const result = spawnSync('npx', ['--no-install', 'oxlint', ...args], {
    cwd: ROOT,
    encoding: 'utf8',
    maxBuffer: 1024 ** 3,
  });
  if (result.error) throw result.error;
  try {
    return JSON.parse(result.stdout);
  } catch {
    console.error(
      `oxlint ${args.join(' ')} failed:\n${result.stdout}${result.stderr}`,
    );
    process.exit(1);
  }
}

// ---------------------------------------------------------------------------
// Redundant rules
// ---------------------------------------------------------------------------

// Normalise a severity: 'error' | 'warn' | 'off'
function severity(value) {
  switch (value) {
    case 'error':
    case 'deny':
    case 2:
      return 'error';
    case 'warn':
    case 1:
      return 'warn';
    case 'off':
    case 'allow':
    case 0:
      return 'off';
    default:
      throw new Error(`Unknown severity: ${JSON.stringify(value)}`);
  }
}

/**
 * Returns the redundant entries in the top-level `rules` block, as
 * `{key, category, lineIndex}`.
 */
async function findRedundantRules(lines) {
  const {default: config} = await import(CONFIG_FILE);
  const allRules = oxlintJson(['--rules', '--format=json']);
  // The config as oxlint resolves it, used to double check rule names resolve
  // to the rule we think they do
  const resolvedConfig = oxlintJson(['--print-config']);

  const plugins = new Set(
    (config.plugins ?? []).map((p) => p.replaceAll('-', '_')),
  );
  plugins.add('eslint');

  // Find the rule a config key refers to. Prefixed keys name their plugin.
  // Unprefixed keys refer to the eslint rule if there is one, otherwise to the
  // only enabled plugin with a rule of that name.
  const resolveRule = (key) => {
    const slash = key.lastIndexOf('/');
    if (slash !== -1) {
      const scope = key.slice(0, slash).replaceAll('-', '_');
      const name = key.slice(slash + 1);
      return allRules.find((r) => r.scope === scope && r.value === name);
    }
    const matches = allRules.filter(
      (r) => r.value === key && plugins.has(r.scope),
    );
    return matches.find((r) => r.scope === 'eslint') ?? matches[0];
  };
  const resolvedKey = (rule) =>
    rule.scope === 'eslint'
      ? rule.value
      : `${rule.scope.replaceAll('_', '-')}/${rule.value}`;

  // Only look inside the top-level `rules: {...}` block
  const rulesStart = lines.findIndex((l) => l === '  rules: {');
  const rulesEnd = lines.findIndex((l, i) => i > rulesStart && l === '  },');
  const findEntry = (key) => {
    const quoted = key.replaceAll(/[.*+?^${}()|[\]\\/-]/g, '\\$&');
    const pattern = new RegExp(`^    (?:'${quoted}'|"${quoted}"|${quoted}):`);
    for (let i = rulesStart + 1; i < rulesEnd; i++) {
      if (pattern.test(lines[i])) return i;
    }
    return -1;
  };

  const redundant = [];
  for (const [key, value] of Object.entries(config.rules ?? {})) {
    const rule = resolveRule(key);
    if (!rule) {
      fail(findEntry(key), `could not find the rule '${key}'`);
    }
    if (!(resolvedKey(rule) in resolvedConfig.rules)) {
      fail(
        findEntry(key),
        `expected '${key}' to resolve to '${resolvedKey(rule)}', but oxlint resolved it differently`,
      );
    }

    const [ruleSeverity, ...options] = Array.isArray(value) ? value : [value];
    if (severity(ruleSeverity) === 'off' || options.length) continue;

    const categorySeverity = config.categories?.[rule.category];
    if (
      plugins.has(rule.scope) &&
      categorySeverity !== undefined &&
      severity(categorySeverity) === severity(ruleSeverity)
    ) {
      redundant.push({key, category: rule.category, lineIndex: findEntry(key)});
    }
  }
  return redundant;
}

// ---------------------------------------------------------------------------
// Rule order
// ---------------------------------------------------------------------------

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

/**
 * Returns a message for each group of rules that is out of order, and the
 * lines of the file with every group sorted.
 */
function checkRuleOrder(lines) {
  const problems = [];
  const output = [];
  let i = 0;
  while (i < lines.length) {
    output.push(lines[i]);
    const blockStart = /^(\s*)rules: \{$/.exec(lines[i++]);
    if (!blockStart) continue;

    const indent = blockStart[1] + '  ';
    const blockEnd = blockStart[1] + '}';

    // Split the block into groups separated by blank lines. Each group is a
    // heading comment, followed by entries. An entry is a line starting with a
    // key at the block's indentation, plus any more deeply indented lines (and
    // closing brackets) that follow it. Comment lines between entries stay
    // with the entry below them.
    const groups = [{header: [], entries: []}];
    let pendingComments = [];
    for (; !lines[i].startsWith(blockEnd); i++) {
      if (i === lines.length - 1) {
        fail(i, 'Could not find the end of a rules block');
      }
      const line = lines[i];
      const group = groups.at(-1);
      if (line.trim() === '') {
        if (pendingComments.length) {
          fail(i, 'Comment is not attached to a rule');
        }
        groups.push({header: [], entries: []});
      } else if (line.startsWith(indent + '//')) {
        // The first comment in a group is its heading (e.g. `// Style`); any
        // other comments belong to the rule below them
        if (group.entries.length || group.header.length) {
          pendingComments.push(line);
        } else {
          group.header.push(line);
        }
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
            `${location(entry.lineIndex)}: in "${label}", '${ruleName(entry)}' should come ` +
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
  return {problems, output};
}

// ---------------------------------------------------------------------------

let lines = fs.readFileSync(CONFIG_FILE, 'utf8').split('\n');

const redundant = await findRedundantRules(lines);
const redundantMessage = ({key, category, lineIndex}) =>
  `${location(lineIndex)}: '${key}' is already enabled by the "${category}" category`;

if (fix) {
  // Only remove entries that are complete on one line
  const removable = redundant.filter(({lineIndex}) =>
    /,(\s*\/\/.*)?$/.test(lines[lineIndex] ?? ''),
  );
  const toRemove = new Set(removable.map((r) => r.lineIndex));
  lines = lines.filter((_, i) => !toRemove.has(i));

  const order = checkRuleOrder(lines);
  fs.writeFileSync(CONFIG_FILE, order.output.join('\n'));

  console.log(
    `${relativePath}: removed ${removable.length} redundant rule(s), ` +
      `sorted rules in ${order.problems.length} group(s)`,
  );
  const remaining = redundant.filter((r) => !toRemove.has(r.lineIndex));
  if (remaining.length) {
    console.error('\nCould not remove these redundant rules automatically:');
    for (const r of remaining) console.error(redundantMessage(r));
    process.exit(1);
  }
} else {
  const order = checkRuleOrder(lines);
  const problems = [...redundant.map(redundantMessage), ...order.problems];
  if (!problems.length) {
    console.log(`${relativePath}: OK`);
  } else {
    for (const problem of problems) console.error(problem);
    if (redundant.length) {
      console.error(
        '\nRemove redundant rules, or give them a different severity or options.',
      );
    }
    if (order.problems.length) {
      console.error(
        '\nRules must be sorted alphabetically within each group, ignoring plugin prefixes like `typescript/`.',
      );
    }
    console.error(
      '\nRun `node scripts/check-oxlint-config.mjs --fix` to fix these.',
    );
    process.exit(1);
  }
}
