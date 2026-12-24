# CutRoom: notes for whoever works on it next

A single-page video editor, built for iPhone Safari. No framework and no build tools beyond `build.py`.

## Layout
- `src/` is the app. `build.py` joins `src/[0-9]*.js` in name order with `styles*.css`, `body.html` and `head.html`.
  Files are plain scripts sharing one scope, so a `const` used while a file loads must come from an earlier file.
- `site/` holds what only the website needs: service worker, manifest, icons, privacy page.
- `server/` is what runs on Supabase.
- `tests/` are Playwright scripts that drive the page as an iPhone would.
- `index.html`, `version.json`, `sw.js`, `privacy.html`, the manifest and the icons in the top folder are **built**. Never edit them there.

## Two versions from one source
- Website: `python3 build.py .` writes it into the top folder, which GitHub Pages serves from `main`. Open copies of the app see the new `version.json` and offer the update.
- Claude artifact: `dist/cutroom.html` (plus `dist/thumb.png`), published over the existing artifact.
- `window.CR_SITE` exists only on the website; `window.claude` only inside Claude. Accounts, the community, saving files and the AI check these.

## Accounts and community (website only)
Sign-up is an email, then an @username and a password. The email is never stored: `app.address` turns it into a one-way scramble that is used as the address in Supabase Auth, so nothing can ever be mailed. A forgotten password needs the recovery code from Settings.
- `server/01_community.sql` tables, counts, levels, titles and badges in the schema `app`, which the web API does not expose. `server/02_functions.sql` the only way in: functions in `public`, each checking who is asking. Errors with a `PT…` code carry words made to be shown.
- `server/functions/account/index.ts` the edge function for joining, recovery, leaving and deleting unused files. It is deployed with `verify_jwt` off, because the publishable key is not a JWT.
- Settings live in `app.settings` on the live database: `posting` is `open`; `paid` limits it to people whose `plan` is not `free`. `bad_names` and the owner row are filled in there only, never in this repository.
- In `src/`: `09p-net` (server, upload, live channel, pages), `09q-ranks` (levels, titles, badges), `09r-feed`, `09s-profile` (profile, settings, reports), `09t-inbox`, `09u-post`, `09j-account` (the way in, links).
- Changing the live database: write the change into `server/` for new installs, add it to the live one as a migration, and run `tests/server/t_api.py` first.

### The owner
One account is the owner: title Owner, the crown badge and level ∞ (`09a2-owner.js`). Nobody else can get them. `app.owner` holds one row, and triggers in the database refuse a second owner, the title or badge on anyone else, handing it over, or deleting that account. It is claimed once with a private link (`#own/…`, only its hash is stored) from an account under the owner's own email. Inside Claude the same look follows `user.isOwner()`.

## Inside Claude
The artifact is the editor without the community: an email kept in the artifact's private storage, and it comes back by itself.
Projects and videos never leave the phone (IndexedDB, `Store` and `Files`), except a video someone posts.

## Working on it
1. `python3 build.py`, then serve `dist/` on port 8765 (`python3 -m http.server 8765 --bind 127.0.0.1` from `dist/`).
2. First time: `python3 tests/make_media.py`, and copy `tests/fixtures/*.html` into `dist/`.
3. Run the tests from `tests/`, for example `python3 t_ui.py`. Each prints PASS and FAIL lines and a total.
   For the community: `tests/server/db.sh start` and `python3 tests/server/fake_supabase.py` play Supabase with the real schema and the real function, then `tests/server/t_api.py`, `t_social.py`, `t_social2.py` and `t_site.py`.
4. `python3 build.py .`, commit, push to `main`.

Headless Chromium stands in for the iPhone, so sound, saving to Photos and memory limits still need a real phone.
Keep the guide in `src/09b-help.js` in step with the screens: it is all the in-app assistant knows.
