# Publish Manuscript Checklist 2.24.0

This folder is prepared source, not a published repository or an approved community listing.

1. Create a public GitHub repository for Manuscript Checklist, or use an existing repository owned by Kimber Severance. Commit this folder’s source files at its root. Exclude node_modules, data.json, local installers and backups. Keep manifest.json, README.md and LICENSE at the root. The compiled main.js is a release asset; it is ignored by Git.
2. With Node.js 22.12 or newer, run npm ci, npm run build, npm test and npm run check:release. Do not change the plugin ID: manuscript-checklist.
3. Create a GitHub release with tag **2.24.0** (no v prefix), matching manifest.json. Use RELEASE-NOTES.md as the description. Upload **main.js**, **manifest.json** and **styles.css** as individual release attachments. The installable ZIP alone is insufficient. LICENSE and THIRD-PARTY-NOTICES.txt may be attached as additional assets; notices are already embedded in main.js.
4. Sign in to https://community.obsidian.md with an Obsidian account, link the GitHub account, and add this repository as a plugin. The directory reads manifest.json from the default branch; it must match the published release.
5. Resolve any automated review errors before making the listing available. A prepared package does not imply Obsidian approval. Future fixes need a new version, matching tag and new release assets.

Suggested listing description: Track manuscript goals, chapters, writing progress, and story elements from linked reference notes.

Official instructions: https://docs.obsidian.md/plugins/releasing/submit-plugin
Submission requirements: https://docs.obsidian.md/community-directory/submission-requirements-for-plugins
Developer policies: https://docs.obsidian.md/community-directory/developer-policies

Compatibility is deliberately limited to desktop Obsidian 1.15.1+. Before offering mobile support or lowering the minimum version, run acceptance checks on those devices/versions. Windows/Linux appearance remains a device-testing limitation.
