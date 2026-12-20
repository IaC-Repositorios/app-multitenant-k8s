export default () => ({
  port: parseInt(process.env.PORT || '4000', 10),
  nodeEnv: process.env.NODE_ENV || 'development',
  aws: {
    region: process.env.AWS_DEFAULT_REGION || 'us-east-2',
    clusterName: process.env.EKS_CLUSTER_NAME || 'entradasya-eks-cluster',
  },
  registry: {
    dockerHubUser: process.env.DOCKERHUB_USERNAME || 'usuario0091',
    imageTag: process.env.DOCKERHUB_IMAGE_TAG || 'develop',
  },
});
