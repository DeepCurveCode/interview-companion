<p align="center"><img src="docs/images/hero.jpg" alt="Interview Companion: your job search, run with AI agents" width="100%"></p>

<p align="center">
  <a href="LICENSE"><img alt="MIT license" src="https://img.shields.io/badge/license-MIT-0F6B5C"></a>
  <img alt="Runs locally" src="https://img.shields.io/badge/runs-locally-A9482A">
  <img alt="Node 20+" src="https://img.shields.io/badge/node-20%2B-2F4FA8">
  <img alt="No API key" src="https://img.shields.io/badge/AI-your%20Claude%20subscription-7A4FA8">
</p>

# Interview Companion

A local app for a job search run with AI agents: **Codex finds the jobs, you choose, Claude Code writes the CV and the cover letter, the app checks them**, and then helps you prepare and run the interviews.

Everything runs on your own computer, at `http://127.0.0.1:5180`. Your data stays in plain files next to the app (JSON and Markdown), so you, the page and Claude Code all read and write the same things. The AI features use your Claude subscription through the Claude Code CLI (`claude -p`): no API key and no extra cost.

The repository ships with an **invented demo person (Robin Hale)**, so you can look around before you put in your own data. Every screenshot below is that demo.

<p align="center"><img src="docs/images/flow.jpg" alt="How it works: Codex finds the jobs, you choose, Claude Code writes the CV, the app checks it, you apply and prepare" width="100%"></p>

## A look inside

<p align="center"><img src="docs/images/feature-leads.jpg" alt="Leads: decide one job at a time" width="100%"></p>
<p align="center"><img src="docs/images/feature-analysis.jpg" alt="Position analysis: read a job ad like a recruiter" width="100%"></p>
<p align="center"><img src="docs/images/feature-cv-check.jpg" alt="CV check: every requirement, proven on the page" width="100%"></p>
<p align="center"><img src="docs/images/feature-journey.jpg" alt="Journey: the whole search at a glance" width="100%"></p>
<p align="center"><img src="docs/images/feature-live.jpg" alt="Live mode: a calm screen for the call itself" width="100%"></p>
<p align="center"><img src="docs/images/feature-stories.jpg" alt="Story bank: the right story for every question" width="100%"></p>
<p align="center"><img src="docs/images/phones.jpg" alt="On your phone, on your home Wi-Fi" width="100%"></p>

---

## Contents

1. [What you need](#1-what-you-need)
2. [Install and look at the demo](#2-install-and-look-at-the-demo)
3. [Make it yours](#3-make-it-yours)
4. [The whole flow, step by step](#4-the-whole-flow-step-by-step)
5. [Interview preparation](#5-interview-preparation)
6. [Where everything lives](#6-where-everything-lives)
7. [Optional extras](#7-optional-extras)
8. [Privacy](#8-privacy)
9. [Troubleshooting](#9-troubleshooting)

---

## 1. What you need

| Tool | Why | Install (macOS) |
|---|---|---|
| **Node.js 20+** | runs the app | `brew install node` or [nvm](https://github.com/nvm-sh/nvm) |
| **Claude Code CLI**, signed in to your Claude subscription | the AI features (job analysis, CV check, evidence, cover letter) and the agent that writes your CVs | [claude.com/claude-code](https://claude.com/claude-code) |
| **poppler** (`pdftotext`, `pdftoppm`, `pdfinfo`) | reads CV PDFs, draws them with highlights | `brew install poppler` |
| **LibreOffice** (`soffice`) | turns the .docx CV and letter into PDF | `brew install --cask libreoffice` |
| **Codex** (optional) | the lead finder: searches the web for jobs | [OpenAI Codex](https://openai.com/codex) (app or CLI) |
| **Google Chrome** (optional) | the Dock app opens the page in its own window | |

The app is tested on macOS. It should run on Linux; the Dock app, the service and the pop-up notification are macOS only.

## 2. Install and look at the demo

```bash
git clone <this repo> interview-companion
cd interview-companion
npm install
npm run demo      # fills content/ and data/ with the invented demo person
npm run dev       # starts the app
```

Open **http://127.0.0.1:5180**. You will see Robin Hale's search: 26 applications, a few leads waiting for a decision, 7 CVs, one interview pack (Northlark) and a story bank.

Another port: `PORT=5190 npm run dev`.

## 3. Make it yours

### 3.1 Start clean

```bash
rm -rf content/_applications content/_analyses content/_state content/_shared content/northlark data
npm run setup
```

`npm run setup` creates (never overwrites):

- `profile.json`: your profile (a copy of `profile.example.json`);
- `data/CV & Cover Letter/`: your CVs and letters;
- `data/Briefs/`: one brief per application, written by Claude Code;
- `data/CV rules/CV_System_Instructions.md`: **your CV rules** (from `templates/`);
- `data/Company reference.md`: optional facts about your current company;
- `data/Leads/`: the lead finder's folder, with `Instructions for Codex.md` and `lead.schema.json`;
- `data/LinkedIn links/`: where Codex can leave LinkedIn job links;
- the empty `content/` folders the app writes into.

### 3.2 Edit `profile.json`

| Field | What it does |
|---|---|
| `name`, `firstName`, `filePrefix` | your name on the page and in file names (`<filePrefix>_CV_<Company>_<Role>.pdf`) |
| `folders` | where your files live; relative paths are from the app folder, absolute paths and `~/` work too. Point them at an existing folder (a synced drive, say) if you prefer |
| `folders.todo` | optional: a Markdown to-do file where the app adds one line per application sent ; `todo.heading` and `todo.sentWord` set the wording of those lines |
| `coach.rules` | optional: what the Coach must respect in the answers it writes (names never to say, delicate topics) |
| `folders.letterVersions` | the folder, inside the CV folder, where every saved cover letter keeps its previous version |
| `outreach.hook` | one line about you, used in the LinkedIn messages |
| `outreach.formerEmployers`, `secondLanguage` | used in the outreach templates |
| `lanes` | the kinds of role you look for (id → label). Codex tags every lead with one; the feedback counts by them |
| `preferredPlaces` | when an ad lists several places, the one matching these words is the one judged |
| `eligibility` | your standing answers: relocation, EU and UK work rights, languages, years in sales and in people management. They tick the blockers of every job by themselves |
| `journey.goalStart`, `journey.pause` | the start of your search and an optional pause, for the Journey dashboard |
| `cvLink` | optional: publish a CV link on your own website (§7.3) |

### 3.3 Write your CV rules

Open `data/CV rules/CV_System_Instructions.md` and fill it in. It is the most important file: Claude Code follows it to write every CV and letter, and the app's checks read it.

- **§2 Hard rules.** What is true, how you want to be described, what never appears. The **§2.4 lint block** is code: each line `pattern → action` is flagged in every CV and letter.
- **§3 Fixed facts and §4 current role.** Your career, figures and results. **A figure in a CV that is not in §3 or §4 is flagged**, so no number drifts between applications.
- **§5 Workflow, §6 structure, §9 build, §10 QA, §11 files.** How Claude Code goes from a job ad to a saved PDF.
- **§12 Cover letters.**

Keep the numbered headings (`## 2.`, `## 3.` …): the code finds the sections by them. Add your base CV and point §1 at it.

### 3.4 Optional: your story bank

`content/_shared/customer-stories.json` holds your past deals or projects, shared by every interview (fields: `id, customer, alias, industry, size, outcome, role, year, summary, turningPoints, difficulties, handled, quotes, themes`; see the demo for an example). Ask Claude Code to build it from your notes. «Find evidence» and the interview packs use it; real customer names are replaced by their `alias` in anything sent to the AI.

### 3.5 Tell Claude Code about the app

Open Claude Code **in this folder**. It reads `CLAUDE.md`, which explains the files, the request watcher and the rules. Tell it, in your own words, what you are looking for and anything it should remember.

---

## 4. The whole flow, step by step

```
 Codex                 You (in the app)          Claude Code                 The app (by code + claude -p)
 ─────                 ────────────────          ───────────                 ─────────────────────────────
 1 searches the web ──▶ 2 Leads: Yes / Later / Not for me
   writes inbox/*.json                │
                                      ├─ «Yes, prepare the CV» ──▶ 3 wakes up (watcher)
                                      │                             reads the ad, analyses it ──▶ Position analysis
                                      │                             writes the CV (.docx + PDF)
                                      │                                                          4 checks the CV by itself
                                      │                             5 reads the check, fixes ◀── gaps, evidence, lint
                                      │                             cover letter if asked   ──▶ checks the letter
                                      ◀──────────── «Ready to send» pop-up ─────────────────
 6 you apply on the company's form, click «I sent it» ─────────────────────────────────────▶ 7 history, brief, next step
 8 FEEDBACK.md is rewritten ◀── your decisions and their outcomes teach the next search
```

### Step 1 — Codex finds the jobs

Codex is the lead finder. It never applies and never signs in anywhere: it only finds ads and describes them.

1. Fill in **«What to search for»** in `data/Leads/Instructions for Codex.md`: roles, places, industries, level, languages, what to leave out.
2. Open Codex with the leads folder as its working folder and say: *«Read `Instructions for Codex.md` and run a search.»* (You can also schedule it to run every morning.)
3. For each job, Codex writes `inbox/<id>.json` in the shape of `lead.schema.json`: company, title, the link to the company's own page, place, work mode, posting date only if stated, and 1–3 reasons **with short quotes copied from the ad** (`why`) plus what may not fit (`watch`). No scores. At the end it writes `runs/<date>.json`: what it searched, how many it found and skipped, errors.
4. Before each run Codex reads three files that the app keeps up to date:
   - `FEEDBACK.md`: your rules, why you said «Not for me» (counted by reason), and what led to interviews, by kind of role and by source;
   - `already-found.json`: every job already found, with your decision, so nothing comes back twice;
   - `already-applied.json`: every application you sent.

**LinkedIn jobs.** LinkedIn ads need a login, so Codex does not open them. It writes their links in `data/LinkedIn links/<date>-linkedin-leads-NN.md` (`- <link> | title | company | place`). Claude Code then:

- runs `scripts/leads/watch-codex.sh` in the background: it ends when a new links file appears;
- runs `python3 scripts/leads/read-linkedin.py "<that file>"`: it reads the public job pages slowly (no login; it slows down by itself when LinkedIn asks), sales roles first, into `~/Library/Caches/interview-companion/linkedin-jobs/`;
- lists the ads not judged yet with `python3 scripts/leads/show.py 0 10`, judges them against your rules, and writes the good ones as leads in `inbox/` (with the ad text in `<id>.jd.md` and an `advice`: yes, maybe or no, with why).

**Pasting a page works too.** Paste a job page or a list of LinkedIn results in the Claude Code chat: it writes the leads the same way.

### Step 2 — You choose, in the app

**Leads** (`#/leads`) shows one lead at a time: the role, the place, why it fits and what to watch, each with its quote, Claude Code's advice if any, the job ad, your past applications to the same company, and the pre-flight (your `eligibility` against the ad's blockers).

- **Yes** → the app analyses the job ad by itself (**Position analysis**, about 25 seconds, with `claude -p`) and creates the application with status *To send*; the job goes into today's plan. Choose **«Yes, prepare the CV»** or **«Yes, CV + cover letter»** to ask Claude Code right away.
- **Later** → it comes back on a day you choose.
- **Not for me** → pick a reason (location, product or industry, language, level, other) and add your words. The reasons are counted in `FEEDBACK.md`, so the next search learns.
- **Undo** is always there.

**Today's plan** sets a daily target (weekends off by default). A job whose CV is ready but not sent always stays in the plan.

### Step 3 — Claude Code writes the CV

When you click a request button, the app rings a bell (a named pipe at `~/Library/Caches/interview-companion/wake.fifo`). Claude Code, if a chat is open in this folder, runs `scripts/leads/watch-requests.sh` in the background: it sleeps on that bell and ends at the first request, printing one line:

| Line | Click | What Claude Code does |
|---|---|---|
| `CV_REQUEST <lead> \| application <id>` | «Yes, prepare the CV» / «Prepare the CV» | write the CV |
| `CV_UPDATE <analysis>` | «Update the CV with my notes» | update it with your notes on the requirements |
| `LETTER_REQUEST <analysis>` | «Prepare the cover letter» | write the letter |
| `RECORDING <folder> \| interview or practice` | a recording has its transcript | read it and write the analysis |
| `SENT <application>` | (only if the app could not finish «I sent it» by itself) | complete the records |

No chat open: nothing is lost, the request waits in `content/_state/leads.json`; start the watcher in the next chat. `CLAUDE.md` tells Claude Code how to close each request and restart the watcher.

For a CV, Claude Code follows your CV rules (§5 of the rules file):

1. reads the job ad and its **Position analysis** (`content/_analyses/<lead id>.json`): requirements must/nice, keywords, blockers, the hiring intent, and your corrections. For a job that did not come from a lead, paste the ad in CV creation → Position analysis first;
2. researches the company, picks the angle, maps every requirement to evidence;
3. writes a build script in `data/Briefs/` (start: `templates/CV rules/cv_build.example.js`), builds the .docx with the `docx` library and the PDF with LibreOffice, into `data/CV & Cover Letter/<filePrefix>_CV_<Company>_<Role>.pdf`;
4. writes the brief (`data/Briefs/<Company>_<Role>_brief.md`).

### Step 4 — The app checks the CV by itself

Five seconds after a CV PDF appears or changes in the CV folder, the app checks it against the Position analysis of the same company (**CV creation → CV workspace**):

- **AI** (`claude -p`): every requirement covered, partly covered or missing, with the CV passage that covers it (found again in the PDF by code), every blocker addressed or not, one sentence on what to fix;
- **code**: pages, keyword counts job ad vs CV, the §2.4 lint rules, figures not in §3–§4 of your rules.

The CV is drawn page by page with the covered passages highlighted. No scores.

### Step 5 — Fix, evidence, cover letter

- **«Find evidence for the N gaps»** searches your CV rules, company reference, past CVs and stories, and proposes 1–3 ways to close each gap, with the source quoted: *evidence found*, *ask you first*, or *real gap*. Pick one, rewrite it or leave it out; then **«Copy for Claude Code»** (or say *«apply the fixes for <company>»*). Claude Code rebuilds the CV and the app checks it again.
- **Notes on a requirement:** open any requirement in the CV workspace and write what you really did; **«Update the CV with my notes»** sends it to Claude Code.
- **Cover letter workspace:** the app first lists what the letter must say (why them now, their problem, three proofs, your difference, the doubt to answer, the ask), then checks every letter PDF (each point covered, weak sentences with rewrites, 250–400 words, one page, lines copied from the CV). You can edit the letter on the page (changes in colour, undo, versions) and save it as PDF. «Does the application ask for one?» decides whether the plan needs it.

When everything is done, Claude Code marks it ready: a **«Ready to send»** window appears on every page (and a macOS dialog), with the files and the **Apply** button that opens the application form.

### Step 6 — You apply

Apply on the company's form yourself. Then click **«I sent it»**. You have 15 seconds to undo.

### Step 7 — The app records it

With no AI: the application goes to *Applied* with the date and an event, the next step is set (connect with the hiring manager and the recruiter; follow up in 7 working days), the brief's status line and form answers are updated, and `already-applied.json` and `FEEDBACK.md` are rewritten for Codex.

### Step 8 — Follow up

- **Applications** (`#/apps`): List, Pipeline and **Journey** (weekly pace, outcome bar, the river of applications over time, CVs per interview). Every application has its job ad, analysis, files, history and an **Outreach** tab: how you applied, contacts, ready LinkedIn messages (connection notes with a 300-character counter, InMail, referral request, follow-up).
- **Today** (`#/today`): the next interview, or the latest updates and what is due.
- When a reply, an interview or a rejection comes, change the status on the application's page, or tell Claude Code: it writes a history line and the matching event.

---

## 5. Interview preparation

When an application reaches the interview stage, its page offers **Interview prep**. The pack lives in `content/<company>/`:

```
content/<company>/
  interview.json      the role, the company, the people, go-to-market, your results and stories, questions to ask, open points
  questions/*.md      one card per question: the answer, a follow-up, the short version
  versions/*.md       earlier versions of approved answers (never deleted)
  cv/page-*.png       the CV you sent, one image per page
```

Create one with `npm run new -- "Company" "Role"` (it copies `content/_template/`), then ask Claude Code to research the company and the interviewers and to draft the answers from your rules and stories. Folders starting with `_` are not interviews.

Every interview has these sections, whatever the role. If one is empty, the app shows it as «to prepare», so you know what to ask Claude Code for:

- **Go-to-market → Industries**: the industries in the role's territory (set `gtm.territory`, e.g. "EMEA" or "Spain and Italy"). Covers why now, use cases, who buys, KPIs, blockers, regulation, discovery questions and named customers.
- **Go-to-market → Sales plays**: one per industry, as target · hook · offer · proof · expand.
- **Go-to-market → Executive scenarios**: the executives you could meet, their situation and your move.
- **Results & stories → Reference plays**: public customer stories from your former employer (`outreach.formerEmployers[0]` in `profile.json`) that fit this company's industries and buyers. Each one is written as a sales play: situation, solution, result, how to present a story like it, and how it maps to the new role. `yourDeals` lists the deals from your story bank that look similar. Use it as study material only, then tell your own deals. Data: `referenceCases` in `interview.json`.
- **Results & stories → Stories ready to tell**: finished drafts of your own deals, told for this company's business (about two minutes each). Claude Code writes them from your story bank and fills the gaps from your role and the type of deal; every filled-in point is listed under the story («Filled in — check») with a few questions you can answer to make it truer. «Use as my version» copies a draft into the story bank, only when you have no version of your own yet. Data: `storyDrafts` in `interview.json`.

A question card:

```markdown
---
id: "q01"
order: 1
topic: "Motivation"
status: "draft"          # "approved" once you have said it in your own words
question: "Why us?"
keywords: ["…"]
numbers: [["120%", "team quota 2025"]]
followups: ["…"]
---

## Answer
The full answer.

## If they dig deeper
Optional.

## Short
- Keyword bullets for Live mode
```

- **Study**: one question at a time, answer hidden (`Space` shows it, `H` gives a hint, `1` `2` `3` set how well you know it).
- **Live**: approved answers only, as short keyword cards, with your numbers and questions to ask at the side. Drafts never appear here.
- **Go-to-market**: chapters on the market, customers, how to sell and a 30-60-90 plan, with an editable numbers model.
- **Read aloud**: **Listen** in the top bar reads the page (or only the text you selected); the small speaker on a card reads that card; in **Q&A** every question of the list has its own speaker (it opens the question and reads question and answer), and so has every part of the answer and every follow-up; on answers and flashcards you choose question, short version or full answer (`R` in Study). In the player: pause, back one sentence, speed, woman or man, voice. It is switched off in Live, so it cannot speak during a real call. While it reads, **click any word** to go on from there, also in another card. For natural voices (free, made on your computer, about 700 MB), run `bash scripts/voice/install.sh` once: it needs [uv](https://docs.astral.sh/uv/). Without it the app uses the voices of your system.
- **Record**: the button in the interview, in Live and in Study records a real call or a practice round, saves the audio every 5 seconds, writes the transcript on your computer and shows it in **Log → Recordings** with the player, your speaking time and the analysis of your answers by Claude Code. The default records **only your voice** (wear headphones). «Everyone on the call» needs their agreement first: in many countries recording people without it is a crime. You can also add an audio file you already have. Use Chrome. Needs `brew install ffmpeg whisper-cpp` and a model in `~/.cache/whisper/` ([ggml-large-v3-turbo.bin](https://huggingface.co/ggerganov/whisper.cpp), and `ggml-silero-v5.1.2.bin` to skip the silences); without them you keep the audio, without a transcript.
- **Coach** (to practise): a narrow window where you press **Speak** and say a question, a topic («my job experience», «why this company») or the start of your own answer. Your closest prepared answer appears while you speak; about two seconds after you stop, Claude writes a new answer, or the sentences to go on with, using only your facts. English, Italian, Spanish, French, German and Portuguese, recognised by themselves. The speech is recognised on your computer and the sound is not saved; the text goes to Claude through your subscription. Put what it must never say in `profile.json` → `coach.rules`. It reads the interview's pack, every prepared answer (drafts too) and your profile rules; when you change any of them, it reads them again before the next question. With each question it also gets the two or three deals of your Story bank (`content/_shared/customer-stories.json`) that fit it best, found by keywords in English, Italian and Spanish (`scripts/coach/stories.mjs`), with the customers' and colleagues' names taken out; where a deal has no lesson or reason written, it leaves a gap in [brackets] for you. It can be wrong: check every fact before you use it. **It is made for practice, not for the real call:** many companies do not allow AI help during an interview and can exclude you for it. During the call, **Live** shows the answers you prepared and approved. Needs the same speech recognition as Record.
- **Keep on top** (button at the bottom right of every page, Chrome only): puts the page you are reading in a small window that stays above every other window, the call included, while you change page or app. You can resize it and change page inside it; **Unpin** closes it. It also closes when the window that opened it is closed or reloaded. If you pin the Coach, the Coach button opens it on top the next time.
- **Story bank** (`#/stories`): filter your stories by industry, outcome, role and theme; star them per interview; write «my version» in your words.
- **What I said** (`#/register`): what you declared in each process (numbers, salary, dates), so you stay consistent.
- **Debrief** after each round: the questions you were really asked and how it went.
- **Aptitude**: practice for timed aptitude tests (reasoning, perceptual speed, numbers, word meaning, spatial).

Rule of thumb: a fact about the company is tagged *fact*, *inference*, *hypothesis* or *to verify*, with its source; a number about you comes only from your rules or the CV you sent.

---

## 6. Where everything lives

| Path | What | Written by |
|---|---|---|
| `profile.json` | your profile | you |
| `content/_applications/<id>.json` + `.jd.md` | one application and its job ad | the app, Claude Code |
| `content/_analyses/<id>.json` + `.jd.md` | a Position analysis (+ `.cv-check.json`, `.letter.json`) | the app |
| `content/_state/*.json` | your decisions, study status, goals, eligibility, debriefs | the app |
| `content/_state/leads.json` | lead decisions, requests to Claude Code, sent records | the app (Claude Code through `POST /api/leads/op`) |
| `content/_shared/customer-stories.json` | your story bank | Claude Code, you |
| `content/<company>/` | an interview pack | Claude Code, you |
| `data/Leads/inbox/`, `runs/` | leads and search runs | Codex, Claude Code |
| `data/Leads/FEEDBACK.md`, `already-*.json` | what the next search must know | the app |
| `data/CV & Cover Letter/` | CVs and letters (`_versions/` keeps earlier letters) | Claude Code, the app |
| `data/Briefs/` | briefs and CV build scripts | Claude Code |
| `data/CV rules/` | your CV rules | you |

**Code map.** `app/` is the page (plain JavaScript, one file per screen: `app/js/*.js`). `jobsearch-api.js` is the local API inside the Vite dev server. `scripts/` holds the engines: `jd-analyzer/` (Position analysis), `cv-check/` (check + evidence), `cover-letter/`, `leads/` (lead pipeline, watchers, after-send), `cv-link/`. Prompts and JSON schemas sit next to each engine, so you can change what the AI does without touching code. `src/` + `classic.html` is an older React version of the interview pages (`npm run build` packs it as one offline file).

---

## 7. Optional extras

### 7.1 Always on, with a Dock app (macOS)

```bash
bash mac/install-service.sh            # launchd service + «Interview Companion» app in ~/Applications
bash mac/install-service.sh --remove   # take both away
```

The icon brings back the window that is already open, and opens a new one only when there is none. The first time, macOS asks if it may control Google Chrome: say OK.

Restart after changing `vite.config.js`, `jobsearch-api.js` or `phone-remote.js`: `launchctl kickstart -k gui/$(id -u)/com.interview-companion.app`. Log: `~/Library/Logs/interview-companion.log`. Do not also run `npm run dev` on the same port.

### 7.2 Phone on your home Wi-Fi

Start the server with `HOST=0.0.0.0` (or `HOST=0.0.0.0 bash mac/install-service.sh`). Every other device is refused until you switch phone access on from the computer (**Phone** in the sidebar) and the phone types the PIN (kept in `.remote-pin`, which is never committed). The phone can open the whole app, or act as a remote for Live mode. Plain http: home Wi-Fi only.

### 7.3 A link to your CV

Some forms ask for a link instead of a file. With `cvLink.enabled: true`, **Ready to send** offers «Publish a link to the CV»: the PDF is copied into your own static website's git repo (`cvLink.siteRepo`) under `/cv/<random code>/`, committed and pushed, and the app waits until `cvLink.baseUrl` serves it. It refuses if that repo has other unsaved changes. Make the folder non-indexed on your site.

---

## 8. Privacy

- Your data (`profile.json`, `content/` except the template, `data/`, `.remote-pin`) is in `.gitignore`. **Check `git status` before every commit.**
- The app listens on `127.0.0.1` only, unless you set `HOST`.
- Read aloud uses the natural voices made on your computer, or the voices installed on your device: the browser's online voices are not offered, because they would send your text to a third party. Blurred money figures are not spoken.
- Recordings and transcripts stay in `content/_recordings/` (ignored by git). The audio never leaves your computer; for the analysis Claude reads the text of the transcript. Other websites cannot start, read or delete a recording.
- AI calls go through your own Claude Code, with no tools and no connectors, from an empty folder. Customer names in your stories are replaced by their alias before they reach the AI.
- Codex and Claude Code never apply, sign in or write to anyone for you.

## 9. Troubleshooting

| Problem | Fix |
|---|---|
| «Could not read the data files» | the server is not running: `npm run dev`, or restart the service |
| Position analysis or CV check fails | `claude` must be in the PATH of the process that runs the server, and signed in. Try `claude -p "hi"` in a terminal |
| The CV is not checked | its file name must contain the company (spaces and case ignored), and a Position analysis for that company must exist. `pdftotext` must be installed |
| PDF not created | `soffice` must be installed (LibreOffice) |
| A click does not wake Claude Code | the watcher runs only while a Claude Code chat is open in this folder; ask it to start `scripts/leads/watch-requests.sh` |
| A new window stays white | too many open windows of the app: close some (Chrome allows six connections per site) |

## License

MIT, see [LICENSE](LICENSE).
