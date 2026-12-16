import { tenantApiUrl } from '../constants/config.constant.ts'
import { handleHttpError } from '../libs/httpErrorHandler.ts'
import type {
  CreatePathwayTemplateParams,
  PathwayTemplate,
  UpdatePathwayTemplateParams,
} from '../types/pathwayTemplate.ts'
import type {
  ProgrammeBibliotheque,
  ProgrammeType,
} from '../types/programmeType.ts'
import { fetchWithAuth } from './fetchWithAuth.ts'

export const PathwayTemplateApi = {
  getAll: async (): Promise<PathwayTemplate[]> => {
    const response = await fetchWithAuth(
      `${tenantApiUrl()}/pathway-template?action=getAllPathwayTemplates`,
      {
        method: 'GET',
      },
    )
    if (!response.ok) {
      handleHttpError(
        response,
        {},
        'Impossible de récupérer la liste des templates de parcours',
      )
    }
    return response.json()
  },

  getByID: async (pathwayTemplateID: string): Promise<PathwayTemplate> => {
    const response = await fetchWithAuth(
      `${tenantApiUrl()}/pathway-template/${pathwayTemplateID}?action=getPathwayTemplateByID`,
      {
        method: 'GET',
      },
    )
    if (!response.ok) {
      handleHttpError(
        response,
        {},
        `Impossible de récupérer le template de parcours avec l'id : ${pathwayTemplateID}`,
      )
    }
    return response.json()
  },

  create: async (
    createPathwayTemplateParams: CreatePathwayTemplateParams,
  ): Promise<PathwayTemplate> => {
    const response = await fetchWithAuth(
      `${tenantApiUrl()}/pathway-template?action=createPathwayTemplate`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(createPathwayTemplateParams),
      },
    )
    if (!response.ok) {
      handleHttpError(
        response,
        {},
        'Impossible de créer un template de parcours',
      )
    }
    return response.json()
  },

  update: async (
    updatePathwayTemplateParams: UpdatePathwayTemplateParams,
  ): Promise<PathwayTemplate> => {
    const { id: pathwayTemplateID, ...updatePathwayTemplateInputs } =
      updatePathwayTemplateParams
    const response = await fetchWithAuth(
      `${tenantApiUrl()}/pathway-template/${pathwayTemplateID}?action=updatePathwayTemplate`,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(updatePathwayTemplateInputs),
      },
    )
    if (!response.ok) {
      handleHttpError(
        response,
        {},
        'Impossible de modifier le template de parcours',
      )
    }
    return response.json()
  },

  // Publier (`draft: false`), ou repasser en brouillon.
  setDraft: async ({
    id,
    draft,
  }: {
    id: string
    draft: boolean
  }): Promise<PathwayTemplate> => {
    const response = await fetchWithAuth(
      `${tenantApiUrl()}/pathway-template/${id}/publication?action=setPathwayTemplateDraft`,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ draft }),
      },
    )
    if (!response.ok) {
      handleHttpError(
        response,
        {},
        draft
          ? 'Impossible de repasser le parcours en brouillon'
          : 'Impossible de publier le parcours',
      )
    }
    return response.json()
  },

  delete: async (pathwayTemplateID: string): Promise<void> => {
    const response = await fetchWithAuth(
      `${tenantApiUrl()}/pathway-template/${pathwayTemplateID}?action=deletePathwayTemplate`,
      {
        method: 'DELETE',
      },
    )
    if (!response.ok) {
      handleHttpError(
        response,
        {},
        'Impossible de supprimer le template de parcours',
      )
    }
    return
  },

  duplicate: async (pathwayTemplateID: string): Promise<PathwayTemplate> => {
    const response = await fetchWithAuth(
      `${tenantApiUrl()}/pathway-template/${pathwayTemplateID}/duplicate?action=duplicatePathwayTemplate`,
      {
        method: 'POST',
      },
    )
    if (!response.ok) {
      handleHttpError(
        response,
        {},
        'Impossible de dupliquer le template de parcours',
      )
    }
    return response.json()
  },

  library: async (): Promise<ProgrammeBibliotheque[]> => {
    const response = await fetchWithAuth(
      `${tenantApiUrl()}/pathway-template/library`,
    )
    if (!response.ok) {
      handleHttpError(response, {}, 'Impossible de charger la bibliothèque')
    }
    return response.json()
  },

  // Un modèle de la bibliothèque (`programmeId`) ou un fichier exporté (`programme`).
  importProgramme: async (
    source: { programmeId: string } | { programme: unknown },
  ): Promise<PathwayTemplate[]> => {
    const response = await fetchWithAuth(
      'programmeId' in source
        ? `${tenantApiUrl()}/pathway-template/library/${source.programmeId}/import`
        : `${tenantApiUrl()}/pathway-template/import`,
      'programmeId' in source
        ? { method: 'POST' }
        : {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(source.programme),
          },
    )
    if (!response.ok) {
      handleHttpError(
        response,
        {
          400: {
            title: 'Fichier refusé',
            message: 'Ce fichier n’est pas un programme Etepea valide',
          },
        },
        'Impossible d’importer le programme',
      )
    }
    return response.json()
  },

  exportProgramme: async (
    pathwayTemplateID: string,
  ): Promise<ProgrammeType> => {
    const response = await fetchWithAuth(
      `${tenantApiUrl()}/pathway-template/${pathwayTemplateID}/export`,
    )
    if (!response.ok) {
      handleHttpError(response, {}, 'Impossible d’exporter le parcours')
    }
    return response.json()
  },

  reorder: async (orderedIds: string[]): Promise<void> => {
    const response = await fetchWithAuth(
      `${tenantApiUrl()}/pathway-template/reorder?action=reorderPathwayTemplates`,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ orderedIds }),
      },
    )
    if (!response.ok) {
      handleHttpError(
        response,
        {},
        'Impossible de réorganiser les templates de parcours',
      )
    }
  },
}
