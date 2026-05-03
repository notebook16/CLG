# CLG Setup

## Prerequisites
- Node.js 20+
- npm
- Neon PostgreSQL database

## Backend
1. `cd backend`
2. `cp .env.example .env`
3. Fill `DATABASE_URL`, `GEMINI_API_KEY`, optional `EMAIL_MODE_DEFAULT`, `APP_NAME`, and `SMTP_*` (required only for **Send Instantly** / `delivery: smtp` from the API)
4. `npm install`
5. `sudo env "PATH=$PATH" npx playwright install-deps`
6. `npx playwright install`
7. `npx prisma migrate dev --name init`
8. `npm run dev`

## Frontend
1. `cd frontend`
2. `cp .env.example .env`
3. Set `VITE_EMAIL_MODE_DEFAULT` (`GMAIL_STYLE` or `SERVER_SEND`) and optional `VITE_APP_NAME` (defaults match backend `APP_NAME`).
4. `npm install`
5. `npm run dev`

## API Endpoints
- `POST /api/job-details-by-link`
- `POST /api/cover-letter/generate`
- `POST /api/email/send` (`delivery: manual` = Gmail/manual confirmation log; `delivery: smtp` = instant send via SMTP)
- `GET /api/history`
- `GET /api/profile`
- `PATCH /api/profile`
