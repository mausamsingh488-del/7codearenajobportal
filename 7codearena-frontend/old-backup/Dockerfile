FROM node:20-alpine

WORKDIR /app

# Copy dependencies
COPY package.json ./
COPY job-seeker/package*.json ./job-seeker/
COPY recruiter-panel/package*.json ./recruiter-panel/
COPY backend/package*.json ./backend/

RUN cd job-seeker && npm install
RUN cd recruiter-panel && npm install
RUN cd backend && npm install

# Copy application source
COPY . .

# Build production assets
RUN cd job-seeker && npm run build
RUN cd recruiter-panel && npm run build

EXPOSE 5000 5173 5174

CMD ["node", "unified-server.js"]

