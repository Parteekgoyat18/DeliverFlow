"use client";

import { Modal } from "@/components/ui/Modal";
import { Badge } from "@/components/ui/Badge";
import {
  AUDIT_ACTION_LABELS,
  AUDIT_ENTITY_TYPE_LABELS,
  getAuditActionBadgeVariant,
} from "@/lib/auditLog";
import { ROLE_LABELS } from "@/lib/superAdmin";
import { formatDateTime } from "@/lib/format";

function StateBlock({ label, state }) {
  if (!state) return null;
  return (
    <div>
      <p className="text-xs font-medium uppercase tracking-wide text-muted">
        {label}
      </p>
      <pre className="mt-1 overflow-x-auto rounded-md bg-accent p-3 text-xs text-foreground">
        {JSON.stringify(state, null, 2)}
      </pre>
    </div>
  );
}

function Field({ label, value }) {
  return (
    <div>
      <p className="text-xs font-medium uppercase tracking-wide text-muted">
        {label}
      </p>
      <p className="mt-0.5 text-sm text-foreground">{value ?? "—"}</p>
    </div>
  );
}

// Read-only — audit records are immutable, so this modal has no form state
// and needs no fresh-mount-per-open reset (unlike this codebase's editable
// modals, e.g. CustomerFormModal).
export function AuditLogDetailModal({ entry, onClose, showBusiness = false }) {
  return (
    <Modal isOpen={Boolean(entry)} onClose={onClose} title="Audit log entry" size="lg">
      {entry && (
        <div className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant={getAuditActionBadgeVariant(entry.action)}>
              {AUDIT_ACTION_LABELS[entry.action] ?? entry.action}
            </Badge>
            <span className="text-sm text-muted">
              {formatDateTime(entry.createdAt)}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <Field label="Actor" value={entry.actorName} />
            <Field
              label="Actor role"
              value={ROLE_LABELS[entry.actorRole] ?? entry.actorRole}
            />
            <Field
              label="Entity type"
              value={AUDIT_ENTITY_TYPE_LABELS[entry.entityType] ?? entry.entityType}
            />
            <Field label="Entity" value={entry.entityLabel} />
            {showBusiness && <Field label="Business" value={entry.business?.name} />}
            <Field label="IP address" value={entry.ipAddress} />
            <Field label="User agent" value={entry.userAgent} />
          </div>

          <StateBlock label="Previous state" state={entry.previousState} />
          <StateBlock label="New state" state={entry.newState} />
          <StateBlock label="Metadata" state={entry.metadata} />
        </div>
      )}
    </Modal>
  );
}
