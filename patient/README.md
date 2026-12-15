# Espace patient

Application séparée (PWA) servie sur patient.etepea.fr. Elle ne parle qu'aux routes `/patient/*` du back, avec ses propres cookies.

```sh
cp .env.example .env
npm install
npm run dev   # http://patient.localhost:4290
```

Le back doit connaître cette origine : `PATIENT_URL` (par défaut `http://patient.localhost:4290`). Les liens d'invitation pointent vers `${PATIENT_URL}/i#<jeton>`.
