import React from 'react';
import {
  GitBranch,
  Check,
  Loader2,
  XCircle,
  Circle,
  FileCode2,
  ShieldCheck,
  KeyRound,
  Layers,
  Globe,
  ExternalLink,
} from 'lucide-react';
import { Tenant } from '../../types/tenant.types';

interface PipelineStatusNodesProps {
  tenant?: Tenant | null;
  className?: string;
}

interface NodeStep {
  id: number;
  title: string;
  subtitle: string;
  icon: React.ElementType;
  isCompleted: boolean;
  isActive: boolean;
  isFailed: boolean;
  pillText: string;
  pillColor: string;
}

export const PipelineStatusNodes: React.FC<PipelineStatusNodesProps> = ({
  tenant,
  className = '',
}) => {
  if (!tenant) {
    return (
      <div
        className={`p-4 rounded-2xl bg-slate-900 border border-slate-800 shadow-xl flex flex-col justify-center items-center text-center text-slate-500 text-xs h-full min-h-[320px] ${className}`}
      >
        <GitBranch className="w-8 h-8 text-slate-700 mb-2" />
        <p className="font-medium text-slate-400">Sin tenant seleccionado</p>
        <p className="text-[11px] text-slate-600 mt-1">
          Selecciona un tenant para inspeccionar sus 5 etapas de despliegue en EKS.
        </p>
      </div>
    );
  }

  const progress = tenant.progress || 0;
  const status = tenant.status;
  const isError = status === 'ERROR';
  const isDone = status === 'ACTIVE' || status === 'STOPPED';

  const makeStep = (
    id: number,
    title: string,
    subtitle: string,
    icon: React.ElementType,
    minProg: number,
    doneProg: number,
    activeStatuses: string[],
    doneText: string,
  ): NodeStep => {
    const isCompleted = isDone || progress >= doneProg;
    const isActive = !isError && !isCompleted && (activeStatuses.includes(status) || (progress >= minProg && progress < doneProg));
    const isFailed = isError && progress >= minProg && progress < doneProg;

    return {
      id,
      title,
      subtitle,
      icon,
      isCompleted,
      isActive,
      isFailed,
      pillText: isCompleted ? doneText : isFailed ? 'Fallido' : isActive ? 'En curso' : 'Pendiente',
      pillColor: isCompleted
        ? 'text-emerald-400 bg-emerald-500/10 border-emerald-500/30'
        : isFailed
        ? 'text-rose-400 bg-rose-500/10 border-rose-500/30'
        : isActive
        ? 'text-indigo-300 bg-indigo-500/15 border-indigo-500/30 animate-pulse'
        : 'text-slate-500 bg-slate-800 border-slate-700',
    };
  };

  const steps: NodeStep[] = [
    makeStep(
      1,
      '1. Render YAML',
      `CoreDNS + Secretos (${tenant.namespace})`,
      FileCode2,
      5,
      25,
      ['RENDERING'],
      'Listo',
    ),
    makeStep(
      2,
      '2. Scan K8s (Checkov)',
      'Políticas SecurityContext & Red',
      ShieldCheck,
      25,
      45,
      ['VALIDATING'],
      'Auditado',
    ),
    makeStep(
      3,
      '3. Verify Cosign (8 imgs)',
      `${tenant.dockerHubUser}/entradasya-*:${tenant.imageTag}`,
      KeyRound,
      45,
      65,
      ['VERIFYING_SIGNATURES'],
      '8/8 OK',
    ),
    makeStep(
      4,
      '4. Apply EKS (Namespace)',
      '7 ClusterIP + 1 LoadBalancer + NetPol',
      Layers,
      65,
      85,
      ['DEPLOYING'],
      'Aplicado',
    ),
    makeStep(
      5,
      '5. LoadBalancer Ready',
      tenant.loadBalancerHostname || 'AWS ELB Puerto :80 -> :8080',
      Globe,
      85,
      100,
      ['WAITING_LB'],
      'Online :80',
    ),
  ];

  return (
    <div
      className={`p-4 rounded-2xl bg-slate-900 border border-slate-800 shadow-2xl flex flex-col justify-between h-full space-y-4 ${className}`}
    >
      <div>
        <div className="flex items-center justify-between pb-3 border-b border-slate-800">
          <div className="flex items-center gap-2">
            <GitBranch className="w-4 h-4 text-indigo-400" />
            <h3 className="text-xs font-bold text-white tracking-wide uppercase font-mono">
              Pipeline AWS EKS (5 Etapas)
            </h3>
          </div>
          <span className="text-[11px] font-mono font-bold px-2 py-0.5 rounded bg-indigo-500/15 text-indigo-300 border border-indigo-500/30">
            {progress}%
          </span>
        </div>

        <div className="pt-2 pb-1 text-[11px] font-mono text-slate-400 flex items-center justify-between">
          <span className="truncate max-w-[140px] text-cyan-300" title={tenant.namespace}>
            {tenant.namespace}
          </span>
          <span className="uppercase text-slate-500 text-[10px]">
            {tenant.awsRegion} • x{tenant.webReplicas} web
          </span>
        </div>
      </div>

      <div className="flex-1 flex flex-col justify-center space-y-2.5 py-1">
        {steps.map((step, index) => {
          const isLast = index === steps.length - 1;
          return (
            <div key={step.id} className="relative flex items-start gap-3">
              <div className="flex flex-col items-center">
                <div
                  className={`w-7 h-7 rounded-full flex items-center justify-center transition-all z-10 shrink-0 ${
                    step.isCompleted
                      ? 'bg-emerald-500/20 border-2 border-emerald-500 text-emerald-400'
                      : step.isFailed
                      ? 'bg-rose-500/20 border-2 border-rose-500 text-rose-400'
                      : step.isActive
                      ? 'bg-indigo-500/20 border-2 border-indigo-500 text-indigo-300 animate-pulse'
                      : 'bg-slate-950 border-2 border-slate-800 text-slate-600'
                  }`}
                >
                  {step.isCompleted ? (
                    <Check className="w-3.5 h-3.5 stroke-[2.5]" />
                  ) : step.isFailed ? (
                    <XCircle className="w-3.5 h-3.5" />
                  ) : step.isActive ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-indigo-400" />
                  ) : (
                    <Circle className="w-2 h-2 fill-slate-800 text-slate-800" />
                  )}
                </div>
                {!isLast && (
                  <div
                    className={`w-0.5 h-7 transition-all my-0.5 ${
                      step.isCompleted
                        ? 'bg-emerald-500/60'
                        : step.isActive
                        ? 'bg-gradient-to-b from-indigo-500 to-slate-800'
                        : 'bg-slate-800'
                    }`}
                  />
                )}
              </div>

              <div className="flex-1 min-w-0 pt-0.5">
                <div className="flex items-center justify-between gap-1">
                  <span
                    className={`text-xs font-semibold truncate ${
                      step.isCompleted
                        ? 'text-slate-200'
                        : step.isActive
                        ? 'text-indigo-300 font-bold'
                        : step.isFailed
                        ? 'text-rose-400'
                        : 'text-slate-500'
                    }`}
                  >
                    {step.title}
                  </span>
                  <span
                    className={`text-[9px] font-mono px-1.5 py-0.5 rounded border uppercase shrink-0 ${step.pillColor}`}
                  >
                    {step.pillText}
                  </span>
                </div>
                <p className="text-[10px] text-slate-400 font-mono truncate mt-0.5">
                  {step.subtitle}
                </p>
              </div>
            </div>
          );
        })}
      </div>

      <div className="pt-3 border-t border-slate-800/80 text-[11px] font-mono space-y-1.5">
        <div className="flex items-center justify-between text-slate-400">
          <span>Estado:</span>
          <span
            className={`font-semibold ${
              status === 'ACTIVE'
                ? 'text-emerald-400'
                : status === 'STOPPED'
                ? 'text-amber-400'
                : isError
                ? 'text-rose-400'
                : 'text-indigo-400'
            }`}
          >
            {status}
          </span>
        </div>

        {tenant.frontendUrl && status === 'ACTIVE' && (
          <a
            href={tenant.frontendUrl}
            target="_blank"
            rel="noreferrer"
            className="flex items-center justify-center gap-1.5 w-full py-1.5 px-2.5 rounded-lg bg-emerald-600/20 hover:bg-emerald-600/30 text-emerald-300 border border-emerald-500/30 text-xs font-semibold transition-colors mt-2"
          >
            <span>Abrir EntradasYa (:80)</span>
            <ExternalLink className="w-3 h-3" />
          </a>
        )}
      </div>
    </div>
  );
};
