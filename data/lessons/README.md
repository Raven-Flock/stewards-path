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

# lessons.added.json

New Short lessons added after the merge, kept in their own file so `lessons.v1.source.json` above stays byte-identical to the original. The shelf loads both and shows them together (original 9 first in each shelf). Added lessons are **not** seeded as complete.

| id | Shelf (`category`) | Written by (`addedBy`) | dateAdded |
|--|--|--|--|
| `getting-water-off-the-edge` | Trails, Fences & Bridges | Trails & Civil Tutor | 2026-12-03 |
| `mulch-ring-not-volcano` | Trees, Plants & Rivers | Land, Plants & Water Tutor | 2026-12-03 |
| `why-span-and-depth-matter` | Civil & Structural Basics | Trails & Civil Tutor | 2026-12-03 |
| `daily-energy-budget` | Electrical, Solar & Batteries | Solar & Batteries Tutor | 2026-12-03 |
| `honest-offer-in-and-out` | Business for Raven Flock | Raven Flock Business Tutor | 2026-12-03 |
| `script-runs-top-to-bottom` | Coding for Apps & Tools | Small Coding Tutor | 2026-12-03 |
| `half-rule-and-fall-line` | Trails, Fences & Bridges | Trails & Civil Tutor | 2026-12-24 |
| `branch-collar-not-flush-cut` | Trees, Plants & Rivers | Land, Plants & Water Tutor | 2026-12-24 |
| `load-path-tributary-area` | Civil & Structural Basics | Trails & Civil Tutor | 2026-12-24 |
| `series-vs-parallel-paper` | Electrical, Solar & Batteries | Solar & Batteries Tutor | 2026-12-24 |
| `one-more-thing-scope-change` | Business for Raven Flock | Raven Flock Business Tutor | 2026-12-24 |
| `script-choices-if-else` | Coding for Apps & Tools | Small Coding Tutor | 2026-12-24 |

Batch 1 (2026-12-03) is the first six rows. Batch 2 (2026-12-24) is the next six rows, one more lesson per shelf, appended after Batch 1. Shaped and checked by Curriculum Designer. Practice items reviewed against P&A's LESSON-HOOKS-LOCK §7. Each lesson has 2–3 choice/true-false items and one `write_self_check` (prompt, 2–4 keyPoints, optional hint and atom). No Scripture in this batch.

The `lessons-source-check` workflow checks this file's sha256 against the line below, and checks its shape.
added-sha256: 8ec0861718f652aaf700d2d89340a8ba8c9d370cf911fb2bd7b409394f15e2f1
