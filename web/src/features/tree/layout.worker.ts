import { layoutTree, type LayoutNode, type LayoutResult } from './layout';

export interface LayoutRequest {
  id: number;
  nodes: LayoutNode[];
}

export interface LayoutResponse {
  id: number;
  result?: LayoutResult;
  error?: string;
}

type WorkerScope = {
  onmessage: ((event: MessageEvent<LayoutRequest>) => void) | null;
  postMessage: (message: LayoutResponse) => void;
};

const scope = self as unknown as WorkerScope;

scope.onmessage = (event) => {
  const { id, nodes } = event.data;
  try {
    scope.postMessage({ id, result: layoutTree(nodes) });
  } catch (error) {
    scope.postMessage({ id, error: error instanceof Error ? error.message : String(error) });
  }
};
