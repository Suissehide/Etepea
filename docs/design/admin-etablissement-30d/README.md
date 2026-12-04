# Administration établissement · piste 30d : Résumé utile + Réglages

Maquettes validées dans le projet de design (page « Administration établissement », tour 30). La
30d combine le tableau de bord de la 30b et la page Réglages de la 30c·2.

- `maquettes.html` : les deux écrans, statiques, à ouvrir dans un navigateur.
- `30d-resume.png`, `30d-reglages.png` : une capture par écran.

Noms, chiffres et événements fictifs.

## Constat

`front/src/routes/_authenticated/e/$establishmentId/admin/index.tsx` (« Résumé ») n'affiche que le
nom de l'établissement, un crayon pour le renommer et deux compteurs (Services, Membres) qui
renvoient vers les onglets du même nom. La page sert surtout à renommer.

## Rail de l'échelle établissement

Inchangé en haut : Résumé, Services, Membres, Accès, Journal (`NAVIGATION.establishment` dans
`navigation.ts`).

Nouveau : **Réglages** en bas du rail, au-dessus de l'avatar, comme côté service (icône
`SlidersHorizontal`). Il mène à `/e/$establishmentId/admin/settings`, une nouvelle route.
Permission : la même que le renommage aujourd'hui.

## Écran 1 · Résumé (`30d-resume.png`)

Route : `/e/$establishmentId/admin` (inchangée).

1. **En-tête** (ligne de titre `h-9`) :
   - le nom de l'établissement en titre, **sans crayon** (le renommage passe dans Réglages) ;
   - à droite, « Inviter un membre » (outline) et « Nouveau service » (principal). Ils ouvrent les
     formulaires existants des pages Membres et Services.
2. **Quatre chiffres** en cartes, sur une ligne :
   - Services actifs : « 3 », « sur 4 services » ;
   - Membres : « 29 », « dont 3 administrateurs » ;
   - Accès temporaires : en cours, avec « 1 expire cette semaine » ;
   - Invitations : en attente de réponse.

   Une carte passe en **ambre** (`a-saisir`, fond ambre pâle) quand elle signale quelque chose à
   faire : un accès qui expire sous 7 jours, des invitations sans réponse. Chaque carte mène à sa
   page (Services, Membres, Accès, Membres filtrés sur les invitations).
3. **Tableau des services** (à gauche, largeur restante). Colonnes : Service (pastille d'initiales
   dans la couleur du service + nom), Membres, Coordination, Dernière activité, Statut, « Ouvrir → ».
   - Coordination en ambre quand le service n'a aucun coordinateur.
   - Un service désactivé est grisé, sans « Ouvrir ».
   - « Ouvrir → » bascule dans le service (même logique que le changement de service du rail).
4. **Colonne de droite** (330 px) :
   - **À traiter** : une ligne par point, avec une pastille de couleur et une action à droite
     (service sans coordinateur → « Nommer », accès qui expire → « Prolonger », invitations de plus
     de 7 jours → « Relancer », membres sans service → « Affecter »). Rien à traiter : l'encart
     disparaît ;
   - **Activité récente** : les 4 dernières lignes du journal, heure à gauche, et un lien
     « Journal → ».

## Écran 2 · Réglages (`30d-reglages.png`)

Route nouvelle : `/e/$establishmentId/admin/settings`.

- Repère « Hôpital Haut-Lévêque » au-dessus du titre « Réglages de l'établissement ».
- Champ **Nom de l'établissement**, avec l'aide « Affiché dans le badge, les en-têtes et les
  documents des services. » Il reprend la mutation `useRenameEstablishment` et la validation de
  `RenameEstablishmentForm` (qui n'est plus une popup).
- Champ **Initiales du badge** (court). S'il n'existe pas encore côté back, l'afficher en lecture
  seule (initiales calculées) ou le laisser pour plus tard.
- Bouton « Enregistrer ».
- Sous un filet, « Plus tard ici » : place pour les réglages communs à tous les services (logo,
  coordonnées pour les documents, durée par défaut des accès temporaires…). Texte de maquette, à
  ne pas livrer tel quel.

## Données

| Élément | Source probable |
| --- | --- |
| Services actifs, Membres, administrateurs | `useServicesQuery`, `useMembersQuery` (déjà utilisés) |
| Accès temporaires, expiration | `useGrants` |
| Activité récente | `useActivityLog` (4 dernières lignes) |
| Invitations en attente | membres invités non activés (`members.api.ts`), à vérifier |
| Membres et coordination par service, dernière activité | probablement à exposer côté back |
| Membres sans service | à exposer côté back |

Si une donnée n'est pas encore exposée, livrer l'écran sans elle (colonne ou ligne masquée) plutôt
que de bloquer.

## Ordre suggéré

1. Route `settings` + entrée Réglages dans le rail, renommage déplacé, crayon retiré du Résumé.
2. En-tête avec actions et quatre chiffres (avec l'ambre).
3. Tableau des services.
4. À traiter et Activité récente.
