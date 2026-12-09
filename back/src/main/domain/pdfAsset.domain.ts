import Boom from '@hapi/boom'

import type { IocContainer } from '../types/application/ioc'
import type {
  PdfAssetBytesDomain,
  PdfAssetCreateDomain,
  PdfAssetDomainInterface,
  PdfAssetSummaryDomain,
} from '../types/domain/pdfAsset.domain.interface'
import type { PdfAssetRepositoryInterface } from '../types/infra/orm/repositories/pdfAsset.repository.interface'
import type { PdfDesignRepositoryInterface } from '../types/infra/orm/repositories/pdfDesign.repository.interface'

// Les premiers octets d'un fichier disent ce qu'il est. Le `mimeType` du corps, lui, est
// DECLARE par le client : accepter sa parole laisserait stocker un PDF ou un script sous un
// `image/png`, que les deux moteurs rendraient en vide sans rien dire.
const SIGNATURES: Record<string, number[]> = {
  'image/png': [0x89, 0x50, 0x4e, 0x47],
  'image/jpeg': [0xff, 0xd8, 0xff],
}

// Vérifie la famille du fichier, pas qu'il est décodable : react-pdf saute une image tronquée sans casser le document.

// Le type tel qu'un humain le nomme : « une image image/png » se lit mal dans un message.
const NOMS: Record<string, string> = {
  'image/png': 'PNG',
  'image/jpeg': 'JPEG',
}

const signatureCorrespond = (bytes: Uint8Array, mimeType: string): boolean => {
  const attendue = SIGNATURES[mimeType]
  if (!attendue) {
    return false
  }
  return attendue.every((octet, rang) => bytes[rang] === octet)
}

type DesignLu = { name: string; content: unknown }

// Lecture du JSON des contenus plutôt qu'une table de liaison, qui serait une seconde vérité. Un contenu illisible est ignoré.
export const designsUtilisant = (
  designs: DesignLu[],
  assetID: string,
): string[] =>
  designs
    .filter((design) => {
      const pages = (design.content as { pages?: unknown })?.pages
      return Array.isArray(pages) && pages.some((page) => porte(page, assetID))
    })
    .map((design) => design.name)

const porte = (page: unknown, assetID: string): boolean => {
  const elements = (page as { elements?: unknown })?.elements
  return (
    Array.isArray(elements) &&
    elements.some(
      (element) =>
        (element as { source?: { assetId?: string } })?.source?.assetId ===
        assetID,
    )
  )
}

class PdfAssetDomain implements PdfAssetDomainInterface {
  private readonly pdfAssetRepository: PdfAssetRepositoryInterface
  private readonly pdfDesignRepository: PdfDesignRepositoryInterface

  constructor({ pdfAssetRepository, pdfDesignRepository }: IocContainer) {
    this.pdfAssetRepository = pdfAssetRepository
    this.pdfDesignRepository = pdfDesignRepository
  }

  async create(params: PdfAssetCreateDomain): Promise<PdfAssetSummaryDomain> {
    const bytes = new Uint8Array(Buffer.from(params.base64, 'base64'))
    if (bytes.length === 0) {
      throw Boom.badRequest("Ce fichier n'a pas pu être lu comme une image")
    }
    if (!signatureCorrespond(bytes, params.mimeType)) {
      throw Boom.badRequest(
        `Ce fichier ne ressemble pas à une image ${NOMS[params.mimeType] ?? params.mimeType}`,
      )
    }
    const cree = await this.pdfAssetRepository.create({
      fileName: params.fileName,
      mimeType: params.mimeType,
      bytes,
    })
    return { id: cree.id, fileName: cree.fileName, mimeType: cree.mimeType }
  }

  findAllForService(): Promise<PdfAssetSummaryDomain[]> {
    return this.pdfAssetRepository.findAllForService()
  }

  async findByID(assetID: string): Promise<PdfAssetBytesDomain> {
    const asset = await this.pdfAssetRepository.findByID(assetID)
    if (!asset) {
      throw Boom.notFound('PdfAsset not found')
    }
    return {
      mimeType: asset.mimeType,
      base64: Buffer.from(asset.bytes).toString('base64'),
    }
  }

  // Refusée tant qu'un design actif porte l'image, en nommant ces designs. Un design supprimé ne bloque
  // pas : restauré, il sort simplement sans l'image.
  async remove(assetID: string): Promise<void> {
    if (!(await this.pdfAssetRepository.existe(assetID))) {
      throw Boom.notFound('PdfAsset not found')
    }
    const designs = await this.pdfDesignRepository.findAllForService()
    const utilisateurs = designsUtilisant(designs, assetID)
    if (utilisateurs.length > 0) {
      throw Boom.conflict(
        `Cette image est utilisée par : ${utilisateurs.join(', ')}`,
      )
    }
    await this.pdfAssetRepository.remove(assetID)
  }
}

export { PdfAssetDomain }
