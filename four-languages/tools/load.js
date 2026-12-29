// k6: 50 visitors at the same time. Nine look at a day, the tenth books a time.
import http from 'k6/http';
import exec from 'k6/execution';
export const options = { scenarios: { all: { executor: 'constant-vus', vus: 50, duration: __ENV.FOR } }, summaryTrendStats: ['med', 'p(95)', 'p(99)'], discardResponseBodies: true, noConnectionReuse: false };
const at = `http://${__ENV.AT}:8080/visits`, json = { headers: { 'Content-Type': 'application/json' } };
const from = Date.UTC(Number(__ENV.YEAR), 0, 1), DAY = 86400000;
const iso = (ms) => new Date(ms).toISOString().slice(0, 10);
const days = Array.from({ length: 200 }, (_, i) => iso(Date.UTC(2026, 0, 1) + i * DAY));
http.setResponseCallback(http.expectedStatuses(200, 201));
export default function () {
  const i = exec.scenario.iterationInTest;
  if (i % 10) http.get(`${at}?day=${days[i % 200]}`);
  else { const n = i / 10; http.post(at, JSON.stringify({ day: iso(from + Math.floor(n / 16) * DAY), slot: n % 16, name: 'Ona Vance' }), json); }
}
export function handleSummary(d) { const m = d.metrics; return { stdout: JSON.stringify({ perSecond: m.http_reqs.values.rate, med: m.http_req_duration.values.med, p95: m.http_req_duration.values['p(95)'], p99: m.http_req_duration.values['p(99)'], failed: m.http_req_failed.values.rate }) + '\n' }; }
