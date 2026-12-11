const CENTS_PER_UNIT = 100;

export const toCents = (amount: number): number => Math.round(amount * CENTS_PER_UNIT);

export const fromCents = (cents: number): number => cents / CENTS_PER_UNIT;
