# Mickael FERNANDEZ — Portfolio

![Aperçu du portfolio : Mickael FERNANDEZ, développeur web full-stack, à côté de la Terre en rouge](assets/images/og-image.jpg)

Portfolio personnel de Mickael FERNANDEZ, développeur web full-stack chez VAL
Software.

**Voir le site :** [Français](https://mazlai.github.io/infos-mfernandez/) ·
[English](https://mazlai.github.io/infos-mfernandez/en/) ·
[Nederlands](https://mazlai.github.io/infos-mfernandez/nl/)

Le site présente mon profil, mon parcours, mes compétences et mes projets,
universitaires comme personnels. Il est écrit à la main, sans framework ni outil
de construction : chaque fichier du dépôt est celui que le navigateur reçoit.

## Ce qu'il y a dans ce site

- **Une planète en WebGL** dessinée par un seul shader, sans bibliothèque 3D :
  étoiles en parallaxe, nébuleuse dont la couleur change d'une section à
  l'autre, et la Terre aux couleurs du site.
- **Des données en direct** : l'heure et la météo à Toulouse
  ([Open-Meteo](https://open-meteo.com/)), et la position de la Station spatiale
  internationale ([Where the ISS at?](https://wheretheiss.at/)). Choisir un lieu
  fait tourner la planète vers lui.
- **Trois langues** (français, anglais, néerlandais), avec une page par langue.
- **Des animations au défilement** avec GSAP, ScrollTrigger et Lenis : titres
  révélés, frise qui se remplit, section active dans le menu.
- **Un formulaire de contact** qui fonctionne sans serveur, grâce à Web3Forms,
  protégé par hCaptcha et un champ piège contre les robots.
- **Des aperçus de partage** (Open Graph) : un lien partagé sur LinkedIn ou dans
  une messagerie affiche une image, un titre et une description dans la bonne
  langue.

## Mes choix techniques

### Accessibilité

- Les mouvements sont coupés si le système de l'utilisateur demande moins
  d'animations : la planète reste fixe et le défilement redevient natif.
- Le carrousel des projets et la frise se parcourent au clavier et sont décrits
  aux lecteurs d'écran.
- Sans WebGL, le site affiche un fond étoilé en CSS et une illustration à la
  place de la planète. Si les services en direct ne répondent pas, le panneau
  reste lisible.

### Performance et sobriété

- Pas de framework : HTML, CSS et JavaScript seulement.
- La planète est limitée à 60 images par seconde, et 30 quand rien ne bouge.
  Elle passe d'elle-même en résolution réduite si l'appareil a du mal à suivre.
- Les services en direct ne sont contactés qu'une fois la page chargée, et
  seulement quand la section d'accueil est à l'écran. hCaptcha n'est chargé qu'à
  l'approche du formulaire.
- Les images sont en WebP, et leurs métadonnées sont retirées.

### Sécurité et vie privée

- Une politique de sécurité du contenu (CSP) stricte n'autorise que les domaines
  dont le site a besoin.
- GSAP et Lenis sont hébergés dans le dépôt (`assets/vendor/`) plutôt que
  chargés depuis un CDN.
- Aucun cookie, et aucun service qui demande une clé secrète : la clé Web3Forms
  est publique par conception.
- L'adresse e-mail n'apparaît en clair ni dans les pages ni dans le dépôt : elle
  est reconstituée au chargement.

### Une page par langue

Chaque langue a sa propre page (`/`, `/en/`, `/nl/`) plutôt qu'une traduction
faite en JavaScript. Le contenu est lisible sans script, chaque version peut
être référencée par les moteurs de recherche (balises `hreflang`), et un lien
partagé s'affiche dans la bonne langue.

## Technologies

HTML, CSS, JavaScript, WebGL (GLSL) · [GSAP](https://gsap.com/) et
ScrollTrigger · [Lenis](https://lenis.darkroom.engineering/) ·
[Web3Forms](https://web3forms.com/) et [hCaptcha](https://www.hcaptcha.com/) ·
Open-Meteo et Where the ISS at? · Font Awesome · Google Fonts (Inter,
Poppins) · GitHub Pages

## Organisation du dépôt

```text
index.html, legal-notice.html   Version française (racine du site)
en/                             Version anglaise
nl/                             Version néerlandaise
404.html                        Page « introuvable », commune aux trois langues
sitemap.xml                     Liste des pages pour les moteurs de recherche
googlece90231207839bb8.html     Validation Search Console, à ne pas supprimer
assets/
  css/main.css                  Styles de toutes les pages
  js/main.js                    Menu, carrousel, frise, formulaire de contact
  js/motion.js                  Défilement et animations
  js/background.js              Fond WebGL : étoiles, nébuleuse, planète
  js/widgets.js                 Données en direct : Toulouse et Station spatiale
  images/                       Images du site et image de partage
  vendor/                       Bibliothèques tierces, avec leurs licences
```

Les textes figurent dans les trois versions des pages. Une modification du
contenu se fait donc dans `index.html`, `en/index.html` et `nl/index.html`. Les
quelques textes affichés par JavaScript sont regroupés par langue dans `main.js`
et `widgets.js`. Une nouvelle page s'ajoute aussi, dans ses trois langues, à
`sitemap.xml`.

## Lancer le site en local

Le site n'a besoin d'aucune installation. Il suffit de le servir depuis un petit
serveur local, par exemple avec Python, à la racine du dépôt :

```bash
python3 -m http.server 8000
```

Le site est alors visible sur <http://localhost:8000>. L'extension Live Server de
VS Code fonctionne aussi.

Chaque envoi sur la branche `main` republie le site sur GitHub Pages.

## Crédits

- Modèle 3D du projet « Microwave » : [Maria
  Savelyeva](https://sketchfab.com/3d-models/microwave-xyz-school-homework-6e4cc39012504c99b7841314f2218e0e),
  modifié, sous licence CC BY 4.0.
- Bibliothèques tierces : voir
  [`assets/vendor/README.md`](assets/vendor/README.md) pour leurs versions et
  licences.

---

## In English

Personal portfolio of Mickael FERNANDEZ, full-stack web developer at VAL
Software, available in [French](https://mazlai.github.io/infos-mfernandez/),
[English](https://mazlai.github.io/infos-mfernandez/en/) and
[Dutch](https://mazlai.github.io/infos-mfernandez/nl/). It is hand-written HTML,
CSS and JavaScript with no framework and no build step. It has a WebGL planet
drawn by a single shader, live weather in Toulouse and the position of the
International Space Station, scroll animations, and a serverless contact form.
It also follows reduced-motion settings, uses a strict Content Security Policy
and sets no cookies.
