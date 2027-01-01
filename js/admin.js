/* admin.js — Panel admin: Pemenang, Rundown, Hadiah, Toko & PIN, Pengaturan.
   Semua halaman dirender dari satu data boot (0 panggilan saat pindah menu, polling ringan bercek versi).
   Ekspor: Excel (.xlsx asli, dibuat di browser) & PDF (halaman cetak). */
(function () {
  'use strict';
  var $ = U.$, $$ = U.$$, esc = U.esc, ikon = U.ikon;
  var sesi = new Sesi('admin'), B = null, hal = 'pemenang', tulisBerjalan = 0;
  var F = { cari: '', toko: '', hadiah: '', status: '', hal: 1 };            // filter pemenang
  var RD = null, rdKotor = false, rdSalah = {};                             // draft editor rundown
  var MENU = [['pemenang', 'piala', 'Pemenang'], ['rundown', 'kalender', 'Rundown'], ['hadiah', 'hadiah', 'Hadiah'], ['toko', 'toko', 'Toko & PIN'], ['pengaturan', 'setelan', 'Pengaturan']];
  API.saatToken = function (t) { sesi.simpan(t); };
  API.saatAuthHabis = function (m) { keluar(m); };

  /* ================= LOGIN ================= */
  $('#formLogin').onsubmit = function (e) {
    e.preventDefault();
    var pin = $('#inPin').value.replace(/\D/g, ''), btn = $('#btnMasuk');
    if (pin.length !== 6) { U.tampilSalah(this, { pin: 'PIN admin terdiri dari 6 digit angka.' }); return; }
    btn.setAttribute('aria-busy', 'true');
    API.panggil('auth.login', { pin: pin, khusus: 'admin' }, { lengkap: true, sesudah: [['boot', {}]] }).then(function (res) {
      sesi.simpan(res.data.token); $('#inPin').value = '';
      var b = res.sesudah && res.sesudah[0];
      return b && b.ok ? b.data : API.panggil('boot', {});
    }).then(function (d) { terapkan(d); tampilApp(); }, function (er) { U.tampilSalah($('#formLogin'), { pin: er.message }); $('#inPin').select(); })
      .then(function () { btn.removeAttribute('aria-busy'); });
  };
  function tampilLogin() { $('#layarApp').hidden = true; $('#barSimpan').hidden = true; $('#layarLogin').hidden = false; setTimeout(function () { $('#inPin').focus(); }, 50); API.hangatkan('admin'); }
  function tampilApp() { $('#layarLogin').hidden = true; $('#layarApp').hidden = false; dariHash(); }
  function keluar(pesan) { sesi.hapus(); B = null; RD = null; rdKotor = false; tampilLogin(); if (pesan) $('#loginSalah').textContent = pesan; }

  /* ================= DATA ================= */
  function terapkan(d) {
    if (!d || d.sama) return;
    B = d; sesi.simpanBoot(d); U.terapkanAksen(d.acara.aksen);
    if (!rdKotor) RD = null;
    if (!$('#layarApp').hidden) {
      var f = document.activeElement;
      if (f && $('#konten').contains(f) && /INPUT|TEXTAREA|SELECT/.test(f.tagName) && hal !== 'pemenang') { kepala(); return; }
      render();
    }
  }
  function tulis(aksi, p) {
    tulisBerjalan++;
    return API.panggil(aksi, p || {}, { lengkap: true, sesudah: [['boot', {}]] }).then(function (res) {
      tulisBerjalan--; var b = res.sesudah && res.sesudah[0]; if (b && b.ok) terapkan(b.data); return res.data;
    }, function (e) { tulisBerjalan--; throw e; });
  }
  var poller = new Poller(function () {
    if (!B || tulisBerjalan) return;
    nPollA++;
    var segar = nPollA % 7 === 0;                                // tiap ±40 dtk: baca langsung dari Sheets
    return API.panggil('boot', segar ? { _sheet: true } : { v: B.v }).then(function (d) { sinkron(true); if (!d.sama && !tulisBerjalan && U.hashData(d) !== U.hashData(B)) terapkan(d); }, function () { sinkron(false); });
  }, 5000);
  var nPollA = 0;
  function sinkron(ok) { var s = $('#statusSinkron'); s.innerHTML = ok ? '<span class="titik hijau"></span>Live' : '<span class="titik oranye"></span>Menyambung ulang…'; }
  function hd(id) { return B.hadiah.filter(function (h) { return h.id === id; })[0]; }
  function tk(id) { return B.toko.filter(function (t) { return t.id === id; })[0]; }
  function undian(r) { return r.tipe === 'Undian' || r.tipe === 'Grand Prize'; }

  /* ================= SHELL & ROUTER ================= */
  function dariHash() { var h = (location.hash || '').replace(/^#\/?/, ''); hal = MENU.some(function (m) { return m[0] === h; }) ? h : 'pemenang'; render(); }
  addEventListener('hashchange', function () {
    var baru = (location.hash || '').replace(/^#\/?/, '');
    if (hal === 'rundown' && baru !== 'rundown' && rdKotor && !confirm('Perubahan rundown belum disimpan. Tinggalkan halaman?')) { history.replaceState(null, '', '#/rundown'); return; }
    if (baru !== 'rundown') { rdKotor = false; RD = null; }
    dariHash(); $('#sidebar').classList.remove('buka'); scrollTo(0, 0);
  });
  function kepala() {
    $('#nav').innerHTML = MENU.map(function (m) { return '<a href="#/' + m[0] + '"' + (hal === m[0] ? ' aria-current="page"' : '') + '>' + ikon(m[1]) + m[2] + '</a>'; }).join('');
    $('#namaAcara').textContent = 'Undian ' + B.acara.namaAcara;
    $('#badgeUji').innerHTML = (B.modeUji ? '<span class="pill tint"><span class="titik kuning"></span>Mode uji coba</span> ' : '') + (API.demo ? '<span class="pill slate">Mode demo</span>' : '');
  }
  function render() {
    if (!B) return;
    kepala();
    var k = $('#konten'), g0 = $('#rdGulir'), gs = g0 ? g0.scrollTop : 0;
    k.innerHTML = hal === 'rundown' ? halRundown() : hal === 'hadiah' ? halHadiah() : hal === 'toko' ? halToko() : hal === 'pengaturan' ? halPengaturan() : halPemenang();
    pasang[hal] && pasang[hal]();
    var g1 = $('#rdGulir'); if (g1 && g0) g1.scrollTop = gs;
    barSimpan();
  }
  $('#btnMenu').innerHTML = ikon('menu'); $('#btnMenu').onclick = function () { $('#sidebar').classList.toggle('buka'); };
  $('#lnkTv').innerHTML = ikon('tv') + '<span>Buka Layar TV</span>' + ikon('luar');
  $('#lnkPanitia').innerHTML = ikon('hp') + 'Aplikasi Panitia';
  $('#btnKeluar').innerHTML = ikon('keluar') + 'Keluar';
  $('#btnKeluar').onclick = function () { U.dialog({ ikon: 'keluar', judul: 'Keluar dari admin?', ya: 'Keluar', bahaya: true }).then(function (ok) { if (ok) keluar(); }); };

  /* ================= PEMENANG ================= */
  function pemenangTersaring() {
    var q = F.cari.trim().toLowerCase(), qd = q.replace(/\D/g, '');
    return B.pemenang.filter(function (w) {
      if (F.toko && (F.toko === 'gp' ? w.toko !== 'Grand Prize' : w.toko !== F.toko)) return false;
      if (F.hadiah && w.hadiah !== F.hadiah) return false;
      if (F.status && w.status !== F.status) return false;
      if (q && w.nama.toLowerCase().indexOf(q) < 0 && !(qd.length >= 3 && String(w.hp).indexOf(qd) >= 0)) return false;
      return true;
    }).slice().reverse();
  }
  function halPemenang() {
    var und = B.rundown.filter(undian), gp = und.filter(function (r) { return r.tipe === 'Grand Prize'; });
    var target = und.reduce(function (a, r) { return a + r.kuota; }, 0), tercatat = B.pemenang.filter(function (w) { return w.status !== 'Dibatalkan'; }).length;
    var selesai = und.filter(function (r) { return r.jumlah >= r.kuota; }).length, gpSelesai = gp.filter(function (r) { return r.jumlah >= r.kuota; }).length;
    var kartu = function (lbl, ik, a, b) { var p = U.persen(a, b); return '<div class="panel"><div class="lbl"><span>' + lbl + '</span>' + ikon(ik) + '</div><div class="nilai angka">' + a + '/' + b + '<small>' + p + '%</small></div><div class="bar-prog" style="height:6px;background:#F0EFEA;border-radius:9px;overflow:hidden"><i style="display:block;height:100%;width:' + p + '%;background:var(--aksen)"></i></div></div>'; };
    var daftar = pemenangTersaring(), per = 15, nHal = Math.max(1, Math.ceil(daftar.length / per)); F.hal = Math.min(F.hal, nHal);
    var potong = daftar.slice((F.hal - 1) * per, F.hal * per), sesiNo = {}; B.rundown.forEach(function (r) { sesiNo[r.id] = r.urutan; });
    var opsiToko = '<option value="">Semua toko</option>' + B.toko.map(function (t) { return '<option' + (F.toko === t.nama ? ' selected' : '') + '>' + esc(t.nama) + '</option>'; }).join('') + '<option value="gp"' + (F.toko === 'gp' ? ' selected' : '') + '>Grand Prize</option>';
    var namaHadiah = []; B.pemenang.forEach(function (w) { if (namaHadiah.indexOf(w.hadiah) < 0) namaHadiah.push(w.hadiah); });
    var opsiHadiah = '<option value="">Semua hadiah</option>' + namaHadiah.map(function (h) { return '<option' + (F.hadiah === h ? ' selected' : '') + '>' + esc(h) + '</option>'; }).join('');
    var opsiStatus = '<option value="">Semua status</option>' + ['Tampil', 'Dibatalkan'].map(function (s) { return '<option' + (F.status === s ? ' selected' : '') + '>' + s + '</option>'; }).join('');
    var baris = potong.map(function (w) {
      var batal = w.status === 'Dibatalkan';
      return '<tr class="' + (batal ? 'batal' : '') + '"><td class="angka muted">' + esc(String(w.waktu).slice(11, 19)) + '</td><td>Sesi ' + (sesiNo[w.rundownId] || '–') + '</td><td><b>' + esc(w.hadiah) + '</b></td>' +
        '<td><span class="pill ' + (w.toko === 'Grand Prize' ? 'tint' : 'kuning') + '">' + esc(w.toko === 'Grand Prize' ? 'Grand Prize' : w.toko.replace(/^Toko /, '')) + '</span>' + (w.asalToko ? '<div class="bantuan">' + esc(w.asalToko) + '</div>' : '') + '</td>' +
        '<td class="nm">' + esc(w.nama) + (w.uji ? ' <span class="pill abu">uji</span>' : '') + '</td><td class="angka">' + esc(U.formatHp(w.hp)) + '</td>' +
        '<td>' + (batal ? '<span class="pill bad">Dibatalkan</span>' : '<span class="pill ok">Tampil</span>') + '</td>' +
        '<td class="aksi-sel">' + (batal ? '<button class="btn ikon-saja" data-pulih="' + esc(w.id) + '" title="Pulihkan">' + ikon('pulih') + '</button>' : '<button class="btn ikon-saja" data-ubah="' + esc(w.id) + '" title="Koreksi">' + ikon('pensil') + '</button><button class="btn ikon-saja" data-batal="' + esc(w.id) + '" title="Batalkan">' + ikon('batal') + '</button>') + '</td></tr>';
    }).join('');
    var nomor = ''; for (var i = 1; i <= nHal; i++) if (nHal <= 7 || i === 1 || i === nHal || Math.abs(i - F.hal) <= 1) nomor += '<button class="btn" data-hal="' + i + '"' + (i === F.hal ? ' aria-current="page"' : '') + '>' + i + '</button>';
    return '<div class="kepala-hal"><div><h1>Data Pemenang</h1><p>Pantau dan kelola daftar pemenang undian secara real-time.</p></div></div>' +
      '<div class="kpi">' + kartu('Pemenang tercatat', 'pengguna', tercatat, target) + kartu('Sesi undian selesai', 'centang', selesai, und.length) + kartu('Grand prize', 'mahkota', gpSelesai, gp.length) + '</div>' +
      '<div class="panel filter"><div class="cari">' + ikon('cari') + '<input class="input" id="fCari" placeholder="Cari nama atau no. HP…" value="' + esc(F.cari) + '"></div>' +
      '<select class="input" id="fToko" aria-label="Filter toko">' + opsiToko + '</select><select class="input" id="fHadiah" aria-label="Filter hadiah">' + opsiHadiah + '</select><select class="input" id="fStatus" aria-label="Filter status">' + opsiStatus + '</select>' +
      '<span class="spasi"></span><button class="btn" id="btnXlsx">' + ikon('excel') + 'Ekspor Excel</button><button class="btn" id="btnPdf">' + ikon('cetak') + 'Ekspor PDF</button></div>' +
      '<div class="panel"><div class="tabel-wadah"><table class="tabel"><thead><tr><th>Waktu</th><th>Sesi</th><th>Hadiah</th><th>Toko</th><th>Nama</th><th>No. HP</th><th>Status</th><th style="text-align:right">Aksi</th></tr></thead><tbody>' +
      (baris || '<tr><td colspan="8"><div class="kosong-daftar" style="text-align:center;padding:36px;color:var(--ink2)">' + ikon('piala') + '<div>' + (B.pemenang.length ? 'Tidak ada data yang cocok dengan filter.' : 'Belum ada pemenang tercatat.') + '</div></div></td></tr>') +
      '</tbody></table></div><div class="halaman"><span>Menampilkan <b>' + potong.length + '</b> dari <b>' + daftar.length + '</b> pemenang</span><div class="nomor">' + nomor + '</div></div></div>';
  }
  var pasang = {};
  pasang.pemenang = function () {
    var c = $('#fCari'); c.oninput = U.debounce(function () { F.cari = c.value; F.hal = 1; var pos = c.selectionStart; render(); var c2 = $('#fCari'); c2.focus(); try { c2.setSelectionRange(pos, pos); } catch (e) { } }, 220);
    $('#fToko').onchange = function () { F.toko = this.value; F.hal = 1; render(); };
    $('#fHadiah').onchange = function () { F.hadiah = this.value; F.hal = 1; render(); };
    $('#fStatus').onchange = function () { F.status = this.value; F.hal = 1; render(); };
    $('#btnXlsx').onclick = eksporXlsx; $('#btnPdf').onclick = eksporPdf;
  };
  $('#konten').addEventListener('click', function (e) {
    var b = e.target.closest('button'); if (!b || !B) return;
    if (b.hasAttribute('data-hal')) { F.hal = +b.getAttribute('data-hal'); render(); return; }
    if (b.hasAttribute('data-ubah')) return ubahPemenang(b.getAttribute('data-ubah'));
    if (b.hasAttribute('data-batal')) return batalPemenang(b.getAttribute('data-batal'));
    if (b.hasAttribute('data-pulih')) return tulis('pemenang.pulihkan', { id: b.getAttribute('data-pulih') }).then(function () { U.toast('Pemenang dipulihkan.', 'ok'); }, function (er) { U.toast(er.message, 'bad', 5000); });
  });
  function cariW(id) { return B.pemenang.filter(function (w) { return w.id === id; })[0]; }
  function ubahPemenang(id) {
    var w = cariW(id); if (!w) return;
    var gp = w.toko === 'Grand Prize', asalId = ((B.toko.filter(function (t) { return t.nama === w.asalToko; })[0]) || {}).id || '';
    U.dialog({ judul: 'Koreksi pemenang', ya: 'Simpan',
      isi: '<form novalidate onsubmit="return false" style="display:grid;gap:14px;text-align:left"><div class="isian"><label for="eNama">Nama pemenang</label><input class="input" id="eNama" name="nama" maxlength="60" value="' + esc(w.nama) + '"><div class="pesan-salah" data-salah="nama"></div></div>' +
        '<div class="isian"><label for="eHp">No. HP</label><input class="input angka" id="eHp" name="hp" inputmode="tel" maxlength="18" value="' + esc(U.formatHp(w.hp)) + '"><div class="pesan-salah" data-salah="hp"></div></div>' +
        (gp ? '<div class="isian"><label for="eAsal">Asal toko</label><select class="input" id="eAsal">' + B.toko.map(function (t) { return '<option value="' + esc(t.id) + '"' + (t.id === asalId ? ' selected' : '') + '>' + esc(t.nama) + '</option>'; }).join('') + '</select></div>' : '') + '</form>',
      saatYa: function (dlg) {
        var p = { id: id, nama: $('#eNama', dlg).value.trim(), hp: U.normHp($('#eHp', dlg).value) };
        if (gp) p.asalTokoId = $('#eAsal', dlg).value;
        var s = {}; if (p.nama.length < 2) s.nama = 'Nama wajib diisi'; if (!U.hpValid(p.hp)) s.hp = 'No. HP harus 10–13 digit dan diawali 08';
        if (Object.keys(s).length) { U.tampilSalah(dlg, s); return false; }
        return tulis('pemenang.ubah', p).then(function () { U.toast('Koreksi tersimpan.', 'ok'); }, function (er) { if (er.fields) U.tampilSalah(dlg, er.fields); else U.toast(er.message, 'bad'); return false; });
      } });
  }
  function batalPemenang(id) {
    var w = cariW(id); if (!w) return;
    U.dialog({ ikon: 'batal', jenisIkon: 'bad', judul: 'Batalkan pemenang?', isi: '<p><b>' + esc(w.nama) + '</b> · ' + esc(w.hadiah) + '<br>Nama hilang dari layar TV dan slot sesi terbuka lagi.</p>', ya: 'Ya, batalkan', bahaya: true,
      saatYa: function () { return tulis('pemenang.batal', { id: id }).then(function () { U.toast('Pemenang dibatalkan.', 'ok'); }, function (er) { U.toast(er.message, 'bad'); return false; }); } });
  }

  /* ---------- ekspor Excel (.xlsx) ---------- */
  function barisEkspor() {
    var sesiNo = {}; B.rundown.forEach(function (r) { sesiNo[r.id] = r.urutan; });
    return pemenangTersaring().slice().reverse().map(function (w, i) { return [i + 1, w.waktu, sesiNo[w.rundownId] || '', w.toko, w.hadiah, w.asalToko, w.nama, w.hp, w.status, w.oleh]; });
  }
  var CRC = (function () { var t = []; for (var n = 0; n < 256; n++) { var c = n; for (var k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  function crc32(b) { var c = 0xFFFFFFFF; for (var i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 0xFF] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
  function zip(files) {                                                             // ZIP tanpa kompresi (store)
    var enc = new TextEncoder(), lokal = [], pusat = [], ofs = 0;
    var u16 = function (v) { return [v & 255, (v >> 8) & 255]; }, u32 = function (v) { return [v & 255, (v >> 8) & 255, (v >> 16) & 255, (v >>> 24) & 255]; };
    files.forEach(function (f) {
      var nama = enc.encode(f[0]), data = enc.encode(f[1]), crc = crc32(data);
      var kepala = [].concat(u32(0x04034b50), u16(20), u16(0x0800), u16(0), u16(0), u16(0x21), u32(crc), u32(data.length), u32(data.length), u16(nama.length), u16(0));
      lokal.push(new Uint8Array(kepala), nama, data);
      pusat.push(new Uint8Array([].concat(u32(0x02014b50), u16(20), u16(20), u16(0x0800), u16(0), u16(0), u16(0x21), u32(crc), u32(data.length), u32(data.length), u16(nama.length), u16(0), u16(0), u16(0), u16(0), u32(0), u32(ofs))), nama);
      ofs += kepala.length + nama.length + data.length;
    });
    var ukPusat = pusat.reduce(function (a, x) { return a + x.length; }, 0);
    var akhir = new Uint8Array([].concat(u32(0x06054b50), u16(0), u16(0), u16(files.length), u16(files.length), u32(ukPusat), u32(ofs), u16(0)));
    return new Blob(lokal.concat(pusat, [akhir]), { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  }
  function xlsx(judul, kepalaKol, baris, opsi) {
    opsi = opsi || {}; var namaLembar = opsi.lembar || 'Pemenang';
    var x = function (s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, ''); };
    var kol = function (i) { var s = ''; i++; while (i) { var m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = Math.floor((i - 1) / 26); } return s; };
    var sel = function (v, r, c, gaya) { var ref = kol(c) + r; return typeof v === 'number' ? '<c r="' + ref + '"' + (gaya ? ' s="' + gaya + '"' : '') + '><v>' + v + '</v></c>' : '<c r="' + ref + '" t="inlineStr"' + (gaya ? ' s="' + gaya + '"' : '') + '><is><t xml:space="preserve">' + x(v) + '</t></is></c>'; };
    var semua = [[judul], []].concat([kepalaKol], baris);
    var data = semua.map(function (b, i) { return '<row r="' + (i + 1) + '">' + b.map(function (v, j) { return sel(v, i + 1, j, i === 0 ? 2 : i === 2 ? 1 : 0); }).join('') + '</row>'; }).join('');
    var lebar = (opsi.lebar || [6, 20, 7, 18, 22, 18, 28, 16, 12, 14]).map(function (w, i) { return '<col min="' + (i + 1) + '" max="' + (i + 1) + '" width="' + w + '" customWidth="1"/>'; }).join('');
    var sheet = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"><pane ySplit="3" topLeftCell="A4" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>' + lebar + '</cols><sheetData>' + data + '</sheetData><autoFilter ref="A3:' + kol(kepalaKol.length - 1) + (semua.length) + '"/></worksheet>';
    var gaya = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="3"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="14"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFFFCA28"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="3"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/><xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>';
    return zip([
      ['[Content_Types].xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>'],
      ['_rels/.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>'],
      ['xl/workbook.xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="' + namaLembar + '" sheetId="1" r:id="rId1"/></sheets><definedNames><definedName name="_xlnm._FilterDatabase" localSheetId="0" hidden="1">' + namaLembar + '!$A$3:$' + kol(kepalaKol.length - 1) + '$' + semua.length + '</definedName></definedNames></workbook>'],
      ['xl/_rels/workbook.xml.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>'],
      ['xl/worksheets/sheet1.xml', sheet], ['xl/styles.xml', gaya]
    ]);
  }
  function unduh(blob, nama) { var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = nama; document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1500); }
  function tglFile() { var d = new Date(); return d.getFullYear() + ('0' + (d.getMonth() + 1)).slice(-2) + ('0' + d.getDate()).slice(-2) + '-' + ('0' + d.getHours()).slice(-2) + ('0' + d.getMinutes()).slice(-2); }
  function eksporXlsx() {
    var rows = barisEkspor(); if (!rows.length) return U.toast('Tidak ada data untuk diekspor.', 'info');
    unduh(xlsx('Daftar Pemenang Undian ' + B.acara.namaAcara, ['No', 'Waktu', 'Sesi', 'Toko', 'Hadiah', 'Asal Toko', 'Nama', 'No. HP', 'Status', 'Diinput oleh'], rows), 'Pemenang-Undian-HUT31-' + tglFile() + '.xlsx');
    U.toast('File Excel diunduh (' + rows.length + ' baris).', 'ok');
  }
  function eksporPdf() {
    var rows = barisEkspor(); if (!rows.length) return U.toast('Tidak ada data untuk diekspor.', 'info');
    var w = open('', '_blank'); if (!w) return U.toast('Izinkan pop-up untuk mencetak PDF.', 'warn');
    var logo = new URL('./img/logo-kkb.png', location.href).href, logo2 = new URL('./img/logo-aciro.png', location.href).href;
    w.document.write('<!DOCTYPE html><html lang="id"><head><meta charset="utf-8"><title>Daftar Pemenang · ' + esc(B.acara.namaAcara) + '</title><style>@page{size:A4 landscape;margin:12mm}body{font-family:"Plus Jakarta Sans",Arial,sans-serif;color:#1A1A1A;font-size:11px}header{display:flex;align-items:center;gap:14px;border-bottom:3px solid #FFCA28;padding-bottom:10px;margin-bottom:12px}header img{height:46px}header img.k{height:26px;margin-left:auto}h1{font-size:18px;margin:0}p{margin:2px 0;color:#6B6B6B}table{width:100%;border-collapse:collapse}th{background:#FFF8E1;text-align:left;padding:6px;border:1px solid #E5E2D8;font-size:10.5px}td{padding:6px;border:1px solid #ECECEC;vertical-align:top}tr.b td{color:#999;text-decoration:line-through}td.tt{width:110px}</style></head><body><header><img src="' + logo + '"><div><h1>Daftar Pemenang Undian ' + esc(B.acara.namaAcara) + '</h1><p>Dicetak ' + new Date().toLocaleString('id-ID') + ' · ' + rows.length + ' baris</p></div><img class="k" src="' + logo2 + '"></header><table><thead><tr><th>No</th><th>Waktu</th><th>Sesi</th><th>Toko</th><th>Hadiah</th><th>Asal toko</th><th>Nama</th><th>No. HP</th><th>Status</th><th>Tanda terima</th></tr></thead><tbody>' +
      rows.map(function (r) { return '<tr' + (r[8] === 'Dibatalkan' ? ' class="b"' : '') + '><td>' + r[0] + '</td><td>' + esc(r[1]) + '</td><td>' + r[2] + '</td><td>' + esc(r[3]) + '</td><td>' + esc(r[4]) + '</td><td>' + esc(r[5]) + '</td><td><b>' + esc(r[6]) + '</b></td><td>' + esc(U.formatHp(r[7])) + '</td><td>' + esc(r[8]) + '</td><td class="tt"></td></tr>'; }).join('') +
      '</tbody></table><script>window.onload=function(){setTimeout(function(){window.print()},300)}<\/script></body></html>');
    w.document.close();
  }

  /* ================= RUNDOWN ================= */
  function draftAwal() {
    return { jamMulai: (B.acara.jamMulai || '09:00').replace('.', ':'), rows: B.rundown.map(function (r) { return { id: r.id, tipe: r.tipe, judul: r.judul, tokoId: r.tokoId, hadiahId: r.hadiahId, kuota: r.kuota, durasi: r.durasi, catatan: r.catatan, jumlah: r.jumlah }; }) };
  }
  function halRundown() {
    if (!RD) RD = draftAwal();
    var t = U.menit(RD.jamMulai), rows = RD.rows, und = 0, pmg = 0;
    var opsiTipe = function (v) { return ['Pembukaan', 'Undian', 'Jeda', 'Grand Prize', 'Penutup'].map(function (x) { return '<option' + (x === v ? ' selected' : '') + '>' + x + '</option>'; }).join(''); };
    var opsiToko = function (v) { return '<option value="">Pilih toko</option>' + B.toko.filter(function (x) { return x.aktif || x.id === v; }).map(function (x) { return '<option value="' + esc(x.id) + '"' + (x.id === v ? ' selected' : '') + '>' + esc(x.nama) + '</option>'; }).join(''); };
    var opsiHadiah = function (v, gp) { return '<option value="">Pilih hadiah</option>' + B.hadiah.filter(function (h) { return h.aktif || h.id === v; }).sort(function (a, b) { return (a.kategori === 'Grand Prize') === gp ? -1 : 1; }).map(function (h) { return '<option value="' + esc(h.id) + '"' + (h.id === v ? ' selected' : '') + '>' + esc(h.nama) + (h.kategori === 'Grand Prize' ? ' ★' : '') + '</option>'; }).join(''); };
    var isi = rows.map(function (r, i) {
      var mulai = U.menit('00:00') + t, d = Math.max(0, +r.durasi || 0); t += d;
      var u = r.tipe === 'Undian' || r.tipe === 'Grand Prize'; if (u) { und++; pmg += +r.kuota || 0; }
      var jam = function (m) { m = ((m % 1440) + 1440) % 1440; return ('0' + Math.floor(m / 60)).slice(-2) + '.' + ('0' + (m % 60)).slice(-2); };
      var kelas = (r.tipe === 'Jeda' ? 'jeda' : r.tipe === 'Grand Prize' ? 'gp' : '') + (rdSalah[i] ? ' salah' : '');
      var h = hd(r.hadiahId);
      return '<tr class="' + kelas + '" data-i="' + i + '" title="' + esc(rdSalah[i] || '') + '"><td><span class="geser"><span class="pegangan" draggable="true" data-pegang="' + i + '" title="Geser untuk mengurutkan">' + ikon('geser') + '</span><span class="panah"><button class="btn" data-naik="' + i + '" aria-label="Naikkan" title="Naikkan">' + ikon('naik') + '</button><button class="btn" data-turun="' + i + '" aria-label="Turunkan" title="Turunkan">' + ikon('turun') + '</button></span></span></td>' +
        '<td><span class="waktu" title="Dihitung otomatis: jam mulai acara + durasi baris-baris di atasnya">' + ikon('jam') + jam(mulai) + '–' + jam(mulai + d) + '</span></td>' +
        '<td><input class="input" data-f="judul" value="' + esc(r.judul) + '" placeholder="' + (u ? 'Otomatis: nama hadiah' : 'Nama acara') + '" title="' + esc(r.judul) + '"></td>' +
        '<td><select class="input" data-f="tipe"' + (r.jumlah ? ' disabled title="Sudah ada pemenang"' : '') + '>' + opsiTipe(r.tipe) + '</select></td>' +
        '<td>' + (r.tipe === 'Undian' ? '<select class="input" data-f="tokoId">' + opsiToko(r.tokoId) + '</select>' : '<span class="muted">' + (r.tipe === 'Grand Prize' ? 'Semua toko' : '—') + '</span>') + '</td>' +
        '<td>' + (u ? '<div class="hd-sel">' + (h && h.foto ? '<img src="' + esc(h.foto) + '" alt="">' : '') + '<select class="input" data-f="hadiahId">' + opsiHadiah(r.hadiahId, r.tipe === 'Grand Prize') + '</select></div>' : '<span class="muted">—</span>') + '</td>' +
        '<td>' + (u ? '<span class="stepper"><button type="button" data-step="-1" aria-label="Kurangi">' + ikon('minus') + '</button><input data-f="kuota" inputmode="numeric" value="' + esc(r.kuota) + '" aria-label="Jumlah pemenang"><button type="button" data-step="1" aria-label="Tambah">' + ikon('plus') + '</button></span>' + (r.jumlah ? '<span class="tercatat">' + r.jumlah + ' tercatat</span>' : '') : '<span class="muted">—</span>') + '</td>' +
        '<td><input class="input angka" data-f="durasi" inputmode="numeric" value="' + esc(r.durasi) + '" aria-label="Durasi menit"></td>' +
        '<td><input class="input" data-f="catatan" value="' + esc(r.catatan) + '" placeholder="Catatan" title="' + esc(r.catatan) + '"></td>' +
        '<td><button class="btn ikon-saja" data-hapus="' + i + '" aria-label="Hapus baris"' + (r.jumlah ? ' disabled title="Sudah ada pemenang"' : '') + '>' + ikon('sampah') + '</button></td></tr>';
    }).join('');
    var selesai = ((t % 1440) + 1440) % 1440;
    return '<div class="kepala-hal"><div><h1>Editor Rundown Acara</h1><p>Jam dihitung otomatis dari jam mulai + durasi. <b>Enter</b>: baris bawah · <b>Shift+Enter</b>: baris atas.</p></div></div>' +
      '<div class="panel rd-alat"><label for="inJamMulai">Jam mulai acara <input class="input angka" type="time" id="inJamMulai" value="' + esc(RD.jamMulai) + '"></label><span class="ringkas">' + ikon('jam') + und + ' sesi · ' + pmg + ' pemenang · selesai <b>' + ('0' + Math.floor(selesai / 60)).slice(-2) + '.' + ('0' + (selesai % 60)).slice(-2) + '</b></span>' +
      '<span class="aksi"><button class="btn" id="btnImporRd">' + ikon('unggah') + 'Impor Excel</button><button class="btn" id="btnDraft" title="Muat draft awal panitia">' + ikon('segar') + 'Draft awal</button><button class="btn utama" id="btnTambahBaris">' + ikon('plus') + 'Tambah baris</button></span></div>' +
      '<div class="panel rd-panel"><div class="rd-gulir" id="rdGulir"><table class="tabel rd-tabel"><thead><tr><th></th><th>Jam</th><th>Acara</th><th>Tipe</th><th>Toko</th><th>Hadiah</th><th title="Jumlah pemenang">Pemenang</th><th title="Durasi dalam menit">Menit</th><th>Catatan</th><th></th></tr></thead><tbody id="rdBody">' + isi + '</tbody></table></div></div>';
  }
  /* tinggi area tabel: kepala + 8 baris pertama, dibatasi tinggi layar agar halaman tidak perlu digulir */
  function aturTinggiRd() {
    var g = $('#rdGulir'); if (!g) return;
    var kepalaT = $('thead', g).offsetHeight, baris = $$('#rdBody > tr', g), h = kepalaT + 2;
    baris.slice(0, 8).forEach(function (tr) { h += tr.offsetHeight; });
    var atas = g.getBoundingClientRect().top, ruang = innerHeight - atas - 24 - 76;              // 76 = bilah "Simpan perubahan"
    var minimal = kepalaT + (baris[0] ? baris[0].offsetHeight * 4 : 0);
    g.style.maxHeight = Math.max(minimal, Math.min(h, ruang)) + 'px';
  }
  addEventListener('resize', U.debounce(function () { if (hal === 'rundown') aturTinggiRd(); }, 150));
  function tandaiKotor() { rdKotor = true; barSimpan(); }
  function rdUlang() { var y = scrollY, f = document.activeElement, fi = f && f.closest && f.closest('tr') ? [f.closest('tr').getAttribute('data-i'), f.getAttribute('data-f')] : null; render(); scrollTo(0, y); if (fi) { var e = $('#rdBody tr[data-i="' + fi[0] + '"] [data-f="' + fi[1] + '"]'); if (e) { e.focus(); try { var n = e.value.length; e.setSelectionRange(n, n); } catch (x) { } } } }
  pasang.rundown = function () {
    var body = $('#rdBody'), dragI = null;
    aturTinggiRd(); if (document.fonts && document.fonts.ready) document.fonts.ready.then(aturTinggiRd);
    body.onkeydown = function (e) {                                       // Enter / Shift+Enter: pindah ke kolom yang sama di baris bawah / atas
      if (e.key !== 'Enter' || e.isComposing) return;
      var el = e.target, f = el.getAttribute && el.getAttribute('data-f'); if (!f || el.tagName !== 'INPUT') return;
      e.preventDefault();
      var tr = el.closest('tr'), arah = e.shiftKey ? 'previousElementSibling' : 'nextElementSibling', t = null;
      for (var x = tr[arah]; x && !t; x = x[arah]) t = x.querySelector('[data-f="' + f + '"]');
      if (!t) { el.blur(); return; }
      t.focus(); try { t.select(); } catch (er) { }
    };
    $('#inJamMulai').onchange = function () { if (/^\d{2}:\d{2}$/.test(this.value)) { RD.jamMulai = this.value; tandaiKotor(); rdUlang(); } };
    body.oninput = function (e) {
      var f = e.target.getAttribute('data-f'); if (!f) return; var i = +e.target.closest('tr').getAttribute('data-i'), r = RD.rows[i];
      if (f === 'kuota' || f === 'durasi') { var v = e.target.value.replace(/\D/g, '').slice(0, 3); if (v !== e.target.value) e.target.value = v; r[f] = v === '' ? '' : +v; }
      else r[f] = e.target.value;
      delete rdSalah[i]; tandaiKotor();
      if (f === 'durasi') rdUlangDebounce();
    };
    body.onchange = function (e) {
      var f = e.target.getAttribute('data-f'); if (!f || e.target.tagName !== 'SELECT') return; var i = +e.target.closest('tr').getAttribute('data-i'), r = RD.rows[i];
      r[f] = e.target.value;
      if (f === 'tipe') { if (r.tipe !== 'Undian') r.tokoId = ''; if (r.tipe === 'Undian' || r.tipe === 'Grand Prize') { if (!r.kuota) r.kuota = 1; } else { r.hadiahId = ''; r.kuota = 0; } }
      delete rdSalah[i]; tandaiKotor(); rdUlang();
    };
    body.onclick = function (e) {
      var b = e.target.closest('button'); if (!b) return; var tr = b.closest('tr'), i = tr ? +tr.getAttribute('data-i') : -1;
      if (b.hasAttribute('data-step')) { var r = RD.rows[i]; r.kuota = Math.max(1, Math.min(50, (+r.kuota || 0) + (+b.getAttribute('data-step')))); tandaiKotor(); rdUlang(); return; }
      if (b.hasAttribute('data-naik') && i > 0) { pindahBaris(i, i - 1); return; }
      if (b.hasAttribute('data-turun') && i < RD.rows.length - 1) { pindahBaris(i, i + 1); return; }
      if (b.hasAttribute('data-hapus')) { var rr = RD.rows[i]; U.dialog({ ikon: 'sampah', jenisIkon: 'bad', judul: 'Hapus baris ini?', isi: '<p>' + esc(rr.judul || rr.tipe) + '</p>', ya: 'Hapus', bahaya: true }).then(function (ok) { if (ok) { RD.rows.splice(i, 1); rdSalah = {}; tandaiKotor(); rdUlang(); } }); }
    };
    body.addEventListener('dragstart', function (e) { var p = e.target.closest('[data-pegang]'); if (!p) { e.preventDefault(); return; } dragI = +p.getAttribute('data-pegang'); e.dataTransfer.effectAllowed = 'move'; try { e.dataTransfer.setData('text/plain', String(dragI)); } catch (x) { } });
    body.addEventListener('dragover', function (e) { if (dragI === null) return; e.preventDefault(); var tr = e.target.closest('tr'); $$('.drop-atas', body).forEach(function (x) { x.classList.remove('drop-atas'); }); if (tr) tr.classList.add('drop-atas'); });
    body.addEventListener('drop', function (e) { e.preventDefault(); var tr = e.target.closest('tr'); if (tr && dragI !== null) pindahBaris(dragI, +tr.getAttribute('data-i')); dragI = null; });
    body.addEventListener('dragend', function () { dragI = null; $$('.drop-atas', body).forEach(function (x) { x.classList.remove('drop-atas'); }); });
    $('#btnTambahBaris').onclick = function () { var akhir = RD.rows[RD.rows.length - 1] || {}; RD.rows.push({ id: '', tipe: 'Undian', judul: '', tokoId: akhir.tokoId || (B.toko[0] || {}).id || '', hadiahId: '', kuota: 1, durasi: 5, catatan: '', jumlah: 0 }); tandaiKotor(); rdUlang(); setTimeout(function () { var g = $('#rdGulir'); if (g) g.scrollTop = g.scrollHeight; var l = $('#rdBody tr:last-child [data-f="hadiahId"]'); if (l) l.focus({ preventScroll: true }); }, 30); };
    $('#btnImporRd').onclick = bukaImporRundown;
    $('#btnDraft').onclick = function () {
      U.dialog({ ikon: 'segar', judul: 'Muat draft awal?', isi: '<p>Rundown diganti dengan draft awal panitia (39 baris, 32 sesi undian, 74 pemenang). Hanya bisa bila belum ada pemenang.</p>', ya: 'Muat draft',
        saatYa: function () { return tulis('rundown.draft').then(function () { rdKotor = false; RD = null; render(); U.toast('Draft awal dimuat.', 'ok'); }, function (er) { U.toast(er.message, 'bad', 6000); return false; }); } });
    };
  };
  var rdUlangDebounce = U.debounce(function () { if (hal === 'rundown') rdUlang(); }, 500);
  function pindahBaris(dari, ke) { if (dari === ke) return; var r = RD.rows.splice(dari, 1)[0]; RD.rows.splice(ke, 0, r); rdSalah = {}; tandaiKotor(); rdUlang(); }
  function validasiRundown() {
    rdSalah = {};
    RD.rows.forEach(function (r, i) {
      if (r.tipe === 'Undian' && !r.tokoId) rdSalah[i] = 'Pilih toko';
      else if ((r.tipe === 'Undian' || r.tipe === 'Grand Prize') && !r.hadiahId) rdSalah[i] = 'Pilih hadiah';
      else if ((r.tipe === 'Undian' || r.tipe === 'Grand Prize') && !(+r.kuota >= 1)) rdSalah[i] = 'Jumlah pemenang minimal 1';
      else if (!(r.tipe === 'Undian' || r.tipe === 'Grand Prize') && !String(r.judul || '').trim()) rdSalah[i] = 'Nama acara wajib diisi';
      else if (r.durasi === '' || +r.durasi < 0 || +r.durasi > 600) rdSalah[i] = 'Durasi 0–600 menit';
    });
    return !Object.keys(rdSalah).length;
  }
  function simpanRundown(btn) {
    if (!validasiRundown()) { rdUlang(); var k = Object.keys(rdSalah)[0]; U.toast('Baris ' + (+k + 1) + ': ' + rdSalah[k], 'bad', 5000); var tr = $('#rdBody tr[data-i="' + k + '"]'); if (tr) tr.scrollIntoView({ block: 'nearest' }); return; }
    btn.setAttribute('aria-busy', 'true');
    tulis('rundown.simpan', { jamMulai: RD.jamMulai, rows: RD.rows }).then(function (d) { rdKotor = false; RD = null; render(); U.toast('Rundown tersimpan (' + d.jumlah + ' baris). Layar TV & HP panitia ikut diperbarui.', 'ok'); }, function (er) { btn.removeAttribute('aria-busy'); U.toast(er.message, 'bad', 7000); });
  }
  function barSimpan() {
    var bar = $('#barSimpan'), tampil = hal === 'rundown' && rdKotor && !$('#layarApp').hidden;
    bar.hidden = !tampil; if (!tampil) return;
    bar.innerHTML = '<span class="teks"><span class="titik kuning"></span>Ada perubahan yang belum disimpan</span><button class="btn" id="btnBatalRd">Batalkan</button><button class="btn utama" id="btnSimpanRd">' + ikon('check') + 'Simpan perubahan</button>';
    $('#btnBatalRd').onclick = function () { rdKotor = false; RD = null; rdSalah = {}; render(); };
    $('#btnSimpanRd').onclick = function () { simpanRundown(this); };
  }
  addEventListener('beforeunload', function (e) { if (rdKotor) { e.preventDefault(); e.returnValue = ''; } });

  /* ================= IMPOR RUNDOWN dari Excel / Google Sheets ================= */
  var KOLOM_RD = {
    judul: ['acara', 'namaacara', 'judul', 'kegiatan', 'sesi', 'namasesi', 'agenda'], tipe: ['tipe', 'jenis', 'type', 'jenisacara'],
    toko: ['toko', 'cabang', 'outlet', 'namatoko'], hadiah: ['hadiah', 'namahadiah', 'prize', 'barang'],
    kuota: ['jumlahpemenang', 'pemenang', 'jumlah', 'kuota', 'qty', 'jmlpemenang'], durasi: ['durasi', 'durasimnt', 'durasimenit', 'menit', 'durasimin', 'lama', 'durasimenitnya'],
    catatan: ['catatan', 'keterangan', 'ket', 'note', 'notes'], jam: ['jam', 'waktu', 'mulaiselesai', 'jamacara', 'pukul'], mulai: ['mulai', 'jammulai'], selesai: ['selesai', 'jamselesai']
  };
  function kunciTeks(v) { return String(v == null ? '' : v).toLowerCase().replace(/[^a-z0-9]/g, ''); }
  function keMenit(v) {                                                   // "09.15", "9:15", "09:15:00", atau pecahan hari dari Excel (0,385…)
    v = String(v == null ? '' : v).trim(); if (!v) return null;
    if (/^\d*[.,]?\d+(e-?\d+)?$/i.test(v) && parseFloat(v.replace(',', '.')) < 1) return Math.round(parseFloat(v.replace(',', '.')) * 1440);
    var m = /(\d{1,2})[:.](\d{2})/.exec(v); return m ? +m[1] * 60 + +m[2] : null;
  }
  function rentangJam(v) { var m = String(v == null ? '' : v).match(/(\d{1,2})[:.](\d{2})\D+(\d{1,2})[:.](\d{2})/); return m ? [+m[1] * 60 + +m[2], +m[3] * 60 + +m[4]] : null; }
  function normTipe(v) {
    var t = kunciTeks(v); if (!t) return '';
    if (/^(undian|reguler|regular|doorprize)/.test(t)) return 'Undian';
    if (/grand|^gp$|hadiahutama/.test(t)) return 'Grand Prize';
    if (/penutup|closing/.test(t)) return 'Penutup';
    if (/jeda|istirahat|hiburan|games|game|break|ishoma|rehat/.test(t)) return 'Jeda';
    if (/pembuka|sambutan|opening|doa|registrasi|mc/.test(t)) return 'Pembukaan';
    return null;
  }
  function jjmm(m) { return ('0' + Math.floor(m / 60)).slice(-2) + ':' + ('0' + (m % 60)).slice(-2); }

  function petakanRundown(tabel) {
    var h = { rows: [], galat: [], peringatan: [], hadiahBaru: [], jamMulai: '' }, kol = {}, awal = -1;
    for (var r = 0; r < Math.min(tabel.length, 15) && awal < 0; r++) {            // baris judul kolom = baris pertama yang memuat ≥3 nama kolom dikenal
      var cocok = {}, n = 0;
      (tabel[r] || []).forEach(function (sel, ci) { var k = kunciTeks(sel); Object.keys(KOLOM_RD).forEach(function (f) { if (cocok[f] === undefined && KOLOM_RD[f].indexOf(k) >= 0) { cocok[f] = ci; n++; } }); });
      if (n >= 3 && (cocok.judul !== undefined || cocok.hadiah !== undefined)) { kol = cocok; awal = r; }
    }
    if (awal < 0) { h.galat.push('Judul kolom tidak ditemukan. Baris judul harus memuat minimal: Acara, Tipe, Hadiah, Durasi (atau Jam).'); return h; }
    if (kol.durasi === undefined && kol.jam === undefined && kol.mulai === undefined) h.galat.push('Perlu kolom Durasi (menit) atau kolom Jam (mis. 09.15–09.20).');
    var tokoK = {}; B.toko.forEach(function (t) { var k = kunciTeks(t.nama); tokoK[k] = t; tokoK[k.replace(/^toko/, '')] = t; });
    var hadiahK = {}; B.hadiah.forEach(function (x) { hadiahK[kunciTeks(x.nama)] = x; });
    var baruK = {}, ambil = function (row, f) { return kol[f] === undefined ? '' : String(row[kol[f]] == null ? '' : row[kol[f]]).trim(); };
    var mentah = [];
    for (var i = awal + 1; i < tabel.length; i++) {
      var row = tabel[i] || [], o = { no: i + 1, judul: ambil(row, 'judul'), tipeTeks: ambil(row, 'tipe'), toko: ambil(row, 'toko'), hadiah: ambil(row, 'hadiah'), kuota: ambil(row, 'kuota'), durasi: ambil(row, 'durasi'), catatan: ambil(row, 'catatan') };
      var rj = rentangJam(ambil(row, 'jam')); o.mulai = rj ? rj[0] : keMenit(ambil(row, 'mulai')); o.selesai = rj ? rj[1] : keMenit(ambil(row, 'selesai'));
      if (o.mulai === null && kol.jam !== undefined) o.mulai = keMenit(ambil(row, 'jam'));
      if (!o.judul && !o.tipeTeks && !o.hadiah && !o.durasi) continue;          // baris kosong / pemisah
      if (/^(total|jumlah|subtotal)$/i.test(o.judul)) continue;
      mentah.push(o);
    }
    if (!mentah.length && !h.galat.length) h.galat.push('Tidak ada baris rundown di bawah judul kolom.');
    if (mentah.length > 200) { h.galat.push('Maksimal 200 baris (berkas berisi ' + mentah.length + ').'); return h; }
    mentah.forEach(function (o, k) {
      var no = 'Baris ' + o.no + ': ', tipe = normTipe(o.tipeTeks);
      if (tipe === null) { h.galat.push(no + 'tipe "' + o.tipeTeks + '" tidak dikenal. Pakai Pembukaan, Undian, Jeda, Grand Prize, atau Penutup.'); return; }
      if (!tipe) tipe = o.hadiah ? (o.toko ? 'Undian' : 'Grand Prize') : (normTipe(o.judul) || 'Pembukaan');
      var d = o.durasi !== '' ? Math.round(parseFloat(o.durasi.replace(',', '.'))) : null;
      if (d === null || isNaN(d)) {
        var akhir = o.selesai !== null ? o.selesai : (mentah[k + 1] && mentah[k + 1].mulai !== null ? mentah[k + 1].mulai : null);
        d = o.mulai !== null && akhir !== null ? akhir - o.mulai : null;
      }
      if (d === null || isNaN(d) || d < 0 || d > 600) { h.galat.push(no + 'durasi tidak terbaca (isi angka menit, atau jam mulai–selesai).'); return; }
      var x = { id: '', tipe: tipe, judul: o.judul.slice(0, 80), tokoId: '', hadiahId: '', hadiahKunci: '', hadiahNama: '', kuota: 0, durasi: d, catatan: o.catatan.slice(0, 150), no: o.no, mulaiAsli: o.mulai };
      if (tipe === 'Undian') {
        var t = tokoK[kunciTeks(o.toko)] || tokoK[kunciTeks(o.toko).replace(/^toko/, '')];
        if (!o.toko) { h.galat.push(no + 'kolom Toko kosong untuk sesi undian.'); return; }
        if (!t) { h.galat.push(no + 'toko "' + o.toko + '" belum terdaftar. Tambahkan dulu di menu Toko & PIN, atau samakan ejaannya.'); return; }
        x.tokoId = t.id;
      }
      if (tipe === 'Undian' || tipe === 'Grand Prize') {
        if (!o.hadiah) { h.galat.push(no + 'kolom Hadiah kosong.'); return; }
        var hk = kunciTeks(o.hadiah), ada = hadiahK[hk];
        if (ada) x.hadiahId = ada.id;
        else { if (!baruK[hk]) { baruK[hk] = 1; h.hadiahBaru.push({ kunci: hk, nama: o.hadiah.slice(0, 60), kategori: tipe === 'Grand Prize' ? 'Grand Prize' : 'Reguler' }); } x.hadiahKunci = hk; }
        x.hadiahNama = ada ? ada.nama : o.hadiah;
        var q = Math.round(parseFloat(String(o.kuota).replace(',', '.')));
        if (isNaN(q)) { q = 1; h.peringatan.push(no + 'jumlah pemenang kosong, dipakai 1.'); }
        if (q < 1 || q > 50) { h.galat.push(no + 'jumlah pemenang harus 1–50.'); return; }
        x.kuota = q;
      } else if (!x.judul) { h.galat.push(no + 'kolom Acara kosong.'); return; }
      h.rows.push(x);
    });
    var pertama = mentah.filter(function (o) { return o.mulai !== null; })[0];
    if (pertama && mentah[0].mulai !== null) h.jamMulai = jjmm(pertama.mulai);
    // pertahankan ID baris lama yang sama (tipe + toko + hadiah / nama acara) agar pemenang yang sudah tercatat tetap terhubung
    var kunciBaris = function (r) { return r.tipe + '|' + (r.tipe === 'Undian' || r.tipe === 'Grand Prize' ? (r.tokoId || '') + '|' + (r.hadiahId || 'baru:' + r.hadiahKunci) : kunciTeks(r.judul)); };
    var kolam = {}; B.rundown.forEach(function (r) { var k = kunciBaris(r); (kolam[k] = kolam[k] || []).push(r); });
    var dipakai = {};
    h.rows.forEach(function (r) { var c = kolam[kunciBaris(r)]; if (c && c.length) { var lama = c.shift(); r.id = lama.id; dipakai[lama.id] = 1; } });
    B.rundown.forEach(function (r) { if (r.jumlah > 0 && !dipakai[r.id]) h.galat.push('Sesi "' + r.judul + '" sudah punya ' + r.jumlah + ' pemenang tetapi tidak ada di berkas (toko & hadiah harus sama). Sertakan sesi itu, atau hapus pemenangnya dulu.'); });
    return h;
  }

  function ringkasImpor(h) {
    if (!h) return '';
    var isi = '', daftar = function (kelas, arr, judul) { if (!arr.length) return ''; var t = arr.slice(0, 8).map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + (arr.length > 8 ? '<li>…dan ' + (arr.length - 8) + ' lainnya</li>' : ''); return '<div class="impor-kotak ' + kelas + '"><b>' + judul + '</b><ul>' + t + '</ul></div>'; };
    if (!h.galat.length) {
      var jm = (h.jamMulai || RD.jamMulai || '09:00').split(':'), m = +jm[0] * 60 + +jm[1], und = 0, pmg = 0;
      var baris = h.rows.map(function (r) { var a = m; m += r.durasi; if (r.tipe === 'Undian' || r.tipe === 'Grand Prize') { und++; pmg += r.kuota; } return '<li><span class="angka">' + jjmm(a).replace(':', '.') + '</span> ' + esc(r.judul || r.hadiahNama) + ' <small>' + esc(r.tipe + (r.kuota ? ' · ' + r.kuota + ' pemenang' : '')) + '</small></li>'; });
      isi += '<div class="impor-kotak ok"><b>' + ikon('centang') + h.rows.length + ' baris siap · ' + und + ' sesi undian · ' + pmg + ' pemenang · ' + (h.jamMulai || RD.jamMulai).replace(':', '.') + '–' + jjmm(m).replace(':', '.') + '</b><ol class="impor-pratinjau">' + baris.slice(0, 6).join('') + (baris.length > 6 ? '<li class="muted">…' + (baris.length - 6) + ' baris lagi</li>' : '') + '</ol></div>';
      if (h.hadiahBaru.length) isi += '<div class="impor-kotak info"><b>' + h.hadiahBaru.length + ' hadiah baru akan dibuat</b><p>' + esc(h.hadiahBaru.map(function (x) { return x.nama; }).join(', ')) + '. Fotonya bisa ditambahkan nanti di menu Hadiah.</p></div>';
    }
    return isi + daftar('bahaya', h.galat, 'Perbaiki dulu di berkas:') + daftar('awas', h.peringatan, 'Catatan:');
  }

  function bukaImporRundown() {
    var hasil = null;
    U.dialog({ ikon: 'unggah', judul: 'Impor rundown dari Excel', ya: 'Ganti rundown',
      isi: '<p>Rundown saat ini akan <b>diganti</b> dengan isi berkas. Kolom yang dibaca: <b>Acara, Tipe, Toko, Hadiah, Jumlah pemenang, Durasi (menit), Catatan</b>. Bila tidak ada kolom Durasi, kolom <b>Jam</b> (mis. 09.15–09.20) dipakai.</p>' +
        '<label class="dropzone" id="zonaImpor">' + ikon('unggah') + '<span><b>Pilih atau seret berkas .xlsx / .csv</b><small>Google Sheets: File → Download → Microsoft Excel (.xlsx)</small></span><input type="file" id="fImpor" accept=".xlsx,.csv,.tsv,.txt,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv"></label>' +
        '<details class="impor-tempel"><summary>atau tempel sel dari Excel / Google Sheets</summary><textarea class="input" id="tImpor" rows="4" placeholder="Pilih seluruh tabel termasuk judul kolom, salin (⌘+C), lalu tempel di sini (⌘+V)"></textarea></details>' +
        '<div id="hasilImpor" aria-live="polite"></div>' +
        '<button type="button" class="btn kecil" id="btnContohRd">' + ikon('unduh') + 'Unduh contoh Excel (isi rundown saat ini)</button>',
      siapkan: function (dlg) {
        dlg.classList.add('dialog-lebar');
        var ya = $('[data-ya]', dlg), out = $('#hasilImpor', dlg), zona = $('#zonaImpor', dlg);
        var tampil = function (h) { hasil = h; out.innerHTML = ringkasImpor(h); ya.disabled = !h || !!h.galat.length || !h.rows.length; };
        var proses = function (janji, nama) {
          out.innerHTML = '<div class="impor-kotak"><b>Membaca ' + esc(nama) + '…</b></div>'; ya.disabled = true;
          janji.then(function (tabel) { tampil(petakanRundown(tabel)); }, function (er) { hasil = null; out.innerHTML = '<div class="impor-kotak bahaya"><b>' + esc(er.message || 'Berkas tidak bisa dibaca.') + '</b></div>'; });
        };
        ya.disabled = true;
        $('#fImpor', dlg).onchange = function () { var f = this.files[0]; this.value = ''; if (f) { $('.dropzone b', dlg).textContent = f.name; proses(BacaTabel.berkas(f), f.name); } };   // dikosongkan agar berkas yang sama bisa dipilih ulang
        ['dragenter', 'dragover'].forEach(function (ev) { zona.addEventListener(ev, function (e) { e.preventDefault(); zona.classList.add('atas'); }); });
        ['dragleave', 'drop'].forEach(function (ev) { zona.addEventListener(ev, function () { zona.classList.remove('atas'); }); });
        zona.addEventListener('drop', function (e) { e.preventDefault(); var f = e.dataTransfer.files[0]; if (f) { $('.dropzone b', dlg).textContent = f.name; proses(BacaTabel.berkas(f), f.name); } });
        var ta = $('#tImpor', dlg); ta.oninput = U.debounce(function () { var t = ta.value; if (t.trim()) proses(Promise.resolve(BacaTabel.teks(t)), 'tempelan'); }, 300);
        $('#btnContohRd', dlg).onclick = unduhContohRundown;
      },
      saatYa: function () {
        if (!hasil || hasil.galat.length) return false;
        if (rdKotor && !confirm('Perubahan rundown yang belum disimpan akan hilang. Lanjutkan?')) return false;
        return gantiRundown(hasil).then(function (n) { U.toast('Rundown diganti dari Excel (' + n + ' baris). Layar TV & HP panitia ikut diperbarui.', 'ok', 5000); },
          function (er) { U.toast(er.message, 'bad', 8000); return false; });
      } });
  }
  function gantiRundown(h) {
    var idBaru = {}, antre = Promise.resolve();
    tulisBerjalan++;
    h.hadiahBaru.forEach(function (x) { antre = antre.then(function () { return API.panggil('hadiah.simpan', { nama: x.nama, kategori: x.kategori }).then(function (d) { idBaru[x.kunci] = d.id; }); }); });
    return antre.then(function () {
      tulisBerjalan--;
      var rows = h.rows.map(function (r) { return { id: r.id, tipe: r.tipe, judul: r.judul, tokoId: r.tokoId, hadiahId: r.hadiahId || idBaru[r.hadiahKunci] || '', kuota: r.kuota, durasi: r.durasi, catatan: r.catatan }; });
      return tulis('rundown.simpan', { jamMulai: h.jamMulai || RD.jamMulai, rows: rows });
    }, function (er) { tulisBerjalan--; throw er; }).then(function (d) { rdKotor = false; RD = null; rdSalah = {}; render(); return d.jumlah; });
  }
  function unduhContohRundown() {
    var m = (function (j) { j = (j || '09:00').split(':'); return +j[0] * 60 + +j[1]; })(RD ? RD.jamMulai : B.acara.jamMulai);
    var tk = {}, hd = {}; B.toko.forEach(function (t) { tk[t.id] = t.nama; }); B.hadiah.forEach(function (x) { hd[x.id] = x.nama; });
    var rows = (RD ? RD.rows : B.rundown).map(function (r) { var a = m, d = +r.durasi || 0; m += d; return [jjmm(a).replace(':', '.') + '–' + jjmm(a + d).replace(':', '.'), r.judul || hd[r.hadiahId] || '', r.tipe, tk[r.tokoId] || '', hd[r.hadiahId] || '', r.kuota ? +r.kuota : '', d, r.catatan || '']; });
    unduh(xlsx('Rundown ' + B.acara.namaAcara + ' (ubah lalu impor kembali; jam dihitung dari Durasi)', ['Jam', 'Acara', 'Tipe', 'Toko', 'Hadiah', 'Jumlah Pemenang', 'Durasi (menit)', 'Catatan'], rows, { lembar: 'Rundown', lebar: [14, 32, 13, 16, 22, 17, 15, 28] }), 'Rundown-HUT31-' + tglFile() + '.xlsx');
  }

  /* ================= HADIAH ================= */
  function halHadiah() {
    var pakai = {}; B.rundown.forEach(function (r) { if (r.hadiahId) pakai[r.hadiahId] = (pakai[r.hadiahId] || 0) + 1; });
    var urut = B.hadiah.slice().sort(function (a, b) { return (a.aktif === b.aktif ? 0 : a.aktif ? -1 : 1) || (a.kategori === b.kategori ? 0 : a.kategori === 'Reguler' ? -1 : 1); });
    return '<div class="kepala-hal"><div><h1>Daftar Hadiah</h1><p>Kelola hadiah reguler dan grand prize beserta fotonya. Foto tampil di layar TV.</p></div><div class="aksi"><button class="btn utama" id="btnTambahHadiah">' + ikon('plus') + 'Tambah hadiah</button></div></div>' +
      (urut.length ? '<div class="grid-hadiah">' + urut.map(function (h) {
        return '<button type="button" class="kartu-hadiah' + (h.aktif ? '' : ' nonaktif') + '" data-hadiah="' + esc(h.id) + '"><div class="foto">' + (h.foto ? '<img src="' + esc(h.foto) + '" alt="" loading="lazy" onerror="this.remove()">' : ikon('gambar')) + '</div><b>' + esc(h.nama) + '</b>' +
          '<div style="display:flex;gap:6px;flex-wrap:wrap"><span class="pill ' + (h.kategori === 'Grand Prize' ? 'kuning' : 'abu') + '">' + esc(h.kategori) + '</span>' + (h.aktif ? '' : '<span class="pill slate">Nonaktif</span>') + '</div><small>Dipakai di ' + (pakai[h.id] || 0) + ' sesi</small></button>';
      }).join('') + '</div>' : '<div class="panel pad" style="text-align:center">' + ikon('hadiah') + '<p>Belum ada hadiah.</p></div>');
  }
  pasang.hadiah = function () {
    $('#btnTambahHadiah').onclick = function () { laciHadiah(null); };
    $$('[data-hadiah]').forEach(function (b) { b.onclick = function () { laciHadiah(hd(b.getAttribute('data-hadiah'))); }; });
  };
  function laciHadiah(h) {
    var st = { kategori: h ? h.kategori : 'Reguler', foto: null, hapusFoto: false, aktif: h ? h.aktif : true };
    var lapis = document.createElement('div'); lapis.className = 'laci-lapis';
    lapis.innerHTML = '<div class="laci" role="dialog" aria-modal="true"><div class="kepala"><h3>' + (h ? 'Ubah hadiah' : 'Tambah hadiah') + '</h3><button class="btn ikon-saja hantu" data-tutup aria-label="Tutup">' + ikon('x') + '</button></div>' +
      '<form class="badan" novalidate onsubmit="return false"><div class="isian"><label for="hNama">Nama hadiah <span class="wajib">*</span></label><input class="input" id="hNama" name="nama" maxlength="60" placeholder="Contoh: Sepeda Lipat 20 Inch" value="' + esc(h ? h.nama : '') + '"><div class="pesan-salah" data-salah="nama"></div></div>' +
      '<div class="isian"><label>Kategori hadiah</label><div class="segmen2" id="hKat"><button type="button" data-kat="Reguler">Reguler</button><button type="button" data-kat="Grand Prize">Grand Prize</button></div></div>' +
      '<div class="isian"><label>Foto hadiah</label><label class="dropzone" id="hDrop"><input type="file" accept="image/*" id="hFile"><span id="hPrev">' + (h && h.foto ? '<img src="' + esc(h.foto) + '" alt="">' : ikon('unggah') + '<b>Seret foto ke sini atau klik untuk unggah</b><small>Foto otomatis diperkecil (maks. 1200 px)</small>') + '</span></label>' +
      (h && h.foto ? '<button type="button" class="btn teks-bahaya kecil" id="hHapusFoto" style="justify-self:start">Hapus foto</button>' : '') + '</div>' +
      (h ? '<div class="baris-sakelar"><div><b>Aktif</b><div class="bantuan">Hadiah nonaktif tidak muncul di pilihan rundown.</div></div><label class="sakelar"><input type="checkbox" id="hAktif"' + (st.aktif ? ' checked' : '') + '><span></span></label></div>' : '') +
      '</form><div class="kaki"><button class="btn" data-tutup>Batal</button><button class="btn utama" id="hSimpan">Simpan hadiah</button></div></div>';
    document.body.appendChild(lapis);
    var tutup = function () { lapis.remove(); };
    lapis.addEventListener('click', function (e) { if (e.target === lapis || e.target.closest('[data-tutup]')) tutup(); });
    var setKat = function () { $$('[data-kat]', lapis).forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-kat') === st.kategori)); }); };
    setKat(); $('#hKat', lapis).onclick = function (e) { var b = e.target.closest('[data-kat]'); if (b) { st.kategori = b.getAttribute('data-kat'); setKat(); } };
    var ambilFile = function (file) { U.fotoKecil(file, API.demo ? 700 : 1200).then(function (d) { st.foto = d; st.hapusFoto = false; $('#hPrev', lapis).innerHTML = '<img src="' + d + '" alt="">'; }, function (er) { U.toast(er.message, 'bad'); }); };
    $('#hFile', lapis).onchange = function () { if (this.files[0]) ambilFile(this.files[0]); };
    var dz = $('#hDrop', lapis);
    dz.addEventListener('dragover', function (e) { e.preventDefault(); dz.classList.add('atas'); });
    dz.addEventListener('dragleave', function () { dz.classList.remove('atas'); });
    dz.addEventListener('drop', function (e) { e.preventDefault(); dz.classList.remove('atas'); if (e.dataTransfer.files[0]) ambilFile(e.dataTransfer.files[0]); });
    var hf = $('#hHapusFoto', lapis); if (hf) hf.onclick = function () { st.hapusFoto = true; st.foto = null; $('#hPrev', lapis).innerHTML = ikon('unggah') + '<b>Foto akan dihapus saat disimpan</b>'; };
    setTimeout(function () { $('#hNama', lapis).focus(); }, 50);
    $('#hSimpan', lapis).onclick = function () {
      var btn = this, nama = $('#hNama', lapis).value.trim();
      if (nama.length < 2) { U.tampilSalah(lapis, { nama: 'Nama hadiah wajib diisi' }); return; }
      var p = { id: h ? h.id : '', nama: nama, kategori: st.kategori, aktif: $('#hAktif', lapis) ? $('#hAktif', lapis).checked : true, hapusFoto: st.hapusFoto };
      if (st.foto) p.foto = st.foto;
      btn.setAttribute('aria-busy', 'true');
      tulis('hadiah.simpan', p).then(function () { tutup(); U.toast('Hadiah tersimpan.', 'ok'); }, function (er) { btn.removeAttribute('aria-busy'); if (er.fields) U.tampilSalah(lapis, er.fields); else U.toast(er.message, 'bad', 6000); });
    };
  }

  /* ================= TOKO & PIN ================= */
  function halToko() {
    var pin = B.pin || {};
    var info = function (id) { var r = B.rundown.filter(function (x) { return x.tipe === 'Undian' && x.tokoId === id; }); return r.length + ' sesi · ' + r.reduce(function (a, x) { return a + x.kuota; }, 0) + ' pemenang'; };
    var kartu = function (ik, nama, pill, sub, kunci, idToko) {
      return '<div class="kartu-baris"><span class="ikon-bulat">' + ikon(ik) + '</span><div class="info"><b>' + esc(nama) + ' <span class="pill ' + (kunci === 'admin' ? 'slate' : 'kuning') + '">' + pill + '</span></b><small>' + esc(sub) + '</small></div>' +
        '<div class="pin">PIN akses<b>' + (pin[kunci] ? '••••••' : '<span class="pill warn">Belum ada</span>') + '</b></div>' +
        (idToko ? '<button class="btn kecil" data-ubahtoko="' + esc(idToko) + '">Ubah nama</button>' : '') + '<button class="btn kecil" data-pin="' + esc(kunci) + '" data-nama="' + esc(nama) + '">' + ikon('kunciPin') + 'Ganti PIN</button></div>';
    };
    return '<div class="kepala-hal"><div><h1>Toko &amp; Akses PIN</h1><p>Kelola daftar toko dan PIN akses untuk panitia, operator, dan admin.</p></div><div class="aksi"><button class="btn" id="btnTambahToko">' + ikon('plus') + 'Tambah toko</button></div></div>' +
      '<div class="judul-seksi">Daftar Toko (' + B.toko.length + ')</div><div class="daftar-kartu">' + B.toko.map(function (t) { return kartu('toko', t.nama, 'Panitia Toko', info(t.id) + (t.aktif ? '' : ' · nonaktif'), 'toko:' + t.id, t.id); }).join('') + '</div>' +
      '<div class="judul-seksi">Peran Sistem (2)</div><div class="daftar-kartu">' + kartu('kendali', 'Operator Utama', 'Operator', 'Mengontrol perpindahan sesi & mode layar TV', 'operator') + kartu('kunci', 'Administrator', 'Admin', 'Akses penuh pengaturan, hadiah, rundown & ekspor data', 'admin') + '</div>' +
      '<p class="bantuan">PIN disimpan sebagai hash di Script Properties server, tidak pernah tampil lagi setelah dibuat. Mengganti PIN membuat HP yang memakai PIN lama keluar otomatis.</p>';
  }
  pasang.toko = function () {
    $('#btnTambahToko').onclick = function () { dialogToko(null); };
    $$('[data-ubahtoko]').forEach(function (b) { b.onclick = function () { dialogToko(tk(b.getAttribute('data-ubahtoko'))); }; });
    $$('[data-pin]').forEach(function (b) { b.onclick = function () { dialogPin(b.getAttribute('data-pin'), b.getAttribute('data-nama')); }; });
  };
  function dialogToko(t) {
    U.dialog({ ikon: 'toko', judul: t ? 'Ubah nama toko' : 'Tambah toko', ya: 'Simpan',
      isi: '<form novalidate onsubmit="return false" style="display:grid;gap:12px;text-align:left"><div class="isian"><label for="tNama">Nama toko</label><input class="input" id="tNama" name="nama" maxlength="40" placeholder="Contoh: Toko Kreo" value="' + esc(t ? t.nama : '') + '"><div class="pesan-salah" data-salah="nama"></div></div>' +
        (t ? '<div class="baris-sakelar"><b>Aktif</b><label class="sakelar"><input type="checkbox" id="tAktif"' + (t.aktif ? ' checked' : '') + '><span></span></label></div>' : '<p class="bantuan" style="text-align:left">Setelah toko dibuat, buat PIN-nya lewat tombol Ganti PIN.</p>') + '</form>',
      saatYa: function (dlg) {
        var nama = $('#tNama', dlg).value.trim(); if (nama.length < 2) { U.tampilSalah(dlg, { nama: 'Nama toko wajib diisi' }); return false; }
        return tulis('toko.simpan', { id: t ? t.id : '', nama: nama, aktif: $('#tAktif', dlg) ? $('#tAktif', dlg).checked : true }).then(function () { U.toast('Toko tersimpan.', 'ok'); }, function (er) { U.toast(er.message, 'bad'); return false; });
      } });
  }
  function pinAcak() { var p; do { p = String(Math.floor(100000 + Math.random() * 900000)); } while (/^(\d)\1+$/.test(p) || '0123456789'.indexOf(p) >= 0); return p; }
  function dialogPin(kunci, nama) {
    U.dialog({ ikon: 'kunciPin', judul: 'Ganti PIN · ' + nama, ya: 'Simpan PIN',
      isi: '<form novalidate onsubmit="return false" style="display:grid;gap:12px;text-align:left"><div class="isian"><label for="pBaru">PIN baru (6 digit)</label><div style="display:flex;gap:8px"><input class="input angka" id="pBaru" name="pin" inputmode="numeric" maxlength="6" autocomplete="off" style="letter-spacing:.3em;font-size:20px" placeholder="______"><button type="button" class="btn" id="pAcak">' + ikon('segar') + 'Acak</button></div><div class="pesan-salah" data-salah="pin"></div></div>' +
        '<div class="banner warn" style="background:var(--warn-bg);color:var(--warn);padding:10px 12px;border-radius:12px;font-size:13.5px;font-weight:600">' + ikon('awas') + ' Catat PIN ini sebelum menyimpan. ' + (kunci === 'admin' ? 'Anda akan keluar dan perlu masuk lagi dengan PIN baru.' : 'HP yang memakai PIN lama akan keluar otomatis.') + '</div></form>',
      siapkan: function (dlg) { var i = $('#pBaru', dlg); i.oninput = function () { i.value = i.value.replace(/\D/g, '').slice(0, 6); }; $('#pAcak', dlg).onclick = function () { i.value = pinAcak(); }; },
      saatYa: function (dlg) {
        var pin = $('#pBaru', dlg).value; if (!/^\d{6}$/.test(pin)) { U.tampilSalah(dlg, { pin: 'PIN harus 6 digit angka' }); return false; }
        return tulis('pin.ganti', { peran: kunci, pin: pin }).then(function (d) { U.toast('PIN ' + nama + ' diganti. Catat: ' + pin, 'ok', 9000); if (d.keluar) setTimeout(function () { keluar('PIN admin diganti. Masuk dengan PIN baru.'); }, 1200); },
          function (er) { if (er.fields) U.tampilSalah(dlg, er.fields); else U.toast(er.message, 'bad'); return false; });
      } });
  }

  /* ================= PENGATURAN ================= */
  var LOGO_DEF = { kiri: './img/logo-kkb.png', kanan: './img/logo-aciro.png' }, logoBaru = {};
  function halPengaturan() {
    var a = B.acara, lk = logoBaru.kiri || a.logoKiri || LOGO_DEF.kiri, ln = logoBaru.kanan || a.logoKanan || LOGO_DEF.kanan;
    return '<div class="kepala-hal"><div><h1>Pengaturan</h1><p>Kelola informasi acara, tampilan layar TV, dan data uji coba.</p></div><div class="aksi"><button class="btn utama" id="btnSimpanSet">' + ikon('check') + 'Simpan perubahan</button></div></div>' +
      '<form class="panel pad" id="formSet" novalidate onsubmit="return false"><h2>' + ikon('info') + 'Info Acara</h2><div style="display:grid;gap:14px">' +
      '<div class="isian"><label for="sNama">Nama acara</label><input class="input" id="sNama" name="namaAcara" maxlength="80" value="' + esc(a.namaAcara) + '"><div class="pesan-salah" data-salah="namaAcara"></div></div>' +
      '<div class="isian"><label for="sJudul">Judul layar sambutan</label><input class="input" id="sJudul" name="judulLayar" maxlength="80" value="' + esc(a.judulLayar) + '"><div class="bantuan">Tampil sebagai "Selamat Datang di …" di layar TV.</div></div>' +
      '<div class="grid-2"><div class="isian"><label for="sTgl">Tanggal</label><input class="input" type="date" id="sTgl" name="tanggal" value="' + esc(a.tanggal) + '"></div><div class="isian"><label for="sJam">Jam mulai</label><input class="input" type="time" id="sJam" name="jamMulai" value="' + esc((a.jamMulai || '09:00').replace('.', ':')) + '"><div class="pesan-salah" data-salah="jamMulai"></div></div></div></div></form>' +
      '<div class="panel pad"><h2>' + ikon('gambar') + 'Logo &amp; Tampilan</h2><div class="grid-2">' +
      ['kiri', 'kanan'].map(function (s) { return '<div class="logo-slot"><b>Logo ' + s + '</b><div class="bingkai"><img src="' + esc(s === 'kiri' ? lk : ln) + '" alt="" onerror="this.src=\'' + LOGO_DEF[s] + '\'"></div><div style="display:flex;gap:8px;flex-wrap:wrap"><label class="btn kecil" style="position:relative">' + ikon('unggah') + 'Ganti logo ' + s + '<input type="file" accept="image/png,image/jpeg,image/webp" data-logo="' + s + '" style="position:absolute;inset:0;opacity:0;cursor:pointer"></label>' + ((s === 'kiri' ? a.logoKiri : a.logoKanan) || logoBaru[s] ? '<button class="btn kecil teks-bahaya" data-logoreset="' + s + '">Pakai bawaan</button>' : '') + '</div></div>'; }).join('') +
      '</div><div class="isian" style="margin-top:16px"><label>Pratinjau bilah atas layar TV</label><div class="mini-tv"><img class="kiri" src="' + esc(lk) + '" alt=""><b>' + esc(a.namaAcara) + '</b><img class="kanan" src="' + esc(ln) + '" alt=""><span class="angka" style="font-weight:700">' + U.jamSekarang() + '</span></div></div>' +
      '<div class="baris-aksi" style="margin-top:12px"><div class="teks"><b>Warna aksen</b><small>Dipakai untuk tombol utama, badge toko, sorotan hadiah utama.</small></div><div class="warna-baris"><input type="color" id="sAksenC" value="' + esc(a.aksen || '#FFCA28') + '"><input class="input angka" id="sAksen" name="aksen" value="' + esc(a.aksen || '#FFCA28') + '" maxlength="7" style="width:110px"></div></div></div>' +
      '<div class="panel pad"><h2>' + ikon('tv') + 'Layar TV</h2>' +
      '<div class="baris-aksi"><div class="teks"><b>Animasi pemenang</b><small id="ketAnimasi">' + ketAnimasi(B.acara.animasi !== false) + '</small></div><label class="sakelar" title="Berlaku langsung, tanpa tombol Simpan"><input type="checkbox" id="sAnimasi"' + (B.acara.animasi !== false ? ' checked' : '') + '><span></span></label></div></div>' +
      '<div class="panel pad"><h2>' + ikon('database') + 'Mode Uji Coba &amp; Data</h2>' +
      '<div class="baris-aksi"><div class="teks"><b>Mode uji coba</b><small>Saat aktif, pemenang baru ditandai "uji" agar mudah dihapus sebelum acara.</small></div><label class="sakelar"><input type="checkbox" id="sUji"' + (B.modeUji ? ' checked' : '') + '><span></span></label></div>' +
      '<div class="baris-aksi"><div class="teks"><b>Segarkan cache server</b><small>Pakai setelah mengedit data langsung di Google Sheets.</small></div><button class="btn" id="btnCache">' + ikon('segar') + 'Segarkan</button></div>' +
      '<div class="baris-aksi"><div class="teks"><b>Impor dari spreadsheet lama</b><small>Salin hadiah, toko, rundown & pemenang dari salinan aplikasi ini (akun Google yang sama). Spreadsheet lama tidak diubah.</small></div></div>' +
      '<div style="display:flex;gap:8px;flex-wrap:wrap"><input class="input" id="mSumber" placeholder="Tempel URL atau ID spreadsheet lama" style="flex:1 1 260px"><button class="btn" id="btnPindai">' + ikon('cari') + 'Pindai</button><button class="btn utama" id="btnImpor" disabled>' + ikon('unduh') + 'Impor</button></div><div id="hasilMigrasi"></div></div>' +
      '<div class="panel pad zona-bahaya"><h2>' + ikon('awas') + 'Zona Berbahaya</h2>' +
      '<div class="baris-aksi"><div class="teks"><b>Isi data contoh</b><small>Mengisi pemenang contoh untuk 6 sesi pertama dan menyalakan mode uji coba.</small></div><button class="btn" id="btnIsiUji">Isi data contoh</button></div>' +
      '<div class="baris-aksi"><div class="teks"><b>Hapus data uji</b><small>Menghapus semua pemenang bertanda "uji" dan mengembalikan layar ke sesi pertama.</small></div><button class="btn bahaya" id="btnHapusUji">Hapus data uji</button></div>' +
      '<div class="baris-aksi"><div class="teks"><b>Reset semua pemenang</b><small>Menghapus SELURUH data pemenang. Tidak bisa dibatalkan.</small></div><button class="btn teks-bahaya" id="btnResetSemua">Reset semua</button></div></div>';
  }
  function ketAnimasi(on) { return on ? 'Aktif: hitung mundur 3-2-1 lalu kartu "Selamat!" sebelum nama masuk daftar. Berlaku langsung.' : 'Nonaktif: nama pemenang langsung muncul di daftar bersama foto hadiah, tanpa hitung mundur. Berlaku langsung.'; }
  pasang.pengaturan = function () {
    var c = $('#sAksenC'), t = $('#sAksen'), sa = $('#sAnimasi');
    sa.onchange = function () {                                          // disimpan seketika agar bisa diganti di tengah acara
      var on = sa.checked; $('#ketAnimasi').textContent = ketAnimasi(on);              // fokus tetap di sakelar → isian lain yang belum disimpan tidak tergambar ulang
      tulis('pengaturan.simpan', { animasi: on }).then(function () { U.toast(on ? 'Animasi pemenang diaktifkan.' : 'Animasi dimatikan: pemenang langsung tampil di TV.', 'ok'); },
        function (er) { var x = $('#sAnimasi'); if (x) { x.checked = !on; $('#ketAnimasi').textContent = ketAnimasi(!on); } U.toast(er.message, 'bad', 6000); });
    };
    c.oninput = function () { t.value = c.value.toUpperCase(); U.terapkanAksen(c.value); };
    t.oninput = function () { if (/^#[0-9a-f]{6}$/i.test(t.value)) { c.value = t.value; U.terapkanAksen(t.value); } };
    $$('[data-logo]').forEach(function (inp) { inp.onchange = function () { var s = inp.getAttribute('data-logo'); if (!inp.files[0]) return; U.fotoKecil(inp.files[0], 800, true).then(function (d) { logoBaru[s] = d; render(); U.toast('Logo ' + s + ' siap. Tekan Simpan perubahan.', 'info'); }, function (er) { U.toast(er.message, 'bad'); }); }; });
    $$('[data-logoreset]').forEach(function (b) { b.onclick = function () { var s = b.getAttribute('data-logoreset'); logoBaru[s] = ''; logoBaru['hapus_' + s] = true; render(); }; });
    $('#btnSimpanSet').onclick = function () {
      var btn = this, f = $('#formSet'), p = { namaAcara: $('#sNama').value.trim(), judulLayar: $('#sJudul').value.trim(), tanggal: $('#sTgl').value, jamMulai: $('#sJam').value, aksen: $('#sAksen').value.trim(), modeUji: $('#sUji').checked };
      if (logoBaru.kiri) p.logoKiriFoto = logoBaru.kiri; else if (logoBaru.hapus_kiri) p.hapusLogoKiri = true;
      if (logoBaru.kanan) p.logoKananFoto = logoBaru.kanan; else if (logoBaru.hapus_kanan) p.hapusLogoKanan = true;
      btn.setAttribute('aria-busy', 'true');
      tulis('pengaturan.simpan', p).then(function () { logoBaru = {}; render(); U.toast('Pengaturan tersimpan. Layar TV ikut diperbarui.', 'ok'); }, function (er) { btn.removeAttribute('aria-busy'); if (er.fields) U.tampilSalah(f, er.fields); U.toast(er.message, 'bad', 6000); });
    };
    $('#btnCache').onclick = function () { var b = this; b.setAttribute('aria-busy', 'true'); API.panggil('cache.bersihkan', {}).then(function () { return API.panggil('boot', {}); }).then(function (d) { terapkan(d); U.toast('Cache server disegarkan.', 'ok'); }, function (er) { U.toast(er.message, 'bad'); }).then(function () { b.removeAttribute('aria-busy'); }); };
    var tampilMigrasi = function (d, impor) {
      $('#hasilMigrasi').innerHTML = '<table class="hasil-migrasi"><thead><tr><th>' + esc(d.sumber || 'Sumber') + '</th><th>Tambah</th><th>Perbarui</th><th>Lewati</th></tr></thead><tbody>' + Object.keys(d.tab).map(function (k) { var x = d.tab[k]; return '<tr><td>' + k + '</td><td>' + x.tambah + '</td><td>' + x.ubah + '</td><td>' + x.lewati + '</td></tr>'; }).join('') + '</tbody></table><p class="bantuan">' + (impor ? '✓ Impor selesai. Menjalankan ulang aman: data yang sama tidak digandakan.' : 'Hasil pindai (belum ada yang ditulis). Pemenang bertanda uji dilewati.') + '</p>';
    };
    $('#btnPindai').onclick = function () {
      var b = this, s = $('#mSumber').value.trim(); if (!s) { U.toast('Tempel URL atau ID spreadsheet lama.', 'info'); return; }
      b.setAttribute('aria-busy', 'true');
      API.panggil('migrasi.pindai', { sumber: s }).then(function (d) { tampilMigrasi(d, false); $('#btnImpor').disabled = false; }, function (er) { U.toast(er.message, 'bad', 6000); }).then(function () { b.removeAttribute('aria-busy'); });
    };
    $('#btnImpor').onclick = function () {
      var s = $('#mSumber').value.trim();
      U.dialog({ ikon: 'unduh', judul: 'Impor data sekarang?', isi: '<p>Data dari spreadsheet lama akan ditambahkan/diperbarui sesuai hasil pindai.</p>', ya: 'Impor',
        saatYa: function () { return tulis('migrasi.impor', { sumber: s }).then(function (d) { tampilMigrasi(d, true); U.toast('Impor selesai.', 'ok'); }, function (er) { U.toast(er.message, 'bad', 6000); return false; }); } });
    };
    $('#btnIsiUji').onclick = function () { U.dialog({ ikon: 'database', judul: 'Isi data contoh?', isi: '<p>Pemenang contoh akan ditambahkan dan mode uji coba dinyalakan.</p>', ya: 'Isi data contoh', saatYa: function () { return tulis('uji.isi').then(function (d) { U.toast(d.jumlah + ' pemenang contoh ditambahkan.', 'ok'); }, function (er) { U.toast(er.message, 'bad'); return false; }); } }); };
    $('#btnHapusUji').onclick = function () { U.dialog({ ikon: 'sampah', jenisIkon: 'bad', judul: 'Hapus data uji?', isi: '<p>Semua pemenang bertanda "uji" dihapus. Layar kembali ke sesi pertama.</p>', ya: 'Hapus data uji', bahaya: true, saatYa: function () { return tulis('uji.hapus').then(function (d) { U.toast(d.dihapus + ' data uji dihapus.', 'ok'); }, function (er) { U.toast(er.message, 'bad'); return false; }); } }); };
    $('#btnResetSemua').onclick = function () {
      U.dialog({ ikon: 'awas', jenisIkon: 'bad', judul: 'Reset SEMUA pemenang?', bahaya: true, ya: 'Hapus semua',
        isi: '<p>Seluruh data pemenang akan dihapus permanen. Ketik <b>HAPUS</b> untuk melanjutkan.</p><div class="isian" style="margin-top:12px"><input class="input" id="kHapus" name="konfirmasi" autocomplete="off" placeholder="HAPUS"><div class="pesan-salah" data-salah="konfirmasi"></div></div>',
        saatYa: function (dlg) { var v = $('#kHapus', dlg).value.trim(); if (v.toUpperCase() !== 'HAPUS') { U.tampilSalah(dlg, { konfirmasi: 'Ketik HAPUS' }); return false; } return tulis('uji.hapus', { semua: true, konfirmasi: v }).then(function (d) { U.toast(d.dihapus + ' data pemenang dihapus.', 'ok'); }, function (er) { U.toast(er.message, 'bad'); return false; }); } });
    };
  };

  /* ================= MULAI ================= */
  API.siap().then(function () {
    if (API.demo) $('#pinDemo').hidden = false;
    var t = sesi.token(); API.token = t;
    if (!t) return tampilLogin();
    var lama = sesi.boot();
    if (lama) { terapkan(lama); tampilApp(); }
    API.panggil('boot', {}).then(function (d) {
      if (d.me && d.me.peran !== 'admin') return keluar('Halaman ini khusus admin.');
      terapkan(d); if (!lama) tampilApp();
    }, function (er) { if (er.code !== 'AUTH_REQUIRED') { if (!lama) { tampilLogin(); $('#loginSalah').textContent = er.message; } else sinkron(false); } });
  }).then(function () { poller.mulai(); }, function (e) { U.toast(e.message, 'bad', 8000); });
})();
