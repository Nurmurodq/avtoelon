"use client";

import { ChevronLeft, ChevronRight, GripVertical, ImagePlus, Loader2, ShieldCheck, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import { Progress } from "@/components/ui/progress";
import { useErrorMessage } from "@/hooks/use-error-message";
import { cn } from "@/lib/utils";
import { deleteImageAction, reorderImagesAction } from "@/modules/vehicles/actions";

export type UploadedImage = { id: string; urlSm: string; urlLg?: string };
type PendingUpload = { key: string; preview: string; progress: number };

const MAX_EDGE = 2560;

/** Downscales large photos in the browser (faster uploads on mobile networks). */
async function prepareFile(file: File): Promise<Blob> {
  if (file.size < 1.5 * 1024 * 1024) return file;
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, MAX_EDGE / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.88));
    return blob ?? file;
  } catch {
    return file; // e.g. HEIC on browsers that cannot decode it — the server validates.
  }
}

function upload(vehicleId: string, blob: Blob, name: string, onProgress: (p: number) => void) {
  return new Promise<{ ok: true; data: UploadedImage } | { ok: false; error: { code: string } }>((resolve) => {
    const form = new FormData();
    form.set("vehicleId", vehicleId);
    form.set("file", blob, name);
    const xhr = new XMLHttpRequest();
    xhr.open("POST", "/api/uploads/vehicle-image");
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress(Math.round((e.loaded / e.total) * 100));
    xhr.onload = () => {
      try {
        resolve(JSON.parse(xhr.responseText));
      } catch {
        resolve({ ok: false, error: { code: "UPLOAD_FAILED" } });
      }
    };
    xhr.onerror = () => resolve({ ok: false, error: { code: "UPLOAD_FAILED" } });
    xhr.send(form);
  });
}

export function PhotoUploader({
  vehicleId,
  images,
  onImagesChange,
  maxImages,
}: {
  vehicleId: string;
  images: UploadedImage[];
  onImagesChange: (images: UploadedImage[]) => void;
  maxImages: number;
}) {
  const t = useTranslations("sell");
  const errorMessage = useErrorMessage();
  const inputRef = useRef<HTMLInputElement>(null);
  const [pending, setPending] = useState<PendingUpload[]>([]);
  const [dragOver, setDragOver] = useState(false);
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const imagesRef = useRef(images);
  useEffect(() => {
    imagesRef.current = images;
  }, [images]);

  async function handleFiles(fileList: FileList | File[]) {
    const remaining = maxImages - imagesRef.current.length - pending.length;
    const files = Array.from(fileList).filter((f) => f.type.startsWith("image/") || /\.(heic|heif)$/i.test(f.name));
    if (files.length > remaining) toast.warning(t("photosLimit", { max: maxImages }));
    const batch = files.slice(0, Math.max(0, remaining));
    const queue = batch.map((file) => ({ file, key: crypto.randomUUID(), preview: URL.createObjectURL(file) }));
    setPending((p) => [...p, ...queue.map(({ key, preview }) => ({ key, preview, progress: 0 }))]);

    let cursor = 0;
    const worker = async () => {
      while (cursor < queue.length) {
        const item = queue[cursor++]!;
        const blob = await prepareFile(item.file);
        const res = await upload(vehicleId, blob, item.file.name.replace(/\.[^.]+$/, ".jpg"), (progress) =>
          setPending((p) => p.map((x) => (x.key === item.key ? { ...x, progress } : x))),
        );
        setPending((p) => p.filter((x) => x.key !== item.key));
        URL.revokeObjectURL(item.preview);
        if (res.ok) {
          imagesRef.current = [...imagesRef.current, res.data];
          onImagesChange(imagesRef.current);
        } else toast.error(errorMessage(res.error));
      }
    };
    await Promise.all([worker(), worker(), worker()]);
  }

  async function persistOrder(next: UploadedImage[]) {
    onImagesChange(next);
    const res = await reorderImagesAction({ vehicleId, orderedIds: next.map((i) => i.id) });
    if (!res.ok) toast.error(errorMessage(res.error));
  }

  function move(from: number, to: number) {
    if (to < 0 || to >= images.length || from === to) return;
    const next = [...images];
    const [item] = next.splice(from, 1);
    next.splice(to, 0, item!);
    void persistOrder(next);
  }

  async function remove(id: string) {
    const prev = images;
    onImagesChange(images.filter((i) => i.id !== id));
    const res = await deleteImageAction({ imageId: id });
    if (!res.ok) {
      onImagesChange(prev);
      toast.error(errorMessage(res.error));
    }
  }

  const canAdd = images.length + pending.length < maxImages;

  return (
    <div className="space-y-5">
      <div
        onDragOver={(e) => {
          if (e.dataTransfer.types.includes("Files")) {
            e.preventDefault();
            setDragOver(true);
          }
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => {
          if (!e.dataTransfer.files.length) return;
          e.preventDefault();
          setDragOver(false);
          void handleFiles(e.dataTransfer.files);
        }}
        className={cn(
          "flex flex-col items-center justify-center rounded-3xl border-2 border-dashed px-6 py-10 text-center transition-colors",
          dragOver ? "border-primary bg-primary/5" : "border-border bg-muted/40",
          !canAdd && "opacity-50",
        )}
      >
        <span className="grid size-14 place-items-center rounded-2xl bg-primary/10 text-primary">
          <ImagePlus className="size-7" />
        </span>
        <p className="mt-4 font-medium">{t("photosDrop")}</p>
        <p className="mt-1 text-xs text-muted-foreground">
          {t("photosFormats")} · {t("photosLimit", { max: maxImages })}
        </p>
        <button
          type="button"
          disabled={!canAdd}
          onClick={() => inputRef.current?.click()}
          className="mt-5 rounded-xl bg-primary px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-primary/90 disabled:opacity-50"
        >
          {t("photosTitle")}
        </button>
        <input
          ref={inputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp,image/heic,image/heif"
          multiple
          className="sr-only"
          data-testid="photo-input"
          onChange={(e) => {
            if (e.target.files) void handleFiles(e.target.files);
            e.target.value = "";
          }}
        />
      </div>

      <p className="flex items-center gap-2 text-xs text-muted-foreground">
        <ShieldCheck className="size-4 text-emerald-600" />
        {t("photosPrivacy")}
      </p>

      {images.length + pending.length > 0 ? (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {images.map((img, i) => (
            <li
              key={img.id}
              draggable
              onDragStart={() => setDragIndex(i)}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                if (dragIndex !== null) move(dragIndex, i);
                setDragIndex(null);
              }}
              className={cn(
                "group relative aspect-[4/3] overflow-hidden rounded-2xl border bg-muted",
                i === 0 && "ring-2 ring-primary ring-offset-2",
                dragIndex === i && "opacity-50",
              )}
            >
              <Image src={img.urlSm} alt="" fill sizes="240px" className="object-cover" />
              {i === 0 ? (
                <span className="absolute top-2 left-2 rounded-md bg-primary px-2 py-0.5 text-[11px] font-bold text-white">
                  {t("photosCover")}
                </span>
              ) : null}
              <span className="absolute top-2 right-2 hidden cursor-grab rounded-md bg-black/50 p-1 text-white sm:block">
                <GripVertical className="size-4" />
              </span>
              <div className="absolute inset-x-0 bottom-0 flex justify-between gap-1 bg-gradient-to-t from-black/70 to-transparent p-2">
                <div className="flex gap-1">
                  <button
                    type="button"
                    onClick={() => move(i, i - 1)}
                    disabled={i === 0}
                    aria-label={t("photoMoveLeft")}
                    className="grid size-8 place-items-center rounded-lg bg-white/90 text-ink disabled:opacity-40"
                  >
                    <ChevronLeft className="size-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => move(i, i + 1)}
                    disabled={i === images.length - 1}
                    aria-label={t("photoMoveRight")}
                    className="grid size-8 place-items-center rounded-lg bg-white/90 text-ink disabled:opacity-40"
                  >
                    <ChevronRight className="size-4" />
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => void remove(img.id)}
                  aria-label={t("photoRemove")}
                  className="grid size-8 place-items-center rounded-lg bg-white/90 text-destructive"
                >
                  <Trash2 className="size-4" />
                </button>
              </div>
            </li>
          ))}
          {pending.map((p) => (
            <li key={p.key} className="relative aspect-[4/3] overflow-hidden rounded-2xl border bg-muted">
              {/* eslint-disable-next-line @next/next/no-img-element -- local object URL preview */}
              <img src={p.preview} alt="" className="size-full object-cover opacity-50" />
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 p-4">
                <Loader2 className="size-6 animate-spin text-primary" />
                <Progress value={p.progress} className="h-1.5" />
              </div>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
