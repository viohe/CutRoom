#!/usr/bin/env python3
"""Plays out a small community against the real schema and edge function (see fake_supabase.py)."""
import json, urllib.request, urllib.error, subprocess, sys, time
B = 'http://127.0.0.1:8790'; R = []; IP = ['10.0.0.1']
def check(name, ok, detail=''): R.append(bool(ok)); print(('PASS ' if ok else 'FAIL ') + name + (f'  [{detail}]' if not ok or detail else ''), flush=True)
def http(path, body=None, tok=None, method=None, raw=None, ctype='application/json'):
    d = raw if raw is not None else json.dumps(body or {}).encode()
    rq = urllib.request.Request(B + path, data=d if method != 'GET' else None, method=method or 'POST', headers={'content-type': ctype, 'apikey': 'pub', 'x-test-ip': IP[0], **({'authorization': 'Bearer ' + tok} if tok else {})})
    try:
        with urllib.request.urlopen(rq) as r: t = r.read(); return r.status, json.loads(t) if t and b'{' in t[:1] + t[-1:] or t[:1] in (b'[', b'"', b'n', b't', b'f') or t[:1].isdigit() else t
    except urllib.error.HTTPError as e: t = e.read(); return e.code, json.loads(t) if t else None
def refused(q):
    # what the database says to the most powerful user there is
    r = subprocess.run(['psql','-h','127.0.0.1','-p','54329','-U','postgres','-d','cutroom','-qAt','-v','ON_ERROR_STOP=1','-c',q],capture_output=True,text=True); return r.stderr.strip() if r.returncode else ''
def sql(q): return subprocess.run(['psql','-h','127.0.0.1','-p','54329','-U','postgres','-d','cutroom','-qAt','-v','ON_ERROR_STOP=1','-c',q],capture_output=True,text=True,check=True).stdout.strip()
class U:
    def __init__(s, handle, email=None, pw='correct horse 9'):
        s.h, s.pw, s.email = handle, pw, email or handle + '@mail.com'; IP[0] = f'10.{len(handle)}.{sum(map(ord, handle)) % 250}.7'
        st, a = http('/functions/v1/account', {'do': 'join', 'email': s.email, 'handle': handle, 'password': pw}); assert st == 200, a
        s.address = a['address']; st, t = http('/auth/v1/token?grant_type=password', {'email': a['address'], 'password': pw}); assert st == 200, t
        s.t = t['access_token']; s.refresh = t['refresh_token']; s.id = t['user']['id']
    def __call__(s, fn, **k): st, d = http('/rest/v1/rpc/' + fn, {('p_' + a if a != 'p' else a): v for a, v in k.items()}, s.t); s.st = st; return d
    def post(s, cap='', **k):
        t = s('post_start', bytes=1000); assert s.st == 200, t
        for b, n, ct in (('videos', t['video'], 'video/mp4'), ('pictures', t['cover'], 'image/jpeg')): st, d = http(f'/storage/v1/object/{b}/{n}', tok=s.t, raw=b'x' * 1000, ctype=ct); assert st == 200, d
        return s('post_new', p={'code': t['code'], 'caption': cap, 'w': 720, 'h': 1280, 'secs': 9.5, **k})
anon = lambda fn, **k: http('/rest/v1/rpc/' + fn, {'p_' + a: v for a, v in k.items()})
subprocess.run([str(__import__('pathlib').Path(__file__).parent / 'db.sh'), 'reset'], check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)

# ---- joining
for body, why in (({'email': 'nope', 'handle': 'abc', 'password': 'longenough1'}, 'email'), ({'email': 'a@b.co', 'handle': 'a!', 'password': 'longenough1'}, 'only letters and numbers'), ({'email': 'a@b.co', 'handle': 'a_b', 'password': 'longenough1'}, 'only letters and numbers'), ({'email': 'a@b.co', 'handle': 'a.b', 'password': 'longenough1'}, 'only letters and numbers'), ({'email': 'a@b.co', 'handle': '@', 'password': 'longenough1'}, 'Pick a username'), ({'email': 'a@b.co', 'handle': 'a' * 21, 'password': 'longenough1'}, 'up to 20'), ({'email': 'a@b.co', 'handle': 'cutroomx', 'password': 'longenough1'}, 'reserved'), ({'email': 'a@b.co', 'handle': 'okname', 'password': 'short'}, '8 characters'), ({'email': 'a@b.co', 'handle': 'okname', 'password': 'password123'}, 'easy')):
    st, d = http('/functions/v1/account', {'do': 'join', **body}); check('join says no: ' + why, st == 400 and why.lower() in d['message'].lower(), d)
ana, ben, cy, dee = U('ana'), U('BenK'), U('cy99'), U('dee')
check('a username is stored in small letters', ben('me')['h'] == 'benk'); check('the email itself is nowhere in the database', 'mail.com' not in subprocess.run(['pg_dump','-h','127.0.0.1','-p','54329','-U','postgres','cutroom','--data-only'],capture_output=True,text=True).stdout)
st, d = http('/functions/v1/account', {'do': 'join', 'email': 'ANA@mail.com ', 'handle': 'ana2', 'password': 'longenough1'}); check('one account for each email', st == 409, d)
st, d = http('/functions/v1/account', {'do': 'join', 'email': 'new@mail.com', 'handle': 'ANA', 'password': 'longenough1'}); check('usernames are unique', st == 400 and 'taken' in d['message'], d)
for login in ('ana', '@Ana', 'ana@MAIL.com', ' ana@mail.com '): check(f'“{login}” finds the account', anon('sign_in_name', login=login, password=ana.pw)[1] == ana.address)
st, d = anon('sign_in_name', login='nobody', password='whatever 12'); st2, d2 = anon('sign_in_name', login='ana', password='whatever 12'); st3, d3 = anon('sign_in_name', login='ana@mail.com', password='whatever 12'); check('a wrong password, an unknown name and a known email all get the same answer', st == st2 == st3 == 200 and d is d2 is d3 is None, [d, d2, d3]); check('a wrong password is refused', http('/auth/v1/token?grant_type=password', {'email': ana.address, 'password': 'x'})[0] == 400)
me = ana('me', off=-360); check('a new account starts at level 1 with the early title waiting', me['l'] == 1 and me['stats']['early'] == 1 and any(f.get('award', {}).get('key') == 't_early' for f in me['fresh']), me['fresh'])
ana('celebrated', upto=me['fresh'][-1]['id']); check('shown once', ana('me', off=-360)['fresh'] == [])
# ---- nothing without signing in, nothing directly
for fn, k in (('me', {}), ('like_post', {'id': 1, 'yes': True}), ('chats', {}), ('notices', {}), ('mod_queue', {}), ('post_start', {'bytes': 1}), ('owner_stats', {}), ('unread', {})): st, d = anon(fn, **k); check('needs an account: ' + fn, st in (401, 403), [st, d])
for fn, k in (('account_prepare', {'email': 'x@y.zz', 'handle': 'zed', 'from': 'x'}), ('account_finish', {'id': ana.id, 'handle': 'zed'}), ('account_recover', {'login': 'ana', 'code': 'x', 'from': 'x'}), ('trash_list', {}), ('trash_done', {'ids': [1]})): ana(fn, **k); check('only the server may call ' + fn, ana.st == 403, ana.st)
r = subprocess.run(['psql','-h','127.0.0.1','-p','54329','-U','postgres','-d','cutroom','-c','set role authenticated; select * from app.profiles'],capture_output=True,text=True); check('tables are closed', 'permission denied' in r.stderr, r.stderr[:90])
# ---- profile
d = ana('save_profile', p={'name': 'Ana V', 'bio': 'cuts & color', 'link': 'ana.example.com/x', 'dm': 'all'}); check('profile saves', d['n'] == 'Ana V' and d['link'] == 'https://ana.example.com/x', d)
d = ana('save_profile', p={'link': 'javascript:alert(1)'}); check('only real links', ana.st == 400, d)
d = ana('save_profile', p={'avatar': ben.id + '/avatar-abcd.jpg'}); check('only your own pictures', ana.st == 400, d)
d = ana('save_profile', p={'handle': 'anav'}); check('username can change', d.get('h') == 'anav', d); d = ana('save_profile', p={'handle': 'anaw'}); check('but not again right away', ana.st == 400 and 'again on' in d['message'], d)
ana('save_profile', p={'bio': 'x' * 241}); check('bio length is kept', ana.st == 400)
# ---- following
d = ben('follow', who=ana.id, yes=True); check('follow', d == {'follows': True, 'followers': 1}, d); ben('follow', who=ana.id, yes=True); check('twice is still once', ana('me')['stats']['followers'] == 1)
ben('follow', who=ben.id, yes=True); check('not yourself', ben.st == 400); p = ana('profile', handle='benk'); check('“follows you” shows', p.get('back') is True and 'follows' not in p, p)
# ---- posting
p1 = ana.post('First one #Travel #4k with @benk', **{'with': ['benk', 'nobody', 'anav']}); check('a video is posted', ana.st == 200 and p1['cap'].startswith('First') and p1['asked'][0]['h'] == 'benk' and 'with' not in p1, p1)
st, d = http('/storage/v1/object/videos/' + ana.id + '/evil.mp4', tok=ana.t, raw=b'x', ctype='video/mp4'); check('files only go where a post was started', st == 403, d)
st, d = http('/storage/v1/object/pictures/' + ben.id + '/avatar-abcd.jpg', tok=ana.t, raw=b'x', ctype='image/jpeg'); check('nor into someone else’s folder', st == 403, d)
ana('post_new', p={'code': 'made-up', 'w': 1, 'h': 1, 'secs': 1}); check('nor without an upload', ana.st == 400)
n = ben('notices'); check('the person is asked about working together', {x['kind'] for x in n} >= {'collab', 'mention'} and next(x for x in n if x['kind'] == 'collab').get('open') is True, [x['kind'] for x in n])
check('not listed until they say yes', ben('profile_posts', handle='benk', kind='posts') == [] and ana('collaborators', handle='anav') == [])
ben('collab_answer', id=p1['id'], yes=True); c = cy('collaborators', handle='anav'); check('then it is on both profiles', len(ben('profile_posts', handle='benk', kind='posts')) == 1 and c[0]['h'] == 'benk' and c[0]['made'] == 1 and cy('collaborators', handle='benk')[0]['h'] == 'anav', c)
check('and counts for both', ana('me')['stats']['collabs'] == 1 and ben('me')['stats']['collabs'] == 1 and ana('profile', handle='benk')['partners'] == 1)
# ---- likes, comments, reposts, saves, views
check('like', cy('like_post', id=p1['id'], yes=True) == 1); cy('like_post', id=p1['id'], yes=True); s = ana('me')['stats']; check('one like each', s['likes'] == 1, s['likes'])
xp = s['xp']; cy('like_post', id=p1['id'], yes=False); cy('like_post', id=p1['id'], yes=True); s = ana('me')['stats']; check('liking again gives nothing extra', s['xp'] == xp and s['likes'] == 1, [xp, s['xp']])
ana('like_post', id=p1['id'], yes=True); s = ana('me')['stats']; check('your own like gives you nothing', s['likes'] == 1 and s['xp'] == xp)
c1 = cy('comment_add', id=p1['id'], body='  so clean  '); check('comment', c1['body'] == 'so clean' and c1['mine'], c1); cy('comment_add', id=p1['id'], body='again'); check('people talking, not comments, are counted', ana('me')['stats']['talkers'] == 1)
c2 = ana('comment_add', id=p1['id'], body='thanks @cy99!', parent=c1['id']); c3 = dee('comment_add', id=p1['id'], body='+1', parent=c2['id']); check('replies stay one level deep', c2['parent'] == c1['id'] and c3['parent'] == c1['id'], [c2, c3])
dee('comment_like', id=c1['id'], yes=True); l = dee('comments', id=p1['id']); check('the liked comment comes first', l[0]['id'] == c1['id'] and l[0]['liked'] and l[0]['replies'] == 2 and len(l) == 2, l); check('replies open', [x['body'] for x in dee('comments', id=p1['id'], parent=c1['id'])] == ['thanks @cy99!', '+1'])
dee('comment_remove', id=c1['id']); check('others can’t remove a comment', dee.st == 403); ana('comment_remove', id=c1['id']); check('the video’s owner can, with its replies', ana.st == 200 and ana('post_get', code=p1['code'])['comments'] == 1, ana('post_get', code=p1['code'])['comments'])
check('repost', dee('repost', id=p1['id'], yes=True) == 1 and dee('profile_posts', handle='dee', kind='reposts')[0]['id'] == p1['id']); check('save', dee('save_post', id=p1['id'], yes=True) == 1 and len(dee('profile_posts', handle='dee', kind='saved')) == 1 and ana('profile_posts', handle='dee', kind='saved') == [])
for u in (cy, dee): u('viewed', id=p1['id']); u('viewed', id=p1['id'])
anon('viewed', id=p1['id'], viewer='phone1234567'); check('views count each person once at a time', ana('post_get', code=p1['code'])['views'] == 3)
# ---- feeds
p2 = ben.post('b roll'); p3 = cy.post('only for followers', see='followers'); f = dee('feed', kind='you'); check('everyone’s public videos', {x['id'] for x in f} == {p1['id'], p2['id']}, [x['cap'] for x in f]); check('not the ones already seen', dee('feed', kind='you', seen=[p1['id']])[0]['id'] == p2['id'])
dee('follow', who=cy.id, yes=True); f = dee('feed', kind='following'); check('following shows followers-only videos', [x['id'] for x in f] == [p3['id']], f); cy('follow', who=dee.id, yes=True); f = cy('feed', kind='following'); check('and what people you follow repost', any(x['id'] == p1['id'] and x['via']['h'] == 'dee' for x in f), [[x['id'], x.get('via')] for x in f])
cy('repost', id=p3['id'], yes=True); check('followers-only videos can’t be reposted', cy.st == 400); check('people without an account can watch', len(anon('feed', kind='you')[1]) == 2 and anon('post_get', code=p3['code'])[0] == 404)
check('search by tag, words and people', len(cy('find_posts', q='#travel')) == 1 and len(cy('find_posts', q='ROLL')) == 1 and len(cy('find_posts', q='100%')) == 0 and cy('find_people', q='an')[0]['h'] == 'anav'); check('tags in use', {x['tag'] for x in cy('trending')} == {'travel', '4k'}, cy('trending'))
# ---- messages
ch = cy('chat_open', who=ana.id); check('a chat opens', ch['with']['h'] == 'anav'); check('empty chats stay out of the list', cy('chats') == []); check('same chat from both sides', ana('chat_open', who=cy.id)['id'] == ch['id'])
cy('say', chat=ch['id'], body='hi, want to make something?'); a = ana('me')['unread']; check('a stranger’s message waits as a request', a['ask'] == 1 and a['dm'] == 0 and ana('chats') == [] and len(ana('chats', ask=True)) == 1, a)
for i in range(3): cy('say', chat=ch['id'], body=str(i))
check('and they can’t flood', cy.st == 429); ana('say', chat=ch['id'], body='yes!', post=p1['id']); a = ana('me')['unread']; check('answering accepts it', a['ask'] == 0 and len(ana('chats')) == 1); m = cy('messages', chat=ch['id']); check('messages come in order, with the video', [x.get('body') for x in m][-1] == 'yes!' and m[-1]['post']['code'] == p1['code'], m[-1])
check('unread count', cy('unread')['dm'] == 1 and cy('chats')[0]['n'] == 1); cy('chat_read', chat=ch['id'], id=m[-1]['id']); check('read', cy('unread')['dm'] == 0 and ana('chat_get', chat=ch['id'])['read'] == m[-1]['id'])
dee('messages', chat=ch['id']); check('nobody else can read it', dee.st == 404); dee('say', chat=ch['id'], body='x'); check('or write in it', dee.st == 404); dee('chat_get', chat=ch['id']); check('or see it', dee.st == 404)
ana('message_remove', id=m[-1]['id']); check('a message can be taken back', cy('messages', chat=ch['id'])[-1].get('gone') is True); cy('message_remove', id=cy('messages', chat=ch['id'])[-1]['id']); check('only your own', ana('messages', chat=ch['id'])[0]['body'] == 'hi, want to make something?')
ben('save_profile', p={'dm': 'none'}); x = cy('chat_open', who=ben.id); cy('say', chat=x['id'], body='hey'); check('“nobody” is respected', cy.st == 403); ben('save_profile', p={'dm': 'follow'}); cy('say', chat=x['id'], body='hey'); check('“people I follow” too', cy.st == 403); ben('follow', who=cy.id, yes=True); cy('say', chat=x['id'], body='hey'); check('and works once they follow', cy.st == 200 and len(ben('chats')) == 1)
check('live pings go to the right person only', sql("select count(*) from realtime.messages where event='dm' and topic <> 'user:' || '%s' and payload ->> 'chat' = '%s'" % (ben.id, x['id'])) == '0')
r = sql(f"""begin; set local role authenticated; select set_config('request.jwt.claims','{json.dumps({'sub': dee.id})}',true); select set_config('realtime.topic','user:{ana.id}',true); select 'n=' || count(*) from realtime.messages; rollback"""); check('someone else’s channel is silent', 'n=0' in r, r)
# ---- blocking
ana('block', who=cy.id, yes=True); check('blocking hides both ways', cy('profile', handle='anav') and cy.st == 404 and all(v['by']['h'] != 'anav' for v in cy('feed', kind='you')) and all(v['by']['h'] != 'cy99' for v in ana('feed', kind='you'))); cy('say', chat=ch['id'], body='?'); check('and stops messages', cy.st == 400); cy('like_post', id=p1['id'], yes=True); check('and likes', cy.st == 404); check('the list', ana('blocked')[0]['h'] == 'cy99'); ana('block', who=cy.id, yes=False); check('unblock', cy('profile', handle='anav')['h'] == 'anav')
# ---- edits, awards, wearing
for i in range(5): ana('made_edit', key=f'project-{i}-abcdef', secs=12)
ana('made_edit', key='project-0-abcdef', secs=12); m = ana('me'); check('finished videos are counted once each', m['stats']['edits'] == 5, m['stats']); got = {f['award']['key'] for f in m['fresh'] if 'award' in f}; check('titles unlock', {'t_first', 't_new', 'b_edit1'} <= got, got)
d = ana('wear', title='t_new', badges=['b_early', 'b_edit1', 'b_edit1']); check('wearing a title and badges', d['t'] == 't_new' and d['b'] == ['b_early', 'b_edit1'], d); ana('wear', title='t_legend', badges=[]); check('not ones still locked', ana.st == 400); a = ana('my_awards'); check('progress shows on the locked ones', next(x for x in a if x['key'] == 't_editor') | {} and next(x for x in a if x['key'] == 't_editor')['have'] == 5 and len([x for x in a if x['kind'] == 'badge']) == 41, len(a))
check('levels go up', m['l'] > 1 and m['from'] <= m['stats']['xp'] < m['next'], [m['l'], m['stats']['xp'], m['from'], m['next']])
sql(f"update app.stats set likes=20000 where who='{ana.id}'; select app.rank('{ana.id}')"); m = ana('me'); check('level 100 is the top', m['l'] == 100 and m.get('next') is None, m['l']); lv = sql('select string_agg(xp::text, \',\' order by level) from app.levels where level in (2,5,10,25,50,75,100)'); print('   points for levels 2,5,10,25,50,75,100:', lv)
sql(f"update app.stats set last_day=(now() at time zone 'utc')::date-1, streak=6, best_streak=6 where who='{dee.id}'"); m = dee('me'); check('days in a row', m['stats']['streak'] == 7 and any(f.get('award', {}).get('key') == 't_week' for f in m['fresh']), m['stats'])
# ---- the owner: one account, by a private link, once
KEY = 'a-private-link-only-the-owner-has-0123'; H = "encode(extensions.digest('%s','sha256'),'hex')"
def OWNER():
    for u in (ana, cy):
        u('claim_owner', key=KEY); check(f'before there is a link nobody can claim ({u.h})', u.st == 410 and u('me').get('r') is None)
    sql(f"update app.owner set mail=app.address('dee@mail.com'), claim={H % KEY}")
    st, d = anon('claim_owner', key=KEY); check('the link does nothing without an account', st in (401, 403), [st, d])
    st, d = anon('claim_check', key='x' * 38, email='dee@mail.com'); check('a guessed link is nothing', st == 410, [st, d])
    st, d = anon('claim_check', key=KEY, email='ana@mail.com'); check('the right link with another email is refused', st == 403 and 'signed up with first' in d['message'], [st, d])
    st, d = anon('claim_check', key=KEY, email=' DEE@mail.com'); check('the owner’s email is told whether to log in', st == 200 and d == {'has': True}, [st, d])
    ana('claim_owner', key=KEY); check('someone else holding the link gets nothing', ana.st == 403 and ana('me').get('r') is None and sql('select id is null from app.owner') == 't')
    dee('claim_owner', key='wrong-' * 8); check('nor does the owner with a wrong link', dee.st == 410)
    dee('save_profile', p={'role': 'owner', 'title': 't_owner', 'badges': ['b_owner'], 'plan': 'x'}); m = dee('me'); check('a profile can’t say it is the owner', m.get('r') is None and m.get('t') != 't_owner')
    dee('wear', title='t_owner', badges=[]); check('the title can’t be put on', dee.st == 400); b = dee('wear', title='', badges=['b_owner']); check('nor the badge', not b.get('b'), b); check('and nobody is told they exist', not any(x['key'] in ('t_owner', 'b_owner') for x in dee('my_awards')) and len(dee('my_awards')) == 71)
    m = dee('claim_owner', key=KEY); check('the owner’s own account with the link becomes the owner', dee.st == 200 and m['r'] == 'owner' and m['t'] == 't_owner' and m['b'][0] == 'b_owner', m)
    check('it is set in the database', sql(f"select id='{dee.id}' and claim is null from app.owner") == 't'); dee('claim_owner', key=KEY); check('the link is used up', dee.st == 410); ana('claim_owner', key=KEY); check('for everyone', ana.st == 410)
    check('others see who it is', ana('profile', handle='dee')['r'] == 'owner' and anon('profile', handle='dee')[1]['t'] == 't_owner'); a = [x['key'] for x in dee('my_awards') if x.get('got')]; check('level infinity unlocks everything a level does', {'t_owner', 'b_owner', 't_l100', 'b_star4'} <= set(a), a)
    for what, q in (('a second owner', f"update app.profiles set role='owner' where id='{ana.id}'"), ('the title on someone else', f"update app.profiles set title='t_owner' where id='{ana.id}'"), ('the badge on someone else', f"update app.profiles set badges='{{b_owner}}' where id='{ana.id}'"), ('unlocking it for someone else', f"insert into app.unlocked (who,key) values ('{ana.id}','t_owner')"), ('handing it over', f"update app.owner set id='{ana.id}'"), ('emptying the seat', 'update app.owner set id=null'), ('removing the seat', 'delete from app.owner'), ('a second seat', "insert into app.owner (one) values (false)"), ('another first seat', "insert into app.owner default values"), ('demoting the owner', f"update app.profiles set role='user' where id='{dee.id}'"), ('pausing the owner', f"update app.profiles set banned_until=now()+interval '1 day' where id='{dee.id}'"), ('deleting the owner', f"delete from auth.users where id='{dee.id}'")):
        r = refused(q); check('the database itself refuses ' + what, r != '', r.split('\n')[0][:110])
    st, d = http('/functions/v1/account', {'do': 'leave'}, tok=dee.t); check('the owner’s account can’t be deleted by accident', st == 403 and 'owner' in d['message'] and dee('me')['r'] == 'owner', [st, d])
    sql(f"update app.stats set likes=likes+5000 where who='{dee.id}'; select app.rank('{dee.id}')"); check('the owner isn’t told about ordinary levels', not any(f['kind'] == 'level' for f in dee('me')['fresh'])); sql(f"update app.stats set likes=likes-5000 where who='{dee.id}'")
    check('only the owner may take a reserved name', dee('handle_free', handle='cutroom')['why'] == '' and ana('handle_free', handle='cutroom')['why'] != '' and anon('handle_free', handle='cutroom')[1]['why'] != '')
    sql(f"update app.profiles set role='mod' where id='{cy.id}'"); cy('mod_act', kind='user', target=dee.id, what='ban'); check('a moderator can’t touch the owner', cy.st == 403 and dee('me')['r'] == 'owner'); check('or see the owner’s numbers', cy('owner_stats') is None); sql(f"update app.profiles set role='user' where id='{cy.id}'")
    new = U('newbie'); m = new('me'); check('someone new gets none of it', m.get('r') is None and m.get('t') is None and not m.get('b') and not any(x['key'] in ('t_owner', 'b_owner') for x in new('my_awards')), m); http('/functions/v1/account', {'do': 'leave'}, tok=new.t)
# ---- reports and moderation
cy('report', kind='post', target=str(p2['id']), why='spam'); cy('mod_queue'); check('only moderators see reports', cy.st == 403); OWNER(); qd = dee('mod_queue'); check('the owner does', qd[0]['post']['id'] == p2['id'] and qd[0]['whys'] == ['spam'], qd)
others = [U(f'user{i}') for i in range(4)]
for o in others: o('report', kind='post', target=str(p2['id']), why='spam')
check('five reports hide a video until someone looks', all(x['id'] != p2['id'] for x in cy('feed', kind='you')) and ben('profile_posts', handle='benk', kind='posts')); dee('mod_act', kind='post', target=str(p2['id']), what='ok'); check('and it can be put back', any(x['id'] == p2['id'] for x in cy('feed', kind='you')) and dee('mod_queue') == [])
cy('report', kind='user', target=others[0].id, why='harassment'); dee('mod_act', kind='user', target=others[0].id, what='pause'); others[0]('me'); check('an account can be paused', others[0].st == 403); dee('mod_act', kind='user', target=others[1].id, what='ban'); check('or removed', cy('profile', handle='user1') and cy.st == 404); s = dee('owner_stats'); check('the owner’s numbers', s['people'] == 8 and s['posts'] == 3 and s['room_mb'] == 900, s); check('nobody else gets them', cy('owner_stats') is None)
# ---- limits
for i in range(22): cy('comment_add', id=p1['id'], body=f'c{i}')
check('comments slow down', cy.st == 429, cy.st)
sql("update app.settings set value='paid' where key='posting'"); cy('post_start', bytes=10); check('posting can be put behind a plan later', cy.st == 402 and cy('me')['may_post'] is False); sql("update app.settings set value='open' where key='posting'"); sql("update app.settings set value='0' where key='room_mb'"); cy('post_start', bytes=10); check('full space is said plainly', cy.st == 507); sql("update app.settings set value='900' where key='room_mb'")
for i in range(41): st, d = anon('sign_in_name', login='someoneelse', password=f'guess {i}')
check('guessing passwords is cut off', st == 429, [st, d])
for i in range(11): st, d = http('/functions/v1/account', {'do': 'reset', 'login': 'cy99', 'code': f'AAAA-BBBB-{i:04d}', 'password': 'another good 1'})
check('so is guessing recovery codes', st == 429, [st, d]); sql("delete from app.rate where what='recover'")
for i in range(31): st, d = http('/functions/v1/account', {'do': 'join', 'email': 'ana@mail.com', 'handle': f'probe{i}', 'password': 'longenough1'})
check('and trying emails to see who is here', st == 429, [st, d]); sql("delete from app.rate where what='join'")
# ---- getting back in
code = cy('recovery_code'); check('a recovery code', len(code) == 14, code); st, d = http('/functions/v1/account', {'do': 'reset', 'login': 'cy99', 'code': 'AAAA-BBBB-CCCC', 'password': 'another good 1'}); check('a wrong code is refused', st == 400, d); st, d = http('/functions/v1/account', {'do': 'reset', 'login': '@cy99', 'code': code.lower(), 'password': 'another good 1'}); check('the right one works', st == 200 and http('/auth/v1/token?grant_type=password', {'email': d['address'], 'password': 'another good 1'})[0] == 200, d); st, d = http('/functions/v1/account', {'do': 'reset', 'login': 'cy99', 'code': code, 'password': 'another good 2'}); check('only once', st == 400)
# ---- uploads that never became a post
def up(u, t): [http(f'/storage/v1/object/{b}/{n}', tok=u.t, raw=b'x' * 1000, ctype=ct) for b, n, ct in (('videos', t['video'], 'video/mp4'), ('pictures', t['cover'], 'image/jpeg'))]
t = cy('post_start', bytes=1000); up(cy, t); ben('post_drop', code=t['code']); check('nobody else can drop my upload', sql(f"select count(*) from app.tickets where code='{t['code']}'") == '1'); cy('post_drop', code=t['code']); st, d = http('/functions/v1/account', {'do': 'sweep'}); check('a cancelled upload leaves nothing', d['removed'] == 2 and sql(f"select count(*) from storage.objects where name like '%{t['code']}%'") == '0', d)
t = cy('post_start', bytes=1000); up(cy, t); sql(f"update app.tickets set at=now()-interval '2 days' where code='{t['code']}'"); t2 = ben('post_start', bytes=1000); st, d = http('/functions/v1/account', {'do': 'sweep'}); check('nor does one that was left half way', d['removed'] == 2, d); ben('post_drop', code=t2['code'])
for i in range(7): t = cy('post_start', bytes=10)
check('only a few uploads at a time', cy.st == 429, cy.st); sql("delete from app.tickets"); sql("update app.settings set value='0' where key='room_mb'"); st, d = http(f'/storage/v1/object/pictures/{cy.id}/avatar-abcd1234.jpg', tok=cy.t, raw=b'x', ctype='image/jpeg'); check('full space takes no files at all', st == 403, [st, d]); sql("update app.settings set value='900' where key='room_mb'")
# ---- removing and leaving
ana('post_remove', id=p2['id']); check('others can’t delete a video', ana.st == 403); ben('post_remove', id=p2['id']); st, d = http('/functions/v1/account', {'do': 'sweep'}); check('deleted videos leave no files', d['removed'] == 2 and http('/storage/v1/object/public/videos/' + p2['video'], method='GET')[0] == 404, d)
st, d = http('/functions/v1/account', {'do': 'leave'}); check('leaving needs you signed in', st == 401); st, d = http('/functions/v1/account', {'do': 'leave'}, tok=ana.t); check('leaving removes everything', st == 200 and sql(f"select (select count(*) from auth.users where id='{ana.id}') + (select count(*) from app.profiles where id='{ana.id}') + (select count(*) from app.posts where who='{ana.id}') + (select count(*) from app.messages where who='{ana.id}') + (select count(*) from storage.objects where name like '{ana.id}/%') + (select count(*) from app.trash)") == '0', d)
check('a chat goes when one of the two leaves', sql("select count(*) from app.chats c where (select count(*) from app.members m where m.chat=c.id) < 2") == '0'); check('and the counts stay right', ben('me')['stats']['following'] == 1 and ben('me')['stats']['collabs'] == 0, ben('me')['stats']); check('the name is free again', anon('handle_free', handle='anav')[1]['why'] == '')
# ---- short names
z = U('z'); check('one letter is enough for a username', z('me')['h'] == 'z' and ben('profile', handle='@Z')['h'] == 'z' and ben('find_people', q='z')[0]['h'] == 'z'); n = ben.post('for @z, @zed and mail@z.com'); check('and it can be mentioned', ben.st == 200 and [x['by']['h'] for x in z('notices') if x['kind'] == 'mention'] == ['benk'], [n, z('notices')])
check('the database itself refuses anything but letters and numbers', all('handle' in refused(f"update app.profiles set handle = '{h}' where id = '{z.id}'") for h in ('a_b', 'a.b', 'A', 'é', 'a b', '', 'a' * 21)))
# ---- the live server turns down an update or delete that has no "where", which this stand-in would let through
import re, pathlib
bare = [f'{f.name}: {m.group(0)[:80]}' for f in sorted((pathlib.Path(__file__).resolve().parents[2] / 'server').glob('*.sql')) for m in re.finditer(r'\b(?:update\s+(?:only\s+)?\w+\.\w+(?:\s+(?:as\s+)?(?!set\b)\w+)?\s+set\b|delete\s+from\s+\w+\.\w+)[^;]*;', re.sub(r'--[^\n]*', '', f.read_text()), re.I) if not re.search(r'\bwhere\b', m.group(0), re.I)]
check('every update and delete says which rows', not bare, bare)
print(f'{sum(R)}/{len(R)} passed')
