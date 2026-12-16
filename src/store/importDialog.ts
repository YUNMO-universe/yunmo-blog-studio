import { create } from 'zustand';

export type ImportContentTarget = 'blog' | 'site';

interface ImportDialogState {
  open: boolean;
  target: ImportContentTarget;
  openImport: (target?: ImportContentTarget) => void;
  closeImport: () => void;
  setTarget: (target: ImportContentTarget) => void;
}

export const useImportDialogStore = create<ImportDialogState>((set) => ({
  open: false,
  target: 'blog',
  openImport: (target = 'blog') => set({ open: true, target }),
  closeImport: () => set({ open: false }),
  setTarget: (target) => set({ target }),
}));
