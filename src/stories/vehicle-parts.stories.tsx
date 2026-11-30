import type { Meta, StoryObj } from "@storybook/nextjs-vite";

import { Price } from "@/components/vehicles/price";
import { PromoBadges } from "@/components/vehicles/promo-badges";
import { Badge } from "@/components/ui/badge";

const meta = {
  title: "Marketplace/Price",
  component: Price,
  args: { price: 19500, currency: "USD", rate: 12800, locale: "uz", size: "md" },
  argTypes: {
    currency: { control: "inline-radio", options: ["USD", "UZS"] },
    locale: { control: "inline-radio", options: ["uz", "ru", "en"] },
    size: { control: "inline-radio", options: ["sm", "md", "lg"] },
  },
} satisfies Meta<typeof Price>;

export default meta;
type Story = StoryObj<typeof meta>;

export const UsdPrice: Story = {};
export const SumPrice: Story = { args: { price: 245_000_000, currency: "UZS" } };
export const Large: Story = { args: { size: "lg" } };

export const PromotionBadges: StoryObj = {
  render: () => (
    <div className="space-y-3">
      <PromoBadges isFeatured isTop isUrgent />
      <PromoBadges isTop />
      <div className="flex gap-2">
        <Badge variant="success">Faol</Badge>
        <Badge variant="warning">Moderatsiyada</Badge>
        <Badge variant="destructive">Rad etilgan</Badge>
        <Badge variant="info">Sotilgan</Badge>
        <Badge variant="muted">Qoralama</Badge>
      </div>
    </div>
  ),
};
