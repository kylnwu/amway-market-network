const API_BASE = (import.meta.env.VITE_API_BASE as string | undefined) || '/api';

export class ApiError extends Error {
  code: string;
  status: number;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
  }
}

export interface Member {
  id: string;
  nickname: string;
  phone: string;
  gender: string;
  avatar: string;
  wechat: string;
  city: string;
  joined_at: string;
  rank: string;
  rank_name: string;
  rank_color: string;
  sponsor: string;
  parent: string;
  birth_order: number;
  order_index: number;
  state: string;
  is_root: boolean;
  must_change_password: boolean;
  note?: string;
}

export interface TreeNode {
  id: string;
  parentId: string | null;
  orderIndex: number;
  isRoot: boolean;
  nickname: string;
  rank: string;
  rankName: string;
  rankColor: string;
  state: string;
  descendants: number;
}

export interface TreeData {
  viewer: Member;
  nodes: TreeNode[];
  rootId: string;
}

export interface InviteLink {
  id: string;
  token: string;
  expires_at: string;
  revoked_at?: string;
  status: string;
  use_count?: number;
  last_used_at?: string;
}

export interface AdminInviteLink extends InviteLink {
  creator: string;
  creator_nickname: string;
  revoke_reason?: string;
}

export interface InviteRegistration {
  id: string;
  nickname: string;
  joined_at: string;
  created: string;
}

export interface Notification {
  id: string;
  type: string;
  title: string;
  body: string;
  payload: Record<string, unknown>;
  read_at: string;
  created: string;
}

export interface AdminSession {
  id: string;
  username: string;
  role: string;
}

export interface SearchResult {
  id: string;
  nickname: string;
  rank_name: string;
  rank_color: string;
  state: string;
  is_root: boolean;
}

export interface Rank {
  id: string;
  name: string;
  color: string;
  sort_order: number;
  member_count?: number;
}

export interface AuditLog {
  id: string;
  actor_type: string;
  actor_id: string;
  actor_label: string;
  action: string;
  target_type: string;
  target_id: string;
  target_label: string;
  before: Record<string, unknown>;
  after: Record<string, unknown>;
  created: string;
}

export interface ProfilePayload {
  nickname: string;
  gender: string;
  phone?: string;
  wechat: string;
  city: string;
  joined_at: string;
  rank: string;
  note: string;
}

export interface DeletionRequest {
  id: string;
  requester: string;
  target: string;
  status: string;
  requested_at: string;
  grace_days: number;
  grace_started_at: string;
  deadline_at: string;
  resolved_at: string;
  resolved_by: string;
  requester_nickname?: string;
  target_nickname?: string;
}

function getToken(): string | null {
  return localStorage.getItem('amway-tree-token');
}

export function setToken(token: string | null): void {
  if (token) localStorage.setItem('amway-tree-token', token);
  else localStorage.removeItem('amway-tree-token');
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers);
  headers.set('Content-Type', 'application/json');
  const token = getToken();
  if (token) headers.set('Authorization', token);

  const response = await fetch(`${API_BASE}${path}`, { ...options, headers });
  let payload: unknown = null;
  try {
    payload = await response.json();
  } catch {
    // non-json response
  }

  if (!response.ok) {
    const err = payload as { error?: { code?: string; message?: string }; message?: string } | null;
    throw new ApiError(
      response.status,
      err?.error?.code || 'REQUEST_FAILED',
      err?.error?.message || err?.message || '请求失败',
    );
  }

  const body = payload as { ok: boolean; data: T; error?: { code: string; message: string } };
  if (body && body.ok === false) {
    throw new ApiError(response.status, body.error?.code || 'REQUEST_FAILED', body.error?.message || '请求失败');
  }
  return body.data;
}

async function upload<T>(path: string, file: File): Promise<T> {
  const headers = new Headers();
  const token = getToken();
  if (token) headers.set('Authorization', token);
  const body = new FormData();
  body.append('file', file);
  const response = await fetch(`${API_BASE}${path}`, { method: 'POST', headers, body });
  let payload: unknown = null;
  try {
    payload = await response.json();
  } catch {
    // non-json response
  }
  if (!response.ok) {
    const err = payload as { error?: { code?: string; message?: string }; message?: string } | null;
    throw new ApiError(
      response.status,
      err?.error?.code || 'REQUEST_FAILED',
      err?.error?.message || err?.message || '上传失败',
    );
  }
  const data = payload as { ok: boolean; data: T };
  return data.data;
}

export const api = {
  loginMember(phone: string, password: string) {
    return request<{ token: string; member: Member }>('/auth/member/login', {
      method: 'POST',
      body: JSON.stringify({ phone, password }),
    });
  },
  loginAdmin(username: string, password: string) {
    return request<{ token: string; admin: AdminSession }>('/auth/admin/login', {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    });
  },
  register(payload: {
    token: string;
    nickname: string;
    phone: string;
    password: string;
    gender: string;
    wechat?: string;
    city?: string;
  }) {
    return request<{ token: string; member: Member }>('/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  me() {
    return request<{ member: Member }>('/me');
  },
  uploadAvatar(file: File) {
    return upload<{ member: Member }>('/me/avatar', file);
  },
  adminUploadAvatar(id: string, file: File) {
    return upload<{ member: Member }>(`/admin/members/${id}/avatar`, file);
  },
  changePassword(oldPassword: string, newPassword: string) {
    return request<{ token: string }>('/auth/change-password', {
      method: 'POST',
      body: JSON.stringify({ old_password: oldPassword, new_password: newPassword }),
    });
  },
  logout() {
    return request<{ logged_out: boolean }>('/auth/logout', { method: 'POST' });
  },
  tree() {
    return request<TreeData>('/me/tree');
  },
  node(id: string) {
    return request<Record<string, unknown>>(`/nodes/${id}`);
  },
  ranks() {
    return request<{ ranks: Rank[] }>('/ranks');
  },
  updateMe(payload: ProfilePayload) {
    return request<{ member: Member }>('/me', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },
  inviteLinks() {
    return request<{ links: InviteLink[]; active: number }>('/invite-links');
  },
  createInviteLink() {
    return request<{ link: InviteLink }>('/invite-links', { method: 'POST' });
  },
  revokeInviteLink(id: string) {
    return request<{ revoked: boolean }>(`/invite-links/${id}`, { method: 'DELETE' });
  },
  inviteLinkRegistrations(id: string) {
    return request<{ registrations: InviteRegistration[]; count: number }>(
      `/invite-links/${id}/registrations`,
    );
  },
  notifications() {
    return request<{ notifications: Notification[]; unread: number }>('/me/notifications');
  },
  markNotificationRead(id: string) {
    return request<{ notification: Notification }>(`/me/notifications/${id}/read`, {
      method: 'PATCH',
    });
  },
  markAllNotificationsRead() {
    return request<{ changed: number }>('/me/notifications/read-all', { method: 'POST' });
  },
  search(q: string) {
    return request<{ results: SearchResult[] }>(`/search?q=${encodeURIComponent(q)}`);
  },
  createDeletionRequest(targetId: string) {
    return request<{ request: DeletionRequest }>('/deletion-requests', {
      method: 'POST',
      body: JSON.stringify({ target_id: targetId }),
    });
  },
  deletionRequests() {
    return request<{ outgoing: DeletionRequest[]; incoming: DeletionRequest[] }>('/deletion-requests');
  },
  respondDeletion(id: string, action: 'agree' | 'grace' | 'reject', graceDays?: number) {
    return request<{ request: DeletionRequest }>(`/deletion-requests/${id}/respond`, {
      method: 'POST',
      body: JSON.stringify({ action, grace_days: graceDays }),
    });
  },
  withdrawDeletion(id: string) {
    return request<{ request: DeletionRequest }>(`/deletion-requests/${id}/withdraw`, { method: 'POST' });
  },
  adminRoot(payload: { nickname: string; phone: string; password: string; gender: string }) {
    return request<{ member: Member }>('/admin/root', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  adminTree() {
    return request<{ nodes: TreeNode[]; rootId: string }>('/admin/tree');
  },
  adminMembers() {
    return request<{ members: Member[] }>('/admin/members');
  },
  adminRecycle() {
    return request<{ members: (Member & { deleted_at?: string; deleted_by?: string })[] }>('/admin/recycle');
  },
  adminDeletionRequests() {
    return request<{ requests: DeletionRequest[] }>('/admin/deletion-requests');
  },
  adminRejectDeletion(id: string) {
    return request<{ request: DeletionRequest }>(`/admin/deletion-requests/${id}/reject`, {
      method: 'POST',
    });
  },
  adminForceDelete(id: string) {
    return request<{ deleted: boolean }>(`/admin/members/${id}/force-delete`, { method: 'POST' });
  },
  adminRestore(id: string) {
    return request<{ member: Member }>(`/admin/members/${id}/restore`, { method: 'POST' });
  },
  adminSweep() {
    return request<{ processed: number }>('/admin/deletion-sweep', { method: 'POST' });
  },
  adminResetPassword(id: string) {
    return request<{ temporary_password: string }>(`/admin/members/${id}/reset-password`, {
      method: 'POST',
    });
  },
  adminUpdateMember(id: string, payload: ProfilePayload) {
    return request<{ member: Member }>(`/admin/members/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },
  adminRanks() {
    return request<{ ranks: Rank[]; default_rank_id: string }>('/admin/ranks');
  },
  adminSettings() {
    return request<{ default_rank_id: string; default_rank: { id: string; name: string; color: string } }>(
      '/admin/settings',
    );
  },
  adminUpdateSettings(defaultRankId: string) {
    return request<{ default_rank_id: string }>('/admin/settings', {
      method: 'PATCH',
      body: JSON.stringify({ default_rank_id: defaultRankId }),
    });
  },
  adminInviteLinks() {
    return request<{ links: AdminInviteLink[]; active: number }>('/admin/invite-links');
  },
  adminRevokeInviteLink(id: string) {
    return request<{ revoked: boolean }>(`/admin/invite-links/${id}`, { method: 'DELETE' });
  },
  adminRankCreate(payload: { name: string; color: string; sort_order?: number }) {
    return request<{ rank: Rank }>('/admin/ranks', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  adminRankUpdate(id: string, payload: { name: string; color: string; sort_order?: number }) {
    return request<{ rank: Rank }>(`/admin/ranks/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },
  adminRankDelete(id: string, replacementId: string) {
    return request<{ deleted: boolean; affected: number }>(
      `/admin/ranks/${id}?replacement_id=${encodeURIComponent(replacementId)}`,
      { method: 'DELETE' },
    );
  },
  adminAudit(params: { limit?: number; offset?: number; action?: string } = {}) {
    const qs = new URLSearchParams();
    if (params.limit) qs.set('limit', String(params.limit));
    if (params.offset) qs.set('offset', String(params.offset));
    if (params.action) qs.set('action', params.action);
    return request<{ logs: AuditLog[]; limit: number; offset: number; has_more: boolean }>(
      `/admin/audit?${qs.toString()}`,
    );
  },
  adminCreateNode(payload: {
    parent_id: string;
    nickname: string;
    phone: string;
    password: string;
    gender: string;
  }) {
    return request<{ member: Member }>('/admin/nodes', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
};
