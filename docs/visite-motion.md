# Visite de bienvenue · direction motion

## Concept : « La lampe de Globi »

On ne pose plus un voile noir sur le site : **on éteint la salle et Globi tient la lampe**.
Le site recule d'un pas (léger recul en profondeur, il s'assombrit), un **faisceau de
lumière** part de Globi et vient « allumer » l'élément montré, comme une lampe torche
dans une salle de cinéma. La bulle n'est pas un tooltip posé à côté : elle **naît de la
lumière**, reliée à la découpe par un pont lumineux, et elle **se transforme** d'une
étape à l'autre au lieu de disparaître.

Une seule matière, la lumière indigo, qui se colore de l'accent de l'étape (or, menthe,
lavande). Tout le reste est sombre et calme : c'est le contraste qui fait le luxe.

## Références

- **Apple keynotes / Vision Pro onboarding** : le monde recule, l'objet montré avance, lumière douce.
- **Linear (changelog, lancement)** : rayons de lumière fins, halos, typographie révélée au masque.
- **Stripe (sessions, home)** : chiffres qui roulent, accents de couleur qui se dessinent.
- **Arc (onboarding)** : un personnage, une voix, de l'humour, des transitions qui morphent.
- **Pixar** : anticipation, arc, squash & stretch, regard qui précède le mouvement.

## Principes de mouvement

| | Valeur | Usage |
|---|---|---|
| Ressort « lumière » | stiffness 120, damping 22, mass 1 | découpe, faisceau, halo : glisse longue et souple |
| Ressort « bulle » | stiffness 260, damping 30 | position et taille de la bulle (layout) |
| Ressort « personnage » | stiffness 420, damping 14 | squash à l'atterrissage, pop des poses |
| Courbe d'entrée | `[0.16, 1, 0.3, 1]` (expo out) | révélations, typo, tout ce qui arrive |
| Courbe de sortie | `[0.7, 0, 0.84, 0]` (expo in) | ce qui part, toujours plus court (×0.6) |
| Courbe de vol | `[0.45, 0, 0.2, 1]` | trajectoire de Globi (départ lent, arrivée posée) |
| Micro | 120 – 200 ms | survol, focus, boutons |
| Transition d'étape | 700 – 900 ms au total | chorégraphie ci-dessous |
| Ouverture / final | 2,2 s / 1,6 s | génériques |

**Chorégraphie d'une étape** (décalages, pas d'attente) :
1. `0 ms` Globi **regarde** la nouvelle cible (il se tourne, s'accroupit : anticipation 120 ms).
2. `80 ms` il **décolle** (pose « vol », traînée d'étoiles), la bulle se **rétracte** vers la découpe (scale 0.92, contenu qui s'efface en 140 ms).
3. `150 ms` la **lumière glisse** : découpe + halo + faisceau suivent le même ressort.
4. `≈ 600 ms` **arrivée** : onde lumineuse sur la cible (un anneau qui s'élargit et s'éteint), Globi atterrit (squash 0.9 / stretch 1.06 puis 1), la bulle **morphe** à sa nouvelle taille et place.
5. `+ 60 ms` le contenu se révèle : compteur qui roule, titre mot par mot au masque, trait d'accent qui se dessine, puis pitch, puis l'explication.

**Hiérarchie** : la lumière d'abord (où regarder), Globi ensuite (qui parle), le texte en dernier (quoi retenir). Jamais deux choses importantes qui bougent en même temps au même endroit.

## Ce qui rend chaque moment mémorable

- **Ouverture** : le site **s'éteint** en douceur (recul 0,97, assombrissement), quelques étoiles s'allument, Globi arrive de loin en vol avec sa traînée, freine (anticipation), **salue** ; « Bonjour Camille » s'écrit lettre par lettre avec un trait d'or qui se dessine dessous.
- **Chaque étape** : une **pose dédiée** (la loupe pour la prospection, la signature pour l'accord de confidentialité, le doigt pointé pour la marketplace…) et un **accent** qui colore la lumière. Le pont lumineux entre la cible et la bulle dit « c'est de ça que je parle ».
- **Les chiffres** roulent (1 / 6 → 2 / 6) comme un compteur mécanique.
- **Final** : la découpe s'ouvre **en iris** jusqu'à révéler tout le site, la lumière revient, Globi **applaudit**, puis retourne à sa place en bas à gauche en laissant une **signature** : une traînée d'étoiles qui dessine une courbe et finit en éclat doré là où il se pose.

## Garde-fous techniques

- Aucun `filter` ni `backdrop-filter` dans la visite. Le « goo » du pont lumineux vient de sa géométrie (une langue pincée entre deux ressorts), pas d'un filtre.
- Le voile et ses lumières (flaque, faisceau, lueur, découpe, iris) sont peints dans un `<canvas>` à demi-résolution, agrandi par le compositeur, et seulement quand une valeur bouge : au repos, rien n'est repeint. (Un masque SVG plein écran était repeint en entier à chaque image, y compris au repos à cause de la respiration du halo.)
- Ce qui boucle (respiration du halo, étoiles) est en CSS `opacity` ; ce qui se déplace (Globi, la bulle, la perle du pont) a son propre calque (`will-change: transform`).
- Le suivi image par image d'une cible (measure.ts) s'arrête dès qu'elle est trouvée et immobile ; l'élément est retrouvé de temps en temps et son arrondi lu une fois. Défilement et redimensionnement restent écoutés.
- Particules : 14 au plus, en `transform`, recyclées (API Web Animations).
- Le recul du site (scale du conteneur) n'est pas activé : les routes n'ont pas de conteneur commun, et un `transform` sur un ancêtre rattacherait au conteneur tous les éléments `position: fixed` du site (barre de navigation, fiche de démonstration, Data Room), décalés dès que la page est défilée. La profondeur vient du vignettage du voile.
- `useReducedMotion` : pas de vol (Globi apparaît directement), pas de particules, fondus de 150 ms, le texte est affiché d'un bloc.
- Contraste : texte principal blanc à 92 % sur fond `#14131f` (≈ 15:1), texte secondaire blanc à 70 % (≈ 8:1). L'accent lavande sert pour les liens sur fond sombre (indigo seul n'atteint pas AA en petit texte).
- 375 px : la bulle devient une feuille (comme aujourd'hui), le pont lumineux devient un simple rayon vers le bord de la feuille, Globi rétrécit à 76 px.
