FROM node:22-bookworm-slim

WORKDIR /workspace/mobile

COPY mobile/package.json ./
RUN npm install --no-audit --no-fund

COPY mobile/ ./
COPY locales/ ../locales/

ENV EXPO_PUBLIC_API_URL=http://localhost:8000

EXPOSE 8081

CMD ["npm", "run", "web", "--", "--host", "lan", "--port", "8081"]
