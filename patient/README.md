# Espace patient

Application séparée (PWA) servie sur patient.etepea.fr. Elle ne parle qu'aux routes `/patient/*` du back, avec ses propres cookies.

```sh
cp .env.example .env
npm install
npm run dev   # http://patient.localhost:4290
```

Vite relaie `/patient` au back 3002 : l’app et l’API partagent une origine. Derrière Caddy (`deploy/local/Caddyfile`), même chose sur https://patient.localhost. Les liens d’invitation pointent vers `${PATIENT_URL}/i#<jeton>` (back, par défaut `http://patient.localhost:4290`).

## Composants

Toujours partir de `@etepea/ui` (`../ui`) ; un composant qui ne suffit pas s’y étend plutôt que d’être recopié ici.
