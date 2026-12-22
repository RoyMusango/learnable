// Slides citées : chaque « slide 18 », « slides 7 à 9 », « RL2 slide 51 », « slide 02·24 » ou « énoncé p. 3 »
// devient un bouton qui affiche l'image de la slide juste sous le paragraphe, sans quitter la fiche.
// Images : slides/<deck>/<page>.webp, rendues depuis les PDF par outils/extraire_slides.py.
// Le numéro cité est le numéro de page du PDF (il correspond au compteur « n / N » imprimé sur les slides).
(function (global) {
  // deck -> [nom affiché, nombre de pages]
  const DECKS = {
    slt: ['SLT1-NEW', 109], al: ['Active learning', 76], bd: ['Bandits (V2)', 98],
    rl1: ['RL1', 90], rl2: ['RL2', 58], rl3: ['RL3', 68], rl1l: ['RL1 Latest', 93], rl2l: ['RL2 Latest', 79], rl3l: ['RL3 Latest', 80],
    ts01: ['Séries 01', 66], ts02: ['Séries 02', 110], ts03: ['Séries 03', 44], ts04: ['Séries 04', 35], ts05: ['Séries 05', 37],
    tp0: ['Énoncé TP0', 9], tp1: ['Énoncé TP1', 9], tp2: ['Énoncé TP2', 5], tp3: ['Énoncé TP3', 7], tp4: ['Énoncé TP4', 21], hoef: ['hoeffding.pdf', 8],
  };
  // Chapitre -> decks, le premier étant celui par défaut
  const CHAPTERS = {
    slt: ['slt'], al: ['al'], 'pj-al': ['al'], 'pj-lab': ['al'], bd: ['bd'], 'pj-bd': ['bd'],
    rl: ['rl1', 'rl2', 'rl3', 'rl1l', 'rl2l', 'rl3l'], ts: ['ts01', 'ts02', 'ts03', 'ts04', 'ts05'],
    // TP : l'énoncé (pages), puis le cours auquel le TP renvoie quand il cite une slide
    tp0: ['tp0', 'slt'], tp1: ['tp1', 'hoef', 'slt'], tp2: ['tp2', 'al'], tp3: ['tp3', 'bd'], tp4: ['tp4', 'rl1', 'rl2', 'rl3', 'rl1l', 'rl2l', 'rl3l'],
  };
  const isPage = d => /^(tp\d|hoef)$/.test(d);          // énoncés de TP : on cite des pages (« p. 3 »)
  const rlDeck = (k, latest) => 'rl' + k + (latest ? 'l' : '');
  const ok = (d, p) => DECKS[d] && p >= 1 && p <= DECKS[d][1];
  const src = (d, p) => `slides/${d}/${p}.webp`;
  const label = (d, p) => `${DECKS[d][0]} · ${isPage(d) ? 'page' : 'slide'} ${p} / ${DECKS[d][1]}`;

  let C = null;                                          // COURSE, branché par init()
  const chapterOf = sec => (C && C.sections[sec] ? C.sections[sec].ch : null);
  const defaults = sec => CHAPTERS[chapterOf(sec)] || [];

  // Numéros d'une liste : « 7 à 9 », « 30-31 », « 38 et 41 », « 15-22, 32-33 », « 02·24 »
  function pagesOf(str) {
    const out = [];
    for (const m of str.matchAll(/(\d{1,3})\s*(?:-|–|à)\s*(\d{1,3})|(\d{1,3})/g)) {
      if (m[3]) out.push(+m[3]);
      else { const a = +m[1], b = +m[2]; if (b >= a && b - a <= 60) for (let p = a; p <= b; p++) out.push(p); }
    }
    return out;
  }

  // Plage d'une notion (champ slides) : 'RL1 61-76, RL2 3-5', '02 · 100-110 ; 03 · 3-6', 'énoncé p. 1-7', '15-22, 32-33'
  // -> [{ d, pages }] dans l'ordre
  function spec(sec) {
    const s = C && C.sections[sec]; if (!s || !s.slides) return [];
    let d = defaults(sec)[0]; if (!d) return [];
    const groups = [];
    const push = (deck, pages) => { let g = groups.find(x => x.d === deck); if (!g) groups.push(g = { d: deck, pages: [] }); pages.forEach(p => { if (ok(deck, p) && !g.pages.includes(p)) g.pages.push(p); }); };
    for (const m of s.slides.matchAll(/RL\s?([123])(\s+Latest)?|\b(0[1-5])\s*·|(hoeffding)|(\d{1,3}\s*(?:-|–|à)\s*\d{1,3}|\d{1,3})/g)) {
      if (m[1]) d = rlDeck(m[1], m[2]);
      else if (m[3]) d = 'ts' + m[3];
      else if (m[4]) d = 'hoef';
      else if (m[5]) push(d, pagesOf(m[5]));
    }
    if (!groups.length && /hoeffding/.test(s.slides)) push('hoef', Array.from({ length: DECKS.hoef[1] }, (_, i) => i + 1));
    return groups.filter(g => g.pages.length);
  }

  // Citation dans le texte. Groupe 1-2 : « RL2 » ou « RL1 Latest » collé devant ; 3 : le mot ; 4 : les numéros.
  const NUM = String.raw`(?:0[1-5]\s?·\s?)?\d{1,3}`;
  const REF = new RegExp(String.raw`(?:\b(RL\s?[123])(\s+Latest)?\s*,?\s+)?\b(slides?|Slides?|p\.)\s*(${NUM}(?:\s*(?:-|–|à)\s*${NUM}|\s*(?:et|,)\s+${NUM}(?:\s*(?:-|–|à)\s*\d{1,3})?)*)(?![\d.,]\d)`, 'g');

  // Quel deck ? before = texte du même paragraphe qui précède la citation.
  // latest : le texte suit la numérotation des PDF RL du dossier « Latest » (banque de QCM « détails subtils » du RL,
  // vérifiée question par question le 22/12/2026) ; les fiches RL suivent les anciens PDF.
  function resolve(m, sec, before, latest) {
    const word = m[3], nums = m[4], pages = pagesOf(nums.replace(/0[1-5]\s?·\s?/g, ''));
    if (!pages.length) return null;
    // « p. 3 » renvoie à l'énoncé du TP, « slide 47 » au cours (y compris depuis une fiche de TP)
    const page = word === 'p.', pool = defaults(sec).filter(d => isPage(d) === page);
    if (!pool.length) return null;
    const groups = spec(sec).filter(g => pool.includes(g.d));
    let d = null;
    const ts = nums.match(/(0[1-5])\s?·/);
    if (ts) d = 'ts' + ts[1];
    else if (m[1]) d = rlDeck(m[1].slice(-1), m[2]);
    else {
      const lastRL = t => { const all = [...t.matchAll(/RL\s?([123])/g)]; if (!all.length) return null; const x = all[all.length - 1]; return rlDeck(x[1], /Latest/.test(t.slice(x.index))); };
      const rl = pool[0].startsWith('rl');
      if (rl) d = lastRL(before.slice(-60));             // « RL2 du dossier « Latest », slides 63 et 64 »
      if (!d) { const g = groups.find(g => g.pages.includes(pages[0])); if (g) d = g.d; }   // plage de la notion
      if (!d && rl) d = lastRL(before);
      if (!d) d = (groups[0] || {}).d || pool[0];
    }
    if (/^rl\d$/.test(d) && (latest || !ok(d, pages[0])) && ok(d + 'l', pages[0])) d += 'l';   // « slide 93 » de RL1 n'existe que dans Latest
    if (!pool.includes(d)) return null;
    const list = pages.filter(p => ok(d, p));
    return list.length ? { d, pages: list } : null;
  }

  // Toutes les citations d'un texte (utilisé aussi par la vérification en Node)
  function scan(text, sec, prefix = '', latest = false) {
    const out = [];
    for (const m of text.matchAll(REF)) {
      const r = resolve(m, sec, prefix + text.slice(0, m.index), latest);
      if (r) out.push({ start: m.index, end: m.index + m[0].length, text: m[0], ...r });
    }
    return out;
  }

  // ---------------------------------------------------------------- DOM
  const enc = list => list.map(x => x.d + ':' + x.p).join(',');
  const dec = s => s.split(',').map(x => { const [d, p] = x.split(':'); return { d, p: +p }; }).filter(x => ok(x.d, x.p));
  const SKIP = 'script, style, code, pre, textarea, input, select, option, button, a, svg, .katex, .slide-ref, .slide-view, .no-slides';
  const BLOCK = /^(P|LI|DD|DT|TD|TH|DIV|SUMMARY|BLOCKQUOTE|H[1-6]|SECTION|ARTICLE|DETAILS|FIGCAPTION)$/;
  const blockOf = n => { let e = n.nodeType === 1 ? n : n.parentElement; while (e && !BLOCK.test(e.tagName)) e = e.parentElement; return e; };

  // Transforme les citations d'un élément en boutons. ctxOf(élément) -> id de la notion (pour choisir le bon PDF).
  function link(root, ctxOf) {
    if (!root || !/slide|p\.\s*\d/i.test(root.textContent)) return;
    const nodes = [];
    const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
      acceptNode: n => (/(slides?|p\.)\s*\d|slides?\s*RL/i.test(n.nodeValue) && !n.parentElement.closest(SKIP)) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT,
    });
    while (w.nextNode()) nodes.push(w.currentNode);
    for (const n of nodes) {
      const sec = ctxOf(n.parentElement); if (!sec) continue;
      const block = blockOf(n), r = document.createRange();
      let before = '';
      if (block) { r.setStart(block, 0); r.setEnd(n, 0); before = r.toString(); }
      const refs = scan(n.nodeValue, sec, before, !!n.parentElement.closest('[data-slides="latest"]'));
      if (!refs.length) continue;
      const frag = document.createDocumentFragment(); let at = 0;
      for (const x of refs) {
        frag.append(n.nodeValue.slice(at, x.start));
        const b = document.createElement('button');
        b.type = 'button'; b.className = 'slide-ref'; b.dataset.sref = enc(x.pages.map(p => ({ d: x.d, p })));
        b.title = 'Voir ' + (x.pages.length > 1 ? `les ${x.pages.length} slides` : 'la slide') + ' ici (' + label(x.d, x.pages[0]) + ')';
        b.textContent = x.text;
        frag.append(b); at = x.end;
      }
      frag.append(n.nodeValue.slice(at));
      n.replaceWith(frag);
    }
  }

  // Bouton « slides 3-13 » de l'en-tête d'une fiche : toutes les slides de la notion
  function secButton(sec, esc) {
    const s = C.sections[sec]; if (!s || !s.slides) return '';
    const list = spec(sec).flatMap(g => g.pages.map(p => ({ d: g.d, p })));
    const txt = 'slides ' + s.slides;
    if (!list.length) return ` · ${esc(txt)}`;
    return ` · <button type="button" class="slide-ref head" data-sref="${enc(list)}" title="Feuilleter les ${list.length} ${isPage(list[0].d) ? 'pages' : 'slides'} de la notion ici">${esc(txt)}</button>`;
  }

  // Visionneuse : sous le paragraphe (ou dans l'élément de liste) qui contient la citation
  function viewerHtml(st) {
    const cur = st.list[st.i], many = st.list.length > 1;
    const prev = many ? st.i > 0 : cur.p > 1, next = many ? st.i < st.list.length - 1 : cur.p < DECKS[cur.d][1];
    const chips = many && st.list.length <= 14 ? `<span class="sv-chips">${st.list.map((x, k) => `<button type="button" class="sv-chip${k === st.i ? ' on' : ''}" data-sv="go" data-k="${k}">${x.p}</button>`).join('')}</span>` : '';
    return `<div class="sv-bar"><span class="sv-title">${label(cur.d, cur.p)}${many && !chips ? ` <span class="sv-count">· ${st.i + 1} / ${st.list.length}</span>` : ''}</span>${chips}
      <span class="sv-tools"><button type="button" class="sv-btn" data-sv="prev" ${prev ? '' : 'disabled'} title="${many ? 'Slide citée précédente' : 'Slide précédente du PDF'}" aria-label="Précédente">‹</button><button type="button" class="sv-btn" data-sv="next" ${next ? '' : 'disabled'} title="${many ? 'Slide citée suivante' : 'Slide suivante du PDF'}" aria-label="Suivante">›</button><button type="button" class="sv-btn" data-sv="zoom" title="Agrandir" aria-label="Agrandir">⤢</button><button type="button" class="sv-btn" data-sv="close" title="Fermer" aria-label="Fermer">×</button></span></div>
      <img class="sv-img" src="${src(cur.d, cur.p)}" alt="${label(cur.d, cur.p)}" data-sv="zoom">
      <p class="sv-miss hidden">Image absente : lance <code>python outils/extraire_slides.py</code> puis recharge.</p>`;
  }
  function paint(view) {
    const st = view._sv;
    view.innerHTML = viewerHtml(st);
    const img = view.querySelector('.sv-img');
    img.addEventListener('error', () => { img.classList.add('hidden'); view.querySelector('.sv-miss').classList.remove('hidden'); });
    // précharge les voisines pour que les flèches soient instantanées
    const cur = st.list[st.i];
    [cur.p - 1, cur.p + 1].forEach(p => { if (ok(cur.d, p)) new Image().src = src(cur.d, p); });
    if (st.list.length > 1 && st.list[st.i + 1]) new Image().src = src(st.list[st.i + 1].d, st.list[st.i + 1].p);
  }
  function step(st, dir) {
    if (st.list.length > 1) st.i = Math.max(0, Math.min(st.list.length - 1, st.i + dir));
    else { const c = st.list[0], p = c.p + dir; if (ok(c.d, p)) st.list = [{ d: c.d, p }]; }
  }
  function open(btn) {
    const list = dec(btn.dataset.sref); if (!list.length) return;
    const block = (btn.classList.contains('head') && btn.closest('.page-head')) || blockOf(btn); if (!block) return;
    // dans une liste, un tableau ou une définition, la visionneuse va dans l'élément ; sinon juste après le paragraphe
    const inside = /^(LI|DD|TD|TH)$/.test(block.tagName);
    const sib = inside ? block.lastElementChild : block.nextElementSibling;
    let view = sib && sib.classList.contains('slide-view') ? sib : null;
    // une seule visionneuse par paragraphe ; un second clic sur la même citation la referme
    if (view && view._from === btn) { view.remove(); btn.classList.remove('open'); return; }
    if (!view) {
      view = document.createElement('div'); view.className = 'slide-view';
      if (inside) block.append(view); else block.after(view);
    }
    if (block.tagName === 'SUMMARY') block.parentElement.open = true;   // carte repliée : on l'ouvre pour montrer la slide
    if (view._from) view._from.classList.remove('open');
    view._from = btn; btn.classList.add('open');
    view._sv = { list, i: 0 };
    paint(view);
    if (view.getBoundingClientRect().bottom > innerHeight) view.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }

  // Plein écran : par-dessus tout, flèches du clavier, Échap pour fermer
  let zoomEl = null;
  function zoom(st) {
    if (!zoomEl) {
      zoomEl = document.createElement('div'); zoomEl.className = 'slide-zoom hidden'; zoomEl.setAttribute('role', 'dialog');
      document.body.append(zoomEl);
      zoomEl.addEventListener('click', e => {
        const a = e.target.closest('[data-sv]');
        if (!a) { if (e.target === zoomEl) closeZoom(); return; }
        const k = a.dataset.sv;
        if (k === 'close' || k === 'zoom') return closeZoom();
        if (k === 'go') zoomEl._sv.i = +a.dataset.k; else step(zoomEl._sv, k === 'prev' ? -1 : 1);
        paint(zoomEl);
      });
      document.addEventListener('keydown', e => {
        if (!zoomEl || zoomEl.classList.contains('hidden')) return;
        if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closeZoom(); }
        else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); e.stopPropagation(); step(zoomEl._sv, e.key === 'ArrowLeft' ? -1 : 1); paint(zoomEl); }
      }, true);
    }
    zoomEl._origin = st;
    zoomEl._sv = st; zoomEl.classList.remove('hidden');
    paint(zoomEl);
  }
  function closeZoom() {
    zoomEl.classList.add('hidden');
    const inline = [...document.querySelectorAll('.slide-view')].find(v => v._sv === zoomEl._sv);
    if (inline) paint(inline);                            // la visionneuse en ligne suit la slide vue en grand
  }

  if (typeof document !== 'undefined') document.addEventListener('click', e => {
    const ref = e.target.closest('.slide-ref');
    if (ref) { e.preventDefault(); e.stopPropagation(); open(ref); return; }
    const a = e.target.closest('.slide-view [data-sv]'); if (!a) return;
    const view = a.closest('.slide-view'), st = view._sv, k = a.dataset.sv;
    e.preventDefault();
    if (k === 'close') { if (view._from) view._from.classList.remove('open'); view.remove(); return; }
    if (k === 'zoom') return zoom(st);
    if (k === 'go') st.i = +a.dataset.k; else step(st, k === 'prev' ? -1 : 1);
    paint(view);
  });

  global.SLIDES = { DECKS, CHAPTERS, init(course) { C = course; }, scan, spec, link, secButton, src };
  if (global.COURSE) C = global.COURSE;
})(typeof window !== 'undefined' ? window : globalThis);
