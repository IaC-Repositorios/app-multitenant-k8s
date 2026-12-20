import React, { useState, useEffect } from 'react';
import {
  X,
  Layers,
  CheckCircle2,
  AlertCircle,
  Loader2,
  ShieldCheck,
  Rocket,
  Lock,
} from 'lucide-react';
import { tenantService } from '../../services/tenant.service';
import { Environment, Tenant } from '../../types/tenant.types';
import { useTenantStore } from '../../stores/tenant.store';

interface TenantFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (tenant: Tenant) => void;
}

export const TenantFormModal: React.FC<TenantFormModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
}) => {
  const clusterStatus = useTenantStore((s) => s.clusterStatus);

  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [slugEditedManually, setSlugEditedManually] = useState(false);
  const [adminEmail, setAdminEmail] = useState('ops@entradasya.bo');
  const [environment, setEnvironment] = useState<Environment>('production');
  const [awsRegion, setAwsRegion] = useState('us-east-2');
  const [clusterName, setClusterName] = useState('entradasya-eks-cluster');
  const [dockerHubUser, setDockerHubUser] = useState('usuario0091');
  const [imageTag, setImageTag] = useState('develop');
  const [webReplicas, setWebReplicas] = useState(2);

  const [slugAvailable, setSlugAvailable] = useState<boolean | null>(null);
  const [checkingSlug, setCheckingSlug] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (clusterStatus?.defaults) {
      setAwsRegion(clusterStatus.defaults.awsRegion || 'us-east-2');
      setClusterName(clusterStatus.defaults.clusterName || 'entradasya-eks-cluster');
      setDockerHubUser(clusterStatus.defaults.dockerHubUser || 'usuario0091');
      setImageTag(clusterStatus.defaults.imageTag || 'develop');
    }
  }, [clusterStatus, isOpen]);

  useEffect(() => {
    if (!slugEditedManually) {
      const generated = name
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 45);
      setSlug(generated);
    }
  }, [name, slugEditedManually]);

  useEffect(() => {
    if (!slug || slug.length < 2 || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug)) {
      setSlugAvailable(null);
      return;
    }
    let active = true;
    setCheckingSlug(true);
    const timer = setTimeout(async () => {
      try {
        const res = await tenantService.checkSlug(slug);
        if (active) setSlugAvailable(res.available);
      } catch {
        if (active) setSlugAvailable(null);
      } finally {
        if (active) setCheckingSlug(false);
      }
    }, 300);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [slug]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!name.trim() || !slug.trim()) {
      setError('Completa el nombre y el identificador (slug) del tenant.');
      return;
    }
    if (slugAvailable === false) {
      setError(`El namespace 'tenant-${slug}' ya está registrado.`);
      return;
    }

    setSubmitting(true);
    try {
      const created = await tenantService.create({
        name: name.trim(),
        slug: slug.trim(),
        adminEmail: adminEmail.trim() || undefined,
        environment,
        awsRegion: awsRegion.trim(),
        clusterName: clusterName.trim(),
        dockerHubUser: dockerHubUser.trim(),
        imageTag: imageTag.trim(),
        webReplicas,
      });
      setName('');
      setSlug('');
      setSlugEditedManually(false);
      onSuccess(created);
      onClose();
    } catch (err: any) {
      setError(err.message || 'Error al iniciar despliegue en AWS EKS');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
      <div className="w-full max-w-2xl rounded-2xl bg-slate-900 border border-slate-800 shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 bg-slate-950/70 border-b border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-indigo-600/20 border border-indigo-500/30 text-indigo-400">
              <Layers className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-white">
                Desplegar Nuevo Tenant EntradasYa en AWS EKS
              </h2>
              <p className="text-xs text-slate-400 font-mono">
                8 Microservicios • Namespace Aislado • Cosign Verified • LoadBalancer :80
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-5">
          {clusterStatus && clusterStatus.status !== 'ACTIVE' && (
            <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-300 text-xs flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <div>
                <strong>Aviso sobre Clúster Base EKS ({clusterStatus.clusterName}):</strong> estado
                actual <code className="font-mono">{clusterStatus.status}</code>. Asegúrate de que
                el clúster EKS esté en estado <code className="font-mono">ACTIVE</code> antes de
                desplegar un tenant.
              </div>
            </div>
          )}

          {error && (
            <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* Row 1: Name & Slug/Namespace */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                Nombre del Tenant / Productora *
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ej. Productora Conciertos Sur"
                className="w-full px-3.5 py-2 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white focus:outline-none focus:border-indigo-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                Identificador (`slug`) → Namespace K8s *
              </label>
              <div className="relative">
                <input
                  type="text"
                  required
                  value={slug}
                  onChange={(e) => {
                    setSlugEditedManually(true);
                    setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ''));
                  }}
                  placeholder="demo-entradasya"
                  className="w-full px-3.5 py-2 pr-9 rounded-xl bg-slate-950 border border-slate-800 text-sm font-mono text-cyan-300 focus:outline-none focus:border-indigo-500"
                />
                <div className="absolute right-3 top-2.5">
                  {checkingSlug ? (
                    <Loader2 className="w-4 h-4 text-slate-400 animate-spin" />
                  ) : slugAvailable === true ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                  ) : slugAvailable === false ? (
                    <AlertCircle className="w-4 h-4 text-rose-400" />
                  ) : null}
                </div>
              </div>
              <p className="text-[11px] font-mono text-slate-400 mt-1">
                Namespace EKS:{' '}
                <span className="text-cyan-400 font-semibold">
                  tenant-{slug || '<slug>'}
                </span>
              </p>
            </div>
          </div>

          {/* Row 2: Docker Hub Registry & Image Tag */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                Usuario Docker Hub (Cosign) *
              </label>
              <input
                type="text"
                required
                value={dockerHubUser}
                onChange={(e) => setDockerHubUser(e.target.value)}
                className="w-full px-3.5 py-2 rounded-xl bg-slate-950 border border-slate-800 text-sm font-mono text-white focus:outline-none focus:border-indigo-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                Tag Firmado *
              </label>
              <input
                type="text"
                required
                value={imageTag}
                onChange={(e) => setImageTag(e.target.value)}
                className="w-full px-3.5 py-2 rounded-xl bg-slate-950 border border-slate-800 text-sm font-mono text-emerald-300 focus:outline-none focus:border-indigo-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                Réplicas `web` (Gateway)
              </label>
              <select
                value={webReplicas}
                onChange={(e) => setWebReplicas(Number(e.target.value))}
                className="w-full px-3.5 py-2 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white focus:outline-none focus:border-indigo-500"
              >
                <option value={2}>2 réplicas (Balanceo + Self-Healing)</option>
                <option value={3}>3 réplicas (Alta disponibilidad)</option>
                <option value={1}>1 réplica (Mínimo)</option>
              </select>
            </div>
          </div>

          {/* Row 3: Cluster, Region & Environment */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                Región AWS EKS
              </label>
              <select
                value={awsRegion}
                onChange={(e) => setAwsRegion(e.target.value)}
                className="w-full px-3.5 py-2 rounded-xl bg-slate-950 border border-slate-800 text-sm font-mono text-white focus:outline-none focus:border-indigo-500"
              >
                <option value="us-east-2">us-east-2 (Ohio)</option>
                <option value="us-east-1">us-east-1 (N. Virginia)</option>
                <option value="us-west-2">us-west-2 (Oregon)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                Clúster EKS Destino
              </label>
              <input
                type="text"
                value={clusterName}
                onChange={(e) => setClusterName(e.target.value)}
                className="w-full px-3.5 py-2 rounded-xl bg-slate-950 border border-slate-800 text-sm font-mono text-white focus:outline-none focus:border-indigo-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                Entorno
              </label>
              <select
                value={environment}
                onChange={(e) => setEnvironment(e.target.value as Environment)}
                className="w-full px-3.5 py-2 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white focus:outline-none focus:border-indigo-500"
              >
                <option value="production">production</option>
                <option value="staging">staging</option>
                <option value="development">development</option>
              </select>
            </div>
          </div>

          {/* Summary Box */}
          <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 space-y-1.5 text-xs">
            <div className="flex items-center justify-between text-slate-300 font-semibold">
              <span className="flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-emerald-400" />
                Arquitectura a Desplegar en EKS:
              </span>
              <span className="font-mono text-[11px] text-indigo-300">
                Total: {7 + webReplicas} Pods + 8 Services
              </span>
            </div>
            <p className="text-[11px] text-slate-400 leading-relaxed">
              <Lock className="w-3 h-3 inline mr-1 text-cyan-400" />
              <strong>7 Backends</strong> (<code>auth</code>, <code>events</code>,{' '}
              <code>orders</code>, <code>payments</code>, <code>tickets</code>,{' '}
              <code>notifications</code>, <code>checkin</code>) con <code>replicas: 1</code> +{' '}
              <code>ClusterIP</code> privado, y <strong>1 Frontend/API Gateway</strong> (
              <code>web</code>) con <code>replicas: {webReplicas}</code> expuesto por{' '}
              <code>LoadBalancer :80</code>.
            </p>
          </div>

          {/* Actions */}
          <div className="flex items-center justify-end gap-3 pt-2 border-t border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-sm font-medium transition-colors cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={submitting || slugAvailable === false}
              className="flex items-center gap-2 px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-sm font-semibold shadow-lg shadow-indigo-600/25 transition-all cursor-pointer"
            >
              {submitting ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Rocket className="w-4 h-4" />
              )}
              <span>Verificar Cosign y Desplegar en EKS</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
