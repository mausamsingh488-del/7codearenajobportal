import { Badge, Btn, Modal } from '../UI.jsx'

export function statusTone(status = '') {
  const value = String(status).toLowerCase()
  if (['active', 'approved', 'verified', 'resolved', 'selected', 'hired', 'shortlisted'].includes(value)) return 'ok'
  if (['pending', 'paused', 'expiring soon', 'under review', 'screening', 'assessment'].includes(value)) return 'warn'
  if (['rejected', 'suspended', 'expired', 'closed', 'dismissed'].includes(value)) return 'bad'
  return 'info'
}

export function AdminPagination({ page = 1, totalPages = 1, total = 0, onPageChange }) {
  if (totalPages <= 1 && total <= 10) return null
  return (
    <div className="row between" style={{ marginTop: 14, paddingTop: 10, borderTop: '1px solid #EAEEF2' }}>
      <span className="muted" style={{ fontSize: 12 }}>
        Page <strong>{page}</strong> of <strong>{totalPages}</strong> · {total} total records
      </span>
      <div className="row" style={{ gap: 6 }}>
        <Btn v="sm" disabled={page <= 1} onClick={() => onPageChange(page - 1)}>
          Previous
        </Btn>
        <Btn v="sm" disabled={page >= totalPages} onClick={() => onPageChange(page + 1)}>
          Next
        </Btn>
      </div>
    </div>
  )
}

export function ConfirmDialog({ dialog, onClose }) {
  if (!dialog) return null
  return (
    <Modal title={dialog.title || 'Confirm Action'} onClose={onClose}>
      <p style={{ margin: '6px 0 16px', color: '#344054', lineHeight: 1.5 }}>{dialog.message}</p>
      <div className="row end" style={{ gap: 8 }}>
        <Btn v="sm" onClick={onClose}>
          Cancel
        </Btn>
        <Btn
          v={dialog.tone === 'danger' ? 'sm danger' : 'sm primary'}
          onClick={async () => {
            await dialog.onConfirm?.()
            onClose()
          }}
        >
          {dialog.confirmLabel || 'Confirm'}
        </Btn>
      </div>
    </Modal>
  )
}

export function RoleBadge({ role = 'user' }) {
  const tone = ['superadmin', 'super_admin'].includes(role)
    ? 'ok'
    : role === 'admin'
      ? 'info'
      : role === 'recruiter'
        ? 'warn'
        : 'n'
  return <Badge tone={tone}>{role}</Badge>
}

export function maskAadhaarClient(rawValue = '') {
  const str = String(rawValue || '').trim()
  if (!str) return ''
  const digits = str.replace(/\D/g, '')
  if (digits.length >= 4) return `XXXX-XXXX-${digits.slice(-4)}`
  return 'XXXX-XXXX-XXXX'
}
