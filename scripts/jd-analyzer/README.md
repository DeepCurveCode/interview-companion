# Job-description analyser

Paste a job description, get it segmented: role card, responsibilities, must/nice requirements, hard and soft skills, tools, ATS keywords with counts, eligibility blockers, inferred hiring intent and what the job description says about the company. Every item carries a verbatim `quote` of the job description and its position (`loc`), so the page can highlight where it comes from.

- **Engine:** headless Claude Code on your Claude subscription (`claude -p --json-schema`). No API key, no extra cost. The call runs with no tools, no MCP servers, no settings or skills, in an empty folder: otherwise every call would load all your connectors' tool definitions.
- **Computed by code, not by the model:** quote positions (`checks.quotesMissing` lists any quote not found in the text) and keyword counts.
- **Files:** `schema.json` (the output contract), `prompt.md` (the instructions), `analyze.mjs` (the runner).
- **Run by hand:** `node scripts/jd-analyzer/analyze.mjs content/_applications/<id>.jd.md [out.json]`. Model via `JD_MODEL` (default in `analyze.mjs`), effort via `JD_EFFORT` (default `low`).
- **Time:** about 20–30 seconds per job description.
- **In the app:** CV creation → Position analysis (`#/cv`), through `POST /api/jd/analyze` in `jobsearch-api.js`. The level and the must/nice split can differ between runs: the page lets you correct them, and your corrections are what the CV is checked against.
