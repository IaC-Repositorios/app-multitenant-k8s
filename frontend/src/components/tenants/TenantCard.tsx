import React, { useState } from 'react';
import {
  ExternalLink,
  Terminal,
  Trash2,
  Play,
  Square,
  RotateCw,
  ShieldCheck,
  Layers,
  Loader2,
  Eye,
} from 'lucide-react';
import { Tenant } from '../../types/tenant.types';

interface TenantCardProps {
  tenant: Tenant;
  onSelect: (tenant: Tenant) => void;
  onOpenTerminal: (tenant: Tenant) => void;
  onStart: (id: string) => Promise<void> | void;
  onStop: (id: string) => Promise<void> | void;
  onDestroy: (id: string) => Promise<void> | void;
  onRedeploy: (id: string) => Promise<void> | void;
  onPurge: (id: string) => Promise<void> | void;
}

export const TenantCard: React.FC<TenantCardProps> = ({
  tenant,
  onSelect,
  onOpenTerminal,
  onStart,
  onStop,
  onDestroy,
  onRedeploy,
  onPurge,
}) => {
  const [busyAction, setBusyAction] = useState<string | null>(null);

  const runAction = async (key: string, fn: () => Promise<void> | void) => {
    setBusyAction(key);
    try {
      await fn();
    } finally {
      setBusyAction(null);
    }
  };

  const statusBadge = () => {
    switch (tenant.status) {
      case 'ACTIVE':
        return 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30';
      case 'STOPPED':
        return 'bg-amber-500/15 text-amber-300 border-amber-500/30';
      case 'ERROR':
        return 'bg-rose-500/15 text-rose-300 border-rose-500/30';
      case 'DESTROYED':
        return 'bg-slate-800 text-slate-400 border-slate-700';
      default:
        return 'bg-indigo-500/15 text-indigo-300 border-indigo-500/30 animate-pulse';
    }
  };

  const isTransitioning = [
    'RENDERING',
    'VALIDATING',
    'VERIFYING_SIGNATURES',
    'DEPLOYING',
    'WAITING_LB',
    'DESTROYING',
  ].includes(tenant.status);

  return (
    <div className="rounded-2xl bg-slate-900/90 border border-slate-800 hover:border-slate-700 transition-all p-5 flex flex-col justify-between space-y-4 shadow-xl">
      {/* Top */}
      <div className="space-y-3">
        <div className="flex items-start justify-between gap-2">
          <div
            onClick={() => onSelect(tenant)}
            className="cursor-pointer group flex-1 min-w-0"
          >
            <h3 className="text-base font-bold text-white group-hover:text-indigo-400 transition-colors truncate">
              {tenant.name}
            </h3>
            <div className="flex items-center gap-2 mt-1 flex-wrap">
              <span className="inline-flex items-center gap-1 text-xs font-mono text-cyan-300 bg-cyan-500/10 px-2 py-0.5 rounded-md border border-cyan-500/25">
                <Layers className="w-3 h-3" />
                {tenant.namespace}
              </span>
              <span className="text-[11px] font-mono text-slate-400">
                {tenant.awsRegion}
              </span>
            </div>
          </div>

          <span
            className={`px-2.5 py-1 text-[11px] font-mono font-bold rounded-full border shrink-0 ${statusBadge()}`}
          >
            {tenant.status}
          </span>
        </div>

        {/* Badges: Cosign & Microservices architecture */}
        <div className="flex items-center gap-2 flex-wrap">
          <span
            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-mono border ${
              tenant.cosignVerified
                ? 'bg-emerald-500/10 text-emerald-300 border-emerald-500/25'
                : 'bg-slate-800/80 text-slate-400 border-slate-700'
            }`}
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            {tenant.cosignVerified ? 'Cosign 8/8 Verified' : 'Cosign Pending'}
          </span>

          <span className="px-2 py-0.5 rounded-md text-[11px] font-mono bg-slate-950 text-slate-300 border border-slate-800">
            7 ClusterIP + 1 LB (:80)
          </span>

          <span className="px-2 py-0.5 rounded-md text-[11px] font-mono bg-slate-950 text-slate-400 border border-slate-800">
            {tenant.dockerHubUser}:{tenant.imageTag}
          </span>
        </div>

        {/* Progress Bar when deploying */}
        {isTransitioning && (
          <div className="space-y-1">
            <div className="flex justify-between text-[11px] font-mono text-indigo-300">
              <span>Desplegando en EKS...</span>
              <span>{tenant.progress}%</span>
            </div>
            <div className="w-full h-1.5 bg-slate-950 rounded-full overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-indigo-500 to-cyan-400 transition-all duration-500"
                style={{ width: `${Math.max(8, tenant.progress)}%` }}
              />
            </div>
          </div>
        )}

        {/* Error preview */}
        {tenant.status === 'ERROR' && tenant.errorMessage && (
          <p className="text-xs text-rose-300 bg-rose-500/10 border border-rose-500/20 rounded-lg p-2.5 line-clamp-2 font-mono">
            {tenant.errorMessage}
          </p>
        )}

        {/* Public LoadBalancer URL */}
        {tenant.frontendUrl && (
          <a
            href={tenant.frontendUrl}
            target="_blank"
            rel="noreferrer"
            className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-emerald-500/10 hover:bg-emerald-500/15 border border-emerald-500/25 text-xs font-mono text-emerald-300 transition-colors"
          >
            <span className="truncate">{tenant.frontendUrl}</span>
            <ExternalLink className="w-3.5 h-3.5 shrink-0" />
          </a>
        )}
      </div>

      {/* Bottom Controls */}
      <div className="pt-3 border-t border-slate-800 flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-1.5">
          <button
            onClick={() => onSelect(tenant)}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium transition-colors cursor-pointer"
            title="Ver los 8 Pods y Services en vivo"
          >
            <Eye className="w-3.5 h-3.5 text-cyan-400" />
            <span>8 Microservicios</span>
          </button>

          <button
            onClick={() => onOpenTerminal(tenant)}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium transition-colors cursor-pointer"
            title="Abrir consola Xterm en vivo"
          >
            <Terminal className="w-3.5 h-3.5 text-indigo-400" />
            <span>Logs</span>
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          {tenant.status === 'ACTIVE' && (
            <button
              disabled={busyAction !== null}
              onClick={() => runAction('stop', () => onStop(tenant.id))}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-amber-500/10 hover:bg-amber-500/20 border border-amber-500/30 text-amber-300 text-xs font-medium transition-colors cursor-pointer"
              title="Escalar Deployments a 0 réplicas en Kubernetes"
            >
              {busyAction === 'stop' ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Square className="w-3.5 h-3.5" />
              )}
              <span>Pausar Pods</span>
            </button>
          )}

          {tenant.status === 'STOPPED' && (
            <button
              disabled={busyAction !== null}
              onClick={() => runAction('start', () => onStart(tenant.id))}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/30 text-emerald-300 text-xs font-medium transition-colors cursor-pointer"
              title="Restaurar réplicas de los 8 microservicios en Kubernetes"
            >
              {busyAction === 'start' ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Play className="w-3.5 h-3.5" />
              )}
              <span>Iniciar Pods</span>
            </button>
          )}

          {(tenant.status === 'ERROR' || tenant.status === 'DESTROYED') && (
            <button
              disabled={busyAction !== null}
              onClick={() => runAction('redeploy', () => onRedeploy(tenant.id))}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-indigo-500/15 hover:bg-indigo-500/25 border border-indigo-500/30 text-indigo-300 text-xs font-medium transition-colors cursor-pointer"
              title="Reejecutar pipeline de despliegue EKS"
            >
              <RotateCw className="w-3.5 h-3.5" />
              <span>Redesplegar</span>
            </button>
          )}

          {tenant.status !== 'DESTROYED' && tenant.status !== 'DESTROYING' ? (
            <button
              disabled={busyAction !== null}
              onClick={() => {
                if (
                  window.confirm(
                    `¿Eliminar el Namespace '${tenant.namespace}' en AWS EKS y liberar su LoadBalancer?`,
                  )
                ) {
                  runAction('destroy', () => onDestroy(tenant.id));
                }
              }}
              className="p-1.5 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/25 text-rose-400 transition-colors cursor-pointer"
              title="kubectl delete namespace (elimina Pods, Secrets y AWS ELB)"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          ) : tenant.status === 'DESTROYED' ? (
            <button
              onClick={() => runAction('purge', () => onPurge(tenant.id))}
              className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-rose-500/20 text-slate-400 hover:text-rose-300 text-xs transition-colors cursor-pointer"
              title="Borrar registro histórico de PostgreSQL"
            >
              Purgar
            </button>
          ) : null}
        </div>
      </div>
    </div>
  );
};
