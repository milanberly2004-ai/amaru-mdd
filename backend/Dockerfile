FROM node:22-alpine AS dependencias
WORKDIR /amaru/backend
COPY backend/package*.json ./
RUN npm ci
COPY backend/ ./

# Solo para: docker compose run --rm pruebas
FROM dependencias AS pruebas
COPY database /amaru/database
COPY frontend/public/semilla /amaru/frontend/public/semilla
CMD ["npx", "jest", "--forceExit", "--verbose"]

FROM dependencias AS construccion
RUN npm run build && npm prune --omit=dev

FROM node:22-alpine
ENV NODE_ENV=production ARCHIVOS_DIR=/datos
WORKDIR /app
COPY --from=construccion /amaru/backend/node_modules ./node_modules
COPY --from=construccion /amaru/backend/dist ./dist
# Documentos de prueba que citan los datos semilla; inicializan el volumen la primera vez
COPY --chown=node:node database/semilla/privado /datos/privado
RUN mkdir -p /datos/publico && chown -R node:node /datos
USER node
EXPOSE 3000
CMD ["node", "dist/main.js"]
