/* baca-tabel.js — Membaca tabel dari .xlsx, .csv, atau sel yang ditempel dari Excel / Google Sheets
   menjadi array 2 dimensi berisi teks. Tanpa pustaka luar:
   .xlsx = arsip zip berisi XML → dibuka dengan DecompressionStream('deflate-raw') + DOMParser. */
(function (w) {
  'use strict';
  var NS_R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  function u16(b, o) { return b[o] | (b[o + 1] << 8); }
  function u32(b, o) { return (b[o] | (b[o + 1] << 8) | (b[o + 2] << 16) | (b[o + 3] << 24)) >>> 0; }

  /* daftar isi zip dari "central directory" (ukuran terkompresi selalu ada di sini) */
  function bukaZip(buf) {
    var b = new Uint8Array(buf), i = b.length - 22, min = Math.max(0, b.length - 65557), isi = {};
    while (i >= min && u32(b, i) !== 0x06054b50) i--;
    if (i < min) throw new Error('Berkas bukan .xlsx yang valid.');
    var n = u16(b, i + 10), p = u32(b, i + 16), dek = new TextDecoder('utf-8');
    for (var k = 0; k < n && u32(b, p) === 0x02014b50; k++) {
      var metode = u16(b, p + 10), ukuran = u32(b, p + 20), pjNama = u16(b, p + 28), pjEkstra = u16(b, p + 30), pjKomen = u16(b, p + 32), lokal = u32(b, p + 42);
      var nama = dek.decode(b.subarray(p + 46, p + 46 + pjNama)), mulai = lokal + 30 + u16(b, lokal + 26) + u16(b, lokal + 28);
      isi[nama] = { metode: metode, data: b.subarray(mulai, mulai + ukuran) };
      p += 46 + pjNama + pjEkstra + pjKomen;
    }
    return isi;
  }
  function bukaEntri(e) {
    if (e.metode === 0) return Promise.resolve(e.data);
    if (e.metode !== 8) return Promise.reject(new Error('Jenis kompresi berkas tidak didukung.'));
    if (!w.DecompressionStream) return Promise.reject(new Error('Browser ini belum bisa membuka .xlsx. Simpan sebagai .csv, atau tempel isi tabelnya.'));
    var s = new Blob([e.data]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
    return new Response(s).arrayBuffer().then(function (a) { return new Uint8Array(a); });
  }
  function teks(isi, nama) { return isi[nama] ? bukaEntri(isi[nama]).then(function (u) { return new TextDecoder('utf-8').decode(u); }) : Promise.resolve(null); }
  function xml(s) { return new DOMParser().parseFromString(s, 'application/xml'); }
  function semuaT(el) { var t = el.getElementsByTagName('t'), s = ''; for (var i = 0; i < t.length; i++) s += t[i].textContent; return s; }
  function kolom(ref) { var m = /^([A-Z]+)/.exec(ref || ''), n = 0; if (!m) return -1; for (var i = 0; i < m[1].length; i++) n = n * 26 + m[1].charCodeAt(i) - 64; return n - 1; }

  function bacaXlsx(buf) {
    var isi = bukaZip(buf);
    return Promise.all([teks(isi, 'xl/workbook.xml'), teks(isi, 'xl/_rels/workbook.xml.rels'), teks(isi, 'xl/sharedStrings.xml')]).then(function (h) {
      var jalur = null;
      if (h[0] && h[1]) {                                              // lembar pertama menurut workbook
        var sh = xml(h[0]).getElementsByTagName('sheet')[0], rid = sh && (sh.getAttributeNS(NS_R, 'id') || sh.getAttribute('r:id'));
        var rel = xml(h[1]).getElementsByTagName('Relationship');
        for (var i = 0; i < rel.length; i++) if (rel[i].getAttribute('Id') === rid) { var t = rel[i].getAttribute('Target'); jalur = t.charAt(0) === '/' ? t.slice(1) : 'xl/' + t.replace(/^\.\//, ''); }
      }
      if (!jalur || !isi[jalur]) jalur = Object.keys(isi).filter(function (k) { return /^xl\/worksheets\/[^/]+\.xml$/.test(k); }).sort()[0];
      if (!jalur) throw new Error('Tidak ada lembar kerja di berkas ini.');
      var ss = [];
      if (h[2]) { var si = xml(h[2]).getElementsByTagName('si'); for (var j = 0; j < si.length; j++) ss.push(semuaT(si[j])); }
      return teks(isi, jalur).then(function (s) {
        var rows = xml(s).getElementsByTagName('row'), out = [];
        for (var r = 0; r < rows.length; r++) {
          var no = +rows[r].getAttribute('r') || out.length + 1, baris = [], cs = rows[r].getElementsByTagName('c');
          for (var c = 0; c < cs.length; c++) {
            var el = cs[c], ci = kolom(el.getAttribute('r')), tp = el.getAttribute('t'), v = el.getElementsByTagName('v')[0], nilai;
            if (ci < 0) ci = baris.length;
            if (tp === 's') nilai = ss[+(v && v.textContent)] || '';
            else if (tp === 'inlineStr') nilai = semuaT(el);
            else if (tp === 'b') nilai = v && v.textContent === '1' ? 'TRUE' : 'FALSE';
            else nilai = v ? v.textContent : '';
            baris[ci] = nilai;
          }
          for (var x = 0; x < baris.length; x++) if (baris[x] == null) baris[x] = '';
          out[no - 1] = baris;
        }
        for (var y = 0; y < out.length; y++) if (!out[y]) out[y] = [];
        return out;
      });
    });
  }

  /* CSV / TSV (sel tempelan dari Excel & Google Sheets = TSV). Pemisah ditebak dari baris pertama: tab, titik koma (Excel Indonesia), atau koma. */
  function bacaTeks(s) {
    s = String(s || '').replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
    var b1 = s.split('\n')[0], n = function (ch) { return b1.split(ch).length - 1; };
    var pm = n('\t') ? '\t' : n(';') > n(',') ? ';' : ',', out = [], row = [], sel = '', kutip = false;
    for (var i = 0; i < s.length; i++) {
      var ch = s.charAt(i);
      if (kutip) { if (ch === '"') { if (s.charAt(i + 1) === '"') { sel += '"'; i++; } else kutip = false; } else sel += ch; continue; }
      if (ch === '"' && sel === '') { kutip = true; continue; }
      if (ch === pm) { row.push(sel); sel = ''; continue; }
      if (ch === '\n') { row.push(sel); out.push(row); row = []; sel = ''; continue; }
      sel += ch;
    }
    if (sel !== '' || row.length) { row.push(sel); out.push(row); }
    return out;
  }

  function bacaBerkas(file) {
    var nm = String(file.name || '').toLowerCase();
    if (/\.xls$/.test(nm)) return Promise.reject(new Error('Format .xls lama belum didukung. Di Excel pilih File → Save As → Excel Workbook (.xlsx).'));
    if (/\.(numbers|ods)$/.test(nm)) return Promise.reject(new Error('Ekspor dulu sebagai .xlsx atau .csv.'));
    return file.arrayBuffer().then(function (buf) {
      var b = new Uint8Array(buf);
      return b[0] === 0x50 && b[1] === 0x4B ? bacaXlsx(buf) : bacaTeks(new TextDecoder('utf-8').decode(b));
    });
  }
  w.BacaTabel = { berkas: bacaBerkas, teks: bacaTeks, xlsx: bacaXlsx };
})(window);
