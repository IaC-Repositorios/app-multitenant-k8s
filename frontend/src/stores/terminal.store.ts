import { create } from 'zustand';
import { LogStreamPayload } from '../types/execution.types';

export const EMPTY_LOGS: LogStreamPayload[] = [];

interface TerminalState {
  logs: Record<string, LogStreamPayload[]>;
  isPaused: boolean;
  filter: 'all' | 'stdout' | 'stderr' | 'system';
  appendLog: (tenantId: string, log: LogStreamPayload) => void;
  clearLogs: (tenantId: string) => void;
  setPaused: (paused: boolean) => void;
  setFilter: (filter: 'all' | 'stdout' | 'stderr' | 'system') => void;
}

export const useTerminalStore = create<TerminalState>((set) => ({
  logs: {},
  isPaused: false,
  filter: 'all',
  appendLog: (tenantId, log) =>
    set((state) => {
      if (state.isPaused) return state;
      const key = tenantId || '';
      const tenantLogs = state.logs[key] || [];
      return {
        logs: {
          ...state.logs,
          [key]: [...tenantLogs.slice(-2000), log], // keep max 2000 lines
        },
      };
    }),
  clearLogs: (tenantId) =>
    set((state) => {
      const key = tenantId || '';
      return {
        logs: {
          ...state.logs,
          [key]: [],
        },
      };
    }),
  setPaused: (isPaused) => set({ isPaused }),
  setFilter: (filter) => set({ filter }),
}));
