> **Safety hold** — Do not install or run the 1.1.0 preview. Microsoft flagged the public DMG on VirusTotal. The result is unresolved. See https://mihird94.github.io/forma-office/privacy.html

# Forma Office 1.1.0 privacy and security review

Mihir Deshpande’s free hobby project uses AI-assisted development. This is a first-party, AI-assisted review of the public [v1.1.0 source](https://github.com/mihird94/forma-office/tree/v1.1.0), release packaging and selected functional tests. It is not independent assurance. It did not include a penetration test, exhaustive dependency review, independent malware investigation, or packet capture of every execution path.

## Distribution status and evidence

The [VirusTotal report](https://www.virustotal.com/gui/file/16ddc15c6382128d7e2e70f314a5249865dbab19232c3424935fa9afed8320be) recorded one detection out of 59 vendors on 2026-12-19 UTC. Microsoft reported `Trojan:Script/Wacatac.B!ml`. This is an unresolved detection on the complete disk image. It does not identify which component was responsible or establish infection on a particular Mac.

The affected file is `Forma-1.1.0-arm64.dmg` (32,178,839 bytes), SHA-256 `16ddc15c6382128d7e2e70f314a5249865dbab19232c3424935fa9afed8320be`. The release was moved to draft, the public download URL returned HTTP 404, and the source tag remains public. The Microsoft developer submission route required authentication. No direct Microsoft submission was made.

A first-party test pass cannot clear an antivirus detection. The [Mac build workflow](../.github/workflows/mac-preview.yml) builds the selected revision, verifies packaging and requests provenance for that build’s digest. It does not publish the disk image or validate the withdrawn DMG. See the [future testing plan](preview-testing.md).

## Future tester guidance after clearance

Use invented data first. Keep an original copy outside Forma. Choose a dedicated test folder, review **Indexed Folders** before syncing, and avoid granting extra access when macOS prompts. Skip optional agents, AI and MCP during a first test. An app’s ability to access files depends on your account and macOS permissions. Ad-hoc signing does not verify publisher identity. If you are uncomfortable with a macOS warning, stop. Never turn off Gatekeeper.

## Review by app

| App | Observed behavior | Practical control |
| --- | --- | --- |
| Docs | [HTML review](../macos/FormaHost.swift) runs script in a separate preview origin. Optional approved web origins can receive requests. Comments can survive DOCX export. | Leave external resources off for unfamiliar HTML. Check comments before sharing. |
| Sheets | [Workspace records](../src/App.tsx) include workbooks. Linked tables can copy data into Docs. Exported workbooks may include other sheets and formulas. | Review all sheets and the destination document before sharing. |
| Slides | [Presentations](../src/storage/slidesStore.ts) can retain slide content and images. Linked diagram identifiers can travel in exported files. | Inspect slide notes, images and links in the exported copy. |
| PDF | [PDF blobs](../src/storage/pdfBlobStore.ts) and [saved signatures](../src/storage/signatureStore.ts) can persist locally. A marked page is not a completed redaction. | Apply redactions, reopen the output independently and check it. Do not assume local copies of the source disappeared. |
| Lab | [Python cells execute](../macos/forma_kernel.py) in a local interpreter. SQL cells use local engines. Notebooks can store code, outputs and paths. | Only run trusted code. It can access files and use the network with the interpreter’s permissions. Remove secrets from outputs. |
| Canvas | [Board data](../src/storage/canvasStore.ts) can include images and links. Linked copies can exist in Docs or Slides. | Review embedded assets before sending editable boards. |
| Photo | [Develop](../photo/develop-native.js) defaults to removing location. [Native export](../macos/FormaPhotoNative.swift) can retain other metadata. Projects can contain source imagery. Presets use local storage. | Enable removal of camera and capture metadata and verify the final export. Treat project archives as originals. |
| Search | [Default roots](../macos/FormaIndexConfig.swift) include existing Documents, Desktop and Downloads folders. [SQLite](../macos/FormaSemanticIndex.swift) stores titles, paths, extracted text, and optional vectors. OCR can make scans searchable. | Review folders, including any cloud-synced paths. Protect the index like the source files. |

## Shared storage and data flow

- The [six shared editors](../src/App.tsx) use [persistent WebKit storage](../src/storage/recordStore.ts), including previous records. Changes can queue workspace indexing after 15 seconds idle or on save, independently of the optional watcher and watched-folder list. Removing a folder does not erase workspace copies. Recent paths and tabs can remain in preferences.
- Default index files include `~/Library/Application Support/FormaOffice/index_config.json` and `semantic_index.sqlite`. Private directory permissions are not encryption. Backups, other software running as the same user, and cloud-synced folders have their own retention behavior.
- The [editor policy](../vite.config.ts) limits connections and permits local Ollama. [Photo](../photo/index.html) has a separate content policy. No dedicated analytics SDK was identified in the reviewed first-party entry points. This does not establish zero network traffic. Opening external links, approved HTML origins, executing code, [model setup](../scripts/setup-embedded-models.sh) and connected services have separate network behavior.
- [MCP](../mcp/forma-mcp/README.md) is optional. A configured client can read search results and file content and request file creation. A cloud-backed client or model can send data outside the Mac. Review its policies before connecting.
- Dragging the apps from the disk image installs no launch agents. Optional [indexing](../scripts/install-indexer-agent.sh) and [Search](../scripts/install-spotlight-agent.sh) agents can start at login and write logs to `~/Library/Logs/FormaOffice`. See [cleanup instructions](https://mihird94.github.io/forma-office/privacy.html#remove).

## Checks and remaining work

The original DMG matched the local SHA-256 after public download. All eight bundles and the indexer passed ad-hoc signature checks. The six shared editor smoke tests and Photo test used mounted resources. TypeScript, 129 app tests, Swift index configuration and HTML extraction checks passed. These checks cover specific behavior, not all inputs. Apple has not notarized the preview.

Highest priorities for a future app update are an explicit first-run choice of watched folders, a way to opt out of workspace indexing, and in-app controls to inspect and clear retained data without deleting originals. Test installation and cleanup on a separate Mac account with synthetic files before recommending wider use.

[Report a concern privately](https://github.com/mihird94/forma-office/security/advisories/new)
