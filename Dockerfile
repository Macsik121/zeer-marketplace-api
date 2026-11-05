FROM node:14

WORKDIR /app

COPY package.json package-lock.json .npmrc ./

# Increase fetch retries and timeouts for resilience
ENV NPM_CONFIG_FETCH_RETRIES=5
ENV NPM_CONFIG_FETCH_RETRY_FACTOR=2
ENV NPM_CONFIG_FETCH_RETRY_MINTIMEOUT=20000
ENV NPM_CONFIG_FETCH_RETRY_MAXTIMEOUT=120000
ENV NPM_CONFIG_FETCH_TIMEOUT=300000
ENV NPM_CONFIG_MAXSOCKETS=10

# RUN npm config set registry https://registry.npmmirror.com

# --no-optional — чтобы не ставить fsevents (Mac-only), иначе npm падает.
# .npmrc настраивает retries на случай ECONNRESET до registry.npmjs.org.
# Retries: при временных сбоях сети docker build можно перезапустить — слой кешируется.
RUN for i in 1 2 3 4 5; do \
      npm install --production --no-optional --loglevel=error && break \
      || (echo "npm install failed, attempt $i. Retrying in 15s..." && sleep 15); \
    done && \
    npm ls pg

COPY . .

EXPOSE 3000

CMD ["npm", "start"]
