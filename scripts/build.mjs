import { build } from 'esbuild';
import { execFileSync } from 'node:child_process';
import { readFile, rm, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
await rm('dist', { recursive: true, force: true });
execFileSync(process.execPath, [require.resolve('typescript/bin/tsc'), '-p', 'tsconfig.build.json'], {
  stdio: 'inherit',
});

for (const name of ['core', 'index']) {
  const dts = await readFile('dist/' + name + '.d.ts', 'utf8');
  await writeFile('dist/' + name + '.d.cts', dts.replaceAll('./core.js', './core.cjs'));
  for (const format of ['esm', 'cjs']) {
    const ext = format === 'esm' ? 'js' : 'cjs';
    // Keep React external and share one core module across both entry points.
    const { outputFiles } = await build({
      entryPoints: ['src/' + name + '.ts'], format, bundle: false,
      platform: 'neutral', target: 'es2020', write: false, legalComments: 'none',
    });
    let text = outputFiles[0].text;
    if (format === 'cjs') text = text.replaceAll('./core.js', './core.cjs');
    await writeFile('dist/' + name + '.' + ext, text);
  }
}
