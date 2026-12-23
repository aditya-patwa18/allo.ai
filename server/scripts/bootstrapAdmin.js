const { connectDB, disconnectDB } = require('../config/db');
const User = require('../models/User');

async function createBootstrapAdmin() {
  const email = (process.env.BOOTSTRAP_ADMIN_EMAIL || '').trim().toLowerCase();
  const name = (process.env.BOOTSTRAP_ADMIN_NAME || '').trim();
  const employeeId = (process.env.BOOTSTRAP_ADMIN_EMPLOYEE_ID || '').trim();
  const password = process.env.BOOTSTRAP_ADMIN_PASSWORD || '';

  if (!email || !name || !employeeId || password.length < 12) {
    throw new Error(
      'Set BOOTSTRAP_ADMIN_EMAIL, BOOTSTRAP_ADMIN_NAME, BOOTSTRAP_ADMIN_EMPLOYEE_ID, and a BOOTSTRAP_ADMIN_PASSWORD of at least 12 characters.'
    );
  }

  await connectDB();
  try {
    const userCount = await User.countDocuments();
    if (userCount > 0) {
      throw new Error('Bootstrap is only allowed when the database has no users.');
    }

    await User.create({
      employeeId,
      name,
      email,
      passwordHash: await User.hashPassword(password),
      role: 'admin',
      designation: 'Operations Administrator',
      isDummy: false,
    });

    console.log('Initial admin account created.');
  } finally {
    await disconnectDB();
  }
}

if (require.main === module) {
  createBootstrapAdmin().catch((error) => {
    console.error('[Admin Bootstrap Error]', error.message);
    process.exitCode = 1;
  });
}

module.exports = { createBootstrapAdmin };
