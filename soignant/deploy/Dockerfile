ARG NODE_VERSION
ARG MIRROR_URL

# Base system image with specific version of node and npm
FROM ${MIRROR_URL}node:${NODE_VERSION} AS node-npm
ARG NPM_VERSION
RUN npm config set audit=false fund=false loglevel=error omit=dev update-notifier=false
RUN npm i -g npm@${NPM_VERSION}

# Built application image
FROM node-npm AS app-build
WORKDIR /usr/src/app/soignant

ARG VITE_API_BASE_URL
ENV VITE_API_BASE_URL=$VITE_API_BASE_URL
ARG VITE_ENVIRONMENT
ENV VITE_ENVIRONMENT=$VITE_ENVIRONMENT

# Contexte : racine du dépôt. @etepea/ui est un lien file:../ui, copié à côté.
COPY ui ../ui
COPY soignant/package.json soignant/package-lock.json ./
COPY soignant/deploy/conf/nginx.conf ./
RUN sed -i "s#__API_ORIGIN__#${VITE_API_BASE_URL}#" nginx.conf && ! grep -q __API_ORIGIN__ nginx.conf
# tsc natif (TS 7) : une dépendance optionnelle ratée ne doit pas finir en cache.
RUN npm ci --prefer-offline --include=dev --ignore-scripts --loglevel verbose && npx tsc --version
COPY soignant/vite.config.ts soignant/vitest.config.ts ./
COPY soignant/tsconfig.json soignant/tsconfig.app.json soignant/tsconfig.node.json ./
COPY soignant/src ./src
COPY soignant/index.html ./
COPY soignant/public ./public
RUN npm run build
RUN npm prune --omit=dev --ignore-scripts

# Application image with dist
FROM nginx:1.27-alpine AS app

WORKDIR /usr/share/nginx/html

RUN rm /etc/nginx/conf.d/default.conf
COPY --from=app-build /usr/src/app/soignant/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=app-build /usr/src/app/soignant/dist/ /usr/share/nginx/html/

ENV NODE_ENV production

EXPOSE 80