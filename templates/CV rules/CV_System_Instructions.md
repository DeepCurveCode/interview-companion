# CV rules: instructions for Claude Code and the Interview Companion

This file is yours. Claude Code reads it before it writes a CV or a cover letter, and the app reads parts of it to check them:

| Section | Read by |
|---|---|
| §2 hard rules, §2.4 lint block | the CV check (code: every line of the §2.4 block is a pattern to flag) |
| §3 fixed facts, §4 current role | the CV check (a figure in a CV that is not in §3 or §4 is flagged), «Find evidence», the cover letter |
| §12 cover letters | the cover letter workspace |
| everything | Claude Code, when it writes |

Keep the section numbers (`## 2.`, `## 3.` …): the code finds the sections by them. Replace every `<…>`.

## 0. Goal in one paragraph

<What you are looking for: the roles, the level, the places. What a CV must achieve: get the call. What it must never do: claim anything you could not defend in an interview or a reference check.>

## 1. Sources of truth and precedence

1. What you say in the chat.
2. This file.
3. Your base CV: `<path to your base CV .docx or .pdf>`.
4. Earlier CVs in the CV folder (reuse wording that worked; never copy a figure that differs from §3).

## 2. Hard rules (must)

### 2.1 Truth
- Never state what you have not done. A gap is answered with the closest true experience, never an invented one.
- Figures only from §3 and §4.
- When something is unclear, write `[TO CONFIRM]` and ask: the lint below blocks the CV until it is removed.

### 2.2 How you are described
- <Your headline wording, the titles you use, what you want to be seen as.>

### 2.3 What never appears
- <Names, projects, employers or details that must never be in a CV.>

### 2.4 Automatic lint (run on the final text of every CV and letter)
Each line is `pattern → action`. A note in brackets after two spaces limits it: `(outside Education)`, `(near "Word")`. «keep only if the JD …» actions are skipped when the job description uses the term.

```
\b(synergy|rockstar|ninja)\b                         → rewrite
https?://                                            → remove prefix
I am writing to apply                                → rewrite (cover letters)
[TO CONFIRM]                                         → remove the claim
```

## 3. Fixed facts about you

### 3.1 Identity and contact (header data)
- Name: <Name Surname>
- Location line: <City, Country>
- Email · phone · LinkedIn: <…>

### 3.2 Career skeleton (reverse chronological)
| Dates | Title | Company | Place |
|---|---|---|---|
| <2022 – Present> | <Title> | <Company> | <City> |

### 3.3 Quota and results (use only these; keep them consistent across companies)
- <Year: 112% of quota, €2.4M closed, …>

### 3.4 Awards
- <…>

### 3.5 Education and certifications
- <…>

### 3.6 Languages
- <Language: level>

## 4. The current role (always first under Professional Experience)

### 4.1 Fixed lines
- <Title · Company · Dates · one context line>

### 4.2 Bullets: 4–6, chosen and rewritten for the job
- <Evidence bullet>

### 4.3 Approved figures and phrasing (the only figures a CV or letter may use for this role)
- <Figure: where it comes from>

## 5. Workflow when a job arrives (run every step, in order)

1. **Read the Position analysis** of the job: `content/_analyses/<id>.json` (+ `<id>.jd.md`, the job ad word for word). Its must-haves, nice-to-haves, keywords and blockers, in its wording, are what the app will check the CV against. The person's corrections (`edits` in the same file) are binding.
2. **Check history:** has the person applied to this company before? What was declared? (`content/_applications/`, the CV folder, the briefs folder.)
3. **Research the company** (web): what it sells, go-to-market, customers, recent news. Use it to position, not as decoration.
4. **Choose the angle** (experience, skills, or transversal) and say it in one line.
5. **Requirement map** in the brief: one row per must-have and nice-to-have: requirement · evidence in the CV · why.
6. **Write the CV** (structure §6, style §7, ATS §8).
7. **Build** the .docx (§9) and the PDF (LibreOffice).
8. **QA** (§10). Fix and rebuild until every check passes.
9. **Save** in the CV folder as `<filePrefix>_CV_<Company>_<Role>.pdf` (+ `.docx`). The app checks it by itself within seconds.
10. **Brief:** write or update `<Company>_<Role>_brief.md` in the briefs folder (§11).
11. **Tell the person, briefly:** angle, what was cut, one concrete move to be memorable for the hiring manager.

## 6. CV structure

Order is fixed. <Two pages.> Reverse chronological.
1. Header (§3.1)
2. PROFESSIONAL SUMMARY: 3–4 lines, written for this job.
3. PROFESSIONAL EXPERIENCE
4. SKILLS
5. EDUCATION & CERTIFICATIONS
6. AWARDS & LANGUAGES

Section headings in capitals: the CV check finds sections by them.

## 7. Writing style

- Facts and figures, not adjectives. Show a quality through what you did.
- The job's own words for the same things (ATS), never its adjectives about the ideal candidate.

## 8. ATS best practices

- One column, no tables, no text boxes, no images. Dates on the right with a tab stop.
- Standard headings. The exact job title somewhere natural.

## 9. Build specification

Start from `templates/CV rules/cv_build.example.js` (copy it into the briefs folder as `<Company>_<Role>_cv_build.js`). Run it from the app folder, so it finds the `docx` library:

```bash
node "data/Briefs/<Company>_<Role>_cv_build.js" "data/CV & Cover Letter/<filePrefix>_CV_<Company>_<Role>.docx"
soffice --headless --convert-to pdf --outdir "data/CV & Cover Letter" "data/CV & Cover Letter/<filePrefix>_CV_<Company>_<Role>.docx"
pdfinfo "data/CV & Cover Letter/<filePrefix>_CV_<Company>_<Role>.pdf" | grep Pages
```

Never shrink the body font to fit: cut words first, then spacing, then margins.

## 10. QA

- Page count as in §6.
- Every must-have of the analysis has at least one line of evidence, in the job's wording.
- §2.4 lint: no match left.
- Every figure is in §3 or §4.
- Re-open the saved PDF and confirm the new content is really there.

## 11. Files and the brief

- CV and letter: the CV folder (`profile.json` → `folders.cvs`), `<filePrefix>_CV_<Company>_<Role>.pdf`, `<filePrefix>_CoverLetter_<Company>_<Role>.pdf`.
- Brief: the briefs folder (`folders.briefs`), `<Company>_<Role>_brief.md`, with a `Status:` line near the top (the app updates it when you send), the job ad word for word, the research, the requirement map and an `## Application form answers` section.

## 12. Cover letters

- One page, 250–400 words. Company and role named.
- Why them now · their problem · three proofs · your difference · the doubt to answer · the ask.
- Never repeat the CV: no sentence that shares eight words with it.
- <Tone: direct or formal; the languages you write in.>
