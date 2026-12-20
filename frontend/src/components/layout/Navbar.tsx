import React from 'react';
import { Boxes, PlusCircle, Cloud, Wifi, WifiOff } from 'lucide-react';
import { EksClusterStatus } from '../../types/tenant.types';

interface NavbarProps {
  isConnected: boolean;
  clusterStatus: EksClusterStatus | null;
  onOpenCreateModal: () => void;
  onGoToCluster: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  isConnected,
  clusterStatus,
  onOpenCreateModal,
  onGoToCluster,
}) => {
  const eksActive = clusterStatus?.status === 'ACTIVE';
  const eksBusy =
    clusterStatus?.status === 'PROVISIONING_IAC' ||
    clusterStatus?.status === 'DESTROYING_IAC' ||
    clusterStatus?.status === 'CREATING';

  return (
    <header className="h-16 border-b border-slate-800 bg-slate-900/85 backdrop-blur-md px-6 flex items-center justify-between sticky top-0 z-40">
      <div className="flex items-center gap-3">
        <div className="p-2 bg-gradient-to-tr from-indigo-600 to-cyan-500 rounded-xl shadow-lg shadow-indigo-500/20 text-white">
          <Boxes className="w-5 h-5" />
        </div>
        <div>
          <div className="flex items-center gap-2">
            <span className="font-bold text-base tracking-tight text-white">
              ENTRADASYA K8S CONTROL PLANE
            </span>
            <span className="px-2 py-0.5 text-[11px] font-mono font-semibold rounded-full bg-cyan-500/10 text-cyan-400 border border-cyan-500/25">
              AWS EKS + OpenTofu
            </span>
          </div>
          <p className="text-xs text-slate-400 font-mono">
            Orquestador Multi-Tenant por Namespaces • Cosign • Checkov • Caja Cerrada
          </p>
        </div>
      </div>

      <div className="flex items-center gap-3">
        {/* Live EKS Base Cluster Pill */}
        <button
          onClick={onGoToCluster}
          className={`hidden md:flex items-center gap-2 px-3 py-1.5 rounded-lg border text-xs font-mono transition-all cursor-pointer ${
            eksActive
              ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300 hover:bg-emerald-500/15'
              : eksBusy
              ? 'bg-amber-500/10 border-amber-500/30 text-amber-300 animate-pulse'
              : 'bg-slate-800/80 border-slate-700 text-slate-300 hover:border-slate-600'
          }`}
          title="Ver estado del clúster base de Amazon EKS"
        >
          <Cloud className="w-3.5 h-3.5" />
          <span>
            EKS ({clusterStatus?.awsRegion || 'us-east-2'}):{' '}
            <strong>{clusterStatus?.status || 'VERIFICANDO'}</strong>
            {eksActive && clusterStatus?.nodes
              ? ` • ${clusterStatus.nodes.length} Nodos`
              : ''}
          </span>
        </button>

        {/* WS Indicator */}
        <div
          className={`hidden sm:flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-[11px] font-mono ${
            isConnected
              ? 'bg-slate-900 border-slate-800 text-emerald-400'
              : 'bg-rose-500/10 border-rose-500/25 text-rose-400'
          }`}
          title="Conexión WebSocket para streaming Xterm"
        >
          {isConnected ? <Wifi className="w-3.5 h-3.5" /> : <WifiOff className="w-3.5 h-3.5" />}
          <span>{isConnected ? 'WS Live' : 'WS Off'}</span>
        </div>

        <button
          onClick={onOpenCreateModal}
          className="flex items-center gap-2 px-4 py-2 bg-indigo-600 hover:bg-indigo-500 active:bg-indigo-700 text-white font-medium text-sm rounded-lg shadow-md shadow-indigo-600/25 transition-all cursor-pointer"
        >
          <PlusCircle className="w-4 h-4" />
          <span>Nuevo Tenant EKS</span>
        </button>
      </div>
    </header>
  );
};
