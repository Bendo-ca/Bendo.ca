# syntax=docker/dockerfile:1
FROM node:22-bookworm-slim AS base
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1

FROM base AS deps
COPY package.json package-lock.json .npmrc ./
RUN npm ci

# Sert aussi à exécuter les migrations (service "migrate" de docker-compose).
FROM deps AS build
COPY . .
# Les variables NEXT_PUBLIC_* sont figées dans le code navigateur à la compilation.
ARG NEXT_PUBLIC_APP_URL=http://localhost:3000
ARG NEXT_PUBLIC_APP_BUILD_ID=docker
ENV NEXT_PUBLIC_APP_URL=$NEXT_PUBLIC_APP_URL NEXT_PUBLIC_APP_BUILD_ID=$NEXT_PUBLIC_APP_BUILD_ID
# Valeurs factices : la compilation importe le code serveur mais n'ouvre aucune connexion.
# NODE_OPTIONS : Node plafonne sinon sa mémoire à environ 2 Go sur une machine de 8 Go, ce que la
# compilation (vérification des types comprise) atteint désormais ; la limite ne vaut que pour cette étape.
RUN NODE_OPTIONS=--max-old-space-size=4096 \
    MONGODB_URI=mongodb://build.invalid:27017/build \
    BETTER_AUTH_SECRET=build-only-placeholder-build-only-placeholder \
    BETTER_AUTH_URL=$NEXT_PUBLIC_APP_URL \
    npm run build

FROM base AS prod-deps
COPY package.json package-lock.json .npmrc ./
RUN npm ci --omit=dev

FROM base AS runner
ENV NODE_ENV=production
COPY --from=prod-deps /app/node_modules ./node_modules
COPY --from=build /app/.next ./.next
COPY --from=build /app/public ./public
COPY --from=build /app/scripts/cron-runner.mjs ./scripts/cron-runner.mjs
COPY --from=build /app/package.json /app/next.config.ts /app/tsconfig.json ./
# Dossiers des téléversements locaux (à monter sur des volumes).
RUN mkdir -p public/uploads private-uploads && chown -R node:node public/uploads private-uploads .next
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s \
  CMD node -e "fetch('http://127.0.0.1:3000/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node_modules/.bin/next", "start", "-p", "3000"]
