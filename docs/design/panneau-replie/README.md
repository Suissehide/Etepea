# Panneau replié : une poignée sur le bord

Correctif de la piste 26b (maquettes 26b·5 et 26b·6 de la page « Réorganisation UI » du projet de
design).

- `maquettes.html` : les deux états, statiques.
- `panneau-replie.png`, `panneau-ouvert.png` : une capture par état.

## Constat dans le code

`front/src/components/dashboard.layout.tsx` :

- replié, `main` passe de `md:pl-6` à `md:pl-14`. Le contenu se décale de 32 px à chaque repli ;
- le bouton « Déplier » (`PanelLeftOpen`) est en `absolute left-3 top-5` dans cette marge. Il crée
  une colonne vide à gauche du contenu, et son centre (y = 36 px) ne tombe pas sur l'axe de la
  ligne de titre (y = 38 px) ;
- ouvert, le bouton « Replier » (`PanelLeftClose`) est ailleurs : dans l'en-tête du panneau
  (`panneau.tsx`). On replie et on déplie à deux endroits différents.

## Cible

Une seule **poignée**, toujours au même endroit : à cheval sur le bord droit de la colonne qui
précède le contenu.

| État | Bord | Chevron | Libellé (`aria-label` et `title`) |
| --- | --- | --- | --- |
| Replié | bord droit du rail (x = 76 px) | `ChevronRight` | Déplier le panneau |
| Ouvert | bord droit du panneau (x = 76 + 272 = 348 px) | `ChevronLeft` | Replier le panneau |

### Aspect

- Rond de 26 px (`w-[26px] h-[26px] rounded-full`), fond blanc, filet `border-border`, ombre légère
  (`shadow-sm`), chevron de 14 px en `text-text-light`.
- Survol : `text-text-dark` et `bg-muted`.
- Focus clavier visible (`focus-visible:ring-2 ring-ring`).

### Position

- Horizontalement, son centre est sur le bord : `left` = largeur du rail (+ largeur du panneau
  s'il est ouvert), avec `-translate-x-1/2`.
- Verticalement, son centre est sur l'axe de la ligne de titre : marge haute du contenu
  (20 px, `md:py-5`) + moitié du titre (36 px, `h-9`) = **38 px**. Avec une poignée de 26 px :
  `top-[25px]`.
- Elle se déplace avec le panneau : même durée et même courbe que la largeur du panneau
  (`transition-[left] duration-300 ease-out`, `motion-reduce:transition-none`).
- Cachée sous `md` (`hidden md:flex`), où le panneau est un tiroir.

### Contenu

- `main` garde **toujours** `md:pl-6`, replié ou non. Retirer la bascule `md:pl-14` et la
  transition de `padding`.
- Seule la largeur du panneau s'anime (déjà le cas : `md:w-0` / `md:w-[272px]`).

## Où placer la poignée

Ni dans le panneau ni dans `main` : les deux ont `overflow-hidden` et couperaient sa moitié qui
déborde. La placer dans le conteneur `flex flex-1 min-h-0` qui contient `Rail`, `Panneau` et
`main`, en le passant en `relative`, avec `z-20` pour passer au-dessus des filets.

Esquisse :

```tsx
<div className="relative flex flex-1 min-h-0">
  <Rail />
  {/* … voile du tiroir … */}
  <Panneau … />
  <button
    type="button"
    onClick={() => replier(!replie)}
    aria-label={replie ? 'Déplier le panneau' : 'Replier le panneau'}
    aria-expanded={!replie}
    title={replie ? 'Déplier le panneau' : 'Replier le panneau'}
    className={`hidden md:flex absolute top-[25px] z-20 -translate-x-1/2 w-[26px] h-[26px] rounded-full items-center justify-center bg-white border border-border shadow-sm text-text-light hover:text-text-dark hover:bg-muted cursor-pointer transition-[left] duration-300 ease-out motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
      replie ? 'left-[76px]' : 'left-[348px]'
    }`}
  >
    {replie ? <ChevronRight className="w-3.5 h-3.5" /> : <ChevronLeft className="w-3.5 h-3.5" />}
  </button>
  <main className="relative flex-1 min-w-0 flex flex-col overflow-hidden px-3 py-3 md:py-5 md:pl-6 md:pr-6">
    …
  </main>
</div>
```

Les 76 px et 272 px sont les largeurs actuelles du rail (`rail.tsx`) et du panneau
(`panneau.tsx`) : les mettre en constantes communes plutôt que de les répéter.

## À retirer

- `dashboard.layout.tsx` : le bouton `PanelLeftOpen` de `main` et la bascule `md:pl-14`.
- `panneau.tsx` : le bouton `PanelLeftClose` de l'en-tête, et la prop `onReplier` si elle ne sert
  plus. La ligne de titre du panneau ne porte plus que le titre et le sous-titre.

À garder : le choix retenu dans `localStorage` (`etepea.panneau-replie`) et le comportement en
tiroir sous `md`.

## À vérifier

- Replié puis déplié : le titre de la page ne bouge pas d'un pixel.
- Le centre de la poignée est sur l'axe du titre de la page, sur une page avec et sans bouton
  d'action à droite du titre.
- Pages sans panneau (s'il y en a) : pas de poignée.
- Clavier : la poignée est atteignable, `aria-expanded` suit l'état.
