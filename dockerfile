FROM node:20-bookworm-slim

RUN apt-get update && apt-get install -y \
    python3 \
    python3-pip \
    python3-venv \
    build-essential \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app
COPY engine/requirements.txt ./engine/
RUN python3 -m venv /app/engine/.venv \
    && /app/engine/.venv/bin/pip install --no-cache-dir -r engine/requirements.txt
COPY engine/ ./engine/

COPY backend/package*.json ./backend/
WORKDIR /app/backend
RUN npm install
COPY backend/ ./
RUN npm run build

EXPOSE 5000
CMD ["npm", "start"]