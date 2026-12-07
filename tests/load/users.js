import http from 'k6/http';
import { check, sleep } from 'k6';

/* global open, __ENV, __ITER */
const session = JSON.parse(open('/fixture/session.json'));
const cookie = session.cookies.map(([name, value]) => name + '=' + value).join('; ');
export const options = {
  vus: 20,
  duration: '5m',
  thresholds: { http_req_failed: ['rate==0'], checks: ['rate==1'], http_req_duration: ['p(95)<2000'] },
};
export default function () {
  const page = (__ITER % 100) + 1;
  const query = __ITER % 3 === 0 ? `q=Persona&page=1` : `page=${page}`;
  const response = http.get(`${__ENV.BASE_URL || 'http://host.docker.internal:3002'}/api/v1/users?${query}&pageSize=25`, { headers: { Cookie: cookie }, tags: { name: 'users-list' } });
  check(response, { 'authorized list': result => result.status === 200, 'bounded page': result => result.status === 200 && result.json('items').length <= 25 });
  sleep(0.2);
}
