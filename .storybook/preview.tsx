import type { Preview } from "@storybook/nextjs-vite";
import { NextIntlClientProvider } from "next-intl";

import messages from "../messages/uz.json";
import "../src/app/globals.css";

const preview: Preview = {
  parameters: {
    layout: "padded",
    controls: { expanded: true },
    a11y: { test: "error" },
    nextjs: { appDirectory: true },
  },
  decorators: [
    (Story) => (
      <NextIntlClientProvider locale="uz" messages={messages} timeZone="Asia/Tashkent">
        <div style={{ fontFamily: "Inter, system-ui, sans-serif" }}>
          <Story />
        </div>
      </NextIntlClientProvider>
    ),
  ],
};

export default preview;
