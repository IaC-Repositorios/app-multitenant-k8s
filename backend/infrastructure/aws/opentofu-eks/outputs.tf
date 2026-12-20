output "cluster_name" {
  description = "Nombre del clúster Amazon EKS aprovisionado"
  value       = aws_eks_cluster.this.name
}

output "cluster_endpoint" {
  description = "Endpoint HTTPS del API Server de EKS"
  value       = aws_eks_cluster.this.endpoint
}

output "cluster_version" {
  description = "Versión activa de Kubernetes en EKS"
  value       = aws_eks_cluster.this.version
}

output "aws_region" {
  description = "Región AWS del clúster EKS"
  value       = var.aws_region
}

output "vpc_id" {
  description = "ID de la VPC dedicada del clúster EKS"
  value       = aws_vpc.eks.id
}

output "service_ipv4_cidr" {
  description = "Bloque CIDR interno de Services de Kubernetes"
  value       = aws_eks_cluster.this.kubernetes_network_config[0].service_ipv4_cidr
}

output "coredns_ip" {
  description = "IP interna calculada del servicio CoreDNS (kube-dns) dentro del clúster EKS"
  value       = cidrhost(aws_eks_cluster.this.kubernetes_network_config[0].service_ipv4_cidr, 10)
}

output "kubeconfig_command" {
  description = "Comando AWS CLI para vincular kubectl con este clúster EKS"
  value       = "aws eks update-kubeconfig --region ${var.aws_region} --name ${aws_eks_cluster.this.name}"
}
