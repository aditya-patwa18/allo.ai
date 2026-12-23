const config = require('./config/env');
const { connectDB } = require('./config/db');
const app = require('./app');
const opsScheduler = require('./schedulers/opsScheduler');
const calendarService = require('./services/calendar/calendarService');
const whatsappService = require('./services/whatsapp/whatsappService');
const { seedIfEmpty } = require('./scripts/seed');

async function startServer() {
  try {
    await connectDB();
    console.log('[MongoDB] Connected.');

    await seedIfEmpty();

    // Initialize MCP clients if enabled in env
    await calendarService.initMcp().catch((e) => console.warn('[CalendarMCP]', e.message));
    await whatsappService.initMcp().catch((e) => console.warn('[WhatsAppMCP]', e.message));

    opsScheduler.start();

    app.listen(config.port, () => {
      console.log(`[Allo AI Server] Listening on port ${config.port}`);
    });
  } catch (err) {
    console.error('[Startup Error]', err);
    process.exit(1);
  }
}

startServer();
