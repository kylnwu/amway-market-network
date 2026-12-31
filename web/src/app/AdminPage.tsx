import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  Background,
  BackgroundVariant,
  Controls,
  MiniMap,
  ReactFlow,
  type Edge,
  type ReactFlowInstance,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import {
  api,
  ApiError,
  setToken,
  type AdminInviteLink,
  type DeletionRequest,
  type Member,
  type ProfilePayload,
  type Rank,
  type TreeNode,
  type AuditLog,
} from '../api/client';
import { BranchEdge } from '../features/tree/BranchEdge';
import { MemberNode, type MemberNodeType } from '../features/tree/MemberNode';
import type { LayoutNode, LayoutResult } from '../features/tree/layout';
import { useTreeLayout } from '../features/tree/useTreeLayout';
import { ProfileModal } from './ProfileModal';
import { PasswordModal } from './PasswordModal';
import {
  computeCollapse,
  DEFAULT_DEPTH_BUDGET,
  DEFAULT_WIDTH,
  DEPTH_STEP,
  WIDTH_STEP,
  type ExpandState,
} from '../features/tree/collapse';

const nodeTypes = { member: MemberNode };
const edgeTypes = { branch: BranchEdge };
const X_GAP = 104;
const Y_GAP = 132;
const ADMIN_EXPAND_KEY = 'amway-admin:expand';
const EMPTY_LAYOUT_NODES: LayoutNode[] = [];

type Panel = 'members' | 'recycle' | 'requests' | 'ranks' | 'audit' | 'links';

interface AdminNodeDetail {
  id: string;
  nickname: string;
  phone: string;
  gender: string;
  avatar: string;
  avatar_url: string;
  wechat: string;
  city: string;
  joined_at: string;
  rank: string;
  rank_name: string;
  rank_color: string;
  state: string;
  is_root: boolean;
  parent: string;
  sponsor: string;
  note: string;
}

function shortDate(value: string): string {
  if (!value) return '';
  const date = new Date(value.replace(' ', 'T'));
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString('zh-CN');
}

function stateLabel(state: string): string {
  switch (state) {
    case 'pending':
      return '待确认删除';
    case 'grace':
      return '暂缓期';
    case 'deleted':
      return '已删除';
    default:
      return '正常';
  }
}

function requestStatusLabel(status: string, resolvedBy = ''): string {
  switch (status) {
    case 'pending':
      return '待确认';
    case 'grace':
      return '暂缓中';
    case 'agreed':
      return '已同意';
    case 'rejected':
      return resolvedBy.indexOf('admin:') === 0 ? '管理员已拒绝' : '已拒绝';
    case 'withdrawn':
      return '已撤回';
    case 'auto_deleted':
      return '到期自动删除';
    case 'admin_deleted':
      return '管理员删除';
    default:
      return status;
  }
}

function defaultAdminExpand(): ExpandState {
  return { branchBudget: {}, widthCount: {}, ancestorBudget: 9999 };
}

function loadAdminExpand(): ExpandState {
  try {
    const raw = localStorage.getItem(ADMIN_EXPAND_KEY);
    if (!raw) return defaultAdminExpand();
    const parsed = JSON.parse(raw) as Partial<ExpandState>;
    return {
      branchBudget: parsed.branchBudget || {},
      widthCount: parsed.widthCount || {},
      ancestorBudget: 9999,
    };
  } catch {
    return defaultAdminExpand();
  }
}

interface AdminTreeView {
  collapse: ReturnType<typeof computeCollapse>;
  visibleNodes: TreeNode[];
  layoutNodes: LayoutNode[];
}

function buildAdminTreeView(
  nodes: TreeNode[],
  rootId: string,
  expand: ExpandState,
): AdminTreeView {
  const collapse = computeCollapse(nodes, rootId, expand);
  const visibleNodes = nodes.filter((node) => collapse.visible.has(node.id));
  const layoutNodes = visibleNodes.map((node) => ({
    id: node.id,
    parentId: node.id === rootId ? null : node.parentId,
    orderIndex: node.orderIndex,
    isRoot: node.id === rootId,
  }));
  return { collapse, visibleNodes, layoutNodes };
}

function adminTreeToFlow(
  view: AdminTreeView,
  layout: LayoutResult,
  onExpandDepth: (branchId: string) => void,
  onExpandWidth: (nodeId: string) => void,
): { flowNodes: MemberNodeType[]; edges: Edge[] } {
  const { collapse, visibleNodes } = view;

  const flowNodes: MemberNodeType[] = visibleNodes.map((node) => {
    const position = layout.positions[node.id] || { x: 0, y: 0 };
    return {
      id: node.id,
      type: 'member',
      position: { x: position.x * X_GAP, y: position.y * Y_GAP },
      data: {
        nickname: node.nickname,
        rank: node.rankName,
        color: node.rankColor,
        descendants: node.descendants,
        isRoot: node.isRoot,
        state: node.state,
        hiddenDepth: collapse.descendantCollapsed.has(node.id),
        hiddenWidth: collapse.widthCollapsed.get(node.id) ?? 0,
        onExpandDepth: () => {
          const branchId = collapse.branchOf.get(node.id) ?? node.id;
          onExpandDepth(branchId);
        },
        onExpandWidth: () => onExpandWidth(node.id),
      },
      draggable: false,
      connectable: false,
    };
  });

  const edges: Edge[] = visibleNodes
    .filter((node) => node.parentId && collapse.visible.has(node.parentId))
    .map((node) => ({
      id: `${node.parentId}-${node.id}`,
      source: node.parentId as string,
      target: node.id,
      type: 'branch',
      style: { stroke: '#52627a', strokeWidth: 1.1 },
    }));

  return { flowNodes, edges };
}

export function AdminPage() {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [authed, setAuthed] = useState(
    () => Boolean(localStorage.getItem('amway-admin-session')) && Boolean(localStorage.getItem('amway-tree-token')),
  );
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const login = async (event: FormEvent) => {
    event.preventDefault();
    setError('');
    setLoading(true);
    try {
      const result = await api.loginAdmin(username.trim(), password);
      setToken(result.token);
      localStorage.setItem('amway-admin-session', '1');
      setAuthed(true);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '登录失败');
    } finally {
      setLoading(false);
    }
  };

  if (!authed) {
    return (
      <div className="auth-page">
        <div className="auth-glow auth-glow-a" />
        <form className="auth-card" onSubmit={login}>
          <div className="auth-brand">
            <div className="app-brand-mark">盛</div>
            <div>
              <div className="auth-title">管理端</div>
              <div className="auth-sub">安利市场网络图</div>
            </div>
          </div>
          <div className="auth-heading">管理员登录</div>
          <label className="field">
            <span>用户名 / 启动邮箱</span>
            <input value={username} onChange={(e) => setUsername(e.target.value)} required />
          </label>
          <label className="field">
            <span>密码</span>
            <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required />
          </label>
          {error && <div className="form-error">{error}</div>}
          <button className="btn btn-primary btn-full" type="submit" disabled={loading}>
            {loading ? '登录中...' : '登录'}
          </button>
          <div className="auth-foot">第一版权限：超级管理员。</div>
        </form>
      </div>
    );
  }

  const logoutLocal = () => {
    setToken(null);
    localStorage.removeItem('amway-admin-session');
    setAuthed(false);
  };

  return (
    <AdminConsole
      onLogout={() => {
        void api
          .logout()
          .catch(() => undefined)
          .finally(logoutLocal);
      }}
    />
  );
}

function AdminConsole({ onLogout }: { onLogout: () => void }) {
  const [panel, setPanel] = useState<Panel | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [createParent, setCreateParent] = useState<string | null>(null);
  const [editOpen, setEditOpen] = useState(false);
  const [passwordOpen, setPasswordOpen] = useState(false);
  const [tempPassword, setTempPassword] = useState<{ nickname: string; password: string } | null>(null);
  const [copyState, setCopyState] = useState('');
  const [expand, setExpand] = useState<ExpandState>(() => loadAdminExpand());
  const flowRef = useRef<ReactFlowInstance<MemberNodeType, Edge> | null>(null);

  const treeQuery = useQuery({
    queryKey: ['admin-tree'],
    queryFn: api.adminTree,
    retry: false,
  });

  useEffect(() => {
    const err = treeQuery.error;
    if (err instanceof ApiError && (err.status === 401 || err.status === 403)) onLogout();
  }, [treeQuery.error, onLogout]);

  useEffect(() => {
    localStorage.setItem(ADMIN_EXPAND_KEY, JSON.stringify(expand));
  }, [expand]);

  const detailQuery = useQuery({
    queryKey: ['admin-node', selectedId],
    queryFn: () => api.node(selectedId as string),
    enabled: Boolean(selectedId),
    retry: false,
  });

  const membersQuery = useQuery({
    queryKey: ['admin-members'],
    queryFn: api.adminMembers,
    enabled: panel === 'members',
    retry: false,
  });

  const recycleQuery = useQuery({
    queryKey: ['admin-recycle'],
    queryFn: api.adminRecycle,
    enabled: panel === 'recycle',
    retry: false,
  });

  const requestsQuery = useQuery({
    queryKey: ['admin-requests'],
    queryFn: api.adminDeletionRequests,
    enabled: panel === 'requests' || Boolean(selectedId),
    retry: false,
  });

  const ranksQuery = useQuery({
    queryKey: ['admin-ranks'],
    queryFn: api.adminRanks,
    enabled: panel === 'ranks' || editOpen,
    retry: false,
  });

  const data = treeQuery.data;
  const detail = detailQuery.data as AdminNodeDetail | undefined;
  const selectedRequest = (requestsQuery.data?.requests || []).find(
    (request) => request.target === selectedId && (request.status === 'pending' || request.status === 'grace'),
  );

  const view = useMemo(
    () => (data?.rootId ? buildAdminTreeView(data.nodes, data.rootId, expand) : null),
    [data, expand],
  );
  const layout = useTreeLayout(view ? view.layoutNodes : EMPTY_LAYOUT_NODES);

  const { flowNodes, edges } = useMemo(() => {
    if (!view || !layout) return { flowNodes: [], edges: [] };
    return adminTreeToFlow(
      view,
      layout,
      (branchId) => {
        setExpand((prev) => ({
          ...prev,
          branchBudget: {
            ...prev.branchBudget,
            [branchId]: (prev.branchBudget[branchId] ?? DEFAULT_DEPTH_BUDGET) + DEPTH_STEP,
          },
        }));
      },
      (nodeId) => {
        setExpand((prev) => ({
          ...prev,
          widthCount: {
            ...prev.widthCount,
            [nodeId]: (prev.widthCount[nodeId] ?? DEFAULT_WIDTH) + WIDTH_STEP,
          },
        }));
      },
    );
  }, [view, layout]);

  const refresh = async () => {
    await treeQuery.refetch();
    if (selectedId) await detailQuery.refetch();
    if (panel === 'members') await membersQuery.refetch();
    if (panel === 'recycle') await recycleQuery.refetch();
    if (panel === 'requests') await requestsQuery.refetch();
    if (panel === 'ranks' || editOpen) await ranksQuery.refetch();
  };

  const openPanel = (next: Panel) => {
    setMenuOpen(false);
    setSelectedId(null);
    setPanel(next);
  };

  const nicknameOf = (id: string): string => {
    if (!id) return '—';
    return data?.nodes.find((node) => node.id === id)?.nickname || '—';
  };

  const forceDelete = async () => {
    if (!detail) return;
    if (!window.confirm(`强制删除「${detail.nickname}」？孩子会上移，节点进入回收站，可恢复。`)) return;
    try {
      await api.adminForceDelete(detail.id);
      setSelectedId(null);
      await refresh();
    } catch (err) {
      window.alert(err instanceof ApiError ? err.message : '操作失败');
    }
  };

  const restoreMember = async (member: Member) => {
    if (!window.confirm(`恢复「${member.nickname}」？会按推荐关系收回原子树。`)) return;
    try {
      await api.adminRestore(member.id);
      await refresh();
    } catch (err) {
      window.alert(err instanceof ApiError ? err.message : '恢复失败');
    }
  };

  const resetPassword = async () => {
    if (!detail) return;
    if (!window.confirm(`重置「${detail.nickname}」的密码？旧密码和已登录会话会立即失效。`)) return;
    try {
      const result = await api.adminResetPassword(detail.id);
      setTempPassword({ nickname: detail.nickname, password: result.temporary_password });
    } catch (err) {
      window.alert(err instanceof ApiError ? err.message : '重置失败');
    }
  };

  const copyTemp = async () => {
    if (!tempPassword) return;
    try {
      await navigator.clipboard.writeText(tempPassword.password);
      setCopyState('copied');
      window.setTimeout(() => setCopyState(''), 1500);
    } catch {
      setCopyState('failed');
    }
  };

  const sweep = async () => {
    try {
      const result = await api.adminSweep();
      window.alert(`已处理 ${result.processed} 条到期申请`);
      await refresh();
    } catch (err) {
      window.alert(err instanceof ApiError ? err.message : '扫描失败');
    }
  };

  const refold = () => {
    setExpand(defaultAdminExpand());
    window.setTimeout(() => {
      flowRef.current?.setCenter(0, 0, { zoom: 0.62, duration: 400 });
    }, 120);
  };

  const rejectRequest = async (request: DeletionRequest) => {
    const targetName = request.target_nickname || '该会员';
    if (!window.confirm(`拒绝「${targetName}」的删除申请？目标节点会恢复正常，发起人 3 天内不能再次发起。`)) return;
    try {
      await api.adminRejectDeletion(request.id);
      await refresh();
      await requestsQuery.refetch();
    } catch (err) {
      window.alert(err instanceof ApiError ? err.message : '操作失败');
    }
  };

  const hasRoot = Boolean(data?.rootId);

  return (
    <div className="app-shell admin-shell">
      <main className="canvas-wrap" aria-label="安利市场网络图管理端">
        {treeQuery.isLoading && <div className="canvas-state">加载全树…</div>}
        {treeQuery.isError && (
          <div className="canvas-state">
            {treeQuery.error instanceof ApiError ? treeQuery.error.message : '加载失败'}
          </div>
        )}

        {data && !hasRoot && (
          <div className="admin-empty">
            <div className="admin-card">
              <div className="auth-heading">创建根节点</div>
              <div className="auth-hint">系统还是空的。根节点是真实会员，不是管理员；创建后不可删除。</div>
              <RootForm onCreated={() => treeQuery.refetch()} />
            </div>
          </div>
        )}

        {data && hasRoot && !layout && <div className="canvas-state">布局计算中…</div>}
        {data && hasRoot && layout && (
          <ReactFlow
            nodes={flowNodes}
            edges={edges}
            nodeTypes={nodeTypes}
            edgeTypes={edgeTypes}
            defaultViewport={{ x: window.innerWidth / 2, y: 130, zoom: 0.62 }}
            onInit={(instance) => {
              flowRef.current = instance;
            }}
            minZoom={0.1}
            maxZoom={1.8}
            nodesDraggable={false}
            nodesConnectable={false}
            elementsSelectable
            onlyRenderVisibleElements
            onNodeClick={(_, node) => setSelectedId(node.id)}
            proOptions={{ hideAttribution: true }}
          >
            <Background variant={BackgroundVariant.Dots} gap={26} size={1} color="#1e2a3d" />
            {flowNodes.length <= 3000 && (
              <MiniMap
                pannable
                zoomable
                nodeColor={(node) => {
                  const d = node.data as { color?: string; state?: string } | undefined;
                  if (d?.state === 'pending' || d?.state === 'grace') return '#4b5563';
                  return d?.color ?? '#64748b';
                }}
                nodeStrokeWidth={0}
                maskColor="rgba(4, 8, 15, 0.72)"
                style={{ background: '#0a111d', border: '1px solid rgba(148,163,184,.16)' }}
              />
            )}
            <Controls showInteractive={false} />
          </ReactFlow>
        )}
        {data && hasRoot && (
          <div className="canvas-hint">管理端全树 · 拖动平移 · 滚轮缩放 · 点节点看资料</div>
        )}
        {data && hasRoot && (
          <button className="canvas-refold" type="button" onClick={refold} title="恢复默认折叠状态">
            重新折叠
          </button>
        )}
      </main>

      <button
        className="admin-gear"
        type="button"
        aria-label="管理菜单"
        onClick={() => setMenuOpen((open) => !open)}
      >
        <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
          <path
            fill="currentColor"
            d="M19.4 13a7.8 7.8 0 0 0 0-2l2-1.5-2-3.5-2.4 1a7.6 7.6 0 0 0-1.7-1L15 3h-4l-.3 2.4a7.6 7.6 0 0 0-1.7 1l-2.4-1-2 3.5 2 1.5a7.8 7.8 0 0 0 0 2l-2 1.5 2 3.5 2.4-1a7.6 7.6 0 0 0 1.7 1L11 21h4l.3-2.4a7.6 7.6 0 0 0 1.7-1l2.4 1 2-3.5-2-1.5ZM13 15.5a3.5 3.5 0 1 1 0-7 3.5 3.5 0 0 1 0 7Z"
          />
        </svg>
      </button>

      {menuOpen && (
        <>
          <div className="admin-menu-backdrop" onClick={() => setMenuOpen(false)} />
          <div className="admin-menu" role="menu">
            <div className="admin-menu-title">管理端</div>
            <button type="button" role="menuitem" onClick={() => openPanel('members')}>
              成员管理
            </button>
            <button type="button" role="menuitem" onClick={() => openPanel('recycle')}>
              回收站
            </button>
            <button type="button" role="menuitem" onClick={() => openPanel('requests')}>
              删除申请
            </button>
            <button type="button" role="menuitem" onClick={() => openPanel('ranks')}>
              职级管理
            </button>
            <button type="button" role="menuitem" onClick={() => openPanel('links')}>
              注册链接
            </button>
            <button type="button" role="menuitem" onClick={() => openPanel('audit')}>
              审计日志
            </button>
            <button type="button" role="menuitem" onClick={() => { setMenuOpen(false); refold(); }}>
              重新折叠
            </button>
            <div className="admin-menu-sep" />
            <button type="button" role="menuitem" onClick={() => { setMenuOpen(false); setPasswordOpen(true); }}>
              修改管理员密码
            </button>
            <button type="button" role="menuitem" onClick={onLogout}>
              退出登录
            </button>
          </div>
        </>
      )}

      {panel === 'members' && (
        <MembersPanel
          members={membersQuery.data?.members || []}
          loading={membersQuery.isLoading}
          onClose={() => setPanel(null)}
          onPick={(id) => {
            setPanel(null);
            setSelectedId(id);
          }}
        />
      )}

      {panel === 'recycle' && (
        <RecyclePanel
          members={recycleQuery.data?.members || []}
          loading={recycleQuery.isLoading}
          onClose={() => setPanel(null)}
          onRestore={restoreMember}
        />
      )}

      {panel === 'requests' && (
        <RequestsPanel
          requests={requestsQuery.data?.requests || []}
          loading={requestsQuery.isLoading}
          onClose={() => setPanel(null)}
          onSweep={sweep}
          onReject={rejectRequest}
        />
      )}

      {panel === 'ranks' && (
        <RanksPanel
          ranks={ranksQuery.data?.ranks || []}
          defaultRankId={ranksQuery.data?.default_rank_id || ''}
          loading={ranksQuery.isLoading}
          onClose={() => setPanel(null)}
          onChanged={async () => {
            await ranksQuery.refetch();
            await treeQuery.refetch();
            if (selectedId) await detailQuery.refetch();
          }}
        />
      )}

      {panel === 'audit' && <AuditPanel onClose={() => setPanel(null)} />}
      {panel === 'links' && <AdminLinksPanel onClose={() => setPanel(null)} />}

      {selectedId && (
        <aside className="node-drawer admin-drawer" aria-label="节点资料">
          <div className="drawer-head">
            <div className="drawer-person">
              <div className="drawer-avatar">
                {detail?.avatar_url ? (
                  <img src={detail.avatar_url} alt={detail.nickname} />
                ) : (
                  <span>{Array.from(detail?.nickname || '盛').slice(0, 1).join('')}</span>
                )}
              </div>
              <div>
                <div className="drawer-name">{detail?.nickname || '…'}</div>
                <div className="drawer-rank">
                  <span className="rank-dot" style={{ background: detail?.rank_color || '#64748b' }} />
                  {detail?.rank_name || ''}
                  {detail?.state && detail.state !== 'normal' && (
                    <span className={`state-tag state-${detail.state}`}>{stateLabel(detail.state)}</span>
                  )}
                </div>
              </div>
            </div>
            <button className="icon-btn" type="button" onClick={() => setSelectedId(null)} aria-label="关闭">
              ×
            </button>
          </div>

          <div className="drawer-rows">
            <div><span>状态</span><b>{detail ? stateLabel(detail.state) : '…'}</b></div>
            <div><span>手机号</span><b>{detail?.phone || '—'}</b></div>
            <div><span>性别</span><b>{detail?.gender === 'female' ? '女' : detail?.gender === 'male' ? '男' : '—'}</b></div>
            <div><span>微信号</span><b>{detail?.wechat || '—'}</b></div>
            <div><span>城市</span><b>{detail?.city || '—'}</b></div>
            <div><span>加入日期</span><b>{shortDate(detail?.joined_at || '') || '—'}</b></div>
            <div><span>父节点</span><b>{nicknameOf(detail?.parent || '')}</b></div>
            <div><span>推荐人</span><b>{nicknameOf(detail?.sponsor || '')}</b></div>
            {detail?.note && <div><span>备注</span><b>{detail.note}</b></div>}
          </div>

          <div className="drawer-actions">
            {detail?.state === 'normal' && (
              <button className="btn btn-primary btn-full" type="button" onClick={() => setCreateParent(detail.id)}>
                新建下级
              </button>
            )}
            {detail && !detail.is_root && detail.state !== 'deleted' && (
              <button className="btn btn-danger btn-full" type="button" onClick={forceDelete}>
                强制删除
              </button>
            )}
            {detail && selectedRequest && (
              <button className="btn btn-ghost btn-full" type="button" onClick={() => rejectRequest(selectedRequest)}>
                拒绝删除申请
              </button>
            )}
            {detail && (
              <button className="btn btn-secondary btn-full" type="button" onClick={() => setEditOpen(true)}>
                编辑资料
              </button>
            )}
            {detail && detail.state !== 'deleted' && (
              <button className="btn btn-ghost btn-full" type="button" onClick={resetPassword}>
                重置密码
              </button>
            )}
          </div>
        </aside>
      )}

      {editOpen && detail && (
        <ProfileModal
          title="编辑会员资料"
          subtitle={`${detail.nickname} · ${detail.rank_name}`}
          initial={{
            nickname: detail.nickname,
            gender: detail.gender,
            phone: detail.phone,
            wechat: detail.wechat,
            city: detail.city,
            joined_at: detail.joined_at,
            rank: detail.rank,
            note: detail.note,
          } satisfies ProfilePayload}
          ranks={ranksQuery.data?.ranks || []}
          phoneEditable
          avatarUrl={detail.avatar_url}
          onAvatarUpload={async (file) => {
            await api.adminUploadAvatar(detail.id, file);
            await detailQuery.refetch();
            await treeQuery.refetch();
          }}
          onClose={() => setEditOpen(false)}
          onSave={async (payload) => {
            await api.adminUpdateMember(detail.id, payload);
            await refresh();
            setEditOpen(false);
          }}
        />
      )}

      {passwordOpen && (
        <PasswordModal
          title="修改管理员密码"
          subtitle="改完当前登录会换新令牌。"
          onClose={() => setPasswordOpen(false)}
          onSubmit={async (oldPassword, newPassword) => {
            const result = await api.changePassword(oldPassword, newPassword);
            setToken(result.token);
            setPasswordOpen(false);
          }}
        />
      )}

      {tempPassword && (
        <div className="overlay" onClick={() => setTempPassword(null)}>
          <div className="invite-panel admin-modal" onClick={(event) => event.stopPropagation()}>
            <div className="drawer-head">
              <div>
                <div className="drawer-name">临时密码</div>
                <div className="drawer-sub">给「{tempPassword.nickname}」，登录后请修改密码。</div>
              </div>
              <button className="icon-btn" type="button" onClick={() => setTempPassword(null)} aria-label="关闭">
                ×
              </button>
            </div>
            <div className="temp-password">{tempPassword.password}</div>
            <div className="profile-actions">
              <button className="btn btn-ghost" type="button" onClick={copyTemp}>
                {copyState === 'copied' ? '已复制' : copyState === 'failed' ? '复制失败' : '复制'}
              </button>
              <button className="btn btn-primary" type="button" onClick={() => setTempPassword(null)}>
                完成
              </button>
            </div>
          </div>
        </div>
      )}

      {createParent && (
        <CreateNodeModal
          parentId={createParent}
          parentNickname={nicknameOf(createParent)}
          onClose={() => setCreateParent(null)}
          onCreated={async () => {
            setCreateParent(null);
            await refresh();
          }}
        />
      )}
    </div>
  );
}

function AdminLinksPanel({ onClose }: { onClose: () => void }) {
  const [revoking, setRevoking] = useState('');
  const linksQuery = useQuery({
    queryKey: ['admin-links'],
    queryFn: api.adminInviteLinks,
    retry: false,
  });

  const revoke = async (link: AdminInviteLink) => {
    if (!window.confirm(`撤销「${link.creator_nickname || '该会员'}」的这条链接？`)) return;
    setRevoking(link.id);
    try {
      await api.adminRevokeInviteLink(link.id);
      await linksQuery.refetch();
    } catch (error) {
      window.alert(error instanceof ApiError ? error.message : '撤销失败');
    } finally {
      setRevoking('');
    }
  };

  return (
    <aside className="admin-side-panel">
      <div className="drawer-head">
        <div>
          <div className="drawer-name">注册链接</div>
          <div className="drawer-sub">
            全站链接 · 有效 {linksQuery.data?.active ?? 0} 条
          </div>
        </div>
        <button className="icon-btn" type="button" onClick={onClose} aria-label="关闭">
          ×
        </button>
      </div>
      <div className="admin-list">
        {linksQuery.isLoading && <div className="drawer-sub">加载中…</div>}
        {!linksQuery.isLoading && (linksQuery.data?.links || []).length === 0 && (
          <div className="drawer-sub">还没有注册链接。</div>
        )}
        {(linksQuery.data?.links || []).map((link) => (
          <div className="admin-row admin-row--static" key={link.id}>
            <span className="admin-row-main">
              <b>{link.creator_nickname || '—'}</b>
              <small>
                {link.status === 'active'
                  ? `有效至 ${shortDate(link.expires_at)}`
                  : link.status === 'expired'
                    ? '已过期'
                    : '已撤销'}
                {' · '}已用 {link.use_count ?? 0} 次 · {link.token.slice(0, 10)}…
              </small>
            </span>
            {link.status === 'active' && (
              <button
                className="btn btn-ghost admin-row-action"
                type="button"
                disabled={revoking === link.id}
                onClick={() => revoke(link)}
              >
                {revoking === link.id ? '撤销中…' : '撤销'}
              </button>
            )}
          </div>
        ))}
      </div>
    </aside>
  );
}

function MembersPanel({
  members,
  loading,
  onClose,
  onPick,
}: {
  members: Member[];
  loading: boolean;
  onClose: () => void;
  onPick: (id: string) => void;
}) {
  const [query, setQuery] = useState('');
  const keyword = query.trim().toLowerCase();
  const filtered = members.filter((member) => {
    if (!keyword) return true;
    return member.nickname.toLowerCase().includes(keyword) || member.phone.toLowerCase().includes(keyword);
  });

  return (
    <aside className="admin-side-panel">
      <div className="drawer-head">
        <div>
          <div className="drawer-name">成员管理</div>
          <div className="drawer-sub">共 {members.length} 位 · 可按昵称或手机号查</div>
        </div>
        <button className="icon-btn" type="button" onClick={onClose} aria-label="关闭">
          ×
        </button>
      </div>
      <input
        className="search-input"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        placeholder="搜昵称或手机号"
      />
      <div className="admin-list">
        {loading && <div className="drawer-sub">加载中…</div>}
        {!loading && filtered.length === 0 && <div className="drawer-sub">没找到成员。</div>}
        {filtered.map((member) => (
          <button className="admin-row" type="button" key={member.id} onClick={() => onPick(member.id)}>
            <span className="rank-dot" style={{ background: member.rank_color }} />
            <span className="admin-row-main">
              <b>{member.nickname}</b>
              <small>
                {member.phone} · {member.rank_name}
              </small>
            </span>
            <span className={`state-pill state-pill--${member.state}`}>{stateLabel(member.state)}</span>
          </button>
        ))}
      </div>
    </aside>
  );
}

function RecyclePanel({
  members,
  loading,
  onClose,
  onRestore,
}: {
  members: (Member & { deleted_at?: string; deleted_by?: string })[];
  loading: boolean;
  onClose: () => void;
  onRestore: (member: Member) => void;
}) {
  return (
    <aside className="admin-side-panel">
      <div className="drawer-head">
        <div>
          <div className="drawer-name">回收站</div>
          <div className="drawer-sub">已删除节点永久保留，可随时恢复。</div>
        </div>
        <button className="icon-btn" type="button" onClick={onClose} aria-label="关闭">
          ×
        </button>
      </div>
      <div className="admin-list">
        {loading && <div className="drawer-sub">加载中…</div>}
        {!loading && members.length === 0 && <div className="drawer-sub">回收站是空的。</div>}
        {members.map((member) => (
          <div className="admin-row admin-row--static" key={member.id}>
            <span className="rank-dot" style={{ background: member.rank_color }} />
            <span className="admin-row-main">
              <b>{member.nickname}</b>
              <small>
                {member.phone} · {member.rank_name}
                {member.deleted_at ? ` · ${shortDate(member.deleted_at)} 删除` : ''}
              </small>
            </span>
            <button className="btn btn-ghost admin-row-action" type="button" onClick={() => onRestore(member)}>
              恢复
            </button>
          </div>
        ))}
      </div>
    </aside>
  );
}

function RequestsPanel({
  requests,
  loading,
  onClose,
  onSweep,
  onReject,
}: {
  requests: DeletionRequest[];
  loading: boolean;
  onClose: () => void;
  onSweep: () => void;
  onReject: (request: DeletionRequest) => void;
}) {
  return (
    <aside className="admin-side-panel">
      <div className="drawer-head">
        <div>
          <div className="drawer-name">删除申请</div>
          <div className="drawer-sub">共 {requests.length} 条 · 到期由系统自动处理</div>
        </div>
        <button className="icon-btn" type="button" onClick={onClose} aria-label="关闭">
          ×
        </button>
      </div>
      <button className="btn btn-ghost admin-sweep" type="button" onClick={onSweep}>
        立即执行到期扫描
      </button>
      <div className="admin-list">
        {loading && <div className="drawer-sub">加载中…</div>}
        {!loading && requests.length === 0 && <div className="drawer-sub">还没有删除申请。</div>}
        {requests.map((request) => (
          <div className="request-row" key={request.id}>
            <div className="request-head">
              <b>{request.requester_nickname || '—'}</b>
              <span>→</span>
              <b>{request.target_nickname || '—'}</b>
              <span className={`state-pill state-pill--${request.status}`}>
                {requestStatusLabel(request.status, request.resolved_by)}
              </span>
            </div>
            <div className="request-meta">
              发起 {shortDate(request.requested_at)}
              {request.grace_days ? ` · 暂缓 ${request.grace_days} 天` : ''}
              {request.deadline_at ? ` · 截止 ${shortDate(request.deadline_at)}` : ''}
            </div>
            {(request.status === 'pending' || request.status === 'grace') && (
              <div className="request-actions">
                <button className="btn btn-ghost request-reject" type="button" onClick={() => onReject(request)}>
                  拒绝申请
                </button>
              </div>
            )}
          </div>
        ))}
      </div>
    </aside>
  );
}

function CreateNodeModal({
  parentId,
  parentNickname,
  onClose,
  onCreated,
}: {
  parentId: string;
  parentNickname: string;
  onClose: () => void;
  onCreated: () => void;
}) {
  const [nickname, setNickname] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [gender, setGender] = useState('male');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError('');
    setLoading(true);
    try {
      await api.adminCreateNode({
        parent_id: parentId,
        nickname: nickname.trim(),
        phone: phone.trim(),
        password,
        gender,
      });
      onCreated();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '创建失败');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="overlay" onClick={onClose}>
      <form className="invite-panel admin-modal" onClick={(event) => event.stopPropagation()} onSubmit={submit}>
        <div className="drawer-head">
          <div>
            <div className="drawer-name">新建下级</div>
            <div className="drawer-sub">挂在「{parentNickname}」下面，追加到末尾。</div>
          </div>
          <button className="icon-btn" type="button" onClick={onClose} aria-label="关闭">
            ×
          </button>
        </div>
        <label className="field">
          <span>昵称</span>
          <input value={nickname} onChange={(event) => setNickname(event.target.value)} maxLength={40} required />
        </label>
        <label className="field">
          <span>手机号</span>
          <input value={phone} onChange={(event) => setPhone(event.target.value)} inputMode="tel" required />
        </label>
        <label className="field">
          <span>初始密码</span>
          <input
            type="password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            placeholder="至少 8 位，含字母和数字"
            required
          />
        </label>
        <label className="field">
          <span>性别</span>
          <select value={gender} onChange={(event) => setGender(event.target.value)}>
            <option value="male">男</option>
            <option value="female">女</option>
          </select>
        </label>
        {error && <div className="form-error">{error}</div>}
        <button className="btn btn-primary btn-full" type="submit" disabled={loading}>
          {loading ? '创建中...' : '创建节点'}
        </button>
      </form>
    </div>
  );
}

function RootForm({ onCreated }: { onCreated: () => void }) {
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [gender, setGender] = useState('male');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError('');
    setLoading(true);
    try {
      await api.adminRoot({ nickname: name.trim(), phone: phone.trim(), password, gender });
      onCreated();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '创建失败');
    } finally {
      setLoading(false);
    }
  };

  return (
    <form className="admin-form" onSubmit={submit}>
      <label className="field">
        <span>创始人昵称</span>
        <input value={name} onChange={(e) => setName(e.target.value)} maxLength={40} required />
      </label>
      <label className="field">
        <span>手机号</span>
        <input value={phone} onChange={(e) => setPhone(e.target.value)} inputMode="tel" required />
      </label>
      <label className="field">
        <span>密码</span>
        <input
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="至少 8 位，含字母和数字"
          required
        />
      </label>
      <label className="field">
        <span>性别</span>
        <select value={gender} onChange={(e) => setGender(e.target.value)}>
          <option value="male">男</option>
          <option value="female">女</option>
        </select>
      </label>
      {error && <div className="form-error">{error}</div>}
      <button className="btn btn-primary btn-full" type="submit" disabled={loading}>
        {loading ? '创建中...' : '创建根节点'}
      </button>
    </form>
  );
}


function RanksPanel({
  ranks,
  defaultRankId,
  loading,
  onClose,
  onChanged,
}: {
  ranks: Rank[];
  defaultRankId: string;
  loading: boolean;
  onClose: () => void;
  onChanged: () => Promise<void>;
}) {
  const [editing, setEditing] = useState<Rank | null>(null);
  const [creating, setCreating] = useState(false);
  const [deleting, setDeleting] = useState<Rank | null>(null);
  const [savingDefault, setSavingDefault] = useState(false);

  const changeDefault = async (rankId: string) => {
    if (!rankId || rankId === defaultRankId) return;
    setSavingDefault(true);
    try {
      await api.adminUpdateSettings(rankId);
      await onChanged();
    } catch (error) {
      window.alert(error instanceof ApiError ? error.message : '保存默认职级失败');
    } finally {
      setSavingDefault(false);
    }
  };

  return (
    <aside className="admin-side-panel">
      <div className="drawer-head">
        <div>
          <div className="drawer-name">职级管理</div>
          <div className="drawer-sub">共 {ranks.length} 个职级 · 颜色不能重复</div>
        </div>
        <button className="icon-btn" type="button" onClick={onClose} aria-label="关闭">
          ×
        </button>
      </div>
      <label className="rank-default-field">
        <span>新会员默认职级</span>
        <select
          value={defaultRankId}
          disabled={savingDefault || ranks.length === 0}
          onChange={(event) => {
            void changeDefault(event.target.value);
          }}
        >
          {ranks.map((rank) => (
            <option key={rank.id} value={rank.id}>
              {rank.name}
            </option>
          ))}
        </select>
      </label>
      <button
        className="btn btn-primary admin-add-rank"
        type="button"
        onClick={() => setCreating(true)}
      >
        新增职级
      </button>
      <div className="admin-list">
        {loading && <div className="drawer-sub">加载中…</div>}
        {!loading && ranks.length === 0 && <div className="drawer-sub">还没有职级。</div>}
        {ranks.map((rank) => (
          <div className="rank-row" key={rank.id}>
            <span className="rank-row-dot" style={{ background: rank.color }} />
            <span className="admin-row-main">
              <b>
                {rank.name}
                {rank.id === defaultRankId && <em className="rank-default">默认</em>}
              </b>
              <small>
                {rank.member_count ?? 0} 人 · 排序 {rank.sort_order} · {rank.color}
              </small>
            </span>
            <button className="btn btn-ghost rank-row-action" type="button" onClick={() => setEditing(rank)}>
              编辑
            </button>
            <button
              className="btn btn-ghost rank-row-action rank-row-action--danger"
              type="button"
              disabled={ranks.length <= 1}
              onClick={() => setDeleting(rank)}
            >
              删除
            </button>
          </div>
        ))}
      </div>

      {(creating || editing) && (
        <RankModal
          rank={editing}
          ranks={ranks}
          onClose={() => {
            setCreating(false);
            setEditing(null);
          }}
          onSaved={async () => {
            setCreating(false);
            setEditing(null);
            await onChanged();
          }}
        />
      )}

      {deleting && (
        <DeleteRankModal
          rank={deleting}
          ranks={ranks}
          defaultRankId={defaultRankId}
          onClose={() => setDeleting(null)}
          onDeleted={async () => {
            setDeleting(null);
            await onChanged();
          }}
        />
      )}
    </aside>
  );
}

function RankModal({
  rank,
  ranks,
  onClose,
  onSaved,
}: {
  rank: Rank | null;
  ranks: Rank[];
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const [name, setName] = useState(rank?.name || '');
  const [color, setColor] = useState(rank?.color || '#2DD4BF');
  const [sortOrder, setSortOrder] = useState(String(rank?.sort_order ?? ranks.length));
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError('');
    if (!name.trim()) {
      setError('请填写职级名称');
      return;
    }
    if (!/^#[0-9A-Fa-f]{6}$/.test(color.trim())) {
      setError('颜色格式应为 #RRGGBB');
      return;
    }
    setSaving(true);
    try {
      const payload = {
        name: name.trim(),
        color: color.trim().toUpperCase(),
        sort_order: Number(sortOrder) || 0,
      };
      if (rank) await api.adminRankUpdate(rank.id, payload);
      else await api.adminRankCreate(payload);
      await onSaved();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '保存失败');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="overlay" onClick={onClose}>
      <form className="invite-panel admin-modal" onClick={(event) => event.stopPropagation()} onSubmit={submit}>
        <div className="drawer-head">
          <div>
            <div className="drawer-name">{rank ? '编辑职级' : '新增职级'}</div>
            <div className="drawer-sub">名称和颜色全站唯一。</div>
          </div>
          <button className="icon-btn" type="button" onClick={onClose} aria-label="关闭">
            ×
          </button>
        </div>
        <label className="field">
          <span>职级名称</span>
          <input value={name} onChange={(event) => setName(event.target.value)} maxLength={80} required />
        </label>
        <label className="field">
          <span>颜色</span>
          <span className="color-field">
            <input
              type="color"
              value={/^#[0-9A-Fa-f]{6}$/.test(color) ? color : '#2DD4BF'}
              onChange={(event) => setColor(event.target.value.toUpperCase())}
              aria-label="选择颜色"
            />
            <input
              value={color}
              onChange={(event) => setColor(event.target.value.toUpperCase())}
              maxLength={7}
              required
            />
          </span>
        </label>
        <label className="field">
          <span>排序</span>
          <input
            type="number"
            value={sortOrder}
            onChange={(event) => setSortOrder(event.target.value)}
            min={0}
            required
          />
        </label>
        {error && <div className="form-error">{error}</div>}
        <button className="btn btn-primary btn-full" type="submit" disabled={saving}>
          {saving ? '保存中…' : '保存'}
        </button>
      </form>
    </div>
  );
}

function DeleteRankModal({
  rank,
  ranks,
  defaultRankId,
  onClose,
  onDeleted,
}: {
  rank: Rank;
  ranks: Rank[];
  defaultRankId: string;
  onClose: () => void;
  onDeleted: () => Promise<void>;
}) {
  const fallback = ranks.find((item) => item.id !== rank.id && item.id === defaultRankId)
    || ranks.find((item) => item.id !== rank.id);
  const [replacement, setReplacement] = useState(fallback?.id || '');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError('');
    if (!replacement) {
      setError('请选择替代职级');
      return;
    }
    setSaving(true);
    try {
      await api.adminRankDelete(rank.id, replacement);
      await onDeleted();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '删除失败');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="overlay" onClick={onClose}>
      <form className="invite-panel admin-modal" onClick={(event) => event.stopPropagation()} onSubmit={submit}>
        <div className="drawer-head">
          <div>
            <div className="drawer-name">删除职级</div>
            <div className="drawer-sub">「{rank.name}」当前 {rank.member_count ?? 0} 人在用，全部改到替代职级。</div>
          </div>
          <button className="icon-btn" type="button" onClick={onClose} aria-label="关闭">
            ×
          </button>
        </div>
        <label className="field">
          <span>替代职级</span>
          <select value={replacement} onChange={(event) => setReplacement(event.target.value)} required>
            {ranks
              .filter((item) => item.id !== rank.id)
              .map((item) => (
                <option value={item.id} key={item.id}>
                  {item.name}（{item.member_count ?? 0} 人）
                </option>
              ))}
          </select>
        </label>
        {error && <div className="form-error">{error}</div>}
        <div className="profile-actions">
          <button className="btn btn-ghost" type="button" onClick={onClose}>
            取消
          </button>
          <button className="btn btn-danger" type="submit" disabled={saving}>
            {saving ? '删除中…' : '确认删除'}
          </button>
        </div>
      </form>
    </div>
  );
}

const AUDIT_ACTIONS: Record<string, string> = {
  'member.register': '注册',
  'member.update': '改资料',
  'member.rank_change': '改职级',
  'member.phone_change': '改手机号',
  'member.force_delete': '强制删除',
  'member.restore': '恢复会员',
  'invite.create': '发注册链接',
  'invite.revoke': '撤销链接',
  'deletion.request': '发起删除',
  'deletion.grace': '暂缓删除',
  'deletion.reject': '拒绝删除',
  'deletion.withdraw': '撤回申请',
  'deletion.agree': '同意删除',
  'deletion.admin_reject': '管理员拒绝删除',
  'deletion.auto': '到期自动删除',
  'rank.create': '新增职级',
  'rank.update': '编辑职级',
  'rank.delete': '删除职级',
  'member.create': '新增会员',
  'member.create_root': '创建根节点',
};

const AUDIT_FIELD_LABELS: Record<string, string> = {
  nickname: '昵称',
  phone: '手机号',
  gender: '性别',
  wechat: '微信号',
  city: '城市',
  joined_at: '加入日期',
  rank: '职级',
  rank_name: '职级',
  note: '备注',
  name: '名称',
  color: '颜色',
  sort_order: '排序',
  days: '暂缓天数',
  target: '目标',
  parent: '父节点',
};

function formatAuditValue(value: unknown): string {
  if (value === undefined || value === null || value === '') return '—';
  if (typeof value === 'string') {
    if (/^\d{4}-\d{2}-\d{2}[ T]/.test(value)) return value.slice(0, 10);
    return value;
  }
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  return JSON.stringify(value);
}

function auditChanges(log: AuditLog): string {
  const keys = new Set([...Object.keys(log.before || {}), ...Object.keys(log.after || {})]);
  const parts: string[] = [];
  keys.forEach((key) => {
    if (key === 'state') return;
    const before = (log.before || {})[key];
    const after = (log.after || {})[key];
    const from = formatAuditValue(before);
    const to = formatAuditValue(after);
    if (JSON.stringify(before) === JSON.stringify(after) || from === to) return;
    parts.push(`${AUDIT_FIELD_LABELS[key] || key}：${from} → ${to}`);
  });
  return parts.slice(0, 4).join('；');
}

function dateTime(value: string): string {
  if (!value) return '';
  const date = new Date(value.replace(' ', 'T'));
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString('zh-CN', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' });
}

function AuditPanel({ onClose }: { onClose: () => void }) {
  const [action, setAction] = useState('');
  const [offset, setOffset] = useState(0);
  const limit = 50;
  const query = useQuery({
    queryKey: ['admin-audit', action, offset],
    queryFn: () => api.adminAudit({ limit, offset, action }),
    retry: false,
  });

  return (
    <aside className="admin-side-panel">
      <div className="drawer-head">
        <div>
          <div className="drawer-name">审计日志</div>
          <div className="drawer-sub">只增不改，不记录 IP / 设备。</div>
        </div>
        <button className="icon-btn" type="button" onClick={onClose} aria-label="关闭">
          ×
        </button>
      </div>
      <select
        className="audit-filter"
        value={action}
        onChange={(event) => {
          setAction(event.target.value);
          setOffset(0);
        }}
      >
        <option value="">全部动作</option>
        {Object.keys(AUDIT_ACTIONS).map((key) => (
          <option value={key} key={key}>
            {AUDIT_ACTIONS[key]}（{key}）
          </option>
        ))}
      </select>
      <div className="admin-list">
        {query.isLoading && <div className="drawer-sub">加载中…</div>}
        {!query.isLoading && (query.data?.logs.length ?? 0) === 0 && (
          <div className="drawer-sub">没有日志。</div>
        )}
        {(query.data?.logs || []).map((log) => {
          const changes = auditChanges(log);
          const beforeName = (log.before || {}).name;
          const afterName = (log.after || {}).name;
          const targetLabel = log.target_label && log.target_label !== log.target_id
            ? log.target_label
            : typeof beforeName === 'string' && beforeName
              ? beforeName
              : typeof afterName === 'string' && afterName
                ? afterName
                : log.target_label || log.target_id;
          return (
            <div className="audit-row" key={log.id}>
              <div className="audit-head">
                <b>{log.actor_label || log.actor_id || '系统'}</b>
                <span className={`audit-action audit-action--${log.action.replace(/\./g, '-')}`}>
                  {AUDIT_ACTIONS[log.action] || log.action}
                </span>
                <span>{targetLabel}</span>
              </div>
              <div className="audit-meta">
                {dateTime(log.created)} · {log.action}
              </div>
              {changes && <div className="audit-detail">{changes}</div>}
            </div>
          );
        })}
      </div>
      {(offset > 0 || query.data?.has_more) && (
        <div className="audit-pager">
          <button
            className="btn btn-ghost"
            type="button"
            disabled={offset === 0}
            onClick={() => setOffset(Math.max(0, offset - limit))}
          >
            上一页
          </button>
          <span>第 {offset + 1} 条起</span>
          <button
            className="btn btn-ghost"
            type="button"
            disabled={!query.data?.has_more}
            onClick={() => setOffset(offset + limit)}
          >
            下一页
          </button>
        </div>
      )}
    </aside>
  );
}
