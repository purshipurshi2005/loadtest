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
      preAllocatedVUs: 600,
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
      exec: 'postLoadTest',
    },
  },
  // Optimize for memory usage
  discardResponseBodies: true,
  systemTags: ['status', 'method', 'name'],
};

const BASE_URL = __ENV.BASE_URL || 'http://localhost:8080';

export function setup() {
  console.log(`Starting POST load test against: ${BASE_URL}`);
  
  // Health check before starting
  const healthCheck = http.get(`${BASE_URL}/actuator/health`);
  if (healthCheck.status !== 200) {
    throw new Error(`Service not healthy. Status: ${healthCheck.status}`);
  }
  console.log('Service health check passed');
  
  return { baseUrl: BASE_URL };
}

export function postLoadTest(data) {
  const baseUrl = data.baseUrl;
  
  group('POST Load Test', function() {
    const payload = JSON.stringify({ 
      foo: 'bar', 
      timestamp: Date.now(),
      batch: Math.floor(Math.random() * 10) // Low cardinality for grouping
    });
    
    const res = http.post(`${baseUrl}/v1/resource`, payload, {
      headers: { 'Content-Type': 'application/json' },
      tags: { 
        name: 'POST /v1/resource'
      },
    });
    
    // Performance checks
    const success = check(res, {
      'status is 2xx': (r) => r.status >= 200 && r.status < 300,
      'response time < 500ms': (r) => r.timings.duration < 500,
    });
    
    // Custom metrics
    errorRate.add(!success);
    requestDuration.add(res.timings.duration);
    
    if (success) {
      successfulRequests.add(1);
    }
    
    // Limited error logging to avoid spam
    if (res.status >= 400 && Math.random() < 0.01) {
      console.error(`Error ${res.status}`);
    }
  });
  
  sleep(0); // Maximum load - no think time
}

export function teardown(data) {
  console.log('POST load test completed');
}