# Reviewing the Forma Office source

This snapshot is for code review. The 1.1.0 installer was withdrawn after a Microsoft detection. The app code is unchanged, and building from source does not establish safety. Do not install or run the withdrawn preview. [Read the review](privacy-review.md).

## Start in your browser

- Try the [search demo](https://mihird94.github.io/forma-office/). It filters sample files in the browser.
- Follow a document from the [workspace](../src/App.tsx) through [record storage](../src/storage/recordStore.ts) to the [Swift host](../macos/FormaHost.swift).
- Review [search defaults](../macos/FormaIndexConfig.swift), [local indexing](../macos/FormaSemanticIndex.swift), [Lab’s Python kernel](../macos/forma_kernel.py) or [Photo’s native processing](../macos/FormaPhotoNative.swift).
- Compare formats and workflows in the [eight user guides](guides/README.md).

## Optional build for developer review

Use an isolated Apple Silicon test environment with no real documents, credentials or connected cloud accounts. Build and test scripts execute code. Inspect the [package scripts](../package.json), [lockfile](../package-lock.json) and [Mac build script](../scripts/build-macos-apps.sh) first. Use Node.js 24 with npm, Git and Xcode 26 or newer with the macOS 26 SDK or newer.

```bash
git clone --depth 1 --branch source-2026-12-19 https://github.com/mihird94/forma-office.git
cd forma-office
npm ci --ignore-scripts --no-audit --no-fund
npx --no-install tsc -b
npm test -- --run
bash scripts/build-macos-apps.sh --stage-only
```

The final command replaces the checkout’s generated `macos/build` directory. It stages eight locally ad-hoc signed apps and the indexer. It does not install, launch, configure agents or download AI models. Stop at this point. The existing `npm run build:mac` command replaces installed apps and is outside this review workflow.

## Contribute without running Forma

[Open a GitHub issue](https://github.com/mihird94/forma-office/issues) with the app name, source revision, expected behavior and a small example using invented data. For sensitive concerns use [private reporting](../SECURITY.md). Keep personal files and raw logs out of public issues.
