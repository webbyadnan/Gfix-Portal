// Shared TypeScript types — import from here, not from API files.

export type Role = 'CEO' | 'MD' | 'LEADER' | 'TEAM';
export type TaskStatus = 'TODO' | 'IN_PROGRESS' | 'PENDING_APPROVAL' | 'DONE' | 'OVERDUE' | 'CANCELLED';
export type AttendanceStatus = 'PRESENT' | 'ABSENT' | 'LATE' | 'HALF_DAY';
export type ReviewStatus = 'PENDING' | 'COMPLETED';

export interface User {
  id: string;
  email: string;
  name: string;
  role: Role;
  avatarUrl?: string;
  departmentId?: string;
  isActive: boolean;
  createdAt: string;
}

export interface Department {
  id: string;
  name: string;
  description?: string;
  createdAt: string;
}

export interface Task {
  id: string;
  title: string;
  description?: string;
  status: TaskStatus;
  priority: 1 | 2 | 3 | 4;
  points: number;
  dueDate?: string;
  submittedAt?: string | null;
  assignedAt?: string | null;
  cancelReason?: string | null;
  cancelledAt?: string | null;
  departmentId?: string;
  assigneeId?: string | null;
  createdById?: string;
  assignee?: Pick<User, 'id' | 'name' | 'avatarUrl'> & {
    role?: string;
    isCoLeader?: boolean;
    isOM?: boolean;
    isSubOM?: boolean;
    isSupportAgent?: boolean;
  };
  createdBy?: Pick<User, 'id' | 'name' | 'avatarUrl'> & {
    role?: string;
    isCoLeader?: boolean;
    isOM?: boolean;
    isSubOM?: boolean;
    isSupportAgent?: boolean;
  };
  createdAt: string;
  updatedAt: string;
  comments?: TaskComment[];
  attachments?: TaskAttachment[];
}

export interface TaskAttachment {
  id: string;
  taskId: string;
  fileName: string;
  fileUrl?: string;
  driveLink?: string;
  fileSize?: number;
  uploadedAt: string;
  uploadedById?: string | null;
  uploadedBy?: Pick<User, 'id' | 'name' | 'avatarUrl'> | null;
}

export interface TaskComment {
  id: string;
  taskId: string;
  authorId: string;
  author?: Pick<User, 'id' | 'name' | 'avatarUrl'>;
  body: string;
  createdAt: string;
  replyToId?: string | null;
  reactions?: Record<string, string[]> | null;
}

export interface Attendance {
  id: string;
  userId: string;
  date: string;
  checkIn?: string;
  checkOut?: string;
  status: AttendanceStatus;
  note?: string;
}

export interface Announcement {
  id: string;
  title: string;
  body: string;
  isPinned: boolean;
  departmentId?: string;
  authorId: string;
  createdAt: string;
  updatedAt: string;
}

export interface Review {
  id: string;
  reviewerId: string;
  revieweeId: string;
  reviewee?: Pick<User, 'id' | 'name' | 'avatarUrl'>;
  period: string;
  score?: number;
  notes?: string;
  status: ReviewStatus;
}

export interface ChatChannel {
  id: string;
  name: string;
  departmentId?: string;
  isPrivate: boolean;
  createdAt: string;
}

export interface ChatMessage {
  id: string;
  channelId: string;
  authorId: string;
  author?: Pick<User, 'id' | 'name' | 'avatarUrl'>;
  body: string;
  fileUrl?: string;
  createdAt: string;
}

// Auth
export interface AuthUser {
  id: string;
  email: string;
  name: string;
  role: Role;
  departmentId?: string;
  avatarUrl?: string;
  isOM?: boolean;
  isSubOM?: boolean;
  /** Support queue only. Grants no access to the Operations section. */
  isSupportAgent?: boolean;
  /** Task-only leader powers (assign, approve/reject, change status), scoped to this user's own department. */
  isCoLeader?: boolean;
  notificationsEnabled?: boolean;
  /** Time display preference: "auto" follows the device, "12"/"24" force a clock. */
  timeFormat?: 'auto' | '12' | '24';
}

export interface LoginResponse {
  token: string;
  user: AuthUser;
}

// API wrapper
export interface ApiError {
  message: string;
  status?: number;
}

// Pagination
export interface TaskCounts {
  all: number;
  todo: number;
  inProgress: number;
  pendingApproval: number;
  done: number;
  overdue: number;
  cancelled?: number;
}

export interface Paginated<T> {
  data: T[];
  total: number;
  page: number;
  pageSize: number;
  doneCount?: number;
  counts?: TaskCounts;
  expoCount?: number;
}
