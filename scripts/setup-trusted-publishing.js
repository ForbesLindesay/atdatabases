const {readdirSync, statSync, readFileSync} = require('fs');
const {execFileSync} = require('child_process');

// Configures npm "trusted publishing" (OIDC) for every public package in
// this monorepo, so that the `rollingversions.yml` GitHub Actions workflow
// can publish to npm without a long-lived NPM_TOKEN secret.
//
// Requirements (see https://docs.npmjs.com/trusted-publishers):
//  - npm >= 11.15.0, logged in (`npm whoami`) with write access to every
//    package below.
//  - Two-factor authentication enabled on your npm account.
//
// `npm trust github` doesn't accept a non-interactive `--otp` flag (unlike
// `npm publish`/`npm access`), so there's no way to supply a one-time
// password once and have it reused across packages - npm itself prompts
// for a fresh OTP (or a browser approval, depending on your 2FA method)
// on every call that needs one. This script runs each `npm trust` call with
// stdio inherited so that prompt works normally; just answer it each time
// you're asked.
//
// Usage:
//   node scripts/setup-trusted-publishing.js [--dry-run]

const REPOSITORY = 'ForbesLindesay/atdatabases';
const WORKFLOW_FILE = 'rollingversions.yml';

const dryRun = process.argv.includes('--dry-run');

const packagesDir = __dirname + '/../packages';

const packageNames = readdirSync(packagesDir)
  .filter((directory) => statSync(packagesDir + '/' + directory).isDirectory())
  .map((directory) => {
    try {
      return JSON.parse(
        readFileSync(packagesDir + '/' + directory + '/package.json', 'utf8'),
      );
    } catch (ex) {
      if (ex.code === 'ENOENT') return null;
      throw ex;
    }
  })
  .filter((pkg) => pkg && !pkg.private)
  .map((pkg) => pkg.name)
  .sort();

let configured = 0;
let skipped = 0;
let failures = 0;

for (const packageName of packageNames) {
  console.log(`\n${packageName}`);

  const args = [
    'trust',
    'github',
    packageName,
    '--repository',
    REPOSITORY,
    '--file',
    WORKFLOW_FILE,
    '--allow-publish',
    '--yes',
  ];
  if (dryRun) args.push('--dry-run');

  try {
    // stdio inherited: npm may prompt here for an OTP (or a browser-based
    // 2FA approval) - answer it when asked.
    execFileSync('npm', args, {stdio: 'inherit'});
    console.log(`  ✓ configured trusted publishing`);
    configured++;
  } catch {
    console.error(
      `  ✗ failed to configure trusted publishing (see npm output above)`,
    );
    failures++;
  }
}

console.log(
  `\n${configured} configured, ${skipped} already configured, ${failures} failed`,
);
if (failures) process.exitCode = 1;
