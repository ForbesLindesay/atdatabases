const {readdirSync, statSync, readFileSync} = require('fs');

// Packages to find dependents of. Edit this list as needed.
const TARGET_PACKAGES = ['bigquery', 'pg-cluster', 'shared'].map(
  (n) => `@databases/${n}`,
);

const packagesDir = __dirname + '/../packages';

// Map from package name -> set of names it directly depends on (dependencies only)
const dependsOn = new Map();

readdirSync(packagesDir).forEach((directory) => {
  if (!statSync(packagesDir + '/' + directory).isDirectory()) {
    return;
  }
  let pkg;
  try {
    pkg = JSON.parse(
      readFileSync(packagesDir + '/' + directory + '/package.json', 'utf8'),
    );
  } catch (ex) {
    if (ex.code === 'ENOENT') return;
    throw ex;
  }
  dependsOn.set(pkg.name, new Set(Object.keys(pkg.dependencies || {})));
});

// Map from package name -> set of packages that directly depend on it
const dependedOnBy = new Map();
for (const [name, deps] of dependsOn) {
  for (const dep of deps) {
    if (!dependedOnBy.has(dep)) {
      dependedOnBy.set(dep, new Set());
    }
    dependedOnBy.get(dep).add(name);
  }
}

const dependents = new Set();
const queue = [...TARGET_PACKAGES];
while (queue.length) {
  const pkg = queue.shift();
  for (const dependent of dependedOnBy.get(pkg) || []) {
    if (!dependents.has(dependent)) {
      dependents.add(dependent);
      queue.push(dependent);
    }
  }
}

console.log([...dependents].sort().join('\n'));
