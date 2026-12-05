/** Private armed-guard enrollment copy. Confirm agency requirements before filing. */
export const readinessQuestions = [
  { title: "My NYS security guard registration is current", detail: "Including applicable annual in-service training" },
  { title: "My employer has an NYPD gun custodian", detail: "Ask your supervisor about the employer documents for a Carry Guard application" },
  { title: "I live in one of the five boroughs", detail: "Live elsewhere? Ask us to confirm the appropriate category and existing-license requirements." },
  { title: "I understand this is a work-related license", detail: "It is restricted to the conditions of the license; it is not a personal concealed carry license." },
] as const

export const pathSteps = [
  { number: "01", issuer: "NYS Department of State", title: "Security guard registration", body: "Check that your guard registration and applicable training are current.", help: "Organizing your existing records" },
  { number: "02", issuer: "NYPD License Division", title: "Carry Guard license", body: "The handgun application requires documentation from your employer's gun custodian. Agency timing varies.", help: "Checklist and document preparation" },
  { number: "03", issuer: "NYS-approved school", title: "47-hour firearms course", body: "New York generally requires a valid NYS pistol permit and security guard registration to enroll. Confirm any waiver or exception with the agency and school.", help: "Understanding the next training step" },
  { number: "04", issuer: "NYS Department of State", title: "Armed guard registration", body: "Apply for the change of status with the required training certificate, unless an applicable exception applies.", help: "Organizing change-of-status paperwork" },
  { number: "05", issuer: "Ongoing", title: "Annual training", body: "Applicable in-service and firearms courses must be kept current. Confirm your requirements and due dates with the State.", help: "Keeping your records organized" },
] as const

export const gatherGroups = [
  { heading: "From you", items: ["Photo identification and residence records", "Driving history records, as requested", "Household, safeguard and disclosure information", "Character references, as required for your application", "Current guard registration and training records"] },
  { heading: "From your employer", items: ["The designated NYPD gun custodian's details", "Employer documentation supporting the application", "Company forms and certifications, as applicable", "The agency license and employment information, if requested"] },
  { heading: "Confirm for your path", items: ["Applicable reference and document requirements", "Training prerequisites and any applicable waiver", "The correct category for your residence and existing licenses"] },
] as const

export const included = [
  { title: "A clear checklist", body: "We help organize the next steps and documents for the category confirmed after intake." },
  { title: "Preparation support", body: "We organize information you provide and review documents for completeness and inconsistencies." },
  { title: "Employer paperwork", body: "We help identify the documents needed from your employer and coordinate the information you authorize us to request." },
  { title: "Organized uploads", body: "We help label and organize your documents and guide you through the portal while you remain in control." },
  { title: "A place to track progress", body: "Your workspace keeps your application information and next steps together." },
] as const

export const onlyYou = [
  { title: "Answer, sign and submit", body: "You control your account, answers, attestations and final submission." },
  { title: "Attend required appointments", body: "Complete fingerprints, training and any interview when required." },
  { title: "Pay agency and course fees", body: "Government, fingerprint and training fees are separate from our service fee." },
] as const

export const faqs = [
  { question: "What should I check before I pay?", answer: "Ask your employer whether it has an NYPD gun custodian and can provide the required company documents. If the answer is no or you're unsure, contact us first.", link: "/contact", linkText: "Contact us" },
  { question: "How long does it take?", answer: "Timing varies by the agency, your circumstances and the training schedule. We do not control agency decisions or processing times." },
  { question: "When can I take the 47-hour course?", answer: "The State generally requires a valid NYS pistol permit and guard registration to enroll. Ask the agency and your approved school about current prerequisites and any applicable waiver or exception." },
  { question: "What happens after I pay?", answer: "You'll begin intake. Our team reviews the information you provide and the appropriate application category before preparing the checklist." },
  { question: "Can my employer see my private information?", answer: "Your employer does not receive access to your private case information merely because you enroll. We coordinate information with your authorization." },
  { question: "Who decides whether a license is issued?", answer: "The licensing authorities make their own decisions. Our service helps you prepare and organize; you review and submit your own application." },
] as const

export const officialSources = [
  { label: "NYPD license guide", href: "https://www.nyc.gov/html/nypd/downloads/pdf/permits/Pistol_License_Application_Guide.pdf" },
  { label: "NYS guard training requirements", href: "https://dos.ny.gov/security-guard-training-requirements" },
  { label: "NYS change-of-status form", href: "https://dos.ny.gov/system/files/documents/2026/03/dos-1619-f-security-guard-change-of-status_01.2026.pdf" },
] as const
