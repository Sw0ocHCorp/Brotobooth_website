import { formatEuros } from "../../worker/html";
import type { PricesBody } from "../../worker/offer";

/** Les phrases de l'offre de lancement, sans rien de la page : `prices.ts` les pose à l'écran. */

export const placesLine = (remaining: number): string =>
  remaining === 1 ? "Plus qu'une place à ce prix" : `Plus que ${remaining} places à ce prix`;

/** « dès 150 € · plus que 7 places » : le plus petit prix du palier en cours et ses places, pour la pastille de l'ouverture. */
export function launchSummary({ plans, remaining }: PricesBody): string {
  const lowest = Math.min(...Object.values(plans).map(({ priceCents }) => priceCents));
  return `dès ${formatEuros(lowest)} · ${remaining === 1 ? "plus qu'une place" : `plus que ${remaining} places`}`;
}
