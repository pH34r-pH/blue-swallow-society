// Supply a node_modules directory with these exact Fontsource packages.
// No network or install step occurs during an application build.
import { copyFile, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = process.argv[2];
if (!root) throw new Error('Expected a Fontsource node_modules directory.');
const out = fileURLToPath(new URL('../app/fonts/', import.meta.url));
for (const [name, version, license, fonts] of [
  ['@fontsource-variable/brygada-1918', '6.0.0', 'Brygada', ['brygada-1918-latin-wght-normal', 'brygada-1918-latin-wght-italic']],
  ['@fontsource-variable/inter', '5.3.2', 'Inter', ['inter-latin-wght-normal']],
  ['@fontsource/ibm-plex-mono', '5.3.2', 'IBM-Plex-Mono', ['ibm-plex-mono-latin-500-normal']],
]) {
  const source = join(root, name);
  const pack = JSON.parse(await readFile(join(source, 'package.json'), 'utf8'));
  if (pack.name !== name || pack.version !== version) throw new Error('Unexpected package for ' + name);
  const notice = await readFile(join(source, 'LICENSE'), 'utf8');
  await writeFile(join(out, license + '-OFL.txt'), notice.replace(/[ \t]+$/gm, ''));
  for (const font of fonts) {
    await copyFile(join(source, 'files', font + '.woff2'), join(out, font + '.woff2'));
  }
}
