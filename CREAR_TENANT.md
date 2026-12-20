# Guía Paso a Paso — Crear un Tenant y Verificar Recursos en AWS EKS

Esta guía detalla el flujo completo para **crear y desplegar un nuevo tenant de EntradasYa** (8 microservicios aislados por Namespace) en **Amazon EKS**, así como los pasos exactos para **verificar cada recurso aprovisionado** en el Control Plane, en el clúster Kubernetes (`kubectl`) y en tu cuenta de **AWS** (Consola Web y AWS CLI).

> **Documentos relacionados:**
> - Arranque local y despliegue del clúster base: [INICIAR.md](./INICIAR.md)
> - Arquitectura detallada y diagramas: [ARQUITECTURA_EKS.md](./ARQUITECTURA_EKS.md)

---

## 0. Prerrequisitos antes de crear un Tenant

Antes de lanzar un tenant, confirma que se cumplen estas 3 condiciones:

1. **Control Plane local activo** (ver [INICIAR.md](./INICIAR.md)):
   - Backend NestJS corriendo en `http://localhost:4000` (Swagger en `http://localhost:4000/docs`).
   - Frontend React corriendo en `http://localhost:3000`.
   - PostgreSQL local (`control_plane_k8s` en `localhost:5432`) en ejecución.
2. **Clúster base de Amazon EKS en estado `ACTIVE`**:
   - En la barra superior de `http://localhost:3000` el indicador debe mostrar `EKS (us-east-2): ACTIVE • 2 Nodos` (o desde la pestaña **Clúster Base EKS**).
   - Si todavía no existe el clúster `entradasya-eks-cluster`, aprovisiónalo primero desde **Clúster Base EKS → Aprovisionar EKS Base con OpenTofu** (~12–15 min).
3. **Sesión AWS CLI y `kubectl` configurados** en tu equipo:
   ```powershell
   aws sts get-caller-identity
   aws eks update-kubeconfig --region us-east-2 --name entradasya-eks-cluster
   kubectl get nodes
   ```

---

## 1. Pasos para Crear un Tenant

Puedes crear un tenant desde la **Interfaz Web (recomendado)** o directamente mediante la **API REST / Swagger**.

### Opción A — Desde la Interfaz Web (`http://localhost:3000`)

1. Abre `http://localhost:3000` en tu navegador.
2. Haz clic en el botón **`+ Nuevo Tenant EKS`** (en la barra superior derecha) o **`Crear Primer Tenant en EKS`** (si aún no hay tenants).
3. Completa el formulario **"Desplegar Nuevo Tenant EntradasYa en AWS EKS"**:

| Campo | Ejemplo | Reglas / Valor por defecto |
|---|---|---|
| **Nombre del Tenant / Productora \*** | `Demo EntradasYa` | Mínimo 3, máximo 100 caracteres. |
| **Identificador (`slug`) \*** | `demo-entradasya` | Se autogenera desde el nombre. Solo minúsculas, números y guiones (`^[a-z0-9]+(-[a-z0-9]+)*$`). Define el Namespace: **`tenant-demo-entradasya`**. Verifica disponibilidad en vivo (check verde). |
| **Usuario Docker Hub (Cosign) \*** | `usuario0091` | Usuario propietario de las 8 imágenes firmadas (`entradasya-*`). |
| **Tag Firmado \*** | `develop` | Etiqueta de las imágenes verificadas con `cosign.pub`. |
| **Réplicas `web` (Gateway)** | `2 réplicas` | Opciones: `1`, `2` (recomendado: balanceo Multi-AZ + Self-Healing) o `3`. |
| **Región AWS EKS** | `us-east-2` | `us-east-2` (Ohio), `us-east-1` o `us-west-2`. Debe coincidir con tu clúster base. |
| **Clúster EKS Destino** | `entradasya-eks-cluster` | Nombre exacto del clúster EKS activo. |
| **Entorno** | `production` | `production`, `staging` o `development`. |

4. Revisa el recuadro resumen: confirmará el despliegue de **9 Pods** (`7 Backends × 1` + `web × 2`) y **8 Services** (`7 ClusterIP` + `1 LoadBalancer :80`).
5. Haz clic en **`Verificar Cosign y Desplegar en EKS`**.
6. La interfaz te redirigirá automáticamente a **Live Terminal Hub**, donde verás el progreso en tiempo real de las **5 etapas del pipeline DevSecOps** (~1.5 a 2 minutos):

| Etapa | Progreso | Qué ejecuta el Control Plane automáticamente |
|---|---|---|
| **1. Render YAML & CoreDNS Discovery** | `15%` | Ejecuta `aws eks update-kubeconfig`, detecta la IP interna de `kube-dns` (ej. `172.20.0.10` o `10.100.0.10`), genera secretos aleatorios de **256 bits** (`JWT_SECRET` e `INTERNAL_API_KEY`) y renderiza los 4 manifiestos YAML en `%TEMP%\entradasya-tenants\<slug>\k8s\`. |
| **2. Scan K8s (Checkov)** | `35%` | Audita los 4 manifiestos YAML renderizados con `checkov --framework kubernetes` y guarda el resultado en `security_audits`. |
| **3. Verify Cosign (8 imágenes)** | `55%` | Verifica criptográficamente con `cosign.pub` las firmas de las 8 imágenes `usuario0091/entradasya-*:develop` (`auth`, `events`, `orders`, `payments`, `tickets`, `notifications`, `checkin`, `frontend`). Si alguna falla, aborta el despliegue. |
| **4. Apply EKS (Namespace)** | `75%` | Ejecuta `kubectl apply -f` creando el Namespace `tenant-<slug>`, 2 ConfigMaps, 1 Secret, 8 Deployments, 8 Services y 2 NetworkPolicies ("Caja Cerrada"). |
| **5. Rollout & AWS LoadBalancer (:80)** | `90% → 100%` | Espera `kubectl rollout status` de `web` y `auth`, y consulta hasta que el AWS Cloud Controller asigna el DNS público del Classic Load Balancer (`*.us-east-2.elb.amazonaws.com`). Al finalizar, marca el tenant como **`ACTIVE`**. |

---

### Opción B — Desde PowerShell (API REST) o Swagger (`http://localhost:4000/docs`)

Si prefieres crear el tenant por línea de comandos:

```powershell
$body = @{
    name          = "Festival Andino"
    slug          = "festival-andino"
    adminEmail    = "ops@entradasya.bo"
    environment   = "production"
    awsRegion     = "us-east-2"
    clusterName   = "entradasya-eks-cluster"
    dockerHubUser = "usuario0091"
    imageTag      = "develop"
    webReplicas   = 2
} | ConvertTo-Json

$tenant = Invoke-RestMethod -Uri "http://localhost:4000/api/v1/tenants" `
    -Method Post -ContentType "application/json" -Body $body

$tenant | Format-List id, name, slug, namespace, status, progress
```

Para consultar el estado hasta que llegue a `ACTIVE` y obtener la URL del LoadBalancer:

```powershell
Invoke-RestMethod -Uri "http://localhost:4000/api/v1/tenants/$($tenant.id)/k8s-status" | ConvertTo-Json -Depth 5
```

---

## 2. Verificar el Tenant en el Control Plane Web (`http://localhost:3000`)

1. Ve a la pestaña **`Tenants (Namespaces)`** y haz clic sobre la tarjeta del tenant recién creado (ej. `tenant-demo-entradasya`).
2. Comprueba los indicadores superiores:
   - Badge **`tenant-<slug>`** y **`Cosign 8/8 Verified`**.
   - Botón verde **`Abrir LoadBalancer (:80)`** habilitado.
3. En la tabla **"Estado en Vivo de los 8 Microservicios — Arquitectura Caja Cerrada"** verifica:
   - **`web`**: `LoadBalancer`, puerto `80 → 8080`, `EXTERNAL-IP` con hostname `*.us-east-2.elb.amazonaws.com`, réplicas **`2/2`**.
   - **`auth`, `events`, `orders`, `payments`, `tickets`, `notifications`, `checkin`**: todos tipo **`ClusterIP`**, `EXTERNAL-IP` en **`<none> (Privado)`**, réplicas **`1/1`**.
4. En la tabla **"Pods Efímeros"** verifica que aparezcan los **9 Pods** en estado **`Running`** (`1/1`) con `Restarts: 0`, distribuidos entre los 2 Worker Nodes.
5. En la pestaña **`Checkov & Cosign`** verifica que quedaron registrados los reportes de auditoría aprobados (`PASSED`) tanto de Checkov como de Cosign.

---

## 3. Verificar los Recursos en el Clúster Kubernetes (`kubectl`)

Define las variables con los datos de tu tenant y clúster en PowerShell para copiar y pegar todos los comandos de verificación:

```powershell
$REGION  = "us-east-2"
$CLUSTER = "entradasya-eks-cluster"
$SLUG    = "demo-entradasya"          # Cambia por el slug de tu tenant
$NS      = "tenant-$SLUG"
```

### 3.1. Verificar contexto y estado del Clúster y Worker Nodes

```powershell
# Confirmar que kubectl apunta al clúster EKS correcto
kubectl config current-context

# Ver los 2 Worker Nodes EC2 (estado Ready, IP privada, versión kubelet y runtime containerd)
kubectl get nodes -o wide

# Verificar capacidad de Pods por nodo (debe mostrar 110 gracias a Prefix Delegation en vpc-cni)
kubectl get nodes -o custom-columns="NODE:.metadata.name,ZONE:.metadata.labels.topology\.kubernetes\.io/zone,TYPE:.metadata.labels.node\.kubernetes\.io/instance-type,MAX_PODS:.status.allocatable.pods"
```

### 3.2. Verificar el Namespace y todos los objetos desplegados del Tenant

```powershell
# Confirmar el Namespace con sus etiquetas multi-tenant
kubectl get namespace $NS --show-labels

# Vista completa: Pods, Services, Deployments y ReplicaSets del tenant
kubectl get all -n $NS -o wide
```

**Qué debes ver:**
- **8 Deployments** en estado `READY` (`web` en `2/2`, los 7 backends en `1/1`).
- **9 Pods** en estado `Running` y `1/1`.
- **8 Services** (`web` como `LoadBalancer` y los 7 backends como `ClusterIP`).

### 3.3. Verificar distribución de Pods en los Nodos y contenedores internos

```powershell
kubectl get pods -n $NS -o custom-columns="POD:.metadata.name,APP:.metadata.labels.app,STATUS:.status.phase,IP:.status.podIP,NODE:.spec.nodeName,RESTARTS:.status.containerStatuses[0].restartCount"
```

También puedes inspeccionar **todos los Pods del clúster** (incluyendo `kube-system`: `aws-node`, `kube-proxy`, `coredns` y otros tenants):

```powershell
kubectl get pods -A -o custom-columns="NS:.metadata.namespace,POD:.metadata.name,CONTAINERS:.spec.containers[*].name,IP:.status.podIP,NODE:.spec.nodeName"
```

### 3.4. Verificar Services ("Caja Cerrada") y hostname del LoadBalancer

```powershell
kubectl get svc -n $NS

# Obtener únicamente la URL pública asignada por AWS al Service 'web'
$ELB_HOST = kubectl get svc web -n $NS -o jsonpath="{.status.loadBalancer.ingress[0].hostname}"
Write-Host "URL publica del tenant: http://$ELB_HOST"
```

Verifica que:
- Solo `web` tiene `TYPE = LoadBalancer` y `EXTERNAL-IP` con `*.us-east-2.elb.amazonaws.com` en puerto `80:xxxxx/TCP`.
- `auth` (`4001`), `events` (`4002`), `orders` (`4003`), `payments` (`4004`), `tickets` (`4005`), `notifications` (`4006`) y `checkin` (`4007`) tienen `TYPE = ClusterIP` y `EXTERNAL-IP = <none>`.

### 3.5. Verificar ConfigMaps, Secrets y NetworkPolicies

```powershell
# Listar ConfigMaps, Secrets y NetworkPolicies del tenant
kubectl get configmap,secret,netpol -n $NS
```

**Objetos esperados en `$NS`:**
- **ConfigMaps (2):**
  - `entradasya-config`: URLs internas entre microservicios (`http://auth:4001`, etc.).
  - `web-nginx-config`: configuración de Nginx con `resolver <COREDNS_IP>` y bloqueo `404` de rutas internas.
- **Secret (1):**
  - `entradasya-secrets`: contiene `JWT_SECRET` e `INTERNAL_API_KEY` (256-bit, únicos por tenant y cifrados en `etcd` con KMS).
- **NetworkPolicies (2):**
  - `isolate-backends-same-tenant`: permite tráfico a los 7 backends (`role: backend`) únicamente desde Pods del mismo Namespace.
  - `allow-public-lb-to-web`: permite ingreso al puerto `8080` de `web` desde el AWS LoadBalancer.

Para inspeccionar el detalle de las políticas o la configuración de Nginx:

```powershell
kubectl describe netpol -n $NS
kubectl get configmap web-nginx-config -n $NS -o yaml
```

### 3.6. Verificar logs y controles de seguridad de un Pod

```powershell
# Ver logs recientes del API Gateway (web) y de auth
kubectl logs deployment/web -n $NS --tail=30
kubectl logs deployment/auth -n $NS --tail=30

# Verificar SecurityContext (runAsNonRoot, readOnlyRootFilesystem, capabilities drop ALL)
kubectl get deployment web -n $NS -o jsonpath="{.spec.template.spec.securityContext} | {.spec.template.spec.containers[0].securityContext}"
```

---

## 4. Verificar los Recursos Aprovisionados en AWS (Consola Web y AWS CLI)

Asegúrate de seleccionar la región **`US East (Ohio) — us-east-2`** en la esquina superior derecha de la Consola de AWS.

### 4.1. Clúster Amazon EKS, Node Group y Add-on `vpc-cni`

**En la Consola Web de AWS:**
1. Ve a **Amazon EKS → Clusters → `entradasya-eks-cluster`**.
2. Pestaña **Overview**: verifica Kubernetes `1.36`, estado `Active`, cifrado KMS activo para `secrets`.
3. Pestaña **Resources**: navega a *Namespaces* (`tenant-<slug>`), *Workloads → Deployments / Pods*, *Service and networking → Services / Network policies* y *Config and secrets*.
4. Pestaña **Compute**: verifica el Node Group `entradasya-eks-cluster-linux-ng` con **2 nodos `t3.small`** (`AL2023_x86_64_STANDARD`) en subredes privadas.
5. Pestaña **Add-ons**: verifica `vpc-cni` en estado `Active` (con `ENABLE_PREFIX_DELEGATION=true` y `enableNetworkPolicy=true`).
6. Pestaña **Observability**: verifica que los 5 tipos de logs (`api`, `audit`, `authenticator`, `controllerManager`, `scheduler`) estén habilitados.

**Con AWS CLI (PowerShell):**
```powershell
# Estado general, versión, endpoint, KMS y logs del clúster EKS
aws eks describe-cluster --region $REGION --name $CLUSTER `
    --query "cluster.{Name:name,Status:status,Version:version,Endpoint:endpoint,KMS:encryptionConfig[0].provider.keyArn,Logs:logging.clusterLogging[0].types}" `
    --output table

# Detalle del Node Group (instancias, tamaño deseado y subredes)
aws eks describe-nodegroup --region $REGION --cluster-name $CLUSTER --nodegroup-name "$CLUSTER-linux-ng" `
    --query "nodegroup.{Name:nodegroupName,Status:status,InstanceTypes:instanceTypes,Scaling:scalingConfig,AmiType:amiType}" `
    --output json

# Verificar configuración Prefix Delegation + eBPF NetworkPolicy en el addon vpc-cni
aws eks describe-addon --region $REGION --cluster-name $CLUSTER --addon-name vpc-cni `
    --query "addon.{Name:addonName,Status:status,Version:addonVersion,Config:configurationValues}" `
    --output json
```

---

### 4.2. AWS Classic Load Balancer (ELB) creado automáticamente para el Tenant

Cada tenant activo genera **1 Classic Load Balancer independiente** en AWS (creado automáticamente por el Cloud Controller Manager al aplicar el Service `web` con `type: LoadBalancer`).

**En la Consola Web de AWS:**
1. Ve a **EC2 → Load Balancing → Load Balancers**.
2. Busca el balanceador cuyo **DNS name** coincida con el `EXTERNAL-IP` del Service `web` de tu tenant (`*.us-east-2.elb.amazonaws.com`).
3. Revisa sus pestañas:
   - **Description / Tags**: verifica el tag `kubernetes.io/service-name = tenant-<slug>/web` y el esquema `internet-facing` en las 2 subredes públicas (`us-east-2a` y `us-east-2b`).
   - **Listeners**: puerto `80 (HTTP)` redirigido al NodePort correspondiente en los Worker Nodes.
   - **Instances**: las **2 instancias EC2 `t3.small`** deben figurar en estado **`InService`**.

**Con AWS CLI (PowerShell):**
```powershell
# Listar todos los Classic Load Balancers activos en la región
aws elb describe-load-balancers --region $REGION `
    --query "LoadBalancerDescriptions[*].{Name:LoadBalancerName,DNS:DNSName,Scheme:Scheme,AZs:AvailabilityZones}" `
    --output table

# Identificar el LoadBalancer exacto de tu tenant y verificar salud de las instancias registradas
$ELB_NAME = ($ELB_HOST -split "-")[0]
aws elb describe-tags --region $REGION --load-balancer-names $ELB_NAME --output json
aws elb describe-instance-health --region $REGION --load-balancer-name $ELB_NAME --output table
```

---

### 4.3. Instancias EC2 (Worker Nodes) y Volúmenes EBS Cifrados

**En la Consola Web de AWS:**
1. Ve a **EC2 → Instances**.
2. Verifica las **2 instancias** con nombre `entradasya-eks-cluster-worker-node`:
   - Tipo: `t3.small`, estado `Running`.
   - **Public IPv4 address:** vacío (`-`), confirmando que están en subredes privadas (`10.0.11.x` y `10.0.12.x`).
   - Pestaña **Storage**: volumen raíz `/dev/xvda` de **30 GiB `gp3`** con **`Encrypted: Yes`**.
   - Pestaña **Details → IMDSv2**: `Required` (`hop_limit = 1`).

**Con AWS CLI (PowerShell):**
```powershell
aws ec2 describe-instances --region $REGION `
    --filters "Name=tag:Name,Values=$CLUSTER-worker-node" "Name=instance-state-name,Values=running" `
    --query "Reservations[*].Instances[*].{ID:InstanceId,Type:InstanceType,AZ:Placement.AvailabilityZone,PrivateIP:PrivateIpAddress,PublicIP:PublicIpAddress,IMDSv2:MetadataOptions.HttpTokens}" `
    --output table
```

---

### 4.4. Red (VPC, Subredes Públicas/Privadas, NAT Gateway e Internet Gateway)

**En la Consola Web de AWS:**
- **VPC → Your VPCs:** busca `entradasya-eks-cluster-vpc` (`10.0.0.0/16`).
- **VPC → Subnets:** verifica 4 subredes en 2 AZs (`us-east-2a` y `us-east-2b`):
  - 2 Públicas (`10.0.1.0/24`, `10.0.2.0/24`) con tag `kubernetes.io/role/elb = 1`.
  - 2 Privadas (`10.0.11.0/24`, `10.0.12.0/24`) con tag `kubernetes.io/role/internal-elb = 1`.
- **VPC → NAT Gateways:** verifica `entradasya-eks-cluster-nat-gw` en estado `Available` (permite a los nodos privados descargar las imágenes de Docker Hub).
- **VPC → Security Groups:** verifica `entradasya-eks-cluster-default-sg-locked` (sin reglas abiertas) y el Security Group administrado por EKS + el generado por el ELB del tenant.

**Con AWS CLI (PowerShell):**
```powershell
# VPC del clúster
$VPC_ID = aws ec2 describe-vpcs --region $REGION --filters "Name=tag:Name,Values=$CLUSTER-vpc" --query "Vpcs[0].VpcId" --output text
Write-Host "VPC ID: $VPC_ID"

# Subredes de la VPC
aws ec2 describe-subnets --region $REGION --filters "Name=vpc-id,Values=$VPC_ID" `
    --query "Subnets[*].{Name:Tags[?Key=='Name']|[0].Value,ID:SubnetId,AZ:AvailabilityZone,CIDR:CidrBlock}" `
    --output table

# NAT Gateway activo
aws ec2 describe-nat-gateways --region $REGION --filter "Name=vpc-id,Values=$VPC_ID" `
    --query "NatGateways[*].{Name:Tags[?Key=='Name']|[0].Value,State:State,PublicIP:NatGatewayAddresses[0].PublicIp}" `
    --output table
```

---

### 4.5. Seguridad, Cifrado y Auditoría (IAM, KMS y CloudWatch Logs)

**En la Consola Web de AWS:**
- **IAM → Roles:** busca roles asociados a `entradasya-eks-cluster` (rol del Control Plane EKS y rol de los Worker Nodes con políticas de menor privilegio).
- **KMS → Customer managed keys:** busca la llave `entradasya-eks-cluster-secrets-kms` (rotación anual activa; cifra los Secrets de Kubernetes en `etcd` y los logs de CloudWatch).
- **CloudWatch → Log groups:** abre `/aws/eks/entradasya-eks-cluster/cluster` (retención de 30 días) para consultar los streams de auditoría (`kube-apiserver-audit-*`, `authenticator-*`, `kube-scheduler-*`).

**Con AWS CLI (PowerShell):**
```powershell
# Verificar Log Group de auditoría de EKS en CloudWatch
aws logs describe-log-groups --region $REGION --log-group-name-prefix "/aws/eks/$CLUSTER" `
    --query "logGroups[*].{Name:logGroupName,RetentionDays:retentionInDays,KmsKey:kmsKeyId}" `
    --output table

# Verificar roles IAM del clúster y nodos
aws iam list-roles --query "Roles[?contains(RoleName, '$CLUSTER')].{RoleName:RoleName,Created:CreateDate}" --output table
```

---

## 5. Pruebas Funcionales y de Seguridad del Tenant

Una vez verificado el aprovisionamiento, ejecuta estas comprobaciones para validar que el tenant opera correctamente bajo el modelo **"Caja Cerrada"**:

### 5.1. Verificar disponibilidad pública de la aplicación y API Gateway

```powershell
# 1. Healthcheck de Nginx (debe devolver 200 y 'ok')
Invoke-WebRequest -Uri "http://$ELB_HOST/healthz" -UseBasicParsing | Select-Object StatusCode, Content

# 2. Endpoint público proxied hacia el microservicio events (debe devolver 200 con JSON)
Invoke-WebRequest -Uri "http://$ELB_HOST/api/events" -UseBasicParsing | Select-Object StatusCode
```

También abre `http://$ELB_HOST` en tu navegador (o usa el botón **`Abrir LoadBalancer (:80)`** en la UI) para comprobar la SPA de **EntradasYa**.

### 5.2. Comprobar aislamiento "Caja Cerrada" (rutas internas bloqueadas)

Los microservicios `payments`, `notifications` y cualquier ruta `/api/*/internal/*` **nunca** deben ser accesibles desde Internet (Nginx debe responder `HTTP 404`):

```powershell
foreach ($path in @("/api/payments", "/api/notifications", "/api/auth/internal/health")) {
    try {
        $r = Invoke-WebRequest -Uri "http://$ELB_HOST$path" -UseBasicParsing
        Write-Host "$path -> $($r.StatusCode) (INCORRECTO: debería ser 404)" -ForegroundColor Red
    } catch {
        Write-Host "$path -> HTTP $($_.Exception.Response.StatusCode.value__) (OK: bloqueado por Caja Cerrada)" -ForegroundColor Green
    }
}
```

### 5.3. Comprobar Self-Healing (Autorrecuperación)

- **Desde la UI Web:** en el detalle del tenant, pulsa **`Matar Pod`** sobre una de las 2 réplicas de `web`. Observa cómo Kubernetes termina ese Pod y crea un reemplazo en segundos sin interrumpir el acceso por `http://$ELB_HOST`.
- **Desde PowerShell:**
  ```powershell
  $WEB_POD = kubectl get pods -n $NS -l app=web -o jsonpath="{.items[0].metadata.name}"
  kubectl delete pod $WEB_POD -n $NS
  kubectl get pods -n $NS -l app=web -w
  ```

### 5.4. Comprobar Pausa y Reanudación de Pods

- En el detalle del tenant, pulsa **`Pausar Pods (0)`** para escalar los 8 Deployments a `0` réplicas (`kubectl get pods -n $NS` quedará vacío, conservando el Namespace y el LoadBalancer).
- Pulsa **`Reanudar Pods`** para restaurar las 9 réplicas (`7×1` backends + `2` web).

### 5.5. Comprobar Aislamiento Multi-Tenant (si desplegaste 2 o más tenants)

```powershell
# Verificar que ambos tenants comparten los mismos 2 nodos pero tienen Namespaces y ClusterIPs independientes
kubectl get svc auth -A

# Verificar que cada tenant tiene su propio AWS LoadBalancer independiente
kubectl get svc web -A
```

Además, al tener `JWT_SECRET` independientes de 256 bits por Namespace, un token JWT generado al iniciar sesión en el Tenant 2 será rechazado con **`HTTP 401`** en el Tenant 1, y las `NetworkPolicies` (eBPF en `vpc-cni`) impiden el tráfico directo entre Pods de distintos Namespaces.

---

## 6. Verificación en el Control Plane Local (PostgreSQL) y Limpieza

### Consultar registros de tenants y auditorías vía API

```powershell
# Listar todos los tenants registrados en PostgreSQL (control_plane_k8s)
Invoke-RestMethod -Uri "http://localhost:4000/api/v1/tenants" | Format-Table name, slug, namespace, status, cosignVerified, checkovPassed, frontendUrl
```

### Eliminar un Tenant (y su AWS LoadBalancer) al terminar tus pruebas

Cada tenant activo mantiene un Classic Load Balancer en AWS (~USD 0.025/hora). Para eliminarlo limpiamente:

1. **Desde la UI Web (`http://localhost:3000`):** entra al tenant y haz clic en **`Destruir Namespace`** (ejecuta `kubectl delete namespace tenant-<slug> --wait=true`).
2. **Verifica que se liberó todo en Kubernetes y AWS:**
   ```powershell
   kubectl get ns $NS
   aws elb describe-load-balancers --region $REGION --query "LoadBalancerDescriptions[*].{Name:LoadBalancerName,DNS:DNSName}" --output table
   ```
3. *(Opcional)* Si terminaste todas tus pruebas y deseas llevar el gasto de AWS a **USD 0/hora**, destruye también el clúster base desde **Clúster Base EKS → Destruir Clúster EKS** o ejecutando:
   ```powershell
   .\backend\infrastructure\aws\opentofu-eks\scripts\destroy-eks.ps1 -Region us-east-2 -ClusterName entradasya-eks-cluster
   ```
