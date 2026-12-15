FROM node:24-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY . .
# URL publique de l'API (ex. https://api.etepea.fr).
ARG VITE_API_BASE_URL
ARG VITE_ENVIRONMENT=production
RUN npm run build

FROM nginx:1.27-alpine
# `envsubst` du gabarit nginx : seule API_ORIGIN est substituée (CSP connect-src).
ENV NGINX_ENVSUBST_FILTER=API_ORIGIN
COPY nginx.conf /etc/nginx/templates/default.conf.template
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 80
