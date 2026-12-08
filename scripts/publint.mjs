import {readdirSync, statSync, existsSync, readFileSync} from 'fs';

import {publint} from 'publint';
import {formatMessage} from 'publint/utils';

const PACKAGES_DIR = 'packages';

const directories = readdirSync(PACKAGES_DIR)
  .filter((directory) => {
    try {
      const pkgJsonPath = `${PACKAGES_DIR}/${directory}/package.json`;
      return !JSON.parse(readFileSync(pkgJsonPath, 'utf8')).private;
    } catch (ex) {
      if (ex.code === `ENOENT` || ex.code === `ENOTDIR`) return false;
      throw ex;
    }
  })
  .sort();

let hasErrors = false;

const results = await Promise.all(
  directories.map((directory) => {
    const pkgDir = `${PACKAGES_DIR}/${directory}`;
    // yarn 1 (used by this repo) is not supported by publint's "auto" pack
    // detection, so we pack with npm instead.
    return publint({pkgDir, pack: 'npm'});
  }),
);

let errorCount = 0;
let packagesWithErrorsCount = 0;
for (const {messages, pkg} of results) {
  const relevantMessages = messages.filter(
    (m) => m.code !== `CJS_WITH_ESMODULE_DEFAULT_EXPORT`,
  );
  if (relevantMessages.length === 0) continue;

  packagesWithErrorsCount++;
  console.log(`\n${pkg.name}`);
  for (const message of relevantMessages) {
    errorCount++;
    console.log(`[${message.code}] ${formatMessage(message, pkg)}`);
  }
}

if (packagesWithErrorsCount) {
  console.error(
    `\npublint found ${errorCount.toLocaleString()} errors in ${packagesWithErrorsCount.toLocaleString()} packages.`,
  );
  process.exitCode = 1;
}
