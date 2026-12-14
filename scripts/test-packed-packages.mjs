// Smoke test, run after `node --run build`: packs every package as it would be
// published to npm, installs the tarballs into a fresh project, then imports
// every entrypoint in plain Node.js. This catches problems that vitest hides,
// such as named imports from CommonJS modules that Node.js can't statically
// analyze, or files missing from the published package.
import * as fs from 'fs/promises';
import {spawn} from 'child_process';
import {resolve} from 'path';

const start = performance.now();

const TEST_DIR = resolve('packed-packages-test');
const TARBALLS_DIR = `${TEST_DIR}/tarballs`;
const PROJECT_DIR = `${TEST_DIR}/project`;

// Packages that are not published, or can't be loaded in Node.js.
const EXCLUDED_PACKAGES = new Map([
  ['@databases/website', 'not a published package'],
  [
    '@databases/expo',
    'React Native only (expo-sqlite does not load in Node.js)',
  ],
]);

// Export subpaths that can't be imported without side effects.
const EXCLUDED_SUBPATHS = new Map([
  ['./package.json', 'not a module'],
  ['./cli', 'runs the CLI when imported'],
]);

function run(command, args, options) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {stdio: 'inherit', ...options});
    child.on('error', reject);
    child.on('exit', (code) => {
      if (code === 0) resolve();
      else
        reject(new Error(`${command} ${args.join(' ')} exited with ${code}`));
    });
  });
}

const packages = [];
for (const directory of (await fs.readdir('packages')).sort()) {
  const pkg = JSON.parse(
    await fs
      .readFile(`packages/${directory}/package.json`, 'utf8')
      .catch(() => 'null'),
  );
  if (!pkg) continue;
  if (pkg.private || EXCLUDED_PACKAGES.has(pkg.name)) continue;
  packages.push({directory, pkg});
}

console.log(`== Testing packed packages ==`);
await fs.rm(TEST_DIR, {recursive: true, force: true});
await fs.mkdir(TARBALLS_DIR, {recursive: true});
await fs.mkdir(PROJECT_DIR, {recursive: true});

await run(
  'npm',
  [
    'pack',
    '--silent',
    '--pack-destination',
    TARBALLS_DIR,
    ...packages.map(({directory}) => `./packages/${directory}`),
  ],
  {stdio: ['ignore', 'ignore', 'inherit']},
);

const tarballs = new Map();
for (const file of await fs.readdir(TARBALLS_DIR)) {
  // e.g. databases-pg-schema-cli-0.0.0.tgz
  tarballs.set(file.replace(/-\d+\.\d+\.\d+.*\.tgz$/, ''), file);
}
const dependencies = {};
for (const {pkg} of packages) {
  const tarball = tarballs.get(pkg.name.replace(/^@/, '').replace('/', '-'));
  if (!tarball) throw new Error(`Could not find tarball for ${pkg.name}`);
  dependencies[pkg.name] = `file:../tarballs/${tarball}`;
}
await fs.writeFile(
  `${PROJECT_DIR}/package.json`,
  JSON.stringify(
    {name: 'packed-packages-test', private: true, type: 'module', dependencies},
    null,
    2,
  ) + '\n',
);

const imports = [];
for (const {pkg} of packages) {
  for (const subpath of Object.keys(pkg.exports ?? {'.': null})) {
    if (EXCLUDED_SUBPATHS.has(subpath)) continue;
    imports.push(subpath === '.' ? pkg.name : `${pkg.name}${subpath.slice(1)}`);
  }
}
await fs.writeFile(
  `${PROJECT_DIR}/index.mjs`,
  [
    ...imports.map((specifier) => `import ${JSON.stringify(specifier)};`),
    `console.log(${JSON.stringify(`Imported ${imports.length} entrypoints`)});`,
    ``,
  ].join('\n'),
);
// The packages are ESM only, but Node.js can `require` ESM modules that don't
// use top-level await, so CommonJS consumers should be able to load them too.
await fs.writeFile(
  `${PROJECT_DIR}/index.cjs`,
  [
    ...imports.map((specifier) => `require(${JSON.stringify(specifier)});`),
    `console.log(${JSON.stringify(`Required ${imports.length} entrypoints`)});`,
    ``,
  ].join('\n'),
);

await run(
  'npm',
  [
    'install',
    '--no-audit',
    '--no-fund',
    '--no-package-lock',
    '--loglevel=error',
  ],
  {cwd: PROJECT_DIR},
);

let failed = false;
for (const [file, method] of [
  ['index.mjs', 'import'],
  ['index.cjs', 'require'],
]) {
  try {
    await run('node', [file], {cwd: PROJECT_DIR});
  } catch (ex) {
    console.error(
      `🚨 Loading the packed packages via ${method} in Node.js failed (see ${PROJECT_DIR}/${file})`,
    );
    failed = true;
  }
}
if (failed) {
  process.exit(1);
}

console.log(
  `Packed packages tested in ${Math.round(performance.now() - start).toLocaleString()}ms`,
);
