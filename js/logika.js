/* SALINAN OTOMATIS dari backend/Logika.gs — jangan diedit di sini (jalankan tools/build.sh). */
/* =====================================================================
 * Logika.gs — Aturan bisnis undian (murni). Berkas yang SAMA disalin ke
 * frontend/js/logika.js untuk mode demo. Hanya memakai CC.env.* :
 *   db.all/get/insert/update/replaceAll · now · uuid · versi · galat ·
 *   verifikasiToken · buatToken · cekPin · setPin · infoPin ·
 *   simpanFoto · hapusFoto · fotoUrl · bersihkanCache
 * ===================================================================== */
var CC = (typeof CC === 'object' && CC) ? CC : {};
CC.A = CC.A || {};

CC.KOLOM = {
  Pengaturan: ['id', 'nilai', 'keterangan'],
  Toko: ['id', 'nama', 'urutan', 'aktif'],
  Hadiah: ['id', 'nama', 'kategori', 'fotoId', 'aktif', 'diubah'],
  Rundown: ['id', 'urutan', 'tipe', 'judul', 'tokoId', 'hadiahId', 'kuota', 'durasi', 'catatan'],
  Pemenang: ['id', 'waktu', 'rundownId', 'hadiah', 'toko', 'asalToko', 'nama', 'hp', 'hpSensor', 'oleh', 'status', 'diperbarui', 'cid', 'uji'],
  Log: ['id', 'waktu', 'peran', 'aksi', 'detail']
};
CC.TIPE = ['Pembukaan', 'Undian', 'Jeda', 'Grand Prize', 'Penutup'];
CC.KATEGORI = ['Reguler', 'Grand Prize'];
CC.MODE = ['auto', 'sambutan', 'jeda', 'rekap'];
CC.DEF = {
  namaAcara: 'HUT ke-31 Koperasi Karya Bersama',
  judulLayar: 'Undian Hadiah HUT ke-31',
  tanggal: '', jamMulai: '09:00', aksen: '#FFCA28',
  logoKiri: '', logoKanan: '', sesiAktif: '', modeLayar: 'auto', modeUji: '0',
  animasi: '1'     // '1' = hitung mundur 3-2-1 + kartu Selamat di TV; '0' = pemenang langsung tampil di daftar
};

/* ---------- Data awal (draft rundown dari panitia) ---------- */
CC.SEED = (function () {
  var toko = [['T1', 'Toko Kreo'], ['T2', 'Toko Jombang'], ['T3', 'Toko Saidi'], ['T4', 'Toko Cipulir']];
  var reg = [['H01', 'Pisau Set'], ['H02', 'Kipas Portabel'], ['H03', 'Teflon'], ['H04', 'Setrika'], ['H05', 'Teko Listrik'], ['H06', 'Blender'], ['H07', 'Dispenser']];
  var gp = [['H08', 'Kompor 2 Tungku', 10], ['H09', 'Kipas Angin', 5], ['H10', 'Kulkas', 5], ['H11', 'TV', 5]];
  var sesiToko = [['T1', 3, 5], ['T2', 2, 3], ['T3', 1, 2], ['T4', 4, 7]];   // [toko, pemenang per hadiah, menit]
  var r = [], n = 0;
  var tambah = function (tipe, judul, tokoId, hadiahId, kuota, durasi, catatan) {
    n++; r.push({ id: 'R' + (n < 10 ? '0' : '') + n, urutan: n, tipe: tipe, judul: judul, tokoId: tokoId || '', hadiahId: hadiahId || '', kuota: kuota || 0, durasi: durasi, catatan: catatan || '' });
  };
  tambah('Pembukaan', 'Pembukaan oleh MC & penjelasan aturan undian', '', '', 0, 10, '');
  tambah('Pembukaan', 'Sambutan', '', '', 0, 5, '');
  sesiToko.forEach(function (s, i) {
    reg.forEach(function (h) { tambah('Undian', h[1], s[0], h[0], s[1], s[2], ''); });
    if (i < sesiToko.length - 1) tambah('Jeda', 'Games & Hiburan', '', '', 0, 10, 'Jeda antar toko');
  });
  tambah('Jeda', 'Istirahat & Ishoma', '', '', 0, 106, 'Salat dzuhur & makan — sesuaikan jam sesuai kebutuhan');
  gp.forEach(function (g, i) { tambah('Grand Prize', g[1] + (i === gp.length - 1 ? ' (puncak acara)' : ''), '', g[0], 1, g[2], 'Diundi dari semua toko'); });
  tambah('Penutup', 'Penutupan', '', '', 0, 5, '');
  return {
    toko: toko.map(function (t, i) { return { id: t[0], nama: t[1], urutan: i + 1, aktif: '1' }; }),
    hadiah: reg.map(function (h) { return { id: h[0], nama: h[1], kategori: 'Reguler', fotoId: '', aktif: '1', diubah: '' }; })
      .concat(gp.map(function (g) { return { id: g[0], nama: g[1], kategori: 'Grand Prize', fotoId: '', aktif: '1', diubah: '' }; })),
    rundown: r
  };
})();

/* ---------- Utilitas ---------- */
CC.u = {
  str: function (v) { return v === null || v === undefined ? '' : String(v).trim(); },
  num: function (v, d) { var n = Number(v); return isFinite(n) && String(v).trim() !== '' ? n : (d || 0); },
  aktif: function (v) { return !(v === '0' || v === 0 || v === false || String(v).toUpperCase() === 'FALSE'); },
  normHp: function (raw) {
    var s = String(raw || '').replace(/[^\d+]/g, '').replace(/^\+/, '').replace(/\D/g, '');
    if (s.indexOf('62') === 0) s = '0' + s.slice(2); else if (s.indexOf('8') === 0) s = '0' + s;
    return s;
  },
  hpValid: function (s) { return /^08\d{8,11}$/.test(s); },
  sensor: function (hp) {
    var d = String(hp || '').replace(/\D/g, '');
    if (d.length < 6) return d;
    var s = Math.floor((d.length - 3) / 2), m = d.slice(0, s) + '***' + d.slice(s + 3);
    return m.match(/.{1,4}/g).join(' ');
  },
  menit: function (hhmm) { var m = String(hhmm || '09:00').match(/(\d{1,2})[:.](\d{2})/); return m ? (+m[1]) * 60 + (+m[2]) : 540; },
  jam: function (mnt) { mnt = ((Math.round(mnt) % 1440) + 1440) % 1440; var h = Math.floor(mnt / 60), m = mnt % 60; return (h < 10 ? '0' : '') + h + '.' + (m < 10 ? '0' : '') + m; },
  urut: function (a, b) { return CC.u.num(a.urutan) - CC.u.num(b.urutan); },
  isUndian: function (tipe) { return tipe === 'Undian' || tipe === 'Grand Prize'; }
};
function galatL_(code, msg, fields) { throw CC.env.galat(code, msg, fields); }

/* ---------- Pengambil data ---------- */
CC.setelan = function () {
  var o = {}; Object.keys(CC.DEF).forEach(function (k) { o[k] = CC.DEF[k]; });
  CC.env.db.all('Pengaturan').forEach(function (r) { if (r.id) o[r.id] = CC.u.str(r.nilai); });
  return o;
};
CC.setSetelan = function (patch) {
  Object.keys(patch).forEach(function (k) {
    var v = patch[k] === null || patch[k] === undefined ? '' : String(patch[k]);
    if (CC.env.db.get('Pengaturan', k)) CC.env.db.update('Pengaturan', k, { nilai: v });
    else CC.env.db.insert('Pengaturan', [{ id: k, nilai: v, keterangan: '' }]);
  });
};
CC.peta = function (tab) { var m = {}; CC.env.db.all(tab).forEach(function (r) { m[String(r.id)] = r; }); return m; };
CC.jadwal = function (set) {
  var rows = CC.env.db.all('Rundown').slice().sort(CC.u.urut), t = CC.u.menit(set.jamMulai);
  return rows.map(function (r, i) {
    var d = Math.max(0, CC.u.num(r.durasi, 0));
    var o = { id: String(r.id), urutan: i + 1, tipe: CC.u.str(r.tipe) || 'Undian', judul: CC.u.str(r.judul), tokoId: CC.u.str(r.tokoId), hadiahId: CC.u.str(r.hadiahId),
      kuota: CC.u.num(r.kuota, 0), durasi: d, catatan: CC.u.str(r.catatan), mulai: CC.u.jam(t), selesai: CC.u.jam(t + d), mMulai: t, mSelesai: t + d };
    t += d; return o;
  });
};
CC.aktifIdx = function (set, jd) {
  for (var i = 0; i < jd.length; i++) if (jd[i].id === set.sesiAktif) return i;
  return jd.length ? 0 : -1;
};
CC.pemenangAktif = function () { return CC.env.db.all('Pemenang').filter(function (w) { return w.status !== 'Dibatalkan'; }); };
function urutWaktu_(a, b) { return String(a.waktu) < String(b.waktu) ? -1 : String(a.waktu) > String(b.waktu) ? 1 : 0; }

/* Label sesi untuk ditampilkan: "Toko Kreo · Pisau Set" atau "Grand Prize · Kulkas". */
function labelSesi_(r, tk, hd) {
  if (!r) return '';
  var h = hd[r.hadiahId], t = tk[r.tokoId];
  if (r.tipe === 'Undian') return (t ? t.nama : 'Toko') + ' · ' + (h ? h.nama : r.judul);
  if (r.tipe === 'Grand Prize') return 'Grand Prize · ' + (h ? h.nama : r.judul);
  return r.judul;
}

/* ---------- Boot: semua data untuk satu peran (1 panggilan) ---------- */
CC.bangunBoot = function (me) {
  var set = CC.setelan(), jd = CC.jadwal(set), tk = CC.peta('Toko'), hd = CC.peta('Hadiah');
  var idx = CC.aktifIdx(set, jd), aktifId = idx >= 0 ? jd[idx].id : '';
  var semuaW = CC.env.db.all('Pemenang').slice().sort(urutWaktu_);
  var hitung = {}; semuaW.forEach(function (w) { if (w.status !== 'Dibatalkan') hitung[w.rundownId] = (hitung[w.rundownId] || 0) + 1; });
  var rundown = jd.map(function (r, i) {
    var h = hd[r.hadiahId], t = tk[r.tokoId];
    return { id: r.id, urutan: r.urutan, tipe: r.tipe, judul: r.judul, tokoId: r.tokoId, toko: t ? t.nama : '', hadiahId: r.hadiahId,
      hadiah: h ? h.nama : '', foto: h ? CC.env.fotoUrl(h.fotoId) : '', kuota: r.kuota, durasi: r.durasi, catatan: r.catatan,
      mulai: r.mulai, selesai: r.selesai, jumlah: hitung[r.id] || 0, label: labelSesi_(r, tk, hd),
      status: i < idx ? 'selesai' : i === idx ? 'aktif' : 'berikut' };
  });
  var staf = me.peran === 'admin' || me.peran === 'operator';
  var namaTokoSaya = me.tokoId && tk[me.tokoId] ? tk[me.tokoId].nama : '';
  var pemenang = semuaW.filter(function (w) {
    return staf || w.toko === namaTokoSaya || w.rundownId === aktifId;
  }).map(function (w) {
    var milik = w.oleh === me.kunci;
    return { id: w.id, waktu: w.waktu, rundownId: w.rundownId, hadiah: w.hadiah, toko: w.toko, asalToko: w.asalToko, nama: w.nama,
      hp: staf || milik ? w.hp : '', hpSensor: w.hpSensor, oleh: staf ? w.oleh : (milik ? 'saya' : ''), milik: milik, status: w.status, uji: w.uji === '1' };
  });
  var out = {
    v: CC.env.versi(),
    me: { kunci: me.kunci, peran: me.peran, tokoId: me.tokoId, tokoNama: namaTokoSaya },
    acara: { namaAcara: set.namaAcara, judulLayar: set.judulLayar, tanggal: set.tanggal, jamMulai: set.jamMulai, aksen: set.aksen, animasi: set.animasi !== '0',
      logoKiri: CC.env.fotoUrl(set.logoKiri), logoKanan: CC.env.fotoUrl(set.logoKanan) },
    toko: CC.env.db.all('Toko').slice().sort(CC.u.urut).map(function (t) { return { id: String(t.id), nama: t.nama, aktif: CC.u.aktif(t.aktif) }; }),
    hadiah: CC.env.db.all('Hadiah').map(function (h) { return { id: String(h.id), nama: h.nama, kategori: h.kategori, foto: CC.env.fotoUrl(h.fotoId), aktif: CC.u.aktif(h.aktif) }; }),
    rundown: rundown, sesiAktif: aktifId, modeLayar: set.modeLayar, modeUji: set.modeUji === '1',
    pemenang: pemenang
  };
  if (me.peran === 'admin') out.pin = CC.env.infoPin();
  return out;
};

/* ---------- Status layar TV (publik, nomor HP selalu tersensor) ---------- */
CC.bangunLayar = function () {
  var set = CC.setelan(), jd = CC.jadwal(set), tk = CC.peta('Toko'), hd = CC.peta('Hadiah');
  var idx = CC.aktifIdx(set, jd), aktif = idx >= 0 ? jd[idx] : null;
  var semua = CC.pemenangAktif().slice().sort(urutWaktu_);
  var wPer = {}; semua.forEach(function (w) { (wPer[w.rundownId] = wPer[w.rundownId] || []).push(w); });
  var pub = function (w, i) { return { id: w.id, no: i + 1, nama: w.nama, hp: w.hp ? CC.u.sensor(w.hp) : w.hpSensor, hadiah: w.hadiah, asal: w.asalToko, toko: w.toko }; };
  var info = function (r) {
    if (!r) return null;
    var h = hd[r.hadiahId], t = tk[r.tokoId];
    return { id: r.id, urutan: r.urutan, tipe: r.tipe, judul: r.judul, toko: t ? t.nama : '', hadiah: h ? h.nama : '', foto: h ? CC.env.fotoUrl(h.fotoId) : '',
      kuota: r.kuota, mulai: r.mulai, selesai: r.selesai, label: labelSesi_(r, tk, hd) };
  };
  var mode = 'sambutan';
  if (set.modeLayar && set.modeLayar !== 'auto') mode = set.modeLayar;
  else if (aktif) mode = aktif.tipe === 'Undian' ? 'sesi' : aktif.tipe === 'Grand Prize' ? 'grand' : aktif.tipe === 'Jeda' ? 'jeda' : 'sambutan';
  var out = {
    v: CC.env.versi(), mode: mode, modeLayar: set.modeLayar,
    acara: { namaAcara: set.namaAcara, judulLayar: set.judulLayar, tanggal: set.tanggal, aksen: set.aksen, animasi: set.animasi !== '0',
      logoKiri: CC.env.fotoUrl(set.logoKiri), logoKanan: CC.env.fotoUrl(set.logoKanan) },
    sesi: null, berikut: null, berikutUndian: null, recap: null, rekap: null,
    foto: CC.env.db.all('Hadiah').map(function (h) { return CC.env.fotoUrl(h.fotoId); }).filter(String)
  };
  // 10 pemenang terbaru dari SEMUA sesi undian: agar layar tetap bisa menampilkan pemenang yang masuk
  // tepat sebelum operator pindah sesi (layar belum sempat melihatnya di sesi aktif).
  var rdPeta = {}; jd.forEach(function (r) { rdPeta[r.id] = r; });
  out.baru = semua.slice(-10).map(function (w) {
    var r = rdPeta[w.rundownId]; if (!r || !CC.u.isUndian(r.tipe)) return null;
    return { w: pub(w, (wPer[r.id] || []).indexOf(w)), sesi: info(r) };
  }).filter(Boolean);
  if (aktif) {
    out.sesi = info(aktif);
    out.sesi.pemenang = (wPer[aktif.id] || []).map(pub);
    out.sesi.pertama = idx === 0; out.sesi.terakhir = idx === jd.length - 1;
    out.berikut = info(jd[idx + 1]);
    for (var j = idx + 1; j < jd.length; j++) if (CC.u.isUndian(jd[j].tipe)) { out.berikutUndian = info(jd[j]); break; }
  }
  if (mode === 'jeda' && aktif) {
    var tokoSebelum = '';
    for (var k = idx - 1; k >= 0; k--) if (jd[k].tipe === 'Undian') { tokoSebelum = jd[k].tokoId; break; }
    if (tokoSebelum) {
      var daftar = [];
      jd.forEach(function (r) { if (r.tipe === 'Undian' && r.tokoId === tokoSebelum) (wPer[r.id] || []).forEach(function (w) { daftar.push(w); }); });
      out.recap = { toko: tk[tokoSebelum] ? tk[tokoSebelum].nama : '', pemenang: daftar.map(pub) };
    }
  }
  if (mode === 'rekap') {
    var grand = [], perToko = {};
    jd.forEach(function (r) {
      (wPer[r.id] || []).forEach(function (w) {
        if (r.tipe === 'Grand Prize') grand.push(pub(w, grand.length));
        else if (r.tipe === 'Undian') { var nm = tk[r.tokoId] ? tk[r.tokoId].nama : 'Toko'; (perToko[nm] = perToko[nm] || []).push(pub(w, 0)); }
      });
    });
    out.rekap = { grand: grand, toko: CC.env.db.all('Toko').slice().sort(CC.u.urut).map(function (t) { return { toko: t.nama, pemenang: perToko[t.nama] || [] }; }) };
  }
  return out;
};

/* ---------- Pencatatan log ---------- */
function logL_(ctx, aksi, detail) {
  CC.env.db.insert('Log', [{ id: CC.env.uuid(), waktu: CC.env.now(), peran: ctx.me ? ctx.me.kunci : 'publik', aksi: aksi, detail: String(detail || '').slice(0, 300) }]);
}
function cekNama_(v) { var n = CC.u.str(v).replace(/\s+/g, ' '); if (n.length < 2 || n.length > 60) galatL_('VALIDATION', 'Nama wajib diisi, 2–60 karakter.', { nama: 'Nama wajib diisi, 2–60 karakter' }); return n; }
function cekHp_(v) { var h = CC.u.normHp(v); if (!CC.u.hpValid(h)) galatL_('VALIDATION', 'No. HP harus 10–13 digit dan diawali 08.', { hp: 'No. HP harus 10–13 digit dan diawali 08' }); return h; }
function staf_(ctx) { return ctx.me.peran === 'admin' || ctx.me.peran === 'operator'; }
/* Panitia toko hanya boleh mengoreksi entri TERAKHIR miliknya pada sesi yang masih aktif. */
function bolehKoreksi_(ctx, w, set, jd) {
  if (staf_(ctx)) return true;
  if (w.oleh !== ctx.me.kunci) return false;
  var idx = CC.aktifIdx(set, jd); if (idx < 0 || jd[idx].id !== w.rundownId) return false;
  var milik = CC.env.db.all('Pemenang').filter(function (x) { return x.oleh === ctx.me.kunci && x.rundownId === w.rundownId; }).sort(urutWaktu_);
  return milik.length && milik[milik.length - 1].id === w.id;
}

/* ---------- Registry aksi ---------- */
function aksiL_(nama, def) { CC.A[nama] = def; }
var SEMUA_PERAN = ['admin', 'operator', 'toko'], STAF = ['admin', 'operator'], ADMIN = ['admin'];

aksiL_('ping', { publik: true, fn: function () { return { versi: CC.env.versiApp, waktu: CC.env.now() }; } });
aksiL_('layar.state', { publik: true, versiCek: true, fn: function () { return CC.bangunLayar(); } });

aksiL_('auth.login', { publik: true, fn: function (ctx, p) {
  var peran = CC.env.cekPin(p.pin);
  if (!peran) galatL_('PIN_SALAH', 'PIN salah. Periksa lagi 6 digit PIN Anda.');
  if (peran.indexOf('toko:') === 0) { var t = CC.env.db.get('Toko', peran.slice(5)); if (!t || !CC.u.aktif(t.aktif)) galatL_('PIN_SALAH', 'Toko untuk PIN ini sudah tidak aktif.'); }
  if (p.khusus === 'admin' && peran !== 'admin') galatL_('FORBIDDEN', 'Halaman ini khusus admin. Gunakan PIN admin.');
  var toko = peran.indexOf('toko:') === 0;
  ctx.me = { kunci: peran, peran: toko ? 'toko' : peran, tokoId: toko ? peran.slice(5) : '' };
  logL_(ctx, 'auth.login', 'Masuk');
  return { token: CC.env.buatToken(peran), me: ctx.me };
} });

aksiL_('boot', { roles: SEMUA_PERAN, versiCek: true, fn: function (ctx) { return CC.bangunBoot(ctx.me); } });

aksiL_('pemenang.tambah', { roles: SEMUA_PERAN, tulis: true, fn: function (ctx, p) {
  var set = CC.setelan(), jd = CC.jadwal(set), tk = CC.peta('Toko'), hd = CC.peta('Hadiah');
  var cid = CC.u.str(p.cid).slice(0, 40);
  if (cid) {                                                  // idempoten: kiriman ulang (sinyal putus) tidak tercatat dua kali
    var ada = CC.env.db.all('Pemenang').filter(function (w) { return w.cid === cid; })[0];
    if (ada) return { ulang: true, pemenang: { id: ada.id, nama: ada.nama, hpSensor: ada.hpSensor, hadiah: ada.hadiah, toko: ada.toko } };
  }
  var idx = CC.aktifIdx(set, jd), r = null;
  jd.forEach(function (x) { if (x.id === String(p.rundownId)) r = x; });
  if (!r) galatL_('VALIDATION', 'Sesi tidak ditemukan. Muat ulang aplikasi.');
  if (idx < 0 || jd[idx].id !== r.id) galatL_('SESI_BERUBAH', 'Sesi ini sudah tidak aktif. Operator sudah pindah ke sesi lain.');
  if (!CC.u.isUndian(r.tipe)) galatL_('VALIDATION', 'Sesi aktif bukan sesi undian.');
  if (ctx.me.peran === 'toko') {
    if (r.tipe === 'Grand Prize') galatL_('FORBIDDEN', 'Grand prize hanya diinput oleh operator utama.');
    if (r.tokoId !== ctx.me.tokoId) galatL_('FORBIDDEN', 'Sesi aktif bukan milik toko Anda.');
  }
  var nama = cekNama_(p.nama), hp = cekHp_(p.hp);
  var terisi = CC.pemenangAktif().filter(function (w) { return w.rundownId === r.id; }).length;
  if (terisi >= r.kuota) galatL_('KUOTA_PENUH', 'Kuota sesi ini sudah penuh (' + r.kuota + ' pemenang).');
  var asal = '';
  if (r.tipe === 'Grand Prize') {
    var at = tk[String(p.asalTokoId || '')];
    if (!at) galatL_('VALIDATION', 'Pilih asal toko pemenang.', { asalToko: 'Wajib dipilih' });
    asal = at.nama;
  }
  var h = hd[r.hadiahId], now = CC.env.now();
  var w = { id: CC.env.uuid(), waktu: now, rundownId: r.id, hadiah: h ? h.nama : r.judul, toko: r.tipe === 'Grand Prize' ? 'Grand Prize' : (tk[r.tokoId] ? tk[r.tokoId].nama : ''),
    asalToko: asal, nama: nama, hp: hp, hpSensor: CC.u.sensor(hp), oleh: ctx.me.kunci, status: 'Tampil', diperbarui: now, cid: cid, uji: set.modeUji === '1' ? '1' : '' };
  CC.env.db.insert('Pemenang', [w]);
  logL_(ctx, 'pemenang.tambah', w.nama + ' · ' + w.hadiah + ' · ' + w.toko);
  return { pemenang: { id: w.id, nama: w.nama, hpSensor: w.hpSensor, hadiah: w.hadiah, toko: w.toko, asalToko: w.asalToko } };
} });

aksiL_('pemenang.ubah', { roles: SEMUA_PERAN, tulis: true, fn: function (ctx, p) {
  var set = CC.setelan(), jd = CC.jadwal(set), w = CC.env.db.get('Pemenang', p.id);
  if (!w) galatL_('VALIDATION', 'Data pemenang tidak ditemukan.');
  if (!bolehKoreksi_(ctx, w, set, jd)) galatL_('FORBIDDEN', 'Anda hanya bisa mengoreksi entri terakhir milik Anda di sesi yang sedang aktif.');
  var patch = { nama: cekNama_(p.nama), diperbarui: CC.env.now() };
  if (CC.u.str(p.hp)) { patch.hp = cekHp_(p.hp); patch.hpSensor = CC.u.sensor(patch.hp); }
  if (p.asalTokoId !== undefined && w.toko === 'Grand Prize') { var at = CC.env.db.get('Toko', p.asalTokoId); if (at) patch.asalToko = at.nama; }
  CC.env.db.update('Pemenang', w.id, patch);
  logL_(ctx, 'pemenang.ubah', patch.nama + ' · ' + w.hadiah);
  return { id: w.id };
} });

aksiL_('pemenang.batal', { roles: SEMUA_PERAN, tulis: true, fn: function (ctx, p) {
  var set = CC.setelan(), jd = CC.jadwal(set), w = CC.env.db.get('Pemenang', p.id);
  if (!w) galatL_('VALIDATION', 'Data pemenang tidak ditemukan.');
  if (w.status === 'Dibatalkan') return { id: w.id };
  if (!bolehKoreksi_(ctx, w, set, jd)) galatL_('FORBIDDEN', 'Anda hanya bisa membatalkan entri terakhir milik Anda di sesi yang sedang aktif.');
  CC.env.db.update('Pemenang', w.id, { status: 'Dibatalkan', diperbarui: CC.env.now() });
  logL_(ctx, 'pemenang.batal', w.nama + ' · ' + w.hadiah);
  return { id: w.id };
} });

aksiL_('pemenang.pulihkan', { roles: STAF, tulis: true, fn: function (ctx, p) {
  var set = CC.setelan(), jd = CC.jadwal(set), w = CC.env.db.get('Pemenang', p.id), r = null;
  if (!w) galatL_('VALIDATION', 'Data pemenang tidak ditemukan.');
  jd.forEach(function (x) { if (x.id === w.rundownId) r = x; });
  var terisi = CC.pemenangAktif().filter(function (x) { return x.rundownId === w.rundownId; }).length;
  if (r && terisi >= r.kuota) galatL_('KUOTA_PENUH', 'Kuota sesi itu sudah penuh. Batalkan pemenang lain dulu.');
  CC.env.db.update('Pemenang', w.id, { status: 'Tampil', diperbarui: CC.env.now() });
  logL_(ctx, 'pemenang.pulihkan', w.nama + ' · ' + w.hadiah);
  return { id: w.id };
} });

aksiL_('sesi.pindah', { roles: STAF, tulis: true, fn: function (ctx, p) {
  var set = CC.setelan(), jd = CC.jadwal(set), idx = CC.aktifIdx(set, jd), baru = idx;
  if (!jd.length) galatL_('VALIDATION', 'Rundown masih kosong.');
  if (p.ke) { jd.forEach(function (x, i) { if (x.id === String(p.ke)) baru = i; }); }
  else baru = Math.max(0, Math.min(jd.length - 1, idx + (Number(p.arah) < 0 ? -1 : 1)));
  CC.setSetelan({ sesiAktif: jd[baru].id, modeLayar: 'auto' });
  logL_(ctx, 'sesi.pindah', labelSesi_(jd[baru], CC.peta('Toko'), CC.peta('Hadiah')));
  return { sesiAktif: jd[baru].id };
} });

aksiL_('layar.mode', { roles: STAF, tulis: true, fn: function (ctx, p) {
  if (CC.MODE.indexOf(p.mode) < 0) galatL_('VALIDATION', 'Mode layar tidak dikenal.');
  CC.setSetelan({ modeLayar: p.mode });
  logL_(ctx, 'layar.mode', p.mode);
  return { modeLayar: p.mode };
} });

aksiL_('hadiah.simpan', { roles: ADMIN, tulis: true,
  pra: function (ctx, p) { if (p.foto) p._fotoId = CC.env.simpanFoto(p.foto, 'hadiah-' + CC.u.str(p.nama).slice(0, 30), 'foto'); delete p.foto; return p; },
  fn: function (ctx, p) {
    var nama = CC.u.str(p.nama); if (nama.length < 2 || nama.length > 60) galatL_('VALIDATION', 'Nama hadiah wajib diisi, 2–60 karakter.', { nama: 'Wajib diisi' });
    var kat = CC.KATEGORI.indexOf(p.kategori) >= 0 ? p.kategori : 'Reguler', now = CC.env.now();
    var ada = p.id ? CC.env.db.get('Hadiah', p.id) : null;
    if (ada) {
      var patch = { nama: nama, kategori: kat, aktif: p.aktif === false ? '0' : '1', diubah: now };
      if (p._fotoId) { CC.env.hapusFoto(ada.fotoId); patch.fotoId = p._fotoId; }
      if (p.hapusFoto && !p._fotoId) { CC.env.hapusFoto(ada.fotoId); patch.fotoId = ''; }
      CC.env.db.update('Hadiah', ada.id, patch);
      logL_(ctx, 'hadiah.ubah', nama); return { id: ada.id };
    }
    var id = 'H' + CC.env.uuid().slice(0, 6).toUpperCase();
    CC.env.db.insert('Hadiah', [{ id: id, nama: nama, kategori: kat, fotoId: p._fotoId || '', aktif: '1', diubah: now }]);
    logL_(ctx, 'hadiah.tambah', nama); return { id: id };
  } });

aksiL_('rundown.simpan', { roles: ADMIN, tulis: true, fn: function (ctx, p) {
  var tk = CC.peta('Toko'), hd = CC.peta('Hadiah'), rows = (p.rows || []).slice(0, 200), lama = CC.peta('Rundown'), pakai = {};
  if (!rows.length) galatL_('VALIDATION', 'Rundown tidak boleh kosong.');
  var jamMulai = CC.u.str(p.jamMulai); if (jamMulai && !/^\d{1,2}[:.]\d{2}$/.test(jamMulai)) galatL_('VALIDATION', 'Format jam mulai harus JJ:MM, mis. 09:00.');
  var baru = rows.map(function (r, i) {
    var no = 'Baris ' + (i + 1) + ': ', tipe = CC.TIPE.indexOf(r.tipe) >= 0 ? r.tipe : galatL_('VALIDATION', no + 'tipe tidak dikenal.');
    var durasi = Math.round(CC.u.num(r.durasi, 0)); if (durasi < 0 || durasi > 600) galatL_('VALIDATION', no + 'durasi harus 0–600 menit.');
    var o = { id: CC.u.str(r.id) && lama[r.id] ? String(r.id) : 'R' + CC.env.uuid().slice(0, 6).toUpperCase(), urutan: i + 1, tipe: tipe,
      judul: CC.u.str(r.judul).slice(0, 80), tokoId: '', hadiahId: '', kuota: 0, durasi: durasi, catatan: CC.u.str(r.catatan).slice(0, 150) };
    if (tipe === 'Undian') { if (!tk[r.tokoId]) galatL_('VALIDATION', no + 'pilih toko.'); o.tokoId = String(r.tokoId); }
    if (CC.u.isUndian(tipe)) {
      if (!hd[r.hadiahId]) galatL_('VALIDATION', no + 'pilih hadiah.');
      o.hadiahId = String(r.hadiahId);
      o.kuota = Math.round(CC.u.num(r.kuota, 0)); if (o.kuota < 1 || o.kuota > 50) galatL_('VALIDATION', no + 'jumlah pemenang harus 1–50.');
      if (!o.judul) o.judul = hd[r.hadiahId].nama;
    }
    if (!o.judul) galatL_('VALIDATION', no + 'nama acara wajib diisi.');
    pakai[o.id] = o; return o;
  });
  CC.pemenangAktif().forEach(function (w) {
    var b = pakai[w.rundownId];
    if (!b && lama[w.rundownId]) galatL_('VALIDATION', 'Baris "' + lama[w.rundownId].judul + '" sudah punya pemenang, tidak bisa dihapus.');
    if (b && !CC.u.isUndian(b.tipe)) galatL_('VALIDATION', 'Baris "' + b.judul + '" sudah punya pemenang, tipenya tidak bisa diubah.');
  });
  CC.env.db.replaceAll('Rundown', baru);
  var set = CC.setelan(), patch = {};
  if (jamMulai) patch.jamMulai = jamMulai.replace('.', ':');
  if (!pakai[set.sesiAktif]) patch.sesiAktif = baru[0].id;
  if (Object.keys(patch).length) CC.setSetelan(patch);
  logL_(ctx, 'rundown.simpan', baru.length + ' baris');
  return { jumlah: baru.length };
} });

aksiL_('rundown.draft', { roles: ADMIN, tulis: true, fn: function (ctx) {
  if (CC.pemenangAktif().length) galatL_('VALIDATION', 'Sudah ada pemenang tercatat. Hapus data pemenang dulu di Pengaturan sebelum memuat draft awal.');
  var tk = CC.peta('Toko'), hd = CC.peta('Hadiah');
  CC.SEED.toko.forEach(function (t) { if (!tk[t.id]) CC.env.db.insert('Toko', [t]); });
  CC.SEED.hadiah.forEach(function (h) { if (!hd[h.id]) CC.env.db.insert('Hadiah', [h]); });
  CC.env.db.replaceAll('Rundown', CC.SEED.rundown.map(function (r) { var o = {}; Object.keys(r).forEach(function (k) { o[k] = r[k]; }); return o; }));
  CC.setSetelan({ sesiAktif: CC.SEED.rundown[0].id, modeLayar: 'auto', jamMulai: '09:00' });
  logL_(ctx, 'rundown.draft', 'Muat draft awal');
  return { jumlah: CC.SEED.rundown.length };
} });

aksiL_('toko.simpan', { roles: ADMIN, tulis: true, fn: function (ctx, p) {
  var nama = CC.u.str(p.nama); if (nama.length < 2 || nama.length > 40) galatL_('VALIDATION', 'Nama toko wajib diisi, 2–40 karakter.', { nama: 'Wajib diisi' });
  if (p.id && CC.env.db.get('Toko', p.id)) {
    var lamaNama = CC.env.db.get('Toko', p.id).nama;
    CC.env.db.update('Toko', p.id, { nama: nama, aktif: p.aktif === false ? '0' : '1' });
    CC.env.db.all('Pemenang').forEach(function (w) {         // nama toko di pemenang ikut diperbarui
      if (w.toko === lamaNama) CC.env.db.update('Pemenang', w.id, { toko: nama });
      if (w.asalToko === lamaNama) CC.env.db.update('Pemenang', w.id, { asalToko: nama });
    });
    logL_(ctx, 'toko.ubah', nama); return { id: p.id };
  }
  var id = 'T' + CC.env.uuid().slice(0, 5).toUpperCase();
  CC.env.db.insert('Toko', [{ id: id, nama: nama, urutan: CC.env.db.all('Toko').length + 1, aktif: '1' }]);
  logL_(ctx, 'toko.tambah', nama); return { id: id };
} });

aksiL_('pin.ganti', { roles: ADMIN, tulis: true, fn: function (ctx, p) {
  var peran = String(p.peran || '');
  if (!(peran === 'admin' || peran === 'operator' || (peran.indexOf('toko:') === 0 && CC.env.db.get('Toko', peran.slice(5)))))
    galatL_('VALIDATION', 'Peran tidak dikenal.');
  CC.env.setPin(peran, p.pin);
  logL_(ctx, 'pin.ganti', peran);
  return { peran: peran, keluar: peran === ctx.me.kunci };
} });

aksiL_('pengaturan.simpan', { roles: ADMIN, tulis: true,
  pra: function (ctx, p) {
    if (p.logoKiriFoto) p._logoKiri = CC.env.simpanFoto(p.logoKiriFoto, 'logo-kiri', 'logo');
    if (p.logoKananFoto) p._logoKanan = CC.env.simpanFoto(p.logoKananFoto, 'logo-kanan', 'logo');
    delete p.logoKiriFoto; delete p.logoKananFoto; return p;
  },
  fn: function (ctx, p) {
    var set = CC.setelan(), patch = {};
    if (p.namaAcara !== undefined) { var n = CC.u.str(p.namaAcara); if (n.length < 3 || n.length > 80) galatL_('VALIDATION', 'Nama acara 3–80 karakter.', { namaAcara: 'Wajib diisi' }); patch.namaAcara = n; }
    if (p.judulLayar !== undefined) patch.judulLayar = CC.u.str(p.judulLayar).slice(0, 80) || CC.DEF.judulLayar;
    if (p.tanggal !== undefined) patch.tanggal = CC.u.str(p.tanggal).slice(0, 10);
    if (p.jamMulai !== undefined) { var j = CC.u.str(p.jamMulai); if (!/^\d{1,2}[:.]\d{2}$/.test(j)) galatL_('VALIDATION', 'Format jam mulai harus JJ:MM.', { jamMulai: 'Format JJ:MM' }); patch.jamMulai = j.replace('.', ':'); }
    if (p.aksen !== undefined) { var a = CC.u.str(p.aksen); if (!/^#[0-9a-fA-F]{6}$/.test(a)) galatL_('VALIDATION', 'Warna aksen harus kode HEX, mis. #FFCA28.', { aksen: 'Kode HEX' }); patch.aksen = a.toUpperCase(); }
    if (p.modeUji !== undefined) patch.modeUji = p.modeUji ? '1' : '0';
    if (p.animasi !== undefined) patch.animasi = p.animasi ? '1' : '0';
    if (p._logoKiri) { CC.env.hapusFoto(set.logoKiri); patch.logoKiri = p._logoKiri; } else if (p.hapusLogoKiri) { CC.env.hapusFoto(set.logoKiri); patch.logoKiri = ''; }
    if (p._logoKanan) { CC.env.hapusFoto(set.logoKanan); patch.logoKanan = p._logoKanan; } else if (p.hapusLogoKanan) { CC.env.hapusFoto(set.logoKanan); patch.logoKanan = ''; }
    CC.setSetelan(patch);
    logL_(ctx, 'pengaturan.simpan', Object.keys(patch).join(', '));
    return { diubah: Object.keys(patch) };
  } });

aksiL_('uji.isi', { roles: ADMIN, tulis: true, fn: function (ctx) {
  var set = CC.setelan(), jd = CC.jadwal(set), tk = CC.peta('Toko'), hd = CC.peta('Hadiah');
  var depan = ['Budi', 'Siti', 'Ahmad', 'Dewi', 'Rina', 'Eko', 'Nurul', 'Hendra', 'Agus', 'Maya', 'Fajar', 'Putri', 'Reza', 'Sinta', 'Andi', 'Lestari'];
  var belakang = ['Santoso', 'Aminah', 'Fauzi', 'Lestari', 'Kusuma', 'Prasetyo', 'Hidayah', 'Wijaya', 'Pratama', 'Sari', 'Siddiq', 'Ayu', 'Pahlevi', 'Dewi', 'Saputra', 'Ningrum'];
  var terisi = {}; CC.pemenangAktif().forEach(function (w) { terisi[w.rundownId] = (terisi[w.rundownId] || 0) + 1; });
  var baris = [], n = 0, sesiDiisi = 0;
  jd.forEach(function (r) {
    if (r.tipe !== 'Undian' || sesiDiisi >= 6) return;
    sesiDiisi++;
    for (var i = terisi[r.id] || 0; i < r.kuota; i++) {
      n++; var hp = '08' + String(1100000000 + Math.floor(Math.random() * 899999999)).slice(0, 10);
      var now = CC.env.now();
      baris.push({ id: CC.env.uuid(), waktu: now, rundownId: r.id, hadiah: hd[r.hadiahId] ? hd[r.hadiahId].nama : r.judul, toko: tk[r.tokoId] ? tk[r.tokoId].nama : '', asalToko: '',
        nama: depan[n % depan.length] + ' ' + belakang[(n * 7) % belakang.length], hp: hp, hpSensor: CC.u.sensor(hp), oleh: 'contoh', status: 'Tampil', diperbarui: now, cid: '', uji: '1' });
    }
  });
  if (baris.length) CC.env.db.insert('Pemenang', baris);
  CC.setSetelan({ modeUji: '1' });
  logL_(ctx, 'uji.isi', baris.length + ' pemenang contoh');
  return { jumlah: baris.length };
} });

aksiL_('uji.hapus', { roles: ADMIN, tulis: true, fn: function (ctx, p) {
  var semua = !!p.semua;
  if (semua && String(p.konfirmasi || '').toUpperCase() !== 'HAPUS') galatL_('VALIDATION', 'Ketik HAPUS untuk mengonfirmasi.', { konfirmasi: 'Ketik HAPUS' });
  var sisa = semua ? [] : CC.env.db.all('Pemenang').filter(function (w) { return w.uji !== '1'; });
  var jumlah = CC.env.db.all('Pemenang').length - sisa.length;
  CC.env.db.replaceAll('Pemenang', sisa);
  var jd = CC.jadwal(CC.setelan());
  CC.setSetelan({ sesiAktif: jd.length ? jd[0].id : '', modeLayar: 'auto', modeUji: '0' });
  logL_(ctx, semua ? 'uji.hapusSemua' : 'uji.hapus', jumlah + ' baris dihapus');
  return { dihapus: jumlah };
} });

aksiL_('cache.bersihkan', { roles: ADMIN, fn: function () { CC.env.bersihkanCache(); return { ok: true }; } });

/* ---------- Penangan umum (RBAC + validasi + lock untuk tulis) ---------- */
CC.handle = function (req, meSiap, sesi) {
  var a = CC.A[req.action];
  if (!a) return { ok: false, error: { code: 'VALIDATION', message: 'Aksi tidak dikenal: ' + req.action } };
  var ctx = { me: null };
  try {
    if (!a.publik) {
      var me = meSiap || CC.env.verifikasiToken(req.token, sesi || ctx);
      if (!me) return { ok: false, error: { code: 'AUTH_REQUIRED', message: 'Sesi berakhir. Silakan masuk lagi dengan PIN.' } };
      if (a.roles && a.roles.indexOf(me.peran) < 0) return { ok: false, error: { code: 'FORBIDDEN', message: 'Anda tidak punya akses untuk aksi ini.' } };
      ctx.me = me;
    }
    var p = req.payload || {};
    if (a.versiCek && p.v && p.v === CC.env.versi()) return { ok: true, data: { sama: true, v: p.v } };
    if (a.pra) p = a.pra(ctx, p) || p;                          // kerja lambat (unggah foto) di luar lock
    var data = a.tulis ? CC.env.lock(function () { return a.fn(ctx, p); }) : a.fn(ctx, p);
    var res = { ok: true, data: data };
    var tb = (sesi && sesi.tokenBaru) || ctx.tokenBaru; if (tb) res.tokenBaru = tb;
    return res;
  } catch (e) {
    var kode = e && e.code;
    if (!kode && typeof console !== 'undefined') console.error('Aksi ' + req.action + ': ' + (e && e.stack || e));
    return { ok: false, error: { code: kode || 'SERVER', message: kode ? e.message : 'Terjadi kesalahan server: ' + (e && e.message), fields: (e && e.fields) || null } };
  }
};
