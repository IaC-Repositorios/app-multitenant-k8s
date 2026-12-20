variable "aws_region" {
  description = "Región de AWS donde se aprovisionará el clúster base de EKS"
  type        = string
  default     = "us-east-2"
}

variable "cluster_name" {
  description = "Nombre único del clúster Amazon EKS para EntradasYa"
  type        = string
  default     = "entradasya-eks-cluster"
}

variable "kubernetes_version" {
  description = "Versión en Standard Support del Control Plane de Kubernetes en Amazon EKS ($0.10/h)"
  type        = string
  default     = "1.36"
}

variable "vpc_cidr" {
  description = "Bloque CIDR principal de la VPC dedicada al clúster EKS"
  type        = string
  default     = "10.0.0.0/16"
}

variable "node_instance_type" {
  description = "Tipo de instancia EC2 Nitro FreeTierEligible para los Worker Nodes (con Prefix Delegation habilita hasta 110 pods/nodo)"
  type        = string
  default     = "t3.small"
}

variable "desired_nodes" {
  description = "Número deseado de Worker Nodes Linux en el Managed Node Group"
  type        = number
  default     = 2
}

variable "min_nodes" {
  description = "Número mínimo de Worker Nodes en el Managed Node Group"
  type        = number
  default     = 1
}

variable "max_nodes" {
  description = "Número máximo de Worker Nodes en el Managed Node Group"
  type        = number
  default     = 4
}

variable "public_access_cidrs" {
  description = "CIDRs permitidos para alcanzar el API Server público de EKS (autenticado por AWS IAM)"
  type        = list(string)
  default     = ["0.0.0.0/0"]
}
