import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { Plus, Search } from "lucide-react";

import { Button } from "@/components/ui/button";

const meta = {
  title: "Design system/Button",
  component: Button,
  args: { children: "E’lon joylash" },
  argTypes: {
    variant: {
      control: "select",
      options: ["default", "outline", "secondary", "ghost", "destructive", "link", "ink", "light"],
    },
    size: { control: "select", options: ["xs", "sm", "default", "lg"] },
  },
} satisfies Meta<typeof Button>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Primary: Story = {};
export const WithIcon: Story = {
  args: {
    children: (
      <>
        <Plus className="size-4" />
        E’lon joylash
      </>
    ),
  },
};
export const Large: Story = {
  args: {
    size: "lg",
    children: (
      <>
        <Search className="size-4" />
        Avtomobil qidirish
      </>
    ),
  },
};
export const Variants: Story = {
  render: () => (
    <div className="flex flex-wrap gap-3">
      <Button>Default</Button>
      <Button variant="outline">Outline</Button>
      <Button variant="secondary">Secondary</Button>
      <Button variant="ghost">Ghost</Button>
      <Button variant="destructive">Destructive</Button>
      <Button variant="ink">Ink</Button>
      <div className="rounded-xl bg-ink p-3">
        <Button variant="light">Light</Button>
      </div>
    </div>
  ),
};
