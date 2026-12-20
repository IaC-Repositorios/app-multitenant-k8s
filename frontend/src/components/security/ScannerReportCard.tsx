import React from 'react';
import { ShieldCheck, KeyRound, AlertTriangle, CheckCircle2 } from 'lucide-react';
import { SecurityAudit } from '../../types/execution.types';

interface ScannerReportCardProps {
  audits: SecurityAudit[];
}

export const ScannerReportCard: React.FC<ScannerReportCardProps> = ({ audits }) => {
  const total = audits.length;
  const passed = audits.filter((a) => a.passed).length;
  const cosignCount = audits.filter((a) =>
    a.scannerName.toLowerCase().includes('cosign'),
  ).length;
  const checkovCount = audits.filter((a) =>
    a.scannerName.toLowerCase().includes('checkov'),
  ).length;
  const totalWarnings = audits.reduce((acc, a) => acc + (a.warnings || 0), 0);

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
      <div className="p-4 rounded-2xl bg-slate-900 border border-slate-800">
        <div className="flex items-center justify-between text-slate-400 text-xs">
          <span>Auditorías Ejecutadas</span>
          <CheckCircle2 className="w-4 h-4 text-emerald-400" />
        </div>
        <p className="text-2xl font-bold text-white mt-2 font-mono">
          {passed}/{total}
        </p>
        <p className="text-[11px] text-slate-400 mt-1">Gates aprobados antes de EKS</p>
      </div>

      <div className="p-4 rounded-2xl bg-slate-900 border border-slate-800">
        <div className="flex items-center justify-between text-slate-400 text-xs">
          <span>Checkov Kubernetes</span>
          <ShieldCheck className="w-4 h-4 text-indigo-400" />
        </div>
        <p className="text-2xl font-bold text-white mt-2 font-mono">{checkovCount}</p>
        <p className="text-[11px] text-slate-400 mt-1">
          Escaneos de SecurityContext & NetworkPolicy
        </p>
      </div>

      <div className="p-4 rounded-2xl bg-slate-900 border border-slate-800">
        <div className="flex items-center justify-between text-slate-400 text-xs">
          <span>Verificaciones Cosign</span>
          <KeyRound className="w-4 h-4 text-cyan-400" />
        </div>
        <p className="text-2xl font-bold text-white mt-2 font-mono">{cosignCount}</p>
        <p className="text-[11px] text-slate-400 mt-1">
          Lotes de 8 imágenes firmadas (`cosign.pub`)
        </p>
      </div>

      <div className="p-4 rounded-2xl bg-slate-900 border border-slate-800">
        <div className="flex items-center justify-between text-slate-400 text-xs">
          <span>Advertencias Advisory</span>
          <AlertTriangle className="w-4 h-4 text-amber-400" />
        </div>
        <p className="text-2xl font-bold text-white mt-2 font-mono">{totalWarnings}</p>
        <p className="text-[11px] text-slate-400 mt-1">Hallazgos informativos no bloqueantes</p>
      </div>
    </div>
  );
};
