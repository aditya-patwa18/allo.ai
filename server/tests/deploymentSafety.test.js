const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const app = require('../app');
const config = require('../config/env');
const User = require('../models/User');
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
});
