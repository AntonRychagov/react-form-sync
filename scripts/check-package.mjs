import { strict as assert } from 'node:assert';
import { execFileSync } from 'node:child_process';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { join } from 'node:path';

const require = createRequire(import.meta.url);
const node = process.execPath;
const npm = (...args) => execFileSync(node, [process.env.npm_execpath, ...args], { encoding: 'utf8' });
// The fixture inherits only the host's peer (React) and TypeScript tooling.
const dir = await mkdtemp(join(process.cwd(), '.pack-test-'));
try {
  const [pkg] = JSON.parse(npm('pack', '--json', '--ignore-scripts', '--pack-destination', dir));
  const names = new Set(pkg.files.map(file => file.path));
  for (const name of names) {
    assert.match(name, /^(?:dist\/(?:index|core)\.(?:[c]?js|d\.[c]?ts)|package\.json|LICENSE|README(?:\.ru)?\.md|CHANGELOG\.md)$/);
  }
  for (const required of ['LICENSE', 'README.md', 'README.ru.md', 'CHANGELOG.md']) assert.ok(names.has(required));
  for (const name of ['core', 'index']) {
    for (const ext of ['js', 'cjs', 'd.ts', 'd.cts']) assert.ok(names.has('dist/' + name + '.' + ext));
  }

  await writeFile(join(dir, 'package.json'), '{"name":"consumer","private":true}');
  npm('install', '--offline', '--prefix', dir, '--ignore-scripts', '--no-fund', '--no-audit',
    '--legacy-peer-deps', '--no-package-lock', join(dir, pkg.filename));
  for (const esm of [true, false]) {
    const src = esm
      ? "import * as api from 'react-form-sync'; import * as core from 'react-form-sync/core';"
      : "const api = require('react-form-sync'), core = require('react-form-sync/core');";
    execFileSync(node, ['--input-type=' + (esm ? 'module' : 'commonjs'), '-e', src + `
      if (api.createFormSync !== core.createFormSync || !api.useSyncedField || !api.useFormSync) throw Error('exports');
      const s = api.createFormSync({ initialValues: { a: 2 }, onSubmit: ({a}) => a * 2 });
      s.submit().then(x => { if (x.result !== 4) throw Error('submit'); else console.log('consumer OK'); });
    `], { cwd: dir, stdio: 'inherit' });
    await writeFile(join(dir, esm ? 'app.mts' : 'app.cts'), `
      import { createFormSync, useFormSync } from 'react-form-sync';
      import type { FormSyncStore } from 'react-form-sync/core';
      const store: FormSyncStore<{ count: number }, number> = createFormSync({
        initialValues: { count: 1 }, onSubmit: ({count}) => count,
      });
      const value: number = useFormSync(store).values.count;
      // @ts-expect-error a string must not be accepted as count
      store.setValue('count', '2');
    `);
  }
  execFileSync(node, [require.resolve('typescript/bin/tsc'), '--strict', '--module', 'NodeNext',
    '--target', 'ES2020', '--noEmit', 'app.mts', 'app.cts'], { cwd: dir, stdio: 'inherit' });
  console.log(pkg.filename, pkg.size + ' bytes. Checked contents, ESM, CJS and both type entry points.');
} finally {
  await rm(dir, { recursive: true, force: true });
}
