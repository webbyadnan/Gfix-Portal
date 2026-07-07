import { useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft } from 'lucide-react';
import Sidebar from '../../components/layout/Sidebar';
import Topbar from '../../components/layout/Topbar';
import { useAppMutation } from '../../hooks/useAppMutation';
import { ceoDepartmentDetailApi, type CeoDepartmentMember } from '../../api/ceoDepartmentDetail';
import { GAvatar } from '../../components/ui/GAvatar';
import { GSpinner } from '../../components/ui/GSpinner';
import '../phase6.css';
import '../tasks.css';

export default function CeoDepartmentDetail() {
  const { id }          = useParams<{ id: string }>();
  const navigate        = useNavigate();
  const queryClient     = useQueryClient();

  const [leadCandidate, setLeadCandidate] = useState<CeoDepartmentMember | null>(null);

  const { data: dept, isLoading, error } = useQuery({
    queryKey: ['ceo', 'departments', id],
    queryFn:  () => ceoDepartmentDetailApi.getDepartmentDetail(id!),
    enabled:  !!id,
  });

  const assignLeadMutation = useAppMutation({
    mutationFn: (userId: string) => ceoDepartmentDetailApi.assignLead(id!, userId),
    successMessage: 'Lead assigned!',
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['ceo', 'departments', id] });
      setLeadCandidate(null);
    },
  });

  const currentLead = dept?.members.find(m => m.name === dept.leadName);

  return (
    <div className="app-shell">
      <Sidebar />
      <div className="main-content">
        <Topbar title="Department Detail" />
        <main className="page-area">
          <div className="p6-page p6-page--wide">

            {/* Back */}
            <button className="ann-detail__back" onClick={() => navigate('/ceo/departments')}
              style={{ background: 'none', border: 'none', padding: 0, cursor: 'pointer', alignSelf: 'flex-start' }}>
              <ArrowLeft size={13} /> Back to departments
            </button>

            {isLoading && <div style={{ display: 'flex', justifyContent: 'center', padding: 48 }}><GSpinner size="md" /></div>}
            {(error || (!isLoading && !dept)) && (
              <div style={{ color: 'var(--danger)', fontSize: 13, background: 'rgba(255,92,92,.08)', border: '1px solid rgba(255,92,92,.25)', borderRadius: 8, padding: '12px 16px' }}>
                Department not found or access denied.
              </div>
            )}

            {dept && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>

                {/* Top: dept info card */}
                <div className="dept-detail-card">
                  <div className="dept-detail-card__swatch" style={{ background: dept.color ?? 'var(--accent)' }} />
                  <div className="dept-detail-card__body">
                    <div className="dept-detail-card__name">{dept.name}</div>
                    <div className="dept-detail-card__meta">
                      <span><strong>Lead:</strong> {dept.leadName || 'Unassigned'}</span>
                      <span>&middot;</span>
                      <span>{dept.members.length} member{dept.members.length !== 1 ? 's' : ''}</span>
                    </div>
                  </div>
                </div>

                {/* Bottom: member list */}
                <div style={{ background: 'var(--bg-surface)', border: '1px solid var(--border)', borderRadius: 'var(--radius-md)', overflow: 'hidden' }}>
                  <div style={{ padding: '12px 16px', borderBottom: '1px solid var(--border)', fontSize: 11, fontWeight: 700, letterSpacing: '0.07em', textTransform: 'uppercase', color: 'var(--text-tertiary)', fontFamily: 'var(--font-sans)' }}>
                    Members
                  </div>
                  <div className="dept-member-list">
                    {dept.members.map(m => {
                      const isLead = m.name === dept.leadName;
                      return (
                        <div key={m.id} className={`dept-member-row${isLead ? ' dept-member-row--lead' : ''}`} id={`dept-member-${m.id}`}>
                          <GAvatar src={m.avatarUrl} name={m.name} size="sm" />
                          <div className="dept-member-row__info">
                            <div className="dept-member-row__name">{m.name}</div>
                            <div className="dept-member-row__role">{isLead ? 'Department Lead' : m.role}</div>
                          </div>
                          {m.role === 'TEAM' && !isLead && (
                            <button
                              id={`btn-make-lead-${m.id}`}
                              className="tasks-btn tasks-btn--ghost"
                              style={{ width: 'auto', height: 26, fontSize: 11, flexShrink: 0 }}
                              onClick={() => setLeadCandidate(m)}
                            >
                              Make Lead
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}
          </div>
        </main>
      </div>

      {/* Confirm Make Lead modal */}
      {leadCandidate && (
        <div className="p7-modal-overlay" onClick={() => setLeadCandidate(null)}>
          <div className="p7-modal" onClick={e => e.stopPropagation()}>
            <h3 className="p7-modal__title">Assign Department Lead</h3>
            <p className="p7-modal__sub">
              Assign <strong style={{ color: 'var(--text-primary)' }}>{leadCandidate.name}</strong> as the lead for <strong style={{ color: 'var(--text-primary)' }}>{dept?.name}</strong>? The current lead will be demoted to team member.
            </p>
            <div className="p7-modal__footer">
              <button type="button" className="tasks-btn tasks-btn--ghost" style={{ width: 'auto' }} onClick={() => setLeadCandidate(null)}>Cancel</button>
              <button
                type="button"
                className="tasks-btn tasks-btn--primary"
                style={{ width: 'auto' }}
                disabled={assignLeadMutation.isPending}
                onClick={() => assignLeadMutation.mutate(leadCandidate.id)}
              >
                {assignLeadMutation.isPending ? 'Assigning…' : 'Confirm'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
