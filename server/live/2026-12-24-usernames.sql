-- usernames: 1 to 20 letters and numbers, nothing else
alter table app.profiles drop constraint profiles_handle_check;
alter table app.profiles add constraint profiles_handle_check check (handle ~ '^[a-z0-9]{1,20}$');
create or replace function app.handle_problem(h text, u uuid default null) returns text language sql stable security definer set search_path = '' as $$
  select case
    when h = '' then 'Pick a username.'
    when char_length(h) > 20 then 'Usernames can have up to 20 characters.'
    when h !~ '^[a-z0-9]+$' then 'Use only letters and numbers.'
    when not app.is_owner(u) and h ~ '(cutroom|^admin|^support$|^help$|^official|^moderator|^mod$|^staff$|^owner$|^system$|^null$|^undefined$|^everyone$|^about$|^security$)' then 'That username is reserved.'
    when h ~ coalesce(nullif(app.setting('bad_names'), ''), '^$') then 'Please pick a different username.'
    when exists (select 1 from app.profiles where handle = h) then 'That username is taken.'
    else '' end $$;
create or replace function app.mentions(t text, a uuid, p bigint, c bigint) returns void language plpgsql security definer set search_path = '' as $$
declare x uuid;
begin for x in select id from app.profiles where handle in (select lower(m[1]) from regexp_matches(coalesce(t, ''), '(?:^|[^A-Za-z0-9_])@([A-Za-z0-9]{1,20})(?![A-Za-z0-9])', 'g') m limit 10) loop perform app.tell(x, 'mention', a, p, c); end loop; end $$;
-- claiming the owner's seat failed on this server, which refuses an update without a where
create or replace function public.claim_owner(p_key text) returns jsonb language plpgsql security definer set search_path = '' as $$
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
