// <Company>_<Role>_cv_build.js: builds one CV as .docx with the `docx` library (installed with the app).
// Copy it into the briefs folder, fill it in, then run from the app folder:
//   node "data/Briefs/<Company>_<Role>_cv_build.js" "data/CV & Cover Letter/<filePrefix>_CV_<Company>_<Role>.docx"
//   soffice --headless --convert-to pdf --outdir "data/CV & Cover Letter" "<the .docx>"
import { writeFileSync } from 'node:fs'
import { AlignmentType, BorderStyle, Document, LevelFormat, Packer, Paragraph, TabStopType, TextRun } from 'docx'

const NAVY = '1F3864', GRAY = '555555', FONT = 'Arial'
const BODY = 21 // half-points: 10.5 pt, never smaller
const OUT = process.argv[2] || 'CV.docx'
const M_SIDE = 790, M_TB = 680 // tune margins, never the font
const TEXT_W = 11906 - 2 * M_SIDE

const r = (text, o = {}) => new TextRun({ text, font: FONT, size: BODY, ...o })
const heading = (text) => new Paragraph({
  spacing: { before: 140, after: 60 }, keepNext: true,
  border: { bottom: { style: BorderStyle.SINGLE, size: 6, color: NAVY, space: 1 } },
  children: [r(text, { bold: true, color: NAVY, size: 22 })],
})
const para = (children, o = {}) => new Paragraph({ spacing: { after: 40 }, children, ...o })
const bullet = (parts) => new Paragraph({ numbering: { reference: 'bul', level: 0 }, spacing: { after: 30 },
  children: parts.map((p) => (typeof p === 'string' ? r(p) : p)) })
const lead = (t) => r(t + ' ', { bold: true })
const role = (title, company, dates) => [
  new Paragraph({ spacing: { after: 0 }, keepNext: true, children: [r(title, { bold: true, color: NAVY })] }),
  new Paragraph({ spacing: { after: 40 }, keepNext: true, tabStops: [{ type: TabStopType.RIGHT, position: TEXT_W }],
    children: [r(company, { italics: true, color: GRAY }), r('\t' + dates, { italics: true, color: GRAY })] }),
]
const blank = () => new Paragraph({ spacing: { after: 0 }, children: [r('', { size: 10 })] })
const skill = (label, text) => new Paragraph({ spacing: { after: 40 }, children: [r(label + ': ', { bold: true }), r(text)] })
const center = (children, after = 20) => new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after }, children })

const children = [
  center([r('<NAME SURNAME>', { bold: true, size: 32, color: NAVY })], 30),
  center([r('<Target title  ·  theme  ·  theme  ·  region>', { bold: true, color: NAVY })]),
  center([r('<City, Country>', { italics: true, color: GRAY })]),
  center([r('<email>  ·  <phone>  ·  <linkedin>', { color: GRAY })], 40),

  heading('PROFESSIONAL SUMMARY'),
  para([r('<Three or four lines written for this job.>')]),

  heading('PROFESSIONAL EXPERIENCE'),
  ...role('<Title>', '<Company>  ·  <City, Country>', '<Mon YYYY – Present>'),
  bullet([lead('<Lead-in.>'), '<Evidence with its figure.>']),
  blank(),

  heading('SKILLS'),
  skill('<Label>', '<item>  ·  <item>  ·  <item>'),

  heading('EDUCATION & CERTIFICATIONS'),
  para([r('<Degree>, <University>, <Year>')]),

  heading('AWARDS & LANGUAGES'),
  para([r('<Language: level>  ·  <Language: level>')]),
]

const doc = new Document({
  creator: '<Name Surname>',
  title: '<Name Surname> — CV — <Company> <Role>',
  styles: { default: { document: { run: { font: FONT, size: BODY } } } },
  numbering: { config: [{ reference: 'bul', levels: [{ level: 0, format: LevelFormat.BULLET, text: '•', alignment: AlignmentType.LEFT,
    style: { paragraph: { indent: { left: 300, hanging: 220 } } } }] }] },
  sections: [{ properties: { page: { size: { width: 11906, height: 16838 }, // A4: the library defaults to US Letter
    margin: { top: M_TB, bottom: M_TB, left: M_SIDE, right: M_SIDE } } }, children }],
})
Packer.toBuffer(doc).then((b) => { writeFileSync(OUT, b); console.log('wrote', OUT) })
