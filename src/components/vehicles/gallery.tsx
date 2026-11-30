"use client";

import { ChevronLeft, ChevronRight, Expand, X } from "lucide-react";
import { useTranslations } from "next-intl";
import Image from "next/image";
import { useCallback, useEffect, useState } from "react";

import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

type GalleryImage = {
  id: string;
  urlLg: string;
  urlSm: string;
  width: number;
  height: number;
  blurDataUrl: string | null;
};

export function Gallery({ images, title }: { images: GalleryImage[]; title: string }) {
  const t = useTranslations("vehicle");
  const tc = useTranslations("common");
  const [index, setIndex] = useState(0);
  const [open, setOpen] = useState(false);
  const count = images.length;

  const go = useCallback((delta: number) => setIndex((i) => (i + delta + count) % count), [count]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!open) return;
      if (e.key === "ArrowRight") go(1);
      if (e.key === "ArrowLeft") go(-1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, go]);

  if (count === 0) {
    return (
      <div className="grid aspect-[16/10] place-items-center rounded-3xl bg-muted text-muted-foreground">
        {t("noPhoto")}
      </div>
    );
  }
  const current = images[index]!;

  return (
    <div className="space-y-3">
      <div className="group relative aspect-[16/10] overflow-hidden rounded-3xl bg-ink">
        <Image
          key={current.id}
          src={current.urlLg}
          alt={`${title} — ${index + 1}/${count}`}
          fill
          priority={index === 0}
          sizes="(min-width: 1024px) 66vw, 100vw"
          placeholder={current.blurDataUrl ? "blur" : "empty"}
          blurDataURL={current.blurDataUrl ?? undefined}
          className="object-cover"
        />
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="absolute inset-0 cursor-zoom-in"
          aria-label={t("galleryOpen")}
        />
        <span className="pointer-events-none absolute right-4 bottom-4 inline-flex items-center gap-1.5 rounded-lg bg-black/60 px-2.5 py-1 text-xs font-medium text-white">
          <Expand className="size-3.5" />
          {index + 1} / {count}
        </span>
        {count > 1 ? (
          <>
            <button
              type="button"
              onClick={() => go(-1)}
              aria-label={t("galleryPrev")}
              className="absolute top-1/2 left-4 grid size-11 -translate-y-1/2 place-items-center rounded-full bg-white/90 text-ink shadow-lg transition hover:bg-white sm:opacity-0 sm:group-hover:opacity-100"
            >
              <ChevronLeft className="size-5" />
            </button>
            <button
              type="button"
              onClick={() => go(1)}
              aria-label={t("galleryNext")}
              className="absolute top-1/2 right-4 grid size-11 -translate-y-1/2 place-items-center rounded-full bg-white/90 text-ink shadow-lg transition hover:bg-white sm:opacity-0 sm:group-hover:opacity-100"
            >
              <ChevronRight className="size-5" />
            </button>
          </>
        ) : null}
      </div>

      {count > 1 ? (
        <div className="flex [scrollbar-width:thin] gap-2 overflow-x-auto pb-1">
          {images.map((img, i) => (
            <button
              key={img.id}
              type="button"
              onClick={() => setIndex(i)}
              aria-label={`${i + 1}`}
              aria-current={i === index}
              className={cn(
                "relative aspect-[4/3] w-24 shrink-0 overflow-hidden rounded-xl ring-offset-2 transition",
                i === index ? "ring-2 ring-primary" : "opacity-70 hover:opacity-100",
              )}
            >
              <Image src={img.urlSm} alt="" fill sizes="96px" className="object-cover" />
            </button>
          ))}
        </div>
      ) : null}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent
          showCloseButton={false}
          className="max-w-[min(96vw,1400px)] border-0 bg-black p-0 sm:max-w-[min(96vw,1400px)]"
        >
          <DialogTitle className="sr-only">{title}</DialogTitle>
          <div className="relative aspect-[16/10] w-full">
            <Image src={current.urlLg} alt={title} fill sizes="96vw" className="object-contain" />
          </div>
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="absolute top-3 right-3 grid size-10 place-items-center rounded-full bg-white/10 text-white hover:bg-white/20"
            aria-label={tc("close")}
          >
            <X className="size-5" />
          </button>
          {count > 1 ? (
            <>
              <button
                type="button"
                onClick={() => go(-1)}
                aria-label={t("galleryPrev")}
                className="absolute top-1/2 left-3 grid size-12 -translate-y-1/2 place-items-center rounded-full bg-white/10 text-white hover:bg-white/20"
              >
                <ChevronLeft className="size-6" />
              </button>
              <button
                type="button"
                onClick={() => go(1)}
                aria-label={t("galleryNext")}
                className="absolute top-1/2 right-3 grid size-12 -translate-y-1/2 place-items-center rounded-full bg-white/10 text-white hover:bg-white/20"
              >
                <ChevronRight className="size-6" />
              </button>
            </>
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}
