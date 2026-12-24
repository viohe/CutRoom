#!/usr/bin/env python3
"""A stand-in for Supabase on this machine: the real schema in a throwaway Postgres, the real edge function
under Node, and just enough of the sign-in, database and file APIs around them.
Start tests/server/db.sh first.  Usage: fake_supabase.py [port]"""
import base64, hashlib, json, os, select, struct, pathlib, re, subprocess, sys, time, uuid, secrets, shutil
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlparse, parse_qs, unquote
HERE = pathlib.Path(__file__).parent; ROOT = HERE.parent.parent
PORT = int(sys.argv[1]) if len(sys.argv) > 1 else 8790
KEY = 'service-key-for-tests-only-0123456789'
FILES = pathlib.Path(os.environ.get('CR_FILES', '/tmp/cutroom-files'))
SLOW = {'ms': 0, 'down': False}
refresh = {}
def q(s): return 'null' if s is None else "'" + str(s).replace("'", "''") + "'"
def sql(text):
    r = subprocess.run(['psql', '-h', '127.0.0.1', '-p', '54329', '-U', 'postgres', '-d', 'cutroom', '-v', 'ON_ERROR_STOP=1', '-v', 'VERBOSITY=verbose', '-qAt', '-c', text], capture_output=True, text=True)
    if r.returncode:
        m = re.search(r'ERROR:\s+(\w{5}): (.*)', r.stderr); raise DB(m.group(1) if m else 'XX000', m.group(2) if m else r.stderr)
    return r.stdout.strip()
class DB(Exception):
    def __init__(self, code, message): super().__init__(message); self.code, self.message = code, message
ARGS = {}
def args_of(fn):
    if fn not in ARGS:
        out = sql(f"select coalesce(json_object_agg(n, t), '{{}}') from (select unnest(proargnames) n, unnest(string_to_array(oidvectortypes(proargtypes), ', ')) t from pg_proc p join pg_namespace s on s.oid = p.pronamespace where s.nspname = 'public' and proname = {q(fn)}) x")
        ARGS[fn] = json.loads(out)
    return ARGS[fn]
def lit(v, t):
    if v is None: return 'null'
    if t == 'jsonb': return q(json.dumps(v)) + '::jsonb'
    if t.endswith('[]'): return f"(select coalesce(array_agg(value), '{{}}') from jsonb_array_elements_text({q(json.dumps(v))}::jsonb))::{t}"
    if isinstance(v, bool): v = 'true' if v else 'false'
    return q(v) + '::' + t
def rpc(fn, body, role, uid, ip='10.0.0.1'):
    types = args_of(fn)
    known = sql(f"select count(*) from pg_proc p join pg_namespace s on s.oid=p.pronamespace where s.nspname='public' and proname={q(fn)}")
    if known == '0' or any(k not in types for k in body): raise DB('PGRST202', f'Could not find the function public.{fn}({", ".join(body)}) in the schema cache')
    call = ', '.join(f'{k} => {lit(v, types[k])}' for k, v in body.items())
    claims = json.dumps({'sub': uid, 'role': role}) if uid else json.dumps({'role': role})
    out = sql(f"set role {role}; select set_config('request.jwt.claims', {q(claims)}, false) || set_config('request.headers', {q(json.dumps({'cf-connecting-ip': ip}))}, false) is null as skip; select coalesce(to_jsonb(x)::text, 'null') from public.{fn}({call}) x")
    line = out.split('\n', 1)[1] if '\n' in out else ''
    return json.loads(line) if line else None
def token(uid):
    part = lambda d: base64.urlsafe_b64encode(json.dumps(d).encode()).decode().rstrip('=')
    life = int(os.environ.get('CR_LIFE', '3600')); exp = int(time.time()) + life; r = secrets.token_hex(12); refresh[r] = uid
    return {'access_token': f"{part({'alg':'none'})}.{part({'sub':uid,'role':'authenticated','exp':exp,'n':secrets.token_hex(4)})}.x", 'token_type': 'bearer', 'expires_in': life, 'expires_at': exp, 'refresh_token': r, 'user': {'id': uid}}
class H(BaseHTTPRequestHandler):
    protocol_version = 'HTTP/1.1'
    # the live channel: a hand-made websocket that passes on what the database puts in realtime.messages
    def socket(self):
        k = base64.b64encode(hashlib.sha1((self.headers['Sec-WebSocket-Key'] + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').encode()).digest()).decode()
        self.connection.sendall(f'HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: {k}\r\n\r\n'.encode())
        c = self.connection; topic = None; last = int(sql('select coalesce(max(id),0) from realtime.messages'))
        def put(d): b = json.dumps(d).encode(); c.sendall(bytes([129]) + (bytes([len(b)]) if len(b) < 126 else bytes([126]) + struct.pack('>H', len(b))) + b)
        def need(n):
            b = b''
            while len(b) < n:
                x = c.recv(n - len(b))
                if not x: raise ConnectionResetError
                b += x
            return b
        try:
            while not SLOW['down']:
                if select.select([c], [], [], 0.2)[0]:
                    a, b = need(2); n = b & 127
                    if n == 126: n = struct.unpack('>H', need(2))[0]
                    mask = need(4) if b & 128 else b'\0' * 4; body = bytes(x ^ mask[i % 4] for i, x in enumerate(need(n)))
                    if a & 15 == 8: break
                    d = json.loads(body)
                    if d['event'] == 'phx_join':
                        tok = d['payload'].get('access_token', ''); uid = json.loads(base64.urlsafe_b64decode(tok.split('.')[1] + '=='))['sub'] if tok.count('.') == 2 else None
                        ok = d['topic'] == f'realtime:user:{uid}' and d['payload']['config'].get('private') is True; topic = f'user:{uid}' if ok else None
                        put({'topic': d['topic'], 'event': 'phx_reply', 'ref': d['ref'], 'payload': {'status': 'ok' if ok else 'error', 'response': {}}})
                    elif d['event'] == 'heartbeat': put({'topic': 'phoenix', 'event': 'phx_reply', 'ref': d['ref'], 'payload': {'status': 'ok', 'response': {}}})
                if topic:
                    out = sql(f"select coalesce(json_agg(json_build_object('id', id, 'event', event, 'payload', payload) order by id), '[]') from realtime.messages where id > {last} and topic = {q(topic)}")
                    for r in json.loads(out): last = max(last, r['id']); put({'topic': 'realtime:' + topic, 'event': 'broadcast', 'ref': None, 'payload': {'type': 'broadcast', 'event': r['event'], 'payload': r['payload']}})
        except (ConnectionResetError, BrokenPipeError, OSError): pass
        self.close_connection = True
    def log_message(self, *a): pass
    def send(self, status, body=b'', ctype='application/json', extra=None):
        if not isinstance(body, bytes): body = json.dumps(body).encode()
        self.send_response(status); self.send_header('content-type', ctype); self.send_header('content-length', str(len(body)))
        self.send_header('access-control-allow-origin', '*'); self.send_header('access-control-allow-headers', '*, authorization, apikey, content-type, x-upsert, cache-control'); self.send_header('access-control-allow-methods', 'GET, POST, PUT, DELETE, OPTIONS')
        for k, v in (extra or {}).items(): self.send_header(k, v)
        self.end_headers(); self.wfile.write(body)
    def who(self):
        a = (self.headers.get('authorization') or '').replace('Bearer ', '')
        if a == KEY or self.headers.get('apikey') == KEY: 
            if a in ('', KEY): return 'service_role', None
        if a.count('.') == 2:
            try: c = json.loads(base64.urlsafe_b64decode(a.split('.')[1] + '=='))
            except Exception: return None, None
            return ('authenticated', c['sub']) if c['exp'] > time.time() and sql(f"select count(*) from auth.users where id={q(c['sub'])}") == '1' else (None, None)
        return 'anon', None
    def go(self, method):
        u = urlparse(self.path); path = u.path; qs = parse_qs(u.query); n = int(self.headers.get('content-length') or 0); raw = self.rfile.read(n) if n else b''
        if method == 'OPTIONS': return self.send(204)
        if path == '/_test': SLOW.update(json.loads(raw)); return self.send(200, {})
        if SLOW['down']: return self.send(503, {'message': 'down'})
        if SLOW['ms'] and method != 'GET': time.sleep(SLOW['ms'] / 1000)
        js = lambda: json.loads(raw or b'{}')
        try:
            if path.startswith('/functions/v1/account'):
                import urllib.request, urllib.error
                rq = urllib.request.Request(f'http://127.0.0.1:{PORT+1}/', data=raw, method=method, headers={'content-type': 'application/json', 'authorization': self.headers.get('authorization') or '', 'x-forwarded-for': self.headers.get('x-test-ip') or '10.0.0.1'})
                try:
                    with urllib.request.urlopen(rq) as r: return self.send(r.status, r.read())
                except urllib.error.HTTPError as e: return self.send(e.code, e.read())
            role, uid = self.who()
            if role is None: return self.send(401, {'code': 'PGRST301', 'message': 'JWT expired', 'msg': 'invalid JWT'})
            if path.startswith('/rest/v1/rpc/'):
                return self.send(200, rpc(path.rsplit('/', 1)[1], js(), role, uid, self.headers.get('x-test-ip') or '10.0.0.1'))
            if path == '/auth/v1/token':
                b = js()
                if qs['grant_type'] == ['password']:
                    id_ = sql(f"select id from auth.users where email={q(b['email'])} and encrypted_password = extensions.crypt({q(b['password'])}, encrypted_password)")
                    return self.send(200, token(id_)) if id_ else self.send(400, {'code': 400, 'error_code': 'invalid_credentials', 'msg': 'Invalid login credentials'})
                id_ = refresh.pop(b.get('refresh_token'), None)
                return self.send(200, token(id_)) if id_ and sql(f"select count(*) from auth.users where id={q(id_)}") == '1' else self.send(400, {'code': 400, 'error_code': 'refresh_token_not_found', 'msg': 'Invalid Refresh Token'})
            if path == '/auth/v1/logout': return self.send(204)
            if path == '/auth/v1/user':
                if not uid: return self.send(401, {'msg': 'no'})
                if method == 'PUT': sql(f"update auth.users set encrypted_password=extensions.crypt({q(js()['password'])}, extensions.gen_salt('bf',4)) where id={q(uid)}")
                return self.send(200, {'id': uid})
            if path.startswith('/auth/v1/admin/users'):
                if role != 'service_role': return self.send(403, {'msg': 'no'})
                if method == 'POST':
                    b = js()
                    if sql(f"select count(*) from auth.users where email={q(b['email'])}") != '0': return self.send(422, {'msg': 'A user with this email address has already been registered'})
                    return self.send(200, {'id': sql(f"insert into auth.users(email, encrypted_password) values ({q(b['email'])}, extensions.crypt({q(b['password'])}, extensions.gen_salt('bf',4))) returning id")})
                id_ = path.rsplit('/', 1)[1]
                if method == 'DELETE': sql(f"delete from auth.users where id={q(id_)}")
                else: sql(f"update auth.users set encrypted_password=extensions.crypt({q(js()['password'])}, extensions.gen_salt('bf',4)) where id={q(id_)}")
                return self.send(200, {'id': id_, 'email': sql(f"select email from auth.users where id={q(id_)}")})
            m = re.match(r'/storage/v1/object/public/(\w+)/(.+)', path)
            if m:
                f = FILES / m.group(1) / unquote(m.group(2))
                if not f.exists(): return self.send(404, {'message': 'not found'})
                data = f.read_bytes(); ct = 'video/mp4' if f.suffix == '.mp4' else 'image/jpeg'; rg = re.match(r'bytes=(\d+)-(\d*)', self.headers.get('range') or '')
                if rg: a = int(rg.group(1)); b = int(rg.group(2) or len(data) - 1); return self.send(206, data[a:b + 1], ct, {'content-range': f'bytes {a}-{min(b, len(data)-1)}/{len(data)}', 'accept-ranges': 'bytes'})
                return self.send(200, data, ct, {'accept-ranges': 'bytes', 'cache-control': 'max-age=60'})
            m = re.match(r'/storage/v1/object/(\w+)(?:/(.+))?', path)
            if m and method == 'POST':
                name = unquote(m.group(2)); meta = json.dumps({'size': len(raw), 'mimetype': self.headers.get('content-type')})
                claims = json.dumps({'sub': uid, 'role': role})
                sql(f"set role {role}; select set_config('request.jwt.claims', {q(claims)}, false); insert into storage.objects(bucket_id, name, metadata) values ({q(m.group(1))}, {q(name)}, {q(meta)}::jsonb)")
                f = FILES / m.group(1) / name; f.parent.mkdir(parents=True, exist_ok=True); f.write_bytes(raw)
                return self.send(200, {'Key': f'{m.group(1)}/{name}'})
            if m and method == 'DELETE':
                if role != 'service_role': return self.send(403, {'message': 'no'})
                for name in js()['prefixes']: sql(f"delete from storage.objects where bucket_id={q(m.group(1))} and name={q(name)}"); (FILES / m.group(1) / name).unlink(missing_ok=True)
                return self.send(200, [])
            return self.send(404, {'message': 'no route ' + path})
        except DB as e:
            st = int(e.code[2:]) if re.match(r'PT\d{3}$', e.code) else {'42501': 403, '23505': 409, 'PGRST202': 404}.get(e.code, 400)
            return self.send(st, {'code': e.code, 'message': e.message})
        except (BrokenPipeError, ConnectionResetError): pass
        except Exception as e:
            import traceback; traceback.print_exc()
            return self.send(500, {'message': repr(e)})
    def do_GET(self): self.socket() if self.path.startswith('/realtime/') and self.headers.get('upgrade') and not SLOW['down'] and not SLOW.get('nows') else self.go('GET')
    def do_POST(self): self.go('POST')
    def do_PUT(self): self.go('PUT')
    def do_DELETE(self): self.go('DELETE')
    def do_OPTIONS(self): self.go('OPTIONS')
if __name__ == '__main__':
    shutil.rmtree(FILES, ignore_errors=True)
    subprocess.Popen(['node', '--experimental-strip-types', '--no-warnings', str(HERE / 'run_function.mjs'), str(ROOT / 'server/functions/account/index.ts'), str(PORT + 1), f'http://127.0.0.1:{PORT}', KEY])
    ThreadingHTTPServer(('127.0.0.1', PORT), H).serve_forever()
