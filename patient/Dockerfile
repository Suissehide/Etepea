FROM node:24-alpine AS build
# Contexte : racine du dépôt. @etepea/ui est un lien file:../ui, copié à côté.
WORKDIR /app/patient
COPY ui ../ui
COPY patient/package.json patient/package-lock.json ./
# tsc natif (TS 7) : une dépendance optionnelle ratée ne doit pas finir en cache.
RUN npm ci --no-audit --no-fund && npx tsc --version
COPY patient ./
# URL publique de l'API (ex. https://api.etepea.fr).
ARG VITE_API_BASE_URL
ARG VITE_ENVIRONMENT=production
ARG VITE_PRO_URL
RUN npm run build

FROM nginx:1.27-alpine
# `envsubst` du gabarit nginx : seule API_ORIGIN est substituée (CSP connect-src).
ENV NGINX_ENVSUBST_FILTER=API_ORIGIN
ARG VITE_API_BASE_URL
ENV API_ORIGIN=$VITE_API_BASE_URL
COPY patient/nginx.conf /etc/nginx/templates/default.conf.template
COPY --from=build /app/patient/dist /usr/share/nginx/html
EXPOSE 80
