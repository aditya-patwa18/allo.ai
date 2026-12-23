const express = require('express');
const jwt = require('jsonwebtoken');
const config = require('../config/env');
const User = require('../models/User');
const { requireAuth } = require('../middleware/auth');
const { recordAudit } = require('../services/auditService');

const router = express.Router();

router.post('/login', async (req, res, next) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password are required' });
    }
    const user = await User.findOne({ email: email.toLowerCase().trim() })
      .select('+passwordHash')
      .populate('manager', 'employeeId name email');

    if (!user || !user.activeStatus || (config.nodeEnv === 'production' && user.isDummy)) {
      return res.status(401).json({ error: 'Invalid credentials or inactive account' });
    }
    const valid = await user.comparePassword(password);
    if (!valid) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    const token = jwt.sign({ sub: user._id, role: user.role }, config.jwtSecret, {
      expiresIn: config.jwtExpiresIn,
    });

    await recordAudit({
      user,
      action: 'USER_LOGIN',
      entityType: 'User',
      entityId: user.employeeId,
    });

    const userObj = user.toObject();
    delete userObj.passwordHash;
    res.json({ token, user: userObj });
  } catch (err) {
    next(err);
  }
});

router.get('/me', requireAuth, async (req, res) => {
  res.json({ user: req.user });
});

router.get('/demo-users', async (_req, res, next) => {
  if (config.nodeEnv === 'production') {
    return res.json({ users: [] });
  }

  try {
    const users = await User.find({ isDummy: true, activeStatus: true })
      .select('employeeId name email role designation')
      .sort({ role: 1, employeeId: 1 })
      .lean();
    res.json({ users });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
