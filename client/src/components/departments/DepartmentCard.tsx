import { useEffect, useRef, useState } from 'react';
import type { CSSProperties, KeyboardEvent, MouseEvent } from 'react';
import { MoreHorizontal, Pencil, Trash2, UserPlus } from 'lucide-react';
import type { CeoDepartmentListItem } from '../../api/ceoDepartments';
import { GAvatar } from '../ui/GAvatar';
import DepartmentIcon from '../ui/GDepartmentIcon';
import { Skeleton } from '../ui/Skeleton';
import './DepartmentCard.css';

export interface DepartmentCardProps {
  department: CeoDepartmentListItem;
  /** Resolved, distinct approved accent for this card. */
  accent: string;
  /** Only CEO/MD may edit or delete departments. */
  canManage: boolean;
  onOpen: (department: CeoDepartmentListItem) => void;
  onAddMembers: (department: CeoDepartmentListItem) => void;
  onEdit: (department: CeoDepartmentListItem) => void;
  onDelete: (department: CeoDepartmentListItem) => void;
}

export function DepartmentCard({
  department: dept,
  accent,
  canManage,
  onOpen,
  onAddMembers,
  onEdit,
  onDelete,
}: DepartmentCardProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const menuButtonRef = useRef<HTMLButtonElement>(null);

  const memberCount = typeof dept.memberCount === 'number' ? dept.memberCount : 0;
  const safeMemberAvatars = Array.isArray(dept.memberAvatars) ? dept.memberAvatars : [];
  const isEmpty = memberCount === 0 && !dept.lead;
  const previewMembers = safeMemberAvatars.slice(0, 4);
  const extraMembers = Math.max(0, memberCount - previewMembers.length);

  useEffect(() => {
    if (!menuOpen) return;

    const handlePointerDown = (event: PointerEvent) => {
      if (!menuRef.current?.contains(event.target as Node)) {
        setMenuOpen(false);
      }
    };
    const handleKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMenuOpen(false);
        menuButtonRef.current?.focus();
      }
    };

    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [menuOpen]);

  const handleCardKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (event.target !== event.currentTarget) return;
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      onOpen(dept);
    }
  };

  const stop = (event: MouseEvent) => event.stopPropagation();

  return (
    <article
      className={`dpr-card${isEmpty ? ' dpr-card--empty' : ''}${menuOpen ? ' dpr-card--menu-open' : ''}`}
      style={{ '--dept-accent': accent } as CSSProperties}
      role="link"
      tabIndex={0}
      aria-label={`Open ${dept.name} department`}
      onClick={() => onOpen(dept)}
      onKeyDown={handleCardKeyDown}
      id={`dept-card-${dept.id}`}
    >
      <span className="dpr-card__strip" aria-hidden="true" />

      <div className="dpr-card__body">
        <div className="dpr-card__top">
          <span className="dpr-card__icon" aria-hidden="true">
            <DepartmentIcon name={dept.name} size={19} />
          </span>

          <div className="dpr-card__heading">
            <div className="dpr-card__name" title={dept.name}>{dept.name}</div>
          </div>

          {canManage && (
            <div className="dpr-card__menu" ref={menuRef} onClick={stop}>
              <button
                ref={menuButtonRef}
                type="button"
                className="dpr-card__menu-btn"
                aria-label={`Actions for ${dept.name}`}
                aria-haspopup="menu"
                aria-expanded={menuOpen}
                title="Department actions"
                onClick={() => setMenuOpen((open) => !open)}
              >
                <MoreHorizontal size={16} />
              </button>

              {menuOpen && (
                <div className="dpr-card__menu-list" role="menu" aria-label={`${dept.name} actions`}>
                  <button
                    type="button"
                    role="menuitem"
                    className="dpr-card__menu-item"
                    onClick={() => {
                      setMenuOpen(false);
                      onEdit(dept);
                    }}
                  >
                    <Pencil size={13} /> Edit
                  </button>
                  <div className="dpr-card__menu-sep" role="separator" />
                  <button
                    type="button"
                    role="menuitem"
                    className="dpr-card__menu-item dpr-card__menu-item--danger"
                    onClick={() => {
                      setMenuOpen(false);
                      onDelete(dept);
                    }}
                  >
                    <Trash2 size={13} /> Delete
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        {isEmpty ? (
          <div className="dpr-card__empty">
            <p className="dpr-card__empty-text">No members yet</p>
            <button
              type="button"
              className="dpr-card__empty-btn"
              onClick={(event) => {
                event.stopPropagation();
                onAddMembers(dept);
              }}
            >
              <UserPlus size={13} /> Add members
            </button>
          </div>
        ) : (
          <>
            <div className="dpr-card__head">
              {dept.lead ? (
                <>
                  <GAvatar size="xs" name={dept.lead.name} src={dept.lead.avatarUrl} />
                  <span className="dpr-card__head-name" title={`Department head: ${dept.lead.name}`}>
                    {dept.lead.name}
                  </span>
                </>
              ) : (
                <>
                  <span className="dpr-card__head-none">No head assigned</span>
                  <button
                    type="button"
                    className="dpr-card__text-btn"
                    onClick={(event) => {
                      event.stopPropagation();
                      onOpen(dept);
                    }}
                  >
                    Assign head
                  </button>
                </>
              )}
            </div>

            <div className="dpr-card__members">
              {previewMembers.length > 0 && (
                <div className="dpr-card__avatar-stack">
                  {previewMembers.map((member) => (
                    <span key={member.id} className="dpr-card__avatar" title={member.name}>
                      <GAvatar size="xs" name={member.name} src={member.avatarUrl} />
                    </span>
                  ))}
                  {extraMembers > 0 && (
                    <span
                      className="dpr-card__avatar-more"
                      title={`${extraMembers} more member${extraMembers === 1 ? '' : 's'}`}
                    >
                      +{extraMembers}
                    </span>
                  )}
                </div>
              )}
              <span className="dpr-card__member-count">
                <strong>{memberCount}</strong> {memberCount === 1 ? 'member' : 'members'}
              </span>
            </div>
          </>
        )}

        <div className="dpr-card__spacer" aria-hidden="true" />

        <div className="dpr-card__stats">
          <div className="dpr-card__stat">
            <span className="dpr-card__stat-value">{dept.activeProjectCount ?? 0}</span>
            <span className="dpr-card__stat-label">Active projects</span>
          </div>
          <div className="dpr-card__stat">
            <span className="dpr-card__stat-value">{dept.openTaskCount ?? 0}</span>
            <span className="dpr-card__stat-label">Open tasks</span>
          </div>
        </div>
      </div>
    </article>
  );
}

export function DepartmentCardSkeleton({ count = 6 }: { count?: number }) {
  return (
    <div className="dpr-grid" aria-hidden="true">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="dpr-card dpr-card--skeleton">
          <span className="dpr-card__strip dpr-card__strip--skeleton" />
          <div className="dpr-card__body">
            <div className="dpr-card__top">
              <Skeleton width={40} height={40} className="skeleton--rounded" />
              <div className="dpr-card__heading dpr-card__heading--skeleton">
                <Skeleton width="70%" height={13} />
                <Skeleton width="40%" height={10} />
              </div>
            </div>
            <div className="dpr-card__skeleton-row">
              <Skeleton width="52%" height={12} />
            </div>
            <div className="dpr-card__members">
              <div className="dpr-card__avatar-stack">
                {Array.from({ length: 4 }).map((_, j) => (
                  <span key={j} className="dpr-card__avatar">
                    <Skeleton width={20} height={20} circle />
                  </span>
                ))}
              </div>
              <Skeleton width={62} height={10} />
            </div>
            <div className="dpr-card__spacer" />
            <div className="dpr-card__stats">
              <div className="dpr-card__stat">
                <Skeleton width={26} height={16} />
                <Skeleton width={76} height={10} />
              </div>
              <div className="dpr-card__stat">
                <Skeleton width={26} height={16} />
                <Skeleton width={58} height={10} />
              </div>
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}
