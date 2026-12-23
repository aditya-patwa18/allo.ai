const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const app = require('../app');
const config = require('../config/env');
const db = require('../config/db');
const User = require('../models/User');
const opsScheduler = require('../schedulers/opsScheduler');
const { seedDatabase, seedIfEmpty } = require('../scripts/seed');

async function startApp() {
  const server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  return {
    server,
    baseUrl: `http://127.0.0.1:${server.address().port}`,
  };
}

describe('production deployment safety', () => {
  it('does not seed public demo users on an empty production database', async () => {
    const previousNodeEnv = config.nodeEnv;
    const previousCountDocuments = User.countDocuments;
    config.nodeEnv = 'production';
    User.countDocuments = async () => {
      throw new Error('Production seeding must return before accessing the database.');
    };

    try {
      await assert.doesNotReject(seedIfEmpty());
    } finally {
      config.nodeEnv = previousNodeEnv;
      User.countDocuments = previousCountDocuments;
    }
  });

  it('blocks manual demo seeding in production before any destructive operation', async () => {
    const previousNodeEnv = config.nodeEnv;
    config.nodeEnv = 'production';

    try {
      await assert.rejects(seedDatabase({ forceReset: true }), /disabled in production/);
    } finally {
      config.nodeEnv = previousNodeEnv;
    }
  });

  it('uses the Atlas authentication database for SRV URIs unless explicitly set', () => {
    assert.deepEqual(db.getConnectionOptions('mongodb+srv://user:pass@cluster.example.net/allo_ai_ops'), {
      authSource: 'admin',
    });
    assert.deepEqual(
      db.getConnectionOptions('mongodb+srv://user:pass@cluster.example.net/allo_ai_ops?authSource=custom'),
      {}
    );
    assert.deepEqual(db.getConnectionOptions('mongodb://127.0.0.1:27017/allo_ai_ops'), {});
  });

  it('does not disclose demo accounts in production', async () => {
    const previousNodeEnv = config.nodeEnv;
    const previousFind = User.find;
    const { server, baseUrl } = await startApp();
    config.nodeEnv = 'production';
    User.find = () => {
      throw new Error('Production demo endpoint must not query demo accounts.');
    };

    try {
      const response = await fetch(`${baseUrl}/api/auth/demo-users`);
      assert.equal(response.status, 200);
      assert.deepEqual(await response.json(), { users: [] });
    } finally {
      config.nodeEnv = previousNodeEnv;
      User.find = previousFind;
      await new Promise((resolve) => server.close(resolve));
    }
  });

  it('rejects dummy demo users in production even if they exist in the database', async () => {
    const previousNodeEnv = config.nodeEnv;
    const previousFindOne = User.findOne;
    const { server, baseUrl } = await startApp();
    config.nodeEnv = 'production';
    User.findOne = () => ({
      select() {
        return this;
      },
      async populate() {
        return { activeStatus: true, isDummy: true };
      },
    });

    try {
      const response = await fetch(`${baseUrl}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'demo@example.com', password: 'not-a-real-password' }),
      });
      assert.equal(response.status, 401);
    } finally {
      config.nodeEnv = previousNodeEnv;
      User.findOne = previousFindOne;
      await new Promise((resolve) => server.close(resolve));
    }
  });

  it('protects the scheduled maintenance endpoint with the configured secret', async () => {
    const previousCronSecret = config.cronSecret;
    const previousRunAllNow = opsScheduler.runAllNow;
    const { server, baseUrl } = await startApp();
    config.cronSecret = 'test-cron-secret';
    opsScheduler.runAllNow = async (trigger) => ({ trigger });

    try {
      const unauthorized = await fetch(`${baseUrl}/api/cron/maintenance`);
      assert.equal(unauthorized.status, 401);

      const authorized = await fetch(`${baseUrl}/api/cron/maintenance`, {
        headers: { Authorization: 'Bearer test-cron-secret' },
      });
      assert.equal(authorized.status, 200);
      assert.deepEqual(await authorized.json(), {
        ok: true,
        summary: { trigger: 'cron' },
      });
    } finally {
      config.cronSecret = previousCronSecret;
      opsScheduler.runAllNow = previousRunAllNow;
      await new Promise((resolve) => server.close(resolve));
    }
  });

  it('serves API routes through the serverless handler after connecting to the database', async () => {
    const previousConnectDB = db.connectDB;
    db.connectDB = async () => {};
    const handlerPath = require.resolve('../api/[...route].js');
    delete require.cache[handlerPath];
    const handler = require(handlerPath);
    const server = require('node:http').createServer(handler);
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));

    try {
      const response = await fetch(`http://127.0.0.1:${server.address().port}/api/health`);
      assert.equal(response.status, 200);
      assert.equal((await response.json()).ok, true);
    } finally {
      db.connectDB = previousConnectDB;
      delete require.cache[handlerPath];
      await new Promise((resolve) => server.close(resolve));
    }
  });

  it('redacts database credentials from serverless initialization logs', async () => {
    const previousConnectDB = db.connectDB;
    const previousConsoleError = console.error;
    const logs = [];
    db.connectDB = async () => {
      throw new Error('Failed to connect to mongodb+srv://dbuser:private-value@cluster.example.net');
    };
    console.error = (...args) => logs.push(args.join(' '));
    const handlerPath = require.resolve('../api/[...route].js');
    delete require.cache[handlerPath];
    const handler = require(handlerPath);
    const server = require('node:http').createServer(handler);
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));

    try {
      const response = await fetch(`http://127.0.0.1:${server.address().port}/api/health`);
      assert.equal(response.status, 503);
      assert.match(logs.join('\n'), /mongodb\+srv:\/\/\[redacted\]/);
      assert.doesNotMatch(logs.join('\n'), /private-value/);
    } finally {
      db.connectDB = previousConnectDB;
      console.error = previousConsoleError;
      delete require.cache[handlerPath];
      await new Promise((resolve) => server.close(resolve));
    }
  });

  it('routes Netlify API function requests through Express', async () => {
    const previousConnectDB = db.connectDB;
    db.connectDB = async () => {};
    const { handler } = require('../netlify/functions/api');

    try {
      const response = await handler(
        {
          path: '/.netlify/functions/api/api/health',
          httpMethod: 'GET',
          headers: { host: 'allo-ai.netlify.app' },
          queryStringParameters: null,
          multiValueQueryStringParameters: null,
          body: null,
          isBase64Encoded: false,
          requestContext: {
            httpMethod: 'GET',
            path: '/.netlify/functions/api/api/health',
            identity: { sourceIp: '127.0.0.1' },
          },
        },
        {}
      );

      assert.equal(response.statusCode, 200);
      assert.equal(JSON.parse(response.body).ok, true);
    } finally {
      db.connectDB = previousConnectDB;
    }
  });
});
