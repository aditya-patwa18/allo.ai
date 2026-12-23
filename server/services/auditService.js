const AuditLog = require('../models/AuditLog');
const { generateId } = require('../utils/idGenerator');

async function recordAudit({
  user = null,
  action,
  entityType,
  entityId,
  previousValue = null,
  newValue = null,
  metadata = {},
}) {
  const entry = await AuditLog.create({
    eventId: generateId('EVT'),
    user: user?._id || null,
    userId: user?.employeeId || 'SYSTEM',
    userName: user?.name || 'System Automation',
    action,
    entityType,
    entityId,
    timestamp: new Date(),
    previousValue,
    newValue,
    metadata,
  });
  return entry;
}

module.exports = { recordAudit };
