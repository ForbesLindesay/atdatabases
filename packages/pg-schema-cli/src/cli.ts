#! /usr/bin/env node

import run from '.';

try {
  const status = await run(process.cwd(), process.argv.slice(2));
  process.exit(status);
} catch (ex: any) {
  console.error(ex?.stack || ex?.message || ex);
  process.exit(1);
}
