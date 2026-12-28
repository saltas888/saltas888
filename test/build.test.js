import assert from 'node:assert/strict';
import { access, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { build } from '../src/build.js';

let dir;
before(async () => { dir = await mkdtemp(join(tmpdir(), 'sites-')); });
after(() => rm(dir, { recursive: true, force: true }));

test('the committed data builds one self-contained folder per company', async () => {
  const outDir = join(dir, 'dist');
  const { errors, sites } = await build({ outDir });
  assert.deepEqual(errors, []);

  const slugs = await readdir(outDir);
  assert.equal(slugs.length, sites.length);
  for (const slug of slugs) {
    const site = join(outDir, slug);
    const html = await readFile(join(site, 'index.html'), 'utf8');
    const css = await readFile(join(site, 'assets/style.css'), 'utf8');
    assert.ok(!css.includes('__BRAND__'));
    const files = [
      ...[...html.matchAll(/href="(assets\/[^"]+)"/g)].map((m) => m[1]),
      ...[...css.matchAll(/url\(([^)]+)\)/g)].map((m) => `assets/${m[1]}`),
    ];
    assert.ok(files.length >= 4);
    for (const f of files) await access(join(site, f));
  }
});

test('invalid data keeps the previous output untouched', async () => {
  const outDir = join(dir, 'keep');
  await build({ outDir });
  const dataFile = join(dir, 'bad.yaml');
  await writeFile(dataFile, 'domain: x.gr\ncompanies:\n  - slug: a\n');
  assert.ok((await build({ dataFile, outDir })).errors.length > 0);
  assert.ok((await readdir(outDir)).length > 0);
});

test('unreadable YAML is reported, not thrown', async () => {
  const dataFile = join(dir, 'broken.yaml');
  await writeFile(dataFile, 'companies: [');
  assert.equal((await build({ dataFile, outDir: join(dir, 'x') })).errors.length, 1);
});
