import React, { useEffect, useState } from 'react';
import { ShieldCheck, RefreshCw } from 'lucide-react';
import { SecurityAudit } from '../types/execution.types';
import { tenantService } from '../services/tenant.service';
import { ScannerReportCard } from '../components/security/ScannerReportCard';
import { AuditHistoryTable } from '../components/security/AuditHistoryTable';

export const AuditPage: React.FC = () => {
  const [audits, setAudits] = useState<SecurityAudit[]>([]);
  const [loading, setLoading] = useState(false);

  const fetchAudits = async () => {
    setLoading(true);
    try {
      const data = await tenantService.getAllAudits();
      setAudits(Array.isArray(data) ? data : []);
    } catch {
      setAudits([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAudits();
  }, []);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-white flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-indigo-400" />
            DevSecOps Gate — Checkov Kubernetes & Verificación Criptográfica Cosign
          </h1>
          <p className="text-xs text-slate-400 mt-0.5">
            Evidencia de auditoría pre-despliegue: análisis estático de manifiestos YAML de
            Kubernetes y validación de las 8 imágenes firmadas en Docker Hub (`cosign.pub`).
          </p>
        </div>

        <button
          onClick={fetchAudits}
          className="p-2 rounded-xl bg-slate-900 border border-slate-800 text-slate-300 hover:text-white transition-colors cursor-pointer"
          title="Recargar auditorías"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
        </button>
      </div>

      <ScannerReportCard audits={audits} />
      <AuditHistoryTable audits={audits} />
    </div>
  );
};
