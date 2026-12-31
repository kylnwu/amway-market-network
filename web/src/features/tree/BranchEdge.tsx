import { BaseEdge, type EdgeProps } from '@xyflow/react';

/**
 * A smooth branch edge.
 *
 * - If the child is directly below the parent (same x), the edge is a
 *   straight vertical line.
 * - Otherwise it is a cubic Bezier that leaves the parent downward and
 *   enters the child from above, so there is no visible kink in the middle.
 */
export function BranchEdge({
  id,
  sourceX,
  sourceY,
  targetX,
  targetY,
  style,
}: EdgeProps) {
  const dx = Math.abs(targetX - sourceX);
  const dy = Math.abs(targetY - sourceY);

  let path: string;
  if (dx < 0.5) {
    path = `M ${sourceX} ${sourceY} L ${targetX} ${targetY}`;
  } else {
    // Vertical control handles. The larger of half the vertical gap and a
    // small minimum keeps the curve calm on shallow trees and readable on
    // deep ones.
    const curve = Math.max(36, Math.min(180, dy * 0.55));
    path =
      `M ${sourceX} ${sourceY} ` +
      `C ${sourceX} ${sourceY + curve}, ` +
      `${targetX} ${targetY - curve}, ` +
      `${targetX} ${targetY}`;
  }

  return <BaseEdge id={id} path={path} style={style} />;
}
