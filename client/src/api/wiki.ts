import { apiClient } from "./client";

export interface WikiCategory {
  id: string;
  name: string;
  icon: string | null;
  color: string;
  createdAt: string;
  _count?: { pages: number };
}

export interface WikiAuthor {
  id: string;
  name: string;
  avatarUrl: string | null;
  role?: string;
}

export interface WikiPageSummary {
  id: string;
  title: string;
  slug: string;
  excerpt: string | null;
  status: "DRAFT" | "PUBLISHED";
  isPinned: boolean;
  viewCount: number;
  version: number;
  tags: string[];
  createdAt: string;
  updatedAt: string;
  categoryId: string | null;
  category: WikiCategory | null;
  author: WikiAuthor;
}

export interface WikiPageFull extends WikiPageSummary {
  content: string;
  history: {
    id: string;
    version: number;
    createdAt: string;
    editor: WikiAuthor;
  }[];
}

export interface WikiHistoryEntry {
  id: string;
  pageId: string;
  content: string;
  editedBy: string;
  version: number;
  createdAt: string;
  editor: WikiAuthor;
}

export const wikiApi = {
  // Categories
  getCategories: () =>
    apiClient.get<WikiCategory[]>("/api/wiki/categories"),

  createCategory: (data: { name: string; icon?: string; color?: string }) =>
    apiClient.post<WikiCategory>("/api/wiki/categories", data),

  deleteCategory: (id: string) =>
    apiClient.delete<{ success: boolean }>(`/api/wiki/categories/${id}`),

  // Pages — list
  getPages: (params?: {
    categoryId?: string;
    status?: string;
    search?: string;
    tag?: string;
    pinned?: boolean;
    page?: number;
    pageSize?: number;
  }) =>
    apiClient.get<{ data: WikiPageSummary[]; total: number; page: number; pageSize: number }>(
      "/api/wiki/pages",
      { params }
    ),

  // Pages — single
  getPageBySlug: (slug: string) =>
    apiClient.get<WikiPageFull>(`/api/wiki/pages/${slug}`),

  // Pages — CRUD
  createPage: (data: {
    title: string;
    content: string;
    categoryId?: string;
    status?: string;
    isPinned?: boolean;
    tags?: string[];
  }) => apiClient.post<WikiPageFull>("/api/wiki/pages", data),

  updatePage: (
    id: string,
    data: {
      title?: string;
      content?: string;
      categoryId?: string | null;
      status?: string;
      isPinned?: boolean;
      tags?: string[];
    }
  ) => apiClient.patch<WikiPageFull>(`/api/wiki/pages/${id}`, data),

  deletePage: (id: string) =>
    apiClient.delete<{ success: boolean }>(`/api/wiki/pages/${id}`),

  // Pin toggle
  togglePin: (id: string) =>
    apiClient.patch<{ id: string; isPinned: boolean }>(`/api/wiki/pages/${id}/pin`, {}),

  // History
  getHistory: (id: string) =>
    apiClient.get<WikiHistoryEntry[]>(`/api/wiki/pages/${id}/history`),

  restoreVersion: (id: string, version: number) =>
    apiClient.post<WikiPageFull>(`/api/wiki/pages/${id}/restore/${version}`, {}),
};
