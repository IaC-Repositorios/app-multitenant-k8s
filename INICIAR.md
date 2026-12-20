# 🚀 Guía de Operación — EntradasYa Multi-Tenant Control Plane en AWS EKS

Este proyecto (`app-multitenant-kubernetes`) es el **Control Plane DevSecOps 100% dedicado a desplegar EntradasYa (8 microservicios)** sobre **Amazon EKS (AWS)** usando **OpenTofu**, **Checkov**, **Cosign** y aislamiento por **Kubernetes Namespaces ("Caja Cerrada")**.

---

## ⚡ 1. Levantar el Control Plane Localmente (2 Terminales)

La base de datos PostgreSQL local **`control_plane_k8s`** (`localhost:5432`) y los archivos `.env` ya están configurados en `us-east-2` con el usuario Docker Hub `usuario0091` y tag `develop`.

### Terminal 1 — Backend (NestJS 11 + PostgreSQL `control_plane_k8s`)
```powershell
cd "app-multitenant-kubernetes\backend"
cmd /c npm install
cmd /c npm run start:dev
```
* **API REST:** `http://localhost:4000`
* **Swagger Docs:** `http://localhost:4000/docs`

### Terminal 2 — Frontend (React 19 + Vite + Xterm)
```powershell
cd "app-multitenant-kubernetes\frontend"
cmd /c npm install
cmd /c npm run dev
```
* **Interfaz Web:** `http://localhost:3000`

---

## ☁️ 2. Aprovisionar el Clúster Base de AWS EKS (Cuando quieras desplegar en AWS)

Tienes dos formas equivalentes de crear el clúster `entradasya-eks-cluster` en `us-east-2` (~12–15 min en AWS):

1. **Desde la UI Web (`http://localhost:3000`):**
   * Abre la pestaña **"Clúster Base EKS"** y presiona **"Aprovisionar EKS Base con OpenTofu"** (verás el streaming de `tofu init`, `tofu validate`, `checkov`, `tofu apply` y `aws eks update-kubeconfig` en la consola Xterm en vivo).
2. **Desde PowerShell:**
   ```powershell
   .\app-multitenant-kubernetes\backend\infrastructure\aws\opentofu-eks\scripts\deploy-eks.ps1 -Region us-east-2 -ClusterName entradasya-eks-cluster
   ```

> **Nota técnica:** El módulo OpenTofu despliega EKS **v1.36 (Standard Support, \$0.10/h)** sobre 2 nodos **`t3.small` (`FreeTierEligible = True`)** y configura automáticamente `ENABLE_PREFIX_DELEGATION=true` y `enableNetworkPolicy=true` en el addon `vpc-cni`, elevando la capacidad de cada nodo a **110 Pods** (220 Pods en 2 nodos) y activando la aplicación real de las `NetworkPolicies` por eBPF.

---

## 🧩 3. Desplegar y Demostrar Tenants de EntradasYa en Vivo

1. Haz clic en **"+ Nuevo Tenant EKS"** (ej. `demo-entradasya` → Namespace `tenant-demo-entradasya`).
2. Observa las **5 etapas en vivo**:
   * `1. Render YAML` (inyecta secretos de 256 bits y el FQDN de CoreDNS en el `ConfigMap` de Nginx).
   * `2. Scan K8s (Checkov)` (valida políticas de seguridad de Kubernetes).
   * `3. Verify Cosign (8 imgs)` (valida las 8 firmas criptográficas de `usuario0091/entradasya-*:develop` con `cosign.pub`).
   * `4. Apply EKS (Namespace)` (despliega los 7 backends con `ClusterIP`, `web` con `LoadBalancer :80` y 2 `NetworkPolicies`).
   * `5. LoadBalancer Ready` (obtiene el hostname DNS del ELB de AWS y habilita el botón **"Abrir LoadBalancer (:80)"**).
3. **Pruebas para el video del Proyecto Final desde el detalle del Tenant:**
   * **Caja Cerrada:** En la tabla en vivo se comprueba que los 7 backends muestran `EXTERNAL-IP: <none> (Privado)` y solo `web` tiene el DNS público en `:80`, mientras `/api/payments` responde `404`.
   * **Self-Healing:** Presiona **"Matar Pod"** sobre una de las 2 réplicas de `web` para ver cómo Kubernetes levanta un reemplazo de inmediato sin caída del servicio.
   * **Pausar / Reanudar Pods:** Presiona **"Pausar Pods (0)"** para escalar los 8 Deployments a `replicas=0` y **"Reanudar Pods"** para restaurarlos.

---

## 🧹 4. Destrucción Limpia (Cero Costos Residuales en AWS)

* **Eliminar un Tenant:** Botón **Destruir Namespace** en la UI (ejecuta `kubectl delete namespace tenant-<slug>`, eliminando Pods, Secrets y el ELB de AWS).
* **Eliminar todo el Clúster EKS al terminar tus pruebas/video:**
  * Desde la pestaña **"Clúster Base EKS"** → **"Destruir Clúster EKS"** (elimina primero todos los Namespaces con `LoadBalancer`, espera a que AWS libere las ENIs/SGs y luego ejecuta `tofu destroy -auto-approve`), o por PowerShell:
    ```powershell
    .\app-multitenant-kubernetes\backend\infrastructure\aws\opentofu-eks\scripts\destroy-eks.ps1 -Region us-east-2 -ClusterName entradasya-eks-cluster
    ```
