# L'offre de lancement mise en avant

Date : 2026-12-05. Petite évolution de l'accueil, à la suite de `2026-11-09-offre-de-lancement-design.md`.

## Pourquoi

Le site est ouvert avec ses paliers de lancement. L'offre ne se voit que par une petite pastille blanche dans la carte
du BrotoBooth, bien sous la ligne de flottaison. Le propriétaire veut qu'elle et ses places restantes se voient plus :
plus de couleur, plus de place dans « Les formules », et une présence dès l'arrivée sur le site. Elle doit rester claire
et marquante **sans agresser l'œil**.

## Ce qui est décidé (choisi sur maquette, « Haut A + Formules A »)

- **Haut de page** : une pastille au contour dégradé au-dessus du titre, « Offre de lancement · dès 150 € · plus que
  10 places », qui mène à `#formules`.
- **Formules** : pendant l'offre, la carte du BrotoBooth prend deux tiers de la largeur et un contour dégradé. À gauche
  le nom de la borne, « Offre de lancement » en grand et en dégradé, une jauge des places et « Plus que N places à ce
  prix » ; à droite les prix, la recharge et le bouton.
- **Couleur** : le dégradé du logo, du rose (`--accent`) à l'orange (`--select`), déjà celui de la carte de la zone.
  Les pastilles d'économie (« −100 € ») de la carte passent du blanc à ce dégradé, texte noir nuit.
- **Aucune animation** : rien ne clignote, rien ne bouge.

## Les autres voies, écartées

- *Haut B*, une ligne sous les boutons : lue après eux, trop discrète pour « dès l'ouverture du site ».
- *Formules B*, un bandeau au-dessus des cartes : sépare l'offre des prix qu'elle annonce.
- Un bandeau plein sous la barre du site : c'est le geste agressif que le propriétaire écarte, et la barre est
  transparente sur l'ouverture.

## Mes choix de réalisation (à corriger s'ils ne conviennent pas)

- **Hors offre, sans JavaScript ou sans réponse de `/api/prices`, rien ne change** : pas de pastille, carte au tiers,
  prix normaux. L'offre reste posée par le script (`applyPrices`), jamais écrite d'avance.
- **La pastille ne déplace rien** : elle est posée au-dessus du titre sans prendre de place dans le flux, le titre et
  les boutons restent où ils sont quand elle apparaît.
- **« dès X € »** est le plus petit prix du palier en cours, toutes formules confondues.
- **La jauge** a autant de segments que le palier a de places (`places` dans `config/offer.json`) ; les places
  restantes sont allumées, de gauche à droite, les places prises éteintes. Elle est décorative (`aria-hidden`) : la
  phrase « Plus que N places à ce prix » porte l'information. Au palier suivant, elle repart pleine avec ses prix.
- **La page de réservation ne change pas** : ses pastilles restent blanches. Seule la vitrine est concernée.
- **Téléphone** : la carte reste sur une colonne, l'offre au-dessus des prix.
- La règle de la charte (« le rose est l'action, l'orange l'anneau ») gagne une exception écrite : le dégradé du logo
  signale l'offre de lancement, sans jamais remplir un bouton.

## Ce qui est touché

`src/components/Hero.astro`, `src/components/Plans.astro`, `src/scripts/prices.ts`, `src/pages/index.astro` (le script
applique les prix à l'ouverture aussi), `src/styles/site.css`, `e2e/home.spec.ts`.

## Vérification

Parcours de bout en bout (pastille, carte élargie, jauge, hors offre, sans réponse), contrôle d'accessibilité existant,
puis relecture par le propriétaire dans l'aperçu local avant toute publication.
