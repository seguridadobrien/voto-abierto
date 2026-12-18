FROM node:22-slim
WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev
COPY src ./src
COPY scripts ./scripts
ENV PUERTO=3000
EXPOSE 3000
CMD ["node", "src/servidor.js"]
