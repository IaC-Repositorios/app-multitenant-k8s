import React, { useEffect, useState, useCallback } from 'react';
import {
  ArrowLeft,
  ExternalLink,
  RefreshCw,
  ShieldCheck,
  Layers,
  Play,
  Square,
  Trash2,
  RotateCw,
  Flame,
  Lock,
  Globe,
  Loader2,
} from 'lucide-react';
import { Tenant, TenantK8sLiveStatus } from '../types/tenant.types';
import { tenantService } from '../services/tenant.service';
import { TerminalView } from '../components/terminal/TerminalView';
import { PipelineStatusNodes } from '../components/terminal/PipelineStatusNodes';

interface TenantDetailPageProps {
  tenant: Tenant;
  onBack: () => void;
  onStart: (id: string) => Promise<void> | void;
  onStop: (id: string) => Promise<void> | void;
  onDestroy: (id: string) => Promise<void> | void;
  onRedeploy: (id: string) => Promise<void> | void;
  onPurge: (id: string) => Promise<void> | void;
}

export const TenantDetailPage: React.FC<TenantDetailPageProps> = ({
  tenant,
  onBack,
  onStart,
  onStop,
  onDestroy,
  onRedeploy,
}) => {
  const [k8sStatus, setK8sStatus] = useState<TenantK8sLiveStatus | null>(null);
  const [loadingK8s, setLoadingK8s] = useState(false);
  const [deletingPod, setDeletingPod] = useState<string | null>(null);
  const [busyPower, setBusyPower] = useState(false);

  const fetchK8s = useCallback(async () => {
    setLoadingK8s(true);
    try {
      const data = await tenantService.getK8sStatus(tenant.id);
      setK8sStatus(data);
    } catch {
      // Cluster might not be connected yet
    } finally {
      setLoadingK8s(false);
    }
  }, [tenant.id]);

  useEffect(() => {
    fetchK8s();
    const timer = setInterval(fetchK8s, 6000);
    return () => clearInterval(timer);
  }, [fetchK8s]);

  const handleSelfHealingTest = async (podName: string) => {
    setDeletingPod(podName);
    try {
      await tenantService.deletePodForSelfHealing(tenant.id, podName);
      setTimeout(fetchK8s, 1200);
      setTimeout(fetchK8s, 3500);
    } catch (e: any) {
      alert(`Error al eliminar Pod: ${e.message}`);
    } finally {
      setDeletingPod(null);
    }
  };

  const liveUrl = k8sStatus?.loadBalancerUrl || tenant.frontendUrl;

  return (
    <div className="space-y-6">
      {/* Top Bar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-slate-800">
        <div className="flex items-start gap-3">
          <button
            onClick={onBack}
            className="p-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-300 transition-colors cursor-pointer mt-0.5"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div>
            <div className="flex items-center gap-2.5 flex-wrap">
              <h1 className="text-xl font-bold text-white">{tenant.name}</h1>
              <span className="px-2.5 py-0.5 rounded-md bg-cyan-500/10 border border-cyan-500/30 text-cyan-300 text-xs font-mono flex items-center gap-1">
                <Layers className="w-3.5 h-3.5" />
                {tenant.namespace}
              </span>
              {tenant.cosignVerified && (
                <span className="px-2.5 py-0.5 rounded-md bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs font-mono flex items-center gap-1">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  Cosign 8/8 Verified
                </span>
              )}
            </div>
            <p className="text-xs text-slate-400 font-mono mt-1">
              Clúster: {tenant.clusterName} ({tenant.awsRegion}) • Imágenes:{' '}
              {tenant.dockerHubUser}/entradasya-*:{tenant.imageTag} • CoreDNS:{' '}
              {tenant.corednsIp || 'auto'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {liveUrl && (
            <a
              href={liveUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold shadow-lg shadow-emerald-600/20 transition-all"
            >
              <Globe className="w-4 h-4" />
              <span>Abrir LoadBalancer (:80)</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          )}

          {tenant.status === 'ACTIVE' && (
            <button
              disabled={busyPower}
              onClick={async () => {
                setBusyPower(true);
                try {
                  await onStop(tenant.id);
                  await fetchK8s();
                } finally {
                  setBusyPower(false);
                }
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/30 text-amber-300 text-xs font-semibold cursor-pointer"
            >
              {busyPower ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Square className="w-3.5 h-3.5" />}
              <span>Pausar Pods (0)</span>
            </button>
          )}

          {tenant.status === 'STOPPED' && (
            <button
              disabled={busyPower}
              onClick={async () => {
                setBusyPower(true);
                try {
                  await onStart(tenant.id);
                  await fetchK8s();
                } finally {
                  setBusyPower(false);
                }
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/30 text-emerald-300 text-xs font-semibold cursor-pointer"
            >
              {busyPower ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5" />}
              <span>Reanudar Pods</span>
            </button>
          )}

          <button
            onClick={() => onRedeploy(tenant.id)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold cursor-pointer"
          >
            <RotateCw className="w-3.5 h-3.5" />
            <span>Re-aplicar</span>
          </button>

          <button
            onClick={() => {
              if (
                window.confirm(
                  `¿Eliminar el Namespace '${tenant.namespace}' en AWS EKS y destruir su LoadBalancer?`,
                )
              ) {
                onDestroy(tenant.id);
              }
            }}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/30 text-rose-300 text-xs font-semibold cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Destruir Namespace</span>
          </button>
        </div>
      </div>

      {/* Live 8 Microservices Services Table ("Caja Cerrada" Verification) */}
      <div className="rounded-2xl bg-slate-900 border border-slate-800 overflow-hidden shadow-xl">
        <div className="px-5 py-3.5 border-b border-slate-800 flex items-center justify-between">
          <div>
            <h2 className="text-sm font-bold text-white flex items-center gap-2">
              <Lock className="w-4 h-4 text-cyan-400" />
              Estado en Vivo de los 8 Microservicios — Arquitectura "Caja Cerrada" (Services & Deployments)
            </h2>
            <p className="text-[11px] text-slate-400 mt-0.5">
              Verifica en tiempo real que los 7 backends tienen{' '}
              <code className="text-slate-300">EXTERNAL-IP: &lt;none&gt;</code> (ClusterIP) y
              únicamente <code className="text-emerald-300">web</code> posee hostname público
              LoadBalancer en puerto 80.
            </p>
          </div>
          <button
            onClick={fetchK8s}
            className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer"
            title="Actualizar kubectl get svc,pods"
          >
            <RefreshCw className={`w-4 h-4 ${loadingK8s ? 'animate-spin' : ''}`} />
          </button>
        </div>

        {!k8sStatus || !k8sStatus.namespaceExists ? (
          <div className="p-6 text-center text-xs text-slate-400 font-mono">
            {k8sStatus?.clusterConnected === false
              ? 'kubectl aún no está conectado a un clúster EKS activo.'
              : `El Namespace '${tenant.namespace}' aún no está activo en el clúster (estado del tenant: ${tenant.status}).`}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs font-mono">
              <thead className="bg-slate-950/80 text-slate-400 uppercase">
                <tr>
                  <th className="px-4 py-3">Microservicio</th>
                  <th className="px-4 py-3">Tipo Service</th>
                  <th className="px-4 py-3">Cluster-IP</th>
                  <th className="px-4 py-3">External-IP / ELB DNS</th>
                  <th className="px-4 py-3">Puerto</th>
                  <th className="px-4 py-3">Réplicas Ready</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {k8sStatus.services.map((svc) => {
                  const isLb = svc.serviceType === 'LoadBalancer';
                  const allReady =
                    svc.desiredReplicas > 0 && svc.readyReplicas === svc.desiredReplicas;
                  return (
                    <tr key={svc.name} className="hover:bg-slate-800/40">
                      <td className="px-4 py-2.5 font-bold text-white">{svc.name}</td>
                      <td className="px-4 py-2.5">
                        <span
                          className={`px-2 py-0.5 rounded border text-[11px] font-bold ${
                            isLb
                              ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                              : 'bg-indigo-500/10 text-indigo-300 border-indigo-500/25'
                          }`}
                        >
                          {svc.serviceType}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 text-slate-300">{svc.clusterIp}</td>
                      <td className="px-4 py-2.5">
                        {svc.externalEndpoint !== '<none>' ? (
                          <span className="text-emerald-300 break-all">{svc.externalEndpoint}</span>
                        ) : (
                          <span className="text-slate-500">&lt;none&gt; (Privado)</span>
                        )}
                      </td>
                      <td className="px-4 py-2.5 text-slate-300">
                        {svc.port} → {svc.targetPort}
                      </td>
                      <td className="px-4 py-2.5">
                        <span
                          className={`px-2 py-0.5 rounded ${
                            allReady
                              ? 'bg-emerald-500/15 text-emerald-300'
                              : svc.desiredReplicas === 0
                              ? 'bg-amber-500/15 text-amber-300'
                              : 'bg-indigo-500/15 text-indigo-300'
                          }`}
                        >
                          {svc.readyReplicas}/{svc.desiredReplicas}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Live Pods Table with 1-Click Self-Healing Demo */}
      {k8sStatus?.namespaceExists && k8sStatus.pods.length > 0 && (
        <div className="rounded-2xl bg-slate-900 border border-slate-800 overflow-hidden shadow-xl">
          <div className="px-5 py-3.5 border-b border-slate-800">
            <h2 className="text-sm font-bold text-white flex items-center gap-2">
              <Flame className="w-4 h-4 text-amber-400" />
              Pods Efímeros en `{tenant.namespace}` — Prueba de Self-Healing en Vivo
            </h2>
            <p className="text-[11px] text-slate-400 mt-0.5">
              Puedes eliminar cualquier Pod (ej. una réplica de <code className="text-cyan-300">web</code>)
              para demostrar en vivo cómo el controlador Deployment de Kubernetes levanta un sustituto de inmediato.
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs font-mono">
              <thead className="bg-slate-950/80 text-slate-400 uppercase">
                <tr>
                  <th className="px-4 py-3">Nombre del Pod</th>
                  <th className="px-4 py-3">App</th>
                  <th className="px-4 py-3">Estado</th>
                  <th className="px-4 py-3">Ready</th>
                  <th className="px-4 py-3">Restarts</th>
                  <th className="px-4 py-3">IP Efímera</th>
                  <th className="px-4 py-3">Worker Node</th>
                  <th className="px-4 py-3 text-right">Self-Healing</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {k8sStatus.pods.map((pod) => (
                  <tr key={pod.name} className="hover:bg-slate-800/40">
                    <td className="px-4 py-2.5 text-slate-200">{pod.name}</td>
                    <td className="px-4 py-2.5 text-cyan-300">{pod.app}</td>
                    <td className="px-4 py-2.5">
                      <span
                        className={`px-2 py-0.5 rounded text-[11px] ${
                          pod.phase === 'Running' && pod.ready
                            ? 'bg-emerald-500/15 text-emerald-300'
                            : pod.phase === 'Terminating'
                            ? 'bg-rose-500/15 text-rose-300'
                            : 'bg-amber-500/15 text-amber-300'
                        }`}
                      >
                        {pod.phase}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 text-slate-300">{pod.readyRatio}</td>
                    <td className="px-4 py-2.5 text-slate-400">{pod.restarts}</td>
                    <td className="px-4 py-2.5 text-slate-400">{pod.podIp}</td>
                    <td className="px-4 py-2.5 text-slate-400 truncate max-w-[160px]">
                      {pod.nodeName}
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      <button
                        disabled={deletingPod === pod.name || pod.phase === 'Terminating'}
                        onClick={() => handleSelfHealingTest(pod.name)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-500/10 hover:bg-rose-500/25 border border-rose-500/30 text-rose-300 text-[11px] transition-colors cursor-pointer disabled:opacity-40"
                        title="Ejecuta kubectl delete pod para demostrar autorrecuperación en vivo"
                      >
                        {deletingPod === pod.name ? (
                          <Loader2 className="w-3 h-3 animate-spin" />
                        ) : (
                          <Flame className="w-3 h-3" />
                        )}
                        <span>Matar Pod</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Embedded Live Terminal + 5-Stage Pipeline Nodes */}
      <div className="grid grid-cols-1 lg:grid-cols-4 gap-4 items-stretch">
        <div className="lg:col-span-3 flex flex-col">
          <TerminalView
            tenantId={tenant.id}
            title={`Consola EKS: ${tenant.namespace}`}
            height="420px"
          />
        </div>
        <div className="lg:col-span-1 flex flex-col">
          <PipelineStatusNodes tenant={tenant} />
        </div>
      </div>
    </div>
  );
};
