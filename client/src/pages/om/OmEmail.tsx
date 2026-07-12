import { useState, useMemo, useRef, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import Sidebar from '../../components/layout/Sidebar';
import Topbar from '../../components/layout/Topbar';
import { GCard } from '../../components/ui/GCard';
import { GAvatar } from '../../components/ui/GAvatar';
import { GBadge } from '../../components/ui/GBadge';
import { GEmptyState } from '../../components/ui/GEmptyState';
import { GSpinner } from '../../components/ui/GSpinner';
import { useToast } from '../../components/ui/Toast';
import { useAuth } from '../../hooks/useAuth';
import { omEmailApi, type OmEmailUser } from '../../api/omEmail';
import {
  Mail, Search, Send, UserPlus, X, ChevronDown, ChevronUp, Clock, Users, ArrowRight, CornerDownRight, Check
} from 'lucide-react';

export default function OmEmail() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const toast = useToast();

  // Tab State: 'COMPOSE' or 'SENT'
  const [activeTab, setActiveTab] = useState<'COMPOSE' | 'SENT'>('COMPOSE');

  // Form State
  const [recipients, setRecipients] = useState<string[]>([]);
  const [toInput, setToInput] = useState('');
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');

  // Auto-suggest dropdown states
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [suggestionIndex, setSuggestionIndex] = useState(0);
  const suggestionsContainerRef = useRef<HTMLDivElement | null>(null);

  // Search filter for Team Directory
  const [directorySearch, setDirectorySearch] = useState('');

  // Pagination for Sent history
  const [sentPage, setSentPage] = useState(1);
  const PAGE_SIZE = 10;

  // Expanded status for sent history email body per email ID
  const [expandedEmailIds, setExpandedEmailIds] = useState<Record<string, boolean>>({});

  // ── Queries ──
  // Fetch organization directory
  const { data: directory = [], isLoading: dirLoading } = useQuery({
    queryKey: ['om', 'directory'],
    queryFn: omEmailApi.getUsers,
  });

  // Fetch sent emails history
  const { data: sentHistory, isLoading: sentLoading } = useQuery({
    queryKey: ['om', 'email', 'sent', sentPage],
    queryFn: () => omEmailApi.getSentEmails(sentPage, PAGE_SIZE),
    enabled: activeTab === 'SENT',
  });

  // Send Email Mutation
  const sendMutation = useMutation({
    mutationFn: omEmailApi.sendEmail,
    onSuccess: () => {
      toast.success('Email sent successfully!');
      // Reset form
      setRecipients([]);
      setToInput('');
      setSubject('');
      setBody('');
      qc.invalidateQueries({ queryKey: ['om', 'email', 'sent'] });
      setActiveTab('SENT');
    },
    onError: (err: any) => {
      toast.error(err.response?.data?.message || 'Failed to send email.');
    },
  });

  // ── Handlers & Logic ──
  // Suggestion matches: users in directory that match typing and are not already added
  const suggestionMatches = useMemo(() => {
    if (!toInput.trim()) return [];
    const val = toInput.toLowerCase();
    return directory.filter(
      (m) =>
        (m.name.toLowerCase().includes(val) || m.email.toLowerCase().includes(val)) &&
        !recipients.includes(m.email)
    );
  }, [toInput, directory, recipients]);

  // Click contact from directory to add
  const handleAddRecipient = (email: string) => {
    const cleanEmail = email.trim();
    if (!cleanEmail) return;
    
    // Check basic email pattern
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      toast.error('Invalid email address format.');
      return;
    }

    if (recipients.includes(cleanEmail)) {
      toast.info(`${cleanEmail} is already added.`);
      return;
    }

    setRecipients((prev) => [...prev, cleanEmail]);
    setToInput('');
    setShowSuggestions(false);
  };

  const handleRemoveRecipient = (email: string) => {
    setRecipients((prev) => prev.filter((r) => r !== email));
  };

  // Keyboard navigation for suggestions dropdown
  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (showSuggestions && suggestionMatches.length > 0) {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSuggestionIndex((prev) => (prev + 1) % suggestionMatches.length);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSuggestionIndex((prev) => (prev - 1 + suggestionMatches.length) % suggestionMatches.length);
      } else if (e.key === 'Enter') {
        e.preventDefault();
        handleAddRecipient(suggestionMatches[suggestionIndex].email);
      } else if (e.key === 'Escape') {
        setShowSuggestions(false);
      }
    } else {
      if (e.key === 'Enter' || e.key === ',') {
        e.preventDefault();
        const email = toInput.replace(/,/g, '').trim();
        if (email) {
          handleAddRecipient(email);
        }
      }
    }
  };

  // Directory filter
  const filteredDirectory = useMemo(() => {
    const val = directorySearch.toLowerCase().trim();
    if (!val) return directory;
    return directory.filter(
      (m) => m.name.toLowerCase().includes(val) || m.email.toLowerCase().includes(val)
    );
  }, [directory, directorySearch]);

  const handleSendSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (recipients.length === 0) {
      toast.error('Please add at least one recipient.');
      return;
    }
    if (!subject.trim()) {
      toast.error('Please specify a subject.');
      return;
    }
    if (!body.trim()) {
      toast.error('Email body cannot be empty.');
      return;
    }

    sendMutation.mutate({
      recipients,
      subject: subject.trim(),
      body: body.trim(),
    });
  };

  const toggleExpandEmail = (id: string) => {
    setExpandedEmailIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  return (
    <div className="app-shell">
      <Sidebar />
      <div className="main-content">
        <Topbar title="OM Communications" />
        <main className="page-area">
          <div className="max-w-6xl mx-auto w-full flex flex-col gap-6">
            
            {/* Header Title */}
            <div>
              <h1 className="page-title text-2xl font-bold tracking-tight text-[var(--text-primary)]">Email Compose Portal</h1>
              <p className="page-subtitle text-sm text-[var(--text-secondary)] mt-1">
                Send official, GFix-branded emails to team members and clients.
              </p>
            </div>

            {/* Layout grid: 60/40 */}
            <div className="grid grid-cols-1 lg:grid-cols-10 gap-6 items-start">
              
              {/* Left 60% Column (6 columns) */}
              <div className="lg:col-span-6 flex flex-col gap-4">
                
                {/* Custom Tab toggle bar */}
                <div className="tab-bar">
                  <button
                    className={`tab-btn ${activeTab === 'COMPOSE' ? 'tab-btn--active' : ''}`}
                    onClick={() => setActiveTab('COMPOSE')}
                  >
                    Compose Email
                  </button>
                  <button
                    className={`tab-btn ${activeTab === 'SENT' ? 'tab-btn--active' : ''}`}
                    onClick={() => {
                      setActiveTab('SENT');
                      setSentPage(1);
                    }}
                  >
                    Sent History
                  </button>
                </div>

                {activeTab === 'COMPOSE' ? (
                  <GCard padding="lg" className="flex flex-col gap-6">
                    <div className="flex items-center gap-2 border-b border-[var(--border)] pb-3">
                      <Mail className="text-[var(--accent)]" size={18} />
                      <h2 className="text-base font-semibold text-[var(--text-primary)]">New Email</h2>
                    </div>

                    <form onSubmit={handleSendSubmit} className="flex flex-col gap-5">
                      
                      {/* Recipient tag-input */}
                      <div className="flex flex-col gap-1.5 relative">
                        <label className="text-xs font-semibold text-[var(--text-secondary)] uppercase tracking-wider">
                          To:
                        </label>
                        <div className="flex flex-wrap items-center gap-2 bg-[var(--bg-surface-2)] border border-[var(--border)] rounded-lg p-2 min-h-[42px] focus-within:border-[var(--accent)] transition-all">
                          {recipients.map((email) => {
                            // Find corresponding directory member if exists
                            const member = directory.find((m) => m.email === email);
                            return (
                              <div
                                key={email}
                                className="flex items-center gap-1.5 bg-[var(--bg-surface-3)] border border-[var(--border)] rounded-full pl-1.5 pr-2.5 py-0.5 text-xs font-medium text-[var(--text-primary)] select-none hover:border-[var(--danger-muted)] transition-all"
                              >
                                <GAvatar size="xs" name={member?.name || email} src={member?.avatarUrl} />
                                <span>{member?.name || email}</span>
                                <button
                                  type="button"
                                  onClick={() => handleRemoveRecipient(email)}
                                  className="text-[var(--text-tertiary)] hover:text-[var(--danger)] transition-colors cursor-pointer"
                                >
                                  <X size={12} />
                                </button>
                              </div>
                            );
                          })}
                          <input
                            type="text"
                            value={toInput}
                            onChange={(e) => {
                              setToInput(e.target.value);
                              setShowSuggestions(true);
                              setSuggestionIndex(0);
                            }}
                            onKeyDown={handleKeyDown}
                            onFocus={() => setShowSuggestions(true)}
                            placeholder={recipients.length === 0 ? "Type an email or search directory..." : ""}
                            className="flex-1 bg-transparent border-none outline-none text-sm text-[var(--text-primary)] min-w-[150px] p-0.5"
                          />
                        </div>

                        {/* Suggestions Dropdown */}
                        {showSuggestions && suggestionMatches.length > 0 && (
                          <div
                            ref={suggestionsContainerRef}
                            className="absolute top-full left-0 right-0 mt-1 max-h-56 overflow-y-auto bg-[var(--bg-surface)] border border-[var(--border)] rounded-lg shadow-xl z-50 py-1"
                          >
                            {suggestionMatches.map((m, idx) => (
                              <div
                                key={m.id}
                                onClick={() => handleAddRecipient(m.email)}
                                onMouseEnter={() => setSuggestionIndex(idx)}
                                className={`flex items-center gap-2 px-3 py-2 text-sm cursor-pointer transition-all ${
                                  idx === suggestionIndex
                                    ? 'bg-[var(--bg-surface-2)] text-[var(--text-primary)] font-medium'
                                    : 'text-[var(--text-secondary)]'
                                }`}
                              >
                                <GAvatar size="xs" name={m.name} src={m.avatarUrl} />
                                <div className="flex flex-col min-w-0">
                                  <span className="truncate">{m.name}</span>
                                  <span className="text-[10px] text-[var(--text-tertiary)] font-mono truncate">{m.email}</span>
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>

                      {/* Subject field */}
                      <div className="flex flex-col gap-1.5">
                        <label className="text-xs font-semibold text-[var(--text-secondary)] uppercase tracking-wider">
                          Subject:
                        </label>
                        <input
                          type="text"
                          required
                          value={subject}
                          onChange={(e) => setSubject(e.target.value)}
                          placeholder="Email subject line..."
                          className="bg-[var(--bg-surface-2)] border border-[var(--border)] rounded-lg px-3 py-2.5 text-sm text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)] transition-all"
                        />
                      </div>

                      {/* Body field */}
                      <div className="flex flex-col gap-1.5">
                        <label className="text-xs font-semibold text-[var(--text-secondary)] uppercase tracking-wider">
                          Body:
                        </label>
                        <textarea
                          required
                          value={body}
                          onChange={(e) => setBody(e.target.value)}
                          placeholder="Type your message details..."
                          style={{
                            fontFamily: "'Inter', sans-serif",
                            fontSize: '15px',
                            lineHeight: 1.6,
                            minHeight: '220px',
                          }}
                          className="bg-[var(--bg-surface-2)] border border-[var(--border)] rounded-lg p-3 text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)] transition-all resize-y"
                        />
                      </div>

                      {/* Signature preview block */}
                      <div className="border-t border-[var(--border)] pt-4 mt-2">
                        <span className="text-xs font-semibold text-[var(--text-tertiary)] uppercase tracking-wider block mb-2">
                          Signature Block (Live Preview)
                        </span>
                        <div className="bg-[var(--bg-surface-2)]/50 border border-[var(--border)] border-dashed rounded-lg p-4 font-mono text-[11px] text-[var(--text-secondary)] select-none">
                          <div className="text-[var(--text-tertiary)] mb-2">---</div>
                          <div className="font-semibold text-[var(--text-primary)] text-xs mb-0.5">
                            {user?.name || 'Operations Manager'}
                          </div>
                          <div className="text-[var(--accent)] font-medium mb-1">Operations Manager</div>
                          <div className="text-[var(--text-tertiary)]">GFix Digital | The Digital Hub</div>
                          <div className="text-[var(--text-tertiary)]">portal.gfixdigital.com</div>
                        </div>
                      </div>

                      {/* Submit Button */}
                      <button
                        type="submit"
                        disabled={sendMutation.isPending}
                        className="w-full flex items-center justify-center gap-2 bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white font-semibold py-3 px-4 rounded-lg cursor-pointer transition-all disabled:opacity-50 disabled:pointer-events-none mt-2"
                      >
                        {sendMutation.isPending ? (
                          <>
                            <GSpinner size="sm" /> Sending Email...
                          </>
                        ) : (
                          <>
                            <Send size={16} /> Send Email
                          </>
                        )}
                      </button>

                    </form>
                  </GCard>
                ) : (
                  // SENT TAB: list of sent emails
                  <GCard padding="lg" className="flex flex-col gap-4">
                    <div className="flex items-center gap-2 border-b border-[var(--border)] pb-3">
                      <Clock className="text-[var(--accent)]" size={18} />
                      <h2 className="text-base font-semibold text-[var(--text-primary)]">Sent History</h2>
                    </div>

                    {sentLoading ? (
                      <div className="flex justify-center items-center py-20">
                        <GSpinner size="lg" />
                      </div>
                    ) : !sentHistory?.emails || sentHistory.emails.length === 0 ? (
                      <GEmptyState
                        icon={Mail}
                        title="No sent emails"
                        description="Any email sent by the OM through this portal will appear here."
                      />
                    ) : (
                      <div className="flex flex-col gap-3">
                        {sentHistory.emails.map((email) => {
                          const isExpanded = expandedEmailIds[email.id];
                          const dateStr = new Date(email.sentAt).toLocaleString(undefined, {
                            month: 'short',
                            day: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit',
                          });

                          return (
                            <div
                              key={email.id}
                              className="border border-[var(--border)] rounded-lg bg-[var(--bg-surface-2)]/30 overflow-hidden transition-all hover:border-[var(--text-tertiary)]"
                            >
                              {/* Row Header */}
                              <div
                                onClick={() => toggleExpandEmail(email.id)}
                                className="flex flex-col sm:flex-row justify-between items-start sm:items-center p-4 gap-2 cursor-pointer select-none"
                              >
                                <div className="flex-1 min-w-0">
                                  <div className="flex items-center gap-2 text-xs font-semibold text-[var(--text-secondary)]">
                                    <span className="text-[var(--accent)]">To:</span>
                                    <span className="truncate max-w-[280px]" title={email.recipients.join(', ')}>
                                      {email.recipients[0]}
                                      {email.recipients.length > 1 && ` (+${email.recipients.length - 1} more)`}
                                    </span>
                                  </div>
                                  <h4 className="text-sm font-semibold text-[var(--text-primary)] mt-1 truncate">
                                    {email.subject}
                                  </h4>
                                </div>
                                <div className="flex items-center gap-3">
                                  <span className="text-[11px] font-mono text-[var(--text-tertiary)]">{dateStr}</span>
                                  {isExpanded ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                                </div>
                              </div>

                              {/* Row Body Expansion */}
                              {isExpanded && (
                                <div className="px-4 pb-4 border-t border-[var(--border)] pt-3 bg-[var(--bg-surface-2)]/10">
                                  <div className="flex flex-col gap-2">
                                    {/* All recipients tag block */}
                                    <div className="flex flex-wrap gap-1.5 items-center">
                                      <span className="text-[11px] font-semibold text-[var(--text-tertiary)] uppercase">Recipients:</span>
                                      {email.recipients.map((rec) => (
                                        <span
                                          key={rec}
                                          className="text-[10px] font-mono bg-[var(--bg-surface-3)] text-[var(--text-secondary)] px-2 py-0.5 rounded-full border border-[var(--border)]"
                                        >
                                          {rec}
                                        </span>
                                      ))}
                                    </div>
                                    
                                    {/* Email Body */}
                                    <div className="mt-3 p-3 bg-[var(--bg-surface)] border border-[var(--border)] rounded-lg text-sm text-[var(--text-primary)] line-clamp-none whitespace-pre-wrap leading-relaxed max-w-full overflow-x-auto">
                                      {email.body}
                                    </div>

                                    {/* Signature preview block in history */}
                                    <div className="mt-2 border-t border-[var(--border)] pt-3 font-mono text-[10px] text-[var(--text-tertiary)]">
                                      <div className="text-[var(--text-tertiary)] mb-1">---</div>
                                      <div className="font-semibold text-[var(--text-secondary)]">{email.sentBy?.name || 'Operations Manager'}</div>
                                      <div>Operations Manager | GFix Digital</div>
                                    </div>
                                  </div>
                                </div>
                              )}
                            </div>
                          );
                        })}

                        {/* Pagination control */}
                        {sentHistory.pagination && sentHistory.pagination.totalPages > 1 && (
                          <div className="flex items-center justify-between border-t border-[var(--border)] pt-4 mt-2">
                            <span className="text-xs text-[var(--text-secondary)]">
                              Page {sentHistory.pagination.page} of {sentHistory.pagination.totalPages}
                            </span>
                            <div className="flex gap-2">
                              <button
                                disabled={sentPage <= 1}
                                onClick={() => setSentPage((p) => p - 1)}
                                className="px-3 py-1.5 text-xs font-semibold rounded border border-[var(--border)] hover:bg-[var(--bg-surface-2)] disabled:opacity-50 cursor-pointer"
                              >
                                Previous
                              </button>
                              <button
                                disabled={sentPage >= sentHistory.pagination.totalPages}
                                onClick={() => setSentPage((p) => p + 1)}
                                className="px-3 py-1.5 text-xs font-semibold rounded border border-[var(--border)] hover:bg-[var(--bg-surface-2)] disabled:opacity-50 cursor-pointer"
                              >
                                Next
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </GCard>
                )}
              </div>

              {/* Right 40% Column (4 columns) - Directory Contacts */}
              <div className="lg:col-span-4">
                <GCard padding="lg" className="flex flex-col gap-4">
                  <div className="flex items-center justify-between border-b border-[var(--border)] pb-3">
                    <div className="flex items-center gap-2">
                      <Users className="text-[var(--accent)]" size={18} />
                      <h2 className="text-base font-semibold text-[var(--text-primary)]">Team Directory</h2>
                    </div>
                    {directory.length > 0 && (
                      <span className="text-xs bg-[var(--bg-surface-3)] border border-[var(--border)] text-[var(--text-secondary)] px-2 py-0.5 rounded-full font-bold">
                        {directory.length}
                      </span>
                    )}
                  </div>

                  {/* Search box */}
                  <div className="relative">
                    <Search className="absolute left-2.5 top-2.5 text-[var(--text-tertiary)]" size={14} />
                    <input
                      type="text"
                      value={directorySearch}
                      onChange={(e) => setDirectorySearch(e.target.value)}
                      placeholder="Search team by name..."
                      className="w-full bg-[var(--bg-surface-2)] border border-[var(--border)] rounded-lg pl-8 pr-3 py-2 text-xs text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)] transition-all"
                    />
                  </div>

                  {/* Members list */}
                  {dirLoading ? (
                    <div className="flex justify-center items-center py-10">
                      <GSpinner size="md" />
                    </div>
                  ) : filteredDirectory.length === 0 ? (
                    <div className="text-center py-6 text-xs text-[var(--text-tertiary)]">
                      No members found matching filter.
                    </div>
                  ) : (
                    <div className="flex flex-col gap-2.5 max-h-[480px] overflow-y-auto pr-1">
                      {filteredDirectory.map((member) => {
                        const isAdded = recipients.includes(member.email);
                        return (
                          <div
                            key={member.id}
                            onClick={() => handleAddRecipient(member.email)}
                            className={`flex items-center justify-between p-2 rounded-lg border transition-all cursor-pointer ${
                              isAdded
                                ? 'bg-[var(--success-muted)]/10 border-[var(--success-muted)]'
                                : 'bg-[var(--bg-surface-2)]/40 border-[var(--border)] hover:bg-[var(--bg-surface-3)] hover:border-[var(--text-tertiary)]'
                            }`}
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <GAvatar size="sm" name={member.name} src={member.avatarUrl} />
                              <div className="flex flex-col min-w-0">
                                <span className="text-xs font-semibold text-[var(--text-primary)] truncate">
                                  {member.name}
                                </span>
                                <span className="text-[10px] text-[var(--text-tertiary)] font-mono truncate">
                                  {member.email}
                                </span>
                              </div>
                            </div>

                            {/* Added badge indicator / add icon */}
                            <div>
                              {isAdded ? (
                                <GBadge variant="success" size="sm" className="gap-0.5">
                                  <Check size={10} /> Added
                                </GBadge>
                              ) : (
                                <span className="text-[var(--text-tertiary)] hover:text-[var(--accent)] transition-colors">
                                  <UserPlus size={14} />
                                </span>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </GCard>
              </div>

            </div>

          </div>
        </main>
      </div>
    </div>
  );
}
