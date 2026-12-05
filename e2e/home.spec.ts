import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { expectIconLinks, hasNoHorizontalOverflow, smallTargets } from "./layout";
import { normalTier, pricesBody, socialLabel, telHref, type PricesBody } from "../worker/offer";
import { launchSummary, placesLine } from "../src/scripts/prices";
import { discountText, euros, isBookable, launchBody, normalPrice, offer, plansOf, refillText } from "./seed";

const ROSE = "rgb(242, 85, 155)";
const ORANGE = "rgb(255, 138, 61)";
const CLEAR = "rgba(0, 0, 0, 0)";
/** Le dégradé du logo, du rose à l'orange : la couleur de l'offre de lancement. */
const SUNSET = /linear-gradient\(.*rgb\(242, 85, 155\).*rgb\(255, 138, 61\)/;
const SECTIONS = ["Ce que vivent vos invités", "Des moments qui subliment votre événement", "Les formules", "Notre zone de déplacement", "Une date en tête ?", "Contact"];

const menu = (page: Page) => page.getByRole("navigation", { name: "Menu principal" });

/** Le nombre de boutons pleins de rose dont une partie est dans la fenêtre. */
const roseButtonsInView = (page: Page) =>
  page.evaluate(
    (rose) =>
      [...document.querySelectorAll("a, button")].filter((element) => {
        const { top, bottom, width } = element.getBoundingClientRect();
        return getComputedStyle(element).backgroundColor === rose && width > 0 && bottom > 0 && top < innerHeight;
      }).length,
    ROSE,
  );

test.describe("sans JavaScript", () => {
  test.use({ javaScriptEnabled: false });

  test("la page raconte les sections dans l'ordre, sans JavaScript", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Réservez votre photobooth");
    await expect(page.getByRole("heading", { level: 2 })).toHaveText(SECTIONS);
    await expect(page.getByRole("link", { name: "Choisir une date" }).first()).toBeVisible();

    // Chaque section se lit sans animation : les vraies photos sont là, posées de biais comme des tirages.
    // La carte de la zone est un `role="img"` aussi, mais ce n'est pas une photo : seules les balises <img> comptent.
    const photos = page.getByRole("main").getByRole("img").and(page.locator("img"));
    await expect(photos).toHaveCount(6);
    for (const photo of await photos.all()) {
      await photo.scrollIntoViewIfNeeded();
      await expect(photo).toBeVisible();
      await expect(photo.locator("xpath=..")).toHaveCSS("transform", /^matrix\(/);
    }
    // Sans script pour la retirer, la barre garde son voile : elle reste lisible au-dessus des sections.
    await expect(page.getByRole("banner")).not.toHaveCSS("background-color", CLEAR);
  });
});

test("le menu mène aux quatre destinations", async ({ page }) => {
  await page.goto("/");
  await expect(menu(page).getByRole("link")).toHaveText(["La borne", "Formules", "Contact", "Réserver"]);
  await expect(page.getByRole("link", { name: "Réserver" })).toHaveAttribute("href", "/reserver");
  await expect(menu(page).getByRole("link", { name: "La borne" })).toHaveAttribute("href", "/#borne");
  await expect(menu(page).getByRole("link", { name: "Formules" })).toHaveAttribute("href", "/#formules");
  await expect(menu(page).getByRole("link", { name: "Contact" })).toHaveAttribute("href", "/#contact");
  await expect(page.getByRole("banner").getByRole("link", { name: "Brotobooth, accueil" })).toHaveAttribute("href", "/");

  // La section atteinte par le menu commence sous la barre, qui reste à l'écran.
  await menu(page).getByRole("link", { name: "Formules" }).click();
  const title = page.getByRole("heading", { name: "Les formules" });
  await expect(title).toBeInViewport();
  const [bar, heading] = await Promise.all([page.getByRole("banner").boundingBox(), title.boundingBox()]);
  expect(heading!.y).toBeGreaterThanOrEqual(bar!.y + bar!.height);
  await expect(menu(page)).toBeInViewport();
});

test("la barre est claire sur l'ouverture, puis voilée pour rester lisible", async ({ page }) => {
  await page.goto("/");
  const bar = page.getByRole("banner");
  await expect(bar).toHaveCSS("background-color", CLEAR);
  await page.getByRole("heading", { name: "Les formules" }).scrollIntoViewIfNeeded();
  await expect(bar).not.toHaveCSS("background-color", CLEAR);
  await page.evaluate(() => scrollTo(0, 0));
  await expect(bar).toHaveCSS("background-color", CLEAR);
});

test("une carte par borne : ses formules et le lien pour la réserver, ou « Bientôt disponible »", async ({ page }) => {
  await page.goto("/");
  const cards = page.locator("#formules").getByRole("article");
  await expect(cards).toHaveCount(offer.booths.length);
  for (const [index, booth] of offer.booths.entries()) {
    const card = cards.nth(index);
    await expect(card.getByRole("heading", { level: 3 })).toHaveText(booth.name);
    for (const line of booth.includes) await expect(card).toContainText(line);

    // Une borne à venir le dit en toutes lettres, et rien ne mène à sa réservation.
    if (!isBookable(offer, booth.id)) {
      await expect(card).toContainText("Bientôt disponible.");
      await expect(card.getByRole("link")).toHaveCount(0);
      continue;
    }
    await expect(card).not.toContainText("Bientôt");
    for (const plan of plansOf(offer, booth.id)) {
      const row = card.getByRole("listitem").filter({ hasText: new RegExp(`^\\s*${plan.prints} tirages`) });
      await expect(row).toHaveCount(1);
      // Une formule encore sans prix (offre provisoire) n'affiche aucun montant.
      if (normalPrice(plan) > 0) await expect(row).toContainText(euros(normalPrice(plan)));
      else await expect(row).not.toContainText("€");
    }
    // Un seul lien par borne : le nombre de tirages se choisit ensuite, sur la réservation.
    await expect(card.getByRole("link")).toHaveCount(1);
    await expect(card.getByRole("link")).toHaveText(`Choisir le ${booth.name}`);
    await expect(card.getByRole("link")).toHaveAttribute("href", `/reserver?borne=${booth.id}`);
  }
});

// Une carte large éloignerait chaque prix de son nombre de tirages : sur ordinateur, une carte garde le tiers de la section,
// côte à côte avec les autres et la première sous le titre ; sur téléphone, elles prennent toute la largeur. Pendant l'offre
// de lancement, la carte réservable s'élargit pour l'annoncer, et ce sont ses prix qui gardent ce tiers (voir plus bas).
test("hors offre, les cartes des formules gardent une largeur lisible, alignées sous le titre", async ({ page, viewport }) => {
  await answerWith(page, pricesBody(offer, { tier: normalTier(offer), remaining: null, launch: false }));
  await page.goto("/");
  await expect(page.locator("#formules [data-amount]").first()).toBeVisible();
  const [title, grid] = await Promise.all([
    page.getByRole("heading", { name: "Les formules" }).boundingBox(),
    page.locator("#formules .plans").boundingBox(),
  ]);
  const boxes = await Promise.all((await page.locator("#formules").getByRole("article").all()).map((card) => card.boundingBox()));
  expect(Math.abs(boxes[0]!.x - title!.x)).toBeLessThan(1);
  for (const [index, box] of boxes.entries()) {
    if (viewport!.width > 860) {
      expect(box!.width, `carte ${index + 1}`).toBeLessThanOrEqual(grid!.width / 3 + 1);
      if (index < 3) expect(box!.y, `carte ${index + 1}`).toBe(boxes[0]!.y);
    } else {
      expect(Math.abs(box!.width - grid!.width), `carte ${index + 1}`).toBeLessThan(1);
    }
  }
});

// Chaque phrase parle à celui qui réserve : ce que vivront ses invités, ce que nous installons chez lui, rien qui n'existe pas encore.
test("l'accueil parle à celui qui réserve", async ({ page }) => {
  await page.goto("/");
  // L'ouverture n'a que son titre et ses boutons, et chaque étape des invités ne garde une phrase que si elle apprend quelque chose.
  await expect(page.locator("#hero p")).toHaveCount(0);
  await expect(page.locator("#borne h3")).toHaveText(["Ils prennent la pose", "Clic, clic, clic", "Ils choisissent leur format", "Un souvenir à emporter"]);
  await expect(page.locator("#borne .step p")).toHaveCount(1);
  await expect(page.locator(".founders blockquote")).toHaveText(/^Une borne construite de nos mains, que nous venons installer chez vous\.$/);
  await expect(page.locator(".founders p")).toHaveText(
    "Nous avons construit cette borne nous-mêmes, du meuble en bois au logiciel. Nous l'installons chez vous, sur le lieu de votre événement.",
  );
  // Seule la borne à venir, à la demande du propriétaire, dit « Bientôt disponible. » ; la section des fonctionnalités annonce
  // que d'autres viendront, sans en nommer aucune : rien d'autre n'est annoncé pour plus tard.
  await expect(page.getByRole("main")).not.toContainText(/Bientôt(?! disponible\.)|Boîte à questions|notre premier/);
});

test("au plus un bouton rose par écran", async ({ page }) => {
  await page.goto("/");
  // Les deux boutons roses de la page, l'ouverture et l'avant-dernière section : blanc sur rose ne passe le contraste
  // qu'en grand texte, donc 19 px au moins et en gras.
  const rose = page.getByRole("link", { name: "Choisir une date" });
  await expect(rose).toHaveCount(2);
  for (const button of await rose.all()) {
    const style = await button.evaluate((element) => {
      const { backgroundColor, fontSize, fontWeight } = getComputedStyle(element);
      return { backgroundColor, fontSize: parseFloat(fontSize), fontWeight: Number(fontWeight) };
    });
    expect(style).toMatchObject({ backgroundColor: ROSE, fontWeight: 700 });
    expect(style.fontSize).toBeGreaterThanOrEqual(19);
  }

  // Une fenêtre glissée du haut en bas de la page, par quarts d'écran.
  const { height, step } = await page.evaluate(() => ({ height: document.documentElement.scrollHeight, step: innerHeight / 4 }));
  for (let top = 0; top < height; top += step) {
    await page.evaluate((y) => scrollTo(0, y), top);
    expect(await roseButtonsInView(page), `fenêtre à ${top} px`).toBeLessThanOrEqual(1);
  }
  // Le contact est une action secondaire, à côté de la réservation : aucun bouton plein dans sa section, quelle que soit
  // la hauteur de l'écran.
  const filled = await page
    .locator("#contact")
    .locator("a, button")
    .evaluateAll((elements, rose) => elements.filter((element) => getComputedStyle(element).backgroundColor === rose).map((element) => element.textContent?.trim()), ROSE);
  expect(filled).toEqual([]);
});

test("aucune couleur de marque dans le texte", async ({ page }) => {
  await page.goto("/");
  const texts = page.locator("h1, h2, h3, p, a, span, li, b, blockquote, address");
  expect(await texts.count()).toBeGreaterThan(20);
  const colored = await texts.evaluateAll(
    (elements, brand) =>
      elements.filter((element) => brand.includes(getComputedStyle(element).color)).map((element) => element.textContent?.trim().slice(0, 40)),
    [ROSE, ORANGE],
  );
  expect(colored).toEqual([]);
});

test("aucun débordement horizontal, sur téléphone comme sur ordinateur, et cibles de 44 px", async ({ page }) => {
  await page.goto("/");
  await expect(menu(page).getByRole("link")).toHaveCount(4);
  expect(await hasNoHorizontalOverflow(page)).toBe(true);
  expect(await smallTargets(page.locator("body"))).toEqual([]);
});

// La carte de la zone est dessinée en SVG en ligne : la faire défiler ne demande rien hors du site, et elle tient sur le plus petit téléphone.
test("la section de la zone suit les formules, sans requête hors du site", async ({ page, baseURL }) => {
  const outside: string[] = [];
  page.on("request", (request) => {
    if (!request.url().startsWith("data:") && new URL(request.url()).origin !== new URL(baseURL!).origin) outside.push(request.url());
  });
  await page.goto("/");
  await expect(page.locator("#formules + #zone")).toHaveCount(1);
  await page.locator("#zone").scrollIntoViewIfNeeded();
  await page.waitForLoadState("networkidle");
  expect(outside).toEqual([]);
  await expect(page.locator("#zone figcaption")).toHaveText(/^Contours des communes\s: IGN, Admin Express \(Licence Ouverte\), [a-zéû]+ \d{4}$/);
});

// Sous 400 px de carte seuls quatre noms restent, à 11 px au moins ; au-dessus, les sept. Aucun ne chevauche un autre ni ne sort de la carte.
for (const [width, names] of [[320, 4], [390, 4], [1280, 7]] as const) {
  test(`les noms de la carte sont lisibles et séparés à ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await page.goto("/");
    const map = page.locator("#zone svg");
    await map.scrollIntoViewIfNeeded();
    const mapWidth = (await map.boundingBox())!.width;
    expect(names === 4 ? mapWidth < 400 : mapWidth >= 400).toBe(true);
    const labels = page.locator("#zone svg text").filter({ visible: true });
    await expect(labels).toHaveCount(names);
    const frame = await map.evaluate((el) => el.getBoundingClientRect().toJSON());
    const boxes = await labels.evaluateAll((els) =>
      els.map((el) => {
        const svg = (el as unknown as SVGTextElement).ownerSVGElement!;
        return { name: el.textContent, size: Number.parseFloat(getComputedStyle(el).fontSize) * (svg.getBoundingClientRect().width / svg.viewBox.baseVal.width), box: el.getBoundingClientRect().toJSON() };
      }),
    );
    const dots = await page.locator("#zone svg circle").evaluateAll((els) => els.filter((el) => el.getBoundingClientRect().width > 0).map((el) => el.getBoundingClientRect().width));
    expect(dots.length).toBeGreaterThanOrEqual(names);
    for (const diameter of dots) expect(diameter).toBeGreaterThanOrEqual(width < 400 ? 4 : 3);
    for (const { name, size, box } of boxes) {
      expect(size, `taille de ${name}`).toBeGreaterThanOrEqual(11);
      expect(box.left, name!).toBeGreaterThanOrEqual(frame.left);
      expect(box.right, name!).toBeLessThanOrEqual(frame.right);
      expect(box.top, name!).toBeGreaterThanOrEqual(frame.top);
      expect(box.bottom, name!).toBeLessThanOrEqual(frame.bottom);
    }
    for (const [i, a] of boxes.entries()) {
      for (const b of boxes.slice(i + 1)) {
        const apart = a.box.right <= b.box.left || b.box.right <= a.box.left || a.box.bottom <= b.box.top || b.box.bottom <= a.box.top;
        expect(apart, `${a.name} et ${b.name} se chevauchent`).toBe(true);
      }
    }
  });
}

test("la carte tient sur 320 px", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  await page.goto("/");
  const map = page.locator("#zone svg");
  await map.scrollIntoViewIfNeeded();
  await expect(map).toBeVisible();
  expect(await hasNoHorizontalOverflow(page)).toBe(true);
  const box = (await map.boundingBox())!;
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(320);
});

// La barre est fixe : ce qui en dépasse ne fait pas défiler la page, il est coupé. Les quatre liens du menu tiennent à côté
// du logo, du plus petit téléphone (320 px) aux plus courants.
test("le menu tient entier dans la barre, sur les téléphones étroits", async ({ page }) => {
  for (const width of [320, 360, 375, 414]) {
    await page.setViewportSize({ width, height: 800 });
    await page.goto("/");
    const links = menu(page).getByRole("link");
    await expect(links).toHaveCount(4);
    const logo = (await page.getByRole("banner").getByRole("link", { name: "Brotobooth, accueil" }).boundingBox())!;
    for (const link of await links.all()) {
      const box = (await link.boundingBox())!;
      expect(box.x, `${await link.textContent()} à ${width} px`).toBeGreaterThanOrEqual(logo.x + logo.width);
      expect(box.x + box.width, `${await link.textContent()} à ${width} px`).toBeLessThanOrEqual(width);
      expect(box.width, `${await link.textContent()} à ${width} px`).toBeGreaterThanOrEqual(44);
    }
  }
});

test("l'accueil et la page introuvable passent le contrôle d'accessibilité automatique", async ({ page }) => {
  for (const path of ["/", "/cette-page-n-existe-pas"]) {
    await page.goto(path);
    expect((await new AxeBuilder({ page }).analyze()).violations, path).toEqual([]);
  }
});

test("le pied de page donne le contact renseigné et les pages légales", async ({ page }) => {
  await page.goto("/");
  const footer = page.getByRole("contentinfo");
  for (const [name, href] of [["Mentions légales", "/mentions-legales"], ["CGV", "/cgv"], ["Confidentialité", "/confidentialite"]]) {
    await expect(footer.getByRole("link", { name, exact: true })).toHaveAttribute("href", href);
  }
  // Un moyen de contact encore vide n'apparaît pas.
  const { phones, social } = offer.contact;
  await expect(footer.locator('a[href^="tel:"]')).toHaveCount(phones.length);
  // L'adresse e-mail reçoit les messages du formulaire, elle ne s'affiche pas.
  await expect(footer.locator('a[href^="mailto:"]')).toHaveCount(0);
  for (const { name, number } of phones) {
    await expect(footer.getByRole("link", { name: `${name} · ${number}` })).toHaveAttribute("href", telHref(number));
  }
  // WhatsApp et Instagram sont des icônes seules ; un autre réseau s'écrit court.
  expect(await expectIconLinks(footer)).toBeGreaterThan(0);
  for (const url of social.filter((link) => !link.includes("instagram.com"))) {
    await expect(footer.getByRole("link", { name: socialLabel(url), exact: true })).toHaveAttribute("href", url);
  }
});

test("une page 404 ramène à l'accueil", async ({ page }) => {
  const response = await page.goto("/cette-page-n-existe-pas");
  expect(response?.status()).toBe(404);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Cette page n'existe pas");
  await expect(menu(page).getByRole("link")).toHaveText(["La borne", "Formules", "Contact", "Réserver"]);
  await page.getByRole("main").getByRole("link", { name: "Retour à l'accueil" }).click();
  await expect(page).toHaveURL("/");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Réservez votre photobooth");
});

// ---------- l'offre de lancement sur la carte du BrotoBooth ----------

const answerWith = (page: Page, body: PricesBody) =>
  page.route("**/api/prices", (route) => route.fulfill({ json: body }));

const bookableCard = (page: Page) => page.locator("#formules").getByRole("article").nth(offer.booths.findIndex((booth) => isBookable(offer, booth.id)));

/** La pastille de l'offre dans l'ouverture, au-dessus du titre. */
const heroOffer = (page: Page) => page.locator("#hero [data-launch]");

test.describe("l'offre de lancement", () => {
  test.skip(offer.tiers[0].places === undefined, "aucun palier limité dans l'offre");

  test("pendant l'offre, la carte montre le prix du moment, le prix normal barré et les places", async ({ page }) => {
    const body = launchBody(7);
    await answerWith(page, body);
    await page.goto("/");
    const card = bookableCard(page);
    await expect(card.locator("[data-launch]")).toBeVisible();
    await expect(card).toContainText("Offre de lancement");
    await expect(card).toContainText(placesLine(7));
    // « Offre de lancement » en grand, dans le dégradé du logo.
    await expect(card.locator("[data-launch] strong")).toHaveCSS("background-image", SUNSET);
    for (const plan of plansOf(offer, offer.booths.find((booth) => isBookable(offer, booth.id))!.id)) {
      const row = card.getByRole("listitem").filter({ hasText: new RegExp(`^\\s*${plan.prints} tirages`) });
      const { priceCents, normalCents } = body.plans[plan.id];
      await expect(row).toContainText(discountText(priceCents, normalCents));
      // À l'écran : la pastille d'économie, le prix normal barré, puis le prix du moment.
      const [saving, struck, price] = [row.locator(".saving"), row.locator("s"), row.locator("b")];
      await expect(saving).toBeVisible();
      await expect(saving).toContainText(`−${euros(normalCents - priceCents)}`);
      await expect(saving).toHaveCSS("background-image", SUNSET);
      const [savingBox, struckBox, priceBox] = await Promise.all([saving.boundingBox(), struck.boundingBox(), price.boundingBox()]);
      expect(savingBox!.x + savingBox!.width).toBeLessThanOrEqual(struckBox!.x);
      expect(struckBox!.x + struckBox!.width).toBeLessThanOrEqual(priceBox!.x);
      await expect(row.locator("s")).toBeVisible();
      await expect(row.locator("s")).toHaveText(new RegExp(euros(normalCents)));
      await expect(row.locator("b")).toHaveCSS("font-weight", "800");
    }
    await expect(card).toContainText("Recharge de 100 tirages");
    await expect(card).not.toContainText("le jour J");
    await expect(card.locator("[data-refill]")).toHaveText(refillText(body));
  });

  test("pendant l'offre, l'ouverture l'annonce avec son premier prix et ses places, et mène aux formules", async ({ page }) => {
    const body = launchBody(7);
    await answerWith(page, body);
    await page.goto("/");
    const pill = heroOffer(page);
    await expect(pill).toBeVisible();
    await expect(pill).toContainText("Offre de lancement");
    await expect(pill).toContainText(launchSummary(body));
    // Un lecteur d'écran lit les deux textes séparés, pas « lancementdès ».
    await expect(pill).toHaveAccessibleName(`Offre de lancement ${launchSummary(body)}`);
    await expect(pill.locator("strong")).toHaveCSS("background-image", SUNSET);
    await pill.click();
    await expect(page).toHaveURL(/#formules$/);
  });

  test("la pastille de l'ouverture arrive sans déplacer le titre ni les boutons", async ({ page }) => {
    let answer = () => {};
    const asked = new Promise<void>((resolve) => (answer = resolve));
    await page.route("**/api/prices", async (route) => {
      await asked;
      await route.fulfill({ json: launchBody(7) });
    });
    await page.goto("/");
    const title = page.getByRole("heading", { level: 1 });
    const button = page.locator("#hero").getByRole("link", { name: "Choisir une date" });
    await expect(heroOffer(page)).toBeHidden();
    const before = [await title.boundingBox(), await button.boundingBox()];
    answer();
    await expect(heroOffer(page)).toBeVisible();
    expect([await title.boundingBox(), await button.boundingBox()]).toEqual(before);
    // Elle tient dans l'écran, entre la barre du site et le titre.
    const [pillBox, barBox, titleBox] = await Promise.all([heroOffer(page).boundingBox(), page.locator(".bar").boundingBox(), title.boundingBox()]);
    expect(pillBox!.y).toBeGreaterThanOrEqual(barBox!.y + barBox!.height);
    expect(pillBox!.y + pillBox!.height).toBeLessThanOrEqual(titleBox!.y);
    expect(pillBox!.x).toBeGreaterThanOrEqual(0);
    expect(pillBox!.x + pillBox!.width).toBeLessThanOrEqual(page.viewportSize()!.width);
  });

  test("pendant l'offre, la carte montre une jauge : un segment par place du palier, les places restantes allumées", async ({ page }) => {
    await answerWith(page, launchBody(7));
    await page.goto("/");
    const gauge = bookableCard(page).locator("[data-gauge]");
    await expect(gauge).toBeVisible();
    await expect(gauge).toHaveAttribute("aria-hidden", "true");
    await expect(gauge.locator("i")).toHaveCount(offer.tiers[0].places!);
    await expect(gauge.locator("i:not(.taken)")).toHaveCount(7);
    // Les places restantes se lisent de gauche à droite : la première allumée, la dernière éteinte.
    await expect(gauge.locator("i").first()).not.toHaveClass(/taken/);
    await expect(gauge.locator("i").last()).toHaveClass(/taken/);
  });

  test("pendant l'offre, la carte s'élargit sur un ordinateur et garde sa colonne sur un téléphone", async ({ page }) => {
    await answerWith(page, launchBody(7));
    await page.goto("/");
    const card = bookableCard(page);
    await expect(card.locator("[data-launch]")).toBeVisible();
    const [cardBox, sectionBox, offerBox, pricesBox] = await Promise.all([
      card.boundingBox(), page.locator("#formules .plans").boundingBox(), card.locator("[data-launch]").boundingBox(), card.locator(".prints").boundingBox(),
    ]);
    if (page.viewportSize()!.width > 860) {
      // Deux tiers de la section, l'offre à gauche des prix, qui restent près de leurs tirages : pas plus d'un tiers de large.
      expect(cardBox!.width).toBeGreaterThan(sectionBox!.width * 0.6);
      expect(offerBox!.x + offerBox!.width).toBeLessThanOrEqual(pricesBox!.x);
      expect(pricesBox!.width).toBeLessThanOrEqual(sectionBox!.width / 3 + 1);
    } else {
      expect(cardBox!.width).toBeCloseTo(sectionBox!.width, 0);
      expect(offerBox!.y + offerBox!.height).toBeLessThanOrEqual(pricesBox!.y);
    }
    expect(await hasNoHorizontalOverflow(page)).toBe(true);
  });

  test("hors offre, l'ouverture n'annonce rien et la carte garde sa largeur", async ({ page }) => {
    await answerWith(page, pricesBody(offer, { tier: normalTier(offer), remaining: null, launch: false }));
    await page.goto("/");
    await expect(page.locator("#formules [data-amount]").first()).toBeVisible();
    await expect(heroOffer(page)).toHaveCount(1);
    await expect(heroOffer(page)).toBeHidden();
    await expect(bookableCard(page).locator("[data-gauge]")).toBeHidden();
    const cards = page.locator("#formules").getByRole("article");
    const widths = await cards.evaluateAll((all) => all.map((card) => Math.round(card.getBoundingClientRect().width)));
    expect(new Set(widths).size).toBe(1);
  });

  test("une seule place restante se dit au singulier", async ({ page }) => {
    await answerWith(page, launchBody(1));
    await page.goto("/");
    await expect(bookableCard(page)).toContainText("Plus qu'une place à ce prix");
  });

  test("hors offre, la carte garde les prix normaux", async ({ page }) => {
    await answerWith(page, pricesBody(offer, { tier: normalTier(offer), remaining: null, launch: false }));
    await page.goto("/");
    await expect(page.locator("#formules [data-amount]").first()).toBeVisible();
    await expect(page.locator("#formules [data-amount]").first()).toHaveCSS("font-weight", "800");
    await expect(page.locator("#formules [data-launch]")).toBeHidden();
    await expect(page.locator("#formules s")).toHaveCount(0);
    await expect(page.locator("#formules .saving")).toHaveCount(0);
    await expect(bookableCard(page).locator("[data-refill]")).toHaveText(euros(normalTier(offer).refillCents));
  });

  for (const [name, fail] of [
    ["injoignable", (page: Page) => page.route("**/api/prices", (route) => route.abort())],
    ["en erreur 500", (page: Page) => page.route("**/api/prices", (route) => route.fulfill({ status: 500, body: "boom" }))],
  ] as const) {
    test(`sans réponse de /api/prices (${name}), la carte garde les prix normaux`, async ({ page }) => {
      await fail(page);
      await page.goto("/");
      await expect(page.locator("#formules [data-amount]").first()).toBeVisible();
      await expect(page.locator("#formules [data-launch]")).toBeHidden();
      await expect(heroOffer(page)).toHaveCount(1);
      await expect(heroOffer(page)).toBeHidden();
      await expect(page.locator("#formules s")).toHaveCount(0);
      await expect(page.locator("#formules .saving")).toHaveCount(0);
    });
  }
});

test.describe("l'offre sans JavaScript", () => {
  test.use({ javaScriptEnabled: false });

  test("sans JavaScript, la page n'annonce aucune offre : ni pastille, ni jauge, les prix normaux", async ({ page }) => {
    await page.goto("/");
    await expect(heroOffer(page)).toHaveCount(1);
    await expect(heroOffer(page)).toBeHidden();
    await expect(page.locator("#formules [data-gauge]")).toHaveCount(1);
    await expect(page.locator("#formules [data-gauge]")).toBeHidden();
    await expect(page.locator("#formules [data-launch]")).toBeHidden();
  });
});
