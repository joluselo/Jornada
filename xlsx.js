/* Lector mínimo de .xlsx sin dependencias (usa DecompressionStream del navegador). */
(function () {
  'use strict';

  async function inflateRaw(bytes) {
    if (typeof DecompressionStream === 'undefined') throw new Error('Este navegador no puede descomprimir el Excel. Usa Chrome, Edge, Firefox o Safari recientes.');
    const ds = new DecompressionStream('deflate-raw');
    const stream = new Blob([bytes]).stream().pipeThrough(ds);
    return new Uint8Array(await new Response(stream).arrayBuffer());
  }

  async function unzip(buf) {
    const u8 = new Uint8Array(buf);
    const dv = new DataView(buf);
    // End of central directory
    let eocd = -1;
    for (let i = u8.length - 22; i >= Math.max(0, u8.length - 65557); i--) {
      if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
    }
    if (eocd < 0) throw new Error('El archivo no parece un Excel (.xlsx).');
    const count = dv.getUint16(eocd + 10, true);
    let p = dv.getUint32(eocd + 16, true);
    const files = {};
    const dec = new TextDecoder();
    for (let n = 0; n < count; n++) {
      if (dv.getUint32(p, true) !== 0x02014b50) break;
      const method = dv.getUint16(p + 10, true);
      const csize = dv.getUint32(p + 20, true);
      const nlen = dv.getUint16(p + 28, true), xlen = dv.getUint16(p + 30, true), clen = dv.getUint16(p + 32, true);
      const off = dv.getUint32(p + 42, true);
      const name = dec.decode(u8.subarray(p + 46, p + 46 + nlen));
      p += 46 + nlen + xlen + clen;
      const lnlen = dv.getUint16(off + 26, true), lxlen = dv.getUint16(off + 28, true);
      const start = off + 30 + lnlen + lxlen;
      const data = u8.subarray(start, start + csize);
      files[name] = { method, data };
    }
    return {
      async text(name) {
        const f = files[name];
        if (!f) return null;
        const raw = f.method === 0 ? f.data : await inflateRaw(f.data);
        return dec.decode(raw);
      },
      has(name) { return !!files[name]; }
    };
  }

  function colIndex(ref) {
    const m = /^([A-Z]+)/.exec(ref);
    let n = 0;
    for (const ch of m[1]) n = n * 26 + (ch.charCodeAt(0) - 64);
    return n - 1;
  }

  function xml(str) { return new DOMParser().parseFromString(str, 'application/xml'); }
  function byTag(node, tag) { return node.getElementsByTagNameNS('*', tag); }

  /* Devuelve [{name, rows:[[valores...]]}] con valores: número, texto o null */
  async function readWorkbook(arrayBuffer) {
    const zip = await unzip(arrayBuffer);
    const shared = [];
    const ss = await zip.text('xl/sharedStrings.xml');
    if (ss) {
      for (const si of byTag(xml(ss), 'si')) {
        let s = '';
        for (const t of byTag(si, 't')) {
          // ignora textos fonéticos (rPh)
          if (t.parentNode && t.parentNode.localName === 'rPh') continue;
          s += t.textContent;
        }
        shared.push(s);
      }
    }
    const wb = xml(await zip.text('xl/workbook.xml'));
    const rels = xml(await zip.text('xl/_rels/workbook.xml.rels'));
    const relMap = {};
    for (const r of byTag(rels, 'Relationship')) relMap[r.getAttribute('Id')] = r.getAttribute('Target');
    const sheets = [];
    for (const sh of byTag(wb, 'sheet')) {
      const rid = sh.getAttribute('r:id') || sh.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id');
      let target = relMap[rid] || '';
      target = target.replace(/^\/?xl\//, '').replace(/^\//, '');
      const path = 'xl/' + target;
      const txt = await zip.text(path);
      if (!txt) continue;
      const doc = xml(txt);
      const rows = [];
      for (const row of byTag(doc, 'row')) {
        const ri = parseInt(row.getAttribute('r'), 10) - 1;
        const arr = [];
        for (const c of byTag(row, 'c')) {
          const ref = c.getAttribute('r');
          const ci = ref ? colIndex(ref) : arr.length;
          const t = c.getAttribute('t');
          const vEl = byTag(c, 'v')[0];
          let v = null;
          if (t === 's') v = vEl ? shared[parseInt(vEl.textContent, 10)] : null;
          else if (t === 'inlineStr') { const is = byTag(c, 't')[0]; v = is ? is.textContent : null; }
          else if (t === 'str' || t === 'e') v = vEl ? vEl.textContent : null;
          else if (t === 'b') v = vEl ? vEl.textContent === '1' : null;
          else v = vEl && vEl.textContent !== '' ? Number(vEl.textContent) : null;
          arr[ci] = v;
        }
        rows[ri] = arr;
      }
      sheets.push({ name: sh.getAttribute('name'), rows });
    }
    return sheets;
  }

  window.XLSXLite = { readWorkbook };
})();
