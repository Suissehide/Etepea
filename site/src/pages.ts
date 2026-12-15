// Pages de contenu du site (en français seulement) : fonctionnalités, profils,
// sécurité, FAQ, À propos et ressources. Chaque entrée devient une URL pré-rendue.
// Dans les textes, **gras** et [lien](url) sont interprétés à l'affichage.

export type Screen = { src: string; alt: string; focus?: string };

export type Section = {
  title: string;
  text?: string[];
  points?: string[];
  screen?: Screen;
};

export type ContentPage = {
  slug: string;
  // Nom court : fil d'Ariane, cartes et pied de page.
  label: string;
  kind: "hub" | "feature" | "audience" | "info" | "article";
  parent?: string;
  title: string;
  description: string;
  h1: string;
  lead: string;
  screen?: Screen;
  sections?: Section[];
  faq?: [string, string][];
  children?: string[];
  related?: string[];
  // Articles : dates au format AAAA-MM-JJ et sources citées.
  published?: string;
  updated?: string;
  sources?: [string, string][];
};

const SCREENS = {
  planning: "/screens/planning.jpg",
  agenda: "/screens/agenda.jpg",
  suivi: "/screens/suivi.jpg",
  patients: "/screens/patients.jpg",
};

export const CONTENT_PAGES = {
  // ─── Fonctionnalités ────────────────────────────────────────────────
  fonctionnalites: {
    slug: "fonctionnalites",
    label: "Fonctionnalités",
    kind: "hub",
    title: "Fonctionnalités du logiciel de gestion de l'ETP | Etepea",
    description:
      "Planning par cycles, agenda du jour, suivi des présences, dossier et diagnostic éducatif, indicateurs ARS : tout ce que fait Etepea pour votre programme d'éducation thérapeutique.",
    h1: "Tout ce qu'il faut pour faire tourner un programme d'ETP",
    lead: "Etepea couvre le quotidien d'un programme d'éducation thérapeutique du patient, de la construction du planning jusqu'au rapport d'activité. Chaque écran sert une étape précise du travail de l'équipe.",
    children: ["planning", "agenda", "suivi", "diagnostic", "indicateurs"],
  },
  planning: {
    slug: "fonctionnalites/planning-etp",
    parent: "fonctionnalites",
    label: "Planning par cycles",
    kind: "feature",
    title: "Planning des programmes d'ETP par cycles | Etepea",
    description:
      "Construisez le planning de votre programme d'ETP une seule fois : Etepea répète le cycle de séances, gère les semaines fermées, signale les conflits de salle et exporte le planning en PDF.",
    h1: "Le planning de votre programme d'ETP, construit une fois, répété tout seul",
    lead: "Un programme d'éducation thérapeutique suit le plus souvent un **cycle de quelques semaines** qui se répète toute l'année. Avec Etepea, vous posez ce cycle une fois, et le logiciel le déroule aussi longtemps que dure le programme.",
    screen: {
      src: SCREENS.planning,
      alt: "Planning d'un cycle de séances d'ETP dans Etepea",
      focus: "70% 0%",
    },
    sections: [
      {
        title: "Une trame de parcours, des séances datées",
        text: [
          "Chaque parcours a sa **trame** : la liste des séances qui le composent, collectives ou individuelles, avec leur thématique, leur salle et les soignants qui les animent. Une séance est placée par rapport au début du parcours (par exemple « deuxième mardi, 10 h »).",
          "Quand un patient commence son parcours, Etepea en tire **les séances réelles**, datées, dans l'agenda du service. Vous n'avez plus à recopier le planning d'un groupe sur le suivant.",
        ],
      },
      {
        title: "Un cycle qui se répète, semaines fermées comprises",
        text: [
          "Vous choisissez la semaine de départ et la longueur du cycle. Les **semaines interdites** (congés, fermeture du service) sont neutralisées : aucune séance n'y est posée.",
        ],
        points: [
          "Allonger ou raccourcir le cycle à tout moment",
          "Dupliquer ou déplacer plusieurs séances d'un coup",
          "Mettre à jour les parcours déjà lancés après une modification de la trame",
          "Verrouiller une séance pour qu'elle ne bouge plus",
        ],
      },
      {
        title: "Les conflits repérés avant la séance",
        text: [
          "Une salle occupée deux fois, un soignant attendu à deux endroits : Etepea le signale **au moment où vous planifiez**, pas le matin même. Une vue d'occupation des salles montre les places restantes.",
        ],
      },
      {
        title: "Un planning à imprimer et un historique",
        points: [
          "Export PDF du planning par soignant, par salle ou par période",
          "Programme PDF personnalisé à remettre au patient",
          "Chaque modification tracée dans le journal d'activité",
          "Une suppression se restaure depuis l'historique",
        ],
      },
    ],
    related: ["agenda", "suivi", "indicateurs"],
  },
  agenda: {
    slug: "fonctionnalites/agenda-des-seances",
    parent: "fonctionnalites",
    label: "Agenda du jour",
    kind: "feature",
    title: "Agenda des séances d'éducation thérapeutique | Etepea",
    description:
      "L'agenda du jour d'Etepea réunit les séances d'ETP, les patients attendus, les salles et les soignants. Présences, accompagnants et transmissions se notent sur place.",
    h1: "L'agenda du jour : qui vient, où et avec qui",
    lead: "Le matin, chaque soignant ouvre l'agenda et sait **quelles séances il anime, quels patients sont attendus et dans quelle salle**. Fini le tableau blanc et les appels au secrétariat.",
    screen: {
      src: SCREENS.agenda,
      alt: "Agenda du jour d'un service d'ETP dans Etepea",
    },
    sections: [
      {
        title: "Une vue en liste ou par soignant",
        text: [
          "L'agenda présente la journée en liste, ou en **colonnes par soignant** pour voir d'un coup d'œil la charge de chacun. Les séances collectives affichent leurs places restantes.",
        ],
      },
      {
        title: "Les présences notées pendant la séance",
        points: [
          "Présence ou absence pointée en un clic, avec le motif d'un refus",
          "Accompagnant du patient noté sur place",
          "Rendez-vous et patients ajoutés directement depuis le calendrier",
        ],
      },
      {
        title: "Des transmissions entre intervenants",
        text: [
          "Chaque rendez-vous porte ses **notes de transmission**. L'infirmière qui anime l'atelier de l'après-midi lit ce que la diététicienne a noté le matin, sans courir après elle.",
        ],
      },
    ],
    related: ["planning", "suivi", "diagnostic"],
  },
  suivi: {
    slug: "fonctionnalites/suivi-des-presences",
    parent: "fonctionnalites",
    label: "Suivi des présences",
    kind: "feature",
    title: "Suivi des présences aux ateliers d'ETP | Etepea",
    description:
      "Remplacez les feuilles de présence : Etepea croise patients, parcours et jours du mois pour lire la participation de chacun aux séances d'éducation thérapeutique.",
    h1: "La participation de chaque patient, lisible d'un coup d'œil",
    lead: "Le suivi mensuel croise **les patients, leurs parcours et les jours du mois**. Une absence répétée se voit tout de suite, sans relire une pile de feuilles d'émargement.",
    screen: {
      src: SCREENS.suivi,
      alt: "Vue mensuelle du suivi des présences dans Etepea",
    },
    sections: [
      {
        title: "Une seule vue pour tout le service",
        points: [
          "Un mois entier par parcours et par patient",
          "Présence pointée en un clic depuis la grille",
          "Filtres par patient ou par parcours",
        ],
      },
      {
        title: "Des chiffres qui servent au rapport d'activité",
        text: [
          "Chaque présence pointée alimente les **indicateurs du service** : nombre de séances suivies, patients ayant terminé leur parcours, motifs d'arrêt. Au moment du rapport, il n'y a plus rien à recompter.",
        ],
      },
    ],
    related: ["agenda", "indicateurs", "diagnostic"],
  },
  diagnostic: {
    slug: "fonctionnalites/diagnostic-educatif",
    parent: "fonctionnalites",
    label: "Dossier et diagnostic éducatif",
    kind: "feature",
    title: "Dossier patient et diagnostic éducatif (BEP) | Etepea",
    description:
      "Tenez le dossier éducatif et le bilan éducatif partagé (diagnostic éducatif) de vos patients d'ETP avec des modèles adaptés à votre programme, et remettez-leur leur programme en PDF.",
    h1: "Le dossier éducatif et le diagnostic éducatif au même endroit",
    lead: "Chaque patient a un dossier qui réunit son **inclusion dans le programme**, ses parcours, ses séances et son **bilan éducatif partagé**. L'équipe travaille sur la même information, à jour.",
    screen: {
      src: SCREENS.patients,
      alt: "Dossier patient et diagnostic éducatif dans Etepea",
    },
    sections: [
      {
        title: "Un diagnostic éducatif structuré",
        text: [
          "Le diagnostic éducatif suit une trame : qualité de vie, connaissances de la maladie, facteurs de risque, savoir-faire du patient, puis **objectifs négociés** et suivi. Chaque facteur (tension artérielle, HbA1c, LDL, adhésion au traitement, alimentation, stress, tabac, activité physique…) a ses propres champs.",
          "Des **modèles de diagnostic** permettent de n'activer que ce qui compte pour votre programme. Un service de diabétologie et un service de réadaptation cardiaque n'ont pas la même grille.",
        ],
      },
      {
        title: "Une fiche patient à la mesure du service",
        points: [
          "Identité, contexte social, inclusion et sortie du programme",
          "Onglets et champs de la fiche choisis par le service",
          "Planning individuel du patient",
          "Journal de qui a consulté le dossier et quand",
        ],
      },
      {
        title: "Un programme PDF à remettre au patient",
        text: [
          "En un clic, le patient reçoit **son programme** : une couverture, le calendrier de ses prochaines séances et une page de conseils, avec des pages facultatives selon votre programme.",
        ],
      },
    ],
    related: ["agenda", "indicateurs", "securite"],
  },
  indicateurs: {
    slug: "fonctionnalites/indicateurs-ars",
    parent: "fonctionnalites",
    label: "Indicateurs ARS",
    kind: "feature",
    title: "Indicateurs ARS et rapport d'activité ETP | Etepea",
    description:
      "Etepea calcule les indicateurs de votre programme d'ETP au fil des saisies : grille ARS fournie, jeux d'indicateurs propres au service et export Excel sur la période de votre choix.",
    h1: "Les indicateurs de votre programme d'ETP, prêts pour le rapport à l'ARS",
    lead: "Chaque année, un programme d'ETP rend compte de son activité à l'ARS et prépare ses évaluations. Etepea **calcule les indicateurs à partir de ce que l'équipe saisit déjà** : séances planifiées, présences pointées, diagnostics éducatifs.",
    sections: [
      {
        title: "La grille ARS, déjà prête",
        text: [
          "Les indicateurs habituellement demandés par l'ARS sont **fournis d'origine**. Ceux qui se calculent sont remplis automatiquement. Il reste à compléter ce qui ne peut pas l'être, comme l'appréciation de l'équipe.",
        ],
      },
      {
        title: "Vos propres jeux d'indicateurs",
        text: [
          "L'auto-évaluation annuelle repose sur les indicateurs que **votre équipe** a choisis. Chaque service compose ses jeux d'indicateurs selon ce qu'il doit suivre : activité, processus, résultats.",
        ],
      },
      {
        title: "Un export Excel sur la période voulue",
        points: [
          "Une année civile pour le rapport d'activité",
          "Quatre ans pour l'évaluation quadriennale",
          "N'importe quelle période pour un comité de pilotage",
        ],
      },
    ],
    related: ["evaluation", "suivi", "coordination"],
  },

  // ─── Pour qui ───────────────────────────────────────────────────────
  "pour-qui": {
    slug: "pour-qui",
    label: "Pour qui",
    kind: "hub",
    title: "Pour qui est Etepea ? Coordination, direction, DSI | Etepea",
    description:
      "Etepea s'adresse aux équipes qui portent un programme d'éducation thérapeutique : coordinateurs et soignants, directions d'établissement, DSI et DPO.",
    h1: "Un logiciel pour toute l'équipe d'un programme d'ETP",
    lead: "Un programme d'éducation thérapeutique mobilise des soignants, une coordination, une direction et un service informatique. Chacun attend autre chose d'un logiciel.",
    children: ["coordination", "direction", "dsi"],
  },
  coordination: {
    slug: "pour-qui/coordination-etp",
    parent: "pour-qui",
    label: "Coordination et soignants",
    kind: "audience",
    title: "Logiciel pour coordinateurs de programme d'ETP | Etepea",
    description:
      "Coordinateur ou coordinatrice d'un programme d'ETP ? Etepea répète votre planning, prépare l'agenda de l'équipe, suit les présences et calcule les indicateurs pour l'ARS.",
    h1: "Coordinateurs d'ETP : moins de tableurs, plus de temps avec les patients",
    lead: "La coordination d'un programme d'ETP passe une bonne part de son temps à **refaire le planning, relancer les présences et recompter les séances**. Etepea prend ce travail à sa charge.",
    sections: [
      {
        title: "Ce qui change pour la coordination",
        points: [
          "Un planning qui se répète seul d'un cycle à l'autre",
          "Les conflits de salle et de soignant signalés avant la séance",
          "Chaque modification du planning tracée et réversible",
          "Des indicateurs à jour pour le rapport d'activité",
        ],
      },
      {
        title: "Ce qui change pour les soignants et le secrétariat",
        points: [
          "L'agenda du jour avec les patients attendus",
          "Une présence pointée en un clic",
          "Des transmissions écrites entre intervenants",
          "Le dossier éducatif et le diagnostic au même endroit",
        ],
      },
      {
        title: "Des droits adaptés à chaque métier",
        text: [
          "Le **secrétariat** gère l'identité et les rendez-vous des patients sans voir le contenu clinique. Les **intervenants** accèdent à l'agenda, aux patients et aux diagnostics. La **coordination** règle le programme. Chaque rôle se règle droit par droit.",
        ],
      },
    ],
    related: ["planning", "indicateurs", "declaration"],
  },
  direction: {
    slug: "pour-qui/direction",
    parent: "pour-qui",
    label: "Direction",
    kind: "audience",
    title: "Piloter l'activité d'ETP de l'établissement | Etepea",
    description:
      "Pour les directions d'établissement : une activité d'éducation thérapeutique lisible, des indicateurs prêts pour l'ARS et des données cloisonnées par service.",
    h1: "Une activité d'éducation thérapeutique enfin lisible pour la direction",
    lead: "L'ETP est souvent portée par quelques soignants motivés, sur des fichiers que personne d'autre ne sait lire. Etepea rend cette activité **visible, mesurable et transmissible**.",
    sections: [
      {
        title: "Ce que la direction y gagne",
        points: [
          "Une vision claire des séances réalisées et des patients suivis",
          "Des indicateurs prêts pour le rapport annuel à l'ARS",
          "Un programme qui ne dépend plus du tableur d'une seule personne",
          "Des accès tracés et des données cloisonnées par service",
        ],
      },
      {
        title: "Plusieurs services, un seul outil",
        text: [
          "Chaque service de l'établissement a son espace, ses parcours et ses patients. **Deux services ne voient jamais les données l'un de l'autre**, mais l'établissement n'a qu'un outil à déployer et à maintenir.",
        ],
      },
      {
        title: "Une mise en place progressive",
        text: [
          "On commence par une démonstration sur vos propres parcours, puis le paramétrage, l'invitation de l'équipe et un premier cycle. Un service peut démarrer seul avant que d'autres ne le rejoignent.",
        ],
      },
    ],
    related: ["indicateurs", "securite", "faq"],
  },
  dsi: {
    slug: "pour-qui/dsi-dpo",
    parent: "pour-qui",
    label: "DSI et DPO",
    kind: "audience",
    title: "Etepea pour les DSI et DPO : sécurité et données de santé",
    description:
      "Installation chez vous, données cloisonnées, comptes sur invitation, rôles réglés droit par droit, journal des accès : ce que les DSI et DPO doivent savoir sur Etepea.",
    h1: "DSI et DPO : ce qu'il faut savoir avant de déployer Etepea",
    lead: "Etepea manipule des données de santé. Il a été conçu pour que **l'établissement en garde la maîtrise** : installation dans votre système d'information, accès bornés et tracés.",
    sections: [
      {
        title: "Installé chez vous",
        text: [
          "Etepea s'installe **sur les serveurs de votre établissement ou chez votre hébergeur certifié HDS**. Les données de vos patients ne quittent pas votre système d'information. C'est une application web : rien à installer sur les postes, un navigateur récent suffit.",
        ],
      },
      {
        title: "Des accès maîtrisés",
        points: [
          "Données cloisonnées par établissement et par service",
          "Comptes sur invitation : personne ne s'inscrit seul",
          "Rôles réglés droit par droit, écran par écran",
          "Désactivation d'un compte en un geste",
        ],
      },
      {
        title: "Une traçabilité native",
        points: [
          "Journal des accès aux dossiers patients : qui a ouvert quoi et quand",
          "Journal d'activité : qui a créé, modifié ou supprimé quoi",
        ],
      },
    ],
    related: ["securite", "faq", "direction"],
  },

  // ─── Pages d'information ────────────────────────────────────────────
  securite: {
    slug: "securite",
    label: "Sécurité et conformité",
    kind: "info",
    title: "Sécurité et conformité des données de santé | Etepea",
    description:
      "Comment Etepea protège les données de santé de vos patients : installation dans votre établissement, cloisonnement, rôles, journal des accès, RGPD et réversibilité.",
    h1: "Sécurité et conformité : vos données de santé restent chez vous",
    lead: "Cette page résume ce qu'un établissement doit savoir pour évaluer Etepea. Elle peut être jointe à un dossier d'achat ou transmise à votre DSI et à votre DPO.",
    sections: [
      {
        title: "Hébergement : installé chez vous",
        text: [
          "Etepea s'installe **sur les serveurs de votre établissement ou chez votre hébergeur certifié HDS**. Les données de vos patients ne quittent pas votre système d'information et restent sous la responsabilité de votre établissement.",
          "Nous vous accompagnons pour l'installation et les mises à jour, selon les règles d'accès de votre DSI.",
        ],
      },
      {
        title: "Cloisonnement des données",
        text: [
          "Chaque établissement, et dans un établissement chaque service, ne voit **que ses propres patients**. Les parcours, séances, dossiers et indicateurs sont rattachés à un service. Deux structures ne se croisent jamais.",
        ],
      },
      {
        title: "Comptes et droits",
        points: [
          "Comptes créés sur invitation, rattachés à un établissement puis à un ou plusieurs services",
          "Rôles de base : coordination, intervenant, secrétariat, lecture seule",
          "Chaque rôle se règle droit par droit, écran par écran",
          "Le secrétariat et la lecture seule n'accèdent pas au contenu clinique",
          "Un compte désactivé perd immédiatement tous ses accès",
        ],
      },
      {
        title: "Traçabilité",
        points: [
          "Journal des accès aux dossiers : chaque consultation d'un dossier patient est enregistrée",
          "Journal d'activité : chaque création, modification ou suppression, avec son auteur et sa date",
          "Restauration d'une suppression du planning depuis l'historique",
        ],
      },
      {
        title: "Protection technique",
        points: [
          "Application web servie en HTTPS",
          "Session portée par un cookie httpOnly, inaccessible aux scripts de la page",
          "Aucun traceur publicitaire, ni dans l'application ni sur ce site",
        ],
      },
      {
        title: "RGPD et réversibilité",
        text: [
          "Votre établissement reste **responsable du traitement** des données de ses patients. Etepea ne collecte que ce qui sert au programme d'ETP, et chaque service choisit les champs de sa fiche patient.",
          "Comme les données sont installées chez vous, elles restent **à votre disposition** à tout moment. Les indicateurs s'exportent en Excel et les plannings en PDF.",
        ],
      },
    ],
    related: ["dsi", "faq", "a-propos"],
  },
  faq: {
    slug: "faq",
    label: "Questions fréquentes",
    kind: "info",
    title: "Questions fréquentes sur Etepea, logiciel de gestion de l'ETP",
    description:
      "Hébergement, mise en place, droits d'accès, indicateurs ARS, diagnostic éducatif, tarif : les réponses aux questions les plus fréquentes sur Etepea.",
    h1: "Questions fréquentes",
    lead: "Vous ne trouvez pas votre réponse ? Écrivez-nous à [contact@etepea.fr](mailto:contact@etepea.fr) ou demandez une démonstration.",
    faq: [
      [
        "Qu'est-ce qu'Etepea ?",
        "Etepea est un logiciel web de gestion des programmes d'éducation thérapeutique du patient (ETP). Il sert à planifier les séances par cycles, à tenir l'agenda du service, à suivre les présences, à tenir le dossier et le diagnostic éducatif des patients, et à préparer les indicateurs demandés par l'ARS.",
      ],
      [
        "À quels programmes d'ETP s'adresse-t-il ?",
        "À tout programme qui alterne séances collectives et rendez-vous individuels, quelle que soit la pathologie : diabète, maladies cardiovasculaires, obésité, maladies respiratoires, réadaptation… Les modèles de diagnostic éducatif et la fiche patient s'adaptent à chaque programme.",
      ],
      [
        "Où sont hébergées les données des patients ?",
        "Chez vous. Etepea s'installe sur les serveurs de votre établissement ou chez votre hébergeur certifié HDS. Les données de vos patients ne quittent pas votre système d'information.",
      ],
      [
        "Faut-il installer quelque chose sur les postes ?",
        "Non. Etepea est une application web : un navigateur récent suffit, sur un poste fixe comme sur une tablette.",
      ],
      [
        "Qui peut voir les dossiers des patients ?",
        "Seuls les comptes invités dans le service, selon leur rôle. Le secrétariat et la lecture seule n'accèdent pas au contenu clinique. Chaque consultation d'un dossier est enregistrée dans un journal des accès.",
      ],
      [
        "Etepea prépare-t-il le rapport d'activité pour l'ARS ?",
        "Oui pour la partie chiffrée. Les indicateurs demandés par l'ARS sont fournis d'origine et se remplissent au fil des saisies. Il reste à compléter ce qui ne se calcule pas. Les indicateurs s'exportent en Excel sur la période de votre choix.",
      ],
      [
        "Peut-on adapter le diagnostic éducatif à notre programme ?",
        "Oui. Les modèles de diagnostic permettent de n'activer que les champs utiles à votre programme, et chaque service choisit les onglets et les champs de sa fiche patient.",
      ],
      [
        "Plusieurs services peuvent-ils utiliser Etepea ?",
        "Oui. Chaque service a ses parcours, ses patients et ses indicateurs, et ne voit jamais les données d'un autre service. Une même personne peut travailler dans plusieurs services.",
      ],
      [
        "Comment se passe la mise en place ?",
        "En quatre étapes : une démonstration de trente minutes sur vos parcours, le paramétrage (services, parcours, rôles, modèles de diagnostic, fiche patient), l'invitation de l'équipe, puis le premier cycle.",
      ],
      [
        "Etepea est-il un dispositif médical ?",
        "Non. Etepea est un outil d'organisation et de suivi du programme : il ne pose pas de diagnostic médical et ne calcule pas de traitement.",
      ],
      [
        "Combien coûte Etepea ?",
        "Le tarif dépend du nombre de services et du mode d'installation. Demandez une démonstration : nous vous faisons ensuite une proposition adaptée à votre établissement.",
      ],
    ],
    related: ["securite", "fonctionnalites", "a-propos"],
  },
  "a-propos": {
    slug: "a-propos",
    label: "À propos",
    kind: "info",
    title: "À propos d'Etepea, logiciel né dans un service d'ETP",
    description:
      "Etepea est né dans un service de réadaptation cardiaque qui anime un programme d'éducation thérapeutique. Pourquoi il existe, qui le construit et où il va.",
    h1: "Un logiciel né dans un service d'éducation thérapeutique",
    lead: "Etepea a d'abord été l'outil d'un **service de réadaptation cardiaque** qui anime un programme d'ETP. Il a grandi à partir de son quotidien : des cycles de séances, des ateliers collectifs, des rendez-vous individuels et un rapport à rendre chaque année.",
    sections: [
      {
        title: "Rendre du temps aux soignants",
        text: [
          "Derrière chaque programme d'éducation thérapeutique, il y a des soignants qui ont choisi ce métier pour accompagner des patients. Une infirmière, une diététicienne, un kinésithérapeute, une coordinatrice. Ils croient à ce qu'ils font, parce qu'ils voient des patients reprendre la main sur leur maladie.",
          "Pourtant, une bonne part de leur temps part ailleurs : **recopier le planning du cycle suivant**, chercher qui vient ce matin et dans quelle salle, **recompter les présences** pour le rapport annuel. Ce temps-là, ils ne le passent pas avec les patients.",
          "Etepea existe pour **le leur rendre**. Tout ce qui peut se répéter, se calculer ou se retrouver tout seul, le logiciel s'en charge.",
        ],
      },
      {
        title: "Construit avec une équipe, pas pour elle",
        text: [
          "Etepea n'est pas parti d'un cahier des charges. Il a été construit **au contact de l'équipe qui l'utilise chaque jour**, écran par écran, en partant de ses habitudes et de ses irritations. Chaque fonction répond à une situation vécue dans le service.",
        ],
      },
      {
        title: "Ce qui guide nos choix",
        points: [
          "Partir du travail réel des équipes, écran par écran",
          "Laisser les données de santé chez l'établissement",
          "Ne demander à personne de saisir deux fois la même information",
          "Rester simple pour un soignant qui ouvre l'outil entre deux séances",
        ],
      },
      {
        title: "Qui est derrière Etepea",
        text: [
          "Je m'appelle **Léo Couffinhal**, je suis développeur indépendant. Aujourd'hui, je construis Etepea seul. C'est ce qui permet d'écouter chaque retour et de corriger vite : la personne qui vous fait la démonstration est celle qui écrit le code.",
          "Demain, l'objectif est de faire grandir Etepea en **une petite équipe**, avec des profils venus du soin, pour accompagner plus d'établissements sans perdre cette proximité. Les premiers services qui nous rejoignent auront leur mot à dire sur la suite.",
        ],
      },
    ],
    related: ["fonctionnalites", "securite", "faq"],
  },

  // ─── Ressources ─────────────────────────────────────────────────────
  ressources: {
    slug: "ressources",
    label: "Ressources",
    kind: "hub",
    title: "Ressources pour les programmes d'ETP : guides pratiques | Etepea",
    description:
      "Guides pratiques pour les coordinateurs et les équipes d'éducation thérapeutique du patient : déclaration à l'ARS, évaluations, rapport d'activité.",
    h1: "Ressources pour les équipes d'éducation thérapeutique",
    lead: "Des guides pratiques pour faire vivre un programme d'ETP : les démarches auprès de l'ARS, les évaluations et l'organisation de l'équipe.",
    children: ["declaration", "evaluation"],
  },
  declaration: {
    slug: "ressources/declarer-programme-etp-ars",
    parent: "ressources",
    label: "Déclarer un programme d'ETP à l'ARS",
    kind: "article",
    published: "2026-12-15",
    updated: "2026-12-15",
    title: "Déclarer un programme d'ETP à l'ARS : étapes, pièces et délais",
    description:
      "Depuis 2021, un programme d'éducation thérapeutique se déclare à l'ARS au lieu d'être autorisé. Qui peut déclarer, quelles pièces fournir, quels délais et quelles obligations ensuite.",
    h1: "Déclarer un programme d'ETP à l'ARS : le guide pratique",
    lead: "Depuis le **1er janvier 2021**, un programme d'éducation thérapeutique du patient n'est plus autorisé par l'ARS : il lui est **déclaré**. La démarche est plus légère, mais elle a ses règles. Voici les étapes, les pièces à fournir et les obligations qui suivent la déclaration.",
    sections: [
      {
        title: "Ce qui a changé en 2021",
        text: [
          "Le **décret n° 2020-1832 du 31 décembre 2020** et l'**arrêté du 30 décembre 2020** ont remplacé l'autorisation des programmes d'ETP par une simple déclaration auprès de l'agence régionale de santé. Le cahier des charges des programmes a été mis à jour en même temps.",
          "Une déclaration n'a pas de date de fin : il n'y a plus de renouvellement tous les quatre ans. Les programmes autorisés avant 2021 ont basculé dans le régime de la déclaration à l'échéance de leur autorisation, au plus tard fin 2024.",
        ],
      },
      {
        title: "Qui peut porter un programme",
        text: [
          "Un programme peut être déclaré par un établissement de santé, une structure d'exercice coordonné, un réseau, une association, une collectivité ou un organisme d'assurance maladie. Les entreprises qui fabriquent ou commercialisent des médicaments ou des dispositifs médicaux en sont exclues.",
          "Le programme doit concerner une maladie chronique : une affection de longue durée, l'asthme, une maladie rare ou une priorité de santé définie par l'ARS.",
        ],
      },
      {
        title: "L'équipe et la coordination",
        points: [
          "Un coordinateur : un médecin, un autre professionnel de santé ou le représentant d'une association de patients agréée",
          "Au moins deux professionnels de santé de professions différentes, dont un médecin",
          "Des compétences en ETP pour tous les intervenants : en pratique, une formation d'au moins 40 heures pour dispenser l'ETP",
          "Une formation à la coordination pour le coordinateur",
        ],
      },
      {
        title: "Les étapes de la déclaration",
        text: [
          "La déclaration se fait **en ligne, sur demarches-simplifiees.fr**, avec le formulaire de votre ARS. Les dossiers papier ne sont en général plus traités.",
        ],
        points: [
          "Décrire le programme : public, objectifs, déroulé des séances, équipe, coordination, évaluation",
          "Joindre la charte d'engagement signée par tous les intervenants",
          "Joindre le support du bilan éducatif partagé (diagnostic éducatif)",
          "Signer l'attestation sur l'honneur de conformité au cahier des charges",
        ],
      },
      {
        title: "Les délais",
        text: [
          "L'ARS dispose de **deux mois** pour vérifier que le dossier est complet. Elle délivre alors un récépissé, ou demande les pièces manquantes, ce qui suspend le délai. Sans réponse au bout de deux mois, le dossier est réputé complet.",
          "Si le programme ne respecte pas le cahier des charges, l'ARS peut demander une mise en conformité, puis s'y opposer. Mettre en œuvre un programme sans l'avoir déclaré expose à une amende de 30 000 €.",
        ],
      },
      {
        title: "Après la déclaration",
        points: [
          "Le programme doit démarrer dans les 12 mois, sinon la déclaration devient caduque",
          "Un arrêt de six mois consécutifs rend aussi la déclaration caduque",
          "Un changement de coordinateur, d'objectifs ou de financement se signale à l'ARS",
          "L'arrêt définitif du programme se déclare dans les trois mois",
          "Chaque année : auto-évaluation et rapport d'activité ; tous les quatre ans : évaluation quadriennale",
        ],
      },
      {
        title: "Préparer la suite dès le premier jour",
        text: [
          "La déclaration n'est que le début. Les évaluations et le rapport annuel reposent sur des **indicateurs choisis à la conception du programme** : nombre de patients inclus, séances réalisées, parcours terminés, motifs d'arrêt… Mieux vaut décider dès la déclaration comment ces chiffres seront collectés.",
          "C'est ce que fait Etepea : chaque séance planifiée et chaque présence pointée [alimentent les indicateurs du programme](/fr/fonctionnalites/indicateurs-ars), sans tableau à tenir à côté.",
          "Les modalités pratiques (formulaire, adresse de contact, calendrier) varient d'une ARS à l'autre : vérifiez toujours la page de votre agence régionale.",
        ],
      },
    ],
    sources: [
      [
        "ARS Île-de-France : cadre réglementaire des programmes d'ETP",
        "https://www.iledefrance.ars.sante.fr/cadre-reglementaire-des-programmes-deducation-therapeutique-du-patient-etp",
      ],
      [
        "ARS Hauts-de-France : procédures de déclaration et d'évaluation",
        "https://www.hauts-de-france.ars.sante.fr/procedures-de-declaration-et-devaluation-des-programmes-detp",
      ],
      [
        "HAS : structuration d'un programme d'éducation thérapeutique",
        "https://www.has-sante.fr/jcms/c_601290/fr/structuration-d-un-programme-d-education-therapeutique-du-patient-dans-le-champ-des-maladies-chroniques",
      ],
    ],
    related: ["evaluation", "indicateurs", "coordination"],
  },
  evaluation: {
    slug: "ressources/evaluation-programme-etp",
    parent: "ressources",
    label: "Évaluer un programme d'ETP",
    kind: "article",
    published: "2026-12-15",
    updated: "2026-12-15",
    title:
      "Auto-évaluation annuelle, rapport d'activité et évaluation quadriennale d'un programme d'ETP",
    description:
      "Les trois rendez-vous d'évaluation d'un programme d'ETP : auto-évaluation annuelle, rapport d'activité à l'ARS et évaluation quadriennale. Contenu, échéances et méthode.",
    h1: "Évaluer un programme d'ETP : auto-évaluation, rapport d'activité et évaluation quadriennale",
    lead: "Un programme d'éducation thérapeutique déclaré à l'ARS a **trois rendez-vous d'évaluation** : l'auto-évaluation annuelle, le rapport d'activité annuel et l'évaluation quadriennale. Ils se ressemblent, mais n'ont ni le même but, ni le même destinataire.",
    sections: [
      {
        title: "Les trois rendez-vous en un coup d'œil",
        points: [
          "**Auto-évaluation annuelle** : pour l'équipe, afin d'améliorer ses pratiques",
          "**Rapport d'activité annuel** : pour l'ARS et les financeurs, afin de rendre compte",
          "**Évaluation quadriennale** : un bilan de quatre années de mise en œuvre, transmis à l'ARS",
        ],
      },
      {
        title: "L'auto-évaluation annuelle",
        text: [
          "Elle est menée **par l'équipe, sous la responsabilité du coordinateur**. Son but est d'améliorer le programme : ce qui marche, ce qui bloque, ce qu'on change l'an prochain.",
          "Elle s'appuie sur des **indicateurs d'activité, de processus et de résultats** choisis par l'équipe quand le programme a été conçu. La HAS a publié un guide méthodologique pour la conduire.",
          "Selon les ARS, elle n'est pas transmise à l'agence mais tenue à la disposition des bénéficiaires, avec les actions d'amélioration prévues.",
        ],
      },
      {
        title: "Le rapport d'activité annuel",
        text: [
          "Il permet à l'ARS de vérifier que le programme est mis en œuvre comme il a été déclaré, et que ses financements sont bien utilisés. Il se remplit le plus souvent dans un **questionnaire en ligne** envoyé au coordinateur.",
          "On y retrouve le programme, l'équipe, l'activité de l'année, la population accueillie, le financement, la coordination et la démarche d'évaluation. Certaines ARS demandent ce rapport **avant le 1er mars de l'année suivante**.",
        ],
      },
      {
        title: "L'évaluation quadriennale",
        text: [
          "Tous les quatre ans à compter de la déclaration, l'équipe dresse le bilan du programme. Depuis 2021, cette évaluation n'est plus liée au renouvellement d'une autorisation : c'est un **bilan de mise en œuvre**.",
        ],
        points: [
          "Une synthèse des auto-évaluations annuelles",
          "Les évolutions du programme depuis sa déclaration",
          "Ses effets, positifs et négatifs, pour les patients, pour l'équipe et pour l'offre de soins",
          "Les décisions pour la suite : poursuivre, adapter ou arrêter",
        ],
      },
      {
        title: "Quels indicateurs suivre",
        text: [
          "Les trois exercices puisent dans les mêmes données. Quelques indicateurs reviennent dans presque tous les programmes :",
        ],
        points: [
          "Nombre de patients inclus, ayant terminé leur parcours, ayant abandonné",
          "Nombre de séances collectives et individuelles réalisées",
          "Taux de présence aux séances",
          "Nombre de diagnostics éducatifs réalisés et de bilans de fin de parcours",
          "Motifs d'arrêt du parcours",
          "Délai entre l'orientation et la première séance",
        ],
      },
      {
        title: "Collecter au fil de l'eau plutôt qu'en fin d'année",
        text: [
          "Le piège classique est de reconstituer ces chiffres en février, à partir de feuilles d'émargement et de tableurs. Le travail est long et les chiffres sont fragiles.",
          "La solution est de les **recueillir au moment où l'activité a lieu** : une présence pointée pendant la séance, un diagnostic saisi dans le dossier, un motif d'arrêt noté à la sortie. C'est le principe d'Etepea : la [grille d'indicateurs ARS](/fr/fonctionnalites/indicateurs-ars) se remplit pendant que l'équipe travaille, et s'exporte en Excel sur un an comme sur quatre.",
          "Les échéances et formulaires varient d'une région à l'autre : vérifiez le calendrier de votre ARS.",
        ],
      },
    ],
    sources: [
      [
        "ARS Hauts-de-France : procédures de déclaration et d'évaluation",
        "https://www.hauts-de-france.ars.sante.fr/procedures-de-declaration-et-devaluation-des-programmes-detp",
      ],
      [
        "ARS Île-de-France : cadre réglementaire des programmes d'ETP",
        "https://www.iledefrance.ars.sante.fr/cadre-reglementaire-des-programmes-deducation-therapeutique-du-patient-etp",
      ],
      [
        "HAS : mise en œuvre de l'éducation thérapeutique",
        "https://www.has-sante.fr/jcms/c_2812200/fr/mise-en-oeuvre-de-l-education-therapeutique",
      ],
    ],
    related: ["declaration", "indicateurs", "suivi"],
  },
} satisfies Record<string, ContentPage>;

export type ContentId = keyof typeof CONTENT_PAGES;
export const CONTENT_IDS = Object.keys(CONTENT_PAGES) as ContentId[];
export const contentPage = (id: ContentId): ContentPage => CONTENT_PAGES[id];
