import React from 'react';
import {
  Layers,
  PlusCircle,
  ShieldCheck,
  Globe,
  Cloud,
  ArrowRight,
} from 'lucide-react';
import { Tenant, EksClusterStatus } from '../types/tenant.types';
import { TenantCard } from '../components/tenants/TenantCard';

interface TenantsPageProps {
  tenants: Tenant[];
  clusterStatus: EksClusterStatus | null;
  onOpenCreateModal: () => void;
  onGoToCluster: () => void;
  onOpenTerminal: (tenant: Tenant) => void;
  onSelectTenant: (tenant: Tenant) => void;
  onStart: (id: string) => Promise<void> | void;
  onStop: (id: string) => Promise<void> | void;
  onDestroy: (id: string) => Promise<void> | void;
  onRedeploy: (id: string) => Promise<void> | void;
  onPurge: (id: string) => Promise<void> | void;
}

export const TenantsPage: React.FC<TenantsPageProps> = ({
  tenants,
  clusterStatus,
  onOpenCreateModal,
  onGoToCluster,
  onOpenTerminal,
  onSelectTenant,
  onStart,
  onStop,
  onDestroy,
  onRedeploy,
  onPurge,
}) => {
  const activeCount = tenants.filter((t) => t.status === 'ACTIVE').length;
  const verifiedCount = tenants.filter((t) => t.cosignVerified).length;
  const totalRunningPods = tenants
    .filter((t) => t.status === 'ACTIVE')
    .reduce((acc, t) => acc + 7 + (t.webReplicas || 2), 0);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-white flex items-center gap-2">
            <Layers className="w-5 h-5 text-indigo-400" />
            Tenants Multi-Namespace — EntradasYa en Amazon EKS
          </h1>
          <p className="text-xs text-slate-400 mt-1">
            Cada tenant despliega los 8 microservicios de EntradasYa dentro de un Namespace aislado (
            <code className="text-cyan-300">tenant-&lt;slug&gt;</code>) con arquitectura DevSecOps de
            "Caja Cerrada".
          </p>
        </div>
      </div>

      {/* Cluster Readiness Banner if EKS is not ACTIVE yet */}
      {clusterStatus && clusterStatus.status !== 'ACTIVE' && (
        <div className="p-4 rounded-2xl bg-indigo-950/40 border border-indigo-500/30 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <Cloud className="w-5 h-5 text-cyan-400 shrink-0 mt-0.5" />
            <div>
              <h3 className="text-sm font-bold text-white">
                Paso Previo: Clúster Base EKS ({clusterStatus.clusterName} en{' '}
                {clusterStatus.awsRegion}) — Estado: {clusterStatus.status}
              </h3>
              <p className="text-xs text-slate-300 mt-0.5">
                Aprovisiona el clúster base con OpenTofu (o vincula tu kubeconfig si ya está activo)
                desde la pestaña Clúster Base EKS antes de desplegar tenants.
              </p>
            </div>
          </div>
          <button
            onClick={onGoToCluster}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-500/30 text-cyan-300 text-xs font-semibold shrink-0 transition-colors cursor-pointer"
          >
            <span>Ir a Clúster Base EKS</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Summary KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="p-4 rounded-2xl bg-slate-900 border border-slate-800">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Namespaces Activos</span>
            <Globe className="w-4 h-4 text-emerald-400" />
          </div>
          <p className="text-2xl font-bold text-white font-mono mt-2">
            {activeCount}{' '}
            <span className="text-xs font-normal text-slate-400">/ {tenants.length}</span>
          </p>
          <p className="text-[11px] text-slate-400 mt-1">
            Con Service `LoadBalancer :80` expuesto
          </p>
        </div>

        <div className="p-4 rounded-2xl bg-slate-900 border border-slate-800">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Pods EntradasYa en Ejecución</span>
            <Layers className="w-4 h-4 text-cyan-400" />
          </div>
          <p className="text-2xl font-bold text-white font-mono mt-2">{totalRunningPods}</p>
          <p className="text-[11px] text-slate-400 mt-1">
            7 Backends (ClusterIP) + N réplicas Web por tenant
          </p>
        </div>

        <div className="p-4 rounded-2xl bg-slate-900 border border-slate-800">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Tenants Verificados con Cosign</span>
            <ShieldCheck className="w-4 h-4 text-indigo-400" />
          </div>
          <p className="text-2xl font-bold text-white font-mono mt-2">{verifiedCount}</p>
          <p className="text-[11px] text-slate-400 mt-1">
            8/8 firmas criptográficas validadas contra `cosign.pub`
          </p>
        </div>
      </div>

      {/* Tenants Grid */}
      {tenants.length === 0 ? (
        <div className="rounded-2xl bg-slate-900/60 border border-dashed border-slate-800 p-12 text-center space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-indigo-500/10 border border-indigo-500/25 flex items-center justify-center mx-auto text-indigo-400">
            <Layers className="w-6 h-6" />
          </div>
          <div className="space-y-1 max-w-md mx-auto">
            <h3 className="text-base font-bold text-white">
              Ningún tenant de EntradasYa desplegado todavía
            </h3>
            <p className="text-xs text-slate-400">
              Crea tu primer tenant (ej. <code className="text-cyan-300">demo-entradasya</code>)
              para auditar manifiestos con Checkov, verificar las 8 imágenes firmadas con Cosign y
              desplegar en un Namespace aislado de Amazon EKS.
            </p>
          </div>
          <button
            onClick={onOpenCreateModal}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-semibold shadow-lg shadow-indigo-600/20 transition-all cursor-pointer"
          >
            <PlusCircle className="w-4 h-4" />
            <span>Crear Primer Tenant en EKS</span>
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {tenants.map((tenant) => (
            <TenantCard
              key={tenant.id}
              tenant={tenant}
              onSelect={onSelectTenant}
              onOpenTerminal={onOpenTerminal}
              onStart={onStart}
              onStop={onStop}
              onDestroy={onDestroy}
              onRedeploy={onRedeploy}
              onPurge={onPurge}
            />
          ))}
        </div>
      )}
    </div>
  );
};
