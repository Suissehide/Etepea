import Boom from '@hapi/boom'

import { PatientDomain } from '../../../main/domain/patient.domain'
import type { IocContainer } from '../../../main/types/application/ioc'
import type { PathwayWithSlotsRepo } from '../../../main/types/infra/orm/repositories/pathway.repository.interface'
import { DEFAULT_ROLE_PERMISSIONS } from '../../../main/utils/permissions'

type CreatedAppointment = {
  id: string
  startDate: Date
  endDate: Date
  slotID: string
  patientIDs: string[]
}

// Lundi 21 septembre 2026 (heure locale, comme isSlotAvailable qui lit .hour()).
const monday = (hour: number, minute = 0) =>
  new Date(2026, 8, 21, hour, minute, 0, 0)
const tuesday = (hour: number, minute = 0) =>
  new Date(2026, 8, 22, hour, minute, 0, 0)

const overlaps = (
  a: { startDate: Date; endDate: Date },
  b: { startDate: Date; endDate: Date },
) => a.startDate < b.endDate && a.endDate > b.startDate

// Rendez-vous déjà présents dans un créneau, indexés par identifiant de créneau.
type SlotAppointments = Record<string, CreatedAppointment[]>

const buildSlot = (
  id: string,
  startDate: Date,
  endDate: Date,
  isIndividual: boolean,
  slotAppointments: SlotAppointments,
) => ({
  id,
  startDate,
  endDate,
  thematicId: 'them-1',
  isIndividual,
  capacity: 10,
  soignants: [],
  appointments: (slotAppointments[id] ?? []).map((a) => ({
    id: a.id,
    startDate: a.startDate,
    endDate: a.endDate,
    appointmentPatients: a.patientIDs.map((patientID) => ({ patientID })),
  })),
})

const buildPathway = (
  id: string,
  startDate: Date,
  slots: ReturnType<typeof buildSlot>[],
) => ({ id, startDate, slots }) as unknown as PathwayWithSlotsRepo

const buildDomain = (
  initialAppointments: CreatedAppointment[] = [],
  slotAppointments: SlotAppointments = {},
  knownThematicIDs: string[] = [],
) => {
  const created: CreatedAppointment[] = [...initialAppointments]
  let nextId = created.length + 1

  // Parcours multiple : un seul créneau le lundi 10h-11h.
  const groupPathway = buildPathway('pw-group', monday(10), [
    buildSlot(
      'slot-group-mon',
      monday(10),
      monday(11),
      false,
      slotAppointments,
    ),
  ])

  // Parcours individuel "premier créneau dispo" : lundi 10h-12h puis mardi 14h-16h.
  const individualPathway = buildPathway('pw-indiv', monday(10), [
    buildSlot('slot-indiv-mon', monday(10), monday(12), true, slotAppointments),
    buildSlot(
      'slot-indiv-tue',
      tuesday(14),
      tuesday(16),
      true,
      slotAppointments,
    ),
  ])

  const patient = { id: 'patient-1', firstName: 'Ada', lastName: 'Lovelace' }

  const patientWithAppointments = () => ({
    ...patient,
    enrollmentIssues: [],
    appointmentPatients: created
      .filter((a) => a.patientIDs.includes(patient.id))
      .map((a) => ({
        appointmentID: a.id,
        patientID: patient.id,
        appointment: { id: a.id, startDate: a.startDate, endDate: a.endDate },
      })),
  })

  // Un seul mock de logger PARTAGE (modele `buildFakeLogger` de `error-handler.test.ts`) : toutes
  // les methodes poussent dans la meme liste `loggerCalls`, pas seulement `error`
  // — sans ca, une fuite par un canal voisin (`warn`, ici) passe au
  // vert.
  const loggerCalls: string[] = []
  const recordLog = (message: string) => loggerCalls.push(message)
  const container = {
    tenantContext: {
      current: jest.fn(() => ({
        servicePermissions: DEFAULT_ROLE_PERMISSIONS.INTERVENANT,
        establishmentRole: 'MEMBER',
      })),
    },
    logger: {
      error: jest.fn(recordLog),
      info: jest.fn(recordLog),
      warn: jest.fn(recordLog),
      debug: jest.fn(recordLog),
    },
    appEventBus: { emit: jest.fn() },
    notificationDispatcher: { enrolled: jest.fn() },
    patientRepository: {
      create: jest.fn(async () => patient),
      findByID: jest.fn(async () => patientWithAppointments()),
    },
    pathwayRepository: {
      findByTemplateTagWithFutureSlots: jest.fn(
        async (tag: string) =>
          ({
            GROUPE: [groupPathway],
            INDIV: [individualPathway],
          })[tag] ?? [],
      ),
    },
    pathwayTemplateRepository: {
      findAll: jest.fn(async () => [
        // Le tag secondaire 'INDIV' du parcours multiple ne doit jamais servir
        // à résoudre une inscription : seul le tag principal compte.
        {
          id: 'tpl-group',
          mainTag: 'GROUPE',
          secondaryTags: ['INDIV'],
          firstAppointmentOnly: false,
          prerequisiteIDs: [] as string[],
        },
        {
          id: 'tpl-indiv',
          mainTag: 'INDIV',
          secondaryTags: [],
          firstAppointmentOnly: true,
          prerequisiteIDs: [] as string[],
        },
      ]),
    },
    appointmentRepository: {
      create: jest.fn(
        (params: {
          startDate: Date
          endDate: Date
          slotID: string
          patientIDs: string[]
        }) => {
          const appointment = {
            id: `apt-${nextId++}`,
            startDate: params.startDate,
            endDate: params.endDate,
            slotID: params.slotID,
            patientIDs: [...params.patientIDs],
          }
          created.push(appointment)
          return Promise.resolve(appointment)
        },
      ),
      // Pas `async` sans `await` : meme forme que `addPatientToAppointment` juste en dessous.
      findLastEndDateForPatient: jest.fn(
        (patientID: string, templateIDs: string[]) => {
          const ends = created
            .filter(
              (a) =>
                a.patientIDs.includes(patientID) &&
                templateIDs.some((id) =>
                  a.slotID.startsWith(`slot-${id.slice(4)}`),
                ),
            )
            .map((a) => a.endDate.getTime())
          return Promise.resolve(
            ends.length ? new Date(Math.max(...ends)) : null,
          )
        },
      ),
      addPatientToAppointment: jest.fn(
        (params: { appointmentID: string; patientID: string }) => {
          created
            .find((a) => a.id === params.appointmentID)
            ?.patientIDs.push(params.patientID)
          return Promise.resolve(params)
        },
      ),
    },
    enrollmentIssueRepository: { create: jest.fn(async () => undefined) },
    patientServiceFileDomain: { ensureExists: jest.fn(async () => undefined) },
    thematicRepository: {
      findAll: jest.fn(() => Promise.resolve([])),
      findByID: jest.fn((id: string) =>
        knownThematicIDs.includes(id)
          ? Promise.resolve({ id, duration: 30 })
          : Promise.reject(Boom.notFound(`Thematic ${id} not found`)),
      ),
    },
    subThematicRepository: {
      findByID: jest.fn((id: string) =>
        Promise.resolve({
          id,
          duration: 45,
          thematics: [{ id: id === 'sub-1' ? 'them-1' : 'them-2' }],
        }),
      ),
    },
  }

  const domain = new PatientDomain(container as unknown as IocContainer)
  return { domain, created, container, loggerCalls }
}

describe('PatientDomain – résolution du parcours par tag principal', () => {
  it("résout le parcours par son tag principal, pas par un tag secondaire d'un autre parcours", async () => {
    const { domain, created } = buildDomain()

    const result = await domain.enrollExistingPatientInPathways(
      {
        patientID: 'patient-1',
        startDate: monday(0),
        pathways: [{ tag: 'INDIV', timeOfDay: 'ALL_DAY', duration: 30 }],
      },
      'user-1',
    )

    expect(result.failedEnrollments).toEqual([])
    expect(created).toHaveLength(1)
    // Le parcours individuel est "premier créneau dispo" : la résolution par
    // tag principal doit donc passer par la recherche de créneaux futurs.
    expect((created[0] as CreatedAppointment).slotID).toBe('slot-indiv-mon')
  })
})

describe('PatientDomain – parcours individuel "premier créneau dispo"', () => {
  it('ne chevauche pas le parcours multiple inscrit dans la même requête', async () => {
    const { domain, created } = buildDomain()

    const result = await domain.enrollPatientInPathways(
      {
        patientData: { firstName: 'Ada', lastName: 'Lovelace' } as never,
        startDate: monday(0),
        pathways: [
          { tag: 'GROUPE', timeOfDay: 'ALL_DAY', duration: 30 },
          { tag: 'INDIV', timeOfDay: 'ALL_DAY', duration: 30 },
        ],
      },
      'user-1',
    )

    expect(result.failedEnrollments).toEqual([])
    expect(created).toHaveLength(2)
    const [groupApt, indivApt] = created as [
      CreatedAppointment,
      CreatedAppointment,
    ]
    expect(groupApt.slotID).toBe('slot-group-mon')
    expect(overlaps(groupApt, indivApt)).toBe(false)
    // Sous-fenêtre libre du créneau du lundi, juste après le parcours multiple.
    expect(indivApt.slotID).toBe('slot-indiv-mon')
    expect(indivApt.startDate).toEqual(monday(11))
    expect(indivApt.endDate).toEqual(monday(11, 30))
  })

  it('prend la première sous-fenêtre libre après un rendez-vous existant du patient', async () => {
    const { domain, created } = buildDomain([
      {
        id: 'apt-existing',
        startDate: monday(10),
        endDate: monday(11),
        slotID: 'slot-group-mon',
        patientIDs: ['patient-1'],
      },
    ])

    const result = await domain.enrollExistingPatientInPathways(
      {
        patientID: 'patient-1',
        startDate: monday(0),
        pathways: [{ tag: 'INDIV', timeOfDay: 'ALL_DAY', duration: 30 }],
      },
      'user-1',
    )

    expect(result.failedEnrollments).toEqual([])
    expect(created).toHaveLength(2)
    const [existingApt, indivApt] = created as [
      CreatedAppointment,
      CreatedAppointment,
    ]
    expect(overlaps(existingApt, indivApt)).toBe(false)
    expect(indivApt.slotID).toBe('slot-indiv-mon')
    expect(indivApt.startDate).toEqual(monday(11))
    expect(indivApt.endDate).toEqual(monday(11, 30))
  })

  it('combine les rendez-vous du créneau et ceux du patient pour trouver la sous-fenêtre', async () => {
    const otherPatientApt = {
      id: 'apt-other',
      startDate: monday(11),
      endDate: monday(11, 30),
      slotID: 'slot-indiv-mon',
      patientIDs: ['patient-2'],
    }
    const { domain, created } = buildDomain(
      [
        {
          id: 'apt-existing',
          startDate: monday(10),
          endDate: monday(11),
          slotID: 'slot-group-mon',
          patientIDs: ['patient-1'],
        },
      ],
      { 'slot-indiv-mon': [otherPatientApt] },
    )

    const result = await domain.enrollExistingPatientInPathways(
      {
        patientID: 'patient-1',
        startDate: monday(0),
        pathways: [{ tag: 'INDIV', timeOfDay: 'ALL_DAY', duration: 30 }],
      },
      'user-1',
    )

    expect(result.failedEnrollments).toEqual([])
    const indivApt = created.at(-1) as CreatedAppointment
    expect(indivApt.slotID).toBe('slot-indiv-mon')
    expect(indivApt.startDate).toEqual(monday(11, 30))
    expect(indivApt.endDate).toEqual(monday(12))
  })

  it('cale le rendez-vous sur une tranche de la durée de la thématique, sans laisser de trou', async () => {
    const { domain, created } = buildDomain([
      {
        id: 'apt-existing',
        startDate: monday(10),
        endDate: monday(10, 30),
        slotID: 'slot-group-mon',
        patientIDs: ['patient-1'],
      },
    ])

    const result = await domain.enrollExistingPatientInPathways(
      {
        patientID: 'patient-1',
        startDate: monday(0),
        pathways: [{ tag: 'INDIV', timeOfDay: 'ALL_DAY', duration: 60 }],
      },
      'user-1',
    )

    expect(result.failedEnrollments).toEqual([])
    const indivApt = created.at(-1) as CreatedAppointment
    expect(indivApt.slotID).toBe('slot-indiv-mon')
    expect(indivApt.startDate).toEqual(monday(11))
    expect(indivApt.endDate).toEqual(monday(12))
  })

  it('passe au créneau suivant si aucune sous-fenêtre ne tient', async () => {
    const { domain, created } = buildDomain([
      {
        id: 'apt-existing',
        startDate: monday(10),
        endDate: monday(11, 45),
        slotID: 'slot-group-mon',
        patientIDs: ['patient-1'],
      },
    ])

    const result = await domain.enrollExistingPatientInPathways(
      {
        patientID: 'patient-1',
        startDate: monday(0),
        pathways: [{ tag: 'INDIV', timeOfDay: 'ALL_DAY', duration: 30 }],
      },
      'user-1',
    )

    expect(result.failedEnrollments).toEqual([])
    const indivApt = created.at(-1) as CreatedAppointment
    expect(indivApt.slotID).toBe('slot-indiv-tue')
  })

  it('respecte le moment de la journée demandé (après-midi)', async () => {
    const { domain, created } = buildDomain()

    const result = await domain.enrollExistingPatientInPathways(
      {
        patientID: 'patient-1',
        startDate: monday(0),
        pathways: [{ tag: 'INDIV', timeOfDay: 'AFTERNOON', duration: 30 }],
      },
      'user-1',
    )

    expect(result.failedEnrollments).toEqual([])
    expect(created).toHaveLength(1)
    expect((created[0] as CreatedAppointment).slotID).toBe('slot-indiv-tue')
  })
})

describe("PatientDomain – subThematicID d'une inscription", () => {
  const enrollWith = async (subThematicID: string) => {
    const { domain, container } = buildDomain()
    await domain.enrollExistingPatientInPathways(
      {
        patientID: 'patient-1',
        startDate: monday(0),
        pathways: [{ tag: 'INDIV', timeOfDay: 'ALL_DAY', subThematicID }],
      },
      'user-1',
    )
    return container.appointmentRepository.create.mock.calls
  }

  it('pose la sous-thematique rattachee a la thematique du creneau, avec sa duree', async () => {
    const [[params]] = await enrollWith('sub-1')
    expect(params).toMatchObject({ subThematicId: 'sub-1' })
    expect(params.endDate.getTime() - params.startDate.getTime()).toBe(
      45 * 60_000,
    )
  })

  it("ne la pose pas sur un creneau d'une autre thematique", async () => {
    const [[params]] = await enrollWith('sub-autre')
    expect(params).toMatchObject({ subThematicId: undefined })
  })
})

describe("PatientDomain – thematicID d'une inscription", () => {
  it('cree le rendez-vous quand la thematique est connue du tenant', async () => {
    const { domain, created } = buildDomain([], {}, ['them-1'])

    const result = await domain.enrollExistingPatientInPathways(
      {
        patientID: 'patient-1',
        startDate: monday(0),
        pathways: [
          {
            tag: 'INDIV',
            timeOfDay: 'ALL_DAY',
            duration: 30,
            thematicID: 'them-1',
          },
        ],
      },
      'user-1',
    )

    expect(result.failedEnrollments).toEqual([])
    expect(created).toHaveLength(1)
  })

  // `thematicID` finit directement dans Appointment.thematicId via
  // appointmentRepository.create, sans passer par AppointmentDomain : cette
  // référence doit donc être vérifiée par PatientDomain lui-même.
  it("echoue en inscription plutot que d'ecrire une thematique etrangere au tenant", async () => {
    const { domain, created } = buildDomain([], {}, [])

    const result = await domain.enrollExistingPatientInPathways(
      {
        patientID: 'patient-1',
        startDate: monday(0),
        pathways: [
          {
            tag: 'INDIV',
            timeOfDay: 'ALL_DAY',
            duration: 30,
            thematicID: 'them-etranger',
          },
        ],
      },
      'user-1',
    )

    expect(created).toHaveLength(0)
    expect(result.failedEnrollments).toHaveLength(1)
    expect(result.failedEnrollments[0]?.reason).toMatch(/not found/i)
  })

  // Même vérification que ci-dessus, mais sur le second point d'entrée
  // (nouveau patient, pas encore en base) : les deux passent par la même
  // méthode privée partagée (enrollPatientInTag), ce test le démontre.
  it("echoue aussi a l'inscription d'un nouveau patient sur une thematique etrangere au tenant", async () => {
    const { domain, created } = buildDomain([], {}, [])

    const result = await domain.enrollPatientInPathways(
      {
        patientData: { firstName: 'Ada', lastName: 'Lovelace' } as never,
        startDate: monday(0),
        pathways: [
          {
            tag: 'INDIV',
            timeOfDay: 'ALL_DAY',
            duration: 30,
            thematicID: 'them-etranger',
          },
        ],
      },
      'user-1',
    )

    expect(created).toHaveLength(0)
    expect(result.failedEnrollments).toHaveLength(1)
    expect(result.failedEnrollments[0]?.reason).toMatch(/not found/i)
  })
})

// Le filtrage par permission est fait en amont par le hook `stripClinicalInput`.
describe('PatientDomain – notes de transmission saisies à l inscription', () => {
  it('les recopie sur le rendez-vous créé', async () => {
    const { domain, created, container } = buildDomain()

    const result = await domain.enrollExistingPatientInPathways(
      {
        patientID: 'patient-1',
        startDate: monday(0),
        pathways: [
          {
            tag: 'INDIV',
            timeOfDay: 'ALL_DAY',
            duration: 30,
            transmissionNotes: 'douleur',
          },
        ],
      },
      'user-1',
    )

    expect(result.failedEnrollments).toEqual([])
    expect(created).toHaveLength(1)
    expect(
      (
        (container as { appointmentRepository: { create: jest.Mock } })
          .appointmentRepository.create.mock.calls[0]?.[0] as {
          transmissionNotes?: string
        }
      ).transmissionNotes,
    ).toBe('douleur')
  })

  const enrollWithoutNotes = (domain: PatientDomain) =>
    domain.enrollExistingPatientInPathways(
      {
        patientID: 'patient-1',
        startDate: monday(0),
        pathways: [{ tag: 'INDIV', timeOfDay: 'ALL_DAY', duration: 30 }],
      },
      'user-1',
    )

  const requireNotes = (container: {
    pathwayTemplateRepository: { findAll: jest.Mock }
  }) =>
    container.pathwayTemplateRepository.findAll.mockResolvedValue([
      {
        id: 'tpl-indiv',
        mainTag: 'INDIV',
        secondaryTags: [],
        firstAppointmentOnly: true,
        transmissionNotesRequired: true,
        prerequisiteIDs: [],
      },
    ])

  it('les exige sur un parcours qui les rend obligatoires', async () => {
    const { domain, created, container } = buildDomain()
    requireNotes(container as never)

    const result = await enrollWithoutNotes(domain)

    expect(result.failedEnrollments[0]?.reason).toMatch(
      /notes de transmission sont obligatoires/,
    )
    expect(created).toHaveLength(0)
  })

  it('ne les exige pas de qui ne peut pas en écrire', async () => {
    const { domain, created, container } = buildDomain()
    requireNotes(container as never)
    ;(
      container as { tenantContext: { current: jest.Mock } }
    ).tenantContext.current.mockReturnValue({
      servicePermissions: DEFAULT_ROLE_PERMISSIONS.SECRETARIAT,
      establishmentRole: 'MEMBER',
    })

    const result = await enrollWithoutNotes(domain)

    expect(result.failedEnrollments).toEqual([])
    expect(created).toHaveLength(1)
  })
})

// Le catch de processEnrollments/enrollInSlot
// (ci-dessous, patient.domain.ts) traite tout `error instanceof Error` de la meme facon,
// Boom ou non. C'est sans risque pour un Boom (son message est toujours ecrit par notre
// propre code — boomErrorFromPrismaError ou un `Boom.xxx(...)` explicite). Mais 17 depots sur
// 19 ont des methodes sans `catch` : si l'une d'elles jette une
// erreur brute au lieu d'un Boom, ce catch en recopierait aujourd'hui le message tel quel dans
// la reponse HTTP (`failedEnrollments[].reason`, affiche a l'ecran par
// soignant/src/queries/usePatient.tsx) ET dans le journal applicatif. Reproduit ici sans toucher
// a Prisma : `pathwayTemplateRepository.findAll` (methode reellement sans `catch`, voir
// pathwayTemplate.repository.ts) rejette avec une `Error` nue portant un marqueur.
describe("PatientDomain – une erreur inattendue (non-Boom) pendant l'inscription ne fuit pas", () => {
  const RAW_ERROR_MARKER = 'MOTIF-CLINIQUE-CONFIDENTIEL-INATTENDU'

  it('ne renvoie jamais le message brut d une erreur qui n est pas un Boom, ni au client ni au journal', async () => {
    const { domain, container, loggerCalls } = buildDomain()
    container.pathwayTemplateRepository.findAll = jest.fn(() =>
      Promise.reject(new Error(RAW_ERROR_MARKER)),
    )

    const result = await domain.enrollPatientInPathways(
      {
        patientData: { firstName: 'Ada', lastName: 'Lovelace' } as never,
        startDate: monday(0),
        pathways: [{ tag: 'GROUPE', timeOfDay: 'ALL_DAY', duration: 30 }],
      },
      'user-1',
    )

    expect(result.failedEnrollments).toHaveLength(1)
    expect(result.failedEnrollments[0]?.reason).not.toContain(RAW_ERROR_MARKER)

    const loggedMessages = container.logger.error.mock.calls.map(
      (call) => call[0] as string,
    )
    for (const message of loggedMessages) {
      expect(message).not.toContain(RAW_ERROR_MARKER)
    }

    // Tous les canaux, pas seulement `error` : un `logger.warn`
    // ajoute dans le `catch` d'inscription, avant la ligne corrigee, doit faire rougir ce test.
    for (const line of loggerCalls) {
      expect(line).not.toContain(RAW_ERROR_MARKER)
    }
  })
})

// `PatientDomain.create` appelle desormais `ensureExists`,
// comme `processEnrollments` et `DiagnosticEducatifDomain.create` (voir le commentaire dans
// patient.domain.ts). Garde-fou unitaire, rapide, en plus de la preuve e2e
// (patient.test.ts, describe "cloisonnement de la liste des patients par service") qui montre
// la consequence bout en bout sur la liste par service.
describe('PatientDomain – création du sous-dossier de service a la creation du patient', () => {
  it('appelle ensureExists avec l id du patient nouvellement cree', async () => {
    const { domain, container } = buildDomain()

    const created = await domain.create(
      { firstName: 'Ada', lastName: 'Lovelace' } as never,
      'user-1',
    )

    expect(
      container.patientServiceFileDomain.ensureExists,
    ).toHaveBeenCalledWith(created.id)
  })
})

describe('PatientDomain – parcours prérequis', () => {
  const withPrerequisite = (
    container: ReturnType<typeof buildDomain>['container'],
    dependent: string,
    prerequisite: string,
  ) => {
    container.pathwayTemplateRepository.findAll.mockResolvedValue([
      {
        id: 'tpl-group',
        mainTag: 'GROUPE',
        secondaryTags: [],
        firstAppointmentOnly: false,
        prerequisiteIDs: dependent === 'tpl-group' ? [prerequisite] : [],
      },
      {
        id: 'tpl-indiv',
        mainTag: 'INDIV',
        secondaryTags: [],
        firstAppointmentOnly: true,
        prerequisiteIDs: dependent === 'tpl-indiv' ? [prerequisite] : [],
      },
    ] as never)
  }

  it('inscrit le prérequis en premier et place le parcours dépendant après sa fin', async () => {
    const { domain, created, container } = buildDomain()
    withPrerequisite(container, 'tpl-indiv', 'tpl-group')

    const result = await domain.enrollExistingPatientInPathways(
      {
        patientID: 'patient-1',
        startDate: monday(0),
        pathways: [
          { tag: 'INDIV', timeOfDay: 'ALL_DAY', duration: 30 },
          { tag: 'GROUPE', timeOfDay: 'ALL_DAY', duration: 30 },
        ],
      },
      'user-1',
    )

    expect(result.failedEnrollments).toEqual([])
    const [groupApt, indivApt] = created as [
      CreatedAppointment,
      CreatedAppointment,
    ]
    expect(groupApt.slotID).toBe('slot-group-mon')
    expect(indivApt.slotID).toBe('slot-indiv-tue')
    expect(indivApt.startDate.getTime()).toBeGreaterThanOrEqual(
      groupApt.endDate.getTime(),
    )
  })

  it('échoue si aucun parcours dépendant ne commence après la fin du prérequis', async () => {
    const { domain, created, container } = buildDomain([
      {
        id: 'apt-existing',
        startDate: tuesday(14),
        endDate: tuesday(14, 30),
        slotID: 'slot-indiv-tue',
        patientIDs: ['patient-1'],
      },
    ])
    withPrerequisite(container, 'tpl-group', 'tpl-indiv')

    const result = await domain.enrollExistingPatientInPathways(
      {
        patientID: 'patient-1',
        startDate: monday(0),
        pathways: [{ tag: 'GROUPE', timeOfDay: 'ALL_DAY', duration: 30 }],
      },
      'user-1',
    )

    expect(created).toHaveLength(1)
    expect(result.failedEnrollments).toHaveLength(1)
    expect(result.failedEnrollments[0]?.reason).toMatch(/précédents/)
  })
})

describe('PatientDomain – même parcours ajouté deux fois', () => {
  it('place le second exemplaire après la fin du premier', async () => {
    const { domain, created } = buildDomain()

    const result = await domain.enrollExistingPatientInPathways(
      {
        patientID: 'patient-1',
        startDate: monday(0),
        pathways: [
          { tag: 'INDIV', timeOfDay: 'ALL_DAY', duration: 30 },
          { tag: 'INDIV', timeOfDay: 'ALL_DAY', duration: 30 },
        ],
      },
      'user-1',
    )

    expect(result.failedEnrollments).toEqual([])
    expect(created.map((a) => a.slotID)).toEqual([
      'slot-indiv-mon',
      'slot-indiv-tue',
    ])
  })

  it('l aperçu part lui aussi après le premier exemplaire', async () => {
    const { domain, container } = buildDomain()
    const at = (date: number, hour: number) => new Date(2026, 11, date, hour)
    const cycle = (id: string, date: number) => ({
      ...buildPathway(id, at(date, 10), [
        buildSlot(`${id}-0`, at(date, 10), at(date, 11), false, {}),
      ]),
      templateID: 'tpl-group',
    })
    container.pathwayRepository.findByTemplateTagWithFutureSlots.mockResolvedValue(
      [cycle('pw-a', 3), cycle('pw-b', 10)],
    )

    const from = at(1, 0)
    const [first, second] = await domain.previewEnrollments([
      { tag: 'GROUPE', timeOfDay: 'ALL_DAY', startDate: from },
      { tag: 'GROUPE', timeOfDay: 'ALL_DAY', startDate: from },
    ])

    expect(first?.startDate).toEqual(at(3, 10))
    expect(second?.startDate).toEqual(at(10, 10))
  })
})

// Pathway.startDate est la date théorique du cycle, ses séances peuvent tomber bien après.
describe('PatientDomain – date « au plus tôt » en mode cycle', () => {
  const day = (month: number, date: number) =>
    new Date(2026, month - 1, date, 10, 0, 0, 0)
  const cycle = (id: string, start: Date, slotDays: Date[]) =>
    buildPathway(
      id,
      start,
      slotDays.map((d, i) =>
        buildSlot(
          `${id}-${i}`,
          d,
          new Date(d.getTime() + 3_600_000),
          false,
          {},
        ),
      ),
    )

  it('compare la date aux séances et écarte un cycle déjà commencé', async () => {
    const { domain, created, container } = buildDomain()
    container.pathwayRepository.findByTemplateTagWithFutureSlots.mockResolvedValue(
      [
        cycle('pw-dec', day(11, 2), [day(12, 3)]),
        cycle('pw-started', day(11, 16), [day(11, 18), day(11, 30)]),
        cycle('pw-jan', day(1, 4), [new Date(2027, 0, 28, 10)]),
      ],
    )

    const [preview] = await domain.previewEnrollments([
      { tag: 'GROUPE', timeOfDay: 'ALL_DAY', startDate: day(11, 23) },
    ])
    expect(preview?.startDate).toEqual(day(12, 3))

    const result = await domain.enrollExistingPatientInPathways(
      {
        patientID: 'patient-1',
        startDate: day(11, 23),
        pathways: [{ tag: 'GROUPE', timeOfDay: 'ALL_DAY', duration: 30 }],
      },
      'user-1',
    )
    expect(result.failedEnrollments).toEqual([])
    expect(created.map((a) => a.slotID)).toEqual(['pw-dec-0'])
  })

  it("tient compte de l'heure de la date choisie", async () => {
    const { domain, container } = buildDomain()
    const at = (hour: number) => new Date(2026, 11, 3, hour)
    container.pathwayRepository.findByTemplateTagWithFutureSlots.mockResolvedValue(
      [cycle('pw-matin', at(9), [at(9)]), cycle('pw-aprem', at(14), [at(14)])],
    )

    const [preview] = await domain.previewEnrollments([
      { tag: 'GROUPE', timeOfDay: 'ALL_DAY', startDate: at(12) },
    ])
    expect(preview?.startDate).toEqual(at(14))
  })
})

describe('PatientDomain – thématique dans l aperçu', () => {
  it('donne celle du premier créneau pour un parcours individuel seulement', async () => {
    const { domain } = buildDomain()

    const [indiv, groupe] = await domain.previewEnrollments([
      { tag: 'INDIV', timeOfDay: 'ALL_DAY', startDate: monday(0) },
      { tag: 'GROUPE', timeOfDay: 'ALL_DAY', startDate: monday(0) },
    ])

    expect(indiv?.thematicID).toBe('them-1')
    expect(groupe).not.toHaveProperty('thematicID')
  })
})

describe('PatientDomain – places restantes dans l aperçu', () => {
  it('compte les places restantes d un parcours collectif, pas d un individuel', async () => {
    const { domain } = buildDomain([], {
      'slot-group-mon': [
        {
          id: 'apt-group',
          startDate: monday(10),
          endDate: monday(11),
          patientIDs: ['a', 'b', 'c'],
        } as never,
      ],
    })

    const [groupe, indiv] = await domain.previewEnrollments([
      { tag: 'GROUPE', timeOfDay: 'ALL_DAY', startDate: monday(0) },
      { tag: 'INDIV', timeOfDay: 'ALL_DAY', startDate: monday(0) },
    ])

    expect(groupe?.remainingPlaces).toBe(7)
    expect(indiv).not.toHaveProperty('remainingPlaces')
  })
})
