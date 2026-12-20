import React, { useState } from 'react';
import { Play, Pause, Trash2, Download, Copy, Check, ArrowUp, ArrowDown } from 'lucide-react';
import { useTerminalStore } from '../../stores/terminal.store';

interface TerminalControlsProps {
  tenantId: string;
  onScrollTop?: () => void;
  onScrollBottom?: () => void;
}

export const TerminalControls: React.FC<TerminalControlsProps> = ({
  tenantId,
  onScrollTop,
  onScrollBottom,
}) => {
  const isPaused = useTerminalStore((s) => s.isPaused);
  const setPaused = useTerminalStore((s) => s.setPaused);
  const clearLogs = useTerminalStore((s) => s.clearLogs);
  const [copied, setCopied] = useState(false);

  const getLogLines = () => {
    const key = tenantId || '';
    return useTerminalStore.getState().logs[key] || [];
  };

  const handleCopy = () => {
    const lines = getLogLines();
    const rawText = lines.map((l) => `[${l.timestamp}] [${l.step}] ${l.message}`).join('\n');
    navigator.clipboard.writeText(rawText);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleDownload = () => {
    const lines = getLogLines();
    const rawText = lines.map((l) => `[${l.timestamp}] [${l.step}] ${l.message}`).join('\n');
    const blob = new Blob([rawText], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `pipeline-${tenantId || 'global'}-${Date.now()}.log`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-1.5 bg-slate-900 border-b border-slate-800 text-xs">
      <div className="flex items-center gap-2">
        <div className="flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-rose-500/80 inline-block" />
          <span className="w-2.5 h-2.5 rounded-full bg-amber-500/80 inline-block" />
          <span className="w-2.5 h-2.5 rounded-full bg-emerald-500/80 inline-block" />
          <span className="text-slate-400 font-mono ml-2">xterm-256color</span>
        </div>
        <span className="hidden md:inline-block text-[10px] text-slate-500 font-mono">
          (Rueda del ratón o ↑ / ↓ / RePág / AvPág / Inicio / Fin para scroll)
        </span>
      </div>

      <div className="flex items-center gap-1.5">
        {onScrollTop && (
          <button
            onClick={onScrollTop}
            className="flex items-center gap-1 px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 text-xs font-mono cursor-pointer transition-colors"
            title="Ir al inicio de los logs (Teclas: Inicio o PageUp)"
          >
            <ArrowUp className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">INICIO</span>
          </button>
        )}

        {onScrollBottom && (
          <button
            onClick={onScrollBottom}
            className="flex items-center gap-1 px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 text-xs font-mono cursor-pointer transition-colors"
            title="Ir al final de los logs (Teclas: Fin o PageDown)"
          >
            <ArrowDown className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">FINAL</span>
          </button>
        )}

        <button
          onClick={() => setPaused(!isPaused)}
          className={`flex items-center gap-1 px-2.5 py-1 rounded border text-xs font-mono transition-colors cursor-pointer ${
            isPaused
              ? 'bg-amber-500/10 text-amber-300 border-amber-500/30'
              : 'bg-slate-800 hover:bg-slate-700 text-slate-300 border-slate-700'
          }`}
          title={isPaused ? 'Reanudar streaming' : 'Pausar streaming'}
        >
          {isPaused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
          <span>{isPaused ? 'PAUSADO' : 'PAUSAR'}</span>
        </button>

        <button
          onClick={handleCopy}
          className="flex items-center gap-1 px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 text-xs font-mono cursor-pointer"
          title="Copiar logs al portapapeles"
        >
          {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
          <span>{copied ? 'COPIADO' : 'COPIAR'}</span>
        </button>

        <button
          onClick={handleDownload}
          className="flex items-center gap-1 px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 text-xs font-mono cursor-pointer"
          title="Descargar archivo de log"
        >
          <Download className="w-3.5 h-3.5" />
          <span>LOG</span>
        </button>

        <button
          onClick={() => clearLogs(tenantId)}
          className="flex items-center gap-1 px-2 py-1 rounded bg-slate-800 hover:bg-rose-950/60 text-slate-300 hover:text-rose-400 border border-slate-700 hover:border-rose-800/60 text-xs font-mono cursor-pointer"
          title="Limpiar terminal"
        >
          <Trash2 className="w-3.5 h-3.5" />
          <span>LIMPIAR</span>
        </button>
      </div>
    </div>
  );
};
