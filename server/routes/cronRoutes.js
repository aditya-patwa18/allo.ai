const crypto = require('crypto');
const express = require('express');
const config = require('../config/env');
const opsScheduler = require('../schedulers/opsScheduler');

const router = express.Router();

function requireCronSecret(req, res, next) {
  if (!config.cronSecret) {
    return res.status(503).json({ error: 'Scheduled jobs are not configured.' });
  }

  const authorization = req.get('authorization') || '';
  const suppliedSecret = authorization.match(/^Bearer\\s+(.+)$/i)?.[1] || '';
  const expected = Buffer.from(config.cronSecret);
  const supplied = Buffer.from(suppliedSecret);

  if (expected.length !== supplied.length || !crypto.timingSafeEqual(expected, supplied)) {
    return res.status(401).json({ error: 'Unauthorized.' });
  }

  return next();
}

router.get('/maintenance', requireCronSecret, async (_req, res, next) => {
  try {
    const summary = await opsScheduler.runAllNow('cron');
    res.json({ ok: true, summary });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
