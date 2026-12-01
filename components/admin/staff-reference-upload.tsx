"use client";

import { useActionState, useRef } from "react";
import { Upload } from "lucide-react";
import {
  uploadStaffNotarizedReference,
  type StaffReferenceUploadState,
} from "@/app/admin/cases/[id]/reference-actions";
import { Button } from "@/components/ui/button";

const initialState: StaffReferenceUploadState = {};

export function StaffReferenceUpload({
  caseId,
  referenceId,
}: {
  caseId: string;
  referenceId: string;
}) {
  const formRef = useRef<HTMLFormElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [state, action, pending] = useActionState(uploadStaffNotarizedReference, initialState);

  return (
    <form ref={formRef} action={action} className="flex flex-col items-end gap-1">
      <input type="hidden" name="caseId" value={caseId} />
      <input type="hidden" name="referenceId" value={referenceId} />
      <input
        ref={inputRef}
        className="sr-only"
        type="file"
        name="file"
        accept="application/pdf,image/jpeg,image/png,image/heic,image/heif"
        required
        onChange={(event) => {
          if (event.currentTarget.files?.length) formRef.current?.requestSubmit();
        }}
      />
      <Button
        type="button"
        size="sm"
        variant="outline"
        disabled={pending}
        onClick={() => inputRef.current?.click()}
      >
        <Upload className="size-3" /> {pending ? "Uploading…" : "Attach notarized letter"}
      </Button>
      {state.error && <p className="max-w-56 text-right text-xs text-danger">{state.error}</p>}
    </form>
  );
}
