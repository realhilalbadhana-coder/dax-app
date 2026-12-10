FROM node:22-alpine
RUN apk add --no-cache chromium nss freetype harfbuzz ca-certificates ttf-freefont
RUN ln -sf "$(command -v chromium || command -v chromium-browser)" /usr/local/bin/chrome
WORKDIR /app
COPY . /app
ENV PUPPETEER_SKIP_DOWNLOAD=1 CHROME_PATH=/usr/local/bin/chrome
RUN npm install --omit=dev
EXPOSE 8080
CMD ["node", "server.js"]
