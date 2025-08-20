# Load Test Setup Guide

## Prerequisites

1. **Java 17+** - for building the Spring Boot application
2. **Docker** - for containerization
3. **minikube** - for local Kubernetes cluster
4. **kubectl** - for Kubernetes management
5. **k6** - for load testing

## Local Development Setup

### 1. Build the Spring Boot Application

```bash
# Build the application
./mvnw clean package

# Run locally for testing
./mvnw spring-boot:run
```

### 2. Test the Application

```bash
# Test the endpoints
curl "http://localhost:8080/v1/resource?id=123"
curl -X POST http://localhost:8080/v1/resource -H "Content-Type: application/json" -d '{"foo":"bar"}'
curl -X PUT http://localhost:8080/v1/resource/123 -H "Content-Type: application/json" -d '{"foo":"baz"}'
```

## Minikube Setup

### 1. Start minikube with Sufficient Resources

```bash
# Start minikube with adequate resources for load testing
minikube start --cpus=4 --memory=7500 --disk-size=20g

# Enable metrics server for HPA
minikube addons enable metrics-server

# Set Docker environment to use minikube's Docker daemon
eval $(minikube docker-env)
```

### 2. Build Docker Image in minikube

```bash
# Build the Docker image inside minikube
docker build -t loadtest-api:latest .

# Verify the image is available
docker images | grep loadtest-api
```

### 3. Deploy to minikube

```bash
# Deploy the application
kubectl apply -k k8s/

# Check deployment status
kubectl get deployments
kubectl get services
kubectl get hpa

# Wait for pods to be ready
kubectl wait --for=condition=ready pod -l app=loadtest-api --timeout=300s
```

### 4. Get Service URL

```bash
# Get the service URL
minikube service loadtest-api-service --url

# Or use port-forward for testing
kubectl port-forward svc/loadtest-api-service 8080:80
```

## Load Testing

### 1. Install k6

```bash
# macOS
brew install k6

# Ubuntu/Debian
sudo apt-key adv --keyserver hkp://keyserver.ubuntu.com:80 --recv-keys C5AD17C747E3415A3642D57D77C6C491D6AC1D69
echo "deb https://dl.k6.io/deb stable main" | sudo tee /etc/apt/sources.list.d/k6.list
sudo apt-get update
sudo apt-get install k6
```

### 2. Run Load Tests

```bash
# Get minikube service URL
export BASE_URL=$(minikube service loadtest-api-service --url)

# Run the load test
k6 run --env BASE_URL=$BASE_URL loadtest.js

# Run with custom VU limits for local testing
k6 run --env BASE_URL=$BASE_URL --vus 100 --duration 5m loadtest.js
```

### 3. Monitor Performance

```bash
# Watch pods and HPA scaling
watch kubectl get pods,hpa

# Check pod logs
kubectl logs -f deployment/loadtest-api

# Monitor resource usage
kubectl top pods
kubectl top nodes
```

## Scaling for High Load

### 1. Increase minikube Resources

```bash
# Stop current minikube
minikube stop

# Start with more resources (adjust based on Docker Desktop limits)
minikube start --cpus=6 --memory=7500 --disk-size=40g
```

### 2. Scale the Application

```bash
# Manually scale replicas
kubectl scale deployment loadtest-api --replicas=10

# Update HPA for higher limits
kubectl patch hpa loadtest-api-hpa -p '{"spec":{"maxReplicas":20}}'
```

### 3. Optimize JVM Settings

Update the deployment to use optimized JVM settings:

```yaml
env:
- name: JAVA_OPTS
  value: "-XX:+UseG1GC -XX:MaxRAMPercentage=75.0 -XX:+UseStringDeduplication -XX:MaxGCPauseMillis=100"
```

## Troubleshooting

### Common Issues

1. **Pods not starting**: Check resource limits and node capacity
   ```bash
   kubectl describe pods
   kubectl top nodes
   ```

2. **Load test failing**: Verify service URL and connectivity
   ```bash
   curl -v $BASE_URL/actuator/health
   ```

3. **High response times**: Check if HPA is scaling properly
   ```bash
   kubectl describe hpa loadtest-api-hpa
   ```

### Performance Tuning

1. **Increase connection pool sizes** in application.yml
2. **Tune Tomcat thread pool** settings
3. **Adjust Kubernetes resource limits** based on load
4. **Use multiple replicas** with anti-affinity rules

## Next Steps for AWS Deployment

1. **Container Registry**: Push image to ECR
2. **EKS Cluster**: Set up managed Kubernetes
3. **Load Balancer**: Configure ALB/NLB
4. **Monitoring**: Set up CloudWatch and Prometheus
5. **Auto Scaling**: Configure cluster autoscaler

## Example Commands

```bash
# Complete setup from scratch
minikube start --cpus=4 --memory=7500
eval $(minikube docker-env)
./mvnw clean package
docker build -t loadtest-api:latest .
kubectl apply -k k8s/
export BASE_URL=$(minikube service loadtest-api-service --url)
k6 run --env BASE_URL=$BASE_URL loadtest.js
```