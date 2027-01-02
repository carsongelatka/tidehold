// Player reviews for the website, kept in a free Firebase database. The Firebase project ID comes from firebase.json and is safe to be public.
// New reviews stay hidden until someone sets "approved" to true in the Firebase console.
{
  const PROJECT = 'crabbeard-c9b98';
  const BASE = globalThis.REVIEWS_TEST_URL || 'https://firestore.googleapis.com/v1', open = PROJECT || globalThis.REVIEWS_TEST_URL;
  const DOCS = `${BASE}/projects/${PROJECT}/databases/(default)/documents`, SENT = 'crabbeard-reviewed';
  const el = (tag, text, cls) => { const e = document.createElement(tag); if (text) e.textContent = text; if (cls) e.className = cls; return e; };
  const stars = n => '★'.repeat(n) + '☆'.repeat(5 - n);
  const box = el('dialog'); box.id = 'reviews'; document.body.append(box);
  const post = (url, body) => fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(15000) }).then(r => { if (!r.ok) throw Error(r.status); return r.json(); });
  const get = (k) => { try { return localStorage.getItem(k); } catch { return null; } }, put = (k, v) => { try { localStorage.setItem(k, v); } catch {} };

  async function list(into) {
    try {
      const rows = await post(`${DOCS}:runQuery`, { structuredQuery: { from: [{ collectionId: 'reviews' }], where: { fieldFilter: { field: { fieldPath: 'approved' }, op: 'EQUAL', value: { booleanValue: true } } }, limit: 200 } });
      const all = rows.filter(r => r.document).map(({ document: d }) => ({ name: d.fields.name.stringValue, text: d.fields.text.stringValue, n: Math.min(5, Math.max(1, +d.fields.stars.integerValue)), at: d.createTime })).sort((a, b) => a.at < b.at ? 1 : -1);
      if (!all.length) return into.replaceChildren(el('p', 'No reviews yet. Yours could be the first.'));
      const mean = all.reduce((t, r) => t + r.n, 0) / all.length;
      into.replaceChildren(el('h3', `${mean.toFixed(1)} out of 5 from ${all.length} review${all.length === 1 ? '' : 's'}`), ...all.slice(0, 50).map(r => { const a = el('article'), s = el('span', stars(r.n), 'rate'); s.setAttribute('role', 'img'); s.setAttribute('aria-label', `${r.n} out of 5 stars`); a.append(s, el('b', r.name), el('p', r.text)); return a; }));
    } catch { into.replaceChildren(el('p', 'Reviews couldn’t load. Check your connection and try again.')); }
  }
  function show() {
    box.innerHTML = open ? `<h2>Leave a Review</h2><form>
      <fieldset><legend>Your rating</legend>${[5, 4, 3, 2, 1].map(n => `<input type="radio" name="n" id="n${n}" value="${n}" required><label for="n${n}" aria-label="${n} star${n > 1 ? 's' : ''}">★</label>`).join('')}</fieldset>
      <label>Your review<textarea name="text" rows="3" maxlength="400" required></textarea></label>
      <label>Name to show (optional)<input name="who" maxlength="24" autocomplete="off"></label>
      <p>Reviews are public once they’ve been checked, so leave out personal details. <a href="privacy.html" target="_blank" rel="noopener">Privacy</a></p>
      <p class="say" role="status"></p><button class="main">Send review</button></form><section></section><button class="soft" data-close>Close</button>`
      : '<h2>Leave a Review</h2><p>Reviews open soon. Play a few islands first, then come back and tell us what you think.</p><button class="soft" data-close>Close</button>';
    box.querySelector('[data-close]').onclick = () => box.close(); box.showModal();
    if (!open) return;
    list(box.querySelector('section'));
    const form = box.querySelector('form'), say = box.querySelector('.say'), thanks = () => form.replaceWith(el('p', 'Thanks! Your review will appear here once it’s been checked.'));
    if (get(SENT)) return thanks();
    form.onsubmit = async e => {
      e.preventDefault(); const d = new FormData(form), text = d.get('text').trim(), b = form.querySelector('.main');
      if (!text) { say.textContent = 'Write a few words first.'; return; }
      b.disabled = true; say.textContent = 'Sending…';
      try { await post(`${DOCS}/reviews`, { fields: { name: { stringValue: d.get('who').trim() || 'A pirate' }, text: { stringValue: text }, stars: { integerValue: d.get('n') }, approved: { booleanValue: false } } }); put(SENT, '1'); thanks(); }
      catch { b.disabled = false; say.textContent = 'That didn’t send. Check your connection and try again.'; }
    };
  }
  document.getElementById('review').onclick = show;
}
