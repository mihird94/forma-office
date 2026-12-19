// Package the Photo entry point and its Vite dependencies without installing any app.
import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

process.chdir(fileURLToPath(new URL('..', import.meta.url)));
const build = 'macos/build';
mkdirSync(build, { recursive: true });
const stage = mkdtempSync(join(build, '.photo-'));
const contents = join(stage, 'Forma Photo.app/Contents');
const web = join(contents, 'Resources/web');
const run = (cmd, args) => execFileSync(cmd, args, { stdio: 'inherit' });
try {
  if (!process.argv.includes('--use-dist')) run('npm', ['run', 'build']);
  mkdirSync(join(contents, 'MacOS'), { recursive: true });
  cpSync('dist/photo', join(web, 'photo'), { recursive: true, filter: src => !src.endsWith('.map') });
  const manifest = JSON.parse(readFileSync('dist/.vite/manifest.json', 'utf8'));
  const seen = new Set();
  function copyChunk(key) {
    if (seen.has(key)) return;
    seen.add(key);
    const chunk = manifest[key];
    for (const asset of [chunk.file, ...chunk.css ?? [], ...chunk.assets ?? []]) {
      mkdirSync(dirname(join(web, asset)), { recursive: true });
      cpSync(join('dist', asset), join(web, asset));
    }
    for (const dep of [...chunk.imports ?? [], ...chunk.dynamicImports ?? []]) copyChunk(dep);
  }
  copyChunk('photo/index.html');
  run('swiftc', ['-O', '-parse-as-library', '-target', 'arm64-apple-macos13.0',
    '-module-cache-path', join(build, 'module-cache'), 'macos/FormaPhoto.swift',
    'macos/FormaPhotoWindow.swift', 'macos/FormaRevision.swift', 'macos/FormaPhotoNative.swift', 'macos/FormaWebAssetSnapshot.swift',
    '-o', join(contents, 'MacOS/FormaPhoto')]);
  const icons = join(stage, 'Photo.iconset');
  run('swift', ['-module-cache-path', join(build, 'module-cache'), 'macos/GenerateIcons.swift', 'photo', icons]);
  run('iconutil', ['-c', 'icns', icons, '-o', join(contents, 'Resources/AppIcon.icns')]);
  cpSync('macos/FormaPhoto-Info.plist', join(contents, 'Info.plist'));
  const app = dirname(contents);
  run('codesign', ['--force', '--sign', '-', app]);
  run('codesign', ['--verify', '--deep', '--strict', app]);
  const target = join(build, 'Forma Photo.app');
  rmSync(target, { recursive: true, force: true });
  renameSync(app, target);
  console.log(target);
} finally {
  rmSync(stage, { recursive: true, force: true });
}
