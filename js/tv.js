/* tv.js — Layar TV: polling status layar tiap ±2 dtk (dengan cek versi), render per mode,
   reveal pemenang baru (undi → kartu → slot), konfeti, suara (WebAudio), wake lock. */
(function () {
  'use strict';
  var $ = U.$, $$ = U.$$, esc = U.esc, ikon = U.ikon;
  var panggung = $('#panggung'), isi = $('#isi'), bawah = $('#bawah');
  var LOGO = { kiri: './img/logo-kkb.png', kanan: './img/logo-aciro.png' };
  var ST = null, dilihat = {}, tunda = {}, antre = [], sedangReveal = false, dimulai = false, pertama = true, wakeLock = null;

  /* ---------- skala panggung 1920×1080 ---------- */
  function skala() { var s = Math.min(innerWidth / 1920, innerHeight / 1080); panggung.style.transform = 'translate(-50%, -50%) scale(' + s + ')'; }
  addEventListener('resize', skala); skala();

  /* ---------- jam & status ---------- */
  function jam() { $('#jam').textContent = U.jamSekarang(); progres(); }
  setInterval(jam, 10000); jam();
  function setStatus(ok) {
    ['#status', '#statusMulai'].forEach(function (s) {
      var e = $(s); if (!e) return;
      e.classList.toggle('putus', !ok);
      e.innerHTML = ok ? '<span class="titik hijau"></span>Terhubung' : '<span class="titik oranye"></span>Menyambung ulang…';
    });
  }

  /* ---------- suara (dibuka oleh klik "Mulai Layar") ---------- */
  var Suara = {
    ctx: null, mati: false,
    buka: function () { try { this.ctx = this.ctx || new (window.AudioContext || window.webkitAudioContext)(); if (this.ctx.state === 'suspended') this.ctx.resume(); } catch (e) { } },
    drum: function (d) {
      if (!this.ctx || this.mati) return;
      var c = this.ctx, t = c.currentTime, n = Math.floor(c.sampleRate * d), buf = c.createBuffer(1, n, c.sampleRate), ch = buf.getChannelData(0);
      for (var i = 0; i < n; i++) ch[i] = Math.random() * 2 - 1;
      var src = c.createBufferSource(); src.buffer = buf;
      var bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 170; bp.Q.value = .7;
      var env = c.createGain(); env.gain.setValueAtTime(.05, t); env.gain.linearRampToValueAtTime(.55, t + d * .92); env.gain.linearRampToValueAtTime(0, t + d);
      var trem = c.createGain(); trem.gain.value = .5;
      var lfo = c.createOscillator(); lfo.frequency.value = 17; var lg = c.createGain(); lg.gain.value = .5; lfo.connect(lg); lg.connect(trem.gain);
      src.connect(bp); bp.connect(env); env.connect(trem); trem.connect(c.destination);
      src.start(t); lfo.start(t); src.stop(t + d); lfo.stop(t + d);
    },
    tik: function (n) {                                              // bunyi pendek tiap angka hitung mundur; angka 1 lebih tinggi
      if (!this.ctx || this.mati) return;
      var c = this.ctx, t = c.currentTime + .01, o = c.createOscillator(), g = c.createGain();
      o.type = 'sine'; o.frequency.value = n === 1 ? 1046.5 : 784;
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.3, t + .01); g.gain.exponentialRampToValueAtTime(.001, t + .22);
      o.connect(g); g.connect(c.destination); o.start(t); o.stop(t + .25);
    },
    fanfare: function (besar) {
      if (!this.ctx || this.mati) return;
      var c = this.ctx, t = c.currentTime + .02, nada = [523.25, 659.25, 783.99, 1046.5];
      nada.forEach(function (f, i) {
        var o = c.createOscillator(), g = c.createGain(); o.type = 'triangle'; o.frequency.value = f;
        var mulai = t + i * .13, lama = i === nada.length - 1 ? (besar ? 2.2 : 1.4) : .3;
        g.gain.setValueAtTime(0, mulai); g.gain.linearRampToValueAtTime(.22, mulai + .02); g.gain.exponentialRampToValueAtTime(.001, mulai + lama);
        o.connect(g); g.connect(c.destination); o.start(mulai); o.stop(mulai + lama + .05);
      });
      var n = Math.floor(c.sampleRate * 1.2), buf = c.createBuffer(1, n, c.sampleRate), ch = buf.getChannelData(0);
      for (var i = 0; i < n; i++) ch[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 3);
      var s = c.createBufferSource(), hp = c.createBiquadFilter(), g2 = c.createGain(); s.buffer = buf; hp.type = 'highpass'; hp.frequency.value = 5000; g2.gain.value = .18;
      s.connect(hp); hp.connect(g2); g2.connect(c.destination); s.start(t + .39);
    }
  };

  /* ---------- konfeti (kuning, putih, sage) ---------- */
  function konfeti(n, dariSamping) {
    if (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    var cv = $('#konfeti'), x = cv.getContext('2d'), warna = ['#FFCA28', '#FFFFFF', '#91A88A', '#FFE08A', '#FFCA28'], p = [];
    for (var i = 0; i < n; i++) {
      var sisi = dariSamping ? (i % 2 ? 1 : -1) : 0;
      p.push({ x: dariSamping ? (sisi < 0 ? 120 : 1800) : 960 + (Math.random() - .5) * 500, y: dariSamping ? 900 : 420,
        vx: dariSamping ? -sisi * (8 + Math.random() * 16) : (Math.random() - .5) * 28, vy: dariSamping ? -(18 + Math.random() * 16) : -(8 + Math.random() * 22),
        w: 10 + Math.random() * 12, h: 6 + Math.random() * 8, r: Math.random() * 6, vr: (Math.random() - .5) * .35, c: warna[i % warna.length] });
    }
    var t0 = performance.now();
    (function f(t) {
      var el = t - t0; x.clearRect(0, 0, 1920, 1080);
      p.forEach(function (q) {
        q.vy += .5; q.vx *= .99; q.x += q.vx; q.y += q.vy; q.r += q.vr;
        x.save(); x.translate(q.x, q.y); x.rotate(q.r); x.globalAlpha = Math.max(0, 1 - el / 3600); x.fillStyle = q.c; x.fillRect(-q.w / 2, -q.h / 2, q.w, q.h);
        if (q.c === '#FFFFFF') { x.strokeStyle = '#E2DED2'; x.lineWidth = 1.5; x.strokeRect(-q.w / 2, -q.h / 2, q.w, q.h); }
        x.restore();
      });
      if (el < 3700) requestAnimationFrame(f); else x.clearRect(0, 0, 1920, 1080);
    })(t0);
  }

  /* ---------- teks menyesuaikan lebar ---------- */
  function pas(el, maks, min) {
    if (!el) return; var s = maks; el.style.fontSize = s + 'px';
    while (s > min && (el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 2)) { s -= 4; el.style.fontSize = s + 'px'; }
  }
  function hpTv(hp) {                                                // nomor tersensor: bintang, diturunkan sedikit agar sejajar angka (data lama "•••" ikut jadi bintang)
    return esc(hp).replace(/[•*]+/g, function (m) { return '<span class="bintang">' + new Array(m.length + 1).join('*') + '</span>'; });
  }
  function foto(url) { return url ? '<img src="' + esc(url) + '" alt="">' : '<div class="ganti">' + ikon('hadiah') + '<span>Foto hadiah</span></div>'; }
  function labelUndian(r) { return !r ? '' : r.tipe === 'Grand Prize' ? '<b>Grand Prize · ' + esc(r.hadiah) + '</b>' : '<b>' + esc(r.hadiah) + '</b> · ' + esc(r.toko); }
  function labelBaris(r) { return !r ? '' : r.tipe === 'Undian' ? 'Undian ' + esc(r.toko) : r.tipe === 'Grand Prize' ? 'Grand Prize · ' + esc(r.hadiah) : esc(r.judul); }

  /* ---------- render per mode ---------- */
  function render(o) {
    o = o || {};
    if (!ST) { isi.innerHTML = '<div class="kosong-tengah" style="height:100%"><div class="cincin"></div><div>Memuat data acara…</div></div>'; return; }
    var m = ST.mode, s = ST.sesi;
    panggung.classList.toggle('mode-grand', m === 'grand');
    $('#pita').className = m === 'grand' ? 'gp-pita' : '';
    $('#judulAtas').textContent = m === 'grand' ? 'Undian ' + ST.acara.namaAcara : ST.acara.namaAcara;
    var html = '', bw = '';
    if (m === 'sesi' && s) {
      var tampil = s.pemenang.filter(function (w) { return !tunda[w.id]; });
      var n = Math.max(1, s.kuota, tampil.length), slot = '';
      for (var i = 0; i < n; i++) {
        var w = tampil[i];
        slot += w ? '<div class="slot isi-slot' + (o.muncul === w.id ? ' muncul' : '') + '"><span class="no">' + (i + 1) + '</span><div class="teks"><div class="nama">' + esc(w.nama) + '</div><div class="hp">' + hpTv(w.hp) + '</div></div></div>'
          : '<div class="slot kosong"><span class="no">' + (i + 1) + '</span><div class="teks"><div class="label-kosong">Pemenang ' + (i + 1) + '</div></div><span class="tanya">?</span></div>';
      }
      html = '<div class="sesi-grid"><section class="kartu-hadiah"><div class="foto-hadiah">' + foto(s.foto) + '</div><h2 class="nama-hadiah">' + esc(s.hadiah || s.judul) + '</h2>' +
        '<div class="baris-info"><span class="pill-toko">' + esc(s.toko) + '</span><span>' + tampil.length + ' dari ' + s.kuota + ' pemenang</span></div></section>' +
        '<section class="slot-daftar n' + Math.min(n, 4) + '">' + slot + '</section></div>';
      bw = '<span class="kiri">' + (ST.berikutUndian ? 'Berikutnya: ' + labelUndian(ST.berikutUndian) : 'Sesi undian terakhir') + '</span><span>' + esc(s.mulai) + '–' + esc(s.selesai) + ' · Sesi undian langsung</span>';
    } else if (m === 'grand' && s) {
      var g = s.pemenang.filter(function (w) { return !tunda[w.id]; })[0];
      html = '<div class="gp-kepala"><div class="label">' + ikon('mahkota') + 'Grand Prize</div><h1 id="gpJudul">' + esc(s.hadiah || s.judul) + '</h1></div>' +
        '<div class="gp-kartu' + (o.gpMuncul ? ' muncul' : '') + '"><div class="foto">' + (s.foto ? '<img src="' + esc(s.foto) + '" alt="">' : ikon('hadiah')) + '</div><div class="info">' +
        (g ? '<div class="label-info">Pemenang Utama</div><div class="nm" id="gpNama">' + esc(g.nama) + '</div><div class="hp">' + hpTv(g.hp) + '</div>' + (g.asal ? '<div class="asal">' + ikon('toko') + 'Asal: ' + esc(g.asal) + '</div>' : '')
          : '<div class="tanya">?</div><div class="tunggu">Siapa pemenangnya?</div><div class="label-info">Diundi dari semua toko</div>') + '</div></div>';
      isi.style.cssText = 'top:0;bottom:0;left:0;right:0';
      bw = '<span class="kiri">' + (ST.berikutUndian ? 'Berikutnya: ' + labelUndian(ST.berikutUndian) : 'Puncak acara') + '</span><span>' + esc(s.mulai) + '–' + esc(s.selesai) + ' · Diundi dari semua toko</span>';
    } else if (m === 'jeda') {
      var nx = ST.berikutUndian, rc = ST.recap, kembali = s ? s.selesai : '';
      var kartu = rc && rc.pemenang.length ? rc.pemenang.map(function (w) { return '<div class="kartu-recap"><span class="pill tint">' + esc(w.hadiah) + '</span><div class="nm">' + esc(w.nama) + '</div><div class="hp">' + hpTv(w.hp) + '</div></div>'; }).join('') : '';
      html = '<div class="jeda"><div class="kepala"><div><h1>' + esc(s ? s.judul : 'Jeda') + '</h1><div class="sub">Acara dilanjutkan pukul ' + esc(kembali) + '</div></div>' +
        (nx ? '<span class="pill-besar">' + ikon('jam') + 'Sesi berikutnya ' + esc(nx.mulai) + ' · ' + esc(nx.tipe === 'Grand Prize' ? 'Grand Prize' : nx.toko) + '</span>' : '') + '</div>' +
        (kartu ? '<div class="recap"><div class="judul-recap"><span>' + ikon('piala') + 'Pemenang ' + esc(rc.toko) + '</span><span class="pill abu" style="font-size:20px;padding:6px 16px">' + rc.pemenang.length + ' pemenang</span></div>' +
          '<div class="gulir"><div class="grid-recap' + (rc.pemenang.length > 20 ? ' k5' : '') + '">' + kartu + '</div></div></div>'
          : '<div class="kosong-tengah">' + ikon('hadiah') + '<div>Nantikan undian berikutnya!</div></div>') + '</div>';
      bw = '<span class="kiri">' + (nx ? 'Berikutnya: ' + labelUndian(nx) : '') + '</span><span>Kembali pukul ' + esc(kembali) + '</span>';
    } else if (m === 'rekap') {
      var rk = ST.rekap || { grand: [], toko: [] };
      var gp = rk.grand.length ? '<div class="grid-gp">' + rk.grand.map(function (w) { return '<div class="kartu-gp"><div class="atas-gp"><span class="pill tint">' + ikon('mahkota') + 'Grand Prize</span>' + (w.asal ? '<span class="pill kuning">' + esc(w.asal) + '</span>' : '') + '</div><div class="hd">' + esc(w.hadiah) + '</div><div class="nm">' + esc(w.nama) + '</div><div class="hp">' + hpTv(w.hp) + '</div></div>'; }).join('') + '</div>' : '<div></div>';
      var kol = rk.toko.map(function (t) {
        var grup = {}, urut = []; t.pemenang.forEach(function (w) { if (!grup[w.hadiah]) { grup[w.hadiah] = []; urut.push(w.hadiah); } grup[w.hadiah].push(w); });
        return '<div class="kol"><div class="kepala-kol"><span class="pill-toko">' + esc(t.toko) + '</span><small>' + t.pemenang.length + ' pemenang</small></div><div class="gulir"><div class="isi-kol">' +
          (urut.length ? urut.map(function (h) { return '<div class="sub-hd">' + esc(h) + '</div>' + grup[h].map(function (w) { return '<div class="baris"><b>' + esc(w.nama) + '</b><span>' + hpTv(w.hp) + '</span></div>'; }).join(''); }).join('') : '<div class="muted" style="font-size:20px;padding:12px 0">Belum ada pemenang</div>') + '</div></div></div>';
      }).join('');
      html = '<div class="rekap"><div class="kepala"><h1>Para Pemenang ' + esc(ST.acara.namaAcara.replace(/ Koperasi.*$/, '')) + '</h1><span class="pill tint" style="font-size:22px;padding:8px 20px">' + ikon('piala') + 'Rekapitulasi Akhir</span></div>' + gp +
        '<div class="kolom-toko" style="grid-template-columns:repeat(' + Math.max(1, rk.toko.length) + ',1fr)">' + kol + '</div></div>';
      bw = '<span style="flex:1;text-align:center">Terima kasih atas partisipasinya</span>';
    } else {                                                                     // sambutan / pembukaan / penutup
      var penutup = s && s.tipe === 'Penutup', nb = ST.berikut;
      html = '<div class="sambutan"><div class="konten">' +
        (s && !penutup && ST.modeLayar === 'auto' ? '<span class="pill tint alis">Sedang berlangsung · ' + esc(s.judul) + '</span>' : '') + '<div class="angka31">31</div>' +
        '<h1>' + (penutup ? 'Terima Kasih!' : 'Selamat Datang di ' + esc(ST.acara.judulLayar)) + '</h1>' +
        '<p>' + (penutup ? 'Selamat kepada seluruh pemenang. Sampai jumpa di perayaan berikutnya bersama Koperasi Karya Bersama.' : 'Mari rayakan kebersamaan dan nantikan pengundian hadiah spesial untuk seluruh anggota dan pelanggan.') + '</p></div></div>';
      bw = '<span class="kiri"><span class="titik kuning"></span>' + (nb ? 'Berikutnya: <b>' + labelBaris(nb) + '</b> · ' + esc(nb.mulai) : (penutup ? 'Acara selesai' : '')) + '</span><span style="font-size:22px">' + (s ? (s.urutan > 1 ? esc(s.mulai) + '–' + esc(s.selesai) : 'Acara segera dimulai') : '') + '</span><div class="progres"><i id="progresBar"></i></div>';
    }
    if (m !== 'grand') isi.style.cssText = '';
    isi.innerHTML = html; bawah.innerHTML = bw;
    $$('.slot .nama', isi).forEach(function (e) { pas(e, parseFloat(getComputedStyle(e).fontSize), 40); });
    pas($('.nama-hadiah', isi), 60, 34); pas($('#gpJudul'), 124, 64);
    var gn = $('#gpNama'); if (gn) pas(gn, 120, 60);
    $$('.foto-hadiah img, .gp-kartu .foto img', isi).forEach(function (im) { im.onerror = function () { im.replaceWith(document.createRange().createContextualFragment('<div class="ganti">' + ikon('hadiah') + '</div>')); }; });
    gulirOtomatis(); progres();
  }
  function gulirOtomatis() {
    $$('.gulir', isi).forEach(function (g) {
      var dalam = g.firstElementChild; if (!dalam) return;
      var lebih = dalam.scrollHeight - g.clientHeight;
      if (lebih > 8) { dalam.style.setProperty('--jarak', -lebih + 'px'); dalam.style.animationDuration = Math.max(14, lebih / 22) + 's'; dalam.style.animationDirection = 'alternate'; dalam.classList.add('jalan-gulir'); }
    });
  }
  function progres() {
    var b = $('#progresBar'); if (!b || !ST || !ST.sesi) return;
    var a = U.menit(ST.sesi.mulai), z = U.menit(ST.sesi.selesai), now = U.menitSekarang();
    b.style.width = (z > a ? Math.max(2, Math.min(100, (now - a) / (z - a) * 100)) : 0) + '%';
  }

  /* ---------- reveal pemenang baru ----------
     Aturan: setiap pemenang baru SELALU mendapat momennya (tidak dilewati walau operator sudah pindah sesi),
     animasi dipercepat bila antrean menumpuk, langsung tampil tanpa animasi bila tab TV tidak terlihat,
     dan pengaman waktu memastikan antrean tidak pernah macet. */
  function terbaru(id) {                                            // data pemenang terkini (nama bisa dikoreksi panitia); null = dibatalkan
    var x = null; if (!ST) return null;
    if (ST.sesi && ST.sesi.pemenang) ST.sesi.pemenang.forEach(function (w) { if (w.id === id) x = w; });
    if (!x) (ST.baru || []).forEach(function (b) { if (b.w.id === id) x = b.w; });
    return x;
  }
  function masihAda(id) { return !!terbaru(id); }
  function aman(fn) { try { fn(); } catch (e) { catatGalat('reveal: ' + (e && e.message)); } }
  var jaga = null, putaran = 0;
  function jalankanReveal() {
    if (sedangReveal || !antre.length) return;
    var item = antre.shift();
    if (!masihAda(item.w.id)) { delete tunda[item.w.id]; aman(render); return jalankanReveal(); }          // dibatalkan sebelum tampil
    if (document.hidden) { delete tunda[item.w.id]; render(); return jalankanReveal(); }                    // tab tak terlihat: langsung tampil
    sedangReveal = true; var saya = ++putaran;
    var sisa = antre.length, grand = item.sesi.tipe === 'Grand Prize', el = $('#reveal');
    var tik = grand ? (sisa ? 700 : 1200) : (sisa >= 3 ? 400 : sisa ? 650 : 1000);           // hitung mundur 3-2-1, dipercepat bila antrean menumpuk
    var tUndi = tik * 3, tKartu = sisa >= 3 ? 1800 : sisa ? 2800 : 4300;
    var selesai = function () { if (saya !== putaran) return; clearTimeout(jaga); sedangReveal = false; jalankanReveal(); };
    clearTimeout(jaga);
    jaga = setTimeout(function () {                                   // pengaman: paksa selesai bila sesuatu macet
      if (saya !== putaran) return; catatGalat('reveal dipaksa selesai'); el.hidden = true; delete tunda[item.w.id]; aman(render); putaran++; sedangReveal = false; jalankanReveal();
    }, tUndi + tKartu + 6000);
    try {
      el.hidden = false; el.className = 'reveal';
      el.innerHTML = '<div class="undi">' + (grand ? '<span class="label-gp">' + ikon('mahkota') + 'Grand Prize</span>' : '') + '<div class="hitung" id="hitung"><b>3</b></div><p>' + esc(item.sesi.hadiah) + (grand ? '' : ' · ' + esc(item.sesi.toko)) + '</p></div>';
      aman(function () { Suara.tik(3); });
      [2, 1].forEach(function (n, k) {
        setTimeout(function () {
          if (saya !== putaran) return;
          var h = $('#hitung'); if (h) h.innerHTML = '<b>' + n + '</b>';                  // elemen baru = animasi muncul diulang
          aman(function () { Suara.tik(n); });
        }, tik * (k + 1));
      });
    } catch (e) { catatGalat(e.message); }
    setTimeout(function () {
      if (saya !== putaran) return;
      try {
        var masih = ST && ST.sesi && ST.sesi.id === item.sesi.id, w = terbaru(item.w.id);
        if (!w) { el.hidden = true; delete tunda[item.w.id]; aman(render); return selesai(); }
        if (grand && masih && ST.mode === 'grand') {
          el.classList.add('keluar'); setTimeout(function () { el.hidden = true; }, 450);
          delete tunda[w.id]; aman(function () { render({ gpMuncul: true }); }); aman(function () { Suara.fanfare(true); konfeti(340, true); });
          setTimeout(function () { aman(function () { konfeti(160); }); }, 900); setTimeout(selesai, sisa ? 1600 : 2600);
          return;
        }
        el.innerHTML = '<div class="kartu-reveal"><div class="mini">' + (item.sesi.foto ? '<img src="' + esc(item.sesi.foto) + '" alt="">' : ikon('hadiah')) + '</div><span class="selamat">Selamat!</span>' +
          '<div class="nm" id="revNama">' + esc(w.nama) + '</div><div class="hp">' + hpTv(w.hp) + '</div><span class="pill-toko">' + esc(grand ? 'Grand Prize · ' + item.sesi.hadiah : item.sesi.toko + ' · ' + item.sesi.hadiah) + '</span></div>';
        aman(function () { pas($('#revNama'), 112, 56); Suara.fanfare(false); konfeti(sisa ? 120 : 190); });
      } catch (e) { catatGalat(e.message); }
      setTimeout(function () {
        if (saya !== putaran) return;
        el.classList.add('keluar');
        setTimeout(function () { el.hidden = true; delete tunda[item.w.id]; aman(function () { render({ muncul: item.w.id }); }); selesai(); }, 400);
      }, tKartu);
    }, tUndi);
  }

  /* ---------- terima status dari server ---------- */
  var muatFoto = {}, kunciRender = '';
  function terima(d) {
    ST = d;
    U.terapkanAksen(d.acara.aksen);
    var lk = $('#logoKiri'), ln = $('#logoKanan');
    var setLogo = function (img, url, def) { var u = url || def; if (img.getAttribute('data-src') !== u) { img.setAttribute('data-src', u); img.onerror = function () { img.onerror = null; img.src = def; }; img.src = u; } };
    setLogo(lk, d.acara.logoKiri, LOGO.kiri); setLogo(ln, d.acara.logoKanan, LOGO.kanan);
    (d.foto || []).forEach(function (u) { if (!muatFoto[u]) { muatFoto[u] = new Image(); muatFoto[u].src = u; } });
    var s = d.sesi, calon = [], animasi = d.acara.animasi !== false, langsung = null;     // animasi dimatikan admin → pemenang langsung masuk daftar
    if (!animasi && antre.length) { antre.forEach(function (it) { delete tunda[it.w.id]; }); antre.length = 0; }
    (d.baru || []).forEach(function (b) { calon.push(b); });                 // urut waktu, lintas sesi
    if (s && (s.tipe === 'Undian' || s.tipe === 'Grand Prize')) s.pemenang.forEach(function (w) { calon.push({ w: w, sesi: s }); });
    calon.forEach(function (c) {
      if (dilihat[c.w.id]) return; dilihat[c.w.id] = 1;
      if (!pertama && dimulai) {
        if (!animasi) { if (s && s.id === c.sesi.id) langsung = c.w.id; return; }
        tunda[c.w.id] = 1; antre.push({ w: c.w, sesi: s && s.id === c.sesi.id ? s : c.sesi });
      }
    });
    Object.keys(tunda).forEach(function (id) { if (!masihAda(id)) delete tunda[id]; });
    pertama = false;
    var salin = {}; Object.keys(d).forEach(function (x) { if (x !== 'v' && x !== 'ms' && x !== 'cached' && x !== 'tokenBaru') salin[x] = d[x]; });
    var k = U.hashData([salin, Object.keys(tunda).sort()]);
    if (dimulai) {
      if (k !== kunciRender) { kunciRender = k; aman(function () { render(langsung ? (s.tipe === 'Grand Prize' ? { gpMuncul: true } : { muncul: langsung }) : undefined); }); }
      jalankanReveal();
    }
  }
  var nPoll = 0, terakhirOk = 0, galatTerakhir = '';
  function catatGalat(m) { galatTerakhir = new Date().toLocaleTimeString('id-ID') + ' ' + m; if (window.console) console.warn('[TV]', m); }
  function ambil() {
    nPoll++;
    var segar = nPoll % 10 === 0;                                     // tiap ±25 dtk: baca langsung dari Sheets (kebal cache basi)
    return API.panggil('layar.state', segar ? { _sheet: true } : { v: ST ? ST.v : '' }).then(function (d) {
      setStatus(true); terakhirOk = Date.now(); if (!d.sama) terima(d); diag();
    }, function (e) { setStatus(false); catatGalat('koneksi: ' + (e && e.message)); diag(); });
  }

  /* ---------- panel diagnosis (tombol D) ---------- */
  function diag() {
    var el = $('#diag'); if (!el || el.hidden) return;
    var s = ST && ST.sesi;
    el.textContent = ['Versi  : layar v' + APP_VERSI + (API.versiServer ? ' · server v' + API.versiServer : ''), 'Server : ' + (API.demo ? 'MODE DEMO (config.js kosong)' : 'Apps Script · ' + API.lastMs + ' ms'),
      'Poll   : #' + nPoll + ' · terakhir sukses ' + (terakhirOk ? Math.round((Date.now() - terakhirOk) / 1000) + ' dtk lalu' : '-'),
      'Data   : ' + (ST ? ST.v : '-') + ' · mode ' + (ST ? ST.mode : '-'),
      'Sesi   : ' + (s ? s.urutan + '. ' + s.label + ' · ' + s.pemenang.length + '/' + s.kuota + ' di server' : '-'),
      'Antrean: ' + antre.length + ' menunggu · ' + (sedangReveal ? 'sedang animasi' : 'diam') + ' · ' + Object.keys(tunda).length + ' ditahan',
      'Tab    : ' + (document.hidden ? 'TERSEMBUNYI (diperlambat browser)' : 'terlihat'),
      'Galat  : ' + (galatTerakhir || '-')].join('\n');
  }
  setInterval(diag, 1000);

  /* ---------- mulai ---------- */
  function mintaWakeLock() { try { if (navigator.wakeLock && document.visibilityState === 'visible') navigator.wakeLock.request('screen').then(function (l) { wakeLock = l; }).catch(function () { }); } catch (e) { } }
  document.addEventListener('visibilitychange', function () { if (dimulai && !document.hidden) mintaWakeLock(); });
  function layarPenuh() {
    try {
      var d = document, de = d.documentElement;
      if (!(d.fullscreenElement || d.webkitFullscreenElement)) { var r = de.requestFullscreen || de.webkitRequestFullscreen; if (r) { var pr = r.call(de); if (pr && pr.catch) pr.catch(function () { }); } }
      else { var x = d.exitFullscreen || d.webkitExitFullscreen; if (x) { var px = x.call(d); if (px && px.catch) px.catch(function () { }); } }
    } catch (e) { catatGalat('layar penuh: ' + e.message); }
  }
  function mulai() {
    if (dimulai) return; dimulai = true;
    aman(function () { Suara.buka(); }); mintaWakeLock(); layarPenuh();
    $('#layarMulai').hidden = true; $('#layarUtama').hidden = false; kunciRender = ''; aman(render);
  }
  $('#btnMulai').innerHTML = ikon('putar') + 'Mulai Layar';
  $('#btnMulai').onclick = mulai;
  addEventListener('keydown', function (e) {
    if (e.key === 'f' || e.key === 'F') layarPenuh();
    if (e.key === 'm' || e.key === 'M') { Suara.mati = !Suara.mati; U.toast(Suara.mati ? 'Suara dimatikan' : 'Suara aktif'); }
    if (e.key === 'd' || e.key === 'D') { var g = $('#diag'); g.hidden = !g.hidden; diag(); }
    if (e.key === 'Enter' && !dimulai) mulai();
  });

  API.siap().then(function () {
    if (API.demo) $('#catatanDemo').hidden = false;
    API.hangatkan('tv');
    var p = new Poller(ambil, 1500); p.selaluJalan = true; p.mulai();
  }, function (e) { U.toast(e.message, 'bad', 8000); });
})();
