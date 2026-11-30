import { fireEvent, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";

import { formatNational, PhoneInput } from "@/components/auth/phone-input";
import { BarChart } from "@/components/charts/bar-chart";
import { ChipGroup } from "@/components/sell/form-row";
import { Price } from "@/components/vehicles/price";
import { PromoBadges } from "@/components/vehicles/promo-badges";

import { renderWithProviders } from "./render";

describe("Price", () => {
  it("shows the listing currency with an approximate conversion", () => {
    const { container } = renderWithProviders(<Price price={13500} currency="USD" rate={12800} locale="uz" />);
    // Prices use non-breaking spaces so they never wrap mid-number.
    expect(container.textContent).toContain("$13\u00A0500");
    expect(container.textContent).toContain("172,8\u00A0mln\u00A0so‘m");
  });

  it("converts UZS prices to USD", () => {
    const { container } = renderWithProviders(<Price price={256_000_000} currency="UZS" rate={12800} locale="uz" />);
    expect(container.textContent).toContain("≈ $20\u00A0000");
  });
});

describe("PromoBadges", () => {
  it("renders only active promotions", () => {
    renderWithProviders(<PromoBadges isFeatured isUrgent />);
    expect(screen.getByText("VIP")).toBeInTheDocument();
    expect(screen.getByText("Shoshilinch")).toBeInTheDocument();
    expect(screen.queryByText("TOP")).not.toBeInTheDocument();
  });

  it("renders nothing without promotions", () => {
    const { container } = renderWithProviders(<PromoBadges />);
    expect(container).toBeEmptyDOMElement();
  });
});

describe("PhoneInput", () => {
  it("formats national digits and strips a pasted country code", async () => {
    const onChange = vi.fn();
    function Wrapper() {
      const [v, setV] = useState("");
      return (
        <PhoneInput
          aria-label="phone"
          value={v}
          onValueChange={(d) => {
            setV(d);
            onChange(d);
          }}
        />
      );
    }
    renderWithProviders(<Wrapper />);
    const input = screen.getByLabelText("phone");
    await userEvent.type(input, "901234567");
    expect(input).toHaveValue("90 123 45 67");
    fireEvent.change(input, { target: { value: "+998 93 555 00 11" } });
    expect(onChange).toHaveBeenLastCalledWith("935550011");
    expect(formatNational("9012")).toBe("90 12");
  });
});

describe("ChipGroup", () => {
  it("is an accessible radio group", async () => {
    const onChange = vi.fn();
    renderWithProviders(
      <ChipGroup
        label="Fuel"
        value="petrol"
        onChange={onChange}
        options={[
          { value: "petrol", label: "Benzin" },
          { value: "diesel", label: "Dizel" },
        ]}
      />,
    );
    expect(screen.getByRole("radiogroup", { name: "Fuel" })).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: "Benzin" })).toHaveAttribute("aria-checked", "true");
    await userEvent.click(screen.getByRole("radio", { name: "Dizel" }));
    expect(onChange).toHaveBeenCalledWith("diesel");
  });
});

describe("BarChart", () => {
  it("exposes data to assistive technology", () => {
    renderWithProviders(
      <BarChart
        label="Views"
        data={[
          { label: "2026-11-01", value: 5 },
          { label: "2026-11-02", value: 12 },
        ]}
      />,
    );
    expect(screen.getByRole("img", { name: "Views" })).toBeInTheDocument();
    expect(screen.getByRole("table")).toHaveTextContent("12");
  });
});
