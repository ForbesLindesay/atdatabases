// Generates a standalone HTML page listing every oxlint rule (like
// https://oxc.rs/docs/guide/usage/linter/rules) with an extra "Status" column:
//
//   Enabled - the rule is enabled by this project's oxlint config
//   Passes  - the rule is not enabled, but enabling it would report no errors
//   Fails in tests - the rule is not enabled, and enabling it would report
//            errors, but only in test files (files with ".test." in the name)
//   Fails   - the rule is not enabled, and enabling it would report errors
//            outside of test files
//
// Usage: node scripts/oxlint-rule-status.mjs [--out <file>] [lint paths...]
//
// Rule metadata comes from the installed oxlint (`oxlint --rules`), so it
// matches the version this project uses. The "Version" column (when each rule
// was added) is only available from the oxc website, so it is fetched on a
// best-effort basis and left blank if the site cannot be reached.

import {spawnSync} from 'child_process';
import * as fs from 'fs';
import * as path from 'path';

const ROOT = path.resolve(import.meta.dirname, '..');
const RULES_PAGE_URL = 'https://oxc.rs/docs/guide/usage/linter/rules.html';
// Files whose errors count towards "Fails in tests" rather than "Fails"
const isTestFile = (file) => path.basename(file).includes('.test.');
const TEMP_CONFIG = path.join(ROOT, '.oxlintrc.rule-status.tmp.json');

const args = process.argv.slice(2);
let outFile = path.join(ROOT, 'oxlint-rule-status.html');
const lintPaths = [];
for (let i = 0; i < args.length; i++) {
  if (args[i] === '--out') outFile = path.resolve(args[++i]);
  else lintPaths.push(args[i]);
}
if (!lintPaths.length) lintPaths.push('packages/*/src');

function oxlint(oxlintArgs) {
  // Run through a shell so glob patterns like packages/*/src are expanded.
  const result = spawnSync(
    ['npx', '--no-install', 'oxlint', ...oxlintArgs].join(' '),
    {cwd: ROOT, shell: true, encoding: 'utf8', maxBuffer: 1024 ** 3},
  );
  if (result.error) throw result.error;
  return result;
}

function oxlintJson(oxlintArgs) {
  const result = oxlint(oxlintArgs);
  try {
    return JSON.parse(result.stdout);
  } catch {
    throw new Error(
      `Could not parse output of oxlint ${oxlintArgs.join(' ')}:\n${result.stderr}\n${result.stdout.slice(0, 2000)}`,
    );
  }
}

// The name of a plugin as used in config files (e.g. jsx_a11y -> jsx-a11y)
const pluginName = (scope) => scope.replaceAll('_', '-');
// The key used for a rule in the config's `rules` object
const ruleKey = (rule) =>
  rule.scope === 'eslint'
    ? rule.value
    : `${pluginName(rule.scope)}/${rule.value}`;
// Identifier used to match diagnostics (e.g. "jsx-a11y(alt-text)") to rules
const ruleId = (scope, name) => `${scope.replaceAll('-', '_')}/${name}`;

function isOn(setting) {
  const severity = Array.isArray(setting) ? setting[0] : setting;
  return (
    severity !== undefined &&
    severity !== 'allow' &&
    severity !== 'off' &&
    severity !== 0
  );
}

async function fetchVersions() {
  const versions = new Map();
  try {
    const res = await fetch(RULES_PAGE_URL);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const html = await res.text();
    const rowPattern =
      /<a href="\/docs\/guide\/usage\/linter\/rules\/([^/"]+)\/([^/"]+?)(?:\.html)?"[\s\S]*?title="Added in ([^"]+)"/g;
    for (const [, scope, name, version] of html.matchAll(rowPattern)) {
      versions.set(ruleId(scope, name), version);
    }
  } catch (ex) {
    console.warn(
      `Could not fetch rule versions from ${RULES_PAGE_URL}: ${ex.message}`,
    );
  }
  return versions;
}

async function main() {
  const versionsPromise = fetchVersions();

  const rules = oxlintJson(['--rules', '--format=json']);
  // The resolved config has categories expanded into individual rules
  const config = oxlintJson(['--print-config']);

  const enabled = new Set(
    rules
      .filter((r) => isOn(config.rules[ruleKey(r)]))
      .map((r) => ruleId(r.scope, r.value)),
  );

  // Build a config that keeps everything as-is but turns on every rule that
  // isn't currently enabled. Overrides are dropped because they only exist to
  // turn rules off for some files.
  const testConfig = {
    ...config,
    plugins: [...new Set(rules.map((r) => pluginName(r.scope)))],
    categories: {},
    overrides: [],
    rules: {...config.rules},
  };
  for (const rule of rules) {
    if (!enabled.has(ruleId(rule.scope, rule.value))) {
      testConfig.rules[ruleKey(rule)] = 'deny';
    }
  }

  // Errors for each rule, as [fileIndex, line, column, message, help]
  const errorsByRule = new Map();
  const files = [];
  const fileIndexes = new Map();
  fs.writeFileSync(TEMP_CONFIG, JSON.stringify(testConfig, null, 2));
  try {
    const output = oxlintJson([
      '-c',
      path.basename(TEMP_CONFIG),
      ...lintPaths,
      '--format=json',
    ]);
    for (const diagnostic of output.diagnostics) {
      const match = /^([\w-]+)\((.+)\)$/.exec(diagnostic.code ?? '');
      if (!match) continue;
      const id = ruleId(match[1], match[2]);
      if (!fileIndexes.has(diagnostic.filename)) {
        fileIndexes.set(diagnostic.filename, files.length);
        files.push(diagnostic.filename);
      }
      const span = diagnostic.labels?.[0]?.span;
      const list = errorsByRule.get(id) ?? [];
      errorsByRule.set(id, list);
      list.push([
        fileIndexes.get(diagnostic.filename),
        span?.line ?? 0,
        span?.column ?? 0,
        diagnostic.message,
        diagnostic.help ?? '',
      ]);
    }
  } finally {
    fs.rmSync(TEMP_CONFIG, {force: true});
  }

  const versions = await versionsPromise;
  const unmatched = [...errorsByRule.keys()].filter(
    (id) => !rules.some((r) => ruleId(r.scope, r.value) === id),
  );
  if (unmatched.length) {
    console.warn(
      `Diagnostics that did not match a known rule: ${unmatched.join(', ')}`,
    );
  }

  const rows = rules.map((r) => {
    const id = ruleId(r.scope, r.value);
    const errorList = enabled.has(id) ? [] : (errorsByRule.get(id) ?? []);
    errorList.sort(
      (a, b) =>
        files[a[0]].localeCompare(files[b[0]]) || a[1] - b[1] || a[2] - b[2],
    );
    return {
      name: r.value,
      scope: r.scope,
      category: r.category,
      typeAware: r.type_aware,
      fix: r.fix,
      default: r.default,
      url: r.docs_url,
      version: versions.get(id) ?? '',
      status: enabled.has(id)
        ? 'enabled'
        : !errorList.length
          ? 'passes'
          : errorList.every((e) => isTestFile(files[e[0]]))
            ? 'fails-tests'
            : 'fails',
      errors: errorList.length,
      testErrors: errorList.filter((e) => isTestFile(files[e[0]])).length,
      // Turned off by the config's top-level rules (e.g. 'no-shadow': 'off'),
      // as opposed to simply not being enabled by any category or rule
      explicitlyOff:
        ruleKey(r) in config.rules && !isOn(config.rules[ruleKey(r)]),
      errorList,
    };
  });

  fs.writeFileSync(outFile, renderHtml(rows, files, lintPaths));

  const count = (s) => rows.filter((r) => r.status === s).length;
  console.log(
    `Wrote ${path.relative(process.cwd(), outFile)}: ${rows.length} rules, ` +
      `${count('enabled')} enabled, ${count('passes')} passing, ` +
      `${count('fails-tests')} failing only in tests, ${count('fails')} failing`,
  );
}

function renderHtml(rows, files, lintPaths) {
  const data = JSON.stringify({
    rows,
    files,
    root: ROOT,
    lintPaths,
    generatedAt: new Date().toISOString(),
  }).replaceAll('<', '\\u003c');
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Oxlint rule status</title>
<style>
  :root {
    color-scheme: light dark;
    --bg: #fff; --fg: #1f2328; --muted: #656d76; --border: #d0d7de; --row: #f6f8fa;
    --accent: #0969da;
    --enabled-bg: #dafbe1; --enabled-fg: #1a7f37;
    --passes-bg: #ddf4ff; --passes-fg: #0969da;
    --fails-tests-bg: #fff8c5; --fails-tests-fg: #9a6700;
    --fails-bg: #ffebe9; --fails-fg: #cf222e;
  }
  @media (prefers-color-scheme: dark) {
    :root {
      --bg: #0d1117; --fg: #e6edf3; --muted: #8d96a0; --border: #30363d; --row: #161b22;
      --accent: #4493f8;
      --enabled-bg: #12361f; --enabled-fg: #3fb950;
      --passes-bg: #0c2d4f; --passes-fg: #58a6ff;
      --fails-tests-bg: #3b2e05; --fails-tests-fg: #d29922;
      --fails-bg: #42161a; --fails-fg: #f85149;
    }
  }
  * { box-sizing: border-box; }
  body {
    margin: 0 auto; padding: 24px; max-width: 1200px;
    font: 14px/1.5 -apple-system, BlinkMacSystemFont, "Segoe UI", Helvetica, Arial, sans-serif;
    background: var(--bg); color: var(--fg);
  }
  h1 { font-size: 24px; margin: 0 0 4px; }
  .meta { color: var(--muted); margin: 0 0 16px; }
  .summary { display: flex; gap: 8px; flex-wrap: wrap; margin-bottom: 16px; }
  .legend { color: var(--muted); margin: 0 0 16px; padding-left: 20px; }
  .filters {
    display: flex; flex-wrap: wrap; gap: 12px 20px; align-items: center;
    padding: 12px; margin-bottom: 12px; border: 1px solid var(--border); border-radius: 8px;
  }
  .filters label { display: inline-flex; gap: 6px; align-items: center; }
  select, button {
    font: inherit; color: inherit; background: var(--bg);
    border: 1px solid var(--border); border-radius: 6px; padding: 3px 8px;
  }
  button { cursor: pointer; }
  .shown { color: var(--muted); margin-bottom: 8px; }
  table { width: 100%; border-collapse: collapse; }
  th, td { text-align: left; padding: 6px 10px; border-bottom: 1px solid var(--border); }
  th { position: sticky; top: 0; background: var(--bg); cursor: pointer; user-select: none; white-space: nowrap; }
  th:focus-visible { outline: 2px solid var(--accent); }
  tbody tr:nth-child(even) { background: var(--row); }
  td.center { text-align: center; }
  a { color: var(--accent); text-decoration: none; }
  a:hover { text-decoration: underline; }
  .badge {
    display: inline-block; padding: 1px 8px; border-radius: 999px;
    font-size: 12px; font-weight: 600; white-space: nowrap;
  }
  .badge.enabled { background: var(--enabled-bg); color: var(--enabled-fg); }
  .badge.passes { background: var(--passes-bg); color: var(--passes-fg); }
  .badge.fails-tests { background: var(--fails-tests-bg); color: var(--fails-tests-fg); }
  .badge.fails { background: var(--fails-bg); color: var(--fails-fg); }
  .off-note { color: var(--muted); font-size: 12px; white-space: nowrap; }
  .summary .badge { font-size: 13px; padding: 3px 10px; }
  button.badge { border: none; font-family: inherit; cursor: pointer; }
  button.badge:hover { text-decoration: underline; }
  button.badge:focus-visible { outline: 2px solid var(--accent); outline-offset: 1px; }
  dialog {
    width: min(1000px, calc(100vw - 32px)); max-height: calc(100vh - 64px);
    padding: 0; border: 1px solid var(--border); border-radius: 10px;
    background: var(--bg); color: var(--fg); box-shadow: 0 16px 48px rgba(0, 0, 0, 0.3);
  }
  dialog[open] { display: flex; flex-direction: column; }
  dialog::backdrop { background: rgba(0, 0, 0, 0.45); }
  .dialog-head {
    display: flex; gap: 12px; align-items: flex-start; justify-content: space-between;
    padding: 14px 18px; border-bottom: 1px solid var(--border);
  }
  .dialog-head h2 { font-size: 18px; margin: 0; }
  .dialog-head p { margin: 2px 0 0; color: var(--muted); }
  .dialog-body { overflow: auto; padding: 8px 18px 18px; }
  dialog.small { width: min(520px, calc(100vw - 32px)); }
  .dialog-foot {
    display: flex; gap: 8px; flex-wrap: wrap; justify-content: flex-end;
    padding: 12px 18px; border-top: 1px solid var(--border);
  }
  .dialog-foot .spacer { flex: 1; }
  .plugin-list { display: grid; grid-template-columns: repeat(auto-fill, minmax(200px, 1fr)); gap: 2px 16px; padding-top: 8px; }
  .plugin-list label { display: flex; gap: 8px; align-items: center; padding: 4px 0; cursor: pointer; }
  .plugin-list .count { color: var(--muted); font-size: 12px; margin-left: auto; }
  #scope-button { min-width: 140px; text-align: left; }
  button.primary { background: var(--accent); border-color: var(--accent); color: #fff; }
  .file { margin-top: 14px; }
  .error-section {
    font-size: 15px; margin: 18px 0 0; padding-bottom: 4px;
    border-bottom: 1px solid var(--border);
  }
  .error-section:first-child { margin-top: 8px; }
  .error-section .count { color: var(--muted); font-weight: normal; font-size: 13px; }
  .file h3 {
    font: 600 13px/1.4 ui-monospace, SFMono-Regular, Menlo, monospace;
    margin: 0 0 4px; word-break: break-all;
  }
  .file h3 .count { color: var(--muted); font-weight: normal; }
  .file ul { list-style: none; margin: 0; padding: 0; }
  .file li { padding: 4px 0 4px 10px; border-left: 2px solid var(--border); }
  .file li + li { margin-top: 2px; }
  .loc { font: 12px ui-monospace, SFMono-Regular, Menlo, monospace; margin-right: 8px; }
  .help { color: var(--muted); font-size: 13px; }
</style>
</head>
<body>
<h1>Oxlint rule status</h1>
<p class="meta" id="meta"></p>
<div class="summary" id="summary"></div>
<ul class="legend">
  <li><span class="badge enabled">Enabled</span> This is currently enabled for this project.</li>
  <li><span class="badge passes">Passes</span> This is not enabled, but would produce no errors if we enable it.</li>
  <li><span class="badge fails-tests">Fails in tests</span> This is not enabled and would produce errors if we enable it, but only in <code>.test.</code> files (number of errors shown).</li>
  <li><span class="badge fails">Fails</span> This is not enabled and would produce errors if we enable it, including in files that are not <code>.test.</code> files (number of errors shown).</li>
  <li>Fixable: 🛠️ auto-fix, 💡 suggestion, ⚠️ dangerous, 🚧 fix possible but not implemented. 💭 marks a type-aware rule.</li>
  <li><span class="off-note">off in config</span> marks rules that the oxlint config explicitly turns off.</li>
</ul>
<div class="filters">
  <label>Category <select id="category"><option value="all">All</option></select></label>
  <label>Source/Plugin <button type="button" id="scope-button" aria-haspopup="dialog"></button></label>
  <label>Status
    <select id="status">
      <option value="all">All</option>
      <option value="enabled">Enabled</option>
      <option value="passes">Passes</option>
      <option value="fails-tests">Fails in tests</option>
      <option value="fails">Fails</option>
      <option value="any-fails">Fails or Fails in tests</option>
      <option value="not-enabled">Not enabled (Passes or either Fails)</option>
    </select>
  </label>
  <label><input type="checkbox" id="typeAware" checked> Include type-aware rules</label>
  <label><input type="checkbox" id="explicitlyOff" checked> Include rules turned off in config</label>
  <label><input type="checkbox" id="fixable"> Has fix available</label>
  <button type="button" id="reset">Reset filters</button>
</div>
<div class="shown" id="shown"></div>
<table>
  <thead><tr id="head"></tr></thead>
  <tbody id="body"></tbody>
</table>
<dialog id="plugins" class="small" aria-labelledby="plugins-title">
  <div class="dialog-head">
    <div>
      <h2 id="plugins-title">Source/Plugin</h2>
      <p>Show rules from the checked plugins. With none checked, all plugins are shown.</p>
    </div>
    <button type="button" class="close" aria-label="Close">✕</button>
  </div>
  <div class="dialog-body"><div class="plugin-list" id="plugin-list"></div></div>
  <div class="dialog-foot">
    <button type="button" id="plugins-project">This project's plugins</button>
    <button type="button" id="plugins-clear">Clear</button>
    <span class="spacer"></span>
    <button type="button" class="close primary">Done</button>
  </div>
</dialog>
<dialog id="errors" aria-labelledby="errors-title">
  <div class="dialog-head">
    <div>
      <h2 id="errors-title"></h2>
      <p id="errors-subtitle"></p>
    </div>
    <button type="button" class="close" aria-label="Close">✕</button>
  </div>
  <div class="dialog-body" id="errors-body"></div>
</dialog>
<script>
const DATA = ${data};

const FIX = {
  none: ['', 'No fix available'],
  pending: ['🚧', 'Fix implementation pending'],
  fixable_fix: ['🛠️', 'Has automatic fix'],
  conditional_fix: ['🛠️', 'Has conditional automatic fix'],
  fixable_dangerous_fix: ['⚠️ 🛠️', 'Has dangerous automatic fix'],
  conditional_dangerous_fix: ['⚠️ 🛠️', 'Has conditional dangerous fix'],
  fixable_suggestion: ['💡', 'Has automatic suggestion'],
  conditional_suggestion: ['💡', 'Has conditional suggestion'],
  fixable_dangerous_suggestion: ['⚠️ 💡', 'Has dangerous suggestion'],
  fixable_safe_fix_or_suggestion: ['🛠️ 💡', 'Has fix or suggestion'],
  conditional_safe_fix_or_suggestion: ['🛠️ 💡', 'Has conditional fix or suggestion'],
  fixable_dangerous_fix_or_suggestion: ['⚠️ 🛠️ 💡', 'Has dangerous fix or suggestion'],
  conditional_dangerous_fix_or_suggestion: ['⚠️ 🛠️ 💡', 'Has conditional dangerous fix or suggestion'],
};
const fixInfo = (fix) => FIX[fix] ?? [fix, fix];
const hasFix = (fix) => fix !== 'none' && fix !== 'pending';
const STATUS_LABEL = {enabled: 'Enabled', passes: 'Passes', 'fails-tests': 'Fails in tests', fails: 'Fails'};
const STATUS_ORDER = {enabled: 0, passes: 1, 'fails-tests': 2, fails: 3};
const isFailing = (status) => status === 'fails' || status === 'fails-tests';
const matchesStatus = (rowStatus, filter) =>
  filter === 'all' ||
  (filter === 'not-enabled' ? rowStatus !== 'enabled' : filter === 'any-fails' ? isFailing(rowStatus) : rowStatus === filter);
const displayScope = (scope) => scope.replaceAll('_', '-');
const capitalize = (s) => s.charAt(0).toUpperCase() + s.slice(1);

const compareVersions = (a, b) => {
  if (!a || !b) return a ? -1 : b ? 1 : 0;
  const pa = a.split('.').map(Number);
  const pb = b.split('.').map(Number);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (d) return d;
  }
  return 0;
};

const COLUMNS = [
  {label: 'Rule name', compare: (a, b) => a.name.localeCompare(b.name)},
  {label: 'Source', compare: (a, b) => a.scope.localeCompare(b.scope)},
  {label: 'Category', compare: (a, b) => a.category.localeCompare(b.category)},
  {label: 'Default', compare: (a, b) => Number(b.default) - Number(a.default)},
  {label: 'Fixable?', compare: (a, b) => Number(hasFix(b.fix)) - Number(hasFix(a.fix)) || a.fix.localeCompare(b.fix)},
  {label: 'Version', compare: (a, b) => compareVersions(a.version, b.version)},
  {label: 'Status', compare: (a, b) => STATUS_ORDER[a.status] - STATUS_ORDER[b.status] || a.errors - b.errors},
];

const $ = (id) => document.getElementById(id);
const sort = {column: 0, dir: 1};
const SORT_KEYS = ['name', 'source', 'category', 'default', 'fixable', 'version', 'status'];

// Filters (and sort order) are kept in the URL fragment, e.g.
// #status=fails&scope=typescript,unicorn&fixable=1&sort=-status, so that
// refreshing or sharing the link restores them. Only non-default values are
// written.
const DEFAULTS = {category: 'all', status: 'all', typeAware: true, explicitlyOff: true, fixable: false};
const CHECKBOXES = ['typeAware', 'explicitlyOff', 'fixable'];
const ALL_SCOPES = [...new Set(DATA.rows.map((r) => r.scope))].sort();
// Plugins with at least one rule enabled in this project's config
const PROJECT_SCOPES = ALL_SCOPES.filter((scope) =>
  DATA.rows.some((r) => r.scope === scope && r.status === 'enabled'),
);
// Selected plugins; empty means all plugins are shown
const selectedScopes = new Set();

function writeHash() {
  const params = new URLSearchParams();
  for (const id of ['category', 'status']) {
    if ($(id).value !== DEFAULTS[id]) params.set(id, $(id).value);
  }
  if (selectedScopes.size) {
    params.set('scope', ALL_SCOPES.filter((s) => selectedScopes.has(s)).join(','));
  }
  for (const id of CHECKBOXES) {
    if ($(id).checked !== DEFAULTS[id]) params.set(id, $(id).checked ? '1' : '0');
  }
  if (sort.column !== 0 || sort.dir !== 1) {
    params.set('sort', (sort.dir === 1 ? '' : '-') + SORT_KEYS[sort.column]);
  }
  // Commas don't need escaping in a fragment, and are easier to read as-is
  const hash = params.size ? '#' + String(params).replaceAll('%2C', ',') : '';
  if (hash !== location.hash) {
    history.replaceState(null, '', hash || location.pathname + location.search);
  }
}

function readHash() {
  const params = new URLSearchParams(location.hash.slice(1));
  for (const id of ['category', 'status']) {
    const value = params.get(id);
    const valid = [...$(id).options].some((o) => o.value === value);
    $(id).value = valid ? value : DEFAULTS[id];
  }
  selectedScopes.clear();
  for (const scope of (params.get('scope') ?? '').split(',')) {
    if (ALL_SCOPES.includes(scope)) selectedScopes.add(scope);
  }
  for (const id of CHECKBOXES) {
    const value = params.get(id);
    $(id).checked = value === null ? DEFAULTS[id] : value === '1';
  }
  const sortParam = params.get('sort') ?? '';
  const column = SORT_KEYS.indexOf(sortParam.replace(/^-/, ''));
  Object.assign(sort, column === -1 ? {column: 0, dir: 1} : {column, dir: sortParam.startsWith('-') ? -1 : 1});
}

function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
}

// Populate filter options
for (const category of [...new Set(DATA.rows.map((r) => r.category))].sort()) {
  $('category').append(el('option', {value: category, textContent: capitalize(category)}));
}
$('plugin-list').append(
  ...ALL_SCOPES.map((scope) => {
    const checkbox = el('input', {type: 'checkbox', value: scope});
    checkbox.addEventListener('change', () => {
      if (checkbox.checked) selectedScopes.add(scope);
      else selectedScopes.delete(scope);
      render();
    });
    const count = DATA.rows.filter((r) => r.scope === scope).length;
    return el('label', {}, checkbox, displayScope(scope), el('span', {className: 'count', textContent: count + ' rules'}));
  }),
);

$('meta').textContent =
  'Generated ' + new Date(DATA.generatedAt).toLocaleString() +
  ' by linting ' + DATA.lintPaths.join(' ') + ' with every rule that is not enabled turned on.';
for (const status of ['enabled', 'passes', 'fails-tests', 'fails']) {
  const n = DATA.rows.filter((r) => r.status === status).length;
  $('summary').append(el('span', {className: 'badge ' + status, textContent: STATUS_LABEL[status] + ': ' + n}));
}

function renderHead() {
  $('head').replaceChildren(
    ...COLUMNS.map((col, i) => {
      const th = el('th', {tabIndex: 0, textContent: col.label + ' '});
      if (sort.column === i) th.append(sort.dir === 1 ? '▲' : '▼');
      const activate = () => {
        if (sort.column === i) sort.dir = -sort.dir;
        else Object.assign(sort, {column: i, dir: 1});
        render();
      };
      th.addEventListener('click', activate);
      th.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          activate();
        }
      });
      return th;
    }),
  );
}

function render() {
  const category = $('category').value;
  const status = $('status').value;
  const typeAware = $('typeAware').checked;
  const explicitlyOff = $('explicitlyOff').checked;
  const fixable = $('fixable').checked;

  const rows = DATA.rows
    .filter((r) =>
      (category === 'all' || r.category === category) &&
      (!selectedScopes.size || selectedScopes.has(r.scope)) &&
      matchesStatus(r.status, status) &&
      (typeAware || !r.typeAware) &&
      (explicitlyOff || !r.explicitlyOff) &&
      (!fixable || hasFix(r.fix)),
    )
    .sort((a, b) => sort.dir * COLUMNS[sort.column].compare(a, b) || a.name.localeCompare(b.name));

  writeHash();
  renderScopeFilter();
  renderHead();
  $('shown').textContent = 'Showing ' + rows.length + ' of ' + DATA.rows.length + ' rules';
  $('body').replaceChildren(
    ...rows.map((r) => {
      const [fixIcon, fixTitle] = fixInfo(r.fix);
      const nameCell = el('td', {}, el('a', {href: r.url, textContent: r.name, target: '_blank', rel: 'noopener'}));
      if (r.typeAware) nameCell.append(el('span', {title: 'Type-aware rule', textContent: ' 💭'}));
      const statusText = STATUS_LABEL[r.status] + (isFailing(r.status) ? ' (' + r.errors + ')' : '');
      return el('tr', {},
        nameCell,
        el('td', {textContent: displayScope(r.scope)}),
        el('td', {textContent: r.category}),
        el('td', {className: 'center', title: r.default ? 'Default enabled' : '', textContent: r.default ? '✅' : ''}),
        el('td', {className: 'center', title: fixTitle, textContent: fixIcon}),
        el('td', {textContent: r.version ? 'v' + r.version : ''}),
        el('td', {}, isFailing(r.status)
          ? withClick(el('button', {
              type: 'button',
              className: 'badge ' + r.status,
              textContent: statusText,
              title: 'Show the ' + r.errors + ' error(s) this rule would report',
            }), () => showErrors(r))
          : el('span', {className: 'badge ' + r.status, textContent: statusText}),
          r.explicitlyOff
            ? el('span', {className: 'off-note', title: 'Explicitly turned off in the oxlint config', textContent: ' off in config'})
            : ''),
      );
    }),
  );
}

function renderScopeFilter() {
  const selected = ALL_SCOPES.filter((s) => selectedScopes.has(s)).map(displayScope);
  $('scope-button').textContent =
    (!selected.length ? 'All' : selected.length <= 2 ? selected.join(', ') : selected.length + ' plugins') + ' ▾';
  $('scope-button').title = selected.length ? selected.join(', ') : 'All plugins';
  for (const checkbox of $('plugin-list').querySelectorAll('input')) {
    checkbox.checked = selectedScopes.has(checkbox.value);
  }
}

$('scope-button').addEventListener('click', () => $('plugins').showModal());
$('plugins-clear').addEventListener('click', () => {
  selectedScopes.clear();
  render();
});
$('plugins-project').addEventListener('click', () => {
  selectedScopes.clear();
  for (const scope of PROJECT_SCOPES) selectedScopes.add(scope);
  render();
});

for (const id of ['category', 'status', ...CHECKBOXES]) {
  $(id).addEventListener('change', render);
}
$('reset').addEventListener('click', () => {
  selectedScopes.clear();
  for (const id of ['category', 'status']) $(id).value = DEFAULTS[id];
  for (const id of CHECKBOXES) $(id).checked = DEFAULTS[id];
  render();
});
window.addEventListener('hashchange', () => {
  readHash();
  render();
});

function withClick(node, handler) {
  node.addEventListener('click', handler);
  return node;
}

// Link that opens the file at the error location in VS Code
const editorUrl = (file, line, column) =>
  'vscode://file' + encodeURI(DATA.root + '/' + file) + ':' + line + ':' + column;

function showErrors(rule) {
  $('errors-title').replaceChildren(
    el('a', {href: rule.url, target: '_blank', rel: 'noopener', textContent: displayScope(rule.scope) + '/' + rule.name}),
  );
  const byFile = new Map();
  for (const error of rule.errorList) {
    const list = byFile.get(error[0]) ?? [];
    byFile.set(error[0], list);
    list.push(error);
  }
  $('errors-subtitle').textContent =
    rule.errors + ' error' + (rule.errors === 1 ? '' : 's') + ' in ' +
    byFile.size + ' file' + (byFile.size === 1 ? '' : 's') + ' if this rule were enabled' +
    (rule.testErrors === rule.errors
      ? ', all in test files'
      : rule.testErrors
        ? ' (' + rule.testErrors + ' in test files)'
        : ', none in test files');
  const renderFile = ([fileIndex, errors]) => {
      const file = DATA.files[fileIndex];
      return el('section', {className: 'file'},
        el('h3', {},
          file + ' ',
          el('span', {className: 'count', textContent: '(' + errors.length + ')'}),
        ),
        el('ul', {}, ...errors.map(([, line, column, message, help]) => {
          const item = el('li', {},
            el('a', {className: 'loc', href: editorUrl(file, line, column), title: 'Open in VS Code', textContent: line + ':' + column}),
            message,
          );
          if (help) item.append(el('div', {className: 'help', textContent: help}));
          return item;
        })),
      );
  };
  // Errors in other code come first, then errors in test files
  const isTest = ([fileIndex]) => DATA.files[fileIndex].split('/').pop().includes('.test.');
  const sections = [
    ['Other code', [...byFile].filter((f) => !isTest(f))],
    ['Tests', [...byFile].filter(isTest)],
  ].filter(([, files]) => files.length);
  $('errors-body').replaceChildren(
    ...sections.flatMap(([title, files]) => {
      const count = files.reduce((n, [, errors]) => n + errors.length, 0);
      return [
        el('h2', {className: 'error-section'},
          title + ' ',
          el('span', {className: 'count', textContent: '(' + count + ' error' + (count === 1 ? '' : 's') + ' in ' + files.length + ' file' + (files.length === 1 ? '' : 's') + ')'}),
        ),
        ...files.map(renderFile),
      ];
    }),
  );
  $('errors-body').scrollTop = 0;
  $('errors').showModal();
}

for (const dialog of document.querySelectorAll('dialog')) {
  for (const button of dialog.querySelectorAll('button.close')) {
    button.addEventListener('click', () => dialog.close());
  }
  // Close when clicking the backdrop (outside the dialog's box)
  dialog.addEventListener('click', (e) => {
    if (e.target !== dialog) return;
    const box = dialog.getBoundingClientRect();
    if (e.clientX < box.left || e.clientX > box.right || e.clientY < box.top || e.clientY > box.bottom) {
      dialog.close();
    }
  });
}

readHash();
render();
</script>
</body>
</html>
`;
}

await main();
