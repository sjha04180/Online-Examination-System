const mongoose = require('mongoose');
const AuditLog = require('../models/AuditLog');

/**
 * Persists an audit trail entry without interrupting caller transactions on logging errors.
 */
async function recordAuditLog({
  actor = null,
  action,
  targetType = '',
  targetId = '',
  summary,
  metadata = {},
  req = null,
}) {
  try {
    if (mongoose.connection.readyState !== 1) return null;
    if (!action || !summary) return null;

    const actorId = actor?._id || actor?.id || null;
    const ipAddress = req
      ? String(req.headers['x-forwarded-for'] || req.ip || '').split(',')[0].trim()
      : '';

    return await AuditLog.create({
      actor: actorId,
      actorEmail: actor?.email || '',
      actorRole: actor?.role || (actorId ? 'candidate' : 'system'),
      action: String(action).slice(0, 80),
      targetType: String(targetType).slice(0, 60),
      targetId: targetId ? String(targetId).slice(0, 80) : '',
      summary: String(summary).slice(0, 400),
      metadata,
      ipAddress: ipAddress.slice(0, 64),
    });
  } catch (err) {
    console.error('Audit log write skipped:', err?.message || 'Unknown error');
    return null;
  }
}

module.exports = {
  recordAuditLog,
};
