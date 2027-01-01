/* panitia.js — Aplikasi HP panitia toko & operator utama.
   Login PIN → boot (1 panggilan) → semua tab dirender dari data boot (0 panggilan saat pindah tab).
   Tulis = 1 panggilan (+_sesudah boot). Antrean offline dengan ID unik (aman dikirim ulang). */
(function () {
  'use strict';
  var $ = U.$, $$ = U.$$, esc = U.esc, ikon = U.ikon;
  var sesi = new Sesi('panitia'), B = null, tab = 'input', filter = 'semua', cari = '', formIsi = { nama: '', hp: '', asal: '' };
  var pin = '', tulisBerjalan = 0, promptPasang = null, kirimSibuk = false, nPoll = 0;
  var ANTRE = 'undian31_antrean';

  API.saatToken = function (t) { sesi.simpan(t); };
  API.saatAuthHabis = function (m) { keluar(m || 'Sesi berakhir. Silakan masuk lagi.'); };

  /* ================= LOGIN ================= */
  function gambarPapan() {
    var k = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', 'del'];
    $('#papan').innerHTML = k.map(function (x) {
      return x === '' ? '<button class="kosong" tabindex="-1" aria-hidden="true"></button>' : x === 'del' ? '<button type="button" data-k="del" aria-label="Hapus">' + ikon('hapusKiri') + '</button>' : '<button type="button" data-k="' + x + '">' + x + '</button>';
    }).join('');
    $('#papan').onclick = function (e) { var b = e.target.closest('[data-k]'); if (!b) return; var k = b.getAttribute('data-k'); k === 'del' ? hapusPin() : tekanPin(k); };
  }
  function titikPin() { $$('#pinTitik i').forEach(function (e, i) { e.classList.toggle('isi', i < pin.length); }); }
  function tekanPin(d) { if (pin.length >= 6) return; pin += d; $('#loginSalah').textContent = ''; titikPin(); if (pin.length === 6) masuk(); }
  function hapusPin() { pin = pin.slice(0, -1); titikPin(); }
  document.addEventListener('keydown', function (e) {
    if ($('#layarLogin').hidden) return;
    if (/^\d$/.test(e.key)) tekanPin(e.key); else if (e.key === 'Backspace') hapusPin(); else if (e.key === 'Enter') masuk();
  });
  function masuk() {
    if (pin.length !== 6) { $('#loginSalah').textContent = 'Masukkan 6 digit PIN.'; return; }
    var btn = $('#btnMasuk'); btn.setAttribute('aria-busy', 'true');
    API.panggil('auth.login', { pin: pin }, { lengkap: true, sesudah: [['boot', {}]] }).then(function (res) {
      sesi.simpan(res.data.token);
      var b = res.sesudah && res.sesudah[0];
      tab = res.data.me.peran === 'toko' ? 'input' : 'kendali';
      if (b && b.ok) { terapkan(b.data); tampilApp(); }
      else return API.panggil('boot', {}).then(function (d) { terapkan(d); tampilApp(); });
    }).catch(function (e) {
      pin = ''; titikPin(); var t = $('#pinTitik'); t.classList.remove('goyang'); void t.offsetWidth; t.classList.add('goyang');
      $('#loginSalah').textContent = e.message;
    }).then(function () { btn.removeAttribute('aria-busy'); });
  }
  function tampilLogin() { $('#layarApp').hidden = true; $('#layarLogin').hidden = false; pin = ''; titikPin(); API.hangatkan('login'); }
  function tampilApp() { $('#layarLogin').hidden = true; $('#layarApp').hidden = false; render(); }
  function keluar(pesan) {
    sesi.hapus(); B = null; tampilLogin();
    if (pesan) $('#loginSalah').textContent = pesan;
  }

  /* ================= DATA ================= */
  function staf() { return B && (B.me.peran === 'admin' || B.me.peran === 'operator'); }
  function aktif() { return B ? B.rundown.filter(function (r) { return r.id === B.sesiAktif; })[0] : null; }
  function isUndian(r) { return r && (r.tipe === 'Undian' || r.tipe === 'Grand Prize'); }
  function terapkan(b) {
    if (!b || b.sama) return;
    var sesiLama = B ? B.sesiAktif : null;
    B = b; sesi.simpanBoot(b); U.terapkanAksen(b.acara.aksen);
    if (!staf() && tab === 'kendali') tab = 'input';
    if (sesiLama && sesiLama !== b.sesiAktif) {                  // operator pindah sesi: beri tahu & kosongkan isian sesi lama
      var a = aktif(), ada = formIsi.nama || formIsi.hp;
      formIsi = { nama: '', hp: '', asal: '' };
      if (a && B.me.peran === 'toko' && a.tipe === 'Undian' && a.tokoId === B.me.tokoId) { U.toast('Giliran ' + B.me.tokoNama + ': ' + a.hadiah, 'ok', 4000); try { navigator.vibrate && navigator.vibrate(200); } catch (e) { } }
      else if (ada) U.toast('Sesi berpindah ke ' + (a ? (isUndian(a) ? a.label : a.judul) : '-') + '. Isian dikosongkan.', 'info', 4500);
    }
    render();                                                    // selalu digambar ulang; isian, fokus & posisi kursor dipertahankan
  }
  function setKoneksi(ok) { var t = $('#titikKoneksi'); if (t) t.className = 'titik ' + (ok ? 'hijau' : 'oranye'); }
  var poller = new Poller(function () {
    if (!B || !API.token || tulisBerjalan) return;
    nPoll++;
    var segar = nPoll % 8 === 0;                                 // tiap ±35 dtk: baca langsung dari Sheets (kebal cache basi)
    return API.panggil('boot', segar ? { _sheet: true } : { v: B.v }).then(function (d) { setKoneksi(true); if (!d.sama && !tulisBerjalan && U.hashData(d) !== U.hashData(B)) terapkan(d); }, function () { setKoneksi(false); });
  }, 4000);
  function tulis(aksi, payload) {
    tulisBerjalan++;
    return API.panggil(aksi, payload, { lengkap: true, sesudah: [['boot', {}]] }).then(function (res) {
      var b = res.sesudah && res.sesudah[0]; tulisBerjalan--;
      if (b && b.ok) terapkan(b.data);
      return res.data;
    }, function (e) { tulisBerjalan--; throw e; });
  }
  function segarkan() { return API.panggil('boot', {}).then(terapkan).catch(function () { }); }

  /* ================= ANTREAN OFFLINE ================= */
  function antrean() { try { return JSON.parse(localStorage.getItem(ANTRE) || '[]'); } catch (e) { return []; } }
  function setAntrean(a) { try { localStorage.setItem(ANTRE, JSON.stringify(a)); } catch (e) { } tampilAntrean(); }
  function tampilAntrean() {
    var n = antrean().length, el = $('#antreanInfo');
    el.hidden = !n; el.innerHTML = ikon('offline') + '<span>Menunggu sinyal · ' + n + ' antrean. Data terkirim otomatis.</span>';
  }
  function kirimAntrean() {
    var a = antrean(); if (!a.length || kirimSibuk || !API.token) return;
    kirimSibuk = true; var item = a[0];
    tulis('pemenang.tambah', item).then(function () {
      setAntrean(antrean().filter(function (x) { return x.cid !== item.cid; }));
      U.toast('Antrean terkirim: ' + item.nama, 'ok');
    }, function (e) {
      if (e.code === 'JARINGAN') return;
      setAntrean(antrean().filter(function (x) { return x.cid !== item.cid; }));
      U.toast('Gagal mengirim ' + item.nama + ': ' + e.message, 'bad', 7000);
    }).then(function () { kirimSibuk = false; if (antrean().length && !API.putus) setTimeout(kirimAntrean, 1200); });
  }
  setInterval(kirimAntrean, 5000); addEventListener('online', kirimAntrean);

  /* ================= RENDER ================= */
  function render() {
    if (!B) { $('#hal').innerHTML = '<div class="kerangka" style="height:96px"></div><div class="kerangka" style="height:52px"></div><div class="kerangka" style="height:52px"></div><div class="kerangka" style="height:56px"></div>'; return; }
    var tabs = staf() ? [['kendali', 'kendali', 'Kendali'], ['input', 'input', 'Input'], ['pemenang', 'piala', 'Pemenang']] : [['input', 'input', 'Input'], ['pemenang', 'piala', 'Pemenang']];
    $('#tabBar').innerHTML = tabs.map(function (t) { return '<button class="tab" type="button" data-tab="' + t[0] + '"' + (tab === t[0] ? ' aria-current="page"' : '') + '>' + ikon(t[1]) + t[2] + '</button>'; }).join('');
    $('#namaPeran').textContent = B.me.peran === 'toko' ? B.me.tokoNama : B.me.peran === 'admin' ? 'Admin' : 'Operator Utama';
    var f = document.activeElement, fid = f && $('#hal').contains(f) && f.id ? f.id : '', s0 = null, s1 = null;
    try { if (fid) { s0 = f.selectionStart; s1 = f.selectionEnd; } } catch (e) { }
    var dr = $('#daftarRundown'), gulirRd = dr ? dr.scrollTop : null;
    $('#hal').innerHTML = tab === 'kendali' ? halKendali() : tab === 'pemenang' ? halPemenang() : halInput();
    $('#hal').classList.toggle('hal-kendali', tab === 'kendali');
    pasangForm(); tampilAntrean(); aturTinggiKendali(gulirRd);
    if (fid) { var g = document.getElementById(fid); if (g) { g.focus({ preventScroll: true }); try { if (s0 != null) g.setSelectionRange(s0, s1); } catch (e) { } } }
  }
  $('#tabBar').addEventListener('click', function (e) { var b = e.target.closest('[data-tab]'); if (!b) return; tab = b.getAttribute('data-tab'); scrollTo(0, 0); render(); });
  /* Kendali: kartu sesi, tombol & mode layar tetap; hanya daftar rundown yang digulir */
  function aturTinggiKendali(gulirLama) {
    var h = $('#hal'), d = $('#daftarRundown');
    if (tab !== 'kendali' || !d) { h.style.height = ''; return; }
    h.style.height = Math.max(360, innerHeight - h.getBoundingClientRect().top - scrollY) + 'px';
    if (gulirLama != null) d.scrollTop = gulirLama;                            // pembaruan data: posisi gulir tetap
    else { var a = $('.rd.aktif', d); if (a) d.scrollTop = a.offsetTop - d.clientHeight / 2 + a.offsetHeight / 2; }   // baru dibuka: sesi aktif di tengah
  }
  addEventListener('resize', U.debounce(function () { if (tab === 'kendali') aturTinggiKendali($('#daftarRundown') ? $('#daftarRundown').scrollTop : null); }, 120));
  /* Saat mengetik: tombol "Tampilkan di layar" menempel tepat di atas keyboard dan menu bawah disembunyikan */
  function tinggiKeyboard() { var vv = window.visualViewport; return vv ? Math.max(0, innerHeight - vv.height - vv.offsetTop) : 0; }
  function aturKeyboard() { var kb = tinggiKeyboard(); document.body.style.setProperty('--kb', (kb > 60 ? kb : 0) + 'px'); }
  if (window.visualViewport) { visualViewport.addEventListener('resize', aturKeyboard); visualViewport.addEventListener('scroll', aturKeyboard); }
  function jagaTerlihat(el) {                                              // isian yang sedang diketik tidak boleh tertutup tombol
    setTimeout(function () {
      if (document.activeElement !== el) return;
      var vv = window.visualViewport, bawah = vv ? vv.height + vv.offsetTop : innerHeight, k = $('.kirim-lengket'), r = el.getBoundingClientRect();
      var batas = bawah - (k ? k.offsetHeight : 0) - 12;
      if (r.bottom > batas) scrollBy(0, r.bottom - batas); else if (r.top < 72) scrollBy(0, r.top - 72);
    }, 350);
  }
  document.addEventListener('focusin', function (e) {
    var t = e.target; if (!t.matches || !t.matches('#hal input:not([type=checkbox]):not([type=radio]), #hal textarea')) return;
    document.body.classList.add('ketik'); aturKeyboard(); jagaTerlihat(t);
  });
  document.addEventListener('focusout', function () { setTimeout(function () { var a = document.activeElement; if (!a || !a.matches || !a.matches('#hal input, #hal textarea')) { document.body.classList.remove('ketik'); aturKeyboard(); } }, 120); });

  function fotoKecil(url) { return url ? '<img src="' + esc(url) + '" alt="" onerror="this.remove()">' : ikon('hadiah'); }
  function kartuSesi(a, pill) {
    var pr = U.persen(a.jumlah, a.kuota);
    return '<div class="kartu-sesi"><div class="foto">' + fotoKecil(a.foto) + '</div><div><div class="judul"><b>' + esc(a.tipe === 'Grand Prize' ? 'Grand Prize · ' + a.hadiah : a.hadiah) + '</b>' + (pill || '') + '</div>' +
      '<div class="sub">' + (a.tipe === 'Undian' ? esc(a.toko) + ' · ' : '') + 'Pemenang ' + Math.min(a.jumlah + (a.jumlah < a.kuota ? 1 : 0), a.kuota) + ' dari ' + a.kuota + '</div>' +
      '<div class="bar-prog"><i style="width:' + pr + '%"></i></div></div></div>';
  }
  function pemenangSesi(id) { return B.pemenang.filter(function (w) { return w.rundownId === id; }); }
  function bolehKoreksi(w) {
    if (staf()) return true;
    if (!w.milik || w.rundownId !== B.sesiAktif) return false;
    var milik = B.pemenang.filter(function (x) { return x.milik && x.rundownId === w.rundownId; });
    return milik.length && milik[milik.length - 1].id === w.id;
  }
  function hpTampil(w) { return w.hp ? U.formatHp(w.hp) : w.hpSensor; }
  function barisW(w, o) {
    o = o || {}; var batal = w.status === 'Dibatalkan', boleh = bolehKoreksi(w);
    var aksi = '';
    if (o.ringkas) aksi = boleh && !batal ? '<button class="link-koreksi" data-koreksi="' + esc(w.id) + '">Koreksi</button>' : '';
    else {
      if (boleh && !batal) aksi += '<button class="btn ikon-saja" data-koreksi="' + esc(w.id) + '" aria-label="Koreksi ' + esc(w.nama) + '">' + ikon('pensil') + '</button><button class="btn ikon-saja" data-batal="' + esc(w.id) + '" aria-label="Batalkan ' + esc(w.nama) + '">' + ikon('batal') + '</button>';
      if (batal && staf()) aksi += '<button class="btn ikon-saja" data-pulih="' + esc(w.id) + '" aria-label="Pulihkan ' + esc(w.nama) + '">' + ikon('pulih') + '</button>';
    }
    return '<div class="baris-w' + (batal ? ' batal' : '') + '"><div class="info"><b>' + esc(w.nama) + '</b><span>' + esc(hpTampil(w)) + (w.asalToko ? ' · ' + esc(w.asalToko) : '') + (w.uji ? ' · uji' : '') + '</span></div>' +
      (batal ? '<span class="pill bad">Dibatalkan</span>' : '<span class="pill ok">Tampil</span>') + aksi + '</div>';
  }

  function halInput() {
    var a = aktif();
    if (!a) return '<div class="kosong-daftar">' + ikon('kalender') + '<div>Rundown belum diatur oleh admin.</div></div>';
    if (B.me.peran === 'toko' && !(a.tipe === 'Undian' && a.tokoId === B.me.tokoId)) return halTunggu(a);
    if (!isUndian(a)) {
      return '<div class="kartu-sesi" style="grid-template-columns:1fr"><div><div class="judul"><b>' + esc(a.judul) + '</b><span class="pill slate">' + esc(a.tipe) + '</span></div><div class="sub">' + esc(a.mulai) + '–' + esc(a.selesai) + '</div></div></div>' +
        '<div class="banner info">' + ikon('info') + '<span>Sesi aktif bukan sesi undian. Pindah ke sesi undian di tab Kendali.</span></div>' +
        '<button class="btn utama besar penuh" data-tab-ke="kendali">' + ikon('kendali') + 'Buka Kendali</button>';
    }
    var daftar = pemenangSesi(a.id), penuh = a.jumlah >= a.kuota, gp = a.tipe === 'Grand Prize';
    var h = kartuSesi(a, '<span class="pill tint">Sesi aktif</span>');
    if (penuh) {
      h += '<div class="banner ok">' + ikon('centang') + '<span>Sesi selesai — ' + (staf() ? 'lanjutkan ke sesi berikutnya.' : 'menunggu operator.') + '</span></div>';
      if (staf()) h += '<button class="btn utama besar penuh" data-aksi="berikut">Sesi berikutnya ' + ikon('kanan') + '</button>';
    } else {
      h += '<form class="form-pemenang" id="formW" novalidate>' +
        '<div class="isian"><label for="inNama">Nama pemenang</label><input class="input besar" id="inNama" name="nama" autocomplete="off" autocapitalize="words" placeholder="Contoh: Budi Santoso" maxlength="60" value="' + esc(formIsi.nama) + '"><div class="pesan-salah" data-salah="nama"></div></div>' +
        '<div class="isian"><label for="inHp">No. HP</label><input class="input besar angka" id="inHp" name="hp" inputmode="tel" autocomplete="off" placeholder="0812 3456 7890" maxlength="18" value="' + esc(formIsi.hp) + '"><div class="pesan-salah" data-salah="hp"></div></div>' +
        '<div class="kirim-lengket"><button class="btn utama besar penuh" type="submit" id="btnKirim">' + ikon('tv') + 'Tampilkan di layar</button></div></form>';
    }
    h += '<h2>Pemenang sesi ini <span class="pill abu">' + a.jumlah + '/' + a.kuota + '</span></h2>';
    h += daftar.length ? '<div class="daftar">' + daftar.map(function (w) { return barisW(w, { ringkas: true }); }).join('') + '</div>' : '<div class="kosong-daftar">' + ikon('piala') + '<div>Belum ada pemenang di sesi ini.</div></div>';
    return h;
  }

  function halTunggu(a) {
    var milik = B.rundown.filter(function (r) { return r.tipe === 'Undian' && r.tokoId === B.me.tokoId; });
    var belum = milik.filter(function (r) { return r.status === 'berikut'; }), nama = B.me.tokoNama;
    var selesaiSemua = milik.length && !belum.length;
    var h = '<div class="tunggu"><div class="bulat">' + ikon(selesaiSemua ? 'centang' : 'jampasir') + '</div><h2>' + (selesaiSemua ? 'Undian ' + esc(nama) + ' selesai' : 'Menunggu giliran ' + esc(nama)) + '</h2>' +
      '<p>' + (selesaiSemua ? 'Terima kasih! Semua sesi undian ' + esc(nama) + ' sudah selesai.' : belum.length ? 'Sesi pertama berikutnya: ' + esc(belum[0].hadiah) + ' · pukul ' + esc(belum[0].mulai) + '.' : 'Belum ada sesi undian untuk toko ini.') + '</p></div>';
    h += '<div class="berjalan"><span class="titik kuning"></span><div class="info"><small>Sedang berjalan</small><b>' + esc(isUndian(a) ? a.label + ' (' + a.jumlah + '/' + a.kuota + ')' : a.judul) + '</b></div>' + ikon('jampasir') + '</div>';
    var w = B.pemenang.filter(function (x) { return x.toko === nama; });
    h += '<h2>Daftar Pemenang ' + esc(nama) + ' <span class="pill abu">' + w.filter(function (x) { return x.status !== 'Dibatalkan'; }).length + ' tercatat</span></h2>';
    h += w.length ? '<div class="daftar">' + w.map(function (x) { return barisW(x, { ringkas: true }); }).join('') + '</div>' : '<div class="kosong-daftar">' + ikon('piala') + '<div>Belum ada pemenang.</div></div>';
    return h;
  }

  function halKendali() {
    var a = aktif();
    if (!a) return '<div class="kosong-daftar">' + ikon('kalender') + '<div>Rundown masih kosong. Atur di halaman Admin.</div></div>';
    var und = isUndian(a), pr = und ? U.persen(a.jumlah, a.kuota) : 0;
    var h = '<div class="kartu-aktif"><div class="atas"><span class="pill garis">' + esc(a.tipe) + '</span><span class="pill kuning">' + ikon('putar') + 'Sesi aktif</span><span class="waktu">' + ikon('jam') + esc(a.mulai) + '–' + esc(a.selesai) + '</span></div>' +
      '<h3>' + esc(und ? a.label : a.judul) + '</h3>' +
      (und ? '<div class="prog"><span>' + a.jumlah + ' dari ' + a.kuota + ' pemenang</span><span class="pill ' + (pr >= 100 ? 'ok' : 'tint') + '">' + pr + '%</span></div><div class="bar-prog"><i style="width:' + pr + '%"></i></div>' : '<div class="muted" style="font-size:14px">' + esc(a.catatan || 'Bukan sesi undian') + '</div>') + '</div>';
    h += '<div class="dua-tombol"><button class="btn" data-aksi="sebelum">' + ikon('kiri') + 'Sebelumnya</button><button class="btn utama" data-aksi="berikut">Sesi berikutnya ' + ikon('kanan') + '</button></div>';
    var mode = B.modeLayar || 'auto';
    h += '<div class="label-baris">Mode Layar TV <small><span class="titik hijau"></span>' + (API.demo ? 'Mode demo' : 'Terhubung') + '</small></div>' +
      '<div class="segmen" role="group" aria-label="Mode layar TV">' + [['sambutan', 'Sambutan'], ['auto', 'Sesi'], ['jeda', 'Jeda'], ['rekap', 'Rekap']].map(function (m) { return '<button type="button" data-mode="' + m[0] + '" aria-pressed="' + (mode === m[0]) + '">' + m[1] + '</button>'; }).join('') + '</div>';
    h += '<div class="label-baris">Rundown Acara <small>' + B.rundown.length + ' sesi</small></div><div class="rundown" id="daftarRundown">' + B.rundown.map(function (r) {
      var kanan = r.status === 'selesai' ? '<span class="ceklis">' + ikon('check') + '</span>' : r.status === 'aktif' ? '<span class="pill kuning">Aktif</span>' : '<span class="nanti">' + (isUndian(r) ? r.kuota + ' pmg' : '') + '</span>';
      var pill = r.tipe === 'Grand Prize' ? 'kuning' : r.tipe === 'Undian' ? 'garis' : r.tipe === 'Jeda' ? 'abu' : 'slate';
      return '<button type="button" class="rd ' + r.status + '" data-ke="' + esc(r.id) + '"><span class="jam">' + esc(r.mulai) + '</span><span><b>' + esc(isUndian(r) ? r.label : r.judul) + '</b><span class="pill ' + pill + '">' + esc(r.tipe) + (isUndian(r) ? ' · ' + r.jumlah + '/' + r.kuota : '') + '</span></span>' + kanan + '</button>';
    }).join('') + '</div>';
    return h;
  }

  function halPemenang() {
    var tokoSaya = B.me.peran === 'toko';
    var list = B.pemenang.slice();
    if (tokoSaya) list = list.filter(function (w) { return w.toko === B.me.tokoNama || w.rundownId === B.sesiAktif; });
    else if (filter !== 'semua') list = list.filter(function (w) { return filter === 'gp' ? w.toko === 'Grand Prize' : w.toko === filter; });
    var q = cari.trim().toLowerCase(), qd = q.replace(/\D/g, '');
    if (q) list = list.filter(function (w) { return w.nama.toLowerCase().indexOf(q) >= 0 || (qd.length >= 3 && String(w.hp || w.hpSensor).replace(/\D/g, '').indexOf(qd) >= 0); });
    var h = '<div class="isian"><label class="sr-only" for="inCari">Cari pemenang</label><div style="position:relative"><span style="position:absolute;left:14px;top:12px;color:var(--ink3)">' + ikon('cari') + '</span><input class="input" id="inCari" style="padding-left:44px" placeholder="Cari nama atau no. HP…" value="' + esc(cari) + '" autocomplete="off"></div></div>';
    if (!tokoSaya) h += '<div class="chip-gulir">' + [['semua', 'Semua']].concat(B.toko.map(function (t) { return [t.nama, t.nama]; })).concat([['gp', 'Grand Prize']]).map(function (c) { return '<button type="button" class="chip" data-filter="' + esc(c[0]) + '" aria-pressed="' + (filter === c[0]) + '">' + esc(c[1]) + '</button>'; }).join('') + '</div>';
    var grup = {}; list.forEach(function (w) { (grup[w.rundownId] = grup[w.rundownId] || []).push(w); });
    var isi = B.rundown.filter(function (r) { return grup[r.id]; }).map(function (r) {
      return '<div class="daftar"><div class="kepala-grup"><span><span class="titik kuning"></span>' + esc(r.label) + ' (' + r.jumlah + '/' + r.kuota + ')</span><small>Sesi ' + r.urutan + '</small></div>' + grup[r.id].map(function (w) { return barisW(w); }).join('') + '</div>';
    }).join('');
    h += isi || '<div class="kosong-daftar">' + ikon('piala') + '<div>' + (q ? 'Tidak ada yang cocok dengan pencarian.' : 'Belum ada pemenang tercatat.') + '</div></div>';
    return h;
  }

  /* ================= INTERAKSI ================= */
  function pasangForm() {
    var f = $('#formW');
    if (f) {
      var inN = $('#inNama', f), inH = $('#inHp', f);
      inN.oninput = function () { formIsi.nama = inN.value; inN.classList.remove('salah'); $('[data-salah="nama"]', f).textContent = ''; };
      inH.oninput = function () { var v = U.formatHp(inH.value); if (v !== inH.value) inH.value = v; formIsi.hp = v; inH.classList.remove('salah'); $('[data-salah="hp"]', f).textContent = ''; };
      inN.onkeydown = function (e) { if (e.key === 'Enter') { e.preventDefault(); inH.focus(); } };
      f.onsubmit = function (e) { e.preventDefault(); kirim(f); };
    }
    var c = $('#inCari'); if (c) c.oninput = U.debounce(function () { cari = c.value; render(); }, 200);
    var dr = $('#daftarRundown .rd.aktif'); if (dr && tab === 'kendali' && !pasangForm.sudahGulir) { pasangForm.sudahGulir = true; dr.scrollIntoView({ block: 'center' }); }
  }
  $('#hal').addEventListener('click', function (e) {
    var t = e.target.closest('button'); if (!t) return;
    if (t.hasAttribute('data-koreksi')) return koreksi(t.getAttribute('data-koreksi'));
    if (t.hasAttribute('data-batal')) return batalkan(t.getAttribute('data-batal'));
    if (t.hasAttribute('data-pulih')) return pulihkan(t.getAttribute('data-pulih'));
    if (t.hasAttribute('data-filter')) { filter = t.getAttribute('data-filter'); return render(); }
    if (t.hasAttribute('data-mode')) return gantiMode(t.getAttribute('data-mode'));
    if (t.hasAttribute('data-tab-ke')) { tab = t.getAttribute('data-tab-ke'); return render(); }
    if (t.hasAttribute('data-ke')) { var r = B.rundown.filter(function (x) { return x.id === t.getAttribute('data-ke'); })[0]; if (!r || r.id === B.sesiAktif) return; return U.dialog({ ikon: 'kalender', judul: 'Pindah ke sesi ini?', isi: '<p><b>' + esc(isUndian(r) ? r.label : r.judul) + '</b><br>' + esc(r.mulai) + '–' + esc(r.selesai) + '</p>', ya: 'Ya, pindah' }).then(function (ok) { if (ok) pindah({ ke: r.id }); }); }
    var aksi = t.getAttribute('data-aksi');
    if (aksi === 'berikut') pindah({ arah: 1 }); else if (aksi === 'sebelum') pindah({ arah: -1 });
  });

  function kirim(form) {
    var a = aktif(), nama = formIsi.nama.trim().replace(/\s+/g, ' '), hp = U.normHp(formIsi.hp), salah = {}, gp = a.tipe === 'Grand Prize';
    if (nama.length < 2 || nama.length > 60) salah.nama = 'Nama wajib diisi, 2–60 karakter';
    if (!U.hpValid(hp)) salah.hp = 'No. HP harus 10–13 digit dan diawali 08';
    if (Object.keys(salah).length) { U.tampilSalah(form, salah); return; }
    var item = { rundownId: a.id, nama: nama, hp: hp, cid: U.uid() };
    var lanjut = gp ? U.dialog({ ikon: 'piala', judul: 'Tampilkan pemenang ' + a.hadiah + '?', isi: '<div class="pratinjau"><b>' + esc(nama) + '</b><span class="hp">' + esc(U.sensor(hp)) + '</span></div>', ya: 'Ya, Tampilkan' }) : Promise.resolve(true);
    lanjut.then(function (ok) {
      if (!ok) return;
      var btn = $('#btnKirim'); if (btn) btn.setAttribute('aria-busy', 'true');
      tulis('pemenang.tambah', item).then(function (d) {
        formIsi = { nama: '', hp: '', asal: '' }; render();
        lembarTerkirim(d.pemenang);
      }, function (e) {
        if (btn) btn.removeAttribute('aria-busy');
        if (e.code === 'JARINGAN') {
          setAntrean(antrean().concat([item])); formIsi = { nama: '', hp: '', asal: '' }; render();
          lembarTerkirim({ nama: item.nama, hpSensor: U.sensor(item.hp), hadiah: a.hadiah, toko: gp ? 'Grand Prize' : a.toko }, true);
          kirimAntrean();
        } else if (e.fields) U.tampilSalah(form, e.fields);
        else { U.toast(e.message, 'bad', 6000); segarkan(); }
      });
    });
  }
  function lembarTerkirim(w, offline) {
    var milikku = !offline && B.pemenang.filter(function (x) { return x.id === w.id; })[0];
    U.dialog({
      bawah: true, ikon: offline ? 'offline' : 'centang', jenisIkon: offline ? '' : 'ok', judul: offline ? 'Masuk antrean' : 'Tampil di layar',
      isi: (offline ? '<span class="pill warn" style="justify-self:center">Menunggu sinyal · terkirim otomatis</span>' : '<span class="pill ok" style="justify-self:center"><span class="titik hijau"></span>Online · tersinkron</span>') +
        '<div class="pratinjau" style="margin-top:12px"><b>' + esc(w.nama) + '</b><span class="hp">' + esc(w.hpSensor) + '</span><span class="pill kuning">' + esc(w.hadiah + ' · ' + w.toko) + '</span></div>' +
        (milikku && bolehKoreksi(milikku) ? '<div style="display:grid;gap:8px;margin-top:14px"><button class="btn penuh" type="button" data-lk="koreksi">' + ikon('pensil') + 'Koreksi</button><button class="btn teks-bahaya penuh" type="button" data-lk="batal">Batalkan pemenang</button></div>' : ''),
      tidak: false, ya: 'Selesai',
      siapkan: function (dlg, tutup) {
        dlg.addEventListener('click', function (e) { var b = e.target.closest('[data-lk]'); if (!b) return; tutup(false); setTimeout(function () { b.getAttribute('data-lk') === 'koreksi' ? koreksi(w.id) : batalkan(w.id); }, 60); });
      }
    });
  }
  function cariW(id) { return B.pemenang.filter(function (w) { return w.id === id; })[0]; }
  function koreksi(id) {
    var w = cariW(id); if (!w) return;
    var gp = w.toko === 'Grand Prize';
    U.dialog({
      judul: 'Koreksi pemenang', ya: 'Simpan',
      isi: '<form class="form-pemenang" novalidate onsubmit="return false"><div class="isian"><label for="kNama">Nama pemenang</label><input class="input besar" id="kNama" name="nama" maxlength="60" value="' + esc(w.nama) + '"><div class="pesan-salah" data-salah="nama"></div></div>' +
        '<div class="isian"><label for="kHp">No. HP</label><input class="input besar angka" id="kHp" name="hp" inputmode="tel" maxlength="18" placeholder="' + (w.hp ? '' : 'Isi ulang bila salah') + '" value="' + esc(w.hp ? U.formatHp(w.hp) : '') + '"><div class="pesan-salah" data-salah="hp"></div><div class="bantuan">' + (w.hp ? '' : 'Kosongkan bila nomor tidak berubah.') + '</div></div></form>',
      siapkan: function (dlg) { var h = $('#kHp', dlg); h.oninput = function () { h.value = U.formatHp(h.value); }; },
      saatYa: function (dlg) {
        var nama = $('#kNama', dlg).value.trim(), hpRaw = $('#kHp', dlg).value.trim(), salah = {}, hp = hpRaw ? U.normHp(hpRaw) : '';
        if (nama.length < 2) salah.nama = 'Nama wajib diisi, 2–60 karakter';
        if (hpRaw && !U.hpValid(hp)) salah.hp = 'No. HP harus 10–13 digit dan diawali 08';
        if (Object.keys(salah).length) { U.tampilSalah(dlg, salah); return false; }
        return tulis('pemenang.ubah', { id: w.id, nama: nama, hp: hp }).then(function () { U.toast('Koreksi tersimpan. Layar TV ikut diperbarui.', 'ok'); }, function (e) { if (e.fields) U.tampilSalah(dlg, e.fields); else U.toast(e.message, 'bad'); return false; });
      }
    });
    void gp;
  }
  function batalkan(id) {
    var w = cariW(id); if (!w) return;
    U.dialog({ ikon: 'batal', jenisIkon: 'bad', judul: 'Batalkan pemenang?', isi: '<p><b>' + esc(w.nama) + '</b> · ' + esc(w.hadiah) + '<br>Nama akan hilang dari layar TV dan slot terbuka lagi.</p>', ya: 'Ya, batalkan', bahaya: true,
      saatYa: function () { return tulis('pemenang.batal', { id: id }).then(function () { U.toast('Pemenang dibatalkan.', 'ok'); }, function (e) { U.toast(e.message, 'bad'); return false; }); } });
  }
  function pulihkan(id) {
    tulis('pemenang.pulihkan', { id: id }).then(function () { U.toast('Pemenang dipulihkan.', 'ok'); }, function (e) { U.toast(e.message, 'bad', 5000); });
  }
  function setAktifLokal(id) { var i = -1; B.rundown.forEach(function (r, j) { if (r.id === id) i = j; }); B.sesiAktif = id; B.rundown.forEach(function (r, j) { r.status = j < i ? 'selesai' : j === i ? 'aktif' : 'berikut'; }); }
  function pindah(arg) {
    var idx = -1; B.rundown.forEach(function (r, j) { if (r.id === B.sesiAktif) idx = j; });
    var t = arg.ke ? -1 : Math.max(0, Math.min(B.rundown.length - 1, idx + arg.arah));
    if (arg.ke) B.rundown.forEach(function (r, j) { if (r.id === arg.ke) t = j; });
    if (t === idx || t < 0) { U.toast(arg.arah < 0 ? 'Sudah di sesi pertama.' : 'Sudah di sesi terakhir.', 'info'); return; }
    var lama = B.sesiAktif, modeLama = B.modeLayar;
    setAktifLokal(B.rundown[t].id); B.modeLayar = 'auto'; render();                    // tampil seketika (optimistik)
    var el = $('#daftarRundown .rd.aktif'); if (el) el.scrollIntoView({ block: 'center', behavior: 'smooth' });
    tulis('sesi.pindah', arg).catch(function (e) { setAktifLokal(lama); B.modeLayar = modeLama; render(); U.toast(e.message, 'bad'); });
  }
  function gantiMode(m) {
    var lama = B.modeLayar; if (lama === m) return; B.modeLayar = m; render();
    tulis('layar.mode', { mode: m }).catch(function (e) { B.modeLayar = lama; render(); U.toast(e.message, 'bad'); });
  }

  /* peran / keluar / pasang */
  $('#pillPeran').onclick = function () {
    U.dialog({ ikon: 'pengguna', judul: $('#namaPeran').textContent, isi: '<p>Versi ' + APP_VERSI + (API.demo ? ' · mode demo' : '') + '<br>Keluar akan menghapus sesi login di HP ini.</p>' + (promptPasang ? '<button class="btn penuh" type="button" data-pasang style="margin-top:12px">' + ikon('unduh') + 'Pasang di layar utama</button>' : ''), tidak: 'Tutup', ya: 'Keluar', bahaya: true,
      siapkan: function (dlg, tutup) { var p = $('[data-pasang]', dlg); if (p) p.onclick = function () { tutup(false); pasang(); }; } }).then(function (ok) { if (ok) keluar(); });
  };
  addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); promptPasang = e; var b = $('#btnPasang'); b.hidden = false; b.innerHTML = ikon('unduh') + 'Pasang aplikasi di HP'; });
  $('#btnPasang').onclick = pasang;
  function pasang() { if (!promptPasang) return; promptPasang.prompt(); promptPasang.userChoice.then(function () { promptPasang = null; $('#btnPasang').hidden = true; }); }
  $('#btnMasuk').onclick = masuk;

  /* ================= MULAI ================= */
  gambarPapan();
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) navigator.serviceWorker.register('./sw.js').catch(function () { });
  API.siap().then(function () {
    if (API.demo) {
      $('#spanduk').innerHTML = '<div class="spanduk">' + ikon('info') + 'Mode demo · data hanya tersimpan di HP ini</div>';
      var d = $('#pinDemo'); d.hidden = false; d.innerHTML = 'PIN demo: Operator <b>222222</b> · Kreo <b>333331</b> · Jombang <b>333332</b> · Saidi <b>333333</b> · Cipulir <b>333334</b> · Admin <b>111111</b>';
    }
    var t = sesi.token(); API.token = t;
    if (!t) { tampilLogin(); }
    else {
      var lama = sesi.boot();
      if (lama) { terapkan(lama); tab = staf() ? 'kendali' : 'input'; }
      tampilApp();
      API.panggil('boot', {}).then(function (d) { setKoneksi(true); terapkan(d); if (!lama) { tab = staf() ? 'kendali' : 'input'; render(); } }, function (e) { setKoneksi(false); if (e.code !== 'AUTH_REQUIRED' && !lama) U.toast(e.message, 'bad', 6000); });
    }
    poller.mulai();
  }, function (e) { U.toast(e.message, 'bad', 8000); });
})();
