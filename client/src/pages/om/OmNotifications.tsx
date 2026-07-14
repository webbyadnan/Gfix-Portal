import { useState, useMemo, useRef } from 'react';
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
import { omNotificationApi, type OmSentNotification } from '../../api/omNotification';
import {
  Megaphone, Search, Send, UserPlus, X, ChevronDown, ChevronUp, Clock, Users, ArrowRight, Check, Building2, User
} from 'lucide-react';

export default function OmNotifications() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const toast = useToast();

  // Tab State: 'COMPOSE' or 'HISTORY'
  const [activeTab, setActiveTab] = useState<'COMPOSE' | 'HISTORY'>('COMPOSE');

  // Form State
  const [recipientType, setRecipientType] = useState<'ALL' | 'DEPARTMENT' | 'USER'>('ALL');
  const [targetId, setTargetId] = useState('');
  const [targetIds, setTargetIds] = useState<string[]>([]);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');

  // Dropdown / search search states
  const [memberSearch, setMemberSearch] = useState('');
  const [showMemberDropdown, setShowMemberDropdown] = useState(false);

  // Pagination for Sent history
  const [historyPage, setHistoryPage] = useState(1);
  const PAGE_SIZE = 10;

  // Expanded status for sent history body per notification ID
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});

  // ── Queries ──
  // Fetch organization directory (users)
  const { data: directory = [], isLoading: dirLoading } = useQuery({
    queryKey: ['om', 'notification', 'users'],
    queryFn: omNotificationApi.getUsers,
  });

  // Fetch departments
  const { data: departments = [], isLoading: deptsLoading } = useQuery({
    queryKey: ['om', 'notification', 'departments'],
    queryFn: omNotificationApi.getDepartments,
  });

  // Fetch sent notifications history
  const { data: sentHistory, isLoading: historyLoading } = useQuery({
    queryKey: ['om', 'notifications', 'sent', historyPage],
    queryFn: () => omNotificationApi.getSentNotifications(historyPage, PAGE_SIZE),
    enabled: activeTab === 'HISTORY',
  });

  // Send Notification Mutation
  const sendMutation = useMutation({
    mutationFn: omNotificationApi.sendNotification,
    onSuccess: (data) => {
      toast.success(`Broadcast sent successfully to ${data.count} recipient(s)!`);
      setTitle('');
      setBody('');
      setTargetId('');
      setTargetIds([]);
      setMemberSearch('');
      qc.invalidateQueries({ queryKey: ['om', 'notifications', 'sent'] });
      setActiveTab('HISTORY');
    },
    onError: (err: any) => {
      toast.error(err.response?.data?.message || 'Failed to send broadcast.');
    },
  });

  // ── Handlers & Logic ──
  const selectedMemberName = useMemo(() => {
    if (recipientType !== 'USER' || !targetId) return '';
    const m = directory.find((u) => u.id === targetId);
    return m ? m.name : '';
  }, [recipientType, targetId, directory]);

  const toggleMemberSelection = (memberId: string) => {
    setTargetIds((prev) =>
      prev.includes(memberId) ? prev.filter((id) => id !== memberId) : [...prev, memberId]
    );
  };

  const selectedDeptName = useMemo(() => {
    if (recipientType !== 'DEPARTMENT' || !targetId) return '';
    const d = departments.find((dept) => dept.id === targetId);
    return d ? d.name : '';
  }, [recipientType, targetId, departments]);

  // Suggestion matches: users in directory that match typing
  const suggestionMatches = useMemo(() => {
    if (!memberSearch.trim()) return [];
    const val = memberSearch.toLowerCase();
    return directory.filter(
      (m) => m.name.toLowerCase().includes(val) || m.email.toLowerCase().includes(val)
    );
  }, [memberSearch, directory]);

  const filteredDirectoryForPanel = useMemo(() => {
    const val = memberSearch.toLowerCase();
    return directory.filter(
      (m) => m.name.toLowerCase().includes(val) || m.email.toLowerCase().includes(val)
    );
  }, [memberSearch, directory]);

  const handleSelectMember = (memberId: string) => {
    setTargetId(memberId);
    const m = directory.find((u) => u.id === memberId);
    if (m) setMemberSearch(m.name);
    setShowMemberDropdown(false);
  };

  const handleSelectDept = (deptId: string) => {
    setTargetId(deptId);
  };

  const toggleExpand = (id: string) => {
    setExpandedIds((prev) => ({
      ...prev,
      [id]: !prev[id],
    }));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !body.trim()) {
      toast.error('Title and message body are required.');
      return;
    }
    if (recipientType === 'DEPARTMENT' && !targetId) {
      toast.error('Please select a target department.');
      return;
    }
    if (recipientType === 'USER' && targetIds.length === 0) {
      toast.error('Please select at least one member.');
      return;
    }

    sendMutation.mutate({
      recipientType,
      targetId: recipientType === 'DEPARTMENT' ? targetId : undefined,
      targetIds: recipientType === 'USER' ? targetIds : undefined,
      title,
      body,
    });
  };

  return (
    <div className="flex min-h-screen bg-[var(--bg-space)]">
      <Sidebar />
      <div className="flex-1 flex flex-col min-w-0">
        <Topbar title="OM Broadcast Center" />

        <main className="flex-1 overflow-y-auto p-4 md:p-6 lg:p-8">
          <div className="max-w-[1280px] mx-auto flex flex-col gap-6">

            {/* Header Area */}
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 border-b border-[var(--border)] pb-5">
              <div>
                <h1 className="text-xl md:text-2xl font-extrabold text-[var(--text-primary)] tracking-tight flex items-center gap-2.5">
                  <Megaphone className="text-[var(--accent)]" size={24} />
                  OM Broadcast Center
                </h1>
                <p className="text-xs md:text-sm text-[var(--text-secondary)] mt-1">
                  Send system-wide push notifications and emails to all or specific members of the organization.
                </p>
              </div>

              {/* Tabs */}
              <div className="flex gap-1.5 bg-[var(--bg-surface-2)]/60 p-1 border border-[var(--border)] rounded-lg w-full sm:w-auto">
                <button
                  onClick={() => setActiveTab('COMPOSE')}
                  className={`flex-1 sm:flex-initial text-xs font-semibold py-2 px-4 rounded-md transition-all cursor-pointer ${
                    activeTab === 'COMPOSE'
                      ? 'bg-[var(--accent)] text-white shadow-sm'
                      : 'text-[var(--text-secondary)] hover:bg-[var(--bg-surface-3)]'
                  }`}
                >
                  New Broadcast
                </button>
                <button
                  onClick={() => setActiveTab('HISTORY')}
                  className={`flex-1 sm:flex-initial text-xs font-semibold py-2 px-4 rounded-md transition-all cursor-pointer ${
                    activeTab === 'HISTORY'
                      ? 'bg-[var(--accent)] text-white shadow-sm'
                      : 'text-[var(--text-secondary)] hover:bg-[var(--bg-surface-3)]'
                  }`}
                >
                  Broadcast History
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">

              {/* Left Column (8 columns) - Compose or Sent History */}
              <div className="lg:col-span-8 flex flex-col gap-6">
                {activeTab === 'COMPOSE' ? (
                  <GCard padding="lg" className="flex flex-col gap-5">
                    <div className="flex items-center gap-2 border-b border-[var(--border)] pb-3">
                      <Megaphone className="text-[var(--accent)]" size={18} />
                      <h2 className="text-base font-semibold text-[var(--text-primary)]">New Broadcast Announcement</h2>
                    </div>

                    <form onSubmit={handleSubmit} className="flex flex-col gap-4">
                      {/* Recipient Type selection */}
                      <div className="flex flex-col gap-1.5">
                        <label className="text-xs font-semibold text-[var(--text-secondary)] uppercase tracking-wider">
                          Send To:
                        </label>
                        <div className="grid grid-cols-3 gap-2.5">
                          <button
                            type="button"
                            onClick={() => {
                              setRecipientType('ALL');
                              setTargetId('');
                            }}
                            className={`flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-lg border text-xs font-semibold cursor-pointer transition-all ${
                              recipientType === 'ALL'
                                ? 'bg-[var(--accent)]/10 border-[var(--accent)] text-[var(--accent)]'
                                : 'bg-[var(--bg-surface-2)]/40 border-[var(--border)] text-[var(--text-secondary)] hover:bg-[var(--bg-surface-3)]'
                            }`}
                          >
                            <Users size={14} /> All Members
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              setRecipientType('DEPARTMENT');
                              setTargetId('');
                            }}
                            className={`flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-lg border text-xs font-semibold cursor-pointer transition-all ${
                              recipientType === 'DEPARTMENT'
                                ? 'bg-[var(--accent)]/10 border-[var(--accent)] text-[var(--accent)]'
                                : 'bg-[var(--bg-surface-2)]/40 border-[var(--border)] text-[var(--text-secondary)] hover:bg-[var(--bg-surface-3)]'
                            }`}
                          >
                            <Building2 size={14} /> By Department
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              setRecipientType('USER');
                              setTargetId('');
                              setTargetIds([]);
                              setMemberSearch('');
                            }}
                            className={`flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-lg border text-xs font-semibold cursor-pointer transition-all ${
                              recipientType === 'USER'
                                ? 'bg-[var(--accent)]/10 border-[var(--accent)] text-[var(--accent)]'
                                : 'bg-[var(--bg-surface-2)]/40 border-[var(--border)] text-[var(--text-secondary)] hover:bg-[var(--bg-surface-3)]'
                            }`}
                          >
                            <User size={14} /> Specific Member
                          </button>
                        </div>
                      </div>

                      {/* Recipient Details display / dynamic controls */}
                      {recipientType === 'DEPARTMENT' && (
                        <div className="flex flex-col gap-1.5 bg-[var(--bg-surface-2)]/20 border border-[var(--border)] rounded-lg p-3">
                          <span className="text-[11px] font-semibold text-[var(--text-secondary)] uppercase">
                            Selected Department:
                          </span>
                          {targetId ? (
                            <div className="flex items-center justify-between mt-1">
                              <span className="text-xs font-semibold text-[var(--text-primary)] flex items-center gap-2">
                                <Building2 size={14} className="text-[var(--accent)]" />
                                {selectedDeptName || 'Unknown Department'}
                              </span>
                              <button
                                type="button"
                                onClick={() => setTargetId('')}
                                className="text-[var(--text-tertiary)] hover:text-red-400 cursor-pointer"
                              >
                                <X size={14} />
                              </button>
                            </div>
                          ) : (
                            <span className="text-xs text-[var(--text-tertiary)] italic">
                              Select a department from the right panel to proceed.
                            </span>
                          )}
                        </div>
                      )}

                      {recipientType === 'USER' && (
                        <div className="flex flex-col gap-2 bg-[var(--bg-surface-2)]/20 border border-[var(--border)] rounded-lg p-3">
                          <label className="text-[11px] font-semibold text-[var(--text-secondary)] uppercase">
                            Select Members ({targetIds.length} selected):
                          </label>
                          {/* Selected chips */}
                          {targetIds.length > 0 && (
                            <div className="flex flex-wrap gap-1.5">
                              {targetIds.map((id) => {
                                const m = directory.find((u) => u.id === id);
                                return m ? (
                                  <span key={id} className="flex items-center gap-1 px-2 py-0.5 rounded-full bg-[var(--accent)]/15 border border-[var(--accent)]/40 text-[11px] font-semibold text-[var(--accent)]">
                                    {m.name}
                                    <button type="button" onClick={() => toggleMemberSelection(id)} className="hover:text-red-400 cursor-pointer">
                                      <X size={10} />
                                    </button>
                                  </span>
                                ) : null;
                              })}
                            </div>
                          )}
                          <div className="relative mt-1">
                            <Search className="absolute left-2.5 top-2.5 text-[var(--text-tertiary)]" size={14} />
                            <input
                              type="text"
                              value={memberSearch}
                              onChange={(e) => { setMemberSearch(e.target.value); setShowMemberDropdown(true); }}
                              onFocus={() => setShowMemberDropdown(true)}
                              placeholder="Search and add members..."
                              className="w-full bg-[var(--bg-surface-2)] border border-[var(--border)] rounded-lg pl-8 pr-3 py-2 text-xs text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)] transition-all"
                            />
                            {showMemberDropdown && suggestionMatches.length > 0 && (
                              <div className="absolute top-full left-0 right-0 mt-1 max-h-48 overflow-y-auto bg-[var(--bg-surface)] border border-[var(--border)] rounded-lg shadow-xl z-50 py-1">
                                {suggestionMatches.map((m) => {
                                  const already = targetIds.includes(m.id);
                                  return (
                                    <div
                                      key={m.id}
                                      onClick={() => { toggleMemberSelection(m.id); setMemberSearch(''); setShowMemberDropdown(false); }}
                                      className={`flex items-center justify-between gap-2 px-3 py-2 text-xs cursor-pointer transition-all ${already ? 'bg-[var(--accent)]/10 text-[var(--accent)]' : 'hover:bg-[var(--bg-surface-2)] text-[var(--text-primary)]'}`}
                                    >
                                      <div className="flex items-center gap-2 min-w-0">
                                        <GAvatar size="xs" name={m.name} src={m.avatarUrl} />
                                        <div className="flex flex-col min-w-0">
                                          <span className="truncate font-semibold">{m.name}</span>
                                          <span className="text-[10px] text-[var(--text-tertiary)] font-mono truncate">{m.email}</span>
                                        </div>
                                      </div>
                                      {already && <Check size={12} className="text-[var(--accent)] flex-shrink-0" />}
                                    </div>
                                  );
                                })}
                              </div>
                            )}
                          </div>
                        </div>
                      )}

                      {/* Title */}
                      <div className="flex flex-col gap-1.5">
                        <label className="text-xs font-semibold text-[var(--text-secondary)] uppercase tracking-wider">
                          Broadcast Title:
                        </label>
                        <input
                          type="text"
                          required
                          value={title}
                          onChange={(e) => setTitle(e.target.value)}
                          placeholder="e.g., Office Operations Update, Holiday Schedule..."
                          className="bg-[var(--bg-surface-2)] border border-[var(--border)] rounded-lg px-3 py-2.5 text-sm text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)] transition-all"
                        />
                      </div>

                      {/* Body */}
                      <div className="flex flex-col gap-1.5">
                        <label className="text-xs font-semibold text-[var(--text-secondary)] uppercase tracking-wider">
                          Message Body:
                        </label>
                        <textarea
                          required
                          value={body}
                          onChange={(e) => setBody(e.target.value)}
                          placeholder="Type details of your broadcast message..."
                          style={{
                            fontFamily: "'Inter', sans-serif",
                            fontSize: '15px',
                            lineHeight: 1.6,
                            minHeight: '200px',
                          }}
                          className="bg-[var(--bg-surface-2)] border border-[var(--border)] rounded-lg p-3 text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)] transition-all resize-y"
                        />
                      </div>

                      {/* Signature preview block */}
                      <div className="border-t border-[var(--border)] pt-4 mt-2">
                        <span className="text-xs font-semibold text-[var(--text-tertiary)] uppercase tracking-wider block mb-2">
                          Email Signature Preview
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
                            <GSpinner size="sm" /> Sending Broadcast...
                          </>
                        ) : (
                          <>
                            <Send size={16} /> Send Broadcast
                          </>
                        )}
                      </button>
                    </form>
                  </GCard>
                ) : (
                  // SENT TAB: list of sent notifications
                  <GCard padding="lg" className="flex flex-col gap-4">
                    <div className="flex items-center gap-2 border-b border-[var(--border)] pb-3">
                      <Clock className="text-[var(--accent)]" size={18} />
                      <h2 className="text-base font-semibold text-[var(--text-primary)]">Sent Broadcast History</h2>
                    </div>

                    {historyLoading ? (
                      <div className="flex justify-center items-center py-20">
                        <GSpinner size="lg" />
                      </div>
                    ) : !sentHistory?.notifications || sentHistory.notifications.length === 0 ? (
                      <GEmptyState
                        icon={Megaphone}
                        title="No sent broadcasts"
                        description="Any broadcast sent by the OM through this portal will appear here."
                      />
                    ) : (
                      <div className="flex flex-col gap-3">
                        {sentHistory.notifications.map((notif) => {
                          const isExpanded = expandedIds[notif.id];
                          const dateStr = new Date(notif.sentAt).toLocaleString(undefined, {
                            month: 'short',
                            day: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit',
                          });

                          return (
                            <div
                              key={notif.id}
                              className="border border-[var(--border)] rounded-lg bg-[var(--bg-surface-2)]/30 overflow-hidden transition-all hover:border-[var(--text-tertiary)]"
                            >
                              {/* Row Header */}
                              <div
                                onClick={() => toggleExpand(notif.id)}
                                className="flex flex-col sm:flex-row justify-between items-start sm:items-center p-4 gap-2 cursor-pointer select-none"
                              >
                                <div className="flex-1 min-w-0">
                                  <div className="flex items-center gap-2 text-xs font-semibold text-[var(--text-secondary)]">
                                    <span className="text-[var(--accent)]">To:</span>
                                    <span className="truncate max-w-[280px]">
                                      {notif.sentTo?.name || 'Unknown User'}
                                    </span>
                                    {notif.sentTo?.role && (
                                      <span className="text-[9px] bg-[var(--bg-surface-3)] px-1.5 py-0.5 rounded text-[var(--text-tertiary)] uppercase font-bold">
                                        {notif.sentTo.role}
                                      </span>
                                    )}
                                  </div>
                                  <h4 className="text-sm font-semibold text-[var(--text-primary)] mt-1 truncate">
                                    {notif.title}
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
                                    <div className="flex flex-col gap-1 text-xs text-[var(--text-secondary)]">
                                      <div>
                                        <span className="font-semibold">Recipient Email:</span>{' '}
                                        <span className="font-mono">{notif.sentTo?.email || 'N/A'}</span>
                                      </div>
                                    </div>

                                    {/* Body */}
                                    <div className="mt-3 p-3 bg-[var(--bg-surface)] border border-[var(--border)] rounded-lg text-sm text-[var(--text-primary)] whitespace-pre-wrap leading-relaxed max-w-full overflow-x-auto">
                                      {notif.body}
                                    </div>
                                  </div>
                                </div>
                              )}
                            </div>
                          );
                        })}

                        {/* Pagination */}
                        {sentHistory.pagination && sentHistory.pagination.totalPages > 1 && (
                          <div className="flex items-center justify-between border-t border-[var(--border)] pt-4 mt-2">
                            <button
                              disabled={historyPage === 1}
                              onClick={() => setHistoryPage((p) => Math.max(1, p - 1))}
                              className="px-3 py-1.5 border border-[var(--border)] text-xs font-semibold rounded-lg bg-[var(--bg-surface-2)] text-[var(--text-primary)] hover:bg-[var(--bg-surface-3)] transition-all disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                            >
                              Previous
                            </button>
                            <span className="text-xs text-[var(--text-secondary)]">
                              Page {sentHistory.pagination.page} of {sentHistory.pagination.totalPages}
                            </span>
                            <button
                              disabled={historyPage >= sentHistory.pagination.totalPages}
                              onClick={() => setHistoryPage((p) => p + 1)}
                              className="px-3 py-1.5 border border-[var(--border)] text-xs font-semibold rounded-lg bg-[var(--bg-surface-2)] text-[var(--text-primary)] hover:bg-[var(--bg-surface-3)] transition-all disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                            >
                              Next
                            </button>
                          </div>
                        )}
                      </div>
                    )}
                  </GCard>
                )}
              </div>

              {/* Right Column (4 columns) - Directory Selector Context */}
              <div className="lg:col-span-4 flex flex-col gap-6">
                {recipientType === 'ALL' && (
                  <GCard padding="lg" className="flex flex-col gap-4">
                    <div className="flex items-center gap-2 border-b border-[var(--border)] pb-3">
                      <Users className="text-[var(--accent)]" size={18} />
                      <h2 className="text-base font-semibold text-[var(--text-primary)]">Broadcast Scope</h2>
                    </div>
                    <div className="text-xs text-[var(--text-secondary)] leading-relaxed">
                      This broadcast will deliver an in-app alert and send a branded email to all{' '}
                      <strong className="text-[var(--text-primary)]">{directory.length} active</strong> members in the
                      organization.
                    </div>
                    <div className="flex flex-col gap-2.5 max-h-[360px] overflow-y-auto pr-1">
                      {directory.slice(0, 10).map((member) => (
                        <div key={member.id} className="flex items-center gap-2.5 p-2 rounded-lg bg-[var(--bg-surface-2)]/30 border border-[var(--border)]/60">
                          <GAvatar size="xs" name={member.name} src={member.avatarUrl} />
                          <div className="flex flex-col min-w-0">
                            <span className="text-[11px] font-semibold text-[var(--text-primary)] truncate">{member.name}</span>
                            <span className="text-[9px] text-[var(--text-tertiary)] font-mono truncate">{member.email}</span>
                          </div>
                        </div>
                      ))}
                      {directory.length > 10 && (
                        <div className="text-[10px] text-center text-[var(--text-tertiary)] italic">
                          and {directory.length - 10} other members...
                        </div>
                      )}
                    </div>
                  </GCard>
                )}

                {recipientType === 'DEPARTMENT' && (
                  <GCard padding="lg" className="flex flex-col gap-4">
                    <div className="flex items-center gap-2 border-b border-[var(--border)] pb-3">
                      <Building2 className="text-[var(--accent)]" size={18} />
                      <h2 className="text-base font-semibold text-[var(--text-primary)]">Select Department</h2>
                    </div>
                    <div className="text-xs text-[var(--text-secondary)] mb-1">
                      Choose which department receives the broadcast notification and email.
                    </div>
                    {deptsLoading ? (
                      <div className="flex justify-center py-6">
                        <GSpinner size="md" />
                      </div>
                    ) : (
                      <div className="flex flex-col gap-2">
                        {departments.map((dept) => {
                          const isSelected = targetId === dept.id;
                          return (
                            <div
                              key={dept.id}
                              onClick={() => handleSelectDept(dept.id)}
                              className={`flex items-center justify-between p-2.5 rounded-lg border transition-all cursor-pointer ${
                                isSelected
                                  ? 'bg-[var(--accent)]/10 border-[var(--accent)]'
                                  : 'bg-[var(--bg-surface-2)]/40 border-[var(--border)] hover:bg-[var(--bg-surface-3)]'
                              }`}
                            >
                              <div className="flex items-center gap-2">
                                <div
                                  className="w-2 h-2 rounded-full"
                                  style={{ backgroundColor: dept.color || 'var(--accent)' }}
                                />
                                <span className="text-xs font-semibold text-[var(--text-primary)]">
                                  {dept.name}
                                </span>
                              </div>
                              {isSelected && <Check size={14} className="text-[var(--accent)]" />}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </GCard>
                )}

                {recipientType === 'USER' && (
                  <GCard padding="lg" className="flex flex-col gap-4">
                    <div className="flex items-center justify-between border-b border-[var(--border)] pb-3">
                      <div className="flex items-center gap-2">
                        <Users className="text-[var(--accent)]" size={18} />
                        <h2 className="text-base font-semibold text-[var(--text-primary)]">Select Members</h2>
                      </div>
                      {targetIds.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setTargetIds([])}
                          className="text-[10px] text-[var(--danger)] hover:underline cursor-pointer"
                        >
                          Clear all
                        </button>
                      )}
                    </div>
                    <div className="text-[11px] text-[var(--text-secondary)]">
                      {targetIds.length === 0 ? 'Select one or more members below.' : `${targetIds.length} member(s) selected.`}
                    </div>
                    <div className="relative">
                      <Search className="absolute left-2.5 top-2.5 text-[var(--text-tertiary)]" size={12} />
                      <input
                        type="text"
                        value={memberSearch}
                        onChange={(e) => setMemberSearch(e.target.value)}
                        placeholder="Filter list..."
                        className="w-full bg-[var(--bg-surface-2)] border border-[var(--border)] rounded-lg pl-8 pr-3 py-1.5 text-xs text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)] transition-all"
                      />
                    </div>
                    {dirLoading ? (
                      <div className="flex justify-center py-6">
                        <GSpinner size="md" />
                      </div>
                    ) : (
                      <div className="flex flex-col gap-1.5 max-h-[380px] overflow-y-auto pr-1">
                        {filteredDirectoryForPanel.map((member) => {
                          const isSelected = targetIds.includes(member.id);
                          return (
                            <div
                              key={member.id}
                              onClick={() => toggleMemberSelection(member.id)}
                              className={`flex items-center justify-between p-2 rounded-lg border transition-all cursor-pointer ${
                                isSelected
                                  ? 'bg-[var(--accent)]/10 border-[var(--accent)]'
                                  : 'bg-[var(--bg-surface-2)]/40 border-[var(--border)] hover:bg-[var(--bg-surface-3)]'
                              }`}
                            >
                              <div className="flex items-center gap-2 min-w-0">
                                <GAvatar size="xs" name={member.name} src={member.avatarUrl} />
                                <div className="flex flex-col min-w-0">
                                  <span className="text-xs font-semibold text-[var(--text-primary)] truncate">{member.name}</span>
                                  <span className="text-[9px] text-[var(--text-tertiary)] font-mono truncate">{member.email}</span>
                                </div>
                              </div>
                              <div className={`w-4 h-4 rounded border flex-shrink-0 flex items-center justify-center transition-all ${
                                isSelected ? 'bg-[var(--accent)] border-[var(--accent)]' : 'border-[var(--border)] bg-[var(--bg-surface-2)]'
                              }`}>
                                {isSelected && <Check size={10} className="text-white" />}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </GCard>
                )}
              </div>

            </div>

          </div>
        </main>
      </div>
    </div>
  );
}
