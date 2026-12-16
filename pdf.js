/* Gera o PDF no formato do RDA impresso (jsPDF). */
(function () {
  'use strict';
  var W = 210, H = 297, M = 8, CW = W - 2 * M, BOT = H - 10;
  // horário sempre "hh:mm" (a planilha às vezes devolve "1899-12-30T21:36:28.000Z" no lugar de 18:30)
  function hmx(v) {
    if (v == null || v === '') return '';
    if (Object.prototype.toString.call(v) === '[object Date]') { if (isNaN(v.getTime())) return ''; v = v.toISOString(); }
    v = String(v).trim().replace(/^'/, '');
    var p2 = function (n) { return ('0' + n).slice(-2); };
    var m = v.match(/^(\d{1,2}):(\d{2})/); if (m) return p2(m[1]) + ':' + m[2];
    m = v.match(/^(\d{4})-\d{2}-\d{2}T(\d{2}):(\d{2}):(\d{2})/);
    if (m && +m[1] < 1910) { // hora "pura" da planilha: o fuso antigo (LMT) deixa segundos quebrados
      var s = (+m[2]) * 3600 + (+m[3]) * 60 + (+m[4]), offs = [11188, 11568, 11636, 9240, 9244, 10800, 7200];
      for (var i = 0; i < offs.length; i++) { var x = ((s - offs[i]) % 86400 + 86400) % 86400; if (x % 60 === 0) return p2(Math.floor(x / 3600)) + ':' + p2(Math.floor(x % 3600 / 60)); }
    }
    if (m) { var dt = new Date(v); if (!isNaN(dt.getTime())) return p2(dt.getHours()) + ':' + p2(dt.getMinutes()); }
    m = v.match(/\b(\d{2}):(\d{2}):\d{2} GMT/); if (m) return m[1] + ':' + m[2];
    return v;
  }
  var NAVY = [11, 42, 91], GRAY = [217, 217, 217], LGRAY = [242, 242, 242];
  var OBRA = 'PABH 059 25 - AURA MINERALS - BRITAGEM - ALMAS-TO';
  var MURO = ['MONTAGEM DAS ESCAMAS', 'ALINHAMENTO DAS ESCAMAS', 'REATERRO E COMPACTAÇÃO - 1ª CAMADA', 'LANÇAMENTO DE BRITA - 1ª CAMADA',
    'APLICAÇÃO DAS FITAS METÁLICAS', 'REATERRO E COMPACTAÇÃO - 2ª CAMADA', 'LANÇAMENTO DE BRITA - 2ª CAMADA'];


  /* ---------- quadro de equipes: líder e hierarquia das funções ---------- */
  function qn(s) { return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().replace(/[^A-Z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim(); }
  // mesmo nome mesmo com abreviação/erro de digitação no fim das palavras (ex.: EDSON CARLO BEZERRA × EDSON CARLOS BEZERRA)
  window.mesmoNome = function (a, b) {
    var x = qn(a).split(' '), y = qn(b).split(' ');
    if (!x[0] || !y[0]) return false;
    if (x.join(' ') === y.join(' ')) return true;
    var curto = x.length <= y.length ? x : y, longo = curto === x ? y : x;
    if (curto.length >= 2 && curto.every(function (w, i) { return longo[i] && (longo[i].indexOf(w) === 0 || w.indexOf(longo[i]) === 0); })) return true;
    return false;
  };
  // nível hierárquico da função (menor = mais alto)
  var HIER = [[/^(GERENTE|COORDENADOR|ENGENHEIRO)/, 0], [/^SUPERVISOR/, 1], [/^ENCARREGADO/, 2], [/^MESTRE/, 3], [/^(LIDER|TOPOGRAFO|INSPETOR|TECNICO|ANALISTA|LABORATORISTA|ALMOXARIFE|ASSISTENTE)/, 4],
    [/^MEIO OFICIAL/, 6], [/^(AUXILIAR|VIGIA|ZELADOR|COPEIR)/, 7], [/^(AJUDANTE|SERVENTE)/, 8]];
  window.nivelFuncao = function (f) { var t = qn(f); for (var i = 0; i < HIER.length; i++) if (HIER[i][0].test(t)) return HIER[i][1]; return 5; };
  // grau dentro da função: IV > III > II > I, SR > PL > JR, N2 > N1
  function grau(f) { var t = ' ' + qn(f) + ' ', m = t.match(/ (IV|III|II|I|V) /); var g = m ? { I: 1, II: 2, III: 3, IV: 4, V: 5 }[m[1]] : 0; if (/ SR /.test(t)) g = 3; else if (/ PL /.test(t)) g = 2; else if (/ JR /.test(t)) g = 1; m = t.match(/ N(\d) /); if (m) g = +m[1]; return g; }
  /** ordena a equipe: líder primeiro, depois a hierarquia das funções */
  window.ordenaEquipe = function (enc, l) {
    var lid = function (p) { return enc && enc !== '~' && (window.mesmoNome(p.nome, enc) || /^(ENCARREGADO|MESTRE)/.test(qn(p.funcao))) ? 1 : 0; };
    return l.map(function (p) { return { chapa: p.chapa, nome: p.nome, funcao: p.funcao, lider: lid(p), mo: p.mo, local: p.local || '', _n: window.nivelFuncao(p.funcao), _g: grau(p.funcao) }; })
      .sort(function (a, b) { return b.lider - a.lider || a._n - b._n || b._g - a._g || String(a.funcao).localeCompare(b.funcao) || String(a.nome).localeCompare(b.nome); });
  };

  function br(s) { if (!s) return ''; var a = String(s).split('-'); return a.length === 3 ? a[2] + '/' + a[1] + '/' + a[0] : s; }
  function brs(s) { if (!s) return ''; var a = String(s).split('-'); return a.length === 3 ? a[2] + '/' + a[1] : s; }

  function Pdf(doc) { this.d = doc; this.y = M; }
  Pdf.prototype.box = function (x, y, w, h, fill) {
    var d = this.d; d.setLineWidth(0.25); d.setDrawColor(0);
    if (fill) { d.setFillColor.apply(d, fill); d.rect(x, y, w, h, 'FD'); } else d.rect(x, y, w, h);
  };
  Pdf.prototype.text = function (t, x, y, w, h, o) {
    o = o || {}; var d = this.d;
    d.setFont('helvetica', o.bold ? 'bold' : 'normal'); d.setFontSize(o.size || 7); d.setTextColor.apply(d, o.color || [0, 0, 0]);
    var lines = o.wrap ? d.splitTextToSize(String(t == null ? '' : t), w - 2) : [String(t == null ? '' : t)];
    if (!o.wrap) { while (lines[0].length > 1 && d.getTextWidth(lines[0]) > w - 1.5) lines[0] = lines[0].slice(0, -1); }
    var lh = (o.size || 7) * 0.42;
    var ty = o.top ? y + lh + 0.8 : y + h / 2 - (lines.length - 1) * lh / 2 + lh * 0.35;
    var align = o.align || 'center';
    var tx = align === 'left' ? x + 1.2 : align === 'right' ? x + w - 1.2 : x + w / 2;
    d.text(lines, tx, ty, { align: align, lineHeightFactor: 1.15 });
  };
  Pdf.prototype.cell = function (t, x, y, w, h, o) { o = o || {}; this.box(x, y, w, h, o.fill); if (t !== '' && t != null) this.text(t, x, y, w, h, o); };
  Pdf.prototype.cols = function (cells, widths, y, h, o) {
    var x = M, self = this;
    cells.forEach(function (c, i) { var co = Object.assign({}, o || {}, (c && typeof c === 'object') ? c : {}); self.cell(c && typeof c === 'object' ? c.t : c, x, y, widths[i], h, co); x += widths[i]; });
  };
  Pdf.prototype.lines = function (t, w, size) { this.d.setFont('helvetica', 'normal'); this.d.setFontSize(size || 7); return this.d.splitTextToSize(String(t || ''), w - 2).length; };

  function header(p, r, logo, titulo) {
    var d = p.d, y = M;
    p.box(M, y, 36, 15); if (logo) { try { d.addImage(logo, 'JPEG', M + 2, y + 3.5, 32, 8.2); } catch (e) { } }
    p.box(M + 36, y, 112, 15);
    p.text(titulo, M + 36, y + 1.5, 112, 6, { bold: true, size: 9.5 });
    p.text(OBRA, M + 36, y + 7.5, 112, 6, { bold: true, size: 9.5 });
    p.box(M + 148, y, CW - 148, 15);
    p.text('DATA:   ' + (r.branco ? '____/____/______' : br(r.date)), M + 148, y, CW - 148, 15, { bold: true, size: 10 });
    return y + 15;
  }
  function climaBlock(p, r, y) {
    var L = 110, lw = 30, rw = CW - L, c1 = 32, cw = (rw - c1) / 3, rh = 5.6;
    var cl = r.clima || {};
    // esquerda
    p.cell('ENCARREGADO:', M, y, lw, rh * 1.0, { bold: true, size: 7 });
    p.cell(r.enc, M + lw, y, L - lw, rh, { bold: true, size: 8 });
    p.cell('DISCIPLINA:', M, y + rh, lw, rh * 2, { bold: true });
    p.cell(r.disciplina, M + lw, y + rh, L - lw, rh * 2, { size: 8 });
    p.cell('SUPERVISOR', M, y + rh * 3, lw, rh, { bold: true });
    p.cell(r.supervisor, M + lw, y + rh * 3, L - lw, rh, { size: 8 });
    // direita
    var x = M + L;
    p.cell('CONDIÇOES DO TEMPO', x, y, c1, rh, { bold: true });
    ['DIA', 'TARDE', 'NOITE'].forEach(function (t, i) { p.cell(t, x + c1 + i * cw, y, cw, rh, { bold: true, fill: GRAY }); });
    ['BOM', 'NUBLADO', 'CHUVOSO'].forEach(function (k, j) {
      var yy = y + rh * (j + 1);
      p.cell(k, x, yy, c1, rh, { bold: true, align: 'right', size: 6.5 });
      ['dia', 'tarde', 'noite'].forEach(function (per, i) { p.cell(cl[per] === k ? 'X' : '', x + c1 + i * cw, yy, cw, rh, { bold: true, size: 9, color: [20, 40, 160] }); });
    });
    y += rh * 4;
    var rh2 = 8;
    p.cell('PERÍODO NORMAL DE TRABALHO  ' + (r.periodo || '06:30 AS 16:30'), M, y, L, rh2, { bold: true });
    p.cell('HORÁRIO DA CHUVA', x, y, 16, rh2, { bold: true, size: 5.8, wrap: true });
    p.cell('INÍCIO:  ' + (r.chuvaIni || ''), x + 16, y, (rw - 16) / 2, rh2, { bold: true, align: 'left' });
    p.cell('TÉRMINO:  ' + (r.chuvaFim || ''), x + 16 + (rw - 16) / 2, y, (rw - 16) / 2, rh2, { bold: true, align: 'left' });
    return y + rh2;
  }
  function ensure(p, h, r, logo, titulo) {
    if (p.y + h <= BOT) return;
    titulo = titulo || (p.ctx && p.ctx.titulo) || '';
    p.d.addPage(); p.y = M;
    p.box(M, p.y, CW, 8, LGRAY);
    p.text(titulo + '  ·  ' + (r.numero || '') + '  ·  ' + br(r.date) + '  (continuação)', M, p.y, CW, 8, { bold: true, size: 8 });
    p.y += 8;
  }

  function teamTable(p, r, widths, minRows, rh, muro) {
    var y = p.y, hh = 4;
    // cabeçalho duplo
    var x = M, hdr = muro ? ['ITEM', 'CHAPA', 'NOME', 'FUNÇÃO', 'STATUS'] : ['ITEM', 'CHAPA', 'NOME', 'FUNÇÃO'];
    hdr.forEach(function (t, i) { p.cell(t, x, y, widths[i], hh * 2, { bold: true, fill: GRAY }); x += widths[i]; });
    var hw = widths[hdr.length] + widths[hdr.length + 1];
    p.cell('Horário', x, y, hw, hh, { bold: true, fill: GRAY });
    p.cell('INICIO', x, y + hh, widths[hdr.length], hh, { bold: true, fill: GRAY });
    p.cell('TERMINO', x + widths[hdr.length], y + hh, widths[hdr.length + 1], hh, { bold: true, fill: GRAY });
    if (!muro) p.cell('STATUS', x + hw, y, widths[widths.length - 1], hh * 2, { bold: true, fill: GRAY });
    p.y = y + hh * 2;
    var team = r.team || [], n = Math.max(team.length, minRows);
    for (var i = 0; i < n; i++) {
      var t = team[i] || {};
      ensure(p, rh, r, null, '');
      var ini = hmx(t.inicio) || (t.nome && !r.branco ? '-' : ':'), fim = hmx(t.termino) || (t.nome && !r.branco ? '-' : ':');
      var row = muro ? [i + 1, t.chapa || '-', { t: t.nome || '', align: 'center' }, { t: t.funcao || '', align: 'center' }, { t: t.status || '', bold: true, size: 6 }, ini, fim]
        : [i + 1, t.chapa || '-', { t: t.nome || '', align: 'left' }, { t: t.funcao || '', align: 'left' }, ini, fim, { t: t.status || '', bold: true, size: 6.3, color: t.status && t.status !== 'PRESENTE' ? [190, 30, 30] : [0, 0, 0] }];
      p.cols(row, widths, p.y, rh, { size: rh < 4.2 ? 6.2 : 6.8 });
      p.y += rh;
    }
  }
  function equipTable(p, r, minRows, rh, ctx) {
    var widths = [14, 76, 50, 18, 36];
    ensure(p, 14, r, ctx.logo, ctx.titulo);
    p.cols([{ t: 'ITEM', bold: true, fill: GRAY }, { t: 'EQUIPAMENTOS UTILIZADOS NO DIA', bold: true, fill: GRAY }], [14, CW - 14], p.y, 4.5); p.y += 4.5;
    var eq = (r.equipamentos || []).filter(function (e) { return e.d; }), n = Math.max(eq.length, minRows);
    p.cols(['', 'EQUIPAMENTO UTILIZADO', 'TAG', 'QUANT', 'ÁREA'], widths, p.y, 4.5, { bold: true }); p.y += 4.5;
    for (var i = 0; i < n; i++) {
      ensure(p, rh, r, ctx.logo, ctx.titulo);
      var e = eq[i] || {};
      p.cols([i + 1, { t: e.d || '', align: 'left' }, e.t || '', e.q || '', e.a || ''], widths, p.y, rh, { size: 6.8 }); p.y += rh;
    }
  }
  function ligTable(p, r, ctx) {
    var L = (r.cabosLig || []).filter(function (c) { return c.de || c.para; });
    if (!L.length) return;
    var widths = [14, 44, 50, 50, 18, 18];
    ensure(p, 14, r, ctx.logo, ctx.titulo);
    p.cols([{ t: 'ITEM', bold: true, fill: GRAY }, { t: 'CABOS LIGADOS NO DIA', bold: true, fill: GRAY }], [14, CW - 14], p.y, 4.5); p.y += 4.5;
    p.cols(['', 'CABO', 'DE', 'PARA', 'LIG. DE', 'LIG. PARA'], widths, p.y, 4.5, { bold: true }); p.y += 4.5;
    L.forEach(function (c, i) {
      ensure(p, 4.5, r, ctx.logo, ctx.titulo);
      p.cols([i + 1, { t: c.id || '', align: 'left' }, { t: c.deTag || '', align: 'left' }, { t: c.paraTag || '', align: 'left' }, c.de ? 'SIM' : '-', c.para ? 'SIM' : '-'], widths, p.y, 4.5, { size: 6.5 }); p.y += 4.5;
    });
  }
  function ativTable(p, r, ctx) {
    var widths = [14, 116, 34, 30], at = r.atividades || [];
    ensure(p, 6 + 10, r, ctx.logo, ctx.titulo);
    p.cols([{ t: 'Nº ATIVIDADE', size: 5.8, wrap: true }, 'DESCRIÇÃO DAS ATIVIDADES', 'ÁREA', 'QTD MONTADA'], widths, p.y, 6, { bold: true, fill: GRAY }); p.y += 6;
    var n = Math.max(at.length, r.branco ? (r._atN || 6) : 4);
    for (var i = 0; i < n; i++) {
      var a = at[i] || {};
      var desc = (a.desc || '') + ((a.projetos || []).length ? '  | Projeto: ' + a.projetos.join(', ') : '') + ((a.tags || []).length ? '  | TAG: ' + a.tags.join(', ') : '') + (a.progId ? (a.concluida ? '  [Programação: concluída]' : '  [Programação: em andamento]') : '') + ((a.fotos || []).length ? '  (' + a.fotos.length + ' foto' + (a.fotos.length > 1 ? 's' : '') + ' – ver registro fotográfico)' : '');
      var h = Math.max(r.branco ? (r._atH || 11) : 11, p.lines(desc, widths[1], 8) * 3.6 + 3, p.lines(a.area || '', widths[2], 7) * 3.2 + 3);
      ensure(p, h, r, ctx.logo, ctx.titulo);
      p.cols([i + 1, { t: desc, align: 'left', wrap: true, size: 8, color: [10, 30, 120] }, { t: a.area || '', wrap: true, size: 7 }, a.qtd || ''], widths, p.y, h, { size: 7.5 });
      p.y += h;
    }
  }
  // RDA em papel de quem faz solda de juntas (ex.: Nilton): tabela de juntas no lugar das atividades
  function junRdaTable(p, r, ctx, verso) {
    var AREAS = ['1011', '1015', '1026', '2050'], ws = [8, 11, 11, 11, 11, 16, 20, 10, 10, 10, 20, 56], h1 = 4.5, h2 = 4.5, RH = 6.4;
    // tudo numa página só: as juntas e os suportes usam o espaço que sobra até as paralisações e as assinaturas
    // verso: a folha de trás inteira só para as juntas e os suportes
    var avail = verso ? BOT - p.y - 1 : BOT - p.y - (9.5 + (r._paN || 2) * 5 + 25) - 2, NS = verso ? 6 : 4, SRH = 6.4;
    var conta = function () { return Math.floor((avail - (1.5 + 5 + 9 + NS * SRH) - 5 - h1 - h2) / RH); }, n = conta();
    if (n < 5) { NS = 3; RH = SRH = 5.6; n = conta(); }
    if (n < 4) { RH = SRH = 4.8; n = conta(); }
    n = Math.max(2, verso ? n : Math.min(n, 14));
    ensure(p, 5 + h1 + h2 + RH * 3, r, ctx.logo, ctx.titulo);
    p.cell('SOLDA DE JUNTAS  –  uma linha por junta · X na área e na situação (P ponteada · R raiz · S soldada) · SOLDADOR = nº do ITEM na equipe', M, p.y, CW, 5, { bold: true, size: 6, align: 'left', fill: LGRAY }); p.y += 5;
    var x = M, y = p.y;
    p.cell('Nº', x, y, ws[0], h1 + h2, { bold: true, fill: GRAY, size: 6.5 }); x += ws[0];
    p.cell('ÁREA (marque X)', x, y, 44, h1, { bold: true, fill: GRAY, size: 6 });
    AREAS.forEach(function (a, i) { p.cell(a, x + i * 11, y + h1, 11, h2, { bold: true, fill: GRAY, size: 6.5 }); }); x += 44;
    p.cell('FOLHA (FL)', x, y, ws[5], h1 + h2, { bold: true, fill: GRAY, size: 6, wrap: true }); x += ws[5];
    p.cell('JUNTA', x, y, ws[6], h1 + h2, { bold: true, fill: GRAY, size: 6.5 }); x += ws[6];
    p.cell('SITUAÇÃO (X)', x, y, 30, h1, { bold: true, fill: GRAY, size: 6 });
    ['P', 'R', 'S'].forEach(function (a, i) { p.cell(a, x + i * 10, y + h1, 10, h2, { bold: true, fill: GRAY, size: 7 }); }); x += 30;
    p.cell('SOLDADOR (item da equipe)', x, y, ws[10], h1 + h2, { bold: true, fill: GRAY, size: 5.5, wrap: true }); x += ws[10];
    p.cell('OBSERVAÇÃO', x, y, ws[11], h1 + h2, { bold: true, fill: GRAY, size: 6.5 });
    p.y += h1 + h2;
    for (var i = 0; i < n; i++) {
      ensure(p, RH, r, ctx.logo, ctx.titulo);
      p.cols([{ t: String(i + 1), size: 6, color: [110, 110, 110] }, '', '', '', '', '', '', '', '', '', '', ''], ws, p.y, RH, { size: 7 }); p.y += RH;
    }
    // suportes (TAG do caderno de suportes: SE-área-número)
    p.y += 1.5;
    var SA = ['0000', '1011', '1015', '1026', '1061'], sw = [8, 50, 30, 20, 20, 20, 46];
    p.cell('SOLDA DE SUPORTES  –  uma linha por suporte · X na área · Nº do suporte como no caderno (SE-área-Nº) · X na situação (P ponteado · S soldado)', M, p.y, CW, 5, { bold: true, size: 6, align: 'left', fill: LGRAY }); p.y += 5;
    var sx = M, sy = p.y;
    p.cell('Nº', sx, sy, sw[0], 9, { bold: true, fill: GRAY, size: 6.5 }); sx += sw[0];
    p.cell('ÁREA (marque X)', sx, sy, sw[1], 4.5, { bold: true, fill: GRAY, size: 6 });
    SA.forEach(function (a, i) { p.cell(a, sx + i * 10, sy + 4.5, 10, 4.5, { bold: true, fill: GRAY, size: 6.3 }); }); sx += sw[1];
    p.cell('Nº DO SUPORTE (SE-____-Nº)', sx, sy, sw[2], 9, { bold: true, fill: GRAY, size: 5.8, wrap: true }); sx += sw[2];
    p.cell('SITUAÇÃO (X)', sx, sy, 40, 4.5, { bold: true, fill: GRAY, size: 6 });
    ['P', 'S'].forEach(function (a, i) { p.cell(a, sx + i * 20, sy + 4.5, 20, 4.5, { bold: true, fill: GRAY, size: 7 }); }); sx += 40;
    p.cell('SOLDADOR (item da equipe)', sx, sy, sw[5], 9, { bold: true, fill: GRAY, size: 5.5, wrap: true }); sx += sw[5];
    p.cell('OBSERVAÇÃO', sx, sy, sw[6], 9, { bold: true, fill: GRAY, size: 6.5 });
    p.y += 9;
    var cw = [8, 10, 10, 10, 10, 10, 30, 20, 20, 20, 46];
    for (var k = 0; k < NS; k++) { ensure(p, SRH, r, ctx.logo, ctx.titulo); p.cols([{ t: String(k + 1), size: 6, color: [110, 110, 110] }, '', '', '', '', '', '', '', '', '', ''], cw, p.y, SRH, { size: 7 }); p.y += SRH; }
  }
  function muroAtivTable(p, r, ctx) {
    var widths = [12, 62, 18, 22, 20, 20, 20, 20], at = r.atividades || [], rh = 5;
    ensure(p, 7 + rh * 3, r, ctx.logo, ctx.titulo);
    p.cols([{ t: 'Nº ATIVIDADE', size: 5.5, wrap: true }, 'DESCRIÇÃO DAS ATIVIDADES', 'Nº DA FIADA', 'QUANTIDADE MONTADA', 'DATA INICIO', 'HORÁRIO INICIO', 'DATA TÉRMINO', 'HORÁRIO TÉRMINO'], widths, p.y, 7, { bold: true, fill: GRAY, size: 5.8, wrap: true }); p.y += 7;
    var rows = [], item = 0;
    MURO.forEach(function (nome, ti) {
      var ls = at.filter(function (a) { return a.tipo === ti + 1; });
      if (!ls.length) rows.push({ desc: nome });
      ls.forEach(function (a) { rows.push(Object.assign({}, a, { desc: nome })); });
    });
    at.filter(function (a) { return !a.tipo; }).forEach(function (a) { rows.push(a); });
    while (rows.length < 10) rows.push({});
    rows.forEach(function (a) {
      item++;
      var desc = (a.desc || '') + (!a.tipo && a.area ? '  | Área: ' + a.area : '') + ((a.fotos || []).length ? ' (' + a.fotos.length + ' foto' + (a.fotos.length > 1 ? 's' : '') + ')' : '');
      var h = Math.max(rh, p.lines(desc, widths[1], 6.3) * 2.9 + 1.6);
      ensure(p, h, r, ctx.logo, ctx.titulo);
      p.cols([item, { t: desc, align: 'left', wrap: true, size: 6.3 }, a.fiada || '', a.qtd || '', brs(a.dataIni), a.horaIni || ':', brs(a.dataFim), a.horaFim || ':'], widths, p.y, h, { size: 7, color: [10, 30, 120] });
      p.y += h;
    });
  }
  function paralTable(p, r, ctx, muro, minRows) {
    var px = (r.paralisacoes || []).filter(function (x) { return x.motivo; });
    var widths = muro ? [12, 102, 20, 20, 20, 20] : [12, 92, 50, 20, 20];
    ensure(p, 12, r, ctx.logo, ctx.titulo);
    p.cell(muro ? 'ATIVIDADE PARALIZADA' : 'PARALISAÇÕES / IMPACTOS DO DIA', M, p.y, CW, 4.5, { bold: true, fill: GRAY }); p.y += 4.5;
    p.cols(muro ? ['ITEM', 'MOTIVO', 'DATA INICIO', 'HORÁRIO INICIO', 'DATA TÉRMINO', { t: 'HORÁRIO TÉRMINO', size: 5.3 }] : ['ITEM', 'MOTIVO / IMPACTO', 'ATIVIDADE AFETADA', 'INÍCIO', 'TÉRMINO'], widths, p.y, 5, { bold: true, fill: GRAY, size: 6 }); p.y += 5;
    var n = Math.max(px.length, minRows);
    for (var i = 0; i < n; i++) {
      var x = px[i] || {};
      var h = Math.max(5, p.lines(x.motivo, widths[1], 7) * 3.1 + 1.8);
      ensure(p, h, r, ctx.logo, ctx.titulo);
      var row = muro ? [i + 1, { t: x.motivo || '', align: 'left', wrap: true }, brs(x.dataIni && x.motivo ? x.dataIni : ''), x.horaIni || ':', brs(x.dataFim && x.motivo ? x.dataFim : ''), x.horaFim || ':']
        : [i + 1, { t: x.motivo || '', align: 'left', wrap: true }, { t: x.ativ || '', wrap: true }, x.horaIni || ':', x.horaFim || ':'];
      p.cols(row, widths, p.y, h, { size: 7, color: [10, 30, 120] }); p.y += h;
    }
  }
  function signBlock(p, r, sig, ctx) {
    var h = 20, ws = [CW * 0.42, CW * 0.29, CW * 0.29];
    ensure(p, h + 5, r, ctx.logo, ctx.titulo);
    p.cols(['ENCARREGADO', 'SUPERVISOR', 'PLANEJAMENTO'], ws, p.y, 4.5, { bold: true, fill: GRAY }); p.y += 4.5;
    p.cols(['', '', ''], ws, p.y, h);
    if (sig) { try { p.d.addImage(sig, 'PNG', M + 4, p.y + 1, ws[0] - 8, h - 6); } catch (e) { } }
    if (r.preenchidoPor) p.text('Preenchido por: ' + r.preenchidoPor + ' – encarregado de folga de campo', M, p.y + h - 7, ws[0], 7, { size: 5.6, wrap: true });
    else p.text(r.enc, M, p.y + h - 5, ws[0], 4, { size: 6.5 });
    p.y += h;
  }
  function photoPages(p, r, fotos, ctx) {
    if (!fotos || !fotos.length) return;
    var d = p.d, cols = 2, rows = 3, gw = (CW - 6) / cols, gh = 82;
    fotos.forEach(function (f, i) {
      if (i % (cols * rows) === 0) {
        d.addPage(); p.y = M;
        p.cell('REGISTRO FOTOGRÁFICO  ·  ' + (r.numero || '') + '  ·  ' + br(r.date) + '  ·  ' + r.enc, M, p.y, CW, 8, { bold: true, fill: GRAY, size: 8.5 });
        p.y += 11;
      }
      var k = i % (cols * rows), cx = M + (k % cols) * (gw + 6), cy = M + 11 + Math.floor(k / cols) * (gh + 4);
      p.box(cx, cy, gw, gh);
      try {
        var props = d.getImageProperties(f.data); var iw = gw - 4, ih = gh - 13, sc = Math.min(iw / props.width, ih / props.height);
        var w = props.width * sc, h = props.height * sc;
        d.addImage(f.data, 'JPEG', cx + (gw - w) / 2, cy + 2 + (ih - h) / 2, w, h);
      } catch (e) { p.text('(foto indisponível)', cx, cy, gw, gh - 10, {}); }
      p.text(f.caption, cx, cy + gh - 11, gw, 10, { size: 6.8, wrap: true });
    });
  }

  function simpleHeader(p, titulo, dataTxt, logo) {
    var d = p.d, y = M;
    p.box(M, y, 36, 15); if (logo) { try { d.addImage(logo, 'JPEG', M + 2, y + 3.5, 32, 8.2); } catch (e) { } }
    p.box(M + 36, y, 112, 15);
    p.text(titulo, M + 36, y + 1.5, 112, 6, { bold: true, size: 10 });
    p.text(OBRA, M + 36, y + 7.5, 112, 6, { bold: true, size: 9 });
    p.box(M + 148, y, CW - 148, 15);
    p.text(dataTxt, M + 148, y, CW - 148, 15, { bold: true, size: 9.5, wrap: true });
    return y + 15;
  }
  function pageFooter(doc, start, txt) {
    var end = doc.getNumberOfPages();
    for (var i = start; i <= end; i++) { doc.setPage(i); doc.setFont('helvetica', 'normal'); doc.setFontSize(6.5); doc.setTextColor(90); doc.text(txt + '   ·   Página ' + (i - start + 1) + ' de ' + (end - start + 1), W / 2, H - 4, { align: 'center' }); }
    doc.setPage(end);
  }
  function newDocPage(doc) { if (doc.__used) doc.addPage(); doc.__used = true; return doc.getNumberOfPages(); }


  /* ---------- Montagem de armação (modelo Parex) ---------- */
  function nfmt(v, dec) { var n = Number(String(v == null ? '' : v).replace(',', '.')); if (v === '' || v == null || isNaN(n)) return ''; return n.toFixed(dec).replace('.', ','); }
  function armPages(p, r, logo) {
    var d = p.d, ls = r.armacao || [];
    var ws = [36, 22, 17, 17, 24, 22, 56], RH = 6.4;
    var top = function (cont) {
      p.y = simpleHeader(p, 'MONTAGEM DE ARMAÇÃO' + (cont ? ' (continuação)' : ''), 'DATA:  ' + br(r.date), logo);
      p.cols([{ t: 'SUPERVISOR', bold: true, align: 'left' }, { t: r.supervisor || '', align: 'left' }, { t: 'Nº RDA', bold: true }, r.numero || ''], [36, 92, 22, 44], p.y, 6, { size: 7.5 }); p.y += 6;
      p.cols([{ t: 'ENCARREGADO', bold: true, align: 'left' }, { t: r.enc || '', align: 'left' }], [36, 158], p.y, 6, { size: 7.5 }); p.y += 6;
      p.y += 2;
      p.cols(['ÁREA/LOCAL DA MONTAGEM', 'POSIÇÃO', 'QUANT/PÇ', 'BITOLA Ømm', 'COMPRIMENTO EM METROS (m)', 'PESO (kg)', 'Nº DO PROJETO E REVISÃO'], ws, p.y, 9, { bold: true, fill: GRAY, size: 6.3, wrap: true }); p.y += 9;
    };
    top(false);
    var linha = function (x) {
      var cells = x ? [x.area || '', x.posicao || '', x.qtd || '', x.bitola ? nfmt(x.bitola, 1) : '', x.comp ? nfmt(Number(String(x.comp).replace(',', '.')) / 100, 2) : '', nfmt(x.peso, 2), x.projeto || ''] : ['', '', '', '', '', '', ''];
      var h = x ? Math.max(RH, Math.max(p.lines(cells[0], ws[0], 6.5), p.lines(cells[6], ws[6], 6.5)) * 3 + 1.5) : RH;
      if (p.y + h > BOT - RH) { d.addPage(); top(true); }
      p.cols(cells.map(function (c, i) { return { t: c, wrap: i === 0 || i === 6 }; }), ws, p.y, h, { size: 6.8 }); p.y += h;
    };
    ls.forEach(linha);
    var tot = ls.reduce(function (t, x) { return t + (Number(String(x.peso || '').replace(',', '.')) || 0); }, 0);
    while (p.y + RH * 2 <= BOT - RH && ls.length < 999) { linha(null); if (p.y + RH * 2 > BOT - RH) break; }
    p.cols([{ t: 'TOTAL', bold: true, align: 'right' }, { t: nfmt(tot, 2), bold: true }, ''], [ws[0] + ws[1] + ws[2] + ws[3] + ws[4], ws[5], ws[6]], p.y, RH, { size: 7.5, fill: LGRAY }); p.y += RH;
  }
  /* ---------- Solda de juntas (tubulação) ---------- */
  function junPages(p, r, logo) {
    var d = p.d, ls = (r.juntas || []).filter(function (x) { return x.junta; });
    var ws = [14, 50, 13, 44, 12, 15, 18, 28], RH = 6.4;
    var top = function (cont) {
      p.y = simpleHeader(p, 'SOLDA DE JUNTAS E SUPORTES – TUBULAÇÃO' + (cont ? ' (continuação)' : ''), 'DATA:  ' + br(r.date), logo);
      p.cols([{ t: 'SUPERVISOR', bold: true, align: 'left' }, { t: r.supervisor || '', align: 'left' }, { t: 'Nº RDA', bold: true }, r.numero || ''], [36, 92, 22, 44], p.y, 6, { size: 7.5 }); p.y += 6;
      p.cols([{ t: 'ENCARREGADO', bold: true, align: 'left' }, { t: r.enc || '', align: 'left' }], [36, 158], p.y, 6, { size: 7.5 }); p.y += 6;
      p.y += 2;
      if (ls.length) { p.cols(['ÁREA', 'ISOMÉTRICO / REV', 'FOLHA', 'LINHA', 'Ø (pol)', 'JUNTA', 'SITUAÇÃO', 'SOLDADOR'], ws, p.y, 8, { bold: true, fill: GRAY, size: 6.3, wrap: true }); p.y += 8; }
    };
    top(false);
    var pol = 0, n = { SOLDADA: 0, RAIZ: 0, PONTEADA: 0 };
    ls.forEach(function (x) {
      if (p.y + RH > BOT - RH * 2) { d.addPage(); top(true); }
      var cells = [x.area || '', (x.doc || '') + ' ' + (x.rev || ''), x.fl || '', x.linha || '', String(x.diam || '').replace('.', ','), x.junta || '', x.sit || '', x.soldador || ''];
      var h = Math.max(RH, Math.max(p.lines(cells[3], ws[3], 6.3), p.lines(cells[7], ws[7], 6.3)) * 3 + 1.5);
      p.cols(cells.map(function (c, i) { return { t: c, wrap: i === 1 || i === 3 || i === 7, bold: i === 5 }; }), ws, p.y, h, { size: 6.5 }); p.y += h;
      n[x.sit] = (n[x.sit] || 0) + 1; if (x.sit === 'SOLDADA') pol += Number(x.diam) || 0;
    });
    if (ls.length) p.cols([{ t: 'TOTAL: ' + ls.length + ' junta(s)  ·  soldadas ' + n.SOLDADA + '  ·  raiz ' + n.RAIZ + '  ·  ponteadas ' + n.PONTEADA + '  ·  polegadas soldadas (Ø × juntas): ' + nfmt(pol, 1), bold: true, align: 'left' }], [CW], p.y, RH, { size: 7.2, fill: LGRAY }); p.y += RH;
    var su = (r.suportes || []).filter(function (x) { return x.tag; });
    if (su.length) {
      var sw2 = [16, 60, 22, 40, 56], ns = { SOLDADO: 0, PONTEADO: 0 };
      if (p.y + 18 > BOT) { d.addPage(); top(true); }
      p.y += 4;
      p.cell('SOLDA DE SUPORTES (caderno de suportes)', M, p.y, CW, 6, { bold: true, fill: GRAY, size: 7.5 }); p.y += 6;
      p.cols(['ÁREA', 'CADERNO / REV', 'FOLHA', 'SUPORTE', 'SITUAÇÃO / SOLDADOR'], sw2, p.y, 6, { bold: true, fill: LGRAY, size: 6.5 }); p.y += 6;
      su.forEach(function (x) {
        if (p.y + RH > BOT - RH) { d.addPage(); top(true); }
        p.cols([x.area || '', (x.doc || '') + ' ' + (x.rev || ''), x.fl || '', { t: x.tag, bold: true }, (x.sit || '') + (x.soldador ? ' – ' + x.soldador : '')], sw2, p.y, RH, { size: 6.5 }); p.y += RH;
        ns[x.sit] = (ns[x.sit] || 0) + 1;
      });
      p.cols([{ t: 'TOTAL: ' + su.length + ' suporte(s)  ·  soldados ' + ns.SOLDADO + '  ·  ponteados ' + ns.PONTEADO, bold: true, align: 'left' }], [CW], p.y, RH, { size: 7.2, fill: LGRAY }); p.y += RH;
    }
  }
  /** Formulário de solda de juntas para preencher no papel – feito para ser lançado depois no app (área + folha + junta) */
  window.buildJuntasBrancoPdf = function (r, opts, doc) {
    opts = opts || {};
    var start = newDocPage(doc), p = new Pdf(doc), d = doc, ls = (r.linhas || []).slice();
    var AREAS = ['1011', '1015', '1026', '2050'];
    var ws = [8, 11, 11, 11, 11, 16, 20, 10, 10, 10, 18, 58], RH = 8.4, CINZA = [235, 238, 243], EX = [120, 120, 120];
    var sold = (r.soldadores || []).slice(0, 6); while (sold.length < 6) sold.push('');
    var item = 0;
    var top = function (cont) {
      p.y = simpleHeader(p, 'SOLDA DE JUNTAS – TUBULAÇÃO' + (cont ? ' (continuação)' : ''), 'DATA:  ____/____/______', opts.logo);
      p.cols([{ t: 'ENCARREGADO', bold: true, align: 'left' }, { t: r.enc || '', align: 'left', bold: true, size: 8 }, { t: 'SUPERVISOR', bold: true }, { t: r.supervisor || '', align: 'left' }], [26, 80, 24, 64], p.y, 6.5, { size: 7.5 }); p.y += 6.5;
      p.cols([{ t: 'TURNO', bold: true, align: 'left' }, { t: '(   ) DIURNO        (   ) NOTURNO', align: 'left' }, { t: 'Nº RDA', bold: true }, ''], [26, 80, 24, 64], p.y, 6.5, { size: 7.5 }); p.y += 6.5;
      if (cont) { p.y += 2; } else {
        // soldadores do dia: na tabela escreve só o número
        p.y += 2;
        p.cell('SOLDADORES DO DIA  –  na tabela, escreva só o NÚMERO do soldador', M, p.y, CW, 6, { bold: true, fill: GRAY, size: 7.5 }); p.y += 6;
        for (var k = 0; k < 3; k++) {
          p.cols([{ t: String(k + 1), bold: true, size: 10, fill: CINZA }, { t: sold[k], align: 'left', size: 8 }, { t: String(k + 4), bold: true, size: 10, fill: CINZA }, { t: sold[k + 3], align: 'left', size: 8 }], [10, 87, 10, 87], p.y, 7, { size: 8 }); p.y += 7;
        }
        p.y += 2;
        p.cell('COMO PREENCHER:  uma linha por junta  ·  marque X na ÁREA  ·  escreva o nº da FOLHA (FL) e da JUNTA como estão no isométrico  ·  marque X na SITUAÇÃO: P = ponteada, R = raiz, S = soldada  ·  em OBSERVAÇÃO: reparo, corte, etc.', M, p.y, CW, 9, { size: 6.8, align: 'left', wrap: true, fill: LGRAY }); p.y += 11;
      }
      // cabeçalho em 2 níveis
      var x = M, y = p.y, h1 = 5.5, h2 = 5.5;
      p.cell('Nº', x, y, ws[0], h1 + h2, { bold: true, fill: GRAY, size: 7 }); x += ws[0];
      p.cell('ÁREA (marque X)', x, y, 44, h1, { bold: true, fill: GRAY, size: 6.5 });
      AREAS.forEach(function (a, i) { p.cell(a, x + i * 11, y + h1, 11, h2, { bold: true, fill: GRAY, size: 7 }); }); x += 44;
      p.cell('FOLHA', x, y, ws[5], h1 + h2, { bold: true, fill: GRAY, size: 7 }); p.text('FL', x, y + h1 + 0.5, ws[5], h2, { size: 6, color: [90, 90, 90] }); x += ws[5];
      p.cell('JUNTA', x, y, ws[6], h1 + h2, { bold: true, fill: GRAY, size: 7 }); x += ws[6];
      p.cell('SITUAÇÃO (X)', x, y, 30, h1, { bold: true, fill: GRAY, size: 6.5 });
      ['P', 'R', 'S'].forEach(function (a, i) { p.cell(a, x + i * 10, y + h1, 10, h2, { bold: true, fill: GRAY, size: 7.5 }); }); x += 30;
      p.cell('SOLDADOR (nº)', x, y, ws[10], h1 + h2, { bold: true, fill: GRAY, size: 6, wrap: true }); x += ws[10];
      p.cell('OBSERVAÇÃO', x, y, ws[11], h1 + h2, { bold: true, fill: GRAY, size: 7 });
      p.y += h1 + h2;
      if (!cont) { // linha de exemplo
        p.cols([{ t: 'ex.', color: EX }, '', '', '', { t: 'X', color: EX, bold: true, size: 9 }, { t: '04', color: EX, size: 9 }, { t: '13', color: EX, size: 9 }, '', '', { t: 'X', color: EX, bold: true, size: 9 }, { t: '1', color: EX, size: 9 }, { t: 'exemplo – não lançar', color: EX, align: 'left', size: 6.5 }], ws, p.y, 6.5, { size: 7, fill: [248, 248, 248] }); p.y += 6.5;
      }
    };
    top(false);
    var linha = function (x) {
      if (p.y + RH > BOT - 12) { fecho(); d.addPage(); top(true); }
      item++;
      var c = [{ t: String(item), size: 6.5, color: [110, 110, 110] }];
      AREAS.forEach(function (a) { c.push(x && x.area === a ? { t: 'X', bold: true, size: 10 } : ''); });
      c.push(x ? { t: String(x.fl || '').replace(/^FL/, ''), bold: true, size: 10 } : '');
      c.push(x ? { t: x.junta || '', bold: true, size: 10 } : '');
      c.push('', '', '', '');
      c.push(x ? { t: x.linha || '', align: 'left', size: 5.6, color: [110, 110, 110] } : '');
      p.cols(c, ws, p.y, RH, { size: 8 }); p.y += RH;
    };
    var fecho = function () {
      var y = BOT - 10;
      p.cols([{ t: 'Preenchido por:', bold: true, align: 'left' }, '', { t: 'Lançado no app em:', bold: true, align: 'left' }, { t: '____/____/______  por: ______________', align: 'left' }], [26, 70, 30, 68], y, 7, { size: 7 });
    };
    ls.forEach(linha);
    var vazias = r.vazias == null ? 999 : r.vazias, n = 0;
    while (n < vazias && p.y + RH <= BOT - 12) { linha(null); n++; }
    fecho();
    pageFooter(doc, start, 'Solda de juntas – formulário de campo  ·  ' + (r.enc || '') + '  ·  impresso em ' + (r.impressoEm || ''));
    return doc;
  };
  window.temJuntas = function (r) { return !!(r && ((r.juntas || []).some(function (x) { return x.junta; }) || (r.suportes || []).some(function (x) { return x.tag; }))); };
  window.temArmacao = function (r) { return !!(r && r.armacao && r.armacao.length); };
  /** Relatório de armação separado (um por RDA) */
  window.buildArmacaoPdf = function (r, opts, doc) {
    opts = opts || {};
    var start = newDocPage(doc), p = new Pdf(doc);
    armPages(p, r, opts.logo);
    pageFooter(doc, start, 'Montagem de armação  ·  ' + (r.numero || '') + '  ·  ' + br(r.date));
    return doc;
  };

  /** Quadro de equipes (A4 deitado): uma página por grupo (disciplina, supervisor ou setor), equipes em 2 colunas.
   *  D = {titulo, grupos:[{titulo, sub, equipes:[{sup, enc, obs, pessoas:[{chapa,nome,funcao,lider}]}]}]} */
  window.buildQuadroEquipesPdf = function (D, opts, doc) {
    opts = opts || {};
    var LW = 297, LH = 210, LCW = LW - 2 * M, LBOT = LH - 10, GAP = 5, COLW = (LCW - GAP) / 2, TOP = M + 17, BAR = 7;
    var ws = [16, 70, COLW - 86], RH = 4.9, FS = 7.6, HCAB = RH * 2 + 0.6 + 4.4, HTOT = RH;
    var p = new Pdf(doc), d = doc, start = newDocPage(doc), first = true;
    var BLUE = [207, 222, 243], NAVYL = [11, 42, 91];
    // quadros (equipes) em ordem; equipe grande é quebrada em partes que cabem numa folha
    var cap = Math.floor((LBOT - TOP - BAR - HCAB - HTOT) / RH), itens = [];
    (D.grupos || []).forEach(function (g, gi) {
      g.equipes.forEach(function (eq) {
        var ps = eq.pessoas, k = 0;
        do { var parte = ps.slice(k, k + cap); itens.push({ g: g, gi: gi, eq: eq, ps: parte, cont: k > 0, fim: k + cap >= ps.length, h: HCAB + Math.max(1, parte.length) * RH + HTOT }); k += cap; } while (k < ps.length);
      });
    });
    var topo = function () {
      if (!first) d.addPage(); first = false; d.setLandscape();
      var yy = M;
      p.box(M, yy, 36, 15); if (opts.logo) { try { d.addImage(opts.logo, 'JPEG', M + 2, yy + 3.5, 32, 8.2); } catch (e) { } }
      p.box(M + 36, yy, 190, 15);
      p.text(D.titulo || 'QUADRO DE EQUIPES POR ENCARREGADO', M + 36, yy + 1.5, 190, 6, { bold: true, size: 11 });
      p.text(OBRA, M + 36, yy + 7.5, 190, 6, { bold: true, size: 8.5 });
      p.box(M + 226, yy, LCW - 226, 15);
      p.text('Emitido em ' + (opts.emitido || '') + (opts.por ? '  ·  ' + opts.por : ''), M + 226, yy, LCW - 226, 15, { bold: true, size: 8, wrap: true });
      return TOP;
    };
    var quadro = function (it, x, y0) {
      var eq = it.eq, y = y0;
      p.cell((eq.rotSup || 'SUPERVISOR') + ':', x, y, 24, RH, { bold: true, align: 'left', size: 6.8, fill: LGRAY }); p.cell(eq.sup || '–', x + 24, y, COLW - 24, RH, { align: 'left', size: 7.2, fill: LGRAY }); y += RH;
      p.cell((eq.rotulo || 'ENCARREGADO') + ':', x, y, 24, RH + 0.6, { bold: true, align: 'left', size: 6.8, fill: BLUE }); p.cell((eq.enc || '') + (eq.obs ? '   ·   ' + eq.obs : '') + (it.cont ? '  (continuação)' : ''), x + 24, y, COLW - 24, RH + 0.6, { bold: true, align: 'left', size: 8, fill: BLUE }); y += RH + 0.6;
      var xx = x; ['MATRÍCULA', 'NOME', 'FUNÇÃO'].forEach(function (t, i) { p.cell(t, xx, y, ws[i], 4.4, { bold: true, fill: GRAY, size: 6.5 }); xx += ws[i]; }); y += 4.4;
      it.ps.forEach(function (q) {
        var fill = q.lider ? [255, 248, 214] : null;
        p.cell(q.chapa, x, y, ws[0], RH, { size: FS, fill: fill }); p.cell(q.nome, x + ws[0], y, ws[1], RH, { size: FS, align: 'left', fill: fill, bold: !!q.lider }); p.cell(q.funcao, x + ws[0] + ws[1], y, ws[2], RH, { size: 6.6, align: 'left', fill: fill });
        y += RH;
      });
      if (!it.ps.length) { p.cell('Ninguém na equipe', x, y, COLW, RH, { size: 7, color: [120, 120, 120] }); y += RH; }
      if (it.fim) p.cell('TOTAL: ' + eq.pessoas.length + (eq.mod != null ? '   ·   MOD ' + eq.mod + '  ·  MOI ' + eq.moi : ''), x, y, COLW, HTOT, { bold: true, align: 'right', fill: LGRAY, size: 7.4 });
      else p.cell('continua na próxima folha →', x, y, COLW, HTOT, { align: 'right', fill: LGRAY, size: 7, color: [90, 90, 90] });
    };
    var y = 0, fresca = true, acima = [null, null], vistos = {}, i = 0;
    while (i < itens.length) {
      var a = itens[i], b = itens[i + 1];
      if (!opts.juntar && !fresca && a.gi !== (acima[0] || acima[1] || {}).gi) { y = topo(); fresca = true; acima = [null, null]; }
      if (fresca && y === 0) y = topo();
      if (b && !opts.juntar && b.gi !== a.gi) b = null;
      var linha = [a, b].filter(Boolean);
      var calc = function () { var nb = linha.map(function (it, k) { return fresca || !acima[k] || acima[k].gi !== it.gi; }); return { nb: nb, band: nb.some(Boolean) ? BAR + 1 : 0, h: Math.max.apply(null, linha.map(function (it) { return it.h; })) }; };
      var c = calc();
      if (!fresca && y + c.band + c.h > LBOT) { y = topo(); fresca = true; acima = [null, null]; c = calc(); }
      if (c.band) {
        var tit = function (it) { return it.g.titulo + (vistos[it.gi] ? '  (continuação)' : ''); };
        if (linha.length === 2 && c.nb[0] && c.nb[1] && a.gi === b.gi) p.cell(tit(a) + (a.g.sub ? '   ·   ' + a.g.sub : ''), M, y, LCW, BAR, { bold: true, fill: NAVYL, color: [255, 255, 255], size: 9.5 });
        else linha.forEach(function (it, k) { if (c.nb[k]) p.cell(tit(it) + (it.g.sub ? '  ·  ' + String(it.g.sub).split('   ·   ').filter(function (x) { return !/^(Supervisor|Disciplinas)/.test(x); }).join(' · ') : ''), M + k * (COLW + GAP), y, COLW, BAR, { bold: true, fill: NAVYL, color: [255, 255, 255], size: 8.5 }); });
      }
      linha.forEach(function (it, k) { quadro(it, M + k * (COLW + GAP), y + c.band); acima[k] = it; vistos[it.gi] = 1; });
      if (linha.length === 1) acima[1] = null;
      y += c.band + c.h + 4; fresca = false; i += linha.length;
    }
    var end = d.getNumberOfPages();
    for (var k = start; k <= end; k++) { d.setPage(k); d.setFont('helvetica', 'normal'); d.setFontSize(6.5); d.setTextColor(90); d.text((D.titulo || 'Quadro de equipes') + '   ·   Página ' + (k - start + 1) + ' de ' + (end - start + 1), LW / 2, LH - 4, { align: 'center' }); }
    d.setPage(end);
    return doc;
  };
  /** Solda de juntas e suportes separada (formulário de um dia) */
  window.buildJuntasPdf = function (r, opts, doc) {
    opts = opts || {};
    var start = newDocPage(doc), p = new Pdf(doc);
    junPages(p, r, opts.logo);
    pageFooter(doc, start, 'Solda de juntas e suportes  ·  ' + (r.numero || '') + '  ·  ' + br(r.date));
    return doc;
  };
  /** Permissão para horas extras – mesma estrutura do formulário em papel da obra, um pedido por página */
  window.buildPermissaoPdf = function (h, opts, doc) {
    opts = opts || {};
    var start = newDocPage(doc), p = new Pdf(doc), d = doc, BLUE = [20, 40, 160];
    p.ctx = { titulo: 'PERMISSÃO PARA HORAS EXTRAS' };
    var lbl = function (t, x, y, w) { p.text(t, x, y, w, 3, { size: 5.8, align: 'left', top: true }); };
    // cabeçalho: logo | título + obra | DATA (emissão)
    var y = M;
    p.box(M, y, 36, 15); if (opts.logo) { try { d.addImage(opts.logo, 'JPEG', M + 2, y + 3.5, 32, 8.2); } catch (e) { } }
    p.box(M + 36, y, 112, 15);
    p.text('PERMISSÃO PARA HORAS EXTRAS', M + 36, y + 1.5, 112, 6, { bold: true, size: 10 });
    p.text(OBRA, M + 36, y + 7.5, 112, 6, { bold: true, size: 9 });
    p.box(M + 148, y, CW - 148, 15); lbl('DATA:', M + 148, y, 20);
    p.text(h.branco ? '____/____/______' : br(String(h.pedidoEm || '').slice(0, 10)), M + 148, y + 3, CW - 148, 12, { size: h.branco ? 10 : 12, color: h.branco ? [0, 0, 0] : BLUE });
    y += 15;
    // linha de identificação
    var wi = [30, 52, 24, 38, CW - 144], li = ['Data da atividade:', 'Encarregado:', 'Turno:', 'Área:', 'Responsável:'];
    var vi = [{ t: h.branco ? '____/____/______' : br(h.date), size: h.branco ? 8 : 10 }, { t: h.enc || '', size: 7 }, { t: h.branco ? '' : h.turno || 'DIURNO', size: 8 }, { t: h.area || '', size: 6.8, wrap: true }, { t: h.supervisor || '', size: 6.8 }];
    var x = M, ih = 10;
    wi.forEach(function (w, k) { p.box(x, y, w, ih); lbl(li[k], x, y, w); p.text(vi[k].t, x, y + 3, w, ih - 3, { size: vi[k].size, wrap: vi[k].wrap, color: k === 0 || k === 2 || k === 3 ? BLUE : [0, 0, 0] }); x += w; });
    y += ih;
    // tabela de pessoas
    var widths = [10, 12, 54, 32, 36, CW - 144], hh = 6, RH = 6.2;
    var thead = function () {
      p.cols(['ITEM', 'CHAPA', 'NOME', 'Marque (X) p/ Hora Extra', 'FUNÇÃO', 'ASSINATURA'], widths, p.y, hh, { bold: true, fill: GRAY, size: 6.3 }); p.y += hh;
    };
    p.y = y; thead();
    var box = function (cx, cy, on) {
      d.setLineWidth(0.25); d.setDrawColor(0); d.rect(cx, cy, 3, 3);
      if (on) { d.setDrawColor(20, 40, 160); d.setLineWidth(0.5); d.line(cx + 0.4, cy + 0.4, cx + 2.6, cy + 2.6); d.line(cx + 2.6, cy + 0.4, cx + 0.4, cy + 2.6); d.setLineWidth(0.25); d.setDrawColor(0); }
    };
    var sel = {}; (h.pessoas || []).forEach(function (q) { sel[q.chapa] = 1; });
    var lista = (h.equipe && h.equipe.length ? h.equipe : h.pessoas || []).slice();
    var naLista = {}; lista.forEach(function (q) { naLista[q.chapa] = 1; });
    (h.pessoas || []).forEach(function (q) { if (!naLista[q.chapa]) { naLista[q.chapa] = 1; lista.push(Object.assign({}, q, { funcao: (q.funcao || '') + ' (adicionado)' })); } });
    var n = Math.max(lista.length, 25);
    if (n > 27) RH = Math.max(3.6, 168 / n);
    for (var i = 0; i < n; i++) {
      var t = lista[i] || {}, on = !!(t.chapa && sel[t.chapa]);
      if (p.y + RH > BOT) { ensure(p, RH + 10, { numero: 'Permissão', date: h.date }); thead(); }
      p.cols([i + 1, t.chapa || '-', { t: t.nome || '', size: 6.5 }, '', { t: t.funcao || '', size: 6 }, ''], widths, p.y, RH, { size: 6.8 });
      var mx = M + widths[0] + widths[1] + widths[2], cy = p.y + (RH - 3) / 2;
      box(mx + 3, cy, on); p.text('SIM', mx + 6.5, p.y, 8, RH, { size: 6, align: 'left' });
      box(mx + 17, cy, t.chapa && !on && !h.branco); p.text('NÃO', mx + 20.5, p.y, 9, RH, { size: 6, align: 'left' });
      p.y += RH;
    }
    // descrição dos serviços (linhas pautadas)
    var tipo = h.tipo === 'ESCALA' ? 'Escala (dia não útil)' : 'Extensão de horário';
    d.setFont('helvetica', 'normal'); d.setFontSize(8.5);
    var txt = h.branco ? [] : [tipo + '  ·  Horário: ' + hmx(h.ini) + ' às ' + hmx(h.fim)].concat(d.splitTextToSize(String(h.motivo || ''), CW - 6));
    var LH = 6, nl = Math.max(6, txt.length);
    ensure(p, 6 + nl * LH + 32, { numero: 'Permissão', date: h.date });
    p.cell('Descrição dos serviços a serem executados:', M, p.y, CW, 5.5, { bold: true, size: 8.5 }); p.y += 5.5;
    p.box(M, p.y, CW, nl * LH);
    for (var k = 0; k < nl; k++) {
      if (k) { d.setLineWidth(0.15); d.line(M, p.y + k * LH, M + CW, p.y + k * LH); d.setLineWidth(0.25); }
      if (txt[k]) p.text(txt[k], M, p.y + k * LH, CW, LH, { align: 'left', size: 8.5, color: BLUE });
    }
    p.y += nl * LH;
    // autorização
    p.cell('Autorização', M, p.y, CW, 5, { bold: true, size: 8.5 }); p.y += 5;
    var wa = [62, 66, CW - 128], la = ['Encarregado', 'Supervisor', 'Gerente Projeto'], ah = 24;
    x = M; wa.forEach(function (w, k) { p.box(x, p.y, w, ah); lbl(la[k], x, p.y, w); x += w; });
    if (opts.assinatura) { try { d.addImage(opts.assinatura, 'PNG', M + 6, p.y + 4, wa[0] - 12, 13); } catch (e) { } }
    p.text(h.enc || '', M, p.y + ah - 5, wa[0], 4, { size: 6 });
    p.y += ah;
    var st = h.status || 'PENDENTE';
    if (h.branco) { pageFooter(doc, start, 'Permissão em branco para preenchimento manual – equipe impressa em ' + (h.impressoEm || '')); return doc; }
    pageFooter(doc, start, 'Pedido ' + (h.id || '') + '  ·  ' + (h.enc || '') + '  ·  ' + st + (h.decididoEm ? ' em ' + br(String(h.decididoEm).slice(0, 10)) : '') + (h.noPrazo === false ? '  ·  FORA DO PRAZO' : '') + (h.obsAdmin ? '  ·  Obs.: ' + h.obsAdmin : ''));
    return doc;
  };

  /** Escala de hora extra consolidada do dia (todos os encarregados) */
  window.buildEscalaPdf = function (date, pedidos, opts, doc) {
    opts = opts || {};
    var start = newDocPage(doc), p = new Pdf(doc);
    p.ctx = { titulo: 'ESCALA HORA EXTRA' };
    var horarios = {}; pedidos.forEach(function (h) { horarios[hmx(h.ini) + ' às ' + hmx(h.fim)] = 1; });
    var hk = Object.keys(horarios);
    p.y = simpleHeader(p, 'LISTA NOMINAL DE HORA EXTRA', 'Data da atividade:\n' + br(date), opts.logo);
    p.cols([{ t: 'Horário:', bold: true }, hk.length === 1 ? hk[0] : 'conforme lista abaixo', { t: 'Pessoas:', bold: true }, String(pedidos.reduce(function (a, h) { return a + (h.pessoas || []).length; }, 0))], [30, 90, 30, CW - 150], p.y, 6, { size: 8 }); p.y += 8;
    var widths = [8, 12, 46, 26, 10, 18, 18, 18, 8, 8, CW - 172], hh = 4, RH = 7;
    var hdr = function () {
      var x = M;
      ['ITEM', 'CHAPA', 'NOME', 'FUNÇÃO', 'TIPO MO', 'LÍDER', 'DISCIPLINA', 'HORÁRIO'].forEach(function (t, k) { p.cell(t, x, p.y, widths[k], hh * 2, { bold: true, fill: GRAY, size: 6, wrap: true }); x += widths[k]; });
      p.cell('Marque (X)', x, p.y, widths[8] + widths[9], hh, { bold: true, fill: GRAY, size: 5.5 });
      p.cell('SIM', x, p.y + hh, widths[8], hh, { bold: true, fill: GRAY, size: 6 }); p.cell('NÃO', x + widths[8], p.y + hh, widths[9], hh, { bold: true, fill: GRAY, size: 6 });
      p.cell('ASSINATURA', x + widths[8] + widths[9], p.y, widths[10], hh * 2, { bold: true, fill: GRAY, size: 6 });
      p.y += hh * 2;
    };
    hdr();
    var i = 0, row = function (c) { if (p.y + RH > BOT) { ensure(p, RH + 20, { numero: 'Escala', date: date }); hdr(); } p.cols(c, widths, p.y, RH, { size: 6.5 }); p.y += RH; };
    pedidos.forEach(function (h) {
      (h.pessoas || []).forEach(function (x) {
        i++;
        row([i, x.chapa, { t: x.nome, align: 'left', size: 6.2 }, { t: x.funcao || '', size: 5.6 }, x.mo || '', { t: h.curto || h.enc, size: 5.8 }, { t: h.disciplina || '', size: 5.6 }, { t: hmx(x.ini || h.ini) + ' às ' + hmx(x.fim || h.fim), size: 6 }, '', '', '']);
      });
    });
    while (i < 25) { i++; row([i, '-', '', '', '', '', '', '', '', '', '']); }
    p.y += 4;
    if (p.y + 22 > BOT) ensure(p, 30, { numero: 'Escala', date: date });
    var t3 = CW / 3;
    p.cols(['RESPONSÁVEL PELA ESCALA', 'SUPERVISOR', 'PLANEJAMENTO'], [t3, t3, t3], p.y, 5, { bold: true, fill: GRAY }); p.y += 5;
    p.cols(['', '', ''], [t3, t3, t3], p.y, 16); p.y += 16;
    pageFooter(doc, start, 'Escala de hora extra  ·  ' + br(date) + '  ·  somente pedidos aprovados');
    return doc;
  };

  /** r: RDA; opts: {logo, assinatura, fotos:[{data,caption}]}; doc = newPdfDoc() (pode receber vários RDAs) */
  window.buildRdaPdf = function (r, opts, doc) {
    opts = opts || {};
    if (doc.__used) doc.addPage();
    doc.__used = true;
    var startPage = doc.getNumberOfPages();
    var p = new Pdf(doc);
    var muro = r.modelo === 'MURO';
    var titulo = muro ? 'APROPRIAÇÃO DAS ATIVIDADES DO MURO DE TERRA ARMADA' : 'RDA - RELATÓRIO DIÁRIO DE ATIVIDADES';
    var ctx = { logo: opts.logo, titulo: titulo }; p.ctx = ctx;
    p.y = header(p, r, opts.logo, titulo);
    p.y = climaBlock(p, r, p.y);
    var rh = 4.8;
    // calcula quantas linhas em branco cabem na equipe mantendo a folha 1 completa
    var nAt = (r.atividades || []).length, nEq = (r.equipamentos || []).filter(function (e) { return e.d; }).length, nPa = (r.paralisacoes || []).filter(function (x) { return x.motivo; }).length;
    var other = muro ? (9 + Math.max(nEq, 5) * rh + 7 + Math.max(10, nAt + 8) * 5 + 9.5 + Math.max(nPa, 6) * 5 + 25)
      : (9 + Math.max(nEq, 4) * rh + 6 + Math.max(nAt, 4) * 11 + 9.5 + Math.max(nPa, 2) * 5 + 25);
    if (r.branco) other = muro ? (9 + 6 * rh + 7 + 10 * 5 + 9.5 + 6 * 5 + 25) : (9 + 6 * rh + 6 + 6 * 11 + 9.5 + 4 * 5 + 25);
    var avail = BOT - p.y - 8 - other;
    var maxRows = muro ? 15 : 26;
    var minRows = Math.min(maxRows, Math.max((r.team || []).length, Math.floor(avail / rh)));
    var eqN = muro ? 5 : 4, paN = muro ? 6 : 2;
    if (r.branco) {
      // RDA em branco: tudo numa folha só. Vai enxugando as linhas em branco até a equipe caber.
      var nt = (r.team || []).length, top = BOT - p.y - 8 - 1.5, lv = muro ? [[6, 6, 0, 0, 3], [5, 4, 0, 0, 2], [4, 3, 0, 0, 2], [3, 2, 0, 0, 1]]
        : [[6, 4, 6, 11, 3], [5, 3, 5, 9, 2], [4, 2, 4, 8, 2], [3, 2, 3, 7, 1]], es;
      for (var li = 0; li < lv.length; li++) {
        var L = lv[li], oth = muro ? (9 + L[0] * 4.8 + 7 + 10 * 5 + 9.5 + L[1] * 5 + 25) : (9 + L[0] * 4.8 + 6 + (r.juntasRda ? 0 : L[2] * L[3]) + 9.5 + L[1] * 5 + 25);
        es = { L: L, a: top - oth };
        if (es.a / (nt + L[4]) >= 3.8) break;
      }
      eqN = es.L[0]; paN = es.L[1]; r._atN = es.L[2]; r._atH = es.L[3];
      rh = Math.min(4.8, es.a / (nt + es.L[4]));
      minRows = Math.max(nt + es.L[4], Math.floor(es.a / rh));
    }
    var widths = muro ? [12, 16, 64, 38, 32, 16, 16] : [10, 14, 64, 42, 16, 16, 32];
    teamTable(p, r, widths, minRows, rh, muro);
    rh = 4.8;
    equipTable(p, r, eqN, rh, ctx);
    ligTable(p, r, ctx);
    r._paN = paN;
    var verso = r.branco && r.juntasRda && !muro; // RDA em papel com solda: frente = RDA, verso = juntas e suportes
    if (muro) muroAtivTable(p, r, ctx); else if (r.juntasRda && !verso) junRdaTable(p, r, ctx); else if (!verso) ativTable(p, r, ctx);
    paralTable(p, r, ctx, muro, paN);
    signBlock(p, r, opts.assinatura, ctx);
    if (verso) {
      doc.addPage(); p.y = M;
      p.cell('VERSO  ·  SOLDA DE JUNTAS E SUPORTES  ·  ' + r.enc + '  ·  DATA: ____/____/______', M, p.y, CW, 8, { bold: true, fill: GRAY, size: 8.5 }); p.y += 9.5;
      junRdaTable(p, r, ctx, true);
    }
    if (r.armacao && r.armacao.length) { doc.addPage(); p.y = M; armPages(p, r, opts.logo); }
    if (window.temJuntas(r)) { doc.addPage(); p.y = M; junPages(p, r, opts.logo); }
    photoPages(p, r, opts.fotos, ctx);
    // rodapé apenas nas páginas deste RDA
    var end = doc.getNumberOfPages();
    for (var i = startPage; i <= end; i++) {
      doc.setPage(i); doc.setFont('helvetica', 'normal'); doc.setFontSize(6.5); doc.setTextColor(90);
      doc.text((r.branco ? 'RDA em branco para preenchimento manual – equipe impressa em ' + (r.impressoEm || '') : (r.numero || '') + '   ·   Enviado em ' + (r.enviadoEm || '')) + '   ·   Página ' + (i - startPage + 1) + ' de ' + (end - startPage + 1), W / 2, H - 4, { align: 'center' });
    }
    doc.setPage(end);
    return doc;
  };

  /* ---------- 🔌 Lista de cabos com a situação do lançamento (página deitada) ---------- */
  // situação de um cabo a partir dos lançamentos: lan (lançado), de / pa (ligado em cada ponta), ff (falta fornecimento)
  window.caboSit = function (o) {
    o = o || {};
    if (o.de && o.pa) return { k: 'lig', t: 'LIGADO', c: [200, 235, 200], cor: '#1e8e3e' };
    if (o.de || o.pa) return { k: 'lan', t: 'LANÇADO · ligado ' + (o.de ? 'DE' : 'PARA'), c: [255, 243, 160], cor: '#a16207' };
    if (o.lan) return { k: 'lan', t: 'LANÇADO', c: [255, 243, 160], cor: '#a16207' };
    if (o.ff) return { k: 'ff', t: 'FALTA FORNECIMENTO', c: [250, 210, 210], cor: '#d93025' };
    return { k: 'fl', t: 'FALTA LANÇAR', c: null, cor: '#0b2a5b' };
  };
  window.buildCabosPdf = function (D, opts, doc) {
    opts = opts || {};
    var LW = 297, LH = 210, LCW = LW - 2 * M, LBOT = LH - 9;
    var p = new Pdf(doc), d = doc, start = newDocPage(doc); d.setLandscape();
    var st = D.st || {}, cabos = (D.cabos || []).filter(function (c) { return opts.so !== 'lan' || window.caboSit(st[c.k]).k === 'lan'; });
    var ws = [10, 40, 13, 11, 10, 13, 15, 13, 34, 34, 30, 16, 13, 15, 14], RH = 6.2;
    var CAB = ['ITEM', 'IDENTIFICAÇÃO', 'TENSÃO', 'Nº CABOS', 'Nº COND', 'SEÇÃO mm²', 'ISOLAÇÃO', 'TOTAL (m)', 'DE', 'PARA', 'SITUAÇÃO', 'LANÇADO EM', 'METROS REAIS', 'LIGADO DE', 'LIGADO PARA'];
    var top = function (cont) {
      var y = M;
      p.box(M, y, 36, 15); if (opts.logo) { try { d.addImage(opts.logo, 'JPEG', M + 2, y + 3.5, 32, 8.2); } catch (e) { } }
      p.box(M + 36, y, 175, 15);
      p.text('LISTA DE CABOS – ' + (opts.so === 'lan' ? 'SÓ LANÇADOS' : 'CONTROLE DE LANÇAMENTO') + (cont ? ' (continuação)' : ''), M + 36, y + 1.5, 175, 6, { bold: true, size: 10 });
      p.text(OBRA + (D.doc ? '   ·   ' + D.doc : ''), M + 36, y + 7.5, 175, 6, { bold: true, size: 8 });
      p.box(M + 211, y, LCW - 211, 15);
      p.text('Emitido em ' + (opts.emitido || '') + (opts.por ? '  ·  ' + opts.por : ''), M + 211, y, LCW - 211, 15, { bold: true, size: 8, wrap: true });
      p.y = y + 17;
    };
    var cab = function () {
      var x = M; CAB.forEach(function (t, i) { p.cell(t, x, p.y, ws[i], 8, { bold: true, fill: GRAY, size: 5.8, wrap: true }); x += ws[i]; });
      p.y += 8;
    };
    top(false);
    // resumo por folha
    var fls = [], R = {}, tot = { n: 0, lan: 0, lig: 0, fl: 0, ff: 0, m: 0 };
    cabos.forEach(function (c) {
      if (!R[c.fl]) { R[c.fl] = { n: 0, lan: 0, lig: 0, fl: 0, ff: 0, m: 0 }; fls.push(c.fl); }
      var s = window.caboSit(st[c.k]).k, o = st[c.k] || {}, r = R[c.fl];
      [r, tot].forEach(function (a) { a.n++; a[s]++; if (o.lan && o.lan.m) a.m += Number(o.lan.m) || 0; });
    });
    var rw = [90, 22, 26, 26, 30, 30, 30];
    p.cols([{ t: 'RESUMO POR FOLHA', align: 'left' }, 'CABOS', 'LIGADOS', 'SÓ LANÇADOS', 'FALTA LANÇAR', 'FALTA FORNECIMENTO', 'METROS LANÇADOS'], rw, p.y, 6.5, { bold: true, fill: GRAY, size: 6.5 }); p.y += 6.5;
    var lin = function (nome, r, b) { p.cols([{ t: nome, align: 'left' }, String(r.n), String(r.lig), String(r.lan), String(r.fl), String(r.ff), r.m ? String(Math.round(r.m)) + ' m' : '–'], rw, p.y, 5.8, { size: 7, bold: b }); p.y += 5.8; };
    fls.forEach(function (f) { lin(f, R[f]); });
    lin('TOTAL', tot, true);
    p.y += 1.5;
    p.text('Cores: amarelo = lançado  ·  verde = ligado nas duas pontas  ·  vermelho = falta fornecimento  ·  sem cor = falta lançar', M, p.y, LCW, 4.5, { size: 6.5, align: 'left', color: [80, 80, 80] });
    p.y += 5.5;
    var flAt = null;
    var linha = function (c) {
      var o = st[c.k] || {}, s = window.caboSit(o);
      if (p.y + RH > LBOT) { d.addPage(); d.setLandscape(); top(true); cab(); }
      if (c.fl !== flAt) {
        if (p.y + RH * 3 > LBOT) { d.addPage(); d.setLandscape(); top(true); }
        flAt = c.fl; p.cell(c.fl, M, p.y, LCW, 6, { bold: true, fill: [11, 42, 91], color: [255, 255, 255], size: 8, align: 'left' }); p.y += 6; cab();
      }
      var dd = function (v) { return v && v.d ? br(v.d) : ''; };
      var cells = [c.item, { t: c.id, bold: true, align: 'left' }, c.tensao, c.ncab, c.ncond, c.secao, c.isol, c.total, { t: c.de, align: 'left', size: 5.4 }, { t: c.para, align: 'left', size: 5.4 },
        { t: s.t, bold: true, size: 5.4 }, dd(o.lan) || (o.de || o.pa ? '' : ''), o.lan && o.lan.m ? String(o.lan.m) : '', dd(o.de), dd(o.pa)];
      var x = M; cells.forEach(function (v, i) { var co = typeof v === 'object' ? v : { t: v }; p.cell(String(co.t == null ? '' : co.t).replace(/\n/g, ' '), x, p.y, ws[i], RH, { size: co.size || 6, bold: co.bold, align: co.align, fill: s.c }); x += ws[i]; });
      p.y += RH;
      var ob = [o.lan && o.lan.obs, o.ff && o.ff.obs].filter(Boolean).join(' · ');
      if (ob) { if (p.y + 4.5 > LBOT) { d.addPage(); d.setLandscape(); top(true); cab(); } p.cell('Obs.: ' + ob, M + ws[0], p.y, LCW - ws[0], 4.5, { size: 5.6, align: 'left', color: [70, 70, 70] }); p.y += 4.5; }
    };
    cabos.forEach(linha);
    var end = d.getNumberOfPages();
    for (var i = start; i <= end; i++) { d.setPage(i); d.setFont('helvetica', 'normal'); d.setFontSize(6.5); d.setTextColor(90); d.text('Lista de cabos – controle de lançamento  ·  ' + (opts.por || '') + '   ·   Página ' + (i - start + 1) + ' de ' + (end - start + 1), LW / 2, LH - 4, { align: 'center' }); }
    d.setPage(end);
    return doc;
  };
})();
