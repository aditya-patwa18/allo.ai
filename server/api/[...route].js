const app = require('../app');
const { connectDB } = require('../config/db');
const calendarService = require('../services/calendar/calendarService');
const whatsappService = require('../services/whatsapp/whatsappService');

let integrationsPromise;

function getSafeErrorMessage(error) {
  return String(error.message || 'Unknown error')
    .replace(/mongodb(?:\+srv)?:\/\/[^\s@]+@[^\s)]+/gi, 'mongodb+srv://[redacted]')
    .replace(/\b(password|passwd|pwd)\s*[=:]\s*[^\s&]+/gi, '$1=[redacted]')
    .slice(0, 500);
}

function initializeIntegrations() {
  if (!integrationsPromise) {
    integrationsPromise = Promise.all([
      calendarService.initMcp(),
      whatsappService.initMcp(),
    ]).catch((error) => {
      integrationsPromise = null;
      throw error;
    });
  }
  return integrationsPromise;
}

module.exports = async function handler(req, res) {
  try {
    await connectDB();
    await initializeIntegrations();
    return app(req, res);
  } catch (error) {
    console.error(
      '[Vercel API initialization error]',
      error.name || 'Error',
      error.code || '',
      getSafeErrorMessage(error)
    );
    res.statusCode = 503;
    res.setHeader('content-type', 'application/json; charset=utf-8');
    res.end(JSON.stringify({ error: 'The API is temporarily unavailable.' }));
    return;
  }
};
