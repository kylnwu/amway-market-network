import { useEffect, useMemo, useState } from 'react';
import { layoutTree, type LayoutNode, type LayoutResult } from './layout';
import { layoutInWorker } from './layoutClient';

// Small trees are cheaper to lay out synchronously; larger trees go to a
// worker so expanding a 10k-node network doesn't freeze the canvas.
const SYNC_NODE_LIMIT = 1500;

export function useTreeLayout(nodes: LayoutNode[]): LayoutResult | null {
  const useSync = nodes.length > 0 && nodes.length <= SYNC_NODE_LIMIT;
  const syncResult = useMemo(
    () => (useSync ? layoutTree(nodes) : null),
    [nodes, useSync],
  );
  const [asyncResult, setAsyncResult] = useState<LayoutResult | null>(null);

  useEffect(() => {
    if (useSync || nodes.length === 0) {
      return;
    }
    let cancelled = false;
    layoutInWorker(nodes)
      .then((result) => {
        if (!cancelled) setAsyncResult(result);
      })
      .catch(() => {
        if (!cancelled) setAsyncResult(layoutTree(nodes));
      });
    return () => {
      cancelled = true;
    };
  }, [nodes, useSync]);

  if (nodes.length === 0) return null;
  return useSync ? syncResult : asyncResult;
}
