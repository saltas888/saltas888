import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'yaml';
import { renderCss, renderIcon, renderPage, siteUrl } from './render.js';
import { validate } from './validate.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const FONT_PACKAGE = join(ROOT, 'node_modules/@fontsource-variable/commissioner');
const FONT_FILES = {
  'files/commissioner-greek-wght-normal.woff2': 'commissioner-greek.woff2',
  'files/commissioner-latin-wght-normal.woff2': 'commissioner-latin.woff2',
  LICENSE: 'commissioner-license.txt',
};

/** Writes one self-contained site per company to <outDir>/<slug>/. */
export async function build({
  dataFile = join(ROOT, 'data/companies.yaml'),
  outDir = join(ROOT, 'dist'),
} = {}) {
  let data;
  try {
    data = parse(await readFile(dataFile, 'utf8'));
  } catch (cause) {
    return { errors: [`Το αρχείο ${dataFile} δεν διαβάζεται: ${cause.message}`], warnings: [], sites: [] };
  }

  const { errors, warnings } = validate(data);
  if (errors.length) return { errors, warnings, sites: [] };

  const css = await readFile(join(ROOT, 'src/style.css'), 'utf8');
  await rm(outDir, { recursive: true, force: true });

  for (const company of data.companies) {
    const assets = join(outDir, company.slug, 'assets');
    await mkdir(assets, { recursive: true });
    await writeFile(join(outDir, company.slug, 'index.html'), renderPage(company, data.domain));
    await writeFile(join(assets, 'style.css'), renderCss(css, company));
    await writeFile(join(assets, 'icon.svg'), renderIcon(company));
    for (const [from, to] of Object.entries(FONT_FILES)) {
      await cp(join(FONT_PACKAGE, from), join(assets, to));
    }
  }

  return { errors, warnings, sites: data.companies.map((c) => siteUrl(c, data.domain)) };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { errors, warnings, sites } = await build();
  for (const warning of warnings) console.warn(`Προειδοποίηση  ${warning}`);
  for (const error of errors) console.error(`Σφάλμα  ${error}`);
  if (errors.length) {
    console.error(`\nΤο build σταμάτησε: ${errors.length} σφάλματα στα στοιχεία.`);
    process.exitCode = 1;
  } else {
    console.log(`Έτοιμες ${sites.length} σελίδες:\n${sites.map((s) => `  ${s}`).join('\n')}`);
  }
}
