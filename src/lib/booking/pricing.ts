/**
 * Stay pricing: the single source of truth for nights, long-stay discount,
 * tourism tax and total. No `server-only` or form-library import, so server
 * modules and client components can share it.
 */

// Placeholder cap, in EUR per person per night.
const MAX_TOURISM_TAX = 4.5;

export type StayPrice = {
  /** NaN until both dates are chosen; the amounts are then NaN too. */
  nights: number;
  rentalSubtotal: number;
  discount: number;
  tourismTax: number;
  totalPrice: number;
};

function countNights(startDate: string, endDate: string): number {
  // UTC days are always 24 hours. In local time a stay across the autumn clock
  // change counts an extra night, in the guest's browser but not on the server.
  const start = new Date(startDate + "T00:00:00Z");
  const end = new Date(endDate + "T00:00:00Z");
  return (end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24);
}

function calculateTourismTax(
  guestCount: number,
  nights: number,
  pricePerNight: number,
): number {
  const taxPerPersonPerNight = Math.min(
    (pricePerNight / guestCount) * 0.05,
    MAX_TOURISM_TAX,
  );
  return taxPerPersonPerNight * guestCount * nights * 1.1;
}

/** Prices a stay from its dates (YYYY-MM-DD), guest count and nightly price. */
export function priceStay({
  startDate,
  endDate,
  guestCount,
  pricePerNight,
}: {
  startDate: string;
  endDate: string;
  guestCount: number;
  pricePerNight: number;
}): StayPrice {
  const nights = countNights(startDate, endDate);
  const rentalSubtotal = pricePerNight * nights;
  const discount = nights >= 7 ? rentalSubtotal * 0.1 : 0;
  const discountedRental = rentalSubtotal - discount;
  const tourismTax = calculateTourismTax(
    guestCount,
    nights,
    nights > 0 ? discountedRental / nights : pricePerNight,
  );
  return {
    nights,
    rentalSubtotal,
    discount,
    tourismTax,
    totalPrice: discountedRental + tourismTax,
  };
}
