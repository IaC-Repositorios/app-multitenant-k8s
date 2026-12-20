import { useEffect } from 'react';
import { Socket } from 'socket.io-client';
import { useTerminalStore } from '../stores/terminal.store';
import { useTenantStore } from '../stores/tenant.store';
import { LogStreamPayload, StatusStreamPayload } from '../types/execution.types';

export function useTerminalStream(socket: Socket | null, streamId?: string) {
  useEffect(() => {
    if (!socket) return;

    if (streamId) {
      socket.emit('tenant:subscribe', streamId);
    }

    const handleGlobalLog = (payload: LogStreamPayload) => {
      // Store both under its specific tenantId/streamId AND under '' (global stream)
      if (payload.tenantId) {
        useTerminalStore.getState().appendLog(payload.tenantId, payload);
      }
      useTerminalStore.getState().appendLog('', payload);
    };

    const handleStatusUpdate = (payload: StatusStreamPayload) => {
      useTenantStore.getState().updateTenantStatus(
        payload.tenantId,
        payload.status,
        payload.progress,
      );
    };

    socket.on('global:log', handleGlobalLog);
    socket.on('global:tenant:status', handleStatusUpdate);

    return () => {
      if (streamId) {
        socket.emit('tenant:unsubscribe', streamId);
      }
      socket.off('global:log', handleGlobalLog);
      socket.off('global:tenant:status', handleStatusUpdate);
    };
  }, [socket, streamId]);
}
