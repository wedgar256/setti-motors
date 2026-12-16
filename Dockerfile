# Ssetti Motors — production container
FROM node:24-bookworm-slim

ENV NODE_ENV=production \
    PORT=3000 \
    DATA_DIR=/app/var

WORKDIR /app

# Install production dependencies first (better layer caching)
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force

# Application code (see .dockerignore for what is left out)
COPY . .

# The persistent volume should be mounted at /app/var. The SQLite database
# lives at /app/var/ssetti.db and uploaded photos at /app/var/uploads.
RUN mkdir -p /app/var/uploads

EXPOSE 3000
VOLUME ["/app/var"]

CMD ["node", "server.js"]
