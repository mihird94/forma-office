> **Safety hold** — Do not install or run the 1.1.0 preview. Microsoft flagged the public DMG on VirusTotal. The result is unresolved. See https://mihird94.github.io/forma-office/privacy.html

## Forma Office for Apple Silicon

Download **Forma-1.1.0-arm64.dmg** below for macOS 13 or later. Quit previous versions, open the disk image and drag the eight apps into Applications. Eject the image and open an app from Applications.

**First launch** — The apps are ad-hoc signed. Apple has not verified the developer or notarized this build. Gatekeeper may block each app. Only proceed if you trust the source. See [Apple’s safety guidance](https://support.apple.com/en-us/102445). To verify file integrity, download the matching .sha256 file into the same folder and run `shasum -a 256 -c Forma-1.1.0-arm64.dmg.sha256` there.

### Highlights

- Lab supports ⌘/ for Python and SQL, notebook title updates and Save a Copy.
- Editors check for conflicting changes before replacing files.
- Docs preserves text comments in more Word workflows. Slides can relink diagrams.
- Sheets warns about lossy exports. Canvas improves embedded image handling.
- PDF checks page rendering before committing redactions. Photo checks for changed projects.
- Search keeps keyword matches available if optional AI search fails.

### Before testing

Keep originals when checking Office compatibility. Running Python cells requires a local Python environment. The disk image includes the optional indexer in Extras. No background services or AI models are installed by dragging apps. Review indexed folders before syncing in Search.

[Installation notes](https://github.com/mihird94/forma-office/blob/v1.1.0/docs/mac-install.txt) · [User guides](https://github.com/mihird94/forma-office/tree/v1.1.0/docs/guides)
