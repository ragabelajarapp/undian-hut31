/* demo.js — adaptor MODE DEMO: menjalankan logika.js (salinan Logika.gs) di browser
   dengan database localStorage. Dipakai bila GAS_API_URL di config.js masih kosong.
   Data demo dibagi antar-tab di browser yang sama (TV + panitia + admin bisa dicoba bersamaan). */
(function (w) {
  'use strict';
  var KUNCI = 'undian31_demo_db';
  var PIN_DEMO = { admin: '111111', operator: '222222', 'toko:T1': '333331', 'toko:T2': '333332', 'toko:T3': '333333', 'toko:T4': '333334' };
  var clone = function (o) { return JSON.parse(JSON.stringify(o)); };
  var S = null, kotor = false;

  function seed() {
    var t = {}; Object.keys(CC.KOLOM).forEach(function (k) { t[k] = []; });
    t.Toko = clone(CC.SEED.toko); t.Hadiah = clone(CC.SEED.hadiah); t.Rundown = clone(CC.SEED.rundown);
    Object.keys(CC.DEF).forEach(function (k) { t.Pengaturan.push({ id: k, nilai: k === 'sesiAktif' ? CC.SEED.rundown[0].id : CC.DEF[k], keterangan: '' }); });
    return { tabel: t, versi: 'd' + Date.now().toString(36), pin: clone(PIN_DEMO), rev: {} };
  }
  function muat() { try { var d = JSON.parse(localStorage.getItem(KUNCI) || 'null'); if (d && d.tabel && d.pin) return d; } catch (e) { } return seed(); }
  function simpan() {
    if (S.tabel.Log.length > 150) S.tabel.Log = S.tabel.Log.slice(-150);
    try { localStorage.setItem(KUNCI, JSON.stringify(S)); }
    catch (e) { throw galat('VALIDATION', 'Penyimpanan browser penuh (mode demo). Hapus beberapa foto atau reset data demo.'); }
  }
  function galat(code, msg, fields) { var e = new Error(msg); e.code = code; if (fields) e.fields = fields; return e; }
  var pad = function (n) { return (n < 10 ? '0' : '') + n; };

  var db = {
    all: function (t) { return S.tabel[t] || []; },
    get: function (t, id) { var l = S.tabel[t] || []; for (var i = 0; i < l.length; i++) if (String(l[i].id) === String(id)) return l[i]; return null; },
    insert: function (t, rows) { rows.forEach(function (r) { S.tabel[t].push(r); }); kotor = true; },
    update: function (t, id, patch) { var r = db.get(t, id); if (!r) throw galat('VALIDATION', 'Data ' + id + ' tidak ditemukan.'); Object.keys(patch).forEach(function (k) { r[k] = patch[k]; }); kotor = true; },
    replaceAll: function (t, rows) { S.tabel[t] = rows.slice(); kotor = true; }
  };
  var enc = function (o) { return btoa(unescape(encodeURIComponent(JSON.stringify(o)))); };
  var dec = function (s) { return JSON.parse(decodeURIComponent(escape(atob(s)))); };

  CC.env = {
    server: false, versiApp: '1.0.5-demo', db: db, galat: galat,
    now: function () { var d = new Date(); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes()) + ':' + pad(d.getSeconds()); },
    uuid: function () { return (Date.now().toString(36) + Math.random().toString(36).slice(2, 10)).slice(-12); },
    versi: function () { return S.versi; },
    lock: function (fn) {
      var cadangan = JSON.stringify(S);
      try { var r = fn(); if (kotor) { S.versi = 'd' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5); simpan(); kotor = false; } return r; }
      catch (e) { S = JSON.parse(cadangan); kotor = false; throw e; }
    },
    buatToken: function (k) { var now = Date.now(); return enc({ k: k, i: now, x: now + 18 * 3600e3 }) + '.demo'; },
    verifikasiToken: function (t) {
      try {
        var p = dec(String(t || '').split('.')[0]);
        if (!p.k || p.x < Date.now() || p.i < (S.rev[p.k] || 0)) return null;
        var toko = p.k.indexOf('toko:') === 0; return { kunci: p.k, peran: toko ? 'toko' : p.k, tokoId: toko ? p.k.slice(5) : '' };
      } catch (e) { return null; }
    },
    cekPin: function (pin) { pin = String(pin || ''); var c = null; Object.keys(S.pin).forEach(function (k) { if (S.pin[k] === pin) c = k; }); return c; },
    setPin: function (peran, pin) {
      pin = String(pin || '').replace(/\D/g, '');
      if (pin.length !== 6) throw galat('VALIDATION', 'PIN harus 6 digit angka.', { pin: '6 digit' });
      Object.keys(S.pin).forEach(function (k) { if (k !== peran && S.pin[k] === pin) throw galat('VALIDATION', 'PIN ini sudah dipakai peran lain. Pilih PIN berbeda.', { pin: 'Sudah dipakai' }); });
      S.pin[peran] = pin; S.rev[peran] = Date.now(); kotor = true;
    },
    infoPin: function () { var o = {}; Object.keys(S.pin).forEach(function (k) { o[k] = true; }); return o; },
    simpanFoto: function (dataUrl) { return dataUrl; },            // demo: foto disimpan sebagai data URL
    hapusFoto: function () { },
    fotoUrl: function (id) { return id && String(id).indexOf('data:') === 0 ? id : ''; },
    bersihkanCache: function () { },
    redaksi: function (x) { return x; }
  };

  function jalankan(req) {
    var a = CC.A[req.action];
    if (!a) return { ok: false, error: { code: 'VALIDATION', message: req.action === 'migrasi.pindai' || req.action === 'migrasi.impor' ? 'Impor spreadsheet hanya tersedia setelah backend Apps Script terpasang.' : 'Aksi tidak dikenal.' } };
    return CC.handle(req);
  }
  w.Demo = {
    PIN: PIN_DEMO,
    post: function (req) {
      var t0 = Date.now(); S = muat(); kotor = false; var res;
      if (req.action === 'batch') {
        res = { ok: true, data: ((req.payload && req.payload.calls) || []).slice(0, 10).map(function (c) { var a = CC.A[c.action]; return !a || a.tulis ? { ok: false, error: { code: 'VALIDATION', message: 'Batch hanya untuk aksi baca.' } } : jalankan({ action: c.action, token: req.token, payload: c.payload || {} }); }) };
      } else {
        var sesudah = req.payload && req.payload._sesudah; if (sesudah) delete req.payload._sesudah;
        res = jalankan(req);
        if (res.ok && sesudah) {
          var tok = res.tokenBaru || (res.data && res.data.token) || req.token;
          res.sesudah = sesudah.slice(0, 6).map(function (c) { return jalankan({ action: c[0], token: tok, payload: c[1] || {} }); });
        }
      }
      if (kotor) { try { simpan(); } catch (e) { } kotor = false; }
      res.ms = Date.now() - t0; res.v = CC.env.versiApp;
      return JSON.parse(JSON.stringify(res));
    },
    reset: function () { localStorage.removeItem(KUNCI); }
  };
})(window);
