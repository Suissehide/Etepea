# Sous-thématiques

## Besoin

Une sous-thématique (« A1 ») a un nom, une durée, et se rattache à une ou plusieurs thématiques (« A », « B »).
Dans la recherche « Nouveau rendez-vous », chercher A1 montre les créneaux de A et de B. Un créneau individuel
y est découpé en tranches de la durée de A1, et non plus de la durée de A.

## Aujourd'hui

- La « Sous-thématique » des deux popups est une `Thematic` quelconque, stockée dans `Appointment.thematicId`. Sa durée
  ne sert pas et rien ne la lie à la thématique du créneau.
- Partout, le back lit `appointment.thematic ?? slot.slotTemplate.thematic` : indicateurs ARS/Activité, notifications,
  fiche patient, journal.
- En dev, 56 rendez-vous sur 11 489 ont une thématique différente de celle de leur créneau (20 sont sur un créneau sans
  thématique). Les autres ont la même, ou aucune.

## Modèle

```prisma
model SubThematic {
  id, establishmentId, serviceId
  name       String
  duration   Int            // minutes, obligatoire : c'est sa raison d'être
  role       ThematicRole?  // voir « Indicateurs »
  archivedAt DateTime?      // archivage, comme Thematic
  thematics  SubThematicThematic[]
  appointments Appointment[]
  @@unique([serviceId, name])
}
model SubThematicThematic { subThematicId, thematicId, serviceId ; @@id([subThematicId, thematicId]) }
```

`Appointment.thematicId` disparaît, remplacé par `Appointment.subThematicId` (facultatif). La thématique d'un rendez-vous
est toujours celle de son créneau.

## Migration des données

1. Créneau sans thématique dont tous les rendez-vous portent la même : cette thématique passe sur le créneau modèle.
2. Rendez-vous dont la thématique diffère de celle du créneau : une sous-thématique du même nom (durée de la thématique,
   30 min à défaut, même rôle) est créée et rattachée à la thématique du créneau, puis portée par le rendez-vous.
3. Suppression de la colonne `Appointment.thematicId`.

Aucun nom n'est perdu. Les thématiques d'origine (« SSR Suivi tabacologie »…) restent en place, à archiver à la main
si elles ne servent plus qu'en sous-thématique.

## Indicateurs

Deux de ces rendez-vous divergents portent un rôle ARS sur la thématique choisie, pas sur celle du créneau
(« SMCP Diagnostic éducatif », « SMCP Réactu 1 » sur des créneaux « SMCP Consultation infirmière »). Pour ne pas
changer les chiffres, la sous-thématique peut porter un rôle, et les lectures deviennent
`subThematic.role ?? slot.thematic.role`. Les noms affichés (absences par thématique, notifications) passent à
la thématique du créneau, ou à la sous-thématique quand il y en a une.

## Back

- CRUD `/sub-thematics` calqué sur `/thematic` (liste avec `archived`, création, modification, archivage/restauration),
  permission identique aux réglages des thématiques.
- `POST/PATCH /appointment` : `subThematicId` remplace `thematicId`. Refusé (400) si la sous-thématique n'est pas
  rattachée à la thématique du créneau.
- L'inscription à un parcours, le POST `/legacy-appointments` et l'import Draxa n'écrivent plus de thématique sur le
  rendez-vous.

## Front

- **Réglages > Thématiques** : une seconde liste « Sous-thématiques » (nom, durée, thématiques en choix multiple),
  « Supprimer »/« Restaurer »/« Supprimés » comme les référentiels.
- **Recherche « Nouveau rendez-vous »**, onglet thématique : le sélecteur propose thématiques et sous-thématiques,
  ces dernières suivies du nom de leurs thématiques. Choisir A1 filtre les créneaux sur les thématiques de A1 et
  découpe les créneaux individuels en tranches de `A1.duration`. Le champ « Sous-thématique » de l'étape 2 est
  prérempli avec A1 et ne propose que les sous-thématiques de la thématique du créneau retenu.
- **Popup du Planning** : le champ « Sous-thématique » ne propose que les sous-thématiques de la thématique du
  créneau. En choisir une redécoupe les tranches à sa durée (`getTrancheChoice([sub.duration, thematic.duration])`).
- **Fiche rendez-vous, Agenda, PDF** : affichent la sous-thématique quand il y en a une (même règle que l'actuel
  `appointment.thematic` affiché quand il diffère du créneau).

## Hors périmètre

- Sous-thématiques dans les modèles de parcours ou les créneaux eux-mêmes.
- Recherche par parcours : inchangée, tranches à la durée de la thématique du créneau.
