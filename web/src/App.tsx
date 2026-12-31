import { useMemo } from 'react';
import {
  Background,
  BackgroundVariant,
  Controls,
  MiniMap,
  ReactFlow,
  type Edge,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import './App.css';
import { DEMO_MEMBERS, DEMO_SUBTITLE, DEMO_TITLE, descendantCounts } from './features/tree/demoData';
import { MemberNode, type MemberNodeType } from './features/tree/MemberNode';
import { BranchEdge } from './features/tree/BranchEdge';
import { layoutTree } from './features/tree/layout';

const nodeTypes = { member: MemberNode };
const edgeTypes = { branch: BranchEdge };
const X_GAP = 104;
const Y_GAP = 132;

function App() {
  const { nodes, edges } = useMemo(() => {
    const layout = layoutTree(DEMO_MEMBERS);
    const counts = descendantCounts(DEMO_MEMBERS);

    const nodes: MemberNodeType[] = DEMO_MEMBERS.map((member) => ({
      id: member.id,
      type: 'member',
      position: {
        x: (layout.positions[member.id]?.x ?? 0) * X_GAP,
        y: (layout.positions[member.id]?.y ?? 0) * Y_GAP,
      },
      data: {
        name: member.name,
        rank: member.rank,
        color: member.color,
        descendants: counts[member.id] ?? 0,
        isRoot: Boolean(member.isRoot),
      },
      draggable: false,
      connectable: false,
    }));

    const edges: Edge[] = DEMO_MEMBERS.filter((member) => member.parentId).map((member) => ({
      id: `${member.parentId}-${member.id}`,
      source: member.parentId as string,
      target: member.id,
      type: 'branch',
      style: { stroke: '#52627a', strokeWidth: 1.1 },
    }));

    return { nodes, edges };
  }, []);

  return (
    <div className="app-shell">
      <header className="app-bar">
        <div className="app-brand">
          <div className="app-brand-mark">盛</div>
          <div>
            <div className="app-brand-title">{DEMO_TITLE}</div>
            <div className="app-brand-sub">{DEMO_SUBTITLE}</div>
          </div>
        </div>
        <div className="app-bar-note">布局原型 · v0.1</div>
      </header>

      <main className="canvas-wrap" aria-label="安利市场网络图">
        <ReactFlow
          nodes={nodes}
          edges={edges}
          nodeTypes={nodeTypes}
          edgeTypes={edgeTypes}
          fitView
          fitViewOptions={{ padding: 0.22 }}
          minZoom={0.15}
          maxZoom={1.8}
          nodesDraggable={false}
          nodesConnectable={false}
          elementsSelectable
          onlyRenderVisibleElements
          proOptions={{ hideAttribution: true }}
        >
          <Background variant={BackgroundVariant.Dots} gap={26} size={1} color="#1e2a3d" />
          <MiniMap
            pannable
            zoomable
            nodeColor={(node) => {
              const data = node.data as { color?: string } | undefined;
              return data?.color ?? '#64748b';
            }}
            nodeStrokeWidth={0}
            maskColor="rgba(4, 8, 15, 0.72)"
            style={{ background: '#0a111d', border: '1px solid rgba(148,163,184,.16)' }}
          />
          <Controls showInteractive={false} />
        </ReactFlow>
        <div className="canvas-hint">拖动平移 · 滚轮缩放 · 点节点看抽屉（待接）</div>
      </main>
    </div>
  );
}

export default App;
