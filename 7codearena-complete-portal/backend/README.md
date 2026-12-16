# 7CodeArena Backend (Node.js + Express.js + MongoDB)

Same REST API as the original `backend/server.js` (see `API_REFERENCE.md`): identical routes,
request bodies, response shapes and sync behaviour. Only the storage changed: `db.json` -> MongoDB (Mongoose).
Port stays `5000`, so both frontends (proxy `/api`) work without any change.

## Run
```bash
npm install
# edit .env if your MongoDB is not on localhost
npm start          # or: npm run dev
```
On first start the empty collections are seeded automatically from `data/db.json`.
- `npm run seed`        seed only empty collections
- `npm run seed:reset`  wipe and reseed everything

## .env
```
PORT=5000
MONGODB_URI=mongodb://127.0.0.1:27017/7codearena
```

## Structure
```
server.js          Express app, middleware, route mounting
config/db.js       MongoDB connection
models/index.js    Mongoose models (flexible schemas, same fields as db.json)
routes/            only URL -> controller mapping (no logic)
controllers/       all request handling / business logic
scripts/seed.js    loads data/db.json into MongoDB
data/db.json       seed data (unchanged from original)
```

## Endpoints
GET /api/health · /api/jobs (GET, POST, GET/PUT/PATCH :id) · /api/candidates (GET, GET/PUT/PATCH :id) ·
/api/applications (GET, POST, PUT/PATCH :id) · /api/saved-jobs (GET, POST /toggle) ·
/api/assessments (GET, /questions, /submissions, POST /submit) · /api/interviews (GET, POST, PUT/PATCH :id) ·
/api/messages (GET, POST) · /api/notifications (GET, POST /:id/toggle) · /api/profile (GET, PUT/POST) ·
/api/company (GET, PUT) · /api/resumes (GET, POST) · /api/tickets (GET, POST) ·
/api/stats/jobseeker · /api/stats/recruiter
