import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { ChatThread } from "@/components/chat/chat-thread";
import { ConversationList } from "@/components/chat/conversation-list";
import { DashboardSkeleton, PageHeader } from "@/components/dashboard/page-header";
import { getConversations, getMessages } from "@/modules/messaging/queries";
import { requirePageUser } from "@/server/page-auth";

async function Thread({ params }: { params: PageProps<"/[locale]/kabinet/xabarlar/[id]">["params"] }) {
  const { id } = await params;
  const user = await requirePageUser(`/kabinet/xabarlar/${id}`);
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const [t, conversations] = await Promise.all([getTranslations("chat"), getConversations(user.id)]);
  const conversation = conversations.find((c) => c.id === id);
  if (!conversation) notFound();
  const messages = await getMessages(user.id, id);
  return (
    <>
      <PageHeader title={t("title")} />
      <div className="grid overflow-hidden rounded-2xl border border-border/70 bg-card shadow-card lg:grid-cols-[360px_1fr]">
        <div className="hidden max-h-[78dvh] overflow-y-auto border-r lg:block">
          <ConversationList conversations={conversations} activeId={id} userId={user.id} />
        </div>
        <ChatThread key={id} conversation={conversation} userId={user.id} initialMessages={messages} />
      </div>
    </>
  );
}

export default function ConversationPage({ params }: PageProps<"/[locale]/kabinet/xabarlar/[id]">) {
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <Thread params={params} />
    </Suspense>
  );
}
