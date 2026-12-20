import { useState, useEffect, useCallback } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { motion, AnimatePresence } from 'framer-motion';
import { useAuth } from '../../hooks/useAuth';
import { useToast } from '../../components/ui/Toast';
import { GAvatar } from '../../components/ui/GAvatar';
import { certificatesApi } from '../../api/certificates';
import { API_BASE_URL, apiClient } from '../../api/client';
import type { CertUser, LeaderOption, CertReview } from '../../api/certificates';
import QRCode from 'qrcode';
import { UISound } from '../../lib/animatedUi';
import {
  Award, Copy, Check, ChevronDown, ChevronUp, Search, Star,
  Calendar, User, X, Shield, QrCode, ExternalLink, Hash, Trash2, Send,
  Terminal, Code2, RefreshCw, Edit3, Globe, Sparkles
} from 'lucide-react';
import './OmCertificates.css';

// ─── Helpers ────────────────────────────────────────────────────────────────────

function getVerifyUrl(regId: string): string {
  return `https://www.gfixdigital.com/verify?id=${regId}`;
}

function getApiEndpointUrl(regId: string): string {
  const base = API_BASE_URL;
  return `${base.replace(/\/$/, '')}/api/public/verify/${regId}`;
}

function formatDate(dateStr: string | null): string {
  if (!dateStr) return '—';
  return new Date(dateStr).toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

// ─── Star Rating Component ──────────────────────────────────────────────────────

function StarRating({
  value,
  onChange,
  readonly = false,
  size = 18,
}: {
  value: number;
  onChange?: (v: number) => void;
  readonly?: boolean;
  size?: number;
}) {
  const [hover, setHover] = useState(0);
  return (
    <div className="cert-star-rating" role="radiogroup" aria-label="Rating">
      {[1, 2, 3, 4, 5].map((star) => (
        <button
          key={star}
          type="button"
          className={`cert-star-rating__star ${
            star <= (hover || value) ? 'cert-star-rating__star--filled' : ''
          } ${readonly ? 'cert-star-rating__star--readonly' : ''}`}
          onClick={() => !readonly && onChange?.(star)}
          onMouseEnter={() => !readonly && setHover(star)}
          onMouseLeave={() => !readonly && setHover(0)}
          disabled={readonly}
          aria-label={`${star} star`}
        >
          <Star size={size} />
        </button>
      ))}
    </div>
  );
}

// ─── QR Code Popover ────────────────────────────────────────────────────────────

function QRCodePreview({ regId }: { regId: string }) {
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [show, setShow] = useState(false);

  useEffect(() => {
    if (show && !qrDataUrl) {
      QRCode.toDataURL(getVerifyUrl(regId), {
        width: 200,
        margin: 2,
        color: { dark: '#212529', light: '#ffffff' },
      }).then(setQrDataUrl);
    }
  }, [show, regId, qrDataUrl]);

  return (
    <div className="cert-qr-wrap">
      <button
        className="cert-action-btn cert-action-btn--icon"
        onClick={() => setShow(!show)}
        title="Show QR Code"
      >
        <QrCode size={15} />
      </button>
      <AnimatePresence>
        {show && (
          <motion.div
            className="cert-qr-popover"
            initial={{ opacity: 0, scale: 0.9, y: -4 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.9, y: -4 }}
            transition={{ duration: 0.18 }}
          >
            <div className="cert-qr-popover__header">
              <span>QR Code</span>
              <button onClick={() => setShow(false)} className="cert-qr-popover__close">
                <X size={14} />
              </button>
            </div>
            {qrDataUrl ? (
              <img src={qrDataUrl} alt={`QR for ${regId}`} className="cert-qr-popover__img" />
            ) : (
              <div className="cert-qr-popover__loading">Generating…</div>
            )}
            <p className="cert-qr-popover__id">{regId}</p>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

// ─── Copy URL Button ────────────────────────────────────────────────────────────

function CopyUrlButton({ regId }: { regId: string }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = () => {
    navigator.clipboard.writeText(getVerifyUrl(regId));
    UISound.copy();
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <button
      className="cert-action-btn cert-action-btn--icon"
      onClick={handleCopy}
      title={copied ? 'Copied!' : 'Copy verify URL'}
    >
      {copied ? <Check size={15} /> : <Copy size={15} />}
    </button>
  );
}

// ─── Edit / Overwrite Details Modal ─────────────────────────────────────────────

function CertEditModal({
  user,
  leaders,
  registeredCount,
  onClose,
  onSave,
}: {
  user: CertUser;
  leaders: LeaderOption[];
  registeredCount: number;
  onClose: () => void;
  onSave: (data: {
    userId: string;
    regId?: string | null;
    batchStart?: string | null;
    batchEnd?: string | null;
    leaderId?: string | null;
  }) => void;
}) {
  const [regId, setRegId] = useState(user.regId ?? '');
  const [batchStart, setBatchStart] = useState(user.batchStart?.split('T')[0] ?? '');
  const [batchEnd, setBatchEnd] = useState(user.batchEnd?.split('T')[0] ?? '');
  const [leaderId, setLeaderId] = useState(user.leaderId ?? '');

  const handleAutoGenerateRegId = () => {
    const year = new Date().getFullYear();
    const seq = String(registeredCount + 1).padStart(4, '0');
    setRegId(`GFX-${year}-${seq}`);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSave({
      userId: user.id,
      regId: regId.trim() || null,
      batchStart: batchStart || null,
      batchEnd: batchEnd || null,
      leaderId: leaderId || null,
    });
  };

  return (
    <div className="cert-modal-overlay" onClick={onClose}>
      <motion.div
        className="cert-modal"
        onClick={(e) => e.stopPropagation()}
        initial={{ opacity: 0, scale: 0.95, y: 10 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95, y: 10 }}
        transition={{ duration: 0.2 }}
      >
        <div className="cert-modal__header">
          <h3>Edit / Overwrite Certificate Info</h3>
          <button onClick={onClose} className="cert-modal__close">
            <X size={18} />
          </button>
        </div>

        <div className="cert-modal__user">
          <GAvatar src={user.avatarUrl} name={user.name} size="sm" />
          <div>
            <p className="cert-modal__user-name">{user.name}</p>
            <span className="cert-modal__user-role">{user.role} · {user.department?.name ?? 'No Dept'}</span>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="cert-modal__form">
          <div className="cert-modal__field">
            <label>Registration ID (Overwrite / Custom)</label>
            <div className="cert-reg-input-wrap">
              <div className="fw"><input
                type="text"
                className="input font-mono"
                placeholder="e.g. GFX-2026-0001"
                value={regId}
                onChange={(e) => setRegId(e.target.value)}
              /></div>
              <button
                type="button"
                className="btn btn--secondary btn--sm"
                onClick={handleAutoGenerateRegId}
                title="Auto-generate next sequential Reg ID"
              >
                <Sparkles size={13} /> Auto
              </button>
            </div>
            <span className="cert-field-hint">
              Customize or overwrite the unique certificate ID for this member.
            </span>
          </div>

          <div className="cert-modal__field">
            <label>Batch Start Date</label>
            <div className="fw" style={{ '--dl': '-2s' } as React.CSSProperties}><input
              type="date"
              className="input"
              value={batchStart}
              onChange={(e) => setBatchStart(e.target.value)}
            /></div>
          </div>

          <div className="cert-modal__field">
            <label>Batch End Date</label>
            <div className="fw" style={{ '--dl': '-4s' } as React.CSSProperties}><input
              type="date"
              className="input"
              value={batchEnd}
              onChange={(e) => setBatchEnd(e.target.value)}
            /></div>
          </div>

            <div className="cert-modal__field">
            <label>Assigned Team Leader</label>
            <div className="fw">
            <select
              className="input"
              value={leaderId}
              onChange={(e) => setLeaderId(e.target.value)}
            >
              <option value="">— None —</option>
              {leaders.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.name} ({l.role}{l.isOM ? ' / OM' : ''})
                </option>
              ))}
            </select>
            </div>
          </div>

          <div className="cert-modal__actions">
            <button type="button" className="btn btn--ghost" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="btn btn--primary">
              Save & Overwrite
            </button>
          </div>
        </form>
      </motion.div>
    </div>
  );
}

// ─── Review Form Modal ──────────────────────────────────────────────────────────

function ReviewModal({
  user,
  onClose,
  onSubmit,
  existingReviews,
  onDeleteReview,
}: {
  user: CertUser;
  onClose: () => void;
  onSubmit: (data: { userId: string; reviewText: string; rating: number }) => void;
  existingReviews: CertReview[];
  onDeleteReview: (reviewId: string) => void;
}) {
  const [reviewText, setReviewText] = useState('');
  const [rating, setRating] = useState(0);
  const { user: currentUser } = useAuth();

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewText.trim() || rating === 0) return;
    onSubmit({ userId: user.id, reviewText: reviewText.trim(), rating });
    setReviewText('');
    setRating(0);
  };

  return (
    <div className="cert-modal-overlay" onClick={onClose}>
      <motion.div
        className="cert-modal cert-modal--wide"
        onClick={(e) => e.stopPropagation()}
        initial={{ opacity: 0, scale: 0.95, y: 10 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95, y: 10 }}
        transition={{ duration: 0.2 }}
      >
        <div className="cert-modal__header">
          <h3>Certificate Reviews</h3>
          <button onClick={onClose} className="cert-modal__close">
            <X size={18} />
          </button>
        </div>

        <div className="cert-modal__user">
          <GAvatar src={user.avatarUrl} name={user.name} size="sm" />
          <div>
            <p className="cert-modal__user-name">{user.name}</p>
            <span className="cert-modal__user-role">{user.role} · {user.department?.name ?? 'No Dept'}</span>
          </div>
        </div>

        {/* Add Review Form */}
        <form onSubmit={handleSubmit} className="cert-review-form">
          <h4 className="cert-review-form__title">Add Review</h4>
          <div className="cert-modal__field">
            <label>Rating</label>
            <StarRating value={rating} onChange={setRating} size={22} />
          </div>
          <div className="cert-modal__field">
            <label>Review Text</label>
            <div className="fw">
              <textarea
                className="input cert-review-form__textarea"
                placeholder="Write your performance review about this team member…"
                value={reviewText}
                onChange={(e) => setReviewText(e.target.value)}
                rows={3}
              />
            </div>
          </div>
          <button
            type="submit"
            className="btn btn--primary"
            disabled={!reviewText.trim() || rating === 0}
          >
            <Send size={14} /> Submit Review
          </button>
        </form>

        {/* Existing Reviews */}
        {existingReviews.length > 0 && (
          <div className="cert-reviews-list">
            <h4 className="cert-reviews-list__title">
              Existing Reviews ({existingReviews.length})
            </h4>
            {existingReviews.map((review) => (
              <div key={review.id} className="cert-review-card">
                <div className="cert-review-card__header">
                  <div className="cert-review-card__author">
                    <GAvatar src={review.reviewer.avatarUrl} name={review.reviewer.name} size="xs" />
                    <span className="cert-review-card__name">{review.reviewer.name}</span>
                    <span className="cert-review-card__role">{review.reviewer.role}</span>
                  </div>
                  <div className="cert-review-card__meta">
                    <StarRating value={review.rating} readonly size={14} />
                    <span className="cert-review-card__date">{formatDate(review.createdAt)}</span>
                    {(review.reviewerId === currentUser?.id || currentUser?.role === 'CEO' || currentUser?.isOM) && (
                      <button
                        className="cert-action-btn cert-action-btn--icon cert-action-btn--danger"
                        onClick={() => onDeleteReview(review.id)}
                        title="Delete review"
                      >
                        <Trash2 size={13} />
                      </button>
                    )}
                  </div>
                </div>
                <p className="cert-review-card__text">{review.reviewText}</p>
              </div>
            ))}
          </div>
        )}
      </motion.div>
    </div>
  );
}

// ─── API Endpoint Management Drawer ─────────────────────────────────────────────

function ApiManagerDrawer({
  registeredUsers,
  onClose,
}: {
  registeredUsers: CertUser[];
  onClose: () => void;
}) {
  const [selectedIdentifier, setSelectedIdentifier] = useState(registeredUsers[0]?.regId ?? 'GFX-2026-0001');
  const [testMode, setTestMode] = useState<'single' | 'bulk'>('single');
  const [apiResponse, setApiResponse] = useState<string | null>(null);
  const [isFetching, setIsFetching] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [activeSnippetTab, setActiveSnippetTab] = useState<'curl' | 'js' | 'python'>('js');

  const base = API_BASE_URL;
  const masterVerifyUrl = `${base.replace(/\/$/, '')}/api/public/verify?id=${selectedIdentifier}`;
  const masterBulkUrl = `${base.replace(/\/$/, '')}/api/public/certificates`;
  const activeEndpointUrl = testMode === 'single' ? masterVerifyUrl : masterBulkUrl;

  const handleTestEndpoint = async () => {
    setIsFetching(true);
    try {
      if (testMode === 'single') {
        const { data } = await apiClient.get(`/api/public/verify?id=${encodeURIComponent(selectedIdentifier)}`);
        setApiResponse(JSON.stringify(data, null, 2));
      } else {
        const { data } = await apiClient.get('/api/public/certificates');
        setApiResponse(JSON.stringify(data, null, 2));
      }
    } catch (err: any) {
      const errData = err.response?.data ?? { error: err.message };
      setApiResponse(JSON.stringify(errData, null, 2));
    } finally {
      setIsFetching(false);
    }
  };

  const getSnippet = () => {
    if (testMode === 'bulk') {
      switch (activeSnippetTab) {
        case 'curl':
          return `curl -X GET "${masterBulkUrl}" \\\n  -H "Accept: application/json"`;
        case 'js':
          return `// Fetch all team certificates at once for gfixdigital.com\nconst res = await fetch('${masterBulkUrl}');\nconst data = await res.json();\nconsole.log(data.certificates);`;
        case 'python':
          return `import requests\n\nresponse = requests.get('${masterBulkUrl}')\ndata = response.json()\nprint(data['certificates'])`;
      }
    }

    switch (activeSnippetTab) {
      case 'curl':
        return `curl -X GET "${masterVerifyUrl}" \\\n  -H "Accept: application/json"`;
      case 'js':
        return `// Dynamic lookup by Email or Reg ID\nconst res = await fetch('${masterVerifyUrl}');\nconst data = await res.json();\nconsole.log(data.certificate);`;
      case 'python':
        return `import requests\n\nresponse = requests.get('${masterVerifyUrl}')\ndata = response.json()\nprint(data['certificate'])`;
    }
  };

  const handleCopySnippet = () => {
    navigator.clipboard.writeText(getSnippet());
    UISound.copy();
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 2000);
  };

  return (
    <motion.div
      className="cert-api-drawer"
      initial={{ opacity: 0, y: -10 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -10 }}
      transition={{ duration: 0.2 }}
    >
      <div className="cert-api-drawer__header">
        <div className="cert-api-drawer__title">
          <Terminal size={18} />
          <h3>Public Certificate API Endpoint Manager</h3>
        </div>
        <button onClick={onClose} className="cert-modal__close">
          <X size={16} />
        </button>
      </div>

      <div className="cert-api-drawer__grid">
        {/* Left Column: API Configuration & Status */}
        <div className="cert-api-drawer__col">
          <div className="cert-api-badge-row">
            <span className="cert-badge cert-badge--success">🟢 API Status: Active</span>
            <span className="cert-badge cert-badge--info">⚡ Rate Limit: 30 req / 15m</span>
            <span className="cert-badge cert-badge--purple">🌐 CORS: gfixdigital.com</span>
          </div>

          <div className="cert-modal__field margin-top-12">
            <label>Master API Mode</label>
            <div className="cert-snippet-tabs" style={{ justifyContent: 'flex-start' }}>
              <button
                type="button"
                className={`cert-snippet-tab ${testMode === 'single' ? 'cert-snippet-tab--active' : ''}`}
                onClick={() => setTestMode('single')}
              >
                Single Verification (Email or Reg ID)
              </button>
              <button
                type="button"
                className={`cert-snippet-tab ${testMode === 'bulk' ? 'cert-snippet-tab--active' : ''}`}
                onClick={() => setTestMode('bulk')}
              >
                All Team Certificates (Bulk API)
              </button>
            </div>
          </div>

          <div className="cert-modal__field margin-top-12">
            <label>Master Endpoint URL</label>
            <div className="cert-reg-input-wrap">
              <div className="fw" style={{ '--dl': '-6s' } as React.CSSProperties}><input
                type="text"
                readOnly
                className="input font-mono text-12"
                value={activeEndpointUrl}
              /></div>
              <button
                type="button"
                className="btn btn--secondary btn--sm"
                onClick={() => {
                  navigator.clipboard.writeText(activeEndpointUrl);
                  UISound.copy();
                }}
              >
                <Copy size={13} /> Copy URL
              </button>
            </div>
          </div>

          {/* Test Endpoint Controls */}
          {testMode === 'single' ? (
            <div className="cert-modal__field margin-top-12">
              <label>Select Team Member or Type Email / Reg ID</label>
              <div className="cert-reg-input-wrap">
                <div className="fw fw--fill">
                <select
                  className="input font-mono text-12"
                  value={selectedIdentifier}
                  onChange={(e) => setSelectedIdentifier(e.target.value)}
                >
                  {registeredUsers.length === 0 ? (
                    <option value="GFX-2026-0001">GFX-2026-0001 (Demo Sample)</option>
                  ) : (
                    registeredUsers.map((u) => (
                      <option key={u.id} value={u.regId || u.email}>
                        {u.name} ({u.regId ?? u.email})
                      </option>
                    ))
                  )}
                </select>
                </div>
                <button
                  type="button"
                  className="btn btn--primary btn--sm"
                  onClick={handleTestEndpoint}
                  disabled={isFetching}
                >
                  <RefreshCw size={13} className={isFetching ? 'cert-spin' : ''} />
                  {isFetching ? 'Fetching…' : 'Test API'}
                </button>
              </div>
            </div>
          ) : (
            <div className="cert-modal__field margin-top-12">
              <label>Bulk Team Certificates API</label>
              <button
                type="button"
                className="btn btn--primary btn--sm"
                onClick={handleTestEndpoint}
                disabled={isFetching}
                style={{ width: '100%', justifyContent: 'center' }}
              >
                <RefreshCw size={13} className={isFetching ? 'cert-spin' : ''} />
                {isFetching ? 'Fetching All Certificates…' : 'Execute Bulk API Request'}
              </button>
            </div>
          )}

          {/* Integration Code Snippets */}
          <div className="cert-modal__field margin-top-12">
            <div className="cert-snippet-header">
              <label>Frontend Integration Snippet</label>
              <div className="cert-snippet-tabs">
                <button
                  className={`cert-snippet-tab ${activeSnippetTab === 'js' ? 'cert-snippet-tab--active' : ''}`}
                  onClick={() => setActiveSnippetTab('js')}
                >
                  JS Fetch
                </button>
                <button
                  className={`cert-snippet-tab ${activeSnippetTab === 'curl' ? 'cert-snippet-tab--active' : ''}`}
                  onClick={() => setActiveSnippetTab('curl')}
                >
                  cURL
                </button>
                <button
                  className={`cert-snippet-tab ${activeSnippetTab === 'python' ? 'cert-snippet-tab--active' : ''}`}
                  onClick={() => setActiveSnippetTab('python')}
                >
                  Python
                </button>
              </div>
            </div>
            <div className="cert-code-block-wrap">
              <pre className="cert-code-block font-mono text-12">{getSnippet()}</pre>
              <button
                className="cert-code-copy-btn"
                onClick={handleCopySnippet}
                title="Copy snippet"
              >
                {copiedCode ? <Check size={13} /> : <Copy size={13} />}
              </button>
            </div>
          </div>
        </div>

        {/* Right Column: Live Response Preview */}
        <div className="cert-api-drawer__col">
          <div className="cert-snippet-header">
            <label>Live API JSON Response Output</label>
            {apiResponse && (
              <button
                className="cert-text-link"
                onClick={() => { navigator.clipboard.writeText(apiResponse); UISound.copy(); }}
              >
                <Copy size={12} /> Copy JSON
              </button>
            )}
          </div>
          <div className="cert-json-preview">
            {apiResponse ? (
              <pre className="cert-json-text font-mono">{apiResponse}</pre>
            ) : (
              <div className="cert-json-placeholder">
                <Code2 size={28} />
                <p>Click "Test API" above to execute a live GET request to the public verification route.</p>
              </div>
            )}
          </div>
        </div>
      </div>
    </motion.div>
  );
}

// ─── User Row Component ─────────────────────────────────────────────────────────

function UserRow({
  user,
  onAssignRegId,
  onEditCert,
  onOpenReview,
  isAssigning,
}: {
  user: CertUser;
  onAssignRegId: (userId: string) => void;
  onEditCert: (user: CertUser) => void;
  onOpenReview: (user: CertUser) => void;
  isAssigning: boolean;
}) {
  return (
    <motion.div
      className="cert-user-row"
      layout
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2 }}
    >
      <div className="cert-user-row__left">
        <GAvatar src={user.avatarUrl} name={user.name} size="sm" />
        <div className="cert-user-row__info">
          <div className="cert-user-row__name-line">
            <span className="cert-user-row__name">{user.name}</span>
            <span className={`cert-role-badge cert-role-badge--${user.role.toLowerCase()}`}>
              {user.role}
            </span>
          </div>
          <span className="cert-user-row__meta">
            {user.department?.name ?? 'No Department'} · {user.email}
          </span>
        </div>
      </div>

      <div className="cert-user-row__center">
        {user.regId ? (
          <div className="cert-reg-badge">
            <Hash size={13} />
            <span>{user.regId}</span>
          </div>
        ) : (
          <span className="cert-user-row__no-id">No Reg ID</span>
        )}
        {user.batchStart && (
          <div className="cert-batch-info">
            <Calendar size={12} />
            <span>{formatDate(user.batchStart)} — {formatDate(user.batchEnd)}</span>
          </div>
        )}
        {user.leader && (
          <div className="cert-leader-info">
            <Shield size={12} />
            <span>{user.leader.name}</span>
          </div>
        )}
      </div>

      <div className="cert-user-row__actions">
        {!user.regId ? (
          <button
            className="btn btn--primary btn--sm"
            onClick={() => onAssignRegId(user.id)}
            disabled={isAssigning}
          >
            <Award size={14} />
            {isAssigning ? 'Assigning…' : 'Generate Reg ID'}
          </button>
        ) : (
          <>
            <CopyUrlButton regId={user.regId} />
            <QRCodePreview regId={user.regId} />
            <a
              href={getVerifyUrl(user.regId)}
              target="_blank"
              rel="noopener noreferrer"
              className="cert-action-btn cert-action-btn--icon"
              title="Open verify URL"
            >
              <ExternalLink size={15} />
            </a>
          </>
        )}
        <button
          className="cert-action-btn"
          onClick={() => onEditCert(user)}
          title="Edit Reg ID, batch dates & leader"
        >
          <Edit3 size={14} />
          <span>Edit</span>
        </button>
        <button
          className="cert-action-btn"
          onClick={() => onOpenReview(user)}
          title="Manage reviews"
        >
          <Star size={14} />
          <span>Reviews</span>
        </button>
      </div>
    </motion.div>
  );
}

// ─── Main Page Component ────────────────────────────────────────────────────────

export default function OmCertificates() {
  const queryClient = useQueryClient();
  const toast = useToast();
  const [search, setSearch] = useState('');
  const [showRegistered, setShowRegistered] = useState(true);
  const [showUnregistered, setShowUnregistered] = useState(true);
  const [showApiDrawer, setShowApiDrawer] = useState(false);
  const [editUser, setEditUser] = useState<CertUser | null>(null);
  const [reviewUser, setReviewUser] = useState<CertUser | null>(null);
  const [assigningUserId, setAssigningUserId] = useState<string | null>(null);

  // ─── Data fetching ─────────────────────────────────────────────────────────

  const { data, isLoading } = useQuery({
    queryKey: ['cert-users'],
    queryFn: certificatesApi.getCertUsers,
  });

  const { data: leaders = [] } = useQuery({
    queryKey: ['cert-leaders'],
    queryFn: certificatesApi.getLeaders,
  });

  const { data: reviewsForUser = [] } = useQuery({
    queryKey: ['cert-reviews', reviewUser?.id],
    queryFn: () => certificatesApi.getReviews(reviewUser!.id),
    enabled: !!reviewUser,
  });

  // ─── Mutations ─────────────────────────────────────────────────────────────

  const assignMut = useMutation({
    mutationFn: certificatesApi.assignRegId,
    onSuccess: (res) => {
      toast.success(`Reg ID ${res.regId} assigned!`);
      queryClient.invalidateQueries({ queryKey: ['cert-users'] });
      setAssigningUserId(null);
    },
    onError: (err: any) => {
      toast.error(err.response?.data?.message ?? 'Failed to assign Reg ID');
      setAssigningUserId(null);
    },
  });

  const updateMut = useMutation({
    mutationFn: certificatesApi.updateBatch,
    onSuccess: () => {
      toast.success('Certificate details updated successfully');
      queryClient.invalidateQueries({ queryKey: ['cert-users'] });
      setEditUser(null);
    },
    onError: (err: any) => {
      toast.error(err.response?.data?.message ?? 'Failed to update certificate details');
    },
  });

  const addReviewMut = useMutation({
    mutationFn: certificatesApi.addReview,
    onSuccess: () => {
      toast.success('Review added!');
      queryClient.invalidateQueries({ queryKey: ['cert-reviews', reviewUser?.id] });
    },
    onError: (err: any) => {
      toast.error(err.response?.data?.message ?? 'Failed to add review');
    },
  });

  const deleteReviewMut = useMutation({
    mutationFn: certificatesApi.deleteReview,
    onSuccess: () => {
      toast.success('Review deleted');
      queryClient.invalidateQueries({ queryKey: ['cert-reviews', reviewUser?.id] });
    },
    onError: () => {
      toast.error('Failed to delete review');
    },
  });

  // ─── Handlers ──────────────────────────────────────────────────────────────

  const handleAssignRegId = useCallback((userId: string) => {
    setAssigningUserId(userId);
    assignMut.mutate(userId);
  }, [assignMut]);

  const handleSaveEdit = useCallback((payload: {
    userId: string;
    regId?: string | null;
    batchStart?: string | null;
    batchEnd?: string | null;
    leaderId?: string | null;
  }) => {
    updateMut.mutate(payload);
  }, [updateMut]);

  const handleAddReview = useCallback((payload: {
    userId: string;
    reviewText: string;
    rating: number;
  }) => {
    addReviewMut.mutate(payload);
  }, [addReviewMut]);

  const handleDeleteReview = useCallback((reviewId: string) => {
    deleteReviewMut.mutate(reviewId);
  }, [deleteReviewMut]);

  // ─── Filtering ─────────────────────────────────────────────────────────────

  const filterUsers = (users: CertUser[]) =>
    users.filter((u) => {
      if (!search) return true;
      const q = search.toLowerCase();
      return (
        u.name.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.regId?.toLowerCase().includes(q) ||
        u.department?.name.toLowerCase().includes(q)
      );
    });

  const registered = filterUsers(data?.withRegId ?? []);
  const unregistered = filterUsers(data?.withoutRegId ?? []);

  // ─── Render ────────────────────────────────────────────────────────────────

  if (isLoading) {
    return (
      <div className="cert-page">
        <div className="cert-page__loading">
          <div className="cert-spinner" />
          <span>Loading certificate data…</span>
        </div>
      </div>
    );
  }

  return (
    <div className="cert-page">
      {/* Header */}
      <div className="cert-header">
        <div className="cert-header__left">
          <div className="cert-header__icon">
            <Award size={22} />
          </div>
          <div>
            <h1 className="page-title">Certificate Management</h1>
            <p className="page-subtitle">
              Manage registration IDs, edit batch dates, write performance reviews & control public API endpoints
            </p>
          </div>
        </div>
        <div className="cert-header__stats">
          <button
            className={`btn btn--sm ${showApiDrawer ? 'btn--primary' : 'btn--secondary'}`}
            onClick={() => setShowApiDrawer(!showApiDrawer)}
          >
            <Globe size={14} />
            <span>API & Endpoint Manager</span>
          </button>
          <div className="cert-stat">
            <span className="cert-stat__value">{data?.withRegId.length ?? 0}</span>
            <span className="cert-stat__label">Registered</span>
          </div>
          <div className="cert-stat">
            <span className="cert-stat__value">{data?.withoutRegId.length ?? 0}</span>
            <span className="cert-stat__label">Pending</span>
          </div>
        </div>
      </div>

      {/* API Endpoint Drawer */}
      <AnimatePresence>
        {showApiDrawer && (
          <ApiManagerDrawer
            registeredUsers={data?.withRegId ?? []}
            onClose={() => setShowApiDrawer(false)}
          />
        )}
      </AnimatePresence>

      {/* Search Bar */}
      <div className="cert-toolbar">
        <div className="cert-search">
          <Search size={16} className="cert-search__icon" />
          <div className="fw"><input
            type="text"
            className="input search-input"
            placeholder="Search by name, email, reg ID, or department…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          /></div>
          {search && (
            <button className="cert-search__clear" onClick={() => setSearch('')}>
              <X size={14} />
            </button>
          )}
        </div>
      </div>

      {/* Unregistered Users */}
      <div className="cert-section">
        <button
          className="cert-section__toggle"
          onClick={() => setShowUnregistered(!showUnregistered)}
        >
          <div className="cert-section__toggle-left">
            <User size={16} />
            <span>Pending Registration</span>
            <span className="cert-section__count">{unregistered.length}</span>
          </div>
          {showUnregistered ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
        </button>
        <AnimatePresence>
          {showUnregistered && (
            <motion.div
              className="cert-section__body"
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.25 }}
            >
              {unregistered.length === 0 ? (
                <div className="cert-empty">
                  <Award size={32} />
                  <p>{search ? 'No matching users found' : 'All active users have been registered!'}</p>
                </div>
              ) : (
                unregistered.map((u) => (
                  <UserRow
                    key={u.id}
                    user={u}
                    onAssignRegId={handleAssignRegId}
                    onEditCert={setEditUser}
                    onOpenReview={setReviewUser}
                    isAssigning={assigningUserId === u.id}
                  />
                ))
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Registered Users */}
      <div className="cert-section">
        <button
          className="cert-section__toggle"
          onClick={() => setShowRegistered(!showRegistered)}
        >
          <div className="cert-section__toggle-left">
            <Award size={16} />
            <span>Registered Members</span>
            <span className="cert-section__count">{registered.length}</span>
          </div>
          {showRegistered ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
        </button>
        <AnimatePresence>
          {showRegistered && (
            <motion.div
              className="cert-section__body"
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.25 }}
            >
              {registered.length === 0 ? (
                <div className="cert-empty">
                  <Hash size={32} />
                  <p>{search ? 'No matching users found' : 'No users registered yet'}</p>
                </div>
              ) : (
                registered.map((u) => (
                  <UserRow
                    key={u.id}
                    user={u}
                    onAssignRegId={handleAssignRegId}
                    onEditCert={setEditUser}
                    onOpenReview={setReviewUser}
                    isAssigning={assigningUserId === u.id}
                  />
                ))
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Edit / Overwrite Modal */}
      <AnimatePresence>
        {editUser && (
          <CertEditModal
            user={editUser}
            leaders={leaders}
            registeredCount={data?.withRegId.length ?? 0}
            onClose={() => setEditUser(null)}
            onSave={handleSaveEdit}
          />
        )}
      </AnimatePresence>

      {/* Review Modal */}
      <AnimatePresence>
        {reviewUser && (
          <ReviewModal
            user={reviewUser}
            onClose={() => setReviewUser(null)}
            onSubmit={handleAddReview}
            existingReviews={reviewsForUser}
            onDeleteReview={handleDeleteReview}
          />
        )}
      </AnimatePresence>
    </div>
  );
}
