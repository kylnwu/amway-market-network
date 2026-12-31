import { useEffect, useMemo, useRef, useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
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
  type InviteLink,
  type Member,
  type Notification,
  type ProfilePayload,
  type SearchResult,
  type TreeNode,
} from '../api/client';
import { useAuthStore } from './auth';
import { ProfileModal } from './ProfileModal';
import { PasswordModal } from './PasswordModal';
import { BranchEdge } from '../features/tree/BranchEdge';
import { MemberNode, type MemberNodeType } from '../features/tree/MemberNode';
import type { LayoutNode, LayoutResult } from '../features/tree/layout';
import { useTreeLayout } from '../features/tree/useTreeLayout';
import { levelLabel, relativeLevel } from '../features/tree/level';
import {
  computeCollapse,
  DEFAULT_DEPTH_BUDGET,
  DEFAULT_WIDTH,
  DEPTH_STEP,
  hiddenAncestorCount,
  visibleAncestors,
  WIDTH_STEP,
  type ExpandState,
} from '../features/tree/collapse';

const nodeTypes = { member: MemberNode };
const edgeTypes = { branch: BranchEdge };
const X_GAP = 104;
const Y_GAP = 132;
const EMPTY_LAYOUT_NODES: LayoutNode[] = [];

interface NodeDetail {
  id: string;
  nickname: string;
  rank: string;
  avatar: string;
  avatar_url: string;
  joined_at: string;
  rank_name: string;
  rank_color: string;
  state: string;
  is_root: boolean;
  parent: string;
  sponsor: string;
  gender: string;
  phone: string;
  wechat: string;
  city: string;
  note: string;
}

const EXPAND_KEY = (viewerId: string) => `amway-tree:expand:${viewerId}`;

function defaultExpand(): ExpandState {
  return { branchBudget: {}, widthCount: {}, ancestorBudget: DEFAULT_DEPTH_BUDGET };
}

function loadExpand(viewerId: string): ExpandState {
  try {
    const raw = localStorage.getItem(EXPAND_KEY(viewerId));
    if (!raw) return defaultExpand();
    const parsed = JSON.parse(raw) as Partial<ExpandState>;
    return {
      branchBudget: parsed.branchBudget || {},
      widthCount: parsed.widthCount || {},
      ancestorBudget: parsed.ancestorBudget ?? DEFAULT_DEPTH_BUDGET,
    };
  } catch {
    return defaultExpand();
  }
}

function shortDate(value: string): string {
  if (!value) return '';
  const date = new Date(value.replace(' ', 'T'));
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString('zh-CN');
}

function notificationTime(value: string): string {
  if (!value) return '';
  const date = new Date(value.replace(' ', 'T'));
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleString('zh-CN', {
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

interface TreeView {
  collapse: ReturnType<typeof computeCollapse>;
  ancestors: TreeNode[];
  visibleNodes: TreeNode[];
  visibleIds: Set<string>;
  layoutNodes: LayoutNode[];
}

function buildTreeView(
  nodes: TreeNode[],
  viewer: Member,
  expand: ExpandState,
): TreeView {
  const collapse = computeCollapse(nodes, viewer.id, expand);
  const ancestors = visibleAncestors(nodes, viewer.id, expand.ancestorBudget);
  const visibleIds = new Set<string>([...collapse.visible, ...ancestors.map((n) => n.id)]);
  const visibleNodes = nodes.filter((n) => visibleIds.has(n.id));

  // Lay out the viewer's subtree with the viewer as the local root.
  const subtreeNodes = nodes
    .filter((n) => collapse.visible.has(n.id))
    .map((n) =>
      n.id === viewer.id
        ? { ...n, parentId: null, isRoot: true }
        : { ...n, isRoot: false },
    );

  const layoutNodes = subtreeNodes.map((n) => ({
      id: n.id,
      parentId: n.parentId,
      orderIndex: n.orderIndex,
      isRoot: n.isRoot,
    }));

  return { collapse, ancestors, visibleNodes, visibleIds, layoutNodes };
}

function treeToFlow(
  view: TreeView,
  layout: LayoutResult,
  onExpandDepth: (branchId: string) => void,
  onExpandWidth: (nodeId: string) => void,
) {
  const { collapse, ancestors, visibleNodes, visibleIds } = view;
  const positionMap: Record<string, { x: number; y: number }> = {};
  for (const [id, pos] of Object.entries(layout.positions)) {
    positionMap[id] = { x: pos.x * X_GAP, y: pos.y * Y_GAP };
  }

  // Ancestors: nearest at -Y_GAP, next at -2*Y_GAP, ...
  ancestors.forEach((node, index) => {
    positionMap[node.id] = { x: 0, y: -(index + 1) * Y_GAP };
  });

  const flowNodes: MemberNodeType[] = visibleNodes.map((n) => ({
    id: n.id,
    type: 'member',
    position: {
      x: positionMap[n.id]?.x ?? 0,
      y: positionMap[n.id]?.y ?? 0,
    },
    data: {
      nickname: n.nickname,
      rank: n.rankName,
      color: n.rankColor,
      descendants: n.descendants,
      isRoot: n.isRoot,
      state: n.state,
      hiddenDepth: collapse.descendantCollapsed.has(n.id),
      hiddenWidth: collapse.widthCollapsed.get(n.id) ?? 0,
      onExpandDepth: () => {
        const branchId = collapse.branchOf.get(n.id) ?? n.id;
        onExpandDepth(branchId);
      },
      onExpandWidth: () => onExpandWidth(n.id),
    },
    draggable: false,
    connectable: false,
  }));

  const edges: Edge[] = visibleNodes
    .filter((n) => n.parentId && visibleIds.has(n.parentId))
    .map((n) => ({
      id: `${n.parentId}-${n.id}`,
      source: n.parentId as string,
      target: n.id,
      type: 'branch',
      style: { stroke: '#52627a', strokeWidth: 1.1 },
    }));

  return { flowNodes, edges };
}

export function TreePage() {
  const navigate = useNavigate();
  const token = useAuthStore((s) => s.token);
  const logout = useAuthStore((s) => s.logout);
  const setAuthToken = useAuthStore((s) => s.setAuthToken);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [notifyOpen, setNotifyOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [passwordOpen, setPasswordOpen] = useState(false);
  const [expand, setExpand] = useState<ExpandState>(() => defaultExpand());
  const [expandViewer, setExpandViewer] = useState<string>('');
  const flowRef = useRef<ReactFlowInstance<MemberNodeType, Edge> | null>(null);

  const treeQuery = useQuery({
    queryKey: ['tree'],
    queryFn: api.tree,
    enabled: Boolean(token),
    retry: false,
  });

  useEffect(() => {
    const err = treeQuery.error;
    if (err instanceof ApiError && err.status === 401) {
      logout();
      navigate('/login', { replace: true });
    }
  }, [treeQuery.error, logout, navigate]);

  const data = treeQuery.data;
  const viewer = data?.viewer;

  useEffect(() => {
    if (!viewer?.id) return;
    if (expandViewer === viewer.id) return;
    const loaded = loadExpand(viewer.id);
    queueMicrotask(() => {
      setExpand(loaded);
      setExpandViewer(viewer.id);
    });
  }, [viewer?.id, expandViewer]);

  useEffect(() => {
    if (!expandViewer) return;
    localStorage.setItem(EXPAND_KEY(expandViewer), JSON.stringify(expand));
  }, [expand, expandViewer]);

  const view = useMemo(
    () => (data ? buildTreeView(data.nodes, data.viewer, expand) : null),
    [data, expand],
  );
  const layout = useTreeLayout(view ? view.layoutNodes : EMPTY_LAYOUT_NODES);

  const { flowNodes, edges } = useMemo(() => {
    if (!view || !layout) return { flowNodes: [], edges: [] };
    return treeToFlow(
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

  const detailQuery = useQuery({
    queryKey: ['node', selectedId],
    queryFn: () => api.node(selectedId as string),
    enabled: Boolean(selectedId),
    retry: false,
  });

  const ranksQuery = useQuery({
    queryKey: ['ranks'],
    queryFn: api.ranks,
    enabled: editOpen,
    retry: false,
  });

  const deletionQuery = useQuery({
    queryKey: ['deletions'],
    queryFn: api.deletionRequests,
    enabled: Boolean(token),
    retry: false,
  });

  const notificationsQuery = useQuery({
    queryKey: ['notifications'],
    queryFn: api.notifications,
    enabled: Boolean(token),
    refetchInterval: 30000,
    retry: false,
  });

  if (!token) return <Navigate to="/login" replace />;

  const detail = detailQuery.data as NodeDetail | undefined;
  const hiddenAncestors = data ? hiddenAncestorCount(data.nodes, data.viewer.id, expand.ancestorBudget) : 0;
  const selectedLevel = data && selectedId ? relativeLevel(data.nodes, data.viewer.id, selectedId) : null;
  const incomingActive = (deletionQuery.data?.incoming || []).find(
    (request) => request.status === 'pending' || request.status === 'grace',
  );

  const onLogout = () => {
    void api
      .logout()
      .catch(() => undefined)
      .finally(() => {
        logout();
        navigate('/login', { replace: true });
      });
  };

  const pickSearchResult = (result: SearchResult) => {
    setSelectedId(result.id);
    setSearchOpen(false);
    const node = flowNodes.find((n) => n.id === result.id);
    if (node) {
      flowRef.current?.setCenter(node.position.x, node.position.y, { zoom: 1.1, duration: 400 });
    }
  };

  const goRoot = () => {
    setExpand((prev) => ({ ...prev, ancestorBudget: 9999 }));
    window.setTimeout(() => {
      const rootNode = flowRef.current?.getNodes().find((node) => node.id === data?.rootId);
      if (rootNode) {
        flowRef.current?.setCenter(rootNode.position.x, rootNode.position.y, { zoom: 0.65, duration: 400 });
      }
    }, 160);
  };

  const refold = () => {
    setExpand(defaultExpand());
    window.setTimeout(() => {
      flowRef.current?.setCenter(0, 0, { zoom: 0.9, duration: 400 });
    }, 120);
  };

  const respondDeletion = async (action: 'agree' | 'grace' | 'reject', graceDays?: number) => {
    if (!incomingActive) return;
    if (action === 'agree' && !window.confirm('同意删除后，你的节点会进入回收站，账号停用。确定吗？')) return;
    try {
      await api.respondDeletion(incomingActive.id, action, graceDays);
      await treeQuery.refetch();
      await deletionQuery.refetch();
      await detailQuery.refetch();
    } catch (error) {
      window.alert(error instanceof ApiError ? error.message : '操作失败');
    }
  };

  const requestDelete = async () => {
    if (!detail || !viewer) return;
    if (!window.confirm(`申请删除「${detail.nickname}」？对方会立即变灰，需对方确认或暂缓；到期未处理会自动删除。`)) return;
    try {
      await api.createDeletionRequest(detail.id);
      await treeQuery.refetch();
      await deletionQuery.refetch();
      await detailQuery.refetch();
    } catch (error) {
      window.alert(error instanceof ApiError ? error.message : '操作失败');
    }
  };

  const markNotificationRead = async (id: string) => {
    try {
      await api.markNotificationRead(id);
      await notificationsQuery.refetch();
    } catch (error) {
      window.alert(error instanceof ApiError ? error.message : '操作失败');
    }
  };

  const markAllNotificationsRead = async () => {
    try {
      await api.markAllNotificationsRead();
      await notificationsQuery.refetch();
    } catch (error) {
      window.alert(error instanceof ApiError ? error.message : '操作失败');
    }
  };

  return (
    <div className="app-shell">
      <header className="app-bar">
        <div className="app-brand">
          <div className="app-brand-mark">盛</div>
          <div>
            <div className="app-brand-title">盛和系统</div>
            <div className="app-brand-sub">伙伴网络</div>
          </div>
        </div>
        <div className="app-actions">
          {viewer && <span className="app-user">{viewer.nickname} · {viewer.rank_name}</span>}
          <button
            className="btn btn-ghost notify-button"
            type="button"
            onClick={() => {
              setNotifyOpen(true);
              void notificationsQuery.refetch();
            }}
          >
            通知
            {(notificationsQuery.data?.unread ?? 0) > 0 && (
              <span className="notify-badge">{notificationsQuery.data?.unread}</span>
            )}
          </button>
          <button className="btn btn-ghost" type="button" onClick={() => setSearchOpen(true)}>
            搜索
          </button>
          <button className="btn btn-ghost" type="button" onClick={() => setInviteOpen(true)}>
            发注册链接
          </button>
          <button className="btn btn-ghost" type="button" onClick={onLogout}>
            退出
          </button>
        </div>
      </header>

      {viewer?.must_change_password && (
        <div className="password-banner">
          <div>管理员已重置你的密码，请尽快修改。</div>
          <button className="btn btn-ghost" type="button" onClick={() => setPasswordOpen(true)}>
            修改密码
          </button>
        </div>
      )}

      {incomingActive && (
        <div className="deletion-banner">
          <div>
            <b>{incomingActive.requester_nickname}</b> 申请删除你的节点
            {incomingActive.status === 'grace' && (
              <span>（已暂缓 {incomingActive.grace_days} 天，至 {shortDate(incomingActive.deadline_at)}）</span>
            )}
          </div>
          <div className="deletion-banner-actions">
            <button className="btn btn-danger" type="button" onClick={() => respondDeletion('agree')}>
              同意删除
            </button>
            {incomingActive.status === 'pending' && (
              <>
                <button className="btn btn-ghost" type="button" onClick={() => respondDeletion('grace', 30)}>
                  暂缓 30 天
                </button>
                <button className="btn btn-ghost" type="button" onClick={() => respondDeletion('grace', 60)}>
                  暂缓 60 天
                </button>
              </>
            )}
            <button className="btn btn-ghost" type="button" onClick={() => respondDeletion('reject')}>
              拒绝
            </button>
          </div>
        </div>
      )}

      <main className="canvas-wrap" aria-label="安利市场网络图">
        {treeQuery.isLoading && <div className="canvas-state">加载中…</div>}
        {treeQuery.isError && (
          <div className="canvas-state">
            {treeQuery.error instanceof ApiError ? treeQuery.error.message : '加载失败'}
          </div>
        )}
        {data && !layout && <div className="canvas-state">布局计算中…</div>}
        {data && layout && (
          <ReactFlow
            nodes={flowNodes}
            edges={edges}
            nodeTypes={nodeTypes}
            edgeTypes={edgeTypes}
            defaultViewport={{ x: window.innerWidth / 2, y: window.innerHeight / 2, zoom: 0.9 }}
            onInit={(instance) => {
              flowRef.current = instance;
            }}
            minZoom={0.15}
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
        {data && hiddenAncestors > 0 && (
          <button className="canvas-ancestor" type="button" onClick={goRoot}>
            ↑ 上方还有 {hiddenAncestors} 层 · 回根
          </button>
        )}
        {data && <div className="canvas-hint">拖动平移 · 滚轮缩放 · 点节点看资料 · 展开看更多</div>}
        {data && (
          <button className="canvas-refold" type="button" onClick={refold} title="恢复默认折叠状态">
            重新折叠
          </button>
        )}
      </main>

      {selectedId && (
        <aside className="node-drawer" aria-label="节点资料">
          <div className="drawer-handle" />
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
                  {detail?.state === 'pending' && <span className="state-tag state-pending">待确认删除</span>}
                  {detail?.state === 'grace' && <span className="state-tag state-grace">暂缓期</span>}
                </div>
              </div>
            </div>
            <button className="icon-btn" type="button" onClick={() => setSelectedId(null)} aria-label="关闭">×</button>
          </div>

          <div className="drawer-rows">
            <div><span>层级</span><b>{levelLabel(selectedLevel)}</b></div>
            <div><span>加入日期</span><b>{shortDate(detail?.joined_at || '') || '—'}</b></div>
            <div><span>手机号</span><b>{detail?.phone || '不可见'}</b></div>
            <div><span>微信号</span><b>{detail?.wechat || '—'}</b></div>
            <div><span>城市</span><b>{detail?.city || '—'}</b></div>
          </div>

          <div className="drawer-actions">
            {viewer?.id === selectedId && (
              <button className="btn btn-primary btn-full" type="button" onClick={() => setInviteOpen(true)}>
                发注册链接
              </button>
            )}
            {viewer?.id !== selectedId && detail?.parent === viewer?.id && detail?.state === 'normal' && (
              <button className="btn btn-danger btn-full" type="button" onClick={requestDelete}>
                申请删除
              </button>
            )}
            {viewer?.id === selectedId && (
              <>
                <button className="btn btn-secondary btn-full" type="button" onClick={() => setEditOpen(true)}>
                  编辑资料
                </button>
                <button className="btn btn-ghost btn-full" type="button" onClick={() => setPasswordOpen(true)}>
                  修改密码
                </button>
              </>
            )}
          </div>
        </aside>
      )}

      {editOpen && detail && viewer?.id === selectedId && (
        <ProfileModal
          title="编辑资料"
          subtitle="手机号暂不能自己修改，需要管理员处理。"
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
          avatarUrl={detail.avatar_url}
          onAvatarUpload={async (file) => {
            await api.uploadAvatar(file);
            await detailQuery.refetch();
            await treeQuery.refetch();
          }}
          onClose={() => setEditOpen(false)}
          onSave={async (payload) => {
            await api.updateMe(payload);
            await treeQuery.refetch();
            await detailQuery.refetch();
            setEditOpen(false);
          }}
        />
      )}
      {passwordOpen && (
        <PasswordModal
          title="修改密码"
          subtitle="改完其他设备上的登录会失效。"
          onClose={() => setPasswordOpen(false)}
          onSubmit={async (oldPassword, newPassword) => {
            const result = await api.changePassword(oldPassword, newPassword);
            setAuthToken(result.token);
            await treeQuery.refetch();
            setPasswordOpen(false);
          }}
        />
      )}
      {inviteOpen && <InvitePanel onClose={() => setInviteOpen(false)} />}
      {searchOpen && <SearchPanel onPick={pickSearchResult} onClose={() => setSearchOpen(false)} />}
      {notifyOpen && (
        <NotificationPanel
          notifications={notificationsQuery.data?.notifications || []}
          unread={notificationsQuery.data?.unread || 0}
          onRead={markNotificationRead}
          onReadAll={markAllNotificationsRead}
          onClose={() => setNotifyOpen(false)}
        />
      )}
    </div>
  );
}

function NotificationPanel({
  notifications,
  unread,
  onRead,
  onReadAll,
  onClose,
}: {
  notifications: Notification[];
  unread: number;
  onRead: (id: string) => void;
  onReadAll: () => void;
  onClose: () => void;
}) {
  return (
    <div className="overlay" onClick={onClose}>
      <div className="invite-panel notify-panel" onClick={(event) => event.stopPropagation()}>
        <div className="drawer-head">
          <div>
            <div className="drawer-name">通知</div>
            <div className="drawer-sub">{unread > 0 ? `${unread} 条未读` : '全部已读'}</div>
          </div>
          <button className="icon-btn" type="button" onClick={onClose} aria-label="关闭">×</button>
        </div>
        {unread > 0 && (
          <div className="invite-actions">
            <button className="btn btn-ghost" type="button" onClick={onReadAll}>
              全部标为已读
            </button>
          </div>
        )}
        <div className="invite-list">
          {notifications.length === 0 && <div className="drawer-sub">还没有通知。</div>}
          {notifications.map((item) => (
            <button
              className={`notify-row ${item.read_at ? 'is-read' : ''}`}
              type="button"
              key={item.id}
              onClick={() => {
                if (!item.read_at) onRead(item.id);
              }}
            >
              <span className="notify-head">
                <b>{item.title}</b>
                <time>{notificationTime(item.created)}</time>
              </span>
              <span className="notify-body">{item.body}</span>
              {!item.read_at && <span className="notify-unread">未读</span>}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

function SearchPanel({ onPick, onClose }: { onPick: (result: SearchResult) => void; onClose: () => void }) {
  const [query, setQuery] = useState('');
  const searchQuery = useQuery({
    queryKey: ['search', query],
    queryFn: () => api.search(query.trim()),
    enabled: query.trim().length > 0,
    retry: false,
  });

  const results = searchQuery.data?.results || [];

  return (
    <div className="overlay" onClick={onClose}>
      <div className="search-panel" onClick={(event) => event.stopPropagation()}>
        <div className="drawer-head">
          <div>
            <div className="drawer-name">搜索</div>
            <div className="drawer-sub">只能搜到你自己可见的上下级；管理员可搜全树。</div>
          </div>
          <button className="icon-btn" type="button" onClick={onClose} aria-label="关闭">×</button>
        </div>
        <input
          className="search-input"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="输入昵称"
          autoFocus
        />
        <div className="search-results">
          {query.trim() && searchQuery.isLoading && <div className="drawer-sub">搜索中…</div>}
          {query.trim() && !searchQuery.isLoading && results.length === 0 && (
            <div className="drawer-sub">没找到。只能搜到你可见的节点。</div>
          )}
          {results.map((result) => (
            <button className="search-row" type="button" key={result.id} onClick={() => onPick(result)}>
              <span className="rank-dot" style={{ background: result.rank_color }} />
              <span className="search-name">{result.nickname}</span>
              <span className="search-rank">{result.rank_name}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

function InvitePanel({ onClose }: { onClose: () => void }) {
  const [copyState, setCopyState] = useState('');
  const [creating, setCreating] = useState(false);
  const [revoking, setRevoking] = useState('');
  const linksQuery = useQuery({
    queryKey: ['links'],
    queryFn: api.inviteLinks,
    retry: false,
  });

  const createLink = async () => {
    setCreating(true);
    try {
      await api.createInviteLink();
      await linksQuery.refetch();
    } finally {
      setCreating(false);
    }
  };

  const copy = async (link: InviteLink) => {
    const url = `${window.location.origin}/i/${link.token}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopyState(link.id);
      window.setTimeout(() => setCopyState(''), 1500);
    } catch {
      setCopyState('copy-failed');
    }
  };

  const revoke = async (link: InviteLink) => {
    if (!window.confirm('撤销这条链接？撤销后立即失效，不能恢复。')) return;
    setRevoking(link.id);
    try {
      await api.revokeInviteLink(link.id);
      await linksQuery.refetch();
    } catch (error) {
      window.alert(error instanceof ApiError ? error.message : '撤销失败');
    } finally {
      setRevoking('');
    }
  };

  const links = linksQuery.data?.links || [];

  return (
    <div className="overlay" onClick={onClose}>
      <div className="invite-panel" onClick={(e) => e.stopPropagation()}>
        <div className="drawer-head">
          <div>
            <div className="drawer-name">注册链接</div>
            <div className="drawer-sub">7 天有效 · 可多人使用 · 最多 10 条</div>
          </div>
          <button className="icon-btn" type="button" onClick={onClose} aria-label="关闭">×</button>
        </div>

        <div className="invite-actions">
          <button className="btn btn-primary" type="button" onClick={createLink} disabled={creating || (linksQuery.data?.active ?? 0) >= 10}>
            {creating ? '生成中…' : '新建链接'}
          </button>
          <span className="invite-count">有效 {linksQuery.data?.active ?? 0} / 10</span>
        </div>

        <div className="invite-list">
          {links.length === 0 && <div className="drawer-sub">还没有链接，点“新建链接”生成一条。</div>}
          {links.map((link) => (
            <div className={`invite-row invite-${link.status}`} key={link.id}>
              <div className="invite-token">{link.token.slice(0, 12)}…</div>
              <div className="invite-meta">
                {link.status === 'active' ? `有效至 ${shortDate(link.expires_at)}` : link.status === 'expired' ? '已过期' : '已撤销'}
                {' · '}已用 {link.use_count ?? 0} 次
              </div>
              {link.status === 'active' && (
                <div className="invite-row-actions">
                  <button className="btn btn-ghost" type="button" onClick={() => copy(link)}>
                    {copyState === link.id ? '已复制' : '复制链接'}
                  </button>
                  <button
                    className="btn btn-ghost invite-revoke"
                    type="button"
                    disabled={revoking === link.id}
                    onClick={() => revoke(link)}
                  >
                    {revoking === link.id ? '撤销中…' : '撤销'}
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
