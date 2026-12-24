import { nextQuestions } from "@/content/next-questions"
import { Drawers } from "./Drawers"

/** The cabinet at the foot of a page: the questions people tend to have next. */
export function NextQuestions({ links }: { links: { label: string; href: string }[] }) {
  const spanish = links.some((link) => link.href.startsWith("/es"))
  return (
    <Drawers
      questions={nextQuestions(links)}
      title={spanish ? "¿Tiene otra pregunta?" : "Got another question?"}
      lead={spanish ? "Abra un cajón para ver la respuesta corta y luego lea la guía." : "Pull a drawer for the short answer, then read the full guide."}
      cardTitle={spanish ? "La respuesta corta" : "The short answer"}
    />
  )
}
