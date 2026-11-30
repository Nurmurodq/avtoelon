import { Search } from "lucide-react";

import { Input } from "@/components/ui/input";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/utils";

export function AdminSearch({
  action,
  defaultValue,
  placeholder,
  hidden,
}: {
  action: string;
  defaultValue?: string;
  placeholder: string;
  hidden?: Record<string, string>;
}) {
  return (
    <form action={action} method="get" className="relative w-full sm:w-72" role="search">
      {Object.entries(hidden ?? {}).map(([k, v]) => (
        <input key={k} type="hidden" name={k} value={v} />
      ))}
      <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
      <Input
        name="q"
        defaultValue={defaultValue}
        placeholder={placeholder}
        className="bg-card pl-9"
        aria-label={placeholder}
      />
    </form>
  );
}

export function FilterTabs({
  items,
  active,
}: {
  items: { href: string; label: string; value: string }[];
  active: string;
}) {
  return (
    <div className="flex gap-1 overflow-x-auto rounded-xl bg-card p-1 shadow-card">
      {items.map((i) => (
        <Link
          key={i.value}
          href={i.href}
          className={cn(
            "shrink-0 rounded-lg px-3 py-1.5 text-sm font-medium",
            active === i.value ? "bg-ink text-white" : "text-muted-foreground hover:text-foreground",
          )}
        >
          {i.label}
        </Link>
      ))}
    </div>
  );
}

export function AdminCard({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <div className={cn("overflow-hidden rounded-2xl border border-border/70 bg-card shadow-card", className)}>
      {children}
    </div>
  );
}
