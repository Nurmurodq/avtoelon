"use client";

import { Camera, Loader2 } from "lucide-react";
import { useRef, useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { useErrorMessage } from "@/hooks/use-error-message";
import { prepareImageForUpload } from "@/lib/client-image";

export function ImageUploadButton({
  kind,
  label,
  onUploaded,
}: {
  kind: "avatar" | "dealer-logo" | "dealer-cover";
  label: string;
  onUploaded: (url: string) => void;
}) {
  const ref = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const errorMessage = useErrorMessage();

  async function upload(file: File) {
    setBusy(true);
    const form = new FormData();
    form.set("kind", kind);
    try {
      const blob = await prepareImageForUpload(file, 1600);
      form.set("file", blob, file.name.replace(/\.[^.]+$/, blob === file ? "$&" : ".jpg"));
      const res = await fetch("/api/uploads/media", { method: "POST", body: form });
      const json = (await res.json()) as { ok: boolean; data?: { url: string }; error?: { code: string } };
      if (!json.ok || !json.data) toast.error(errorMessage(json.error ?? { code: "UPLOAD_FAILED" }));
      else onUploaded(json.data.url);
    } catch {
      toast.error(errorMessage({ code: "UPLOAD_FAILED" }));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => ref.current?.click()}>
        {busy ? <Loader2 className="size-4 animate-spin" /> : <Camera className="size-4" />}
        {label}
      </Button>
      <input
        ref={ref}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        className="sr-only"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void upload(f);
          e.target.value = "";
        }}
      />
    </>
  );
}
