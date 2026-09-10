(() => {
  const BASE = 'https://storage.googleapis.com/gimboz-public/AjhoiwlksdnERUB';
  const MIN = 1, MAX = 4443;
  const $ = (id) => document.getElementById(id);
  const form = $('form'), input = $('tokenId'), status = $('status'), result = $('result');
  let PROMPTS = null, current = null;

  const esc = (s) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  function setStatus(msg, err = false) { status.textContent = msg; status.classList.toggle('err', !!err); }
  let toastT;
  function toast(msg) {
    let t = document.querySelector('.toast');
    if (!t) { t = document.createElement('div'); t.className = 'toast'; document.body.appendChild(t); }
    t.textContent = msg; t.classList.add('on');
    clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), 1600);
  }
  async function copy(text, label) {
    try { await navigator.clipboard.writeText(text); toast(label + ' copied'); }
    catch { window.prompt('Copy this:', text); }
  }

  async function loadPrompts() {
    if (PROMPTS) return PROMPTS;
    const r = await fetch('template/prompts.json'); PROMPTS = await r.json(); return PROMPTS;
  }

  // Clothed tokens: the turnaround prompt must not say "no clothing", and the identity line must lock the outfit.
  function adapt(text, clothed) {
    if (!clothed) return text;
    return text
      .replace(', no clothing, no props', ', keep the outfit exactly as it is in the reference')
      .replace('identical eyes, identical body proportions.', 'identical eyes, identical outfit and accessories, identical body proportions.');
  }

  async function pull(id) {
    id = parseInt(id, 10);
    if (!Number.isInteger(id) || id < MIN || id > MAX) { setStatus(`Token IDs run ${MIN} to ${MAX}.`, true); return; }
    $('pullBtn').disabled = true; setStatus(`pulling tokenURI(${id}) …`);
    try {
      const [res, P] = await Promise.all([fetch(`${BASE}/token/${id}.json`), loadPrompts()]);
      if (res.status === 404) throw new Error(`No metadata for #${id}.`);
      if (!res.ok) throw new Error(`Metadata fetch failed (${res.status}).`);
      const json = JSON.parse((await res.text()).replace(/^﻿/, ''));
      const pfp = json.image || `${BASE}/3d/pfp/${id}.png`;
      const attrs = json.attributes || [];
      const clothed = attrs.some((a) => /clothes|hat|accessory|footwear|outfit/i.test(a.trait_type));
      current = { id, json, pfp, clothed, P };
      render(current);
      history.replaceState(null, '', `?id=${id}`);
      setStatus(`#${id} loaded`);
    } catch (e) { setStatus(e.message || 'Something broke.', true); }
    finally { $('pullBtn').disabled = false; }
  }

  function render({ id, json, pfp, clothed, P }) {
    result.hidden = false;
    $('name').textContent = json.name || `GIMBOZ #${id}`;
    $('pfp').src = pfp; $('pfp').alt = json.name || '';
    const tr = $('traits'); tr.innerHTML = '';
    (json.attributes || []).forEach((a) => {
      const el = document.createElement('span'); el.className = 'trait';
      el.innerHTML = `<b>${esc(a.trait_type)}</b><span>${esc(String(a.value))}</span>`; tr.appendChild(el);
    });
    $('dlPfp').href = pfp; $('dlPfp').download = `gimboz_${id}_reference.png`;
    $('pfpUrl').textContent = pfp;
    const cn = $('clothedNote');
    cn.hidden = !clothed;
    cn.textContent = clothed ? 'This token has wardrobe traits. The prompts below already lock "identical outfit and accessories" instead of "no clothing". Still never name the outfit in words.' : '';

    const box = $('prompts'); box.innerHTML = '';
    P.panels.forEach((p, i) => {
      const text = adapt(p.prompt, clothed);
      const d = document.createElement('div'); d.className = 'prompt';
      d.innerHTML = `<div class="p-head"><b>${String(i + 1).padStart(2, '0')} · ${esc(p.label)}</b><span class="mono">aspect ${esc(p.aspect)}</span><button type="button" class="btn tiny copy">COPY</button></div><pre class="p-body">${esc(text)}</pre>`;
      d.querySelector('.copy').addEventListener('click', () => copy(text, p.label));
      box.appendChild(d);
    });
    $('tpl').textContent = P.template;
    result.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  document.querySelector('[data-key="template"]').addEventListener('click', () => { if (PROMPTS) copy(PROMPTS.template, 'template'); });
  $('copyPfp').addEventListener('click', () => current && copy(current.pfp, 'image url'));
  form.addEventListener('submit', (e) => { e.preventDefault(); pull(input.value); });
  $('randomBtn').addEventListener('click', () => { const id = Math.floor(Math.random() * MAX) + 1; input.value = id; pull(id); });

  const q = new URLSearchParams(location.search).get('id');
  if (q) { input.value = q; pull(q); }
  loadPrompts().then((P) => { $('tpl').textContent = P.template; }).catch(() => {});
})();
