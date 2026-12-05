FROM node:22-alpine
WORKDIR /app
COPY package.json ./
COPY server ./server
COPY public ./public
ENV NODE_ENV=production DATA_DIR=/data PORT=3100 HOST=0.0.0.0 HTTPS=1
VOLUME /data
EXPOSE 3100
USER node
CMD ["node", "--disable-warning=ExperimentalWarning", "server/index.js"]
