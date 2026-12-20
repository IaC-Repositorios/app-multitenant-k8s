import React, { useEffect, useRef, useState, useCallback } from 'react';
import { Terminal } from '@xterm/xterm';
import { FitAddon } from '@xterm/addon-fit';
import '@xterm/xterm/css/xterm.css';
import { useTerminalStore, EMPTY_LOGS } from '../../stores/terminal.store';
import { useTenantStore } from '../../stores/tenant.store';
import { TerminalControls } from './TerminalControls';
import { ArrowDown, Activity } from 'lucide-react';

interface TerminalViewProps {
  tenantId: string;
  title?: string;
  height?: string;
}

export const TerminalView: React.FC<TerminalViewProps> = ({
  tenantId,
  title = 'Live EKS Pipeline Stream',
  height = '440px',
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const terminalRef = useRef<Terminal | null>(null);
  const fitAddonRef = useRef<FitAddon | null>(null);
  const key = tenantId || '';
  const logs = useTerminalStore((s) => s.logs[key] ?? EMPTY_LOGS);
  const processedLogsCount = useRef(0);
  const [initFailed, setInitFailed] = useState(false);

  const isScrolledUpRef = useRef(false);
  const [isScrolledUp, setIsScrolledUp] = useState(false);

  const tenant = useTenantStore((s) =>
    tenantId && tenantId !== 'eks-cluster'
      ? (s.tenants || []).find((t) => t.id === tenantId) ||
        (s.selectedTenant?.id === tenantId ? s.selectedTenant : null)
      : null,
  );

  const handleScrollTop = useCallback(() => {
    terminalRef.current?.scrollToTop();
  }, []);

  const handleScrollBottom = useCallback(() => {
    terminalRef.current?.scrollToBottom();
    setIsScrolledUp(false);
    isScrolledUpRef.current = false;
  }, []);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    container.innerHTML = '';
    processedLogsCount.current = 0;

    let term: Terminal | null = null;
    let fitAddon: FitAddon | null = null;

    try {
      term = new Terminal({
        cursorBlink: true,
        convertEol: true,
        scrollback: 50000,
        scrollSensitivity: 2,
        smoothScrollDuration: 100,
        fontFamily: 'JetBrains Mono, Menlo, Monaco, "Courier New", monospace',
        fontSize: 13,
        lineHeight: 1.35,
        theme: {
          background: '#090d16',
          foreground: '#cbd5e1',
          cursor: '#6366f1',
          selectionBackground: 'rgba(99, 102, 241, 0.3)',
          black: '#0f172a',
          red: '#f43f5e',
          green: '#10b981',
          yellow: '#f59e0b',
          blue: '#3b82f6',
          magenta: '#a855f7',
          cyan: '#06b6d4',
          white: '#f8fafc',
          brightBlack: '#475569',
          brightRed: '#fb7185',
          brightGreen: '#34d399',
          brightYellow: '#fbbf24',
          brightBlue: '#60a5fa',
          brightMagenta: '#c084fc',
          brightCyan: '#22d3ee',
          brightWhite: '#ffffff',
        },
      });

      term.attachCustomKeyEventHandler((event: KeyboardEvent) => {
        if (event.type === 'keydown') {
          if (event.key === 'PageUp') {
            term?.scrollPages(-1);
            return false;
          }
          if (event.key === 'PageDown') {
            term?.scrollPages(1);
            return false;
          }
          if (event.key === 'ArrowUp') {
            term?.scrollLines(-2);
            return false;
          }
          if (event.key === 'ArrowDown') {
            term?.scrollLines(2);
            return false;
          }
          if (event.key === 'Home') {
            term?.scrollToTop();
            return false;
          }
          if (event.key === 'End') {
            term?.scrollToBottom();
            return false;
          }
        }
        return true;
      });

      term.onScroll(() => {
        if (!term) return;
        const buffer = term.buffer.active;
        const atBottom = buffer.viewportY >= buffer.baseY - 1;
        const scrolledUp = !atBottom;
        setIsScrolledUp(scrolledUp);
        isScrolledUpRef.current = scrolledUp;
      });

      fitAddon = new FitAddon();
      term.loadAddon(fitAddon);
      term.open(container);

      term.writeln('\x1b[36m>>> EntradasYa AWS EKS Terminal Stream Conectado.\x1b[0m');
      term.writeln(
        '\x1b[90mTransmitiendo logs de OpenTofu, Checkov, Cosign y kubectl en tiempo real...\x1b[0m\r\n',
      );

      terminalRef.current = term;
      fitAddonRef.current = fitAddon;

      const fitTimeout = setTimeout(() => {
        try {
          fitAddon?.fit();
        } catch {}
      }, 100);

      const handleResize = () => {
        try {
          fitAddon?.fit();
        } catch {}
      };

      window.addEventListener('resize', handleResize);

      const handleWheel = (e: WheelEvent) => {
        if (!term) return;
        e.preventDefault();
        e.stopPropagation();
        const lines =
          Math.sign(e.deltaY) * Math.max(1, Math.min(8, Math.abs(Math.round(e.deltaY / 20))));
        term.scrollLines(lines);
      };

      container.addEventListener('wheel', handleWheel, { passive: false });

      return () => {
        clearTimeout(fitTimeout);
        window.removeEventListener('resize', handleResize);
        container.removeEventListener('wheel', handleWheel);
        try {
          term?.dispose();
        } catch {}
        terminalRef.current = null;
        fitAddonRef.current = null;
      };
    } catch (err) {
      console.error('Error al inicializar Xterm:', err);
      setInitFailed(true);
    }
  }, [key]);

  useEffect(() => {
    const term = terminalRef.current;
    if (!term) return;

    try {
      if (logs.length < processedLogsCount.current) {
        term.clear();
        processedLogsCount.current = 0;
      }

      const newLogs = logs.slice(processedLogsCount.current);
      for (const log of newLogs) {
        term.write(log.message);
      }
      processedLogsCount.current = logs.length;

      if (!isScrolledUpRef.current) {
        term.scrollToBottom();
      }
    } catch {}
  }, [logs]);

  const phaseLabel = (status?: string) => {
    switch (status) {
      case 'RENDERING':
        return '1/5 Renderizando Manifiestos YAML & CoreDNS';
      case 'VALIDATING':
        return '2/5 Escaneo Seguridad K8s (Checkov)';
      case 'VERIFYING_SIGNATURES':
        return '3/5 Verificando Firmas Cosign (8 imágenes)';
      case 'DEPLOYING':
        return '4/5 Aplicando Manifiestos en Namespace EKS';
      case 'WAITING_LB':
        return '5/5 Esperando Rollout & AWS LoadBalancer (:80)';
      case 'ACTIVE':
        return 'Activo en AWS EKS (Caja Cerrada + LoadBalancer :80)';
      case 'STOPPED':
        return 'Pods Pausados en EKS (replicas = 0)';
      case 'DESTROYING':
        return 'Eliminando Namespace & AWS LoadBalancer';
      case 'DESTROYED':
        return 'Namespace Eliminado';
      case 'ERROR':
        return 'Error en Pipeline EKS';
      default:
        return status || '';
    }
  };

  return (
    <div className="rounded-2xl border border-slate-800 bg-slate-950 overflow-hidden shadow-2xl flex flex-col relative">
      <style>{`
        .terminal-viewport-wrapper .xterm-viewport::-webkit-scrollbar { width: 10px; }
        .terminal-viewport-wrapper .xterm-viewport::-webkit-scrollbar-track { background: #090d16; }
        .terminal-viewport-wrapper .xterm-viewport::-webkit-scrollbar-thumb {
          background: #334155; border-radius: 5px; border: 2px solid #090d16;
        }
        .terminal-viewport-wrapper .xterm-viewport::-webkit-scrollbar-thumb:hover { background: #6366f1; }
      `}</style>

      <div className="flex items-center justify-between px-4 py-2.5 bg-slate-900 border-b border-slate-800">
        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold text-slate-200 font-mono tracking-wide">
            {title}
          </span>
          {tenant && (
            <span className="text-[11px] font-mono text-cyan-300 bg-cyan-500/10 px-2 py-0.5 rounded border border-cyan-500/25">
              ns/{tenant.namespace}
            </span>
          )}
        </div>
        <span className="text-[11px] font-mono text-indigo-400 bg-indigo-500/10 px-2 py-0.5 rounded border border-indigo-500/20">
          STREAM: {tenantId === 'eks-cluster' ? 'CLÚSTER EKS (OPENTOFU)' : tenant?.slug || 'GLOBAL'}
        </span>
      </div>

      {tenant && (
        <div className="px-4 py-2.5 bg-slate-900/90 border-b border-slate-800/80 space-y-1.5">
          <div className="flex items-center justify-between text-xs font-mono">
            <span className="flex items-center gap-2 text-slate-300">
              <Activity
                className={`w-3.5 h-3.5 ${
                  tenant.status === 'ACTIVE'
                    ? 'text-emerald-400'
                    : tenant.status === 'ERROR'
                    ? 'text-rose-400'
                    : 'text-indigo-400 animate-pulse'
                }`}
              />
              <strong className="text-white">Estado:</strong> {phaseLabel(tenant.status)}
            </span>
            <div className="flex items-center gap-2">
              <span className="text-slate-400">Progreso:</span>
              <span
                className={`font-bold ${
                  tenant.status === 'ACTIVE' ? 'text-emerald-400' : 'text-indigo-400'
                }`}
              >
                {tenant.progress || 0}%
              </span>
            </div>
          </div>

          <div className="w-full bg-slate-950 rounded-full h-2.5 overflow-hidden p-0.5 border border-slate-800 shadow-inner">
            <div
              className={`h-full rounded-full transition-all duration-500 ease-out ${
                tenant.status === 'ACTIVE'
                  ? 'bg-gradient-to-r from-emerald-500 to-teal-400'
                  : tenant.status === 'ERROR'
                  ? 'bg-rose-500'
                  : 'bg-gradient-to-r from-indigo-500 via-cyan-500 to-emerald-400 animate-pulse'
              }`}
              style={{ width: `${Math.max(5, tenant.progress || 0)}%` }}
            />
          </div>
        </div>
      )}

      <TerminalControls
        tenantId={tenantId}
        onScrollTop={handleScrollTop}
        onScrollBottom={handleScrollBottom}
      />

      <div className="relative terminal-viewport-wrapper flex-1">
        {initFailed ? (
          <div
            style={{ height }}
            className="w-full p-4 bg-[#090d16] font-mono text-xs overflow-y-auto space-y-1 text-slate-300"
          >
            {logs.map((l, i) => (
              <div key={i} className={l.stream === 'stderr' ? 'text-rose-400' : 'text-slate-300'}>
                {l.message}
              </div>
            ))}
          </div>
        ) : (
          <div
            ref={containerRef}
            tabIndex={0}
            onClick={() => terminalRef.current?.focus()}
            style={{ height }}
            className="w-full p-2 bg-[#090d16] font-mono outline-none cursor-text focus:ring-1 focus:ring-indigo-500/30"
          />
        )}

        {isScrolledUp && (
          <button
            onClick={handleScrollBottom}
            className="absolute bottom-4 right-6 flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-indigo-600/95 hover:bg-indigo-500 text-white text-xs font-semibold shadow-xl border border-indigo-400/40 transition-all cursor-pointer z-20"
          >
            <ArrowDown className="w-3.5 h-3.5" />
            <span>Ir al final</span>
          </button>
        )}
      </div>
    </div>
  );
};
