import { describe, expect, it } from "vitest";

import { containsContactInfo, uzPhone } from "@/lib/validation/common";
import { dealershipSchema, profileSchema } from "@/lib/validation/profile";
import {
  saveDraftSchema,
  searchParamsSchema,
  vehicleBasicsSchema,
  vehiclePricingSchema,
  vehicleSpecsSchema,
} from "@/lib/validation/vehicle";

describe("vehicle schemas", () => {
  it("coerces and validates basics", () => {
    const parsed = vehicleBasicsSchema.parse({
      brandId: "1",
      modelId: "2",
      year: "2021",
      trim: "",
      bodyType: "sedan",
      condition: "used",
    });
    expect(parsed).toEqual({ brandId: 1, modelId: 2, year: 2021, trim: null, bodyType: "sedan", condition: "used" });
    expect(
      vehicleBasicsSchema.safeParse({ brandId: 1, modelId: 2, year: 1900, bodyType: "sedan", condition: "used" })
        .success,
    ).toBe(false);
    expect(
      vehicleBasicsSchema.safeParse({
        brandId: 1,
        modelId: 2,
        year: new Date().getFullYear() + 2,
        bodyType: "sedan",
        condition: "used",
      }).success,
    ).toBe(false);
  });

  it("validates specs incl. optional numbers and VIN", () => {
    const base = {
      fuelType: "petrol",
      transmission: "automatic",
      driveType: "fwd",
      mileageKm: "45000",
      color: "white",
      paintCondition: "original",
      customsCleared: true,
      features: ["abs"],
    };
    const ok = vehicleSpecsSchema.parse({
      ...base,
      engineVolume: "1.5",
      powerHp: "",
      ownersCount: "",
      vin: "xwb4a11bvda123456",
    });
    expect(ok.engineVolume).toBe(1.5);
    expect(ok.powerHp).toBeNull();
    expect(ok.vin).toBe("XWB4A11BVDA123456");
    const badVin = vehicleSpecsSchema.safeParse({ ...base, vin: "IOQ4A11BVDA123456" });
    expect(badVin.success).toBe(false);
    expect(vehicleSpecsSchema.safeParse({ ...base, features: ["teleporter"] }).success).toBe(false);
    expect(vehicleSpecsSchema.safeParse({ ...base, engineVolume: "40" }).success).toBe(false);
  });

  it("normalizes contact phone in pricing", () => {
    const res = vehiclePricingSchema.parse({
      price: "13500",
      currency: "USD",
      isNegotiable: false,
      exchangePossible: true,
      creditAvailable: false,
      description: "",
      regionCode: "tashkent-city",
      city: "",
      contactPhone: "90 123 45 67",
      showPhone: true,
    });
    expect(res.contactPhone).toBe("+998901234567");
    expect(res.description).toBeNull();
    expect(res.asDealership).toBe(false);
  });

  it("requires vehicleId for later draft steps", () => {
    expect(saveDraftSchema.safeParse({ step: "specs", vehicleId: null, data: {} }).success).toBe(false);
  });
});

describe("search params", () => {
  it("parses arrays, csv lists and drops unknown values", () => {
    const p = searchParamsSchema.parse({
      fuel: "petrol,electric,plutonium",
      body: ["sedan"],
      priceMax: "20000",
      page: "3",
      sort: "price_asc",
      seller: "dealer",
    });
    expect(p.fuel).toEqual(["petrol", "electric"]);
    expect(p.body).toEqual(["sedan"]);
    expect(p.priceMax).toBe(20000);
    expect(p.page).toBe(3);
    expect(p.sort).toBe("price_asc");
  });

  it("falls back on invalid input", () => {
    const p = searchParamsSchema.parse({ sort: "drop table", seller: "x", page: "-5", priceMin: "abc" });
    expect(p.sort).toBeUndefined();
    expect(p.seller).toBeUndefined();
    expect(p.page).toBe(1);
    expect(p.priceMin).toBeUndefined();
  });

  it("caps page and keyword length", () => {
    const p = searchParamsSchema.parse({ page: "99999", q: "a".repeat(500) });
    expect(p.page).toBe(500);
    expect(p.q).toHaveLength(100);
  });
});

describe("common validators", () => {
  it("detects contact info in free text", () => {
    expect(containsContactInfo("Qo‘ng‘iroq qiling: 90 123 45 67")).toBe(true);
    expect(containsContactInfo("telegram: t.me/seller")).toBe(true);
    expect(containsContactInfo("Yozing @carseller_uz")).toBe(true);
    expect(containsContactInfo("Mashina 2021-yil, 45000 km yurgan")).toBe(false);
  });

  it("validates uz phones", () => {
    expect(uzPhone.safeParse("+79123456789").success).toBe(false);
  });

  it("validates profile and dealership forms", () => {
    expect(profileSchema.safeParse({ fullName: "A", locale: "uz", emailNotifications: true }).success).toBe(false);
    const d = dealershipSchema.safeParse({
      name: "Premium",
      tin: "12345",
      phone: "+998901234567",
      regionCode: "tashkent-city",
      website: "not a url",
    });
    expect(d.success).toBe(false);
    if (!d.success) {
      const paths = d.error.issues.map((i) => i.path.join("."));
      expect(paths).toContain("tin");
      expect(paths).toContain("website");
    }
  });
});
