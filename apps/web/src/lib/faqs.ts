import { site } from './site'

const zdr = site.zeroDataRetention
const p = site.pricing
const money = (n: number) => (Number.isInteger(n) ? `$${n}` : `$${n.toFixed(2)}`)

/** The home page's questions. Its FAQ section and its FAQPage structured data both read them, so what search engines
 * read is what visitors see */
export const faqs: [string, string][] = [
  [
    'Do I need to know how to code?',
    'No. You describe each step in plain English, and Dalliance writes the Python, runs it and shows you the answer, the table and the chart. The code is always there if you or a colleague want to read it, but you never have to.',
  ],
  [
    'Will my results change if the AI changes?',
    'No. Once a cell works, its code is saved in the notebook, and rerunning the cell runs that code with no AI involved. The AI is only asked again when you change the question or correct one of its assumptions.',
  ],
  [
    'How do I know the analysis is right?',
    'It runs and fixes its own code before anything reaches your notebook, asks you when a guess would change the result, and underlines every assumption in its answer. Verify then reruns the whole notebook from a clean start and tells you what changed. You still own the conclusions. It is a careful assistant, not a statistician.',
  ],
  [
    'Can a statistician or reviewer check my work?',
    'Yes. Notebooks are ordinary Jupyter files. They hold the code that ran, every result, the package versions and a fingerprint of each data file, so anyone with Jupyter can open and rerun them.',
  ],
  [
    'Where does my data go?',
    `Your data files, notebooks and Python stay on your computer. With each prompt the assistant sends your question and what it reads: column names, up to 15 rows of any table it prints, the charts it draws and any file it opens. These go through Dalliance Cloud to the model's provider${zdr ? ' with zero data retention, so the provider keeps nothing' : ''}. Dalliance records the model and the cost of each call, never the prompt or the answer.`,
  ],
  [
    'Can I use it with patient data?',
    `Use de-identified data. Dalliance has no HIPAA business associate agreement today, so identifiable health information shouldn't be in the tables or files the assistant reads. If your institution needs a data processing agreement, email ${site.supportEmail} first.`,
  ],
  [
    'What do I need to run it?',
    "A Mac or a Windows PC (x64 or Arm), and a Dalliance account. You don't need to install Python: on first launch Dalliance downloads its own, with pandas, NumPy, SciPy, statsmodels, matplotlib and seaborn, into a private folder, so it doesn't touch anything else on your computer. You can point it at your own Python instead.",
  ],
  [
    'What does it cost?',
    `Starter is free: ${p.starterCredits} one-time credits when you verify your email, with no credit card required. Pro is ${money(p.proMonthly)} a month, or ${money(p.proAnnual)} a year, which is two months free, and includes ${p.proCredits.toLocaleString('en-US')} credits every month and every model, Opus included. On Annual, unused credits roll over, up to ${p.rolloverCap.toLocaleString('en-US')}, and you get a single annual PDF invoice. Saved cells rerun free forever, even when credits run out. You can turn on a cost display that shows the credits each cell used. Cancel any time from the app. For a lab, ${p.labPack.seats}-seat Lab Packs start at ${money(p.labPack.perYear)} a year on a single invoice.`,
  ],
  ['Can I edit the code it writes?', 'Yes. Every cell has its code a click away. Edit it and your version stays. The assistant only rewrites a cell when you change the question or correct an assumption.'],
]
