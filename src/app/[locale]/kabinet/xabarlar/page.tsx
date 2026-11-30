import { MessageCircle } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";

import { ConversationList } from "@/components/chat/conversation-list";
import { DashboardSkeleton, PageHeader } from "@/components/dashboard/page-header";
import { getConversations } from "@/modules/messaging/queries";
import { requirePageUser } from "@/server/page-auth";

async function Inbox() {
  const user = await requirePageUser("/kabinet/xabarlar");
  const [t, conversations] = await Promise.all([getTranslations("chat"), getConversations(user.id)]);
  return (
    <>
      <PageHeader title={t("title")} />
      <div className="grid overflow-hidden rounded-2xl border border-border/70 bg-card shadow-card lg:grid-cols-[360px_1fr]">
        <div className="max-h-[78dvh] overflow-y-auto lg:border-r">
          <ConversationList conversations={conversations} userId={user.id} />
        </div>
        <div className="hidden place-items-center p-10 text-center text-muted-foreground lg:grid">
          <div>
            <MessageCircle className="mx-auto size-10 opacity-40" />
            <p className="mt-3 text-sm">{t("selectConversation")}</p>
          </div>
        </div>
      </div>
    </>
  );
}

export default function MessagesPage() {
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <Inbox />
    </Suspense>
  );
}
