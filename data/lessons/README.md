# lessons.v1.source.json

Verbatim, unmodified copy of the seed lessons from the Short Lessons app. **Not yet loaded by the app** — nothing in `index.html`, `app.js` or `lessons.js` reads this folder.

| | |
|--|--|
| Source repo | `dust2ash7/stewards-path` (read-only; not touched) |
| Source path | `src/data/lessons.json` |
| Source commit | `7ffea159b5f60112d00947f18839473b53fbb2d7` (`7ffea15`, main tip when copied) |
| Source git blob | `754d22513561d84247fe63e812aec9a67d7c625f` |
| Size | 70256 bytes |
sha256: aacc63f8d4d28b2b3557ba4436c8c108eee51ac28f8c470dc35062bbc7611e66

Expected shape (from the source file at that commit): 9 lessons, 28 quiz questions, 36 field checks.

Why: Step 1 of the Stewards Path merge plan (`MERGE-PLAN-v0.2`) — bring the lesson data into the Raven Flock home repo byte-for-byte before any code reads it. Nothing is deleted or renamed; ids are unchanged. The `lessons-source-check` workflow checks this file's sha256 against the line above.

Note: this repo publishes its root to GitHub Pages, so once merged the file would also be served as a static file at `/data/lessons/lessons.v1.source.json`. The app does not link to it.
