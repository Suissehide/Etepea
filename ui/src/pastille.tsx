// Initiales d'un service ou d'un établissement sur une teinte stable tirée de son identifiant.
const TEINTES = [
  ['#fce7f3', '#be185d'],
  ['#dbeafe', '#1d4ed8'],
  ['#dcfce7', '#15803d'],
  ['#fef3c7', '#b45309'],
  ['#ede9fe', '#6d28d9'],
  ['#cffafe', '#0e7490'],
] as const

// Une teinte stable par service, tiree de son identifiant.
export const teinteDe = (id: string) => {
  let somme = 0
  for (const caractere of id) {
    somme = (somme * 31 + caractere.charCodeAt(0)) >>> 0
  }
  return TEINTES[somme % TEINTES.length] as readonly [string, string]
}

// « Cardiologie » donne CA, « Soins de suite » SS.
export const initiales = (nom: string) => {
  const mots = nom.split(/[\s'’-]+/).filter((mot) => mot.length > 2)
  const [premier, second] = mots.length > 0 ? mots : [nom]
  return (
    second ? `${premier?.[0]}${second[0]}` : (premier ?? '').slice(0, 2)
  ).toUpperCase()
}

export function Pastille({
  id,
  nom,
  className = 'w-7 h-7 text-[11px] confort:w-11 confort:h-11 confort:text-[15px] confort:rounded-lg',
}: {
  id: string
  nom: string
  className?: string
}) {
  const [fond, texte] = teinteDe(id)
  return (
    <span
      aria-hidden="true"
      style={{ backgroundColor: fond, color: texte }}
      className={`shrink-0 rounded-md flex items-center justify-center font-bold ${className}`}
    >
      {initiales(nom)}
    </span>
  )
}
