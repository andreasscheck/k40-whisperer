// Baut "K40 Web.app" (macOS) aus dist/ + electron/ – Aufruf über `npm run app`.
import { packager } from '@electron/packager';
import { readFileSync } from 'node:fs';

const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url)));
const keep = [/^\/package\.json$/, /^\/dist(\/|$)/, /^\/electron(\/|$)/];
const arch = process.argv[2] ?? process.arch; // arm64 | x64 | universal

const paths = await packager({
  dir: '.',
  out: 'release',
  name: 'K40 Web',
  executableName: 'K40 Web',
  appBundleId: 'de.andreasscheck.k40web',
  appVersion: pkg.version,
  appCopyright: 'GPL-3.0 – basiert auf K40 Whisperer (Scorch)',
  appCategoryType: 'public.app-category.productivity',
  icon: 'build/icon.icns',
  platform: 'darwin',
  arch,
  overwrite: true,
  prune: true,
  asar: true,
  ignore: (p) => p !== '' && !keep.some((r) => r.test(p)),
});
console.log('Fertig:', paths.join(', '));
