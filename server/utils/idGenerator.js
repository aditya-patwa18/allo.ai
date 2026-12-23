const { v4: uuidv4 } = require('uuid');

function generateId(prefix) {
  const short = uuidv4().split('-')[0].toUpperCase();
  return `${prefix}-${short}`;
}

function generateCycleId(taskId, cycleNumber) {
  const padded = String(cycleNumber).padStart(4, '0');
  return `CYC-${taskId}-${padded}`;
}

module.exports = {
  generateId,
  generateCycleId,
};
