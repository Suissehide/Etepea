import { Info } from 'lucide-react'

import { can } from '@/hooks/useCan.ts'
import { TexteEnrichi } from '@/libs/texteEnrichi.tsx'
import { useCurrentScale } from '@/navigation/navigation.ts'
import { useServiceInfoQuery } from '@/queries/useServiceInfo.ts'
import { useAuthStore } from '@/store/useAuthStore.ts'

export const TITRE_INFOS_PAR_DEFAUT = 'Infos du service'

export function CarteInfos({ titre, texte }: { titre: string; texte: string }) {
  return (
    <div className="flex flex-col gap-1.5 rounded-[10px] border border-border bg-white px-3 py-2.5">
      <p className="flex items-center gap-2 text-xs font-bold text-foreground">
        <Info aria-hidden="true" className="w-3.5 h-3.5 text-primary-dark" />
        <span className="break-words">
          <TexteEnrichi texte={titre || TITRE_INFOS_PAR_DEFAUT} />
        </span>
      </p>
      <p className="text-xs leading-relaxed text-text-dark break-words">
        <TexteEnrichi texte={texte} />
      </p>
    </div>
  )
}

// En bas du panneau, pour toute l'équipe ; rien si l'encart est vide ou désactivé.
export function EncartInfosDuService() {
  const courant = useCurrentScale()
  const context = useAuthStore((state) => state.context)
  // Garde de ROUTE : une requête désactivée rend quand même son cache, d'où le `return null`.
  const dansLeService =
    courant?.scale === 'service' && can(context, 'referentials:read')
  const { info } = useServiceInfoQuery(dansLeService)
  if (!dansLeService || !info?.infoEnabled || !info.infoText?.trim()) {
    return null
  }
  return <CarteInfos titre={info.infoTitle ?? ''} texte={info.infoText} />
}
