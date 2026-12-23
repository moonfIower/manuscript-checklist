# Verification

The 2.23.0 implementation passed 179 automated tests and the author completed the final manual acceptance checklist. Version 2.24.0 changes release metadata and documentation without changing runtime feature behavior.

Automated coverage includes counts, heading levels, Properties and zero defaults, activity tracking, writing-period boundaries, weighted phases, phase edits and benchmark overrides, real DOM form behavior, reference parsing and edits, unsaved buffers and conflict checks, mention navigation, independent manuscripts, bookmark integration, renames, resizing and templates.

The prior clean-directory dependency install/build passed and produced a bundle identical to the reviewed runtime. Runtime dependencies had no reported vulnerabilities in the npm production-dependency audit at review time. A synthetic 102,000-word highlighting case produced all 17,000 expected matches and improved from about 125 ms to 7 ms in one local comparison; timings vary by device.

User acceptance: phase Save/Cancel and customization, benchmark/manual step switching, story-card edits, multiple manuscripts, activity counting, bookmark movement, persistent layout and previews.

Environment: macOS desktop Obsidian 1.15.1. Mobile, older app versions and Windows/Linux devices were not verified. Desktop-only and the tested app version are declared in the manifest. No claim of universal theme compatibility or of finding every possible defect.

Run with Node.js 22.12 or newer:

```sh
npm ci
npm run build
npm test
npm run check:release
```

Source bundles exclude dependencies, settings, vault notes, private snapshots, installers and backups. The three Obsidian runtime assets are built separately; dependency license notices are embedded in main.js.
