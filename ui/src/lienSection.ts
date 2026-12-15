// Section du rail (bureau) et de la barre du bas (mobile), dans les deux apps.
const SECTION =
  'flex flex-col items-center justify-center gap-1 rounded-xl text-[10px] font-medium leading-none confort:gap-1.5 confort:text-[12.5px] outline-none focus-visible:ring-2 focus-visible:ring-ring'

export const classeSection = (actif: boolean) =>
  `${SECTION} ${actif ? 'bg-primary/10 text-primary' : 'text-text-light hover:bg-muted hover:text-foreground'}`
