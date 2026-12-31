import { useEffect, useMemo, useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  Background,
  BackgroundVariant,
  Controls,
  MiniMap,
  ReactFlow,
  type Edge,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { api, ApiError, type InviteLink, type Member, type TreeNode } from '../api/client';
import { useAuthStore } from './auth';
import { BranchEdge } from '../features/tree/BranchEdge';
import { MemberNode, type MemberNodeType } from '../features/tree/MemberNode';
import { layoutTree } from '../features/tree/layout';

const nodeTypes = { member: MemberNode };
const edgeTypes = { branch: BranchEdge };
const X_GAP = 104;
const Y_GAP = 132;

interface NodeDetail {
  id: string;
  name: string;
  avatar: string;
  joined_at: string;
  rank_name: string;
  rank_color: string;
  state: string;
  is_root: boolean;
  gender: string;
  phone: string;
  wechat: string;
  city: string;
  note: string;
}

function shortDate(value: string): string {
  if (!value) return '';
  const date = new Date(value.replace(' ', 'T'));
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString('zh-CN');
}

function treeToFlow(nodes: TreeNode[], viewer: Member) {
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const children = new Map<string, TreeNode[]>();
  for (const n of nodes) {
    if (!n.parentId) continue;
    const list = children.get(n.parentId) ?? [];
    list.push(n);
    children.set(n.parentId, list);
  }

  // The visible tree is already filtered by the server. Build the subtree
  // rooted at the viewer so the viewer lands at (0, 0), and lay the ancestor
  // chain straight up above it.
  const subtreeIds = new Set<string>();
  const stack = [viewer.id];
  while (stack.length) {
    const id = stack.pop() as string;
    if (subtreeIds.has(id)) continue;
    subtreeIds.add(id);
    for (const child of children.get(id) ?? []) stack.push(child.id);
  }

  const subtreeNodes = nodes
    .filter((n) => subtreeIds.has(n.id))
    .map((n) =>
      n.id === viewer.id
        ? { ...n, parentId: null, isRoot: true }
        : { ...n, isRoot: false },
    );

  const layout = layoutTree(
    subtreeNodes.map((n) => ({
      id: n.id,
      parentId: n.parentId,
      orderIndex: n.orderIndex,
      isRoot: n.isRoot,
    })),
  );

  const positionMap: Record<string, { x: number; y: number }> = {};
  for (const [id, pos] of Object.entries(layout.positions)) {
    positionMap[id] = { x: pos.x * X_GAP, y: pos.y * Y_GAP };
  }

  // Ancestors: viewer's parent at y = -Y_GAP, grandparent at -2*Y_GAP, ...
  let cursor = viewer.parent;
  let generation = 1;
  while (cursor && byId.has(cursor)) {
    positionMap[cursor] = { x: 0, y: -generation * Y_GAP };
    cursor = byId.get(cursor)?.parentId || '';
    generation += 1;
  }

  const flowNodes: MemberNodeType[] = nodes.map((n) => ({
    id: n.id,
    type: 'member',
    position: {
      x: positionMap[n.id]?.x ?? 0,
      y: positionMap[n.id]?.y ?? 0,
    },
    data: {
      name: n.name,
      rank: n.rankName,
      color: n.rankColor,
      descendants: n.descendants,
      isRoot: n.isRoot,
    },
    draggable: false,
    connectable: false,
  }));

  const edges: Edge[] = nodes
    .filter((n) => n.parentId)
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
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [inviteOpen, setInviteOpen] = useState(false);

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
  const { flowNodes, edges } = useMemo(() => {
    if (!data) return { flowNodes: [], edges: [] };
    return treeToFlow(data.nodes, data.viewer);
  }, [data]);

  const detailQuery = useQuery({
    queryKey: ['node', selectedId],
    queryFn: () => api.node(selectedId as string),
    enabled: Boolean(selectedId),
    retry: false,
  });

  if (!token) return <Navigate to="/login" replace />;

  const viewer = data?.viewer;
  const detail = detailQuery.data as NodeDetail | undefined;

  const onLogout = () => {
    logout();
    navigate('/login', { replace: true });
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
          {viewer && <span className="app-user">{viewer.name} · {viewer.rank_name}</span>}
          <button className="btn btn-ghost" type="button" onClick={() => setInviteOpen(true)}>
            发注册链接
          </button>
          <button className="btn btn-ghost" type="button" onClick={onLogout}>
            退出
          </button>
        </div>
      </header>

      <main className="canvas-wrap" aria-label="安利市场网络图">
        {treeQuery.isLoading && <div className="canvas-state">加载中…</div>}
        {treeQuery.isError && (
          <div className="canvas-state">
            {treeQuery.error instanceof ApiError ? treeQuery.error.message : '加载失败'}
          </div>
        )}
        {data && (
          <ReactFlow
            nodes={flowNodes}
            edges={edges}
            nodeTypes={nodeTypes}
            edgeTypes={edgeTypes}
            defaultViewport={{ x: window.innerWidth / 2, y: window.innerHeight / 2, zoom: 0.9 }}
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
            <MiniMap
              pannable
              zoomable
              nodeColor={(node) => {
                const d = node.data as { color?: string } | undefined;
                return d?.color ?? '#64748b';
              }}
              nodeStrokeWidth={0}
              maskColor="rgba(4, 8, 15, 0.72)"
              style={{ background: '#0a111d', border: '1px solid rgba(148,163,184,.16)' }}
            />
            <Controls showInteractive={false} />
          </ReactFlow>
        )}
        {data && <div className="canvas-hint">拖动平移 · 滚轮缩放 · 点节点看资料</div>}
      </main>

      {selectedId && (
        <aside className="node-drawer" aria-label="节点资料">
          <div className="drawer-handle" />
          <div className="drawer-head">
            <div>
              <div className="drawer-name">{detail?.name || '…'}</div>
              <div className="drawer-rank">
                <span className="rank-dot" style={{ background: detail?.rank_color || '#64748b' }} />
                {detail?.rank_name || ''}
                {detail?.state === 'pending' && <span className="state-tag state-pending">待确认删除</span>}
                {detail?.state === 'grace' && <span className="state-tag state-grace">暂缓期</span>}
              </div>
            </div>
            <button className="icon-btn" type="button" onClick={() => setSelectedId(null)} aria-label="关闭">×</button>
          </div>

          <div className="drawer-rows">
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
            <button className="btn btn-secondary btn-full" type="button" disabled>
              编辑资料（待接）
            </button>
          </div>
        </aside>
      )}

      {inviteOpen && <InvitePanel onClose={() => setInviteOpen(false)} />}
    </div>
  );
}

function InvitePanel({ onClose }: { onClose: () => void }) {
  const [copyState, setCopyState] = useState('');
  const [creating, setCreating] = useState(false);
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
                <button className="btn btn-ghost" type="button" onClick={() => copy(link)}>
                  {copyState === link.id ? '已复制' : '复制链接'}
                </button>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
