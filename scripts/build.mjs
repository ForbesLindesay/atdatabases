import * as fs from 'fs/promises';
import {spawn} from 'child_process';
import {Worker} from 'worker_threads';
import throttle from 'throat';

const start = performance.now();

const CONCURRENCY = 4;

// A small pool of long-lived worker threads that each build packages
// in-process (via build-package-lib.mjs), instead of spawning a brand new
// `node` process for every package. This avoids repeatedly paying for
// Node startup and re-requiring tsdown/babel on every single build.
class BundleWorkerPool {
  constructor(size) {
    this.workers = Array.from(
      {length: size},
      () => new Worker(new URL('./build-package.mjs', import.meta.url)),
    );
    this.idle = [...this.workers];
    this.queue = [];
  }

  run(directoryName) {
    return new Promise((resolve, reject) => {
      this.queue.push({directoryName, resolve, reject});
      this._dispatch();
    });
  }

  _dispatch() {
    while (this.idle.length && this.queue.length) {
      const worker = this.idle.pop();
      const job = this.queue.shift();
      const cleanup = () => {
        worker.off('message', onMessage);
        worker.off('error', onError);
      };
      const onMessage = (result) => {
        cleanup();
        this.idle.push(worker);
        job.resolve(result);
        this._dispatch();
      };
      const onError = (err) => {
        cleanup();
        this.idle.push(worker);
        job.reject(err);
        this._dispatch();
      };
      worker.on('message', onMessage);
      worker.on('error', onError);
      worker.postMessage(job.directoryName);
    }
  }

  async terminate() {
    await Promise.all(this.workers.map((worker) => worker.terminate()));
  }
}

const bundlePool = new BundleWorkerPool(CONCURRENCY);

let totalBundleTime = 0;
const buildPackage = throttle(CONCURRENCY, async (name) => {
  const startBundle = performance.now();
  const {code: bundleCode, output: bundleOutput} = await bundlePool.run(name);
  totalBundleTime += performance.now() - startBundle;

  for (const [type, data] of bundleOutput) {
    process[type].write(data);
  }
  if (bundleCode !== 0) {
    console.error(`🚨 Failed to build ${name}`);
    process.exit(1);
  }
});

const packages = new Map();
for (const directory of await fs.readdir('packages')) {
  if (directory === 'website') {
    continue;
  }
  if (!(await fs.stat('packages/' + directory)).isDirectory()) {
    continue;
  }
  const pkg = JSON.parse(
    await fs.readFile('packages/' + directory + '/package.json', 'utf8'),
  );
  packages.set(pkg.name, {
    directory,
    dependencies: [
      ...Object.keys(pkg.dependencies || {}),
      ...Object.keys(pkg.devDependencies || {}),
      ...Object.keys(pkg.peerDependencies || {}),
    ],
  });
}

const builtPackages = new Map();
async function build({directory, dependencies}, path = []) {
  if (path.includes(directory)) {
    throw new Error(
      `Circular dependency detected: ${[...path, directory].join(' -> ')}`,
    );
  }
  const deduped = builtPackages.get(directory);
  if (deduped) {
    return await deduped;
  }
  const result = Promise.resolve().then(async () => {
    await Promise.all(
      dependencies.map(async (name) => {
        const dep = packages.get(name);
        if (dep) {
          await build(dep, [...path, directory]);
        }
      }),
    );
    await buildPackage(directory);
  });
  builtPackages.set(directory, result);
  return await result;
}

const bundleStart = performance.now();
await Promise.all([...packages.values()].map((pkg) => build(pkg)));
await bundlePool.terminate();

console.log();
console.log(
  `Bundle CPU time: ${Math.round(totalBundleTime).toLocaleString()}ms`,
);
console.log(
  `Bundle wall time: ${Math.round(performance.now() - bundleStart).toLocaleString()}ms`,
);
console.log();

console.log(`== Type Check Starting ==`);
const startTypeCheck = performance.now();
const typecheckCode = await new Promise((resolve, reject) => {
  const child = spawn('tsc', ['--build', 'scripts/tsconfig.json', '--noEmit'], {
    stdio: 'inherit',
  });
  child.on('exit', resolve);
  child.on('error', reject);
});
console.log(
  `TypeCheck time: ${Math.round(performance.now() - startTypeCheck).toLocaleString()}ms`,
);
console.log();
console.log(
  `Total time: ${Math.round(performance.now() - start).toLocaleString()}ms`,
);
console.log();
if (typecheckCode !== 0) {
  console.error(`Type checking failed`);
  process.exit(1);
}
