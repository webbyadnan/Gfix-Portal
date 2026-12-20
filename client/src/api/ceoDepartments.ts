import { apiClient } from './client';

export interface CeoDepartmentHead {
  id: string;
  name: string;
  avatarUrl: string | null;
}

export interface CeoDepartmentMemberAvatar {
  id: string;
  name: string;
  avatarUrl: string | null;
}

export interface CeoDepartmentListItem {
  id: string;
  name: string;
  color: string;
  lead: CeoDepartmentHead | null;
  /** Legacy display fallback ("Unassigned" when no lead). */
  leadName: string;
  memberCount: number;
  /** Up to 4 active TEAM/LEADER members for the avatar stack. */
  memberAvatars: CeoDepartmentMemberAvatar[];
  activeProjectCount: number;
  openTaskCount: number;
}

/**
 * Shape returned by older API deployments (before the Departments redesign).
 * Kept optional so the UI degrades gracefully while a backend rollout is
 * still pending instead of crashing on missing arrays/counts.
 */
interface RawCeoDepartment extends Partial<CeoDepartmentListItem> {
  id: string;
  name: string;
  color: string;
  leadName?: string;
}

function normalizeDepartment(raw: RawCeoDepartment): CeoDepartmentListItem {
  const rawLeadName = typeof raw.leadName === 'string' ? raw.leadName.trim() : '';
  const legacyLeadName =
    rawLeadName && rawLeadName !== 'Unassigned' && rawLeadName !== 'No head assigned'
      ? rawLeadName
      : null;
  const lead: CeoDepartmentHead | null =
    raw.lead && raw.lead.name
      ? raw.lead
      : legacyLeadName
        ? { id: `legacy-${raw.id}`, name: legacyLeadName, avatarUrl: null }
        : null;
  const memberAvatars = Array.isArray(raw.memberAvatars) ? raw.memberAvatars.slice(0, 4) : [];
  const memberCount =
    typeof raw.memberCount === 'number' ? raw.memberCount : memberAvatars.length;

  return {
    id: raw.id,
    name: raw.name,
    color: raw.color,
    lead,
    leadName: rawLeadName || lead?.name || 'Unassigned',
    memberCount,
    memberAvatars,
    activeProjectCount: typeof raw.activeProjectCount === 'number' ? raw.activeProjectCount : 0,
    openTaskCount: typeof raw.openTaskCount === 'number' ? raw.openTaskCount : 0,
  };
}

export const ceoDepartmentsApi = {
  getDepartments: async (): Promise<CeoDepartmentListItem[]> => {
    const { data } = await apiClient.get<RawCeoDepartment[]>('/api/ceo/departments');
    return Array.isArray(data) ? data.map(normalizeDepartment) : [];
  },

  createDepartment: async (name: string, color?: string): Promise<void> => {
    await apiClient.post('/api/ceo/departments', { name, color });
  },

  updateDepartment: async (id: string, payload: { name?: string; color?: string }): Promise<void> => {
    await apiClient.patch(`/api/ceo/departments/${id}`, payload);
  },

  deleteDepartment: async (id: string): Promise<void> => {
    await apiClient.delete(`/api/ceo/departments/${id}`);
  },
};
