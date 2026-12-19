#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
version=$(node -p 'require("./package.json").version')
name="Forma-$version-arm64.dmg"
build="$PWD/macos/build"
tmp=$(mktemp -d "$build/package.XXXXXX")
trap 'rm -rf "$tmp"' EXIT
root="$tmp/Forma"
mkdir -p "$root/Extras"
ln -s /Applications "$root/Applications"
cp LICENSE "$root/LICENSE.txt"
cp docs/mac-install.txt "$root/Read Me.txt"
cp "$build/forma-indexer" "$root/Extras/"
cp scripts/{install-indexer-agent,forma-indexer-agent-utils,uninstall-indexer-agent,install-spotlight-agent}.sh "$root/Extras/"
node --input-type=module - > "$root/Extras/Third Party Notices.txt" <<'NODE'
import fs from 'node:fs'
const {packages} = JSON.parse(fs.readFileSync('package-lock.json'))
for (const [dir, meta] of Object.entries(packages)) {
  if (!dir || meta.dev || (meta.optional && !fs.existsSync(dir))) continue
  const {name,version,license} = JSON.parse(fs.readFileSync(dir+'/package.json'))
  console.log('\n'+name+' '+version+' — '+(license || 'See package')+'\n')
  for (const f of fs.readdirSync(dir)) {
    if (/^(licen[cs]e|notice|copying)([.-]|$)/i.test(f) && fs.statSync(dir+'/'+f).isFile())
      console.log(fs.readFileSync(dir+'/'+f,'utf8'))
  }
}
NODE
codesign --verify --strict "$root/Extras/forma-indexer"
for app in Docs Sheets Slides PDF Lab Canvas Photo Search; do
  bundle="Forma $app.app"
  ditto --noextattr --noqtn "$build/$bundle" "$root/$bundle"
  test "$(plutil -extract CFBundleShortVersionString raw "$root/$bundle/Contents/Info.plist")" = "$version"
  codesign --verify --deep --strict "$root/$bundle"
  lipo "$root/$bundle/Contents/MacOS/Forma$app" -verify_arch arm64
done
hdiutil create -volname "Forma $version" -fs HFS+ -format UDZO -srcfolder "$root" "$tmp/$name"
hdiutil verify "$tmp/$name"
mv "$tmp/$name" "$build/$name"
cd "$build"
shasum -a 256 "$name" | tee "$name.sha256"
