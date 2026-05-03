# CLG (coverletter generater)

CLG is a mobile-first web app that extracts job details from a link, generates a personalized cover letter, and sends it via **Gmail compose** (same tab) or optional **instant SMTP** from the server.

## Stack
- Frontend: React + TypeScript + Tailwind CSS
- Backend: Express + TypeScript
- DB/ORM: Neon PostgreSQL + Prisma
- AI: Gemini API
- Email: Gmail compose URL (default) or SMTP instant send (`delivery: smtp`)

## Project Layout
- `frontend`: UI and client-side logic
- `backend`: API, Prisma schema, and integrations
- `docs`: setup notes and API reference

## Quick Start
1. Install Node.js 20+ and npm locally.
2. In `frontend` and `backend`, run `npm install`.
3. Copy `backend/.env.example` to `backend/.env` and fill secrets.
4. Install Playwright system/browser dependencies:
   - `cd backend`
   - `sudo env "PATH=$PATH" npx playwright install-deps`
   - `npx playwright install`
5. Run Prisma migrations:
   - `cd backend`
   - `npx prisma migrate dev --name init`
6. Start apps:
   - Backend: `npm run dev`
   - Frontend: `npm run dev`
