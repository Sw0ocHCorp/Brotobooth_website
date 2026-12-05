import { formatEuros } from "../../worker/html";
import { normalTier, offer, pricesBody, type PricesBody } from "../../worker/offer";
import { launchSummary, placesLine } from "./launch-text";

export { launchSummary, placesLine };

/**
 * Les prix du moment, lus sur `GET /api/prices` : l'accueil les pose sur la carte du BrotoBooth, la réservation sur ses
 * choix de formule. `applyPrices` ne connaît que des attributs (`data-launch`, `data-launch-summary`, `data-places`,
 * `data-gauge`, `data-plan` avec un `data-amount` dedans, `data-refill`), jamais la page qui l'appelle. Chaque texte est
 * posé par `textContent`.
 */

/** La réponse de `/api/prices`, ou `null` sur toute erreur : la page garde alors ses prix normaux. `fresh` ignore le cache. */
export async function fetchPrices(fresh = false): Promise<PricesBody | null> {
  try {
    const response = await fetch("/api/prices", fresh ? { cache: "no-cache" } : undefined);
    return response.status === 200 ? ((await response.json()) as PricesBody) : null;
  } catch {
    return null;
  }
}

/** « Plus que **7** places à ce prix » : la phrase de `placesLine`, son nombre mis en valeur (`<b>`). */
function showPlaces(places: Element, remaining: number): void {
  const [before, after] = placesLine(remaining).split(String(remaining));
  if (after === undefined) return void (places.textContent = before);
  const count = document.createElement("b");
  count.textContent = String(remaining);
  places.replaceChildren(before, count, after);
}

/** Au-delà, les segments deviendraient trop fins pour se compter : la jauge se tait, la phrase des places suffit. */
const GAUGE_MAX_PLACES = 20;

/**
 * La jauge du palier : un segment par place, les `remaining` premières allumées, les places prises éteintes (`.taken`).
 * `--at`, de 0 à 1, dit à chaque segment où il se trouve dans le dégradé. Vide sans palier limité.
 */
function showGauge(gauge: HTMLElement, places: number | undefined, remaining: number | null): void {
  if (places === undefined || remaining === null || places < 2 || places > GAUGE_MAX_PLACES) return gauge.replaceChildren();
  gauge.replaceChildren(
    ...Array.from({ length: places }, (_, index) => {
      const segment = document.createElement("i");
      segment.style.setProperty("--at", String(index / (places - 1)));
      segment.classList.toggle("taken", index >= remaining);
      return segment;
    }),
  );
}

/** Un élément `tag` dont le lecteur d'écran entend d'abord `spoken`, que l'écran tait, puis `shown`. */
function said(tag: "s" | "span", spoken: string, shown: string): HTMLElement {
  const element = document.createElement(tag);
  const hidden = document.createElement("span");
  hidden.className = "sr-only";
  hidden.textContent = spoken;
  element.append(hidden, shown);
  return element;
}

/**
 * `<b>150 €</b><s>, au lieu de 250 €</s>`, et avec `saving` la pastille `<span class="saving">, soit −100 €</span>` : le
 * lecteur d'écran entend « 150 €, au lieu de 250 €, soit −100 € », l'écran montre la pastille, le prix barré puis le prix.
 */
function showDiscount(amount: Element, priceCents: number, normalCents: number, saving: boolean): void {
  const price = document.createElement("b");
  price.textContent = formatEuros(priceCents);
  const parts = [price, said("s", ", au lieu de ", formatEuros(normalCents))];
  if (saving) {
    const pill = said("span", ", soit ", `\u2212${formatEuros(normalCents - priceCents)}`);
    pill.className = "saving";
    parts.push(pill);
  }
  amount.replaceChildren(...parts);
}

/** Les prix normaux, sans offre : ce que la page écrit d'avance, et ce qu'elle remontre sans réponse de `/api/prices`. */
const NORMAL_PRICES = pricesBody(offer, { tier: normalTier(offer), remaining: null, launch: false });

/**
 * Met à jour `root` ; hors offre, les prix normaux, rien de barré et `[data-launch]` caché. Avec `null`, de même, y compris
 * sur une page qui montrait l'offre : un prix que le serveur ne tient plus ne reste pas affiché.
 */
export function applyPrices(root: ParentNode, fetched: PricesBody | null): void {
  const body = fetched ?? NORMAL_PRICES;
  const launch = body.launch;
  for (const line of root.querySelectorAll<HTMLElement>("[data-launch]")) line.hidden = !launch;
  for (const places of root.querySelectorAll("[data-places]")) {
    if (launch && body.remaining != null) showPlaces(places, body.remaining);
    else places.textContent = "";
  }
  for (const summary of root.querySelectorAll("[data-launch-summary]")) summary.textContent = launch ? launchSummary(body) : "";
  const places = launch ? offer.tiers.find(({ id }) => id === body.tier)?.places : undefined;
  for (const gauge of root.querySelectorAll<HTMLElement>("[data-gauge]")) showGauge(gauge, places, body.remaining);
  for (const [id, { priceCents, normalCents }] of Object.entries(body.plans)) {
    for (const amount of root.querySelectorAll(`[data-plan="${CSS.escape(id)}"] [data-amount]`)) {
      if (launch && priceCents !== normalCents) showDiscount(amount, priceCents, normalCents, true);
      else amount.textContent = formatEuros(priceCents);
    }
  }
  for (const refill of root.querySelectorAll("[data-refill]")) {
    if (launch && body.refillCents !== body.normalRefillCents) showDiscount(refill, body.refillCents, body.normalRefillCents, false);
    else refill.textContent = formatEuros(body.refillCents);
  }
}
