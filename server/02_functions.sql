-- The functions the app may call. Every one checks who is asking; none trusts what the phone says.

-- ---------- signing up and in (the "account" edge function calls the first three with its own key) ----------
-- These say no with an answer, not an error: an error would undo the count that cuts off guessing.
create function app.address(login text) returns text language sql stable security definer set search_path = '' as $$
  select encode(substr(extensions.hmac(lower(btrim(login)), app.setting('pepper'), 'sha256'), 1, 20), 'hex') || '@id.invalid' $$;
create function public.account_prepare(p_email text, p_handle text, p_from text) returns jsonb language plpgsql security definer set search_path = '' as $$
declare h text := app.clean_handle(p_handle); why text;
begin
  perform app.slow(coalesce(nullif(p_from, ''), 'unknown'), 'join', 30, interval '1 hour'); -- many phones can share one address
  if p_email !~ '^[^\s@]+@[^\s@]+\.[^\s@]{2,}$' or char_length(p_email) > 200 then return jsonb_build_object('no', 'Enter your full email address, like you@example.com', 'status', 400); end if;
  why := app.handle_problem(h); if why <> '' then return jsonb_build_object('no', why, 'status', 400); end if;
  if exists (select 1 from auth.users where email = app.address(p_email)) then return jsonb_build_object('no', 'There is already an account with that email. Log in instead.', 'status', 409); end if;
  return jsonb_build_object('address', app.address(p_email), 'handle', h);
end $$;
create function public.account_finish(p_id uuid, p_handle text) returns void language sql security definer set search_path = '' as $$ insert into app.profiles (id, handle, name) values (p_id, app.clean_handle(p_handle), '') $$;
-- Becoming the owner takes three things at once: the private link (only its hash is kept), an account under the owner's
-- email, and that nobody is the owner yet. It happens once.
create function app.claim_ok(k text) returns boolean language sql stable security definer set search_path = '' as $$ select exists (select 1 from app.owner where id is null and claim is not null and char_length(k) >= 30 and claim = encode(extensions.digest(k, 'sha256'), 'hex')) $$;
create function public.claim_check(p_key text, p_email text) returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not app.claim_ok(p_key) then perform app.fail('This link has already been used.', 'PT410'); end if;
  if app.address(p_email) is distinct from (select mail from app.owner) then perform app.fail('This link only works with the email you signed up with first.', 'PT403'); end if;
  return jsonb_build_object('has', exists (select 1 from auth.users where email = app.address(p_email)));
end $$;
create function public.claim_owner(p_key text) returns jsonb language plpgsql security definer set search_path = '' as $$
declare u uuid := app.me();
begin
  perform app.slow(u::text, 'claim', 10, interval '1 hour');
  perform 1 from app.owner for update;
  if not app.claim_ok(p_key) then perform app.fail('This link has already been used.', 'PT410'); end if;
  if (select email from auth.users where id = u) is distinct from (select mail from app.owner) then perform app.fail('This link only works with the email you signed up with first.', 'PT403'); end if;
  update app.owner set id = u, claim = null, claimed = now() where one; -- Supabase refuses an update without a where
  -- ∞ is above every level, so what a level unlocks is theirs too
  insert into app.unlocked (who, key) select u, key from app.awards where stat in ('owner', 'level') on conflict do nothing;
  update app.notices set shown = true where who = u and kind in ('level', 'award'); -- one celebration is enough
  update app.profiles set role = 'owner', title = 't_owner', badges = (array['b_owner'] || badges)[1:5] where id = u;
  return public.me();
end $$;
-- asked before an account is closed
create function public.account_leaving(p_id uuid) returns void language plpgsql stable security definer set search_path = '' as $$ begin if app.is_owner(p_id) then perform app.fail('This is the owner’s account, so it can’t be deleted from the app.', 'PT403'); end if; end $$;
-- a recovery code lets someone back in without email. It works once.
create function public.account_recover(p_login text, p_code text, p_from text) returns uuid language plpgsql security definer set search_path = '' as $$
declare u uuid; l text := btrim(coalesce(p_login, ''));
begin
  perform app.slow(coalesce(nullif(p_from, ''), 'unknown'), 'recover', 10, interval '1 hour');
  if position('@' in l) > 1 then select id into u from auth.users where email = app.address(l); else select id into u from app.profiles where handle = app.clean_handle(l); end if;
  perform app.slow(coalesce(u::text, lower(l)), 'recover', 10, interval '1 hour');
  delete from app.recovery where who = u and code = encode(extensions.digest(upper(regexp_replace(p_code, '[^A-Za-z0-9]', '', 'g')) || u::text, 'sha256'), 'hex');
  if not found then return null; end if;
  return u;
end $$;
create function public.trash_list() returns jsonb language sql stable security definer set search_path = '' as $$ select coalesce(jsonb_agg(jsonb_build_object('id', id, 'bucket', bucket, 'path', path)), '[]') from (select * from app.trash order by id limit 200) t $$;
create function public.trash_done(p_ids bigint[]) returns void language sql security definer set search_path = '' as $$ delete from app.trash where id = any(p_ids) $$;

-- Signing in: an email or @username, and the password. Only when they match does it say which address the sign-in
-- service knows the account by, so nobody can use it to find out whose email belongs to which username.
create function public.sign_in_name(p_login text, p_password text) returns text language plpgsql volatile security definer set search_path = '' as $$
declare l text := btrim(coalesce(p_login, '')); a text; h text; c text := app.caller();
begin
  if c <> '' then perform app.slow(c, 'login', 60, interval '1 hour'); end if;
  perform app.slow(lower(l), 'login', 40, interval '1 hour');
  if position('@' in l) > 1 then select email, encrypted_password into a, h from auth.users where email = app.address(l);
  else select u.email, u.encrypted_password into a, h from app.profiles p join auth.users u on u.id = p.id where p.handle = app.clean_handle(l); end if;
  -- an account that isn't there takes just as long to say no
  h := coalesce(h, '$2a$10$abcdefghijklmnopqrstuuJ0Zl0m1qk1b8u1Yb2c3d4e5f6g7h8i9');
  if extensions.crypt(coalesce(p_password, ''), h) is distinct from h or a is null then return null; end if;
  return a;
end $$;
create function public.handle_free(p_handle text) returns jsonb language sql stable security definer set search_path = '' as $$ select jsonb_build_object('handle', app.clean_handle(p_handle), 'why', app.handle_problem(app.clean_handle(p_handle), auth.uid())) $$;

-- ---------- me ----------
create function app.unread(u uuid) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'dm', (select count(*) from app.members m join app.chats c on c.id = m.chat where m.who = u and not m.ask and not m.muted and c.last > greatest(m.read, m.cleared) and exists (select 1 from app.messages x where x.chat = c.id and x.id > greatest(m.read, m.cleared) and x.who <> u)),
    'ask', (select count(*) from app.members m join app.chats c on c.id = m.chat join app.members o on o.chat = c.id and o.who <> u where m.who = u and m.ask and c.last > m.cleared and not app.apart(u, o.who)),
    'news', (select count(*) from app.notices where who = u and not seen)) $$;
-- p_off: minutes from UTC on their phone. Without it nothing counts toward days in a row.
create function public.me(p_off int default null) returns jsonb language plpgsql security definer set search_path = '' as $$
declare u uuid := app.me(); d date := (now() at time zone 'utc' + make_interval(mins => greatest(-840, least(840, coalesce(p_off, 0)))))::date; r jsonb;
begin
  update app.profiles set seen = now() where id = u and seen < now() - interval '5 minutes';
  if p_off is not null then perform app.active(u, d); end if;
  select app.card(u) || jsonb_build_object('bio', p.bio, 'link', p.link, 'banner', p.banner, 'dm', p.dm, 'plan', p.plan, 'joined', p.created, 'renamed', p.renamed, 'stats', to_jsonb(s) - 'who' - 'last_day',
      'from', (select xp from app.levels where level = s.level), 'next', (select xp from app.levels where level = s.level + 1), 'unread', app.unread(u), 'may_post', app.setting('posting') = 'open' or p.plan <> 'free' or p.role <> 'user',
      'recovery', exists (select 1 from app.recovery where who = u),
      'fresh', coalesce((select jsonb_agg(jsonb_strip_nulls(jsonb_build_object('id', n.id, 'kind', n.kind, 'n', n.n, 'award', case when a.key is not null then jsonb_build_object('key', a.key, 'kind', a.kind, 'name', a.name, 'how', a.how) end)) order by n.id) from app.notices n left join app.awards a on a.key = n.award where n.who = u and n.kind in ('level', 'award') and not n.shown), '[]'))
    into r from app.profiles p join app.stats s on s.who = p.id where p.id = u;
  return r;
end $$;
create function public.unread() returns jsonb language plpgsql stable security definer set search_path = '' as $$ begin return app.unread(app.me()); end $$;
create function public.celebrated(p_upto bigint) returns void language plpgsql security definer set search_path = '' as $$ declare u uuid := app.me(); begin update app.notices set shown = true, seen = true where who = u and kind in ('level', 'award') and id <= p_upto and not shown; end $$;
create function public.save_profile(p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare u uuid := app.me(); o app.profiles; h text; why text; l text;
begin
  perform app.slow(u::text, 'profile', 40, interval '1 hour');
  select * into o from app.profiles where id = u for update;
  if p ? 'handle' then
    h := app.clean_handle(p ->> 'handle');
    if h <> o.handle then
      if o.renamed > now() - interval '14 days' then perform app.fail('You can change your username again on ' || to_char(o.renamed + interval '14 days', 'FMMonth FMDD') || '.'); end if;
      why := app.handle_problem(h, u); if why <> '' then perform app.fail(why); end if;
      update app.profiles set handle = h, renamed = now() where id = u;
    end if;
  end if;
  if p ? 'link' then
    l := btrim(p ->> 'link'); if l <> '' and l !~* '^https?://' then l := 'https://' || l; end if;
    if l <> '' and l !~* '^https?://[a-z0-9.-]+\.[a-z]{2,}(/[^\s"<>]*)?$' then perform app.fail('That link doesn’t look right.'); end if;
  end if;
  -- pictures must be the person's own uploads
  if (nullif(p ->> 'avatar', '') is not null and (p ->> 'avatar') not like u::text || '/%') or (nullif(p ->> 'banner', '') is not null and (p ->> 'banner') not like u::text || '/%') then perform app.fail('That picture can’t be used.'); end if;
  if char_length(btrim(p ->> 'name')) > 40 then perform app.fail('Names can have up to 40 characters.'); end if;
  if char_length(btrim(p ->> 'bio')) > 240 then perform app.fail('Bios can have up to 240 characters.'); end if;
  update app.profiles set name = coalesce(btrim(p ->> 'name'), name), bio = coalesce(btrim(p ->> 'bio'), bio), link = coalesce(l, link), avatar = coalesce(p ->> 'avatar', avatar), banner = coalesce(p ->> 'banner', banner),
    dm = case when p ->> 'dm' in ('all', 'follow', 'none') then p ->> 'dm' else dm end where id = u;
  return public.me();
end $$;
create function public.my_awards() returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare u uuid := app.me(); j jsonb;
begin
  select to_jsonb(s) into j from app.stats s where who = u;
  return (select jsonb_agg(jsonb_strip_nulls(jsonb_build_object('key', a.key, 'kind', a.kind, 'name', a.name, 'how', a.how, 'need', a.need, 'have', least(a.need, (j ->> a.stat)::int), 'got', o.at)) order by a.sort, a.need) from app.awards a left join app.unlocked o on o.key = a.key and o.who = u where a.stat <> 'owner' or o.key is not null);
end $$;
create function public.wear(p_title text, p_badges text[]) returns jsonb language plpgsql security definer set search_path = '' as $$
declare u uuid := app.me(); b text[];
begin
  if coalesce(p_title, '') <> '' and not exists (select 1 from app.unlocked o join app.awards a using (key) where o.who = u and o.key = p_title and a.kind = 'title') then perform app.fail('That title isn’t unlocked yet.'); end if;
  select coalesce(array_agg(x.k order by x.i), '{}') into b from (select k, min(i) i from unnest(coalesce(p_badges, '{}')) with ordinality q(k, i) group by k) x where exists (select 1 from app.unlocked o join app.awards a using (key) where o.who = u and o.key = x.k and a.kind = 'badge');
  if cardinality(b) > 5 then perform app.fail('You can show up to 5 badges.'); end if;
  update app.profiles set title = coalesce(p_title, ''), badges = b where id = u;
  return app.card(u);
end $$;
create function public.recovery_code() returns text language plpgsql security definer set search_path = '' as $$
declare u uuid := app.me(); c text := upper(app.code(12));
begin
  perform app.slow(u::text, 'code', 10, interval '1 hour');
  insert into app.recovery (who, code) values (u, encode(extensions.digest(c || u::text, 'sha256'), 'hex')) on conflict (who) do update set code = excluded.code, at = now();
  return substr(c, 1, 4) || '-' || substr(c, 5, 4) || '-' || substr(c, 9, 4);
end $$;
-- a finished video in the editor. The key is a scramble of the project, so exporting twice counts once.
create function public.made_edit(p_key text, p_secs real) returns void language plpgsql security definer set search_path = '' as $$
declare u uuid := app.me();
begin
  if char_length(p_key) not between 8 and 80 or p_secs < 1 then return; end if;
  if (select count(*) from app.edits where who = u and at > now() - interval '1 day') >= 12 then return; end if;
  insert into app.edits (who, key, secs) values (u, p_key, p_secs) on conflict do nothing;
  if found then update app.stats set edits = edits + 1 where who = u; perform app.rank(u); end if;
end $$;

-- ---------- people ----------
create function app.person(p_handle text) returns uuid language plpgsql stable security definer set search_path = '' as $$
declare t uuid; u uuid := auth.uid();
begin
  select id into t from app.profiles where handle = app.clean_handle(p_handle) and (banned_until is null or banned_until < now() + interval '1 year' or app.is_mod(u));
  if t is null or (u is not null and exists (select 1 from app.blocks where who = t and whom = u)) then perform app.fail('That account isn’t here.', 'PT404'); end if;
  return t;
end $$;
create function public.profile(p_handle text) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare t uuid := app.person(p_handle); u uuid := auth.uid();
begin
  return (select app.card(t) || jsonb_strip_nulls(jsonb_build_object('bio', p.bio, 'link', nullif(p.link, ''), 'banner', p.banner, 'joined', p.created, 'dm', p.dm, 'mine', case when t = u then true end,
      'followers', s.followers, 'following', s.following, 'likes', s.likes, 'posts', s.posts, 'edits', s.edits, 'views', s.views, 'xp', s.xp, 'from', (select xp from app.levels where level = s.level), 'next', (select xp from app.levels where level = s.level + 1),
      'partners', (select count(distinct x.who) from app.collabs mine join app.posts q on q.id = mine.post cross join lateral (select q.who union all select c.who from app.collabs c where c.post = q.id and c.yes) x where mine.yes and (mine.who = t or q.who = t) and x.who <> t),
      'awards', (select count(*) from app.unlocked where who = t),
      'follows', case when exists (select 1 from app.follows where who = u and whom = t) then true end, 'back', case when exists (select 1 from app.follows where who = t and whom = u) then true end, 'blocked', case when exists (select 1 from app.blocks where who = u and whom = t) then true end))
    from app.profiles p join app.stats s on s.who = p.id where p.id = t);
end $$;
create function public.profile_posts(p_handle text, p_kind text, p_before timestamptz default null, p_n int default 24) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare t uuid := app.person(p_handle); u uuid := auth.uid(); b timestamptz := coalesce(p_before, 'infinity'); n int := least(greatest(p_n, 1), 48);
begin
  if p_kind in ('liked', 'saved') and t is distinct from u then return '[]'; end if;
  return coalesce((select jsonb_agg(app.post_json(x.p, u) || jsonb_build_object('_at', x.at) order by x.at desc) from (
    select p, q.at from (
      select id, at from app.posts where p_kind = 'posts' and who = t
      union select o.id, o.at from app.collabs c join app.posts o on o.id = c.post where p_kind = 'posts' and c.who = t and c.yes
      union select post, at from app.reposts where p_kind = 'reposts' and who = t
      union select post, at from app.likes where p_kind = 'liked' and who = t
      union select post, at from app.saves where p_kind = 'saved' and who = t) q join app.posts p on p.id = q.id
    where q.at < b and app.can_see(p, u) and (p.state = 'live' or p.who = u) order by q.at desc limit n) x), '[]');
end $$;
-- everyone this person has made a video with
create function public.collaborators(p_handle text) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare t uuid := app.person(p_handle); u uuid := auth.uid();
begin
  return coalesce((select jsonb_agg(app.card(y.who) || jsonb_build_object('made', y.n, 'covers', y.covers) order by y.n desc, y.last desc) from (
    select x.who, count(distinct q.id) n, max(q.at) last, (array_agg(distinct q.cover))[1:3] covers from app.posts q cross join lateral (select q.who union all select c.who from app.collabs c where c.post = q.id and c.yes) x
    where x.who <> t and (u is null or not app.apart(u, x.who)) and app.can_see(q, u) and (exists (select 1 from app.collabs m where m.post = q.id and m.who = t and m.yes) or (q.who = t and exists (select 1 from app.collabs m where m.post = q.id and m.who = x.who and m.yes)))
    group by x.who limit 200) y), '[]');
end $$;
create function app.person_row(t uuid, u uuid) returns jsonb language sql stable security definer set search_path = '' as $$
  select app.card(t) || jsonb_strip_nulls(jsonb_build_object('bio', nullif(left(p.bio, 80), ''), 'followers', s.followers, 'mine', case when t = u then true end, 'follows', case when exists (select 1 from app.follows where who = u and whom = t) then true end, 'back', case when exists (select 1 from app.follows where who = t and whom = u) then true end)) from app.profiles p join app.stats s on s.who = p.id where p.id = t $$;
create function public.people(p_handle text, p_kind text, p_before timestamptz default null) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare t uuid := app.person(p_handle); u uuid := auth.uid();
begin
  return coalesce((select jsonb_agg(app.person_row(x.id, u) || jsonb_build_object('_at', x.at) order by x.at desc) from (
    select case when p_kind = 'followers' then f.who else f.whom end id, f.at from app.follows f where ((p_kind = 'followers' and f.whom = t) or (p_kind = 'following' and f.who = t)) and f.at < coalesce(p_before, 'infinity') order by f.at desc limit 50) x where u is null or not app.apart(u, x.id)), '[]');
end $$;
create function public.find_people(p_q text, p_n int default 20) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare u uuid := auth.uid(); q text := app.clean_handle(p_q); esc text;
begin
  if q = '' then return coalesce((select jsonb_agg(app.person_row(x.id, u) order by x.f desc) from (select p.id, s.followers * 3 + s.xp / 20 f from app.profiles p join app.stats s on s.who = p.id where p.id is distinct from u and p.banned_until is null and (u is null or (not app.apart(u, p.id) and not exists (select 1 from app.follows where who = u and whom = p.id))) order by f desc limit least(p_n, 50)) x), '[]'); end if;
  esc := replace(replace(replace(q, '\', '\\'), '%', '\%'), '_', '\_');
  return coalesce((select jsonb_agg(app.person_row(x.id, u) order by x.r, x.f desc) from (select p.id, s.followers f, case when p.handle = q then 0 when p.handle like esc || '%' then 1 else 2 end r from app.profiles p join app.stats s on s.who = p.id
    where p.banned_until is null and (p.handle like '%' || esc || '%' or lower(p.name) like '%' || esc || '%') and (u is null or not app.apart(u, p.id)) order by r, f desc limit least(p_n, 50)) x), '[]');
end $$;
create function public.follow(p_who uuid, p_yes boolean) returns jsonb language plpgsql security definer set search_path = '' as $$
declare u uuid := app.me();
begin
  if p_yes then
    perform app.slow(u::text, 'follow', 80, interval '1 hour');
    if u = p_who or app.apart(u, p_who) then perform app.fail('You can’t follow this account.'); end if;
    insert into app.follows (who, whom) values (u, p_who) on conflict do nothing;
  else delete from app.follows where who = u and whom = p_who; end if;
  return (select jsonb_build_object('follows', p_yes, 'followers', followers) from app.stats where who = p_who);
end $$;
create function public.block(p_who uuid, p_yes boolean) returns void language plpgsql security definer set search_path = '' as $$
declare u uuid := app.me();
begin
  if u = p_who then return; end if;
  if p_yes then insert into app.blocks (who, whom) values (u, p_who) on conflict do nothing; delete from app.follows where (who = u and whom = p_who) or (who = p_who and whom = u); delete from app.notices where who = u and actor = p_who;
  else delete from app.blocks where who = u and whom = p_who; end if;
end $$;
create function public.blocked() returns jsonb language plpgsql stable security definer set search_path = '' as $$ declare u uuid := app.me(); begin return coalesce((select jsonb_agg(app.card(whom) order by at desc) from app.blocks where who = u), '[]'); end $$;

-- ---------- videos ----------
create function app.used() returns bigint language sql stable security definer set search_path = '' as $$ select coalesce(sum(coalesce((metadata ->> 'size')::bigint, 0)), 0)::bigint from storage.objects where bucket_id in ('videos', 'pictures') $$;
-- uploads that never became a post: their files go in the trash
create function app.drop_ticket(t app.tickets) returns void language sql security definer set search_path = '' as $$
  insert into app.trash (bucket, path) select o.bucket_id, o.name from storage.objects o where (o.bucket_id = 'videos' and o.name = t.who::text || '/' || t.code || '.mp4') or (o.bucket_id = 'pictures' and o.name = t.who::text || '/' || t.code || '.jpg');
  delete from app.tickets where code = t.code $$;
create function public.post_drop(p_code text) returns void language plpgsql security definer set search_path = '' as $$
declare u uuid := app.me(); k app.tickets; begin select * into k from app.tickets where code = p_code and who = u; if found then perform app.drop_ticket(k); end if; end $$;
create function public.post_start(p_bytes bigint) returns jsonb language plpgsql security definer set search_path = '' as $$
declare u uuid := app.me(); c text;
begin
  if app.setting('posting') <> 'open' and not exists (select 1 from app.profiles where id = u and (plan <> 'free' or role <> 'user')) then perform app.fail('Posting is part of the creator plan.', 'PT402'); end if;
  if (select count(*) from app.posts where who = u and at > now() - interval '1 day') >= app.setting('posts_per_day')::int then perform app.fail('You’ve reached today’s limit for new videos. Try again tomorrow.', 'PT429'); end if;
  if p_bytes > app.setting('max_mb')::bigint * 1000000 then perform app.fail('That video is too big to post.', 'PT413'); end if;
  if app.used() + p_bytes > app.setting('room_mb')::bigint * 1000000 then perform app.fail('CutRoom’s video space is full right now. Your video is still on your phone. Try again soon.', 'PT507'); end if;
  perform app.drop_ticket(k) from app.tickets k where k.at < now() - interval '1 day';
  if (select count(*) from app.tickets where who = u) >= 6 then perform app.fail('That’s a lot at once. Wait a little and try again.', 'PT429'); end if;
  c := app.code(10); insert into app.tickets (code, who, bytes) values (c, u, p_bytes);
  return jsonb_build_object('code', c, 'video', u::text || '/' || c || '.mp4', 'cover', u::text || '/' || c || '.jpg');
end $$;
-- storage asks this before it takes a file
create function public.can_put(p_bucket text, p_name text) returns boolean language sql stable security definer set search_path = '' as $$
  select auth.uid() is not null and p_name like auth.uid()::text || '/%' and app.used() < app.setting('room_mb')::bigint * 1000000 and case
    when p_bucket = 'videos' then exists (select 1 from app.tickets where who = auth.uid() and p_name = who::text || '/' || code || '.mp4')
    when p_bucket = 'pictures' then exists (select 1 from app.tickets where who = auth.uid() and p_name = who::text || '/' || code || '.jpg')
      or (p_name ~ '^[0-9a-f-]{36}/(avatar|banner)-[A-Za-z0-9]{4,20}\.jpg$' and (select count(*) from storage.objects where bucket_id = 'pictures' and name like auth.uid()::text || '/%-%.jpg') < 24)
    else false end $$;
create function app.tags_of(t text) returns text[] language sql immutable set search_path = '' as $$ select coalesce(array_agg(distinct x), '{}') from (select lower(m[1]) x from regexp_matches(coalesce(t, ''), '#([[:alnum:]_]{2,30})', 'g') m limit 12) q $$;
create function public.post_new(p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare u uuid := app.me(); k app.tickets; r app.posts; size bigint; w text; x uuid;
begin
  select * into k from app.tickets where code = p ->> 'code' and who = u for update;
  if not found then perform app.fail('That upload has expired. Post it again.'); end if;
  select (metadata ->> 'size')::bigint into size from storage.objects where bucket_id = 'videos' and name = u::text || '/' || k.code || '.mp4';
  if not found or not exists (select 1 from storage.objects where bucket_id = 'pictures' and name = u::text || '/' || k.code || '.jpg') then perform app.fail('The video didn’t finish uploading. Try again.'); end if;
  if char_length(btrim(coalesce(p ->> 'caption', ''))) > 600 then perform app.fail('Captions can have up to 600 characters.'); end if;
  insert into app.posts (code, who, caption, video, cover, w, h, secs, bytes, tags, see, talk) values (k.code, u, btrim(coalesce(p ->> 'caption', '')), u::text || '/' || k.code || '.mp4', u::text || '/' || k.code || '.jpg',
    greatest(16, least(8192, (p ->> 'w')::int)), greatest(16, least(8192, (p ->> 'h')::int)), greatest(0.1, least(3600, (p ->> 'secs')::real)), coalesce(size, k.bytes), app.tags_of(p ->> 'caption'),
    case when p ->> 'see' in ('all', 'followers', 'me') then p ->> 'see' else 'all' end, coalesce((p ->> 'talk')::boolean, true)) returning * into r;
  delete from app.tickets where code = k.code;
  for w in select value from jsonb_array_elements_text(coalesce(p -> 'with', '[]')) limit 10 loop
    select id into x from app.profiles where handle = app.clean_handle(w);
    if x is not null and x <> u and not app.apart(u, x) then insert into app.collabs (post, who) values (r.id, x) on conflict do nothing; perform app.tell(x, 'collab', u, r.id); end if;
  end loop;
  perform app.mentions(r.caption, u, r.id, null);
  select * into r from app.posts where id = r.id;
  return app.post_json(r, u);
end $$;
create function app.mentions(t text, a uuid, p bigint, c bigint) returns void language plpgsql security definer set search_path = '' as $$
declare x uuid;
begin for x in select id from app.profiles where handle in (select lower(m[1]) from regexp_matches(coalesce(t, ''), '(?:^|[^A-Za-z0-9_])@([A-Za-z0-9]{1,20})(?![A-Za-z0-9])', 'g') m limit 10) loop perform app.tell(x, 'mention', a, p, c); end loop; end $$;
create function public.post_edit(p_id bigint, p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare u uuid := app.me(); r app.posts;
begin
  if char_length(btrim(coalesce(p ->> 'caption', ''))) > 600 then perform app.fail('Captions can have up to 600 characters.'); end if;
  update app.posts set caption = coalesce(btrim(p ->> 'caption'), caption), tags = case when p ? 'caption' then app.tags_of(p ->> 'caption') else tags end, see = case when p ->> 'see' in ('all', 'followers', 'me') then p ->> 'see' else see end, talk = coalesce((p ->> 'talk')::boolean, talk) where id = p_id and who = u returning * into r;
  if not found then perform app.fail('That video isn’t yours.', 'PT403'); end if;
  return app.post_json(r, u);
end $$;
create function public.post_remove(p_id bigint) returns void language plpgsql security definer set search_path = '' as $$
declare u uuid := app.me(); begin delete from app.posts where id = p_id and who = u; if not found then perform app.fail('That video isn’t yours.', 'PT403'); end if; end $$;
create function public.post_get(p_code text) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare u uuid := auth.uid(); r app.posts;
begin
  select * into r from app.posts where code = p_code;
  if not found or not app.can_see(r, u) then perform app.fail('That video isn’t here any more.', 'PT404'); end if;
  return app.post_json(r, u);
end $$;
create function public.feed(p_kind text, p_seen bigint[] default '{}', p_before timestamptz default null, p_n int default 8) returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare u uuid := auth.uid(); n int := least(greatest(p_n, 1), 24);
begin
  if p_kind = 'following' then
    if u is null then return '[]'; end if;
    return coalesce((select jsonb_agg(app.post_json(x.p, u) || jsonb_strip_nulls(jsonb_build_object('_at', x.at, 'via', case when x.via is not null then app.card(x.via) end)) order by x.at desc) from (
      select p, q.at, q.via from (
        select distinct on (id) id, at, via from (
          select o.id, o.at, null::uuid via from app.posts o where o.who = u or o.who in (select whom from app.follows where who = u)
          union all select r.post, r.at, r.who from app.reposts r where r.who in (select whom from app.follows where who = u) and r.who <> u) a order by id, (via is not null), at desc) q join app.posts p on p.id = q.id
      where q.at < coalesce(p_before, 'infinity') and p.state = 'live' and app.can_see(p, u) order by q.at desc limit n) x), '[]');
  end if;
  return coalesce((select jsonb_agg(app.post_json(x.p, u) order by x.score desc) from (
    select p, (3 + p.likes * 3 + p.comments * 4 + p.reposts * 6 + p.saves * 4 + p.shares * 3 + p.views * 0.05) / power(extract(epoch from now() - p.at) / 3600 + 4, 1.2)
        * case when u is not null and exists (select 1 from app.follows where who = u and whom = p.who) then 1.4 else 1 end * case when p.who = u then 0.5 else 1 end
        * case when u is not null and exists (select 1 from app.views where post = p.id and viewer = u::text) then 0.25 else 1 end * (0.8 + random() * 0.4) score
    from app.posts p where p.id in (select id from app.posts where state = 'live' and see = 'all' and not (id = any(coalesce(p_seen, '{}'))) order by at desc limit 600)
      and (u is null or not app.apart(p.who, u)) order by score desc limit n) x), '[]');
end $$;
create function public.find_posts(p_q text, p_before timestamptz default null, p_n int default 24) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare u uuid := auth.uid(); q text := lower(btrim(coalesce(p_q, ''))); esc text;
begin
  esc := replace(replace(replace(regexp_replace(q, '^#', ''), '\', '\\'), '%', '\%'), '_', '\_');
  return coalesce((select jsonb_agg(app.post_json(x.p, u) || jsonb_build_object('_at', x.at) order by x.at desc) from (select p, p.at from app.posts p where p.state = 'live' and p.see = 'all' and p.at < coalesce(p_before, 'infinity')
    and (esc = '' or regexp_replace(q, '^#', '') = any(p.tags) or (q !~ '^#' and lower(p.caption) like '%' || esc || '%')) and (u is null or not app.apart(p.who, u)) order by p.at desc limit least(p_n, 48)) x), '[]');
end $$;
create function public.trending() returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('tag', tag, 'n', n) order by score desc), '[]') from (select tag, count(*) n, sum(1 + p.likes * 0.5 + p.views * 0.02) score from app.posts p, unnest(p.tags) tag where p.state = 'live' and p.see = 'all' and p.at > now() - interval '30 days' group by tag order by score desc limit 12) t $$;
create function app.post_for(p_id bigint, u uuid) returns app.posts language plpgsql stable security definer set search_path = '' as $$
declare r app.posts; begin select * into r from app.posts where id = p_id; if not found or not app.can_see(r, u) then perform app.fail('That video isn’t here any more.', 'PT404'); end if; return r; end $$;
create function public.like_post(p_id bigint, p_yes boolean) returns int language plpgsql security definer set search_path = '' as $$
declare u uuid := app.me(); r app.posts := app.post_for(p_id, u);
begin
  if p_yes then perform app.slow(u::text, 'like', 400, interval '1 hour'); insert into app.likes (post, who) values (p_id, u) on conflict do nothing; else delete from app.likes where post = p_id and who = u; end if;
  return (select likes from app.posts where id = p_id);
end $$;
create function public.save_post(p_id bigint, p_yes boolean) returns int language plpgsql security definer set search_path = '' as $$
declare u uuid := app.me(); r app.posts := app.post_for(p_id, u);
begin
  if p_yes then insert into app.saves (post, who) values (p_id, u) on conflict do nothing; else delete from app.saves where post = p_id and who = u; end if;
  return (select saves from app.posts where id = p_id);
end $$;
create function public.repost(p_id bigint, p_yes boolean) returns int language plpgsql security definer set search_path = '' as $$
declare u uuid := app.me(); r app.posts := app.post_for(p_id, u);
begin
  if p_yes then
    perform app.slow(u::text, 'repost', 60, interval '1 hour');
    if r.see <> 'all' then perform app.fail('Only public videos can be reposted.'); end if;
    insert into app.reposts (post, who) values (p_id, u) on conflict do nothing;
  else delete from app.reposts where post = p_id and who = u; end if;
  return (select reposts from app.posts where id = p_id);
end $$;
create function public.viewed(p_id bigint, p_viewer text default null) returns void language plpgsql security definer set search_path = '' as $$
declare u uuid := auth.uid(); v text := coalesce(u::text, 'x' || left(regexp_replace(coalesce(p_viewer, ''), '[^A-Za-z0-9]', '', 'g'), 40)); r app.posts; fresh boolean;
begin
  if char_length(v) < 9 then return; end if;
  if u is null and app.caller() <> '' then perform app.slow(app.caller(), 'view', 300, interval '1 hour'); end if;
  select * into r from app.posts where id = p_id;
  if not found or not app.can_see(r, u) or r.who = u then return; end if;
  insert into app.views as x (post, viewer) values (p_id, v) on conflict (post, viewer) do update set n = x.n + 1, at = now() where x.at < now() - interval '10 minutes' and x.n < 50;
  if not found then return; end if;
  update app.posts set views = views + 1 where id = p_id;
  if u is null then return; end if; -- only people with an account count toward someone's level
  update app.stats set views = views + 1 where who = r.who;
  if r.views % 25 = 24 then perform app.rank(r.who); end if;
end $$;
create function public.shared(p_id bigint) returns void language plpgsql security definer set search_path = '' as $$ declare u uuid := app.me(); begin perform app.slow(u::text, 'share', 60, interval '1 hour'); update app.posts set shares = shares + 1 where id = p_id; end $$;
create function public.collab_answer(p_id bigint, p_yes boolean) returns void language plpgsql security definer set search_path = '' as $$
declare u uuid := app.me(); a uuid;
begin
  select who into a from app.posts where id = p_id;
  if p_yes then update app.collabs set yes = true, at = now() where post = p_id and who = u and not yes; if found then perform app.tell(a, 'joined', u, p_id); end if;
  else delete from app.collabs where post = p_id and who = u; end if;
  update app.notices set seen = true where who = u and kind = 'collab' and post = p_id;
end $$;
-- the author can add or take off collaborators later
create function public.collab_set(p_id bigint, p_handle text, p_yes boolean) returns jsonb language plpgsql security definer set search_path = '' as $$
declare u uuid := app.me(); r app.posts; x uuid;
begin
  select * into r from app.posts where id = p_id and who = u; if not found then perform app.fail('That video isn’t yours.', 'PT403'); end if;
  select id into x from app.profiles where handle = app.clean_handle(p_handle);
  if x is null or x = u or app.apart(u, x) then perform app.fail('That account can’t be added.'); end if;
  if p_yes then
    if (select count(*) from app.collabs where post = p_id) >= 10 then perform app.fail('A video can have up to 10 collaborators.'); end if;
    insert into app.collabs (post, who) values (p_id, x) on conflict do nothing; if found then perform app.tell(x, 'collab', u, p_id); end if;
  else delete from app.collabs where post = p_id and who = x; end if;
  return app.post_json(r, u);
end $$;

-- ---------- comments ----------
create function app.comment_json(c app.comments, u uuid, a uuid) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_strip_nulls(jsonb_build_object('id', c.id, 'by', app.card(c.who), 'body', c.body, 'at', c.at, 'likes', c.likes, 'replies', c.replies, 'parent', c.parent, 'mine', case when c.who = u then true end, 'author', case when c.who = a then true end, 'liked', case when exists (select 1 from app.comment_likes where comment = c.id and who = u) then true end)) $$;
create function public.comments(p_id bigint, p_parent bigint default null, p_skip int default 0) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare u uuid := auth.uid(); r app.posts := app.post_for(p_id, u);
begin
  if p_parent is not null then return coalesce((select jsonb_agg(app.comment_json(x.c, u, r.who) order by (x.c).id) from (select c from app.comments c where c.post = p_id and c.parent = p_parent and (u is null or not app.apart(u, c.who)) order by c.id offset greatest(p_skip, 0) limit 50) x), '[]'); end if;
  return coalesce((select jsonb_agg(app.comment_json(x.c, u, r.who) order by x.s desc, (x.c).id desc) from (select c, c.likes * 2 + c.replies s from app.comments c where c.post = p_id and c.parent is null and (u is null or not app.apart(u, c.who)) order by s desc, c.id desc offset greatest(p_skip, 0) limit 30) x), '[]');
end $$;
create function public.comment_add(p_id bigint, p_body text, p_parent bigint default null) returns jsonb language plpgsql security definer set search_path = '' as $$
declare u uuid := app.me(); r app.posts := app.post_for(p_id, u); b text := btrim(regexp_replace(coalesce(p_body, ''), '\n{3,}', E'\n\n', 'g')); c app.comments; q app.comments;
begin
  perform app.slow(u::text, 'comment', 20, interval '5 minutes');
  if not r.talk and r.who <> u then perform app.fail('Comments are off for this video.'); end if;
  if char_length(b) = 0 then perform app.fail('Write something first.'); end if;
  if char_length(b) > 500 then perform app.fail('Comments can have up to 500 characters.'); end if;
  if p_parent is not null then
    select * into q from app.comments where id = p_parent and post = p_id; if not found then perform app.fail('That comment isn’t here any more.', 'PT404'); end if;
    if app.apart(u, q.who) then perform app.fail('You can’t reply to this account.'); end if;
  end if;
  insert into app.comments (post, who, parent, body) values (p_id, u, coalesce(q.parent, q.id), b) returning * into c;
  if q.id is not null then perform app.tell(q.who, 'reply', u, p_id, c.id); end if;
  if q.id is null or q.who <> r.who then perform app.tell(r.who, 'comment', u, p_id, c.id); end if;
  perform app.mentions(b, u, p_id, c.id);
  return app.comment_json(c, u, r.who);
end $$;
create function public.comment_remove(p_id bigint) returns void language plpgsql security definer set search_path = '' as $$
declare u uuid := app.me();
begin
  delete from app.comments c using app.posts p where c.id = p_id and p.id = c.post and (c.who = u or p.who = u or app.is_mod(u));
  if not found then perform app.fail('That comment can’t be removed.', 'PT403'); end if;
end $$;
create function public.comment_like(p_id bigint, p_yes boolean) returns int language plpgsql security definer set search_path = '' as $$
declare u uuid := app.me();
begin
  if p_yes then perform app.slow(u::text, 'clike', 400, interval '1 hour'); insert into app.comment_likes (comment, who) values (p_id, u) on conflict do nothing; else delete from app.comment_likes where comment = p_id and who = u; end if;
  return (select likes from app.comments where id = p_id);
end $$;

-- ---------- activity ----------
create function public.notices(p_before bigint default null) returns jsonb language plpgsql security definer set search_path = '' as $$
declare u uuid := app.me(); r jsonb;
begin
  select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object('id', n.id, 'kind', n.kind, 'at', n.at, 'fresh', case when not n.seen then true end, 'by', case when n.actor is not null then app.card(n.actor) end, 'n', n.n,
      'post', case when p.id is not null then jsonb_build_object('id', p.id, 'code', p.code, 'cover', p.cover) end, 'body', left(c.body, 120), 'award', case when a.key is not null then jsonb_build_object('key', a.key, 'kind', a.kind, 'name', a.name) end,
      'follows', case when n.kind = 'follow' and exists (select 1 from app.follows where who = u and whom = n.actor) then true end, 'open', case when n.kind = 'collab' and exists (select 1 from app.collabs k where k.post = n.post and k.who = u and not k.yes) then true end)) order by n.id desc), '[]') into r
    from (select * from app.notices where who = u and id < coalesce(p_before, 9223372036854775807) order by id desc limit 40) n left join app.posts p on p.id = n.post left join app.comments c on c.id = n.comment left join app.awards a on a.key = n.award;
  if p_before is null then update app.notices set seen = true where who = u and not seen; end if;
  return r;
end $$;

-- ---------- messages ----------
create function public.chat_open(p_who uuid) returns jsonb language plpgsql security definer set search_path = '' as $$
declare u uuid := app.me(); k text; c bigint;
begin
  if u = p_who then perform app.fail('That’s you.'); end if;
  if app.apart(u, p_who) or not exists (select 1 from app.profiles where id = p_who) then perform app.fail('You can’t message this account.'); end if;
  k := least(u::text, p_who::text) || ':' || greatest(u::text, p_who::text);
  select id into c from app.chats where pair = k;
  if c is null then
    perform app.slow(u::text, 'chat', 30, interval '1 hour');
    insert into app.chats (pair) values (k) on conflict (pair) do update set pair = excluded.pair returning id into c;
    insert into app.members (chat, who) values (c, u), (c, p_who) on conflict do nothing;
  end if;
  return public.chat_get(c);
end $$;
create function app.message_json(m app.messages, u uuid) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_strip_nulls(jsonb_build_object('id', m.id, 'mine', case when m.who = u then true end, 'body', case when m.gone then null else nullif(m.body, '') end, 'gone', case when m.gone then true end, 'at', m.at,
    'post', case when not m.gone and m.post is not null then (select case when app.can_see(p, u) then jsonb_build_object('id', p.id, 'code', p.code, 'cover', p.cover, 'cap', left(p.caption, 60), 'h', (select handle from app.profiles where id = p.who)) else jsonb_build_object('gone', true) end from app.posts p where p.id = m.post) end)) $$;
create function public.chat_get(p_chat bigint) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare u uuid := app.me(); r jsonb;
begin
  select jsonb_strip_nulls(jsonb_build_object('id', m.chat, 'with', app.card(o.who), 'ask', case when m.ask then true end, 'waiting', case when o.ask then true end, 'muted', case when m.muted then true end, 'read', o.read, 'blocked', case when app.apart(u, o.who) then true end)) into r
    from app.members m join app.members o on o.chat = m.chat and o.who <> u where m.chat = p_chat and m.who = u;
  if r is null then perform app.fail('That chat isn’t here.', 'PT404'); end if;
  return r;
end $$;
create function public.chats(p_ask boolean default false) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare u uuid := app.me();
begin
  return coalesce((select jsonb_agg(jsonb_strip_nulls(jsonb_build_object('id', x.id, 'with', app.card(x.other), 'at', x.at, 'ask', case when x.ask then true end, 'muted', case when x.muted then true end, 'last', app.message_json(l, u), 'n', nullif((select count(*) from app.messages z where z.chat = x.id and z.id > greatest(x.read, x.cleared) and z.who <> u), 0))) order by x.at desc)
    from (select c.id, c.at, c.last, m.read, m.cleared, m.ask, m.muted, o.who other from app.members m join app.chats c on c.id = m.chat join app.members o on o.chat = c.id and o.who <> u where m.who = u and m.ask = p_ask and c.last > m.cleared and not app.apart(u, o.who) order by c.at desc limit 100) x join app.messages l on l.id = x.last), '[]');
end $$;
create function public.messages(p_chat bigint, p_before bigint default null, p_after bigint default null) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare u uuid := app.me(); m app.members;
begin
  select * into m from app.members where chat = p_chat and who = u; if not found then perform app.fail('That chat isn’t here.', 'PT404'); end if;
  return coalesce((select jsonb_agg(app.message_json(x.q, u) order by (x.q).id) from (select q from app.messages q where q.chat = p_chat and q.id > greatest(m.cleared, coalesce(p_after, 0)) and q.id < coalesce(p_before, 9223372036854775807) order by q.id desc limit 40) x), '[]');
end $$;
create function public.say(p_chat bigint, p_body text, p_post bigint default null) returns jsonb language plpgsql security definer set search_path = '' as $$
declare u uuid := app.me(); m app.members; o app.members; b text := btrim(coalesce(p_body, '')); q app.messages; answered boolean; knows boolean; pref text;
begin
  perform app.slow(u::text, 'say', 40, interval '1 minute');
  select * into m from app.members where chat = p_chat and who = u; if not found then perform app.fail('That chat isn’t here.', 'PT404'); end if;
  select * into o from app.members where chat = p_chat and who <> u;
  if o.who is null or app.apart(u, o.who) then perform app.fail('You can’t message this account.'); end if;
  if b = '' and p_post is null then perform app.fail('Write something first.'); end if;
  if char_length(b) > 2000 then perform app.fail('Messages can have up to 2,000 characters.'); end if;
  if p_post is not null then perform app.post_for(p_post, u); end if;
  answered := exists (select 1 from app.messages where chat = p_chat and who = o.who);
  if not answered then
    -- a first message to someone who doesn't follow you waits until they accept it
    select dm into pref from app.profiles where id = o.who;
    knows := exists (select 1 from app.follows where who = o.who and whom = u);
    if pref = 'none' or (pref = 'follow' and not knows) then perform app.fail(case when pref = 'none' then 'This person isn’t taking messages.' else 'This person only takes messages from people they follow.' end, 'PT403'); end if;
    if not knows and o.ask and (select count(*) from app.messages where chat = p_chat and who = u) >= 3 then perform app.fail('Wait for a reply before you send more.', 'PT429'); end if;
    if not knows and not exists (select 1 from app.messages where chat = p_chat) then update app.members set ask = true where chat = p_chat and who = o.who; end if;
  end if;
  if m.ask then update app.members set ask = false where chat = p_chat and who = u; end if;
  insert into app.messages (chat, who, body, post) values (p_chat, u, b, p_post) returning * into q;
  update app.chats set last = q.id, at = q.at where id = p_chat;
  update app.members set read = q.id where chat = p_chat and who = u;
  perform app.ping(o.who, 'dm', jsonb_build_object('chat', p_chat));
  return app.message_json(q, u);
end $$;
create function public.chat_read(p_chat bigint, p_id bigint) returns void language plpgsql security definer set search_path = '' as $$
declare u uuid := app.me(); o uuid;
begin
  update app.members set read = p_id where chat = p_chat and who = u and read < p_id and not ask;
  if found then select who into o from app.members where chat = p_chat and who <> u; perform app.ping(o, 'read', jsonb_build_object('chat', p_chat, 'id', p_id)); end if;
end $$;
create function public.chat_answer(p_chat bigint, p_yes boolean) returns void language plpgsql security definer set search_path = '' as $$
declare u uuid := app.me(); begin update app.members set ask = false, cleared = case when p_yes then cleared else (select last from app.chats where id = p_chat) end where chat = p_chat and who = u; end $$;
create function public.chat_set(p_chat bigint, p_what text, p_yes boolean) returns void language plpgsql security definer set search_path = '' as $$
declare u uuid := app.me();
begin
  if p_what = 'mute' then update app.members set muted = p_yes where chat = p_chat and who = u;
  elsif p_what = 'clear' then update app.members set cleared = (select last from app.chats where id = p_chat), read = (select last from app.chats where id = p_chat) where chat = p_chat and who = u; end if;
end $$;
create function public.message_remove(p_id bigint) returns void language plpgsql security definer set search_path = '' as $$
declare u uuid := app.me(); c bigint; o uuid;
begin
  update app.messages set gone = true, body = '', post = null where id = p_id and who = u returning chat into c;
  if c is not null then select who into o from app.members where chat = c and who <> u; perform app.ping(o, 'dm', jsonb_build_object('chat', c, 'gone', p_id)); end if;
end $$;

-- ---------- keeping it decent ----------
create function public.report(p_kind text, p_target text, p_why text, p_note text default '') returns void language plpgsql security definer set search_path = '' as $$
declare u uuid := app.me();
begin
  perform app.slow(u::text, 'report', 20, interval '1 hour');
  if p_kind not in ('post', 'comment', 'user', 'message') then perform app.fail('That can’t be reported.'); end if;
  insert into app.reports (who, kind, target, why, note) values (u, p_kind, left(p_target, 60), left(p_why, 40), left(coalesce(p_note, ''), 400)) on conflict (who, kind, target) do update set why = excluded.why, note = excluded.note, at = now(), done = null;
  -- five different people: hidden until someone has looked
  if p_kind = 'post' and (select count(*) from app.reports where kind = 'post' and target = p_target and done is null) >= 5 then update app.posts set state = 'held' where id = p_target::bigint and state = 'live'; end if;
end $$;
create function public.mod_queue() returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare u uuid := app.me();
begin
  if not app.is_mod(u) then perform app.fail('Only moderators can see this.', 'PT403'); end if;
  return coalesce((select jsonb_agg(jsonb_strip_nulls(jsonb_build_object('kind', r.kind, 'target', r.target, 'n', r.n, 'whys', r.whys, 'notes', r.notes, 'at', r.at,
      'post', case when r.kind = 'post' then (select app.post_json(p, u) from app.posts p where p.id::text = r.target) end, 'comment', case when r.kind = 'comment' then (select jsonb_build_object('body', c.body, 'by', app.card(c.who)) from app.comments c where c.id::text = r.target) end,
      'user', case when r.kind = 'user' then (select app.card(p.id) || jsonb_build_object('bio', p.bio) from app.profiles p where p.id::text = r.target) end, 'message', case when r.kind = 'message' then (select jsonb_build_object('body', m.body, 'by', app.card(m.who)) from app.messages m where m.id::text = r.target) end)) order by r.n desc, r.at)
    from (select kind, target, count(*) n, array_agg(distinct why) whys, array_agg(note) filter (where note <> '') notes, min(at) at from app.reports where done is null group by kind, target order by count(*) desc, min(at) limit 60) r), '[]');
end $$;
create function public.mod_act(p_kind text, p_target text, p_what text) returns void language plpgsql security definer set search_path = '' as $$
declare u uuid := app.me(); a uuid;
begin
  if not app.is_mod(u) then perform app.fail('Only moderators can do this.', 'PT403'); end if;
  a := case p_kind when 'post' then (select who from app.posts where id::text = p_target) when 'comment' then (select who from app.comments where id::text = p_target) when 'message' then (select who from app.messages where id::text = p_target) else (select id from app.profiles where id::text = p_target) end;
  if app.is_owner(a) and u <> a and p_what <> 'ok' then perform app.fail('That’s the owner’s.', 'PT403'); end if;
  if app.is_owner(a) and p_what in ('pause', 'ban') then perform app.fail('The owner’s account can’t be paused.', 'PT403'); end if;
  if p_what in ('pause', 'ban') then
    update app.profiles set banned_until = now() + case when p_what = 'pause' then interval '7 days' else interval '100 years' end where id = a;
    if p_what = 'ban' then update app.posts set state = 'gone' where who = a; end if;
  end if;
  if p_what in ('remove', 'pause', 'ban') then
    if p_kind = 'post' then delete from app.posts where id::text = p_target; elsif p_kind = 'comment' then delete from app.comments where id::text = p_target; elsif p_kind = 'message' then update app.messages set gone = true, body = '', post = null where id::text = p_target; end if;
  elsif p_what = 'ok' and p_kind = 'post' then update app.posts set state = 'live' where id::text = p_target and state = 'held'; end if;
  update app.reports set done = now(), act = p_what, by = u where kind = p_kind and target = p_target and done is null;
end $$;
create function public.owner_stats() returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare u uuid := app.me();
begin
  if not app.is_owner(u) then return null; end if;
  return jsonb_build_object('people', (select count(*) from app.profiles), 'today', (select count(*) from app.profiles where created > now() - interval '1 day'), 'month', (select count(*) from app.profiles where seen > now() - interval '30 days'),
    'posts', (select count(*) from app.posts), 'used_mb', round(app.used() / 1000000.0), 'room_mb', app.setting('room_mb')::int, 'reports', (select count(distinct (kind, target)) from app.reports where done is null));
end $$;

-- ---------- who may call what ----------
do $$ declare f record; begin
  for f in select p.oid::regprocedure sig, n.nspname, p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'app' or (n.nspname = 'public' and p.proname in ('account_prepare', 'account_finish', 'account_recover', 'account_leaving', 'trash_list', 'trash_done', 'claim_check', 'claim_owner', 'sign_in_name', 'handle_free', 'me', 'unread', 'celebrated', 'save_profile', 'my_awards', 'wear', 'recovery_code', 'made_edit', 'profile', 'profile_posts', 'collaborators', 'people', 'find_people', 'follow', 'block', 'blocked', 'post_start', 'post_drop', 'can_put', 'post_new', 'post_edit', 'post_remove', 'post_get', 'feed', 'find_posts', 'trending', 'like_post', 'save_post', 'repost', 'viewed', 'shared', 'collab_answer', 'collab_set', 'comments', 'comment_add', 'comment_remove', 'comment_like', 'notices', 'chat_open', 'chat_get', 'chats', 'messages', 'say', 'chat_read', 'chat_answer', 'chat_set', 'message_remove', 'report', 'mod_queue', 'mod_act', 'owner_stats'))
  loop
    execute format('revoke all on function %s from public, anon, authenticated', f.sig);
    if f.nspname = 'app' then continue; end if;
    execute format('grant execute on function %s to service_role', f.sig);
    if f.proname in ('account_prepare', 'account_finish', 'account_recover', 'account_leaving', 'trash_list', 'trash_done') then continue; end if;
    execute format('grant execute on function %s to authenticated', f.sig);
    /* what someone can see before they have an account */
    if f.proname in ('sign_in_name', 'handle_free', 'claim_check', 'profile', 'profile_posts', 'collaborators', 'people', 'find_people', 'post_get', 'feed', 'find_posts', 'trending', 'viewed', 'comments') then execute format('grant execute on function %s to anon', f.sig); end if;
  end loop;
end $$;

-- ---------- files ----------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values ('videos', 'videos', true, 50000000, array['video/mp4']), ('pictures', 'pictures', true, 3000000, array['image/jpeg']);
create policy "cutroom: put your own files" on storage.objects for insert to authenticated with check (bucket_id in ('videos', 'pictures') and public.can_put(bucket_id, name));

-- ---------- live updates: each person hears only their own channel ----------
create policy "cutroom: your own channel" on realtime.messages for select to authenticated using (extension = 'broadcast' and (select realtime.topic()) = 'user:' || (select auth.uid())::text);
