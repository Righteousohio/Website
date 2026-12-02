import { existsSync } from 'node:fs';
import { resolve } from 'node:path';

function originalAsset(name: 'righteous-society' | 'compass') {
  for (const format of ['svg', 'png']) {
    const filename = `${name}.${format}`;
    if (existsSync(resolve('public', 'brand', filename))) return `/brand/${filename}`;
  }
  return undefined;
}

export const organizationLogo = originalAsset('righteous-society');
export const guideCompass = originalAsset('compass');
