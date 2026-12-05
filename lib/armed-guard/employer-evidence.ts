/** Only show documents the applicant uploaded as loose supporting evidence.
 * Sponsor-owned submissions are deliberately not accessible to the applicant.
 */
export function isApplicantEmployerEvidence(
  document: { req_code: string | null; file_path: string | null },
  clientId: string,
): boolean {
  return document.req_code === null && !!document.file_path &&
    document.file_path.startsWith(`clients/${clientId}/`)
}
