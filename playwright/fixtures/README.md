# Test fixtures

Inputs for the Playwright tests, copied from the read-only source documents in `product-development/external documents/`. Tests read these copies, not the originals.

Each fixture is a JSON file with two fields (`embase-strategy.json`: `lines` instead of `query`):

- `source`: where the copy came from (`file`, `sheet`, `cell`) plus context such as the database, result count and date.
- `query`: the copied text, exactly as in the source.

| File | Source | Used by |
|---|---|---|
| `embase-strategy.json` | `embase string example.xlsx`, sheet "Multiline query + expl", cells A3:C30: the same search as 28 numbered lines with their result counts (`lines`: `number`, `query`, `results`; the comments of column D left out) | `timing.spec.ts`, the heavy cases of the WORKSPACE |
| `embase-query.json` | `embase string example.xlsx`, sheet "string", cell B3: an Embase.com search as one string (191 results on 2026-06-18) | `editor.spec.ts`, "EDITOR with an Embase query"; `timing.spec.ts`, the heavy cases of the EDITOR |

Keep `query` identical to its source. If the source document changes, copy it again, update `source`, and re-run the tests.
