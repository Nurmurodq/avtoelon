import type { Payment } from "@/db/schema";

/** Storage operations the provider protocols need (implemented with Drizzle in repo.ts, mocked in tests). */
export interface PaymentsRepo {
  findByNumber(number: number): Promise<Payment | null>;
  findByProviderTx(provider: Payment["provider"], txId: string): Promise<Payment | null>;
  update(id: string, patch: Partial<Payment>): Promise<void>;
  /** Marks the payment paid and activates whatever was purchased (idempotent). */
  fulfil(id: string): Promise<void>;
  listByProviderCreateTime(provider: Payment["provider"], from: number, to: number): Promise<Payment[]>;
}
