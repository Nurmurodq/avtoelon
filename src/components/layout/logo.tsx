import { cn } from "@/lib/utils";

export function Logo({ className, inverted = false }: { className?: string; inverted?: boolean }) {
  return (
    <span
      className={cn("inline-flex items-center gap-2 font-heading text-xl font-extrabold tracking-tight", className)}
    >
      <span
        aria-hidden
        className="relative grid size-8 place-items-center rounded-lg bg-gradient-to-br from-brand-500 to-brand-700 shadow-lg shadow-brand-600/30"
      >
        <svg viewBox="0 0 24 24" className="size-5 text-white" fill="none" stroke="currentColor" strokeWidth="2.2">
          <path d="M3 15.5 5.2 9.6A2 2 0 0 1 7.1 8.3h9.8a2 2 0 0 1 1.9 1.3L21 15.5" strokeLinecap="round" />
          <path d="M2.5 15.5h19v2.2a1 1 0 0 1-1 1h-1.3M5.8 18.7H3.5a1 1 0 0 1-1-1v-2.2" strokeLinecap="round" />
          <circle cx="7.5" cy="18.5" r="1.7" />
          <circle cx="16.5" cy="18.5" r="1.7" />
        </svg>
      </span>
      <span className={inverted ? "text-white" : "text-foreground"}>
        Auto<span className="text-brand-500">Savdo</span>
      </span>
    </span>
  );
}
