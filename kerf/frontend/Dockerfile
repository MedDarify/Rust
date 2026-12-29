# syntax=docker/dockerfile:1
FROM node:24-alpine AS base
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1

FROM base AS deps
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund

# Lint, types and unit tests. Jenkins builds this stage and runs it.
FROM deps AS check
ENV CI=true
COPY . .
CMD ["npm", "run", "check"]

FROM deps AS build
# Where /api/* is passed on to. Next.js fixes this when it builds.
ARG API_URL=http://gateway:4300
ENV API_URL=${API_URL}
COPY . .
# Without a public key the page sends nothing, and no source maps are made.
ARG RELEASE=local OBSERVE_PUBLIC_KEY=
ENV NEXT_PUBLIC_RELEASE=${RELEASE} NEXT_PUBLIC_OBSERVE_KEY=${OBSERVE_PUBLIC_KEY}
RUN npm run build
# The maps go to Observe and never into the image. When Observe can't be reached, the build goes on.
RUN --mount=type=secret,id=observe_upload_token \
    node_modules/.bin/observe-browser sourcemaps inject .next/static; \
    if [ -s /run/secrets/observe_upload_token ] && [ -n "$OBSERVE_PUBLIC_KEY" ]; then \
      OBSERVE_UPLOAD_TOKEN="$(cat /run/secrets/observe_upload_token)" node_modules/.bin/observe-browser sourcemaps upload .next/static --release "$RELEASE" --url-prefix '~/_next/static' || echo 'The source maps were not sent.'; \
    fi; \
    find .next -name '*.map' -delete

FROM base
ENV NODE_ENV=production PORT=3300 HOSTNAME=0.0.0.0
COPY --from=build /app/public ./public
COPY --from=build --chown=node:node /app/.next/standalone ./
COPY --from=build --chown=node:node /app/.next/static ./.next/static
USER node
EXPOSE 3300
CMD ["node", "server.js"]
