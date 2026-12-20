import React, { useState, useEffect, useCallback } from 'react';
import { Navbar } from './components/layout/Navbar';
import { Sidebar, ActiveTab } from './components/layout/Sidebar';
import { TenantsPage } from './pages/TenantsPage';
import { TenantDetailPage } from './pages/TenantDetailPage';
import { EksClusterPage } from './pages/EksClusterPage';
import { AuditPage } from './pages/AuditPage';
import { TerminalView } from './components/terminal/TerminalView';
import { PipelineStatusNodes } from './components/terminal/PipelineStatusNodes';
import { TenantFormModal } from './components/tenants/TenantFormModal';
import { useSocket } from './hooks/useSocket';
import { useTerminalStream } from './hooks/useTerminalStream';
import { tenantService } from './services/tenant.service';
import { clusterService } from './services/cluster.service';
import { Tenant } from './types/tenant.types';
import { useTenantStore } from './stores/tenant.store';

export function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('tenants');
  const [isModalOpen, setIsModalOpen] = useState(false);

  const { socket, isConnected } = useSocket();
  const tenants = useTenantStore((s) => s.tenants);
  const setTenants = useTenantStore((s) => s.setTenants);
  const selectedTenant = useTenantStore((s) => s.selectedTenant);
  const setSelectedTenant = useTenantStore((s) => s.setSelectedTenant);
  const clusterStatus = useTenantStore((s) => s.clusterStatus);
  const setClusterStatus = useTenantStore((s) => s.setClusterStatus);
  const safeTenants = Array.isArray(tenants) ? tenants : [];

  useTerminalStream(socket);

  const fetchTenants = useCallback(async () => {
    try {
      const data = await tenantService.getAll();
      setTenants(Array.isArray(data) ? data : []);
    } catch {}
  }, [setTenants]);

  const fetchCluster = useCallback(async () => {
    try {
      const st = await clusterService.getStatus();
      setClusterStatus(st);
    } catch {}
  }, [setClusterStatus]);

  useEffect(() => {
    fetchTenants();
    fetchCluster();
    const t1 = setInterval(fetchTenants, 6000);
    const t2 = setInterval(fetchCluster, 15000);
    return () => {
      clearInterval(t1);
      clearInterval(t2);
    };
  }, [fetchTenants, fetchCluster]);

  const handleStart = async (id: string) => {
    try {
      const updated = await tenantService.start(id);
      useTenantStore.getState().updateTenantStatus(id, updated.status, updated.progress);
      await fetchTenants();
    } catch (e: any) {
      alert(`Error al reanudar Pods del tenant: ${e.message}`);
    }
  };

  const handleStop = async (id: string) => {
    try {
      const updated = await tenantService.stop(id);
      useTenantStore.getState().updateTenantStatus(id, updated.status, updated.progress);
      await fetchTenants();
    } catch (e: any) {
      alert(`Error al pausar Pods del tenant: ${e.message}`);
    }
  };

  const handleDestroy = async (id: string) => {
    try {
      const targetTenant = safeTenants.find((t) => t.id === id);
      await tenantService.destroy(id);
      fetchTenants();
      if (targetTenant) {
        setSelectedTenant(targetTenant);
        setActiveTab('terminal');
      }
    } catch (e: any) {
      alert(`Error al eliminar Namespace en EKS: ${e.message}`);
    }
  };

  const handleRedeploy = async (id: string) => {
    try {
      const targetTenant = safeTenants.find((t) => t.id === id);
      await tenantService.redeploy(id);
      fetchTenants();
      if (targetTenant) {
        setSelectedTenant(targetTenant);
        setActiveTab('terminal');
      }
    } catch (e: any) {
      alert(`Error al redesplegar tenant: ${e.message}`);
    }
  };

  const handlePurge = async (id: string) => {
    try {
      await tenantService.purge(id);
      fetchTenants();
      if (selectedTenant?.id === id) {
        setSelectedTenant(null);
      }
    } catch (e: any) {
      alert(`Error al purgar registro: ${e.message}`);
    }
  };

  const handleOpenTerminal = (t: Tenant) => {
    setSelectedTenant(t);
    setActiveTab('terminal');
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col font-sans">
      <Navbar
        isConnected={isConnected}
        clusterStatus={clusterStatus}
        onOpenCreateModal={() => setIsModalOpen(true)}
        onGoToCluster={() => {
          setSelectedTenant(null);
          setActiveTab('cluster');
        }}
      />

      <div className="flex-1 flex overflow-hidden">
        <Sidebar
          activeTab={activeTab}
          onTabChange={(tab) => {
            setActiveTab(tab);
            if (tab !== 'tenants' && tab !== 'terminal') {
              setSelectedTenant(null);
            }
          }}
          activeTenantsCount={safeTenants.filter((t) => t.status === 'ACTIVE').length}
          clusterActive={clusterStatus?.status === 'ACTIVE'}
        />

        <main className="flex-1 overflow-y-auto p-6 md:p-8">
          <div className="max-w-7xl mx-auto">
            {selectedTenant && activeTab === 'tenants' ? (
              <TenantDetailPage
                tenant={selectedTenant}
                onBack={() => setSelectedTenant(null)}
                onStart={handleStart}
                onStop={handleStop}
                onDestroy={handleDestroy}
                onRedeploy={handleRedeploy}
                onPurge={handlePurge}
              />
            ) : (
              <>
                {activeTab === 'tenants' && (
                  <TenantsPage
                    tenants={safeTenants}
                    clusterStatus={clusterStatus}
                    onOpenCreateModal={() => setIsModalOpen(true)}
                    onGoToCluster={() => setActiveTab('cluster')}
                    onOpenTerminal={handleOpenTerminal}
                    onSelectTenant={(t) => setSelectedTenant(t)}
                    onStart={handleStart}
                    onStop={handleStop}
                    onDestroy={handleDestroy}
                    onRedeploy={handleRedeploy}
                    onPurge={handlePurge}
                  />
                )}

                {activeTab === 'cluster' && (
                  <EksClusterPage
                    clusterStatus={clusterStatus}
                    onRefresh={fetchCluster}
                  />
                )}

                {activeTab === 'security' && <AuditPage />}

                {activeTab === 'terminal' && (
                  <div className="space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <h1 className="text-xl font-bold text-white">
                        Live Terminal Hub — Streaming AWS EKS, Cosign & Checkov
                      </h1>
                      <div className="flex items-center gap-2">
                        <span className="text-xs text-slate-400">Canal de Logs:</span>
                        <select
                          value={selectedTenant?.id || ''}
                          onChange={(e) => {
                            const val = e.target.value;
                            if (!val) {
                              setSelectedTenant(null);
                            } else {
                              const found = safeTenants.find((t) => t.id === val) || null;
                              setSelectedTenant(found);
                            }
                          }}
                          className="px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-xs font-mono text-cyan-300"
                        >
                          <option value="">Stream Global (Todos los eventos)</option>
                          {safeTenants.map((t) => (
                            <option key={t.id} value={t.id}>
                              {t.namespace} ({t.status})
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 lg:grid-cols-4 gap-4 items-stretch">
                      <div
                        className={
                          selectedTenant
                            ? 'lg:col-span-3 flex flex-col'
                            : 'lg:col-span-4 flex flex-col'
                        }
                      >
                        <TerminalView
                          tenantId={selectedTenant?.id || ''}
                          title={
                            selectedTenant
                              ? `Streaming EKS: ${selectedTenant.namespace}`
                              : 'Global EKS & DevSecOps Stream'
                          }
                          height="560px"
                        />
                      </div>
                      {selectedTenant && (
                        <div className="lg:col-span-1 flex flex-col">
                          <PipelineStatusNodes tenant={selectedTenant} />
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        </main>
      </div>

      <TenantFormModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onSuccess={(created) => {
          fetchTenants();
          setSelectedTenant(created);
          setActiveTab('terminal');
        }}
      />
    </div>
  );
}

export default App;
