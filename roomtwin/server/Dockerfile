FROM node:22-slim

WORKDIR /app

# Install dependencies
COPY package*.json ./
RUN npm ci

# Copy source and build TypeScript
COPY tsconfig.json ./
COPY src ./src
RUN npm run build

# Persistent data directory for SQLite & uploads
RUN mkdir -p /app/data
ENV NODE_ENV=production
ENV PORT=4000
ENV DB_PATH=/app/data/roomtwin.db

EXPOSE 4000

CMD ["node", "dist/index.js"]
