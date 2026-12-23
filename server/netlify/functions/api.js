const serverless = require('serverless-http');
const app = require('../../app');
const { connectDB } = require('../../config/db');
const calendarService = require('../../services/calendar/calendarService');
const whatsappService = require('../../services/whatsapp/whatsappService');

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

const handleRequest = serverless(app, {
  basePath: '/.netlify/functions/api',
});

module.exports.handler = async (event, context) => {
  context.callbackWaitsForEmptyEventLoop = false;

  try {
    await connectDB();
    await initializeIntegrations();
    return await handleRequest(event, context);
  } catch (error) {
    console.error(
      '[Netlify API initialization error]',
      error.name || 'Error',
      error.code || '',
      getSafeErrorMessage(error)
    );
    return {
      statusCode: 503,
      headers: { 'content-type': 'application/json; charset=utf-8' },
      body: JSON.stringify({ error: 'The API is temporarily unavailable.' }),
    };
  }
};
