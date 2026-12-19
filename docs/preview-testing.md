# Independent preview testing

**On hold. Do not test or share the 1.1.0 disk image.** The [safety notice](https://mihird94.github.io/forma-office/privacy.html) takes precedence over these instructions. This checklist is for a future cleared build. No tester results have been collected.

## Before inviting testers

- Resolve the Microsoft finding with an explanation and document the evidence. Keep the original sample and its digest unchanged for the investigation. Do not use a new build or a different detection count as proof that the finding was resolved.
- Record the exact source revision, build run, SHA-256, and scan report for the intended release. Verify the distributed bytes against the build attestation. The workflow currently publishes only a digest and provenance record. It does not distribute a file. An attestation for a separate build does not authenticate a locally packaged DMG.
- Check that the privacy guide, removal instructions and release status describe that specific version.
- Invite volunteers only after explicit approval. Ask for someone using a clean Mac account, someone upgrading, and someone who uses assistive technology. Never ask anyone to disable system security controls.

## Test card for an approved future build

Use a disposable account, invented data and a dedicated folder. Avoid connecting cloud storage or AI clients. Stop at any unexpected security warning or permission prompt. Write down what happened without sharing personal information.

| App | Task | Check |
| --- | --- | --- |
| Docs | Save a short report with a comment and reopen it. | The text and anchor survive. |
| Sheets | Add two numbers and export a workbook. | Values and formula survive a reopen. |
| Slides | Export one slide to PDF. | Only intended content is visible. |
| PDF | Redact a made-up phrase, apply, then open the copy in another viewer. | The phrase is neither visible nor searchable. |
| Lab | Create your own simple arithmetic cell, toggle comments, rename and reopen. | Title, code and filename are as expected. |
| Canvas | Add and rotate an invented image. | Reload preserves its position and angle. |
| Photo | Export a disposable photo with metadata removal selected. | Inspect the output for location and camera fields. |
| Search | Review folders before sync, select only the test folder and find a made-up phrase. | Only intended results appear. Check what remains after removing the folder. |

Finally, quit the apps, remove the test installation and record any remaining login items or local data. Report the app, version, macOS version and observed result. Use [private reporting](https://github.com/mihird94/forma-office/security/advisories/new) for sensitive observations. Do not attach real documents, names, paths or unedited logs.
