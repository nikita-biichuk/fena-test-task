import request from 'supertest';

type Server = Parameters<typeof request>[0];

/**
 * supertest bound to a server, sending the `Sec-Fetch-Site: same-origin` header a browser adds to
 * its own requests. The origin guard refuses a cookie request that shows no origin at all, so
 * tests that act as the web app go through this. Use plain `request` to test that refusal.
 */
export function browserRequest(server: Server) {
  const send = (method: 'get' | 'post' | 'put' | 'patch' | 'delete', url: string) =>
    request(server)[method](url).set('Sec-Fetch-Site', 'same-origin');
  return {
    get: (url: string) => send('get', url),
    post: (url: string) => send('post', url),
    put: (url: string) => send('put', url),
    patch: (url: string) => send('patch', url),
    delete: (url: string) => send('delete', url),
  };
}
