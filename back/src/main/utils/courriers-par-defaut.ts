// Trois courriers livrés à chaque service (MDS-41), modifiables ; clés de fusion miroir de soignant/src/constants/courrier.constant.ts.
const ENTETE = `{{medecin.nom}}
{{medecin.adresse}}

Cher confrère,

`
const SIGNATURE = `

Bien confraternellement,
{{soignant.signature}}`

export const COURRIERS_PAR_DEFAUT = [
  {
    name: "Courrier d'inclusion",
    description: "À l'entrée dans le programme",
    body: `${ENTETE}Votre patient {{patient.civilite}} {{patient.nom}}, né le {{patient.naissance}}, débute le {{programme.debut}} le programme {{programme.nom}} de notre service.

Les objectifs négociés avec lui lors du diagnostic éducatif sont :
{{education.objectifs}}${SIGNATURE}`,
  },
  {
    name: 'Synthèse de fin de programme',
    description: 'Avec objectifs et compétences',
    body: `${ENTETE}Votre patient {{patient.civilite}} {{patient.nom}}, né le {{patient.naissance}}, a terminé le {{programme.fin}} le programme {{programme.nom}} de notre service.

Il a suivi {{seances.suivies}} séances sur {{seances.prevues}}. Les objectifs négociés avec lui étaient :
{{education.objectifs}}

Compétences acquises en fin de programme : {{education.competences}}.

{{education.suite}}${SIGNATURE}`,
  },
  {
    name: 'Arrêt prématuré',
    description: 'Motif et suite proposée',
    body: `${ENTETE}Votre patient {{patient.civilite}} {{patient.nom}}, né le {{patient.naissance}}, a interrompu le programme {{programme.nom}} de notre service, après {{seances.suivies}} séances sur {{seances.prevues}}.

Motif : 

{{education.suite}}${SIGNATURE}`,
  },
]
