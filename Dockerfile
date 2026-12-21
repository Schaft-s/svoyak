FROM node:22-bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends python3 python3-pil && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund
COPY server.mjs engine.mjs migrations.mjs content-layout.mjs bets.json image_upload.py ./
COPY public ./public
COPY content ./content
COPY media ./media
ENV PORT=18773 BIND=0.0.0.0 IMAGE_PYTHON=/usr/bin/python3 DATA_DIR=/app/data
EXPOSE 18773
CMD ["node","server.mjs"]
