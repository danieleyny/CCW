# Armed-guard launch: verification and legal-review handoff

Last checked: December 5, 2026. This is an engineering and source-review record,
not legal advice or an attorney approval. Do not sign off rules on an attorney's
behalf. The applicant submits their own application.

## Two distinct processes

1. The NYPD Carry Guard pistol-license application, including the company packet.
2. NYS Department of State security-guard registration or change of status, when
   applicable. A city pistol-license checklist is not a substitute for the state process.

## Primary sources and points for counsel

- [NYPD handgun required-documents checklist](https://licensing.nypdonline.org/app-instruction/requireddocs):
  Carry Guard adds a state-approved 47-hour firearms course certificate, 20-hour
  worksheet, employer letter of necessity and child-support certification to the
  general handgun documents. Verify which general and conditional documents apply
  to each case and whether official instructions have changed.
- [NYPD Carry Guard company application](https://licensing.nypdonline.org/additional-forms/forms-company):
  company information and multiple notarized signatures are requested; the
  authorized signers must complete their own sections. Verify the current form
  and who must sign it for the particular company.
- [NYS DOS guard training requirements](https://dos.ny.gov/security-guard-training-requirements):
  states prerequisites for the 47-hour course and identifies training and potential
  waivers/exemptions. Do not assert that any particular applicant qualifies.
- [NYPD's 2022 adopted rule, §5-09](https://rules.cityofnewyork.us/wp-content/uploads/2022/10/Permanent-Rule-FINAL-12.13.22.pdf):
  describes a written pre-license exemption request and a signed, verified
  instructor statement. Confirm the current rule and the practical sequence with
  the licensing authorities and the training provider; do not promise permission
  to handle a firearm merely because a request has been made.
- [NYS DOS change-of-status form](https://dos.ny.gov/system/files/documents/2026/03/dos-1619-f-security-guard-change-of-status_01.2026.pdf):
  describes the state change-of-status process and its stated supporting material.
  Confirm applicability and any exemptions rather than applying it universally.

## Remaining human sign-off

On December 5, 2026, a read-only production query found 20 active entries across
14 guard/company codes without complete recorded review: SPN-01–SPN-07,
GRD-01–GRD-04, FRM-01, PLE-01 and SCG-01. These are a targeted subset, not a
complete inventory of all rules a specific case may use. The owner has stated an
attorney approved the path; reconcile that approval with the exact current rule
versions and document the real reviewer, date and evidence in `/admin/legal`.
Do not infer the reviewer, date, scope, or approval from this record.

In particular, confirm the correct Carry Guard versus Special Carry Guard route,
all general and employer documents, the 47-hour course/exemption sequence,
reference requirements, and any state-guard registration requirements. The
pre-filing gate must remain closed until applicable requirements and case-level
review are actually satisfied.

## Engineering acceptance

- An employer link and resolved category are required before the system produces
  the application-specific guard checklist. The current staff workflow provisions
  a company representative; applicant self-upload does not itself create a
  representative account or establish sponsorship.
- Applicant-provided copies are supporting evidence. They are not an employer's
  attestation and must not be automatically attached to the sponsor-owned packet.
- Signed payment webhooks and case/payment ownership must control paid access.
  A sandbox checkout does not prove a live transaction. Do not charge a real card
  without the owner's explicit test plan.
- Test signup, sign-in/resumption, payment and delayed webhook states, intake,
  employer linkage, each supported residence branch, uploads, staff review, and
  the final gate. Document which of these were tested against a real sandbox and
  which were tested with fixtures or mocks.
