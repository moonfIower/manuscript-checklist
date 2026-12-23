# Manuscript Checklist

A manuscript sidebar for Obsidian by Kimber Severance. Works independently of Copywriter Checklist.

## Installation

Once approved in the Obsidian Community directory, install from Settings → Community plugins → Browse. Until then, use the manual installation method below.

For manual installation, put the release files `main.js`, `manifest.json` and `styles.css` in `<vault>/.obsidian/plugins/manuscript-checklist/`, then enable Manuscript Checklist in Community plugins. Restart Obsidian or reload the plugin after updating. Keep your existing `data.json`; do not copy someone else’s settings file.

## Start here

Open the manuscript note and run **Manuscript Checklist: Open sidebar**. This assigns the note as a manuscript and pins its sidebar. Each manuscript is one Markdown note; H2 headings define chapters by default. Heading levels are configurable.

The sidebar includes manuscript progress, writing goals, Chapters, Story elements, Outline, Preliminaries and Writing process. Drag section headings to reorder them, or focus a heading and use Alt+Up/Down. Pin sidebar and Keep open in other notes control which manuscript stays visible. Use the Unassign manuscript command to stop tracking a note.

## Goals

Settings provide default goals; note Properties override them. `word_count` is maintained automatically for assigned manuscripts and `word_goal` is initialized from the default. Optional properties are `chapter_goal`, `chapter_word_goal`, `daily_word_goal`, `weekly_word_goal`, `monthly_word_goal`, `yearly_word_goal`, `writing_days` and `writing_days_per_week`. Blank optional properties inherit defaults; explicit `0` turns a goal off. `chapter_word_goal` only colors chapter counts.

Daily writing activity counts newly typed and pasted prose while the plugin is enabled. Deletion does not subtract; undo, redo, headings, metadata, code and bookmark moves do not earn words. Counts are not a net document-length change and cannot reconstruct previous activity. Weeks run Monday through Sunday in local time. Suggested weekdays do not restrict which days qualify toward the weekly writing-day target.

## Reference cards

Connect a reference note from Story elements. H1 headings are categories and H2 headings are entries by default:

```markdown
# Characters

## Alex
![[portrait.png]]
**Aliases:** Al, Captain
**Description:** A careful explorer.

- Keeps a journal.
```

The first image embed supplies the thumbnail; no image means no empty thumbnail. An optional labeled `Aliases:` line supplies other names. Remaining content is a formatted, scrollable preview. Click an entry’s name, thumbnail, aliases or preview to edit it. Saving updates its section in the linked reference note; deleting removes that section. Mention bubbles cycle through occurrences in the manuscript. Highlight controls editor highlighting using category colors.

A connected-note button opens the note. Right-click it to choose another note. Outline and Preliminaries provide editable, resizable previews from their linked notes, using the same connection pattern.

## Writing process

Edit writing process supports phase names, icons, manual steps, additions/deletions, and drag or button reordering. Save applies the draft; Cancel discards it. Reference sheet is manually checked. Connecting Outline or Preliminaries initially checks its matching checklist item.

An empty Writing Phase list uses enabled manuscript-word and chapter-count benchmarks. Entered manual steps replace those benchmarks in this phase and in its weighted score; clearing the list restores benchmarks.

The optional process scorecard weights Brainstorming at 15%, Writing at 35%, Editing at 30%, Designing at 10% and Publishing at 10%. Steps share their phase’s weight. Benchmarks contribute proportionally; manual items contribute when checked. Renaming and reordering keep a phase’s weight. Added phases have weight 10; weights normalize over current phases. Empty phases have no completion credit. The ring is weighted; phase and step counts are unweighted.

## Bookmark and templates

Add or move a bookmark using sidebar buttons or commands. Its actual note line is `%% manuscript-bookmark %%`, displayed as a divider in the editor. Drag it to another line; text changes above it naturally move its line. It is excluded from word/chapter counts. Note Bookmark is optional; if installed, its bookmark service is reused. Native Outline integration belongs to that separate plugin.

Writing templates offers Preliminaries, Reference, Outline and Manuscript templates. All use the configured vault-relative folder, or `templates` when blank. Existing files are preserved through numbered filenames.

## Data and limitations

The plugin requires no account or paid service and has no runtime telemetry or network service. Obsidian may display external images already embedded in notes. Preferences, per-manuscript activity and checklist state live in the plugin’s `data.json`. The plugin edits assigned note properties, bookmark marker lines, and linked sections when you save changes. Use normal vault backups. Disabling the plugin leaves your notes in place.

Requires desktop Obsidian 1.15.1 or newer. Tested on macOS; Windows/Linux have not been device-tested. This release is desktop-only; mobile support is not yet offered. Word segmentation follows Unicode letters and numbers and may differ from Obsidian for some languages. Rich editing preserves common Markdown; extended Obsidian formatting stays in source mode to avoid rewriting it.

## Development

Use Node.js 22.12 or newer. Run `npm ci`, `npm run build`, and `npm test`. Runtime dependencies are bundled except Obsidian and CodeMirror APIs. Third-party notices are embedded in `main.js` and available in `THIRD-PARTY-NOTICES.txt`.

MIT © 2026 Kimber Severance. See [LICENSE](LICENSE). See [TESTING.md](TESTING.md) for verification and [RELEASING.md](RELEASING.md) for release instructions.
