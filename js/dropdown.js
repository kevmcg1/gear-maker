"use strict";
/* Gear Maker — themed, animated dropdowns. Each <select> stays in the page as the value holder; a button and a
   floating list are drawn for it, so every part of the app keeps using the select exactly as before. */
(function(){
const CHEV = '<svg viewBox="0 0 320 512" aria-hidden="true"><path fill="currentColor" d="M137.4 374.6c12.5 12.5 32.8 12.5 45.3 0l128-128c9.2-9.2 11.9-22.9 6.9-34.9s-16.6-19.8-29.6-19.8L32 192c-12.9 0-24.6 7.8-29.6 19.8s-2.2 25.7 6.9 34.9l128 128z"/></svg>';
let open = null;
const close = focus => {
  if(!open) return;
  const o = open; open = null;
  o.list.classList.remove('on'); o.btn.setAttribute('aria-expanded', 'false');
  setTimeout(() => o.list.remove(), 220);
  if(focus) o.btn.focus();
};

function enhance(s){
  if(s._dd || s.multiple) return;
  s._dd = true;
  const wrap = document.createElement('span'); wrap.className = 'dd ' + s.className;
  const btn = document.createElement('button'); btn.type = 'button'; btn.className = 'dd-btn';
  btn.setAttribute('aria-haspopup', 'listbox'); btn.setAttribute('aria-expanded', 'false');
  btn.innerHTML = '<span></span>' + CHEV;
  if(s.dataset.tip){ wrap.dataset.tip = s.dataset.tip; s.removeAttribute('data-tip'); }
  if(s.getAttribute('aria-label')) btn.setAttribute('aria-label', s.getAttribute('aria-label'));
  s.parentNode.insertBefore(wrap, s); wrap.appendChild(btn); wrap.appendChild(s);
  s.classList.add('dd-native'); s.tabIndex = -1;
  const paint = () => { const o = s.options[s.selectedIndex]; btn.firstChild.textContent = o ? o.textContent : ''; };
  ['value', 'selectedIndex'].forEach(p => {
    const d = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, p);
    Object.defineProperty(s, p, { get(){ return d.get.call(s); }, set(v){ d.set.call(s, v); paint(); }, configurable: true });
  });
  s.addEventListener('change', paint);
  new MutationObserver(paint).observe(s, { childList: true, subtree: true, characterData: true });
  paint();

  const show = () => {
    close();
    const list = document.createElement('div'); list.className = 'dd-list'; list.setAttribute('role', 'listbox');
    const addOpt = o => {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'dd-opt' + (o.index === s.selectedIndex ? ' sel' : '');
      b.setAttribute('role', 'option'); b.setAttribute('aria-selected', o.index === s.selectedIndex); b.textContent = o.textContent; b.disabled = o.disabled;
      b.onclick = e => { e.stopPropagation(); const changed = s.selectedIndex !== o.index; s.selectedIndex = o.index; close(true); if(changed){ s.dispatchEvent(new Event('input', { bubbles: true })); s.dispatchEvent(new Event('change', { bubbles: true })); } };
      list.appendChild(b);
    };
    [...s.children].forEach(c => {
      if(c.tagName === 'OPTGROUP'){ const h = document.createElement('div'); h.className = 'dd-grp'; h.textContent = c.label; list.appendChild(h); [...c.children].forEach(addOpt); }
      else addOpt(c);
    });
    document.body.appendChild(list);
    const r = btn.getBoundingClientRect(), w = Math.max(r.width, 150);
    const below = innerHeight - r.bottom - 10, above = r.top - 10, up = below < Math.min(list.scrollHeight, 260) && above > below;
    list.style.minWidth = w + 'px'; list.style.maxHeight = Math.min(320, up ? above : below) + 'px';
    list.style.left = Math.max(8, Math.min(r.left, innerWidth - list.offsetWidth - 8)) + 'px';
    if(up){ list.style.bottom = (innerHeight - r.top + 4) + 'px'; list.classList.add('up'); } else list.style.top = (r.bottom + 4) + 'px';
    open = { list, btn, sel: s };
    btn.setAttribute('aria-expanded', 'true');
    list.offsetHeight; list.classList.add('on');
    const cur = list.querySelector('.sel'); if(cur){ list.scrollTop = cur.offsetTop - list.clientHeight / 2; cur.focus({ preventScroll: true }); }
  };
  btn.onclick = e => { e.preventDefault(); e.stopPropagation(); if(open && open.btn === btn) close(true); else show(); };
}

document.addEventListener('pointerdown', e => { if(open && !open.list.contains(e.target) && !open.btn.contains(e.target)) close(); }, true);
document.addEventListener('keydown', e => {
  if(!open) return;
  const items = [...open.list.querySelectorAll('.dd-opt:not(:disabled)')], i = items.indexOf(document.activeElement);
  if(e.key === 'Escape' || e.key === 'Tab'){ close(e.key === 'Escape'); }
  else if(e.key === 'ArrowDown' || e.key === 'ArrowUp'){ const n = items[(i + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length]; if(n) n.focus(); }
  else if(e.key === 'Enter' || e.key === ' '){ if(i >= 0) items[i].click(); }
  else return;
  if(e.key !== 'Tab') e.preventDefault();
  e.stopImmediatePropagation();
}, true);
addEventListener('resize', () => close());
document.addEventListener('scroll', e => { if(open && e.target !== open.list) close(); }, true);

const scan = n => { if(n.nodeType !== 1) return; if(n.tagName === 'SELECT') enhance(n); else n.querySelectorAll('select').forEach(enhance); };
new MutationObserver(list => {
  list.forEach(m => m.addedNodes.forEach(scan));
  if(open && !document.contains(open.btn)) close();
}).observe(document.body, { childList: true, subtree: true });
scan(document.body);
})();
