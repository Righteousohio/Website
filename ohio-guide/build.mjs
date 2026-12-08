import { copyFile, mkdir } from 'node:fs/promises';
const at = file => new URL(file, import.meta.url);
await mkdir(at('dist/brand/'),{recursive:true});
await mkdir(at('dist/fixtures/'),{recursive:true});
const files = [
  ...['index.html','guide.css','catalog.mjs','county-candidates.mjs','form-catalog.mjs','resource-audit.mjs','fixture-reports.mjs','providers.mjs','trial-models.mjs','fixtures.mjs','app.mjs','fixtures/affidavit-3-fictional.pdf','fixtures/affidavit-3-fictional.png'].map(file=>[file,file]),
  ['brand/logo.svg','../public/brand/rs-horizontal-dark.svg'],
  ['brand/icon.svg','../public/brand/the-guide-icon.svg'],
  ['brand/compass.svg','../public/brand/rs-compass-gold.svg'],
  ['brand/colors.css','../src/styles/brand-colors.css'],
  ['brand/montserrat.woff2','../node_modules/@fontsource-variable/montserrat/files/montserrat-latin-wght-normal.woff2'],
];
for (const [target,source] of files) await copyFile(at(source),at('dist/'+target));
