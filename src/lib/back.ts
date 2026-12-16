import { useStudioStore } from '../store/studio';

type BackHandler = () => void;

interface Entry {
  id: symbol;
  handle: BackHandler;
}

const stack: Entry[] = [];
let installed = false;

export function registerBackHandler(handler: BackHandler): () => void {
  const id = Symbol('back');
  stack.push({ id, handle: handler });
  return () => {
    const index = stack.findIndex((entry) => entry.id === id);
    if (index >= 0) stack.splice(index, 1);
  };
}

/** Android WebView calls this before navigating history, letting an open dialog consume Back. */
export function installBackHandler(): () => void {
  if (installed) return () => undefined;
  installed = true;
  const handler = (): boolean => {
    const top = stack[stack.length - 1];
    if (!top) return false;
    top.handle();
    return true;
  };
  window.__yunmoHandleBack = handler;
  return () => {
    installed = false;
    if (window.__yunmoHandleBack === handler) delete window.__yunmoHandleBack;
    stack.length = 0;
  };
}

export function installSaveBridge(): () => void {
  const handler = () => {
    void useStudioStore.getState().flushNow();
  };
  window.__yunmoFlushSave = handler;
  return () => {
    if (window.__yunmoFlushSave === handler) delete window.__yunmoFlushSave;
  };
}
