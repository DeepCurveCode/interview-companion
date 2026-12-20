# Interview Companion: instructions for Claude Code

You work with the person who runs this job search. The app (http://127.0.0.1:5180, or `$PORT`) and you read and write the same files. README.md explains the whole flow; this file says what you do in it.

## First time in this folder

1. If `node_modules/` is missing: `npm install`. Check the tools: `node -v`, `claude --version`, `which pdftotext pdftoppm pdfinfo soffice` (missing ones: README §1; ask before installing anything).
2. If `profile.json` is missing: run `npm run setup`, then help the person fill in `profile.json` and `data/CV rules/CV_System_Instructions.md` (§2–§4 from their base CV and their own words; ask, never invent facts or figures). Optional: `data/Company reference.md`, `content/_shared/customer-stories.json`.
3. If `content/` still holds the demo person (Robin Hale), ask before removing it (README §3.1).
4. Is the server running? `curl -s -o /dev/null -w "%{http_code}" http://127.0.0.1:${PORT:-5180}/api/companion`. If not, ask whether to start it (`npm run dev` in the background) or to install the service (`bash mac/install-service.sh`). Never start a second server on a port that is already taken.

## At the start of every chat

Start the request watcher in the background, so a click in the app wakes you:

```bash
bash scripts/leads/watch-requests.sh        # run_in_background; ends at the first request
```

If the person uses Codex for LinkedIn links, also: `bash scripts/leads/watch-codex.sh` (background; ends when a new links file appears).

Requests made while no chat was open are waiting: the watcher prints them at once.

## When the watcher ends

It prints one or more lines. Handle each, then **start the watcher again**.

### `CV_REQUEST <lead> | application <appId>`

1. Mark it as started: `POST /api/leads/op` `{"op":"patch","id":"<lead>","d":{"cvReq":{"state":"working","at":"<now ISO>"}}}`.
2. Read `content/_analyses/<lead>.json` (the Position analysis: `result.analysis` + the person's `edits`, which are binding) and `<lead>.jd.md` (the job ad, word for word). Read `content/_applications/<appId>.json`.
3. Follow `data/CV rules/CV_System_Instructions.md` §5: history, research, angle, requirement map, write, build (`templates/CV rules/cv_build.example.js` is the starting point; run builds from the app folder so `docx` resolves), PDF with `soffice`, QA, brief.
4. Save as `<filePrefix>_CV_<Company>_<Role>.pdf` (+ .docx) in the CV folder (`profile.json` → `folders.cvs`). In `content/_applications/<appId>.json` set `fileMatch` (pieces of the file name that identify it) and `afterSend.nextStep` (what to do after sending).
5. Wait for the app's automatic check (≈5 s + ≈15 s): `content/_analyses/<lead>.cv-check.json`, entry for your file. Fix what it finds (missing must-haves, blockers not addressed, lint, figures not in §3–§4), rebuild, until clean or until only real gaps remain.
6. If the letter was asked too, do it now (below).
7. Done: `{"op":"ready","appId":"<appId>","what":["cv"]}` (or `["cv","letter"]`). The person gets a «Ready to send» window. Tell them in two lines: angle, what was cut, any real gap.

### `CV_UPDATE <analysis>`

The person wrote notes on requirements: `edits.cvNotes` in `content/_analyses/<analysis>.json` (`{text, req, at, done}`). `{"op":"requestState","analysisId":"<analysis>","kind":"notes","state":"working"}`, update the CV with them (back up first: copy the .docx, .pdf and build script to a dated folder), set `done: true` on each note used (`POST /api/analyses/<analysis>` with the whole record), then `requestState` `done`.

### `LETTER_REQUEST <analysis>`

`requestState` `working` with `"kind":"letter"`. Points: `content/_analyses/<analysis>.letter.json` → `points` (if empty, the app makes them after the first CV check). Follow the CV rules §12 and §2–§4. Build with `scripts/cover-letter/letter.mjs` (`buildLetter`) or a build script in the briefs folder; save as `<filePrefix>_CoverLetter_<Company>_<Role>.pdf` (+ .docx). The app checks every letter PDF by itself; read the check in `letter.json` → `checks`, fix, then `requestState` `done` and `ready` with `"letter"`.

### `RECORDING <folder> | interview or practice`

A recorded interview has its transcript. `POST /api/recordings/op {"pid","id","op":"analysis","state":"working"}`, then read `<folder>/transcript.json` (`who`: `me`, `them`, or empty when the voices are not separated), `meta.json` (`stats`, `mode`), the interview pack, its prepared answers and what was said to other companies. Write `<folder>/analysis.json`:

`{at, summary, worked[], improve[], questions[{q, verdict: well|fine|improve, why, better, t, qid}], check[], next[]}` (list items are strings or `{text, t}`; `t` = second in the audio; `qid` = the prepared answer).

Be concrete and honest, and quote what was said. With `mode: "me"` the questions are not in the recording: infer them and say so. Speech recognition makes mistakes with names and numbers: check a strange number in the audio before calling it an error. `better` uses only true facts about the person. `check` lists every number or fact declared, to keep it the same next time. Then `op: "analysis", state: "done"`, tell the person, and start the watcher again.

### `SENT <appId>`

The app could not finish «I sent it» by itself (or the status was set by hand). Make sure `content/_applications/<appId>.json` has status `applied`, the date, a `history` line and an `applied` event (`{rec, type:"applied", date, dateSource:"told"}`), update the brief's `Status:` line, then `{"op":"sentLogged","appId":"<appId>"}`.

## Leads

- **Codex** writes `data/Leads/inbox/<id>.json` (+ `runs/`). You never edit Codex's files except to add `<id>.jd.md` (the ad text, word for word), `advice` (`{"say":"yes|maybe|no","why":"…"}`) and `form` (`{url, letter:"no|optional|required|unknown", asks, checkedAt}`) when you have checked the application form.
- **The person pastes job pages or LinkedIn results in the chat:** write the leads yourself (`foundBy: "claude-code"`, shape of `data/Leads/lead.schema.json`, quotes word for word from the ad), with the link where one actually applies. Skip anything in `already-found.json` or `already-applied.json`.
- **LinkedIn links file from Codex** (`watch-codex.sh` ended): `python3 scripts/leads/read-linkedin.py "<file>"` (background, slow on purpose), then `python3 scripts/leads/show.py 0 10` to read the ads not judged yet; judge them against `FEEDBACK.md` and the person's rules; write the good ones as leads; add the judged ids to `~/Library/Caches/interview-companion/evaluated.txt`.
- Never decide for the person: Yes / Later / Not for me is theirs.

## Applications and interviews

- One application = `content/_applications/<id>.json` (+ `.jd.md`). When you record a reply, an interview, a test or a rejection, write both a `history` line (`{date, event}`) and the matching `events[]` entry (`{rec, type, date}`; types: applied, reply, screen, interview, test, follow-up, rejection, closed-no-reply, offer). `date: null` when not known; never guess dates.
- Interview pack: `npm run new -- "Company" "Role"`, then fill `content/<company>/interview.json` and `questions/*.md` (README §5). Company facts carry a tag (fact, inference, hypothesis, to verify) and a source. Numbers about the person come only from the CV rules or the CV they sent. Answers stay `status: "draft"` until the person approves them in their own words; before changing an approved answer, copy it to `versions/<qid>-<date>.md`.
- Every interview pack fills four standard sections (README §5). In Go-to-market: **Industries** for the role's territory (`gtm.territory`), **Sales plays** (one per industry: target, hook, offer, proof, expand) and **Executive scenarios**. In `interview.json`: **referenceCases**, public customer stories of the person's former employer, with their sources, matched to similar deals from their story bank (`yourDeals`). Never present a reference case as the person's own deal. Keep public references separate from outside signals (for example detected tools or job posts).
- **people[].talks** (People, optional): a public talk, podcast or article of the interviewer, part by part: `[{title, about, link, linkLabel, note, parts:[{time, topic, says:[…], phrases:[{o, e}], lang, original:[{who, text}]}]}]`. `says` = what they say, in simple English; `phrases` = their words (`o`, optional) with a translation (`e`); `original` (optional) = the transcript, closed by default. Say in `note` how the text was written down, and that figures are the speaker's claims.
- **storyDrafts** (Results & stories): for each interview, finished stories of the person's own deals told for that business, in their voice (learn it from their written versions in the story bank). Fill gaps from their role and the deal type, but list every reconstructed point in `filledIn` and ask in `askYou`; never invent figures, awards or named people. Team deals stay team deals.
- Keep what the person declared (salary, notice, numbers) consistent across processes: the «What I said» page reads it.

## Rules

- **Truth:** never state in a CV, letter or answer anything the person has not done. A gap is answered with the closest true experience. When unsure, ask.
- **AI calls** in the app use `claude -p` on the person's subscription. Never add an API key or a paid service.
- **Privacy:** the person's data (`profile.json`, `content/` except `_template`, `data/`, `.remote-pin`) never goes into git. Check `git status` before any commit.
- **Do not** apply, sign in, or write to anyone on the person's behalf.
- **API:** `GET /api/companion` (everything), `GET /api/leads`, `POST /api/leads/op`, `POST /api/applications/<id>`, `POST /api/analyses/<id>`. Prefer the API to editing `content/_state/*.json` by hand while the app is running.
- After changing `vite.config.js`, `jobsearch-api.js` or `phone-remote.js`, the server must restart. When you change a script loaded by `index.html`, bump its `?v=`.
