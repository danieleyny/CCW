import { ALL_IN } from "@/components/marketing/pricing/pricingData"

/**
 * What the drawers at the foot of a page say about each place they lead to.
 * `ask` is the question on the front, `short` is the line under it, and `answer`
 * is on the card inside. Keep every answer true to the page it links to.
 */
export interface NextQuestion {
  ask: string
  short: string
  answer: string
  cta: string
}

const READ = "Read the guide"

export const NEXT_QUESTIONS: Record<string, NextQuestion> = {
  "/requirements": { ask: "What do I need?", short: "Four things, start to finish.", answer: "Be at least 21, take 18 hours of training, gather about 19 things, and file the application yourself.", cta: "See the full list" },
  "/cost": { ask: "What does it cost?", short: `About ${ALL_IN}, all in.`, answer: "Our fee, two government fees, your class and a notary. You pay the others directly, and we never mark anything up.", cta: "See every cost" },
  "/timeline": { ask: "How long does it take?", short: "Roughly six months.", answer: "That’s from a complete application to the decision letter. Getting your paperwork ready comes first, and it’s the part you control.", cta: "See the timeline" },
  "/how-it-works": { ask: "How does it all work?", short: "Five steps.", answer: "Qualify, train, assemble, review, then you submit. See what we do at each step and what’s left for you.", cta: "See the five steps" },
  "/pricing": { ask: "What do you charge?", short: "One fee, paid once.", answer: "One fee covers our help from start to finish. See exactly what’s included, and what you’ll pay to others.", cta: "See pricing" },
  "/fees": { ask: "What are the city’s fees?", short: "Two fees. Neither is ours.", answer: "The NYPD application fee and the State fingerprint fee, with today’s amounts and the date we last checked them.", cta: "See the fees" },
  "/do-i-need-a-lawyer": { ask: "Do I need a lawyer?", short: "Usually not. See when you do.", answer: "Many people do this without one. See when that makes sense, and when an old arrest or a past denial means you should call a lawyer.", cta: READ },
  "/denied-appeal": { ask: "What if I’m denied?", short: "What to do with your letter.", answer: "A denial isn’t always the end. See what to do with your letter, and who is allowed to challenge it for you.", cta: READ },
  "/disqualifiers": { ask: "What could disqualify me?", short: "The rules, in plain words.", answer: "The standards New York sets: convictions, drug use, mental health and more. In plain words, with the sources.", cta: READ },
  "/premises-vs-carry": { ask: "Premises or carry?", short: "Keep it there, or carry it.", answer: "A premises license covers one place, like your home or business. A carry license lets you carry a handgun concealed.", cta: "Compare the two" },
  "/non-resident-business": { ask: "What if I live outside NYC?", short: "There’s a separate track.", answer: "Work here, own property or run a business here? There’s a separate path for you. See how it’s different.", cta: READ },
  "/reciprocity": { ask: "Does my other permit count?", short: "Not in New York.", answer: "New York doesn’t honor carry permits from other states. See what that means for you, and how it works the other way around.", cta: READ },
  "/resources": { ask: "Where are the official rules?", short: "Straight from the agencies.", answer: "Links to the NYPD, the State and the forms themselves, each with the date we last checked it.", cta: "Open the sources" },
  "/glossary": { ask: "What do these terms mean?", short: "Plain definitions.", answer: "CCIA, DCJS, cohabitant affidavit and the rest, explained in plain words.", cta: "Open the glossary" },
  "/checklist": { ask: "Which documents do I need?", short: "Your own list, free.", answer: "Answer a few questions and get a checklist made for your situation. No account needed.", cta: "Build my checklist" },
  "/instructors": { ask: "Where can I take the class?", short: "Near you, or at your place.", answer: "The 18-hour carry course in Manhattan, Brooklyn, New Jersey, or at your home or office.", cta: "See classes" },
  "/blog/18-hour-ccia-course-nyc": { ask: "What’s in the class?", short: "16 hours inside, 2 at the range.", answer: "What the 18-hour course covers, the test at the end, and how long you have to file after it.", cta: READ },
  "/partners": { ask: "Who do you work with?", short: "For your class, or a lawyer.", answer: "An academy for your carry class and an independent New York attorney. Tell us what you need and we’ll connect you.", cta: "Meet the professionals" },
  "/faq": { ask: "What else do people ask?", short: "Straight answers.", answer: "Cost, timing, training, references and the interview, answered in plain words.", cta: "Read the FAQ" },
  "/contact": { ask: "Can I just ask someone?", short: "Yes. We reply in one business day.", answer: "Tell us your situation and we’ll show you the path. No pressure, no commitment.", cta: "Talk to our team" },
  "/gun-license": { ask: "Does my borough matter?", short: "No. Same rules citywide.", answer: "All five boroughs use the same forms and the same standard. What changes is practical, like small apartments and shared homes.", cta: "Find your borough" },
  "/gun-license/manhattan": { ask: "What about Manhattan?", short: "Same rules, smaller apartments.", answer: "How to store a handgun safely in a small apartment, and who counts as an adult in your household.", cta: READ },
  "/gun-license/brooklyn": { ask: "What about Brooklyn?", short: "Same rules, fuller homes.", answer: "Everyone 18 or older you live with signs a notarized form. Here’s how to handle that in a shared or multi-family home.", cta: READ },
  "/gun-license/queens": { ask: "What about Queens?", short: "Same rules, longer trips.", answer: "How to fit 18 hours of training around a working week when the city is this spread out.", cta: READ },
  "/gun-license/bronx": { ask: "What about the Bronx?", short: "Same rules, more signatures.", answer: "The slow part is other people’s time. Here’s a practical way to line up your references and a notary.", cta: READ },
  "/gun-license/staten-island": { ask: "What about Staten Island?", short: "Same rules, only a few trips.", answer: "Which steps you have to show up for in person, and everything you can do from home.", cta: READ },

  "/es": { ask: "¿Por dónde empiezo?", short: "Lo esencial, en una página.", answer: "Qué es la licencia de armas de NYC, cómo funciona el proceso y cómo le ayudamos.", cta: "Ver la guía" },
  "/es/requirements": { ask: "¿Qué necesito?", short: "Cuatro cosas, de principio a fin.", answer: "Tener al menos 21 años, tomar 18 horas de capacitación, reunir unas 19 cosas y presentar usted mismo la solicitud.", cta: "Ver la lista completa" },
  "/es/cost": { ask: "¿Cuánto cuesta?", short: `Unos ${ALL_IN} en total.`, answer: "Nuestra tarifa, dos tarifas del gobierno, su clase y un notario. Lo demás lo paga directamente, sin recargos nuestros.", cta: "Ver cada costo" },
  "/es/timeline": { ask: "¿Cuánto tiempo toma?", short: "Unos seis meses.", answer: "Desde una solicitud completa hasta la carta de decisión. Preparar sus documentos va antes, y es la parte que usted controla.", cta: "Ver los plazos" },
  "/es/how-it-works": { ask: "¿Cómo funciona?", short: "Paso a paso.", answer: "Vea qué hacemos nosotros en cada etapa y qué le toca a usted, desde la elegibilidad hasta la decisión.", cta: "Ver el proceso" },
}

/** Drawers come in pairs. These fill the last place when a page lists an odd number. */
const FILLERS = ["/contact", "/faq", "/how-it-works"]

export function nextQuestions(links: { label: string; href: string }[]): (NextQuestion & { href: string })[] {
  const unique = links.filter((link, i) => links.findIndex((other) => other.href === link.href) === i)
  const spanish = unique.some((link) => link.href.startsWith("/es"))
  if (unique.length % 2 && !spanish) {
    const extra = FILLERS.find((href) => unique.every((link) => link.href !== href))
    if (extra) unique.push({ label: "", href: extra })
  }
  return unique.map(({ label, href }) => ({
    href,
    ...(NEXT_QUESTIONS[href] ?? { ask: label, short: "", answer: "", cta: spanish ? "Ver más" : "Read more" }),
  }))
}
