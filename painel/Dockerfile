# Painel de cadastro + gerador do site público.
FROM node:24-alpine
# rclone: envio do backup para o Google Drive
RUN apk add --no-cache rclone
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY src ./src
COPY publico ./publico
COPY site ./site
ENV NODE_ENV=production DADOS=/dados PORTA=3000
# roda sem ser administrador do sistema
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --start-interval=2s CMD wget -q -O /dev/null "http://127.0.0.1:3000${BASE}/entrar" || exit 1
CMD ["node", "src/servidor.js"]
