# CutRoom: notes for whoever works on it next

A single-page video editor, built for iPhone Safari. No framework and no build tools beyond `build.py`.

## Layout
- `src/` is the app. `build.py` joins `src/[0-9]*.js` in name order with `styles.css`, `body.html` and `head.html`.
  Files are plain scripts sharing one scope, so a `const` used while a file loads must come from an earlier file.
- `site/` holds what only the website needs: service worker, manifest, icons, privacy page.
- `tests/` are Playwright scripts that drive the page as an iPhone would.
- `index.html`, `version.json`, `sw.js`, `privacy.html`, the manifest and the icons in the top folder are **built**. Never edit them there.

## Two versions from one source
- Website: `python3 build.py .` writes it into the top folder, which GitHub Pages serves from `main`. Open copies of the app see the new `version.json` and offer the update.
- Claude artifact: `dist/cutroom.html` (plus `dist/thumb.png`), published over the existing artifact.
- `window.CR_SITE` exists only on the website; `window.claude` only inside Claude. Accounts, saving files and the AI check these.

## Accounts
One step: type an email, tap Continue. There is no password and nothing is verified, because nothing private sits behind an account; it exists to count people.
On the website, `Site.call` reaches three database functions: `join_app(email, device)`, `leave_app(device)` and `member_stats(device)`. Emails and phone codes are stored only as one-way scrambles in `private.members`. `member_stats` answers only phones listed in `private.owner_devices`. The key in `build.py` is the public kind.
Inside Claude the same screen uses the artifact's own private storage.
Projects and videos never leave the phone (IndexedDB, `Store` and `Files`).

## Working on it
1. `python3 build.py`, then serve `dist/` on port 8765 (`python3 -m http.server 8765 --bind 127.0.0.1` from `dist/`).
2. First time: `python3 tests/make_media.py`, and copy `tests/fixtures/*.html` into `dist/`.
3. Run the tests from `tests/`, for example `python3 t_ui.py`. Each prints PASS and FAIL lines and a total.
4. `python3 build.py .`, commit, push to `main`.

Headless Chromium stands in for the iPhone, so sound, saving to Photos and memory limits still need a real phone.
Keep the guide in `src/09b-help.js` in step with the screens: it is all the in-app assistant knows.
