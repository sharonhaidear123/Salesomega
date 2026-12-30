FROM node:22-slim
WORKDIR /app
COPY package.json server.js ./
COPY lib lib
COPY public public
ENV NODE_ENV=production DB_FILE=/data/salesomega.db PORT=8080
RUN mkdir /data && chown node /data
VOLUME /data
USER node
EXPOSE 8080
CMD ["node","server.js"]
