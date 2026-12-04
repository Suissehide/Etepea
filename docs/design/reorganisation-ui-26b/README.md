# Réorganisation UI · piste 26b : rail d'icônes + panneau contextuel

Maquettes validées dans le projet de design (page « Réorganisation UI », tour 26). Ce dossier sert de
point de départ pour l'implémentation.

- `maquettes.html` : toutes les maquettes de la piste 26b, statiques, à ouvrir dans un navigateur.
- `26b-*.png` : une capture par écran.

Les données des maquettes (services autres que Cardiologie, chiffres du Pilotage, texte des infos
du service, noms de patients) sont fictives.

## Écrans

| Fichier | Écran |
| --- | --- |
| `26b-agenda.png` | Agenda : rail, panneau (actions rapides, mini-calendrier, soignants, verrouillés, infos du service), journée par soignant |
| `26b-reglages.png` | Réglages : panneau = sommaire de l'administration par famille |
| `26b-pilotage.png` | Pilotage : panneau = Activité + un lien par jeu d'indicateurs, période en bas |
| `26b-panneau-replie.png` | Panneau replié : poignée sur le bord du rail, contenu non décalé |
| `26b-panneau-ouvert-poignee.png` | Panneau ouvert : la même poignée sur le bord du panneau |
| `26b-changer-de-service.png` | Badge du service en haut du rail, liste des services ouverte |
| `26b-survol-reglages.png` | Menu flottant au survol de l'icône Réglages |
| `26b-infos-du-service.png` | Réglage « Infos du service » |

## Principe

L'écran se compose de trois colonnes.

1. **Rail** (76 px, fond blanc, filet à droite). De haut en bas :
   - le logo (la grille de carrés) ;
   - le badge du service courant (initiales sur la couleur du service) ;
   - les sections : Accueil (Dashboard), Agenda, Patients, Suivi, Pilotage ;
   - en bas : Réglages, puis l'avatar du compte.

   Une section, c'est une icône avec son libellé en dessous (10 px). La section active a un fond
   `primary/10` et un texte `primary`.
2. **Panneau contextuel** (248 px, fond `surface-douce`, filet à droite), présent sur toutes les
   sections. De haut en bas :
   - le titre de la section (18 px, gras), avec dessous le nom complet du service et de
     l'établissement (12 px, `text-light`) ;
   - les **actions rapides**, sur toutes les sections : « Nouveau RDV » (bouton principal) et
     « Patient » (bouton outline), côte à côte ;
   - le contenu propre à la section (voir plus bas) ;
   - en bas, l'encart « Infos du service » s'il est renseigné et activé.
3. **Contenu** de la page.

La barre du haut actuelle (`Navbar`) disparaît. Ce qu'elle portait est réparti ainsi :

- le service : badge du rail et titre du panneau ;
- les onglets : rail ;
- le menu Administration : Réglages dans le rail ;
- les notifications : à placer, par exemple un bouton cloche en haut à droite du contenu, comme
  sur la maquette Agenda, ou dans le rail au-dessus de l'avatar.

## Comportements

- **Changer de section** : un clic sur une icône du rail navigue vers la section. Rien ne
  s'ouvre par-dessus.
  - Réglages et Pilotage rouvrent la **dernière page visitée** de la section : Planning la
    première fois pour les Réglages, Activité pour le Pilotage.
- **Accès direct** : le survol de Réglages ou de Pilotage (ou un clic droit) ouvre un menu
  flottant avec les pages de la section, rangées par famille. Il se ferme dès qu'on choisit ou
  qu'on s'en éloigne.
- **Changer de service** : un clic sur le badge ouvre la liste des services du compte.
  - Les services sont rangés par établissement, avec une recherche si la liste est longue.
  - Un lien en bas mène à « Administration de l'établissement », visible seulement pour qui
    l'administre.
  - Après le changement, on reste sur la **même section** dans le nouveau service.
  - Cette logique remplace celle de `FilAriane` : reprendre sa source de données et ses
    garde-fous.
- **Droits** : le rail et le panneau n'affichent que ce que le rôle autorise (même règle que
  `NAVIGATION` aujourd'hui). Une famille vide n'a pas de titre, et une section sans aucune page
  autorisée disparaît du rail.

## Replier le panneau (correctif)

Constat dans le code actuel (`dashboard.layout.tsx`) : replié, le bouton « Déplier » est en absolu
(`absolute left-3 top-5`) dans une marge ajoutée au contenu (`md:pl-14` au lieu de `md:pl-6`). Il crée
une colonne vide et ne s'aligne pas sur la ligne de titre des pages.

À faire :

- une **poignée** ronde de 26 px (fond blanc, filet `border`, légère ombre, chevron 14 px),
  **à cheval sur le bord droit** de la colonne qui précède le contenu :
  - panneau replié : sur le bord du rail, chevron vers la droite, « Déplier le panneau » ;
  - panneau ouvert : sur le bord du panneau, chevron vers la gauche, « Replier le panneau ».

  Elle remplace le bouton `PanelLeftClose` de l'en-tête du panneau et le bouton `PanelLeftOpen`
  de `main`.
- Verticalement, elle est **centrée sur l'axe de la ligne de titre** : marge haute du contenu
  (20 px en `md:py-5`) + la moitié de la hauteur du titre (36 px, `h-9`), soit un centre à 38 px.
- Le contenu garde **la même marge** replié ou non (`md:pl-6`). Seule la largeur du panneau
  s'anime.
- La poignée est cachée sous `md`, où le panneau est un tiroir.

## Panneau par section

- **Agenda** (`26b-agenda.png`) :
  - un mini-calendrier du mois, avec la semaine affichée en bleu pâle et le jour choisi en bleu
    plein ;
  - « Mes soignants » : des cases à cocher dans la couleur de chaque soignant, le nombre de
    créneaux du jour à droite, et un lien « Tous » ;
  - un interrupteur « Créneaux verrouillés ».

  Le panneau reprend les filtres de `dashboardFilter` et de `soignantFilter.section.tsx`, mais
  en version claire.
- **Dashboard** : même panneau que l'Agenda pour les filtres (Parcours / Soignants / Salles comme
  aujourd'hui), sans le mini-calendrier si la page a déjà sa navigation de semaine.
- **Réglages** (`26b-reglages.png`) :
  - le sommaire de l'administration par famille, en reprenant `RUBRIQUES` et `parRubrique` de
    `navigation.ts` (Organisation, Patients, Équipe), avec la description d'une ligne de chaque
    page ; « Infos du service » fait partie d'Équipe ;
  - la page ouverte en surbrillance ;
  - « RDV de l'ancienne app » en encart ambre en bas, avec le nombre de rendez-vous à reporter,
    affiché seulement si la fonctionnalité est active (logique actuelle de `MenuAdministration`).

  Le contenu affiche un repère « Réglages › Famille » au-dessus du titre de la page.
- **Pilotage** (`26b-pilotage.png`) :
  - Activité, puis un lien par jeu d'indicateurs actif (comme `parJeu` aujourd'hui) ;
  - le réglage commun (la période) en bas du panneau, pour qu'il reste en place d'une page à
    l'autre.
- **Patients, Suivi** : actions rapides et filtres de la page s'il y en a.

## Agenda « par soignant »

Le contenu de `26b-agenda.png` présente la journée **en colonnes, une par soignant coché**, comme
un planning de ressources, avec un sélecteur « Liste / Par soignant / Semaine ». C'est une vue
nouvelle : la vue actuelle en tableaux groupés par soignant devient « Liste ».

Elle peut être livrée dans une seconde étape, indépendante de la navigation.

## Infos du service (nouveau)

- **Encart** en bas du panneau : une icône « i », un titre et un texte libre court.
- **Réglage** dans Réglages › Équipe › Infos du service (`26b-infos-du-service.png`) :
  - un interrupteur « Afficher l'encart à l'équipe » ;
  - un titre (par défaut « Infos du service ») ;
  - un texte avec gras, italique et liens, limité à 300 caractères ;
  - un aperçu.
- **Données** : à porter par le service, côté back (par exemple `infoTitle`, `infoText`,
  `infoEnabled`, ou une table dédiée). Le texte est lu par tous les membres du service, et
  modifié avec la même permission que les autres réglages du service.

Rien ne s'affiche si le texte est vide ou si l'encart est désactivé.

## Thème

Thème clair partout : rail blanc, panneau `surface-douce`, contenu blanc, filets `border`. Plus de
coque bleu nuit (`bg-foreground`) autour de l'application. Le bleu (`primary`) est réservé à
l'actif, à la sélection et aux actions.

## Points d'entrée dans le code

- `front/src/navigation/navigation.ts` : la table `NAVIGATION` reste la source unique. Elle devra
  dire pour chaque section son icône et ce que le panneau affiche. `MENU_GROUPS`,
  `TAB_MENU_GROUPS` et `rubrique` deviennent les sections du rail et leurs sommaires.
  `navigation.test.ts` vérifie que chaque écran a un point d'entrée : à garder vrai.
- `front/src/components/navbar.tsx` :
  - `useOnglets` garde le calcul des droits ;
  - `MenuAdministration` et `MenuOnglet` sont remplacés par le panneau et le menu flottant.
- `front/src/components/dashboard.layout.tsx` et `custom/sidebar/sidebar.tsx` : le layout passe à
  rail + panneau + contenu.
  - Les `quickActions` passées page par page (`AddPatientForm`, `AddPatientToSlotForm` sur
    l'Agenda) deviennent globales, en tête du panneau.
  - Les `components` (`dashboardFilter`, `pathway`, `diagnostic`…) restent le contenu propre à la
    page dans le panneau.
- `front/src/components/custom/filAriane.tsx` : sa logique de changement de service passe dans le
  badge du rail.
- `front/src/components/navigationMobile.tsx` : sur téléphone, le rail devient une barre d'onglets
  en bas ou un tiroir. À décider : la maquette ne couvre que l'ordinateur.
- Échelles **établissement** et **plateforme** : même structure, avec le rail de l'échelle et ses
  propres sections. Non maquetté.

## Ordre suggéré

1. Layout rail + panneau + contenu en thème clair, avec les sections existantes, les actions
   rapides en tête du panneau et le badge de service.
2. Sommaires Réglages et Pilotage dans le panneau, avec la dernière page visitée et le menu au
   survol.
3. Infos du service : back, réglage, encart.
4. Vue Agenda « par soignant » et mini-calendrier.
