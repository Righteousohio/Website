import { copyFile, mkdir } from 'node:fs/promises';

const here = file => new URL(file, import.meta.url);
await mkdir(here('dist/brand/'), { recursive: true });
const files = new Map([
  ...['index.html', 'admin.css', 'app.mjs', 'model.mjs', 'usage.mjs'].map(file => [file, file]),
  ['brand/lockup.svg', '../public/brand/rs-horizontal-dark.svg'],
  ['brand/favicon.svg', '../public/brand/rs-favicon.svg'],
  ['brand/colors.css', '../src/styles/brand-colors.css'],
  ['brand/montserrat.woff2', '../node_modules/@fontsource-variable/montserrat/files/montserrat-latin-wght-normal.woff2'],
]);
for (const [target, source] of files) await copyFile(here(source), here('dist/' + target));
