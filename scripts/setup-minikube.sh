#!/bin/bash

set -e

echo "🚀 Setting up minikube for load testing..."

# Start minikube with adequate resources
echo "Starting minikube..."
minikube start --cpus=4 --memory=7500 --disk-size=20g

# Enable required addons
echo "Enabling metrics-server..."
minikube addons enable metrics-server

# Set Docker environment
echo "Setting Docker environment..."
eval $(minikube docker-env)

# Build the application
echo "Building Spring Boot application..."
./mvnw clean package

# Build Docker image
echo "Building Docker image..."
docker build -t loadtest-api:latest .

# Deploy to Kubernetes
echo "Deploying to Kubernetes..."
kubectl apply -k k8s/

# Wait for deployment
echo "Waiting for pods to be ready..."
kubectl wait --for=condition=ready pod -l app=loadtest-api --timeout=300s

# Get service URL
echo "Getting service URL..."
SERVICE_URL=$(minikube service loadtest-api-service --url)
echo "✅ Service is available at: $SERVICE_URL"

# Test the service
echo "Testing the service..."
curl -s "$SERVICE_URL/actuator/health" | grep UP && echo "✅ Health check passed"

echo "🎉 Setup complete! Run load test with:"
echo "export BASE_URL=$SERVICE_URL"
echo "k6 run --env BASE_URL=\$BASE_URL loadtest.js"