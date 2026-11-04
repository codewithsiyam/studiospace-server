import { hoursBetween, roundMoney } from "./date-time.js";

export interface PricingBreakdown {
  durationHours: number;
  hourlyRate: number;
  rentalSubtotal: number;
  securityDeposit: number;
  estimatedTotal: number;
}

/** Always computed on the server from the studio's stored rate. The browser never supplies a price. No payment is collected. */
export function calculatePricing(startAt: Date, endAt: Date, hourlyRate: number, securityDeposit: number): PricingBreakdown {
  const durationHours = hoursBetween(startAt, endAt);
  const rentalSubtotal = roundMoney(durationHours * hourlyRate);
  return {
    durationHours,
    hourlyRate,
    rentalSubtotal,
    securityDeposit,
    estimatedTotal: roundMoney(rentalSubtotal + securityDeposit),
  };
}
