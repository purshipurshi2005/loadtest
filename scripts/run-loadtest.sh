#!/bin/bash

set -e

# Default values
ENVIRONMENT=${1:-minikube}
DURATION=${2:-5m}
MAX_VUS=${3:-600}

echo "🧪 Running load test for environment: $ENVIRONMENT"

case $ENVIRONMENT in
  "local")
    BASE_URL="http://localhost:8080"
    MAX_VUS=200
    ;;
  "minikube")
    BASE_URL=$(minikube service loadtest-api-service --url 2>/dev/null || echo "http://localhost:8080")
    MAX_VUS=600
    ;;
  "aws")
    if [ -z "$AWS_BASE_URL" ]; then
      echo "❌ Please set AWS_BASE_URL environment variable"
      exit 1
    fi
    BASE_URL=$AWS_BASE_URL
    MAX_VUS=800
    ;;
  *)
    echo "❌ Unknown environment: $ENVIRONMENT"
    echo "Usage: $0 [local|minikube|aws] [duration] [max_vus]"
    exit 1
    ;;
esac

# Health check
echo "🏥 Performing health check..."
if ! curl -sf "$BASE_URL/actuator/health" > /dev/null; then
  echo "❌ Health check failed for $BASE_URL"
  exit 1
fi
echo "✅ Health check passed"

# Run the load test
echo "🚀 Starting load test..."
echo "   Environment: $ENVIRONMENT"
echo "   Base URL: $BASE_URL"
echo "   Duration: $DURATION"
echo "   Max VUs: $MAX_VUS"

k6 run \
  --env BASE_URL="$BASE_URL" \
  --duration "$DURATION" \
  --vus 50 \
  --max-vus "$MAX_VUS" \
  loadtest.js

echo "✅ Load test completed!"