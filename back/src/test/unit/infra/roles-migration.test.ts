import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { defaultRolesData } from '../../../main/utils/default-roles'
import {
  DEFAULT_ROLE_PERMISSIONS,
  parsePermissions,
  type RolePreset,
} from '../../../main/utils/permissions'

const MIGRATION = join(
  __dirname,
  '../../../../prisma/migrations/20261126120000_roles_configurables/migration.sql',
)

// Lit le littéral ARRAY[...] qui suit le bloc `-- preset:<PRESET>`, clés retirées depuis comprises.
const permissionsInsertedFor = (sql: string, preset: string): string[] => {
  const bloc = sql.split(`-- preset:${preset}\n`)[1] ?? ''
  const array = /ARRAY\[([^\]]*)\]/.exec(bloc)?.[1] ?? ''
  return [...array.matchAll(/'([^']+)'/g)].map((m) => m[1]).sort()
}

const AJOUT = join(
  __dirname,
  '../../../../prisma/migrations/20261126140000_dashboard_write/migration.sql',
)

const RACCOURCI = join(
  __dirname,
  '../../../../prisma/migrations/20261206120000_raccourci_rdv_et_cycle/migration.sql',
)

const PLANNING_EN_DETAIL = join(
  __dirname,
  '../../../../prisma/migrations/20261208160000_planning_en_detail/migration.sql',
)

const RECHERCHE_PARCOURS = join(
  __dirname,
  '../../../../prisma/migrations/20261214200000_recherche_par_parcours/migration.sql',
)

const ESPACE_PATIENT_COORDINATEUR = join(
  __dirname,
  '../../../../prisma/migrations/20261215220000_espace_patient_coordinateur/migration.sql',
)

// Clés ajoutées par une migration : [ajoutée, condition].
const ajoutsConditionnels = (fichier = RACCOURCI): [string, string][] =>
  [
    ...readFileSync(fichier, 'utf8').matchAll(
      /array_append\("permissions", '([^']+)'\)\nWHERE '([^']+)' = ANY/g,
    ),
  ].map((m) => [m[1], m[2]])

// Clés retirées par une migration.
const retraits = (fichier: string): string[] =>
  [
    ...readFileSync(fichier, 'utf8').matchAll(
      /array_remove\("permissions", '([^']+)'\)/g,
    ),
  ].map((m) => m[1])

// Rejoue les ajouts conditionnels puis les retraits d'une migration.
const rejoue = (avant: string[], fichier: string): string[] => {
  const ajoutes = ajoutsConditionnels(fichier)
    .filter(([, condition]) => avant.includes(condition))
    .map(([cle]) => cle)
  const retires = retraits(fichier)
  return [...avant, ...ajoutes].filter((cle) => !retires.includes(cle))
}

describe('migration roles_configurables', () => {
  const sql = readFileSync(MIGRATION, 'utf8')
  const ajout = readFileSync(AJOUT, 'utf8')
  const ajoutes = (preset: string) =>
    ajout.includes(`"preset" = '${preset}'`) &&
    ajout.includes('array_append("permissions", \'dashboard:write\')')

  for (const [preset, perms] of Object.entries(DEFAULT_ROLE_PERMISSIONS)) {
    it(`la migration écrit exactement les droits de ${preset}`, () => {
      const avant = [
        ...permissionsInsertedFor(sql, preset),
        ...(ajoutes(preset) ? ['dashboard:write'] : []),
      ]
      const apres = parsePermissions([
        ...rejoue(
          rejoue(rejoue(avant, RACCOURCI), PLANNING_EN_DETAIL),
          RECHERCHE_PARCOURS,
        ),
        ...(preset === 'COORDINATEUR' &&
        readFileSync(ESPACE_PATIENT_COORDINATEUR, 'utf8').includes(
          `"preset" = 'COORDINATEUR'`,
        )
          ? ['patient-portal:manage']
          : []),
      ])
      expect([...apres].sort()).toEqual([...perms].sort())
    })
  }

  it('la migration raccourci_rdv_et_cycle lit ses deux ajouts', () => {
    expect(ajoutsConditionnels()).toEqual([
      ['appointment:shortcut', 'appointment:create'],
      ['planning-cycle:write', 'planning:write'],
    ])
  })

  it('la migration planning_en_detail remplace planning:write par six droits', () => {
    expect(ajoutsConditionnels(PLANNING_EN_DETAIL)).toEqual([
      ['planning-slots:create', 'planning:write'],
      ['planning-slots:update', 'planning:write'],
      ['planning-slots:delete', 'planning:write'],
      ['planning-pathways:write', 'planning:write'],
      ['forbidden-weeks:write', 'planning:write'],
      ['planning:restore', 'planning:write'],
    ])
    expect(retraits(PLANNING_EN_DETAIL)).toEqual(['planning:write'])
  })

  it('la migration dashboard_write ne cible que COORDINATEUR', () => {
    expect(ajoutes('COORDINATEUR')).toBe(true)
    for (const autre of ['INTERVENANT', 'SECRETARIAT', 'LECTURE']) {
      expect(ajoutes(autre)).toBe(false)
    }
  })

  it('defaultRolesData produit les quatre presets avec leurs droits', () => {
    const roles = defaultRolesData('s1', 'e1')
    expect(roles.map((r) => r.preset).sort()).toEqual(
      (Object.keys(DEFAULT_ROLE_PERMISSIONS) as RolePreset[]).sort(),
    )
    for (const r of roles) {
      expect(r).toMatchObject({ serviceId: 's1', establishmentId: 'e1' })
      expect(r.permissions).toEqual([...DEFAULT_ROLE_PERMISSIONS[r.preset]])
    }
  })
})
