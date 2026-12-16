import { create } from 'zustand';

export type AddContentTarget = 'blog' | 'site';

interface AddDialogState {
  open: boolean;
  target: AddContentTarget;
  openAdd: (target?: AddContentTarget) => void;
  closeAdd: () => void;
  setTarget: (target: AddContentTarget) => void;
}

export const useAddDialogStore = create<AddDialogState>((set) => ({
  open: false,
  target: 'blog',
  openAdd: (target = 'blog') => set({ open: true, target }),
  closeAdd: () => set({ open: false }),
  setTarget: (target) => set({ target }),
}));
