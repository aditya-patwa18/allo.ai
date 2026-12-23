# Setup Guide — Allo AI Operations Manager

## 1. Prerequisites
- Node.js v20+ (tested on v22.18.0)
- MongoDB running locally on port `27017` (or MongoDB Atlas URI)

## 2. Environment Variables (`.env`)
Copy `.env.example` to `.env` in the repository root and configure:

### AI Agent (Gemini)
- `AI_PROVIDER=gemini`
- `AI_MODEL=gemini-2.5-flash`
- `GEMINI_API_KEY=<your-gemini-api-key>`
> Note: Without `GEMINI_API_KEY`, the AI Operations Agent runs in `live-tool-router` mode, still executing real MongoDB and integration tools without fabricating data.

### Google Sheets API (Operational Record)
1. Create a Google Cloud Project and enable the **Google Sheets API**.
2. Create a Service Account and generate a JSON key.
3. Share your target Google Spreadsheet with the Service Account email (Editor access).
4. Set in `.env`:
   - `GOOGLE_SERVICE_ACCOUNT_EMAIL=...`
   - `GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY="-----BEGIN PRIVATE KEY-----\n...\n-----END PRIVATE KEY-----\n"`
   - `GOOGLE_SHEETS_SPREADSHEET_ID=<spreadsheet-id>`
5. On sync, Allo AI automatically creates and maintains all 6 tabs: `Task_Master`, `Task_Cycles`, `Employees`, `Alert_Log`, `Escalation_Log`, and `Audit_Log`.

### Email Notifications (Gmail / SMTP)
1. Enable 2FA on your Google Account and generate an **App Password**.
2. Set in `.env`:
   - `SMTP_HOST=smtp.gmail.com`
   - `SMTP_PORT=587`
   - `SMTP_USER=<your-gmail>`
   - `SMTP_PASS=<your-16-char-app-password>`
   - `EMAIL_FROM="Allo AI Operations <your-gmail>"`
