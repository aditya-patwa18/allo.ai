const { connectDB, disconnectDB } = require('../../config/db');
const opsScheduler = require('../../schedulers/opsScheduler');

function getSafeErrorMessage(error) {
  return String(error.message || 'Unknown error')
    .replace(/mongodb(?:\+srv)?:\/\/[^\s@]+@[^\s)]+/gi, 'mongodb+srv://[redacted]')
    .replace(/\b(password|passwd|pwd)\s*[=:]\s*[^\s&]+/gi, '$1=[redacted]')
    .slice(0, 500);
}

module.exports.handler = async () => {
  let connected = false;
  try {
    await connectDB();
    connected = true;
    const summary = await opsScheduler.runAllNow('cron');
    console.log('[Netlify scheduled maintenance completed]', JSON.stringify(summary));
  } catch (error) {
    const message = getSafeErrorMessage(error);
    console.error(
      '[Netlify scheduled maintenance failed]',
      error.name || 'Error',
      error.code || '',
      message
    );
    throw new Error(message);
  } finally {
    if (connected) await disconnectDB();
  }
};
