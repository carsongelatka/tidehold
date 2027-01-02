// Player accounts for the website, run by Firebase. The project ID and web API key come from firebase.json and are safe to be public:
// what each player can read or change is decided by the rules in firebase-rules.txt.
{
  const PROJECT = 'crabbeard-c9b98', API_KEY = 'AIzaSyA4qjOlOLlwkoaQZEXuD5d1nzCcDrl3jQk', SDK = 'https://www.gstatic.com/firebasejs/12.7.0/', SEEN = 'crabbeard-account';
  const btn = document.getElementById('me'), box = document.createElement('dialog'), game = globalThis.crabProgress; box.id = 'account'; document.body.append(box);
  const esc = t => String(t).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`), q = s => box.querySelector(s);
  const get = k => { try { return localStorage.getItem(k); } catch { return null; } }, put = (k, v) => { try { v === null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch {} };
  const X = '<button type="button" class="shut" data-go="shut" aria-label="Close"><svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true"><path d="M3 3l14 14M17 3L3 17" stroke="currentColor" stroke-width="4" stroke-linecap="round"/></svg></button>';
  const FACE = '<svg width="26" height="26" viewBox="0 0 26 26" aria-hidden="true"><circle cx="13" cy="8.500" r="5.500" fill="currentColor"/><path d="M2.500 24.500a10.500 9 0 0 1 21 0z" fill="currentColor"/></svg>';
  let fresh = false, kit = null, user = null, saved = 'Saving…', view = 'up';

  // Google's sign-in code is only downloaded when someone opens this box, or is already signed in.
  const load = () => kit ??= (async () => {
    const [app, a, d] = await Promise.all(['app', 'auth', 'firestore-lite'].map(n => import(`${SDK}firebase-${n}.js`)));
    const on = app.initializeApp({ apiKey: API_KEY, authDomain: `${PROJECT}.firebaseapp.com`, projectId: PROJECT }), auth = a.getAuth(on);
    const all = { app: on, a, d, auth, db: d.getFirestore(on) };
    a.onAuthStateChanged(auth, u => changed(u, all)); await auth.authStateReady(); return all;
  })().catch(e => { kit = null; throw e; });
  function changed(u, { d, db }) {
    user = u; if (!u) { put(SEEN, null); game.unlink(); return paint(); }
    link(u, d, db); paint();
  }
  function link(u, d, db) {
    const ref = d.doc(db, 'players', u.uid), note = t => { saved = t; const e = q('#saved'); if (e) e.textContent = t; };
    const track = f => async (...x) => { try { const r = await f(...x); note('Progress saved to your account.'); return r; } catch (e) { note('Not saved yet. It will try again when you’re back online.'); throw e; } };
    game.link(u.uid, { get: track(() => d.getDoc(ref)), set: track(v => d.setDoc(ref, v)) });
  }
  const nameOf = () => user?.displayName || user?.email?.split('@')[0] || 'Pirate';
  // The name other players see: only one that was picked here, never a Google name or part of an email address.
  const googleName = () => user?.providerData.find(p => p.providerId === 'google.com')?.displayName;
  const picked = () => user?.displayName && user.displayName !== googleName() ? user.displayName : '';
  // Online matches (pvp.js) use the same sign-in. `next` runs once when someone who came from there has signed in and closed this box.
  const api = globalThis.crabAccount = { ready: !!(PROJECT && API_KEY), load, user: () => user, name: picked, next: null, rename: async () => { show('wait'); try { await load(); show(user ? 'name' : 'up'); q('[name=who]')?.select(); } catch { show('fail'); } } };
  const inside = () => { if (api.next) box.close(); else show('me'); };
  function paint() {
    if (user) put(SEEN, nameOf());
    const name = user ? nameOf() : get(SEEN);
    btn.innerHTML = name ? `<b aria-hidden="true">${esc([...name][0].toUpperCase())}</b>` : FACE;
    btn.classList.toggle('on', !!name); btn.setAttribute('aria-label', name ? `Your account, ${name}` : 'Create an account or sign in');
  }

  const WHY = { 'auth/email-already-in-use': 'That email already has an account. Sign in instead.', 'auth/invalid-credential': 'That email and password don’t match.', 'auth/wrong-password': 'That password isn’t right.', 'auth/user-not-found': 'That email and password don’t match.', 'auth/invalid-email': 'Check the email address.', 'auth/weak-password': 'Pick a longer password.', 'auth/too-many-requests': 'Too many tries. Wait a few minutes, then try again.', 'auth/network-request-failed': 'No connection. Check your internet and try again.', 'auth/popup-blocked': 'Your browser blocked the Google window. Allow pop-ups, or use your email.', 'auth/user-mismatch': 'That’s a different Google account. Pick the one you signed up with.', 'auth/user-disabled': 'This account has been turned off.' };
  const QUIET = ['auth/popup-closed-by-user', 'auth/cancelled-popup-request'];
  const say = t => { const e = q('.say'); if (e) e.textContent = t; };
  async function attempt(work, busy) {
    const all = [...box.querySelectorAll('button:not(.shut)')]; all.forEach(b => b.disabled = true); say(busy);
    try { await work(await load()); return true; }
    catch (e) { say(QUIET.includes(e.code) ? '' : WHY[e.code] || 'That didn’t work. Check your connection and try again.'); return false; }
    finally { all.forEach(b => b.disabled = false); }
  }
  const field = (label, attrs) => `<label>${label}<input required ${attrs}></label>`;
  const EMAIL = field('Email', 'type="email" name="email" maxlength="120" autocomplete="email" inputmode="email"');
  const google = '<button type="button" class="soft" data-go="google"><svg width="20" height="20" viewBox="0 0 48 48" aria-hidden="true"><path fill="#4285f4" d="M45 24.500c0-1.600-.1-3.100-.4-4.500H24v8.500h11.800a10 10 0 0 1-4.400 6.600v5.500h7.100c4.200-3.800 6.500-9.500 6.500-16.100z"/><path fill="#34a853" d="M24 46c5.900 0 10.900-2 14.500-5.400l-7.100-5.500c-2 1.300-4.500 2.100-7.400 2.100-5.700 0-10.500-3.800-12.200-9H4.500v5.700A22 22 0 0 0 24 46z"/><path fill="#fbbc05" d="M11.800 28.200a13 13 0 0 1 0-8.400v-5.700H4.500a22 22 0 0 0 0 19.800z"/><path fill="#ea4335" d="M24 10.800c3.200 0 6.100 1.100 8.400 3.300l6.300-6.300A22 22 0 0 0 4.500 14.100l7.300 5.700c1.700-5.200 6.500-9 12.200-9z"/></svg>Continue with Google</button>';
  const PRIVACY = '<a href="privacy.html" target="_blank" rel="noopener">How we handle your information</a>';
  const VIEWS = {
    soon: () => '<h2>Your account</h2><p>Accounts open soon. They’ll let you keep your stars, captain and perks on every device.</p><p>For now, your progress is saved in this browser.</p>',
    wait: () => '<h2>Your account</h2><p role="status">Opening…</p>',
    fail: () => '<h2>Your account</h2><p>This couldn’t load. Check your connection and try again. You can keep playing, and your progress stays saved in this browser.</p><button class="main" data-go="again">Try again</button>',
    up: () => `<h2>Create an account</h2><p>Keep your stars, captain and perks on every device.</p>${google}<p class="or">or</p><form>${field('Pirate name', 'name="who" maxlength="20" autocomplete="nickname"')}<p class="small">Other players see this in online matches, so don’t use your real name.</p>${EMAIL}${field('Password (8 or more characters)', 'type="password" name="pass" minlength="8" maxlength="100" autocomplete="new-password"')}<p class="say" role="status"></p><button class="main">Create account</button></form><button class="link" data-go="in">I already have an account</button><p class="small">You must be 13 or older to create an account. ${PRIVACY}</p>`,
    in: () => `<h2>Sign in</h2>${google}<p class="or">or</p><form>${EMAIL}${field('Password', 'type="password" name="pass" maxlength="100" autocomplete="current-password"')}<p class="say" role="status"></p><button class="main">Sign in</button></form><button class="link" data-go="reset">I forgot my password</button><button class="link" data-go="up">Create an account</button>`,
    me: () => `<h2>${esc(nameOf())}</h2><p class="mail">${esc(user.email || '')}</p><p class="tally"><b>${game.stars()} of 18 stars</b>${game.best() ? `<span>Best waves in Outlast the Flood: ${game.best()}</span><br>` : ''}<span id="saved" role="status">${saved}</span></p><p class="say" role="status"></p><button class="soft" data-go="name">Change pirate name</button><button class="soft" data-go="out">Sign out</button><button class="link" data-go="bye">Delete my account</button><p class="small">${PRIVACY}</p>`,
    // Shown once to anyone new from Google, whose own name is used until they pick another, and from the account box at any time.
    name: () => `<h2>${fresh ? 'Pick your pirate name' : 'Change your pirate name'}</h2><p>${byPassword() ? 'This is your name in Crabbeard. Other players see it in online matches, so don’t use your real name.' : 'This is your name in Crabbeard. Other players see it in online matches, so don’t use your real name. It doesn’t change your Google account.'}</p><form>${field('Pirate name', `name="who" maxlength="20" autocomplete="off" value="${fresh ? '' : esc([...nameOf()].slice(0, 20).join(''))}"`)}<p class="say" role="status"></p><button class="main">Save name</button></form><button class="soft" data-go="me">${fresh ? `Keep ${esc(nameOf())}` : 'Cancel'}</button>${fresh ? `<p class="small">You must be 13 or older to have an account. ${PRIVACY}</p>` : ''}`,
    bye: () => `<h2>Delete your account?</h2><p>This permanently deletes your account and the progress saved in it. It can’t be undone. This browser keeps its own copy of your stars.</p><form>${byPassword() ? field('Your password', 'type="password" name="pass" maxlength="100" autocomplete="current-password"') : '<p>Google will ask you to confirm it’s you.</p>'}<p class="say" role="status"></p><button class="main">Delete my account</button></form><button class="soft" data-go="me">Keep my account</button>`,
  };
  const byPassword = () => user.providerData.some(p => p.providerId === 'password');
  function show(v) { view = v; const old = q('[name=email]')?.value; box.innerHTML = X + VIEWS[v](); if (old && q('[name=email]')) q('[name=email]').value = old; q('h2').tabIndex = -1; if (!box.open) box.showModal(); box.scrollTop = 0; q('h2').focus({ preventScroll: true }); }
  const enter = async () => { if (!PROJECT || !API_KEY) return show('soon'); show('wait'); try { await load(); if (box.open && view === 'wait') show(user ? 'me' : 'up'); } catch { if (box.open) show('fail'); } };
  btn.onclick = enter; api.open = enter;
  box.addEventListener('close', () => { const f = api.next; api.next = null; if (f) kit?.then(k => { user ??= k.auth.currentUser; if (user) f(); }).catch(() => {}); });
  box.onclick = async e => {
    const go = e.target.closest('[data-go]')?.dataset.go; if (!go) return;
    if (go === 'shut') return box.close();
    if (go === 'again') return enter();
    if (go === 'google') {
      fresh = false; // Google makes an account for anyone new, even from the sign-in screen
      if (await attempt(async ({ a, auth }) => { const r = await a.signInWithPopup(auth, new a.GoogleAuthProvider()); fresh = !!a.getAdditionalUserInfo?.(r)?.isNewUser; }, 'Waiting for Google…')) { if (fresh) { show('name'); q('[name=who]').focus(); } else inside(); fresh = false; }
      return;
    }
    if (go === 'out') { if (await attempt(({ a, auth }) => a.signOut(auth), 'Signing out…')) show('in'); return; }
    if (go === 'reset') {
      const mail = q('[name=email]'); if (!mail.value || !mail.checkValidity()) { say('Type your email above first, then press this again.'); return mail.focus(); }
      if (await attempt(({ a, auth }) => a.sendPasswordResetEmail(auth, mail.value), 'Sending…')) say('If that email has an account, a link to pick a new password is on its way. Check your spam folder too.'); return;
    }
    if (go === 'me' && api.next) return inside();
    show(go); if (go === 'name') q('[name=who]').select();
  };
  box.addEventListener('submit', async e => {
    e.preventDefault(); const f = new FormData(e.target), mail = f.get('email')?.trim(), pass = f.get('pass');
    if (view === 'up') {
      const who = f.get('who').trim(); if (!who) return say('Type a pirate name first.');
      if (await attempt(async ({ a, auth }) => { const { user: u } = await a.createUserWithEmailAndPassword(auth, mail, pass); await a.updateProfile(u, { displayName: who }).catch(() => {}); paint(); }, 'Creating your account…')) inside();
    } else if (view === 'name') {
      const who = f.get('who').trim(); if (!who) return say('Type a pirate name first.'); if (who === googleName()) return say('That’s your Google name. Pick something else, because other players will see it.');
      if (await attempt(async ({ a, auth }) => { await a.updateProfile(auth.currentUser, { displayName: who }); user = auth.currentUser; paint(); }, 'Saving…')) { inside(); say(`You’re now ${who}.`); }
    } else if (view === 'in') { if (await attempt(({ a, auth }) => a.signInWithEmailAndPassword(auth, mail, pass), 'Signing in…')) inside(); }
    else if (view === 'bye' && await attempt(async ({ a, d, auth, db }) => {
      const u = auth.currentUser;
      if (byPassword()) await a.reauthenticateWithCredential(u, a.EmailAuthProvider.credential(u.email, pass)); else await a.reauthenticateWithPopup(u, new a.GoogleAuthProvider());
      await game.unlink(); // let any save in progress finish, so nothing is written back afterwards
      await api.wipe?.().catch(() => {}); // and any online matches
      try { await d.deleteDoc(d.doc(db, 'players', u.uid)); await a.deleteUser(u); } catch (x) { link(u, d, db); throw x; }
      game.forget();
    }, 'Deleting…')) { show('up'); say('Your account has been deleted.'); }
  });
  paint();
  if (PROJECT && API_KEY && get(SEEN)) load().catch(() => addEventListener('online', () => load().catch(() => {}), { once: true }));
}
