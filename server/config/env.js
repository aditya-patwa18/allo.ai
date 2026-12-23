const path = require('path');
const dotenv = require('dotenv');
const { URL } = require('url');

dotenv.config({ path: path.resolve(__dirname, '../../.env') });
dotenv.config({ path: path.resolve(__dirname, '../.env') });

const nodeEnv = process.env.NODE_ENV || 'development';
const mongoUri = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/allo_ai_ops';
const jwtSecret = process.env.JWT_SECRET || 'allo-ai-dev-secret-change-in-prod';
const clientUrl = process.env.CLIENT_URL || 'http://localhost:5173';

if (nodeEnv === 'production') {
  const invalidSettings = [];
  if (!process.env.MONGODB_URI) invalidSettings.push('MONGODB_URI');
  if (
    !process.env.JWT_SECRET ||
    process.env.JWT_SECRET.length < 32 ||
    jwtSecret === 'allo-ai-dev-secret-change-in-prod'
  ) {
    invalidSettings.push('JWT_SECRET (at least 32 characters)');
  }

  let clientOrigin;
  try {
    clientOrigin = new URL(clientUrl);
  } catch {
    invalidSettings.push('CLIENT_URL (valid HTTPS origin)');
  }
  if (clientOrigin && clientOrigin.protocol !== 'https:') {
    invalidSettings.push('CLIENT_URL (valid HTTPS origin)');
  }

  if (invalidSettings.length) {
    throw new Error(`Invalid production environment settings: ${invalidSettings.join(', ')}`);
  }
}

const config = {
  port: parseInt(process.env.PORT || '5000', 10),
  nodeEnv,
  timezone: process.env.APP_TIMEZONE || 'Asia/Kolkata',
  clientUrl,
  mongoUri,
  jwtSecret,
  cronSecret: process.env.CRON_SECRET || '',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  enableSimulationMode:
    nodeEnv === 'production' ? false : process.env.ENABLE_SIMULATION_MODE !== 'false',
  ai: {
    provider: process.env.AI_PROVIDER || 'gemini',
    model: process.env.AI_MODEL || 'gemini-2.5-flash',
    geminiApiKey: process.env.GEMINI_API_KEY || '',
    openaiApiKey: process.env.OPENAI_API_KEY || '',
    openaiBaseUrl: process.env.OPENAI_BASE_URL || 'https://api.openai.com/v1',
  },
  google: {
    serviceAccountEmail: process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL || '',
    serviceAccountPrivateKey: (process.env.GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY || '').replace(/\\n/g, '\n'),
    spreadsheetId: process.env.GOOGLE_SHEETS_SPREADSHEET_ID || '',
    calendarId: process.env.GOOGLE_CALENDAR_ID || 'primary',
  },
  email: {
    provider: process.env.EMAIL_PROVIDER || 'smtp',
    host: process.env.SMTP_HOST || 'smtp.gmail.com',
    port: parseInt(process.env.SMTP_PORT || '587', 10),
    user: process.env.SMTP_USER || '',
    pass: process.env.SMTP_PASS || '',
    from: process.env.EMAIL_FROM || 'Allo AI Operations <ops@allo-innoware.example>',
  },
  mcp: {
    calendar: {
      enabled: process.env.GOOGLE_CALENDAR_MCP_ENABLED === 'true',
      command: process.env.GOOGLE_CALENDAR_MCP_COMMAND || '',
      args: (process.env.GOOGLE_CALENDAR_MCP_ARGS || '').split(' ').filter(Boolean),
      url: process.env.GOOGLE_CALENDAR_MCP_URL || '',
    },
    whatsapp: {
      enabled: process.env.WHATSAPP_MCP_ENABLED === 'true',
      command: process.env.WHATSAPP_MCP_COMMAND || '',
      args: (process.env.WHATSAPP_MCP_ARGS || '').split(' ').filter(Boolean),
      url: process.env.WHATSAPP_MCP_URL || '',
      operationsGroupId: process.env.WHATSAPP_OPERATIONS_GROUP_ID || '',
    },
  },
};

module.exports = config;
