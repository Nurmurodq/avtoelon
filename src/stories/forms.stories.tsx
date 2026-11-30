import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { useState } from "react";

import { PhoneInput } from "@/components/auth/phone-input";
import { BarChart } from "@/components/charts/bar-chart";
import { StatCard } from "@/components/dashboard/page-header";
import { Logo } from "@/components/layout/logo";
import { ChipGroup, FormRow } from "@/components/sell/form-row";
import { Eye } from "lucide-react";

const meta = { title: "Forms & data/Showcase" } satisfies Meta;
export default meta;

export const Phone: StoryObj = {
  render: function PhoneStory() {
    const [v, setV] = useState("901234567");
    return (
      <div className="max-w-sm">
        <FormRow label="Telefon raqami" htmlFor="sb-phone">
          <PhoneInput id="sb-phone" value={v} onValueChange={setV} />
        </FormRow>
      </div>
    );
  },
};

export const Chips: StoryObj = {
  render: function ChipsStory() {
    const [v, setV] = useState<"petrol" | "gas" | "hybrid" | "electric">("petrol");
    return (
      <ChipGroup
        label="Yoqilg‘i"
        value={v}
        onChange={setV}
        options={[
          { value: "petrol", label: "Benzin" },
          { value: "gas", label: "Gaz" },
          { value: "hybrid", label: "Gibrid" },
          { value: "electric", label: "Elektr" },
        ]}
      />
    );
  },
};

export const Statistics: StoryObj = {
  render: () => (
    <div className="max-w-2xl space-y-6">
      <div className="grid gap-4 sm:grid-cols-2">
        <StatCard label="Ko‘rishlar (30 kun)" value="12 480" icon={<Eye className="size-4" />} />
        <StatCard label="Raqam ko‘rishlar" value="384" icon={<Eye className="size-4" />} />
      </div>
      <BarChart
        label="Ko‘rishlar"
        data={Array.from({ length: 14 }, (_, i) => ({
          label: `2026-11-${String(i + 10).padStart(2, "0")}`,
          value: Math.round(20 + 40 * Math.abs(Math.sin(i))),
        }))}
      />
    </div>
  ),
};

export const Brand: StoryObj = {
  render: () => (
    <div className="flex items-center gap-6">
      <Logo />
      <div className="rounded-xl bg-ink p-4">
        <Logo inverted />
      </div>
    </div>
  ),
};
