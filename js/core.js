/* core.js — utilitas bersama, ikon SVG, klien API (POST text/plain tanpa preflight,
   ulang otomatis untuk baca & SERVER_BUSY), mode demo, sesi, dan poller.
   Dipakai oleh tv.js, panitia.js, admin.js. */
(function (w) {
  'use strict';
  var CFG = w.CONFIG || {};
  var VERSI = '1.0.5';

  /* ---------- Utilitas ---------- */
  var U = {
    $: function (s, r) { return (r || document).querySelector(s); },
    $$: function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); },
    esc: function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); },
    debounce: function (fn, ms) { var t; return function () { var a = arguments, s = this; clearTimeout(t); t = setTimeout(function () { fn.apply(s, a); }, ms); }; },
    jeda: function (ms) { return new Promise(function (ok) { setTimeout(ok, ms); }); },
    uid: function () { return Date.now().toString(36) + Math.random().toString(36).slice(2, 10); },
    hashData: function (d) { var s = JSON.stringify(d), h = 5381; for (var i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0; return h; },
    jamSekarang: function () { var d = new Date(); return ('0' + d.getHours()).slice(-2) + '.' + ('0' + d.getMinutes()).slice(-2); },
    menitSekarang: function () { var d = new Date(); return d.getHours() * 60 + d.getMinutes() + d.getSeconds() / 60; },
    menit: function (jj) { var m = String(jj || '').match(/(\d{1,2})[:.](\d{2})/); return m ? (+m[1]) * 60 + (+m[2]) : 0; },
    normHp: function (raw) { var s = String(raw || '').replace(/[^\d+]/g, '').replace(/^\+/, '').replace(/\D/g, ''); if (s.indexOf('62') === 0) s = '0' + s.slice(2); else if (s.indexOf('8') === 0) s = '0' + s; return s; },
    hpValid: function (s) { return /^08\d{8,11}$/.test(s); },
    formatHp: function (raw) { var d = String(raw || '').replace(/[^\d+]/g, ''); var plus = d.charAt(0) === '+'; d = d.replace(/\D/g, '').slice(0, 15); var g = d.match(/.{1,4}/g) || []; return (plus ? '+' : '') + g.join(' '); },
    sensor: function (hp) { var d = String(hp || '').replace(/\D/g, ''); if (d.length < 6) return d; var s = Math.floor((d.length - 3) / 2), m = d.slice(0, s) + '***' + d.slice(s + 3); return m.match(/.{1,4}/g).join(' '); },
    persen: function (a, b) { return b ? Math.round(a / b * 100) : 0; },
    terapkanAksen: function (hex) {
      if (!/^#[0-9a-f]{6}$/i.test(hex || '')) return;
      var r = parseInt(hex.slice(1, 3), 16), g = parseInt(hex.slice(3, 5), 16), b = parseInt(hex.slice(5, 7), 16);
      var gelap = function (f) { return '#' + [r, g, b].map(function (x) { return ('0' + Math.round(x * f).toString(16)).slice(-2); }).join(''); };
      var tint = '#' + [r, g, b].map(function (x) { return ('0' + Math.round(x + (255 - x) * .88).toString(16)).slice(-2); }).join('');
      var s = document.documentElement.style; s.setProperty('--aksen', hex); s.setProperty('--aksen-hover', gelap(.9)); s.setProperty('--aksen-tint', tint);
    },
    /* Perkecil foto di browser sebelum diunggah (sisi terpanjang maks, JPEG). */
    fotoKecil: function (file, maks, png) {
      return new Promise(function (ok, gagal) {
        if (!file || !/^image\//.test(file.type)) return gagal(new Error('Pilih berkas gambar (JPG/PNG).'));
        var fr = new FileReader();
        fr.onerror = function () { gagal(new Error('Gagal membaca gambar.')); };
        fr.onload = function () {
          var img = new Image();
          img.onerror = function () { gagal(new Error('Format gambar tidak didukung.')); };
          img.onload = function () {
            var s = Math.min(1, (maks || 1200) / Math.max(img.width, img.height)), c = document.createElement('canvas');
            c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
            var x = c.getContext('2d'); if (!png) { x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); }
            x.drawImage(img, 0, 0, c.width, c.height);
            ok(png ? c.toDataURL('image/png') : c.toDataURL('image/jpeg', .84));
          };
          img.src = fr.result;
        };
        fr.readAsDataURL(file);
      });
    }
  };

  /* ---------- Ikon (garis 1.75px, gaya Lucide) ---------- */
  var P = {
    check: '<path d="M20 6 9 17l-5-5"/>', x: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>', plus: '<path d="M5 12h14"/><path d="M12 5v14"/>', minus: '<path d="M5 12h14"/>',
    kanan: '<path d="M5 12h14"/><path d="m12 5 7 7-7 7"/>', kiri: '<path d="m12 19-7-7 7-7"/><path d="M19 12H5"/>',
    naik: '<path d="m18 15-6-6-6 6"/>', turun: '<path d="m6 9 6 6 6-6"/>',
    tv: '<rect width="20" height="14" x="2" y="3" rx="2"/><path d="M8 21h8"/><path d="M12 17v4"/>',
    piala: '<path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6"/><path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18"/><path d="M4 22h16"/><path d="M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22"/><path d="M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22"/><path d="M18 2H6v7a6 6 0 0 0 12 0V2Z"/>',
    kendali: '<line x1="4" x2="4" y1="21" y2="14"/><line x1="4" x2="4" y1="10" y2="3"/><line x1="12" x2="12" y1="21" y2="12"/><line x1="12" x2="12" y1="8" y2="3"/><line x1="20" x2="20" y1="21" y2="16"/><line x1="20" x2="20" y1="12" y2="3"/><line x1="2" x2="6" y1="14" y2="14"/><line x1="10" x2="14" y1="8" y2="8"/><line x1="18" x2="22" y1="16" y2="16"/>',
    input: '<path d="M12 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.4 2.6a1 1 0 0 1 3 3l-9 9a2 2 0 0 1-.85.5l-2.87.84a.5.5 0 0 1-.62-.62l.84-2.87a2 2 0 0 1 .5-.85z"/>',
    pensil: '<path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/>',
    batal: '<circle cx="12" cy="12" r="10"/><path d="m15 9-6 6"/><path d="m9 9 6 6"/>',
    pulih: '<path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/>',
    cari: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
    hadiah: '<rect x="3" y="8" width="18" height="4" rx="1"/><path d="M12 8v13"/><path d="M19 12v7a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-7"/><path d="M7.5 8a2.5 2.5 0 0 1 0-5A4.8 8 0 0 1 12 8a4.8 8 0 0 1 4.5-5 2.5 2.5 0 0 1 0 5"/>',
    mahkota: '<path d="M11.56 3.27a.5.5 0 0 1 .88 0l2.95 5.6a1 1 0 0 0 1.52.3l4.27-3.67a.5.5 0 0 1 .8.52l-2.83 10.25a1 1 0 0 1-.96.73H5.81a1 1 0 0 1-.96-.73L2.02 6.02a.5.5 0 0 1 .8-.52l4.27 3.67a1 1 0 0 0 1.52-.3z"/><path d="M5 21h14"/>',
    jampasir: '<path d="M5 22h14"/><path d="M5 2h14"/><path d="M17 22v-4.17a2 2 0 0 0-.59-1.42L12 12l-4.41 4.41A2 2 0 0 0 7 17.83V22"/><path d="M7 2v4.17a2 2 0 0 0 .59 1.42L12 12l4.41-4.41A2 2 0 0 0 17 6.17V2"/>',
    jam: '<circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>',
    putar: '<polygon points="6 3 20 12 6 21 6 3"/>',
    toko: '<path d="m2 7 4.41-4.41A2 2 0 0 1 7.83 2h8.34a2 2 0 0 1 1.42.59L22 7"/><path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8"/><path d="M15 22v-4a2 2 0 0 0-2-2h-2a2 2 0 0 0-2 2v4"/><path d="M2 7h20"/><path d="M22 7v3a2 2 0 0 1-2 2a2.7 2.7 0 0 1-1.6-.6.7.7 0 0 0-.8 0A2.7 2.7 0 0 1 16 12a2.7 2.7 0 0 1-1.6-.6.7.7 0 0 0-.8 0A2.7 2.7 0 0 1 12 12a2.7 2.7 0 0 1-1.6-.6.7.7 0 0 0-.8 0A2.7 2.7 0 0 1 8 12a2.7 2.7 0 0 1-1.6-.6.7.7 0 0 0-.8 0A2.7 2.7 0 0 1 4 12a2 2 0 0 1-2-2V7"/>',
    kalender: '<rect width="18" height="18" x="3" y="4" rx="2"/><path d="M16 2v4"/><path d="M8 2v4"/><path d="M3 10h18"/>',
    setelan: '<path d="M20 7h-9"/><path d="M14 17H5"/><circle cx="17" cy="17" r="3"/><circle cx="7" cy="7" r="3"/>',
    kunci: '<rect width="18" height="11" x="3" y="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
    kunciPin: '<path d="m15.5 7.5 2.3 2.3a1 1 0 0 0 1.4 0l2.1-2.1a1 1 0 0 0 0-1.4L19 4"/><path d="m21 2-9.6 9.6"/><circle cx="7.5" cy="15.5" r="5.5"/>',
    unduh: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" x2="12" y1="15" y2="3"/>',
    unggah: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" x2="12" y1="3" y2="15"/>',
    geser: '<circle cx="9" cy="12" r="1"/><circle cx="9" cy="5" r="1"/><circle cx="9" cy="19" r="1"/><circle cx="15" cy="12" r="1"/><circle cx="15" cy="5" r="1"/><circle cx="15" cy="19" r="1"/>',
    sampah: '<path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/>',
    luar: '<path d="M15 3h6v6"/><path d="M10 14 21 3"/><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>',
    keluar: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" x2="9" y1="12" y2="12"/>',
    hapusKiri: '<path d="M10 5a2 2 0 0 0-1.34.52l-6.33 5.74a1 1 0 0 0 0 1.48l6.33 5.74A2 2 0 0 0 10 19h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2z"/><path d="m12 9 6 6"/><path d="m18 9-6 6"/>',
    offline: '<path d="M12 20h.01"/><path d="M8.5 16.43a5 5 0 0 1 7 0"/><path d="M5 12.86a10 10 0 0 1 5.17-2.69"/><path d="M19 12.86a10 10 0 0 0-2-1.52"/><path d="M2 8.82a15 15 0 0 1 4.18-2.64"/><path d="M22 8.82a15 15 0 0 0-11.29-3.76"/><path d="m2 2 20 20"/>',
    centang: '<circle cx="12" cy="12" r="10"/><path d="m9 12 2 2 4-4"/>',
    awas: '<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3"/><path d="M12 9v4"/><path d="M12 17h.01"/>',
    segar: '<path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8"/><path d="M21 3v5h-5"/><path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16"/><path d="M8 16H3v5"/>',
    gambar: '<rect width="18" height="18" x="3" y="3" rx="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.09-3.09a2 2 0 0 0-2.82 0L6 21"/>',
    excel: '<path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/><path d="M14 2v4a2 2 0 0 0 2 2h4"/><path d="M8 13h2"/><path d="M14 13h2"/><path d="M8 17h2"/><path d="M14 17h2"/>',
    cetak: '<path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><path d="M6 9V3a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v6"/><rect x="6" y="14" width="12" height="8" rx="1"/>',
    layarPenuh: '<path d="M8 3H5a2 2 0 0 0-2 2v3"/><path d="M21 8V5a2 2 0 0 0-2-2h-3"/><path d="M3 16v3a2 2 0 0 0 2 2h3"/><path d="M16 21h3a2 2 0 0 0 2-2v-3"/>',
    database: '<ellipse cx="12" cy="5" rx="9" ry="3"/><path d="M3 5v14a9 3 0 0 0 18 0V5"/><path d="M3 12a9 3 0 0 0 18 0"/>',
    info: '<circle cx="12" cy="12" r="10"/><path d="M12 16v-4"/><path d="M12 8h.01"/>',
    pengguna: '<path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>',
    hp: '<rect width="14" height="20" x="5" y="2" rx="2"/><path d="M12 18h.01"/>',
    menu: '<line x1="4" x2="20" y1="12" y2="12"/><line x1="4" x2="20" y1="6" y2="6"/><line x1="4" x2="20" y1="18" y2="18"/>'
  };
  U.ikon = function (n, kelas) { return '<svg class="ikon ' + (kelas || '') + '" viewBox="0 0 24 24" aria-hidden="true">' + (P[n] || '') + '</svg>'; };

  /* ---------- Toast & dialog ---------- */
  U.toast = function (pesan, jenis, ms) {
    var wadah = U.$('.toast-wadah'); if (!wadah) { wadah = document.createElement('div'); wadah.className = 'toast-wadah'; wadah.setAttribute('role', 'status'); wadah.setAttribute('aria-live', 'polite'); document.body.appendChild(wadah); }
    var t = document.createElement('div'); t.className = 'toast ' + (jenis || '');
    t.innerHTML = U.ikon(jenis === 'bad' ? 'awas' : jenis === 'ok' ? 'centang' : jenis === 'warn' ? 'offline' : 'info') + '<span></span>';
    t.lastChild.textContent = pesan; wadah.appendChild(t);
    setTimeout(function () { t.style.transition = 'opacity .3s'; t.style.opacity = '0'; setTimeout(function () { t.remove(); }, 320); }, ms || 3200);
  };
  /* Dialog serbaguna. o: {judul, isi(html), ikon, jenisIkon, ya, tidak, bahaya, bawah, siapkan(el), saatYa(el)→Promise|false} */
  U.dialog = function (o) {
    return new Promise(function (selesai) {
      var lapis = document.createElement('div'); lapis.className = 'lapis' + (o.bawah ? ' bawah' : '');
      lapis.innerHTML = '<div class="dialog" role="dialog" aria-modal="true">' +
        (o.ikon ? '<div class="dialog-ikon ' + (o.jenisIkon || '') + '">' + U.ikon(o.ikon) + '</div>' : '') +
        (o.judul ? '<h3></h3>' : '') + '<div class="dialog-isi">' + (o.isi || '') + '</div>' +
        '<div class="aksi' + (o.tidak === false ? ' satu' : '') + '">' + (o.tidak === false ? '' : '<button class="btn" type="button" data-x>' + U.esc(o.tidak || 'Batal') + '</button>') +
        '<button class="btn ' + (o.bahaya ? 'bahaya' : 'utama') + '" type="button" data-ya>' + U.esc(o.ya || 'Ya') + '</button></div></div>';
      if (o.judul) U.$('h3', lapis).textContent = o.judul;
      document.body.appendChild(lapis);
      var dlg = U.$('.dialog', lapis), ya = U.$('[data-ya]', lapis), sebelum = document.activeElement;
      var tutup = function (hasil) { document.removeEventListener('keydown', kunci); lapis.remove(); try { sebelum && sebelum.focus(); } catch (e) { } selesai(hasil); };
      var kunci = function (e) { if (e.key === 'Escape') tutup(false); };
      document.addEventListener('keydown', kunci);
      lapis.addEventListener('click', function (e) { if (e.target === lapis) tutup(false); });
      var bx = U.$('[data-x]', lapis); if (bx) bx.onclick = function () { tutup(false); };
      ya.onclick = function () {
        if (!o.saatYa) return tutup(true);
        var r = o.saatYa(dlg);
        if (r === false) return;
        if (r && r.then) { ya.setAttribute('aria-busy', 'true'); r.then(function (v) { if (v === false) { ya.removeAttribute('aria-busy'); return; } tutup(v === undefined ? true : v); }, function () { ya.removeAttribute('aria-busy'); }); }
        else tutup(r === undefined ? true : r);
      };
      if (o.siapkan) o.siapkan(dlg, tutup);
      setTimeout(function () { var f = U.$('input', dlg) || ya; f.focus(); }, 30);
    });
  };
  U.tampilSalah = function (form, fields) {
    U.$$('.pesan-salah', form).forEach(function (e) { e.textContent = ''; });
    U.$$('.input.salah', form).forEach(function (e) { e.classList.remove('salah'); });
    Object.keys(fields || {}).forEach(function (k) {
      var inp = U.$('[name="' + k + '"]', form), m = U.$('[data-salah="' + k + '"]', form);
      if (inp) inp.classList.add('salah'); if (m) m.textContent = fields[k];
    });
  };

  /* ---------- Klien API ---------- */
  function ApiError(code, message, fields) { this.code = code || 'SERVER'; this.message = message || 'Terjadi kesalahan.'; this.fields = fields || null; }
  ApiError.prototype = Object.create(Error.prototype);
  var BACA = { 'ping': 1, 'layar.state': 1, 'boot': 1, 'batch': 1, 'migrasi.pindai': 1 };
  var urlDemo = /[?&]demo=1/.test(location.search);
  var API = {
    demo: !CFG.GAS_API_URL || /XXXX|TEMPEL/.test(CFG.GAS_API_URL) || urlDemo,
    token: '', putus: false, lastMs: 0, saatToken: null, saatAuthHabis: null,
    siap: function () {
      if (!this.demo) return Promise.resolve();
      if (w.Demo) return Promise.resolve();
      var muat = function (src) { return new Promise(function (ok, gagal) { var s = document.createElement('script'); s.src = src + '?v=' + VERSI; s.onload = ok; s.onerror = function () { gagal(new Error('Gagal memuat ' + src)); }; document.head.appendChild(s); }); };
      return muat('js/logika.js').then(function () { return muat('js/demo.js'); });
    },
    panggil: function (action, payload, o) {
      o = o || {};
      var self = this, req = { action: action, token: this.token, payload: payload ? JSON.parse(JSON.stringify(payload)) : {} };
      if (o.sesudah) req.payload._sesudah = o.sesudah;
      return this._kirim(req, o, 0).then(function (res) {
        if (res.tokenBaru) { self.token = res.tokenBaru; if (self.saatToken) self.saatToken(res.tokenBaru); }
        if (res.ms != null) self.lastMs = res.ms; if (res.v) self.versiServer = res.v;
        if (!res.ok) {
          var er = res.error || {};
          if (er.code === 'AUTH_REQUIRED' && action !== 'auth.login' && self.saatAuthHabis) self.saatAuthHabis(er.message);
          throw new ApiError(er.code, er.message, er.fields);
        }
        return o.lengkap ? res : res.data;
      }, function (err) { throw err instanceof ApiError ? err : new ApiError('JARINGAN', (err && err.message) || 'Koneksi gagal.'); });
    },
    _kirim: function (req, o, coba) {
      var self = this;
      if (this.demo) return U.jeda(90 + Math.random() * 90).then(function () { self.putus = false; return w.Demo.post(req); });
      var ctrl = w.AbortController ? new AbortController() : null;
      var batas = setTimeout(function () { if (ctrl) ctrl.abort(); }, o.batasMs || 30000);
      var bolehUlang = BACA[req.action] || o.bolehUlang;
      return fetch(CFG.GAS_API_URL, {
        method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' },   // simple request: tanpa preflight CORS
        body: JSON.stringify(req), redirect: 'follow', signal: ctrl ? ctrl.signal : undefined, cache: 'no-store'
      }).then(function (r) { clearTimeout(batas); if (!r.ok) throw new Error('HTTP ' + r.status); return r.text(); })
        .then(function (t) { try { return JSON.parse(t); } catch (e) { throw new Error('Respons server bukan JSON. Periksa URL /exec dan akses "Siapa saja".'); } })
        .then(function (res) {
          self.putus = false;
          if (!res.ok && res.error && res.error.code === 'SERVER_BUSY' && coba < 2) return U.jeda(700 * (coba + 1)).then(function () { return self._kirim(req, o, coba + 1); });
          return res;
        }, function (err) {
          clearTimeout(batas);
          if (bolehUlang && coba < 2 && !o.tanpaUlang) return U.jeda(600 * (coba + 1)).then(function () { return self._kirim(req, o, coba + 1); });
          self.putus = true;
          throw new ApiError('JARINGAN', err && err.name === 'AbortError' ? 'Server tidak merespons (batas waktu). Coba lagi.' : 'Tidak dapat terhubung ke server. Periksa internet.');
        });
    },
    hangatkan: function (lingkup) {
      if (this.demo) return;
      try { var k = 'warm_' + lingkup, t = +sessionStorage.getItem(k) || 0; if (Date.now() - t < 240000) return; sessionStorage.setItem(k, Date.now()); fetch(CFG.GAS_API_URL + '?w=' + lingkup, { mode: 'no-cors' }).catch(function () { }); } catch (e) { }
    }
  };

  /* ---------- Sesi login per aplikasi ---------- */
  function Sesi(app) { this.k = 'undian31_' + app; }
  Sesi.prototype.token = function () { try { return localStorage.getItem(this.k + '_token') || ''; } catch (e) { return ''; } };
  Sesi.prototype.simpan = function (t) { try { localStorage.setItem(this.k + '_token', t); } catch (e) { } API.token = t; };
  Sesi.prototype.boot = function () { try { return JSON.parse(sessionStorage.getItem(this.k + '_boot') || 'null'); } catch (e) { return null; } };
  Sesi.prototype.simpanBoot = function (b) { try { sessionStorage.setItem(this.k + '_boot', JSON.stringify(b)); } catch (e) { } };
  Sesi.prototype.hapus = function () { try { localStorage.removeItem(this.k + '_token'); sessionStorage.removeItem(this.k + '_boot'); } catch (e) { } API.token = ''; };

  /* ---------- Poller berurutan (tidak tumpang tindih, berhenti saat tab tersembunyi) ---------- */
  function Poller(fn, ms) { this.fn = fn; this.ms = ms; this.t = null; this.jalan = false; this.sibuk = false; var self = this; document.addEventListener('visibilitychange', function () { if (!document.hidden && self.jalan) self.sekarang(); }); }
  Poller.prototype.mulai = function () { this.jalan = true; this.sekarang(); };
  Poller.prototype.berhenti = function () { this.jalan = false; clearTimeout(this.t); };
  Poller.prototype.sekarang = function () {
    var self = this; clearTimeout(this.t);
    if (!this.jalan || this.sibuk) return;
    if (document.hidden && !this.selaluJalan) { this.t = setTimeout(function () { self.sekarang(); }, this.ms * 3); return; }
    this.sibuk = true;
    Promise.resolve().then(function () { return self.fn(); }).catch(function () { }).then(function () {
      self.sibuk = false; if (self.jalan) self.t = setTimeout(function () { self.sekarang(); }, self.ms);
    });
  };

  w.U = U; w.API = API; w.ApiError = ApiError; w.Sesi = Sesi; w.Poller = Poller; w.APP_VERSI = VERSI;
})(window);
