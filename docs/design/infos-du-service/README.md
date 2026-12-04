# Infos du service : un petit texte libre par service

Maquette 26·note de la page « Réorganisation UI » du projet de design.

- `maquettes.html` : le réglage et l'encart dans le panneau, statiques.
- `infos-du-service-reglage.png` : le réglage.
- `infos-du-service-encart.png` : l'encart en bas du panneau, sur l'Agenda.

Texte d'exemple fictif.

## Le besoin

Un service veut afficher quelques lignes à toute son équipe : consignes, horaires, contact en cas
de problème. Aujourd'hui, rien ne le permet dans l'application.

## L'encart

- En bas du panneau contextuel, juste au-dessus du compte, sur **toutes les sections** de
  l'échelle service.
- Carte blanche à filet `border`, coins de 10 px :
  - une icône `Info` (14 px, `primary-dark`) et le titre (12 px, gras) ;
  - le texte (12 px, interligne aéré), avec gras, italique et liens.
- Rien ne s'affiche si le texte est vide ou si l'encart est désactivé.
- Hors service (réglages du compte, échelles établissement et plateforme) : pas d'encart.

## Le réglage

Réglages › Équipe › **Infos du service**. Même permission que la gestion de l'équipe
(`service-members:manage`).

En-tête : titre « Infos du service », avec dessous « Un petit texte libre affiché à toute l'équipe
de {service} : consignes, horaires, contact en cas de problème. »

Formulaire (à gauche, 640 px max) :

1. Interrupteur **Afficher l'encart à l'équipe**.
2. **Titre** : par défaut « Infos du service », 80 caractères max.
3. **Texte** : une petite barre d'outils (Gras, Italique, Lien) au-dessus de la zone de texte.
   - Balisage léger : `**gras**`, `*italique*`, `[lien](adresse)`.
   - Aide sous le champ, avec un compteur de caractères visibles sur **300**. Elle passe en rouge
     au-delà, et « Enregistrer » est alors désactivé.
4. Bouton **Enregistrer**.

Aperçu (à droite, 340 px) : l'encart tel qu'il apparaîtra, sur fond `surface-douce`.
- Texte vide : « Rien ne s'affiche tant que le texte est vide. »
- Encart désactivé : « L'encart est désactivé : l'équipe ne le voit pas. » sous l'aperçu.

## Données

Portées par le service, côté back : `infoEnabled` (booléen), `infoTitle` et `infoText`
(texte ou `null`).

- `GET /service-info` : lu par tous les membres du service (`referentials:read`).
- `PATCH /service-info` : modifié avec `service-members:manage`.
- Titre ou texte vide → enregistré à `null`.

## État dans le code

Déjà implémenté :

| Rôle | Fichier |
| --- | --- |
| Page de réglage | `front/src/routes/_authenticated/e/$establishmentId/s/$serviceId/_settings/infos-du-service.tsx` |
| Encart et carte | `front/src/components/custom/infosDuService.tsx` (`EncartInfosDuService`, `CarteInfos`) |
| Balisage et limite | `front/src/libs/texteEnrichi.tsx` (`TexteEnrichi`, `INFO_MAX_CARACTERES`) |
| API et requêtes | `front/src/api/serviceInfo.api.ts`, `front/src/queries/useServiceInfo.ts` |
| Entrée de menu | `front/src/navigation/navigation.ts` (rubrique Équipe) |
| Place dans le panneau | `front/src/components/panneau.tsx` |

Ce dossier sert de référence pour les évolutions et les tests. Points à vérifier :

- les liens du texte s'ouvrent dans un nouvel onglet, et seules les adresses `http(s)` et
  `mailto:` sont acceptées (pas de `javascript:`) ;
- l'encart ne doit pas pousser le compte hors de l'écran sur un petit écran : le panneau défile,
  le compte reste visible ;
- le cache de `useServiceInfoQuery` est invalidé après « Enregistrer », pour que l'encart se mette
  à jour sans recharger la page.
