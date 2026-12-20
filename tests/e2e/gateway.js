// Local stand-in for the Supabase gateway: /rest/v1 -> PostgREST, /auth/v1/token -> issues a JWT
// for the one shared farm login. Realtime is not emulated.
const http = require('http'), crypto = require('crypto');
const SECRET = 'test-secret-test-secret-test-secret-1234', UID = '22222222-2222-2222-2222-222222222222';
const b64 = o => Buffer.from(typeof o === 'string' ? o : JSON.stringify(o)).toString('base64url');
function jwt(payload) {
  const h = b64({ alg: 'HS256', typ: 'JWT' }), p = b64(payload);
  return `${h}.${p}.${crypto.createHmac('sha256', SECRET).update(`${h}.${p}`).digest('base64url')}`;
}
const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*', 'access-control-expose-headers': '*' };
http.createServer((req, res) => {
  if (req.method === 'OPTIONS') { res.writeHead(204, cors); return res.end(); }
  if (req.url.startsWith('/auth/v1/token')) {
    let body = ''; req.on('data', d => body += d); req.on('end', () => {
      const { email, password } = JSON.parse(body || '{}');
      if (email !== 'farm@example.com' || password !== 'right') {
        res.writeHead(400, { ...cors, 'content-type': 'application/json' });
        return res.end(JSON.stringify({ code: 400, error_code: 'invalid_credentials', msg: 'Invalid login credentials' }));
      }
      const now = Math.floor(Date.now() / 1000);
      const access_token = jwt({ sub: UID, role: 'authenticated', aud: 'authenticated', email, exp: now + 3600, iat: now });
      res.writeHead(200, { ...cors, 'content-type': 'application/json' });
      res.end(JSON.stringify({ access_token, token_type: 'bearer', expires_in: 3600, expires_at: now + 3600, refresh_token: 'r',
        user: { id: UID, aud: 'authenticated', role: 'authenticated', email, app_metadata: {}, user_metadata: {}, created_at: new Date().toISOString() } }));
    });
    return;
  }
  if (req.url.startsWith('/auth/v1/logout')) { res.writeHead(204, cors); return res.end(); }
  if (req.url.startsWith('/rest/v1/')) {
    const headers = { ...req.headers }; delete headers.host; delete headers.apikey;
    // Supabase sends the anon key as Bearer when signed out; PostgREST would reject a non-JWT.
    if (headers.authorization && !headers.authorization.split(' ')[1].includes('.')) delete headers.authorization;
    const up = http.request({ host: '127.0.0.1', port: 3001, path: req.url.slice(8), method: req.method, headers }, r => {
      res.writeHead(r.statusCode, { ...r.headers, ...cors }); r.pipe(res);
    });
    req.pipe(up); return;
  }
  res.writeHead(404, cors); res.end();
}).listen(54321, () => console.log('gateway on 54321'));
