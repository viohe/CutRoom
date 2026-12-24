-- CutRoom accounts and community.
-- Everything lives in "app", which the web API does not expose. The app reaches it only through the
-- functions in "public" further down, and each of those checks who is asking.
-- Emails are never stored: sign-in uses a one-way scramble of the address (see app.address).

create schema if not exists app;
revoke all on schema app from public;

create table app.settings (key text primary key, value text not null);
insert into app.settings values
  ('pepper', encode(extensions.gen_random_bytes(32), 'hex')),
  ('posting', 'open'),       -- 'open': everyone may post. 'paid': only plan <> 'free' (for later)
  ('bad_names', ''),         -- a pattern for usernames nobody may take; filled in on the live database only
  ('posts_per_day', '30'),
  ('max_mb', '48'),          -- one video
  ('room_mb', '900');        -- all videos together (the free Supabase plan holds 1 GB)
create function app.setting(k text) returns text language sql stable set search_path = '' as $$ select value from app.settings where key = k $$;

-- ---------- people ----------
create table app.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  handle text not null unique check (handle ~ '^[a-z0-9_][a-z0-9_.]{1,18}[a-z0-9_]$'),
  name text not null default '' check (char_length(name) <= 40),
  bio text not null default '' check (char_length(bio) <= 240),
  link text not null default '' check (char_length(link) <= 160),
  avatar text not null default '', banner text not null default '',
  title text not null default '', badges text[] not null default '{}' check (cardinality(badges) <= 5),
  role text not null default 'user' check (role in ('user', 'mod', 'owner')),
  plan text not null default 'free',
  dm text not null default 'all' check (dm in ('all', 'follow', 'none')),
  banned_until timestamptz, renamed timestamptz,
  created timestamptz not null default now(), seen timestamptz not null default now()
);
create index profiles_handle on app.profiles (handle text_pattern_ops);
create unique index profiles_one_owner on app.profiles (role) where role = 'owner';

-- ---------- the owner of CutRoom: one account, decided once ----------
-- One row, ever. "mail" is the scramble of the owner's email and "claim" the hash of a private link that works once;
-- both are filled in on the live database only. Once "id" is set nothing the app can call is able to change it.
create table app.owner (
  one boolean primary key default true check (one),
  id uuid unique references app.profiles(id) on delete restrict,
  mail text, claim text, claimed timestamptz
);
insert into app.owner default values;
create table app.stats (
  who uuid primary key references app.profiles(id) on delete cascade,
  edits int not null default 0, posts int not null default 0, followers int not null default 0, following int not null default 0,
  likes int not null default 0, talkers int not null default 0, reposts int not null default 0, views int not null default 0,
  collabs int not null default 0, days int not null default 0, streak int not null default 0, best_streak int not null default 0, last_day date,
  early int not null default 0, xp int not null default 0, level int not null default 1
);
create table app.recovery (who uuid primary key references app.profiles(id) on delete cascade, code text not null, at timestamptz not null default now());

-- ---------- what they make and do ----------
create table app.tickets (code text primary key, who uuid not null references app.profiles(id) on delete cascade, bytes bigint not null, at timestamptz not null default now());
create table app.posts (
  id bigint generated always as identity primary key,
  code text not null unique,
  who uuid not null references app.profiles(id) on delete cascade,
  caption text not null default '' check (char_length(caption) <= 600),
  video text not null, cover text not null,
  w int not null, h int not null, secs real not null, bytes bigint not null default 0,
  tags text[] not null default '{}',
  see text not null default 'all' check (see in ('all', 'followers', 'me')),
  talk boolean not null default true,
  state text not null default 'live' check (state in ('live', 'held', 'gone')),
  likes int not null default 0, comments int not null default 0, reposts int not null default 0, saves int not null default 0, views int not null default 0, shares int not null default 0,
  at timestamptz not null default now()
);
create index posts_who on app.posts (who, at desc);
create index posts_new on app.posts (at desc) where state = 'live' and see = 'all';
create index posts_tags on app.posts using gin (tags);
create table app.follows (who uuid not null references app.profiles(id) on delete cascade, whom uuid not null references app.profiles(id) on delete cascade, at timestamptz not null default now(), primary key (who, whom), check (who <> whom));
create index follows_whom on app.follows (whom, at desc);
create table app.blocks (who uuid not null references app.profiles(id) on delete cascade, whom uuid not null references app.profiles(id) on delete cascade, at timestamptz not null default now(), primary key (who, whom), check (who <> whom));
create index blocks_whom on app.blocks (whom);
create table app.likes (post bigint not null references app.posts(id) on delete cascade, who uuid not null references app.profiles(id) on delete cascade, at timestamptz not null default now(), primary key (post, who));
create index likes_who on app.likes (who, at desc);
create table app.saves (post bigint not null references app.posts(id) on delete cascade, who uuid not null references app.profiles(id) on delete cascade, at timestamptz not null default now(), primary key (post, who));
create index saves_who on app.saves (who, at desc);
create table app.reposts (post bigint not null references app.posts(id) on delete cascade, who uuid not null references app.profiles(id) on delete cascade, at timestamptz not null default now(), primary key (post, who));
create index reposts_who on app.reposts (who, at desc);
create table app.views (post bigint not null references app.posts(id) on delete cascade, viewer text not null, n int not null default 1, at timestamptz not null default now(), primary key (post, viewer));
create table app.collabs (post bigint not null references app.posts(id) on delete cascade, who uuid not null references app.profiles(id) on delete cascade, yes boolean not null default false, at timestamptz not null default now(), primary key (post, who));
create index collabs_who on app.collabs (who);
create table app.comments (
  id bigint generated always as identity primary key,
  post bigint not null references app.posts(id) on delete cascade, who uuid not null references app.profiles(id) on delete cascade,
  parent bigint references app.comments(id) on delete cascade, body text not null check (char_length(body) between 1 and 500),
  likes int not null default 0, replies int not null default 0, at timestamptz not null default now()
);
create index comments_post on app.comments (post, id);
create index comments_parent on app.comments (parent, id);
create index comments_who on app.comments (who);
create table app.comment_likes (comment bigint not null references app.comments(id) on delete cascade, who uuid not null references app.profiles(id) on delete cascade, primary key (comment, who));
create index comment_likes_who on app.comment_likes (who);
create table app.edits (who uuid not null references app.profiles(id) on delete cascade, key text not null, secs real, at timestamptz not null default now(), primary key (who, key));

-- ---------- telling people things ----------
create table app.notices (
  id bigint generated always as identity primary key,
  who uuid not null references app.profiles(id) on delete cascade, kind text not null, actor uuid references app.profiles(id) on delete cascade,
  post bigint references app.posts(id) on delete cascade, comment bigint references app.comments(id) on delete cascade, award text, n int,
  at timestamptz not null default now(), seen boolean not null default false, shown boolean not null default false
);
create index notices_who on app.notices (who, id desc);
create index notices_actor on app.notices (actor);
create index notices_post on app.notices (post);
create index notices_comment on app.notices (comment);
create table app.chats (id bigint generated always as identity primary key, pair text not null unique, last bigint not null default 0, at timestamptz not null default now());
create table app.members (chat bigint not null references app.chats(id) on delete cascade, who uuid not null references app.profiles(id) on delete cascade, read bigint not null default 0, cleared bigint not null default 0, ask boolean not null default false, muted boolean not null default false, primary key (chat, who));
create index members_who on app.members (who);
create table app.messages (id bigint generated always as identity primary key, chat bigint not null references app.chats(id) on delete cascade, who uuid not null references app.profiles(id) on delete cascade, body text not null default '' check (char_length(body) <= 2000), post bigint references app.posts(id) on delete set null, gone boolean not null default false, at timestamptz not null default now());
create index messages_chat on app.messages (chat, id desc);
create index messages_who on app.messages (who);
create index messages_post on app.messages (post);
create table app.reports (id bigint generated always as identity primary key, who uuid references app.profiles(id) on delete set null, kind text not null check (kind in ('post', 'comment', 'user', 'message')), target text not null, why text not null, note text not null default '', at timestamptz not null default now(), done timestamptz, act text, by uuid references app.profiles(id) on delete set null, unique (who, kind, target));
create index reports_open on app.reports (at) where done is null;
create index reports_by on app.reports (by);
create table app.rate (who text not null, what text not null, slot timestamptz not null, n int not null default 1, primary key (who, what, slot));
-- files nobody points at any more; the "account" function empties this
create table app.trash (id bigint generated always as identity primary key, bucket text not null, path text not null, at timestamptz not null default now());

-- ---------- levels, titles, badges ----------
create table app.levels (level int primary key, xp int not null);
insert into app.levels select n, round(16 * power(n - 1, 1.9))::int from generate_series(1, 100) n;
create table app.awards (key text primary key, kind text not null check (kind in ('title', 'badge')), name text not null, how text not null, stat text not null, need int not null, sort int not null);
insert into app.awards values
  ('t_first', 'title', 'First cut', 'Finish your first video', 'edits', 1, 10),
  ('t_new', 'title', 'New editor', 'Finish 5 videos', 'edits', 5, 11),
  ('t_editor', 'title', 'Editor', 'Finish 25 videos', 'edits', 25, 12),
  ('t_skilled', 'title', 'Skilled editor', 'Finish 50 videos', 'edits', 50, 13),
  ('t_pro', 'title', 'Professional', 'Finish 100 videos', 'edits', 100, 14),
  ('t_master', 'title', 'Master editor', 'Finish 250 videos', 'edits', 250, 15),
  ('t_legend', 'title', 'Legend', 'Finish 500 videos', 'edits', 500, 16),
  ('t_team', 'title', 'Team player', 'Work with others on 3 videos', 'collabs', 3, 20),
  ('t_collab', 'title', 'Collaborator', 'Work with others on 10 videos', 'collabs', 10, 21),
  ('t_director', 'title', 'Director', 'Work with others on 25 videos', 'collabs', 25, 22),
  ('t_showrunner', 'title', 'Showrunner', 'Work with others on 100 videos', 'collabs', 100, 23),
  ('t_creator', 'title', 'Creator', 'Post 10 videos', 'posts', 10, 30),
  ('t_film', 'title', 'Filmmaker', 'Post 50 videos', 'posts', 50, 31),
  ('t_studio', 'title', 'One-person studio', 'Post 150 videos', 'posts', 150, 32),
  ('t_rising', 'title', 'Rising star', 'Reach 100 followers', 'followers', 100, 40),
  ('t_influencer', 'title', 'Influencer', 'Reach 1,000 followers', 'followers', 1000, 41),
  ('t_icon', 'title', 'Icon', 'Reach 10,000 followers', 'followers', 10000, 42),
  ('t_liked', 'title', 'Crowd pleaser', 'Get 500 likes', 'likes', 500, 50),
  ('t_fan', 'title', 'Fan favorite', 'Get 5,000 likes', 'likes', 5000, 51),
  ('t_talk', 'title', 'Conversation starter', 'Get people talking 100 times', 'talkers', 100, 60),
  ('t_trend', 'title', 'Trendsetter', 'Get 100 reposts', 'reposts', 100, 61),
  ('t_viral', 'title', 'Gone viral', 'Get 10,000 views', 'views', 10000, 62),
  ('t_week', 'title', 'Dedicated', 'Open CutRoom 7 days in a row', 'best_streak', 7, 70),
  ('t_month', 'title', 'Unstoppable', 'Open CutRoom 30 days in a row', 'best_streak', 30, 71),
  ('t_l10', 'title', 'Apprentice', 'Reach level 10', 'level', 10, 80),
  ('t_l25', 'title', 'Expert', 'Reach level 25', 'level', 25, 81),
  ('t_l50', 'title', 'Elite', 'Reach level 50', 'level', 50, 82),
  ('t_l75', 'title', 'Virtuoso', 'Reach level 75', 'level', 75, 83),
  ('t_l100', 'title', 'Grandmaster', 'Reach level 100', 'level', 100, 84),
  ('t_early', 'title', 'Day one', 'Be one of the first 500 people here', 'early', 1, 90),
  ('t_owner', 'title', 'Owner', 'Own CutRoom', 'owner', 1, 0), ('b_owner', 'badge', 'Crown', 'Own CutRoom', 'owner', 1, 0); -- nobody else is even told about these
insert into app.awards
  select f.key || t.n, 'badge', f.name || ' ' || (array['I', 'II', 'III', 'IV'])[t.n], replace(case when (f.needs)[t.n] = 1 then regexp_replace(f.how, '(videos|people)$', case when f.how like '%people' then 'person' else 'video' end) else f.how end, '#', to_char((f.needs)[t.n], 'FM999,999,999')), f.stat, (f.needs)[t.n], 200 + f.sort * 10 + t.n
  from (values
    ('b_edit', 'Scissors', 'Finish # videos', 'edits', array[1, 25, 100, 500], 0),
    ('b_post', 'Camera', 'Post # videos', 'posts', array[1, 10, 50, 200], 1),
    ('b_like', 'Heart', 'Get # likes', 'likes', array[10, 100, 1000, 10000], 2),
    ('b_fans', 'Crowd', 'Reach # followers', 'followers', array[10, 100, 1000, 10000], 3),
    ('b_talk', 'Chatter', 'Get comments from # people', 'talkers', array[10, 100, 1000, 5000], 4),
    ('b_rep', 'Echo', 'Get # reposts', 'reposts', array[10, 100, 1000, 5000], 5),
    ('b_team', 'Team-up', 'Work with others on # videos', 'collabs', array[1, 10, 50, 200], 6),
    ('b_view', 'Eye', 'Get # views', 'views', array[100, 1000, 10000, 100000], 7),
    ('b_fire', 'Flame', 'Open CutRoom # days in a row', 'best_streak', array[3, 7, 30, 100], 8),
    ('b_star', 'Star', 'Reach level #', 'level', array[10, 25, 50, 100], 9)
  ) f(key, name, how, stat, needs, sort), generate_series(1, 4) t(n);
insert into app.awards values ('b_early', 'badge', 'Rocket', 'Be one of the first 500 people here', 'early', 1, 199);
create table app.unlocked (who uuid not null references app.profiles(id) on delete cascade, key text not null references app.awards(key) on delete cascade, at timestamptz not null default now(), primary key (who, key));
create index unlocked_key on app.unlocked (key);
-- whatever goes wrong anywhere else, the database itself refuses a second owner, and the owner's title or badge on anyone else
create function app.guard_owner() returns trigger language plpgsql security definer set search_path = '' as $$
declare o uuid := (select id from app.owner);
begin
  if tg_table_name = 'owner' then
    if tg_op = 'DELETE' or (old.id is not null and new.id is distinct from old.id) then raise exception 'The owner of CutRoom is set for good.' using errcode = 'PT403'; end if;
  elsif tg_table_name = 'unlocked' then
    if new.key in ('t_owner', 'b_owner') and new.who is distinct from o then raise exception 'There is only one owner.' using errcode = 'PT403'; end if;
  else
    if (new.role = 'owner' or new.title = 't_owner' or 'b_owner' = any (new.badges)) and new.id is distinct from o then raise exception 'There is only one owner.' using errcode = 'PT403'; end if;
    if new.id = o and (new.role <> 'owner' or new.banned_until is not null) then raise exception 'The owner stays the owner.' using errcode = 'PT403'; end if;
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end $$;
create trigger owner_for_good before update or delete on app.owner for each row execute function app.guard_owner();
create trigger owner_only before insert or update on app.profiles for each row execute function app.guard_owner();
create trigger owner_only before insert or update on app.unlocked for each row execute function app.guard_owner();

-- nothing in "app" can be touched directly
do $$ declare t record; begin for t in select tablename from pg_tables where schemaname = 'app' loop execute format('alter table app.%I enable row level security', t.tablename); end loop; end $$;

-- ---------- small helpers ----------
create function app.fail(msg text, code text default 'PT400') returns void language plpgsql set search_path = '' as $$ begin raise exception using message = msg, errcode = code; end $$;
create function app.apart(a uuid, b uuid) returns boolean language sql stable security definer set search_path = '' as $$ select exists (select 1 from app.blocks where (who = a and whom = b) or (who = b and whom = a)) $$;
create function app.is_owner(u uuid) returns boolean language sql stable security definer set search_path = '' as $$ select exists (select 1 from app.owner where id = u) $$;
create function app.is_mod(u uuid) returns boolean language sql stable security definer set search_path = '' as $$ select exists (select 1 from app.profiles where id = u and role in ('mod', 'owner')) $$;
create function app.me() returns uuid language plpgsql stable security definer set search_path = '' as $$
declare u uuid := auth.uid(); b timestamptz;
begin
  if u is null then perform app.fail('Sign in first.', 'PT401'); end if;
  select banned_until into b from app.profiles where id = u;
  if not found then perform app.fail('Finish setting up your account first.', 'PT401'); end if;
  if b > now() then perform app.fail(case when b > now() + interval '1 year' then 'This account was removed for breaking the community rules.' else 'This account is paused until ' || to_char(b, 'FMMonth FMDD') || ' for breaking the community rules.' end, 'PT403'); end if;
  return u;
end $$;
create function app.slow(p_who text, p_what text, p_most int, p_every interval) returns void language plpgsql security definer set search_path = '' as $$
declare s timestamptz := to_timestamp(floor(extract(epoch from now()) / extract(epoch from p_every)) * extract(epoch from p_every)); k int;
begin
  insert into app.rate as r (who, what, slot, n) values (p_who, p_what, s, 1) on conflict (who, what, slot) do update set n = r.n + 1 returning r.n into k;
  if random() < 0.01 then delete from app.rate where slot < now() - interval '2 days'; end if;
  if k > p_most then perform app.fail('That’s a lot at once. Wait a little and try again.', 'PT429'); end if;
end $$;
-- who is calling, as a scramble of their internet address. Empty when it isn't known.
create function app.caller() returns text language plpgsql stable security definer set search_path = '' as $$
declare h jsonb := nullif(current_setting('request.headers', true), '')::jsonb; ip text := coalesce(h ->> 'cf-connecting-ip', split_part(coalesce(h ->> 'x-forwarded-for', ''), ',', 1), '');
begin return case when ip = '' then '' else encode(substr(extensions.hmac(ip, app.setting('pepper'), 'sha256'), 1, 12), 'hex') end; end $$;
create function app.code(n int) returns text language sql volatile set search_path = '' as $$
  select string_agg(substr('ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789', 1 + (get_byte(b, i) % 57), 1), '') from (select extensions.gen_random_bytes(n) b) x, generate_series(0, n - 1) i $$;
create function app.clean_handle(h text) returns text language sql immutable set search_path = '' as $$ select lower(regexp_replace(btrim(coalesce(h, '')), '^@+', '')) $$;
create function app.handle_problem(h text, u uuid default null) returns text language sql stable security definer set search_path = '' as $$
  select case
    when char_length(h) < 3 then 'Usernames need at least 3 characters.'
    when char_length(h) > 20 then 'Usernames can have up to 20 characters.'
    when h !~ '^[a-z0-9_.]+$' then 'Use only letters, numbers, dots and underscores.'
    when h !~ '^[a-z0-9_][a-z0-9_.]*[a-z0-9_]$' or h ~ '\.\.' then 'A dot can’t be first, last or doubled.'
    when not app.is_owner(u) and h ~ '(cutroom|^admin|^support$|^help$|^official|^moderator|^mod$|^staff$|^owner$|^system$|^null$|^undefined$|^everyone$|^about$|^security$)' then 'That username is reserved.'
    when h ~ coalesce(nullif(app.setting('bad_names'), ''), '^$') then 'Please pick a different username.'
    when exists (select 1 from app.profiles where handle = h) then 'That username is taken.'
    else '' end $$;
create function app.card(u uuid) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_strip_nulls(jsonb_build_object('id', p.id, 'h', p.handle, 'n', p.name, 'a', p.avatar, 'l', s.level, 't', nullif(p.title, ''), 'b', case when cardinality(p.badges) > 0 then to_jsonb(p.badges) end, 'r', nullif(p.role, 'user')))
  from app.profiles p join app.stats s on s.who = p.id where p.id = u $$;
create function app.ping(u uuid, what text, data jsonb) returns void language plpgsql security definer set search_path = '' as $$
begin perform realtime.send(data, what, 'user:' || u::text, true); exception when others then null; end $$;
create function app.tell(p_to uuid, p_kind text, p_from uuid default null, p_post bigint default null, p_comment bigint default null, p_award text default null, p_n int default null) returns void language plpgsql security definer set search_path = '' as $$
begin
  if p_to is null or p_to = p_from or (p_from is not null and app.apart(p_to, p_from)) then return; end if;
  if p_kind in ('like', 'repost', 'follow', 'clike') then delete from app.notices where who = p_to and kind = p_kind and actor = p_from and post is not distinct from p_post and comment is not distinct from p_comment; end if;
  insert into app.notices (who, kind, actor, post, comment, award, n) values (p_to, p_kind, p_from, p_post, p_comment, p_award, p_n);
  perform app.ping(p_to, 'notice', jsonb_build_object('kind', p_kind));
end $$;

-- works out points, level and anything newly unlocked. Points never go down, so nothing is gained by undoing and redoing.
create function app.rank(u uuid) returns void language plpgsql security definer set search_path = '' as $$
declare s app.stats; x int; l int; j jsonb; k text;
begin
  select * into s from app.stats where who = u for update;
  if not found then return; end if;
  x := greatest(s.xp, s.edits * 25 + s.posts * 60 + s.likes * 5 + s.talkers * 10 + s.reposts * 15 + s.followers * 12 + s.collabs * 40 + s.views / 10 + s.days * 10);
  select max(level) into l from app.levels where xp <= x;
  l := greatest(l, s.level);
  if x <> s.xp or l <> s.level then update app.stats set xp = x, level = l where who = u; end if;
  if l > s.level and not app.is_owner(u) then perform app.tell(u, 'level', null, null, null, null, l); end if; -- the owner's level is ∞ already
  s.xp := x; s.level := l; j := to_jsonb(s);
  for k in insert into app.unlocked (who, key) select u, a.key from app.awards a where (j ->> a.stat)::int >= a.need and not exists (select 1 from app.unlocked o where o.who = u and o.key = a.key) order by a.sort on conflict do nothing returning key
  loop perform app.tell(u, 'award', null, null, null, k); end loop;
end $$;
create function app.active(u uuid, d date) returns void language plpgsql security definer set search_path = '' as $$
begin
  update app.stats set days = days + 1, streak = case when last_day = d - 1 then streak + 1 else 1 end, best_streak = greatest(best_streak, case when last_day = d - 1 then streak + 1 else 1 end), last_day = d where who = u and (last_day is null or last_day < d);
  if found then perform app.rank(u); end if;
end $$;

-- ---------- counts that keep themselves right ----------
create function app.on_like() returns trigger language plpgsql security definer set search_path = '' as $$
declare a uuid;
begin
  if tg_op = 'INSERT' then
    update app.posts set likes = likes + 1 where id = new.post returning who into a;
    if a <> new.who then update app.stats set likes = likes + 1 where who = a; perform app.tell(a, 'like', new.who, new.post); perform app.rank(a); end if;
  else
    update app.posts set likes = greatest(0, likes - 1) where id = old.post returning who into a;
    if a is not null and a <> old.who then update app.stats set likes = greatest(0, likes - 1) where who = a; end if;
  end if;
  return null;
end $$;
create trigger likes_count after insert or delete on app.likes for each row execute function app.on_like();
create function app.on_repost() returns trigger language plpgsql security definer set search_path = '' as $$
declare a uuid;
begin
  if tg_op = 'INSERT' then
    update app.posts set reposts = reposts + 1 where id = new.post returning who into a;
    if a <> new.who then update app.stats set reposts = reposts + 1 where who = a; perform app.tell(a, 'repost', new.who, new.post); perform app.rank(a); end if;
  else
    update app.posts set reposts = greatest(0, reposts - 1) where id = old.post returning who into a;
    if a is not null and a <> old.who then update app.stats set reposts = greatest(0, reposts - 1) where who = a; end if;
  end if;
  return null;
end $$;
create trigger reposts_count after insert or delete on app.reposts for each row execute function app.on_repost();
create function app.on_save() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then update app.posts set saves = saves + 1 where id = new.post; else update app.posts set saves = greatest(0, saves - 1) where id = old.post; end if;
  return null;
end $$;
create trigger saves_count after insert or delete on app.saves for each row execute function app.on_save();
create function app.on_follow() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    update app.stats set following = following + 1 where who = new.who; update app.stats set followers = followers + 1 where who = new.whom;
    perform app.tell(new.whom, 'follow', new.who); perform app.rank(new.whom);
  else update app.stats set following = greatest(0, following - 1) where who = old.who; update app.stats set followers = greatest(0, followers - 1) where who = old.whom; end if;
  return null;
end $$;
create trigger follows_count after insert or delete on app.follows for each row execute function app.on_follow();
create function app.on_comment() returns trigger language plpgsql security definer set search_path = '' as $$
declare a uuid;
begin
  if tg_op = 'INSERT' then
    update app.posts set comments = comments + 1 where id = new.post returning who into a;
    if new.parent is not null then update app.comments set replies = replies + 1 where id = new.parent; end if;
    if a <> new.who and (select count(*) from app.comments where post = new.post and who = new.who) = 1 then update app.stats set talkers = talkers + 1 where who = a; perform app.rank(a); end if;
  else
    update app.posts set comments = greatest(0, comments - 1) where id = old.post returning who into a;
    if old.parent is not null then update app.comments set replies = greatest(0, replies - 1) where id = old.parent; end if;
    if a is not null and a <> old.who and not exists (select 1 from app.comments where post = old.post and who = old.who) then update app.stats set talkers = greatest(0, talkers - 1) where who = a; end if;
  end if;
  return null;
end $$;
create trigger comments_count after insert or delete on app.comments for each row execute function app.on_comment();
create function app.on_comment_like() returns trigger language plpgsql security definer set search_path = '' as $$
declare c app.comments;
begin
  if tg_op = 'INSERT' then update app.comments set likes = likes + 1 where id = new.comment returning * into c; perform app.tell(c.who, 'clike', new.who, c.post, c.id);
  else update app.comments set likes = greatest(0, likes - 1) where id = old.comment; end if;
  return null;
end $$;
create trigger comment_likes_count after insert or delete on app.comment_likes for each row execute function app.on_comment_like();
create function app.on_post() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then update app.stats set posts = posts + 1 where who = new.who; perform app.rank(new.who);
  else update app.stats set posts = greatest(0, posts - 1) where who = old.who; insert into app.trash (bucket, path) values ('videos', old.video), ('pictures', old.cover); end if;
  return null;
end $$;
create trigger posts_count after insert or delete on app.posts for each row execute function app.on_post();
-- a video made together counts once for its author and once for everyone who said yes
create function app.on_collab() returns trigger language plpgsql security definer set search_path = '' as $$
declare a uuid; was boolean := tg_op <> 'INSERT' and old.yes; is_ boolean := tg_op <> 'DELETE' and new.yes; p bigint := case when tg_op = 'DELETE' then old.post else new.post end; w uuid := case when tg_op = 'DELETE' then old.who else new.who end; others int;
begin
  if was = is_ then return null; end if;
  select who into a from app.posts where id = p;
  select count(*) into others from app.collabs where post = p and yes and who <> w;
  update app.stats set collabs = greatest(0, collabs + case when is_ then 1 else -1 end) where who = w;
  if others = 0 and a is not null then update app.stats set collabs = greatest(0, collabs + case when is_ then 1 else -1 end) where who = a; end if;
  if is_ then perform app.rank(w); perform app.rank(a); end if;
  return null;
end $$;
create trigger collabs_count after insert or update or delete on app.collabs for each row execute function app.on_collab();
-- a chat needs two people: when one closes their account it goes, with everything in it
create function app.on_member_gone() returns trigger language plpgsql security definer set search_path = '' as $$ begin delete from app.chats where id = old.chat; return null; end $$;
create trigger members_gone after delete on app.members for each row execute function app.on_member_gone();
create function app.on_profile() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then insert into app.stats (who, early) values (new.id, case when (select count(*) from app.profiles) <= 500 then 1 else 0 end); perform app.rank(new.id); return null; end if;
  if old.avatar <> '' and (tg_op = 'DELETE' or new.avatar <> old.avatar) then insert into app.trash (bucket, path) values ('pictures', old.avatar); end if;
  if old.banner <> '' and (tg_op = 'DELETE' or new.banner <> old.banner) then insert into app.trash (bucket, path) values ('pictures', old.banner); end if;
  return null;
end $$;
create trigger profiles_made after insert or update of avatar, banner or delete on app.profiles for each row execute function app.on_profile();

-- ---------- who may see a video, and how one is sent to the app ----------
create function app.can_see(p app.posts, u uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select (p.who = u) is true or (p.state = 'live' and (p.see = 'all' or (p.see = 'followers' and exists (select 1 from app.follows where who = u and whom = p.who)) or exists (select 1 from app.collabs where post = p.id and who = u)) and (u is null or not app.apart(p.who, u))) or app.is_mod(u) $$;
create function app.post_json(p app.posts, u uuid) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_strip_nulls(jsonb_build_object('id', p.id, 'code', p.code, 'by', app.card(p.who), 'cap', nullif(p.caption, ''), 'video', p.video, 'cover', p.cover, 'w', p.w, 'h', p.h, 'secs', p.secs, 'at', p.at,
    'likes', p.likes, 'comments', p.comments, 'reposts', p.reposts, 'saves', p.saves, 'views', p.views, 'talk', p.talk, 'see', nullif(p.see, 'all'), 'state', nullif(p.state, 'live'), 'mine', case when p.who = u then true end,
    'liked', case when u is not null and exists (select 1 from app.likes where post = p.id and who = u) then true end, 'saved', case when u is not null and exists (select 1 from app.saves where post = p.id and who = u) then true end,
    'reposted', case when u is not null and exists (select 1 from app.reposts where post = p.id and who = u) then true end, 'follows', case when u is not null and exists (select 1 from app.follows where who = u and whom = p.who) then true end,
    'with', (select jsonb_agg(app.card(c.who) order by c.at) from app.collabs c where c.post = p.id and c.yes),
    'asked', case when p.who = u then (select jsonb_agg(app.card(c.who) order by c.at) from app.collabs c where c.post = p.id and not c.yes) end,
    'asks_me', case when exists (select 1 from app.collabs c where c.post = p.id and c.who = u and not c.yes) then true end)) $$;
