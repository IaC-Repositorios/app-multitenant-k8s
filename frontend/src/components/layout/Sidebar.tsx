import React from 'react';
import { Layers, Cloud, ShieldCheck, Terminal, Lock } from 'lucide-react';

export type ActiveTab = 'tenants' | 'cluster' | 'security' | 'terminal';

interface SidebarProps {
  activeTab: ActiveTab;
  onTabChange: (tab: ActiveTab) => void;
  activeTenantsCount: number;
  clusterActive: boolean;
}

export const Sidebar: React.FC<SidebarProps> = ({
  activeTab,
  onTabChange,
  activeTenantsCount,
  clusterActive,
}) => {
  const navItems = [
    {
      id: 'tenants' as ActiveTab,
      label: 'Tenants (Namespaces)',
      icon: Layers,
      badge: activeTenantsCount > 0 ? String(activeTenantsCount) : undefined,
    },
    {
      id: 'cluster' as ActiveTab,
      label: 'Clúster Base EKS',
      icon: Cloud,
      badge: clusterActive ? 'ON' : 'OFF',
      badgeColor: clusterActive
        ? 'bg-emerald-500/20 text-emerald-300'
        : 'bg-slate-800 text-slate-400',
    },
    {
      id: 'security' as ActiveTab,
      label: 'Checkov & Cosign',
      icon: ShieldCheck,
    },
    {
      id: 'terminal' as ActiveTab,
      label: 'Live Terminal Hub',
      icon: Terminal,
    },
  ];

  return (
    <aside className="w-64 border-r border-slate-800 bg-slate-900/40 p-4 flex flex-col justify-between shrink-0">
      <div className="space-y-6">
        <div>
          <p className="px-3 text-[11px] font-semibold text-slate-400 uppercase tracking-wider mb-2">
            Orquestación EKS
          </p>
          <nav className="space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => onTabChange(item.id)}
                  className={`w-full flex items-center justify-between px-3 py-2.5 rounded-lg text-sm font-medium transition-all cursor-pointer ${
                    isActive
                      ? 'bg-indigo-600/15 text-indigo-400 border border-indigo-500/30'
                      : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/60'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <Icon className={`w-4 h-4 ${isActive ? 'text-indigo-400' : 'text-slate-400'}`} />
                    <span>{item.label}</span>
                  </div>
                  {item.badge && (
                    <span
                      className={`px-2 py-0.5 text-[10px] rounded-full font-mono font-semibold ${
                        item.badgeColor || 'bg-indigo-500/20 text-indigo-300'
                      }`}
                    >
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>
      </div>

      {/* Caja Cerrada Architecture Summary Box */}
      <div className="p-3.5 rounded-xl bg-slate-900/90 border border-slate-800 space-y-2 text-xs">
        <div className="flex items-center gap-2 text-cyan-400 font-semibold">
          <Lock className="w-3.5 h-3.5" />
          <span>Red "Caja Cerrada"</span>
        </div>
        <p className="text-[11px] text-slate-400 leading-relaxed">
          <strong className="text-slate-200">7 Backends</strong> aislados en{' '}
          <code className="text-indigo-300">ClusterIP</code> +{' '}
          <code className="text-indigo-300">NetworkPolicy</code>. Solo{' '}
          <strong className="text-emerald-300">web (:80)</strong> sale por{' '}
          <code className="text-emerald-300">LoadBalancer</code>.
        </p>
      </div>
    </aside>
  );
};
