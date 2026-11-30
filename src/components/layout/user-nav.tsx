"use client";

import {
  Bell,
  Building2,
  Heart,
  LayoutDashboard,
  LogOut,
  MessageCircle,
  Settings2,
  ShieldCheck,
  User,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { useTransition } from "react";
import { toast } from "sonner";

import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Skeleton } from "@/components/ui/skeleton";
import { useRealtimeBadges } from "@/components/realtime/use-realtime-badges";
import { useInvalidateSession, useSession } from "@/hooks/use-session";
import { Link, useRouter } from "@/i18n/navigation";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { cn, initials } from "@/lib/utils";

function CountBadge({ count }: { count: number }) {
  if (count <= 0) return null;
  return (
    <span className="absolute -top-1 -right-1 grid h-4.5 min-w-4.5 place-items-center rounded-full bg-primary px-1 text-[10px] font-bold text-white ring-2 ring-background">
      {count > 99 ? "99+" : count}
    </span>
  );
}

export function UserNav({ tone = "default" }: { tone?: "default" | "inverted" }) {
  const t = useTranslations("nav");
  const tAuth = useTranslations("auth");
  const { user, isLoading, unreadMessages, unreadNotifications } = useSession();
  const invalidate = useInvalidateSession();
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  useRealtimeBadges(user?.id);

  const iconClass = cn("relative", tone === "inverted" && "text-white hover:bg-white/10 hover:text-white");

  if (isLoading) return <Skeleton className="size-9 rounded-full" />;

  if (!user) {
    return (
      <Button asChild variant={tone === "inverted" ? "light" : "outline"} size="sm" className="h-9 px-4">
        <Link href="/kirish">
          <User className="size-4" />
          {t("login")}
        </Link>
      </Button>
    );
  }

  function signOut() {
    startTransition(async () => {
      await getSupabaseBrowserClient().auth.signOut();
      await invalidate();
      toast.success(tAuth("loggedOut"));
      router.replace("/");
      router.refresh();
    });
  }

  return (
    <div className="flex items-center gap-1">
      <Button
        asChild
        variant="ghost"
        size="icon"
        className={cn(iconClass, "hidden sm:inline-flex")}
        aria-label={t("messages")}
      >
        <Link href="/kabinet/xabarlar">
          <MessageCircle className="size-5" />
          <CountBadge count={unreadMessages} />
        </Link>
      </Button>
      <Button asChild variant="ghost" size="icon" className={iconClass} aria-label={t("notifications")}>
        <Link href="/kabinet/bildirishnomalar">
          <Bell className="size-5" />
          <CountBadge count={unreadNotifications} />
        </Link>
      </Button>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            className="ml-1 rounded-full ring-offset-2 ring-offset-background outline-none focus-visible:ring-2 focus-visible:ring-ring"
            aria-label={t("profile")}
          >
            <Avatar className="size-9 border border-white/20">
              {user.avatarUrl ? <AvatarImage src={user.avatarUrl} alt="" /> : null}
              <AvatarFallback className="bg-gradient-to-br from-brand-500 to-brand-700 text-sm font-semibold text-white">
                {initials(user.name)}
              </AvatarFallback>
            </Avatar>
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-60">
          <DropdownMenuLabel className="flex flex-col">
            <span className="truncate font-semibold">{user.name ?? user.phone}</span>
            {user.name && user.phone ? (
              <span className="text-xs font-normal text-muted-foreground">{user.phone}</span>
            ) : null}
          </DropdownMenuLabel>
          <DropdownMenuSeparator />
          <DropdownMenuItem asChild>
            <Link href="/kabinet">
              <LayoutDashboard className="size-4" />
              {t("dashboard")}
            </Link>
          </DropdownMenuItem>
          <DropdownMenuItem asChild>
            <Link href="/kabinet/elonlar">
              <Settings2 className="size-4" />
              {t("myListings")}
            </Link>
          </DropdownMenuItem>
          <DropdownMenuItem asChild>
            <Link href="/kabinet/saralanganlar">
              <Heart className="size-4" />
              {t("favorites")}
            </Link>
          </DropdownMenuItem>
          <DropdownMenuItem asChild>
            <Link href="/kabinet/xabarlar">
              <MessageCircle className="size-4" />
              {t("messages")}
              {unreadMessages > 0 ? (
                <span className="ml-auto text-xs font-semibold text-primary">{unreadMessages}</span>
              ) : null}
            </Link>
          </DropdownMenuItem>
          <DropdownMenuItem asChild>
            <Link href="/kabinet/diler">
              <Building2 className="size-4" />
              {t("dealership")}
            </Link>
          </DropdownMenuItem>
          <DropdownMenuItem asChild>
            <Link href="/kabinet/profil">
              <User className="size-4" />
              {t("profile")}
            </Link>
          </DropdownMenuItem>
          {user.isStaff ? (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuItem asChild>
                <Link href="/admin">
                  <ShieldCheck className="size-4" />
                  {t("admin")}
                </Link>
              </DropdownMenuItem>
            </>
          ) : null}
          <DropdownMenuSeparator />
          <DropdownMenuItem onSelect={signOut} disabled={pending} variant="destructive">
            <LogOut className="size-4" />
            {t("logout")}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
