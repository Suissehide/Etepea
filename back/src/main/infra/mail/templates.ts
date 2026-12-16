import type { Mail } from '../../types/infra/mail/mailer.interface'
import { escapeHtml, layout } from './layout'

// Contenu NEUTRE : produit et établissement seulement, jamais de service, de
// pathologie ni de donnée patient — un e-mail se lit par-dessus l'épaule et se transfère.

export const invitationMail = ({
  to,
  link,
  establishmentName,
  soignantName,
}: {
  to: string
  link: string
  establishmentName?: string
  soignantName?: string
}): Mail => {
  const where = establishmentName ? ` pour ${establishmentName}` : ''
  const asWhat = soignantName ? `, en tant que ${soignantName}` : ''
  const intro = `Un accès à Etepea a été ouvert à votre nom${where}${asWhat}.`
  const validity =
    "Ce lien est personnel, à usage unique et valable 30 jours. Si vous n'attendiez pas cet e-mail, ignorez-le."
  return {
    to,
    subject: 'Votre accès à Etepea',
    text: `${intro}\n\nChoisissez votre mot de passe en ouvrant ce lien :\n${link}\n\n${validity}`,
    html: layout({
      preheader: 'Choisissez votre mot de passe pour vous connecter.',
      title: 'Votre accès est prêt',
      paragraphs: [
        escapeHtml(intro),
        'Choisissez votre mot de passe pour vous connecter.',
      ],
      action: { link, label: 'Choisir mon mot de passe' },
      note: escapeHtml(validity),
    }),
  }
}

export const passwordResetMail = ({
  to,
  link,
}: {
  to: string
  link: string
}): Mail => {
  const intro =
    'Une réinitialisation du mot de passe de votre compte Etepea a été demandée.'
  const validity =
    "Ce lien est à usage unique et valable 1 heure. Si vous n'êtes pas à l'origine de cette demande, ignorez cet e-mail : votre mot de passe reste inchangé."
  return {
    to,
    subject: 'Réinitialisation de votre mot de passe Etepea',
    text: `${intro}\n\nChoisissez un nouveau mot de passe en ouvrant ce lien :\n${link}\n\n${validity}`,
    html: layout({
      preheader: 'Ce lien est valable 1 heure.',
      title: 'Nouveau mot de passe',
      paragraphs: [escapeHtml(intro)],
      action: { link, label: 'Choisir un nouveau mot de passe' },
      note: escapeHtml(validity),
    }),
  }
}

export const memberAddedMail = ({
  to,
  link,
  establishmentName,
}: {
  to: string
  link: string
  establishmentName: string
}): Mail => {
  const intro = `Vous avez désormais accès à ${establishmentName} sur Etepea.`
  const how =
    'Connectez-vous avec votre adresse et votre mot de passe habituels.'
  return {
    to,
    subject: 'Nouvel accès sur Etepea',
    text: `${intro}\n\n${how}\n${link}`,
    html: layout({
      preheader: how,
      title: `Accès ouvert à ${establishmentName}`,
      paragraphs: [escapeHtml(intro), escapeHtml(how)],
      action: { link, label: 'Se connecter' },
    }),
  }
}

export const demoRequestMail = (
  to: string,
  demo: {
    firstName: string
    lastName: string
    email: string
    establishment: string
    role: string
    message?: string
  },
): Mail => {
  const lines = [
    `Nom : ${demo.firstName} ${demo.lastName}`,
    `E-mail : ${demo.email}`,
    `Établissement : ${demo.establishment}`,
    `Fonction : ${demo.role}`,
    ...(demo.message ? [`Message : ${demo.message}`] : []),
  ]
  return {
    to,
    subject: `Demande de démo : ${demo.establishment}`,
    text: lines.join('\n'),
    html: layout({
      preheader: `${demo.firstName} ${demo.lastName}, ${demo.role}`,
      title: `Demande de démo : ${demo.establishment}`,
      items: lines.map(escapeHtml),
      action: {
        link: `mailto:${demo.email}`,
        label: `Répondre à ${demo.firstName}`,
      },
      footer: 'Envoyé par le formulaire de démo du site Etepea.',
    }),
  }
}

// Espace patient : ni le nom du service, ni l'établissement, ni un soin. Le lien porte le jeton en
// fragment, le code part seul.
export const patientInvitationMail = ({
  to,
  link,
}: {
  to: string
  link: string
}): Mail => {
  const intro = 'Votre espace patient Etepea est prêt.'
  const validity =
    "Ce lien est personnel. Un code vous sera envoyé à l'ouverture pour confirmer qu'il s'agit bien de vous."
  return {
    to,
    subject: 'Votre espace Etepea est prêt',
    text: `${intro}\n\nOuvrez ce lien pour y accéder :\n${link}\n\n${validity}`,
    html: layout({
      preheader: 'Ouvrez ce lien pour accéder à votre espace.',
      title: 'Votre espace est prêt',
      paragraphs: [escapeHtml(intro)],
      action: { link, label: 'Ouvrir mon espace' },
      note: escapeHtml(validity),
    }),
  }
}

// Sans nom de service ni motif de soin : seul le prénom du patient, qui a choisi ce proche.
export const patientCaregiverInvitationMail = ({
  to,
  link,
  patientFirstName,
}: {
  to: string
  link: string
  patientFirstName: string
}): Mail => {
  const intro = `${patientFirstName} vous invite à suivre son espace Etepea.`
  const validity =
    "Ce lien est personnel. Un code vous sera envoyé à l'ouverture pour confirmer qu'il s'agit bien de vous."
  return {
    to,
    subject: `${patientFirstName} vous invite sur Etepea`,
    text: `${intro}\n\nOuvrez ce lien pour y accéder :\n${link}\n\n${validity}`,
    html: layout({
      preheader: 'Ouvrez ce lien pour accéder à son espace.',
      title: 'Vous êtes invité',
      paragraphs: [escapeHtml(intro)],
      action: { link, label: "Ouvrir l'espace" },
      note: escapeHtml(validity),
    }),
  }
}

export const patientCodeMail = ({
  to,
  code,
}: {
  to: string
  code: string
}): Mail => {
  const intro = `Votre code de connexion Etepea : ${code}`
  const validity =
    "Il est valable 10 minutes. Si vous n'avez rien demandé, ignorez cet e-mail."
  return {
    to,
    subject: `Votre code Etepea : ${code}`,
    text: `${intro}\n\n${validity}`,
    html: layout({
      preheader: validity,
      title: code,
      paragraphs: [escapeHtml('Votre code de connexion Etepea.')],
      note: escapeHtml(validity),
    }),
  }
}

// Texte neutre : ni service, ni séance, ni soin ; l'e-mail peut être lu par un autre.
export const patientReminderMail = ({
  to,
  text,
  link,
}: {
  to: string
  text: string
  link: string
}): Mail => ({
  to,
  subject: 'Rappel de rendez-vous',
  text: `${text}\n\nLe détail est dans votre espace Etepea : ${link}`,
  html: layout({
    preheader: text,
    title: 'Rappel de rendez-vous',
    paragraphs: [escapeHtml(text)],
    action: { link, label: 'Ouvrir mon espace' },
  }),
})
