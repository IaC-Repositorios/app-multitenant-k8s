# Arquitectura y Estructura Aprovisionada — EntradasYa Multi-Tenant en AWS EKS

> **Atlas Técnico e Ilustrado del Proyecto Final**  
> **Módulo:** DCID-V1E1 — 03 · Plataformas de Contenedores y Orquestación  
> **Plataforma:** `app-multitenant-kubernetes` (Control Plane React + NestJS + PostgreSQL `control_plane_k8s`)  
> **Infraestructura Real Activa:** Amazon EKS **v1.36** (*Standard Support*) en `us-east-2` (Ohio), **2× EC2 `t3.small`**, **24 Pods activos**, **26 Contenedores**, **2 Tenants aislados**

---

## 1. Vista Global: Evolución de Clases 10 y 11 → Proyecto Final en AWS EKS

Este proyecto lleva la arquitectura de **Kubernetes "Caja Cerrada"** (Clases 10 y 11) a producción en **Amazon EKS**, automatizando tanto el clúster base con **OpenTofu** como el despliegue multi-tenant validado con **Checkov** y **Cosign**:

![Arquitectura Kubernetes en AWS EKS — Proyecto Final EntradasYa Multi-Tenant](./docs/images/arquitectura_eks_entradasya.jpg)

---

## 2. Anatomía del Control Plane EKS y Recursos Aprovisionados en AWS (`us-east-2`)

El siguiente diagrama desglosa **para qué sirve exactamente cada uno de los 5 componentes internos del Control Plane** y **qué hace cada uno de los 28 recursos aprovisionados en tu cuenta AWS (`<AWS_ACCOUNT_ID>`)** por OpenTofu y por el Cloud Controller Manager:

![Anatomía del Control Plane EKS y Recursos Aprovisionados en AWS](./docs/images/control_plane_y_recursos_aws.jpg)

### 2.1. Propósito y función de los 5 componentes del Control Plane (Gestionado por AWS)

| Componente | Propósito (¿Qué es?) | Función concreta en tu proyecto EntradasYa |
|---|---|---|
| **1. `kube-apiserver`** | Puerta de entrada REST HTTPS única del clúster. | Autentica a tu usuario AWS IAM, valida la sintaxis de los 4 manifiestos YAML de `kubectl apply -f` y coordina la comunicación con `etcd`, controladores y nodos. |
| **2. `etcd`** | Base de datos clave-valor distribuida del clúster. | Guarda el **estado deseado** de todos los objetos: Namespaces (`tenant-demo-entradasya`, `tenant-festival-andino`), Deployments, Services, ConfigMaps y **Secrets cifrados con tu llave AWS KMS**. |
| **3. `kube-scheduler`** | Planificador inteligente de ubicaciones. | Decide en cuál de los 2 Worker Nodes (`us-east-2a` o `us-east-2b`) lanzar cada Pod nuevo según recursos disponibles (`requests`), logrando por ejemplo que las 2 réplicas de `web` queden en zonas distintas (**Multi-AZ**). |
| **4. `kube-controller-manager`** | Motor de controladores declarativos. | Vigila en bucle continuo que el estado real iguale al deseado: mantiene `1` réplica en cada backend y `2` en `web`, recrea un Pod en ~3 s si muere (**Self-Healing**) y aplica el escalado **Start/Stop (`0` ↔ `1`/`2`)**. |
| **5. `Cloud Controller Manager`** | Puente entre Kubernetes y las APIs nativas de AWS. | Cuando aplicas un `Service` con `type: LoadBalancer` (solo `web`), llama a AWS EC2 para crear automáticamente un **Classic Load Balancer** público en las subredes públicas —y lo elimina al borrar el Namespace. |

### 2.2. Inventario de los recursos reales aprovisionados en tu cuenta AWS (`us-east-2`)

| Capa AWS | Recursos aprovisionados | Propósito exacto |
|---|---|---|
| **Red (VPC)** | `aws_vpc` (`10.0.0.0/16`), `aws_default_security_group` (bloqueado), `aws_internet_gateway` | Crea una red privada aislada para todo el clúster. |
| **Subredes Públicas (2 AZs)** | `10.0.1.0/24` (`us-east-2a`) y `10.0.2.0/24` (`us-east-2b`) con tag `kubernetes.io/role/elb=1` | Alojan únicamente el **NAT Gateway** y los **AWS Classic Load Balancers** públicos de cada tenant. |
| **Subredes Privadas (2 AZs)** | `10.0.11.0/24` (`us-east-2a`) y `10.0.12.0/24` (`us-east-2b`) con tag `kubernetes.io/role/internal-elb=1` | Alojan los **2 Worker Nodes `t3.small`** sin IP pública (inaccesibles directamente desde Internet). |
| **Salida Segura** | `aws_eip` + `aws_nat_gateway` + 2 `aws_route_table` (pública y privada) | Permite a los nodos privados descargar las 8 imágenes firmadas desde **Docker Hub** sin exponerse a Internet. |
| **Balanceadores (ELB)** | **2 Classic Load Balancers (`:80 → :8080`)** creados dinámicamente por Kubernetes | 1 puerta pública independiente por cada tenant (`tenant-demo-entradasya` y `tenant-festival-andino`). |
| **Seguridad e Identidad** | 2 Roles IAM (`control-plane-role`, `worker-nodes-role`) + 5 Policies adjuntas | Principio de menor privilegio para que EKS y los nodos operen ENIs, ECR/CNI y ELBs. |
| **Cifrado y Auditoría** | `aws_kms_key` (rotación anual + política CloudWatch) + `aws_cloudwatch_log_group` (30 días) | Cifra *envelope* los `Secrets` de Kubernetes en `etcd` y registra logs de `api`, `audit`, `authenticator`, `scheduler` y `controllerManager`. |
| **Cómputo y Red CNI** | `aws_launch_template` (IMDSv2 `hop_limit=1`, EBS `gp3` 30 GB cifrado) + `aws_eks_node_group` (**2× `t3.small`**) + addon `vpc-cni` | Ejecuta todos los Pods con **`ENABLE_PREFIX_DELEGATION=true`** (**110 Pods/nodo**) y **`enableNetworkPolicy=true`** (eBPF). |

---

## 3. Radiografía de los 2 Worker Nodes: Todos los 24 Pods y 26 Contenedores Individuales

A continuación puedes ver **exactamente qué corre dentro de cada máquina EC2 `t3.small`** de tu clúster en vivo (`13 Pods / 14 Contenedores` en el Nodo 1 y `11 Pods / 12 Contenedores` en el Nodo 2), distinguiendo los agentes del sistema operativo del nodo, los Pods de infraestructura (`kube-system`) y cada Pod → Contenedor de tus dos tenants:

![Radiografía de los 2 Worker Nodes — Todos los 24 Pods y 26 Contenedores reales](./docs/images/worker_nodes_pods_contenedores.jpg)

### Propósito de cada agente y Pod de infraestructura en los Worker Nodes

| Elemento del Nodo | Tipo | Dónde corre | Propósito y función exacta |
|---|---|---|---|
| **`kubelet`** | Proceso systemd del SO (Amazon Linux 2023) | En ambos nodos | Agente principal de Kubernetes en el nodo: recibe órdenes del API Server, aplica `requests/limits` de CPU/RAM, ejecuta las **3 Probes** (`startup`, `readiness`, `liveness`) y reinicia contenedores fallidos. |
| **`containerd` (v2.3)** | Runtime OCI del SO | En ambos nodos | Motor de contenedores (equivalente ligero a Docker Engine) que descarga las imágenes desde Docker Hub vía NAT Gateway y ejecuta cada contenedor aislado. |
| **Pod `aws-node`** *(Multi-Contenedor)* | `DaemonSet` (`kube-system`, 1 Pod en cada nodo) | **2 contenedores** por Pod: `aws-node` + `aws-eks-nodeagent` | • Contenedor `aws-node`: asigna IPs reales de la VPC (`10.0.11.x` / `10.0.12.x`) a cada Pod mediante **Prefix Delegation** (hasta 110 Pods/nodo).<br>• Contenedor `aws-eks-nodeagent`: aplica en el kernel de Linux (eBPF) las **`NetworkPolicies`** de aislamiento entre tenants. |
| **Pod `kube-proxy`** | `DaemonSet` (`kube-system`, 1 Pod en cada nodo) | 1 contenedor `kube-proxy` por nodo | Mantiene las reglas de red en el nodo para traducir las IPs virtuales `ClusterIP` (`172.20.x.x`) y balancear el tráfico hacia las IPs reales efímeras de los Pods. |
| **Pods `coredns` (#1 y #2)** | `Deployment` (`kube-system`, 2 réplicas HA) | 2 Pods (`10.0.12.209` y `10.0.12.208`) detrás de `172.20.0.10` | Servidor DNS interno del clúster. Traduce nombres como `events.tenant-demo-entradasya.svc.cluster.local` a su `ClusterIP` (`172.20.159.72`). |

> **Observación didáctica (Clase 10 en acción):**
> * Todos los microservicios de **EntradasYa** siguen la buena práctica **`1 Pod = 1 Contenedor`** (18 Pods → 18 Contenedores).
> * El único Pod **multi-contenedor** del clúster es el `DaemonSet` `aws-node` de AWS EKS (2 Pods × 2 Contenedores = 4 Contenedores), demostrando en la vida real tanto el patrón **DaemonSet** (1 copia automática por nodo) como el patrón **Pod Multi-Contenedor** vistos en la Clase 10.

---

## 4. Anatomía Interna de Cada Pod y Contenedor de EntradasYa (Propósito y Función)

Cada tenant despliega exactamente **8 microservicios** (9 Pods = `7 backends × 1` + `web × 2`). Este diagrama muestra qué hay **dentro de cada Pod**, su **Contenedor interno**, su responsabilidad de negocio y sus controles de seguridad:

![Anatomía Interna de los 8 Microservicios — Propósito de cada Pod y Contenedor](./docs/images/anatomia_pods_contenedores_entradasya.jpg)

### Qué envuelve a cada contenedor dentro del Pod (Seguridad y Salud)
* **Usuario no privilegiado (`SecurityContext`):** `UID 101` en `web` (`nginx-unprivileged`) y `UID 65532` (`nonroot`) en los 7 backends distroless (`allowPrivilegeEscalation: false`, `capabilities.drop: ["ALL"]`).
* **Sistema de archivos solo lectura (`readOnlyRootFilesystem: true`):** nadie puede escribir malware ni binarios en el contenedor; solo se montan volúmenes efímeros `emptyDir` en `/tmp` (y `/var/cache/nginx`, `/var/run` en `web`).
* **Inyección de configuración y secretos:**
  * `ConfigMap` `entradasya-config`: inyecta URLs internas (`http://events:4002`, `http://payments:4004`, etc.) y timeouts.
  * `ConfigMap` `web-nginx-config`: sobreescribe `/etc/nginx/conf.d/default.conf` con `resolver 172.20.0.10` y FQDNs por Namespace (`*.tenant-<slug>.svc.cluster.local`), bloqueando con **`404`** a `/api/payments`, `/api/notifications` y `/api/*/internal/`.
  * `Secret` `entradasya-secrets`: inyecta `JWT_SECRET` e `INTERNAL_API_KEY` aleatorios de **256 bits** únicos por tenant.
* **Las 3 Sondas de Salud (Clase 11):**
  1. **`startupProbe`:** confirma que la app arrancó antes de activar las demás sondas.
  2. **`readinessProbe`:** indica al `Service` cuándo el Pod está `READY 1/1` para recibir tráfico real.
  3. **`livenessProbe`:** si el proceso se congela, `kubelet` reinicia automáticamente el contenedor.

---

## 5. Modelo A: Multi-Tenant por Namespaces (Cómo Conviven 2 Tenants en 1 Clúster)

**No** se crea un clúster por tenant: existe **1 único clúster EKS compartido** (`entradasya-eks-cluster`) sobre los **mismos 2 nodos `t3.small`**, y cada cliente vive en su propio **Namespace** aislado:

![Modelo A Multi-Tenant por Namespaces en 1 Único Clúster AWS EKS](./docs/images/arquitectura_multitenant_aislamiento.jpg)

### Comparativa real y pruebas de aislamiento verificadas en vivo

| Característica | Tenant 1 (`demo-entradasya`) | Tenant 2 (`festival-andino`) |
|---|---|---|
| **Clúster EKS / Nodos EC2** | `entradasya-eks-cluster` (2× `t3.small`) | **El mismo clúster y los mismos 2 nodos** |
| **Tiempo de despliegue** | ~2m 01s *(tras crear el clúster 1 sola vez en ~12m 35s)* | **1m 31s** |
| **Namespace K8s** | `tenant-demo-entradasya` | `tenant-festival-andino` |
| **Pods propios** | 9 Pods (`7 backends + 2 web Multi-AZ`) | 9 Pods (`7 backends + 2 web Multi-AZ`) |
| **Services propios** | 7 `ClusterIP` (`<none>`) + 1 `LoadBalancer :80` | 7 `ClusterIP` (`<none>`) + 1 `LoadBalancer :80` |
| **`ClusterIP` de `auth`** | `172.20.51.83:4001` | `172.20.153.216:4001` *(mismo nombre sin colisión)* |
| **Aislamiento de datos y JWT** | Usuario o token JWT creado en Tenant 2 devuelve **`HTTP 401`** en Tenant 1 | `JWT_SECRET` de 256 bits independiente + `NetworkPolicy` eBPF |

---

## 6. Flujo Automatizado DevSecOps (Control Plane Local → AWS EKS)

```mermaid
sequenceDiagram
    autonumber
    actor Admin as DevSecOps / UI (:3000)
    participant API as Backend NestJS (:4000)
    participant PG as PostgreSQL (control_plane_k8s)
    participant Sec as Gates: Checkov & Cosign
    participant EKS as AWS EKS (Control Plane + 2 Nodos)
    participant AWS as AWS Cloud Controller (ELB)

    Admin->>API: POST /api/v1/tenants (slug, usuario0091:develop)
    API->>PG: Registra tenant (RENDERING)
    API->>EKS: update-kubeconfig + detecta CoreDNS (172.20.0.10)
    API->>API: Genera Secret 256-bit y renderiza 4 manifiestos YAML
    API->>Sec: checkov --framework kubernetes (707 controles -> 0 fallos)
    API->>Sec: cosign verify --key cosign.pub sobre las 8 imágenes Docker Hub
    API->>PG: Guarda auditorías en security_audits
    API->>EKS: kubectl apply -f (Namespace + 8 Deployments + 8 Services + 2 NetPol)
    EKS->>AWS: Solicita Classic Load Balancer (:80 -> :8080) para web
    AWS-->>EKS: Entrega hostname *.us-east-2.elb.amazonaws.com
    API->>PG: Marca tenant ACTIVE (100%) y publica URL
```

---

## 7. Estructura de Carpetas (`app-multitenant-kubernetes/`)

```text
app-multitenant-kubernetes/
├── INICIAR.md                                   # Comandos de arranque, pruebas y destrucción limpia
├── ARQUITECTURA_EKS.md                          # Este atlas técnico e ilustrado
├── docs/images/                                 # Los 5 diagramas de arquitectura en alta resolución
│   ├── arquitectura_eks_entradasya.jpg              # 1. Vista global AWS EKS ("Caja Cerrada")
│   ├── control_plane_y_recursos_aws.jpg             # 2. Control Plane (5 piezas) + 28 recursos AWS
│   ├── worker_nodes_pods_contenedores.jpg           # 3. Radiografía real de 2 Nodos, 24 Pods y 26 Contenedores
│   ├── anatomia_pods_contenedores_entradasya.jpg    # 4. Propósito y anatomía de los 8 Pods/Contenedores
│   └── arquitectura_multitenant_aislamiento.jpg     # 5. Modelo A Multi-Tenant con 2 Namespaces aislados
├── backend/                                     # Control Plane API (NestJS 11 + TypeORM + Socket.io)
│   ├── infrastructure/aws/opentofu-eks/             # OpenTofu: VPC, Subredes, NAT, IAM, KMS, EKS 1.36, t3.small
│   ├── infrastructure/kubernetes/cosign/cosign.pub  # Llave pública Cosign para las 8 imágenes
│   ├── infrastructure/kubernetes/entradasya/        # 4 plantillas YAML (Namespace, Backends, Web, NetworkPolicy)
│   └── src/modules/                                 # eks-cluster, iac-orchestrator, devsecops-scanner, tenants, audit
└── frontend/                                    # UI React 19 + Vite + Tailwind v4 + Xterm WebSocket
```

---

## 8. Verificación en AWS Console (`us-east-2`), `kubectl` y Control de Costos

### Dónde comprobar cada pieza en la Consola Web de AWS (`US East (Ohio) — us-east-2`)
1. **Amazon EKS → Clusters → `entradasya-eks-cluster` → Resources:** verás los Namespaces (`tenant-demo-entradasya`, `tenant-festival-andino`, `kube-system`), los **24 Pods**, los **16 Services** (`ClusterIP` y `LoadBalancer`), **ConfigMaps** y **Secrets**.
2. **EC2 → Instances:** verás exactamente **2 instancias `t3.small`** privadas (`10.0.11.178`, `10.0.12.129`).
3. **EC2 → Load Balancing → Load Balancers:** verás **2 Classic Load Balancers** (1 por cada tenant).
4. **VPC / NAT Gateways / IAM Roles / KMS Keys / CloudWatch Log Groups:** verás los 28 recursos base de OpenTofu.

### Comandos rápidos de inspección (`kubectl`)
```powershell
kubectl get nodes -o wide
kubectl get pods -A -o custom-columns="NS:.metadata.namespace,POD:.metadata.name,CONTAINERS:.spec.containers[*].name,IP:.status.podIP,NODE:.spec.nodeName"
kubectl get svc -A -l role
kubectl get netpol -A
```

### Costo estimado (AWS Free Plan \$100 / 6 meses) y limpieza a \$0/hora
* **Costo encendido:** EKS `1.36` (\$0.10/h) + NAT Gateway (\$0.045/h) + 2× `t3.small` (\$0.042/h) + \$0.025/h por cada tenant activo (`LoadBalancer`) ≈ **\$0.24/hora** con 2 tenants.
* **Limpieza total al terminar:** presiona **Clúster Base EKS → Destruir Clúster EKS** en `http://localhost:3000` o ejecuta:
  ```powershell
  .\app-multitenant-kubernetes\backend\infrastructure\aws\opentofu-eks\scripts\destroy-eks.ps1 -Region us-east-2 -ClusterName entradasya-eks-cluster
  ```
