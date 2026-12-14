import {parentPort, isMainThread} from 'worker_threads';
import * as fs from 'fs/promises';
import {createHash} from 'crypto';
import {spawn} from 'child_process';
import {build} from 'tsdown';
import * as b from '@babel/core';

async function listFilesRecursively(dir) {
  const result = [];
  async function walk(current) {
    const entries = await fs.readdir(current, {withFileTypes: true});
    for (const entry of entries) {
      const full = `${current}/${entry.name}`;
      if (entry.isDirectory()) {
        await walk(full);
      } else if (entry.isFile()) {
        result.push(full);
      }
    }
  }
  await walk(dir);
  result.sort();
  return result;
}

// Hash everything that can affect the bundle output for a package: its
// package.json (entry points, exports, dependencies, etc.) and every file
// under its src directory. Dependencies are left external by tsdown (see
// `deps: {onlyAllowBundle: []}` below), so a dependency's own source changes
// don't need to invalidate this package's bundle - only its own files do.
async function computeSourceHash(directoryName) {
  const hash = createHash('sha256');
  const packageJsonPath = `packages/${directoryName}/package.json`;
  hash.update(packageJsonPath);
  hash.update(await fs.readFile(packageJsonPath));
  hash.update(await fs.readFile(`scripts/build-package.mjs`));

  const srcDir = `packages/${directoryName}/src`;
  const files = await listFilesRecursively(srcDir).catch((err) => {
    if (err.code === 'ENOENT') return [];
    throw err;
  });
  for (const file of files) {
    hash.update(file);
    hash.update(await fs.readFile(file));
  }
  return hash.digest('hex');
}

// Run the package's own "build" script (e.g. code generation into src) if it
// has one. Output is piped through process.stdout/stderr so that, when running
// in a worker, it is captured and printed along with the rest of the build.
async function runPackageBuildScript(directoryName) {
  const start = performance.now();
  const pkg = JSON.parse(
    await fs.readFile(`packages/${directoryName}/package.json`, `utf8`),
  );
  if (!pkg.scripts?.build) return;
  console.log(`== Running build script for ${directoryName} ==`);
  const code = await new Promise((resolve, reject) => {
    const child = spawn(process.execPath, ['--run', 'build'], {
      cwd: `packages/${directoryName}`,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    child.stdout.on('data', (chunk) => process.stdout.write(chunk));
    child.stderr.on('data', (chunk) => process.stderr.write(chunk));
    child.on('error', reject);
    child.on('close', resolve);
  });
  if (code !== 0) {
    throw new Error(
      `Build script for ${directoryName} failed with exit code ${code}`,
    );
  }
  console.log(
    `build script ran in ${Math.round(performance.now() - start).toLocaleString()}ms`,
  );
}

export async function buildPackage(directoryName) {
  const buildPackageStart = performance.now();
  await runPackageBuildScript(directoryName);
  const hashFile = `packages/${directoryName}/lib/.last-bundle-hash`;
  const sourceHash = await computeSourceHash(directoryName);
  const previousHash = await fs.readFile(hashFile, 'utf8').catch(() => null);
  if (previousHash === sourceHash) {
    console.log(`== Skipping ${directoryName} (unchanged) ==`);
    return;
  }

  console.log(`== Building ${directoryName} ==`);
  const entry = [`src/index.ts`];
  let exportsConfig = true;
  if (directoryName === `sql`) {
    entry.push(`src/web.ts`);
  }
  if (directoryName === 'pg-test' || directoryName === 'mysql-test') {
    entry.push(
      'src/jest/globalSetup.ts',
      'src/jest/globalTeardown.ts',
      `src/vitest.ts`,
    );
  }
  const bin = JSON.parse(
    await fs.readFile(`packages/${directoryName}/package.json`, `utf8`),
  ).bin;
  if (bin) {
    exportsConfig = {
      bin: Object.fromEntries(
        Object.entries(bin).map(([name, outputPath]) => {
          const srcPath = outputPath
            .replace(/lib/g, `src`)
            .replace(/\.js/g, `.ts`);
          entry.push(srcPath);
          return [name, srcPath];
        }),
      ),
    };
  }
  await build({
    cwd: `packages/${directoryName}`,
    outDir: `lib`,
    outputOptions: {
      format: 'esm',
      externalLiveBindings: false, // assume that there are no circular dependencies between us and external packages.
      polyfillRequire: false, // TODO: ensure we don't use require
      // hoistTransitiveImports - not yet supported
      minifyInternalExports: false,
      cleanDir: true,
      // keepNames: true,
    },
    fixedExtension: false,

    // Bundler settings
    entry,
    exports: exportsConfig, // Update "exports" in package.json and optionally generate "bin"

    // Validation of outputs
    failOnWarn: true,
    attw: {profile: 'esm-only'},
    publint: {strict: true},
    deps: {onlyAllowBundle: []},
    dts: {},
  });

  async function fixup(path) {
    if ((await fs.stat(path)).isDirectory()) {
      for (const entry of await fs.readdir(path)) {
        await fixup(`${path}/${entry}`);
      }
    }
    if (path.endsWith('js') || path.endsWith('ts')) {
      const content = await fs.readFile(path, 'utf-8');
      const aliasesToRemove = new Map();
      const filename = path;
      const result = b.transformSync(content, {
        babelrc: false,
        filename,
        parserOpts: {
          sourceFilename: path,
          sourceType: 'module',
          plugins: ['typescript'],
        },
        plugins: [
          {
            visitor: {
              Program(path) {
                for (const node of path.node.body) {
                  const unaliasedSpecifiers = new Map();
                  const aliasedSpecifiers = new Map();
                  if (node.type === 'ImportDeclaration') {
                    for (const specifier of node.specifiers) {
                      if (specifier.type === 'ImportDefaultSpecifier') {
                        unaliasedSpecifiers.set('default', specifier.local);
                      }
                      if (specifier.type === 'ImportSpecifier') {
                        if (specifier.imported.name === specifier.local.name) {
                          unaliasedSpecifiers.set(
                            specifier.imported.name,
                            specifier.local,
                          );
                        } else {
                          aliasedSpecifiers.set(
                            specifier.local,
                            specifier.imported.name,
                          );
                        }
                      }
                    }
                  }
                  for (const [localName, importedName] of aliasedSpecifiers) {
                    const unaliasedLocalName =
                      unaliasedSpecifiers.get(importedName);
                    if (unaliasedLocalName) {
                      aliasesToRemove.set(localName.name, {
                        originalIdentifier: unaliasedLocalName,
                        aliasIdentifier: localName,
                      });
                    }
                  }
                }
              },
              ImportSpecifier(path) {
                if (aliasesToRemove.has(path.node.local.name)) {
                  path.remove();
                }
              },
              Identifier(path) {
                if (path.parent.type === 'ImportSpecifier') return;
                const alias = aliasesToRemove.get(path.node.name);
                if (alias) {
                  const id = path.scope.getBindingIdentifier(path.node.name);
                  if (id && id !== alias.aliasIdentifier) {
                    throw new Error(
                      `Unexpectedly found a different binding for ${path.node.name} in ${filename}`,
                    );
                  }
                  if (
                    path.scope.getBindingIdentifier(
                      alias.originalIdentifier.name,
                    ) !== alias.originalIdentifier
                  ) {
                    throw new Error(
                      `Unexpectedly found a different binding for ${alias.originalIdentifier.name} in ${filename}`,
                    );
                  }
                  path.replaceWith(alias.originalIdentifier);
                } else if (
                  /\$\d+^/.test(path.node.name) &&
                  !(
                    directoryName === 'sql' &&
                    [`sql$1`, `SQL$1`].includes(path.node.name)
                  )
                ) {
                  throw new Error(
                    `Unexpectedly found a reference to ${path.node.name} in ${filename}`,
                  );
                } else if (
                  path.node.name === 'require' ||
                  path.node.name === '__dirname' ||
                  path.node.name === '__filename'
                ) {
                  throw new Error(
                    `Unexpectedly found a reference to ${path.node.name} in ${filename}`,
                  );
                }
              },
            },
          },
        ],
      });
      await fs.writeFile(path, result.code);
    }
  }
  await fixup(`packages/${directoryName}/lib`);
  await fs.writeFile(hashFile, sourceHash);
  console.log(
    `Package built in ${Math.round(performance.now() - buildPackageStart).toLocaleString()}ms`,
  );
  console.log();
}

function patchStreamWrite(stream, output, type) {
  const original = stream.write.bind(stream);
  stream.write = (chunk, encoding, callback) => {
    output.push([type, chunk]);
    const cb = typeof encoding === 'function' ? encoding : callback;
    if (typeof cb === 'function') cb();
    return true;
  };
  return original;
}

if (isMainThread) {
  buildPackage(process.argv[2]);
} else {
  parentPort.on('message', async (directoryName) => {
    const output = [];
    const originalStdoutWrite = patchStreamWrite(
      process.stdout,
      output,
      'stdout',
    );
    const originalStderrWrite = patchStreamWrite(
      process.stderr,
      output,
      'stderr',
    );

    let code = 0;
    try {
      await buildPackage(directoryName);
    } catch (err) {
      output.push(['stderr', `${err?.stack ?? err}\n`]);
      code = 1;
    } finally {
      process.stdout.write = originalStdoutWrite;
      process.stderr.write = originalStderrWrite;
    }

    parentPort.postMessage({directoryName, code, output});
  });
}
