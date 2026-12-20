import React, { useState } from 'react';
import {
  Cloud,
  RefreshCw,
  Rocket,
  Link2,
  Trash2,
  Server,
  Loader2,
  AlertTriangle,
  CheckCircle2,
} from 'lucide-react';
import { EksClusterStatus } from '../types/tenant.types';
import { clusterService } from '../services/cluster.service';
import { TerminalView } from '../components/terminal/TerminalView';

interface EksClusterPageProps {
  clusterStatus: EksClusterStatus | null;
  onRefresh: () => Promise<void> | void;
}

export const EksClusterPage: React.FC<EksClusterPageProps> = ({
  clusterStatus,
  onRefresh,
}) => {
  const [region, setRegion] = useState(clusterStatus?.awsRegion || 'us-east-2');
  const [clusterName, setClusterName] = useState(
    clusterStatus?.clusterName || 'entradasya-eks-cluster',
  );
  const [busy, setBusy] = useState<string | null>(null);

  const isActive = clusterStatus?.status === 'ACTIVE';
  const isBusy = clusterStatus?.operationInProgress;

  const handleConnect = async () => {
    setBusy('connect');
    try {
      await clusterService.connect(region, clusterName);
      await onRefresh();
    } catch (e: any) {
      alert(`Error conectando kubeconfig: ${e.message}`);
    } finally {
      setBusy(null);
    }
  };

  const handleProvision = async () => {
    if (
      !window.confirm(
        `¿Aprovisionar el clúster base Amazon EKS '${clusterName}' (v1.36 Standard Support) en '${region}' con OpenTofu?\n\nNota: AWS EKS + NAT Gateway + 2 nodos t3.small (FreeTierEligible) tarda ~12-15 minutos y consume ~$0.21/hora de tus créditos hasta que ejecutes Destruir Clúster.`,
      )
    ) {
      return;
    }
    setBusy('provision');
    try {
      await clusterService.provision(region, clusterName);
      await onRefresh();
    } catch (e: any) {
      alert(`Error iniciando OpenTofu: ${e.message}`);
    } finally {
      setBusy(null);
    }
  };

  const handleDestroy = async () => {
    if (
      !window.confirm(
        `¿Destruir por completo el clúster EKS '${clusterName}' en '${region}'?\n\nPrimero se eliminarán automáticamente todos los Namespaces tenant-* y sus AWS LoadBalancers para evitar errores de VPC.`,
      )
    ) {
      return;
    }
    setBusy('destroy');
    try {
      await clusterService.destroy(region, clusterName);
      await onRefresh();
    } catch (e: any) {
      alert(`Error iniciando destrucción: ${e.message}`);
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-white flex items-center gap-2">
            <Cloud className="w-5 h-5 text-cyan-400" />
            Infraestructura Base — Clúster Amazon EKS con OpenTofu
          </h1>
          <p className="text-xs text-slate-400 mt-1">
            Modelo A: Un único clúster base de EKS v1.36 (2 nodos Linux `t3.small` FreeTierEligible en
            subredes privadas, Prefix Delegation para 110 pods/nodo y soporte eBPF NetworkPolicy)
            compartido por todos los tenants mediante Namespaces.
          </p>
        </div>
        <button
          onClick={onRefresh}
          className="inline-flex items-center gap-2 px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 hover:border-slate-700 text-xs text-slate-200 cursor-pointer self-start"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>Refrescar Estado AWS</span>
        </button>
      </div>

      {/* Config & Action Card */}
      <div className="p-5 rounded-2xl bg-slate-900 border border-slate-800 space-y-5">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <div>
            <label className="block text-[11px] font-semibold text-slate-400 uppercase mb-1">
              Región AWS
            </label>
            <select
              value={region}
              onChange={(e) => setRegion(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-sm font-mono text-white"
            >
              <option value="us-east-2">us-east-2 (Ohio)</option>
              <option value="us-east-1">us-east-1 (N. Virginia)</option>
              <option value="us-west-2">us-west-2 (Oregon)</option>
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-400 uppercase mb-1">
              Nombre del Clúster EKS
            </label>
            <input
              type="text"
              value={clusterName}
              onChange={(e) => setClusterName(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-sm font-mono text-white"
            />
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-400 uppercase mb-1">
              Estado en AWS EKS
            </label>
            <div className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-sm font-mono flex items-center gap-2">
              {isActive ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-400" />
              ) : isBusy ? (
                <Loader2 className="w-4 h-4 text-amber-400 animate-spin" />
              ) : (
                <AlertTriangle className="w-4 h-4 text-slate-500" />
              )}
              <span
                className={
                  isActive
                    ? 'text-emerald-400 font-bold'
                    : isBusy
                    ? 'text-amber-300 font-bold'
                    : 'text-slate-400'
                }
              >
                {clusterStatus?.status || 'DESCONOCIDO'}
              </span>
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-400 uppercase mb-1">
              CoreDNS / K8s Version
            </label>
            <div className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-sm font-mono text-cyan-300">
              {clusterStatus?.corednsIp || '10.100.0.10'} • v
              {clusterStatus?.kubernetesVersion || '1.36'}
            </div>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-slate-800">
          <button
            disabled={isBusy || busy !== null}
            onClick={handleProvision}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-xs font-bold shadow-lg shadow-indigo-600/20 cursor-pointer"
          >
            {busy === 'provision' || clusterStatus?.status === 'PROVISIONING_IAC' ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Rocket className="w-4 h-4" />
            )}
            <span>Aprovisionar EKS Base con OpenTofu</span>
          </button>

          <button
            disabled={busy !== null}
            onClick={handleConnect}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-500/30 text-cyan-300 text-xs font-semibold cursor-pointer"
          >
            {busy === 'connect' ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Link2 className="w-4 h-4" />
            )}
            <span>Vincular `kubectl` (`aws eks update-kubeconfig`)</span>
          </button>

          <button
            disabled={isBusy || busy !== null}
            onClick={handleDestroy}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/30 disabled:opacity-50 text-rose-300 text-xs font-semibold cursor-pointer ml-auto"
          >
            {busy === 'destroy' || clusterStatus?.status === 'DESTROYING_IAC' ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Trash2 className="w-4 h-4" />
            )}
            <span>Destruir Clúster EKS (Evitar Costos)</span>
          </button>
        </div>

        <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 text-[11px] font-mono text-slate-400">
          <span className="text-slate-300 font-semibold">Alternativa por terminal PowerShell:</span>{' '}
          <code className="text-cyan-300">
            .\backend\infrastructure\aws\opentofu-eks\scripts\deploy-eks.ps1 -Region {region}{' '}
            -ClusterName {clusterName}
          </code>
        </div>
      </div>

      {/* Worker Nodes Table */}
      {clusterStatus?.nodes && clusterStatus.nodes.length > 0 && (
        <div className="rounded-2xl bg-slate-900 border border-slate-800 overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-800 flex items-center gap-2">
            <Server className="w-4 h-4 text-emerald-400" />
            <h2 className="text-sm font-bold text-white">
              Worker Nodes Activos ({clusterStatus.nodes.length})
            </h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs font-mono">
              <thead className="bg-slate-950/80 text-slate-400 uppercase">
                <tr>
                  <th className="px-4 py-3">Nodo</th>
                  <th className="px-4 py-3">Estado</th>
                  <th className="px-4 py-3">Instancia</th>
                  <th className="px-4 py-3">Zona (AZ)</th>
                  <th className="px-4 py-3">IP Privada</th>
                  <th className="px-4 py-3">Máx. Pods</th>
                  <th className="px-4 py-3">Kubelet</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {clusterStatus.nodes.map((n) => (
                  <tr key={n.name} className="hover:bg-slate-800/40">
                    <td className="px-4 py-2.5 text-white">{n.name}</td>
                    <td className="px-4 py-2.5">
                      <span className="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300">
                        {n.status}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 text-cyan-300">{n.instanceType}</td>
                    <td className="px-4 py-2.5 text-slate-300">{n.zone}</td>
                    <td className="px-4 py-2.5 text-slate-300">{n.internalIp}</td>
                    <td className="px-4 py-2.5 text-emerald-300 font-bold">{n.maxPods}</td>
                    <td className="px-4 py-2.5 text-slate-400">{n.kubeletVersion}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Live OpenTofu Stream Terminal */}
      <TerminalView
        tenantId="eks-cluster"
        title="Streaming en Vivo: OpenTofu & AWS EKS CLI (eks-cluster)"
        height="420px"
      />
    </div>
  );
};
