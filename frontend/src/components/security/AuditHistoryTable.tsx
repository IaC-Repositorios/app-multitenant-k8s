import React from 'react';
import { CheckCircle2, XCircle } from 'lucide-react';
import { SecurityAudit } from '../../types/execution.types';

interface AuditHistoryTableProps {
  audits: SecurityAudit[];
}

export const AuditHistoryTable: React.FC<AuditHistoryTableProps> = ({ audits }) => {
  if (audits.length === 0) {
    return (
      <div className="p-8 rounded-2xl bg-slate-900 border border-slate-800 text-center text-sm text-slate-400">
        Aún no hay auditorías registradas en `control_plane_k8s`. Se registrarán automáticamente al
        desplegar un tenant en AWS EKS.
      </div>
    );
  }

  return (
    <div className="rounded-2xl bg-slate-900 border border-slate-800 overflow-hidden">
      <div className="px-5 py-3.5 border-b border-slate-800">
        <h3 className="text-sm font-bold text-white">
          Historial de Auditorías Pre-Despliegue (Checkov K8s & Cosign)
        </h3>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="bg-slate-950/70 text-slate-400 font-mono uppercase">
            <tr>
              <th className="px-4 py-3">Escáner / Gate</th>
              <th className="px-4 py-3">Objetivo</th>
              <th className="px-4 py-3">Resultado</th>
              <th className="px-4 py-3">Warnings</th>
              <th className="px-4 py-3">Errores Críticos</th>
              <th className="px-4 py-3">Fecha</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/70">
            {audits.map((a) => (
              <tr key={a.id} className="hover:bg-slate-800/40">
                <td className="px-4 py-3 font-semibold text-slate-200">{a.scannerName}</td>
                <td className="px-4 py-3 font-mono text-cyan-300">{a.target}</td>
                <td className="px-4 py-3">
                  {a.passed ? (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 font-mono">
                      <CheckCircle2 className="w-3 h-3" /> PASSED
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-500/15 text-rose-300 border border-rose-500/30 font-mono">
                      <XCircle className="w-3 h-3" /> BLOCKED
                    </span>
                  )}
                </td>
                <td className="px-4 py-3 font-mono text-amber-300">{a.warnings}</td>
                <td className="px-4 py-3 font-mono text-rose-300">{a.errors}</td>
                <td className="px-4 py-3 font-mono text-slate-400">
                  {new Date(a.createdAt).toLocaleString()}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};
