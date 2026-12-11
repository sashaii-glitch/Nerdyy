FROM node:20-alpine

WORKDIR /app

# Install production dependencies first (better layer caching).
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund

# Copy the application (includes public/vendor/pdfjs static assets).
COPY . .

ENV NODE_ENV=production
ENV PORT=3000

# Uploaded PDFs + metadata are stored in /app/data (the DATA_DIR default).
# Attach a Railway Volume at /app/data from the dashboard for persistence.
EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||3000)+'/api/issues').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["node", "server.js"]
