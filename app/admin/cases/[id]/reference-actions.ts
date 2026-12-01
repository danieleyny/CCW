"use server";

import { randomUUID } from "crypto";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireStaff } from "@/lib/auth";
import { logActivity } from "@/lib/activity";
import { validateFile } from "@/lib/files/validator";
import { sniffFileType } from "@/lib/files/magic";
import { recomputeReferenceRequirement } from "@/lib/references/process";
import { createClient } from "@/lib/supabase/server";

const uploadSchema = z.object({
  caseId: z.string().uuid(),
  referenceId: z.string().uuid(),
});

export type StaffReferenceUploadState = {
  ok?: boolean;
  error?: string;
};

/**
 * Attach a notarized letter that staff received outside the reference's public
 * link. The authenticated client keeps RLS as the final authorization boundary.
 */
export async function uploadStaffNotarizedReference(
  _previous: StaffReferenceUploadState,
  formData: FormData,
): Promise<StaffReferenceUploadState> {
  await requireStaff();

  const parsed = uploadSchema.safeParse({
    caseId: formData.get("caseId"),
    referenceId: formData.get("referenceId"),
  });
  if (!parsed.success) return { error: "That reference could not be identified." };

  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) {
    return { error: "Choose the complete notarized letter." };
  }
  const check = validateFile({ name: file.name, size: file.size });
  if (!check.ok) return { error: check.errors[0] ?? "That file cannot be uploaded." };

  const { caseId, referenceId } = parsed.data;
  const supabase = await createClient();
  const [{ data: reference, error: referenceLookupError }, { data: request, error: requestLookupError }] =
    await Promise.all([
      supabase
        .from("character_references")
        .select("id, notarized")
        .eq("id", referenceId)
        .eq("case_id", caseId)
        .maybeSingle(),
      supabase
        .from("reference_requests")
        .select("id, status, revoked_at")
        .eq("reference_id", referenceId)
        .eq("case_id", caseId)
        .maybeSingle(),
    ]);

  if (referenceLookupError || requestLookupError || !reference || !request) {
    return { error: "The matching reference request could not be found." };
  }
  if (reference.notarized || request.status === "notarized") {
    return { error: "This reference is already marked notarized." };
  }
  if (request.revoked_at) return { error: "This reference link was revoked." };
  if (request.status !== "submitted") {
    return { error: "The reference must complete their statement before staff can attach the notarized copy." };
  }

  const [{ data: kase, error: caseError }, { count: existingUploads }] = await Promise.all([
    supabase.from("cases").select("client_id").eq("id", caseId).single(),
    supabase
      .from("reference_request_documents")
      .select("id", { count: "exact", head: true })
      .eq("reference_request_id", request.id),
  ]);
  if (caseError || !kase?.client_id) return { error: "The case could not be found." };
  if ((existingUploads ?? 0) > 0) {
    return { error: "A file is already attached to this reference. Review the existing upload first." };
  }

  const bytes = new Uint8Array(await file.arrayBuffer());
  const sniff = sniffFileType(bytes);
  if (!sniff) return { error: "Upload a valid PDF, JPG, PNG, or HEIC file." };

  const documentId = randomUUID();
  const path = `clients/${kase.client_id}/${documentId}/${check.sanitizedName}`;
  const { error: storageError } = await supabase.storage
    .from("documents")
    .upload(path, bytes, { contentType: sniff.contentType, upsert: false });
  if (storageError) return { error: "The file could not be uploaded. Please try again." };

  const cleanup = async () => {
    await supabase.from("documents").delete().eq("id", documentId);
    await supabase.storage.from("documents").remove([path]);
  };

  const { error: documentError } = await supabase.from("documents").insert({
    id: documentId,
    case_id: caseId,
    client_id: kase.client_id,
    type: "reference_letter",
    status: "pending",
    file_path: path,
    file_name: check.sanitizedName,
    notarized: true,
  });
  if (documentError) {
    await cleanup();
    return { error: "The file uploaded, but it could not be added to the case." };
  }

  const { error: linkError } = await supabase.from("reference_request_documents").insert({
    reference_request_id: request.id,
    document_id: documentId,
    position: 1,
  });
  if (linkError) {
    await cleanup();
    return { error: "The file uploaded, but it could not be linked to this reference." };
  }

  const now = new Date().toISOString();
  const { error: requestError } = await supabase
    .from("reference_requests")
    .update({ status: "notarized", notarized_at: now, document_id: documentId })
    .eq("id", request.id)
    .eq("status", "submitted");
  if (requestError) {
    await cleanup();
    return { error: "The reference could not be finalized. Please try again." };
  }

  const { error: referenceError } = await supabase
    .from("character_references")
    .update({ received: true, notarized: true })
    .eq("id", referenceId)
    .eq("case_id", caseId);
  if (referenceError) {
    await supabase
      .from("reference_requests")
      .update({ status: "submitted", notarized_at: null, document_id: null })
      .eq("id", request.id);
    await cleanup();
    return { error: "The reference could not be finalized. Please try again." };
  }

  await recomputeReferenceRequirement(supabase, caseId);
  await logActivity({
    action: "reference.notarized_uploaded_by_staff",
    caseId,
    clientId: kase.client_id,
    entity: "reference",
    entityId: referenceId,
    detail: { document_id: documentId, file_name: check.sanitizedName },
  });

  revalidatePath(`/admin/cases/${caseId}`);
  revalidatePath("/admin");
  return { ok: true };
}
