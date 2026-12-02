const AuditEvent = require('../models/AuditEvent');

async function recordAuditEvent(recordId, eventType, actorId, metadata = {}) {
    return AuditEvent.create({
        recordId,
        eventType,
        actorId,
        metadata
    });
}

module.exports = { recordAuditEvent };
