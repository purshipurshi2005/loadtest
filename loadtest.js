import http from 'k6/http';
import { check, sleep, group } from 'k6';
import { Counter, Rate, Trend } from 'k6/metrics';

const errorRate = new Rate('error_rate');
const requestDuration = new Trend('request_duration');
const httpReqFailed = new Rate('http_req_failed');
const successfulRequests = new Counter('successful_requests');

export const options = {
  thresholds: {
    http_req_failed: ['rate<0.005'], // <0.5% errors
    http_req_duration: ['p(50)<50', 'p(95)<200', 'p(99)<400'], // response time requirements
    error_rate: ['rate<0.005'], // custom error rate
    request_duration: ['avg<100', 'p(95)<200'],
  },
  scenarios: {
    ramp_and_hold: {
      executor: 'ramping-arrival-rate',
      startRate: 100,
      timeUnit: '1s',
      preAllocatedVUs: 600, // headroom vs concurrency math
      maxVUs: 800,
      stages: [
        { target: 500, duration: '2m' },   // warm up to 500 TPS
        { target: 1000, duration: '3m' },  // ramp to 1k TPS
        { target: 2000, duration: '5m' },  // ramp to 2k TPS
        { target: 2000, duration: '30m' }, // steady 30m at 2k TPS
        { target: 3000, duration: '5m' },  // spike to 3k TPS
        { target: 2000, duration: '10m' }, // back to 2k TPS
        { target: 0, duration: '2m' },     // ramp down
      ],
      exec: 'apiLoadTest',
    },
  },
};

const BASE_URL = __ENV.BASE_URL || 'http://localhost:8080';

export function setup() {
  console.log(`Starting load test against: ${BASE_URL}`);
  
  // Health check before starting
  const healthCheck = http.get(`${BASE_URL}/actuator/health`);
  if (healthCheck.status !== 200) {
    throw new Error(`Service not healthy. Status: ${healthCheck.status}`);
  }
  console.log('Service health check passed');
  
  return { baseUrl: BASE_URL };
}

export function apiLoadTest(data) {
  const baseUrl = data.baseUrl;
  const r = Math.random();
  let res;
  
  group('API Load Test', function() {
    if (r < 0.7) {
      // 70% GET requests
      group('GET /v1/resource', function() {
        const resourceId = Math.floor(Math.random() * 1000); // Reduced cardinality
        res = http.get(`${baseUrl}/v1/resource?id=${resourceId}`, {
          tags: { endpoint: 'get_resource' },
        });
      });
    } else if (r < 0.9) {
      // 20% POST requests
      group('POST /v1/resource', function() {
        const payload = JSON.stringify({ 
          foo: 'bar', 
          timestamp: Date.now(),
          requestId: Math.random().toString(36).substr(2, 9)
        });
        res = http.post(`${baseUrl}/v1/resource`, payload, {
          headers: { 'Content-Type': 'application/json' },
          tags: { endpoint: 'create_resource' },
        });
      });
    } else {
      // 10% PUT requests
      group('PUT /v1/resource', function() {
        const resourceId = Math.floor(Math.random() * 1000); // Reduced cardinality
        const payload = JSON.stringify({ 
          foo: 'baz', 
          timestamp: Date.now(),
          requestId: Math.random().toString(36).substr(2, 9)
        });
        res = http.put(`${baseUrl}/v1/resource/${resourceId}`, payload, {
          headers: { 'Content-Type': 'application/json' },
          tags: { endpoint: 'update_resource' },
        });
      });
    }
    
    // Enhanced checks
    const success = check(res, {
      'status is 2xx': (r) => r.status >= 200 && r.status < 300,
      'response time < 500ms': (r) => r.timings.duration < 500,
      'has response body': (r) => r.body && r.body.length > 0,
    });
    
    // Custom metrics
    errorRate.add(!success);
    requestDuration.add(res.timings.duration);
    
    if (success) {
      successfulRequests.add(1);
    }
    
    // Log errors for debugging
    if (res.status >= 400) {
      console.error(`Error ${res.status}: ${res.body}`);
    }
  });
  
  sleep(0); // no client think time for maximum load
}

export function teardown(data) {
  console.log('Load test completed');
}