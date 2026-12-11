# Kalibre sunucu imajı. docker-compose.yml ile birlikte kullanılır (bkz. sunucu/KURULUM.md).
ARG TABAN=node:22-alpine
FROM ${TABAN}
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
COPY package.json package-lock.json ./
COPY prisma ./prisma
RUN npm ci --no-audit --no-fund
COPY . .
RUN npx next build && rm -rf .next/cache
ENV NODE_ENV=production PORT=3000 DOSYA_DIZINI=/veri/depo
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=120s --retries=3 CMD node -e "fetch('http://127.0.0.1:3000/api/saglik').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["sh", "sunucu/baslat.sh"]
