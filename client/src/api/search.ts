import { apiClient } from './client';

export interface SearchTask {
  id: string;
  title: string;
  status: string;
  priority: number;
  assignee: { id: string; name: string } | null;
}
export interface SearchProject {
  id: string;
  title: string;
  status: string;
  progress: number;
  leader: { id: string; name: string } | null;
}
export interface SearchPerson {
  id: string;
  name: string;
  avatarUrl: string | null;
  role: string;
  department: { name: string; color: string } | null;
}
export interface SearchResults {
  tasks: SearchTask[];
  projects: SearchProject[];
  people: SearchPerson[];
}

export const searchApi = {
  query: async (q: string): Promise<SearchResults> => {
    if (!q || q.trim().length < 2) return { tasks: [], projects: [], people: [] };
    const { data } = await apiClient.get<SearchResults>('/api/search', { params: { q } });
    return data;
  },
};
