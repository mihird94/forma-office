---
name: forma-release
description: Prepare, verify, install, or troubleshoot a Forma Office release. Use for local macOS upgrades, shared WebKit bundle changes, native indexer or MCP rollouts, and version-specific regressions after an update.
---

# Forma Office release workflow

Use the checkout containing this skill as the repository root. See [README.md](../../../README.md) for build requirements and available verifiers.

## Identify the release candidate

1. Check the branch, source revision, and working tree. Identify which edits are in the candidate and keep unrelated work out of the release. If the user wants to try a working-tree build, record its base revision and the relevant edits.
2. Match the work to the request. A source push changes Git. A local install replaces apps and the indexer on this Mac. External distribution needs Developer ID signing and notarization. Apply the user's authorization to each action within the requested scope.
3. Run `npx tsc -b` and `npm test -- --run` for a code release. Run `npm run build` when verifying a production web bundle without installing anything. Record check outcomes against the candidate. Repeat affected checks after changes.

## Verify the paths that changed

| Change | Additional checks |
| --- | --- |
| Shared WebKit host, installer, or web assets | Run `node scripts/verify-web-assets.mjs` when changing bundle loading or replacement. On an installed build, launch the affected app afresh and exercise a lazy-loaded feature, such as opening a known-good `.docx` in Docs. For changes that affect upgrade continuity, verify in isolation that an already-open app can load a previously unused feature after replacing its bundle. |
| Docs import, export, or save | Open a representative fixture through the affected entry point, such as Finder or in-app Open. For save changes, edit a copy, save it, and reopen it to verify the result. Exercise the corresponding export and reopen it when export is affected. |
| Lab kernel or native bridge | Run `node scripts/verify-lab-kernel.mjs`. Confirm that a real interpreter can interrupt running work, switch kernels, and execute again. For Run All changes, also check that a failed or interrupted cell stops the remaining sequence. |
| Indexer, watcher, or MCP | Run the relevant `node scripts/verify-indexer.mjs` and `node scripts/verify-index-watcher.mjs` checks. They default to the installed indexer. Set `FORMA_INDEXER_BIN` to the candidate `macos/build/forma-indexer` when testing a staged build. Use `node scripts/benchmark-forma-mcp.mjs` for performance or worker lifecycle changes where warm reuse and cleanup matter. |

## Install and verify the running version

- `npm run build:mac` compiles and signs the native host, builds the production web bundle, and installs all eight app bundles in `/Applications` plus `forma-indexer` in `~/Library/Application Support/FormaOffice/bin`. It replaces `macos/build` on each run. Check the exit status and signature verification performed by the installer, and identify the installed candidate in the release report.
- Before replacing a bundle used by an older app without asset snapshot support, account for open work. Let the user save and quit it gracefully before replacement where practical. If the bundle was already replaced, save and fully quit with **⌘Q**, then launch the installed app. App versions with a per-process snapshot keep their existing modules until quit, so a fresh process is still needed to test the new build. Leave active user work in place if a graceful relaunch is unavailable and report that the smoke test is pending.
- Treat an import error such as “Importing a module script failed” as a bundle-loading problem until checked. Compare the affected process start time with the installed bundle, confirm that the requested asset is present for that build, and retry a known-good file in a fresh process. Testing the file parser separately can help distinguish a broken module load from a damaged file.
- If the release changes the indexer or Search launcher, check the corresponding running process as well as the installed binary. Reload the affected service when needed for the rollout, and verify its status afterward. If restarting the watcher, confirm that it resumes work in a permitted watched folder. Background indexing follows the watched folders, independently of macOS file associations.
- When rollback matters, retain the previous known-good apps and indexer before deployment. The installer stages and verifies app bundles before replacement and attempts to restore them on installation failure. After success it places previous apps in `macos/build/previous-apps`, which the next build clears. Keep any rollback copy needed across builds outside that directory. Preserve user documents and the search database during recovery.

Report the candidate revision, which steps succeeded (source push, build, install, or relaunch), the smoke test result, and any failed or unverified checks. Use these observations to distinguish a deployed build from an app or service still running an older process.

## Preview packaging and Pages

- Run `npm run build:dmg` on macOS for a staged Apple Silicon disk image and checksum in `macos/build`. The staging build clears that directory without replacing installed apps. Keep rollback copies elsewhere. Verify the mounted apps and the Applications shortcut before release. Ad-hoc builds must be clearly labeled as unnotarized previews.
- Run `npm run build:site` after packaging. It generates static files in `macos/build/pages` using the package version and the screenshots and icons from docs. Preview over HTTP. GitHub Pages serves only the generated files from the root of the gh-pages branch. Verify that the matching DMG and checksum are available on the corresponding release before promoting the site.
