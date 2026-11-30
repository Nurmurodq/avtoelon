"use client";

import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

import type { VehicleBasicsInput, VehiclePricingInput, VehicleSpecsInput } from "@/lib/validation/vehicle";

export type SellStepKey = "basics" | "specs" | "photos" | "pricing" | "preview";
export const SELL_STEPS: SellStepKey[] = ["basics", "specs", "photos", "pricing", "preview"];

type SellDraftState = {
  vehicleId: string | null;
  number: number | null;
  step: number;
  maxStep: number;
  basics: Partial<VehicleBasicsInput> | null;
  specs: Partial<VehicleSpecsInput> | null;
  pricing: Partial<VehiclePricingInput> | null;
  setVehicle: (vehicleId: string, number: number) => void;
  goTo: (step: number) => void;
  saveValues: (key: "basics" | "specs" | "pricing", values: Record<string, unknown>) => void;
  hydrate: (
    state: Partial<Pick<SellDraftState, "vehicleId" | "number" | "step" | "maxStep" | "basics" | "specs" | "pricing">>,
  ) => void;
  reset: () => void;
};

const empty = { vehicleId: null, number: null, step: 0, maxStep: 0, basics: null, specs: null, pricing: null };

/**
 * Sell-wizard state. Persisted to localStorage so a half-finished listing
 * survives reloads; the draft itself is also saved server-side after each step.
 */
export const useSellDraft = create<SellDraftState>()(
  persist(
    (set) => ({
      ...empty,
      setVehicle: (vehicleId, number) => set({ vehicleId, number }),
      goTo: (step) => set((s) => ({ step, maxStep: Math.max(s.maxStep, step) })),
      saveValues: (key, values) => set({ [key]: values } as Partial<SellDraftState>),
      hydrate: (state) => set({ ...empty, ...state }),
      reset: () => set({ ...empty }),
    }),
    { name: "autosavdo:sell-draft", storage: createJSONStorage(() => localStorage), version: 1 },
  ),
);
