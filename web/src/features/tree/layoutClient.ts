import { layoutTree, type LayoutNode, type LayoutResult } from './layout';
import type { LayoutRequest, LayoutResponse } from './layout.worker';

let worker: Worker | null = null;
let sequence = 0;
const pending = new Map<
  number,
  { resolve: (result: LayoutResult) => void; reject: (error: Error) => void }
>();

function failPending(message: string) {
  pending.forEach(({ reject }) => reject(new Error(message)));
  pending.clear();
}

function getWorker(): Worker {
  if (worker) return worker;
  worker = new Worker(new URL('./layout.worker.ts', import.meta.url), { type: 'module' });
  worker.onmessage = (event: MessageEvent<LayoutResponse>) => {
    const { id, result, error } = event.data;
    const task = pending.get(id);
    if (!task) return;
    pending.delete(id);
    if (error || !result) task.reject(new Error(error || 'layout worker failed'));
    else task.resolve(result);
  };
  worker.onerror = () => {
    failPending('layout worker crashed');
    worker = null;
  };
  return worker;
}

export function layoutInWorker(nodes: LayoutNode[]): Promise<LayoutResult> {
  if (typeof Worker === 'undefined') return Promise.resolve(layoutTree(nodes));
  return new Promise<LayoutResult>((resolve, reject) => {
    const id = sequence;
    sequence += 1;
    pending.set(id, { resolve, reject });
    const request: LayoutRequest = { id, nodes };
    try {
      getWorker().postMessage(request);
    } catch (error) {
      pending.delete(id);
      reject(error instanceof Error ? error : new Error(String(error)));
    }
  });
}
