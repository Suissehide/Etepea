# @etepea/ui

À utiliser en priorité dans les deux apps ; un composant qui ne suffit pas s'étend ici (variante, prop, classe `confort:`) plutôt que d'être recopié dans une app.

Jetons et composants communs à `soignant/` et `patient/` (maquette « Design system Etepea »).

- Chaque app en dépend par `"@etepea/ui": "file:../ui"` et importe `@etepea/ui/<composant>`.
- Pas de dépendances propres : les imports de `ui/` (react, radix-ui, lucide-react…) se résolvent depuis l'app, grâce à `resolve.dedupe` (`ui/deps.ts`) côté Vite et `preserveSymlinks` côté TypeScript.
- `@import "@etepea/ui/theme.css"` après `tailwindcss` apporte les couleurs, le `@theme` et la variante `confort:`.
- Densité confort : `data-densite="confort"` sur `<html>` (espace patient) agrandit textes, hauteurs et cibles sans changer les variantes.
- Les images Docker se construisent depuis la racine du dépôt pour embarquer `ui/`.
- Lint : `npm run lint` dans `soignant/` vérifie aussi `ui/`.
