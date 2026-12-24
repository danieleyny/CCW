/** The 24 documents a NYC carry application asks for, grouped the way a case moves, each with its citation. */
export const REQUIREMENT_GROUPS: { phase: string; items: { label: string; cite: string }[] }[] = [
  {
    phase: "Identity & residence",
    items: [
      { label: "Government photo ID", cite: "38 RCNY §5-03" },
      { label: "Proof of NYC residence", cite: "38 RCNY §5-03" },
      { label: "Passport-style application photo", cite: "38 RCNY §5-05(b)" },
      { label: "3-year social media history", cite: "38 RCNY §5-03" },
    ],
  },
  {
    phase: "Household & references",
    items: [
      { label: "Four notarized character references", cite: "38 RCNY §5-03(a)(1)" },
      { label: "Cohabitant affidavit — every adult", cite: "38 RCNY §5-02" },
      { label: "Spousal / partner notice", cite: "38 RCNY §5-02" },
    ],
  },
  {
    phase: "Training",
    items: [
      { label: "18-hour training certificate", cite: "Penal Law §400.00(19)" },
      { label: "2-hour live-fire certificate", cite: "Penal Law §400.00(19)" },
      { label: "Written exam, 80%+ passing", cite: "Penal Law §400.00(19)" },
    ],
  },
  {
    phase: "Candor & disclosures",
    items: [
      { label: "Certificate of Disposition — each arrest", cite: "CPL Article 160" },
      { label: "Order-of-protection copies", cite: "38 RCNY §5-03" },
      { label: "Domestic incident reports", cite: "38 RCNY §5-03" },
      { label: "Written explanation — each item", cite: "38 RCNY §5-03" },
    ],
  },
  {
    phase: "Safe & property",
    items: [
      { label: "Gun safe photo — door open", cite: "38 RCNY §5-03" },
      { label: "Gun safe photo — door closed", cite: "38 RCNY §5-03" },
      { label: "Safe-storage acknowledgment", cite: "Penal Law §265.45" },
    ],
  },
  {
    phase: "Fees & affirmations",
    items: [
      { label: "NYPD application fee receipt", cite: "38 RCNY §5-03" },
      { label: "DCJS fingerprint fee", cite: "Executive Law §837" },
      { label: "Affirmation of understanding", cite: "38 RCNY §5-04" },
      { label: "Name-change documentation", cite: "38 RCNY §5-03" },
    ],
  },
  {
    phase: "Special tracks",
    items: [
      { label: "DD-214 (veterans)", cite: "38 RCNY §5-03" },
      { label: "Certificate of good conduct", cite: "Correction Law §703-b" },
      { label: "Out-of-state background form", cite: "38 RCNY §5-03" },
    ],
  },
]
