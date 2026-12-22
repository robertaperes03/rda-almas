/* RDA Almas — aplicativo do encarregado (funciona offline) */
(function () {
  'use strict';
  var CFG = window.RDA_CONFIG || {};
  var MURO_ATIVS = ['MONTAGEM DAS ESCAMAS', 'ALINHAMENTO DAS ESCAMAS', 'REATERRO E COMPACTAÇÃO - 1ª CAMADA', 'LANÇAMENTO DE BRITA - 1ª CAMADA',
    'APLICAÇÃO DAS FITAS METÁLICAS', 'REATERRO E COMPACTAÇÃO - 2ª CAMADA', 'LANÇAMENTO DE BRITA - 2ª CAMADA'];
  var CLIMA = [['BOM', '☀️'], ['NUBLADO', '☁️'], ['CHUVOSO', '🌧️']];
  var DIAS = ['DOM', 'SEG', 'TER', 'QUA', 'QUI', 'SEX', 'SÁB'];
  var DEFAULT_STATUS = [
    { s: 'PRESENTE', w: true, c: '#1e8e3e' }, { s: 'FALTA', w: false, c: '#d93025' }, { s: 'ATESTADO', w: false, c: '#e8710a' },
    { s: 'FÉRIAS', w: false, c: '#1a73e8' }, { s: 'FOLGA', w: false, c: '#5f6368' }, { s: 'FOLGA DE CAMPO', w: false, c: '#80868b' },
    { s: 'TREINAMENTO', w: true, c: '#9334e6' }, { s: 'SERVIÇO EXTERNO', w: true, c: '#129eaf' }, { s: 'EXAME PERIÓDICO', w: false, c: '#b06000' },
    { s: 'AFASTADO INSS', w: false, c: '#a50e0e' }, { s: 'DEMITIDO', w: false, c: '#202124' },
    { s: '12X36', w: false, c: '#00796b' }, { s: 'VERIFICAR', w: false, c: '#f9a825' }];

  var PREMARCA = ['FÉRIAS', 'ATESTADO', 'AFASTADO INSS', 'FOLGA DE CAMPO'];
  window.APP_V = 'v28';
  var S = { boot: null, me: null, key: '', draft: null, syncing: false, online: navigator.onLine, pending: 0, saveT: null };
  var $app = document.getElementById('app');

  /* ---------------- utilidades ---------------- */
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function norm(s) { return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase(); }
  function today() { var d = new Date(); return d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate()); }
  function p2(n) { return ('0' + n).slice(-2); }
  function addDays(s, n) { var d = new Date(s + 'T12:00:00'); d.setDate(d.getDate() + n); return d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate()); }
  function dow(s) { return new Date(s + 'T12:00:00').getDay(); }
  function br(s) { if (!s) return ''; var a = s.split('-'); return a[2] + '/' + a[1] + '/' + a[0]; }
  function monday(s) { var w = dow(s); return addDays(s, w === 0 ? -6 : 1 - w); }
  function daysBetween(a, b) { return Math.round((new Date(b + 'T12:00:00') - new Date(a + 'T12:00:00')) / 86400000); }
  function fmtN(n) { var x = Number(n); return isNaN(x) ? String(n) : String(Math.round(x * 100) / 100).replace('.', ','); }
  function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 8); }
  function toast(msg, ms) { var t = document.getElementById('toast'); t.textContent = msg; t.classList.remove('hidden'); clearTimeout(t._t); t._t = setTimeout(function () { t.classList.add('hidden'); }, ms || 2600); }
  function statusList() { return (S.boot && S.boot.status && S.boot.status.length) ? S.boot.status : DEFAULT_STATUS; }
  function stInfo(s) { return statusList().filter(function (x) { return x.s === s; })[0] || { s: s, w: false, c: '#5f6368' }; }
  function isHoliday(d) { return (S.boot && S.boot.feriados || []).some(function (f) { return f.d === d; }); }
  function horario(d) { var w = dow(d); var curto = (w === 5 || w === 6 || w === 0 || isHoliday(d)); return { ini: '06:30', fim: curto ? '15:30' : '16:30' }; }
  function rdaNumero(enc, d) {
    if (!enc) return '';
    var n = enc.refData && enc.refNum ? enc.refNum + daysBetween(enc.refData, d) : 0;
    return 'RDA-' + (enc.cod || 'RDA') + '-' + enc.curto + '-' + (n > 0 ? ('000' + n).slice(-4) : '????');
  }
  function sheet(html) { var s = document.getElementById('sheet'); document.getElementById('sheetbody').innerHTML = html; s.classList.remove('hidden'); s.querySelector('.sheet-bg').onclick = closeSheet; return document.getElementById('sheetbody'); }
  function closeSheet() { document.getElementById('sheet').classList.add('hidden'); }
  window.RDA_UTIL = { esc: esc, br: br, norm: norm, statusInfo: stInfo, MURO_ATIVS: MURO_ATIVS };

  /* ---------------- API ---------------- */
  function api(action, data, timeoutMs) {
    if (!CFG.API_URL) return Promise.reject(new Error('Aplicativo ainda sem servidor configurado'));
    var body = Object.assign({ action: action, key: S.key }, SUP_APP && S.sup ? { sup: S.sup.token } : {}, data || {});
    var ctl = ('AbortController' in window) ? new AbortController() : null;
    var t = setTimeout(function () { ctl && ctl.abort(); }, timeoutMs || 60000);
    return fetch(CFG.API_URL, { method: 'POST', body: JSON.stringify(body), headers: { 'Content-Type': 'text/plain;charset=utf-8' }, signal: ctl && ctl.signal, redirect: 'follow' })
      .then(function (r) { return r.json(); })
      .then(function (j) { clearTimeout(t); if (!j.ok) { var e = new Error(j.error || 'Erro'); e.auth = j.auth === false; throw e; } return j; })
      .catch(function (e) { clearTimeout(t); throw e; });
  }
  window.RDA_API = function (action, data, t) { return api(action, data, t); };

  /* ---------------- sincronização ---------------- */
  function setPill() {
    var p = document.getElementById('syncpill'), t = document.getElementById('synctext');
    p.className = 'pill ' + (S.syncing ? 'busy' : (S.online ? 'on' : 'off'));
    if (S.syncing) t.textContent = S.syncStep ? 'Enviando ' + S.syncStep + '…' : 'Enviando…';
    else if (S.pending) t.textContent = (S.online ? '' : 'Sem internet · ') + S.pending + ' para enviar';
    else t.textContent = S.online ? 'Tudo enviado' : 'Sem internet';
  }
  function countPending() { return DB.all('queue').then(function (q) { S.pending = q.length; setPill(); return q; }); }
  function enqueue(op) { op.id = op.id || uid(); op.ts = Date.now(); return DB.put('queue', op.ts + '_' + op.id, op).then(countPending); }

  function refreshBoot() {
    if (!navigator.onLine || !CFG.API_URL || !S.key) return Promise.resolve(false);
    var bv = S.boot && S.boot.v && S.boot.me === (S.me ? S.me.nome : '') ? S.boot.v : '';
    return api('bootstrap', { enc: S.me ? S.me.nome : '', refV: S.refs ? S.refs.v : '', bootV: bv, punchTodos: !!(S.me && (S.me.colab || S.me.sup)) }, 30000).then(function (b) {
      S.lastBoot = Date.now();
      if (b.same) { S.online = true; return true; } // nada mudou: não baixa de novo
      b.me = S.me ? S.me.nome : '';
      if (b.refs && !b.refs.same) { S.refs = b.refs; DB.put('kv', 'refs', b.refs); }
      delete b.refs;
      S.boot = b; S.online = true;
      return DB.put('kv', 'boot', b).then(function () { return migraRenomes(b.renomes); }).then(function () { return aplicaMovidos(b.movidos); }).then(function () { return aplicaExcluidos(b.excluidos); }).then(function () { return aplicaHeTodos(); }).then(function () { return applyLocalTeamOps(); }).then(function () { return true; });
    }).catch(function (e) { if (e.auth) { if (SUP_APP) { S.sup = null; DB.del('kv', SUPK); } else { S.key = ''; DB.del('kv', 'key'); } render(); } return false; });
  }
  // RDA que a administração excluiu: no celular o dia volta como rascunho, com o conteúdo
  function aplicaExcluidos(m) {
    if (!m || !S.me || !Object.keys(m).length) return Promise.resolve();
    var enc = S.me.nome, mudou = false;
    return Object.keys(m).reduce(function (pr, dia) {
      var info = m[dia], flag = 'del:' + enc + '|' + dia;
      return pr.then(function () { return DB.get('kv', flag); }).then(function (vis) {
        if (vis === info.em) return;
        return DB.get('drafts', enc + '|' + dia).then(function (d) {
          if (!d || (d.state !== 'enviado' && (d.updatedAt || 0) > info.em)) return;
          d.state = 'rascunho'; mudou = true;
          if (S.draft && S.draft.id === d.id) S.draft = d;
          return DB.put('drafts', d.id, d);
        }).then(function () { return DB.put('kv', flag, info.em); });
      });
    }, Promise.resolve()).then(function () { if (mudou) setTimeout(function () { if (location.hash !== '#admin' && !S.view) render(); }, 0); });
  }
  // RDA que a administração mudou de data (ex.: enviado no dia 16 mas era do dia 13)
  function aplicaMovidos(m) {
    if (!m || !S.me || !Object.keys(m).length) return Promise.resolve();
    var enc = S.me.nome, mudou = false;
    return Object.keys(m).reduce(function (pr, velha) {
      var info = m[velha], flag = 'mov:' + enc + '|' + velha;
      return pr.then(function () { return DB.get('kv', flag); }).then(function (vis) {
        if (vis === info.em) return;
        return DB.get('drafts', enc + '|' + velha).then(function (d) {
          if (!d || (d.state !== 'enviado' && (d.updatedAt || 0) > info.em)) return;
          var troca = function (x) { return x === velha ? info.para : x; };
          var nd = JSON.parse(JSON.stringify(d));
          nd.date = info.para; nd.id = enc + '|' + info.para; nd.numero = info.num; nd.state = 'enviado'; nd.sentSig = sigRda(nd);
          (nd.atividades || []).forEach(function (a) { if (a.dataIni) a.dataIni = troca(a.dataIni); if (a.dataFim) a.dataFim = troca(a.dataFim); });
          (nd.paralisacoes || []).forEach(function (a) { if (a.dataIni) a.dataIni = troca(a.dataIni); if (a.dataFim) a.dataFim = troca(a.dataFim); });
          if (S.draft && (S.draft.id === d.id || S.draft.id === nd.id)) S.draft = null;
          mudou = true;
          return DB.put('drafts', nd.id, nd).then(function () { return DB.del('drafts', d.id); });
        }).then(function () { return DB.put('kv', flag, info.em); });
      });
    }, Promise.resolve()).then(function () { if (mudou) setTimeout(function () { if (location.hash !== '#admin' && !S.draft) render(); }, 0); });
  }
  // encarregado que teve o nome trocado na administração: leva rascunhos, fila e login para o nome novo
  function migraRenomes(m) {
    if (!m || !Object.keys(m).length) return Promise.resolve();
    var res = function (n) { var k = 0; while (n && m[n] && k++ < 10) n = m[n]; return n; };
    var info = function (n) { return (S.boot.encarregados || []).filter(function (e) { return e.nome === n; })[0]; };
    var idMap = {};
    return DB.all('drafts').then(function (all) {
      return Promise.all(all.map(function (x) {
        var d = x.value; if (!d || !d.enc) return null;
        var nn = res(d.enc); if (nn === d.enc) return null;
        var e = info(nn), nd = Object.assign({}, d, { enc: nn, id: nn + '|' + d.date });
        if (e) { nd.curto = e.curto; nd.cod = e.cod; nd.disciplina = e.disciplina; nd.supervisor = e.supervisor; }
        idMap[x.key] = nd.id;
        return DB.get('drafts', nd.id).then(function (ex) {
          return (ex && (ex.updatedAt || 0) >= (d.updatedAt || 0) ? Promise.resolve() : DB.put('drafts', nd.id, nd)).then(function () { return DB.del('drafts', x.key); });
        });
      }));
    }).then(function () { return DB.all('queue'); }).then(function (q) {
      return Promise.all(q.map(function (it) {
        var op = it.value, ch = false;
        if (op.draftId && idMap[op.draftId]) { op.draftId = idMap[op.draftId]; ch = true; }
        if (op.enc && res(op.enc) !== op.enc) { op.enc = res(op.enc); ch = true; }
        return ch ? DB.put('queue', it.key, op) : null;
      }));
    }).then(function () { return DB.get('kv', 'me'); }).then(function (me) {
      if (!me || res(me) === me) return;
      var nn = res(me);
      if (S.me && S.me.nome === me) S.me = info(nn) || Object.assign({}, S.me, { nome: nn });
      if (S.draft && idMap[S.draft.id]) S.draft = null;
      setTimeout(function () { if (location.hash !== '#admin') render(); }, 0);
      return Promise.all([DB.put('kv', 'me', nn),
        DB.get('kv', 'he:' + me).then(function (l) { if (!l) return; l.forEach(function (h) { h.enc = nn; }); return DB.put('kv', 'he:' + nn, l).then(function () { return DB.del('kv', 'he:' + me); }); }),
        DB.get('kv', 'inbox:' + me).then(function (l) { if (l) return DB.put('kv', 'inbox:' + nn, l); })]);
    });
  }
  // mantém alterações de equipe ainda não enviadas por cima do que veio do servidor
  function applyLocalTeamOps() {
    return DB.all('queue').then(function (q) {
      q.forEach(function (it) { if (it.value.type === 'team') applyTeamChanges(it.value.enc, it.value.changes); });
      if (S.me) S.me = (S.boot.encarregados.filter(function (e) { return e.nome === S.me.nome; })[0]) || S.me;
    });
  }
  function applyTeamChanges(enc, changes) {
    (changes || []).forEach(function (c) {
      S.boot.efetivo.forEach(function (p) {
        if (p.chapa !== c.chapa) return;
        if (c.op === 'add') p.enc = enc; else if (c.op === 'remove' && p.enc === enc) p.enc = S.boot.livre || 'SEM EQUIPE';
      });
    });
  }

  function sync() {
    // trava de segurança: se um envio ficou preso (celular suspendeu, rede caiu no meio), libera depois de 8 min
    if (S.syncing && Date.now() - (S.syncIni || 0) > 480000) { relataErro('travado', new Error('Envio preso há mais de 8 min em: ' + (S.syncStep || 'início'))); S.syncing = false; }
    if (S.syncing || !navigator.onLine || !CFG.API_URL || !S.key) return Promise.resolve();
    S.syncing = true; S.syncIni = Date.now(); S.syncStep = ''; setPill();
    return DB.all('queue').then(function (q) {
      q.sort(function (a, b) { return a.value.ts - b.value.ts; });
      var chain = Promise.resolve();
      q.forEach(function (it) {
        chain = chain.then(function () {
          var op = it.value;
          S.syncStep = op.type === 'team' ? 'mudança de equipe' : op.type === 'he' ? 'hora extra' : op.type === 'punch' ? 'punch list' : op.type === 'cabo' ? 'lançamento de cabo' : op.type === 'form' ? 'formulário' : op.type === 'rnp' ? 'RNP' : op.type === 'ferr' ? 'almoxarifado' : ''; setPill();
          var job = op.type === 'team' ? api('teamChange', { enc: op.enc, changes: op.changes }, 120000) : op.type === 'he' ? sendHe(op.heId) : op.type === 'punch' ? sendPunch(op) : op.type === 'cabo' ? sendCabo(op) : op.type === 'form' ? sendForm(op) : op.type === 'rnp' ? sendRnp(op) : op.type === 'ferr' ? api('ferrMov', { mid: op.mid, colab: op.colab, date: op.date, tipo: op.tipo, g: op.g, d: op.d, u: op.u, qtd: op.qtd, obs: op.obs }, 60000) : sendRda(op.draftId);
          return job.then(function () { S.qtdEnviada = (S.qtdEnviada || 0) + 1; return DB.del('queue', it.key); })
            .catch(function (e) { if (!erro1) erro1 = e; if (!navigator.onLine) throw e; }); // segue para o próximo item
        });
      });
      var erro1 = null;
      return chain.then(function () { if (erro1) throw erro1; });
    }).then(function () { return informaRascunhos(); }).then(function (enviou) {
      // economia de internet: atualização completa só a cada 5 min (ou logo depois de enviar algo)
      if (!S.qtdEnviada && S.lastBoot && Date.now() - S.lastBoot < 300000) return;
      S.qtdEnviada = 0;
      return refreshBoot().then(function () { return refreshInbox(); });
    })
      .catch(function (e) { console.warn('sync', e); relataErro(S.syncStep || 'sincronizar', e); if (!/servidor/.test(e.message)) S.online = navigator.onLine; })
      .then(function () { S.syncing = false; S.syncStep = ''; return countPending(); })
      .then(function () { if (S.draft) { DB.get('drafts', S.draft.id).then(function (d) { if (d && S.draft && d.id === S.draft.id) { S.draft.state = d.state; S.draft.numero = d.numero; S.draft.enviadoEm = d.enviadoEm; S.draft.sentSig = d.sentSig; S.draft.envioId = d.envioId; updateHeadState(); } }); } });
  }

  // avisa a administração (aba LOG_ERROS) quando o envio falha no celular – mensagem pequena, passa mesmo com sinal fraco
  function relataErro(etapa, e) {
    try {
      var msg = String((e && (e.name === 'AbortError' ? 'Tempo esgotado (internet lenta ou caiu)' : e.message)) || e || ''), k = etapa + '|' + msg;
      if (!S.me || !navigator.onLine || (S.relatados || {})[k] > Date.now() - 600000) return;
      (S.relatados = S.relatados || {})[k] = Date.now();
      var c = navigator.connection || {}, dur = S.syncIni ? Math.round((Date.now() - S.syncIni) / 1000) + 's' : '';
      var det = [S.draft ? 'RDA ' + S.draft.date + ' (' + S.draft.state + ')' : '', 'fila ' + (S.pending || 0), 'tempo ' + dur, c.effectiveType ? 'rede ' + c.effectiveType + (c.downlink ? ' ' + c.downlink + 'Mbps' : '') : '', 'app ' + (window.APP_V || ''), navigator.userAgent.replace(/^Mozilla\/5\.0 /, '').slice(0, 160)].filter(Boolean).join(' · ');
      api('clientLog', { enc: S.me.nome, date: S.draft ? S.draft.date : '', etapa: etapa, erro: msg, detalhe: det }, 15000).catch(function () { });
    } catch (x) { }
  }
  // foto grande demais para internet fraca: reduz só a cópia que vai para o servidor
  function fotoEnvio(data) {
    if (!data || data.length < 140000) return Promise.resolve(data);
    return new Promise(function (res) {
      var im = new Image();
      im.onload = function () {
        try {
          var k = Math.min(1, 1024 / Math.max(im.naturalWidth, im.naturalHeight)), c = document.createElement('canvas'); // 1024 px fica nítido no PDF (a foto sai com ~8 cm)
          c.width = Math.round(im.naturalWidth * k); c.height = Math.round(im.naturalHeight * k);
          c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
          var o = c.toDataURL('image/jpeg', 0.6);
          if (o.length > 180000) { var k2 = Math.min(1, 800 / Math.max(c.width, c.height)), c2 = document.createElement('canvas'); c2.width = Math.round(c.width * k2); c2.height = Math.round(c.height * k2); c2.getContext('2d').drawImage(c, 0, 0, c2.width, c2.height); o = c2.toDataURL('image/jpeg', 0.55); }
          res(o.length < data.length ? o : data);
        } catch (e) { res(data); }
      };
      im.onerror = function () { res(data); };
      im.src = data;
    });
  }
  function photoFileName(d, ativIdx, seq) {
    return d.date + ' - ' + norm(d.disciplina) + ' - ' + norm(d.curto) + ' - Ativ ' + (ativIdx + 1) + ' - ' + p2(seq + 1) + '.jpg';
  }
  // avisa a administração quais RDAs estão salvos neste celular e ainda não foram enviados (só quando a lista muda, ou a cada 30 min)
  function informaRascunhos() {
    if (!S.me) return Promise.resolve();
    var lim = addDays(today(), -14);
    return DB.all('drafts').then(function (all) {
      var p2 = function (n) { return ('0' + n).slice(-2); };
      var lista = all.map(function (x) { return x.value; }).filter(function (d) {
        return d && d.enc === S.me.nome && d.state !== 'enviado' && d.date >= lim && d.date <= today() &&
          ((d.atividades || []).length || (d.paralisacoes || []).length || (d.clima && (d.clima.dia || d.clima.tarde)) || d.state !== 'rascunho');
      }).map(function (d) {
        var t = new Date(d.updatedAt || Date.now()), nf = 0; (d.atividades || []).forEach(function (a) { nf += (a.fotos || []).length; });
        return { date: d.date, state: d.state, sig: d.state === 'alterado' ? sigRda(d) : '', ativ: (d.atividades || []).length, fotos: nf, upd: t.getFullYear() + '-' + p2(t.getMonth() + 1) + '-' + p2(t.getDate()) + ' ' + p2(t.getHours()) + ':' + p2(t.getMinutes()) };
      }).sort(function (a, b) { return a.date < b.date ? -1 : 1; });
      var k = 'rda_rasc_' + S.me.nome, sig = JSON.stringify(lista), ant = {};
      try { ant = JSON.parse(localStorage.getItem(k) || '{}'); } catch (e) { }
      if (ant.sig === sig && Date.now() - (ant.t || 0) < 1800000) return;
      return api('rascunhos', { enc: S.me.nome, lista: lista }, 20000).then(function (r) {
        try { localStorage.setItem(k, JSON.stringify({ sig: sig, t: Date.now() })); } catch (e) { }
        // dias marcados "alterado" que são iguais ao que está no servidor: voltam a "enviado"
        var iguais = (r && r.iguais) || []; if (!iguais.length) return;
        return Promise.all(iguais.map(function (dia) {
          var id = S.me.nome + '|' + dia;
          return DB.get('drafts', id).then(function (d) {
            if (!d || d.state !== 'alterado') return;
            d.state = 'enviado'; d.sentSig = sigRda(d);
            if (S.draft && S.draft.id === id) { S.draft.state = 'enviado'; S.draft.sentSig = d.sentSig; updateHeadState(); }
            return DB.put('drafts', id, d);
          });
        })).then(function () { try { localStorage.removeItem(k); } catch (e) { } });
      });
    }).catch(function () { });
  }
  // Envio em 3 passos, pensado para internet ruim:
  // 1) pergunta ao servidor o que já chegou (resposta pequena) – evita mandar de novo o que já foi;
  // 2) manda o RDA (só texto, poucos KB) – já conta como entregue;
  // 3) sobe as fotos e a assinatura, uma a uma (cada uma se liga sozinha ao RDA no servidor).
  function sendRda(draftId) {
    return DB.get('drafts', draftId).then(function (d) {
      if (!d) return;
      if (!d.envioId) d.envioId = uid();
      var ids = []; d.atividades.concat(d.juntas || []).forEach(function (a) { ids = ids.concat(a.fotos || []); });
      if (d.assinatura) ids.push(d.assinatura);
      var nf = 0; d.atividades.concat(d.juntas || []).forEach(function (a) { nf += (a.fotos || []).length; });
      S.syncStep = 'RDA ' + String(d.date).split('-').reverse().slice(0, 2).join('/'); setPill();
      return api('rdaCheck', { id: d.id, envioId: d.envioId, fotos: ids }, 30000).catch(function () { return { fotos: {} }; }).then(function (ck) {
        // fotos que já estão no servidor (a resposta da vez anterior se perdeu)
        return Promise.all(Object.keys(ck.fotos || {}).map(function (pid) {
          return DB.get('photos', pid).then(function (ph) { if (ph && !ph.fileId) { ph.fileId = ck.fotos[pid]; return DB.put('photos', pid, ph); } });
        })).then(function () {
          if (ck.temRda) return { numero: ck.numero }; // já chegou: não manda de novo
          return payload(d).then(function (pl) { return api('submitRda', { rda: pl }, 150000); });
        });
      }).then(function (r) {
        return DB.get('drafts', draftId).then(function (cur) {
          cur = cur || d;
          cur.sentSig = sigRda(d); // o que foi enviado
          if (cur.updatedAt <= d.updatedAt || sigRda(cur) === cur.sentSig) cur.state = 'enviado';
          else if (cur.state === 'fila') cur.state = 'alterado'; // mexeu enquanto enviava: avisa para reenviar
          cur.envioId = d.envioId; cur.numero = r.numero || cur.numero; cur.enviadoEm = cur.enviadoEm || new Date().toISOString();
          return DB.put('drafts', draftId, cur);
        });
      }).then(function () {
        // fotos e assinatura depois do RDA
        var jobs = [], kf = 0;
        d.atividades.forEach(function (a, ai) {
          (a.fotos || []).forEach(function (pid, pi) {
            jobs.push(function () {
              kf++;
              return DB.get('photos', pid).then(function (ph) {
                if (!ph || ph.fileId) return;
                S.syncStep = 'foto ' + kf + ' de ' + nf; setPill();
                return fotoEnvio(ph.data).then(function (dados) {
                  S.syncStep = 'foto ' + kf + ' de ' + nf + ' (' + Math.round(dados.length * 0.75 / 1024) + ' KB)'; setPill();
                  return api('uploadPhoto', { id: pid, rdaId: d.id, rdaNum: d.numero, date: d.date, enc: d.enc, disc: d.disciplina, ativ: 'Ativ ' + (ai + 1) + ' - ' + (a.desc || ''), fileName: photoFileName(d, ai, pi), takenAt: ph.takenAt, data: dados }, Math.min(300000, 60000 + dados.length / 1000 * 300));
                }).then(function (r) { ph.fileId = r.fileId; return DB.put('photos', pid, ph); });
              });
            });
          });
        });
        (d.juntas || []).forEach(function (x) {
          (x.fotos || []).forEach(function (pid, pi) {
            jobs.push(function () {
              kf++;
              return DB.get('photos', pid).then(function (ph) {
                if (!ph || ph.fileId) return;
                S.syncStep = 'foto ' + kf + ' de ' + nf; setPill();
                var nome = d.date + ' - ' + norm(d.disciplina) + ' - ' + norm(d.curto) + ' - Junta ' + x.area + ' ' + x.fl + ' ' + x.junta + ' - ' + p2(pi + 1) + '.jpg';
                return fotoEnvio(ph.data).then(function (dados) {
                  return api('uploadPhoto', { id: pid, rdaId: d.id, rdaNum: d.numero, date: d.date, enc: d.enc, disc: d.disciplina, ativ: 'Junta ' + x.junta + ' - ' + x.area + ' ' + x.fl + ' - ' + x.linha, fileName: nome, takenAt: ph.takenAt, data: dados }, Math.min(300000, 60000 + dados.length / 1000 * 300));
                }).then(function (r) { ph.fileId = r.fileId; return DB.put('photos', pid, ph); });
              });
            });
          });
        });
        if (d.assinatura) jobs.push(function () {
          return DB.get('photos', d.assinatura).then(function (ph) {
            if (!ph || ph.fileId) return;
            S.syncStep = 'assinatura'; setPill();
            var name = d.date + ' - ' + norm(d.disciplina) + ' - ' + norm(d.curto) + ' - ASSINATURA.png';
            return assinEnvio(ph.data).then(function (dados) {
              return api('uploadPhoto', { id: d.assinatura, kind: 'assinatura', rdaId: d.id, rdaNum: d.numero, date: d.date, enc: d.enc, disc: d.disciplina, fileName: name, takenAt: ph.takenAt, data: dados }, 90000);
            }).then(function (r) { ph.fileId = r.fileId; return DB.put('photos', d.assinatura, ph); });
          });
        });
        return jobs.reduce(function (c, j) { return c.then(j); }, Promise.resolve());
      });
    });
  }
  // assinatura: reduz para no máx. 600 px de largura (fica com poucos KB)
  function assinEnvio(data) {
    if (!data || data.length < 30000) return Promise.resolve(data);
    return new Promise(function (res) {
      var im = new Image();
      im.onload = function () {
        try {
          var k = Math.min(1, 600 / im.naturalWidth), c = document.createElement('canvas');
          c.width = Math.round(im.naturalWidth * k); c.height = Math.round(im.naturalHeight * k);
          c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
          var o = c.toDataURL('image/png'); res(o.length < data.length ? o : data);
        } catch (e) { res(data); }
      };
      im.onerror = function () { res(data); }; im.src = data;
    });
  }
  function payload(d) {
    var ids = []; d.atividades.concat(d.juntas || []).forEach(function (a) { ids = ids.concat(a.fotos || []); });
    if (d.assinatura) ids.push(d.assinatura);
    return Promise.all(ids.map(function (id) { return DB.get('photos', id); })).then(function (phs) {
      var m = {}; phs.forEach(function (p, i) { if (p) m[ids[i]] = p; });
      var r = JSON.parse(JSON.stringify(d));
      r.atividades.forEach(function (a) { a.fotos = (a.fotos || []).map(function (id) { var p = m[id] || {}; return { id: id, fileId: p.fileId, fileName: p.fileName, takenAt: p.takenAt }; }); });
      if (r.suportes) r.suportes = (r.suportes || []).filter(function (x) { return x.tag; }).map(function (x) { return { area: x.area, doc: x.doc, rev: x.rev, fl: x.fl, tag: x.tag, sit: x.sit || '', soldador: x.soldador || '' }; });
      if (r.juntas) r.juntas = junLinhas(r).map(function (x) { return { area: x.area, doc: x.doc, rev: x.rev, fl: x.fl, linha: x.linha, diam: x.diam, junta: x.junta, sit: x.sit || '', soldador: x.soldador || '', fotos: (x.fotos || []).map(function (id) { var p = m[id] || {}; return { id: id, fileId: p.fileId, fileName: p.fileName, takenAt: p.takenAt }; }) }; });
      r.assinaturaFileId = d.assinatura && m[d.assinatura] ? m[d.assinatura].fileId : '';
      r.assinaturaId = r.assinaturaFileId;
      if (r.armacao) r.armacao = armLinhas(r).map(function (x) { return { area: x.area || '', posicao: x.posicao || '', qtd: x.qtd || '', bitola: x.bitola || '', comp: x.comp || '', peso: x.peso === '' || x.peso == null ? '' : numBr(x.peso), pesoManual: !!x.pesoManual, projetos: x.projetos || [], projeto: (x.projetos || []).map(projRev).join(' / ') }; });
      delete r.assinatura; delete r._h; delete r.sentSig;
      (r.team || []).forEach(function (t) { if (t.inicio) t.inicio = hmx(t.inicio); if (t.termino) t.termino = hmx(t.termino); });
      return r;
    });
  }

  window.addEventListener('online', function () { S.online = true; setPill(); sync(); });
  window.addEventListener('offline', function () { S.online = false; setPill(); });
  setInterval(function () { if (navigator.onLine) sync(); }, 90000);
  document.getElementById('syncpill').onclick = function () { if (navigator.onLine) { toast('Sincronizando…'); sync().then(function () { toast(S.pending ? 'Ainda há ' + S.pending + ' item(ns) na fila' : 'Tudo enviado ✓'); }); } else toast('Sem internet. Os dados ficam guardados no celular.'); };

  var ADMIN_APP = /admin\.html$/.test(location.pathname), CONS_APP = /consulta\.html$/.test(location.pathname), SUP_APP = CONS_APP || /supervisor\.html$/.test(location.pathname), SUPK = CONS_APP ? 'visAuth' : 'supAuth', SUPDK = CONS_APP ? 'visD' : 'supD';
  /* ---------------- telas ---------------- */
  function render() {
    closeSheet();
    if (ADMIN_APP && location.hash !== '#admin') { location.replace('#admin'); return; }
    if (location.hash === '#admin') { if (window.RDA_ADMIN) return window.RDA_ADMIN.render($app); }
    if (SUP_APP) {
      if (!S.sup) return renderSupLogin();
      if (!S.boot) return renderLoading();
      if (!S.me || !S.view || S.view === 'sup') return renderSup();
    }
    if (!S.key) return renderKey();
    if (!S.boot) return renderLoading();
    if (S.view === 'forms') return renderForms();
    if (S.view === 'cabos' && S.colab) return renderCabos();
    if (S.view === 'almox' && S.colab) return renderAlmox();
    if (S.colab && (S.view === 'colab' || (S.me && S.me.colab && !S.view))) return renderColab();
    if (!S.me) return renderPick();
    if (S.view === 'he') return renderHe();
    if (S.view === 'heform') return renderHeForm();
    if (S.view === 'arm' && S.draft && S.me.armacao) return renderArm();
    if (S.view === 'solda' && S.draft && S.me.solda) return renderSolda();
    if (S.view === 'punch' && S.me) return renderPunch();
    if (S.view === 'rnp' && S.me) return renderRnp();
    if (S.view === 'rnpf' && S.me) return renderRnpForm();
    return renderRda();
  }
  window.addEventListener('hashchange', render);

  function renderLoading() {
    $app.innerHTML = '<div class="card"><h2>Carregando…</h2><p class="muted">Na primeira vez é preciso estar com internet para baixar as equipes.</p><button class="btn block" id="retry">Tentar de novo</button></div>';
    document.getElementById('retry').onclick = function () { refreshBoot().then(function (ok) { if (!ok) toast('Sem conexão com o servidor'); render(); }); };
  }

  function renderKey() {
    $app.innerHTML = '<h1>Bem-vindo ao RDA</h1><div class="card"><label class="f">Código de acesso da obra</label><input id="k" autocapitalize="characters" placeholder="Digite o código"><p class="small muted">Peça o código para o planejamento. Só é pedido uma vez.</p><button class="btn big" id="go">Entrar</button></div>';
    document.getElementById('go').onclick = function () {
      var bt = this, k = document.getElementById('k').value.trim(); if (!k || bt.disabled) return;
      bt.disabled = true; bt.textContent = 'Verificando…';
      S.key = k;
      toast('Verificando…');
      refreshBoot().then(function (ok) {
        if (ok) { DB.put('kv', 'key', k); toast('Código aceito ✓', 1200); S.pickT = Date.now(); render(); }
        else { S.key = ''; bt.disabled = false; bt.textContent = 'Entrar'; toast(navigator.onLine ? 'Código inválido' : 'Precisa de internet na primeira vez'); }
      });
    };
  }

  function renderPick() {
    var list = S.boot.encarregados.slice().sort(function (a, b) { return a.nome.localeCompare(b.nome); });
    var fdisp = FORMS.filter(function (f) { return formLista(f[0]).length; });
    $app.innerHTML = (fdisp.length ? '<button id="goforms" class="hebig" style="background:linear-gradient(135deg,#00695c,#26a69a);box-shadow:0 4px 14px #00695c55"><span class="ic">📝</span><span class="tx"><b>FORMULÁRIOS DE CAMPO</b><small>' + fdisp.map(function (f) { return f[2]; }).join(' · ') + '</small></span><span class="go">›</span></button>' : '') +
      '<h1>Quem é você?</h1><div class="search"><input id="q" placeholder="Procure seu nome"></div><div class="namelist" id="nl"></div>';
    var gf = document.getElementById('goforms'); if (gf) gf.onclick = function () { S.view = 'forms'; render(); window.scrollTo(0, 0); };
    function draw(f) {
      var nf = norm(f);
      document.getElementById('nl').innerHTML = list.filter(function (e) { return !nf || norm(e.nome).indexOf(nf) >= 0; }).map(function (e) {
        var n = S.boot.efetivo.filter(function (p) { return p.enc === (e.equipeDe || e.nome); }).length;
        return '<button data-n="' + esc(e.nome) + '"><span><b>' + esc(e.nome) + '</b><small>' + esc(e.disciplina) + ' · ' + n + ' pessoas' + (e.equipeDe ? ' (equipe de ' + esc(curtoDe(e.equipeDe)) + ')' : '') + '</small></span><span class="tag">' + esc(e.cod) + '</span></button>';
      }).join('') || '<p class="empty">Nenhum nome encontrado</p>';
      [].forEach.call(document.querySelectorAll('#nl button'), function (b) {
        b.onclick = function () {
          if (Date.now() - (S.pickT || 0) < 1200) return; // toque repetido no botão Entrar
          var e = S.boot.encarregados.filter(function (x) { return x.nome === b.dataset.n; })[0]; if (!e) return;
          var sb = sheet('<h3>Confirme seu nome</h3><p style="font-size:18px;margin:6px 0 14px">Você é <b>' + esc(e.nome) + '</b>?<br><small class="muted">' + esc(e.disciplina) + '</small></p><button class="btn block orange" id="pkok">Sim, sou eu</button><button class="btn block ghost" id="pkno" style="margin-top:8px">Não, voltar à lista</button>');
          sb.querySelector('#pkno').onclick = closeSheet;
          sb.querySelector('#pkok').onclick = function () {
            closeSheet(); S.me = e;
            DB.put('kv', 'me', S.me.nome); openDraft(today()); S.inbox = []; refreshInbox(); revalidarPush(); setTimeout(function () { tour(); }, 400);
            refreshBoot().then(function (ok) { if (ok && !S.view && S.draft && document.getElementById('sheet').classList.contains('hidden')) { var y = window.scrollY; render(); window.scrollTo(0, y); } }); // dados do encarregado (hora extra, punch list)
          };
        };
      });
    }
    document.getElementById('q').oninput = function () { draw(this.value); };
    S.pickT = Date.now();
    draw('');
  }

  function isMe(nome) { return !!S.me && (nome === S.me.nome || nome.indexOf(S.me.nome + ' ') === 0); }
  function dono() { return (S.me && S.me.equipeDe) || (S.me && S.me.nome); } // quem usa a equipe de outro encarregado (ex.: mestre cobrindo folga)
  // folga de campo de outro encarregado coberta por mim: a equipe dele entra no meu RDA
  function equipesCobertas(date) { if (!date || S.cover) return []; return ((S.boot && S.boot.folgas) || []).filter(function (f) { return f.tipo === 'ENCARREGADO' && f.subst === S.me.nome && date >= f.ini && date <= f.fim; }).map(function (f) { return f.enc; }); }
  function myTeam(date) { var dn = dono(), cob = equipesCobertas(date); return S.boot.efetivo.filter(function (p) { return p.enc === dn || (cob.indexOf(p.enc) >= 0 && p.nome !== p.enc); }).sort(function (a, b) { return isMe(a.nome) ? -1 : isMe(b.nome) ? 1 : a.nome.localeCompare(b.nome); }); }

  function openDraft(date) {
    var id = S.me.nome + '|' + date;
    DB.get('drafts', id).then(function (d) {
      if (d) {
        S.draft = marcaEnviado(d);
        if (S.draft.state === 'rascunho' && equipesCobertas(date).length) { // folga coberta registrada depois do rascunho: inclui quem falta
          var tem = {}, h0 = horario(date); S.draft.team.forEach(function (t) { tem[t.chapa] = 1; });
          var novos = myTeam(date).filter(function (p) { return !tem[p.chapa]; }).map(function (p) { return { chapa: p.chapa, nome: p.nome, funcao: p.funcao, status: 'PRESENTE', inicio: h0.ini, termino: h0.fim, custom: false }; });
          if (novos.length) { S.draft.team = S.draft.team.concat(novos); return DB.put('drafts', id, S.draft).then(render); }
        }
        return render();
      }
      return lastDraftBefore(date).then(function (prev) {
        var prevSt = {}; if (prev) prev.team.forEach(function (t) { prevSt[t.chapa] = t.status; });
        var h = horario(date);
        S.draft = {
          id: id, enc: S.me.nome, curto: S.me.curto, cod: S.me.cod, date: date, numero: rdaNumero(S.me, date), disciplina: S.me.disciplina, supervisor: S.me.supervisor,
          modelo: S.me.modelo || 'PADRAO', clima: { dia: '', tarde: '', noite: '' }, chuvaIni: '', chuvaFim: '', periodo: h.ini + ' AS ' + h.fim,
          team: myTeam(date).map(function (p) {
            var st = prevSt[p.chapa] || p.st || 'PRESENTE';
            // efetivo diário nominal do RH (só quando a planilha do próprio dia já foi importada)
            var nom = ((S.boot.nominal || {})[date] || {})[p.chapa];
            if (nom && nom !== 'PRESENTE') st = nom;
            else if (nom === 'PRESENTE' && PREMARCA.indexOf(st) >= 0) st = 'PRESENTE';
            if (!statusList().some(function (x) { return x.s === st; })) st = 'PRESENTE';
            var w = stInfo(st).w, o = { chapa: p.chapa, nome: p.nome, funcao: p.funcao, status: st, inicio: w ? h.ini : '', termino: w ? h.fim : '', custom: false };
            if (nom && nom === st && nom !== 'PRESENTE') o.rh = st;
            return o;
          }),
          atividades: [], equipamentos: [], paralisacoes: [], assinatura: '', state: 'rascunho', createdAt: Date.now(), updatedAt: Date.now(),
          preenchidoPor: S.cover ? S.cover.nome : ((folgaHoje(S.me.nome, date) || {}).tipo === 'MEMBRO' ? folgaHoje(S.me.nome, date).subst : '')
        };
        if (S.draft.modelo === 'MURO') S.draft.atividades = [];
        return DB.put('drafts', id, S.draft).then(render);
      });
    });
  }
  function lastDraftBefore(date) {
    return DB.all('drafts').then(function (all) {
      var mine = all.map(function (x) { return x.value; }).filter(function (d) { return d.enc === S.me.nome && d.date < date; });
      mine.sort(function (a, b) { return a.date < b.date ? 1 : -1; });
      return mine[0] || null;
    });
  }

  // "impressão digital" do conteúdo do RDA (igual no celular e no servidor) – serve para saber se mudou algo depois de enviar
  function sigRda(d) {
    var f = function (a) { return (a || []).map(function (x) { var c = {}; Object.keys(x || {}).sort().forEach(function (k) { if (k !== 'heId') c[k] = k === 'fotos' ? (x[k] || []).length : k === 'inicio' || k === 'termino' ? hmx(x[k]) : x[k]; }); return c; }); };
    var arm = (d.armacao || []).filter(function (x) { return x.area || x.posicao || x.qtd || x.bitola || x.comp || x.peso || (x.projetos || []).length; })
      .map(function (x) { return [x.area || '', x.posicao || '', x.qtd || '', x.bitola || '', x.comp || '', x.projetos || []]; });
    var c = d.clima || {};
    var o = { t: f(d.team), a: f(d.atividades), e: f(d.equipamentos), p: f(d.paralisacoes), c: [c.dia || '', c.tarde || '', c.noite || ''], ci: d.chuvaIni || '', cf: d.chuvaFim || '', m: arm };
    if ((d.suportes || []).filter(function (x) { return x.tag; }).length) o.s = (d.suportes || []).filter(function (x) { return x.tag; }).map(function (x) { return [x.tag, x.sit || '', x.soldador || '']; });
    if ((d.juntas || []).filter(function (x) { return x.junta; }).length) o.j = (d.juntas || []).filter(function (x) { return x.junta; }).map(function (x) { return [x.area || '', x.fl || '', x.junta || '', x.sit || '', x.soldador || '', (x.fotos || []).length]; });
    var s = JSON.stringify(o);
    var h = 0; for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
    return String(h);
  }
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
  // RDA já enviado: guarda a impressão digital do que foi enviado (para não marcar "alterado" só por abrir/navegar)
  function marcaEnviado(d) {
    if (!d) return d;
    if (d.state === 'enviado') d.sentSig = sigRda(d);
    (d.team || []).forEach(function (t) { if (t.inicio) t.inicio = hmx(t.inicio); if (t.termino) t.termino = hmx(t.termino); });
    return d;
  }
  function save(now) {
    if (!S.draft) return;
    var sd = S.draft, full = JSON.stringify(sd, function (k, v) { return k === 'updatedAt' || k === 'state' || k === '_h' ? undefined : v; }), h = 0;
    for (var i = 0; i < full.length; i++) h = (h * 31 + full.charCodeAt(i)) >>> 0;
    if (sd._h !== h) { sd._h = h; sd.updatedAt = Date.now(); } // só conta como mexido se algo mudou de verdade
    if (sd.state === 'enviado' || sd.state === 'alterado') {
      var st = sd.sentSig ? (sigRda(sd) === sd.sentSig ? 'enviado' : 'alterado') : 'alterado';
      if (st !== sd.state) { sd.state = st; updateHeadState(); }
    }
    clearTimeout(S.saveT);
    var d = S.draft;
    var go = function () { return DB.put('drafts', d.id, d); };
    if (now) return go();
    S.saveT = setTimeout(go, 400);
  }

  function stateLabel(d) {
    if (d.state === 'enviado') return '<span class="statebadge enviado">✓ Enviado</span>';
    if (d.state === 'fila') return '<span class="statebadge fila">' + (navigator.onLine ? '⏳ Na fila · enviando' : '⏳ Aguardando internet') + '</span>';
    if (d.state === 'alterado') return '<span class="statebadge fila">Alterado · reenviar</span>';
    return '<span class="statebadge">Rascunho salvo no celular</span>';
  }
  function updateHeadState() { var el = document.getElementById('stbadge'); if (el && S.draft) el.innerHTML = stateLabel(S.draft); var n = document.getElementById('rdanum'); if (n && S.draft) n.textContent = S.draft.numero; }

  /* ---------- tela principal do RDA ---------- */
  // aviso no meio da tela: RDA feito e não enviado (fica salvo como rascunho no celular)
  function avisoNaoEnviados(forca) {
    if (!S.me || location.hash === '#admin' || S.view) return;
    if (!forca && S.avisoT && Date.now() - S.avisoT < 20 * 60000) return;
    var agora = new Date(), hoje = today(), srv = (S.boot && S.boot.enviados) || {};
    DB.all('drafts').then(function (all) {
      var l = all.map(function (x) { return x.value; }).filter(function (d) {
        if (!d || d.enc !== S.me.nome || d.date < addDays(hoje, -14) || d.date > hoje) return false;
        if (d.date === hoje && agora.getHours() < 17) return false; // o de hoje só cobra no fim do dia
        var tem = (d.atividades || []).length || (d.paralisacoes || []).length || (d.clima && (d.clima.dia || d.clima.tarde));
        if (d.state === 'alterado') return true;
        if (((S.boot && S.boot.baixas) || {})[d.date]) return false; // a administração deu baixa: não cobra mais
        return d.state === 'rascunho' && tem && !srv[d.date];
      }).sort(function (a, b) { return a.date < b.date ? -1 : 1; });
      var old = document.getElementById('avisoNE'); if (old) old.remove();
      if (!l.length || S.view || location.hash === '#admin') return;
      S.avisoT = Date.now();
      var o = document.createElement('div'); o.id = 'avisoNE';
      o.style.cssText = 'position:fixed;inset:0;z-index:9999;background:rgba(11,42,91,.55);display:flex;align-items:center;justify-content:center;padding:20px';
      o.innerHTML = '<div style="background:#fff;border-radius:18px;max-width:420px;width:100%;padding:22px 18px;box-shadow:0 12px 40px rgba(0,0,0,.3);text-align:center;max-height:85vh;overflow:auto">' +
        '<div style="font-size:44px;line-height:1">⚠️</div><h3 style="margin:8px 0 6px;color:#d93025">' + (l.length > 1 ? l.length + ' RDAs NÃO FORAM ENVIADOS' : 'RDA NÃO FOI ENVIADO') + '</h3>' +
        '<p style="margin:0 0 12px">' + (l.length > 1 ? 'Eles estão' : 'Ele está') + ' salvo' + (l.length > 1 ? 's' : '') + ' em <b>rascunhos</b> neste celular. Abra e toque em <b>Enviar</b>.' + (l.some(function (d) { return d.state === 'alterado'; }) ? '<br><small class="muted">"Alterado" = mudou depois de enviado (ex.: hora extra cancelada) e precisa ser enviado de novo.</small>' : '') + '</p>' +
        l.map(function (d) { return '<button class="btn block orange" data-ne="' + d.date + '" style="margin-bottom:8px">' + DIAS[dow(d.date)] + ' ' + br(d.date).slice(0, 5) + ' · ' + (d.state === 'alterado' ? 'alterado, reenviar' : 'abrir e enviar') + '</button>'; }).join('') +
        '<button class="btn block ghost" id="neok">Agora não</button></div>';
      document.body.appendChild(o);
      [].forEach.call(o.querySelectorAll('[data-ne]'), function (b) { b.onclick = function () { o.remove(); var dt = b.dataset.ne; (S.draft ? save(true) : Promise.resolve()).then(function () { S.draft = null; openDraft(dt); window.scrollTo(0, 0); }); }; });
      o.querySelector('#neok').onclick = function () { o.remove(); };
    }).catch(function () { });
  }
  document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'visible') setTimeout(function () { avisoNaoEnviados(); }, 1500); });

  function renderRda() {
    var d = S.draft;
    if (!d || d.enc !== S.me.nome) return openDraft(today());
    applyHe(d);
    setTimeout(function () { avisoNaoEnviados(); }, 1200);
    var w = dow(d.date);
    var feriado = isHoliday(d.date);
    var html = '';
    html += '<div class="rdahead"><div class="num" id="rdanum">' + esc(d.numero) + '</div><div class="who">' + esc(S.me.nome) + '</div>' +
      '<div class="meta">' + esc(d.disciplina) + ' · Supervisor: ' + esc(d.supervisor) + '</div>' +
      '<div style="margin-top:8px" id="stbadge">' + stateLabel(d) + '</div>' +
      '<div class="daybar"><button id="dprev">‹</button><div class="d">' + br(d.date) + '<small>' + DIAS[w] + (feriado ? ' · FERIADO' : '') + (d.date === today() ? ' · hoje' : '') + ' · ' + esc(d.periodo) + '</small></div><button id="dnext"' + (d.date >= today() ? ' disabled style="opacity:.3"' : '') + '>›</button></div></div>';

    html += '<button id="gohe" class="hebig"><span class="ic">⏱</span><span class="tx"><b>HORA EXTRA</b><small id="hestatus">Pedir extensão de horário ou escala</small></span><span class="go">›</span></button>';
    if (S.me.armacao) html += '<button id="goarm" class="hebig armbig"><span class="ic">🔩</span><span class="tx"><b>MONTAGEM DE ARMAÇÃO</b><small>' + armResumo(d) + '</small></span><span class="go">›</span></button>';
    if (punchItens().length) html += '<button id="gopunch" class="hebig" style="background:linear-gradient(135deg,#4a148c,#8e24aa);box-shadow:0 4px 14px #4a148c55"><span class="ic">📋</span><span class="tx"><b>PUNCH LIST</b><small>' + punchResumo() + '</small></span><span class="go">›</span></button>';
    html += '<button id="gornp" class="hebig" style="background:linear-gradient(135deg,#b71c1c,#e53935);box-shadow:0 4px 14px #b71c1c55"><span class="ic">🧾</span><span class="tx"><b>RNP – RECURSOS NÃO PROGRAMADOS</b><small>' + rnpResumo() + '</small></span><span class="go">›</span></button>';
    if (S.me.solda) html += '<button id="gosolda" class="hebig" style="background:linear-gradient(135deg,#bf360c,#ff7043);box-shadow:0 4px 14px #bf360c55"><span class="ic">🔥</span><span class="tx"><b>SOLDA DE JUNTAS E SUPORTES</b><small>' + junResumo(d) + '</small></span><span class="go">›</span></button>';
    html += '<div id="pendbox"></div>';
    var fh = folgaHoje(S.me.nome, d.date);
    if (S.cover) html += '<div class="alert" style="background:#e3f2fd;border-color:#90caf9">🏖 Você está fazendo o RDA da equipe de <b>' + esc(S.me.nome) + '</b> (folga de campo). <button class="btn sm" id="covervolta" style="margin-top:8px">‹ Voltar para o meu RDA</button></div>';
    else if (fh) html += '<div class="alert" style="background:#e3f2fd;border-color:#90caf9">🏖 <b>' + esc(S.me.nome) + '</b> está de folga de campo de ' + br(fh.ini).slice(0, 5) + ' a ' + br(fh.fim).slice(0, 5) + '.' + (fh.subst ? ' Quem preenche o RDA: <b>' + esc(fh.subst) + '</b>.' : ' Neste período o RDA não é cobrado.') + '</div>';
    cobrindo(d.date).forEach(function (f) { html += '<button class="hebig" data-cover="' + esc(f.enc) + '" style="background:linear-gradient(135deg,#1565c0,#42a5f5);box-shadow:0 4px 14px #1565c055"><span class="ic">🏖</span><span class="tx"><b>FOLGA DE ' + esc((f.enc || '').split(' ')[0]) + '</b><small>Fazer RDA da equipe de ' + esc(f.enc) + ' (até ' + br(f.fim).slice(0, 5) + ')</small></span><span class="go">›</span></button>'; });
    html += cardClima(d) + cardEquipe(d) + cardProg(d) + (d.modelo === 'MURO' ? cardMuro(d) : cardAtividades(d)) + (S.me.ligacao && !S.me.colab ? cardLig(d) : '') + cardEquip(d) + cardParal(d) + cardAssin(d);
    html += '<div class="card"><button class="link" id="trocar">Trocar encarregado</button> · <button class="link" id="hist">Meus RDAs</button> · <button class="link" id="ajuda">❓ Ajuda</button></div>';
    html += '<div class="bottombar"><button class="btn ghost" id="bsave">💾 Salvar</button><button class="btn orange" id="bsend">📤 Enviar RDA</button></div>';
    $app.innerHTML = html;
    bindRda();
  }

  function cardClima(d) {
    var h = '<div class="card"><div class="card-h"><h2><span class="n">1</span>Condições do tempo</h2></div><div class="clima"><div></div>' +
      CLIMA.map(function (c) { return '<div class="hd">' + c[0] + '</div>'; }).join('');
    [['dia', 'Manhã'], ['tarde', 'Tarde'], ['noite', 'Noite']].forEach(function (p) {
      h += '<div class="lb">' + p[1] + '</div>' + CLIMA.map(function (c) { return '<button data-p="' + p[0] + '" data-v="' + c[0] + '" class="' + (d.clima[p[0]] === c[0] ? 'sel' : '') + '"><i>' + c[1] + '</i>' + c[0].charAt(0) + c[0].slice(1).toLowerCase() + '</button>'; }).join('');
    });
    h += '</div>';
    var chuva = d.clima.dia === 'CHUVOSO' || d.clima.tarde === 'CHUVOSO' || d.clima.noite === 'CHUVOSO' || d.chuvaIni;
    h += '<div id="chuvabox" class="' + (chuva ? '' : 'hidden') + '"><label class="f">Horário da chuva</label><div class="row"><div><small class="muted">Início</small><input type="time" id="cini" value="' + esc(d.chuvaIni) + '"></div><div><small class="muted">Término</small><input type="time" id="cfim" value="' + esc(d.chuvaFim) + '"></div></div></div></div>';
    return h;
  }

  function cardEquipe(d) {
    var cnt = {}; d.team.forEach(function (t) { cnt[t.status] = (cnt[t.status] || 0) + 1; });
    var h = '<div class="card"><div class="card-h"><h2><span class="n">2</span>Equipe (' + d.team.length + ')</h2></div>';
    h += '<div class="teamsum">' + Object.keys(cnt).map(function (k) { return '<span style="color:' + stInfo(k).c + '">' + cnt[k] + ' ' + esc(k.toLowerCase()) + '</span>'; }).join('') + '</div>';
    h += '<p class="small muted" style="margin:0 0 6px">Toque no status para mudar. O horário entra sozinho; toque nele para ajustar.</p>';
    d.team.forEach(function (t, i) {
      var si = stInfo(t.status);
      h += '<div class="person"><div class="pinfo"><b>' + esc(t.nome) + '</b><small>' + esc(t.chapa) + ' · ' + esc(t.funcao) + '</small>' + (t.rh && t.rh === t.status ? '<small style="color:#1a73e8">📋 marcado conforme o efetivo do RH</small>' : '') +
        (si.w ? '<div><button class="hrs' + (t.custom ? ' custom' : '') + '" data-h="' + i + '">🕒 ' + esc(t.inicio || '--:--') + ' – ' + esc(t.termino || '--:--') + (t.custom ? ' ✎' : '') + '</button></div>' : '') +
        '</div><button class="stbtn" data-s="' + i + '" style="background:' + si.c + '">' + esc(t.status) + '</button>' +
        (isMe(t.nome) ? '<span style="width:36px"></span>' : '<button class="rm" data-r="' + i + '" title="Remover da equipe">✕</button>') + '</div>';
    });
    h += '<div class="row" style="margin-top:10px"><button class="btn ghost" id="addp">＋ Adicionar pessoa</button><button class="btn ghost" id="allp">Todos presentes</button></div></div>';
    return h;
  }

  function weekItems(d) {
    var seg = monday(d.date);
    return (S.boot.programacao || []).filter(function (p) { return (p.enc === S.me.nome || p.enc === dono()) && p.semana === seg; });
  }
  function localProgStatus() {
    // status de programação a partir dos RDAs deste celular (vale mesmo offline)
    return DB.all('drafts').then(function (all) {
      var m = {};
      all.forEach(function (x) { var d = x.value; if (d.enc !== S.me.nome) return; d.atividades.forEach(function (a) { if (a.progId) { var cur = m[a.progId]; var v = { st: a.concluida ? 'REALIZADO' : 'EM ANDAMENTO', d: d.date }; if (!cur || cur.st !== 'REALIZADO') m[a.progId] = v; } }); });
      return m;
    });
  }
  function cardProg(d) {
    var items = weekItems(d);
    var h = '<div class="card" id="progcard"><div class="card-h"><h2><span class="n">3</span>Programação da semana</h2></div>';
    if (!items.length) return h + '<p class="empty">Nenhuma atividade programada para você nesta semana.</p></div>';
    return h + '<div id="proglist"><p class="empty">Carregando…</p></div></div>';
  }
  function fillProg(d) {
    var items = weekItems(d); if (!items.length) return;
    localProgStatus().then(function (loc) {
      var done = 0;
      items = items.slice().sort(function (a, b) { return ((b.dia || {})[d.date] ? 1 : 0) - ((a.dia || {})[d.date] ? 1 : 0); });
      var rows = items.map(function (p) {
        var st = p.status || ''; var l = loc[p.id];
        if (l && (l.st === 'REALIZADO' || st !== 'REALIZADO')) st = l.st;
        if (st === 'REALIZADO') done++;
        var linked = d.atividades.some(function (a) { return a.progId === p.id; });
        var cls = st === 'REALIZADO' ? 'done' : st === 'EM ANDAMENTO' ? 'part' : '';
        var hoje = (p.dia || {})[d.date];
        return '<div class="pitem ' + cls + '"><div class="ic">' + (st === 'REALIZADO' ? '✓' : st === 'EM ANDAMENTO' ? '◐' : '○') + '</div><div class="tx">' +
          (hoje ? '<span class="tag" style="background:#fff1e6;color:#a34600">HOJE: ' + esc(fmtN(hoje)) + ' ' + esc(p.un || '') + '</span>' : '') + '<b>' + esc(p.atividade) + '</b><small>' +
          [p.area, p.qtd !== '' && p.qtd != null ? ('Semana: ' + fmtN(p.qtd) + ' ' + (p.un || '')) : '', p.real ? ('Feito: ' + fmtN(p.real) + ' ' + (p.un || '')) : '', p.dias].filter(Boolean).map(esc).join(' · ') + '</small></div>' +
          (linked ? '<span class="tag">no RDA</span>' : (st === 'REALIZADO' ? '' : '<button class="btn sm" data-pg="' + esc(p.id) + '">Fiz hoje</button>')) + '</div>';
      });
      var pct = Math.round(done * 100 / items.length);
      var el = document.getElementById('proglist'); if (!el) return;
      var nHoje = items.filter(function (p) { return (p.dia || {})[d.date]; }).length;
      if (S.progAll == null) S.progAll = !nHoje;
      var vis = rows.filter(function (r, i) { return S.progAll || (items[i].dia || {})[d.date] || d.atividades.some(function (a) { return a.progId === items[i].id; }); });
      el.innerHTML = '<div class="small"><b>' + done + ' de ' + items.length + '</b> concluídas na semana (' + pct + '%)</div><div class="progbar"><div style="width:' + pct + '%"></div></div>' +
        '<div class="week"><button data-pv="0" class="' + (S.progAll ? '' : 'sel') + '">Para ' + (d.date === today() ? 'hoje' : br(d.date).slice(0, 5)) + '<small>' + nHoje + ' itens</small></button><button data-pv="1" class="' + (S.progAll ? 'sel' : '') + '">Semana toda<small>' + items.length + ' itens</small></button></div>' +
        (vis.join('') || '<p class="empty">Nada programado para este dia. Toque em “Semana toda”.</p>');
      [].forEach.call(el.querySelectorAll('[data-pv]'), function (b) { b.onclick = function () { S.progAll = b.dataset.pv === '1'; fillProg(d); }; });
      [].forEach.call(el.querySelectorAll('[data-pg]'), function (b) {
        b.onclick = function () {
          var p = items.filter(function (x) { return x.id === b.dataset.pg; })[0];
          var hq = (p.dia || {})[d.date];
          var a = { uid: uid(), desc: p.atividade, area: p.area || '', qtd: hq ? fmtN(hq) : '', progId: p.id, concluida: true, fotos: [] };
          if (d.modelo === 'MURO') { a.tipo = 0; a.dataIni = d.date; a.dataFim = d.date; }
          d.atividades.push(a); save(); renderRda();
          setTimeout(function () { var x = document.querySelector('[data-a="' + a.uid + '"]'); if (x) x.scrollIntoView({ behavior: 'smooth', block: 'center' }); }, 50);
          toast('Atividade adicionada ao RDA');
        };
      });
    });
  }

  function photosHtml(a) {
    return '<div class="photos" data-ph="' + a.uid + '">' + (a.fotos || []).map(function (pid) { return '<div class="ph" data-pid="' + pid + '"><img alt=""><button data-delph="' + pid + '">✕</button></div>'; }).join('') +
      '<label class="add"><i>📷</i>Foto<input type="file" accept="image/*" capture="environment" class="hidden" data-cam="' + a.uid + '"></label>' +
      '<label class="add"><i>🖼️</i>Galeria<input type="file" accept="image/*" multiple class="hidden" data-gal="' + a.uid + '"></label></div>';
  }

  function cardAtividades(d) {
    var h = '<div class="card"><div class="card-h"><h2><span class="n">4</span>Atividades do dia</h2></div>';
    if (!d.atividades.length) h += '<p class="empty">Nenhuma atividade lançada ainda.</p>';
    d.atividades.forEach(function (a, i) {
      h += '<div class="ativ" data-a="' + a.uid + '"><div class="ah"><b>Atividade ' + (i + 1) + '</b><button class="btn sm danger" data-dela="' + a.uid + '">Excluir</button></div>' +
        (a.progId ? '<div class="prog">📋 Da programação da semana</div>' : '') +
        '<textarea data-f="desc" placeholder="O que foi feito?">' + esc(a.desc) + '</textarea>' +
        refFields(a) +
        '<label class="f">Qtd montada</label><input data-f="qtd" value="' + esc(a.qtd) + '">' +
        (a.progId ? '<label class="chk"><input type="checkbox" data-f="concluida"' + (a.concluida ? ' checked' : '') + '> Atividade da programação concluída</label>' : '') +
        photosHtml(a) + '</div>';
    });
    h += '<button class="btn ghost block" id="adda">＋ Adicionar atividade</button></div>';
    return h;
  }

  /* ---------- Área / Projeto / TAG ---------- */
  // letras de disciplina dos documentos (ALM-D-XX-AAAA-XXX-<letra>-NNNN) que cada disciplina de encarregado usa
  var DISC_LETRAS = { CIVIL: 'CBAI', INFRAESTRUTURA: 'BCI', TUBULACAO: 'PHI', MECANICA: 'MSI', ELETRICA: 'EK', SOLDA: 'PMSI' };
  function minhasLetras() { var k = norm(S.me && S.me.disciplina || '').replace(/[^A-Z]/g, ''); return DISC_LETRAS[k] || ''; }
  function refsOk() { return S.refs && ((S.refs.areas || []).length || (S.refs.proj || []).length); }
  function areaNome(r) { return r[0] ? r[0] + ' - ' + r[1] : r[1]; }
  function refFields(a) {
    var chips = function (k, vals) {
      return (vals || []).map(function (v) { return '<span class="rchip">' + esc(v) + '<button data-rmref="' + k + '" data-u="' + a.uid + '" data-v="' + esc(v) + '">✕</button></span>'; }).join('');
    };
    return '<label class="f">Área</label><button class="pick" data-pk="area" data-u="' + a.uid + '">' + (a.area ? esc(a.area) : '<span class="muted">Toque para escolher a área</span>') + '</button>' +
      '<label class="f">Projeto (desenho)</label><div class="rbox">' + chips('projetos', a.projetos) + '<button class="pick sm" data-pk="projetos" data-u="' + a.uid + '">＋ Projeto</button></div>' +
      '<label class="f">TAG</label><div class="rbox">' + chips('tags', a.tags) + '<button class="pick sm" data-pk="tags" data-u="' + a.uid + '">＋ TAG</button></div>';
  }
  // tela de busca para escolher área, projeto ou TAG
  function pickRef(kind, a, fim) { // fim: o que fazer depois de escolher a área (padrão: salvar o RDA e redesenhar)
    var R = S.refs || { areas: [], proj: [], tags: [] };
    var letras = minhasLetras();
    var st = { q: '', soDisc: !!letras, soArea: !!a.areaCod };
    var titulo = kind === 'area' ? 'Escolher área' : kind === 'projetos' ? 'Escolher projeto' : 'Escolher TAG';
    var b = sheet('<h3>' + titulo + '</h3><input id="rq" type="search" placeholder="Digite para buscar…" autocomplete="off" style="margin-bottom:8px">' +
      (kind !== 'area' ? '<div class="chips" id="rflt"></div>' : '') + '<div id="rsel"></div><div id="rlist" class="rlist"></div>' +
      '<button class="btn block" id="rok" style="margin-top:10px">Pronto</button>');
    var sel = kind === 'area' ? null : (a[kind] = a[kind] || []);
    function lista() {
      var q = norm(st.q).trim(), termos = q.split(/\s+/).filter(Boolean);
      var bate = function (txt) { var t = norm(txt); return termos.every(function (w) { return t.indexOf(w) >= 0; }); };
      var inicio = function (txt) { var t = ' ' + norm(txt).replace(/[^A-Z0-9]+/g, ' '); return termos.every(function (w) { return t.indexOf(' ' + w.replace(/[^A-Z0-9]+/g, ' ').trim()) >= 0; }); };
      var src, out = [];
      if (kind === 'area') {
        src = R.areas || [];
        src.forEach(function (r) { var nome = areaNome(r); if (bate(nome)) out.push({ v: nome, cod: r[0], t: nome, s: '' }); });
      } else if (kind === 'projetos') {
        src = R.proj || [];
        src.forEach(function (r) {
          var p = r[0].split('-'), letra = p[5], area = p[3];
          if (st.soDisc && letras && letras.indexOf(letra) < 0) return;
          if (st.soArea && a.areaCod && area !== a.areaCod && area !== '0000') return;
          if (!bate(r[0] + ' ' + r[1])) return;
          var tp = p[2], pri = /^(DS|IS|DF|FL|FP|DT|DI|DU)$/.test(tp) ? 0 : /^L/.test(tp) ? 1 : 2;
          out.push({ v: r[0], t: r[0] + (r[2] !== '' ? ' (R' + r[2] + ')' : ''), s: r[1], o: (a.areaCod && area === a.areaCod ? 0 : 10) + pri });
        });
      } else {
        src = R.tags || [];
        src.forEach(function (r) {
          if (st.soDisc && letras && letras.indexOf(r[3]) < 0) return;
          if (st.soArea && a.areaCod && r[4] !== a.areaCod) return;
          if (!bate(r[0] + ' ' + r[1])) return;
          out.push({ v: r[0], t: r[0], s: (r[2] ? r[2] + ' · ' : '') + r[1] });
        });
      }
      out.forEach(function (o, i) { o.k = (termos.length && !inicio(o.t + ' ' + o.s) ? 1e8 : 0) + (o.o || 0) * 1e5 + i; });
      out.sort(function (x, y) { return x.k - y.k; });
      return out;
    }
    function draw() {
      var fl = b.querySelector('#rflt');
      if (fl) fl.innerHTML = (letras ? '<button data-fl="disc" class="' + (st.soDisc ? 'sel' : '') + '">Só ' + esc(S.me.disciplina) + '</button>' : '') +
        (a.areaCod ? '<button data-fl="area" class="' + (st.soArea ? 'sel' : '') + '">Só área ' + esc(a.areaCod) + '</button>' : '');
      if (fl) [].forEach.call(fl.querySelectorAll('[data-fl]'), function (x) { x.onclick = function () { if (x.dataset.fl === 'disc') st.soDisc = !st.soDisc; else st.soArea = !st.soArea; draw(); }; });
      b.querySelector('#rsel').innerHTML = sel && sel.length ? '<div class="rbox" style="margin-bottom:6px">' + sel.map(function (v) { return '<span class="rchip">' + esc(v) + '</span>'; }).join('') + '</div>' : '';
      var all = lista(), max = 80, h = '';
      all.slice(0, max).forEach(function (o, i) {
        var on = sel ? sel.indexOf(o.v) >= 0 : a.area === o.v;
        h += '<button data-i="' + i + '" class="' + (on ? 'on' : '') + '"><b>' + (on ? '✓ ' : '') + esc(o.t) + '</b>' + (o.s ? '<small>' + esc(o.s) + '</small>' : '') + '</button>';
      });
      if (all.length > max) h += '<p class="small muted" style="padding:8px">Mostrando ' + max + ' de ' + all.length + '. Digite mais para filtrar.</p>';
      var livre = st.q.trim();
      if (livre && (kind !== 'projetos' || a.arm) && !all.some(function (o) { return norm(o.v) === norm(livre); })) h += '<button data-livre="1"><b>Usar "' + esc(livre) + '"</b><small>Não está na lista</small></button>';
      if (!all.length && !livre) h += '<p class="empty">' + (refsOk() ? 'Nada encontrado com esses filtros.' : 'A lista ainda não foi baixada. Conecte à internet uma vez para receber.') + '</p>';
      var L = b.querySelector('#rlist'); L.innerHTML = h;
      [].forEach.call(L.querySelectorAll('[data-i]'), function (x) {
        x.onclick = function () {
          var o = all[+x.dataset.i];
          if (kind === 'area') { a.area = o.v; a.areaCod = o.cod || ''; if (fim) return fim(); save(); closeSheet(); render(); return; }
          var k = sel.indexOf(o.v); if (k >= 0) sel.splice(k, 1); else sel.push(o.v); save(); draw();
        };
      });
      var lv = L.querySelector('[data-livre]');
      if (lv) lv.onclick = function () {
        if (kind === 'area') { a.area = livre; a.areaCod = ''; if (fim) return fim(); save(); closeSheet(); render(); return; }
        if (sel.indexOf(livre) < 0) sel.push(livre.toUpperCase()); save(); draw();
      };
    }
    var qi = b.querySelector('#rq'); qi.oninput = function () { st.q = qi.value; draw(); };
    b.querySelector('#rok').onclick = function () { if (fim) return fim(); closeSheet(); render(); };
    draw(); setTimeout(function () { qi.focus(); }, 50);
  }

  function cardMuro(d) {
    var h = '<div class="card"><div class="card-h"><h2><span class="n">4</span>Muro de terra armada</h2></div><p class="small muted" style="margin-top:0">Toque na atividade que foi feita hoje e preencha.</p>';
    MURO_ATIVS.forEach(function (nome, ti) {
      var linhas = d.atividades.filter(function (a) { return a.tipo === ti + 1; });
      h += '<div class="ativ" style="padding:10px"><div class="ah"><b>' + (ti + 1) + '. ' + esc(nome) + '</b><button class="btn sm" data-mt="' + (ti + 1) + '">＋ Lançar</button></div>';
      linhas.forEach(function (a) { h += muroLinha(a, d); });
      h += '</div>';
    });
    var outras = d.atividades.filter(function (a) { return !a.tipo; });
    h += '<div class="ativ" style="padding:10px"><div class="ah"><b>Outras atividades</b><button class="btn sm" data-mt="0">＋ Lançar</button></div>';
    outras.forEach(function (a) { h += muroLinha(a, d); });
    h += '</div></div>';
    return h;
  }
  function muroLinha(a) {
    return '<div data-a="' + a.uid + '" style="border-top:1px solid var(--line);padding-top:8px;margin-top:8px">' +
      (a.progId ? '<div class="prog">📋 Da programação da semana</div>' : '') +
      (!a.tipo ? '<textarea data-f="desc" placeholder="Descrição da atividade">' + esc(a.desc) + '</textarea>' +
        '<label class="f">Área</label><button class="pick" data-pk="area" data-u="' + a.uid + '">' + (a.area ? esc(a.area) : '<span class="muted">Toque para escolher a área</span>') + '</button>' : '') +
      '<div class="grid2"><div><label class="f">Nº da fiada' + (a.tipo ? ' <b style="color:var(--bad)">*</b>' : '') + '</label><input data-f="fiada" inputmode="numeric" value="' + esc(a.fiada) + '"></div><div><label class="f">Qtd montada</label><input data-f="qtd" value="' + esc(a.qtd) + '"></div>' +
      '<div><label class="f">Data início</label><input type="date" data-f="dataIni" value="' + esc(a.dataIni) + '"></div><div><label class="f">Hora início</label><input type="time" data-f="horaIni" value="' + esc(a.horaIni) + '"></div>' +
      '<div><label class="f">Data término</label><input type="date" data-f="dataFim" value="' + esc(a.dataFim) + '"></div><div><label class="f">Hora término</label><input type="time" data-f="horaFim" value="' + esc(a.horaFim) + '"></div></div>' +
      (a.progId ? '<label class="chk"><input type="checkbox" data-f="concluida"' + (a.concluida ? ' checked' : '') + '> Atividade da programação concluída</label>' : '') +
      photosHtml(a) + '<button class="btn sm danger" style="margin-top:8px" data-dela="' + a.uid + '">Excluir esta linha</button></div>';
  }

  /* ⚡ Cabos ligados hoje (encarregado com "ligação de cabos" no cadastro) */
  function cardLig(d) {
    var L = d.cabosLig || [], duas = L.filter(function (c) { return c.de && c.para; }).length;
    var h = '<div class="card"><div class="card-h"><h2><span class="n">⚡</span>Cabos ligados hoje</h2></div>';
    if (L.length) h += '<div class="clsum">' + L.length + ' cabo(s) marcado(s) · ' + duas + ' ligado(s) nas duas pontas</div>';
    else h += '<p class="empty">Nenhum cabo marcado.</p>';
    L.forEach(function (c, i) {
      h += '<div class="clrow"><div class="clt">' + esc(c.id) + ' <button class="clx" data-cld="' + i + '" aria-label="Tirar">✕</button></div>' +
        '<div class="cls">DE ' + esc(c.deTag || '–') + ' → PARA ' + esc(c.paraTag || '–') + (c.txt ? ' · ' + esc(c.txt) : '') + '</div>' +
        '<div class="cltg"><button data-clt="' + i + '|de" class="' + (c.de ? 'on' : '') + '">' + (c.de ? '✓ ' : '') + 'Ligado no DE</button><button data-clt="' + i + '|para" class="' + (c.para ? 'on' : '') + '">' + (c.para ? '✓ ' : '') + 'Ligado no PARA</button></div></div>';
    });
    h += '<button class="btn ghost block" id="addcl">＋ Marcar cabo ligado</button><p class="small muted" style="margin:8px 0 0">Ao enviar o RDA, os cabos passam para <b>Ligados</b> na lista de cabos, com a data e o seu nome. Cabo que ainda não estava lançado passa a contar como lançado.</p></div>';
    return h;
  }
  function cabosEncLoad(forca) {
    return DB.get('kv', 'cabosEnc').then(function (D) {
      if (D && !forca && D.enc === S.me.nome && Date.now() - (D.ts || 0) < 300000) return D;
      if (!navigator.onLine) { if (D) return D; throw new Error('Sem internet – abra uma vez com internet para baixar a lista de cabos'); }
      return api('cabosEnc', { enc: S.me.nome }, 60000).then(function (r) { r.ts = Date.now(); r.enc = S.me.nome; return DB.put('kv', 'cabosEnc', r).then(function () { return r; }); })
        .catch(function (e) { if (D) return D; throw e; });
    });
  }
  function ligPicker(d) {
    sheet('<h3 style="margin:0 0 4px">⚡ Marcar cabo ligado</h3><p class="small muted" style="margin:0">Carregando a lista de cabos…</p>');
    cabosEncLoad().then(function (D) {
      var marc = {}; (d.cabosLig || []).forEach(function (c) { marc[c.k] = 1; });
      var sel = {}, filtro = 'todos', folha = '', q = '';
      var sit = function (k) { var o = D.st[k] || {}; return o.de && o.pa ? 'lig' : o.de || o.pa ? 'meio' : o.lan ? 'lan' : 'falta'; };
      var rot = { lig: 'LIGADO', meio: 'LIGADO 1 PONTA', lan: 'LANÇADO', falta: 'FALTA LANÇAR' };
      var folhas = {}; D.cabos.forEach(function (c) { folhas[c.fl] = 1; });
      var cnt = function (f) { return D.cabos.filter(function (c) { var s = sit(c.k); return f === 'todos' || (f === 'lig' ? (s === 'lig' || s === 'meio') : s === f); }).length; };
      var b = document.getElementById('sheetbody');
      b.innerHTML = '<h3 style="margin:0 0 4px">⚡ Marcar cabo ligado</h3><p class="small muted" style="margin:0">Procure pela TAG, pelo DE/PARA ou pela folha e toque para marcar.</p>' +
        '<input id="clq" class="clsearch" placeholder="🔍 TAG, DE, PARA…" autocomplete="off">' +
        '<div class="clchips">' + [['todos', 'Todos'], ['falta', 'Falta lançar'], ['lan', 'Lançados'], ['lig', 'Ligados']].map(function (x) { return '<button data-clf="' + x[0] + '" class="' + (x[0] === filtro ? 'on' : '') + '">' + x[1] + ' (' + cnt(x[0]) + ')</button>'; }).join('') + '</div>' +
        '<select id="clfl"><option value="">Todas as folhas</option>' + Object.keys(folhas).map(function (f) { return '<option>' + esc(f) + '</option>'; }).join('') + '</select>' +
        '<div id="cllist" class="cllist"></div><button class="btn orange block" id="clok" style="margin-top:10px">Concluir</button>';
      var desenha = function () {
        var qq = q.toUpperCase().replace(/\s+/g, ''), n = 0, h = '';
        D.cabos.forEach(function (c) {
          if (n >= 60) return;
          var s = sit(c.k);
          if (filtro !== 'todos' && (filtro === 'lig' ? !(s === 'lig' || s === 'meio') : s !== filtro)) return;
          if (folha && c.fl !== folha) return;
          if (qq && (c.id + c.de + c.para + c.fl).toUpperCase().replace(/\s+/g, '').indexOf(qq) < 0) return;
          n++;
          var ja = marc[c.k], on = sel[c.k];
          h += '<button class="clit' + (on ? ' sel' : '') + (ja ? ' ja' : '') + '" data-clk="' + esc(c.k) + '"' + (ja ? ' disabled' : '') + '><span><b>' + esc(c.id) + '</b><small>DE ' + esc(c.de || '–') + ' → ' + esc(c.para || '–') + (c.total ? ' · ' + esc(c.total) + ' m' : '') + '</small></span><span class="st ' + (on || ja ? 'ok' : s) + '">' + (ja ? 'NO RDA' : on ? '✓ MARCADO' : rot[s]) + '</span></button>';
        });
        document.getElementById('cllist').innerHTML = h || '<p class="empty">Nenhum cabo encontrado.</p>';
        if (n >= 60) document.getElementById('cllist').insertAdjacentHTML('beforeend', '<p class="small muted">Mostrando os 60 primeiros. Refine a busca.</p>');
        var k = Object.keys(sel).length; document.getElementById('clok').textContent = k ? 'Concluir (' + k + ' marcado' + (k > 1 ? 's' : '') + ')' : 'Fechar';
        [].forEach.call(document.querySelectorAll('[data-clk]'), function (x) { x.onclick = function () { var k = x.dataset.clk; if (sel[k]) delete sel[k]; else sel[k] = 1; desenha(); }; });
      };
      document.getElementById('clq').oninput = function () { q = this.value; desenha(); };
      document.getElementById('clfl').onchange = function () { folha = this.value; desenha(); };
      [].forEach.call(b.querySelectorAll('[data-clf]'), function (x) { x.onclick = function () { filtro = x.dataset.clf; [].forEach.call(b.querySelectorAll('[data-clf]'), function (y) { y.classList.toggle('on', y === x); }); desenha(); }; });
      document.getElementById('clok').onclick = function () {
        d.cabosLig = d.cabosLig || [];
        D.cabos.forEach(function (c) {
          if (!sel[c.k]) return;
          var o = D.st[c.k] || {};
          d.cabosLig.push({ k: c.k, id: c.id, deTag: c.de, paraTag: c.para, txt: [c.ncond ? c.ncond + ' cond.' : '', c.secao ? c.secao + ' mm²' : ''].filter(String).join(' · '), de: !o.de, para: !o.pa });
        });
        closeSheet(); save(); renderRda();
      };
      desenha();
    }).catch(function (e) { document.getElementById('sheetbody').innerHTML = '<h3>⚡ Marcar cabo ligado</h3><div class="alert bad">' + esc(e.message) + '</div><button class="btn ghost block" onclick="document.getElementById(\'sheet\').classList.add(\'hidden\')">Fechar</button>'; });
  }

  function cardEquip(d) {
    var h = '<div class="card"><div class="card-h"><h2><span class="n">5</span>Equipamentos utilizados</h2></div>';
    if (!d.equipamentos.length) h += '<p class="empty">Nenhum equipamento lançado.</p>';
    d.equipamentos.forEach(function (e, i) {
      h += '<div class="eqrow" data-e="' + i + '"><button class="x" data-dele="' + i + '">✕</button><label class="f" style="margin-top:0">Equipamento</label>' +
        '<div class="ac"><input data-ef="d" value="' + esc(e.d) + '" placeholder="Comece a digitar…" autocomplete="off"><div class="ac-list hidden"></div></div>' +
        '<div class="grid2"><div><label class="f">TAG</label><input data-ef="t" value="' + esc(e.t) + '"></div><div><label class="f">Quant.</label><input data-ef="q" inputmode="numeric" value="' + esc(e.q) + '"></div></div>' +
        '<label class="f">Área</label><input data-ef="a" value="' + esc(e.a) + '"></div>';
    });
    h += '<button class="btn ghost block" id="adde">＋ Adicionar equipamento</button></div>';
    return h;
  }

  function cardParal(d) {
    var h = '<div class="card"><div class="card-h"><h2><span class="n">6</span>' + (d.modelo === 'MURO' ? 'Atividade paralisada' : 'Paralisações e impactos do dia') + '</h2></div>' +
      '<p class="small muted" style="margin-top:0">Use quando alguma atividade programada não foi feita ou foi interrompida (chuva, falta de material, liberação…).</p>';
    d.paralisacoes.forEach(function (x, i) {
      h += '<div class="eqrow" data-pi="' + i + '"><button class="x" data-delp="' + i + '">✕</button><label class="f" style="margin-top:0">Motivo / impacto</label><textarea data-pf="motivo">' + esc(x.motivo) + '</textarea>' +
        (d.modelo !== 'MURO' ? '<label class="f">Atividade afetada</label><input data-pf="ativ" value="' + esc(x.ativ) + '" placeholder="Ex.: montagem de suportes">' : '') +
        '<div class="grid2"><div><label class="f">Hora início</label><input type="time" data-pf="horaIni" value="' + esc(x.horaIni) + '"></div><div><label class="f">Hora término</label><input type="time" data-pf="horaFim" value="' + esc(x.horaFim) + '"></div></div></div>';
    });
    h += '<button class="btn ghost block" id="addpar">＋ Registrar paralisação / impacto</button></div>';
    return h;
  }

  function cardAssin(d) {
    var outro = !!d.preenchidoPor || d.outroOn;
    var opts = d.team.filter(function (t) { return !isMe(t.nome); }).map(function (t) { return t.nome; });
    if (d.preenchidoPor && opts.indexOf(d.preenchidoPor) < 0) opts.unshift(d.preenchidoPor);
    return '<div class="card"><div class="card-h"><h2><span class="n">7</span>' + (outro ? 'Assinatura de quem preencheu' : 'Assinatura do encarregado') + '</h2></div>' +
      '<label class="chk" style="margin:0 0 10px"><input type="checkbox" id="outroOn"' + (outro ? ' checked' : '') + '> Outra pessoa está preenchendo (encarregado de folga)</label>' +
      (outro ? '<label class="f" style="margin-top:0">Quem está preenchendo</label><input id="preench" list="preenchl" value="' + esc(d.preenchidoPor || '') + '" placeholder="Nome de quem preenche"><datalist id="preenchl">' + opts.map(function (n) { return '<option value="' + esc(n) + '">'; }).join('') + '</datalist><div style="height:10px"></div>' : '') +
      '<div class="sigbox" id="sigbox">' + (d.assinatura ? '<img id="sigimg" alt="assinatura">' : '<span class="muted">✍️ Toque aqui para assinar</span>') + '</div></div>';
  }

  /* ---------- eventos ---------- */
  function bindRda() {
    var d = S.draft;
    document.getElementById('dprev').onclick = function () { save(true).then(function () { openDraft(addDays(d.date, -1)); }); };
    document.getElementById('dnext').onclick = function () { if (d.date < today()) save(true).then(function () { openDraft(addDays(d.date, 1)); }); };
    document.getElementById('trocar').onclick = function () { save(true); S.me = null; S.draft = null; DB.del('kv', 'me'); render(); updateBell(); };
    document.getElementById('hist').onclick = showHist;
    document.getElementById('gohe').onclick = function () { save(true); S.view = 'he'; render(); window.scrollTo(0, 0); };
    var gp = document.getElementById('gopunch'); if (gp) gp.onclick = function () { save(true); S.view = 'punch'; render(); window.scrollTo(0, 0); };
    var gr = document.getElementById('gornp'); if (gr) gr.onclick = function () { save(true); S.view = 'rnp'; render(); window.scrollTo(0, 0); };
    var ga = document.getElementById('goarm'); if (ga) ga.onclick = function () { save(true); S.view = 'arm'; render(); window.scrollTo(0, 0); };
    var gs = document.getElementById('gosolda'); if (gs) gs.onclick = function () { save(true); S.view = 'solda'; render(); window.scrollTo(0, 0); loadCat().catch(function () { }); loadSup().catch(function () { }); };
    heResumo(); drawPendentes();
    [].forEach.call(document.querySelectorAll('[data-cover]'), function (bt) {
      bt.onclick = function () {
        var alvo = S.boot.encarregados.filter(function (e) { return e.nome === bt.dataset.cover; })[0]; if (!alvo) return;
        save(true).then(function () { S.cover = { nome: S.me.nome, me: S.me }; S.me = alvo; S.draft = null; openDraft(d.date); window.scrollTo(0, 0); });
      };
    });
    var cv = document.getElementById('covervolta'); if (cv) cv.onclick = function () { save(true).then(function () { S.me = S.cover.me; S.cover = null; S.draft = null; openDraft(d.date); }); };
    document.getElementById('ajuda').onclick = function () { tour(true); };
    document.getElementById('bsave').onclick = function () { save(true).then(function () { toast('Salvo no celular ✓'); }); };
    document.getElementById('bsend').onclick = trySend;

    // clima
    [].forEach.call(document.querySelectorAll('.clima button'), function (b) {
      b.onclick = function () {
        var p = b.dataset.p; d.clima[p] = d.clima[p] === b.dataset.v ? '' : b.dataset.v; save();
        [].forEach.call(document.querySelectorAll('.clima button[data-p="' + p + '"]'), function (x) { x.classList.toggle('sel', d.clima[p] === x.dataset.v); });
        var ch = d.clima.dia === 'CHUVOSO' || d.clima.tarde === 'CHUVOSO' || d.clima.noite === 'CHUVOSO';
        document.getElementById('chuvabox').classList.toggle('hidden', !ch && !d.chuvaIni);
      };
    });
    document.getElementById('cini').onchange = function () { d.chuvaIni = this.value; save(); };
    document.getElementById('cfim').onchange = function () { d.chuvaFim = this.value; save(); };

    // equipe
    [].forEach.call(document.querySelectorAll('[data-s]'), function (b) { b.onclick = function () { pickStatus(+b.dataset.s); }; });
    [].forEach.call(document.querySelectorAll('[data-h]'), function (b) { b.onclick = function () { editHours(+b.dataset.h); }; });
    [].forEach.call(document.querySelectorAll('[data-r]'), function (b) { b.onclick = function () { removePerson(+b.dataset.r); }; });
    document.getElementById('addp').onclick = addPerson;
    document.getElementById('allp').onclick = function () {
      var h = horario(d.date);
      d.team.forEach(function (t) { t.status = 'PRESENTE'; if (!t.custom) { t.inicio = h.ini; t.termino = h.fim; } });
      save(); renderRda(); toast('Todos marcados como presentes');
    };

    fillProg(d);

    // atividades
    var adda = document.getElementById('adda');
    if (adda) adda.onclick = function () { var a = { uid: uid(), desc: '', area: '', qtd: '', fotos: [] }; d.atividades.push(a); save(); renderRda(); focusA(a.uid); };
    [].forEach.call(document.querySelectorAll('[data-mt]'), function (b) {
      b.onclick = function () {
        var t = +b.dataset.mt; var h = horario(d.date);
        var a = { uid: uid(), tipo: t, desc: t ? MURO_ATIVS[t - 1] : '', fiada: '', qtd: '', dataIni: d.date, horaIni: h.ini, dataFim: d.date, horaFim: h.fim, fotos: [] };
        d.atividades.push(a); save(); renderRda(); focusA(a.uid);
      };
    });
    [].forEach.call(document.querySelectorAll('[data-a]'), function (box) {
      var a = d.atividades.filter(function (x) { return x.uid === box.dataset.a; })[0]; if (!a) return;
      [].forEach.call(box.querySelectorAll('[data-f]'), function (inp) {
        var ev = inp.type === 'checkbox' ? 'change' : 'input';
        inp.addEventListener(ev, function () { a[inp.dataset.f] = inp.type === 'checkbox' ? inp.checked : inp.value; save(); });
      });
    });
    [].forEach.call(document.querySelectorAll('[data-pk]'), function (b) {
      b.onclick = function () { var a = d.atividades.filter(function (x) { return x.uid === b.dataset.u; })[0]; if (a) pickRef(b.dataset.pk, a); };
    });
    [].forEach.call(document.querySelectorAll('[data-rmref]'), function (b) {
      b.onclick = function (ev) {
        ev.stopPropagation();
        var a = d.atividades.filter(function (x) { return x.uid === b.dataset.u; })[0]; if (!a) return;
        var k = b.dataset.rmref; a[k] = (a[k] || []).filter(function (v) { return v !== b.dataset.v; }); save(); renderRda();
      };
    });
    [].forEach.call(document.querySelectorAll('[data-dela]'), function (b) {
      b.onclick = function () {
        if (!confirm('Excluir esta atividade e as fotos dela?')) return;
        d.atividades = d.atividades.filter(function (a) { return a.uid !== b.dataset.dela; }); save(); renderRda();
      };
    });
    [].forEach.call(document.querySelectorAll('.ph[data-pid]'), function (el) {
      DB.get('photos', el.dataset.pid).then(function (p) { if (p) el.querySelector('img').src = p.thumb || p.data; });
      el.querySelector('img').onclick = function () { DB.get('photos', el.dataset.pid).then(function (p) { if (p) sheet('<img src="' + p.data + '" style="width:100%;border-radius:10px"><button class="btn block" style="margin-top:10px" onclick="document.getElementById(\'sheet\').classList.add(\'hidden\')">Fechar</button>'); }); };
    });
    [].forEach.call(document.querySelectorAll('[data-delph]'), function (b) {
      b.onclick = function () {
        if (!confirm('Excluir esta foto?')) return;
        d.atividades.forEach(function (a) { a.fotos = (a.fotos || []).filter(function (x) { return x !== b.dataset.delph; }); });
        save(); renderRda();
      };
    });
    [].forEach.call(document.querySelectorAll('[data-cam],[data-gal]'), function (inp) {
      inp.onchange = function () { addPhotos(inp.dataset.cam || inp.dataset.gal, inp.files, !!inp.dataset.cam); inp.value = ''; };
    });

    // cabos ligados hoje
    var acl = document.getElementById('addcl'); if (acl) acl.onclick = function () { ligPicker(d); };
    [].forEach.call(document.querySelectorAll('[data-cld]'), function (b) { b.onclick = function () { d.cabosLig.splice(+b.dataset.cld, 1); save(); renderRda(); }; });
    [].forEach.call(document.querySelectorAll('[data-clt]'), function (b) { b.onclick = function () { var a = b.dataset.clt.split('|'), c = d.cabosLig[+a[0]]; c[a[1]] = !c[a[1]]; save(); renderRda(); }; });
    // equipamentos
    document.getElementById('adde').onclick = function () { d.equipamentos.push({ d: '', t: '', q: '1', a: '' }); save(); renderRda(); var r = document.querySelectorAll('[data-e]'); var last = r[r.length - 1]; if (last) { last.scrollIntoView({ block: 'center' }); last.querySelector('input').focus(); } };
    [].forEach.call(document.querySelectorAll('[data-e]'), function (box) {
      var e = d.equipamentos[+box.dataset.e];
      [].forEach.call(box.querySelectorAll('[data-ef]'), function (inp) { inp.addEventListener('input', function () { e[inp.dataset.ef] = inp.value; save(); }); });
      autocomplete(box.querySelector('[data-ef="d"]'), box.querySelector('.ac-list'), function (it) { e.d = it.d; e.t = it.t; box.querySelector('[data-ef="d"]').value = it.d; box.querySelector('[data-ef="t"]').value = it.t; save(); });
    });
    [].forEach.call(document.querySelectorAll('[data-dele]'), function (b) { b.onclick = function () { d.equipamentos.splice(+b.dataset.dele, 1); save(); renderRda(); }; });

    // paralisações
    document.getElementById('addpar').onclick = function () { d.paralisacoes.push({ motivo: '', ativ: '', dataIni: d.date, horaIni: '', dataFim: d.date, horaFim: '' }); save(); renderRda(); var r = document.querySelectorAll('[data-pi]'); var l = r[r.length - 1]; if (l) { l.scrollIntoView({ block: 'center' }); l.querySelector('textarea').focus(); } };
    [].forEach.call(document.querySelectorAll('[data-pi]'), function (box) {
      var x = d.paralisacoes[+box.dataset.pi];
      [].forEach.call(box.querySelectorAll('[data-pf]'), function (inp) { inp.addEventListener('input', function () { x[inp.dataset.pf] = inp.value; save(); }); inp.addEventListener('change', function () { x[inp.dataset.pf] = inp.value; save(); }); });
    });
    [].forEach.call(document.querySelectorAll('[data-delp]'), function (b) { b.onclick = function () { d.paralisacoes.splice(+b.dataset.delp, 1); save(); renderRda(); }; });

    // assinatura
    document.getElementById('sigbox').onclick = signature;
    document.getElementById('outroOn').onchange = function () { d.outroOn = this.checked; if (!this.checked) d.preenchidoPor = ''; save(); renderRda(); };
    var pe = document.getElementById('preench'); if (pe) pe.oninput = function () { d.preenchidoPor = this.value.trim(); save(); };
    if (d.assinatura) DB.get('photos', d.assinatura).then(function (p) { var i = document.getElementById('sigimg'); if (p && i) i.src = p.data; });
  }
  function focusA(id) { setTimeout(function () { var x = document.querySelector('[data-a="' + id + '"]'); if (x) { x.scrollIntoView({ behavior: 'smooth', block: 'center' }); var t = x.querySelector('textarea,input'); if (t) t.focus(); } }, 60); }

  function pickStatus(i) {
    var d = S.draft, t = d.team[i];
    var b = sheet('<h3>' + esc(t.nome) + '</h3><div class="stgrid">' + statusList().map(function (s) { return '<button data-v="' + esc(s.s) + '" style="background:' + s.c + '" class="' + (s.s === t.status ? 'cur' : '') + '">' + esc(s.s) + '</button>'; }).join('') + '</div>');
    [].forEach.call(b.querySelectorAll('button[data-v]'), function (x) {
      x.onclick = function () {
        t.status = x.dataset.v; var w = stInfo(t.status).w, h = horario(d.date);
        if (w) { if (!t.inicio) { t.inicio = h.ini; t.termino = h.fim; t.custom = false; } } else { t.inicio = ''; t.termino = ''; t.custom = false; }
        save(); closeSheet(); renderRda();
      };
    });
  }
  function editHours(i) {
    var d = S.draft, t = d.team[i], h = horario(d.date);
    var b = sheet('<h3>Horário · ' + esc(t.nome) + '</h3><p class="small muted">Padrão do dia: ' + h.ini + ' às ' + h.fim + '</p><div class="row"><div><label class="f">Início</label><input type="time" id="hi" value="' + esc(t.inicio) + '"></div><div><label class="f">Término</label><input type="time" id="hf" value="' + esc(t.termino) + '"></div></div>' +
      '<label class="chk"><input type="checkbox" id="hall"> Aplicar para todos os presentes</label>' +
      '<div class="row" style="margin-top:14px"><button class="btn ghost" id="hpad">Voltar ao padrão</button><button class="btn" id="hok">Confirmar</button></div>');
    b.querySelector('#hpad').onclick = function () { b.querySelector('#hi').value = h.ini; b.querySelector('#hf').value = h.fim; };
    b.querySelector('#hok').onclick = function () {
      var ini = b.querySelector('#hi').value, fim = b.querySelector('#hf').value, all = b.querySelector('#hall').checked;
      (all ? d.team.filter(function (x) { return stInfo(x.status).w; }) : [t]).forEach(function (x) { x.inicio = ini; x.termino = fim; x.custom = !(ini === h.ini && fim === h.fim); });
      save(); closeSheet(); renderRda();
    };
  }
  function teamOp(changes) { return enqueue({ type: 'team', enc: dono(), changes: changes }).then(function () { if (navigator.onLine) sync(); }); }
  function removePerson(i) {
    var d = S.draft, t = d.team[i];
    if (!confirm('Remover ' + t.nome + ' da sua equipe?\nEla(e) fica como "SEM EQUIPE" até alguém adicionar.')) return;
    d.team.splice(i, 1); save();
    applyTeamChanges(dono(), [{ op: 'remove', chapa: t.chapa }]); DB.put('kv', 'boot', S.boot);
    teamOp([{ op: 'remove', chapa: t.chapa }]); renderRda();
  }
  function addPerson() {
    var d = S.draft;
    var b = sheet('<h3>Adicionar pessoa à equipe</h3><div class="search"><input id="pq" placeholder="Nome ou chapa"></div><div class="namelist" id="pl"></div>');
    var inp = b.querySelector('#pq');
    function draw() {
      var f = norm(inp.value);
      var list = S.boot.efetivo.filter(function (p) { return p.enc !== dono() && (!f || norm(p.nome).indexOf(f) >= 0 || p.chapa.indexOf(f) >= 0); });
      list.sort(function (a, b) { return (a.enc === 'SEM EQUIPE' ? 0 : 1) - (b.enc === 'SEM EQUIPE' ? 0 : 1) || a.nome.localeCompare(b.nome); });
      b.querySelector('#pl').innerHTML = list.slice(0, 40).map(function (p) {
        return '<button data-c="' + esc(p.chapa) + '"><span><b>' + esc(p.nome) + '</b><small>' + esc(p.chapa) + ' · ' + esc(p.funcao) + '<br>Equipe atual: ' + esc(p.enc) + '</small></span><span class="tag">＋</span></button>';
      }).join('') || '<p class="empty">Ninguém encontrado</p>';
      [].forEach.call(b.querySelectorAll('#pl button'), function (x) {
        x.onclick = function () {
          var p = S.boot.efetivo.filter(function (e) { return e.chapa === x.dataset.c; })[0];
          if (p.enc !== 'SEM EQUIPE' && !confirm(p.nome + ' está na equipe de ' + p.enc + '.\nTransferir para a sua equipe?')) return;
          var h = horario(d.date);
          d.team.push({ chapa: p.chapa, nome: p.nome, funcao: p.funcao, status: 'PRESENTE', inicio: h.ini, termino: h.fim, custom: false });
          save(); applyTeamChanges(dono(), [{ op: 'add', chapa: p.chapa }]); DB.put('kv', 'boot', S.boot);
          teamOp([{ op: 'add', chapa: p.chapa }]); closeSheet(); renderRda(); toast(p.nome.split(' ')[0] + ' entrou na sua equipe');
        };
      });
    }
    inp.oninput = draw; draw(); setTimeout(function () { inp.focus(); }, 100);
  }

  function autocomplete(inp, listEl, onPick) {
    function draw() {
      var f = norm(inp.value).trim();
      var eq = (S.boot.equipamentos || []);
      if (!f || !eq.length) { listEl.classList.add('hidden'); return; }
      var words = f.split(/\s+/);
      var m = eq.filter(function (e) { var s = norm(e.d + ' ' + e.t + ' ' + (e.p || '')); return words.every(function (w) { return s.indexOf(w) >= 0; }); }).slice(0, 12);
      if (!m.length) { listEl.classList.add('hidden'); return; }
      listEl.innerHTML = m.map(function (e, i) { return '<button type="button" data-i="' + i + '">' + esc(e.d) + '<small>' + esc([e.t, e.p].filter(Boolean).join(' · ')) + '</small></button>'; }).join('');
      listEl.classList.remove('hidden');
      [].forEach.call(listEl.querySelectorAll('button'), function (b) { b.onmousedown = b.ontouchstart = function (ev) { ev.preventDefault(); onPick(m[+b.dataset.i]); listEl.classList.add('hidden'); }; });
    }
    inp.addEventListener('input', draw);
    inp.addEventListener('focus', draw);
    inp.addEventListener('blur', function () { setTimeout(function () { listEl.classList.add('hidden'); }, 200); });
  }

  /* ---------- fotos (com carimbo de data/hora) ---------- */
  function addPhotos(aid, files, fromCam) {
    var d = S.draft; var a = d.atividades.filter(function (x) { return x.uid === aid; })[0]; if (!a || !files || !files.length) return;
    toast('Processando foto…', 1500);
    var arr = [].slice.call(files);
    arr.reduce(function (c, f) {
      return c.then(function () {
        var taken = fromCam ? new Date() : new Date(f.lastModified || Date.now());
        return stampPhoto(f, taken, d).then(function (res) {
          var id = 'ph_' + uid();
          a.fotos = a.fotos || []; a.fotos.push(id);
          return DB.put('photos', id, { data: res.data, thumb: res.thumb, takenAt: fmtDT(taken), rda: d.id });
        });
      });
    }, Promise.resolve()).then(function () { save(true); renderRda(); focusA(aid); }).catch(function (e) { alert('Não foi possível ler a foto: ' + e.message); });
  }
  function fmtDT(dt) { return p2(dt.getDate()) + '/' + p2(dt.getMonth() + 1) + '/' + dt.getFullYear() + ' ' + p2(dt.getHours()) + ':' + p2(dt.getMinutes()); }
  function loadImg(file) {
    return new Promise(function (res, rej) {
      var url = URL.createObjectURL(file), im = new Image();
      im.onload = function () { res(im); }; im.onerror = function () { rej(new Error('formato não suportado')); }; im.src = url;
    });
  }
  function stampPhoto(file, taken, d) {
    return loadImg(file).then(function (im) {
      var max = 1600, w = im.naturalWidth, h = im.naturalHeight, k = Math.min(1, max / Math.max(w, h));
      w = Math.round(w * k); h = Math.round(h * k);
      var c = document.createElement('canvas'); c.width = w; c.height = h; var x = c.getContext('2d');
      x.drawImage(im, 0, 0, w, h);
      var fs = Math.max(16, Math.round(w / 34)), pad = Math.round(fs * .5);
      var l1 = fmtDT(taken); // só data e hora na foto
      x.font = 'bold ' + fs + 'px Arial'; var tw = x.measureText(l1).width;
      var bh = fs + pad * 2;
      x.fillStyle = 'rgba(0,0,0,.55)'; x.fillRect(0, h - bh, tw + pad * 2, bh);
      x.fillStyle = '#ffd400'; x.fillText(l1, pad, h - pad * 1.15);
      var data = c.toDataURL('image/jpeg', .78);
      var t = document.createElement('canvas'), tk = 200 / Math.max(w, h); t.width = Math.round(w * tk); t.height = Math.round(h * tk);
      t.getContext('2d').drawImage(c, 0, 0, t.width, t.height);
      return { data: data, thumb: t.toDataURL('image/jpeg', .7) };
    });
  }

  /* ---------- assinatura ---------- */
  function signature() {
    var d = S.draft;
    sigPad(function (dataUrl) {
      var id = 'sig_' + uid();
      return DB.put('photos', id, { data: dataUrl, takenAt: fmtDT(new Date()), rda: d.id }).then(function () { d.assinatura = id; save(true); closeSheet(); renderRda(); });
    });
  }
  var SIG_FONTS = [["'Dancing Script', cursive", 'Clássica'], ["'Great Vibes', 'Snell Roundhand', cursive", 'Elegante'], ["'Caveat', 'Bradley Hand', cursive", 'Manuscrita']];
  function sigPad(onOk) {
    var nomeSug = S.me ? S.me.nome.split(' ').slice(0, 2).join(' ').toLowerCase().replace(/(^|\s)\S/g, function (c) { return c.toUpperCase(); }) : '';
    var b = sheet('<h3>Assinatura</h3><div class="tabs" id="sigtabs"><button data-m="d" class="sel">✍️ Desenhar</button><button data-m="t">🔤 Digitar</button><button data-m="u">🖼️ Enviar foto</button></div>' +
      '<div id="sm-d"><canvas class="sigpad" id="pad"></canvas><p class="small muted">Assine com o dedo dentro do quadro.</p></div>' +
      '<div id="sm-t" class="hidden"><label class="f" style="margin-top:0">Seu nome</label><input id="signame" value="' + esc(nomeSug) + '"><div id="sigstyles" style="margin-top:10px"></div></div>' +
      '<div id="sm-u" class="hidden"><label class="btn ghost block">📷 Escolher foto da assinatura<input type="file" accept="image/*" id="sigfile" class="hidden"></label><p class="small muted">Assine num papel branco, tire a foto bem de perto e escolha aqui.</p><canvas id="sigprev" style="width:100%;height:140px;border:1.5px solid var(--line);border-radius:12px;background:#fff;margin-top:8px"></canvas></div>' +
      '<div class="row" style="margin-top:12px"><button class="btn ghost" id="sclr">Limpar</button><button class="btn" id="sok">Confirmar</button></div>');
    var mode = 'd', estilo = 0, upData = null;
    var cv = b.querySelector('#pad'), r = cv.getBoundingClientRect(), dpr = window.devicePixelRatio || 1;
    cv.width = r.width * dpr; cv.height = r.height * dpr;
    var x = cv.getContext('2d'); x.scale(dpr, dpr); x.lineWidth = 2.6; x.lineCap = 'round'; x.lineJoin = 'round'; x.strokeStyle = '#0b2a8b';
    var drawing = false, drawn = false, last = null;
    function pt(e) { var rr = cv.getBoundingClientRect(); return { x: e.clientX - rr.left, y: e.clientY - rr.top }; }
    cv.onpointerdown = function (e) { drawing = true; last = pt(e); cv.setPointerCapture(e.pointerId); };
    cv.onpointermove = function (e) { if (!drawing) return; var p = pt(e); x.beginPath(); x.moveTo(last.x, last.y); x.lineTo(p.x, p.y); x.stroke(); last = p; drawn = true; };
    cv.onpointerup = cv.onpointercancel = function () { drawing = false; };
    function drawStyles() {
      var nm = b.querySelector('#signame').value.trim() || 'Assinatura';
      b.querySelector('#sigstyles').innerHTML = SIG_FONTS.map(function (f, i) {
        return '<button data-st="' + i + '" style="display:block;width:100%;text-align:left;border:2px solid ' + (i === estilo ? 'var(--navy)' : 'var(--line)') + ';border-radius:12px;background:#fff;padding:8px 14px;margin-bottom:8px;color:#0b2a8b;font-size:34px;font-family:' + f[0].replace(/"/g, '') + '">' + esc(nm) + '<small style="display:block;font:12px system-ui;color:#5d6878">' + f[1] + '</small></button>';
      }).join('');
      [].forEach.call(b.querySelectorAll('[data-st]'), function (bt) { bt.onclick = function () { estilo = +bt.dataset.st; drawStyles(); }; });
    }
    b.querySelector('#signame').oninput = drawStyles;
    if (document.fonts && document.fonts.load) SIG_FONTS.forEach(function (f) { document.fonts.load('40px ' + f[0]).then(function () { if (mode === 't') drawStyles(); }).catch(function () { }); });
    [].forEach.call(b.querySelectorAll('#sigtabs button'), function (bt) {
      bt.onclick = function () {
        mode = bt.dataset.m;
        [].forEach.call(b.querySelectorAll('#sigtabs button'), function (o) { o.classList.toggle('sel', o === bt); });
        ['d', 't', 'u'].forEach(function (m) { b.querySelector('#sm-' + m).classList.toggle('hidden', m !== mode); });
        if (mode === 't') drawStyles();
      };
    });
    b.querySelector('#sigfile').onchange = function () {
      var f = this.files[0]; if (!f) return;
      loadImg(f).then(function (im) {
        var w = 900, h = Math.round(w * im.naturalHeight / im.naturalWidth); if (h > 450) { h = 450; w = Math.round(h * im.naturalWidth / im.naturalHeight); }
        var c = document.createElement('canvas'); c.width = w; c.height = h; var cx = c.getContext('2d');
        cx.fillStyle = '#fff'; cx.fillRect(0, 0, w, h); cx.drawImage(im, 0, 0, w, h);
        // deixa o fundo claro transparente (fica bonito no PDF)
        var id = cx.getImageData(0, 0, w, h), dd = id.data;
        for (var i = 0; i < dd.length; i += 4) { var l = (dd[i] + dd[i + 1] + dd[i + 2]) / 3; if (l > 175) dd[i + 3] = 0; else { dd[i] = Math.min(dd[i], 40); dd[i + 1] = Math.min(dd[i + 1], 50); dd[i + 2] = Math.max(dd[i + 2], 110); } }
        cx.putImageData(id, 0, 0);
        upData = c.toDataURL('image/png');
        var pv = b.querySelector('#sigprev'), pr = pv.getBoundingClientRect(); pv.width = pr.width * dpr; pv.height = pr.height * dpr;
        var px = pv.getContext('2d'), k = Math.min(pv.width / w, pv.height / h); px.drawImage(c, (pv.width - w * k) / 2, (pv.height - h * k) / 2, w * k, h * k);
      }).catch(function () { toast('Não consegui ler a foto'); });
    };
    b.querySelector('#sclr').onclick = function () {
      if (mode === 'd') { x.clearRect(0, 0, cv.width, cv.height); drawn = false; }
      else if (mode === 'u') { upData = null; var pv = b.querySelector('#sigprev'); pv.getContext('2d').clearRect(0, 0, pv.width, pv.height); }
      else { b.querySelector('#signame').value = ''; drawStyles(); }
    };
    b.querySelector('#sok').onclick = function () {
      if (mode === 'd') { if (!drawn) { toast('Assine no quadro'); return; } return onOk(cv.toDataURL('image/png')); }
      if (mode === 'u') { if (!upData) { toast('Escolha a foto da assinatura'); return; } return onOk(upData); }
      var nm = b.querySelector('#signame').value.trim(); if (!nm) { toast('Digite seu nome'); return; }
      var c = document.createElement('canvas'); c.width = 900; c.height = 260; var cx = c.getContext('2d');
      var fs = 120; cx.font = fs + 'px ' + SIG_FONTS[estilo][0];
      while (cx.measureText(nm).width > 840 && fs > 40) { fs -= 6; cx.font = fs + 'px ' + SIG_FONTS[estilo][0]; }
      cx.fillStyle = '#0b2a8b'; cx.textBaseline = 'middle'; cx.textAlign = 'center'; cx.fillText(nm, 450, 135);
      onOk(c.toDataURL('image/png'));
    };
  }

  /* ---------- envio ---------- */
  /* ---------- relatório de montagem de armação ---------- */
  // kg/m das barras de aço (NBR 7480)
  var BITOLAS = [['4.2', 0.109], ['5.0', 0.154], ['6.3', 0.245], ['8.0', 0.395], ['10.0', 0.617], ['12.5', 0.963], ['16.0', 1.578], ['20.0', 2.466], ['22.0', 2.984], ['25.0', 3.853], ['32.0', 6.313], ['40.0', 9.865]];
  function numBr(v) { var n = Number(String(v == null ? '' : v).replace(/\s/g, '').replace(',', '.')); return isNaN(n) ? 0 : n; }
  function kgm(b) { var x = BITOLAS.filter(function (k) { return k[0] === String(b); })[0]; return x ? x[1] : 0; }
  function pesoCalc(x) { var q = numBr(x.qtd), c = numBr(x.comp), k = kgm(x.bitola); return q && c && k ? Math.round(q * c / 100 * k * 100) / 100 : ''; }
  function armLinhas(d) { return (d.armacao || []).filter(function (x) { return x.area || x.posicao || x.qtd || x.bitola || x.comp || x.peso || (x.projetos || []).length; }); }
  function armTotal(d) { return armLinhas(d).reduce(function (t, x) { return t + numBr(x.peso); }, 0); }
  function armResumo(d) { var n = armLinhas(d).length; return n ? n + ' linha(s) · ' + fmtN(armTotal(d)) + ' kg' : 'Lançar a montagem de armação do dia'; }
  function projRev(v) { var r = ((S.refs && S.refs.proj) || []).filter(function (p) { return p[0] === v; })[0]; return r && r[2] !== '' && r[2] != null ? v + ' REV ' + r[2] : v; }
  function renderArm() {
    var d = S.draft; d.armacao = d.armacao || [];
    if (!d.armacao.length) d.armacao.push({ uid: uid(), arm: true, area: '', areaCod: '', posicao: '', qtd: '', bitola: '', comp: '', peso: '', pesoManual: false, projetos: [], projeto: '' });
    d.armacao.forEach(function (x) { x.projeto = (x.projetos || []).map(projRev).join(' / '); });
    var h = '<div class="rdahead"><div class="num">MONTAGEM DE ARMAÇÃO</div><div class="who">' + esc(S.me.nome) + '</div><div class="meta">' + br(d.date) + ' · ' + esc(d.numero) + (S.me.colab ? ' · <span id="stbadge">' + stateLabel(d) + '</span>' : ' · Supervisor: ' + esc(d.supervisor)) + '</div></div>' +
      '<p class="small muted" style="margin:0 0 10px">Comprimento em <b>centímetros</b> (ex.: 230 = 2,30 m). O peso é calculado pela bitola; se precisar, corrija.</p>';
    d.armacao.forEach(function (x, i) {
      h += '<div class="ativ" data-x="' + x.uid + '"><div class="ah"><b>Linha ' + (i + 1) + '</b><span><button class="btn sm ghost" data-dup="' + x.uid + '">Duplicar</button> <button class="btn sm danger" data-delx="' + x.uid + '">Excluir</button></span></div>' +
        '<label class="f" style="margin-top:0">Área / local da montagem</label><button class="pick" data-xpk="area" data-u="' + x.uid + '">' + (x.area ? esc(x.area) : '<span class="muted">Toque para escolher</span>') + '</button>' +
        '<div class="grid2"><div><label class="f">Posição</label><input data-xf="posicao" value="' + esc(x.posicao) + '" placeholder="Ex.: N1" autocapitalize="characters"></div>' +
        '<div><label class="f">Quant/pç</label><input data-xf="qtd" inputmode="numeric" value="' + esc(x.qtd) + '"></div>' +
        '<div><label class="f">Bitola Ø (mm)</label><select data-xf="bitola"><option value="">–</option>' + BITOLAS.map(function (b) { return '<option value="' + b[0] + '"' + (String(x.bitola) === b[0] ? ' selected' : '') + '>Ø ' + b[0].replace('.', ',') + '</option>'; }).join('') + '</select></div>' +
        '<div><label class="f">Comprimento (cm)</label><input data-xf="comp" inputmode="decimal" value="' + esc(x.comp) + '" placeholder="Ex.: 230"></div></div>' +
        '<label class="f">Peso (kg) <span class="muted small" data-pinfo>' + (x.pesoManual ? '· digitado' : '· calculado') + '</span></label><div style="display:flex;gap:8px"><input data-xf="peso" inputmode="decimal" value="' + esc(String(x.peso).replace('.', ',')) + '" style="flex:1"><button class="btn sm ghost" data-recalc="' + x.uid + '"' + (x.pesoManual ? '' : ' style="display:none"') + '>↺ Calcular</button></div>' +
        '<label class="f">Nº do projeto e revisão</label><div class="rbox">' + (x.projetos || []).map(function (v) { return '<span class="rchip">' + esc(projRev(v)) + '<button data-xrm="' + x.uid + '" data-v="' + esc(v) + '">✕</button></span>'; }).join('') + '<button class="pick sm" data-xpk="projetos" data-u="' + x.uid + '">＋ Projeto</button></div></div>';
    });
    h += '<button class="btn ghost block" id="addx">＋ Adicionar linha</button>' +
      '<div class="card" style="margin-top:12px"><b>Total: <span id="armtot">' + fmtN(armTotal(d)) + '</span> kg</b> · ' + armLinhas(d).length + ' linha(s)</div>' +
      (S.me.colab ? formBar() : '<div class="bottombar"><button class="btn ghost" id="armvolta">‹ Voltar ao RDA</button></div>');
    $app.innerHTML = h;
    var achar = function (u) { return d.armacao.filter(function (x) { return x.uid === u; })[0]; };
    if (S.me.colab) formBind(); else document.getElementById('armvolta').onclick = function () { save(true); S.view = null; render(); window.scrollTo(0, 0); };
    document.getElementById('addx').onclick = function () {
      var ant = d.armacao[d.armacao.length - 1] || {};
      d.armacao.push({ uid: uid(), arm: true, area: ant.area || '', areaCod: ant.areaCod || '', posicao: '', qtd: '', bitola: '', comp: '', peso: '', pesoManual: false, projetos: (ant.projetos || []).slice(), projeto: '' });
      save(); renderArm(); var l = document.querySelectorAll('[data-x]'); l[l.length - 1].scrollIntoView({ behavior: 'smooth', block: 'center' });
    };
    [].forEach.call(document.querySelectorAll('[data-dup]'), function (b) { b.onclick = function () { var x = achar(b.dataset.dup), c = JSON.parse(JSON.stringify(x)); c.uid = uid(); d.armacao.splice(d.armacao.indexOf(x) + 1, 0, c); save(); renderArm(); }; });
    [].forEach.call(document.querySelectorAll('[data-delx]'), function (b) { b.onclick = function () { if (!confirm('Excluir esta linha?')) return; var x = achar(b.dataset.delx); d.armacao.splice(d.armacao.indexOf(x), 1); save(); renderArm(); }; });
    [].forEach.call(document.querySelectorAll('[data-xpk]'), function (b) { b.onclick = function () { var x = achar(b.dataset.u); x.arm = true; pickRef(b.dataset.xpk, x); }; });
    [].forEach.call(document.querySelectorAll('[data-xrm]'), function (b) { b.onclick = function () { var x = achar(b.dataset.xrm); x.projetos = (x.projetos || []).filter(function (v) { return v !== b.dataset.v; }); save(); renderArm(); }; });
    [].forEach.call(document.querySelectorAll('[data-recalc]'), function (b) { b.onclick = function () { var x = achar(b.dataset.recalc); x.pesoManual = false; x.peso = pesoCalc(x); save(); renderArm(); }; });
    [].forEach.call(document.querySelectorAll('[data-xf]'), function (inp) {
      var box = inp.closest('[data-x]'), x = achar(box.dataset.x);
      var ev = inp.tagName === 'SELECT' ? 'onchange' : 'oninput';
      inp[ev] = function () {
        var f = inp.dataset.xf, v = inp.value;
        if (f === 'posicao') v = v.toUpperCase();
        if (f === 'peso') { x.peso = v.replace(',', '.'); x.pesoManual = v.trim() !== ''; box.querySelector('[data-pinfo]').textContent = x.pesoManual ? '· digitado' : '· calculado'; box.querySelector('[data-recalc]').style.display = x.pesoManual ? '' : 'none'; }
        else { x[f] = v; if (!x.pesoManual) { x.peso = pesoCalc(x); box.querySelector('[data-xf="peso"]').value = String(x.peso).replace('.', ','); } }
        document.getElementById('armtot').textContent = fmtN(armTotal(d));
        save();
      };
    });
  }

  /* ---------------- 🔥 solda de juntas (tubulação) ---------------- */
  var SIT_J = [['PONTEADA', 'Ponteada', '#1565c0'], ['RAIZ', 'Raiz', '#f9a825'], ['SOLDADA', 'Soldada', '#1e8e3e']];
  var SIT_RK = { PONTEADA: 1, RAIZ: 2, SOLDADA: 3 };
  function loadCat() {
    if (S.cat) return Promise.resolve(S.cat);
    return fetch('juntas.json').then(function (r) { if (!r.ok) throw new Error('sem catálogo'); return r.json(); })
      .then(function (c) { S.cat = c; DB.put('kv', 'juntasCat', c); return c; })
      .catch(function () { return DB.get('kv', 'juntasCat').then(function (c) { if (!c) throw new Error('Catálogo de juntas indisponível sem internet'); S.cat = c; return c; }); });
  }
  var SIT_S = [['PONTEADO', 'Ponteado', '#1565c0'], ['SOLDADO', 'Soldado', '#1e8e3e']];
  function loadSup() {
    if (S.supCat) return Promise.resolve(S.supCat);
    return fetch('suportes.json').then(function (r) { if (!r.ok) throw new Error('sem catálogo'); return r.json(); })
      .then(function (c) { S.supCat = c; DB.put('kv', 'supCat', c); return c; })
      .catch(function () { return DB.get('kv', 'supCat').then(function (c) { if (!c) throw new Error('Lista de suportes indisponível sem internet'); S.supCat = c; return c; }); });
  }
  // busca no caderno de suportes: escolhe a área, procura o número e marca os feitos hoje
  function supBusca() {
    loadSup().then(function (c) {
      var d = S.draft, ja = {}, sel = {}; (d.suportes || []).forEach(function (x) { ja[x.tag] = 1; });
      var feitos = (S.boot && S.boot.suportes) || {}, areas = Object.keys(c.areas).sort(), area = S.supArea || areas[0], q = '';
      var b = sheet('<h3>🔩 Suportes</h3><p class="small muted" style="margin:-4px 0 8px">Lista dos cadernos de suportes. Toque nos suportes feitos hoje.</p>' +
        '<select id="sar">' + areas.map(function (a) { return '<option value="' + a + '"' + (a === area ? ' selected' : '') + '>' + a + ' – ' + esc(c.areas[a]) + '</option>'; }).join('') + '</select>' +
        '<div class="search" style="margin-top:8px"><input id="sq" inputmode="numeric" placeholder="Número do suporte (ex.: 30)"></div>' +
        '<p class="small" style="margin:6px 0">Situação em cada número: azul = já ponteado · verde = já soldado</p>' +
        '<div id="sgr" style="display:grid;grid-template-columns:repeat(auto-fill,minmax(64px,1fr));gap:6px;max-height:42vh;overflow:auto"></div>' +
        '<label class="f">Situação dos marcados</label><div class="seg" style="display:flex;gap:6px" id="ssit">' + SIT_S.map(function (st, i) { return '<button class="btn sm' + (i ? '' : ' ghost') + '" data-v="' + st[0] + '" style="flex:1">' + st[1] + '</button>'; }).join('') + '</div>' +
        '<button class="btn block" id="sok" style="margin-top:12px;background:#5d4037;border-color:#5d4037" disabled>Adicionar suportes marcados</button><button class="btn block ghost" id="scanc" style="margin-top:8px">Cancelar</button>');
      var sit = 'SOLDADO';
      var des = function () {
        var nq = q.replace(/\D/g, '');
        var ls = c.sup.filter(function (x) { return x.area === area && (!nq || String(+x.tag.slice(-4)).indexOf(String(+nq)) === 0 || x.tag.slice(-4).indexOf(nq) >= 0); }).sort(function (x, y) { return x.tag < y.tag ? -1 : 1; });
        b.querySelector('#sgr').innerHTML = ls.map(function (x) {
          var f = feitos[x.tag], cor = f ? (f[0] === 'SOLDADO' ? '#1e8e3e' : '#1565c0') : '#fff', on = sel[x.tag];
          return '<button data-st="' + x.tag + '" style="height:46px;border-radius:12px;font-weight:800;border:3px solid ' + (on ? '#ff6d00' : cor === '#fff' ? '#5d4037' : cor) + ';background:' + cor + ';color:' + (cor === '#fff' ? '#3e2723' : '#fff') + ';' + (ja[x.tag] ? 'opacity:.35' : '') + '">' + x.tag.slice(-4) + (on ? ' ✓' : '') + '</button>';
        }).join('') || '<p class="empty">Nenhum suporte com esse número.</p>';
        [].forEach.call(b.querySelectorAll('[data-st]'), function (bt) { bt.onclick = function () { var t = bt.dataset.st; if (ja[t]) return toast('Já está na lista de hoje', 2000); if (sel[t]) delete sel[t]; else sel[t] = 1; des(); }; });
        var n = Object.keys(sel).length, ok = b.querySelector('#sok'); ok.disabled = !n; ok.textContent = n ? 'Adicionar ' + n + ' suporte(s)' : 'Adicionar suportes marcados';
      };
      des();
      b.querySelector('#sar').onchange = function () { area = S.supArea = this.value; des(); };
      b.querySelector('#sq').oninput = function () { q = this.value; des(); };
      [].forEach.call(b.querySelectorAll('#ssit [data-v]'), function (bt) { bt.onclick = function () { sit = bt.dataset.v; [].forEach.call(b.querySelectorAll('#ssit [data-v]'), function (o) { o.classList.toggle('ghost', o !== bt); }); }; });
      b.querySelector('#scanc').onclick = closeSheet;
      b.querySelector('#sok').onclick = function () {
        d.suportes = d.suportes || [];
        c.sup.filter(function (x) { return sel[x.tag]; }).forEach(function (x) { d.suportes.push({ uid: uid(), area: x.area, doc: x.doc, rev: x.rev, fl: x.fl, tag: x.tag, sit: sit, soldador: S.ultSoldador || '' }); });
        d.suportes.sort(function (a, z) { return a.tag < z.tag ? -1 : 1; });
        save(true); closeSheet(); S.view = 'solda'; renderSolda();
      };
    }).catch(function (e) { toast(e.message, 4000); });
  }
  function junLinhas(d) { return (d.juntas || []).filter(function (x) { return x.junta; }); }
  function junResumo(d) {
    var l = junLinhas(d), su = (d.suportes || []).filter(function (x) { return x.tag; });
    if (!l.length && !su.length) return 'Lançar as juntas e os suportes do dia';
    var n = {}; l.forEach(function (x) { n[x.sit || '?'] = (n[x.sit || '?'] || 0) + 1; });
    return (l.length ? l.length + ' junta(s)' + (n.SOLDADA ? ' · ' + n.SOLDADA + ' soldada(s)' : '') + (n.RAIZ ? ' · ' + n.RAIZ + ' raiz' : '') + (n.PONTEADA ? ' · ' + n.PONTEADA + ' ponteada(s)' : '') : '') +
      (su.length ? (l.length ? ' · ' : '') + su.length + ' suporte(s)' : '');
  }
  function junKey(area, fl, j) { return area + '|' + fl + '|' + j; }
  // situação conhecida da junta: mapa da Qualidade (verde) e o que já foi lançado em RDAs (servidor e este celular)
  function junStatus(iso, j, d) {
    var st = { q: false, lp: false, app: null };
    (iso.j || []).forEach(function (x) { if (x[0] === j) { st.q = x[3].charAt(0) === 'V'; st.lp = x[3].indexOf('L') > 0; } });
    var s = ((S.boot && S.boot.juntas) || {})[junKey(iso.area, iso.fl, j)];
    if (s && !(d && s[1] === d.date && s[2] === d.enc)) st.app = { sit: s[0], date: s[1], enc: s[2] };
    return st;
  }
  function renderSolda() {
    var d = S.draft; d.juntas = d.juntas || [];
    var grupos = [], gi = {};
    d.juntas.forEach(function (x) { var k = x.area + '|' + x.fl; if (!(k in gi)) { gi[k] = grupos.length; grupos.push({ x: x, l: [] }); } grupos[gi[k]].l.push(x); });
    var nomes = {}; (d.team || []).forEach(function (t) { if (t.nome && stInfo(t.status).w) nomes[t.nome] = 1; });
    d.juntas.forEach(function (x) { if (x.soldador) nomes[x.soldador] = 1; });
    (d.suportes || []).forEach(function (x) { if (x.soldador) nomes[x.soldador] = 1; });
    if (S.me.colab) (S.boot.efetivo || []).forEach(function (p) { if (/SOLDADOR/i.test(p.funcao || '')) nomes[p.nome] = 1; });
    var lista = Object.keys(nomes).sort();
    var h = '<div class="rdahead"><div class="num">🔥 SOLDA DE JUNTAS E SUPORTES</div><div class="who">' + esc(S.me.nome) + '</div><div class="meta">' + br(d.date) + ' · ' + esc(d.numero) + (S.me.colab ? ' · <span id="stbadge">' + stateLabel(d) + '</span>' : '') + '</div></div>' +
      '<p class="small muted" style="margin:0 0 10px">Busque o isométrico, marque as juntas feitas hoje e informe a situação e o soldador de cada uma. Projeto, folha, linha e diâmetro entram sozinhos. Os suportes ficam mais abaixo.</p>';
    if (!grupos.length) h += '<div class="card"><p class="empty" style="margin:0">Nenhuma junta lançada hoje.</p></div>';
    grupos.forEach(function (g) {
      var x = g.x;
      h += '<div class="card" style="padding:12px"><div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px"><div><b style="font-size:17px">Área ' + esc(x.area) + ' · ' + esc(x.fl) + '</b><div class="small muted">' + esc(x.linha) + ' · Ø ' + String(x.diam).replace('.', ',') + '"<br>' + esc(x.doc) + ' ' + esc(x.rev) + '</div></div>' +
        '<button class="btn sm ghost" data-jmais="' + esc(x.area + '|' + x.fl) + '">＋ Juntas</button></div>';
      g.l.forEach(function (j) {
        h += '<div class="ativ" data-ju="' + j.uid + '" style="margin-top:10px"><div class="ah"><b style="font-size:18px">Junta ' + esc(j.junta) + '</b><button class="btn sm danger" data-jdel="' + j.uid + '">Excluir</button></div>' +
          '<div class="seg" style="display:flex;gap:6px;margin:6px 0">' + SIT_J.map(function (s) { var on = j.sit === s[0]; return '<button class="btn sm' + (on ? '' : ' ghost') + '" data-jsit="' + s[0] + '" style="flex:1;' + (on ? 'background:' + s[2] + ';border-color:' + s[2] + ';color:#fff' : '') + '">' + s[1] + '</button>'; }).join('') + '</div>' +
          '<label class="f" style="margin-top:4px">Soldador</label><select data-jsold><option value="">– escolha –</option>' + lista.map(function (n) { return '<option' + (j.soldador === n ? ' selected' : '') + '>' + esc(n) + '</option>'; }).join('') + '<option value="__outro">Outro (digitar)…</option></select>' +
          (S.me.colab ? '' : '<div class="photos" style="margin-top:8px">' + (j.fotos || []).map(function (pid) { return '<div class="ph" data-pid="' + pid + '"><img alt=""><button data-jdelph="' + pid + '">✕</button></div>'; }).join('') +
          '<label class="add"><i>📷</i>Foto<input type="file" accept="image/*" capture="environment" class="hidden" data-jcam="' + j.uid + '"></label><label class="add"><i>🖼</i>Galeria<input type="file" accept="image/*" multiple class="hidden" data-jgal="' + j.uid + '"></label></div>') + '</div>';
      });
      h += '</div>';
    });
    h += '<button class="btn block orange" id="jadd" style="margin-top:4px">🔍 Buscar isométrico e marcar juntas</button>';
    // suportes (cadernos de suportes): TAG SE-área-número, ponteado ou soldado
    d.suportes = d.suportes || [];
    h += '<h2 style="margin:18px 0 6px">🔩 Suportes</h2>';
    if (!d.suportes.length) h += '<div class="card"><p class="empty" style="margin:0">Nenhum suporte lançado hoje.</p></div>';
    d.suportes.forEach(function (x) {
      h += '<div class="ativ" data-su="' + x.uid + '" style="margin-top:8px"><div class="ah"><b style="font-size:17px">' + esc(x.tag) + '</b><button class="btn sm danger" data-sdel="' + x.uid + '">Excluir</button></div>' +
        '<div class="small muted">Área ' + esc(x.area) + ' · ' + esc(x.doc) + ' ' + esc(x.rev) + ' · folha ' + esc(x.fl) + '</div>' +
        '<div class="seg" style="display:flex;gap:6px;margin:6px 0">' + SIT_S.map(function (st) { var on = x.sit === st[0]; return '<button class="btn sm' + (on ? '' : ' ghost') + '" data-ssit="' + st[0] + '" style="flex:1;' + (on ? 'background:' + st[2] + ';border-color:' + st[2] + ';color:#fff' : '') + '">' + st[1] + '</button>'; }).join('') + '</div>' +
        '<label class="f" style="margin-top:4px">Soldador</label><select data-ssold><option value="">– escolha –</option>' + lista.map(function (n) { return '<option' + (x.soldador === n ? ' selected' : '') + '>' + esc(n) + '</option>'; }).join('') + (x.soldador && lista.indexOf(x.soldador) < 0 ? '<option selected>' + esc(x.soldador) + '</option>' : '') + '<option value="__outro">Outro (digitar)…</option></select></div>';
    });
    h += '<button class="btn block" id="sadd" style="margin-top:8px;background:#5d4037;border-color:#5d4037">🔩 Buscar e marcar suportes</button>' +
      (S.me.colab ? formBar() : '<div class="bottombar"><button class="btn ghost" id="jvolta">‹ Voltar ao RDA</button></div>');
    $app.innerHTML = h;
    var achar = function (u) { return d.juntas.filter(function (x) { return x.uid === u; })[0]; };
    if (S.me.colab) formBind(); else document.getElementById('jvolta').onclick = function () { save(true); S.view = null; render(); window.scrollTo(0, 0); };
    document.getElementById('jadd').onclick = function () { junBusca(); };
    document.getElementById('sadd').onclick = function () { supBusca(); };
    var acharS = function (u) { return d.suportes.filter(function (x) { return x.uid === u; })[0]; };
    [].forEach.call(document.querySelectorAll('[data-sdel]'), function (b) { b.onclick = function () { if (!confirm('Excluir este suporte?')) return; d.suportes.splice(d.suportes.indexOf(acharS(b.dataset.sdel)), 1); save(); var y = window.scrollY; renderSolda(); window.scrollTo(0, y); }; });
    [].forEach.call(document.querySelectorAll('[data-su]'), function (box) {
      var x = acharS(box.dataset.su);
      [].forEach.call(box.querySelectorAll('[data-ssit]'), function (b) { b.onclick = function () { x.sit = b.dataset.ssit; save(); var y = window.scrollY; renderSolda(); window.scrollTo(0, y); }; });
      box.querySelector('[data-ssold]').onchange = function () {
        var v = this.value;
        if (v === '__outro') { v = (prompt('Nome do soldador') || '').trim().toUpperCase(); if (!v) { this.value = x.soldador || ''; return; } }
        x.soldador = v; S.ultSoldador = v; save(); var y = window.scrollY; renderSolda(); window.scrollTo(0, y);
      };
    });
    [].forEach.call(document.querySelectorAll('[data-jmais]'), function (b) { b.onclick = function () { var k = b.dataset.jmais.split('|'); loadCat().then(function (c) { var iso = c.isos.filter(function (i) { return i.area === k[0] && i.fl === k[1]; })[0]; if (iso) junPick(iso); }).catch(function (e) { toast(e.message, 4000); }); }; });
    [].forEach.call(document.querySelectorAll('[data-jdel]'), function (b) { b.onclick = function () { if (!confirm('Excluir esta junta?')) return; var x = achar(b.dataset.jdel); d.juntas.splice(d.juntas.indexOf(x), 1); save(); renderSolda(); }; });
    [].forEach.call(document.querySelectorAll('[data-ju]'), function (box) {
      var x = achar(box.dataset.ju);
      [].forEach.call(box.querySelectorAll('[data-jsit]'), function (b) { b.onclick = function () { x.sit = b.dataset.jsit; save(); var y = window.scrollY; renderSolda(); window.scrollTo(0, y); }; });
      box.querySelector('[data-jsold]').onchange = function () {
        var v = this.value;
        if (v === '__outro') { v = (prompt('Nome do soldador') || '').trim().toUpperCase(); if (!v) { this.value = x.soldador || ''; return; } }
        x.soldador = v; S.ultSoldador = v; save(); var y = window.scrollY; renderSolda(); window.scrollTo(0, y);
      };
    });
    [].forEach.call(document.querySelectorAll('[data-jcam],[data-jgal]'), function (inp) { inp.onchange = function () { junFotos(inp.dataset.jcam || inp.dataset.jgal, inp.files, !!inp.dataset.jcam); inp.value = ''; }; });
    [].forEach.call(document.querySelectorAll('[data-ju] .ph[data-pid]'), function (el) {
      DB.get('photos', el.dataset.pid).then(function (p) { if (p) el.querySelector('img').src = p.thumb || p.data; });
      el.querySelector('img').onclick = function () { DB.get('photos', el.dataset.pid).then(function (p) { if (p) sheet('<img src="' + p.data + '" style="width:100%;border-radius:10px"><button class="btn block" style="margin-top:10px" id="phok">Fechar</button>').querySelector('#phok').onclick = closeSheet; }); };
    });
    [].forEach.call(document.querySelectorAll('[data-jdelph]'), function (b) { b.onclick = function () { if (!confirm('Excluir esta foto?')) return; d.juntas.forEach(function (x) { x.fotos = (x.fotos || []).filter(function (p) { return p !== b.dataset.jdelph; }); }); DB.del('photos', b.dataset.jdelph); save(true); renderSolda(); }; });
  }
  function junFotos(u, files, fromCam) {
    var d = S.draft, x = (d.juntas || []).filter(function (j) { return j.uid === u; })[0]; if (!x || !files || !files.length) return;
    toast('Processando foto…', 1500);
    [].slice.call(files).reduce(function (c, f) {
      return c.then(function () {
        var taken = fromCam ? new Date() : new Date(f.lastModified || Date.now());
        return stampPhoto(f, taken, d).then(function (res) { var id = 'ph_' + uid(); x.fotos = x.fotos || []; x.fotos.push(id); return DB.put('photos', id, { data: res.data, thumb: res.thumb, takenAt: fmtDT(taken), rda: d.id }); });
      });
    }, Promise.resolve()).then(function () { save(true); var y = window.scrollY; renderSolda(); window.scrollTo(0, y); }).catch(function (e) { alert('Não foi possível ler a foto: ' + e.message); });
  }
  // busca do isométrico: área, folha (FL04) ou linha (101)
  function junBusca() {
    loadCat().then(function (c) {
      var b = sheet('<h3>🔍 Buscar isométrico</h3><input id="jq" placeholder="Área, folha (FL04) ou linha (ex.: 101)" autocomplete="off" autocapitalize="characters"><div id="jres" style="max-height:60vh;overflow:auto;margin-top:8px"></div>');
      var q = b.querySelector('#jq'), res = b.querySelector('#jres');
      var nrm = function (t) { return String(t).toUpperCase().normalize('NFD').replace(/[̀-ͯ]/g, ''); };
      var desenha = function () {
        var tk = nrm(q.value).split(/\s+/).filter(String);
        var l = c.isos.filter(function (i) { var t = nrm(i.area + ' ' + (c.areas[i.area] || '') + ' ' + i.fl + ' FL' + String(+i.fl.slice(2)) + ' ' + i.linha + ' ' + i.doc); return tk.every(function (k) { return t.indexOf(k) >= 0; }); });
        res.innerHTML = l.slice(0, 80).map(function (i, n) {
          var tot = i.j.length, q2 = i.j.filter(function (x) { return x[3].charAt(0) === 'V'; }).length;
          return '<button class="pick" data-iso="' + c.isos.indexOf(i) + '" style="text-align:left;margin-bottom:6px;display:block;width:100%"><b>Área ' + i.area + ' · ' + i.fl + '</b> <span class="small muted">' + esc(c.areas[i.area] || '') + '</span><br><span class="small">' + esc(i.linha) + ' · ' + tot + ' juntas · ' + q2 + ' soldadas no mapa</span></button>';
        }).join('') || '<p class="empty">Nenhum isométrico encontrado.</p>';
        [].forEach.call(res.querySelectorAll('[data-iso]'), function (bt) { bt.onclick = function () { junPick(c.isos[+bt.dataset.iso]); }; });
      };
      q.oninput = desenha; desenha(); setTimeout(function () { q.focus(); }, 200);
    }).catch(function (e) { toast(e.message, 4000); });
  }
  // juntas do isométrico para marcar
  function junPick(iso) {
    var d = S.draft; d.juntas = d.juntas || [];
    var ja = {}; d.juntas.forEach(function (x) { if (x.area === iso.area && x.fl === iso.fl) ja[x.junta] = 1; });
    var sel = {};
    var ord = iso.j.map(function (x) { return x[0]; }).sort(function (a, b) { return (parseInt(a, 10) - parseInt(b, 10)) || (a < b ? -1 : 1); });
    var cor = function (j) {
      var st = junStatus(iso, j, d), sit = st.app ? st.app.sit : '';
      if (st.q || sit === 'SOLDADA') return ['#1e8e3e', '#fff'];
      if (sit === 'RAIZ') return ['#f9a825', '#000'];
      if (sit === 'PONTEADA') return ['#1565c0', '#fff'];
      return ['#fff', '#0b2a5b'];
    };
    var b = sheet('<h3>Área ' + iso.area + ' · ' + iso.fl + '</h3><p class="small muted" style="margin:-4px 0 8px">' + esc(iso.linha) + ' · Ø ' + String(iso.diam).replace('.', ',') + '" · ' + esc(iso.doc) + ' ' + esc(iso.rev) + '</p>' +
      '<p class="small" style="margin:0 0 8px">Toque nas juntas feitas hoje. <span style="display:inline-block;width:12px;height:12px;border-radius:50%;background:#1e8e3e;vertical-align:-2px"></span> soldada · <span style="display:inline-block;width:12px;height:12px;border-radius:50%;background:#f9a825;vertical-align:-2px"></span> raiz · <span style="display:inline-block;width:12px;height:12px;border-radius:50%;background:#1565c0;vertical-align:-2px"></span> ponteada · <span style="display:inline-block;width:12px;height:12px;border-radius:50%;border:2px solid #0b2a5b;vertical-align:-3px"></span> pendente</p>' +
      '<div id="jgrid" style="display:grid;grid-template-columns:repeat(auto-fill,minmax(62px,1fr));gap:8px;max-height:50vh;overflow:auto;padding:2px"></div>' +
      '<button class="btn block orange" id="jok" style="margin-top:12px" disabled>Adicionar juntas marcadas</button><button class="btn block ghost" id="jcanc" style="margin-top:8px">Cancelar</button>');
    var grid = b.querySelector('#jgrid'), ok = b.querySelector('#jok');
    var desenha = function () {
      grid.innerHTML = ord.map(function (j) {
        var c = cor(j), s = sel[j], jaa = ja[j];
        return '<button data-j="' + esc(j) + '" style="height:56px;border-radius:14px;font-size:18px;font-weight:800;border:3px solid ' + (s ? '#ff6d00' : c[0] === '#fff' ? '#0b2a5b' : c[0]) + ';background:' + c[0] + ';color:' + c[1] + ';position:relative;' + (jaa ? 'opacity:.35' : '') + '">' + esc(j) + (s ? '<span style="position:absolute;top:-8px;right:-6px;background:#ff6d00;color:#fff;border-radius:50%;width:22px;height:22px;font-size:14px;line-height:22px">✓</span>' : '') + '</button>';
      }).join('');
      var n = Object.keys(sel).length; ok.disabled = !n; ok.textContent = n ? 'Adicionar ' + n + ' junta(s)' : 'Adicionar juntas marcadas';
      [].forEach.call(grid.querySelectorAll('[data-j]'), function (bt) {
        bt.onclick = function () {
          var j = bt.dataset.j;
          if (ja[j]) return toast('A junta ' + j + ' já está no RDA de hoje');
          if (sel[j]) { delete sel[j]; return desenha(); }
          var st = junStatus(iso, j, d);
          if (st.q || (st.app && st.app.sit === 'SOLDADA')) {
            var quem = st.app ? 'lançada como SOLDADA em ' + br(st.app.date) + ' (' + st.app.enc + ')' : 'marcada como soldada no mapa da Qualidade';
            if (!confirm('Atenção: a junta ' + j + ' já consta ' + quem + '.\n\nLançar mesmo assim (ex.: reparo)?')) return;
          }
          sel[j] = 1; desenha();
        };
      });
    };
    desenha();
    b.querySelector('#jcanc').onclick = closeSheet;
    ok.onclick = function () {
      var sold = S.ultSoldador || '';
      ord.filter(function (j) { return sel[j]; }).forEach(function (j) {
        var st = junStatus(iso, j, d), sit = st.app && st.app.sit === 'PONTEADA' ? 'RAIZ' : st.app && st.app.sit === 'RAIZ' ? 'SOLDADA' : '';
        d.juntas.push({ uid: uid(), area: iso.area, doc: iso.doc, rev: iso.rev, fl: iso.fl, linha: iso.linha, diam: iso.diam, junta: j, sit: sit, soldador: sold, fotos: [] });
      });
      // mantém as juntas do mesmo isométrico juntas, em ordem
      d.juntas.sort(function (a, b) { return a.area === b.area ? (a.fl === b.fl ? (parseInt(a.junta, 10) - parseInt(b.junta, 10)) || (a.junta < b.junta ? -1 : 1) : (a.fl < b.fl ? -1 : 1)) : (a.area < b.area ? -1 : 1); });
      save(true); closeSheet(); S.view = 'solda'; renderSolda();
    };
  }

  function trySend(semArm) {
    if (semArm !== true) semArm = false;
    var d = S.draft, falta = [];
    if (!d.clima.dia && !d.clima.tarde) falta.push('Condições do tempo');
    if (!d.atividades.length && !d.paralisacoes.length) falta.push('Pelo menos uma atividade ou paralisação');
    if (d.atividades.some(function (a) { return !a.desc && !a.tipo; })) falta.push('Descrição em todas as atividades');
    if (d.modelo === 'MURO') d.atividades.forEach(function (a) { if (a.tipo && !String(a.fiada || '').trim()) falta.push('Nº da fiada em: ' + MURO_ATIVS[a.tipo - 1]); });
    if ((d.outroOn || d.preenchidoPor) && !String(d.preenchidoPor || '').trim()) falta.push('Nome de quem está preenchendo');
    junLinhas(d).forEach(function (x) { if (!x.sit) falta.push('Situação da junta ' + x.junta + ' (' + x.fl + ')'); if (!x.soldador) falta.push('Soldador da junta ' + x.junta + ' (' + x.fl + ')'); });
    if (!d.assinatura) falta.push('Assinatura');
    if (falta.length) { sheet('<h3>Falta preencher</h3><div class="alert">' + falta.map(function (f) { return '• ' + esc(f); }).join('<br>') + '</div><button class="btn block" id="okf">Voltar e completar</button>').querySelector('#okf').onclick = closeSheet; return; }
    if (S.me.armacao && !semArm && !armLinhas(d).length) {
      var sb = sheet('<h3>🔩 Montagem de armação</h3><div class="alert">Você não lançou a <b>montagem de armação</b> de hoje.</div><button class="btn block orange" id="armlan">Lançar agora</button><button class="btn block ghost" id="armsem" style="margin-top:8px">Não teve montagem – enviar o RDA</button>');
      sb.querySelector('#armlan').onclick = function () { closeSheet(); S.view = 'arm'; render(); window.scrollTo(0, 0); };
      sb.querySelector('#armsem').onclick = function () { closeSheet(); trySend(true); };
      return;
    }
    d.state = 'fila'; d.envioId = uid(); save(true).then(function () {
      return DB.all('queue').then(function (q) {
        var exists = q.some(function (it) { return it.value.type === 'rda' && it.value.draftId === d.id; });
        return exists ? countPending() : enqueue({ type: 'rda', draftId: d.id });
      });
    }).then(function () {
      updateHeadState();
      if (navigator.onLine) { toast('Enviando…'); sync().then(function () { toast(S.draft.state === 'enviado' ? 'RDA enviado ✓' : 'Ficou guardado. Envia sozinho quando tiver internet.', 3500); }); }
      else toast('Sem internet: o RDA ficou guardado e será enviado automaticamente.', 4000);
    });
  }

  function showHist() {
    DB.all('drafts').then(function (all) {
      var mine = all.map(function (x) { return x.value; }).filter(function (d) { return d.enc === S.me.nome; }).sort(function (a, b) { return a.date < b.date ? 1 : -1; });
      var srv = (S.boot.enviados || {});
      var b = sheet('<h3>Meus RDAs</h3><div class="hist">' + (mine.map(function (d) {
        var st = d.state === 'enviado' || srv[d.date] ? '✓ enviado' : d.state === 'fila' ? '⏳ na fila' : 'rascunho';
        return '<button data-d="' + d.date + '"><span><b>' + br(d.date) + '</b> <small class="muted">' + esc(d.numero) + '</small></span><span class="small">' + st + '</span></button>';
      }).join('') || '<p class="empty">Nenhum RDA neste celular</p>') + '</div><label class="f">Abrir outra data</label><input type="date" id="od" max="' + today() + '"><button class="btn block" style="margin-top:10px" id="odgo">Abrir</button>');
      [].forEach.call(b.querySelectorAll('[data-d]'), function (x) { x.onclick = function () { closeSheet(); openDraft(x.dataset.d); }; });
      b.querySelector('#odgo').onclick = function () { var v = b.querySelector('#od').value; if (v) { closeSheet(); openDraft(v); } };
    });
  }


  /* ---------------- HORAS EXTRAS ---------------- */
  function cfg() { return (S.boot && S.boot.config) || { SABADO_ESCALA: 'SIM', HE_PRAZO: '13:00', HE_SEXTA_MAX: '17:30', HE_SEMANA_MAX: '18:30', HE_FORA_PRAZO: 'AVISAR' }; }
  function diaUtil(dd) { var w = dow(dd); return !(w === 0 || isHoliday(dd) || (w === 6 && cfg().SABADO_ESCALA === 'SIM')); }
  function heTipo(dd) { return diaUtil(dd) ? 'EXTENSÃO' : 'ESCALA'; }
  function hePrazo(dd, tipo) { // retorna data/hora limite "yyyy-mm-dd HH:MM"
    var lim = cfg().HE_PRAZO || '13:00';
    if (tipo === 'EXTENSÃO') return dd + ' ' + lim;
    var p = addDays(dd, -1), n = 0; while (!diaUtil(p) && n++ < 15) p = addDays(p, -1);
    return p + ' ' + lim;
  }
  function nowStr() { var d = new Date(); return today() + ' ' + p2(d.getHours()) + ':' + p2(d.getMinutes()); }
  function heKey() { return 'he:' + S.me.nome; }
  function heLocal() { return DB.get('kv', heKey()).then(function (l) { return l || []; }); }
  function heSaveLocal(h) { return heLocal().then(function (l) { var i = l.findIndex(function (x) { return x.id === h.id; }); if (i >= 0) l[i] = h; else l.push(h); return DB.put('kv', heKey(), l); }); }
  function heMerged() {
    return heLocal().then(function (loc) {
      var srv = {}; (S.boot.horasExtras || []).forEach(function (x) { srv[x.id] = x; });
      var corrigido = false;
      loc.forEach(function (h) {
        var s2 = srv[h.id]; if (!s2 || h.state !== 'enviado') return;
        h.status = s2.status; h.obsAdmin = s2.obs;
        // a administração corrigiu o pedido: o celular passa a mostrar (e reenviar, se for o caso) a versão corrigida
        if (s2.editadoEm && s2.editadoEm !== h.editadoEm) {
          h.editadoEm = s2.editadoEm; h.date = s2.date; h.tipo = s2.tipo; h.ini = s2.ini; h.fim = s2.fim;
          if (s2.area != null) h.area = s2.area; if (s2.motivo != null) h.motivo = s2.motivo; if (s2.turno) h.turno = s2.turno;
          if (s2.pes) { h.pessoas = s2.pes; h.sel = {}; s2.pes.forEach(function (x) { h.sel[x.chapa] = true; }); h.extras = null; }
          corrigido = true;
        }
      });
      if (corrigido) DB.put('kv', heKey(), loc.filter(function (h) { return !h.remoto; }));
      (S.boot.horasExtras || []).forEach(function (x) { if (!loc.some(function (h) { return h.id === x.id; })) loc.push({ id: x.id, tipo: x.tipo, date: x.date, ini: x.ini, fim: x.fim, status: x.status, obsAdmin: x.obs, editadoEm: x.editadoEm, state: 'enviado', pessoas: x.pessoas.map(function (c) { return { chapa: c }; }), remoto: true }); });
      return loc.sort(function (a, b) { return a.date < b.date ? 1 : -1; });
    });
  }
  function applyHe(d, fora) { // hora extra do dia entra no RDA; se a administração cancelar ou corrigir, o RDA se ajusta
    var hes = (S.boot.horasExtras || []).filter(function (x) { return x.date === d.date; });
    d.heAplicado = d.heAplicado || []; d.heVer = d.heVer || {};
    var mudou = false, aviso = '';
    hes.forEach(function (x) {
      var ini = hmx(x.ini), fim = hmx(x.fim), ap = x.status === 'APROVADO', pes = x.pessoas || [];
      var key = x.status + '|' + x.tipo + '|' + ini + '|' + fim + '|' + pes.join(',');
      var feito = d.heAplicado.indexOf(x.id) >= 0;
      if (!feito && !ap) return;
      if (feito && d.heVer[x.id] === key) return;
      var dele = function (t) { return t.heId === x.id || (!t.heId && t.he && pes.indexOf(t.chapa) >= 0); };
      if (feito && !d.heVer[x.id] && ap) { // aplicada por versão anterior do app: só acerta o formato do horário
        d.team.forEach(function (t) { if (!dele(t)) return; t.heId = x.id; if (stInfo(t.status).w) { if (x.tipo === 'ESCALA') t.inicio = ini; t.termino = fim; } });
        d.heVer[x.id] = key; mudou = true; return;
      }
      if (feito) d.team.forEach(function (t) { // desfaz o que esta hora extra tinha colocado
        if (!dele(t)) return;
        if (x.tipo === 'ESCALA') { t.status = 'FOLGA'; t.inicio = ''; t.termino = ''; } else t.termino = horario(d.date).fim;
        t.he = false; t.heId = ''; t.custom = false;
      });
      if (ap) d.team.forEach(function (t) {
        var dentro = pes.indexOf(t.chapa) >= 0;
        if (x.tipo === 'ESCALA') {
          if (dentro) { t.status = 'PRESENTE'; t.inicio = ini; t.termino = fim; t.custom = true; t.he = true; t.heId = x.id; }
          else if (!feito && !t.he) { t.status = 'FOLGA'; t.inicio = ''; t.termino = ''; t.custom = false; }
        } else if (dentro && stInfo(t.status).w) { t.termino = fim; t.custom = true; t.he = true; t.heId = x.id; }
      });
      if (!feito) d.heAplicado.push(x.id);
      d.heVer[x.id] = key; mudou = true;
      aviso = !ap ? 'Hora extra cancelada pela administração: horário do RDA corrigido' : feito ? 'Hora extra corrigida pela administração: RDA atualizado' : 'Hora extra aprovada aplicada no RDA ✓';
    });
    if (fora) return mudou ? { aviso: aviso } : null;
    if (mudou) { save(true); if (aviso) setTimeout(function () { toast(aviso, 4000); }, 300); }
  }
  // ao abrir o app: aplica cancelamentos/correções de hora extra também nos RDAs que não estão abertos (ex.: o de ontem, já enviado)
  function aplicaHeTodos() {
    if (!S.me || !S.boot) return Promise.resolve();
    var dias = {}; (S.boot.horasExtras || []).forEach(function (x) { dias[x.date] = 1; });
    if (!Object.keys(dias).length) return Promise.resolve();
    return DB.all('drafts').then(function (all) {
      return Promise.all(all.map(function (x) { return x.value; }).filter(function (d) { return d && d.enc === S.me.nome && dias[d.date] && (d.heAplicado || []).length && !(S.draft && S.draft.id === d.id); }).map(function (d) {
        marcaEnviado(d);
        var r = applyHe(d, true); if (!r) return;
        d.updatedAt = Date.now();
        if ((d.state === 'enviado' || d.state === 'alterado') && d.sentSig) d.state = sigRda(d) === d.sentSig ? 'enviado' : 'alterado';
        return DB.put('drafts', d.id, d);
      })).then(function () { // o RDA que está aberto na tela
        var d = S.draft; if (!d || d.enc !== S.me.nome || !dias[d.date]) return;
        var r = applyHe(d, true); if (!r) return;
        return save(true).then(function () {
          if (!S.view && location.hash !== '#admin' && document.getElementById('sheet').classList.contains('hidden')) { var y = window.scrollY; renderRda(); window.scrollTo(0, y); }
          if (r.aviso) toast(r.aviso, 4000);
        });
      });
    }).catch(function () { });
  }

  function heBadge(h) {
    if (h.state !== 'enviado') return h.state === 'fila' ? '<span class="tag" style="background:#fff4e5;color:#a34600">' + (navigator.onLine ? '⏳ na fila · enviando' : '⏳ aguardando internet') + '</span>' : '<span class="tag">rascunho</span>';
    var st = h.status || 'PENDENTE', c = st === 'APROVADO' ? ['#e8f5ec', '#11602a', '✓ Aprovado'] : st === 'REPROVADO' ? ['#fde7e5', '#d93025', '✗ Reprovado'] : st === 'CANCELADO' ? ['#fde7e5', '#d93025', '⛔ Cancelado'] : ['#eef1f6', '#0b2a5b', '… Aguardando aprovação'];
    return '<span class="tag" style="background:' + c[0] + ';color:' + c[1] + '">' + c[2] + '</span>';
  }
  function renderHe() {
    $app.innerHTML = '<div class="rdahead"><div class="num">HORA EXTRA</div><div class="who">' + esc(S.me.nome) + '</div><div class="meta">Extensão: pedir até as ' + esc(cfg().HE_PRAZO) + ' do dia · Escala (dia não útil): até as ' + esc(cfg().HE_PRAZO) + ' do último dia útil antes</div></div>' +
      '<button class="btn big orange" id="henovo" style="margin-bottom:14px">＋ Novo pedido de hora extra</button><div class="card"><div class="card-h"><h2>Meus pedidos</h2></div><div id="helist"><p class="empty">Carregando…</p></div></div>' +
      '<div class="bottombar"><button class="btn ghost" id="hevolta">‹ ' + (SUP_APP || S.me.colab ? 'Voltar' : 'Voltar ao RDA') + '</button></div>';
    document.getElementById('hevolta').onclick = function () { S.view = null; render(); };
    document.getElementById('henovo').onclick = function () { S.he = null; S.view = 'heform'; render(); };
    heMerged().then(function (l) {
      document.getElementById('helist').innerHTML = l.map(function (h) {
        return '<div class="rdaline" data-he="' + esc(h.id) + '"><div class="tx"><b>' + br(h.date) + ' · ' + esc(h.tipo) + '</b><small>' + esc(h.ini) + ' às ' + esc(h.fim) + ' · ' + (h.pessoas || []).length + ' pessoa(s)' + (h.obsAdmin ? ' · Obs: ' + esc(h.obsAdmin) : '') + (h.editadoEm ? ' · <b style="color:var(--orange)">✏️ corrigido pela administração</b>' : '') + '</small><div style="margin-top:4px">' + heBadge(h) + '</div></div>' + (h.remoto ? '' : '<button class="btn sm ghost">Abrir</button>') + '</div>';
      }).join('') || '<p class="empty">Nenhum pedido ainda</p>';
      [].forEach.call(document.querySelectorAll('[data-he] button'), function (b) {
        b.onclick = function () { var id = b.closest('[data-he]').dataset.he; heLocal().then(function (loc) { S.he = loc.filter(function (x) { return x.id === id; })[0]; S.view = 'heform'; render(); }); };
      });
    });
  }
  function heMax(dd) { return dow(dd) === 5 ? (cfg().HE_SEXTA_MAX || '17:30') : (cfg().HE_SEMANA_MAX || '18:30'); }
  function heDefaults(dd, tipo) {
    var h = horario(dd);
    if (tipo === 'ESCALA') return { ini: '06:30', fim: '15:30' };
    var f = h.fim.split(':'), mx = heMax(dd), fim = p2(+f[0] + 2) + ':' + f[1];
    if (mx && fim > mx) fim = mx;
    return { ini: h.fim, fim: fim };
  }
  // pessoas do pedido de HE: equipe + adicionados só no pedido, sem repetir chapa nem nome
  function heLista(h, team) {
    var vis = {}, out = [];
    team.concat((h && h.extras || []).map(function (x) { return Object.assign({}, x, { extra: true }); })).forEach(function (p) {
      var k1 = String(p.chapa || ''), k2 = 'N:' + norm(p.nome);
      if ((k1 && vis[k1]) || vis[k2]) return;
      if (k1) vis[k1] = 1; vis[k2] = 1; out.push(p);
    });
    return out;
  }
  function curtoDe(nome) { var e = (S.boot.encarregados || []).filter(function (x) { return x.nome === nome; })[0]; return e ? (e.curto || e.nome) : (nome || 'sem equipe'); }
  function renderHeForm() {
    if (!S.he) {
      var dd = today(); if (nowStr() > dd + ' ' + (cfg().HE_PRAZO || '13:00')) dd = addDays(dd, 1);
      var tp = heTipo(dd), df = heDefaults(dd, tp);
      S.he = { id: 'HE-' + uid(), enc: S.me.nome, curto: S.me.curto, disciplina: S.me.disciplina, supervisor: S.me.supervisor, date: dd, tipo: tp, ini: df.ini, fim: df.fim, turno: 'DIURNO', area: '', motivo: '', sel: {}, declaro: false, assinatura: '', state: 'rascunho' };
      if (SUP_APP && S.sup) S.he.porSup = S.sup.nome;
      if (S.me.colab) S.he.porColab = S.me.nome;
    }
    var h = S.he, team = heLista(S.he, myTeam()), prazo = hePrazo(h.date, h.tipo), noPrazo = nowStr() <= prazo || h.state === 'enviado';
    h.sel = h.sel || {}; if (h.pessoas && !Object.keys(h.sel).length) h.pessoas.forEach(function (x) { h.sel[x.chapa] = true; });
    if (h.pessoas && !h.extras) { var noTime = {}; team.forEach(function (p) { noTime[p.chapa] = 1; }); h.extras = h.pessoas.filter(function (x) { return !noTime[x.chapa]; }); if (h.extras.length) team = heLista(h, myTeam()); }
    var nsel = team.filter(function (p) { return h.sel[p.chapa]; }).length;
    var html = '<div class="rdahead"><div class="num">PEDIDO DE HORA EXTRA</div><div class="who">' + (h.tipo === 'ESCALA' ? 'Escala – dia não útil' : 'Extensão de horário') + '</div><div class="meta">Prazo para pedir: até ' + br(prazo.slice(0, 10)) + ' às ' + prazo.slice(11) + '</div>' +
      (h.state === 'enviado' ? '<div style="margin-top:8px">' + heBadge(h) + '</div>' : '') + '</div>';
    if (!noPrazo) html += '<div class="alert bad"><b>Fora do prazo.</b> ' + (cfg().HE_FORA_PRAZO === 'BLOQUEAR' ? 'Não é possível enviar este pedido.' : 'Você pode enviar, mas o pedido vai marcado como FORA DO PRAZO para aprovação.') + '</div>';
    html += '<div class="card"><label class="f" style="margin-top:0">Data da hora extra</label><input type="date" id="hdate" min="' + today() + '" value="' + h.date + '">' +
      '<div class="grid2"><div><label class="f">Início</label><input type="time" id="hini" value="' + esc(h.ini) + '"></div><div><label class="f">Término</label><input type="time" id="hfim" value="' + esc(h.fim) + '"></div></div>' +
      (h.tipo === 'EXTENSÃO' ? '<p class="small muted">' + (dow(h.date) === 5 ? 'Sexta-feira' : 'Segunda a quinta') + ': extensão até no máximo ' + esc(heMax(h.date)) + '.</p>' : '') +
      '<label class="f">Área</label><button class="pick" id="harea">' + (h.area ? esc(h.area) : '<span class="muted">Toque para escolher a área</span>') + '</button><label class="f">Atividade que será realizada <b style="color:var(--bad)">*</b></label><textarea id="hmot" placeholder="Descreva a atividade que será feita nas horas extras">' + esc(h.motivo) + '</textarea></div>';
    html += '<div class="card"><div class="card-h"><h2 id="hqt">Quem vai ficar (' + nsel + ')</h2><button class="btn sm ghost" id="hall">Marcar todos</button></div>' +
      team.map(function (p) { var on = !!h.sel[p.chapa]; return '<label class="person" style="cursor:pointer"><input type="checkbox" data-hs="' + esc(p.chapa) + '"' + (on ? ' checked' : '') + ' style="width:30px;height:30px;min-height:0;flex:0 0 30px"><div class="pinfo"><b>' + esc(p.nome) + '</b><small>' + esc(p.chapa) + ' · ' + esc(p.funcao) + (p.extra ? ' · <b style="color:var(--orange)">adicionado' + (p.de && p.de !== S.me.nome ? ' (equipe de ' + esc(curtoDe(p.de)) + ')' : '') + '</b>' : '') + '</small></div>' + (p.extra ? '<button class="btn sm ghost" data-hx="' + esc(p.chapa) + '" title="Tirar do pedido">✕</button>' : '') + '</label>'; }).join('') +
      '<button class="btn ghost block" id="hadd" style="margin-top:8px">＋ Adicionar pessoa ao pedido</button><p class="small muted" style="margin:6px 0 0">Quem for adicionado aqui entra só neste pedido de hora extra. A equipe do RDA não muda.</p></div>';
    html += '<div class="card"><div class="card-h"><h2>Confirmação</h2></div><label class="chk" style="align-items:flex-start"><input type="checkbox" id="hdecl"' + (h.declaro ? ' checked' : '') + '> <span>Declaro que combinei a hora extra com cada pessoa marcada e que todas concordaram.</span></label>' +
      '<div class="sigbox" id="hsig" style="margin-top:10px">' + (h.assinatura ? '<img id="hsigimg" alt="">' : '<span class="muted">✍️ Assinatura ' + (h.porSup ? 'do supervisor' : S.me.colab ? 'de quem preencheu' : 'do encarregado') + '</span>') + '</div></div>';
    html += '<div class="bottombar"><button class="btn ghost" id="hback">‹ Voltar</button><button class="btn orange" id="hsend"' + (!noPrazo && cfg().HE_FORA_PRAZO === 'BLOQUEAR' ? ' disabled' : '') + '>📤 Enviar pedido</button></div>';
    $app.innerHTML = html;
    var keep = function () {
      if (h.state === 'enviado') h.state = 'alterado'; heSaveLocal(h);
      clearTimeout(S.hePing); S.hePing = setTimeout(function () { if (navigator.onLine && h.state !== 'enviado') api('heDraftPing', { id: h.id, enc: h.enc, date: h.date }).catch(function () { }); }, 3000);
    };
    document.getElementById('hdate').onchange = function () { h.date = this.value || today(); h.tipo = heTipo(h.date); var df = heDefaults(h.date, h.tipo); h.ini = df.ini; h.fim = df.fim; keep(); renderHeForm(); };
    document.getElementById('hini').onchange = function () { h.ini = this.value; keep(); };
    document.getElementById('hfim').onchange = function () {
      var mx = heMax(h.date);
      if (h.tipo === 'EXTENSÃO' && this.value > mx) { this.value = mx; toast('Extensão vai até no máximo ' + mx); }
      h.fim = this.value; keep();
    };
    document.getElementById('harea').onclick = function () { pickRef('area', h, function () { keep(); closeSheet(); renderHeForm(); }); };
    document.getElementById('hmot').oninput = function () { h.motivo = this.value; keep(); };
    [].forEach.call(document.querySelectorAll('[data-hs]'), function (c) { c.onchange = function () { h.sel[c.dataset.hs] = c.checked; keep(); var n = Object.keys(h.sel).filter(function (k) { return h.sel[k]; }).length; var t = document.getElementById('hqt'); if (t) t.textContent = 'Quem vai ficar (' + n + ')'; }; });
    document.getElementById('hall').onclick = function () { team.forEach(function (p) { h.sel[p.chapa] = true; }); keep(); renderHeForm(); };
    [].forEach.call(document.querySelectorAll('[data-hx]'), function (b) { b.onclick = function (ev) { ev.preventDefault(); ev.stopPropagation(); h.extras = (h.extras || []).filter(function (x) { return x.chapa !== b.dataset.hx; }); delete h.sel[b.dataset.hx]; keep(); renderHeForm(); }; });
    document.getElementById('hadd').onclick = function () {
      var ja = {}; team.forEach(function (p) { ja[p.chapa] = 1; ja['N:' + norm(p.nome)] = 1; });
      var todos = S.boot.efetivo.slice().sort(function (a, b) { return a.nome.localeCompare(b.nome); });
      var b = sheet('<h3>Adicionar pessoa ao pedido</h3><div class="search"><input id="hq" placeholder="Procure por nome, chapa ou função"></div><div class="namelist" id="hql" style="max-height:55vh;overflow:auto"></div>');
      var draw = function (f) {
        var nf = norm(f), lst = todos.filter(function (p) { return !nf || norm(p.nome + ' ' + p.chapa + ' ' + p.funcao).indexOf(nf) >= 0; }).slice(0, 80);
        b.querySelector('#hql').innerHTML = lst.length ? lst.map(function (p) {
          var dup = ja[p.chapa] || ja['N:' + norm(p.nome)];
          return '<button data-hp="' + esc(p.chapa) + '"' + (dup ? ' disabled style="opacity:.45"' : '') + '><span><b>' + esc(p.nome) + '</b><small>' + esc(p.chapa) + ' · ' + esc(p.funcao) + ' · ' + esc(p.enc === dono() ? 'minha equipe' : curtoDe(p.enc)) + (dup ? ' · já está no pedido' : '') + '</small></span></button>';
        }).join('') : '<p class="empty">Ninguém encontrado</p>';
        [].forEach.call(b.querySelectorAll('[data-hp]:not([disabled])'), function (x) {
          x.onclick = function () {
            var p = todos.filter(function (q) { return q.chapa === x.dataset.hp; })[0]; if (!p || ja[p.chapa] || ja['N:' + norm(p.nome)]) return;
            h.extras = (h.extras || []).concat([{ chapa: p.chapa, nome: p.nome, funcao: p.funcao, mo: p.mo || '', de: p.enc }]);
            h.sel[p.chapa] = true; keep(); closeSheet(); renderHeForm(); toast(p.nome + ' adicionado ao pedido');
          };
        });
      };
      b.querySelector('#hq').oninput = function () { draw(this.value); };
      draw(''); setTimeout(function () { var i = b.querySelector('#hq'); if (i) i.focus(); }, 100);
    };
    document.getElementById('hdecl').onchange = function () { h.declaro = this.checked; keep(); };
    document.getElementById('hsig').onclick = function () { sigPad(function (u) { var id = 'sig_' + uid(); return DB.put('photos', id, { data: u, takenAt: fmtDT(new Date()), rda: h.id }).then(function () { h.assinatura = id; keep(); closeSheet(); renderHeForm(); }); }); };
    if (h.assinatura) DB.get('photos', h.assinatura).then(function (p) { var i = document.getElementById('hsigimg'); if (p && i) i.src = p.data; });
    document.getElementById('hback').onclick = function () { S.view = 'he'; render(); };
    document.getElementById('hsend').onclick = function () {
      var falta = [], ps = team.filter(function (p) { return h.sel[p.chapa]; });
      if (!ps.length) falta.push('Marque quem vai ficar');
      if (!h.ini || !h.fim || h.fim <= h.ini) falta.push('Horário de início e término');
      if (!String(h.motivo).trim()) falta.push('Atividade que será realizada');
      if (!h.declaro) falta.push('Marque a declaração');
      if (!h.assinatura) falta.push('Assinatura');
      if (falta.length) { sheet('<h3>Falta preencher</h3><div class="alert">' + falta.map(esc).join('<br>') + '</div><button class="btn block" onclick="document.getElementById(\'sheet\').classList.add(\'hidden\')">Voltar</button>'); return; }
      var np = nowStr() <= prazo;
      if (!np && cfg().HE_FORA_PRAZO === 'BLOQUEAR') return toast('Fora do prazo');
      if (!np && !confirm('Este pedido está FORA DO PRAZO. Enviar mesmo assim?')) return;
      h.pessoas = ps.map(function (p) { return { chapa: p.chapa, nome: p.nome, funcao: p.funcao, mo: p.mo || '' }; });
      h.equipe = team.filter(function (p) { return !p.extra; }).map(function (p) { return { chapa: p.chapa, nome: p.nome, funcao: p.funcao }; });
      h.pedidoEm = h.pedidoEm && h.state !== 'rascunho' ? h.pedidoEm : nowStr(); h.prazo = prazo; h.noPrazo = h.pedidoEm <= prazo;
      h.confirmacao = h.porSup ? 'Feito pelo supervisor ' + h.porSup : h.porColab ? 'Formulário de campo – ' + h.porColab : 'Declaração do encarregado'; h.state = 'fila';
      heSaveLocal(h).then(function () { return enqueue({ type: 'he', heId: h.id }); }).then(function () {
        S.view = 'he'; render();
        if (navigator.onLine) sync().then(function () { renderHe(); toast('Pedido enviado ✓ Aguarde a aprovação.'); }); else toast('Sem internet: o pedido fica guardado e vai sozinho.', 3500);
      });
    };
  }
  /* ---------------- 📝 Formulários de campo: 🔌 lançamento de cabos (colaborador, fora do RDA) ---------------- */
  // formulários de campo independentes: [chave, ícone, nome]
  var FORMS = [['almox', '🧰', 'Ferramentas e equipamentos (almoxarifado)'], ['cabos', '🔌', 'Lançamento de cabos'], ['solda', '🔥', 'Solda de juntas e suportes'], ['arm', '🧱', 'Montagem de armação'], ['punch', '📋', 'Punch list'], ['he', '⏰', 'Escala / hora extra']];
  function formLista(f) { return ((S.boot && S.boot.formularios && S.boot.formularios[f]) || []); }
  function formsDe(nome) { return FORMS.filter(function (f) { return formLista(f[0]).indexOf(nome) >= 0; }); }
  function colabMe() { var n = S.colab; return { nome: n, curto: n.split(' ')[0], disciplina: 'FORMULÁRIO DE CAMPO', cod: 'FOR', supervisor: '', colab: true, solda: true, armacao: true }; }
  function renderForms() {
    var nomes = {}; FORMS.forEach(function (f) { formLista(f[0]).forEach(function (n) { nomes[n] = 1; }); });
    var l = Object.keys(nomes).sort();
    $app.innerHTML = '<div class="rdahead" style="background:linear-gradient(135deg,#00695c,#26a69a)"><div class="num">📝 FORMULÁRIOS DE CAMPO</div><div class="meta">Para quem preenche fora do RDA. Os lançamentos ficam no seu nome.</div></div>' +
      '<h1 style="margin-top:6px">Quem vai preencher?</h1><div class="namelist">' + (l.map(function (n) { return '<button data-fc="' + esc(n) + '"><span><b>' + esc(n) + '</b><small>' + formsDe(n).map(function (f) { return f[1] + ' ' + f[2]; }).join(' · ') + '</small></span><span class="tag">📝</span></button>'; }).join('') || '<p class="empty">Nenhum colaborador liberado. Peça para a administração liberar.</p>') + '</div>' +
      '<div class="bottombar"><button class="btn ghost" id="fvolta">‹ Voltar</button></div>';
    document.getElementById('fvolta').onclick = function () { S.view = null; render(); window.scrollTo(0, 0); };
    [].forEach.call(document.querySelectorAll('[data-fc]'), function (b) {
      b.onclick = function () { S.colab = b.dataset.fc; DB.put('kv', 'colab', S.colab); S.me = null; S.draft = null; S.view = 'colab'; S.cabD = null; render(); window.scrollTo(0, 0); };
    });
  }
  // início do colaborador: os formulários liberados para ele
  function renderColab() {
    S.me = null; S.draft = null;
    var fs = formsDe(S.colab);
    if (fs.length === 1 && !S.colabVisto) { S.colabVisto = 1; return abreForm(fs[0][0]); } // só um formulário: abre direto
    $app.innerHTML = '<div class="rdahead" style="background:linear-gradient(135deg,#00695c,#26a69a)"><div class="num">📝 FORMULÁRIOS DE CAMPO</div><div class="who">' + esc(S.colab) + '</div><div class="meta">Os lançamentos ficam no seu nome</div></div>' +
      (fs.length ? fs.map(function (f) { return '<button class="hebig" data-fo="' + f[0] + '" style="background:#fff;color:var(--navy);border:1px solid #dfe4ee;box-shadow:none;margin-bottom:10px"><span class="ic">' + f[1] + '</span><span class="tx"><b>' + esc(f[2]) + '</b></span><span class="go">›</span></button>'; }).join('') : '<div class="card"><p class="empty" style="margin:0">Nenhum formulário liberado para você.</p></div>') +
      '<div class="bottombar"><button class="btn ghost" id="fctroca">‹ Trocar o nome</button></div>';
    document.getElementById('fctroca').onclick = function () { S.colab = null; DB.del('kv', 'colab'); S.view = 'forms'; render(); };
    [].forEach.call(document.querySelectorAll('[data-fo]'), function (b) { b.onclick = function () { abreForm(b.dataset.fo); }; });
  }
  /* ---------------- 🧰 almoxarifado: chegadas e saídas de ferramentas e equipamentos (funciona sem internet) ---------------- */
  function almoxLoad(forca) {
    return DB.get('kv', 'ferrD').then(function (D) {
      if (!navigator.onLine) return D;
      if (D && !forca && Date.now() - (D.ts || 0) < 120000) return D;
      return api('ferrDados', {}, 60000).then(function (r) { r.ts = Date.now(); return DB.put('kv', 'ferrD', r).then(function () { return r; }); }).catch(function () { return D; });
    });
  }
  function almoxPend() { return DB.all('queue').then(function (q) { return q.map(function (x) { return x.value; }).filter(function (o) { return o && o.type === 'ferr'; }); }); }
  function fmtQ(n) { return String(Math.round((Number(n) || 0) * 100) / 100).replace('.', ','); }
  function renderAlmox() {
    S.af = S.af || { g: 'todos', q: '' };
    var head = '<div class="rdahead" style="background:linear-gradient(135deg,#5d4037,#8d6e63)"><div class="num">🧰 ALMOXARIFADO</div><div class="who">' + esc(S.colab || '') + '</div><div class="meta">Chegadas e saídas de ferramentas e equipamentos · funciona sem internet</div></div>';
    $app.innerHTML = head + '<div class="card"><p class="empty" style="margin:0">Carregando…</p></div>';
    Promise.all([almoxLoad(false), almoxPend()]).then(function (x) {
      if (S.view !== 'almox') return;
      var D = x[0], pend = x[1];
      if (!D) { $app.innerHTML = head + '<div class="card"><p class="empty" style="margin:0">Abra uma vez com internet para baixar a lista de ferramentas e equipamentos.</p></div><div class="bottombar"><button class="btn ghost" id="axv">‹ Voltar</button></div>'; document.getElementById('axv').onclick = function () { S.view = 'colab'; render(); }; return; }
      var itens = D.itens.map(function (i) { return { g: i.g, d: i.d, u: i.u, o: i.o, t: i.t, p: 0 }; }), k = {};
      itens.forEach(function (i) { k[i.g + '|' + i.d] = i; });
      pend.forEach(function (o) { var i = k[o.g + '|' + o.d]; if (!i) { i = k[o.g + '|' + o.d] = { g: o.g, d: o.d, u: o.u, o: 99999, t: 0, p: 0 }; itens.push(i); } var v = o.tipo === 'SAIDA' ? -o.qtd : o.qtd; i.t += v; i.p++; });
      var grupos = ['EQUIPAMENTOS', 'MÁQUINAS E FERRAMENTAS'], q = norm(S.af.q);
      var vis = itens.filter(function (i) { return (S.af.g === 'todos' || i.g === S.af.g) && (!q || norm(i.d).indexOf(q) >= 0); }).sort(function (a, b) { return a.g === b.g ? a.d.localeCompare(b.d) : a.g < b.g ? -1 : 1; });
      var h = head + '<div class="card" style="padding:10px"><div class="search" style="margin:0"><input id="axq" placeholder="Buscar ferramenta ou equipamento" value="' + esc(S.af.q) + '"></div>' +
        '<div class="clchips" style="margin-top:8px">' + [['todos', 'Todos'], ['EQUIPAMENTOS', '🚜 Equipamentos'], ['MÁQUINAS E FERRAMENTAS', '🔧 Máq. e ferramentas']].map(function (c) { return '<button data-axg="' + esc(c[0]) + '" class="' + (S.af.g === c[0] ? 'on' : '') + '">' + c[1] + '</button>'; }).join('') + '</div>' +
        '<p class="small muted" style="margin:8px 0 0">Toque no item para lançar uma <b>chegada</b> ou <b>saída</b>. O número é o total que está na obra.</p></div>';
      grupos.forEach(function (g) {
        var l = vis.filter(function (i) { return i.g === g; }); if (!l.length) return;
        h += '<div class="card" style="padding:6px 10px"><div class="card-h"><h2 style="font-size:15px">' + (g === 'EQUIPAMENTOS' ? '🚜 ' : '🔧 ') + esc(g) + ' (' + l.length + ')</h2></div>' + l.map(function (i) {
          return '<div class="rdaline" data-axi="' + esc(i.g + '|' + i.d) + '" style="cursor:pointer"><div class="tx"><b style="font-weight:600">' + esc(i.d) + '</b>' + (i.p ? '<small style="color:#a34600">⏳ ' + i.p + ' lançamento(s) para enviar</small>' : '') + '</div><span style="font-weight:800;font-size:17px;color:' + (i.t > 0 ? '#0b2a5b' : '#9aa3b2') + ';white-space:nowrap">' + fmtQ(i.t) + ' <small style="font-weight:600">' + esc(i.u === 'M' ? 'm' : 'un') + '</small></span></div>';
        }).join('') + '</div>';
      });
      if (!vis.length) h += '<div class="card"><p class="empty" style="margin:0">Nada encontrado.</p></div>';
      h += '<button class="btn block ghost" id="axnovo" style="margin-bottom:10px">＋ Item que não está na lista</button>';
      var hist = pend.map(function (o) { return { date: o.date, tipo: o.tipo, d: o.d, u: o.u, q: o.qtd, obs: o.obs, por: o.colab, fila: 1 }; }).concat((D.movs || []).slice(0, 40));
      h += '<div class="card"><div class="card-h"><h2 style="font-size:15px">Últimos lançamentos</h2></div>' + (hist.map(function (m) {
        var c = m.tipo === 'SAIDA' ? '#d93025' : m.tipo === 'SALDO' ? '#5f6368' : '#1e8e3e', t = m.tipo === 'SAIDA' ? '− saída' : m.tipo === 'SALDO' ? 'saldo inicial' : '+ chegada';
        return '<div class="rdaline"><div class="tx"><b style="font-weight:600">' + esc(m.d) + '</b><small>' + br(m.date) + ' · <b style="color:' + c + '">' + t + ' ' + fmtQ(m.q) + ' ' + esc(m.u === 'M' ? 'm' : 'un') + '</b>' + (m.obs && m.tipo !== 'SALDO' ? ' · ' + esc(m.obs) : '') + (m.fila ? ' · ⏳ aguardando envio' : '') + '</small></div></div>';
      }).join('') || '<p class="empty">Nenhum lançamento ainda.</p>') + '</div>';
      h += '<div class="bottombar"><button class="btn ghost" id="axv">‹ Voltar</button><button class="btn ghost" id="axat">🔄 Atualizar</button></div>';
      $app.innerHTML = h;
      document.getElementById('axv').onclick = function () { S.view = 'colab'; render(); window.scrollTo(0, 0); };
      document.getElementById('axat').onclick = function () { toast('Atualizando…', 1500); (navigator.onLine ? sync() : Promise.resolve()).then(function () { return almoxLoad(true); }).then(function () { if (S.view === 'almox') renderAlmox(); }); };
      document.getElementById('axq').oninput = function () { S.af.q = this.value; clearTimeout(S.afT); S.afT = setTimeout(function () { renderAlmox(); setTimeout(function () { var i = document.getElementById('axq'); if (i) { i.focus(); i.setSelectionRange(i.value.length, i.value.length); } }, 50); }, 350); };
      [].forEach.call(document.querySelectorAll('[data-axg]'), function (b) { b.onclick = function () { S.af.g = b.dataset.axg; renderAlmox(); }; });
      [].forEach.call(document.querySelectorAll('[data-axi]'), function (b) { b.onclick = function () { var i = k[b.dataset.axi]; if (i) almoxLanca(i); }; });
      document.getElementById('axnovo').onclick = function () {
        var sb = sheet('<h3>＋ Item que não está na lista</h3><label class="f">Grupo</label><select id="axng"><option>MÁQUINAS E FERRAMENTAS</option><option>EQUIPAMENTOS</option></select><label class="f">Descrição</label><input id="axnd" placeholder="Ex.: Talha catraca 1.500 kg"><label class="f">Unidade</label><select id="axnu"><option value="UN">unidade</option><option value="M">metro</option></select><button class="btn block orange" id="axnok" style="margin-top:12px">Continuar</button><button class="btn block ghost" id="axnno" style="margin-top:8px">Cancelar</button>');
        sb.querySelector('#axnno').onclick = closeSheet;
        sb.querySelector('#axnok').onclick = function () { var d = sb.querySelector('#axnd').value.trim(); if (d.length < 3) return toast('Escreva a descrição', 2500); var g = sb.querySelector('#axng').value, ex = k[g + '|' + d]; almoxLanca(ex || { g: g, d: d, u: sb.querySelector('#axnu').value, t: 0, novo: true }); };
      };
    });
  }
  function almoxLanca(i) {
    var tipo = 'CHEGADA';
    var sb = sheet('<h3>' + esc(i.d) + '</h3><p class="small muted" style="margin:-4px 0 10px">Na obra agora: <b>' + fmtQ(i.t) + ' ' + (i.u === 'M' ? 'm' : 'un') + '</b>' + (i.novo ? ' · item novo' : '') + '</p>' +
      '<div class="clchips"><button data-axt="CHEGADA" class="on">＋ Chegada</button><button data-axt="SAIDA">− Saída / devolução</button></div>' +
      '<label class="f">Quantidade (' + (i.u === 'M' ? 'metros' : 'unidades') + ')</label><input id="axqt" inputmode="decimal" placeholder="0">' +
      '<label class="f">Data</label><input type="date" id="axdt" max="' + today() + '" value="' + today() + '">' +
      '<label class="f">Observação <span class="muted">(fornecedor, nota fiscal, para onde foi…)</span></label><input id="axob">' +
      '<button class="btn block orange" id="axok" style="margin-top:12px">Salvar</button><button class="btn block ghost" id="axno" style="margin-top:8px">Cancelar</button>');
    [].forEach.call(sb.querySelectorAll('[data-axt]'), function (b) { b.onclick = function () { tipo = b.dataset.axt; [].forEach.call(sb.querySelectorAll('[data-axt]'), function (z) { z.className = z === b ? 'on' : ''; }); }; });
    sb.querySelector('#axno').onclick = closeSheet;
    sb.querySelector('#axok').onclick = function () {
      var q = Number(String(sb.querySelector('#axqt').value).replace(',', '.')), dt = sb.querySelector('#axdt').value || today();
      if (!(q > 0)) return toast('Informe a quantidade', 2500);
      if (tipo === 'SAIDA' && q > i.t + 1e-9 && !confirm('A saída (' + fmtQ(q) + ') é maior que o total na obra (' + fmtQ(i.t) + '). Lançar mesmo assim?')) return;
      var op = { type: 'ferr', mid: 'FM-' + uid(), colab: S.colab, date: dt, tipo: tipo, g: i.g, d: i.d, u: i.u || 'UN', qtd: q, obs: sb.querySelector('#axob').value.trim() };
      closeSheet();
      enqueue(op).then(function () { renderAlmox(); toast(navigator.onLine ? 'Lançado ✓ enviando…' : 'Lançado ✓ vai quando tiver internet', 2500); if (navigator.onLine) sync().then(function () { return almoxLoad(true); }).then(function () { if (S.view === 'almox' && document.getElementById('sheet').classList.contains('hidden')) renderAlmox(); }); });
    };
  }
  function abreForm(f) {
    if (f === 'cabos') { S.view = 'cabos'; S.cabD = null; render(); window.scrollTo(0, 0); return; }
    if (f === 'almox') { S.view = 'almox'; render(); window.scrollTo(0, 0); return; }
    S.me = colabMe();
    if (f === 'punch' || f === 'he') {
      S.view = f; render(); window.scrollTo(0, 0);
      refreshBoot().then(function (ok) { if (ok && S.view === f && document.getElementById('sheet').classList.contains('hidden')) render(); });
      return;
    }
    var b = sheet('<h3>' + (f === 'solda' ? '🔥 Solda de juntas e suportes' : '🧱 Montagem de armação') + '</h3><label class="f">Data do serviço</label><input type="date" id="fdt" max="' + today() + '" value="' + today() + '"><button class="btn block orange" id="fdok" style="margin-top:12px">Abrir</button>');
    b.querySelector('#fdok').onclick = function () {
      var dd = b.querySelector('#fdt').value || today(), id = 'FORM|' + S.colab + '|' + dd + '|' + f;
      DB.get('drafts', id).then(function (d) {
        S.draft = d || { id: id, form: f, date: dd, enc: S.colab, numero: 'FORMULÁRIO', supervisor: '', team: [], juntas: [], suportes: [], armacao: [], state: 'rascunho' };
        closeSheet(); S.view = f; render(); window.scrollTo(0, 0);
      });
    };
  }
  // envia a solda/armação do formulário de campo
  function formEnviar() {
    var d = S.draft; save(true);
    var n = d.form === 'solda' ? (d.juntas || []).filter(function (x) { return x.junta; }).length + (d.suportes || []).filter(function (x) { return x.tag; }).length : armLinhas(d).length;
    if (!n) return toast('Nada lançado ainda', 3000);
    if (d.form === 'solda' && (d.juntas || []).some(function (x) { return x.junta && !x.sit; })) return toast('Informe a situação de todas as juntas', 3500);
    if (d.form === 'solda' && (d.suportes || []).some(function (x) { return x.tag && !x.sit; })) return toast('Informe a situação de todos os suportes', 3500);
    d.state = 'fila';
    DB.put('drafts', d.id, d).then(function () { return enqueue({ type: 'form', draftId: d.id }); }).then(function () {
      toast(navigator.onLine ? 'Enviando…' : 'Sem internet: fica guardado e vai sozinho.', 3000);
      S.view = null; render(); if (navigator.onLine) sync().then(function () { toast('Formulário enviado ✓', 2500); });
    });
  }
  function sendForm(op) {
    return DB.get('drafts', op.draftId).then(function (d) {
      if (!d) return;
      return api('formEnvio', { colab: d.enc, tipo: d.form, date: d.date, juntas: (d.juntas || []).map(function (x) { return { area: x.area, doc: x.doc, rev: x.rev, fl: x.fl, linha: x.linha, diam: x.diam, junta: x.junta, sit: x.sit, soldador: x.soldador }; }), suportes: d.suportes || [], armacao: armLinhas(d) })
        .then(function () { d.state = 'enviado'; d.sentSig = sigRda(d); d.enviadoEm = nowStr(); return DB.put('drafts', d.id, d); });
    });
  }
  function formBar() {
    var d = S.draft;
    return '<div class="bottombar"><button class="btn ghost" id="fbvolta">‹ Voltar</button><button class="btn orange" id="fbenv">📤 ' + (d.state === 'enviado' ? 'Enviado ✓ · reenviar' : d.state === 'fila' ? 'Aguardando internet' : 'Enviar') + '</button></div>';
  }
  function formBind() {
    var v = document.getElementById('fbvolta'); if (!v) return;
    v.onclick = function () { save(true); S.view = null; render(); window.scrollTo(0, 0); };
    document.getElementById('fbenv').onclick = formEnviar;
  }
  // mesma regra do servidor: junta os lançamentos (o último vale; "desfazer" apaga)
  function caboApply(st, g) {
    var o = st[g.k] || (st[g.k] = {}), campo = { LANCADO: 'lan', LIGADO_DE: 'de', LIGADO_PARA: 'pa', FALTA_FORN: 'ff' };
    if (g.acao.indexOf('DESFAZ_') === 0) delete o[campo[g.acao.slice(7)]];
    else { var c = campo[g.acao]; if (c) { o[c] = { d: g.date, por: g.colab, m: g.metros === '' || g.metros == null ? '' : Number(g.metros), obs: g.obs || '', foto: g.fotoId ? 1 : 0, fila: 1 }; if (c === 'lan') delete o.ff; } }
    if (!Object.keys(o).length) delete st[g.k];
  }
  function cabosLoad(forca) {
    var base = DB.get('kv', 'cabosD').then(function (D) {
      if (D && !forca && D.colab === S.colab && Date.now() - (D.ts || 0) < 120000) return D;
      if (!navigator.onLine) { if (D) return D; throw new Error('Sem internet – abra uma vez com internet para baixar a lista de cabos'); }
      return api('cabos', { colab: S.colab }, 60000).then(function (r) { r.ts = Date.now(); r.colab = S.colab; return DB.put('kv', 'cabosD', r).then(function () { return r; }); })
        .catch(function (e) { if (D) return D; throw e; });
    });
    return base.then(function (D) {
      D = JSON.parse(JSON.stringify(D));
      return DB.all('queue').then(function (q) {
        q.map(function (it) { return it.value; }).filter(function (op) { return op.type === 'cabo'; }).sort(function (a, b) { return a.ts - b.ts; }).forEach(function (op) { caboApply(D.st, op); });
        S.cabD = D; return D;
      });
    });
  }
  function renderCabos() {
    S.cf = S.cf || { st: 'fl', fl: '', q: '' };
    var D = S.cabD;
    if (!D) {
      $app.innerHTML = '<div class="card"><p class="empty" style="margin:0">Carregando a lista de cabos…</p></div>';
      cabosLoad(false).then(function () { if (S.view === 'cabos') renderCabos(); }).catch(function (e) {
        $app.innerHTML = '<div class="card"><p class="empty">' + esc(e.message) + '</p></div><div class="bottombar"><button class="btn ghost" id="cvolta">‹ Voltar</button></div>';
        document.getElementById('cvolta').onclick = function () { S.view = 'colab'; render(); };
      });
      return;
    }
    var n = { fl: 0, lan: 0, lig: 0, ff: 0 }, fls = [];
    D.cabos.forEach(function (c) { n[window.caboSit(D.st[c.k]).k]++; if (fls.indexOf(c.fl) < 0) fls.push(c.fl); });
    var vis = D.cabos.filter(function (c) {
      var k = window.caboSit(D.st[c.k]).k;
      if (S.cf.fl && c.fl !== S.cf.fl) return false;
      return S.cf.st === 'todos' || k === S.cf.st;
    });
    var chip = function (k, t) { return '<button class="btn sm' + (S.cf.st === k ? '' : ' ghost') + '" data-cst="' + k + '">' + t + '</button>'; };
    var h = '<div class="rdahead" style="background:linear-gradient(135deg,#00695c,#26a69a)"><div class="num">🔌 LANÇAMENTO DE CABOS</div><div class="who">' + esc(S.colab) + '</div><div class="meta">' + D.cabos.length + ' cabos · ' + n.lig + ' ligados · ' + n.lan + ' lançados · ' + n.fl + ' falta lançar · ' + n.ff + ' falta fornecimento</div></div>' +
      (D.cabos.length ? '' : '<div class="alert">A lista de cabos ainda não foi importada pela administração.</div>') +
      '<div class="row" style="gap:8px;margin-bottom:10px"><button class="btn" id="cpdf">📄 PDF completo</button><button class="btn" id="cpdfl">📄 PDF só lançados</button><button class="btn orange" id="cnovo">＋ Cabo novo</button></div>' +
      '<div class="row" style="flex-wrap:wrap;gap:6px;margin-bottom:8px">' + chip('fl', 'Falta lançar (' + n.fl + ')') + chip('lan', 'Lançados (' + n.lan + ')') + chip('lig', 'Ligados (' + n.lig + ')') + chip('ff', 'Falta fornec. (' + n.ff + ')') + chip('todos', 'Todos') + '</div>' +
      '<select id="cfl" style="margin-bottom:8px"><option value="">Todas as folhas</option>' + fls.map(function (f) { return '<option' + (S.cf.fl === f ? ' selected' : '') + '>' + esc(f) + '</option>'; }).join('') + '</select>' +
      '<div class="search"><input id="cq" placeholder="Procure o cabo, DE ou PARA" value="' + esc(S.cf.q) + '"></div><div id="clist"></div>' +
      '<div class="bottombar"><button class="btn ghost" id="cvolta">‹ Voltar</button><button class="btn ghost" id="catu">🔄 Atualizar</button></div>';
    $app.innerHTML = h;
    var lista = function () {
      var nq2 = norm(S.cf.q);
      var v2 = vis.filter(function (c) { return !nq2 || norm([c.id, c.de, c.para, c.item].join(' ')).indexOf(nq2) >= 0; });
      document.getElementById('clist').innerHTML = (v2.length ? '' : '<div class="card"><p class="empty" style="margin:0">Nenhum cabo aqui.</p></div>') + v2.slice(0, 300).map(function (c) {
        var o = D.st[c.k] || {}, s = window.caboSit(o), fila = ['lan', 'de', 'pa', 'ff'].some(function (x) { return o[x] && o[x].fila; });
        var bg = s.c ? 'rgb(' + s.c.join(',') + ')' : '#fff';
        return '<button class="card" data-ck="' + esc(c.k) + '" style="display:block;width:100%;text-align:left;padding:10px 12px;border:1px solid #e3e7ef;cursor:pointer;background:' + bg + '">' +
          '<div style="display:flex;justify-content:space-between;gap:8px"><b style="font-size:16px">' + esc(c.id) + '</b><small style="color:' + s.cor + ';font-weight:700;text-align:right">' + esc(s.t) + (fila ? ' ⏳' : '') + '</small></div>' +
          '<div class="small" style="margin-top:2px"><b>DE</b> ' + esc(c.de.replace(/\n/g, ' ')) + ' → <b>PARA</b> ' + esc(c.para.replace(/\n/g, ' ')) + '</div>' +
          '<div class="small muted">' + esc(['item ' + c.item, c.ncab && c.ncab !== '-' ? c.ncab + ' cabo(s)' : '', c.ncond && c.ncond !== '-' ? c.ncond + ' cond.' : '', c.secao && c.secao !== '-' ? c.secao + ' mm²' : '', c.total && c.total !== '-' ? c.total + ' m' : ''].filter(String).join(' · ')) +
          (o.lan ? ' · lançado ' + br(o.lan.d) + (o.lan.m !== '' && o.lan.m != null ? ' (' + o.lan.m + ' m)' : '') : '') + '</div></button>';
      }).join('') + (v2.length > 300 ? '<p class="small muted">Mostrando 300 de ' + v2.length + ' – use a busca.</p>' : '');
      [].forEach.call(document.querySelectorAll('[data-ck]'), function (b) { b.onclick = function () { caboItem(D.cabos.filter(function (c) { return c.k === b.dataset.ck; })[0]); }; });
    };
    lista();
    document.getElementById('cq').oninput = function () { S.cf.q = this.value; lista(); };
    document.getElementById('cfl').onchange = function () { S.cf.fl = this.value; renderCabos(); };
    [].forEach.call(document.querySelectorAll('[data-cst]'), function (b) { b.onclick = function () { S.cf.st = b.dataset.cst; renderCabos(); }; });
    document.getElementById('cvolta').onclick = function () { S.view = 'colab'; S.cabD = null; render(); window.scrollTo(0, 0); };
    document.getElementById('catu').onclick = function () { toast('Atualizando…', 1500); (navigator.onLine ? sync() : Promise.resolve()).then(function () { return cabosLoad(true); }).then(function () { if (S.view === 'cabos') renderCabos(); toast('Lista atualizada ✓', 2000); }).catch(function (e) { toast(e.message, 4000); }); };
    document.getElementById('cpdf').onclick = function () { cabosPdf(); };
    document.getElementById('cpdfl').onclick = function () { cabosPdf('lan'); };
    document.getElementById('cnovo').onclick = function () {
      window.caboNovoForm(function (v) {
        if (!navigator.onLine) return Promise.reject(new Error('Precisa de internet para cadastrar o cabo'));
        return api('caboNovo', Object.assign({ colab: S.colab }, v), 60000).then(function () { return cabosLoad(true); }).then(function () { S.cf.st = 'todos'; S.cf.fl = ''; S.cf.q = v.id; renderCabos(); toast('Cabo ' + v.id + ' cadastrado ✓', 3000); });
      }, sheet, closeSheet, toast);
    };
    if (!S.cabFresh && navigator.onLine) { S.cabFresh = 1; cabosLoad(true).then(function () { if (S.view === 'cabos' && document.getElementById('sheet').classList.contains('hidden')) { var y = window.scrollY; renderCabos(); window.scrollTo(0, y); } }).catch(function () { }); }
  }
  function caboItem(c) {
    if (!c) return;
    var o = S.cabD.st[c.k] || {}, s = window.caboSit(o), foto = null;
    var info = function (x, t) { return x ? '<div class="small" style="margin:2px 0">✓ <b>' + t + '</b> em ' + br(x.d) + (x.m !== '' && x.m != null ? ' · ' + x.m + ' m' : '') + (x.por ? ' · ' + esc(x.por) : '') + (x.obs ? ' · ' + esc(x.obs) : '') + (x.fila ? ' ⏳' : '') + '</div>' : ''; };
    var b = sheet('<h3 style="margin-bottom:2px">' + esc(c.id) + '</h3><p class="small muted" style="margin:0 0 6px">' + esc(c.fl) + ' · item ' + esc(c.item) + '</p>' +
      '<div class="small" style="background:#f3f5f9;border-radius:10px;padding:8px;margin-bottom:8px"><b>DE:</b> ' + esc(c.de) + '<br><b>PARA:</b> ' + esc(c.para) + '<br>' +
      esc([c.tensao && c.tensao !== '-' ? c.tensao + ' V' : '', c.ncab && c.ncab !== '-' ? c.ncab + ' cabo(s)' : '', c.ncond && c.ncond !== '-' ? c.ncond + ' cond.' : '', c.secao && c.secao !== '-' ? c.secao + ' mm²' : '', c.isol, c.total && c.total !== '-' ? 'total ' + c.total + ' m' : ''].filter(String).join(' · ')) + (c.obs ? '<br><i>' + esc(c.obs.slice(0, 200)) + '</i>' : '') + '</div>' +
      '<p style="margin:0 0 6px;font-weight:700;color:' + s.cor + '">' + esc(s.t) + '</p>' + info(o.lan, 'Lançado') + info(o.de, 'Ligado DE') + info(o.pa, 'Ligado PARA') + info(o.ff, 'Falta fornecimento') +
      '<label class="f">Data</label><input type="date" id="cdt" value="' + today() + '" max="' + today() + '">' +
      (!o.lan ? '<label class="f">Metragem real lançada (m)</label><input type="number" inputmode="decimal" id="cmt" placeholder="' + esc(c.total && c.total !== '-' ? 'lista: ' + c.total + ' m' : 'metros') + '">' : '') +
      '<label class="f">Observação</label><textarea id="cobs" placeholder="Ex.: passou pela eletrocalha nova"></textarea>' +
      '<label class="f">Foto (opcional)</label><div class="photos" id="cfoto"><label class="add"><i>📷</i>Foto<input type="file" accept="image/*" capture="environment" class="hidden" id="ccam"></label><label class="add"><i>🖼</i>Galeria<input type="file" accept="image/*" class="hidden" id="cgal"></label></div>' +
      '<div style="display:grid;gap:8px;margin-top:10px">' +
      (!o.lan ? '<button class="btn block" data-ca="LANCADO" style="background:#f9a825;border-color:#f9a825;color:#222">✓ LANÇADO</button>' : '') +
      (!o.de ? '<button class="btn block" data-ca="LIGADO_DE" style="background:#1e8e3e;border-color:#1e8e3e">🔌 LIGADO no DE<br><small>' + esc(c.de.replace(/\n/g, ' ')) + '</small></button>' : '') +
      (!o.pa ? '<button class="btn block" data-ca="LIGADO_PARA" style="background:#1e8e3e;border-color:#1e8e3e">🔌 LIGADO no PARA<br><small>' + esc(c.para.replace(/\n/g, ' ')) + '</small></button>' : '') +
      (!o.lan && !o.ff ? '<button class="btn block danger" data-ca="FALTA_FORN">⚠ FALTA FORNECIMENTO</button>' : '') +
      '</div><div class="row" style="flex-wrap:wrap;gap:6px;margin-top:12px">' +
      (o.lan ? '<button class="btn sm ghost" data-cd="LANCADO">↩ Desfazer lançado</button>' : '') + (o.de ? '<button class="btn sm ghost" data-cd="LIGADO_DE">↩ Desfazer ligado DE</button>' : '') +
      (o.pa ? '<button class="btn sm ghost" data-cd="LIGADO_PARA">↩ Desfazer ligado PARA</button>' : '') + (o.ff ? '<button class="btn sm ghost" data-cd="FALTA_FORN">↩ Tirar falta fornecimento</button>' : '') + '</div>' +
      '<button class="btn block ghost" id="ccanc" style="margin-top:10px">Fechar</button>');
    var pegaFoto = function (inp, cam) {
      inp.onchange = function () {
        var f = inp.files[0]; if (!f) return; var taken = cam ? new Date() : new Date(f.lastModified || Date.now());
        stampPhoto(f, taken, { date: today(), enc: S.colab }).then(function (res) {
          foto = { id: 'ph_' + uid(), data: res.data, thumb: res.thumb, takenAt: fmtDT(taken) };
          b.querySelector('#cfoto').insertAdjacentHTML('afterbegin', '<div class="ph"><img src="' + res.thumb + '"></div>');
        }).catch(function (e) { alert('Não foi possível ler a foto: ' + e.message); });
      };
    };
    pegaFoto(b.querySelector('#ccam'), true); pegaFoto(b.querySelector('#cgal'), false);
    b.querySelector('#ccanc').onclick = closeSheet;
    var grava = function (acao) {
      var dt = b.querySelector('#cdt').value || today(), mt = b.querySelector('#cmt'), obs = b.querySelector('#cobs').value.trim();
      if (dt > today()) return toast('A data não pode ser no futuro', 3000);
      if (acao === 'FALTA_FORN' && !obs && !confirm('Marcar como FALTA FORNECIMENTO sem observação?')) return;
      var op = { type: 'cabo', rid: 'CR-' + uid(), k: c.k, id: c.id, acao: acao, colab: S.colab, date: dt, metros: acao === 'LANCADO' && mt && mt.value !== '' ? Number(String(mt.value).replace(',', '.')) : '', obs: acao.indexOf('DESFAZ_') === 0 ? '' : obs, fotoId: foto && acao.indexOf('DESFAZ_') < 0 ? foto.id : '' };
      (op.fotoId ? DB.put('photos', foto.id, { data: foto.data, thumb: foto.thumb, takenAt: foto.takenAt, rda: 'cabo' }) : Promise.resolve()).then(function () { return enqueue(op); }).then(function () {
        caboApply(S.cabD.st, op); closeSheet();
        toast({ LANCADO: 'Lançado ✓', LIGADO_DE: 'Ligado no DE ✓', LIGADO_PARA: 'Ligado no PARA ✓', FALTA_FORN: 'Marcado falta fornecimento' }[acao] || 'Desfeito ✓', 2500);
        var y = window.scrollY; renderCabos(); window.scrollTo(0, y);
        if (navigator.onLine) sync().then(function () { return cabosLoad(true); }).then(function () { if (S.view === 'cabos' && document.getElementById('sheet').classList.contains('hidden')) { var y2 = window.scrollY; renderCabos(); window.scrollTo(0, y2); } }).catch(function () { });
      });
    };
    [].forEach.call(b.querySelectorAll('[data-ca]'), function (bt) { bt.onclick = function () { grava(bt.dataset.ca); }; });
    [].forEach.call(b.querySelectorAll('[data-cd]'), function (bt) { bt.onclick = function () { if (confirm('Desfazer "' + bt.textContent.replace('↩ ', '') + '" do cabo ' + c.id + '?')) grava('DESFAZ_' + bt.dataset.cd); }; });
  }
  // formulário de cabo novo (campo e ADM): TAG, metros e bitola; DE/PARA opcionais
  window.caboNovoForm = function (salvar, abre, fecha, aviso) {
    var b = abre('<h3>＋ Cadastrar cabo</h3><p class="small muted" style="margin-top:0">Para cabo que não está na lista de cabos nem nos diagramas.</p>' +
      '<label class="f">TAG do cabo *</label><input id="nct" autocapitalize="characters" placeholder="Ex.: 1011CJTR0001C05">' +
      '<div class="grid2"><div><label class="f">Metros</label><input id="ncm" type="number" inputmode="decimal" placeholder="m"></div><div><label class="f">Bitola (mm²)</label><input id="ncs" list="ncsl" placeholder="Ex.: 2,5"><datalist id="ncsl"><option value="0,5"><option value="0,75"><option value="1"><option value="1,5"><option value="2,5"><option value="4"><option value="6"><option value="10"><option value="16"><option value="25"><option value="35"><option value="50"><option value="70"><option value="95"><option value="120"><option value="150"><option value="185"><option value="240"></datalist></div></div>' +
      '<label class="f">Nº de condutores (opcional)</label><input id="ncc" placeholder="Ex.: 3x ou 4">' +
      '<label class="f">DE (opcional)</label><input id="ncd" autocapitalize="characters"><label class="f">PARA (opcional)</label><input id="ncp" autocapitalize="characters">' +
      '<label class="f">Observação</label><input id="nco">' +
      '<div class="row" style="margin-top:12px"><button class="btn ghost" id="ncx">Cancelar</button><button class="btn" id="ncok">Cadastrar</button></div>');
    b.querySelector('#ncx').onclick = fecha;
    b.querySelector('#ncok').onclick = function () {
      var g = function (id) { return b.querySelector(id).value.trim(); };
      var v = { id: g('#nct').toUpperCase(), total: g('#ncm').replace(',', '.'), secao: g('#ncs'), ncond: g('#ncc'), de: g('#ncd'), para: g('#ncp'), obs: g('#nco') };
      if (!v.id) return aviso('Informe a TAG do cabo', 3000);
      var bt = b.querySelector('#ncok'); bt.disabled = true; bt.textContent = 'Cadastrando…';
      salvar(v).then(function () { fecha(); }).catch(function (e) { bt.disabled = false; bt.textContent = 'Cadastrar'; aviso(e.message, 4000); });
    };
  };
  function sendCabo(op) {
    var up = op.fotoId ? DB.get('photos', op.fotoId).then(function (ph) {
      if (!ph) return '';
      if (ph.fileId) return ph.fileId;
      return fotoEnvio(ph.data).then(function (dados) {
        return api('uploadPhoto', { id: op.fotoId, rdaId: '', rdaNum: 'CABOS', date: op.date, enc: op.colab, disc: 'ELETRICA', ativ: 'Cabo ' + op.id, fileName: op.date + ' - CABO ' + op.id + ' - ' + norm(op.colab) + '.jpg', takenAt: ph.takenAt, data: dados }, 120000);
      }).then(function (r) { ph.fileId = r.fileId; return DB.put('photos', op.fotoId, ph).then(function () { return r.fileId; }); });
    }) : Promise.resolve('');
    return up.then(function (fid) { return api('caboReg', { rid: op.rid, k: op.k, id: op.id, acao: op.acao, colab: op.colab, date: op.date, metros: op.metros, obs: op.obs, foto: fid }); });
  }
  function carregaJs(src) {
    return new Promise(function (res, rej) {
      if (document.querySelector('script[src="' + src + '"]')) return res();
      var sc = document.createElement('script'); sc.src = src; sc.onload = res; sc.onerror = function () { rej(new Error('Falha ao carregar ' + src)); }; document.head.appendChild(sc);
    });
  }
  function cabosPdf(so) {
    toast('Montando o PDF…', 8000);
    carregaJs('pdf-lib.min.js').then(function () { return carregaJs('pdfa.js'); }).then(function () {
      return fetch('logo.jpg').then(function (r) { return r.blob(); }).then(function (bl) { return new Promise(function (res) { var f = new FileReader(); f.onload = function () { res(f.result); }; f.onerror = function () { res(''); }; f.readAsDataURL(bl); }); }).catch(function () { return ''; });
    }).then(function (logo) {
      return window.newPdfDoc().then(function (doc) {
        window.buildCabosPdf(S.cabD, { so: so, logo: logo, emitido: br(today()) + ' ' + new Date().toTimeString().slice(0, 5), por: S.colab }, doc);
        return doc.save(today() + ' - Lista de cabos' + (so === 'lan' ? ' (so lancados)' : '') + ' - ' + norm(S.colab) + '.pdf');
      });
    }).then(function () { toast('PDF pronto ✓', 2500); }).catch(function (e) { toast('Erro no PDF: ' + e.message, 5000); });
  }

  /* ---------------- 🧾 RNP – Recursos não programados (FO-07-001): funciona sem internet; a administração aprova ---------------- */
  var RNP_ORIG = ['Retrabalho', 'Não conformidade', 'Falta de projeto', 'Erro de projeto', 'Revisão de projeto', 'Solicitação do cliente', 'Interferência', 'Falta de liberação de área'];
  function rnpSrv() { return (S.boot && S.boot.rnp) || []; }
  function rnpLocKey() { return 'rnpLoc:' + S.me.nome; }
  function rnpLoc() { return DB.get('kv', rnpLocKey()).then(function (m) { return m || {}; }); }
  function rnpDraftKey() { return 'rnpDraft:' + S.me.nome; }
  function rnpN(x) { var n = Number(String(x == null ? '' : x).replace(',', '.')); return isNaN(n) ? 0 : n; }
  function rnpFmt(n) { return String(Math.round(n * 100) / 100).replace('.', ','); }
  function rnpHH(h) { return rnpN(h.qtd) * (rnpN(h.horas) + rnpN(h.he)) * (rnpN(h.dias) || 1); }
  function rnpResumo() {
    var l = rnpSrv(), ag = l.filter(function (x) { return x.st === 'AGUARDANDO'; }).length, rp = l.filter(function (x) { return x.st === 'REPROVADA'; }).length;
    return rp ? rp + ' para corrigir' + (ag ? ' · ' + ag + ' aguardando' : '') : ag ? ag + ' aguardando aprovação' : 'Retrabalho, não conformidade, falta de projeto…';
  }
  function rnpSit(st) {
    return st === 'APROVADA' ? { t: '✓ aprovado', c: '#1e8e3e' } : st === 'REPROVADA' ? { t: '✗ não aprovado – toque para corrigir', c: '#d93025' } : st === 'AGUARDANDO' ? { t: '🕓 aguardando aprovação', c: '#a16207' } : { t: '⏳ no celular – envia quando tiver internet', c: '#6b7280' };
  }
  function rnpNovo() {
    var sup = !!S.me.sup;
    return { id: 'RNP' + uid(), date: today(), papel: sup ? 'SUP' : 'ENC', por: S.me.nome, enc: sup ? '' : S.me.nome, sup: sup ? S.me.nome : (S.me.supervisor || ''), disc: sup ? '' : (S.me.disciplina || ''), origem: [], area: '', areaCod: '', tags: [], projetos: [], projeto: '', desc: '', dias: '', ini: today(), fim: '', hh: [{}], maq: [], mat: [], fotos: [], uid: 'rnp' };
  }
  function renderRnp() {
    rnpLoc().then(function (loc) {
      var srv = rnpSrv(), ids = {}, l = [];
      srv.forEach(function (x) { ids[x.id] = 1; l.push(x); });
      Object.keys(loc).forEach(function (k) { var x = loc[k]; if (!ids[k] || (x.ts > (x.okTs || 0))) { if (ids[k]) l = l.filter(function (y) { return y.id !== k; }); l.push({ id: k, num: '', date: x.d.date, origem: x.d.origem, desc: x.d.desc, area: x.d.area, st: '', local: 1 }); } });
      l.sort(function (a, b) { return (b.date || '').localeCompare(a.date || '') || (b.num || '').localeCompare(a.num || ''); });
      var h = '<div class="rdahead"><div class="num">🧾 RNP</div><div class="who">' + esc(S.me.nome) + '</div><div class="meta">Recursos não programados (FO-07-001) · ' + rnpResumo() + '</div></div>' +
        '<button class="btn big orange block" id="rnpnovo" style="margin-bottom:10px">＋ Novo RNP</button><div id="rnpdr"></div>';
      if (!l.length) h += '<div class="card"><p class="empty" style="margin:0">Nenhum RNP lançado ainda.</p></div>';
      l.forEach(function (x) {
        var s = rnpSit(x.local ? '' : x.st);
        h += '<button class="card" data-rn="' + esc(x.id) + '" style="display:block;width:100%;text-align:left;padding:12px;border:1px solid #e3e7ef;cursor:pointer">' +
          '<div style="display:flex;justify-content:space-between;gap:8px"><b>' + esc(x.num || 'RNP (sem nº ainda)') + ' · ' + br(x.date) + '</b><small style="color:' + s.c + ';font-weight:700;text-align:right">' + esc(s.t) + '</small></div>' +
          '<div class="small" style="margin-top:2px;color:#0b2a5b;font-weight:700">' + esc((x.origem || []).join(' · ')) + '</div>' +
          '<div style="margin:4px 0;font-size:15px">' + esc(x.desc) + '</div>' + (x.area ? '<div class="small muted">' + esc(x.area) + '</div>' : '') +
          (x.st === 'REPROVADA' && x.motivo ? '<div class="alert" style="margin-top:6px">Motivo: ' + esc(x.motivo) + '</div>' : '') + '</button>';
      });
      h += '<div class="bottombar"><button class="btn ghost" id="rnvolta">‹ ' + (S.me.sup ? 'Voltar' : 'Voltar ao RDA') + '</button></div>';
      $app.innerHTML = h;
      DB.get('kv', rnpDraftKey()).then(function (dr) {
        if (dr && document.getElementById('rnpdr')) {
          document.getElementById('rnpdr').innerHTML = '<div class="alert" style="margin-bottom:10px">Você tem um RNP começado (' + br(dr.date) + (dr.desc ? ': ' + esc(dr.desc.slice(0, 50)) : '') + ').<div class="row" style="margin-top:6px"><button class="btn sm" id="rnpcont">Continuar</button><button class="btn sm ghost" id="rnpdesc">Descartar</button></div></div>';
          document.getElementById('rnpcont').onclick = function () { S.rnpD = dr; S.view = 'rnpf'; render(); window.scrollTo(0, 0); };
          document.getElementById('rnpdesc').onclick = function () { if (confirm('Descartar o RNP começado?')) DB.del('kv', rnpDraftKey()).then(renderRnp); };
        }
      });
      document.getElementById('rnvolta').onclick = function () { S.view = null; render(); window.scrollTo(0, 0); };
      document.getElementById('rnpnovo').onclick = function () {
        DB.get('kv', rnpDraftKey()).then(function (dr) {
          if (dr && !confirm('Já tem um RNP começado. Começar outro e descartar aquele?')) return;
          S.rnpD = rnpNovo(); DB.put('kv', rnpDraftKey(), S.rnpD).then(function () { S.view = 'rnpf'; render(); window.scrollTo(0, 0); });
        });
      };
      [].forEach.call(document.querySelectorAll('[data-rn]'), function (b) {
        b.onclick = function () {
          var x = l.filter(function (y) { return y.id === b.dataset.rn; })[0]; if (!x) return;
          if (x.st === 'REPROVADA' && !x.local) {
            var srvx = srv.filter(function (y) { return y.id === x.id; })[0], r = JSON.parse(JSON.stringify((srvx && srvx.r) || {}));
            if (!r.id) return toast('Atualize o app com internet para abrir este RNP', 3000);
            r.fotos = (r.fotos || []).map(function (f) { return typeof f === 'string' ? { fileId: f } : f; });
            r.hh = r.hh && r.hh.length ? r.hh : [{}]; r.maq = r.maq || []; r.mat = r.mat || []; r.tags = r.tags || []; r.projetos = r.desenhos || r.projetos || []; r.uid = 'rnp';
            if (!confirm('Abrir o ' + x.num + ' para corrigir e enviar de novo?')) return;
            S.rnpD = r; DB.put('kv', rnpDraftKey(), r).then(function () { S.view = 'rnpf'; render(); window.scrollTo(0, 0); });
            return;
          }
          var d = x.local ? loc[x.id].d : (rnpSrv().filter(function (y) { return y.id === x.id; })[0] || x);
          sheet('<h3>' + esc(x.num || 'RNP') + ' · ' + br(x.date) + '</h3><p class="small" style="margin:0 0 6px;color:' + rnpSit(x.local ? '' : x.st).c + '"><b>' + esc(rnpSit(x.local ? '' : x.st).t) + '</b></p>' +
            '<p style="margin:0 0 6px"><b>' + esc((x.origem || []).join(' · ')) + '</b></p><p style="margin:0 0 6px">' + esc(d.desc || x.desc) + '</p>' + (x.area ? '<p class="small muted" style="margin:0">' + esc(x.area) + '</p>' : '') +
            '<button class="btn block ghost" id="rnok" style="margin-top:12px">Fechar</button>').querySelector('#rnok').onclick = closeSheet;
        };
      });
    });
  }
  function rnpSave() { if (S.rnpD) return DB.put('kv', rnpDraftKey(), S.rnpD); return Promise.resolve(); }
  function renderRnpForm() {
    var d = S.rnpD; if (!d) { S.view = 'rnp'; return render(); }
    var funcoes = {}; ((S.boot && S.boot.efetivo) || []).forEach(function (p) { if (p.funcao) funcoes[p.funcao] = 1; });
    var eqs = {}; ((S.boot && S.boot.equipamentos) || []).forEach(function (e) { if (e.d) eqs[e.d] = 1; });
    var encs = S.me.sup ? ((S.supD && S.supD.encarregados) || []).map(function (e) { return e.nome; }) : [];
    var inp = function (k, v, o) { o = o || {}; return '<input data-rk="' + k + '" value="' + esc(v == null ? '' : v) + '"' + (o.t ? ' type="' + o.t + '"' : '') + (o.n ? ' inputmode="decimal"' : '') + (o.l ? ' list="' + o.l + '"' : '') + (o.p ? ' placeholder="' + esc(o.p) + '"' : '') + ' style="width:100%;min-width:0;box-sizing:border-box">'; };
    var lab = function (t) { return '<label class="f" style="margin-top:6px">' + t + '</label>'; };
    var g2 = function (a, b) { return '<div class="grid2"><div>' + a + '</div><div>' + b + '</div></div>'; };
    var g3 = function (a, b, c) { return '<div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:8px"><div>' + a + '</div><div>' + b + '</div><div>' + c + '</div></div>'; };
    var h = '<div class="rdahead"><div class="num">🧾 ' + esc(d.num || 'NOVO RNP') + '</div><div class="who">Recursos não programados</div><div class="meta">FO-07-001 · ' + esc(S.me.nome) + ' · fica salvo no celular enquanto você preenche</div></div>';
    if (d.motivo) h += '<div class="alert" style="margin-bottom:10px">Voltou da administração: ' + esc(d.motivo) + '</div>';
    // cabeçalho
    h += '<div class="card"><div class="card-h"><h2>Origem da atividade</h2></div><div class="chips" id="rnorig">' + RNP_ORIG.map(function (o) { return '<button data-ro="' + esc(o) + '" class="' + (d.origem.indexOf(o) >= 0 ? 'sel' : '') + '">' + esc(o) + '</button>'; }).join('') + '</div>' +
      g2(lab('Data') + inp('date', d.date, { t: 'date' }), lab('Encarregado') + (S.me.sup ? '<select data-rk="enc" style="width:100%"><option value="">— escolher —</option>' + encs.map(function (n) { return '<option' + (d.enc === n ? ' selected' : '') + '>' + esc(n) + '</option>'; }).join('') + '</select>' : '<input value="' + esc(d.enc) + '" disabled style="width:100%;min-width:0;box-sizing:border-box">')) +
      lab('Supervisor') + inp('sup', d.sup, { p: 'Nome do supervisor' }) +
      lab('Área de ocorrência') + '<button class="pick" id="rnarea">' + (d.area ? esc(d.area) : '<span class="muted">Toque para escolher a área</span>') + '</button>' +
      lab('Equipamento / TAG') + '<div class="rbox">' + d.tags.map(function (v, i) { return '<span class="rchip">' + esc(v) + '<button data-rmt="tags" data-i="' + i + '">✕</button></span>'; }).join('') + '<button class="pick sm" id="rntag">＋ TAG</button></div>' +
      lab('Nº desenho relacionado') + '<div class="rbox">' + d.projetos.map(function (v, i) { return '<span class="rchip">' + esc(v) + '<button data-rmt="projetos" data-i="' + i + '">✕</button></span>'; }).join('') + '<button class="pick sm" id="rnproj">＋ Desenho</button></div>' +
      lab('Projeto: cliente / título') + inp('projeto', d.projeto, { p: 'Ex.: título do desenho' }) +
      lab('Descrição *') + '<textarea data-rk="desc" placeholder="O que aconteceu e o que precisa ser feito" style="min-height:90px">' + esc(d.desc) + '</textarea></div>';
    h += '<div class="card"><div class="card-h"><h2>Previsão de execução</h2></div>' + g3(lab('Dias estimados') + inp('dias', d.dias, { n: 1, t: 'number' }), lab('Data início') + inp('ini', d.ini, { t: 'date' }), lab('Data término') + inp('fim', d.fim, { t: 'date' })) + '</div>';
    // 1 - homem hora
    var tHH = 0, tP = 0; d.hh.forEach(function (x) { tHH += rnpHH(x); tP += rnpN(x.qtd); });
    h += '<div class="card"><div class="card-h"><h2><span class="n">1</span>Recurso homem-hora</h2></div><datalist id="rnfun">' + Object.keys(funcoes).sort().map(function (f) { return '<option value="' + esc(f) + '">'; }).join('') + '</datalist>';
    d.hh.forEach(function (x, i) {
      var k = 'hh.' + i + '.';
      h += '<div style="border:1px solid #e3e7ef;border-radius:10px;padding:8px;margin-bottom:8px"><div style="display:flex;justify-content:space-between"><b>Item ' + (i + 1) + '</b><button class="btn sm ghost" data-rdel="hh" data-i="' + i + '">✕</button></div>' +
        lab('Função') + inp(k + 'funcao', x.funcao, { l: 'rnfun', p: 'Ex.: MONTADOR' }) +
        g3(lab('Qtd') + inp(k + 'qtd', x.qtd, { n: 1, t: 'number' }), lab('Início') + inp(k + 'hi', x.hi, { t: 'time' }), lab('Término') + inp(k + 'hf', x.hf, { t: 'time' })) +
        g3(lab('Qte horas') + inp(k + 'horas', x.horas, { n: 1, t: 'number' }), lab('Horas extras') + inp(k + 'he', x.he, { n: 1, t: 'number' }), lab('Dias trab.') + inp(k + 'dias', x.dias, { n: 1, t: 'number' })) +
        lab('Observação') + inp(k + 'obs', x.obs) + '<div class="small muted" style="text-align:right;margin-top:4px" data-hhl="' + i + '">' + rnpFmt(rnpHH(x)) + ' HH</div></div>';
    });
    h += '<button class="btn sm" data-radd="hh">＋ Função</button><div class="small" style="margin-top:6px" id="rnhht"><b>' + tP + '</b> pessoa(s) · <b>' + rnpFmt(tHH) + '</b> HH</div></div>';
    // 2 - máquina
    h += '<div class="card"><div class="card-h"><h2><span class="n">2</span>Recurso máquina</h2></div><datalist id="rneq">' + Object.keys(eqs).sort().map(function (f) { return '<option value="' + esc(f) + '">'; }).join('') + '</datalist>';
    if (!d.maq.length) h += '<p class="small muted" style="margin-top:0">Nenhum equipamento.</p>';
    d.maq.forEach(function (x, i) {
      var k = 'maq.' + i + '.';
      h += '<div style="border:1px solid #e3e7ef;border-radius:10px;padding:8px;margin-bottom:8px"><div style="display:flex;justify-content:space-between"><b>Item ' + (i + 1) + '</b><button class="btn sm ghost" data-rdel="maq" data-i="' + i + '">✕</button></div>' +
        lab('Equipamento') + inp(k + 'eq', x.eq, { l: 'rneq', p: 'Ex.: GUINDASTE 50 T' }) +
        g3(lab('Qtd') + inp(k + 'qtd', x.qtd, { n: 1, t: 'number' }), lab('Início') + inp(k + 'hi', x.hi, { t: 'time' }), lab('Término') + inp(k + 'hf', x.hf, { t: 'time' })) +
        g2(lab('Qte horas') + inp(k + 'horas', x.horas, { n: 1, t: 'number' }), lab('Dias trab.') + inp(k + 'dias', x.dias, { n: 1, t: 'number' })) +
        lab('Observação') + inp(k + 'obs', x.obs) + '</div>';
    });
    h += '<button class="btn sm" data-radd="maq">＋ Equipamento</button></div>';
    // 3 - materiais
    h += '<div class="card"><div class="card-h"><h2><span class="n">3</span>Recursos materiais</h2></div>';
    if (!d.mat.length) h += '<p class="small muted" style="margin-top:0">Nenhum material.</p>';
    d.mat.forEach(function (x, i) {
      var k = 'mat.' + i + '.';
      h += '<div style="border:1px solid #e3e7ef;border-radius:10px;padding:8px;margin-bottom:8px"><div style="display:flex;justify-content:space-between"><b>Item ' + (i + 1) + '</b><button class="btn sm ghost" data-rdel="mat" data-i="' + i + '">✕</button></div>' +
        lab('Especificação do material') + inp(k + 'esp', x.esp) + g2(lab('Und') + inp(k + 'und', x.und, { p: 'm, kg, pç…' }), lab('Qtd') + inp(k + 'qtd', x.qtd, { n: 1, t: 'number' })) + lab('Observação') + inp(k + 'obs', x.obs) + '</div>';
    });
    h += '<button class="btn sm" data-radd="mat">＋ Material</button></div>';
    // fotos
    h += '<div class="card"><div class="card-h"><h2>Fotos (opcional)</h2></div><div class="photos" id="rnfotos">' + d.fotos.map(function (f, i) { return '<div class="ph">' + (f.thumb ? '<img src="' + f.thumb + '">' : '<div style="display:flex;align-items:center;justify-content:center;height:100%;font-size:12px;text-align:center">📷 já enviada</div>') + '<button data-rfdel="' + i + '" style="position:absolute;top:2px;right:2px">✕</button></div>'; }).join('') +
      '<label class="add"><i>📷</i>Foto<input type="file" accept="image/*" capture="environment" class="hidden" id="rncam"></label><label class="add"><i>🖼</i>Galeria<input type="file" accept="image/*" multiple class="hidden" id="rngal"></label></div></div>';
    h += '<button class="btn big orange block" id="rnenv">Enviar para aprovação</button><div class="bottombar"><button class="btn ghost" id="rnvolta2">‹ Voltar (fica salvo)</button><button class="btn ghost" id="rndesc2">🗑 Descartar</button></div>';
    $app.innerHTML = h;
    var q = function (s) { return $app.querySelector(s); };
    var setK = function (k, v) { var p = k.split('.'); if (p.length === 1) d[p[0]] = v; else d[p[0]][+p[1]][p[2]] = v; };
    var hrs = function (a, b) { if (!a || !b) return ''; var x = a.split(':'), y = b.split(':'), m = (+y[0] * 60 + +y[1]) - (+x[0] * 60 + +x[1]); if (m < 0) m += 1440; return String(Math.round(m / 60 * 100) / 100); };
    [].forEach.call($app.querySelectorAll('[data-rk]'), function (el) {
      el.oninput = el.onchange = function () {
        var k = el.dataset.rk; setK(k, el.value);
        var p = k.split('.');
        if (p.length === 3 && (p[2] === 'hi' || p[2] === 'hf')) { var it = d[p[0]][+p[1]], hv = hrs(it.hi, it.hf); if (hv) { it.horas = hv; var hi = q('[data-rk="' + p[0] + '.' + p[1] + '.horas"]'); if (hi) hi.value = hv; } }
        if (p[0] === 'hh') { var t = 0, tp = 0; d.hh.forEach(function (x, i) { t += rnpHH(x); tp += rnpN(x.qtd); var e = q('[data-hhl="' + i + '"]'); if (e) e.textContent = rnpFmt(rnpHH(x)) + ' HH'; }); q('#rnhht').innerHTML = '<b>' + tp + '</b> pessoa(s) · <b>' + rnpFmt(t) + '</b> HH'; }
        if (k === 'enc' && S.me.sup) { var e = ((S.supD && S.supD.encarregados) || []).filter(function (x) { return x.nome === el.value; })[0]; d.disc = e ? e.disciplina || '' : ''; }
        rnpSave();
      };
    });
    [].forEach.call($app.querySelectorAll('[data-ro]'), function (b) { b.onclick = function () { var o = b.dataset.ro, i = d.origem.indexOf(o); if (i >= 0) d.origem.splice(i, 1); else d.origem.push(o); b.classList.toggle('sel'); rnpSave(); }; });
    var volta = function () { closeSheet(); rnpSave().then(function () { renderRnpForm(); }); };
    q('#rnarea').onclick = function () { pickRef('area', d, volta); };
    q('#rntag').onclick = function () { pickRef('tags', d, volta); };
    q('#rnproj').onclick = function () {
      pickRef('projetos', d, function () {
        if (!d.projeto && d.projetos.length) { var pr = ((S.refs && S.refs.proj) || []).filter(function (r) { return r[0] === d.projetos[0]; })[0]; if (pr && pr[1]) d.projeto = pr[1]; }
        volta();
      });
    };
    [].forEach.call($app.querySelectorAll('[data-rmt]'), function (b) { b.onclick = function () { d[b.dataset.rmt].splice(+b.dataset.i, 1); volta(); }; });
    [].forEach.call($app.querySelectorAll('[data-radd]'), function (b) { b.onclick = function () { d[b.dataset.radd].push({}); volta(); }; });
    [].forEach.call($app.querySelectorAll('[data-rdel]'), function (b) { b.onclick = function () { d[b.dataset.rdel].splice(+b.dataset.i, 1); volta(); }; });
    [].forEach.call($app.querySelectorAll('[data-rfdel]'), function (b) { b.onclick = function () { var f = d.fotos.splice(+b.dataset.rfdel, 1)[0]; (f && f.id ? DB.del('photos', f.id) : Promise.resolve()).then(volta); }; });
    var pega = function (el, cam) {
      el.onchange = function () {
        var fs = [].slice.call(el.files || []); if (!fs.length) return;
        fs.reduce(function (c, f) {
          return c.then(function () {
            var taken = cam ? new Date() : new Date(f.lastModified || Date.now());
            return stampPhoto(f, taken, { date: d.date, enc: d.enc || S.me.nome }).then(function (res) {
              var id = 'ph_' + uid();
              return DB.put('photos', id, { data: res.data, thumb: res.thumb, takenAt: fmtDT(taken), rda: 'rnp' }).then(function () { d.fotos.push({ id: id, thumb: res.thumb, takenAt: fmtDT(taken) }); });
            });
          });
        }, Promise.resolve()).then(volta).catch(function (e) { alert('Não foi possível ler a foto: ' + e.message); });
      };
    };
    pega(q('#rncam'), true); pega(q('#rngal'), false);
    q('#rnvolta2').onclick = function () { rnpSave().then(function () { S.view = 'rnp'; render(); window.scrollTo(0, 0); }); };
    q('#rndesc2').onclick = function () { if (!confirm('Descartar este RNP?')) return; DB.del('kv', rnpDraftKey()).then(function () { S.rnpD = null; S.view = 'rnp'; render(); }); };
    q('#rnenv').onclick = function () {
      if (!d.origem.length) return toast('Escolha a origem da atividade', 3000);
      if (!d.enc) return toast('Escolha o encarregado', 3000);
      if (!String(d.desc || '').trim()) return toast('Escreva a descrição', 3000);
      if (!d.area) return toast('Escolha a área de ocorrência', 3000);
      d.hh = d.hh.filter(function (x) { return x.funcao; }); d.maq = d.maq.filter(function (x) { return x.eq; }); d.mat = d.mat.filter(function (x) { return x.esp; });
      var env = JSON.parse(JSON.stringify(d)); env.fotos = env.fotos.map(function (f) { return { id: f.id || '', fileId: f.fileId || '', takenAt: f.takenAt || '' }; });
      rnpLoc().then(function (m) { m[d.id] = { d: env, ts: Date.now() }; return DB.put('kv', rnpLocKey(), m); })
        .then(function () { return enqueue({ type: 'rnp', rid: d.id, por: S.me.nome }); })
        .then(function () { return DB.del('kv', rnpDraftKey()); })
        .then(function () { S.rnpD = null; S.view = 'rnp'; render(); window.scrollTo(0, 0); toast(navigator.onLine ? 'RNP enviado para aprovação ✓' : 'RNP salvo – envia quando tiver internet ✓', 3500); if (navigator.onLine) sync(); });
    };
  }
  function sendRnp(op) {
    var key = 'rnpLoc:' + op.por;
    return DB.get('kv', key).then(function (m) {
      m = m || {}; var x = m[op.rid]; if (!x) return;
      var d = x.d;
      return (d.fotos || []).reduce(function (c, f, i) {
        return c.then(function () {
          if (f.fileId || !f.id) return;
          return DB.get('photos', f.id).then(function (ph) {
            if (!ph) return;
            if (ph.fileId) { f.fileId = ph.fileId; return; }
            return fotoEnvio(ph.data).then(function (dados) {
              return api('uploadPhoto', { id: f.id, rdaId: '', rdaNum: 'RNP', date: d.date, enc: d.enc, disc: d.disc || '', ativ: 'RNP ' + (d.origem || []).join(' / '), fileName: d.date + ' - RNP - ' + norm(d.enc) + ' - ' + (i + 1) + '.jpg', takenAt: ph.takenAt, data: dados }, 120000);
            }).then(function (r) { ph.fileId = r.fileId; f.fileId = r.fileId; return DB.put('photos', f.id, ph); });
          });
        });
      }, Promise.resolve()).then(function () {
        var r = JSON.parse(JSON.stringify(d)); r.fotos = (d.fotos || []).map(function (f) { return f.fileId; }).filter(String); r.desenhos = r.projetos || []; delete r.projetos; delete r.uid; delete r.areaCod; delete r.motivo;
        return api('rnpEnviar', { r: r }, 60000);
      }).then(function (res) {
        return DB.get('kv', key).then(function (m2) { m2 = m2 || {}; if (m2[op.rid]) { m2[op.rid].okTs = Date.now(); m2[op.rid].num = res && res.num; } return DB.put('kv', key, m2); });
      });
    });
  }

  /* ---------------- 📋 punch list (baixa pelo encarregado, a administração confirma) ---------------- */
  function punchItens() { return (S.boot && S.boot.punch) || []; }
  function punchLoc() { return DB.get('kv', 'punchLoc:' + S.me.nome).then(function (m) { return m || {}; }); }
  function punchSit(x, loc) { // situação para mostrar
    var l = loc[x.id];
    if (l && !(x.pct >= l.pct - 1e-9) && !(x.ult && x.ult.bid === l.bid)) return { k: 'fila', t: '⏳ enviando ' + Math.round(l.pct * 100) + '%', c: '#6b7280' };
    if (x.ult && x.ult.st === 'AGUARDANDO') return { k: 'aguard', t: '🕓 aguardando verificação (' + Math.round(x.ult.pct * 100) + '%)', c: '#a16207' };
    if (x.ult && x.ult.st === 'REPROVADA') return { k: 'reprov', t: '✗ não aprovada' + (x.ult.motivo ? ': ' + x.ult.motivo : ''), c: '#d93025' };
    return x.pct >= 1 ? { k: 'ok', t: '✓ concluído', c: '#1e8e3e' } : { k: 'pend', t: x.pct > 0 ? 'em andamento' : 'não iniciado', c: '#0b2a5b' };
  }
  function punchResumo() {
    var l = punchItens(), pend = l.filter(function (x) { return x.pct < 1 && !(x.ult && x.ult.st === 'AGUARDANDO'); }).length, ag = l.filter(function (x) { return x.ult && x.ult.st === 'AGUARDANDO'; }).length, rp = l.filter(function (x) { return x.ult && x.ult.st === 'REPROVADA'; }).length;
    return pend + ' pendente(s)' + (ag ? ' · ' + ag + ' aguardando' : '') + (rp ? ' · ' + rp + ' não aprovada(s)' : '');
  }
  function renderPunch() {
    S.pf = S.pf || { st: 'pend', area: '' };
    punchLoc().then(function (loc) {
      var l = punchItens(), areas = {};
      l.forEach(function (x) { if (x.area) areas[x.area] = 1; });
      var vis = l.filter(function (x) {
        var s = punchSit(x, loc).k;
        if (S.pf.area && x.area !== S.pf.area) return false;
        return S.pf.st === 'todos' || (S.pf.st === 'pend' ? (s === 'pend' || s === 'reprov') : S.pf.st === 'aguard' ? (s === 'aguard' || s === 'fila') : s === S.pf.st);
      });
      var chip = function (k, t) { return '<button class="btn sm' + (S.pf.st === k ? '' : ' ghost') + '" data-pst="' + k + '">' + t + '</button>'; };
      var h = '<div class="rdahead"><div class="num">📋 PUNCH LIST</div><div class="who">' + esc(S.me.nome) + '</div><div class="meta">' + (S.me.colab || S.me.sup ? 'Punch list completa' : 'Itens da disciplina ' + esc(S.me.disciplina || '')) + ' · ' + punchResumo() + '</div></div>' +
        '<div class="row" style="flex-wrap:wrap;gap:6px;margin-bottom:8px">' + chip('pend', 'Pendentes') + chip('aguard', 'Aguardando') + chip('ok', 'Concluídos') + chip('todos', 'Todos') + '</div>' +
        '<select id="parea" style="margin-bottom:10px"><option value="">Todas as áreas</option>' + Object.keys(areas).sort().map(function (a) { return '<option' + (S.pf.area === a ? ' selected' : '') + '>' + esc(a) + '</option>'; }).join('') + '</select>';
      if (!vis.length) h += '<div class="card"><p class="empty" style="margin:0">Nenhum item aqui.</p></div>';
      vis.forEach(function (x) {
        var s = punchSit(x, loc), pc = Math.round(x.pct * 100);
        h += '<button class="card" data-pi="' + esc(x.id) + '" style="display:block;width:100%;text-align:left;padding:12px;border:1px solid #e3e7ef;cursor:pointer">' +
          '<div style="display:flex;justify-content:space-between;gap:8px"><b>' + esc(x.id) + (x.cat === 'A' ? ' <span style="background:#d93025;color:#fff;border-radius:6px;padding:0 6px;font-size:12px">Cat. A</span>' : '') + '</b><small style="color:' + s.c + ';font-weight:700;text-align:right">' + esc(s.t) + '</small></div>' +
          '<div style="margin:4px 0;font-size:15px">' + esc(x.desc) + '</div><div class="small muted">' + esc([x.area, x.local, x.tag].filter(String).join(' · ')) + (x.fim ? ' · término ' + br(x.fim) : '') + '</div>' +
          '<div style="height:8px;background:#e3e7ef;border-radius:6px;margin-top:8px;overflow:hidden"><div style="height:100%;width:' + pc + '%;background:' + (pc >= 100 ? '#1e8e3e' : '#ff7a00') + '"></div></div><div class="small" style="text-align:right">' + pc + '%</div></button>';
      });
      h += '<div class="bottombar"><button class="btn ghost" id="pvolta">‹ ' + (S.me.colab || S.me.sup ? 'Voltar' : 'Voltar ao RDA') + '</button></div>';
      $app.innerHTML = h;
      document.getElementById('pvolta').onclick = function () { S.view = null; render(); window.scrollTo(0, 0); };
      document.getElementById('parea').onchange = function () { S.pf.area = this.value; renderPunch(); };
      [].forEach.call(document.querySelectorAll('[data-pst]'), function (b) { b.onclick = function () { S.pf.st = b.dataset.pst; renderPunch(); }; });
      [].forEach.call(document.querySelectorAll('[data-pi]'), function (b) { b.onclick = function () { punchItem(l.filter(function (x) { return x.id === b.dataset.pi; })[0], loc); }; });
    });
  }
  function punchItem(x, loc) {
    if (!x) return;
    var s = punchSit(x, loc), l = loc[x.id];
    // base = o que já está lançado (aprovado, aguardando ou ainda no celular); o encarregado informa só o avanço de hoje
    var base = x.pct;
    if (x.ult && x.ult.st === 'AGUARDANDO') base = Math.max(base, x.ult.pct);
    if (s.k === 'fila' && l) base = Math.max(base, l.pct);
    var b0 = Math.round(base * 100), dia = 0, foto = null;
    var b = sheet('<h3>' + esc(x.id) + (x.cat === 'A' ? ' · <span style="color:#d93025">Cat. A</span>' : '') + '</h3><p style="margin:0 0 6px">' + esc(x.desc) + '</p><p class="small muted" style="margin:0 0 8px">' + esc([x.area, x.local, x.tag, x.disc].filter(String).join(' · ')) + '</p>' +
      (x.etapas ? '<div class="small" style="white-space:pre-wrap;background:#f3f5f9;border-radius:10px;padding:8px;margin-bottom:8px">' + esc(x.etapas) + '</div>' : '') +
      '<p class="small" style="margin:0 0 6px">Já está em <b>' + b0 + '%</b> · <span style="color:' + s.c + '">' + esc(s.t) + '</span></p>' +
      (b0 >= 100 ? '<div class="alert">Este item já está em 100%.</div>' :
      '<label class="f">Quanto avançou HOJE?</label><div id="ppct" style="display:grid;grid-template-columns:repeat(5,1fr);gap:6px"></div>' +
      '<button class="btn block" id="p100" style="margin-top:8px;background:#1e8e3e;border-color:#1e8e3e">✓ TERMINOU HOJE (fica 100%)</button>' +
      '<div id="ptot" class="small" style="margin-top:8px;font-size:15px"></div>') +
      '<label class="f">O que foi feito</label><textarea id="pobs" placeholder="Ex.: cabos lançados, falta identificar"></textarea>' +
      '<label class="f">Foto (opcional)</label><div class="photos" id="pfoto"><label class="add"><i>📷</i>Foto<input type="file" accept="image/*" capture="environment" class="hidden" id="pcam"></label><label class="add"><i>🖼</i>Galeria<input type="file" accept="image/*" class="hidden" id="pgal"></label></div>' +
      '<button class="btn block orange" id="penv" style="margin-top:10px">Enviar para verificação</button><button class="btn block ghost" id="pcanc" style="margin-top:8px">Cancelar</button>');
    var grid = b.querySelector('#ppct');
    var des = function () {
      if (!grid) return;
      var falta = 100 - b0;
      grid.innerHTML = [5, 10, 15, 20, 25, 30, 40, 50, 60, 70].filter(function (v) { return v < falta; }).map(function (v) { return '<button class="btn sm' + (dia === v ? '' : ' ghost') + '" data-pv="' + v + '">+' + v + '%</button>'; }).join('');
      [].forEach.call(grid.querySelectorAll('[data-pv]'), function (bt) { bt.onclick = function () { dia = +bt.dataset.pv; des(); }; });
      var tot = Math.min(100, b0 + dia);
      b.querySelector('#ptot').innerHTML = dia ? 'Hoje: <b>+' + dia + '%</b> → fica em <b style="color:' + (tot >= 100 ? '#1e8e3e' : '#0b2a5b') + '">' + tot + '%</b>' + (tot >= 100 ? ' ✓ concluído' : '') : '<span class="muted">Escolha quanto avançou hoje.</span>';
    };
    des();
    var p100 = b.querySelector('#p100'); if (p100) p100.onclick = function () { dia = 100 - b0; des(); };
    var pegaFoto = function (inp, cam) {
      inp.onchange = function () {
        var f = inp.files[0]; if (!f) return; var taken = cam ? new Date() : new Date(f.lastModified || Date.now());
        stampPhoto(f, taken, S.draft || { date: today(), enc: S.me.nome }).then(function (res) {
          foto = { id: 'ph_' + uid(), data: res.data, thumb: res.thumb, takenAt: fmtDT(taken) };
          b.querySelector('#pfoto').insertAdjacentHTML('afterbegin', '<div class="ph"><img src="' + res.thumb + '"></div>');
        }).catch(function (e) { alert('Não foi possível ler a foto: ' + e.message); });
      };
    };
    pegaFoto(b.querySelector('#pcam'), true); pegaFoto(b.querySelector('#pgal'), false);
    b.querySelector('#pcanc').onclick = closeSheet;
    b.querySelector('#penv').onclick = function () {
      var obs = b.querySelector('#pobs').value.trim();
      if (b0 >= 100) return closeSheet();
      if (!dia) return toast('Escolha quanto avançou hoje', 3000);
      if (!obs) return toast('Escreva o que foi feito', 3000);
      var tot = Math.min(100, b0 + dia) / 100;
      var op = { type: 'punch', bid: 'PB-' + uid(), id: x.id, pct: tot, pctDia: dia / 100, obs: obs, enc: S.me.nome, date: today(), fotoId: foto ? foto.id : '' };
      (foto ? DB.put('photos', foto.id, { data: foto.data, thumb: foto.thumb, takenAt: foto.takenAt, rda: 'punch' }) : Promise.resolve()).then(function () {
        return punchLoc().then(function (m) { m[x.id] = { pct: tot, obs: obs, date: today(), ts: Date.now(), bid: op.bid }; return DB.put('kv', 'punchLoc:' + S.me.nome, m); });
      }).then(function () { return enqueue(op); }).then(function () {
        closeSheet(); toast('Baixa salva – vai para verificação ✓', 3000); renderPunch(); if (navigator.onLine) sync();
      });
    };
  }
  function sendPunch(op) {
    var up = op.fotoId ? DB.get('photos', op.fotoId).then(function (ph) {
      if (!ph) return '';
      if (ph.fileId) return ph.fileId;
      return fotoEnvio(ph.data).then(function (dados) {
        return api('uploadPhoto', { id: op.fotoId, rdaId: '', rdaNum: 'PUNCH', date: op.date, enc: op.enc, disc: S.me ? S.me.disciplina : '', ativ: 'Punch ' + op.id, fileName: op.date + ' - PUNCH ' + op.id + ' - ' + norm(op.enc) + '.jpg', takenAt: ph.takenAt, data: dados }, 120000);
      }).then(function (r) { ph.fileId = r.fileId; return DB.put('photos', op.fotoId, ph).then(function () { return r.fileId; }); });
    }) : Promise.resolve('');
    return up.then(function (fid) { return api('punchBaixa', { bid: op.bid, id: op.id, pct: op.pct, pctDia: op.pctDia, obs: op.obs, enc: op.enc, date: op.date, foto: fid }); });
  }

  function sendHe(id) {
    return heLocal().then(function (l) {
      var h = l.filter(function (x) { return x.id === id; })[0]; if (!h) return;
      var up = h.assinatura ? DB.get('photos', h.assinatura).then(function (ph) {
        if (!ph || ph.fileId) return ph;
        return api('uploadPhoto', { id: h.assinatura, kind: 'assinatura', rdaId: h.id, date: h.date, enc: h.enc, disc: h.disciplina, fileName: h.date + ' - ' + norm(h.disciplina) + ' - ' + norm(h.curto) + ' - HORA EXTRA - ASSINATURA.png', takenAt: ph.takenAt, data: ph.data })
          .then(function (r) { ph.fileId = r.fileId; return DB.put('photos', h.assinatura, ph).then(function () { return ph; }); });
      }) : Promise.resolve(null);
      return up.then(function (ph) {
        var pl = JSON.parse(JSON.stringify(h)); pl.assinaturaFileId = ph ? ph.fileId : ''; delete pl.sel; delete pl.state;
        return api('heSubmit', { he: pl }, 120000);
      }).then(function () { h.state = 'enviado'; h.status = 'PENDENTE'; return heSaveLocal(h); });
    });
  }



  /* ---------------- 👔 página do supervisor ---------------- */
  function renderSupLogin() {
    $app.innerHTML = '<h1>' + (CONS_APP ? '👁 Consulta' : '👔 Acompanhamento do supervisor') + '</h1><div class="card"><label class="f">Seu nome</label><input id="sun" autocomplete="name" placeholder="' + (CONS_APP ? 'Digite seu nome' : 'Ex.: Paulo Sergio') + '"><button class="btn big" id="sugo" style="margin-top:12px">Entrar</button><div id="suop" style="margin-top:10px"></div></div>';
    var entra = function (r) {
      S.sup = { token: r.token, nome: r.nome, login: '' }; S.key = 'SUP';
      return DB.put('kv', SUPK, S.sup).then(function () { return refreshBoot(); }).then(function () { return supLoad(); }).then(function () { S.view = null; render(); });
    };
    var vai = function (escolha) {
      var bt = document.getElementById('sugo'), n = document.getElementById('sun').value.trim();
      if (!n && !escolha) return toast('Digite seu nome', 2500);
      if (bt.disabled) return; bt.disabled = true; bt.textContent = 'Entrando…';
      api(CONS_APP ? 'vis_login' : 'sup_login', { nome: n, escolha: escolha || '' }).then(function (r) {
        if (r.opcoes) {
          bt.disabled = false; bt.textContent = 'Entrar';
          var el = document.getElementById('suop');
          el.innerHTML = '<p class="small muted" style="margin:0 0 6px">Qual destes é você?</p><div class="namelist">' + r.opcoes.map(function (o) { return '<button data-suo="' + esc(o) + '"><span><b>' + esc(o) + '</b></span></button>'; }).join('') + '</div>';
          [].forEach.call(el.querySelectorAll('[data-suo]'), function (b) { b.onclick = function () { vai(b.dataset.suo); }; });
          return;
        }
        return entra(r);
      }).catch(function (e) { bt.disabled = false; bt.textContent = 'Entrar'; toast(e.message, 4500); });
    };
    document.getElementById('sugo').onclick = function () { vai(); };
    document.getElementById('sun').onkeydown = function (e) { if (e.key === 'Enter') vai(); };
  }
  function supLoad() {
    if (!navigator.onLine) return Promise.resolve(S.supD);
    return api('sup_dados', { de: S.supDe || '', ate: S.supAte || '' }, 90000).then(function (d) { S.supD = d; S.supDe = d.de; S.supAte = d.ate; return DB.put('kv', SUPDK, d).then(function () { return d; }); })
      .catch(function (e) { if (e.auth) { S.sup = null; DB.del('kv', SUPK); render(); } else toast(e.message, 4000); return S.supD; });
  }
  function supCurto(n) { var e = ((S.supD && S.supD.encarregados) || []).filter(function (x) { return x.nome === n; })[0]; return e ? (e.curto || e.nome) : n; }
  function supDias(de, ate) { var o = [], d = de; while (d <= ate && o.length < 100) { o.push(d); d = addDays(d, 1); } return o; }
  var DIASEM = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
  function renderSup() {
    S.me = null; S.draft = null; S.st = S.st || 'rda';
    var D = S.supD;
    if (!D) { $app.innerHTML = '<div class="card"><p class="empty" style="margin:0">Carregando…</p></div>'; supLoad().then(function (d) { if (d) renderSup(); }); return; }
    var q = norm(S.supQ || ''), encs = D.encarregados.filter(function (e) { return !q || norm(e.nome + ' ' + e.curto + ' ' + e.disciplina).indexOf(q) >= 0; }), meus = {};
    encs.forEach(function (e) { meus[e.nome] = 1; });
    var nSem = (D.semEquipe || []).length;
    var visT = D.vis ? [].concat(D.ver.indexOf('he') >= 0 ? [['he', '⏰ Escalas']] : [], D.ver.indexOf('qe') >= 0 ? [['qe', '👥 Quadro de equipes']] : [], D.ver.indexOf('eq') >= 0 ? [['lr', '🚜 Equip. dos RDAs'], ['lf', '🚚 Frota']] : [], D.ver.indexOf('fe') >= 0 ? [['le', '🧰 Ferramentas']] : []) : null;
    if (visT && !visT.some(function (t) { return t[0] === S.st; })) S.st = (visT[0] || ['he'])[0];
    if (D.logistica && ['he', 'lq', 'lr', 'lf', 'le'].indexOf(S.st) < 0) S.st = 'he';
    var tabs = visT ? visT : D.logistica ? [['he', '⏰ Escalas'], ['lq', '👥 Minha equipe'], ['lr', '🚜 Equip. dos RDAs'], ['lf', '🚚 Frota'], ['le', '🧰 Ferramentas']] : [['rda', '📄 RDAs'], ['rs', '📊 Resumos'], ['pg', '🗓 Programação'], ['he', '⏰ Escalas'], ['fo', '📝 Formulários'], ['eq', '👥 Equipes' + (nSem ? ' · 🙋 ' + nSem : '')], ['pu', '📋 Punch'], ['rn', '🧾 RNP']];
    var h = '<div class="rdahead"><div class="num">' + (D.vis ? '👁 CONSULTA' : D.logistica ? '🚚 LOGÍSTICA · SÓ CONSULTA' : '👔 SUPERVISOR') + '</div><div class="who">' + esc(D.nome) + '</div><div class="meta">' + (D.vis ? 'Somente visualização' : D.logistica ? (D.minhaEquipe || []).length + ' pessoa(s) na sua equipe' : D.encarregados.length + ' encarregado(s) · ' + D.pessoas.length + ' pessoa(s)') + '</div></div>' +
      (D.projetos ? '<a href="https://grupoparex-my.sharepoint.com/:f:/g/personal/roberta_peres_parex_com_br/cgqOtnrF_6N6TpKWV81ScTtxEgUDJ3Gfwhf-Vc2BNjkRe1o7Ng" target="_blank" rel="noopener" style="display:flex;align-items:center;gap:10px;text-decoration:none;color:inherit;background:#eef3fb;border:1px solid #c9d7ee;border-radius:12px;padding:10px 12px;margin-bottom:10px"><span style="font-size:22px">📁</span><span style="flex:1"><b style="color:#0b2a5b">Projetos da obra</b><br><small class="muted">01-ARQUIVO TÉCNICO - ALMAS · somente consulta</small></span><span style="color:#0b2a5b;font-size:20px">›</span></a>' : '') +
      (nSem && S.st !== 'eq' && !D.logistica && !D.vis ? '<button id="supsemb" style="all:unset;display:block;box-sizing:border-box;width:100%;cursor:pointer;background:#fff4e5;border:2px dashed #e8a400;border-radius:12px;padding:10px 12px;margin-bottom:10px"><b>🙋 ' + nSem + ' pessoa(s) sem equipe</b><br><small>Toque para ver a lista e colocar quem trabalha com os seus encarregados.</small></button>' : '') +
      '<div class="card" style="padding:10px"><div class="grid2"><div><label class="f" style="margin-top:0">De</label><input type="date" id="sude" style="width:100%;min-width:0;box-sizing:border-box" value="' + esc(D.de) + '"></div><div><label class="f" style="margin-top:0">Até</label><input type="date" id="suate" style="width:100%;min-width:0;box-sizing:border-box" value="' + esc(D.ate) + '"></div></div>' +
      '<div class="row" style="margin-top:6px;flex-wrap:wrap;gap:6px"><button class="btn sm ghost" data-spr="0">Só o dia</button><button class="btn sm ghost" data-spr="6">7 dias</button><button class="btn sm ghost" data-spr="14">15 dias</button><button class="btn sm ghost" data-spr="30">31 dias</button></div>' +
      '<div class="search" style="margin:8px 0 0"><input id="suq" placeholder="Buscar encarregado" value="' + esc(S.supQ || '') + '"></div></div>' +
      '<div class="row" style="flex-wrap:wrap;gap:6px;margin-bottom:10px">' + tabs.map(function (t) { return '<button class="btn sm' + (S.st === t[0] ? '' : ' ghost') + '" data-stab="' + t[0] + '">' + t[1] + '</button>'; }).join('') + '</div><div id="supc"></div>' +
      '<div class="bottombar"><button class="btn ghost" id="supsai">Sair</button><button class="btn ghost" id="supatu">🔄 Atualizar</button></div>';
    $app.innerHTML = h;
    [].forEach.call(document.querySelectorAll('[data-stab]'), function (b) { b.onclick = function () { S.st = b.dataset.stab; renderSup(); }; });
    var bsb = document.getElementById('supsemb'); if (bsb) bsb.onclick = function () { S.st = 'eq'; S.supSemAb = true; renderSup(); var el = document.getElementById('supsem'); if (el) el.scrollIntoView(); };
    document.getElementById('supsai').onclick = function () { if (!confirm('Sair? Para entrar de novo é só digitar o nome.')) return; S.sup = null; S.supD = null; DB.del('kv', SUPK); DB.del('kv', SUPDK); render(); };
    document.getElementById('supatu').onclick = function () { S.supCtl = null; S.supHq = null; S.supFr = null; S.supPg = null; toast('Atualizando…', 1500); supLoad().then(function () { renderSup(); toast('Atualizado ✓', 1500); }); };
    var mudaData = function (de, ate) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(de || '') || !/^\d{4}-\d{2}-\d{2}$/.test(ate || '')) return;
      if (de > ate) { var t0 = de; de = ate; ate = t0; }
      if (addDays(de, 61) < ate) { de = addDays(ate, -61); toast('Período máximo: 62 dias', 3000); }
      S.supDe = de; S.supAte = ate; S.supCtl = null; S.supHq = null;
      toast('Buscando ' + br(de) + ' a ' + br(ate) + '…', 3000); supLoad().then(function () { renderSup(); });
    };
    document.getElementById('sude').onchange = function () { mudaData(this.value, D.ate); };
    document.getElementById('suate').onchange = function () { mudaData(D.de, this.value); };
    [].forEach.call(document.querySelectorAll('[data-spr]'), function (b) { b.onclick = function () { mudaData(addDays(D.ate, -(+b.dataset.spr)), D.ate); }; });
    document.getElementById('suq').oninput = function () { S.supQ = this.value; clearTimeout(S.supQt); S.supQt = setTimeout(function () { var y = window.scrollY; renderSup(); var i = document.getElementById('suq'); i.focus(); i.setSelectionRange(i.value.length, i.value.length); window.scrollTo(0, y); }, 350); };
    var c = document.getElementById('supc'), x = '';
    var CT = window.RDA_CTL, DS = CT ? CT.DIAS : ['DOM', 'SEG', 'TER', 'QUA', 'QUI', 'SEX', 'SÁB'], dias = supDias(D.de, D.ate);
    var cabT = function (col2) { return '<thead><tr><th style="left:0;z-index:2">Encarregado</th><th>' + col2 + '</th>' + dias.map(function (d) { return '<th>' + DS[dow(d)] + '<br>' + br(d).slice(0, 5) + '</th>'; }).join('') + '</tr></thead>'; };
    var carrega = function (k, acao) {
      var cur = S[k];
      if (cur && cur.de === D.de && cur.ate === D.ate) return cur;
      if (!S[k + 'Ld']) {
        S[k + 'Ld'] = 1;
        api(acao, { de: D.de, ate: D.ate }, 120000).then(function (j) { S[k + 'Ld'] = 0; S[k] = k === 'supCtl' && CT ? CT.prep(j) : j; renderSup(); })
          .catch(function (e) { S[k + 'Ld'] = 0; var z = document.getElementById('supmapa'); if (z) z.innerHTML = '<div class="alert bad">' + esc(e.message) + '</div>'; });
      }
      return null;
    };
    if (S.st === 'rda') {
      var J = carrega('supCtl', 'sup_controle');
      if (J) {
        var ce = J.encarregados.filter(function (e) { return (e.cobra || e.papel) && meus[e.nome]; }), ctl = function (e, d) { return CT.controle(J, e, d); };
        var prevP = 0, entP = 0, porEnc = {};
        ce.forEach(function (e) { var st = porEnc[e.nome] = { p: 0, e: 0 }; dias.forEach(function (d) { var cc = ctl(e, d); if (cc.cobra) { st.p++; prevP++; } if (cc.rda || cc.via || cc.pap) { st.e++; entP++; } }); });
        var ult = dias[dias.length - 1], hj = ce.map(function (e) { return ctl(e, ult); });
        x = '<div class="kpis"><div><b>' + hj.filter(function (cc) { return cc.rda || cc.via || cc.pap; }).length + '/' + hj.filter(function (cc) { return cc.cobra; }).length + '</b><small>entregues em ' + br(ult).slice(0, 5) + '</small></div><div><b>' + entP + '/' + prevP + '</b><small>no período</small></div><div><b>' + Math.round(entP * 100 / Math.max(1, prevP)) + '%</b><small>aderência</small></div></div>';
        x += '<div class="card"><div class="card-h"><h2>Mapa de recebimento</h2></div><div class="tablewrap"><table class="ctl">' + cabT('Entregue') + '<tbody>' + ce.map(function (e) {
          var st = porEnc[e.nome];
          return '<tr><td class="nm" style="position:sticky;left:0;background:#fff;z-index:1">' + esc(e.curto || e.nome) + '<br><small class="muted">' + esc(e.disciplina) + '</small></td><td><b>' + st.e + '/' + st.p + '</b></td>' + dias.map(function (d) {
            var cc = ctl(e, d);
            if (cc.via) return '<td class="ok" data-pdf="' + esc(cc.via.id) + '" title="' + esc(cc.obs) + '" style="background:#e3f2fd;color:#0b4f9c">✓<br><small>' + esc((cc.via.enc || '').split(' ')[0]) + '</small></td>';
            if (cc.rda) return '<td class="ok" data-pdf="' + esc(cc.rda.id) + '" title="' + esc(cc.numero) + '"' + (cc.atraso ? ' style="background:#fff1e6;color:#a34600"' : '') + '>✓' + (cc.atraso ? '<br><small>+' + cc.atraso + 'd</small>' : '') + '</td>';
            if (cc.pap) return '<td class="ok" data-pap="1" title="Entregue em papel">✓</td>';
            if (cc.status === 'Não feito') return '<td style="background:#efe7e6;color:#8d3a2a;font-weight:700" title="Baixa: RDA não feito">N/F</td>';
            if (cc.status === 'Pendente') return '<td class="pend" title="' + esc(cc.sit) + '">✗</td>';
            if (cc.status === 'No prazo') return '<td style="background:#fff8e1;color:#a36b00;font-weight:700" title="Prazo ' + esc(br(cc.prazo.slice(0, 10)) + ' 09:00') + '">…</td>';
            return '<td class="na" title="' + esc(cc.sit + (cc.obs ? ' – ' + cc.obs : '')) + '"><small>' + esc(CT.ABREV[cc.sit] || cc.sit.slice(0, 3)) + '</small></td>';
          }).join('') + '</tr>';
        }).join('') + '</tbody></table></div><p class="small muted">✓ entregue (toque para abrir o PDF; laranja = com atraso; azul = consta no RDA de outro encarregado) · … ainda no prazo (até 09:00 do próximo dia de atividade) · ✗ atrasado · siglas = situação que não cobra RDA (DSR, FER, F.C = folga de campo, PAR, CHU, N/T, PAP = papel…) · N/F = RDA não feito (baixa da administração)</p></div>';
      } else x = '<div class="card" id="supmapa"><p class="empty" style="margin:0">Carregando o mapa de recebimento…</p></div>';
      var l = D.rdas.filter(function (r) { return meus[r.enc]; }).sort(function (a, b) { return a.date < b.date ? 1 : a.date > b.date ? -1 : a.enc.localeCompare(b.enc); });
      var sm = function (f) { return l.reduce(function (t, r) { return t + (Number(r[f]) || 0); }, 0); }, fo = D.forms.filter(function (f) { return meus[f.enc]; }), sf = function (f) { return fo.reduce(function (t, o) { return t + (Number(o[f]) || 0); }, 0); };
      var eq = sm('equipe'), pr = sm('presentes'), diasR = {}; l.forEach(function (r) { diasR[r.date] = 1; });
      var nd = Object.keys(diasR).length, armR = {}; fo.forEach(function (o) { if (o.armLinhas) armR[o.enc + '|' + o.date] = 1; });
      var kp = function (v, t) { return '<div><b>' + v + '</b><small>' + t + '</small></div>'; };
      x += '<div class="card"><div class="card-h"><h2>📥 Exportar</h2></div><div class="row" style="flex-wrap:wrap;gap:8px"><button class="btn" id="suppdfall">📄 Todos num PDF só</button>' + ((D.areas || {}).arm ? '<button class="btn" id="suppdfarm" style="background:#00695c;border-color:#00695c">🔩 Montagem de armação (PDF)</button>' : '') + '' + ((D.areas || {}).jun ? '<button class="btn" id="suppdfjun" style="background:#00695c;border-color:#00695c">🔥 Juntas e suportes (PDF)</button>' : '') + '' + ((D.areas || {}).cab ? '<button class="btn" id="suppdfcab" style="background:#00695c;border-color:#00695c">🔌 Cabos (PDF)</button>' : '') + '</div><p class="small muted" style="margin:6px 0 0">RDAs do período e do filtro acima (' + l.length + '). Fotos não entram no PDF da página do supervisor.</p></div>';
      x += '<div class="card"><div class="card-h"><h2>RDAs do período (' + l.length + ')</h2></div><p class="small muted" style="margin-top:0">Toque para ver ou comentar.</p>' + (l.map(function (r) { return '<div class="rdaline" data-rid="' + esc(r.id) + '"><div class="tx"><b>' + br(r.date) + ' · ' + esc(supCurto(r.enc)) + '</b><small>' + esc(r.numero) + ' · ' + (r.presentes || 0) + '/' + (r.equipe || 0) + ' presentes · ' + (r.atividades || 0) + ' atividade(s)' + (r.paralisacoes ? ' · ' + r.paralisacoes + ' paralisação(ões)' : '') + (r.coment.length ? ' · 💬 ' + r.coment.length : '') + '</small></div><button class="btn sm ghost">Abrir</button></div>'; }).join('') || '<p class="empty">Nenhum RDA no período</p>') + '</div>';
      c.innerHTML = x;
      [].forEach.call(c.querySelectorAll('[data-pdf]'), function (b) { b.onclick = function () { supRdaPdf(b.dataset.pdf); }; });
      document.getElementById('suppdfall').onclick = function () { supPdfMany(l.slice().reverse(), false); };
      if (document.getElementById('suppdfarm')) document.getElementById('suppdfarm').onclick = function () { supPdfMany(l.slice().reverse().filter(function (r) { return armR[r.enc + '|' + r.date]; }), true); };
      if (document.getElementById('suppdfjun')) document.getElementById('suppdfjun').onclick = function () { supPdfJuntas(fo.filter(function (o) { return o.juntas || o.suportes; }).reverse()); };
      if (document.getElementById('suppdfcab')) document.getElementById('suppdfcab').onclick = supPdfCabos;
      [].forEach.call(c.querySelectorAll('[data-pap]'), function (b) { b.onclick = function () { toast('Entregue em papel (sem PDF no app)', 3000); }; });
      [].forEach.call(c.querySelectorAll('[data-rid]'), function (b) { b.onclick = function () { supAbreRda(D.rdas.filter(function (r) { return r.id === b.dataset.rid; })[0]); }; });
    } else if (S.st === 'rs') {
      var l = D.rdas.filter(function (r) { return meus[r.enc]; });
      var sm = function (f, ls) { return (ls || l).reduce(function (t, r) { return t + (Number(r[f]) || 0); }, 0); }, fo = D.forms.filter(function (f) { return meus[f.enc]; }), sf = function (f, ls) { return (ls || fo).reduce(function (t, o) { return t + (Number(o[f]) || 0); }, 0); };
      var eq = sm('equipe'), pr = sm('presentes'), diasR = {}; l.forEach(function (r) { diasR[r.date] = 1; });
      var nd = Object.keys(diasR).length, armR = {}; fo.forEach(function (o) { if (o.armLinhas) armR[o.enc + '|' + o.date] = 1; });
      var kp = function (v, t) { return '<div><b>' + v + '</b><small>' + t + '</small></div>'; };
      x += '<div class="card"><div class="card-h"><h2>Resumo do período</h2></div><p class="small muted" style="margin-top:0">' + br(D.de) + ' a ' + br(D.ate) + (S.supQ ? ' · filtro: ' + esc(S.supQ) : '') + '</p>' +
        '<h4 style="margin:6px 0 4px">👥 Efetivo e presença</h4><div class="kpis">' + kp(l.length, 'RDAs') + kp(pr + '/' + eq, 'presentes / na equipe') + kp(nd ? Math.round(pr / nd) : 0, 'presentes por dia (média)') + '</div>' +
        '<div class="kpis">' + kp(eq - pr, 'ausências (faltas, folgas, férias…)') + kp(eq ? Math.round(pr * 100 / eq) + '%' : '–', 'presença') + kp(nd, 'dias com RDA') + '</div>' +
        '<h4 style="margin:6px 0 4px">🛠 Atividades</h4><div class="kpis">' + kp(sm('atividades'), 'atividades') + kp(sm('paralisacoes'), 'paralisações') + kp(l.length ? (sm('atividades') / l.length).toFixed(1).replace('.', ',') : 0, 'atividades por RDA') + '</div>' +
        '<h4 style="margin:6px 0 4px">🏗 Produção</h4><div class="kpis">' + kp(sf('juntasSold') + '<small style="font-size:12px">/' + sf('juntas') + '</small>', 'juntas soldadas / lançadas') + kp(String(Math.round(sf('pol') * 10) / 10).replace('.', ','), 'polegadas soldadas') + kp(sf('supSold') + '<small style="font-size:12px">/' + sf('suportes') + '</small>', 'suportes soldados / lançados') + '</div>' +
        '<div class="kpis">' + kp(fmtN(sf('armKg')), 'kg de armação') + kp(sf('armLinhas'), 'linhas de armação') + kp(Object.keys(armR).length, 'dias com armação') + '</div></div>';
      var CR = D.cabRes;
      if (CR) x += '<div class="card"><div class="card-h"><h2>🔌 Cabos (elétrica)</h2></div><p class="small muted" style="margin-top:0">Lançamentos do formulário de cabos no período, por quem lançou.</p><div class="kpis">' + kp(CR.lan, 'cabos lançados') + kp(fmtN(Math.round(CR.m)), 'metros lançados') + kp(CR.lig, 'ligações (DE/PARA)') + '</div>' +
        (Object.keys(CR.por).length ? '<table class="tbl" style="width:100%;font-size:13px"><tr><th style="text-align:left">Quem lançou</th><th>Lançados</th><th>Metros</th><th>Ligações</th></tr>' + Object.keys(CR.por).sort().map(function (n) { var q = CR.por[n]; return '<tr><td>' + esc(n) + '</td><td style="text-align:center">' + q.lan + '</td><td style="text-align:center">' + fmtN(Math.round(q.m)) + '</td><td style="text-align:center">' + q.lig + '</td></tr>'; }).join('') + '</table>' : '<p class="empty">Nenhum lançamento no período.</p>') + '</div>';
      x += '<div class="card"><div class="card-h"><h2>Por encarregado</h2></div><div class="tablewrap"><table class="ctl"><thead><tr><th style="left:0;z-index:2">Encarregado</th><th>RDAs</th><th>Presentes / equipe</th><th>Presença</th><th>Ativid.</th><th>Paralis.</th><th>Juntas sold.</th><th>Pol</th><th>Suportes sold.</th><th>Armação (kg)</th></tr></thead><tbody>' +
        encs.map(function (e) {
          var le = l.filter(function (r) { return r.enc === e.nome; }), fe = fo.filter(function (o) { return o.enc === e.nome; }), q = sm('equipe', le), p2 = sm('presentes', le);
          return '<tr><td class="nm" style="position:sticky;left:0;background:#fff;z-index:1">' + esc(e.curto || e.nome) + '<br><small class="muted">' + esc(e.disciplina) + '</small></td><td>' + le.length + '</td><td>' + p2 + '/' + q + '</td><td>' + (q ? Math.round(p2 * 100 / q) + '%' : '–') + '</td><td>' + sm('atividades', le) + '</td><td>' + sm('paralisacoes', le) + '</td><td>' + sf('juntasSold', fe) + '</td><td>' + fmtN(Math.round(sf('pol', fe) * 10) / 10) + '</td><td>' + sf('supSold', fe) + '</td><td>' + fmtN(sf('armKg', fe)) + '</td></tr>';
        }).join('') + '</tbody></table></div></div>';
      c.innerHTML = x;
    } else if (S.st === 'pg') {
      supProgTab(c, meus);
    } else if (S.st === 'he') {
      var cor = function (st) { return /APROV/.test(st) ? '#1e8e3e' : /RECUS|CANCEL/.test(st) ? '#d93025' : '#e8a400'; };
      var HQ = carrega('supHq', 'sup_heQuadro');
      x = D.logistica || D.vis ? '' : '<button class="btn big orange" id="supnhe" style="margin-bottom:12px">＋ Fazer escala / hora extra de um encarregado</button>';
      var celH = function (e, d) { return { ped: HQ.pedidos.filter(function (hh) { return hh.date === d && hh.enc === e.nome; }), pap: (HQ.papel || []).filter(function (z) { return z.date === d && z.enc === e.nome; }) }; };
      if (HQ) {
        var he2 = HQ.encs.filter(function (e) { return meus[e.nome]; }).sort(function (a, b) { return (a.disciplina + a.nome).localeCompare(b.disciplina + b.nome); }), tot = 0;
        var linhas = he2.map(function (e) {
          var n = 0, tds = dias.map(function (d) { var cc = celH(e, d), ok = cc.ped.length + cc.pap.length > 0; if (ok) n++; return ok ? '<td class="ok" data-hq="' + esc(e.nome + '|' + d) + '" title="Entregue">✓</td>' : '<td></td>'; }).join('');
          tot += n; return '<tr><td class="nm" style="position:sticky;left:0;background:#fff;z-index:1">' + esc(e.curto || e.nome) + '<br><small class="muted">' + esc(e.disciplina) + '</small></td><td><b>' + n + '</b></td>' + tds + '</tr>';
        }).join('');
        x += '<div class="kpis"><div><b>' + tot + '</b><small>entregues no período</small></div><div><b>' + he2.length + '</b><small>encarregados</small></div><div><b>' + HQ.pedidos.reduce(function (t, hh) { return t + hh.pessoas.length; }, 0) + '</b><small>pessoas escaladas</small></div></div>' +
          '<div class="card"><div class="card-h"><h2>Escalas e extensões entregues</h2></div><div class="tablewrap"><table class="ctl">' + cabT('Entregues') + '<tbody>' + linhas + '</tbody></table></div><p class="small muted">✓ entregue (toque para ver quem foi escalado) · em branco = não entregou.</p></div>';
      } else x += '<div class="card" id="supmapa"><p class="empty" style="margin:0">Carregando o quadro de escalas…</p></div>';
      var lh = D.he.filter(function (hh) { return meus[hh.enc]; }).sort(function (a, b) { return a.date < b.date ? 1 : -1; });
      x += '<div class="card"><div class="card-h"><h2>Pedidos do período (' + lh.length + ')</h2></div>' + (lh.map(function (hh) { return '<div class="rdaline" data-hed="' + esc(hh.enc + '|' + hh.date) + '" style="cursor:pointer"><div class="tx"><b>' + br(hh.date) + ' · ' + esc(supCurto(hh.enc)) + ' · ' + esc(hh.tipo) + '</b><small>' + esc(hh.ini) + ' às ' + esc(hh.fim) + ' · ' + hh.n + ' pessoa(s)' + (hh.porSup ? ' · feita por ' + esc(hh.porSup) : '') + '</small><div style="margin-top:4px"><span class="statebadge" style="background:' + cor(hh.status) + ';color:#fff">' + esc(hh.status) + (hh.noPrazo ? '' : ' · fora do prazo') + '</span></div></div><span class="muted">›</span></div>'; }).join('') || '<p class="empty">Nenhum pedido no período</p>') + '</div>';
      c.innerHTML = x;
      var mostraHe = function (enc, d, l3, pap) {
        var sb = sheet('<h3>' + esc(supCurto(enc)) + ' · ' + br(d) + '</h3>' + l3.map(function (hh) { return '<div class="card" style="padding:10px"><b>' + esc(hh.tipo) + ' · ' + esc(hh.ini) + ' às ' + esc(hh.fim) + '</b> <span class="statebadge" style="background:' + cor(hh.status) + ';color:#fff">' + esc(hh.status) + '</span><p class="small" style="margin:6px 0">' + esc(hh.area ? hh.area + ' · ' : '') + esc(hh.motivo) + (hh.porSup ? '<br>Feita por ' + esc(hh.porSup) : '') + (hh.obsAdmin ? '<br><i>Obs. da administração: ' + esc(hh.obsAdmin) + '</i>' : '') + '</p><p class="small" style="margin:0"><b>Escalados (' + hh.pessoas.length + '):</b><br>' + hh.pessoas.map(esc).join('<br>') + '</p></div>'; }).join('') + ((pap || []).length ? '<p class="small">✓ Entregue em papel (marcado pela administração)</p>' : '') + '<button class="btn block ghost" id="hefe">Fechar</button>');
        sb.querySelector('#hefe').onclick = closeSheet;
      };
      [].forEach.call(c.querySelectorAll('[data-hq]'), function (b) { b.onclick = function () { var k = b.dataset.hq.split('|'), cc = celH({ nome: k[0] }, k[1]); mostraHe(k[0], k[1], cc.ped, cc.pap); }; });
      [].forEach.call(c.querySelectorAll('[data-hed]'), function (b) { b.onclick = function () { var k = b.dataset.hed.split('|'); mostraHe(k[0], k[1], D.he.filter(function (hh) { return hh.enc === k[0] && hh.date === k[1]; }), []); }; });
      if (document.getElementById('supnhe')) document.getElementById('supnhe').onclick = function () {
        var sb = sheet('<h3>Escala de qual encarregado?</h3><div class="namelist">' + D.encarregados.map(function (e) { return '<button data-he="' + esc(e.nome) + '"><span><b>' + esc(e.curto || e.nome) + '</b><small>' + esc(e.disciplina) + '</small></span></button>'; }).join('') + '</div>');
        [].forEach.call(sb.querySelectorAll('[data-he]'), function (q2) {
          q2.onclick = function () {
            var e = (S.boot.encarregados || []).filter(function (z) { return z.nome === q2.dataset.he; })[0] || { nome: q2.dataset.he, curto: supCurto(q2.dataset.he), disciplina: '' };
            closeSheet(); S.me = e; S.he = null; S.view = 'heform'; render(); window.scrollTo(0, 0);
            refreshBoot();
          };
        });
      };
    } else if (S.st === 'fo') {
      var lf = D.forms.filter(function (f) { return meus[f.enc]; });
      x = lf.map(function (f) { return '<div class="rdaline" data-fo="' + esc(f.enc + '|' + f.date) + '" style="cursor:pointer"><div class="tx"><b>' + br(f.date) + ' · ' + esc(supCurto(f.enc)) + '</b><small>' + [f.juntas ? '🔥 ' + f.juntas + ' junta(s)' : '', f.suportes ? '🔩 ' + f.suportes + ' suporte(s)' : '', f.armLinhas ? '🧱 armação ' + fmtN(f.armKg) + ' kg (' + f.armLinhas + ' linha(s))' : ''].filter(String).join(' · ') + '</small></div><button class="btn sm ghost">Abrir</button></div>'; }).join('');
      var FB = [['arm', '🧱', 'Montagem de armação', 'Civil', '#00695c'], ['jun', '🔥', 'Solda de juntas e suportes', 'Mecânica · tubulação · solda', '#bf360c'], ['cab', '🔌', 'Lançamento de cabos', 'Elétrica', '#1a73e8']].filter(function (f) { return (D.areas || {})[f[0]]; });
      if (S.supFv) return supFormView(c, S.supFv, meus);
      c.innerHTML = FB.map(function (f) { return '<button class="btn big block" data-fv="' + f[0] + '" style="margin-bottom:10px;background:' + f[4] + ';border-color:' + f[4] + ';text-align:left;display:flex;align-items:center;gap:12px"><span style="font-size:30px">' + f[1] + '</span><span style="flex:1">' + f[2] + '<br><small style="font-weight:400;opacity:.9">' + f[3] + ' · resumo e últimos lançamentos</small></span><span>›</span></button>'; }).join('') +
        '<div class="card"><div class="card-h"><h2>Formulários enviados pelos seus encarregados (' + lf.length + ')</h2></div>' + (x || '<p class="empty">Nada no período</p>') + '</div>';
      [].forEach.call(c.querySelectorAll('[data-fv]'), function (b) { b.onclick = function () { S.supFv = b.dataset.fv; renderSup(); window.scrollTo(0, 0); }; });
      [].forEach.call(c.querySelectorAll('[data-fo]'), function (b) { b.onclick = function () { var k = b.dataset.fo.split('|'); supAbreForm(k[0], k[1]); }; });
    } else if (S.st === 'eq') {
      var ultRda = {}; D.rdas.forEach(function (r) { if (!ultRda[r.enc] || r.date > ultRda[r.enc]) ultRda[r.enc] = r.date; });
      var sem = (D.semEquipe || []).slice().sort(function (a, b) { return (a.st === 'PRESENTE' ? 0 : 1) - (b.st === 'PRESENTE' ? 0 : 1) || a.nome.localeCompare(b.nome); }), semAb = S.supSemAb !== false, sete = addDays(D.hoje, -7);
      var nfs = function (s) { return norm(s).trim(); }, discS = function (p) { var m = p.disciplina && p.disciplina !== 'SEM EQUIPE' ? p.disciplina : ''; return { m: m, s: (D.sugestao || {})[nfs(p.funcao)] || '' }; };
      x += '<button class="btn block ghost" id="supqd" style="margin-bottom:10px">🖨 Quadro das minhas equipes (PDF)</button>';
      x += '<div class="card" style="padding:12px;border:2px dashed #e8a400"><button id="supsem" style="all:unset;display:flex;justify-content:space-between;align-items:center;width:100%;cursor:pointer"><span><b style="font-size:17px">🙋 Sem equipe</b><br><small class="muted">Veja se alguém é da sua disciplina: coloque na equipe ou só marque a disciplina. 💡 sugestão pela função · 🏷 disciplina marcada</small></span><span style="font-size:22px;font-weight:700;color:#a34600">' + sem.length + ' <small style="font-size:13px">' + (semAb ? '▲' : '▼') + '</small></span></button>' +
        (semAb ? '<div style="margin-top:8px">' + (sem.map(function (p) { var dd = discS(p); return '<div class="person"><div class="pinfo"><b>' + esc(p.nome) + (p.em >= sete ? ' <span class="statebadge" style="background:#fff4e5;color:#a34600">🆕</span>' : '') + '</b><small>' + (p.st ? (p.st === 'PRESENTE' ? '✅ presente' : esc(p.st.toLowerCase())) + ' · ' : '') + esc(p.funcao || '–') + (p.mo ? ' · ' + esc(p.mo) : '') + (dd.m ? ' · 🏷 ' + esc(dd.m) : dd.s ? ' · 💡 ' + esc(dd.s) : '') + '</small></div><div style="display:flex;gap:4px;flex-direction:column"><button class="btn sm" data-sqe="' + esc(p.chapa) + '">＋ Equipe</button><button class="btn sm ghost" data-sqd="' + esc(p.chapa) + '">🏷 Disciplina</button></div></div>'; }).join('') || '<p class="empty">Ninguém sem equipe</p>') + '</div>' : '') + '</div>';
      encs.forEach(function (e) {
        var ps = D.pessoas.filter(function (p) { return p.enc === (e.equipeDe || e.nome); }).sort(function (a, b) { return a.nome.localeCompare(b.nome); });
        var aberto = S.supAb && S.supAb[e.nome];
        x += '<div class="card" style="padding:12px"><button data-ab="' + esc(e.nome) + '" style="all:unset;display:flex;justify-content:space-between;align-items:center;width:100%;cursor:pointer"><span><b style="font-size:17px">' + esc(e.curto || e.nome) + '</b><br><small class="muted">' + esc(e.disciplina) + (e.equipeDe ? ' · usa a equipe de ' + esc(supCurto(e.equipeDe)) : '') + (ultRda[e.nome] ? ' · último RDA ' + br(ultRda[e.nome]) : '') + '</small></span><span style="font-size:22px;font-weight:700;color:var(--navy)">' + ps.length + ' <small style="font-size:13px">pessoa(s) ' + (aberto ? '▲' : '▼') + '</small></span></button>' +
          (aberto ? '<div style="margin-top:8px">' + (ps.map(function (p) { return '<div class="person"><div class="pinfo"><b>' + esc(p.nome) + '</b><small>' + esc(p.chapa) + ' · ' + esc(p.funcao) + (p.st ? ' · ' + esc(p.st) : '') + '</small></div>' + (D.encarregados.length > 1 && !e.equipeDe ? '<button class="btn sm ghost" data-mv="' + esc(p.chapa) + '">↔ Mudar</button>' : '') + '</div>'; }).join('') || '<p class="empty">Ninguém na equipe</p>') + '</div>' : '') + '</div>';
      });
      c.innerHTML = x || '<div class="card"><p class="empty" style="margin:0">Nenhum encarregado encontrado.</p></div>';
      document.getElementById('supqd').onclick = supQuadro;
      var bs = document.getElementById('supsem'); if (bs) bs.onclick = function () { S.supSemAb = !(S.supSemAb !== false); var y = window.scrollY; renderSup(); window.scrollTo(0, y); };
      var acSem = function (acao, par, msg) {
        if (!navigator.onLine) return toast('Precisa de internet', 3000);
        toast('Salvando…', 3000);
        api(acao, par).then(function () { closeSheet(); return supLoad(); }).then(function () { var y = window.scrollY; renderSup(); window.scrollTo(0, y); toast(msg, 3000); }).catch(function (e) { toast(e.message, 4000); });
      };
      [].forEach.call(c.querySelectorAll('[data-sqe]'), function (b) {
        b.onclick = function () {
          var p = sem.filter(function (q2) { return q2.chapa === b.dataset.sqe; })[0]; if (!p) return;
          var sb = sheet('<h3>Colocar na equipe</h3><p style="margin:0 0 10px"><b>' + esc(p.nome) + '</b><br><small class="muted">' + esc(p.funcao) + '</small></p><div class="namelist">' + D.encarregados.filter(function (e) { return !e.equipeDe; }).map(function (e) { return '<button data-pa="' + esc(e.nome) + '"><span><b>' + esc(e.curto || e.nome) + '</b><small>' + esc(e.disciplina) + '</small></span></button>'; }).join('') + '</div><button class="btn block ghost" id="sqx" style="margin-top:8px">Cancelar</button>');
          sb.querySelector('#sqx').onclick = closeSheet;
          [].forEach.call(sb.querySelectorAll('[data-pa]'), function (q2) { q2.onclick = function () { acSem('sup_mover', { chapa: p.chapa, para: q2.dataset.pa }, p.nome + ' agora está com ' + supCurto(q2.dataset.pa) + ' ✓'); }; });
        };
      });
      [].forEach.call(c.querySelectorAll('[data-sqd]'), function (b) {
        b.onclick = function () {
          var p = sem.filter(function (q2) { return q2.chapa === b.dataset.sqd; })[0]; if (!p) return;
          var minhas = {}; D.encarregados.forEach(function (e) { if (e.disciplina) minhas[e.disciplina] = 1; });
          var ds = Object.keys(minhas).sort().concat((D.disciplinas || []).filter(function (d) { return !minhas[d]; }));
          var sb = sheet('<h3>Disciplina de ' + esc(p.nome.split(' ')[0]) + '</h3><p class="small muted" style="margin:0 0 10px">Continua sem equipe, mas fica marcado na disciplina para a administração organizar.</p><div class="namelist">' + ds.map(function (d) { return '<button data-dd="' + esc(d) + '"><span><b>' + esc(d) + '</b>' + (minhas[d] ? '<small>sua disciplina</small>' : '') + '</span></button>'; }).join('') + '</div><button class="btn block ghost" id="sqx" style="margin-top:8px">Cancelar</button>');
          sb.querySelector('#sqx').onclick = closeSheet;
          [].forEach.call(sb.querySelectorAll('[data-dd]'), function (q2) { q2.onclick = function () { acSem('sup_disc', { chapa: p.chapa, disciplina: q2.dataset.dd }, 'Disciplina marcada ✓'); }; });
        };
      });
      [].forEach.call(c.querySelectorAll('[data-ab]'), function (b) { b.onclick = function () { S.supAb = S.supAb || {}; S.supAb[b.dataset.ab] = !S.supAb[b.dataset.ab]; var y = window.scrollY; renderSup(); window.scrollTo(0, y); }; });
      [].forEach.call(c.querySelectorAll('[data-mv]'), function (b) {
        b.onclick = function () {
          var p = D.pessoas.filter(function (q2) { return q2.chapa === b.dataset.mv; })[0]; if (!p) return;
          var sb = sheet('<h3>Mudar de equipe</h3><p style="margin:0 0 10px"><b>' + esc(p.nome) + '</b><br><small class="muted">Hoje com ' + esc(supCurto(p.enc)) + '</small></p><div class="namelist">' + D.encarregados.filter(function (e) { return e.nome !== p.enc && !e.equipeDe; }).map(function (e) { return '<button data-pa="' + esc(e.nome) + '"><span><b>' + esc(e.curto || e.nome) + '</b><small>' + esc(e.disciplina) + '</small></span></button>'; }).join('') + '</div><button class="btn block ghost" id="mvc" style="margin-top:8px">Cancelar</button>');
          sb.querySelector('#mvc').onclick = closeSheet;
          [].forEach.call(sb.querySelectorAll('[data-pa]'), function (q2) {
            q2.onclick = function () {
              if (!navigator.onLine) return toast('Precisa de internet', 3000);
              toast('Mudando…', 3000);
              api('sup_mover', { chapa: p.chapa, para: q2.dataset.pa }).then(function () { closeSheet(); return supLoad(); }).then(function () { renderSup(); toast(p.nome + ' agora está com ' + supCurto(q2.dataset.pa) + ' ✓', 3000); }).catch(function (e) { toast(e.message, 4000); });
            };
          });
        };
      });
    } else if (S.st === 'qe') {
      var gq = {}; encs.filter(function (e) { return !e.equipeDe; }).forEach(function (e) { (gq[e.disciplina || 'SEM DISCIPLINA'] = gq[e.disciplina || 'SEM DISCIPLINA'] || []).push(e); });
      c.innerHTML = '<button class="btn big orange" id="qepdf" style="margin-bottom:12px">🖨 Quadro de equipes (PDF)</button>' + Object.keys(gq).sort().map(function (dsc) {
        return '<div class="card" style="padding:6px 10px"><div class="card-h"><h2 style="font-size:15px">' + esc(dsc) + '</h2></div>' + gq[dsc].sort(function (a, b) { return (a.curto || a.nome).localeCompare(b.curto || b.nome); }).map(function (e) {
          var ps = window.ordenaEquipe ? window.ordenaEquipe(e.nome, D.pessoas.filter(function (p) { return p.enc === e.nome; })) : D.pessoas.filter(function (p) { return p.enc === e.nome; });
          return '<details style="border-top:1px solid #e3e7ef;padding:8px 0"><summary style="cursor:pointer"><b>' + esc(e.curto || e.nome) + '</b> <small class="muted">· ' + ps.length + ' pessoa(s)</small></summary>' + ps.map(function (p) { return '<div class="small" style="padding:3px 0 3px 12px">' + esc(p.nome) + ' <span class="muted">· ' + esc(p.funcao || '') + '</span></div>'; }).join('') + '</details>';
        }).join('') + '</div>';
      }).join('');
      document.getElementById('qepdf').onclick = supQuadro;
    } else if (S.st === 'lq') {
      var mq = (D.minhaEquipe || []).slice().sort(function (a, b) { return a.nome.localeCompare(b.nome); });
      c.innerHTML = '<div class="card"><div class="card-h"><h2>👥 Minha equipe (' + mq.length + ')</h2></div>' + (mq.map(function (p) { return '<div class="rdaline"><div class="tx"><b style="font-weight:600">' + esc(p.nome) + '</b><small>' + esc(p.chapa) + ' · ' + esc(p.funcao) + (p.mo ? ' · ' + esc(p.mo) : '') + '</small></div>' + (p.st ? '<span class="tag">' + esc(p.st) + '</span>' : '') + '</div>'; }).join('') || '<p class="empty">Ninguém na sua equipe no cadastro.</p>') + '</div>';
    } else if (S.st === 'lr') {
      var er = (D.eqRda || []).slice().sort(function (a, b) { return a.date === b.date ? a.d.localeCompare(b.d) : a.date < b.date ? 1 : -1; }), porEq = {};
      er.forEach(function (e) { var k2 = e.d + (e.t ? ' · ' + e.t : ''); (porEq[k2] = porEq[k2] || []).push(e); });
      var ks = Object.keys(porEq).sort();
      c.innerHTML = '<div class="kpis"><div><b>' + ks.length + '</b><small>equipamentos usados</small></div><div><b>' + er.length + '</b><small>lançamentos nos RDAs</small></div></div>' +
        '<div class="card"><div class="card-h"><h2>🚜 Equipamentos lançados nos RDAs</h2></div><p class="small muted" style="margin-top:0">Período ' + br(D.de) + ' a ' + br(D.ate) + '. Toque para ver os dias e as equipes.</p>' + (ks.map(function (k2, i) { var l = porEq[k2], dd = {}; l.forEach(function (e) { dd[e.date] = 1; }); return '<div class="rdaline" data-ler="' + i + '" style="cursor:pointer"><div class="tx"><b style="font-weight:600">' + esc(k2) + '</b><small>' + Object.keys(dd).length + ' dia(s) · ' + l.length + ' lançamento(s)</small></div><span class="muted">›</span></div>'; }).join('') || '<p class="empty">Nenhum equipamento lançado no período.</p>') + '</div>';
      [].forEach.call(c.querySelectorAll('[data-ler]'), function (b) { b.onclick = function () { var k2 = ks[+b.dataset.ler], sb = sheet('<h3>' + esc(k2) + '</h3>' + porEq[k2].map(function (e) { return '<div class="rdaline"><div class="tx"><b style="font-weight:600">' + br(e.date) + ' · ' + esc(supCurto(e.enc)) + '</b><small>' + esc(e.disc) + (e.q !== '' && e.q != null ? ' · qtd ' + esc(e.q) : '') + (e.a ? ' · ' + esc(e.a) : '') + (e.num ? ' · ' + esc(e.num) : '') + '</small></div></div>'; }).join('') + '<button class="btn block ghost" id="lerf" style="margin-top:8px">Fechar</button>'); sb.querySelector('#lerf').onclick = closeSheet; }; });
    } else if (S.st === 'lf') {
      var fr = (D.frota || []).filter(function (f) { return !q || norm(f.d + ' ' + f.t + ' ' + f.p + ' ' + f.f).indexOf(q) >= 0; });
      c.innerHTML = '<div class="card"><div class="card-h"><h2>🚚 Frota (' + fr.length + ')</h2></div><p class="small muted" style="margin-top:0">Posição de frota importada pela administração. Use a busca lá em cima para filtrar.</p>' + (fr.map(function (f) { return '<div class="rdaline"><div class="tx"><b style="font-weight:600">' + esc(f.d) + '</b><small>' + [f.t ? 'TAG ' + f.t : '', f.p ? 'Placa/série ' + f.p : '', f.f, f.o].filter(String).map(esc).join(' · ') + '</small></div></div>'; }).join('') || '<p class="empty">Nenhum equipamento na posição de frota.</p>') + '</div>';
    } else if (S.st === 'le') {
      var FE = D.ferr || { itens: [], movs: [] }, it = FE.itens.filter(function (i) { return !q || norm(i.d).indexOf(q) >= 0; });
      var blocoF = function (g) { var l = it.filter(function (i) { return i.g === g; }).sort(function (a, b) { return a.d.localeCompare(b.d); }); return l.length ? '<div class="card" style="padding:6px 10px"><div class="card-h"><h2 style="font-size:15px">' + (g === 'EQUIPAMENTOS' ? '🚜 ' : '🔧 ') + esc(g) + '</h2></div>' + l.map(function (i) { return '<div class="rdaline"><div class="tx"><b style="font-weight:600">' + esc(i.d) + '</b></div><span style="font-weight:800;color:' + (i.t > 0 ? '#0b2a5b' : '#9aa3b2') + '">' + String(i.t).replace('.', ',') + ' <small>' + (i.u === 'M' ? 'm' : 'un') + '</small></span></div>'; }).join('') + '</div>' : ''; };
      c.innerHTML = '<div class="card"><p class="small muted" style="margin:0">Total na obra = saldo do RDO de 15/12 + chegadas − saídas lançadas pelo almoxarifado. Use a busca lá em cima para filtrar.</p></div>' + blocoF('EQUIPAMENTOS') + blocoF('MÁQUINAS E FERRAMENTAS') +
        '<div class="card"><div class="card-h"><h2 style="font-size:15px">Últimos lançamentos do almoxarifado</h2></div>' + ((FE.movs || []).filter(function (m) { return m.tipo !== 'SALDO'; }).slice(0, 40).map(function (m) { return '<div class="rdaline"><div class="tx"><b style="font-weight:600">' + esc(m.d) + '</b><small>' + br(m.date) + ' · <b style="color:' + (m.tipo === 'SAIDA' ? '#d93025' : '#1e8e3e') + '">' + (m.tipo === 'SAIDA' ? '− saída ' : '+ chegada ') + String(m.q).replace('.', ',') + '</b>' + (m.obs ? ' · ' + esc(m.obs) : '') + ' · ' + esc(m.por) + '</small></div></div>'; }).join('') || '<p class="empty">Nenhuma chegada ou saída lançada ainda.</p>') + '</div>';
    } else if (S.st === 'rn') {
      c.innerHTML = '<div class="card"><p style="margin-top:0">RNP – Recursos não programados (FO-07-001): retrabalho, não conformidade, falta/erro/revisão de projeto, solicitação do cliente, interferência e falta de liberação. Funciona sem internet; a administração aprova.</p><button class="btn big orange" id="suprn">🧾 Abrir o RNP</button></div>';
      document.getElementById('suprn').onclick = function () {
        S.me = { nome: S.sup.nome, curto: S.sup.nome.split(' ')[0], disciplina: 'SUPERVISÃO', sup: true }; S.view = 'rnp'; render();
        refreshBoot().then(function (ok) { if (ok && S.view === 'rnp' && document.getElementById('sheet').classList.contains('hidden')) render(); });
      };
    } else {
      c.innerHTML = '<div class="card"><p style="margin-top:0">Lista completa do punch list. Você pode dar baixa nos itens; a baixa vai para verificação da administração.</p><button class="btn big orange" id="suppu">📋 Abrir o punch list</button></div>';
      document.getElementById('suppu').onclick = function () {
        S.me = { nome: S.sup.nome, curto: S.sup.nome.split(' ')[0], disciplina: 'SUPERVISÃO', sup: true }; S.view = 'punch'; render();
        refreshBoot().then(function (ok) { if (ok && S.view === 'punch' && document.getElementById('sheet').classList.contains('hidden')) render(); });
      };
    }
  }
  function supQuadro() {
    var D = S.supD; if (!D) return;
    var nf2 = function (s) { return norm(s).trim(); }, gr = {};
    var eqDe = function (e) {
      var ps = window.ordenaEquipe(e.nome, D.pessoas.filter(function (p) { return p.enc === e.nome; }));
      var cob = D.encarregados.filter(function (x) { return x.equipeDe === e.nome; }).map(function (x) { return x.curto || x.nome; });
      return { sup: D.nome, enc: e.nome, obs: cob.length ? 'RDA também por ' + cob.join(', ') : '', pessoas: ps, mod: ps.filter(function (p) { return p.mo === 'MOD'; }).length, moi: ps.filter(function (p) { return p.mo === 'MOI'; }).length };
    };
    var emOutra = function (e) { return !D.pessoas.some(function (p) { return p.enc === e.nome; }) && D.pessoas.some(function (p) { return p.enc !== e.nome && window.mesmoNome(p.nome, e.nome); }); };
    D.encarregados.filter(function (e) { return !e.equipeDe && !emOutra(e); }).forEach(function (e) { (gr[e.disciplina || 'SEM DISCIPLINA'] = gr[e.disciplina || 'SEM DISCIPLINA'] || []).push(e); });
    var Q = { titulo: D.vis ? 'QUADRO DE EQUIPES' : 'QUADRO DE EQUIPES – SUPERVISOR ' + D.nome, grupos: Object.keys(gr).sort().map(function (k) { var eqs = gr[k].sort(function (a, b) { return (a.curto || a.nome).localeCompare(b.curto || b.nome); }).map(eqDe); return { titulo: k, sub: eqs.length + ' equipe(s)   ·   ' + eqs.reduce(function (t, q) { return t + q.pessoas.length; }, 0) + ' pessoa(s)', equipes: eqs }; }) };
    toast('Montando o quadro…', 8000);
    supPdfBase().then(function (logo) { return window.newPdfDoc().then(function (doc) { window.buildQuadroEquipesPdf(Q, { juntar: true, logo: logo, emitido: br(today()) + ' ' + new Date().toTimeString().slice(0, 5), por: D.nome }, doc); return doc.save(today() + ' - Quadro de equipes - ' + D.nome + '.pdf'); }); })
      .then(function () { toast('PDF pronto ✓', 2500); }).catch(function (x) { toast('Erro: ' + x.message, 5000); });
  }
  function supPdfBase() {
    return carregaJs('pdf-lib.min.js').then(function () { return carregaJs('pdfa.js'); }).then(function () {
      return fetch('logo.jpg').then(function (x) { return x.blob(); }).then(function (bl) { return new Promise(function (res) { var f = new FileReader(); f.onload = function () { res(f.result); }; f.onerror = function () { res(''); }; f.readAsDataURL(bl); }); }).catch(function () { return ''; });
    });
  }
  function supAbreForm(enc, date) {
    if (!navigator.onLine) return toast('Precisa de internet', 3000);
    toast('Abrindo…', 3000);
    api('sup_form', { enc: enc, date: date }, 60000).then(function (F) {
      var e = (S.supD.encarregados || []).filter(function (z) { return z.nome === enc; })[0] || {};
      var r = { enc: enc, date: date, numero: F.numero, supervisor: S.supD.nome, juntas: F.juntas, suportes: F.suportes, armacao: F.armacao };
      var tb = function (hd, rows) { return '<div style="overflow-x:auto"><table class="tbl" style="width:100%;font-size:13px"><tr>' + hd.map(function (x) { return '<th>' + x + '</th>'; }).join('') + '</tr>' + rows.map(function (rw) { return '<tr>' + rw.map(function (x) { return '<td>' + esc(x == null ? '' : x) + '</td>'; }).join('') + '</tr>'; }).join('') + '</table></div>'; };
      var h = '<h3>' + esc(supCurto(enc)) + ' · ' + br(date) + '</h3><p class="small muted" style="margin:0 0 8px">' + esc(F.numero) + '</p>';
      if (F.juntas.length) h += '<h4 style="margin:10px 0 4px">🔥 Juntas (' + F.juntas.length + ')</h4>' + tb(['Área', 'Folha', 'Linha', 'Junta', 'Situação', 'Soldador'], F.juntas.map(function (j) { return [j.area, j.fl, j.linha, j.junta, j.sit, j.soldador]; }));
      if (F.suportes.length) h += '<h4 style="margin:10px 0 4px">🔩 Suportes (' + F.suportes.length + ')</h4>' + tb(['Área', 'Suporte', 'Situação', 'Soldador'], F.suportes.map(function (j) { return [j.area, j.tag, j.sit, j.soldador]; }));
      if (F.armacao.length) h += '<h4 style="margin:10px 0 4px">🧱 Armação (' + fmtN(F.armacao.reduce(function (t, a) { return t + (Number(a.peso) || 0); }, 0)) + ' kg)</h4>' + tb(['Área', 'Posição', 'Qtd', 'Ø', 'Comp. (cm)', 'Peso (kg)', 'Projeto'], F.armacao.map(function (a) { return [a.area, a.posicao, a.qtd, a.bitola, a.comp, a.peso === '' ? '' : fmtN(a.peso), a.projeto]; }));
      h += '<div class="row" style="margin-top:12px;flex-wrap:wrap">' + (F.juntas.length || F.suportes.length ? '<button class="btn" id="fpj">📄 PDF da solda</button>' : '') + (F.armacao.length ? '<button class="btn" id="fpa">📄 PDF da armação</button>' : '') + '<button class="btn ghost" id="fpf">Fechar</button></div>';
      var sb = sheet(h);
      sb.querySelector('#fpf').onclick = closeSheet;
      var pdf = function (arm) {
        toast('Montando o PDF…', 8000);
        supPdfBase().then(function (logo) { return window.newPdfDoc().then(function (doc) { if (arm) window.buildArmacaoPdf(r, { logo: logo }, doc); else window.buildJuntasPdf(r, { logo: logo }, doc); return doc.save(date + ' - ' + (e.curto || enc) + ' - ' + (arm ? 'MONTAGEM DE ARMACAO' : 'SOLDA DE JUNTAS E SUPORTES') + '.pdf'); }); })
          .then(function () { toast('PDF pronto ✓', 2500); }).catch(function (x) { toast('Erro: ' + x.message, 5000); });
      };
      var bj = sb.querySelector('#fpj'); if (bj) bj.onclick = function () { pdf(false); };
      var ba = sb.querySelector('#fpa'); if (ba) ba.onclick = function () { pdf(true); };
    }).catch(function (x) { toast(x.message, 4000); });
  }
  function supAbreRda(r) {
    if (!r) return;
    var b = sheet('<h3>' + esc(r.numero) + '</h3><p style="margin:0 0 8px">' + br(r.date) + ' · ' + esc(supCurto(r.enc)) + '</p>' +
      (r.coment.length ? '<div class="card" style="padding:10px">' + r.coment.map(function (k) { return '<p class="small" style="margin:0 0 6px"><b>' + esc(k.por) + '</b> · ' + esc(k.em) + '<br>' + esc(k.t) + '</p>'; }).join('') + '</div>' : '') +
      '<button class="btn block" id="srpdf">📄 Ver o RDA (PDF)</button><label class="f">Comentário para o encarregado</label><textarea id="srtx" placeholder="Ex.: faltou a foto da atividade 2"></textarea><button class="btn block orange" id="srcom" style="margin-top:8px">💬 Enviar comentário</button><button class="btn block ghost" id="srfe" style="margin-top:8px">Fechar</button>');
    b.querySelector('#srfe').onclick = closeSheet;
    b.querySelector('#srcom').onclick = function () {
      var t = b.querySelector('#srtx').value.trim(); if (!t) return toast('Escreva o comentário', 2500);
      if (!navigator.onLine) return toast('Precisa de internet', 3000);
      api('sup_comentar', { id: r.id, texto: t }).then(function () { closeSheet(); toast('Comentário enviado ✓ (o encarregado recebe um aviso)', 3500); return supLoad(); }).then(function () { renderSup(); }).catch(function (e) { toast(e.message, 4000); });
    };
    b.querySelector('#srpdf').onclick = function () { supRdaPdf(r.id); };
  }
  /* 📝 formulários por disciplina: resumo e últimos lançamentos (igual ao ADM, sem importação) */
  function supFormView(c, tipo, meus) {
    var D = S.supD, key = tipo + '|' + D.de + '|' + D.ate, F = (S.supFr || {})[key];
    var tit = { arm: '🧱 Montagem de armação', jun: '🔥 Solda de juntas e suportes', cab: '🔌 Lançamento de cabos' }[tipo];
    var topo = '<div class="row" style="align-items:center;margin-bottom:8px"><button class="btn sm ghost" id="fvvolta" style="flex:0 0 auto">‹ Formulários</button><b style="font-size:17px">' + tit + '</b></div><p class="small muted" style="margin:0 0 8px">Período ' + br(D.de) + ' a ' + br(D.ate) + ' (mude nas datas acima)</p>';
    var bind = function () { document.getElementById('fvvolta').onclick = function () { S.supFv = null; renderSup(); }; };
    if (!F) {
      c.innerHTML = topo + '<div class="card"><p class="empty" style="margin:0">Carregando…</p></div>'; bind();
      var p = tipo === 'jun' ? Promise.all([api('sup_formRes', { tipo: tipo, de: D.de, ate: D.ate }, 120000), fetch('juntas.json').then(function (r) { return r.json(); }), fetch('suportes.json').then(function (r) { return r.json(); }).catch(function () { return { areas: {}, sup: [] }; })]).then(function (z) { z[0].cat = z[1]; z[0].scat = z[2]; return z[0]; }) : api('sup_formRes', { tipo: tipo, de: D.de, ate: D.ate }, 120000);
      p.then(function (r) { S.supFr = S.supFr || {}; S.supFr[key] = r; if (S.st === 'fo' && S.supFv === tipo) renderSup(); }).catch(function (e) { c.innerHTML = topo + '<div class="alert bad">' + esc(e.message) + '</div>'; bind(); });
      return;
    }
    var kp = function (v, t) { return '<div><b>' + v + '</b><small>' + t + '</small></div>'; }, h = topo, tb = function (hd, rows) { return '<div style="max-height:360px;overflow:auto"><table class="tbl" style="width:100%;font-size:13px"><tr>' + hd.map(function (x) { return '<th>' + x + '</th>'; }).join('') + '</tr>' + rows.join('') + '</table></div>'; };
    var q = norm(S.supQ || '');
    if (tipo === 'arm') {
      var ls = F.armacao.filter(function (a) { return !q || norm(a.enc).indexOf(q) >= 0; }), kg = ls.reduce(function (t, a) { return t + a.peso; }, 0), por = {}, bit = {}, dias = {};
      ls.forEach(function (a) { var o = por[a.enc] = por[a.enc] || { kg: 0, n: 0 }; o.kg += a.peso; o.n++; bit[a.bitola] = (bit[a.bitola] || 0) + a.peso; dias[a.date] = 1; });
      h += '<div class="kpis">' + kp(fmtN(Math.round(kg)), 'kg montados') + kp(ls.length, 'linhas lançadas') + kp(Object.keys(dias).length, 'dias com armação') + '</div>' +
        '<div class="card"><div class="card-h"><h2>Por quem lançou</h2></div>' + tb(['Encarregado / colaborador', 'Linhas', 'kg'], Object.keys(por).sort().map(function (n) { return '<tr><td>' + esc(supCurto(n)) + '</td><td>' + por[n].n + '</td><td>' + fmtN(por[n].kg) + '</td></tr>'; })) + '</div>' +
        '<div class="card"><div class="card-h"><h2>Por bitola</h2></div>' + tb(['Bitola (mm)', 'kg'], Object.keys(bit).sort(function (a, b) { return a - b; }).map(function (b) { return '<tr><td>' + esc(b) + '</td><td>' + fmtN(bit[b]) + '</td></tr>'; })) + '</div>' +
        '<div class="card"><div class="card-h"><h2>Últimos lançamentos</h2></div>' + (ls.length ? tb(['Data', 'Quem', 'Área', 'Posição', 'Qtd', 'Ø', 'kg'], ls.slice().sort(function (a, b) { return a.date < b.date ? 1 : -1; }).slice(0, 150).map(function (a) { return '<tr><td>' + br(a.date).slice(0, 5) + '</td><td>' + esc(supCurto(a.enc)) + '</td><td>' + esc(a.area) + '</td><td>' + esc(a.posicao) + '</td><td>' + esc(a.qtd) + '</td><td>' + esc(a.bitola) + '</td><td>' + fmtN(a.peso) + '</td></tr>'; })) : '<p class="empty">Nada no período</p>') + '</div>';
    } else if (tipo === 'jun') {
      var all = F.juntas || [], per = all.filter(function (j) { return j.date >= D.de && j.date <= D.ate && (!q || norm(j.enc).indexOf(q) >= 0); }), n = { SOLDADA: 0, RAIZ: 0, PONTEADA: 0 }, pol = 0;
      per.forEach(function (j) { n[j.sit] = (n[j.sit] || 0) + 1; if (j.sit === 'SOLDADA') pol += j.diam || 0; });
      var sp = (F.suportes || []).filter(function (j) { return j.date >= D.de && j.date <= D.ate && (!q || norm(j.enc).indexOf(q) >= 0); }), ss = sp.filter(function (j) { return j.sit === 'SOLDADO'; }).length;
      h += '<div class="kpis">' + kp(n.SOLDADA, 'juntas soldadas') + kp(fmtN(Math.round(pol * 10) / 10), 'polegadas soldadas') + kp(n.RAIZ + ' / ' + n.PONTEADA, 'raiz / ponteadas') + '</div><div class="kpis">' + kp(per.length, 'lançamentos de juntas') + kp(ss, 'suportes soldados') + kp(sp.length, 'lançamentos de suportes') + '</div>';
      if (F.cat && window.RDA_CTL) {
        var av = window.RDA_CTL.jAvanco(F.cat, all), ar = {};
        av.forEach(function (r) { var t = ar[r.area] = ar[r.area] || { tot: 0, sol: 0, pol: 0, polTot: 0 }; t.tot += r.tot; t.sol += r.sol; t.pol += r.pol; t.polTot += r.polTot; });
        h += '<div class="card"><div class="card-h"><h2>📈 Avanço por área (desde o início)</h2></div>' + tb(['Área', 'Soldadas', '%', 'Polegadas'], Object.keys(ar).sort().map(function (a) { var t = ar[a]; return '<tr><td><b>' + a + '</b> ' + esc((F.cat.areas || {})[a] || '') + '</td><td>' + t.sol + '/' + t.tot + '</td><td>' + (t.tot ? Math.round(t.sol * 100 / t.tot) : 0) + '%</td><td>' + fmtN(Math.round(t.pol)) + ' / ' + fmtN(Math.round(t.polTot)) + '</td></tr>'; })) + '</div>';
      }
      h += '<div class="card"><div class="card-h"><h2>Últimos lançamentos de juntas</h2></div>' + (per.length ? tb(['Data', 'Encarregado', 'Área/FL', 'Junta', 'Situação', 'Soldador'], per.slice().sort(function (a, b) { return (b.date + a.area + a.fl + a.junta).localeCompare(a.date + b.area + b.fl + b.junta); }).slice(0, 200).map(function (j) { return '<tr><td>' + br(j.date).slice(0, 5) + '</td><td>' + (j.num === 'PAPEL' ? '📝 ' : '') + esc(supCurto(j.enc)) + '</td><td>' + esc(j.area + ' · ' + j.fl) + '</td><td><b>' + esc(j.junta) + '</b></td><td>' + esc(j.sit) + '</td><td>' + esc(j.soldador || '') + '</td></tr>'; })) : '<p class="empty">Nenhuma junta no período</p>') + '</div>' +
        '<div class="card"><div class="card-h"><h2>Últimos lançamentos de suportes</h2></div>' + (sp.length ? tb(['Data', 'Encarregado', 'Suporte', 'Situação', 'Soldador'], sp.slice().sort(function (a, b) { return a.date < b.date ? 1 : -1; }).slice(0, 200).map(function (j) { return '<tr><td>' + br(j.date).slice(0, 5) + '</td><td>' + esc(supCurto(j.enc)) + '</td><td><b>' + esc(j.tag) + '</b></td><td>' + esc(j.sit) + '</td><td>' + esc(j.soldador || '') + '</td></tr>'; })) : '<p class="empty">Nenhum suporte no período</p>') + '</div>';
    } else {
      var cnt = { fl: 0, lan: 0, lig: 0, ff: 0 }, mt = 0, lst = {};
      F.cabos.forEach(function (cb) { var s = window.caboSit(F.st[cb.k]); cnt[s.k]++; var o = F.st[cb.k]; if (o && o.lan && o.lan.m) mt += Number(o.lan.m) || 0; var g = cb.fl.split(' · ')[0].replace(/ FL\d+$/, ''); g = /^\d\./.test(g) ? 'LB-3000-0001' : g; var t = lst[g] = lst[g] || { n: 0, lan: 0, lig: 0 }; t.n++; if (s.k === 'lan') t.lan++; if (s.k === 'lig') t.lig++; });
      var AC = { LANCADO: 'Lançado', LIGADO_DE: 'Ligado DE', LIGADO_PARA: 'Ligado PARA', FALTA_FORN: 'Falta fornecimento' };
      var rg = (F.regs || []).filter(function (g) { return g.date >= D.de && g.date <= D.ate && g.acao.indexOf('DESFAZ_') < 0 && (!q || norm(g.por).indexOf(q) >= 0); }).reverse();
      h += '<div class="kpis">' + kp(F.cabos.length, 'cabos na lista') + kp(cnt.lig, '🟢 ligados') + kp(cnt.lan, '🟡 lançados') + '</div><div class="kpis">' + kp(cnt.fl, '⚪ falta lançar') + kp(cnt.ff, '🔴 falta fornecimento') + kp(fmtN(Math.round(mt)), 'metros lançados (total)') + '</div>' +
        '<div class="row" style="gap:8px;margin-bottom:10px"><button class="btn" id="fvcpdf">📄 PDF completo</button><button class="btn" id="fvcpdfl">📄 PDF só lançados</button></div>' +
        '<div class="card"><div class="card-h"><h2>Por lista / diagrama</h2></div>' + tb(['Lista', 'Cabos', 'Lançados', 'Ligados'], Object.keys(lst).sort().map(function (g) { var t = lst[g]; return '<tr><td>' + esc(g) + '</td><td>' + t.n + '</td><td>' + t.lan + '</td><td>' + t.lig + '</td></tr>'; })) + '</div>' +
        '<div class="card"><div class="card-h"><h2>Últimos lançamentos (' + rg.length + ')</h2></div>' + (rg.length ? tb(['Data', 'Cabo', 'O que', 'Metros', 'Quem lançou', 'Obs.'], rg.slice(0, 200).map(function (g) { return '<tr><td>' + br(g.date).slice(0, 5) + '</td><td><b>' + esc(g.id) + '</b></td><td>' + esc(AC[g.acao] || g.acao) + '</td><td>' + (g.m === '' ? '' : fmtN(g.m)) + '</td><td>' + esc(g.por) + '</td><td>' + esc(g.obs || '') + '</td></tr>'; })) : '<p class="empty">Nenhum lançamento no período</p>') + '</div>';
    }
    c.innerHTML = h; bind();
    var pdfCab = function (so) {
      toast('Montando o PDF…', 8000);
      supPdfBase().then(function (logo) { return window.newPdfDoc().then(function (doc) { window.buildCabosPdf(F, { so: so, logo: logo, emitido: br(today()) + ' ' + new Date().toTimeString().slice(0, 5), por: D.nome }, doc); return doc.save(today() + ' - Lista de cabos - ' + (so === 'lan' ? 'so lancados' : 'situacao') + '.pdf'); }); })
        .then(function () { toast('PDF pronto ✓', 2500); }).catch(function (e) { toast('Erro: ' + e.message, 5000); });
    };
    var bp = document.getElementById('fvcpdf'); if (bp) bp.onclick = function () { pdfCab(); };
    var bpl = document.getElementById('fvcpdfl'); if (bpl) bpl.onclick = function () { pdfCab('lan'); };
  }
  /* 🗓 programação semanal dos encarregados do supervisor */
  function supProgTab(c, meus) {
    var P = S.supPg;
    if (!P || (S.supPgSem && P.semana !== S.supPgSem)) {
      c.innerHTML = '<div class="card"><p class="empty" style="margin:0">Carregando a programação…</p></div>';
      api('sup_prog', { semana: S.supPgSem || '' }, 90000).then(function (r) { S.supPg = r; S.supPgSem = r.semana; if (S.st === 'pg') renderSup(); }).catch(function (e) { c.innerHTML = '<div class="alert bad">' + esc(e.message) + '</div>'; });
      return;
    }
    var it = P.itens.filter(function (p) { return meus[p.enc]; }), stOf = function (p) { return p.status === 'REALIZADO' ? 'ok' : p.status === 'EM ANDAMENTO' || (p.rdas || []).length ? 'and' : 'nao'; };
    var nOk = it.filter(function (p) { return stOf(p) === 'ok'; }).length, nAnd = it.filter(function (p) { return stOf(p) === 'and'; }).length;
    var pctQ = function (p) { var a = Number(String(p.real).replace(',', '.')), b = Number(String(p.qtd).replace(',', '.')); if (p.status === 'REALIZADO') return 100; return a > 0 && b > 0 ? Math.min(100, Math.round(a * 100 / b)) : 0; };
    var fis = it.length ? Math.round(it.reduce(function (t, p) { return t + pctQ(p); }, 0) / it.length) : 0;
    var kp = function (v, t) { return '<div><b>' + v + '</b><small>' + t + '</small></div>'; };
    var fimS = addDays(P.semana, 6), fora = P.fora.filter(function (a) { return meus[a.enc]; });
    var h = '<div class="card" style="padding:10px"><label class="f" style="margin-top:0">Semana</label><select id="pgsem">' + (P.semanas.length ? P.semanas : [P.semana]).map(function (s) { return '<option value="' + s + '"' + (s === P.semana ? ' selected' : '') + '>' + br(s).slice(0, 5) + ' a ' + br(addDays(s, 6)) + '</option>'; }).join('') + '</select></div>' +
      '<div class="kpis">' + kp(nOk + '/' + it.length, 'concluídas') + kp(nAnd, 'em andamento') + kp(it.length - nOk - nAnd, 'não iniciadas') + '</div><div class="kpis">' + kp(it.length ? Math.round(nOk * 100 / it.length) + '%' : '–', 'concluídas (itens)') + kp(fis + '%', 'avanço pelas quantidades') + kp(fora.length, 'fora da programação') + '</div>' +
      '<div class="progbar" style="margin-bottom:12px"><div style="width:' + fis + '%"></div></div>';
    var encs2 = {}; it.forEach(function (p) { (encs2[p.enc] = encs2[p.enc] || []).push(p); });
    Object.keys(encs2).sort(function (a, b) { return supCurto(a).localeCompare(supCurto(b)); }).forEach(function (en) {
      var l2 = encs2[en], ok2 = l2.filter(function (p) { return stOf(p) === 'ok'; }).length;
      h += '<div class="card"><div class="card-h"><h2>' + esc(supCurto(en)) + ' <span class="muted small" style="margin-left:6px">' + ok2 + '/' + l2.length + ' concluídas</span></h2></div>' + l2.map(function (p) {
        var s = stOf(p), pc = pctQ(p), dias = Object.keys(p.dia || {}).sort().map(function (d) { return DIASEM[dow(d)]; }).join(' ');
        return '<div class="pitem ' + (s === 'ok' ? 'done' : s === 'and' ? 'part' : '') + '" style="align-items:flex-start"><div class="ic">' + (s === 'ok' ? '✓' : s === 'and' ? '◐' : '○') + '</div><div class="tx"><b>' + esc(p.atividade) + '</b><small>' +
          [p.area, p.qtd !== '' && p.qtd != null ? 'Previsto: ' + fmtN(p.qtd) + ' ' + p.un : '', p.real !== '' && p.real != null ? 'Feito: ' + fmtN(p.real) + ' ' + p.un + ' (' + pc + '%)' : '', dias ? 'Dias: ' + dias : p.dias].filter(String).map(esc).join(' · ') +
          ((p.rdas || []).length ? '<br>📄 No RDA: ' + p.rdas.map(function (r) { return br(r.date).slice(0, 5) + (r.qtd ? ' (' + esc(r.qtd) + ')' : ''); }).join(', ') : '') +
          (p.baixa ? '<br>✔ Baixa por ' + esc(p.baixa.por) + ' em ' + esc(br(p.baixa.em.slice(0, 10)).slice(0, 5)) + (p.baixa.obs ? ' – ' + esc(p.baixa.obs) : '') : '') + '</small></div>' +
          (s === 'ok' ? '<button class="btn sm ghost" data-pre="' + esc(p.id) + '">↩ Reabrir</button>' : '<button class="btn sm" data-pbx="' + esc(p.id) + '">✓ Dar baixa</button>') + '</div>';
      }).join('') + '</div>';
    });
    if (!it.length) h += '<div class="card"><p class="empty" style="margin:0">Nenhuma atividade programada para os seus encarregados nesta semana.</p></div>';
    h += '<div class="card"><div class="card-h"><h2>🆕 Feito fora da programação (' + fora.length + ')</h2></div><p class="small muted" style="margin-top:0">Atividades lançadas nos RDAs de ' + br(P.semana).slice(0, 5) + ' a ' + br(fimS).slice(0, 5) + ' que não estavam na programação.</p>' +
      (fora.map(function (a) { return '<div class="rdaline"><div class="tx"><b>' + br(a.date).slice(0, 5) + ' · ' + esc(supCurto(a.enc)) + '</b><small>' + esc(a.desc) + (a.area ? ' · ' + esc(a.area) : '') + (a.qtd ? ' · ' + esc(a.qtd) : '') + ' · ' + esc(a.num) + '</small></div></div>'; }).join('') || '<p class="empty">Nada fora da programação.</p>') + '</div>';
    c.innerHTML = h;
    document.getElementById('pgsem').onchange = function () { S.supPgSem = this.value; S.supPg = null; renderSup(); };
    var envia = function (par, msg) {
      if (!navigator.onLine) return toast('Precisa de internet', 3000);
      toast('Salvando…', 3000);
      api('sup_progBaixa', par).then(function () { closeSheet(); return api('sup_prog', { semana: P.semana }, 90000); }).then(function (r) { S.supPg = r; var y = window.scrollY; renderSup(); window.scrollTo(0, y); toast(msg, 2500); }).catch(function (e) { toast(e.message, 4000); });
    };
    [].forEach.call(c.querySelectorAll('[data-pbx]'), function (b) {
      b.onclick = function () {
        var p = it.filter(function (x) { return x.id === b.dataset.pbx; })[0]; if (!p) return;
        var sb = sheet('<h3>Dar baixa</h3><p style="margin:0 0 8px"><b>' + esc(p.atividade) + '</b><br><small class="muted">' + esc(supCurto(p.enc)) + (p.area ? ' · ' + esc(p.area) : '') + '</small></p>' +
          '<label class="f">Quantidade realizada' + (p.un ? ' (' + esc(p.un) + ')' : '') + '</label><input id="pbq" type="number" inputmode="decimal" value="' + esc(p.real !== '' && p.real != null ? p.real : p.qtd) + '"><p class="small muted" style="margin:4px 0 0">Previsto: ' + esc(fmtN(p.qtd)) + ' ' + esc(p.un) + '</p>' +
          '<label class="f">Observação</label><textarea id="pbo" placeholder="Ex.: falta 1 suporte, concluir na próxima semana"></textarea>' +
          '<div class="row" style="margin-top:12px"><button class="btn ghost" id="pbx">Cancelar</button><button class="btn" id="pbok">✓ Dar baixa</button></div>');
        sb.querySelector('#pbx').onclick = closeSheet;
        sb.querySelector('#pbok').onclick = function () { envia({ id: p.id, qtd: sb.querySelector('#pbq').value, obs: sb.querySelector('#pbo').value.trim() }, 'Baixa dada ✓'); };
      };
    });
    [].forEach.call(c.querySelectorAll('[data-pre]'), function (b) { b.onclick = function () { if (confirm('Reabrir esta atividade?')) envia({ id: b.dataset.pre, reabrir: true }, 'Reaberta'); }; });
  }
  function supPdfMany(list, arm) {
    if (!list.length) return toast(arm ? 'Nenhuma montagem de armação no período' : 'Nenhum RDA no período', 3000);
    if (!navigator.onLine) return toast('Precisa de internet', 3000);
    var D = S.supD, i = 0, n = 0;
    supPdfBase().then(function (logo) {
      return window.newPdfDoc().then(function (doc) {
        return list.reduce(function (c, r) {
          return c.then(function () {
            toast('Gerando ' + (++i) + ' de ' + list.length + '…', 60000);
            return api('sup_rda', { id: r.id }, 120000).then(function (j) {
              if (arm) { if ((j.rda.armacao || []).length) { n++; window.buildArmacaoPdf(j.rda, { logo: logo }, doc); } }
              else { n++; window.buildRdaPdf(j.rda, { logo: logo, assinatura: j.assinatura, fotos: [] }, doc); }
            });
          });
        }, Promise.resolve()).then(function () { if (!n) throw new Error('nenhuma montagem de armação nos RDAs do período'); toast('Finalizando o arquivo…', 30000); return doc.save((arm ? 'Montagem de armação ' : 'RDAs ') + D.de + (D.ate !== D.de ? ' a ' + D.ate : '') + ' - ' + D.nome + '.pdf'); });
      });
    }).then(function () { toast('PDF pronto ✓', 2500); }).catch(function (e) { toast('Erro: ' + e.message, 5000); });
  }
  function supPdfJuntas(list) {
    if (!list.length) return toast('Nenhuma solda de juntas ou suportes no período', 3000);
    if (!navigator.onLine) return toast('Precisa de internet', 3000);
    var D = S.supD, i = 0, n = 0;
    supPdfBase().then(function (logo) {
      return window.newPdfDoc().then(function (doc) {
        return list.reduce(function (c, o) {
          return c.then(function () {
            toast('Gerando ' + (++i) + ' de ' + list.length + '…', 60000);
            return api('sup_form', { enc: o.enc, date: o.date }, 60000).then(function (F) {
              if ((F.juntas || []).length || (F.suportes || []).length) { n++; window.buildJuntasPdf({ enc: o.enc, date: o.date, numero: F.numero, supervisor: D.nome, juntas: F.juntas, suportes: F.suportes, armacao: [] }, { logo: logo }, doc); }
            });
          });
        }, Promise.resolve()).then(function () { if (!n) throw new Error('nenhuma solda de juntas ou suportes no período'); toast('Finalizando o arquivo…', 30000); return doc.save('Solda de juntas e suportes ' + D.de + (D.ate !== D.de ? ' a ' + D.ate : '') + ' - ' + D.nome + '.pdf'); });
      });
    }).then(function () { toast('PDF pronto ✓', 2500); }).catch(function (e) { toast('Erro: ' + e.message, 5000); });
  }
  function supPdfCabos() {
    if (!navigator.onLine) return toast('Precisa de internet', 3000);
    var D = S.supD; toast('Montando o PDF dos cabos…', 30000);
    Promise.all([api('sup_formRes', { tipo: 'cab', de: D.de, ate: D.ate }, 120000), supPdfBase()]).then(function (z) {
      return window.newPdfDoc().then(function (doc) { window.buildCabosPdf(z[0], { logo: z[1], emitido: br(today()) + ' ' + new Date().toTimeString().slice(0, 5), por: D.nome }, doc); return doc.save(today() + ' - Lista de cabos - situacao.pdf'); });
    }).then(function () { toast('PDF pronto ✓', 2500); }).catch(function (e) { toast('Erro: ' + e.message, 5000); });
  }
  function supRdaPdf(id) {
    (function () {
      if (!navigator.onLine) return toast('Precisa de internet', 3000);
      toast('Abrindo o RDA em PDF…', 10000);
      Promise.all([api('sup_rda', { id: id }, 120000), carregaJs('pdf-lib.min.js').then(function () { return carregaJs('pdfa.js'); }).then(function () {
        return fetch('logo.jpg').then(function (x) { return x.blob(); }).then(function (bl) { return new Promise(function (res) { var f = new FileReader(); f.onload = function () { res(f.result); }; f.onerror = function () { res(''); }; f.readAsDataURL(bl); }); }).catch(function () { return ''; });
      })]).then(function (z) {
        var j = z[0];
        return window.newPdfDoc().then(function (doc) { window.buildRdaPdf(j.rda, { logo: z[1], assinatura: j.assinatura, fotos: [] }, doc); return doc.save(j.rda.date + ' - ' + j.rda.numero + '.pdf'); });
      }).then(function () { toast('PDF pronto ✓', 2500); }).catch(function (e) { toast('Erro: ' + e.message, 5000); });
    })();
  }

  /* ---------------- avisos, notificações, ajuda, instalação ---------------- */
  function folgaHoje(enc, d) { return ((S.boot && S.boot.folgas) || []).filter(function (f) { return f.enc === enc && d >= f.ini && d <= f.fim; })[0] || null; }
  function cobrindo(d) { return []; /* a equipe coberta entra no próprio RDA (equipesCobertas) */ if (S.cover) return []; return ((S.boot && S.boot.folgas) || []).filter(function (f) { return f.tipo === 'ENCARREGADO' && f.subst === S.me.nome && d >= f.ini && d <= f.fim; }); }
  function heResumo() {
    var el = document.getElementById('hestatus'); if (!el) return;
    heMerged().then(function (l) {
      var prox = l.filter(function (h) { return h.date >= today(); }).sort(function (a, b) { return a.date < b.date ? -1 : 1; })[0];
      if (!prox) return;
      var st = prox.state !== 'enviado' ? (prox.state === 'fila' ? '⏳ aguardando internet' : '✎ rascunho não enviado') : (prox.status === 'APROVADO' ? '✓ aprovado' : prox.status === 'REPROVADO' ? '✗ reprovado' : prox.status === 'CANCELADO' ? '⛔ cancelado' : '… aguardando aprovação');
      el.textContent = (prox.tipo === 'ESCALA' ? 'Escala ' : 'Extensão ') + br(prox.date).slice(0, 5) + ': ' + st;
    });
  }
  function drawPendentes() {
    var el = document.getElementById('pendbox'); if (!el) return;
    var p = (S.boot && S.boot.pendentes) || [];
    if (!p.length || S.cover) { el.innerHTML = ''; return; }
    el.innerHTML = '<div class="alert bad"><b>⚠ RDA pendente</b><br>Prazo vencido: ' + p.map(function (x) { return '<button class="link" data-pd="' + x.date + '">' + br(x.date).slice(0, 5) + '</button>'; }).join(', ') + '<br><small>Toque na data para abrir e enviar.</small></div>';
    [].forEach.call(el.querySelectorAll('[data-pd]'), function (b) { b.onclick = function () { save(true).then(function () { openDraft(b.dataset.pd); }); }; });
  }
  function refreshInbox() {
    if (!navigator.onLine || !S.me || !CFG.API_URL) return Promise.resolve();
    return api('inbox', { enc: S.me.nome }, 20000).then(function (r) {
      S.inbox = r.mensagens || []; if (S.boot) S.boot.pendentes = r.pendentes || [];
      return DB.put('kv', 'inbox:' + S.me.nome, S.inbox).then(updateBell).then(drawPendentes);
    }).catch(function () { });
  }
  function updateBell() {
    var bell = document.getElementById('bell'); if (!bell) return;
    if (!S.me || location.hash === '#admin') { bell.classList.add('hidden'); return; }
    bell.classList.remove('hidden');
    return DB.get('kv', 'lidoAte:' + S.me.nome).then(function (t) {
      var n = (S.inbox || []).filter(function (m) { return !t || m.em > t; }).length;
      var c = document.getElementById('bellcount'); c.textContent = n; c.classList.toggle('hidden', !n);
    });
  }
  function showInbox() {
    var msgs = S.inbox || [];
    var push = ('Notification' in window) ? Notification.permission : 'unsupported';
    var b = sheet('<h3>🔔 Avisos</h3>' + (push !== 'granted' ? '<div class="alert">As notificações estão desligadas neste celular. <button class="btn sm orange" id="ativnotif" style="margin-top:8px">Ativar notificações</button></div>' : '') +
      (msgs.map(function (m) {
        var cor = m.tipo === 'ATRASO' ? '#d93025' : m.tipo === 'AVISO' ? '#0b2a5b' : m.tipo === 'HORA EXTRA' ? '#1e8e3e' : '#e8710a';
        return '<div style="border-left:4px solid ' + cor + ';background:#f6f8fb;border-radius:10px;padding:10px 12px;margin-bottom:8px"><b>' + esc(m.titulo) + '</b><div class="small" style="white-space:pre-line;margin:4px 0">' + esc(m.texto) + '</div><small class="muted">' + esc(m.por) + ' · ' + esc(br(m.em.slice(0, 10)).slice(0, 5)) + ' ' + esc(m.em.slice(11, 16)) + '</small></div>';
      }).join('') || '<p class="empty">Nenhum aviso por enquanto.</p>') + '<button class="btn block ghost" onclick="document.getElementById(\'sheet\').classList.add(\'hidden\')">Fechar</button>');
    var an = b.querySelector('#ativnotif'); if (an) an.onclick = function () { ativarNotificacoes().then(function (ok) { if (ok) closeSheet(); }); };
    if (msgs.length) DB.put('kv', 'lidoAte:' + S.me.nome, msgs[0].em).then(updateBell);
  }
  document.getElementById('bell').onclick = showInbox;

  function b64ToU8(b64) { var p = '='.repeat((4 - b64.length % 4) % 4), s = atob((b64 + p).replace(/-/g, '+').replace(/_/g, '/')), o = new Uint8Array(s.length); for (var i = 0; i < s.length; i++) o[i] = s.charCodeAt(i); return o; }
  function isIOS() { return /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1); }
  function isStandalone() { return window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true; }
  // dest: nome do encarregado, ou 'ADMIN' (com senha)
  function ativarNotificacoes(admin) {
    if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) {
      if (isIOS() && !isStandalone()) { instalarApp(); toast('No iPhone, instale o app na tela inicial primeiro', 4000); }
      else toast('Este navegador não aceita notificações', 3500);
      return Promise.resolve(false);
    }
    var vapid = (S.boot && S.boot.vapid) || S.vapidAdmin;
    if (!vapid) { toast('Conecte na internet e tente de novo'); return Promise.resolve(false); }
    return Notification.requestPermission().then(function (perm) {
      if (perm !== 'granted') { toast('Notificações bloqueadas. Libere nas configurações do navegador.', 4500); return false; }
      return navigator.serviceWorker.ready.then(function (reg) {
        return reg.pushManager.getSubscription().then(function (old) {
          return old || reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToU8(vapid) });
        });
      }).then(function (sub) {
        var j = sub.toJSON();
        if (admin) return admin(j);
        return DB.put('kv', 'pushEnc', S.me.nome).then(function () { return api('pushSubscribe', { enc: S.me.nome, sub: j }); });
      }).then(function () { toast('Notificações ativadas ✓', 3000); return true; });
    }).catch(function (e) { toast('Não foi possível ativar: ' + e.message, 4000); return false; });
  }
  window.RDA_PUSH = { ativar: ativarNotificacoes, setVapid: function (v) { S.vapidAdmin = v; } };

  var deferredInstall = null;
  window.addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); deferredInstall = e; });
  function instalarApp() {
    if (isStandalone()) { toast('O app já está instalado ✓'); return; }
    if (deferredInstall) { deferredInstall.prompt(); deferredInstall.userChoice.then(function () { deferredInstall = null; }); return; }
    if (isIOS()) {
      sheet('<h3>📲 Instalar no iPhone</h3><ol style="line-height:1.7;padding-left:20px"><li>Abra este link no <b>Safari</b>.</li><li>Toque no botão <b>Compartilhar</b> (quadrado com seta para cima ⬆️).</li><li>Role e toque em <b>"Adicionar à Tela de Início"</b>.</li><li>Toque em <b>Adicionar</b>. O ícone do RDA aparece na tela.</li><li>Abra pelo ícone e ative as notificações.</li></ol><button class="btn block" onclick="document.getElementById(\'sheet\').classList.add(\'hidden\')">Entendi</button>');
    } else {
      sheet('<h3>📲 Instalar no celular</h3><ol style="line-height:1.7;padding-left:20px"><li>Abra este link no <b>Chrome</b>.</li><li>Toque nos <b>três pontinhos ⋮</b> no canto de cima.</li><li>Toque em <b>"Instalar app"</b> ou <b>"Adicionar à tela inicial"</b>.</li><li>Confirme. O ícone do RDA aparece na tela.</li></ol><button class="btn block" onclick="document.getElementById(\'sheet\').classList.add(\'hidden\')">Entendi</button>');
    }
  }
  window.RDA_INSTALL = instalarApp;

  var TOUR = [
    ['👋', 'Bem-vindo ao RDA digital', 'Aqui você faz o RDA do dia pelo celular, mesmo <b>sem internet</b> no campo. Quando o celular pegar sinal, tudo é enviado sozinho.'],
    ['👷', 'Sua equipe já vem pronta', 'Ao escolher seu nome, sua equipe aparece com o status do dia anterior. Toque no <b>status</b> só de quem mudou (falta, atestado…). O horário entra sozinho; toque nele se houve extensão.'],
    ['📋', 'Atividades e fotos', 'Toque em <b>"Fiz hoje"</b> na programação da semana ou em <b>"+ Adicionar atividade"</b>. Escolha a área, o projeto e o TAG, e tire as fotos como evidência.'],
    ['✍️', 'Assine e envie', 'Preencha o tempo, equipamentos e paralisações, assine (desenhando, digitando ou com foto) e toque em <b>📤 Enviar RDA</b>. Prazo: até <b>09:00 do próximo dia de trabalho</b>.'],
    ['⏱', 'Hora extra', 'O botão laranja <b>HORA EXTRA</b> fica no topo. Extensão: peça até as 13:00 do dia. Sábado, domingo e feriado: envie a escala até as 13:00 do último dia útil antes.'],
    ['🔔', 'Ative as notificações', 'Assim você recebe lembretes de RDA atrasado, respostas da hora extra e avisos da obra. <br><button class="btn orange block" id="tnotif" style="margin-top:10px">Ativar notificações</button>'],
    ['📲', 'Instale no celular', 'Deixe o RDA com ícone na tela, como um aplicativo. No iPhone isso é necessário para as notificações.<br><button class="btn block" id="tinst" style="margin-top:10px">Instalar no celular</button>']
  ];
  function tour(force) {
    if ((SUP_APP || !S.me || S.me.colab) && !force) return Promise.resolve();
    return DB.get('kv', 'tour1').then(function (v) {
      if (v && !force) return;
      var i = 0;
      function step() {
        var t = TOUR[i];
        var b = sheet('<div style="text-align:center;font-size:54px;line-height:1.1;margin:6px 0">' + t[0] + '</div><h3 style="text-align:center">' + t[1] + '</h3><div style="font-size:17px;line-height:1.5">' + t[2] + '</div>' +
          '<div style="display:flex;justify-content:center;gap:6px;margin:14px 0">' + TOUR.map(function (_, k) { return '<span style="width:9px;height:9px;border-radius:50%;background:' + (k === i ? 'var(--navy)' : '#c9d1dd') + '"></span>'; }).join('') + '</div>' +
          '<div class="row"><button class="btn ghost" id="tskip">' + (i ? '‹ Voltar' : 'Pular') + '</button><button class="btn" id="tnext">' + (i === TOUR.length - 1 ? 'Começar ✓' : 'Próximo ›') + '</button></div>');
        b.querySelector('#tnext').onclick = function () { if (i === TOUR.length - 1) { closeSheet(); DB.put('kv', 'tour1', 1); } else { i++; step(); } };
        b.querySelector('#tskip').onclick = function () { if (i) { i--; step(); } else { closeSheet(); DB.put('kv', 'tour1', 1); } };
        var tn = b.querySelector('#tnotif'); if (tn) tn.onclick = function () { if (!S.me) { toast('Escolha seu nome primeiro; depois ative em 🔔'); return; } ativarNotificacoes(); };
        var ti = b.querySelector('#tinst'); if (ti) ti.onclick = instalarApp;
      }
      step();
    });
  }
  // atualiza a inscrição (o celular pode trocar o endereço de notificação)
  function revalidarPush() {
    if (!S.me || !('serviceWorker' in navigator) || !('Notification' in window) || Notification.permission !== 'granted' || !navigator.onLine) return;
    navigator.serviceWorker.ready.then(function (reg) { return reg.pushManager.getSubscription(); }).then(function (sub) {
      if (sub) api('pushSubscribe', { enc: S.me.nome, sub: sub.toJSON() }).catch(function () { }); else if (S.boot && S.boot.vapid) ativarNotificacoes();
    }).catch(function () { });
  }

  /* ---------------- início ---------------- */
  function start() {
    setPill();
    Promise.all([DB.get('kv', 'key'), DB.get('kv', 'boot'), DB.get('kv', 'me'), DB.get('kv', 'refs'), DB.get('kv', 'colab')]).then(function (r) {
      S.key = r[0] || ''; S.boot = r[1] || null; S.refs = r[3] || null;
      if (SUP_APP) {
        DB.get('kv', SUPK).then(function (a) {
          S.sup = a || null; S.key = S.sup ? 'SUP' : ''; S.me = null; S.view = null;
          var sb = document.getElementById('topsub'); if (sb) sb.textContent = CONS_APP ? 'Consulta' : 'Supervisor';
          DB.get('kv', SUPDK).then(function (d) { S.supD = d || null; render(); countPending(); if (S.sup) { sync(); refreshBoot().then(function () { return supLoad(); }).then(function () { if (!S.view) render(); }); } });
        });
        return;
      }
      if (r[4] && !r[2] && !SUP_APP) { S.colab = r[4]; S.view = 'colab'; } // colaborador do formulário de campo: abre nos formulários dele
      if (S.boot && r[2]) S.me = S.boot.encarregados.filter(function (e) { return e.nome === r[2]; })[0] || null;
      if (location.hash === '#admin') { render(); return; }
      if (S.boot) { applyLocalTeamOps().then(function () { render(); countPending(); sync(); if (S.me) DB.get('kv', 'inbox:' + S.me.nome).then(function (m) { S.inbox = m || []; updateBell(); }); tour(); revalidarPush(); }); }
      else { render(); if (S.key) refreshBoot().then(render); }
    });
  }
  window.RDA_APP = { render: render, today: today, horario: horario };
  start();
})();
