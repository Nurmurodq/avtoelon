"use server";

import { z } from "zod";

import { PAYMENT_PROVIDERS } from "@/lib/enums";
import { routing } from "@/i18n/routing";
import { createAction } from "@/server/action";

import { createPromotionCheckout } from "./service";

export const createCheckoutAction = createAction(
  {
    auth: "user",
    rateLimit: "payment",
    schema: z.object({
      vehicleId: z.string().uuid(),
      planId: z.string().uuid(),
      provider: z.enum(PAYMENT_PROVIDERS),
      locale: z.enum(routing.locales),
    }),
  },
  async (input, { user }) => createPromotionCheckout(user, input),
);
