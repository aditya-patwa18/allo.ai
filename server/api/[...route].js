const app = require('../app');
const { connectDB } = require('../config/db');
const calendarService = require('../services/calendar/calendarService');
const whatsappService = require('../services/whatsapp/whatsappService');

let integrationsPromise;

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
    console.error('[Vercel API initialization error]', error.name || 'Error', error.code || '');
    return res.status(503).json({ error: 'The API is temporarily unavailable.' });
  }
};
