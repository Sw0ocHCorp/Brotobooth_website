import { describe, expect, it } from "vitest";
import { launchSummary } from "../../src/scripts/launch-text";
import { formatEuros } from "../../worker/html";
import type { PricesBody } from "../../worker/offer";

/** Une réponse de `/api/prices` pendant l'offre : `remaining` places, et une formule par prix donné. */
const during = (remaining: number, ...prices: number[]): PricesBody => ({
  tier: "lancement",
  launch: true,
  remaining,
  refillCents: 7500,
  normalRefillCents: 10000,
  plans: Object.fromEntries(prices.map((priceCents, index) => [`formule-${index}`, { priceCents, normalCents: priceCents + 10000 }])),
});

describe("le résumé de l'offre, dans la pastille de l'ouverture", () => {
  it("donne le plus petit prix du palier, quel que soit l'ordre des formules, puis les places", () => {
    expect(launchSummary(during(7, 25000, 15000))).toBe(`dès ${formatEuros(15000)} · plus que 7 places`);
  });

  it("dit une seule place au singulier", () => {
    expect(launchSummary(during(1, 15000))).toBe(`dès ${formatEuros(15000)} · plus qu'une place`);
  });
});
