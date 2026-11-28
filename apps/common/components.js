/* components.js — paket perilaku UI bersama gaya 789 (v1.0.0)
 *
 * Berkas ini HANYA mengatur perilaku/state; seluruh tampilan tetap milik style.css.
 * Semua pengikatan bersifat deklaratif lewat atribut data-*, jadi tidak menabrak
 * handler lama milik app (yang memakai id seperti #btn-user / #modal).
 *
 * Pakai:
 *   <script src="/assets/components.js?v=1" defer></script>
 *
 * Atribut:
 *   Menu    <button data-menu-toggle="#user-menu" aria-expanded="false">☰</button>
 *           <div class="menu-pop" id="user-menu" hidden>…</div>
 *   Modal   <button data-modal-open="#modal">Buka</button>
 *           <div class="modal hidden" id="modal"><div class="card">…<button data-modal-close>×</button></div></div>
 *           Klik latar .modal, tombol [data-modal-close], atau Escape menutup.
 *   Tabs    <div data-ui-tabs><nav><a data-tab="a" class="on">A</a><a data-tab="b">B</a></nav>
 *             <section data-pane="a">…</section><section data-pane="b" hidden>…</section></div>
 *   Muat    <div class="tscroll" data-ui-fit>…</div>   → tinggi mengikuti viewport (header sticky)
 *   Toast   UI.toast('Tersimpan') / UI.toast('Gagal', 'err')
 *
 * API: UI.toast(msg, kind, ms) · UI.modal.open('#modal') · UI.modal.close() · UI.fit() · UI.ready(fn)
 */
(function (w, d) {
  'use strict';
  if (w.UI && w.UI.__v) return;

  /* ---------- util ---------- */
  const $ = (s, r) => (r || d).querySelector(s);
  const $$ = (s, r) => Array.prototype.slice.call((r || d).querySelectorAll(s));
  const sel = (x) => (typeof x === 'string' ? $(x) : x);

  function ready(fn) {
    if (d.readyState === 'loading') d.addEventListener('DOMContentLoaded', fn, { once: true });
    else fn();
  }

  /* ---------- menu akun ---------- */
  function tutupSemuaMenu(kecuali) {
    $$('[data-menu-toggle]').forEach(function (btn) {
      const pop = sel(btn.getAttribute('data-menu-toggle'));
      if (!pop || pop === kecuali) return;
      pop.hidden = true;
      btn.setAttribute('aria-expanded', 'false');
    });
  }

  function toggleMenu(btn) {
    const pop = sel(btn.getAttribute('data-menu-toggle'));
    if (!pop) return;
    const buka = pop.hidden;
    tutupSemuaMenu(pop);
    pop.hidden = !buka;
    btn.setAttribute('aria-expanded', String(buka));
  }

  /* ---------- modal ---------- */
  let modalAktif = null;

  function bukaModal(target) {
    const m = sel(target);
    if (!m) return;
    m.classList.remove('hidden');
    modalAktif = m;
    d.body.style.overflow = 'hidden';
    const fokus = m.querySelector('input:not([type=hidden]),select,textarea,button');
    if (fokus) setTimeout(function () { fokus.focus(); }, 30);
  }

  function tutupModal(m) {
    m = sel(m) || (modalAktif && d.getElementById(modalAktif.id)) || $('.modal:not(.hidden)');
    if (!m) return;
    m.classList.add('hidden');
    if (modalAktif === m) modalAktif = null;
    if (!$('.modal:not(.hidden)')) d.body.style.overflow = '';
  }

  /* ---------- tabs ---------- */
  function pilihTab(host, key) {
    $$('[data-tab]', host).forEach(function (t) {
      t.classList.toggle('on', t.getAttribute('data-tab') === key);
      t.setAttribute('aria-selected', String(t.classList.contains('on')));
    });
    $$('[data-pane]', host).forEach(function (p) {
      p.hidden = p.getAttribute('data-pane') !== key;
    });
    host.dispatchEvent(new CustomEvent('ui:tab', { detail: { tab: key }, bubbles: true }));
  }

  /* ---------- tabel sticky: tinggi ikut viewport ---------- */
  function fit() {
    $$('[data-ui-fit]').forEach(function (el) {
      const atas = el.getBoundingClientRect().top + w.scrollY;
      const batas = parseInt(el.getAttribute('data-ui-fit'), 10) || 24; // nilai attr = margin bawah
      el.style.maxHeight = Math.max(160, w.innerHeight - atas - batas) + 'px';
    });
  }

  /* ---------- toast (mandiri, tidak butuh CSS app) ---------- */
  let gayaToast = false;
  function pasangGayaToast() {
    if (gayaToast || $('style[data-ui-toast]')) return;
    gayaToast = true;
    const s = d.createElement('style');
    s.setAttribute('data-ui-toast', '');
    s.textContent =
      '.ui-toast{position:fixed;left:50%;bottom:20px;transform:translateX(-50%);z-index:9999;' +
      'max-width:90vw;padding:10px 14px;border-radius:8px;font:500 14px/1.45 -apple-system,Segoe UI,Roboto,Arial,sans-serif;' +
      'background:#e9f7ee;border:1px solid #b7e0c6;color:#1c6b3a;box-shadow:0 6px 24px rgba(20,30,60,.15);' +
      'opacity:0;transition:opacity .18s ease,transform .18s ease}' +
      '.ui-toast.on{opacity:1;transform:translateX(-50%) translateY(-2px)}' +
      '.ui-toast.err{background:#fdecec;border-color:#f3c2c2;color:#a32626}' +
      '.ui-toast.warn{background:#fff7e6;border-color:#f0d9a8;color:#8a5a00}';
    d.head.appendChild(s);
  }

  let toastEl = null, toastTimer = null;
  function toast(msg, kind, ms) {
    pasangGayaToast();
    if (!toastEl) {
      toastEl = d.createElement('div');
      toastEl.className = 'ui-toast';
      toastEl.setAttribute('role', 'status');
      toastEl.setAttribute('aria-live', 'polite');
      d.body.appendChild(toastEl);
    }
    toastEl.className = 'ui-toast' + (kind && kind !== 'ok' ? ' ' + kind : '');
    toastEl.textContent = String(msg);
    void toastEl.offsetWidth;
    toastEl.classList.add('on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toastEl.classList.remove('on'); }, ms || 4000);
    return toastEl;
  }

  /* ---------- pengikatan global (delegasi, sekali) ---------- */
  d.addEventListener('click', function (e) {
    const btn = e.target.closest('[data-menu-toggle]');
    if (btn) { e.preventDefault(); toggleMenu(btn); return; }

    if (e.target.closest('[data-menu-toggle]') === null && !e.target.closest('.menu-pop')) tutupSemuaMenu(null);

    const mo = e.target.closest('[data-modal-open]');
    if (mo) { e.preventDefault(); bukaModal(mo.getAttribute('data-modal-open')); return; }

    const mc = e.target.closest('[data-modal-close]');
    if (mc) { e.preventDefault(); tutupModal(mc.closest('.modal')); return; }

    const mdl = e.target.closest('.modal');
    if (mdl && e.target === mdl) { tutupModal(mdl); return; }

    const tab = e.target.closest('[data-tab]');
    if (tab && tab.closest('[data-ui-tabs]')) {
      e.preventDefault();
      pilihTab(tab.closest('[data-ui-tabs]'), tab.getAttribute('data-tab'));
    }
  });

  d.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape') return;
    tutupSemuaMenu(null);
    if (modalAktif) tutupModal(modalAktif);
  });

  w.addEventListener('resize', function () { clearTimeout(fit._t); fit._t = setTimeout(fit, 120); });
  w.addEventListener('load', fit);
  ready(fit);

  w.UI = {
    __v: '1.0.1',
    ready: ready,
    toast: toast,
    menu: { toggle: toggleMenu, close: function () { tutupSemuaMenu(null); } },
    modal: { open: bukaModal, close: tutupModal },
    tabs: { select: function (host, key) { const h = sel(host); if (h) pilihTab(h, key); } },
    fit: fit
  };
})(window, document);
