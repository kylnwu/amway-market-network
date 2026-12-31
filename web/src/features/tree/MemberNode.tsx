import { Handle, Position, type Node, type NodeProps } from '@xyflow/react';

export type MemberNodeData = {
  nickname: string;
  rank: string;
  color: string;
  descendants: number;
  isRoot: boolean;
  state: string;
  hiddenDepth: boolean;
  hiddenWidth: number;
  onExpandDepth?: () => void;
  onExpandWidth?: () => void;
};

export type MemberNodeType = Node<MemberNodeData, 'member'>;

export function MemberNode({ data }: NodeProps<MemberNodeType>) {
  const shortName = Array.from(data.nickname).slice(0, 3).join('');
  const state = String(data.state || '').toLowerCase();
  const isGray = state === 'pending' || state === 'grace';
  return (
    <div
      className={`member-node${data.isRoot ? ' member-node--root' : ''}${isGray ? ' member-node--gray' : ''}`}
      data-state={state || 'normal'}
    >
      <Handle type="target" position={Position.Top} className="member-handle" isConnectable={false} />
      <div
        className="member-avatar"
        style={{
          ['--rank' as string]: data.color,
        }}
      >
        <span>{shortName}</span>
      </div>
      <div className="member-rank">{data.rank}</div>
      {data.descendants > 0 && <div className="member-count">子孙 {data.descendants}</div>}
      {data.hiddenDepth && (
        <button
          className="member-expand"
          type="button"
          onClick={(event) => {
            event.stopPropagation();
            data.onExpandDepth?.();
          }}
          aria-label="展开 10 层"
        >
          +
        </button>
      )}
      {data.hiddenWidth > 0 && (
        <button
          className="member-more"
          type="button"
          onClick={(event) => {
            event.stopPropagation();
            data.onExpandWidth?.();
          }}
        >
          还有 {data.hiddenWidth} 个
        </button>
      )}
      <Handle type="source" position={Position.Bottom} className="member-handle" isConnectable={false} />
    </div>
  );
}
