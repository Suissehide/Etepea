// Trois courriers livrés à chaque service (MDS-41), modifiables ; clés de fusion miroir de soignant/src/constants/courrier.constant.ts.
// Le bloc destinataire (nom, adresse) est posé par la mise en page du courrier, pas par le texte.
const ENTETE = `Cher confrère,

`
const SIGNATURE = `

Bien confraternellement,
{{soignant.signature}}`

export const COURRIERS_PAR_DEFAUT = [
  {
    name: "Courrier d'inclusion",
    description: "À l'entrée dans le programme",
    body: `${ENTETE}{{patient.votre}} {{patient.civilite}} {{patient.nom}}, {{patient.ne}} le {{patient.naissance}}, débute le programme {{programme.nom}} de notre service le {{programme.debut}}.

Les objectifs négociés avec {{patient.lui}} lors du diagnostic éducatif sont :
{{education.objectifs}}${SIGNATURE}`,
  },
  {
    name: 'Synthèse de fin de programme',
    description: 'Avec objectifs et compétences',
    body: `${ENTETE}{{patient.votre}} {{patient.civilite}} {{patient.nom}}, {{patient.ne}} le {{patient.naissance}}, a terminé le programme {{programme.nom}} de notre service le {{programme.fin}}.

{{patient.il}} a suivi {{seances.suivies}} séances sur {{seances.prevues}}. Les objectifs négociés avec {{patient.lui}} étaient :
{{education.objectifs}}

Compétences acquises en fin de programme : {{education.competences}}.

{{education.suite}}${SIGNATURE}`,
  },
  {
    name: 'Arrêt prématuré',
    description: 'Motif et suite proposée',
    body: `${ENTETE}{{patient.votre}} {{patient.civilite}} {{patient.nom}}, {{patient.ne}} le {{patient.naissance}}, a interrompu le programme {{programme.nom}} de notre service, après {{seances.suivies}} séances sur {{seances.prevues}}.

Motif : 

{{education.suite}}${SIGNATURE}`,
  },
]
