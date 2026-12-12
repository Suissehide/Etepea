// Gabarit HTML commun des e-mails Etepea.
//
// Rendu visé : Gmail (web, iOS, Android), Apple Mail, Outlook (Windows, Mac, web),
// Thunderbird. D'où des tableaux, des styles en ligne et aucune image : la marque est
// dessinée en cellules, elle s'affiche même quand la messagerie bloque les images.
//
// Mode sombre, trois cas :
// - Apple Mail, Outlook Mac, Thunderbird, Hey : `prefers-color-scheme` ci-dessous ;
// - Outlook web et Outlook.com : ils marquent les éléments repeints de `data-ogsc` /
//   `data-ogsb`, que l'on cible avec les mêmes couleurs ;
// - Gmail mobile et Outlook Windows inversent eux-mêmes les couleurs, sans CSS : les
//   couleurs claires sont choisies pour rester lisibles une fois inversées (aucun texte
//   blanc posé sur fond clair, bouton plein plutôt qu'en contour).

export const escapeHtml = (value: string): string =>
  value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')

const FONT =
  "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,'Helvetica Neue',Arial,sans-serif"

// Palette : le bleu et l'encre de l'application, en version claire puis sombre.
const LIGHT = {
  canvas: '#eef2f7',
  paper: '#ffffff',
  ink: '#04182b',
  muted: '#566578',
  rule: '#dbe2ec',
  blue: '#2563eb',
  onBlue: '#ffffff',
  faint: '#d5deeb',
}
const DARK = {
  canvas: '#0b1728',
  paper: '#13233a',
  ink: '#e9eff7',
  muted: '#9fb0c5',
  rule: '#26395a',
  blue: '#7ca2f3',
  onBlue: '#06214f',
  faint: '#2a3d5c',
}

const darkRules = (scope: string) =>
  [
    `${scope} .e-canvas{background-color:${DARK.canvas} !important}`,
    `${scope} .e-paper{background-color:${DARK.paper} !important;border-color:${DARK.rule} !important}`,
    `${scope} .e-ink{color:${DARK.ink} !important}`,
    `${scope} .e-muted{color:${DARK.muted} !important}`,
    `${scope} .e-rule{border-color:${DARK.rule} !important}`,
    `${scope} .e-blue{color:${DARK.blue} !important}`,
    `${scope} .e-btn{background-color:${DARK.blue} !important}`,
    `${scope} .e-btn a{color:${DARK.onBlue} !important}`,
    `${scope} .e-step{background-color:${DARK.ink} !important}`,
    `${scope} .e-step-blue{background-color:${DARK.blue} !important}`,
    `${scope} .e-step-faint{background-color:${DARK.faint} !important}`,
  ].join('\n')

const STYLE = `
:root{color-scheme:light dark;supported-color-schemes:light dark}
body{margin:0;padding:0;-webkit-text-size-adjust:100%}
a{color:${LIGHT.blue}}
.e-link a{color:inherit}
@media (prefers-color-scheme: dark){
${darkRules('')}
a{color:${DARK.blue} !important}
}
${darkRules('[data-ogsc]')}
${darkRules('[data-ogsb]')}
@media (max-width:600px){
.e-pad{padding-left:22px !important;padding-right:22px !important}
.e-title{font-size:22px !important}
}`

// La marque : l'escalier de trois carrés pleins sur une grille de neuf, comme le logo
// de l'application. Chaque carré est une cellule : pas d'image, pas de SVG (Gmail les retire).
const STEP = 7
const GAP = 2
const markCell = (kind: 'step' | 'step-blue' | 'step-faint') => {
  const color =
    kind === 'step'
      ? LIGHT.ink
      : kind === 'step-blue'
        ? LIGHT.blue
        : LIGHT.faint
  return `<td class="e-${kind}" width="${STEP}" height="${STEP}" bgcolor="${color}" style="width:${STEP}px;height:${STEP}px;background-color:${color};border-radius:2px;font-size:0;line-height:0">&nbsp;</td>`
}
const gapCell = `<td width="${GAP}" style="width:${GAP}px;font-size:0;line-height:0">&nbsp;</td>`
const gapRow = `<tr><td colspan="5" height="${GAP}" style="height:${GAP}px;font-size:0;line-height:0">&nbsp;</td></tr>`
const MARK_ROWS: ('step' | 'step-blue' | 'step-faint')[][] = [
  ['step-faint', 'step-faint', 'step-blue'],
  ['step-faint', 'step', 'step-faint'],
  ['step', 'step-faint', 'step-faint'],
]
const mark = `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="border-collapse:separate">${MARK_ROWS.map(
  (row) => `<tr>${row.map(markCell).join(gapCell)}</tr>`,
).join(gapRow)}</table>`

const wordmark = `<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>
<td style="vertical-align:middle;padding-right:10px">${mark}</td>
<td class="e-ink" style="vertical-align:middle;font-family:${FONT};font-size:19px;line-height:23px;font-weight:700;letter-spacing:-0.4px;color:${LIGHT.ink}">etepe<span class="e-blue" style="color:${LIGHT.blue}">a</span></td>
</tr></table>`

// Un pas de l'escalier, en puce : la marque ne réapparaît que là où il y a une liste.
const bullet = `<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td class="e-step-blue" width="7" height="7" bgcolor="${LIGHT.blue}" style="width:7px;height:7px;background-color:${LIGHT.blue};border-radius:2px;font-size:0;line-height:0">&nbsp;</td></tr></table>`

const paragraph = (html: string) =>
  `<p class="e-ink" style="margin:0 0 16px;font-family:${FONT};font-size:16px;line-height:25px;color:${LIGHT.ink}">${html}</p>`

const list = (items: string[]) =>
  `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 20px">${items
    .map(
      (item, i) => `<tr>
<td width="18" valign="top" style="width:18px;padding:${i === 0 ? 9 : 21}px 0 0">${bullet}</td>
<td class="e-ink${i === 0 ? '' : ' e-rule'}" style="padding:${i === 0 ? 0 : 12}px 0 ${i === items.length - 1 ? 0 : 12}px;${i === 0 ? '' : `border-top:1px solid ${LIGHT.rule};`}font-family:${FONT};font-size:16px;line-height:25px;color:${LIGHT.ink}">${item}</td>
</tr>`,
    )
    .join('\n')}</table>`

// Bouton « blindé » : une cellule colorée, lisible même dans Outlook Windows (coins carrés).
const button = (link: string, label: string) => `
<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:8px 0 24px">
<tr><td class="e-btn" bgcolor="${LIGHT.blue}" style="background-color:${LIGHT.blue};border-radius:8px">
<a href="${escapeHtml(link)}" style="display:inline-block;padding:13px 22px;font-family:${FONT};font-size:16px;line-height:20px;font-weight:600;color:${LIGHT.onBlue};text-decoration:none;border-radius:8px">${label}</a>
</td></tr></table>`

const fallbackLink = (link: string) =>
  `<p class="e-muted" style="margin:0 0 4px;font-family:${FONT};font-size:13px;line-height:19px;color:${LIGHT.muted}">Si le bouton ne s'ouvre pas, copiez ce lien dans votre navigateur :</p>
<p style="margin:0;font-family:${FONT};font-size:13px;line-height:19px;word-break:break-all"><a class="e-blue" href="${escapeHtml(link)}" style="color:${LIGHT.blue};text-decoration:underline">${escapeHtml(link)}</a></p>`

const note = (html: string) =>
  `<p class="e-muted" style="margin:0 0 20px;font-family:${FONT};font-size:14px;line-height:21px;color:${LIGHT.muted}">${html}</p>`

export type LayoutInput = {
  // Texte d'aperçu, affiché par la messagerie sous l'objet ; échappé ici.
  preheader: string
  // Titre visible ; échappé ici.
  title: string
  // Contenus déjà échappés par l'appelant (ils peuvent porter du HTML voulu).
  paragraphs?: string[]
  items?: string[]
  action?: { link: string; label: string }
  // Précision sous le bouton : validité d'un lien, consigne de sécurité.
  note?: string
  // Pied de page, sous le filet ; déjà échappé.
  footer?: string
}

export const layout = ({
  preheader,
  title,
  paragraphs = [],
  items = [],
  action,
  note: noteHtml,
  footer,
}: LayoutInput): string => `<!DOCTYPE html>
<html lang="fr" xmlns="http://www.w3.org/1999/xhtml">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="x-apple-disable-message-reformatting">
<meta name="color-scheme" content="light dark">
<meta name="supported-color-schemes" content="light dark">
<title>${escapeHtml(title)}</title>
<style>${STYLE}</style>
</head>
<body class="e-canvas" style="margin:0;padding:0;background-color:${LIGHT.canvas}">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;mso-hide:all">${escapeHtml(preheader)}${'&#847;&zwnj;&nbsp;'.repeat(40)}</div>
<table role="presentation" class="e-canvas" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${LIGHT.canvas}" style="background-color:${LIGHT.canvas}">
<tr><td align="center" style="padding:32px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:560px">
<tr><td class="e-pad" style="padding:0 36px 18px">${wordmark}</td></tr>
<tr><td class="e-paper e-pad" bgcolor="${LIGHT.paper}" style="background-color:${LIGHT.paper};border:1px solid ${LIGHT.rule};border-radius:14px;padding:34px 36px 32px">
<h1 class="e-ink e-title" style="margin:0 0 18px;font-family:${FONT};font-size:24px;line-height:31px;font-weight:700;letter-spacing:-0.3px;color:${LIGHT.ink}">${escapeHtml(title)}</h1>
${paragraphs.map(paragraph).join('\n')}
${items.length ? list(items) : ''}
${action ? button(action.link, escapeHtml(action.label)) : ''}
${noteHtml ? note(noteHtml) : ''}
${action && !action.link.startsWith('mailto:') ? fallbackLink(action.link) : ''}
</td></tr>
<tr><td class="e-pad e-muted e-link" style="padding:20px 36px 0;font-family:${FONT};font-size:13px;line-height:19px;color:${LIGHT.muted}">${footer ?? 'Envoyé par Etepea.'}</td></tr>
</table>
</td></tr>
</table>
</body>
</html>`
