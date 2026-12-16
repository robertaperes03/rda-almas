/* Gerador simples de .xlsx (JSZip), sem internet. */
(function () {
  'use strict';
  function x(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }).replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, ''); }
  // moldura grossa em volta da folha: variações dos estilos com borda média nos lados pedidos (L=1 R=2 T=4 B=8)
  var FR = null;
  function fs(base, mask) {
    if (!mask || !FR) return base;
    var k = base + '|' + mask; if (FR.map[k] != null) return FR.map[k];
    var xf = FR.xfs[base] || FR.xfs[0], m = xf.match(/borderId="(\d+)"/), b = m ? +m[1] : 0;
    var base4 = b >= 3 ? FR.sides[b - 3] : [0, 1, 2, 3].map(function () { return b === 2 ? 'medium' : b === 1 ? 'thin' : ''; });
    var lado = base4.map(function (v, i) { return (mask >> i) & 1 ? 'medium' : v; });
    var bx = '<border>' + ['left', 'right', 'top', 'bottom'].map(function (nm, i) { return lado[i] ? '<' + nm + ' style="' + lado[i] + '"><color rgb="FF000000"/></' + nm + '>' : '<' + nm + '/>'; }).join('') + '<diagonal/></border>';
    var bi = FR.borders.indexOf(bx); if (bi < 0) { FR.borders.push(bx); FR.sides.push(lado); bi = FR.borders.length - 1; }
    var nx = (m ? xf.replace(/borderId="\d+"/, 'borderId="' + (3 + bi) + '"') : xf.replace('<xf ', '<xf borderId="' + (3 + bi) + '" ')).replace(/applyBorder="\d"/, '');
    nx = nx.replace('<xf ', '<xf applyBorder="1" ');
    FR.xfs.push(nx); FR.map[k] = FR.xfs.length - 1; return FR.map[k];
  }
  function rs(st) { if (typeof st === 'string' && st.indexOf(':') > 0) { var p = st.split(':'); return fs(+p[0], +p[1]); } return st || 0; }
  function col(n) { var s = ''; n++; while (n > 0) { var m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = Math.floor((n - 1) / 26); } return s; }
  // texto que é número (chapa, quantidade) vira número; dd/mm/aaaa e aaaa-mm-dd viram data
  function conv(v) {
    if (typeof v !== 'string') return v;
    var t = v.trim(), m;
    if (/^-?(0|[1-9]\d{0,14})(,\d+)?$/.test(t)) return Number(t.replace(',', '.'));
    if ((m = t.match(/^(\d{2})\/(\d{2})\/(\d{4})$/)) || (m = t.match(/^(\d{4})-(\d{2})-(\d{2})$/))) {
      var y = m[3].length === 4 ? +m[3] : +m[1], mo = +m[2], d = m[3].length === 4 ? +m[1] : +m[3];
      if (mo >= 1 && mo <= 12 && d >= 1 && d <= 31 && y > 1900) return { d: Math.round((Date.UTC(y, mo - 1, d) - Date.UTC(1899, 11, 30)) / 86400000) };
    }
    return v;
  }
  // cabeçalho no modelo do Organograma acima de uma tabela (head: {titulo, sub, emitido, doc})
  function headRows(h, ncol) {
    var c2 = ncol - 3, out = '', cel = function (r, c, v, st) { return v === '' || v == null ? '<c r="' + col(c) + r + '" s="' + st + '"/>' : '<c r="' + col(c) + r + '" t="inlineStr" s="' + st + '"><is><t xml:space="preserve">' + x(v) + '</t></is></c>'; };
    var dir = [['Contrato:', 'PMO'], ['PABH 059 25', h.doc || 'ORGANOGRAMA'], ['Data Status:', 'REV.:00'], [h.emitido || '', 'PÁGINA: 1 DE 1']];
    for (var r = 1; r <= 4; r++) {
      out += '<row r="' + r + '">';
      for (var c = 0; c < ncol; c++) {
        if (c === 0) out += cel(r, c, '', 27);
        else if (c <= c2) out += cel(r, c, r === 1 && c === 1 ? h.titulo + '\n' + (h.sub || 'PABH 059 25 - AURA MINERALS - BRITAGEM - ALMAS-TO') : '', 35);
        else if (c === ncol - 2) out += cel(r, c, dir[r - 1][0], r % 2 ? fs(36, 7) : fs(37, 11));
        else out += cel(r, c, dir[r - 1][1], 26);
      }
      out += '</row>';
    }
    return out;
  }
  function sheetXml(rows, head, img) {
    var ncol = Math.max.apply(null, rows.map(function (r) { return r.length; }).concat([1])), off = head ? 4 : 0;
    var widths = [];
    rows.forEach(function (r) { r.forEach(function (v, i) { widths[i] = Math.min(60, Math.max(widths[i] || 9, String(v == null ? '' : v).length * 1.05 + 3)); }); });
    if (head) { widths[0] = Math.max(widths[0] || 0, 32.1); widths[ncol - 1] = Math.max(widths[ncol - 1] || 0, 17); widths[ncol - 2] = Math.max(widths[ncol - 2] || 0, 15); } // coluna A do tamanho do logo
    var out = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><sheetViews><sheetView workbookViewId="0" showGridLines="0"><pane ySplit="' + (off + 1) + '" topLeftCell="A' + (off + 2) + '" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><sheetFormatPr defaultRowHeight="15"/><cols>';
    for (var i = 0; i < ncol; i++) out += '<col min="' + (i + 1) + '" max="' + (i + 1) + '" width="' + (Math.round((widths[i] || 10) * 10) / 10) + '" customWidth="1"/>';
    out += '</cols><sheetData>' + (head ? headRows(head, ncol) : '');
    rows.forEach(function (r, ri) {
      var rr = ri + 1 + off;
      out += '<row r="' + rr + '"' + (ri === 0 ? ' ht="30" customHeight="1"' : '') + '>';
      for (var ci = 0; ci < (ri === 0 ? r.length : ncol); ci++) {
        var v = ri === 0 ? r[ci] : conv(r[ci]), ref = col(ci) + rr;
        var mk = head ? (ci === 0 ? 1 : 0) | (ci === ncol - 1 ? 2 : 0) | (ri === 0 ? 4 : 0) | (ri === rows.length - 1 ? 8 : 0) : 0, S = function (b) { return fs(b, mk); };
        if (ri === 0) { if (v === '' || v == null) out += '<c r="' + ref + '" s="' + S(19) + '"/>'; else out += '<c r="' + ref + '" t="inlineStr" s="' + S(19) + '"><is><t xml:space="preserve">' + x(v) + '</t></is></c>'; continue; }
        if (!r.length) continue;
        if (v === '' || v == null) out += '<c r="' + ref + '" s="' + S(20) + '"/>';
        else if (typeof v === 'number' && isFinite(v)) out += '<c r="' + ref + '" s="' + S(Math.abs(v) <= 1.5 && /PCT|%|PERCENT|AVAN/i.test(String(rows[0][ci] || '')) ? 22 : 21) + '"><v>' + v + '</v></c>';
        else if (v && typeof v === 'object' && v.d != null) out += '<c r="' + ref + '" s="' + S(23) + '"><v>' + v.d + '</v></c>';
        else out += '<c r="' + ref + '" t="inlineStr" s="' + S(20) + '"><is><t xml:space="preserve">' + x(v) + '</t></is></c>';
      }
      out += '</row>';
    });
    out += '</sheetData>';
    if (rows.length) out += '<autoFilter ref="A' + (off + 1) + ':' + col(ncol - 1) + (rows.length + off) + '"/>';
    if (head) out += '<mergeCells count="2"><mergeCell ref="A1:A4"/><mergeCell ref="B1:' + col(ncol - 3) + '4"/></mergeCells>';
    out += '<pageMargins left="0.3" right="0.3" top="0.4" bottom="0.4" header="0.2" footer="0.2"/><pageSetup paperSize="9" orientation="landscape" fitToWidth="1" fitToHeight="0"/>';
    if (img) out += '<drawing r:id="rId1"/>';
    return out + '</worksheet>';
  }
  /* folha "desenhada": cells [[linha, coluna, valor, estilo]], merges [[r1,c1,r2,c2]], widths, landscape */
  function layoutXml(s) {
    var rows = {}, out = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><sheetViews><sheetView workbookViewId="0" showGridLines="0"/></sheetViews><cols>';
    (s.widths || []).forEach(function (w, i) { out += '<col min="' + (i + 1) + '" max="' + (i + 1) + '" width="' + w + '" customWidth="1"/>'; });
    out += '</cols><sheetData>';
    s.cells.forEach(function (c) { (rows[c[0]] = rows[c[0]] || {})[c[1]] = [c[0], c[1], c[2], rs(c[3])]; });
    if (s.frame) { // moldura grossa em volta de tudo, como no modelo
      var mr = Math.max.apply(null, s.cells.map(function (c) { return c[0]; })), mc = (s.widths || []).length - 1;
      for (var fr = 0; fr <= mr; fr++) {
        rows[fr] = rows[fr] || {};
        for (var fc = 0; fc <= mc; fc++) {
          if (fc !== 0 && fc !== mc && fr !== 0 && fr !== mr) continue;
          var cc = rows[fr][fc] || (rows[fr][fc] = [fr, fc, '', 0]);
          rows[fr][fc] = [cc[0], cc[1], cc[2], fs(cc[3] || 0, (fc === 0 ? 1 : 0) | (fc === mc ? 2 : 0) | (fr === 0 ? 4 : 0) | (fr === mr ? 8 : 0))];
        }
      }
    }
    Object.keys(rows).map(Number).sort(function (a, b) { return a - b; }).forEach(function (ri) {
      out += '<row r="' + (ri + 1) + '"' + (s.heights && s.heights[ri] ? ' ht="' + s.heights[ri] + '" customHeight="1"' : '') + '>';
      Object.keys(rows[ri]).map(Number).sort(function (a, b) { return a - b; }).forEach(function (ci) {
        var c = rows[ri][ci], ref = col(ci) + (ri + 1), st = ' s="' + (c[3] || 0) + '"', v = c[2];
        if (typeof v === 'string' && /^(0|[1-9]\d{0,14})$/.test(v.trim())) v = Number(v.trim()); // matrícula/chapa como número
        if (v === '' || v == null) out += '<c r="' + ref + '"' + st + '/>';
        else if (typeof v === 'number' && isFinite(v)) out += '<c r="' + ref + '"' + st + '><v>' + v + '</v></c>';
        else out += '<c r="' + ref + '" t="inlineStr"' + st + '><is><t xml:space="preserve">' + x(v) + '</t></is></c>';
      });
      out += '</row>';
    });
    out += '</sheetData>';
    if ((s.merges || []).length) out += '<mergeCells count="' + s.merges.length + '">' + s.merges.map(function (m) { return '<mergeCell ref="' + col(m[1]) + (m[0] + 1) + ':' + col(m[3]) + (m[2] + 1) + '"/>'; }).join('') + '</mergeCells>';
    out += '<pageMargins left="0.3" right="0.3" top="0.4" bottom="0.4" header="0.2" footer="0.2"/><pageSetup paperSize="9" orientation="' + (s.landscape ? 'landscape' : 'portrait') + '" fitToWidth="1" fitToHeight="0"/>';
    if (s.img) out += '<drawing r:id="rId1"/>';
    return out + '</worksheet>';
  }
  /** sheets: [{name, rows:[[...]]}] ou [{name, cells, merges, widths}] → Promise<Blob> */
  window.makeXlsx = function (sheets) {
    var z = new JSZip();
    z.file('[Content_Types].xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="jpeg" ContentType="image/jpeg"/><Default Extension="png" ContentType="image/png"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' +
      sheets.map(function (s, i) { return '<Override PartName="/xl/worksheets/sheet' + (i + 1) + '.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>' + (s.img ? '<Override PartName="/xl/drawings/drawing' + (i + 1) + '.xml" ContentType="application/vnd.openxmlformats-officedocument.drawing+xml"/>' : ''); }).join('') + '</Types>');
    z.file('_rels/.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>');
    z.file('xl/workbook.xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>' +
      sheets.map(function (s, i) { return '<sheet name="' + x(s.name.slice(0, 31)) + '" sheetId="' + (i + 1) + '" r:id="rId' + (i + 1) + '"/>'; }).join('') + '</sheets>' +
      '<definedNames>' + sheets.map(function (s, i) { if (!s.rows) return ''; var n = Math.max.apply(null, s.rows.map(function (r) { return r.length; }).concat([1])); return '<definedName name="_xlnm._FilterDatabase" localSheetId="' + i + '" hidden="1">\'' + x(s.name.slice(0, 31)) + '\'!$A$' + (s.head ? 5 : 1) + ':$' + col(n - 1) + '$' + (Math.max(1, s.rows.length) + (s.head ? 4 : 0)) + '</definedName>'; }).join('') + '</definedNames></workbook>');
    z.file('xl/_rels/workbook.xml.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      sheets.map(function (s, i) { return '<Relationship Id="rId' + (i + 1) + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet' + (i + 1) + '.xml"/>'; }).join('') +
      '<Relationship Id="rId' + (sheets.length + 1) + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>');
    var STY = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><numFmts count="1"><numFmt numFmtId="164" formatCode="dd/mm/yyyy"/></numFmts><fonts count="14"><font><sz val="10"/><name val="Aptos Narrow"/></font><font><b/><sz val="10"/><color rgb="FFFFFFFF"/><name val="Aptos Narrow"/></font><font><b/><sz val="14"/><name val="Aptos Narrow"/></font><font><b/><sz val="10"/><name val="Aptos Narrow"/></font><font><b/><sz val="12"/><color rgb="FFFFFFFF"/><name val="Aptos Narrow"/></font><font><b/><sz val="8"/><name val="Aptos Narrow"/></font><font><sz val="9"/><name val="Aptos Narrow"/></font><font><b/><sz val="9"/><name val="Aptos Narrow"/></font><font><sz val="8"/><name val="Aptos Narrow"/></font><font><i/><sz val="8"/><color rgb="FF777777"/><name val="Aptos Narrow"/></font><font><sz val="10"/><name val="Aptos Narrow"/></font><font><b/><sz val="10"/><color rgb="FFFFFFFF"/><name val="Aptos Narrow"/></font><font><b/><sz val="16"/><name val="Aptos Narrow"/></font><font><b/><sz val="11"/><name val="Aptos Narrow"/></font></fonts><fills count="12"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF0B2A5B"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFF0F0F0"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFCFDEF3"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFDCDCDC"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFFFF8D6"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FF002060"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFD9D9D9"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFF2F2F2"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFFFF2CC"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFBFBFBF"/></patternFill></fill></fills><borders count="3"><border/><border><left style="thin"><color rgb="FF000000"/></left><right style="thin"><color rgb="FF000000"/></right><top style="thin"><color rgb="FF000000"/></top><bottom style="thin"><color rgb="FF000000"/></bottom><diagonal/></border><border><left style="medium"><color rgb="FF000000"/></left><right style="medium"><color rgb="FF000000"/></right><top style="medium"><color rgb="FF000000"/></top><bottom style="medium"><color rgb="FF000000"/></bottom><diagonal/></border></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="38"><xf fontId="0" fillId="0" borderId="0"/><xf fontId="1" fillId="2" borderId="0" applyFont="1" applyFill="1"/><xf fontId="2" fillId="0" borderId="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf><xf fontId="3" fillId="0" borderId="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf><xf fontId="4" fillId="2" borderId="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf><xf fontId="5" fillId="3" borderId="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center"/></xf><xf fontId="6" fillId="3" borderId="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center"/></xf><xf fontId="5" fillId="4" borderId="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center"/></xf><xf fontId="3" fillId="4" borderId="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center"/></xf><xf fontId="5" fillId="5" borderId="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf><xf fontId="6" fillId="0" borderId="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf><xf fontId="6" fillId="0" borderId="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center"/></xf><xf fontId="8" fillId="0" borderId="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center"/></xf><xf fontId="6" fillId="6" borderId="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf><xf fontId="7" fillId="6" borderId="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center"/></xf><xf fontId="8" fillId="6" borderId="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center"/></xf><xf fontId="5" fillId="3" borderId="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf><xf fontId="9" fillId="0" borderId="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf><xf fontId="7" fillId="0" borderId="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf><xf fontId="11" fillId="7" borderId="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf><xf fontId="10" fillId="0" borderId="1" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf><xf fontId="10" fillId="0" borderId="1" numFmtId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf><xf fontId="10" fillId="0" borderId="1" numFmtId="9" applyFont="1" applyBorder="1" applyNumberFormat="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf><xf fontId="10" fillId="0" borderId="1" numFmtId="164" applyFont="1" applyBorder="1" applyNumberFormat="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf><xf fontId="12" fillId="0" borderId="2" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf><xf fontId="10" fillId="0" borderId="2" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center" wrapText="1"/></xf><xf fontId="3" fillId="0" borderId="2" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf><xf fontId="10" fillId="0" borderId="2" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf><xf fontId="3" fillId="8" borderId="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf><xf fontId="10" fillId="8" borderId="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center"/></xf><xf fontId="3" fillId="9" borderId="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf><xf fontId="10" fillId="0" borderId="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf><xf fontId="3" fillId="10" borderId="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf><xf fontId="13" fillId="11" borderId="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center"/></xf><xf fontId="3" fillId="9" borderId="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf><xf fontId="2" fillId="0" borderId="2" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf><xf fontId="10" fillId="0" borderId="0" applyFont="1" applyAlignment="1"><alignment horizontal="left" vertical="center" wrapText="1"/></xf><xf fontId="3" fillId="0" borderId="0" applyFont="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf></cellXfs></styleSheet>';
    FR = { xfs: STY.slice(STY.indexOf('<cellXfs'), STY.indexOf('</cellXfs>')).match(/<xf [^>]*\/>|<xf [^>]*>[\s\S]*?<\/xf>/g), borders: [], sides: [], map: {} };
    sheets.forEach(function (s, i) {
      z.file('xl/worksheets/sheet' + (i + 1) + '.xml', s.rows ? sheetXml(s.rows, s.head, s.img) : layoutXml(s));
      if (s.img) { // logo: {data (dataURL), c, r, dx, dy, w, h} em pixels
        var m = s.img, ext = /^data:image\/png/.test(m.data) ? 'png' : 'jpeg', E = 9525, n = i + 1;
        z.file('xl/media/img' + n + '.' + ext, String(m.data).replace(/^data:[^,]+,/, ''), { base64: true });
        z.file('xl/worksheets/_rels/sheet' + n + '.xml.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/drawing" Target="../drawings/drawing' + n + '.xml"/></Relationships>');
        z.file('xl/drawings/_rels/drawing' + n + '.xml.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="../media/img' + n + '.' + ext + '"/></Relationships>');
        z.file('xl/drawings/drawing' + n + '.xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><xdr:wsDr xmlns:xdr="http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><xdr:oneCellAnchor><xdr:from><xdr:col>' + m.c + '</xdr:col><xdr:colOff>' + Math.round(m.dx * E) + '</xdr:colOff><xdr:row>' + m.r + '</xdr:row><xdr:rowOff>' + Math.round(m.dy * E) + '</xdr:rowOff></xdr:from><xdr:ext cx="' + Math.round(m.w * E) + '" cy="' + Math.round(m.h * E) + '"/><xdr:pic><xdr:nvPicPr><xdr:cNvPr id="2" name="Logo"/><xdr:cNvPicPr><a:picLocks noChangeAspect="1"/></xdr:cNvPicPr></xdr:nvPicPr><xdr:blipFill><a:blip r:embed="rId1"/><a:stretch><a:fillRect/></a:stretch></xdr:blipFill><xdr:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="' + Math.round(m.w * E) + '" cy="' + Math.round(m.h * E) + '"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></xdr:spPr></xdr:pic><xdr:clientData/></xdr:oneCellAnchor></xdr:wsDr>');
      }
    });
    var nb = 3 + FR.borders.length;
    STY = STY.replace(/<borders count="\d+">([\s\S]*?)<\/borders>/, function (a, b) { return '<borders count="' + nb + '">' + b + FR.borders.join('') + '</borders>'; })
      .replace(/<cellXfs count="\d+">[\s\S]*?<\/cellXfs>/, '<cellXfs count="' + FR.xfs.length + '">' + FR.xfs.join('') + '</cellXfs>');
    z.file('xl/styles.xml', STY); FR = null;
    return z.generateAsync({ type: 'blob', mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  };
})();
