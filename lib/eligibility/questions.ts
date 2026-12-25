/** The six questions of the eligibility check, and what each answer means. */
import type { FACTS } from "@/content/facts";

export type Explain = { headline: string; body: string; factKey: keyof typeof FACTS };
export type Answer = {
  value: string;
  label: string;
  /** Only where the answer needs explaining. */
  desc?: string;
  flag?: "ineligible" | "review";
  track?: string;
  explain?: Explain;
};
export type Question = {
  key: string;
  rail: string;
  prompt: string;
  note: string;
  options: Answer[];
};
export type QuizStatus = "likely" | "review" | "ineligible";

export const QUESTIONS: Question[] = [
  {
    key: "age",
    rail: "Age",
    prompt: "Are you 21 years of age or older?",
    note: "New York requires every handgun-license applicant to be at least 21.",
    options: [
      { value: "yes", label: "Yes, I'm 21 or older" },
      {
        value: "no",
        label: "No, I'm under 21",
        flag: "ineligible",
        explain: {
          headline: "You must be 21 to apply",
          body: "New York requires handgun-license applicants to be at least 21 years old, and there isn't a version of the application for someone younger. This one's simply a matter of time — reach back out when you're eligible and we'll be ready to help.",
          factKey: "age",
        },
      },
    ],
  },
  {
    key: "location",
    rail: "Location",
    prompt: "Where are you based?",
    note: "This tells us which license track fits you.",
    options: [
      {
        value: "resident",
        label: "I live in one of the five boroughs",
        track: "resident",
      },
      {
        value: "business",
        label: "I own or run a business in NYC",
        desc: "Your business is based in the city, even if you live elsewhere.",
        track: "business",
      },
      {
        value: "non_resident",
        label: "I live outside NYC (Special Carry)",
        desc: "You live elsewhere in New York and hold a county license.",
        track: "non_resident",
      },
    ],
  },
  {
    key: "training",
    rail: "Training",
    prompt: "Have you completed the 16 + 2 hour CCIA training?",
    note: "16 hours in the classroom, plus 2 hours of live fire, dated within 6 months of when you file.",
    options: [
      {
        value: "done",
        label: "Yes, I’ve completed it",
      },
      {
        value: "planning",
        label: "I’m planning to",
      },
      {
        value: "not_yet",
        label: "Not yet, I’ll need a class",
        desc: "We can help you book one.",
      },
    ],
  },
  {
    key: "convictions",
    rail: "Record",
    prompt: "Do you have any felony or disqualifying convictions?",
    note: "Some convictions can affect an application. Whether yours does is a legal question.",
    options: [
      {
        value: "none",
        label: "No, nothing that disqualifies me",
      },
      {
        value: "yes",
        label: "Yes, I have a conviction",
        desc: "We’ll connect you with a confidential attorney review.",
        flag: "review",
        explain: {
          headline: "This is a question for a lawyer",
          body: "A felony or “serious offense” conviction can affect a handgun-license application — but whether a specific record actually disqualifies you is a legal judgment, and only a New York-licensed attorney can make it for your situation. This isn't a denial, and we won't guess. We can't give legal advice; we can connect you with someone who can, confidentially.",
          factKey: "disqualifyingConvictions",
        },
      },
    ],
  },
  {
    key: "history",
    rail: "History",
    prompt: "Any disqualifying mental-health or restraining-order history?",
    note: "Certain history can affect eligibility. A licensed attorney can tell you if yours does.",
    options: [
      { value: "none", label: "No, none that applies" },
      {
        value: "yes",
        label: "Yes, I have history to discuss",
        desc: "We’ll connect you with a confidential attorney review.",
        flag: "review",
        explain: {
          headline: "Let's talk this through first",
          body: "Certain mental-health or restraining-order history can affect eligibility. Whether yours does is a legal question we aren't allowed to answer — a licensed attorney can. This isn't a decision; it's a reason to review your options confidentially before you spend a dollar.",
          factKey: "mentalHealthCriteria",
        },
      },
    ],
  },
  {
    key: "storage",
    rail: "Storage",
    prompt: "Do you have a gun safe for secure storage?",
    note: "Photos of your safe, door open and closed, are part of the application.",
    options: [
      { value: "yes", label: "Yes, I have a safe" },
      { value: "will", label: "Not yet, I’ll get one" },
    ],
  },
];

export function normalizeAnswers(saved: Record<string, { value?: string }>): Record<string, Answer> {
  const normalized: Record<string, Answer> = {};
  for (const question of QUESTIONS) {
    const value = saved[question.key]?.value;
    const answer = question.options.find((option) => option.value === value);
    if (answer) normalized[question.key] = answer;
  }
  return normalized;
}

export function getStatus(answers: Record<string, Answer>): QuizStatus {
  return Object.values(answers).find((answer) => answer.flag)?.flag ?? "likely";
}
