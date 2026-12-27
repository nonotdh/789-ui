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

  /* ---------- paginasi tabel: pengganti scroll vertikal ----------
   * Aturan UI 789: tabel TIDAK digulir ke bawah. Kalau barisnya banyak → halaman,
   * ukuran halaman bisa diatur (10/20/50/100), bawaan 20, diingat di localStorage.
   * Sisi tabel hanya digulir mendatar (.tscroll overflow-x).
   *
   *   UI.pager('#pager', { total: 57, per: UI.perPage(), page: 2,
   *                        key: 'sp2d',                // opsional: ingat halaman per tabel
   *                        label: 'cari: xyz',          // opsional
   *                        onPage: (hal, per) => render(hal, per) })
   *
   * Untuk halaman dengan 2+ tabel: beri host berupa ELEMEN (bukan id ganda) dan `key`
   * berbeda per tabel — tiap tabel punya halaman sendiri, preferensi ukuran halaman bersama.
   */
  const UKURAN = [10, 20, 50, 100];
  const memoriHalaman = new Map(); // key -> halaman terakhir
  const memoriUkuran = new Map();  // key -> baris/halaman (khusus tabel itu)
  function perPage(nilai) {
    const kunci = 'ui.perPage';
    if (nilai) { try { localStorage.setItem(kunci, String(nilai)); } catch (e) {} }
    let v = 0;
    try { v = parseInt(localStorage.getItem(kunci), 10); } catch (e) { v = 0; }
    return UKURAN.indexOf(v) >= 0 ? v : 20;
  }

  let gayaPager = false;
  function pasangGayaPager() {
    if (gayaPager || $('style[data-ui-pager]')) return;
    gayaPager = true;
    const s = d.createElement('style');
    s.setAttribute('data-ui-pager', '');
    s.textContent =
      '.ui-pager{display:flex;align-items:center;gap:8px;flex-wrap:wrap;padding:9px 14px;' +
      'border-top:1px solid #eef1f7;background:#fbfcff;' +
      'font:12.5px/1.5 -apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;color:#6b7488}' +
      '.ui-pager .gi{gap:14px}' +
      '.ui-pager .gap{flex:1 1 auto}' +
      '.ui-pager label{display:inline-flex;align-items:center;gap:5px;margin:0}' +
      '.ui-pager select{font:inherit;padding:3px 6px;border:1px solid #e2e7f0;border-radius:7px;background:#fff;color:#1f2532}' +
      '.ui-pager button{font:inherit;font-weight:600;padding:5px 10px;border-radius:7px;border:1px solid #e2e7f0;' +
      'background:#fff;color:#2563eb;cursor:pointer}' +
      '.ui-pager button:hover:not([disabled]){background:#f2f6ff;border-color:#c7d6f5}' +
      '.ui-pager button[disabled]{color:#a9b1c2;cursor:default;background:#f7f9fd}' +
      '.ui-pager .hal{font-weight:600;color:#1f2532;white-space:nowrap}' +
      '.ui-pager .info{white-space:nowrap}';
    d.head.appendChild(s);
  }

  function pager(host, opt) {
    host = sel(host);
    if (!host) return;
    opt = opt || {};
    pasangGayaPager();
    const total = Math.max(0, Number(opt.total) || 0);
    const per = UKURAN.indexOf(Number(opt.per)) >= 0 ? Number(opt.per)
      : (opt.key && memoriUkuran.has(opt.key) ? memoriUkuran.get(opt.key) : perPage());
    const jml = Math.max(1, Math.ceil(total / per));
    const awal = opt.page != null ? Number(opt.page)
      : (opt.key && memoriHalaman.has(opt.key) ? memoriHalaman.get(opt.key) : 1);
    const page = Math.min(Math.max(1, awal || 1), jml);
    const a = total ? (page - 1) * per + 1 : 0;
    const b = Math.min(page * per, total);
    const opsi = UKURAN.map(function (n) {
      return '<option value="' + n + '"' + (n === per ? ' selected' : '') + '>' + n + '</option>';
    }).join('');
    host.innerHTML =
      '<div class="ui-pager">' +
        '<span class="info">' + (total ? a + '–' + b + ' dari ' + total + ' baris' : 'tidak ada baris') +
          (opt.label ? ' · ' + opt.label : '') + '</span>' +
        '<span class="gap"></span>' +
        '<label>Baris <select data-pager-per>' + opsi + '</select></label>' +
        '<button type="button" data-pager-go="' + (page - 1) + '"' + (page <= 1 ? ' disabled' : '') + '>‹ Sebelumnya</button>' +
        '<span class="hal">Hal ' + page + ' / ' + jml + '</span>' +
        '<button type="button" data-pager-go="' + (page + 1) + '"' + (page >= jml ? ' disabled' : '') + '>Berikutnya ›</button>' +
      '</div>';
    // label tidak aman disisipkan mentah: escape
    if (opt.label) {
      const el = $('.info', host);
      if (el) el.textContent = (total ? a + '–' + b + ' dari ' + total + ' baris' : 'tidak ada baris') + ' · ' + String(opt.label);
    }
    if (opt.key) memoriHalaman.set(opt.key, page);
    $$('[data-pager-go]', host).forEach(function (btn) {
      btn.addEventListener('click', function () {
        const t = parseInt(btn.getAttribute('data-pager-go'), 10);
        if (!isFinite(t)) return;
        const tujuan = Math.min(Math.max(1, t), jml);
        if (opt.key) memoriHalaman.set(opt.key, tujuan);
        if (typeof opt.onPage === 'function') opt.onPage(tujuan, per);
      });
    });
    const selPer = $('[data-pager-per]', host);
    if (selPer) selPer.addEventListener('change', function () {
      const n = perPage(parseInt(selPer.value, 10));
      if (opt.key) { memoriUkuran.set(opt.key, n); memoriHalaman.set(opt.key, 1); }
      if (typeof opt.onPage === 'function') opt.onPage(1, n);
    });
  }

  /* Tabel lengkap siap pakai: potong baris + pager sekaligus.
   *   UI.tabel({ host:'#pager-1', tbody:'#tb-1', rows, key:'pd', label,
   *              render: (row, no) => '<tr>…</tr>',
   *              after: (tbody) => { /* pasang handler *\/ } })
   * Halaman dengan 2+ tabel: satu panggilan per tabel, `key` berbeda, host/tbody berbeda.
   */
  function tabel(o) {
    o = o || {};
    const tbody = sel(o.tbody), host = sel(o.host);
    if (!tbody || !host) return;
    const rows = o.rows || [];
    const per = UKURAN.indexOf(Number(o.per)) >= 0 ? Number(o.per)
      : (o.key && memoriUkuran.has(o.key) ? memoriUkuran.get(o.key) : perPage());
    const jml = Math.max(1, Math.ceil(rows.length / per));
    const awal = o.page != null ? Number(o.page)
      : (o.key && memoriHalaman.has(o.key) ? memoriHalaman.get(o.key) : 1);
    const page = Math.min(Math.max(1, awal || 1), jml);
    const mulai = (page - 1) * per;
    tbody.innerHTML = rows.slice(mulai, mulai + per)
      .map(function (r, i) { return typeof o.render === 'function' ? o.render(r, mulai + i) : ''; }).join('');
    if (o.key) memoriHalaman.set(o.key, page);
    if (typeof o.after === 'function') o.after(tbody);
    pager(host, {
      total: rows.length, per: per, page: page, label: o.label,
      onPage: function (hal, perBaru) {
        tabel(Object.assign({}, o, { per: perBaru, page: hal }));
      },
    });
  }

  /* Paginasi otomatis untuk tabel yang dirender sebagai HTML jadi (tanpa memanggil UI.tabel):
   *   UI.pagerOtomatis('#main')
   * Tabel yang barisnya lebih banyak dari ukuran halaman dipotong per halaman (baris lain
   * disembunyikan), pager ditaruh tepat di bawah wadah .tscroll. Baris "belum ada data"
   * (satu baris colspan) tidak diberi pager. `data-tanpa-pager` pada tabel = dilewati.
   */
  function pagerOtomatis(root) {
    const akar = sel(root) || d;
    $$('.tscroll', akar).forEach(function (w, idx) {
      const t = w.querySelector('table.compact');
      if (!t || !t.tBodies.length || t.hasAttribute('data-tanpa-pager')) return;
      const tb = t.tBodies[0];
      const baris = Array.prototype.slice.call(tb.rows);
      if (!baris.length) return;

      let host = w.nextElementSibling;
      if (!host || !host.classList || !host.classList.contains('ui-pager-host')) {
        host = d.createElement('div');
        host.className = 'ui-pager-host';
        w.parentNode.insertBefore(host, w.nextSibling);
      }

      const kunci = 'auto:' + idx + ':' + (t.tHead ? t.tHead.textContent.trim().slice(0, 40) : '');
      const per = memoriUkuran.has(kunci) ? memoriUkuran.get(kunci) : perPage();
      const halamanDiminta = memoriHalaman.has(kunci) ? memoriHalaman.get(kunci) : 1;
      const jml = Math.max(1, Math.ceil(baris.length / per));
      const page = Math.min(Math.max(1, halamanDiminta), jml);

      if (baris.length <= per) {
        baris.forEach(function (r) { r.style.display = ''; });
        host.innerHTML = '';
        host.style.display = 'none';
        return;
      }
      host.style.display = '';
      const mulai = (page - 1) * per;
      baris.forEach(function (r, i) { r.style.display = i >= mulai && i < mulai + per ? '' : 'none'; });
      pager(host, {
        total: baris.length, per: per, page: page, key: kunci,
        onPage: function () { pagerOtomatis(akar); },
      });
    });
  }

  /* ---------- header tabel melayang di bawah header aplikasi ----------
   * `th{position:sticky}` TIDAK bisa menempel ke viewport karena `.tscroll`
   * (overflow-x:auto) adalah scroll container: sticky-nya mengacu ke wadah itu yang
   * tidak pernah digulir ke bawah. Karena itu judul kolom "dibekukan" dengan klon
   * thead berposisi fixed di bawah header aplikasi, lebarnya disalin dari tabel asli
   * dan digeser mengikuti scrollLeft tabel.
   *
   * UI.stickyHead() dipanggil: muat, resize, scroll, dan tiap kali tabel digambar ulang.
   */
  const kepala = new WeakMap(); // wadah .tscroll -> { bar, tabel }
  const semuaBar = new Set();   // SEMUA klon yang masih menempel di body
  // Buang klon yatim: tabel asalnya sudah tidak ada di DOM (mis. pindah modul via hash,
  // #main digambar ulang). Tanpa ini header tabel halaman sebelumnya tetap terkunci di layar.
  function bersihkanBar() {
    semuaBar.forEach(function (bar) {
      const t = bar.__tabel;
      if (!bar.isConnected || !t || !t.isConnected || !t.closest('.tscroll')) {
        bar.remove();
        semuaBar.delete(bar);
      }
    });
  }
  function tinggiHeader() {
    const h = $('header') || $('.topbar');
    return h ? Math.round(h.getBoundingClientRect().height) : 0;
  }

  let gayaKepala = false;
  function pasangGayaKepala() {
    if (gayaKepala || $('style[data-ui-thead]')) return;
    gayaKepala = true;
    const s = d.createElement('style');
    s.setAttribute('data-ui-thead', '');
    s.textContent =
      '.ui-thead{position:fixed;z-index:35;overflow:hidden;background:#f7f9fd;' +
      'border-bottom:1px solid #e6ecf6;box-shadow:0 3px 8px -4px rgba(16,24,40,.28)}' +
      '.ui-thead table.compact{margin:0;table-layout:fixed}' +
      '.ui-thead table.compact th{box-shadow:none}';
    d.head.appendChild(s);
  }

  function stickyHead() {
    bersihkanBar();
    const daftar = $$('.tscroll');
    if (!daftar.length) return;
    pasangGayaKepala();
    const batas = tinggiHeader();
    daftar.forEach(function (w) {
      const t = w.querySelector('table.compact');
      let st = kepala.get(w);
      if (!t || !t.tHead || !t.tHead.rows.length) {
        if (st) { st.bar.remove(); semuaBar.delete(st.bar); kepala.delete(w); }
        return;
      }
      if (!st || st.tabel !== t || !st.bar.isConnected) {
        if (st) { st.bar.remove(); semuaBar.delete(st.bar); }
        const bar = d.createElement('div');
        bar.className = 'ui-thead';
        bar.__tabel = t;
        const tb = d.createElement('table');
        tb.className = t.className;
        tb.appendChild(t.tHead.cloneNode(true));
        bar.appendChild(tb);
        bar.style.display = 'none';
        d.body.appendChild(bar);
        semuaBar.add(bar);
        st = { bar: bar, tabel: t };
        kepala.set(w, st);
      }
      const r = w.getBoundingClientRect();
      const hr = t.tHead.getBoundingClientRect();
      const tampil = hr.top < batas && r.bottom > batas + 28;
      st.bar.style.display = tampil ? 'block' : 'none';
      if (!tampil) return;
      const tb = st.bar.firstChild;
      st.bar.style.top = batas + 'px';
      st.bar.style.left = Math.round(r.left) + 'px';
      st.bar.style.width = w.clientWidth + 'px';
      st.bar.style.height = Math.round(hr.height) + 'px';
      tb.style.width = Math.round(t.getBoundingClientRect().width) + 'px';
      tb.style.transform = 'translateX(' + (-w.scrollLeft) + 'px)';
      const asal = $$('th', t.tHead), salin = $$('th', tb.tHead);
      salin.forEach(function (th, i) {
        if (asal[i]) th.style.width = Math.round(asal[i].getBoundingClientRect().width) + 'px';
      });
    });
  }

  let rafKepala = 0;
  function jadwalKepala() {
    if (rafKepala) return;
    rafKepala = requestAnimationFrame(function () { rafKepala = 0; stickyHead(); });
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
      'opacity:0;pointer-events:none;transition:opacity .18s ease,transform .18s ease}' +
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

  /* judul kolom tabel dibekukan di bawah header aplikasi */
  w.addEventListener('scroll', jadwalKepala, { passive: true });
  w.addEventListener('resize', jadwalKepala);
  d.addEventListener('scroll', jadwalKepala, { passive: true, capture: true }); // geser mendatar di .tscroll
  new MutationObserver(jadwalKepala).observe(d.body, { childList: true, subtree: true });
  ready(function () { stickyHead(); setTimeout(stickyHead, 120); });

  w.UI = {
    __v: '1.4.0',
    ready: ready,
    toast: toast,
    pager: pager,
    tabel: tabel,
    pagerOtomatis: pagerOtomatis,
    perPage: perPage,
    menu: { toggle: toggleMenu, close: function () { tutupSemuaMenu(null); } },
    modal: { open: bukaModal, close: tutupModal },
    tabs: { select: function (host, key) { const h = sel(host); if (h) pilihTab(h, key); } },
    fit: fit,
    stickyHead: stickyHead
  };
})(window, document);
