# ALLO AI – Intelligent Operations Manager

Production-grade MERN operations management platform for Allo Innoware with an automated recurring-task engine, SLA-driven notification & escalation pipeline, Google Sheets operational sync, Google Calendar MCP & WhatsApp MCP adapters, and an integrated tool-calling AI Operations Agent.

## Tech Stack

- **Frontend:** React 19, Vite, Tailwind CSS v4, React Router, Axios, Recharts, Lucide React
- **Backend:** Node.js, Express.js, MongoDB, Mongoose, JWT Auth, Role-Based Access Control (RBAC), `node-cron`
- **AI Agent:** `@google/genai` (Gemini tool calling) + live deterministic tool-router fallback
- **Integrations:** `@modelcontextprotocol/sdk` (Google Calendar MCP & WhatsApp MCP), `googleapis` (Google Sheets v4 & Calendar API), `nodemailer` (Email/Gmail SMTP)

## Quick Start

1. **Configure Environment:**
   ```bash
   cp .env.example .env
   ```
   Ensure MongoDB is running on `mongodb://127.0.0.1:27017/allo_ai_ops` (or update `MONGODB_URI` in `.env`).

2. **Install & Seed Backend:**
   ```bash
   cd server
   npm install
   npm run seed
   npm run dev
   ```
   Backend runs on `http://localhost:5000`.

3. **Install & Run Frontend:**
   ```bash
   cd client
   npm install
   npm run dev
   ```
   Frontend runs on `http://localhost:5173`.

## Production Deployment (Vercel + MongoDB Atlas)

Vercel hosts the frontend and the API as separate projects. API requests run as serverless functions. On the Hobby plan, Vercel invokes scheduled task maintenance once per day at 09:00 India time, so overdue checks and automatic reminders can be delayed compared with the local server's two-minute scheduler. Never commit `.env` or share its contents.

1. In Vercel, deploy the `client` directory as the frontend and the `server` directory as a second project for the API. The frontend's `client/vercel.json` provides SPA rewrites; the API's `server/vercel.json` configures the maintenance schedule.
2. In MongoDB Atlas, create a dedicated production database and database user. Set `MONGODB_URI` in the API project's Vercel environment variables. Do not paste the connection string into source control or chat.
3. Set `CLIENT_URL` to the frontend's HTTPS origin, `JWT_SECRET` to a private random value of at least 32 characters, and `CRON_SECRET` to a separate private random value in the API project's Vercel environment variables.
4. Set `VITE_API_URL` in the frontend project's Vercel environment variables to the API's HTTPS origin followed by `/api`, then redeploy the frontend.
5. To create the first administrator in an empty production database, set `BOOTSTRAP_ADMIN_EMAIL`, `BOOTSTRAP_ADMIN_NAME`, `BOOTSTRAP_ADMIN_EMPLOYEE_ID`, and a unique `BOOTSTRAP_ADMIN_PASSWORD` (at least 12 characters) locally, then run `npm run bootstrap:admin` from `server`. Remove the temporary variables after the command succeeds. Bootstrap refuses to run if any users already exist.
6. Add only the integration secrets the app needs in the API project's environment settings. Production disables demo seeding and simulation mode; demo accounts are only shown in development.

## Local Development Demo Accounts (Password: `Password@123`)

These accounts are for local development only. Production builds hide the demo account panel, disable demo seeding, and reject dummy users.

| Role | Name | Email |
|---|---|---|
| Admin | Aarav Mehta (Admin) | `admin@allo-ops.example` |
| Manager | Priya Nair (Manager) | `manager@allo-ops.example` |
| Leadership | Vikram Rao (Leadership) | `leadership@allo-ops.example` |
| Employee | Employee A | `employee.a@allo-ops.example` |
| Employee | Employee B | `employee.b@allo-ops.example` |
| Employee | Employee C | `employee.c@allo-ops.example` |
| Employee | Employee D | `employee.d@allo-ops.example` |

## Automated Assignment Tests

```bash
cd server
npm test
```

## Documentation

- [Setup & Google/Email Guide](docs/setup-guide.md)
- [MCP Configuration Guide (Google Calendar & WhatsApp)](docs/mcp-configuration.md)
- [8-Test Assignment Demonstration Guide](docs/testing-guide.md)
# allo.ai
