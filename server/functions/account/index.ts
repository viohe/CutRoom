// CutRoom "account" function: signing up, getting back in with a recovery code, closing an account,
// and deleting files nobody points at any more. It runs on Supabase with the project's own key.
// Emails are turned into a one-way scramble by the database before anything is stored.
const base = Deno.env.get('SUPABASE_URL')!;
const key: string = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || (() => { const all = JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') || '{}'); return all.default || Object.values(all)[0]; })();
const ours = { apikey: key, authorization: `Bearer ${key}`, 'content-type': 'application/json' };
const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'authorization, apikey, content-type', 'access-control-allow-methods': 'POST, OPTIONS', 'access-control-max-age': '86400' };
const answer = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { ...cors, 'content-type': 'application/json' } });
class Stop extends Error { status: number; constructor(message: string, status = 400) { super(message); this.status = status; } }
const OOPS = 'Something went wrong on our side. Try again in a moment.';

async function call(path: string, method: string, body?: unknown, headers: Record<string, string> = ours) {
  const r = await fetch(base + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) }), text = await r.text();
  let data = null; try { data = text ? JSON.parse(text) : null; } catch { /* not JSON */ }
  return { ok: r.ok, status: r.status, data };
}
async function rpc(name: string, body: unknown) {
  const r = await call('/rest/v1/rpc/' + name, 'POST', body);
  if (r.ok) return r.data;
  /* messages written for people have a PT… code; anything else is ours to hide */
  if (/^PT/.test(r.data?.code || '')) throw new Stop(r.data.message, r.status);
  console.error(name, r.status, r.data); throw new Stop(r.status === 409 ? 'That username was just taken. Pick another one.' : OOPS, r.status === 409 ? 409 : 502);
}
const COMMON = ['password', 'password1', 'password123', '12345678', '123456789', '1234567890', 'qwertyui', 'qwerty123', '11111111', '00000000', 'iloveyou', 'abcd1234', 'abc12345', 'letmein1', 'football', 'baseball'];
function checkPassword(p: unknown, handle: string, email: string) {
  if (typeof p !== 'string' || p.length < 8) throw new Stop('Passwords need at least 8 characters.');
  if (new TextEncoder().encode(p).length > 72) throw new Stop('That password is too long.');
  const low = p.toLowerCase();
  if (COMMON.includes(low) || low === handle.toLowerCase().replace(/^@/, '') || low === email.toLowerCase()) throw new Stop('That password is too easy to guess. Pick another one.');
}
const text = (v: unknown, most = 200) => (typeof v === 'string' ? v.trim().slice(0, most) : '');

async function join(b: Record<string, unknown>, from: string) {
  const email = text(b.email).toLowerCase(), handle = text(b.handle, 40);
  checkPassword(b.password, handle, email);
  const plan = await rpc('account_prepare', { p_email: email, p_handle: handle, p_from: from });
  if (plan.no) throw new Stop(plan.no, plan.status);
  const made = await call('/auth/v1/admin/users', 'POST', { email: plan.address, password: b.password, email_confirm: true });
  if (!made.ok) {
    const why = String(made.data?.msg || made.data?.message || '');
    if (/already|registered|exists/i.test(why)) throw new Stop('There is already an account with that email. Log in instead.', 409);
    console.error('create', made.status, why); throw new Stop(/password/i.test(why) ? why : OOPS, made.status < 500 ? 400 : 502);
  }
  try { await rpc('account_finish', { p_id: made.data.id, p_handle: plan.handle }); }
  catch (e) { await call('/auth/v1/admin/users/' + made.data.id, 'DELETE', {}); throw e; }
  return { address: plan.address };
}
async function reset(b: Record<string, unknown>, from: string) {
  const login = text(b.login);
  checkPassword(b.password, login, login);
  const id = await rpc('account_recover', { p_login: login, p_code: text(b.code, 40), p_from: from });
  if (!id) throw new Stop('That code doesn’t match this account.');
  const r = await call('/auth/v1/admin/users/' + id, 'PUT', { password: b.password });
  if (!r.ok) { console.error('reset', r.status, r.data); throw new Stop(OOPS, 502); }
  return { address: r.data.email };
}
/* files whose video, picture or account is gone */
async function sweep() {
  const list = await rpc('trash_list', {}) as { id: number; bucket: string; path: string }[], done: number[] = [];
  for (const bucket of new Set(list.map((x) => x.bucket))) {
    const mine = list.filter((x) => x.bucket === bucket);
    for (let i = 0; i < mine.length; i += 50) { const part = mine.slice(i, i + 50), r = await call('/storage/v1/object/' + bucket, 'DELETE', { prefixes: part.map((x) => x.path) }); if (r.ok) done.push(...part.map((x) => x.id)); else console.error('sweep', r.status, r.data); }
  }
  if (done.length) await rpc('trash_done', { p_ids: done });
  return { removed: done.length };
}
async function leave(req: Request) {
  const token = req.headers.get('authorization') || '';
  const who = await call('/auth/v1/user', 'GET', undefined, { apikey: key, authorization: token });
  if (!who.ok || !who.data?.id) throw new Stop('Sign in again first.', 401);
  await rpc('account_leaving', { p_id: who.data.id });
  const r = await call('/auth/v1/admin/users/' + who.data.id, 'DELETE', { should_soft_delete: false });
  if (!r.ok) { console.error('leave', r.status, r.data); throw new Stop(OOPS, 502); }
  await sweep().catch((e) => console.error('sweep', e.message));
  return { gone: true };
}
/* the address someone calls from is only used to slow down floods, and only as a scramble */
async function scramble(s: string) {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s + key.slice(-24)));
  return [...new Uint8Array(d)].slice(0, 12).map((x) => x.toString(16).padStart(2, '0')).join('');
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
  if (req.method !== 'POST') return answer(405, { message: 'Not here.' });
  try {
    const b = await req.json().catch(() => ({})), from = await scramble((req.headers.get('x-forwarded-for') || '').split(',')[0].trim() || 'unknown');
    if (b.do === 'join') return answer(200, await join(b, from));
    if (b.do === 'reset') return answer(200, await reset(b, from));
    if (b.do === 'leave') return answer(200, await leave(req));
    if (b.do === 'sweep') return answer(200, await sweep());
    return answer(400, { message: 'Not here.' });
  } catch (e) {
    if (e instanceof Stop) return answer(e.status, { message: e.message });
    console.error(e); return answer(500, { message: OOPS });
  }
});
