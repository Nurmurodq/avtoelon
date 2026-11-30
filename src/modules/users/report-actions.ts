"use server";

import { z } from "zod";

import { withUser } from "@/db";
import { reportReason, reports, reportTarget } from "@/db/schema";
import { optionalText } from "@/lib/validation/common";
import { createAction } from "@/server/action";

export const createReportAction = createAction(
  {
    auth: "user",
    rateLimit: "report",
    honeypotField: "website",
    schema: z.object({
      targetType: z.enum(reportTarget.enumValues),
      targetId: z.string().uuid(),
      reason: z.enum(reportReason.enumValues),
      details: optionalText(1000),
      website: z.string().optional(),
    }),
  },
  async (input, { user }) => {
    try {
      await withUser(user.id, (tx) =>
        tx.insert(reports).values({
          reporterId: user.id,
          targetType: input.targetType,
          targetId: input.targetId,
          reason: input.reason,
          details: input.details,
        }),
      );
    } catch (error) {
      // Duplicate open report from the same user → treat as success (idempotent).
      const code = ((error as { cause?: { code?: string } }).cause ?? (error as { code?: string }))?.code;
      if (code === "23505") return { duplicate: true };
      throw error;
    }
    return { duplicate: false };
  },
);

