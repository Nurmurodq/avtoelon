import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import type { ReactElement } from "react";

import messages from "../../messages/uz.json";

export function renderWithProviders(ui: ReactElement, { locale = "uz" as "uz" | "ru" | "en" } = {}) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <NextIntlClientProvider locale={locale} messages={messages} timeZone="Asia/Tashkent">
        {ui}
      </NextIntlClientProvider>
    </QueryClientProvider>,
  );
}
