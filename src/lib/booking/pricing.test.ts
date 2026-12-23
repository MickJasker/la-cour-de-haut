import { afterEach, describe, it, expect, vi } from "vitest";
import { priceStay } from "./pricing";

const stay = (
  endDate: string,
  over: { guestCount?: number; pricePerNight?: number } = {},
) =>
  priceStay({
    startDate: "2027-07-01",
    endDate,
    guestCount: 2,
    pricePerNight: 100,
    ...over,
  });

describe("priceStay", () => {
  it("prices 7 nights at €100 for 2 guests at €664.65", () => {
    const price = stay("2027-07-08");

    expect(price.nights).toBe(7);
    expect(price.rentalSubtotal).toBeCloseTo(700);
    expect(price.discount).toBeCloseTo(70);
    expect(price.tourismTax).toBeCloseTo(34.65);
    expect(price.totalPrice).toBeCloseTo(664.65);
  });

  it("gives no discount below 7 nights", () => {
    const price = stay("2027-07-07");

    expect(price.nights).toBe(6);
    expect(price.discount).toBe(0);
    expect(price.tourismTax).toBeCloseTo(33);
    expect(price.totalPrice).toBeCloseTo(633);
  });

  it("gives 10% on stays longer than 7 nights", () => {
    expect(stay("2027-07-15", { pricePerNight: 150 }).discount).toBeCloseTo(
      210,
    );
  });

  it("taxes the discounted nightly rate", () => {
    // €135 a night after discount: 5% × 7 nights × 1.1
    const price = stay("2027-07-08", { pricePerNight: 150 });

    expect(price.tourismTax).toBeCloseTo(51.975);
    expect(price.totalPrice).toBeCloseTo(996.975);
  });

  it("caps the tourism tax at €4.50 per person per night", () => {
    const price = stay("2027-07-03", { guestCount: 1, pricePerNight: 400 });

    expect(price.tourismTax).toBeCloseTo(9.9);
    expect(price.totalPrice).toBeCloseTo(809.9);
  });

  it("counts nights across a month boundary", () => {
    expect(stay("2027-08-02").nights).toBe(32);
  });

  it.each([
    ["no dates", "", ""],
    ["only an arrival date", "2027-07-01", ""],
  ])("has no nights with %s", (_case, startDate, endDate) => {
    const { nights } = priceStay({
      startDate,
      endDate,
      guestCount: 2,
      pricePerNight: 100,
    });

    expect(nights).toBeNaN();
  });

  describe("in a timezone with daylight saving", () => {
    afterEach(() => {
      vi.unstubAllEnvs();
    });

    it.each([
      ["back", "2027-10-28", "2027-11-03"],
      ["forward", "2027-03-25", "2027-03-31"],
    ])("counts 6 nights when the clocks go %s", (_case, startDate, endDate) => {
      vi.stubEnv("TZ", "Europe/Paris");

      const price = priceStay({
        startDate,
        endDate,
        guestCount: 2,
        pricePerNight: 100,
      });

      expect(price.nights).toBe(6);
      expect(price.totalPrice).toBeCloseTo(633);
    });
  });
});
