/* ============================================================
 * ui-kit / core.js — perilaku UI generik gaya 789 / App Console
 *
 * Sumber kebenaran: diekstrak dari app-console app.js (bagian
 * generik: api, formatter, salin, bukaModal/tutupModal, penampil
 * PDF pdf.js, header tabel beku thead-beku).
 *
 * Berkas ini MANDIRI: tidak bergantung pada variabel global milik
 * app. Konfigurasi lewat window.UIKIT (sebelum core.js dimuat):
 *
 *   window.UIKIT = {
 *     base: '/console',          // path aplikasi (default: pathname tanpa index.html)
 *     token: () => TOKEN,        // fungsi mengembalikan bearer token (opsional)
 *     tokenNama: 'ac_token',     // nama kunci storage untuk fallback token
 *     on401: () => keluarLokal() // dipanggil saat API balas 'belum masuk'
 *   };
 *
 * API yang diekspos: window.UIKIT.api, .esc, .rp, .num, .pendek,
 * .salin, .bukaModal, .tutupModal, .pdfTampil, .pdfJsMuat, .theadBeku.
 * ============================================================ */
(function (w, d) {
  'use strict';
  if (w.UIKIT && w.UIKIT.__v) return;

  var cfg = w.UIKIT || {};
  function CONF(k, def) { return cfg[k] !== undefined ? cfg[k] : def; }

  /* ---------- base / token ---------- */
  var base = CONF('base', d.location.pathname.replace(/\/index\.html$/, '').replace(/\/$/, ''));
  var tokenNama = CONF('tokenNama', 'ac_token');
  function token() {
    if (typeof cfg.token === 'function') return cfg.token();
    try { return w.localStorage.getItem(tokenNama) || w.sessionStorage.getItem(tokenNama) || ''; }
    catch (e) { return ''; }
  }

  /* ---------- formatter ---------- */
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function rp(v) { var n = Number(v); return isNaN(n) ? esc(v) : 'Rp\u00A0' + n.toLocaleString('id-ID', { maximumFractionDigits: 2 }); }
  function num(v) { var n = Number(v); return isNaN(n) ? esc(v) : n.toLocaleString('id-ID', { maximumFractionDigits: 2 }); }
  function pendek(s) { return String(s == null ? '' : s).replace(/^https?:\/\//, '').replace(/\/$/, ''); }

  /* ---------- api ---------- */
  function api(path, opts) {
    opts = opts || {};
    var h = { 'Accept': 'application/json' };
    if (opts.body) h['Content-Type'] = 'application/json';
    var t = token();
    if (t) h['Authorization'] = 'Bearer ' + t;
    return fetch(base + path, {
      method: opts.method || 'GET', headers: h,
      body: opts.body ? JSON.stringify(opts.body) : undefined, credentials: 'same-origin'
    })
      .then(function (r) { return r.json().catch(function () { return { ok: false, error: 'balasan bukan JSON' }; }); })
      .then(function (dd) {
        if (dd && dd.error === 'belum masuk' && !opts.tenang) {
          var f = CONF('on401', null);
          if (f) f();
        }
        return dd;
      });
  }

  /* ---------- salin (clipboard) ---------- */
  function salinManual(teks, beres) {
    var ta = d.createElement('textarea');
    ta.value = teks; ta.style.position = 'fixed'; ta.style.opacity = '0';
    d.body.appendChild(ta); ta.select();
    try { d.execCommand('copy'); } catch (e) { /* abaikan */ }
    ta.remove(); if (beres) beres();
  }
  function salin(teks, tombol) {
    var beres = function () {
      if (tombol) { var t = tombol.textContent; tombol.textContent = 'tersalin ✓'; setTimeout(function () { tombol.textContent = t; }, 1200); }
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(teks).then(beres).catch(function () { salinManual(teks, beres); });
    } else salinManual(teks, beres);
  }

  /* ---------- modal ---------- */
  function bukaModal(judul, isi, lebar) {
    tutupModal();
    var wrap = d.createElement('div');
    wrap.id = 'modalWrap';
    wrap.className = 'modal-overlay';
    wrap.innerHTML =
      '<div class="modal-box' + (lebar === 'pdf' ? ' lebar penuh' : lebar ? ' lebar' : '') +
      '" role="dialog" aria-modal="true" aria-label="' + esc(judul) + '">' +
      '<div class="modal-head"><h3>' + esc(judul) + '</h3>' +
      '<button type="button" class="hamb icon-btn" id="btnTutupModal" aria-label="Tutup">&#10005;</button></div>' +
      '<div class="modal-body">' + isi + '</div></div>';
    d.body.appendChild(wrap);
    wrap.addEventListener('click', function (e) { if (e.target === wrap) tutupModal(); });
    wrap.querySelector('#btnTutupModal').addEventListener('click', tutupModal);
    return wrap;
  }
  function tutupModal() {
    var wrap = d.getElementById('modalWrap');
    if (wrap) wrap.remove();
  }

  /* ---------- penampil PDF (pdf.js) ---------- */
  var PDFJS_DIR = CONF('pdfjsDir', 'assets/vendor/pdfjs/');
  var PDFJS_V = '?v=1';
  var PDFJS_SIAP = null;
  function pdfJsMuat() {
    if (PDFJS_SIAP) return PDFJS_SIAP;
    PDFJS_SIAP = new Promise(function (ok, gagal) {
      if (w.pdfjsLib) { ok(w.pdfjsLib); return; }
      var sc = d.createElement('script');
      sc.src = PDFJS_DIR + 'pdf.min.js' + PDFJS_V;
      sc.onload = function () {
        try { w.pdfjsLib.GlobalWorkerOptions.workerSrc = PDFJS_DIR + 'pdf.worker.min.js' + PDFJS_V; }
        catch (e) { /* abaikan */ }
        ok(w.pdfjsLib);
      };
      sc.onerror = function () { gagal(new Error('gagal memuat pdf.js')); };
      d.head.appendChild(sc);
    });
    return PDFJS_SIAP;
  }

  function pdfTampil(url, wadah, judul) {
    wadah.innerHTML = '<p class="hint">Memuat dokumen…</p>';
    pdfJsMuat()
      .then(function (lib) {
        return fetch(url, { credentials: 'same-origin' })
          .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.arrayBuffer(); })
          .then(function (b) { return lib.getDocument({ data: new Uint8Array(b) }).promise; });
      })
      .then(function (doc) {
        var zoom = { v: 1 };
        var bar = d.createElement('div');
        bar.className = 'pdf-bar';
        bar.innerHTML =
          '<span class="hint">' + doc.numPages + ' halaman' + (judul ? ' · ' + esc(judul) : '') + '</span>' +
          '<span class="aksi-sel">' +
          '<button type="button" class="mini ghost" data-z="-1" title="Perkecil">−</button>' +
          '<span class="hint" data-zlabel title="Ukuran tampilan">100%</span>' +
          '<button type="button" class="mini ghost" data-z="1" title="Perbesar">+</button>' +
          '<a class="mini ghost" href="' + esc(url) + '" target="_blank" rel="noopener" ' +
          'title="Buka dokumen di tab baru (penampil PDF browser)">Buka</a>' +
          '<a class="mini ghost" href="' + esc(url) + '" download>Unduh</a>' +
          '</span>';
        var kanvas = d.createElement('div');
        kanvas.className = 'pdf-kanvas';
        wadah.innerHTML = '';
        wadah.appendChild(bar);
        wadah.appendChild(kanvas);

        /* Halaman dirender MALAS: hanya saat kanvasnya masuk viewport
           (IntersectionObserver). Dokumen besar (DPA puluhan halaman)
           tidak lagi merender semua halaman di awal. */
        var io = null;
        function renderHalaman(c, lebarCss, dpr, lebih) {
          var hal = c.__hal;
          doc.getPage(hal).then(function (pg) {
            if (!c.isConnected) return; // zoom berganti / kanvas dibersihkan
            var dasar = pg.getViewport({ scale: 1 });
            var vp = pg.getViewport({ scale: (lebarCss * dpr * lebih) / dasar.width });
            c.width = Math.round(vp.width);
            c.height = Math.round(vp.height);
            return pg.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise;
          }).catch(function (e) {
            var errEl = d.createElement('div');
            errEl.className = 'alert warn';
            errEl.textContent = 'Halaman ' + hal + ': ' + e.message;
            if (c.parentNode) c.parentNode.replaceChild(errEl, c);
            else c.replaceWith(errEl);
          });
        }
        function gambar() {
          if (io) io.disconnect();
          kanvas.textContent = '';
          var lebarCss = Math.max(240, kanvas.clientWidth || wadah.clientWidth || 320);
          var dpr = Math.min(2, w.devicePixelRatio || 1);
          var lebih = Math.min(zoom.v, 2);
          for (var no = 1; no <= doc.numPages; no++) {
            (function (hal) {
              var c = d.createElement('canvas');
              c.className = 'pdf-hal';
              c.style.width = (zoom.v * 100) + '%';
              c.style.maxWidth = 'none';
              c.style.height = 'auto';
              c.__hal = hal;
              kanvas.appendChild(c);
              if (io) io.observe(c);
              else renderHalaman(c, lebarCss, dpr, lebih); // tanpa IntersectionObserver: render semua
            })(no);
          }
          var lab = bar.querySelector('[data-zlabel]');
          if (lab) lab.textContent = Math.round(zoom.v * 100) + '%';
        }
        if (w.IntersectionObserver) {
          io = new IntersectionObserver(function (entries) {
            entries.forEach(function (en) {
              if (!en.isIntersecting) return;
              io.unobserve(en.target);
              var lebarCss = Math.max(240, kanvas.clientWidth || wadah.clientWidth || 320);
              var dpr = Math.min(2, w.devicePixelRatio || 1);
              renderHalaman(en.target, lebarCss, dpr, Math.min(zoom.v, 2));
            });
          }, { root: kanvas, rootMargin: '400px 0px' });
        }
        Array.prototype.forEach.call(bar.querySelectorAll('[data-z]'), function (b) {
          b.addEventListener('click', function () {
            zoom.v = Math.min(3, Math.max(0.5, zoom.v + Number(b.dataset.z) * 0.25));
            gambar();
          });
        });
        gambar();
      })
      .catch(function (e) {
        wadah.innerHTML =
          '<div class="alert err">Gagal menampilkan PDF: ' + esc(e.message) + '</div>' +
          '<p class="hint">Berkas tetap bisa dibuka lewat tombol <b>Unduh</b> atau ' +
          '<a href="' + esc(url) + '" target="_blank" rel="noopener">tab baru</a>.</p>';
      });
  }

  /* ---------- header tabel beku (thead-beku) ---------- */
  function theadBekuPasang() {
    if (w.__theadBeku) return;
    w.__theadBeku = 1;
    var MAP = new WeakMap();
    var timer = null, rafId = null, rafLast = 0, tampilN = 0;

    function navBawah() { var h = d.querySelector('header'); return h ? h.getBoundingClientRect().bottom : 0; }
    function boleh(ts) { return !ts.closest('.modal-overlay, .modal-box, .modal-body'); }
    function buat(ts) {
      var tabel = ts.querySelector('table');
      if (!tabel || !tabel.tHead || !tabel.tHead.rows.length) return null;
      var box = d.createElement('div');
      box.className = 'thead-beku';
      box.__ts = ts; box.__tabel = tabel;
      var klon = d.createElement('table');
      klon.className = (tabel.className || '') + ' thead-beku-tbl';
      klon.style.tableLayout = 'fixed';
      klon.appendChild(tabel.tHead.cloneNode(true));
      box.appendChild(klon);
      d.body.appendChild(box);
      var f = { ts: ts, tabel: tabel, box: box, klon: klon };
      MAP.set(ts, f);
      return f;
    }
    function samakan(f) {
      var thAsli = f.tabel.tHead.rows[0], thKlon = f.klon.tHead.rows[0];
      var n = Math.min(thAsli.cells.length, thKlon.cells.length), total = 0;
      for (var i = 0; i < n; i++) {
        var ww = Math.round(thAsli.cells[i].getBoundingClientRect().width);
        thKlon.cells[i].style.width = ww + 'px';
        total += ww;
      }
      f.klon.style.width = total + 'px';
      var r = f.ts.getBoundingClientRect();
      f.box.style.left = r.left + 'px';
      f.box.style.width = r.width + 'px';
      f.box.style.top = navBawah() + 'px';
      f.klon.style.transform = 'translateX(' + (-f.ts.scrollLeft) + 'px)';
    }
    function sapu() {
      d.querySelectorAll('.thead-beku').forEach(function (box) {
        var ts = box.__ts;
        var hidup = ts && ts.isConnected && boleh(ts) && box.__tabel === ts.querySelector('table');
        if (!hidup) box.remove();
      });
    }
    function loop(t) {
      rafId = null;
      if (tampilN <= 0) return;
      if (t - rafLast >= 90) { rafLast = t; segarkan(); if (tampilN <= 0) return; }
      rafId = w.requestAnimationFrame(loop);
    }
    function jaga() { if (rafId == null && tampilN > 0 && w.requestAnimationFrame) rafId = w.requestAnimationFrame(loop); }
    function jadwalkan() { if (timer) return; timer = setTimeout(segarkan, 40); }
    function segarkan() {
      timer = null;
      var limit = navBawah();
      tampilN = 0;
      sapu();
      d.querySelectorAll('.tscroll').forEach(function (ts) {
        var tabel = ts.querySelector('table');
        if (!tabel || !tabel.tHead || !tabel.tHead.rows.length || !boleh(ts)) return;
        var f = MAP.get(ts);
        if (!f || !f.box.isConnected || f.tabel !== tabel) {
          if (f && f.box.parentNode) f.box.parentNode.removeChild(f.box);
          f = buat(ts);
          if (!f) return;
        }
        var r = tabel.getBoundingClientRect();
        var tampil = r.width > 0 && r.top < limit && r.bottom > limit + 48;
        f.box.style.display = tampil ? 'block' : 'none';
        if (tampil) { samakan(f); tampilN++; }
      });
      jaga();
    }

    w.addEventListener('scroll', jadwalkan, { passive: true, capture: true });
    w.addEventListener('resize', jadwalkan);
    w.addEventListener('load', jadwalkan);
    w.addEventListener('pageshow', jadwalkan);
    d.addEventListener('visibilitychange', jadwalkan);
    ['wheel', 'touchmove'].forEach(function (ev) { w.addEventListener(ev, jadwalkan, { passive: true }); });
    if (w.MutationObserver) {
      var main = d.querySelector('main');
      if (main) new MutationObserver(jadwalkan).observe(main, { childList: true, subtree: true });
      new MutationObserver(jadwalkan).observe(d.body, { childList: true });
    }
    w.addEventListener('hashchange', function () {
      d.querySelectorAll('.thead-beku').forEach(function (b) { b.style.display = 'none'; });
      jadwalkan();
      setTimeout(function () { sapu(); jaga(); }, 60);
    });
  }

  /* ---------- menu (data-menu-toggle) ---------- */
  function tutupSemuaMenu(kecuali) {
    d.querySelectorAll('[data-menu-toggle]').forEach(function (btn) {
      var pop = d.querySelector(btn.getAttribute('data-menu-toggle'));
      if (!pop || pop === kecuali) return;
      pop.hidden = true;
      btn.setAttribute('aria-expanded', 'false');
    });
  }
  function toggleMenu(btn) {
    var pop = d.querySelector(btn.getAttribute('data-menu-toggle'));
    if (!pop) return;
    var buka = pop.hidden;
    tutupSemuaMenu(pop);
    pop.hidden = !buka;
    btn.setAttribute('aria-expanded', String(buka));
  }

  /* ---------- toast ---------- */
  var gayaToast = false;
  function pasangGayaToast() {
    if (gayaToast || d.querySelector('style[data-ui-toast]')) return;
    gayaToast = true;
    var s = d.createElement('style');
    s.setAttribute('data-ui-toast', '');
    s.textContent =
      '.ui-toast{position:fixed;left:50%;bottom:20px;transform:translateX(-50%);z-index:9999;' +
      'max-width:90vw;padding:10px 14px;border-radius:8px;font:500 14px/1.45 -apple-system,Segoe UI,Roboto,Arial,sans-serif;' +
      'background:#e9f7ee;border:1px solid #b7e0c6;color:#1c6b3a;box-shadow:0 6px 24px rgba(20,30,60,.15);' +
      'opacity:0;pointer-events:none;transition:opacity .18s ease,transform .18s ease}' +
      '.ui-toast.on{opacity:1;transform:translateX(-50%) translateY(-2px)}' +
      '.ui-toast.err{background:#fdecec;border-color:#f3c2c2;color:#a32626}' +
      '.ui-toast.warn{background:#fff7e6;border-color:#f0d9a8;color:#8a5a00}' +
      '.ui-toast .tt{font-weight:700}' ;
    d.head.appendChild(s);
  }
  var toastEl = null, toastTimer = null;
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

  /* ---------- pager & pagerOtomatis ---------- */
  var UKURAN = [10, 20, 50, 100];
  var memoriHalaman = new Map();
  var memoriUkuran = new Map();
  function perPage(nilai) {
    var kunci = 'ui.perPage';
    if (nilai) { try { w.localStorage.setItem(kunci, String(nilai)); } catch (e) {} }
    var v = 0;
    try { v = parseInt(w.localStorage.getItem(kunci), 10); } catch (e) { v = 0; }
    return UKURAN.indexOf(v) >= 0 ? v : 20;
  }
  function pasangGayaPager() {
    if (d.querySelector('style[data-ui-pager]')) return;
    var s = d.createElement('style');
    s.setAttribute('data-ui-pager', '');
    s.textContent =
      '.ui-pager{display:flex;align-items:center;gap:8px;flex-wrap:wrap;padding:9px 14px;' +
      'border-top:1px solid #eef1f7;background:#fbfcff;' +
      'font:12.5px/1.5 -apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;color:#6b7488}' +
      '.ui-pager label{display:inline-flex;align-items:center;gap:5px;margin:0}' +
      '.ui-pager select{font:inherit;padding:3px 6px;border:1px solid #e2e7f0;border-radius:7px;background:#fff;color:#1f2532}' +
      '.ui-pager button{font:inherit;font-weight:600;padding:5px 10px;border-radius:7px;border:1px solid #e2e7f0;' +
      'background:#fff;color:#2563eb;cursor:pointer}' +
      '.ui-pager button:hover:not([disabled]){background:#f2f6ff;border-color:#c7d6f5}' +
      '.ui-pager button[disabled]{color:#a9b1c2;cursor:default;background:#f7f9fd}' +
      '.ui-pager .hal{font-weight:600;color:#1f2532;white-space:nowrap}' +
      '.ui-pager .info{white-space:nowrap}' +
      '.ui-pager .gap{flex:1 1 auto}' +
      '.ui-pager-host{display:block}' ;
    d.head.appendChild(s);
  }
  function pager(host, opt) {
    host = (typeof host === 'string' ? d.querySelector(host) : host);
    if (!host) return;
    opt = opt || {};
    pasangGayaPager();
    var total = Math.max(0, Number(opt.total) || 0);
    var per = UKURAN.indexOf(Number(opt.per)) >= 0 ? Number(opt.per)
      : (opt.key && memoriUkuran.has(opt.key) ? memoriUkuran.get(opt.key) : perPage());
    var jml = Math.max(1, Math.ceil(total / per));
    var awal = opt.page != null ? Number(opt.page)
      : (opt.key && memoriHalaman.has(opt.key) ? memoriHalaman.get(opt.key) : 1);
    var page = Math.min(Math.max(1, awal || 1), jml);
    var a = total ? (page - 1) * per + 1 : 0;
    var b = Math.min(page * per, total);
    var opsi = UKURAN.map(function (n) {
      return '<option value="' + n + '"' + (n === per ? ' selected' : '') + '>' + n + '</option>';
    }).join('');
    var label = opt.label ? ' · ' + esc(String(opt.label)) : '';
    host.innerHTML =
      '<div class="ui-pager">' +
        '<span class="info">' + (total ? a + '–' + b + ' dari ' + total + ' baris' : 'tidak ada baris') + label + '</span>' +
        '<span class="gap"></span>' +
        '<label>Baris <select data-pager-per>' + opsi + '</select></label>' +
        '<button type="button" data-pager-go="' + (page - 1) + '"' + (page <= 1 ? ' disabled' : '') + '>‹ Sebelumnya</button>' +
        '<span class="hal">Hal ' + page + ' / ' + jml + '</span>' +
        '<button type="button" data-pager-go="' + (page + 1) + '"' + (page >= jml ? ' disabled' : '') + '>Berikutnya ›</button>' +
      '</div>';
    if (opt.key) memoriHalaman.set(opt.key, page);
    host.querySelectorAll('[data-pager-go]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var t = parseInt(btn.getAttribute('data-pager-go'), 10);
        if (!isFinite(t)) return;
        var tujuan = Math.min(Math.max(1, t), jml);
        if (opt.key) memoriHalaman.set(opt.key, tujuan);
        if (typeof opt.onPage === 'function') opt.onPage(tujuan, per);
      });
    });
    var selPer = host.querySelector('[data-pager-per]');
    if (selPer) selPer.addEventListener('change', function () {
      var n = perPage(parseInt(selPer.value, 10));
      if (opt.key) { memoriUkuran.set(opt.key, n); memoriHalaman.set(opt.key, 1); }
      if (typeof opt.onPage === 'function') opt.onPage(1, n);
    });
  }
  function pagerOtomatis(root) {
    var akar = (typeof root === 'string' ? d.querySelector(root) : root) || d;
    akar.querySelectorAll('.tscroll').forEach(function (w, idx) {
      var t = w.querySelector('table.compact');
      if (!t || !t.tBodies.length || t.hasAttribute('data-tanpa-pager')) return;
      var tb = t.tBodies[0];
      var baris = Array.prototype.slice.call(tb.rows);
      if (!baris.length) return;
      var host = w.nextElementSibling;
      if (!host || !host.classList || !host.classList.contains('ui-pager-host')) {
        host = d.createElement('div');
        host.className = 'ui-pager-host';
        w.parentNode.insertBefore(host, w.nextSibling);
      }
      var kunci = 'auto:' + idx + ':' + (t.tHead ? t.tHead.textContent.trim().slice(0, 40) : '');
      var per = memoriUkuran.has(kunci) ? memoriUkuran.get(kunci) : perPage();
      var halamanDiminta = memoriHalaman.has(kunci) ? memoriHalaman.get(kunci) : 1;
      var jml = Math.max(1, Math.ceil(baris.length / per));
      var page = Math.min(Math.max(1, halamanDiminta), jml);
      if (baris.length <= per) {
        baris.forEach(function (r) { r.style.display = ''; });
        host.innerHTML = '';
        host.style.display = 'none';
        return;
      }
      host.style.display = '';
      var mulai = (page - 1) * per;
      baris.forEach(function (r, i) { r.style.display = i >= mulai && i < mulai + per ? '' : 'none'; });
      pager(host, {
        total: baris.length, per: per, page: page, key: kunci,
        onPage: function () { pagerOtomatis(akar); }
      });
    });
  }

  /* ---------- modal kompatibel (.modal hidden) ---------- */
  var modalAktif = null;
  function bukaModalLama(target) {
    var m = (typeof target === 'string' ? d.querySelector(target) : target);
    if (!m) return;
    m.classList.remove('hidden');
    modalAktif = m;
    d.body.style.overflow = 'hidden';
    var fokus = m.querySelector('input:not([type=hidden]),select,textarea,button');
    if (fokus) setTimeout(function () { fokus.focus(); }, 30);
  }
  function tutupModalLama(m) {
    m = (typeof m === 'string') ? d.querySelector(m) : (m || (modalAktif && d.getElementById(modalAktif.id)) || d.querySelector('.modal:not(.hidden)'));
    if (!m) return;
    m.classList.add('hidden');
    if (modalAktif === m) modalAktif = null;
    if (!d.querySelector('.modal:not(.hidden)')) d.body.style.overflow = '';
  }

  /* ---------- delegasi global (menu/modal/tab) ---------- */
  d.addEventListener('click', function (e) {
    var btn = e.target.closest('[data-menu-toggle]');
    if (btn) { e.preventDefault(); toggleMenu(btn); return; }
    if (e.target.closest('[data-menu-toggle]') === null && !e.target.closest('.menu-pop')) tutupSemuaMenu(null);
    // klik item menu (link/tombol) di dalam .menu-pop → tutup menu (user telah memilih)
    if (e.target.closest('.menu-pop a, .menu-pop button')) tutupSemuaMenu(null);
    var mo = e.target.closest('[data-modal-open]');
    if (mo) { e.preventDefault(); bukaModalLama(mo.getAttribute('data-modal-open')); return; }
    var mc = e.target.closest('[data-modal-close]');
    if (mc) { e.preventDefault(); tutupModal(mc.closest('.modal')); return; }
    var mdl = e.target.closest('.modal');
    if (mdl && e.target === mdl) { tutupModal(mdl); return; }
  });
  d.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape') return;
    tutupSemuaMenu(null);
    tutupModal();        // modal UIKIT (#modalWrap)
    tutupModalLama();    // modal legacy .modal hidden (mis. sp2d)
  });

  /* ---------- ekspos ---------- */
  w.UIKIT = {
    __v: '1.2.4',
    api: api, esc: esc, rp: rp, num: num, pendek: pendek,
    salin: salin, salinManual: salinManual, bukaModal: bukaModal, tutupModal: tutupModal,
    pdfTampil: pdfTampil, pdfJsMuat: pdfJsMuat,
    theadBekuPasang: theadBekuPasang,
    menu: { toggle: toggleMenu, close: function () { tutupSemuaMenu(null); } },
    modal: { open: bukaModalLama, close: tutupModalLama },
    toast: toast,
    pager: pager,
    pagerOtomatis: pagerOtomatis,
    perPage: perPage
  };
})(window, document);
