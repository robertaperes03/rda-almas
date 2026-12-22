/* Tela da administradora: controle de recebimento, PDF, planilha e importações */
(function () {
  'use strict';
  var U = function () { return window.RDA_UTIL; };
  var lsGet = function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } };
  var lsSet = function (k, v) { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) { } };
  var A = { pass: lsGet('rda_admin_tok') || '', user: (function () { try { return JSON.parse(lsGet('rda_admin_user') || 'null'); } catch (e) { return null; } })(), tab: 'entregas', grupo: {}, date: null, dias: 7, todos: false, de: null, ate: null, list: null };
  var DIAS = ['DOM', 'SEG', 'TER', 'QUA', 'QUI', 'SEX', 'SÁB'];
  var DIAS_EXT = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado'];
  var ABREV = { 'SEM ESCALA': 'S/E', 'DOMINGO / DSR': 'DSR', 'FERIADO': 'FER', 'FOLGA DE CAMPO': 'F.C', 'SEM ATIVIDADE': 'S/A', 'PARALISAÇÃO': 'PAR', 'PARALISAÇÃO CLIMÁTICA': 'CHU', 'AGUARDANDO LIBERAÇÃO': 'AG.L', 'FOLGA': 'FOL', 'FÉRIAS': 'FÉR', 'ATESTADO / MÉDICO': 'ATE', 'FALTA JUSTIFICADA': 'F.J', 'NÃO TEM RDA': 'N/T', 'ENTREGUE EM PAPEL': 'PAP', 'RDA NÃO FEITO': 'N/F', 'ANTES DO INÍCIO': '—' };
  function p2(n) { return ('0' + n).slice(-2); }
  function today() { var d = new Date(); return d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate()); }
  function addDays(s, n) { var d = new Date(s + 'T12:00:00'); d.setDate(d.getDate() + n); return d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate()); }
  function dow(s) { return new Date(s + 'T12:00:00').getDay(); }
  function diff(a, b) { return Math.round((new Date(b + 'T12:00:00') - new Date(a + 'T12:00:00')) / 86400000); }
  function esc(s) { return U().esc(s); }
  function br(s) { return U().br(s); }
  function api(action, data, t) {
    return window.RDA_API(action, Object.assign({ admin: A.pass }, data || {}), t).catch(function (e) {
      if (e.auth && A.pass && action !== 'admin_login') { sair(true); done(e.message); }
      throw e;
    });
  }
  function sair(semServidor) {
    if (A.pass && !semServidor) window.RDA_API('admin_logout', { admin: A.pass }).catch(function () { });
    A.pass = ''; A.user = null; lsSet('rda_admin_tok', null); lsSet('rda_admin_user', null); A.tab = 'entregas';
    if ($root) render();
  }
  var ABAS = [['entregas', '📊 Recebimento'], ['exportar', '📄 RDAs e exportação'], ['importar', '⬆️ Importar'], ['he', '⏱ Horas extras'], ['juntas', '🔥 Juntas'], ['punch', '📋 Punch list'], ['rnp', '🧾 RNP'], ['cabos', '🔌 Cabos'], ['ferr', '🧰 Ferramentas'], ['avisos', '🔔 Avisos'], ['msg', '✉️ Mensagens'], ['folgas', '🏖 Folgas'], ['feriados', '📅 Feriados'], ['cadastro', '🗂 Cadastro base']];
  var GRUPOS_ADM = [['rda', '📊 RDAs', ['entregas', 'exportar', 'importar']], ['esc', '📅 Escalas', ['he', 'folgas', 'feriados']], ['campo', '🛠 Campo', ['juntas', 'punch', 'rnp', 'cabos', 'ferr']], ['com', '💬 Comunicação', ['avisos', 'msg', 'whats', 'links']], ['cad', '🗂 Cadastro', ['cadastro', 'usuarios', 'conta']]];
  function podeAba(t) { var u = A.user; return !!u && (u.mestre || (u.abas || []).indexOf(t) >= 0); }
  function loadScript(src) {
    return new Promise(function (res, rej) {
      if (document.querySelector('script[src="' + src + '"]')) return res();
      var s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = function () { rej(new Error('Falha ao carregar ' + src)); }; document.head.appendChild(s);
    });
  }
  function toDataURL(url) { return fetch(url).then(function (r) { return r.blob(); }).then(function (b) { return new Promise(function (res) { var f = new FileReader(); f.onload = function () { res(f.result); }; f.readAsDataURL(b); }); }); }
  function busy(msg) { var t = document.getElementById('toast'); t.textContent = msg; t.classList.remove('hidden'); clearTimeout(t._t); }
  function done(msg) { var t = document.getElementById('toast'); t.textContent = msg; t.classList.remove('hidden'); clearTimeout(t._t); t._t = setTimeout(function () { t.classList.add('hidden'); }, 3000); }
  function download(blob, name) { var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); setTimeout(function () { a.remove(); }, 3000); }
  function sheetUI(html) { var s = document.getElementById('sheet'); document.getElementById('sheetbody').innerHTML = html; s.classList.remove('hidden'); s.querySelector('.sheet-bg').onclick = closeUI; return document.getElementById('sheetbody'); }
  function closeUI() { document.getElementById('sheet').classList.add('hidden'); }

  /* ----- regra do controle de recebimento (igual à planilha de controle) ----- */
  function numero(e, d) { var n = e.refData && e.refNum ? e.refNum + diff(e.refData, d) : 0; return 'RDA-' + (e.cod || '') + '-' + (e.curto || e.nome) + '-' + (n > 0 ? ('000' + n).slice(-4) : '????'); }
  function diaUtil(d, j) { var w = dow(d); return w >= 1 && w <= 5 && j.feriados.indexOf(d) < 0; }
  function temAtiv(e, d, j) { return diaUtil(d, j) || (j.escalas || {})[e.nome + '|' + d] || j.map[e.nome + '|' + d]; }
  function prazoDe(e, d, j) { for (var k = 1; k <= 12; k++) { var x = addDays(d, k); if (temAtiv(e, x, j)) return x + ' 09:00'; } return addDays(d, 1) + ' 09:00'; }
  function atrasoDias(prazo, quando) { if (quando <= prazo) return 0; return Math.max(1, diff(prazo.slice(0, 10), quando.slice(0, 10))); }
  function controle(j, e, d) {
    var r = j.map[e.nome + '|' + d];
    var ov = j.situacoes[e.nome + '|' + d];
    var esc = (j.escalas || {})[e.nome + '|' + d];
    var fo = (j.folgas || []).filter(function (f) { return f.enc === e.nome && d >= f.ini && d <= f.fim; })[0];
    var sit = ov ? ov.s : (fo && (!fo.subst || fo.tipo === 'ENCARREGADO') ? 'FOLGA DE CAMPO' : diaUtil(d, j) || esc ? 'TRABALHO NORMAL' : dow(d) === 0 ? 'DOMINGO / DSR' : j.feriados.indexOf(d) >= 0 ? 'FERIADO' : 'SEM ESCALA');
    if (!e.cobra && !e.papel && !ov) sit = 'NÃO TEM RDA';
    else if (!ov && !r && e.inicio && d < e.inicio) sit = 'ANTES DO INÍCIO';
    else if (!ov && !r && j.inicio && d < j.inicio && sit === 'TRABALHO NORMAL') sit = 'ENTREGUE EM PAPEL';
    var cobra = sit === 'ANTES DO INÍCIO' ? false : (j.listaSituacoes.filter(function (x) { return x[0] === sit; })[0] || [sit, true])[1];
    var baixa = sit === BAIXA; if (baixa) cobra = true; // baixa: conta como previsto e não feito, mas não cobra mais
    var prazo = prazoDe(e, d, j), agora = j.agora || (today() + ' 23:59');
    var out = { rda: r, sit: sit, obs: ov ? ov.o : (fo ? 'Folga de campo ' + br(fo.ini).slice(0, 5) + '–' + br(fo.fim).slice(0, 5) + (fo.subst ? (fo.tipo === 'ENCARREGADO' ? ', equipe no RDA de ' : ', RDA por ') + fo.subst : '') : ''), cobra: cobra || !!r, prevista: prazo.slice(0, 10), prazo: prazo, numero: r ? r.numero : numero(e, d) };
    if (!r && ov && ov.s === 'ENTREGUE EM PAPEL' && e.papel) { out.pap = true; out.cobra = true; out.status = 'Concluído'; out.atraso = 0; out.obs = ov.o || 'RDA em papel recebido'; return out; } // RDA em papel recebido conta como entregue
    if (!r) { // o encarregado consta no RDA de outro encarregado: conta como feito
      var outro = j.rdas.filter(function (x) {
        return x.date === d && x.enc !== e.nome && (x.membros || []).some(function (m) { return (m[0] === e.nome || m[0].indexOf(e.nome + ' ') === 0) && (!m[1] || stOk(m[1])); });
      })[0];
      if (outro) { out.via = outro; out.cobra = cobra; out.status = 'Concluído'; out.entrega = String(outro.enviadoEm).slice(0, 10); out.atraso = atrasoDias(prazo, String(outro.enviadoEm).slice(0, 16)); out.obs = 'Consta no RDA de ' + outro.enc + ' (' + outro.numero + ')'; return out; }
    }
    if (r) { out.status = 'Concluído'; out.entrega = String(r.enviadoEm).slice(0, 10); out.atraso = atrasoDias(prazo, String(r.enviadoEm).slice(0, 16)); }
    else if (baixa) { out.status = 'Não feito'; out.atraso = 0; }
    else if (cobra && agora > prazo) { out.status = 'Pendente'; out.atraso = atrasoDias(prazo, agora); }
    else if (cobra) { out.status = 'No prazo'; out.atraso = 0; }
    else { out.status = 'Desconsiderado'; out.atraso = 0; }
    return out;
  }
  var BAIXA = 'RDA NÃO FEITO';
  function stOk(st) { return ['FALTA', 'ATESTADO', 'FÉRIAS', 'FOLGA', 'FOLGA DE CAMPO', 'EXAME PERIÓDICO', 'AFASTADO INSS', 'DEMITIDO'].indexOf(String(st).toUpperCase()) < 0; }
  function loadControle(de, ate) {
    return api('admin_list', { de: de, ate: ate }).then(function (j) {
      j.map = {}; j.rdas.forEach(function (r) { j.map[r.enc + '|' + r.date] = r; });
      j.encarregados.sort(function (a, b) { return (a.disciplina + a.nome).localeCompare(b.disciplina + b.nome); });
      return j;
    });
  }

  var $root;
  function render(root) {
    $root = root || $root;
    document.getElementById('topsub').textContent = 'Administração';
    if (!A.pass || !A.user) return login();
    A.date = A.date || today(); A.de = A.de || today(); A.ate = A.ate || today();
    var minhas = ABAS.filter(function (x) { return podeAba(x[0]); });
    if (A.user.legado) minhas = [];
    var extra = [['links', '🔗 Links']].concat(A.user.mestre ? [['whats', '📲 WhatsApp'], ['usuarios', '👤 Usuários']] : [['conta', '🔑 Minha senha']]);
    if (location.hash === '#whats') { if (A.user.mestre) A.tab = 'whats'; try { history.replaceState(null, '', '#admin'); } catch (e) { } }
    var todas = minhas.concat(extra), tem = {}; todas.forEach(function (x) { tem[x[0]] = x[1]; });
    if (!todas.some(function (x) { return x[0] === A.tab; })) A.tab = (minhas[0] || extra[0])[0];
    // abas agrupadas: cada grupo mostra só as partes que o usuário pode ver
    var grupos = GRUPOS_ADM.map(function (g) { return [g[0], g[1], g[2].filter(function (t) { return tem[t]; })]; }).filter(function (g) { return g[2].length; });
    var gAt = grupos.filter(function (g) { return g[2].indexOf(A.tab) >= 0; })[0] || grupos[0];
    if (gAt) A.grupo[gAt[0]] = A.tab;
    $root.innerHTML = '<div class="tabs">' + grupos.map(function (g) { return '<button data-g="' + g[0] + '"' + (g === gAt ? ' class="sel"' : '') + '>' + g[1] + '</button>'; }).join('') + (minhas.length ? '<button data-t="ajuda">❓</button>' : '') + '<button data-t="sair">Sair</button></div>' +
      (gAt && gAt[2].length > 1 ? '<div class="chips" id="subabas" style="margin:-4px 0 10px">' + gAt[2].map(function (t) { return '<button data-t="' + t + '"' + (t === A.tab ? ' class="sel"' : '') + '>' + tem[t] + '</button>'; }).join('') + '</div>' : '') +
      '<p class="small muted" style="margin:-4px 0 8px">Conectado como <b>' + esc(A.user.legado ? 'acesso antigo (senha única)' : A.user.nome + ' (' + A.user.login + ')') + '</b></p><div id="adm"></div>';
    [].forEach.call($root.querySelectorAll('[data-g]'), function (b) { b.onclick = function () { var g = grupos.filter(function (x) { return x[0] === b.dataset.g; })[0]; A.tab = A.grupo[g[0]] && g[2].indexOf(A.grupo[g[0]]) >= 0 ? A.grupo[g[0]] : g[2][0]; render(); }; });
    [].forEach.call($root.querySelectorAll('.tabs [data-t], #subabas [data-t]'), function (b) {
      b.onclick = function () { if (b.dataset.t === 'sair') { sair(); return; } if (b.dataset.t === 'ajuda') { tourAdmin(true); return; } A.tab = b.dataset.t; render(); };
    });
    if (A.tab === 'ajuda') { A.tab = 'entregas'; tourAdmin(true); }
    if (A.tab === 'links') linksAba(); else if (A.tab === 'whats') whats(); else if (A.tab === 'usuarios') usuarios(); else if (A.tab === 'conta') minhaConta(); else if (A.tab === 'entregas') entregas(); else if (A.tab === 'exportar') exportar(); else if (A.tab === 'feriados') feriados(); else if (A.tab === 'he') horasExtras(); else if (A.tab === 'juntas') juntas(); else if (A.tab === 'punch') punchAdm(); else if (A.tab === 'rnp') rnpAdm(); else if (A.tab === 'ferr') ferramentas(); else if (A.tab === 'cabos') cabosAdm(); else if (A.tab === 'avisos') avisos(); else if (A.tab === 'msg') mensagens(); else if (A.tab === 'folgas') folgas(); else if (A.tab === 'cadastro') cadastro(); else importar();
  }

  function login() {
    $root.innerHTML = '<h1>Administração</h1><div class="card"><label class="f">Usuário</label><input id="lg" autocapitalize="none" autocomplete="username" spellcheck="false"><label class="f">Senha</label><input type="password" id="pw" autocomplete="current-password"><button class="btn big" style="margin-top:12px" id="go">Entrar</button><p class="small muted hidden" id="lgdica" style="margin-bottom:0">Primeiro acesso: deixe o <b>usuário em branco</b> e use a senha antiga da administração para criar o seu usuário mestre.</p></div>';
    window.RDA_API('adminTemMestre', {}).then(function (r) { if (!r.mestre) document.getElementById('lgdica').classList.remove('hidden'); }).catch(function () { });
    var go = function () {
      var lg = document.getElementById('lg').value.trim(), pw = document.getElementById('pw').value; if (!pw) return;
      busy('Verificando…');
      window.RDA_API('admin_login', { login: lg, senha: pw }).then(function (r) {
        A.pass = r.token; A.user = r.user; lsSet('rda_admin_tok', r.token); lsSet('rda_admin_user', JSON.stringify(r.user));
        if (r.vapid) sessionStorage.setItem('rda_vapid', r.vapid);
        done(r.user.legado ? 'Crie agora o seu usuário mestre' : 'Bem-vindo(a), ' + r.user.nome.split(' ')[0] + '!');
        A.tab = r.user.legado ? 'usuarios' : 'entregas'; render(); if (!r.user.legado) setTimeout(function () { tourAdmin(); }, 500);
      }).catch(function (e) { done(e.message); });
    };
    document.getElementById('go').onclick = go;
    document.getElementById('pw').onkeydown = function (e) { if (e.key === 'Enter') go(); };
  }

  window.addEventListener('hashchange', function () { if (location.hash === '#whats' && A.user && A.user.mestre) render(); });
  /* ---------- 📲 mensagens prontas para o grupo de WhatsApp (só o mestre) ---------- */
  /* ---------- 🔗 links para copiar e distribuir ---------- */
  function linksAba() {
    var base = location.href.replace(/admin\.html.*$/, '').replace(/[#?].*$/, '');
    var L = [
      ['app', '📱 App do encarregado', base, 'Encarregados de campo: RDA do dia, escala / hora extra, folgas. Também para quem preenche os 📝 Formulários de campo (cabos, solda, armação, punch): abre o mesmo app e toca em FORMULÁRIOS DE CAMPO.',
        'Bom dia! Segue o link do app do RDA – Projeto Almas. Abra no celular, escolha o seu nome e, no menu do navegador, toque em "Adicionar à tela inicial" para ficar como aplicativo:\n'],
      ['sup', '👔 Página do supervisor', base + 'supervisor.html', 'Supervisores: veem as equipes ligadas a eles, RDAs, escalas, formulários e punch list.',
        'Bom dia! Segue o link da página do supervisor – Projeto Almas. Digite o seu nome e adicione à tela inicial do celular:\n'],
      ['adm', '🛠 Administração', base + 'admin.html', 'Só para quem tem usuário do ADM (planejamento).',
        'Segue o link da Administração do RDA – Projeto Almas (entre com o seu usuário e senha):\n']
    ];
    var el = document.getElementById('adm');
    el.innerHTML = '<div class="card"><p class="small muted" style="margin:0">Copie o link ou a mensagem pronta e mande para cada grupo. Pelo botão WhatsApp a mensagem já abre pronta para escolher o contato ou grupo.</p></div>' +
      L.map(function (x) {
        return '<div class="card"><div class="card-h"><h2>' + x[1] + '</h2></div><p class="small muted" style="margin-top:0">' + esc(x[3]) + '</p>' +
          '<div style="display:flex;gap:8px"><input readonly id="lk_' + x[0] + '" value="' + esc(x[2]) + '" style="flex:1"><button class="btn sm" data-lcp="' + x[0] + '" style="flex:0 0 auto">Copiar</button></div>' +
          '<div class="row" style="margin-top:8px"><button class="btn sm ghost" data-lmsg="' + x[0] + '">📋 Copiar mensagem pronta</button><a class="btn sm ok" style="text-decoration:none;text-align:center" target="_blank" rel="noopener" href="https://wa.me/?text=' + encodeURIComponent(x[4] + x[2]) + '">📲 WhatsApp</a></div></div>';
      }).join('');
    var cp = function (t) { var ok = function () { done('Copiado ✓'); }; try { navigator.clipboard.writeText(t).then(ok, function () { fb(t); ok(); }); } catch (e) { fb(t); ok(); } };
    var fb = function (t) { var ta = document.createElement('textarea'); ta.value = t; document.body.appendChild(ta); ta.select(); try { document.execCommand('copy'); } catch (e) { } ta.remove(); };
    [].forEach.call(el.querySelectorAll('[data-lcp]'), function (b) { b.onclick = function () { var i = document.getElementById('lk_' + b.dataset.lcp); i.select(); cp(i.value); }; });
    [].forEach.call(el.querySelectorAll('[data-lmsg]'), function (b) { b.onclick = function () { var x = L.filter(function (y) { return y[0] === b.dataset.lmsg; })[0]; cp(x[4] + x[2]); }; });
  }
  function whats() {
    var el = document.getElementById('adm');
    A.wRda = A.wRda || addDays(today(), -1); A.wHe = A.wHe || today();
    var perm = ('Notification' in window) ? Notification.permission : '';
    el.innerHTML = '<div class="card"><div class="card-h"><h2>📲 Mensagens prontas para o grupo</h2></div><p class="small muted" style="margin-top:0">A imagem e o texto já saem prontos. Toque em <b>Enviar no WhatsApp</b> e escolha o grupo. O texto também fica copiado – se o WhatsApp mandar só a imagem, é só colar.</p>' +
      '<button class="btn orange block" id="wnot">🔔 ' + (perm === 'granted' ? 'Avisos ligados neste aparelho (toque para reativar)' : 'Avisar neste aparelho quando chegar RDA ou escala') + '</button><p class="small muted" style="margin:6px 0 0">Só você (mestre) recebe. No máximo um aviso a cada 10 min; ao tocar, abre esta tela já atualizada.</p></div>' +
      '<div class="card" id="wrda"><div class="card-h"><h2>Recebimento de RDA</h2></div><label class="f" style="margin-top:0">Dia</label><input type="date" id="wdr" value="' + A.wRda + '"><div id="wrdab"><p class="empty">Montando…</p></div></div>' +
      '<div class="card" id="whe"><div class="card-h"><h2>Escalas e extensões</h2></div><label class="f" style="margin-top:0">Dia</label><input type="date" id="wdh" value="' + A.wHe + '"><div id="wheb"><p class="empty">Montando…</p></div></div>';
    document.getElementById('wdr').onchange = function () { A.wRda = this.value; whats(); };
    document.getElementById('wdh').onchange = function () { A.wHe = this.value; whats(); };
    document.getElementById('wnot').onclick = function () {
      window.RDA_PUSH.setVapid(sessionStorage.getItem('rda_vapid'));
      window.RDA_PUSH.ativar(function (sub) { return api('admin_pushMestre', { sub: sub }).then(function (r) { return DB.put('kv', 'mestreToken', r.token); }); });
    };
    var hora = new Date().getHours(), oi = hora < 12 ? 'Bom dia' : hora < 18 ? 'Boa tarde' : 'Boa noite';
    var diaTxt = function (d) { return DIAS_EXT[dow(d)] + ', ' + br(d); };
    var bloco = function (box, blob, texto, arq) {
      var url = URL.createObjectURL(blob);
      box.innerHTML = '<img src="' + url + '" style="width:100%;border-radius:10px;border:1px solid #dadce0;margin-top:10px"><label class="f">Texto</label><textarea rows="6" class="wtx">' + esc(texto) + '</textarea>' +
        '<button class="btn ok block wsend" style="margin-top:8px">📤 Enviar no WhatsApp</button><div class="row" style="margin-top:6px"><button class="btn sm ghost wcopy">📋 Copiar texto</button><button class="btn sm ghost wdown">⬇️ Baixar imagem</button></div>';
      var tx = function () { return box.querySelector('.wtx').value; };
      var copia = function () { try { return navigator.clipboard.writeText(tx()); } catch (e) { return Promise.resolve(); } };
      box.querySelector('.wcopy').onclick = function () { copia().then(function () { done('Texto copiado ✓'); }).catch(function () { done('Não deu para copiar'); }); };
      box.querySelector('.wdown').onclick = function () { download(blob, arq); };
      box.querySelector('.wsend').onclick = function () {
        var f = null; try { f = new File([blob], arq, { type: 'image/png' }); } catch (e) { }
        copia().catch(function () { }).then(function () {
          if (f && navigator.canShare && navigator.canShare({ files: [f] })) navigator.share({ files: [f], text: tx() }).catch(function () { });
          else { download(blob, arq); window.open('https://wa.me/?text=' + encodeURIComponent(tx()), '_blank'); }
        });
      };
    };
    // RDA
    var d = A.wRda;
    loadControle(d, d).then(function (j) {
      var encs = j.encarregados.filter(function (e) { return e.cobra || e.papel; }), pend = [], fora = [], ent = 0, prev = 0;
      encs.forEach(function (e) { var c = controle(j, e, d); if (c.cobra) prev++; if (c.rda || c.via || c.pap) ent++; else if (c.status === 'Pendente') pend.push({ e: e, d: d, c: c }); else if (c.status === 'No prazo') fora.push(e); });
      var nomes = function (l) { return l.map(function (x) { return (x.e || x).curto || (x.e || x).nome; }).sort().join(', '); };
      var texto = oi + '! Segue o status de recebimento de RDA – ' + diaTxt(d) + '.\n\n✅ Entregues: ' + ent + ' de ' + prev +
        (pend.length ? '\n❌ Pendentes: ' + nomes(pend) : '') + (fora.length ? '\n⏳ Ainda no prazo (até 09:00): ' + nomes(fora) : '') +
        (pend.length || fora.length ? '\n\nPor favor, enviem pelo aplicativo.' : '\n\nTodos entregues. Obrigado, pessoal! 👏');
      quadroImagem(j, encs, [d], pend, function (blob) { bloco(document.getElementById('wrdab'), blob, texto, 'Recebimento RDA ' + br(d).replace(/\//g, '-') + '.png'); });
    }).catch(function (e) { document.getElementById('wrdab').innerHTML = '<div class="alert bad">' + esc(e.message) + '</div>'; });
    // Escalas e extensões
    var dh = A.wHe;
    api('admin_heList', { de: dh, ate: dh }, 120000).then(function (j) {
      var encs = (j.encs || []).slice().sort(function (a, b) { return (a.disciplina + a.nome).localeCompare(b.disciplina + b.nome); });
      var ok = function (e) { return j.pedidos.some(function (h) { return h.date === dh && h.enc === e.nome && h.status !== 'REPROVADO'; }) || (j.papel || []).some(function (x) { return x.date === dh && x.enc === e.nome; }); };
      var sim = encs.filter(ok), nao = encs.filter(function (e) { return !ok(e); });
      var nm = function (l) { return l.map(function (e) { return e.curto || e.nome; }).join(', '); };
      var texto = oi + ', pessoal! Até o momento recebemos estas escalas/extensões de horário – ' + diaTxt(dh) + '.\n\n✅ Entregues (' + sim.length + '): ' + (nm(sim) || 'nenhuma ainda') + '\n\nQuem vai fazer hora extra e ainda não enviou, envie pelo aplicativo.';
      desenhaQuadro({
        titulo: 'Escalas e extensões entregues – ' + diaTxt(dh), resumo: 'Entregues: ' + sim.length + ' de ' + encs.length + ' encarregados', col2: 'Entregues', days: [dh],
        linhas: encs.map(function (e) { var k = ok(e); return { nome: e.curto || e.nome, tot: k ? '1' : '0', totCor: k ? '#1e8e3e' : '#80868b', cells: [k ? { t: '✓ Entregue', bg: '#e6f4ea', fg: '#1e8e3e', bold: true } : { t: '', bg: '#fff', fg: '#202124' }] }; }),
        rodape: [], legenda: ['✓ entregue · em branco = não entregou'], arquivo: 'Escalas e extensoes ' + br(dh).replace(/\//g, '-') + '.png',
        cb: function (blob) { bloco(document.getElementById('wheb'), blob, texto, 'Escalas e extensoes ' + br(dh).replace(/\//g, '-') + '.png'); }
      });
    }).catch(function (e) { document.getElementById('wheb').innerHTML = '<div class="alert bad">' + esc(e.message) + '</div>'; });
  }

  /* ---------- usuários do ADM (só o mestre vê) ---------- */
  var NOME_ABA = {}; ABAS.forEach(function (x) { NOME_ABA[x[0]] = x[1]; });
  function usuarios() {
    var el = document.getElementById('adm');
    if (A.user.legado) {
      el.innerHTML = '<div class="card"><div class="card-h"><h2>Crie o seu usuário mestre</h2></div><p class="small muted" style="margin-top:0">O usuário mestre vê tudo e é o único que cria, edita e exclui os usuários do ADM. Depois de criado, a senha antiga para de funcionar e cada pessoa entra com o próprio usuário.</p>' +
        '<label class="f">Seu nome</label><input id="unome"><label class="f">Usuário (para entrar)</label><input id="ulogin" autocapitalize="none" spellcheck="false" placeholder="ex.: roberta"><label class="f">E-mail para receber o resumo <span class="muted">(opcional)</span></label><input type="email" id="uemail" autocapitalize="none" spellcheck="false"><label class="f">Senha (mínimo 6 caracteres)</label><input type="password" id="us1" autocomplete="new-password"><label class="f">Repita a senha</label><input type="password" id="us2" autocomplete="new-password">' +
        '<div class="alert hidden" id="ux"></div><button class="btn big" id="usok" style="margin-top:12px">Criar usuário mestre</button></div>';
      document.getElementById('usok').onclick = function () {
        var x = document.getElementById('ux'), s1 = document.getElementById('us1').value, s2 = document.getElementById('us2').value;
        var err = function (m) { x.classList.remove('hidden'); x.textContent = m; };
        if (s1 !== s2) return err('As senhas não são iguais');
        var bt = this; bt.disabled = true;
        api('admin_userSave', { u: { nome: document.getElementById('unome').value, login: document.getElementById('ulogin').value, email: document.getElementById('uemail').value }, senha: s1 }).then(function () {
          done('Usuário mestre criado ✓ Entre com ele agora.'); sair();
        }).catch(function (e) { bt.disabled = false; err(e.message); });
      };
      return;
    }
    el.innerHTML = '<div class="card"><p class="empty">Carregando…</p></div>';
    api('admin_users', {}).then(function (j) {
      A.usrs = j.users;
      el.innerHTML = '<div class="card"><div class="card-h"><h2>Usuários do ADM</h2><button class="btn sm" id="unovo">＋ Novo usuário</button></div><p class="small muted" style="margin-top:0">Cada pessoa entra com o próprio usuário e só vê as abas liberadas. Só você (mestre) vê esta tela.</p>' +
        j.users.map(function (u) {
          return '<div class="rdaline" data-u="' + esc(u.login) + '" style="cursor:pointer"><div class="tx"><b>' + esc(u.nome) + (u.mestre ? ' <span class="tag">Mestre</span>' : '') + (u.ativo ? '' : ' <span class="tag" style="background:#fdecea;color:#b71c1c">Inativo</span>') + '</b><small>' + esc(u.login) + ' · ' +
            (u.mestre ? 'todas as abas' : (u.abas.length ? u.abas.map(function (a) { return NOME_ABA[a] || a; }).join(', ') : 'nenhuma aba')) + (u.email ? ' · ✉️ ' + esc(u.email) : ' · sem e-mail') + (u.ultimo ? ' · último acesso ' + br(u.ultimo.slice(0, 10)) + ' ' + u.ultimo.slice(11, 16) : '') + '</small></div><span class="go">›</span></div>';
        }).join('') + '</div>';
      document.getElementById('unovo').onclick = function () { userForm(null); };
      [].forEach.call(el.querySelectorAll('[data-u]'), function (d) { d.onclick = function () { userForm(A.usrs.filter(function (u) { return u.login === d.dataset.u; })[0]); }; });
    }).catch(function (e) { el.innerHTML = '<div class="alert bad">' + esc(e.message) + '</div>'; });
  }
  function userForm(u) {
    var novo = !u; u = u || { login: '', nome: '', abas: [], ativo: true, mestre: false };
    var b = sheetUI('<h3>' + (novo ? 'Novo usuário' : 'Editar usuário') + '</h3>' +
      '<label class="f">Nome</label><input id="fn" value="' + esc(u.nome) + '"><label class="f">Usuário (para entrar)</label><input id="fl" autocapitalize="none" spellcheck="false" value="' + esc(u.login) + '" placeholder="ex.: jose.erivan">' +
      '<label class="f">E-mail para notificações <span class="muted">(opcional)</span></label><input type="email" id="fe" autocapitalize="none" spellcheck="false" value="' + esc(u.email || '') + '"><p class="small muted" style="margin:4px 0 0">Recebe de hora em hora, quando houver novidade, o resumo só dos assuntos das abas liberadas.</p>' +
      '<label class="f">' + (novo ? 'Senha (mínimo 6 caracteres)' : 'Nova senha <span class="muted">(deixe em branco para manter)</span>') + '</label><input type="password" id="fs" autocomplete="new-password">' +
      (u.mestre ? '<p class="small muted">Usuário mestre: vê todas as abas e não pode ser desativado nem excluído.</p>' :
        '<label class="f">Abas liberadas</label>' + ABAS.map(function (x) { return '<label class="chk" style="margin:4px 0"><input type="checkbox" data-ab="' + x[0] + '"' + (u.abas.indexOf(x[0]) >= 0 ? ' checked' : '') + '> ' + x[1] + '</label>'; }).join('') +
        '<label class="chk" style="margin-top:10px"><input type="checkbox" id="fa"' + (u.ativo ? ' checked' : '') + '> <b>Ativo</b> (desmarque para bloquear o acesso sem excluir)</label>') +
      '<div class="alert hidden" id="fx"></div><button class="btn block" id="fok" style="margin-top:12px">Salvar</button>' +
      (novo || u.mestre ? '' : '<button class="btn block danger" id="fdel" style="margin-top:8px">Excluir usuário</button>') +
      '<button class="btn block ghost" id="fno" style="margin-top:8px">Cancelar</button>');
    var x = b.querySelector('#fx'), err = function (m) { x.classList.remove('hidden'); x.textContent = m; };
    b.querySelector('#fno').onclick = closeUI;
    b.querySelector('#fok').onclick = function () {
      var bt = this, abas = [].filter.call(b.querySelectorAll('[data-ab]'), function (c) { return c.checked; }).map(function (c) { return c.dataset.ab; });
      var fa = b.querySelector('#fa');
      if (!u.mestre && !abas.length) return err('Marque pelo menos uma aba');
      bt.disabled = true;
      api('admin_userSave', { orig: novo ? '' : u.login, u: { nome: b.querySelector('#fn').value, login: b.querySelector('#fl').value, email: b.querySelector('#fe').value, abas: abas, ativo: fa ? fa.checked : true }, senha: b.querySelector('#fs').value }).then(function (r) {
        if (u.mestre && r.login !== A.user.login) { A.user.login = r.login; lsSet('rda_admin_user', JSON.stringify(A.user)); }
        closeUI(); done('Usuário salvo ✓'); usuarios();
      }).catch(function (e) { bt.disabled = false; err(e.message); });
    };
    var del = b.querySelector('#fdel');
    if (del) del.onclick = function () {
      if (del.dataset.conf !== '1') { del.dataset.conf = '1'; del.textContent = 'Toque de novo para confirmar'; return; }
      del.disabled = true;
      api('admin_userDel', { login: u.login }).then(function () { closeUI(); done('Usuário excluído'); usuarios(); }).catch(function (e) { del.disabled = false; err(e.message); });
    };
  }
  function minhaConta() {
    var el = document.getElementById('adm');
    el.innerHTML = '<div class="card"><div class="card-h"><h2>Trocar minha senha</h2></div><label class="f">Senha atual</label><input type="password" id="ma" autocomplete="current-password"><label class="f">Nova senha (mínimo 6 caracteres)</label><input type="password" id="mn1" autocomplete="new-password"><label class="f">Repita a nova senha</label><input type="password" id="mn2" autocomplete="new-password"><div class="alert hidden" id="mx"></div><button class="btn block" id="mok" style="margin-top:12px">Trocar senha</button></div>';
    document.getElementById('mok').onclick = function () {
      var x = document.getElementById('mx'), n1 = document.getElementById('mn1').value;
      if (n1 !== document.getElementById('mn2').value) { x.classList.remove('hidden'); x.textContent = 'As senhas novas não são iguais'; return; }
      var bt = this; bt.disabled = true;
      api('admin_myPass', { atual: document.getElementById('ma').value, nova: n1 }).then(function () { done('Senha trocada ✓'); minhaConta(); })
        .catch(function (e) { bt.disabled = false; x.classList.remove('hidden'); x.textContent = e.message; });
    };
  }

  /* ---------- Recebimento ---------- */
  // período escolhido por datas (De / Até), com atalhos; no máximo 62 dias
  function periodoUI(de, ate) {
    return '<div class="grid2"><div><label class="f" style="margin-top:0">De</label><input type="date" id="pde2" value="' + de + '"></div><div><label class="f" style="margin-top:0">Até</label><input type="date" id="pate2" value="' + ate + '"></div></div>' +
      '<div class="row" style="margin-top:6px;flex-wrap:wrap;gap:6px"><button class="btn sm ghost" data-pr="0">Só o dia</button><button class="btn sm ghost" data-pr="6">7 dias</button><button class="btn sm ghost" data-pr="14">15 dias</button><button class="btn sm ghost" data-pr="30">31 dias</button></div>';
  }
  function periodoBind(get, set, redraw) {
    var fix = function (de, ate) { if (de > ate) { var t = de; de = ate; ate = t; } if (diffDias(de, ate) > 61) de = addDays(ate, -61); set(de, ate); redraw(); };
    document.getElementById('pde2').onchange = function () { fix(this.value || get()[0], get()[1]); };
    document.getElementById('pate2').onchange = function () { fix(get()[0], this.value || get()[1]); };
    [].forEach.call(document.querySelectorAll('[data-pr]'), function (b) { b.onclick = function () { var ate = get()[1]; fix(addDays(ate, -(+b.dataset.pr)), ate); }; });
  }
  function diffDias(a, b) { return Math.round((new Date(b + 'T12:00:00') - new Date(a + 'T12:00:00')) / 86400000); }
  function diasEntre(a, b) { var o = []; for (var d = a; d <= b; d = addDays(d, 1)) o.push(d); return o; }
  function entregas() {
    var el = document.getElementById('adm');
    A.dIni = A.dIni || addDays(A.date, -6);
    el.innerHTML = '<div class="card">' + periodoUI(A.dIni, A.date) +
      '<label class="chk"><input type="checkbox" id="todos"' + (A.todos ? ' checked' : '') + '> Mostrar também quem não entrega RDA</label><div class="row" style="margin-top:8px;flex-wrap:wrap"><button class="btn sm ghost" id="quem">👷 Quem faz RDA</button><button class="btn sm" id="qimg">🖼 Imagem do quadro (para cobrar)</button><button class="btn sm ghost" id="blote">⛔ Dar baixa em lote</button></div></div><div id="ent"><p class="empty">Carregando…</p></div>';
    periodoBind(function () { return [A.dIni, A.date]; }, function (de, ate) { A.dIni = de; A.date = ate; }, entregas);
    document.getElementById('todos').onchange = function () { A.todos = this.checked; entregas(); };
    document.getElementById('quem').onclick = quemFaz;
    document.getElementById('qimg').onclick = function () { done('Aguarde o quadro carregar'); };
    document.getElementById('blote').onclick = function () { done('Aguarde o quadro carregar'); };
    var de = A.dIni;
    loadControle(de, A.date).then(function (j) {
      var days = diasEntre(A.dIni, A.date);
      var encs = j.encarregados.filter(function (e) { return A.todos || e.cobra || e.papel; });
      var hoje = encs.map(function (e) { return { e: e, c: controle(j, e, A.date) }; });
      var prevDia = hoje.filter(function (x) { return x.c.cobra; }).length, entDia = hoje.filter(function (x) { return x.c.rda || x.c.via || x.c.pap; }).length;
      var prevP = 0, entP = 0, porEnc = {};
      encs.forEach(function (e) { var s = porEnc[e.nome] = { p: 0, e: 0, at: 0 }; days.forEach(function (d) { var c = controle(j, e, d); if (c.cobra) { s.p++; prevP++; } if (c.rda || c.via || c.pap) { s.e++; entP++; if (c.atraso) s.at++; } }); });
      var h = '<div class="kpis"><div><b>' + entDia + '/' + prevDia + '</b><small>entregues em ' + br(A.date).slice(0, 5) + '</small></div><div><b>' + entP + '/' + prevP + '</b><small>no período</small></div><div><b>' + Math.round(entP * 100 / Math.max(1, prevP)) + '%</b><small>aderência</small></div></div>';
      var pend = [];
      encs.forEach(function (e) { days.forEach(function (d) { var c = controle(j, e, d); if (c.status === 'Pendente') pend.push({ e: e, d: d, c: c }); }); });
      var line = function (x) {
        return '<div class="rdaline"><div class="tx"><b>' + esc(x.e.curto || x.e.nome) + ' · ' + br(x.d) + '</b><small>' + esc(x.c.numero) + ' · prazo ' + br(x.c.prevista).slice(0, 5) + ' 09:00' + (x.c.atraso ? ' · <b style="color:var(--bad)">' + x.c.atraso + ' dia(s) de atraso</b>' : '') + '</small></div>' + (x.e.papel ? '<button class="btn sm ok" data-pap="' + esc(x.e.nome) + '|' + x.d + '">✓ Recebi</button>' : '') + '<button class="btn sm ghost" data-sit="' + esc(x.e.nome) + '|' + x.d + '">Situação</button></div>';
      };
      var pDia = pend.filter(function (x) { return x.d === A.date; }), pAnt = pend.filter(function (x) { return x.d !== A.date; }).reverse();
      // RDAs que estão salvos no celular do encarregado e ainda não foram enviados
      var rasc = (j.rascunhos || []).filter(function (x) {
        var e = encs.filter(function (y) { return y.nome === x.enc; })[0]; if (!e) return false;
        if (x.sit.indexOf('ALTERADO') === 0) return true;
        var c = controle(j, e, x.date); return !(c.rda || c.via || c.pap); // já entregue (pelo app, no RDA de outro ou em papel): não é rascunho pendente
      }).sort(function (a, b) { return (b.date + a.enc).localeCompare(a.date + b.enc); });
      var rmap = {}; rasc.forEach(function (x) { rmap[x.enc + '|' + x.date] = x; });
      var sitTxt = { 'RASCUNHO': '✎ Rascunho – não apertou Enviar', 'AGUARDANDO INTERNET': '⏳ Apertou Enviar, aguardando internet', 'ALTERADO, NÃO REENVIADO': '✏️ Alterado depois de enviar, não reenviou' };
      h += '<div class="card"><div class="card-h"><h2>📝 Salvos no celular, ainda não enviados (' + rasc.length + ')</h2></div>' + (rasc.length ? rasc.map(function (x) {
        var e = encs.filter(function (y) { return y.nome === x.enc; })[0] || {};
        return '<div class="rdaline"><div class="tx"><b>' + esc(e.curto || x.enc) + ' · ' + br(x.date) + '</b><small>' + esc(sitTxt[x.sit] || x.sit) + ' · ' + x.ativ + ' atividade(s)' + (x.fotos ? ', ' + x.fotos + ' foto(s)' : '') + ' · mexeu em ' + esc(br(x.alterado.slice(0, 10)).slice(0, 5) + ' ' + x.alterado.slice(11, 16)) + ' · app aberto em ' + esc(br(x.visto.slice(0, 10)).slice(0, 5) + ' ' + x.visto.slice(11, 16)) + '</small></div></div>';
      }).join('') : '<p class="empty">Nenhum RDA parado nos celulares ✓</p>') + '<p class="small muted">Atualiza quando o encarregado abre o app com internet.</p></div>';
      h += '<div class="card"><div class="card-h"><h2>Pendentes de ' + br(A.date) + ' (' + pDia.length + ')</h2></div>' + (pDia.length ? pDia.map(line).join('') : '<p class="empty">Ninguém pendente neste dia ✓</p>') +
        (pAnt.length ? '<details style="margin-top:10px"><summary class="link">Pendentes dos dias anteriores do período (' + pAnt.length + ')</summary>' + pAnt.map(line).join('') + '</details>' : '') + '</div>';
      h += '<div class="card"><div class="card-h"><h2>Mapa de recebimento</h2></div><div class="tablewrap"><table class="ctl"><thead><tr><th>Encarregado</th><th>Entregue</th>' + days.map(function (d) { return '<th>' + DIAS[dow(d)] + '<br>' + br(d).slice(0, 5) + '</th>'; }).join('') + '</tr></thead><tbody>';
      encs.forEach(function (e) {
        var s = porEnc[e.nome];
        h += '<tr><td class="nm">' + esc(e.curto || e.nome) + '<br><small class="muted">' + esc(e.disciplina) + '</small></td><td><b>' + s.e + '/' + s.p + '</b></td>' + days.map(function (d) {
          var c = controle(j, e, d), key = esc(e.nome) + '|' + d;
          if (c.via) return '<td class="ok" data-id="' + esc(c.via.id) + '" title="' + esc(c.obs) + '" style="background:#e3f2fd;color:#0b4f9c">✓<br><small>' + esc((c.via.enc || '').split(' ')[0]) + '</small></td>';
          if (c.rda) return '<td class="ok" data-id="' + esc(c.rda.id) + '" title="' + esc(c.numero) + '"' + (c.atraso ? ' style="background:#fff1e6;color:#a34600"' : '') + '>✓' + (c.atraso ? '<br><small>+' + c.atraso + 'd</small>' : '') + '</td>';
          if (c.pap) return '<td class="ok" data-sit="' + key + '" title="Recebido">✓</td>';
          var rr = rmap[e.nome + '|' + d], rt = rr ? ' · salvo no celular, não enviado' : '';
          if (c.status === 'Não feito') return '<td data-sit="' + key + '" style="background:#efe7e6;color:#8d3a2a;font-weight:700" title="' + esc('Baixa: RDA não feito' + (c.obs ? ' – ' + c.obs : '')) + '">N/F</td>';
          if (c.status === 'Pendente') return '<td class="pend" data-sit="' + key + '" title="' + esc(c.sit + rt) + '">✗' + (rr ? '<br><small>📝</small>' : '') + '</td>';
          if (c.status === 'No prazo') return '<td data-sit="' + key + '" style="background:#fff8e1;color:#a36b00;font-weight:700" title="Prazo ' + esc(br(c.prazo.slice(0, 10)) + ' 09:00' + rt) + '">' + (rr ? '<small>📝</small>' : '') + '…</td>';
          return '<td class="na" data-sit="' + key + '" title="' + esc(c.sit + (c.obs ? ' – ' + c.obs : '')) + '"><small>' + esc(ABREV[c.sit] || c.sit.slice(0, 3)) + '</small></td>';
        }).join('') + '</tr>';
      });
      h += '</tbody></table></div><p class="small muted">✓ entregue (toque para o PDF; laranja = entregue com atraso; azul = consta no RDA de outro encarregado) · … ainda no prazo (até 09:00 do próximo dia de atividade) · ✗ atrasado · siglas = situação que não cobra RDA (DSR, FER, F.C = folga de campo, PAR, CHU, N/T = não tem RDA, PAP = entregue em papel, antes da cobrança pelo app…) · <b>N/F</b> = baixa, RDA não feito: conta como não entregue e não é mais cobrado. Toque num dia sem RDA para mudar a situação. · 📝 salvo no celular, não enviado</p></div>';
      document.getElementById('ent').innerHTML = h;
      document.getElementById('qimg').onclick = function () { quadroImagem(j, encs, days, pend); };
      document.getElementById('blote').onclick = function () { baixaLote(j, encs, days); };
      [].forEach.call(document.querySelectorAll('[data-pap]'), function (bt) { bt.onclick = function (ev) { ev.stopPropagation(); var k = bt.dataset.pap.split('|'); busy('Salvando…'); api('admin_setSituacao', { enc: k[0], date: k[1], situacao: 'ENTREGUE EM PAPEL', obs: 'RDA em papel recebido' }).then(function () { done('Recebido em papel ✓'); entregas(); }).catch(function (er) { done('Erro: ' + er.message); }); }; });
      [].forEach.call(document.querySelectorAll('td.ok'), function (td) { td.onclick = function () { pdfOne(td.dataset.id); }; });
      [].forEach.call(document.querySelectorAll('[data-sit]'), function (td) { td.onclick = function () { var k = td.dataset.sit.split('|'); situacao(j, k[0], k[1]); }; });
    }).catch(function (e) { document.getElementById('ent').innerHTML = '<div class="alert bad">' + esc(e.message) + '</div>'; });
  }
  // imagem do mapa de recebimento para mandar no grupo cobrando quem está pendente
  function quadroImagem(j, encs, days, pend, cb) {
    var S2 = 2, nmW = 250, enW = 90, dW = days.length === 1 ? 230 : 62, rH = 40, top = 118, W = nmW + enW + dW * days.length + 40;
    var pendTxt = {}; pend.forEach(function (x) { (pendTxt[x.e.curto || x.e.nome] = pendTxt[x.e.curto || x.e.nome] || []).push(br(x.d).slice(0, 5)); });
    var pk = Object.keys(pendTxt).sort(), pendLines = [];
    var cv = document.createElement('canvas'), g = cv.getContext('2d');
    g.font = '15px Arial';
    var cur = 'Pendentes: ';
    pk.forEach(function (k) { var t = k + ' (' + pendTxt[k].join(', ') + ')'; var nxt = cur + (cur === 'Pendentes: ' || cur === '' ? '' : ' · ') + t; if (g.measureText(nxt).width > W - 40 && cur && cur !== 'Pendentes: ') { pendLines.push(cur); cur = t; } else cur = nxt; });
    pendLines.push(pk.length ? cur : 'Ninguém pendente ✓');
    var H = top + 34 + encs.length * rH + 30 + pendLines.length * 22 + 70;
    cv.width = W * S2; cv.height = H * S2; g = cv.getContext('2d'); g.scale(S2, S2);
    g.fillStyle = '#fff'; g.fillRect(0, 0, W, H);
    g.fillStyle = '#0b2a5b'; g.fillRect(0, 0, W, 64);
    g.fillStyle = '#fff'; g.font = 'bold 21px Arial'; g.textBaseline = 'middle';
    g.fillText('Recebimento de RDA – ' + (days.length === 1 ? DIAS_EXT[dow(days[0])] + ', ' + br(days[0]) : br(days[0]).slice(0, 5) + ' a ' + br(days[days.length - 1])), 20, 25);
    g.font = '13px Arial'; g.fillText('PABH 059 25 · Projeto Almas – Britagem · gerado em ' + br(today()) + ' ' + new Date().toTimeString().slice(0, 5), 20, 48);
    var prev = 0, ent = 0; encs.forEach(function (e) { days.forEach(function (d) { var c = controle(j, e, d); if (c.cobra) prev++; if (c.rda || c.via || c.pap) ent++; }); });
    g.fillStyle = '#202124'; g.font = 'bold 15px Arial';
    g.fillText('Entregues: ' + ent + ' de ' + prev + '  ·  Aderência: ' + Math.round(ent * 100 / Math.max(1, prev)) + '%  ·  Pendentes: ' + pend.length, 20, 90);
    var x0 = 20, y = top;
    var cell = function (x, y2, w, txt, bg, fg, bold, al) {
      g.fillStyle = bg; g.fillRect(x, y2, w, rH); g.strokeStyle = '#dadce0'; g.lineWidth = 1; g.strokeRect(x + .5, y2 + .5, w, rH);
      g.fillStyle = fg; g.font = (bold ? 'bold ' : '') + '14px Arial'; g.textAlign = al || 'center'; g.fillText(txt, al === 'left' ? x + 10 : x + w / 2, y2 + rH / 2); g.textAlign = 'left';
    };
    cell(x0, y, nmW, 'Encarregado', '#eef1f6', '#0b2a5b', true, 'left'); cell(x0 + nmW, y, enW, 'Entregue', '#eef1f6', '#0b2a5b', true);
    days.forEach(function (d, i) { cell(x0 + nmW + enW + i * dW, y, dW, (days.length === 1 ? DIAS[dow(d)] + ' ' : '') + br(d).slice(0, 5), '#eef1f6', '#0b2a5b', true); });
    y += rH;
    encs.forEach(function (e) {
      var pe = 0, en = 0;
      days.forEach(function (d) { var c = controle(j, e, d); if (c.cobra) pe++; if (c.rda || c.via || c.pap) en++; });
      cell(x0, y, nmW, e.curto || e.nome, '#fff', '#202124', true, 'left');
      cell(x0 + nmW, y, enW, en + '/' + pe, '#fff', en < pe ? '#d93025' : '#1e8e3e', true);
      days.forEach(function (d, i) {
        var c = controle(j, e, d), x = x0 + nmW + enW + i * dW, one = days.length === 1;
        if (c.via) cell(x, y, dW, one ? '✓ no RDA de ' + (c.via.enc || '').split(' ')[0] : '✓', '#e3f2fd', '#0b4f9c', true);
        else if (c.rda) cell(x, y, dW, c.atraso ? '✓ +' + c.atraso + 'd' : (one ? '✓ Entregue' : '✓'), c.atraso ? '#fff1e6' : '#e6f4ea', c.atraso ? '#a34600' : '#1e8e3e', true);
        else if (c.pap) cell(x, y, dW, one ? '✓ Entregue' : '✓', '#e6f4ea', '#1e8e3e', true);
        else if (c.status === 'Pendente') cell(x, y, dW, one ? '✗ PENDENTE' : '✗', '#fde7e5', '#d93025', true);
        else if (c.status === 'No prazo') cell(x, y, dW, one ? '… no prazo' : '…', '#fff8e1', '#a36b00', true);
        else if (c.status === 'Não feito') cell(x, y, dW, one ? 'N/F não feito' : 'N/F', '#efe7e6', '#8d3a2a', true);
        else cell(x, y, dW, ABREV[c.sit] || c.sit.slice(0, 3), '#f8f9fa', '#80868b', false);
      });
      y += rH;
    });
    y += 26; g.font = 'bold 15px Arial'; g.fillStyle = pk.length ? '#d93025' : '#1e8e3e';
    pendLines.forEach(function (l) { g.fillText(l, 20, y); y += 22; g.font = '15px Arial'; });
    g.font = '12px Arial'; g.fillStyle = '#5f6368';
    g.fillText('✓ entregue · ✓ +Nd entregue com atraso · … no prazo', 20, y + 14);
    g.fillText('✗ pendente (prazo: 09:00 do próximo dia de atividade) · DSR / FER / S/E / F.C / S/A = não cobra · N/F = RDA não feito (baixa)', 20, y + 32);
    cv.toBlob(function (blob) {
      if (cb) return cb(blob);
      var nome = 'Recebimento RDA ' + (days.length === 1 ? br(days[0]).replace(/\//g, '-') : br(days[0]).slice(0, 5).replace('/', '-') + ' a ' + br(days[days.length - 1]).replace(/\//g, '-')) + '.png';
      var f = null; try { f = new File([blob], nome, { type: 'image/png' }); } catch (e) { }
      if (f && navigator.canShare && navigator.canShare({ files: [f] })) navigator.share({ files: [f], title: nome }).catch(function () { download(blob, nome); });
      else download(blob, nome);
      done('Imagem pronta ✓');
    }, 'image/png');
  }
  function baixaLote(j, encs, days) {
    var l = [];
    encs.forEach(function (e) { days.forEach(function (d) { var c = controle(j, e, d); if (c.status === 'Pendente') l.push({ e: e, d: d, at: c.atraso }); }); });
    if (!l.length) { done('Nenhum RDA atrasado no período'); return; }
    var b = sheetUI('<h3>⛔ Dar baixa – RDA não feito</h3><p class="small muted" style="margin-top:0">Marque os dias atrasados que não precisam mais ser entregues. Eles deixam de ser cobrados e contam como não entregues na aderência. Se o encarregado enviar depois, vira entregue com atraso.</p>' +
      '<label class="chk"><input type="checkbox" id="bltodos"> <b>Marcar todos (' + l.length + ')</b></label><div style="max-height:45vh;overflow:auto;margin:6px 0">' +
      l.map(function (x, i) { return '<label class="chk"><input type="checkbox" data-i="' + i + '"> ' + esc(x.e.curto || x.e.nome) + ' · ' + DIAS[dow(x.d)] + ' ' + br(x.d).slice(0, 5) + ' <small class="muted">(' + x.at + 'd de atraso)</small></label>'; }).join('') +
      '</div><label class="f">Observação</label><input id="blobs" value="Baixa pela administração – RDA não feito"><button class="btn block" id="blok" style="margin-top:12px;background:#8d3a2a">Dar baixa nos marcados</button>');
    var cks = b.querySelectorAll('[data-i]');
    b.querySelector('#bltodos').onchange = function () { var v = this.checked; [].forEach.call(cks, function (c) { c.checked = v; }); };
    b.querySelector('#blok').onclick = function () {
      var it = [].filter.call(cks, function (c) { return c.checked; }).map(function (c) { var x = l[+c.dataset.i]; return { enc: x.e.nome, date: x.d }; });
      if (!it.length) { done('Marque pelo menos um dia'); return; }
      busy('Dando baixa em ' + it.length + '…');
      api('admin_setSituacaoLote', { itens: it, situacao: BAIXA, obs: b.querySelector('#blobs').value }, 120000).then(function (r) { closeUI(); done('Baixa dada em ' + r.n + ' dia(s) ✓'); entregas(); }).catch(function (er) { done('Erro: ' + er.message); });
    };
  }
  function situacao(j, enc, d) {
    var e = j.encarregados.filter(function (x) { return x.nome === enc; })[0];
    var c = controle(j, e, d);
    var b = sheetUI('<h3>' + esc(e.curto || e.nome) + ' · ' + br(d) + '</h3>' + (e.papel && !c.rda ? '<button class="btn block ok" data-v="ENTREGUE EM PAPEL" style="margin-bottom:10px">✓ Recebi o RDA</button>' : '') +
      (c.status === 'Pendente' ? '<button class="btn block" data-v="' + BAIXA + '" style="margin-bottom:6px;background:#8d3a2a">⛔ Dar baixa – RDA não feito</button><p class="small muted" style="margin-top:0">Para de cobrar o encarregado. O dia conta como não entregue na aderência. Se ele enviar depois, vira entregue com atraso.</p>' : '') +
      (c.status === 'Não feito' ? '<button class="btn block ghost" data-v="TRABALHO NORMAL" style="margin-bottom:10px">↩ Desfazer a baixa (volta a cobrar)</button>' : '') + '<p class="small muted">Situação operacional (igual à aba MASTER do seu controle). Em verde: cobra RDA.</p><div class="stgrid">' +
      j.listaSituacoes.map(function (s) { return '<button data-v="' + esc(s[0]) + '" style="background:' + (s[1] ? '#1e8e3e' : '#5f6368') + '" class="' + (s[0] === c.sit ? 'cur' : '') + '">' + esc(s[0]) + '</button>'; }).join('') +
      '</div><label class="f">Observação</label><input id="sobs" value="' + esc(c.obs) + '">');
    [].forEach.call(b.querySelectorAll('[data-v]'), function (x) {
      x.onclick = function () {
        busy('Salvando…');
        api('admin_setSituacao', { enc: enc, date: d, situacao: x.dataset.v, obs: b.querySelector('#sobs').value }).then(function () { closeUI(); done('Situação salva ✓'); entregas(); }).catch(function (er) { done('Erro: ' + er.message); });
      };
    });
  }

  /* ---------- Exportar ---------- */
  function exportar() {
    var el = document.getElementById('adm');
    el.innerHTML = '<div class="card"><div class="grid2"><div><label class="f" style="margin-top:0">De</label><input type="date" id="de" value="' + A.de + '"></div><div><label class="f" style="margin-top:0">Até</label><input type="date" id="ate" value="' + A.ate + '"></div></div>' +
      '<div class="row" style="margin-top:12px"><button class="btn ok" id="xls">📊 Planilha (.xlsx)</button><button class="btn" id="pdfall">📄 Todos num PDF só</button></div><button class="btn block" id="pdfzip" style="margin-top:8px">🗂 Todos em PDFs separados (.zip)</button><button class="btn block" id="pdfarm" style="margin-top:8px;background:#00695c">🔩 Montagem de armação (PDF)</button><button class="btn block ghost" id="quadro" style="margin-top:8px">👥 Quadro de equipes – último status (.xlsx)</button><button class="btn block ghost" id="branco" style="margin-top:8px">🖨 Em branco para imprimir (RDA e escala de hora extra)</button></div><div class="card" id="lst"><p class="empty">Carregando…</p></div>';
    document.getElementById('de').onchange = function () { A.de = this.value; if (A.ate < A.de) A.ate = A.de; exportar(); };
    document.getElementById('ate').onchange = function () { A.ate = this.value; exportar(); };
    document.getElementById('xls').onclick = planilha;
    document.getElementById('pdfall').onclick = function () { pdfMany(A.list || []); };
    document.getElementById('pdfzip').onclick = function () { pdfSeparados(A.list || []); };
    document.getElementById('quadro').onclick = quadroEquipes;
    document.getElementById('branco').onclick = rdaBranco;
    document.getElementById('pdfarm').onclick = function () { pdfMany((A.list || []).filter(function (r) { return r.armacao; }), true); };
    api('admin_list', { de: A.de, ate: A.ate }).then(function (j) {
      A.list = j.rdas.sort(function (a, b) { return (a.date + a.disciplina + a.enc).localeCompare(b.date + b.disciplina + b.enc); });
      document.getElementById('lst').innerHTML = '<div class="card-h"><h2>' + A.list.length + ' RDA(s)</h2></div>' + (A.list.map(function (r) {
        return '<div class="rdaline"><div class="tx"><b>' + esc(r.numero) + '</b><small>' + br(r.date) + ' · ' + esc(r.enc) + ' · ' + r.presentes + '/' + r.equipe + ' presentes · ' + r.atividades + ' ativ. · ' + r.fotos + ' fotos' + (r.versao > 1 ? ' · reenviado (v' + r.versao + ')' : '') + (r.armacao ? ' · 🔩 ' + r.armacao + ' linha(s) de armação' : '') + '</small></div>' + (r.armacao ? '<button class="btn sm" style="background:#00695c" data-arm="' + esc(r.id) + '">🔩</button>' : '') + '<button class="btn sm ghost" title="Mudar data ou excluir" data-mv="' + esc(r.id) + '">✏️</button>' + '<button class="btn sm" data-id="' + esc(r.id) + '">PDF</button></div>';
      }).join('') || '<p class="empty">Nenhum RDA no período</p>');
      [].forEach.call(document.querySelectorAll('#lst [data-id]'), function (b) { b.onclick = function () { pdfOne(b.dataset.id); }; });
      [].forEach.call(document.querySelectorAll('#lst [data-arm]'), function (b) { b.onclick = function () { pdfOne(b.dataset.arm, true); }; });
      [].forEach.call(document.querySelectorAll('#lst [data-mv]'), function (b) { b.onclick = function () { mudaData(A.list.filter(function (r) { return r.id === b.dataset.mv; })[0]); }; });
    }).catch(function (e) { document.getElementById('lst').innerHTML = '<div class="alert bad">' + esc(e.message) + '</div>'; });
  }

  // corrige a data de um RDA enviado com a data errada
  function mudaData(r) {
    if (!r) return;
    var b = sheetUI('<h3>✏️ Corrigir RDA</h3><p><b>' + esc(r.numero) + '</b><br><small class="muted">' + esc(r.enc) + ' · enviado com a data <b>' + br(r.date) + '</b></small></p>' +
      '<h4 style="margin:14px 0 4px">📅 Mudar a data</h4><label class="f">Data correta</label><input type="date" id="mvd" max="' + today() + '">' +
      '<p class="small muted">Tudo vai para a data nova: equipe, atividades, fotos, armação e recebimento. O número do RDA é recalculado e o celular do encarregado se ajusta sozinho na próxima vez que abrir o app, liberando a data antiga para um RDA novo.</p>' +
      '<div class="alert" id="mvx" style="display:none"></div>' +
      '<button class="btn block" id="mvok">Mudar data</button>' +
      '<h4 style="margin:22px 0 4px">🗑 Excluir o RDA</h4><p class="small muted">Use para RDA enviado por engano ou repetido. Uma cópia fica guardada na aba RDA_EXCLUIDOS da planilha. No celular do encarregado o dia volta como <b>rascunho</b>, com o conteúdo, para corrigir e enviar de novo se precisar.</p>' +
      '<button class="btn block danger" id="dlok">Excluir este RDA</button>' +
      '<button class="btn block ghost" id="mvno" style="margin-top:14px">Cancelar</button>');
    b.querySelector('#mvno').onclick = closeUI;
    b.querySelector('#dlok').onclick = function () {
      var bt = this;
      if (bt.dataset.conf !== '1') { bt.dataset.conf = '1'; bt.textContent = 'Toque de novo para confirmar a exclusão'; return; }
      bt.disabled = true; bt.textContent = 'Excluindo…';
      api('admin_delRda', { id: r.id }).then(function (j) { closeUI(); done('RDA ' + j.numero + ' (' + br(j.data) + ') excluído'); exportar(); })
        .catch(function (e) { bt.disabled = false; bt.dataset.conf = ''; bt.textContent = 'Excluir este RDA'; var x = b.querySelector('#mvx'); x.style.display = ''; x.textContent = e.message; });
    };
    b.querySelector('#mvok').onclick = function () {
      var d = b.querySelector('#mvd').value, x = b.querySelector('#mvx');
      if (!d) { x.style.display = ''; x.textContent = 'Escolha a data correta.'; return; }
      if (d === r.date) { x.style.display = ''; x.textContent = 'O RDA já está nessa data.'; return; }
      var bt = this; bt.disabled = true; bt.textContent = 'Mudando…';
      api('admin_moveRda', { id: r.id, data: d }).then(function (j) {
        closeUI(); done('RDA movido para ' + br(j.para) + ' · novo nº ' + j.numero);
        if (A.de > d) A.de = d; exportar();
      }).catch(function (e) { bt.disabled = false; bt.textContent = 'Mudar data'; x.style.display = ''; x.textContent = e.message; });
    };
  }

  function fetchFull(id, semFotos) {
    return api('admin_get', { id: id }).then(function (j) {
      var r = j.rda, fotos = [], jobs = [];
      if (semFotos) return { rda: r, assinatura: j.assinatura, fotos: [] };
      (r.atividades || []).forEach(function (a, ai) {
        (a.fotos || []).forEach(function (f) {
          if (!f.fileId) return;
          jobs.push(function () {
            return api('admin_photo', { fileId: f.fileId }, 120000).then(function (ph) {
              var desc = a.desc || (a.tipo ? U().MURO_ATIVS[a.tipo - 1] : '');
              fotos.push({ data: ph.data, caption: 'Atividade ' + (ai + 1) + ' – ' + desc + (f.takenAt ? '  ·  ' + f.takenAt : '') + (f.fileName ? '\n' + f.fileName : '') });
            }).catch(function () { });
          });
        });
      });
      (r.juntas || []).forEach(function (x) {
        (x.fotos || []).forEach(function (f) {
          if (!f.fileId) return;
          jobs.push(function () {
            return api('admin_photo', { fileId: f.fileId }, 120000).then(function (ph) {
              fotos.push({ data: ph.data, caption: 'Junta ' + x.junta + ' – Área ' + x.area + ' ' + x.fl + ' – ' + x.linha + ' – ' + (x.sit || '') + (f.takenAt ? '  ·  ' + f.takenAt : '') });
            }).catch(function () { });
          });
        });
      });
      return jobs.reduce(function (c, fn) { return c.then(fn); }, Promise.resolve()).then(function () { return { rda: r, assinatura: j.assinatura, fotos: fotos }; });
    });
  }
  function prepPdf() { return loadScript('pdf-lib.min.js').then(function () { return Promise.all([loadScript('pdfa.js'), toDataURL('logo.jpg')]); }).then(function (x) { return x[1]; }); }
  function pdfOne(id, arm) {
    busy('Gerando PDF…');
    prepPdf().then(function (logo) {
      return fetchFull(id, arm).then(function (f) {
        return window.newPdfDoc().then(function (doc) {
          if (arm) { window.buildArmacaoPdf(f.rda, { logo: logo }, doc); return doc.save(f.rda.date + ' - ' + f.rda.numero + ' - MONTAGEM DE ARMACAO.pdf'); }
          window.buildRdaPdf(f.rda, { logo: logo, assinatura: f.assinatura, fotos: f.fotos }, doc);
          return doc.save(f.rda.date + ' - ' + f.rda.numero + '.pdf');
        });
      });
    }).then(function () { done('PDF pronto ✓'); }).catch(function (e) { done('Erro: ' + e.message); });
  }
  function pdfMany(list, arm) {
    if (!list.length) return done(arm ? 'Nenhuma montagem de armação no período' : 'Nenhum RDA no período');
    prepPdf().then(function (logo) {
      return window.newPdfDoc().then(function (doc) {
        var i = 0;
        return list.reduce(function (c, r) {
          return c.then(function () {
            busy('Gerando PDF ' + (++i) + ' de ' + list.length + '…');
            return fetchFull(r.id, arm).then(function (f) { if (arm) window.buildArmacaoPdf(f.rda, { logo: logo }, doc); else window.buildRdaPdf(f.rda, { logo: logo, assinatura: f.assinatura, fotos: f.fotos }, doc); });
          });
        }, Promise.resolve()).then(function () { busy('Finalizando arquivo…'); return doc.save((arm ? 'Montagem de armação ' : 'RDAs ') + A.de + (A.ate !== A.de ? ' a ' + A.ate : '') + '.pdf'); });
      });
    }).then(function () { done('PDF pronto ✓'); }).catch(function (e) { done('Erro: ' + e.message); });
  }
  // um PDF por RDA, todos juntos num .zip (baixa de uma vez só)
  function pdfSeparados(list, arm) {
    if (!list.length) return done(arm ? 'Nenhuma montagem de armação no período' : 'Nenhum RDA no período');
    var arqs = [], usados = {}, i = 0;
    prepPdf().then(function (logo) {
      return list.reduce(function (c, r) {
        return c.then(function () {
          busy('Gerando PDF ' + (++i) + ' de ' + list.length + '…');
          return fetchFull(r.id, arm).then(function (f) {
            return window.newPdfDoc().then(function (doc) {
              if (arm) window.buildArmacaoPdf(f.rda, { logo: logo }, doc); else window.buildRdaPdf(f.rda, { logo: logo, assinatura: f.assinatura, fotos: f.fotos }, doc);
              return doc.output().then(function (bytes) {
                var nome = (f.rda.date + ' - ' + (f.rda.numero || f.rda.enc) + (arm ? ' - MONTAGEM DE ARMACAO' : '')).replace(/[\\/:*?"<>|]/g, '-');
                var k = nome, n = 2; while (usados[k]) k = nome + ' (' + (n++) + ')'; usados[k] = 1;
                arqs.push({ nome: k + '.pdf', dados: new Uint8Array(bytes) });
              });
            });
          });
        });
      }, Promise.resolve());
    }).then(function () {
      busy('Montando o .zip…');
      download(zipStore(arqs), (arm ? 'Montagem de armação ' : 'RDAs ') + A.de + (A.ate !== A.de ? ' a ' + A.ate : '') + ' (separados).zip');
      done(arqs.length + ' PDFs no .zip ✓');
    }).catch(function (e) { done('Erro: ' + e.message); });
  }
  // .zip simples (sem compressão – PDF já é comprimido), nomes em UTF-8
  var CRC_T = null;
  function crc32(u) {
    if (!CRC_T) { CRC_T = new Uint32Array(256); for (var n = 0; n < 256; n++) { var c = n; for (var k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; CRC_T[n] = c >>> 0; } }
    var x = 0xFFFFFFFF; for (var i = 0; i < u.length; i++) x = CRC_T[(x ^ u[i]) & 255] ^ (x >>> 8); return (x ^ 0xFFFFFFFF) >>> 0;
  }
  function zipStore(arqs) {
    var partes = [], central = [], off = 0, enc = new TextEncoder(), d = new Date();
    var dt = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate(), tm = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1);
    arqs.forEach(function (a) {
      var nm = enc.encode(a.nome), crc = crc32(a.dados), sz = a.dados.length;
      var h = new DataView(new ArrayBuffer(30));
      h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint16(8, 0, true); h.setUint16(10, tm, true); h.setUint16(12, dt, true);
      h.setUint32(14, crc, true); h.setUint32(18, sz, true); h.setUint32(22, sz, true); h.setUint16(26, nm.length, true); h.setUint16(28, 0, true);
      partes.push(h.buffer, nm, a.dados);
      var c = new DataView(new ArrayBuffer(46));
      c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true); c.setUint16(10, 0, true); c.setUint16(12, tm, true); c.setUint16(14, dt, true);
      c.setUint32(16, crc, true); c.setUint32(20, sz, true); c.setUint32(24, sz, true); c.setUint16(28, nm.length, true); c.setUint32(42, off, true);
      central.push(c.buffer, nm);
      off += 30 + nm.length + sz;
    });
    var tamC = central.reduce(function (t, x) { return t + (x.byteLength || x.length); }, 0);
    var e = new DataView(new ArrayBuffer(22));
    e.setUint32(0, 0x06054b50, true); e.setUint16(8, arqs.length, true); e.setUint16(10, arqs.length, true); e.setUint32(12, tamC, true); e.setUint32(16, off, true);
    return new Blob(partes.concat(central, [e.buffer]), { type: 'application/zip' });
  }
  // RDA em branco (nome, disciplina, supervisor e equipe atual impressos) para quem preenche à mão
  function norm(t) { return String(t || '').toUpperCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim(); }
  function rdaBranco() {
    busy('Carregando encarregados e equipes…');
    api('admin_quadro', {}, 120000).then(function (j) {
      document.getElementById('toast').classList.add('hidden');
      var encs = j.encarregados || {}, eq = {};
      j.pessoas.forEach(function (p) { if (p.enc && p.enc !== j.livre && p.enc !== 'DESLIGADO') (eq[p.enc] = eq[p.enc] || []).push(p); });
      var nomes = Object.keys(encs).filter(function (n) { return encs[n].ativo !== false; }).sort(function (a, c) { return (encs[c].papel ? 1 : 0) - (encs[a].papel ? 1 : 0) || a.localeCompare(c); });
      var b = sheetUI('<h3>🖨 Em branco para imprimir</h3><p class="small muted">Para o encarregado que ainda preenche no papel. Sai com <b>nome, supervisor e a equipe atual</b> já impressos (o encarregado em primeiro) e o resto em branco, numa folha só.</p>' +
        '<label class="f">O que imprimir</label><select id="rbt"><option value="rda">RDA em branco</option><option value="he">Escala / permissão de hora extra em branco</option><option value="ambos">Os dois</option><option value="juntas">Só o formulário de solda de juntas</option></select><p class="small muted" style="margin-top:4px">Quem tem 🔥 Solda de juntas e faz RDA no papel (ex.: Nilton) recebe o RDA com a tabela de juntas no lugar das atividades. Quem faz pelo app recebe a folha de solda separada.</p>' +
        '<label class="f">Buscar encarregado</label><input id="rbq" placeholder="Digite parte do nome">' +
        '<div id="rbl" style="max-height:46vh;overflow:auto;margin-top:6px"></div>' +
        '<label class="f">Folhas por encarregado</label><input type="number" id="rbn" min="1" max="31" value="1"><p class="small muted" style="margin-top:4px">Ex.: 6 para levar a semana toda impressa.</p>' +
        '<button class="btn block" id="rbok" style="margin-top:10px">Gerar PDF</button><button class="btn block ghost" id="rbno" style="margin-top:8px">Cancelar</button>');
      var sel = {}; nomes.forEach(function (n) { if (encs[n].papel) sel[n] = true; });
      var lista = function () {
        var q = norm(b.querySelector('#rbq').value);
        b.querySelector('#rbl').innerHTML = nomes.filter(function (n) { return !q || norm(n).indexOf(q) >= 0; }).map(function (n) {
          return '<label class="person" style="cursor:pointer;padding:6px 0"><input type="checkbox" data-rb="' + esc(n) + '"' + (sel[n] ? ' checked' : '') + ' style="width:24px;height:24px;min-height:0;flex:0 0 24px"><div class="pinfo"><b style="font-size:15px">' + esc(n) + (encs[n].papel ? ' <span class="tag" style="background:#fff4e5;color:#a34600">📝 papel</span>' : '') + '</b><small>' + esc(encs[n].disciplina || '') + ' · ' + (eq[n] || []).length + ' pessoa(s)</small></div></label>';
        }).join('') || '<p class="empty">Nenhum encarregado</p>';
        [].forEach.call(b.querySelectorAll('[data-rb]'), function (c) { c.onchange = function () { sel[c.dataset.rb] = c.checked; }; });
      };
      b.querySelector('#rbq').oninput = lista; lista();
      b.querySelector('#rbno').onclick = closeUI;
      b.querySelector('#rbok').onclick = function () {
        var tipo = b.querySelector('#rbt').value, es = nomes.filter(function (n) { return sel[n]; }), cop = Math.max(1, Math.min(31, parseInt(b.querySelector('#rbn').value, 10) || 1));
        if (!es.length) return done('Marque pelo menos um encarregado');
        closeUI(); busy('Gerando PDF…');
        var agora = new Date(), hoje = ('0' + agora.getDate()).slice(-2) + '/' + ('0' + (agora.getMonth() + 1)).slice(-2) + '/' + agora.getFullYear();
        prepPdf().then(function (logo) {
          return window.newPdfDoc().then(function (doc) {
            es.forEach(function (n) {
              var e = encs[n], tk = norm(n).split(/\s+/);
              // o encarregado vem sempre em primeiro (nome igual ou com todos os nomes do cadastro); depois quem tem função de encarregado; depois A-Z
              var rank = function (p) { var pn = norm(p.nome); if (pn === norm(n) || tk.every(function (w) { return (' ' + pn + ' ').indexOf(' ' + w + ' ') >= 0; })) return 0; return /ENCARREG/.test(norm(p.funcao)) ? 1 : 2; };
              var team = (eq[n] || []).slice().sort(function (a, c) { return rank(a) - rank(c) || String(a.nome).localeCompare(c.nome); })
                .map(function (p) { return { chapa: p.chapa, nome: p.nome, funcao: p.funcao }; });
              var r = { branco: true, impressoEm: hoje, date: '', enc: n, disciplina: e.disciplina || '', supervisor: e.supervisor || '', modelo: e.modelo || 'PADRAO', team: team, clima: {}, juntasRda: !!(e.solda && e.papel) }; // solda no papel: juntas no lugar das atividades
              var hp = { branco: true, impressoEm: hoje, enc: n, supervisor: e.supervisor || '', equipe: team, pessoas: [] };
              for (var k = 0; k < cop; k++) {
                if (tipo === 'rda' || tipo === 'ambos') window.buildRdaPdf(JSON.parse(JSON.stringify(r)), { logo: logo }, doc);
                if ((tipo === 'rda' || tipo === 'ambos') && e.solda && !e.papel || tipo === 'juntas') window.buildJuntasBrancoPdf({ enc: n, supervisor: e.supervisor || '', impressoEm: hoje, linhas: [], soldadores: team.filter(function (p) { return /SOLDAD/.test(norm(p.funcao)); }).map(function (p) { return p.nome; }) }, { logo: logo }, doc);
                if (tipo === 'he' || tipo === 'ambos') window.buildPermissaoPdf(hp, { logo: logo }, doc);
              }
            });
            return doc.save((tipo === 'juntas' ? 'Solda de juntas em branco - ' : tipo === 'he' ? 'Escala HE em branco - ' : tipo === 'ambos' ? 'RDA e escala HE em branco - ' : 'RDA em branco - ') + (es.length === 1 ? es[0] : es.length + ' encarregados') + '.pdf');
          });
        }).then(function () { done('PDF pronto ✓'); }).catch(function (e) { done('Erro: ' + e.message); });
      };
    }).catch(function (e) { done('Erro: ' + e.message); });
  }
  // todo o efetivo, por encarregado, com o último status informado no RDA
  function quadroEquipes() {
    busy('Montando quadro de equipes…');
    Promise.all([loadScript('jszip.min.js').then(function () { return loadScript('xlsxw.js'); }), api('admin_quadro', {}, 120000)]).then(function (x) {
      var j = x[1], ps = j.pessoas.slice(), SEM = 'SEM RDA';
      var st = function (p) { return p.status || SEM; };
      ps.sort(function (a, b) { return (a.enc === j.livre) - (b.enc === j.livre) || String(a.enc).localeCompare(b.enc) || String(a.nome).localeCompare(b.nome); });
      var cab = ['ENCARREGADO', 'DISCIPLINA', 'CHAPA', 'NOME', 'FUNÇÃO', 'TIPO MO', 'ÚLTIMO STATUS', 'DATA DO ÚLTIMO RDA', 'Nº DO ÚLTIMO RDA', 'OBSERVAÇÃO'];
      var linha = function (p) { return [p.enc, p.disciplina, p.chapa, p.nome, p.funcao, p.mo, st(p), p.data ? br(p.data) : '', p.num, p.encRda && p.encRda !== p.enc ? 'Último RDA na equipe de ' + p.encRda : '']; };
      var grupos = {}, ordem = [];
      ps.forEach(function (p) { if (!grupos[p.enc]) { grupos[p.enc] = []; ordem.push(p.enc); } grupos[p.enc].push(p); });
      var conta = {}; ps.forEach(function (p) { conta[st(p)] = (conta[st(p)] || 0) + 1; });
      var sts = Object.keys(conta).sort(function (a, b) { return (a === SEM) - (b === SEM) || conta[b] - conta[a]; });
      var res = [['ENCARREGADO', 'DISCIPLINA', 'TOTAL', 'MOD', 'MOI'].concat(sts)];
      var tot = ['TOTAL', '', 0, 0, 0].concat(sts.map(function () { return 0; }));
      ordem.forEach(function (e) {
        var g = grupos[e], r = [e, (j.encarregados[e] || {}).disciplina || (g[0] || {}).disciplina || '', g.length,
          g.filter(function (p) { return /MOD/i.test(p.mo); }).length, g.filter(function (p) { return /MOI/i.test(p.mo); }).length];
        sts.forEach(function (s) { r.push(g.filter(function (p) { return st(p) === s; }).length || ''); });
        r.forEach(function (v, i) { if (i >= 2) tot[i] += Number(v) || 0; });
        res.push(r);
      });
      res.push(tot);
      var sheets = [{ name: 'Geral', rows: [cab].concat(ps.map(linha)) }, { name: 'Resumo por status', rows: res }];
      var usados = {};
      ordem.forEach(function (e) {
        var nm = String(e).replace(/[\[\]:*?\/\\]/g, ' ').trim().substr(0, 28) || 'Sem nome', k = nm, i = 2;
        while (usados[k.toUpperCase()]) k = nm.substr(0, 26) + ' ' + i++;
        usados[k.toUpperCase()] = 1;
        var g = grupos[e], rows = [cab.slice(1)].concat(g.map(function (p) { return linha(p).slice(1); }));
        rows.push([]); rows.push(['RESUMO', '', '', 'TOTAL', g.length]);
        var c = {}; g.forEach(function (p) { c[st(p)] = (c[st(p)] || 0) + 1; });
        Object.keys(c).sort(function (a, b) { return c[b] - c[a]; }).forEach(function (s) { rows.push(['', '', '', s, c[s]]); });
        sheets.push({ name: k, rows: rows });
      });
      return window.makeXlsx(sheets).then(function (blob) { download(blob, 'Quadro de equipes - ultimo status ' + today() + '.xlsx'); done('Quadro de equipes pronto ✓ (' + ps.length + ' pessoas)'); });
    }).catch(function (e) { done('Erro: ' + e.message); });
  }

  function planilha() {
    busy('Montando planilha…');
    Promise.all([loadScript('jszip.min.js').then(function () { return loadScript('xlsxw.js'); }), api('admin_day', { de: A.de, ate: A.ate }, 120000), loadControle(A.de, A.ate)]).then(function (x) {
      var t = x[1].tabelas, j = x[2], sheets = [];
      // controle de recebimento no mesmo formato da aba BANCO DE DADOS
      var ctl = [['Nº RDA', 'DISCIPLINA', 'ENCAREGADO', 'DATA', 'DIA DA SEMANA', 'DATA PREVISTA', 'DATA DE ENTREGA', 'STATUS', 'ATRASO', 'SITUAÇÃO OPERACIONAL', 'GRÁFICO RDA', 'OBSERVAÇÃO']];
      for (var d = A.de; d <= A.ate; d = addDays(d, 1)) {
        j.encarregados.forEach(function (e) {
          var c = controle(j, e, d);
          if (!e.cobra && !e.papel && !c.rda) return;
          ctl.push([c.via ? c.via.numero : c.numero, e.disciplina, e.curto || e.nome, br(d), DIAS_EXT[dow(d)], br(c.prevista) + ' 09:00', c.entrega ? br(c.entrega) : '', c.status, c.atraso, c.sit, c.cobra ? 'SIM' : 'NÃO', c.obs || '']);
        });
      }
      sheets.push({ name: 'Controle de recebimento', rows: ctl });
      var nomes = { RDA: 'RDAs', RDA_EFETIVO: 'Efetivo', RDA_ATIVIDADES: 'Atividades', RDA_EQUIPAMENTOS: 'Equipamentos', RDA_PARALISACOES: 'Paralisações', RDA_ARMACAO: 'Armação', RDA_FOTOS: 'Fotos', HORA_EXTRA: 'Horas extras', HORA_EXTRA_PESSOAS: 'Horas extras - pessoas' };
      Object.keys(nomes).forEach(function (k) { var tb = t[k]; if (tb) sheets.push({ name: nomes[k], rows: [tb.header].concat(tb.rows) }); });
      return window.makeXlsx(sheets).then(function (blob) { download(blob, 'RDA - Registros ' + A.de + (A.ate !== A.de ? ' a ' + A.ate : '') + '.xlsx'); done('Planilha pronta ✓'); });
    }).catch(function (e) { done('Erro: ' + e.message); });
  }

  /* ---------- Importar programação semanal e posição de frota ---------- */
  function importar() {
    var el = document.getElementById('adm');
    el.innerHTML = '<div class="card"><div class="card-h"><h2>Efetivo diário nominal (RH)</h2></div><p class="small muted" style="margin-top:0">Escolha o arquivo do dia (Efetivo Diario Nominal - ALMAS…xlsx, aba PAREX). Quem é novo entra em <b>Sem equipe</b> para o encarregado puxar. Férias, atestado, afastado INSS e folga de campo do dia já vêm marcados no RDA daquele dia. Demitidos, transferidos e funções diferentes ficam para você decidir em <b>🗂 Cadastro base › Efetivo</b>.</p>' +
      '<label class="btn block">👷 Escolher efetivo nominal…<input type="file" id="fefe" accept=".xlsx" class="hidden"></label><div id="refe"></div></div>' +
      '<div class="card"><div class="card-h"><h2>Programação semanal</h2></div><p class="small muted" style="margin-top:0">Escolha o arquivo da programação da semana (.xlsx, mesmo modelo de sempre). Os encarregados passam a ver a programação no celular.</p>' +
      '<label class="btn block">📋 Escolher programação…<input type="file" id="fprog" accept=".xlsx" class="hidden"></label><div id="rprog"></div></div>' +
      '<div class="card"><div class="card-h"><h2>Posição de frota (equipamentos)</h2></div><p class="small muted" style="margin-top:0">Escolha a planilha de posição de frota. A lista da aba CADASTRO vira a sugestão de equipamentos no RDA (o que você cadastrou ou editou em Cadastro base › Equipamentos é mantido). Ficam de fora os que estão como DESM (desmobilizado) na aba POSIÇÃO DE FROTA - ANALÍTICA na última data marcada até hoje.</p>' +
      '<label class="btn block ghost">🚜 Escolher posição de frota…<input type="file" id="ffrota" accept=".xlsx" class="hidden"></label><div id="rfrota"></div></div>' +
      '<div class="card"><div class="card-h"><h2>Projetos (lista do Greendocs)</h2></div><p class="small muted" style="margin-top:0">Quando sair revisão nova, exporte do Greendocs e escolha aqui a planilha (colunas Nome, Título Complementar e Revisão). Pode escolher as duas listas juntas (Projetos e PIM/CODEME). A lista do app é substituída por estas.</p>' +
      '<label class="btn block ghost">📐 Escolher lista(s) do Greendocs…<input type="file" id="fgd" accept=".xlsx" multiple class="hidden"></label><div id="rgd"></div></div>' +
      '<div class="card"><div class="card-h"><h2>TAGs</h2></div><p class="small muted" style="margin-top:0">Escolha uma ou mais planilhas com as colunas <b>TAG</b>, DESCRIÇÃO, TIPO, DOCUMENTO, DISCIPLINA e ÁREA (só a TAG é obrigatória; a ordem das colunas não importa). Só entram as TAGs <b>novas</b>; as que já existem no app não são alteradas.</p>' +
      '<label class="btn block ghost">🏷 Escolher planilha(s) de TAGs…<input type="file" id="ftag" accept=".xlsx" multiple class="hidden"></label><div id="rtag"></div></div>';
    document.getElementById('fefe').onchange = function () { var f = this.files[0]; if (f) importEfetivo(f); this.value = ''; };
    efePend();
    document.getElementById('fprog').onchange = function () { var f = this.files[0]; if (f) importProg(f); this.value = ''; };
    document.getElementById('ffrota').onchange = function () { var f = this.files[0]; if (f) importFrota(f); this.value = ''; };
    document.getElementById('fgd').onchange = function () { var f = [].slice.call(this.files); if (f.length) importGreendocs(f); this.value = ''; };
    document.getElementById('ftag').onchange = function () { var f = [].slice.call(this.files); if (f.length) importTags(f); this.value = ''; };
  }
  function importEfetivo(file) {
    var out = document.getElementById('refe'); out.innerHTML = '<p class="empty">Lendo arquivo…</p>';
    libsXlsx().then(function () { return window.readXlsx(file); }).then(function (book) {
      var res = null, nomes = Object.keys(book).sort(function (a, b) { return (H(a) === 'PAREX' ? 0 : 1) - (H(b) === 'PAREX' ? 0 : 1); });
      nomes.some(function (name) {
        var rows = book[name];
        for (var i = 0; i < Math.min(rows.length, 15); i++) {
          var hdr = (rows[i] || []).map(function (x) { return typeof x === 'number' ? x : H(x); });
          var cC = hdr.indexOf('CHAPA'), cN = hdr.indexOf('NOME');
          if (cC < 0 || cN < 0) continue;
          var f = function (pre) { for (var c = 0; c < hdr.length; c++) if (typeof hdr[c] === 'string' && hdr[c].indexOf(pre) === 0) return c; return -1; };
          var cF = f('FUNC'), cM = f('MAO DE OBRA'), cS = f('SETOR'), dcols = {};
          hdr.forEach(function (v, c) { if (typeof v === 'number' && v > 40000 && v < 60000) dcols[c] = window.xlsDate(v); });
          var cols = Object.keys(dcols).map(Number);
          if (!cols.length) continue;
          var pessoas = [], ult = '';
          for (var r = i + 1; r < rows.length; r++) {
            var row = rows[r] || [], ch = String(row[cC] == null ? '' : row[cC]).replace(/\.0$/, '').trim(), nm = String(row[cN] || '').replace(/\s+/g, ' ').trim();
            if (!/^\d+$/.test(ch) || !nm) continue;
            pessoas.push({ chapa: ch, nome: nm.toUpperCase(), funcao: String(row[cF] || '').replace(/\s+/g, ' ').trim(), mo: String(row[cM] || '').trim(), setor: String(row[cS] || '').trim(), row: row });
            cols.forEach(function (c) { if (row[c] != null && String(row[c]).trim() && dcols[c] > ult) ult = dcols[c]; });
          }
          if (!pessoas.length || !ult) continue;
          var de = addDays(ult, -13), dias = {};
          cols.forEach(function (c) { var d = dcols[c]; if (d < de || d > ult) return; var m = {}; pessoas.forEach(function (p) { var v = p.row[c]; if (v != null && String(v).trim()) m[p.chapa] = String(v).trim(); }); if (Object.keys(m).length) dias[d] = m; });
          pessoas.forEach(function (p) { delete p.row; });
          res = { data: ult, pessoas: pessoas, dias: dias, arquivo: file.name };
          return true;
        }
        return false;
      });
      if (!res) throw new Error('Não encontrei a tabela do efetivo (colunas CHAPA / NOME e as datas) neste arquivo.');
      out.innerHTML = '<p class="empty">Enviando ' + res.pessoas.length + ' pessoas (último dia preenchido: ' + br(res.data) + ')…</p>';
      return api('admin_efeImport', res, 180000).then(function (r) {
        var c = r.contagem || {}, ord = Object.keys(c).sort(function (a, b) { return c[b] - c[a]; });
        out.innerHTML = '<div class="alert ok">✓ Efetivo de <b>' + br(r.data) + '</b> importado: ' + r.pessoas + ' pessoas.<br>' +
          '<b>' + r.novos.length + '</b> nova(s) em Sem equipe · status de ' + r.dias + ' dia(s) guardados.<br>' +
          '<span class="small">No dia: ' + ord.map(function (k) { return esc(k.toLowerCase()) + ' ' + c[k]; }).join(' · ') + '</span></div>' +
          (r.novos.length ? '<details class="small"><summary>Ver os novos (' + r.novos.length + ')</summary>' + r.novos.map(function (n) { return esc(n.chapa) + ' – ' + esc(n.nome) + ' <span class="muted">(' + esc(n.funcao) + ')</span>'; }).join('<br>') + '</details>' : '');
        var nd = (r.desligados || []).length, nf = (r.divergentes || []).length;
        if (nd || nf) out.innerHTML += '<div class="alert" style="margin-top:8px">Para decidir: ' + (nd ? '<b>' + nd + '</b> demitido(s)/transferido(s) ainda em equipe' : '') + (nd && nf ? ' e ' : '') + (nf ? '<b>' + nf + '</b> função(ões) diferente(s)' : '') + '.' + (podeAba('cadastro') ? ' <button class="btn sm" id="irefe" style="margin-top:6px">Abrir Cadastro base › Efetivo</button>' : ' Peça a quem tem acesso ao Cadastro base.') + '</div>';
        var ir = document.getElementById('irefe'); if (ir) ir.onclick = function () { A.cad = 'efe'; A.tab = 'cadastro'; render(); };
      });
    }).catch(function (e) { out.innerHTML = '<div class="alert bad">' + esc(e.message) + '</div>'; });
  }
  function divergUI(lista) {
    var el = document.getElementById('ffun'); if (!el) return;
    if (!lista || !lista.length) { el.innerHTML = ''; return; }
    var moTxt = function (a, b) { return a !== b && b ? ' <span class="muted">(MO: ' + esc(a || '–') + ' → ' + esc(b) + ')</span>' : ''; };
    el.innerHTML = '<div class="alert" style="margin-top:10px"><b>' + lista.length + ' função(ões) diferente(s) entre a planilha e o app.</b> Para cada pessoa escolha: <b>Manter a do app</b>, <b>Usar a da planilha</b> ou <b>Editar</b> e escrever a função do jeito que você quer.</div>' +
      lista.map(function (x, i) {
        return '<div style="border-bottom:1px solid #e5e8ee;padding:8px 0"><div class="small"><b>' + esc(x.nome) + '</b> · ' + esc(x.chapa) + ' <span class="muted">· equipe: ' + esc(x.enc) + '</span></div>' +
          '<div class="small" style="margin:4px 0">No app: <b>' + esc(x.app || '–') + '</b><br>Na planilha: <b style="color:#0b2a5b">' + esc(x.planilha || '–') + '</b>' + moTxt(x.moApp, x.moPla) + '</div>' +
          '<div class="row" style="gap:6px;flex-wrap:wrap"><button class="btn sm ghost" data-fm="' + i + '">Manter a do app</button><button class="btn sm" data-fp="' + i + '">Usar a da planilha</button><button class="btn sm ghost" data-fe="' + i + '">✏️ Editar</button></div>' +
          '<div class="row hidden" id="fed' + i + '" style="gap:6px;margin-top:6px"><input id="fei' + i + '" value="' + esc(x.planilha || x.app) + '" style="flex:1"><button class="btn sm" data-fs="' + i + '">Salvar</button></div></div>';
      }).join('') + (lista.length > 1 ? '<button class="btn sm" id="fpall" style="margin-top:8px">Usar a da planilha em todas</button>' : '');
    var go = function (itens) { busy('Salvando…'); api('admin_efeFuncao', { itens: itens }).then(function (r) { done('Feito ✓'); divergUI(r.divergentes); cadEfeRecarrega(); }).catch(function (e) { done('Erro: ' + e.message); }); };
    el.querySelectorAll('[data-fm]').forEach(function (b) { b.onclick = function () { go([{ chapa: lista[+b.dataset.fm].chapa, acao: 'manter' }]); }; });
    el.querySelectorAll('[data-fp]').forEach(function (b) { b.onclick = function () { go([{ chapa: lista[+b.dataset.fp].chapa, acao: 'planilha' }]); }; });
    el.querySelectorAll('[data-fe]').forEach(function (b) { b.onclick = function () { var r = document.getElementById('fed' + b.dataset.fe); r.classList.remove('hidden'); document.getElementById('fei' + b.dataset.fe).focus(); }; });
    el.querySelectorAll('[data-fs]').forEach(function (b) { b.onclick = function () { var v = document.getElementById('fei' + b.dataset.fs).value.trim(); if (!v) return done('Escreva a função'); go([{ chapa: lista[+b.dataset.fs].chapa, acao: 'editar', funcao: v }]); }; });
    var all = document.getElementById('fpall'); if (all) all.onclick = function () { if (confirm('Usar a função da planilha nas ' + lista.length + ' pessoas?')) go(lista.map(function (x) { return { chapa: x.chapa, acao: 'planilha' }; })); };
  }
  function efePend() {
    api('admin_efeInfo').then(function (r) {
      var out = document.getElementById('refe'); if (!out || out.innerHTML) return;
      if (r.ultima) out.innerHTML = '<p class="small muted">Último efetivo importado: <b>' + br(r.ultima) + '</b> (em ' + esc(String(r.importadoEm).slice(0, 16).split(' ').map(function (x, i) { return i ? x : br(x); }).join(' ')) + ').' +
        (r.desligados || r.divergentes ? ' Pendente em Cadastro base › Efetivo: ' + (r.desligados ? r.desligados + ' desligado(s)' : '') + (r.desligados && r.divergentes ? ' e ' : '') + (r.divergentes ? r.divergentes + ' função(ões)' : '') + '.' : '') + '</p>';
    }).catch(function () { });
  }
  function desligadosUI(lista) {
    var el = document.getElementById('pefe'); if (!el) return;
    if (!lista || !lista.length) { el.innerHTML = ''; return; }
    el.innerHTML = '<div class="alert" style="margin-top:10px"><b>' + lista.length + ' pessoa(s) desligada(s) na planilha que ainda estão no app.</b> Decida uma por uma: <b>Tirar da equipe</b> (sai do RDA e da hora extra; o histórico fica guardado) ou <b>Manter</b>.</div>' +
      lista.map(function (x, i) {
        return '<div class="row" style="justify-content:space-between;border-bottom:1px solid #e5e8ee;padding:6px 0;gap:8px"><div class="small"><b>' + esc(x.nome) + '</b><br>' + esc(x.chapa) + ' · ' + esc(x.funcao) + '<br><span style="color:#c62828"><b>' + esc(x.status) + '</b> em ' + br(x.data) + '</span> · equipe: ' + esc(x.enc) + '</div>' +
          '<div class="row" style="gap:6px;flex-shrink:0"><button class="btn sm" data-dl="' + i + '">Tirar da equipe</button><button class="btn sm ghost" data-dm="' + i + '">Manter</button></div></div>';
      }).join('') + (lista.length > 1 ? '<button class="btn sm" id="dlall" style="margin-top:8px">Tirar todos da equipe</button>' : '');
    var go = function (itens) { busy('Salvando…'); api('admin_efeDeslig', { itens: itens }).then(function (r) { done('Feito ✓'); desligadosUI(r.desligados); cadEfeRecarrega(); }).catch(function (e) { done('Erro: ' + e.message); }); };
    el.querySelectorAll('[data-dl]').forEach(function (b) { b.onclick = function () { var x = lista[+b.dataset.dl]; go([{ chapa: x.chapa, status: x.status, acao: 'tirar' }]); }; });
    el.querySelectorAll('[data-dm]').forEach(function (b) { b.onclick = function () { var x = lista[+b.dataset.dm]; go([{ chapa: x.chapa, status: x.status, acao: 'manter' }]); }; });
    var all = document.getElementById('dlall'); if (all) all.onclick = function () { if (confirm('Tirar as ' + lista.length + ' pessoas da equipe?')) go(lista.map(function (x) { return { chapa: x.chapa, status: x.status, acao: 'tirar' }; })); };
  }
  function importTags(files) {
    var out = document.getElementById('rtag'); out.innerHTML = '<p class="empty">Lendo arquivo(s)…</p>';
    var itens = [], semTag = [];
    var acha = function (hdr, nomes) { for (var i = 0; i < hdr.length; i++) for (var j = 0; j < nomes.length; j++) if (hdr[i] === nomes[j] || hdr[i].indexOf(nomes[j] + ' ') === 0 || hdr[i].indexOf(nomes[j] + '(') === 0) return i; return -1; };
    libsXlsx().then(function () {
      return files.reduce(function (c, file) {
        return c.then(function () {
          return window.readXlsx(file).then(function (book) {
            var achou = false;
            Object.keys(book).forEach(function (name) {
              var rows = book[name];
              for (var i = 0; i < Math.min(rows.length, 20); i++) {
                var hdr = (rows[i] || []).map(H), cT = acha(hdr, ['TAG', 'MARCA']);
                if (cT < 0) continue;
                var cD = acha(hdr, ['DESCRICAO', 'DESCRIÇÃO', 'PECA']), cTi = acha(hdr, ['TIPO']), cDo = acha(hdr, ['DOCUMENTO', 'DOCUMENTO ORIGEM', 'DOC', 'DIAGRAMA DE MONTAGEM', 'PROJETO']), cDi = acha(hdr, ['DISCIPLINA', 'DISC']), cA = acha(hdr, ['AREA']);
                var v = function (row, c) { return c < 0 || row[c] == null ? '' : String(row[c]).replace(/\s+/g, ' ').trim(); };
                for (var r = i + 1; r < rows.length; r++) {
                  var row = rows[r] || [], tag = v(row, cT);
                  if (!tag) continue;
                  itens.push([tag, v(row, cD), v(row, cTi), v(row, cDo), v(row, cDi), v(row, cA)]);
                }
                achou = true; break;
              }
            });
            if (!achou) semTag.push(file.name);
          });
        });
      }, Promise.resolve());
    }).then(function () {
      if (!itens.length) throw new Error(semTag.length ? 'Não achei a coluna TAG em: ' + semTag.join(', ') : 'Nenhuma TAG encontrada.');
      out.innerHTML = '<p class="empty">Enviando ' + itens.length + ' linhas…</p>';
      return api('admin_addTags', { itens: itens }, 120000).then(function (r) {
        out.innerHTML = '<div class="alert ok">✓ <b>' + r.novas + ' TAG(s) nova(s)</b> incluída(s). ' + (r.existentes ? r.existentes + ' já existiam e não foram alteradas. ' : '') + (r.repetidas ? r.repetidas + ' repetida(s) na planilha. ' : '') + 'Total no app: ' + r.total + '. Os celulares recebem na próxima sincronização.</div>' +
          (semTag.length ? '<div class="alert">Arquivo(s) sem coluna TAG (ignorados): ' + esc(semTag.join(', ')) + '</div>' : '');
      });
    }).catch(function (e) { out.innerHTML = '<div class="alert bad">' + esc(e.message) + '</div>'; });
  }
  function importGreendocs(files) {
    var out = document.getElementById('rgd'); out.innerHTML = '<p class="empty">Lendo arquivo(s)…</p>';
    var mapa = {};
    libsXlsx().then(function () {
      return files.reduce(function (c, file) {
        return c.then(function () {
          return window.readXlsx(file).then(function (book) {
            var achou = false;
            Object.keys(book).forEach(function (name) {
              var rows = book[name];
              for (var i = 0; i < Math.min(rows.length, 15); i++) {
                var hdr = (rows[i] || []).map(H), cN = hdr.indexOf('NOME'), cT = hdr.indexOf('TITULO COMPLEMENTAR'), cR = hdr.indexOf('REVISAO');
                if (cN < 0 || cR < 0) continue;
                for (var r = i + 1; r < rows.length; r++) {
                  var row = rows[r] || [], cod = String(row[cN] || '').trim().toUpperCase();
                  if (!/^ALM-D-[A-Z]{2}-\d{4}-[A-Z]{3}-[A-Z]-\d{4}$/.test(cod)) continue;
                  mapa[cod] = [cod, String(row[cT] || '').replace(/\s+/g, ' ').trim(), row[cR] == null ? '' : String(row[cR]).trim()];
                }
                achou = true; break;
              }
            });
            if (!achou) throw new Error('O arquivo ' + file.name + ' não tem as colunas Nome / Revisão do Greendocs.');
          });
        });
      }, Promise.resolve());
    }).then(function () {
      var itens = Object.keys(mapa).sort().map(function (k) { return mapa[k]; });
      if (!itens.length) throw new Error('Nenhum documento encontrado.');
      out.innerHTML = '<p class="empty">Enviando ' + itens.length + ' documentos…</p>';
      return api('admin_setProjetos', { itens: itens }, 120000).then(function (r) { out.innerHTML = '<div class="alert ok">✓ ' + r.total + ' projetos atualizados. Os celulares recebem a lista nova na próxima sincronização.</div>'; });
    }).catch(function (e) { out.innerHTML = '<div class="alert bad">' + esc(e.message) + '</div>'; });
  }
  function libsXlsx() { return loadScript('jszip.min.js').then(function () { return loadScript('xlsxr.js'); }); }
  function H(s) { return U().norm(s).replace(/\s+/g, ' ').trim(); }
  function importProg(file) {
    var out = document.getElementById('rprog'); out.innerHTML = '<p class="empty">Lendo arquivo…</p>';
    libsXlsx().then(function () { return window.readXlsx(file); }).then(function (book) {
      var res = null;
      Object.keys(book).some(function (name) {
        var rows = book[name];
        for (var i = 0; i < Math.min(rows.length, 30); i++) {
          var hdr = (rows[i] || []).map(H);
          var cA = hdr.indexOf('ATIVIDADE'), cE = hdr.indexOf('ENCARREGADO'), cD = hdr.indexOf('DISTRIB.');
          if (cA < 0 || cE < 0 || cD < 0) continue;
          var col = function (n) { return hdr.indexOf(n); };
          var cP = col('PROGRAMACAO SEMANAL'), dates = {}, k;
          for (var r = i + 1; r < i + 6 && r < rows.length; r++) {
            (rows[r] || []).forEach(function (v, c) { if (c >= cP && typeof v === 'number' && v > 40000 && v < 60000) dates[c] = window.xlsDate(v); });
            if (Object.keys(dates).length) break;
          }
          var dcols = Object.keys(dates).map(Number);
          if (!dcols.length) continue;
          var itens = [];
          for (k = i + 1; k < rows.length; k++) {
            var row = rows[k] || [];
            if (H(row[cD]) !== 'PROGRAMADO' || !row[cA]) continue;
            var dia = {}; dcols.forEach(function (c) { if (typeof row[c] === 'number' && row[c]) dia[dates[c]] = row[c]; });
            itens.push({ area: row[col('AREA')] || '', disc: String(row[col('DISCIPLINA')] || '').trim(), ativ: String(row[cA]).trim(), un: row[col('UND')] || '', qtd: row[col('QTD PROGRAMADA')] != null ? row[col('QTD PROGRAMADA')] : '', sup: row[col('SUPERVISOR')] || '', enc: String(row[cE] || '').trim(), dia: dia });
          }
          var first = dates[dcols[0]], d = new Date(first + 'T12:00:00'), w = d.getDay();
          res = { semana: addDays(first, w === 0 ? -6 : 1 - w), itens: itens };
          return true;
        }
        return false;
      });
      if (!res || !res.itens.length) throw new Error('Não encontrei a tabela da programação (colunas ATIVIDADE / ENCARREGADO / DISTRIB.).');
      out.innerHTML = '<p class="empty">Enviando ' + res.itens.length + ' atividades da semana de ' + br(res.semana) + '…</p>';
      return api('admin_setProg', res, 120000).then(function (r) {
        out.innerHTML = '<div class="alert ok">✓ Semana de <b>' + br(r.semana) + '</b> importada: ' + r.itens + ' atividade(s) distribuídas aos encarregados.</div>' +
          (r.semEncarregado.length ? '<div class="alert">Não achei no cadastro estes encarregados da programação (as atividades deles não aparecem no app): <b>' + r.semEncarregado.map(esc).join(', ') + '</b>. Corrija o nome na programação ou cadastre na aba ENCARREGADOS.</div>' : '');
      });
    }).catch(function (e) { out.innerHTML = '<div class="alert bad">' + esc(e.message) + '</div>'; });
  }
  function importFrota(file) {
    var out = document.getElementById('rfrota'); out.innerHTML = '<p class="empty">Lendo arquivo…</p>';
    libsXlsx().then(function () { return window.readXlsx(file); }).then(function (book) {
      var itens = null, desm = {}, K = function (v) { return U().norm(v).replace(/[^A-Z0-9]/g, ''); }, hj = today();
      // aba POSIÇÃO DE FROTA - ANALITICA: última situação marcada até hoje; DESM = desmobilizado
      Object.keys(book).forEach(function (name) {
        if (H(name).indexOf('ANALITICA') < 0) return;
        var rows = book[name], dcols = [];
        for (var i = 0; i < Math.min(rows.length, 5) && !dcols.length; i++) (rows[i] || []).forEach(function (v, c) { if (typeof v === 'number' && v > 40000 && v < 60000 && window.xlsDate(v) <= hj) dcols.push(c); });
        rows.forEach(function (row) {
          var lab = String((row || [])[0] || ''); if (lab.indexOf(' - ') < 0) return;
          var ult = '';
          dcols.forEach(function (c) { var v = String(row[c] == null ? '' : row[c]).trim(); if (v && v !== '-') ult = v; });
          if (H(ult) === 'DESM') desm[K(lab.split(' - ')[0])] = true;
        });
      });
      var nDesm = 0;
      Object.keys(book).some(function (name) {
        var rows = book[name];
        for (var i = 0; i < Math.min(rows.length, 15); i++) {
          var hdr = (rows[i] || []).map(H), cT = hdr.indexOf('TIPO EQUIPAMENTO');
          if (cT < 0) continue;
          var f = function (pre) { for (var c = 0; c < hdr.length; c++) if (hdr[c] && hdr[c].indexOf(pre) === 0) return c; return -1; };
          var cM = f('MARCA'), cF = f('FORNECEDOR'), cP = f('PLACA'), cG = f('TAG'), cX = f('DATA DESMOB');
          itens = [];
          for (var r = i + 1; r < rows.length; r++) {
            var row = rows[r] || []; if (!row[cT]) continue;
            if (cX >= 0 && typeof row[cX] === 'number' && window.xlsDate(row[cX]) < today()) continue;
            if (desm[K(row[cP])]) { nDesm++; continue; }
            var mm = String(row[cM] || '').trim();
            itens.push({ d: String(row[cT]).trim() + (mm ? ' - ' + mm : ''), t: String(row[cG] || '').trim(), p: String(row[cP] || '').trim(), f: String(row[cF] || '').trim() });
          }
          return true;
        }
        return false;
      });
      if (!itens || !itens.length) throw new Error('Não encontrei a aba de cadastro (coluna TIPO EQUIPAMENTO).');
      return api('admin_setEquip', { itens: itens }).then(function (r) { out.innerHTML = '<div class="alert ok">✓ ' + r.itens + ' equipamentos atualizados' + (nDesm ? ' (' + nDesm + ' desmobilizado(s) na aba ANALÍTICA ficaram de fora)' : '') + (r.manuais ? '. ' + r.manuais + ' cadastrado(s)/editado(s) no Cadastro base foram mantidos' : '') + '. Os celulares recebem a lista na próxima sincronização.</div>'; });
    }).catch(function (e) { out.innerHTML = '<div class="alert bad">' + esc(e.message) + '</div>'; });
  }

  /* ---------- Calendário de feriados ---------- */
  var MESES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
  function feriados(lista) {
    var el = document.getElementById('adm');
    if (!lista) { el.innerHTML = '<p class="empty">Carregando…</p>'; return api('admin_feriados').then(function (j) { A.fer = j.feriados; feriados(j.feriados); }).catch(function (e) { el.innerHTML = '<div class="alert bad">' + esc(e.message) + '</div>'; }); }
    A.mes = A.mes || today().slice(0, 7);
    var y = +A.mes.slice(0, 4), m = +A.mes.slice(5, 7), first = A.mes + '-01', start = dow(first);
    var nd = new Date(y, m, 0).getDate(), map = {}; lista.forEach(function (f) { map[f.d] = f.n; });
    var h = '<div class="card"><div class="row" style="align-items:center"><button class="btn ghost sm" id="mprev" style="flex:0 0 auto">‹</button><h2 style="text-align:center">' + MESES[m - 1] + ' ' + y + '</h2><button class="btn ghost sm" id="mnext" style="flex:0 0 auto">›</button></div>' +
      '<p class="small muted">Toque no dia para marcar ou desmarcar feriado. No feriado o horário padrão vira 06:30–15:30 e o controle de recebimento não cobra RDA.</p>' +
      '<div style="display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:4px;text-align:center">' + DIAS.map(function (d) { return '<div class="small muted"><b>' + d + '</b></div>'; }).join('');
    for (var i = 0; i < start; i++) h += '<div></div>';
    for (var dd = 1; dd <= nd; dd++) {
      var ds = A.mes + '-' + p2(dd), f = map[ds] != null, dom = dow(ds) === 0;
      h += '<button data-fd="' + ds + '" style="min-height:52px;border-radius:10px;border:1.5px solid ' + (f ? '#d93025' : 'var(--line)') + ';background:' + (f ? '#fde7e5' : (dom ? '#f3f5f9' : '#fff')) + ';font-weight:700;color:' + (f ? '#d93025' : 'inherit') + '">' + dd + (f ? '<br><small style="font-size:10px;font-weight:600">' + esc((map[ds] || 'Feriado').slice(0, 10)) + '</small>' : '') + (ds === today() ? '<br><small style="font-size:10px">hoje</small>' : '') + '</button>';
    }
    h += '</div></div><div class="card"><div class="card-h"><h2>Feriados marcados</h2></div>' + (lista.slice().sort(function (a, b) { return a.d < b.d ? -1 : 1; }).map(function (f) { return '<div class="rdaline"><div class="tx"><b>' + br(f.d) + ' · ' + DIAS[dow(f.d)] + '</b><small>' + esc(f.n || 'Feriado') + '</small></div></div>'; }).join('') || '<p class="empty">Nenhum feriado marcado ainda</p>') + '</div>';
    el.innerHTML = h;
    var mv = function (k) { var d = new Date(y, m - 1 + k, 1); A.mes = d.getFullYear() + '-' + p2(d.getMonth() + 1); feriados(A.fer); };
    document.getElementById('mprev').onclick = function () { mv(-1); };
    document.getElementById('mnext').onclick = function () { mv(1); };
    [].forEach.call(el.querySelectorAll('[data-fd]'), function (b) {
      b.onclick = function () {
        var ds = b.dataset.fd, is = map[ds] != null;
        var sb = sheetUI('<h3>' + br(ds) + ' · ' + DIAS_EXT[dow(ds)] + '</h3><label class="f">Nome do feriado</label><input id="fn" value="' + esc(map[ds] || '') + '" placeholder="Ex.: Aniversário de Almas">' +
          '<div class="row" style="margin-top:14px">' + (is ? '<button class="btn danger" id="frm">Não é feriado</button>' : '') + '<button class="btn" id="fok">' + (is ? 'Salvar' : 'Marcar feriado') + '</button></div>');
        var save = function (rm) {
          busy('Salvando…');
          api('admin_setFeriado', { date: ds, nome: sb.querySelector('#fn').value.trim(), remove: rm }).then(function (j) { A.fer = j.feriados; closeUI(); done('Calendário atualizado ✓'); feriados(j.feriados); }).catch(function (e) { done('Erro: ' + e.message); });
        };
        sb.querySelector('#fok').onclick = function () { save(false); };
        if (is) sb.querySelector('#frm').onclick = function () { save(true); };
        setTimeout(function () { sb.querySelector('#fn').focus(); }, 100);
      };
    });
  }

  /* ---------- 🔌 Formulário de campo: lançamento de cabos ---------- */
  function cabosAdm() {
    var el = document.getElementById('adm');
    el.innerHTML = '<div class="card"><div class="card-h"><h2>🔌 Lançamento de cabos</h2></div><p class="small muted" style="margin-top:0">Formulário de campo fora do RDA: o colaborador liberado abre o app, toca em <b>FORMULÁRIOS DE CAMPO</b>, escolhe o nome e marca cada cabo da lista: lançado (data, metros reais), ligado no DE / no PARA, ou falta fornecimento. Ele mesmo baixa o PDF da lista completa.</p>' +
      '<label class="btn" style="display:inline-block">⬆️ Importar lista(s) de cabos (.xlsx)<input type="file" accept=".xlsx" multiple class="hidden" id="cimp"></label> <button class="btn orange" id="cnovoa">＋ Cadastrar cabo</button><p class="small muted" style="margin:6px 0 0">Pode escolher mais de uma lista ao mesmo tempo (ex.: LB-3000-FDS-E-0001 e 0002). Só as listas escolhidas são trocadas; as outras continuam no formulário.</p><div id="cresumo" style="margin-top:10px"><p class="empty">Carregando…</p></div></div>' +
      '<div class="card"><div class="card-h"><h2>👷 Quem preenche</h2></div><p class="small muted" style="margin-top:0">Só os nomes daqui aparecem no formulário.</p><div id="ccol"><p class="empty">Carregando…</p></div></div>' +
      '<div class="card"><div class="card-h"><h2>📄 Relatórios</h2></div><div class="row" style="flex-wrap:wrap"><button class="btn" id="cpdfa">📄 PDF completo</button><button class="btn" id="cpdfal">📄 PDF só lançados</button><button class="btn ghost" id="cxls">📊 Excel (lista + histórico)</button></div></div>' +
      '<div class="card"><div class="card-h"><h2>🕓 Últimos lançamentos</h2></div><div id="chist"><p class="empty">Carregando…</p></div></div>';
    document.getElementById('cnovoa').onclick = function () {
      window.caboNovoForm(function (v) { return api('admin_caboNovo', v, 60000).then(function () { done('Cabo ' + v.id + ' cadastrado ✓'); cabosAdm(); }); }, sheetUI, closeUI, function (t) { done(t); });
    };
    document.getElementById('cimp').onchange = function () { var f = [].slice.call(this.files); if (f.length) cabosImport(f); this.value = ''; };
    api('admin_cabos', {}, 120000).then(function (D) {
      A.cabD = D;
      var n = { fl: 0, lan: 0, lig: 0, ff: 0 }, m = 0;
      D.cabos.forEach(function (c) { n[window.caboSit(D.st[c.k]).k]++; var o = D.st[c.k]; if (o && o.lan && o.lan.m) m += Number(o.lan.m) || 0; });
      document.getElementById('cresumo').innerHTML = D.cabos.length ? '<p style="margin:0"><b>' + D.cabos.length + ' cabos</b> · 🟢 ' + n.lig + ' ligados · 🟡 ' + n.lan + ' lançados · ⚪ ' + n.fl + ' falta lançar · 🔴 ' + n.ff + ' falta fornecimento' + (m ? ' · ' + Math.round(m) + ' m lançados' : '') + '</p>' : '<p class="empty">Nenhuma lista importada ainda.</p>';
      var man = D.cabos.filter(function (c) { return c.k.indexOf('N|') === 0; });
      if (man.length) {
        document.getElementById('cresumo').insertAdjacentHTML('beforeend', '<details style="margin-top:8px"><summary class="link">Cabos cadastrados à mão (' + man.length + ')</summary>' + man.map(function (c) { return '<div class="rdaline"><div class="tx"><b>' + esc(c.id) + '</b><small>' + esc([c.total ? c.total + ' m' : '', c.secao ? c.secao + ' mm²' : '', c.de && c.para ? c.de + ' → ' + c.para : '', c.obs].filter(String).join(' · ')) + '</small></div><button class="btn sm danger" data-cdel="' + esc(c.k) + '">Apagar</button></div>'; }).join('') + '</details>');
        [].forEach.call(document.querySelectorAll('[data-cdel]'), function (bt) { bt.onclick = function () { if (!confirm('Apagar o cabo ' + bt.dataset.cdel.slice(2) + '? Os lançamentos dele ficam no histórico.')) return; busy('Apagando…'); api('admin_caboDel', { k: bt.dataset.cdel }).then(function () { done('Apagado'); cabosAdm(); }).catch(function (e) { done('Erro: ' + e.message); }); }; });
      }
      // colaboradores
      var cols = D.colabs.slice();
      var desenha = function () {
        document.getElementById('ccol').innerHTML = '<div class="row" style="flex-wrap:wrap;gap:6px;margin-bottom:8px">' + (cols.map(function (c, i) { return '<span class="tag" style="font-size:14px;padding:6px 10px">' + esc(c) + ' <a href="#" data-crm="' + i + '" style="color:#d93025;text-decoration:none;margin-left:4px">✕</a></span>'; }).join('') || '<span class="muted small">Ninguém liberado.</span>') + '</div>' +
          '<input id="cnome" list="cpes" placeholder="Nome do colaborador (ex.: Fábio Junior)"><datalist id="cpes">' + D.pessoas.map(function (p) { return '<option value="' + esc(p.nome) + '">' + esc(p.funcao + ' · ' + p.enc) + '</option>'; }).join('') + '</datalist>' +
          '<div class="row" style="margin-top:8px"><button class="btn sm" id="cadd">+ Adicionar</button><button class="btn sm ok" id="csalva">💾 Salvar</button></div>';
        [].forEach.call(document.querySelectorAll('[data-crm]'), function (a) { a.onclick = function (e) { e.preventDefault(); cols.splice(+a.dataset.crm, 1); desenha(); }; });
        document.getElementById('cadd').onclick = function () { var v = document.getElementById('cnome').value.trim(); if (!v) return; if (cols.indexOf(v) < 0) cols.push(v); desenha(); };
        document.getElementById('csalva').onclick = function () { busy('Salvando…'); api('admin_cabosColabs', { colabs: cols }).then(function () { done('Salvo ✓ – aparece no app na próxima atualização'); }).catch(function (e) { done('Erro: ' + e.message); }); };
      };
      desenha();
      // histórico
      var rg = D.regs.slice().reverse().slice(0, 60), AC = { LANCADO: 'Lançado', LIGADO_DE: 'Ligado DE', LIGADO_PARA: 'Ligado PARA', FALTA_FORN: 'Falta fornecimento' };
      var ac = function (a) { return a.indexOf('DESFAZ_') === 0 ? '↩ desfez ' + (AC[a.slice(7)] || a) : AC[a] || a; };
      document.getElementById('chist').innerHTML = rg.length ? '<div style="max-height:340px;overflow:auto"><table class="tbl" style="width:100%;font-size:13px"><tr><th>Data</th><th>Cabo</th><th>Ação</th><th>Quem</th><th>m</th><th>Obs.</th><th></th></tr>' + rg.map(function (g) {
        return '<tr><td>' + br(g.date) + '</td><td>' + esc(g.id) + '</td><td>' + esc(ac(g.acao)) + '</td><td>' + esc(g.por) + '</td><td>' + (g.m === '' ? '' : g.m) + '</td><td>' + esc(g.obs) + '</td><td>' + (g.foto ? '<button class="btn sm ghost" data-cfo="' + esc(g.foto) + '">📷</button>' : '') + '</td></tr>';
      }).join('') + '</table></div>' : '<p class="empty">Nenhum lançamento ainda.</p>';
      [].forEach.call(document.querySelectorAll('[data-cfo]'), function (bt) { bt.onclick = function () { busy('Abrindo foto…'); api('admin_photo', { fileId: bt.dataset.cfo }, 120000).then(function (ph) { document.getElementById('toast').classList.add('hidden'); sheetUI('<img src="' + ph.data + '" style="width:100%;border-radius:10px"><button class="btn block ghost" style="margin-top:10px" onclick="document.getElementById(\'sheet\').classList.add(\'hidden\')">Fechar</button>'); }).catch(function (e) { done('Erro: ' + e.message); }); }; });
      var pdfCab = function (so) {
        if (!D.cabos.length) return done('Importe a lista de cabos primeiro');
        busy('Montando o PDF…');
        prepPdf().then(function (logo) { return window.newPdfDoc().then(function (doc) { window.buildCabosPdf(D, { so: so, logo: logo, emitido: br(today()), por: 'Administração' }, doc); return doc.save(today() + ' - Lista de cabos - ' + (so === 'lan' ? 'so lancados' : 'situacao') + '.pdf'); }); })
          .then(function () { done('PDF pronto ✓'); }).catch(function (e) { done('Erro: ' + e.message); });
      };
      document.getElementById('cpdfa').onclick = function () { pdfCab(); };
      document.getElementById('cpdfal').onclick = function () { pdfCab('lan'); };
      document.getElementById('cxls').onclick = function () {
        if (!D.cabos.length) return done('Importe a lista de cabos primeiro');
        busy('Montando planilha…');
        loadScript('jszip.min.js').then(function () { return loadScript('xlsxw.js'); }).then(function () {
          var dd = function (x) { return x && x.d ? br(x.d) : ''; };
          var rows = [['Folha', 'Item', 'Identificação', 'Tensão', 'Nº cabos', 'Nº cond.', 'Seção (mm²)', 'Isolação', 'Total lista (m)', 'DE', 'PARA', 'Situação', 'Lançado em', 'Metros reais', 'Lançado por', 'Ligado DE em', 'Ligado PARA em', 'Falta fornecimento desde', 'Observação']];
          D.cabos.forEach(function (c) { var o = D.st[c.k] || {}; rows.push([c.fl, c.item, c.id, c.tensao, c.ncab, c.ncond, c.secao, c.isol, c.total, c.de.replace(/\n/g, ' '), c.para.replace(/\n/g, ' '), window.caboSit(o).t, dd(o.lan), o.lan && o.lan.m !== '' ? o.lan.m : '', o.lan ? o.lan.por : '', dd(o.de), dd(o.pa), dd(o.ff), [o.lan && o.lan.obs, o.ff && o.ff.obs].filter(Boolean).join(' · ')]); });
          var hist = [['Data', 'Cabo', 'Ação', 'Colaborador', 'Metros', 'Observação', 'Foto', 'Enviado em']];
          D.regs.forEach(function (g) { hist.push([br(g.date), g.id, ac(g.acao), g.por, g.m, g.obs, g.foto ? 'sim' : '', g.enviado]); });
          return window.makeXlsx([{ name: 'Lista de cabos', rows: rows }, { name: 'Histórico', rows: hist }]).then(function (blob) { download(blob, today() + ' - Lista de cabos - situacao.xlsx'); done('Planilha pronta ✓'); });
        }).catch(function (e) { done('Erro: ' + e.message); });
      };
    }).catch(function (e) { document.getElementById('cresumo').innerHTML = '<p class="empty">Erro: ' + esc(e.message) + '</p>'; });
  }
  // lê as abas "1. FORÇA" … "7. CONTROLE ACESSO" de uma ou mais listas de cabos (LB-3000-FDS-E-0001, -0002…)
  // cada lista tem a sua chave: a LB-3000-0001 continua sem prefixo (lançamentos antigos), a 0002 usa "B2|", outras "B<área>-<nº>|"
  function caboDocPref(doc) { return doc === '3000-0001' ? '' : doc === '3000-0002' ? 'B2|' : 'B' + doc + '|'; }
  function caboDocDaChave(k) { if (/^[DN]\|/.test(k)) return k.charAt(0); var m = String(k).match(/^B(\d{4}-\d{4})\|/); if (m) return m[1]; return /^B2\|/.test(k) ? '3000-0002' : '3000-0001'; }
  function caboDocRot(doc) { return doc === '3000-0001' ? '' : 'LB-' + (doc.indexOf('3000-') === 0 ? doc.slice(5) : doc) + ' · '; }
  function cabosImport(files) {
    busy('Lendo a(s) planilha(s)…');
    var cabos = [], porDoc = [], docs = {}, erros = [];
    libsXlsx().then(function () {
      return files.reduce(function (ch, file) {
        return ch.then(function () {
          return window.readXlsx(file).then(function (book) {
            var m = file.name.match(/LB-(\d{4})-FDS-[A-Z]-(\d{4})/i), doc = m ? m[1] + '-' + m[2] : '';
            if (!doc) Object.keys(book).some(function (nome) { return (book[nome] || []).slice(0, 12).some(function (r) { return (r || []).some(function (v) { var x = String(v || '').match(/LB-(\d{4})-FDS-[A-Z]-(\d{4})/i); if (x) { doc = x[1] + '-' + x[2]; return true; } }); }); });
            if (!doc) { erros.push(file.name + ' (não achei o número da lista, ex.: LB-3000-FDS-E-0001)'); return; }
            if (docs[doc]) { erros.push(file.name + ' (lista ' + doc + ' repetida)'); return; }
            var pref = caboDocPref(doc), rot = caboDocRot(doc), tot = 0, porFolha = [];
            Object.keys(book).forEach(function (nome) {
              if (!/^\d+\s*\./.test(nome.trim()) || /RESUMO/i.test(nome)) return;
              var rows = book[nome] || [], S2 = function (v) { return String(v == null ? '' : v).trim(); };
              var hi = -1; rows.some(function (r, i) { var t = r.map(function (v) { return norm(v); }); if (t.indexOf('ITEM') >= 0 && t.some(function (v) { return /^IDENTIF/.test(v); })) { hi = i; return true; } });
              if (hi < 0) return;
              var h1 = rows[hi].map(function (v) { return norm(v).replace(/\s+/g, ' '); }), h2 = (rows[hi + 1] || []).map(function (v) { return norm(v).replace(/\s+/g, ' '); });
              var f = function (h, re) { for (var i = 0; i < h.length; i++) if (re.test(h[i] || '')) return i; return -1; };
              var c = { item: f(h1, /^ITEM$/), id: f(h1, /^IDENTIF/), de: f(h1, /^DE$/), para: f(h1, /^PARA$/), obs: f(h1, /^OBSERV/), tensao: f(h2, /^TENSAO NOMINAL/), ncab: f(h2, /DE CABOS/), ncond: f(h2, /DE COND/), secao: f(h2, /^SECAO/), isol: f(h2, /^TIPO ISOL/), tisol: f(h2, /^TENSAO ISOL/), circ: f(h2, /^CIRC/), total: f(h2, /^TOTAL/) };
              var g = function (r, k) { return c[k] >= 0 ? S2(r[c[k]]) : ''; }, ult = '', n = 0;
              rows.slice(hi + 2).forEach(function (r) {
                var it = g(r, 'item'), id = g(r, 'id');
                if (!id) return;
                if (/^\d+\.\s*[A-Z]/i.test(norm(it))) return; // título da seção ("2. CONTROLE")
                if (it) ult = it; else it = ult; // cabo terra (PE) fica no mesmo item
                cabos.push({ k: pref + nome.trim().charAt(0) + '|' + it + '|' + id, fl: rot + nome.trim(), item: it, id: id, tensao: g(r, 'tensao'), ncab: g(r, 'ncab'), ncond: g(r, 'ncond'), secao: g(r, 'secao'), isol: g(r, 'isol'), tisol: g(r, 'tisol'), circ: g(r, 'circ'), total: g(r, 'total'), de: g(r, 'de'), para: g(r, 'para'), obs: g(r, 'obs').slice(0, 300) });
                n++;
              });
              tot += n; porFolha.push('   ' + nome.trim() + ': ' + n);
            });
            if (!tot) { erros.push(file.name + ' (nenhum cabo nas abas)'); return; }
            docs[doc] = 1; porDoc.push('LB-' + doc.replace('-', '-FDS-E-') + ': ' + tot + ' cabos\n' + porFolha.join('\n'));
          });
        });
      }, Promise.resolve());
    }).then(function () {
      if (!Object.keys(docs).length) throw new Error(erros.join('; ') || 'Não achei cabos nas abas (procurei a linha com ITEM / IDENTIFICAÇÃO)');
      var vis = {}; cabos = cabos.filter(function (x) { if (vis[x.k]) return false; vis[x.k] = 1; return true; });
      busy('Conferindo a lista atual…');
      return api('admin_cabos', {}, 120000).then(function (D) {
        // as listas que não foram escolhidas agora continuam como estão
        var outras = {}, manter = (D.cabos || []).filter(function (c) { var d = caboDocDaChave(c.k); if (docs[d]) return false; outras[d] = (outras[d] || 0) + 1; return true; })
          .map(function (c) { return { k: c.k, fl: c.fl, item: c.item, id: c.id, tensao: c.tensao, ncab: c.ncab, ncond: c.ncond, secao: c.secao, isol: c.isol, tisol: c.tisol, circ: c.circ, total: c.total, de: c.de, para: c.para, obs: c.obs }; });
        var ordem = function (k) { var d = caboDocDaChave(k); return d; };
        var todos = manter.concat(cabos).map(function (c, i) { return { c: c, d: ordem(c.k), i: i }; }).sort(function (a, b) { return a.d < b.d ? -1 : a.d > b.d ? 1 : a.i - b.i; }).map(function (x) { return x.c; });
        var msg = 'Importar ' + cabos.length + ' cabos?\n\n' + porDoc.join('\n\n') +
          (Object.keys(outras).length ? '\n\nContinuam como estão: ' + Object.keys(outras).map(function (d) { return 'LB-' + d.replace('-', '-FDS-E-') + ' (' + outras[d] + ' cabos)'; }).join(', ') : '') +
          (erros.length ? '\n\nNão entraram: ' + erros.join('; ') : '') +
          '\n\nA versão anterior destas listas é substituída. O que já foi lançado continua valendo (mesmo item e identificação).';
        if (!confirm(msg)) { done('Cancelado'); return; }
        busy('Enviando ' + todos.length + ' cabos…');
        return api('admin_cabosImport', { cabos: todos }, 180000).then(function (r) { done('Lista(s) de cabos importada(s) ✓ (' + r.n + ' cabos no formulário)'); cabosAdm(); });
      });
    }).catch(function (e) { done('Erro: ' + e.message); });
  }

  /* ---------- 🧾 RNP – Recursos não programados (FO-07-001): aprovar, PDF e planilha ---------- */
  function rnpN(x) { var n = Number(String(x == null ? '' : x).replace(',', '.')); return isNaN(n) ? 0 : n; }
  function rnpF(n) { return String(Math.round(n * 100) / 100).replace('.', ','); }
  function rnpHHl(h) { return rnpN(h.qtd) * (rnpN(h.horas) + rnpN(h.he)) * (rnpN(h.dias) || 1); }
  function rnpAdm() {
    var el = document.getElementById('adm');
    if (!A.rDe) { A.rAte = U().today ? U().today() : new Date().toISOString().slice(0, 10); var d0 = new Date(A.rAte + 'T12:00:00'); d0.setDate(d0.getDate() - 30); A.rDe = d0.toISOString().slice(0, 10); A.rSt = 'AGUARDANDO'; A.rOr = ''; }
    el.innerHTML = '<div class="card"><div class="card-h"><h2>🧾 RNP – Recursos não programados</h2></div><p class="small muted" style="margin-top:0">Encarregados e supervisores lançam o RNP no app (funciona sem internet, com fotos). Aqui você aprova ou devolve para correção, baixa o PDF no modelo FO-07-001 e a planilha. Os RNPs também ficam nas abas <b>RNP</b> e <b>RNP_ITENS</b> da planilha do sistema.</p>' +
      '<div class="grid2"><div><label class="f" style="margin-top:0">De</label><input type="date" id="rde" value="' + esc(A.rDe) + '"></div><div><label class="f" style="margin-top:0">Até</label><input type="date" id="rate" value="' + esc(A.rAte) + '"></div></div>' +
      '<div class="chips" style="margin-top:8px" id="rstc">' + [['AGUARDANDO', '🕓 Aguardando'], ['APROVADA', '✓ Aprovados'], ['REPROVADA', '✗ Devolvidos'], ['', 'Todos']].map(function (x) { return '<button data-rst="' + x[0] + '"' + (A.rSt === x[0] ? ' class="sel"' : '') + '>' + x[1] + '</button>'; }).join('') + '</div>' +
      '<select id="ror" style="margin-top:8px"><option value="">Todas as origens</option></select><div id="rres" style="margin-top:10px"><p class="empty">Carregando…</p></div></div><div id="rlist"></div>';
    document.getElementById('rde').onchange = function () { A.rDe = this.value; rnpAdm(); };
    document.getElementById('rate').onchange = function () { A.rAte = this.value; rnpAdm(); };
    [].forEach.call(document.querySelectorAll('[data-rst]'), function (b) { b.onclick = function () { A.rSt = b.dataset.rst; rnpAdm(); }; });
    api('admin_rnp', {}, 120000).then(function (D) {
      var all = D.itens || [], ors = {};
      all.forEach(function (x) { (x.origem || []).forEach(function (o) { ors[o] = 1; }); });
      var sel = document.getElementById('ror'); sel.innerHTML += Object.keys(ors).sort().map(function (o) { return '<option' + (A.rOr === o ? ' selected' : '') + '>' + esc(o) + '</option>'; }).join('');
      sel.onchange = function () { A.rOr = this.value; rnpAdm(); };
      var per = all.filter(function (x) { return x.date >= A.rDe && x.date <= A.rAte && (!A.rOr || (x.origem || []).indexOf(A.rOr) >= 0); });
      var vis = per.filter(function (x) { return !A.rSt || x.st === A.rSt; }).sort(function (a, b) { return (b.date + b.num).localeCompare(a.date + a.num); });
      var ag = all.filter(function (x) { return x.st === 'AGUARDANDO'; });
      var cnt = function (st) { return per.filter(function (x) { return x.st === st; }).length; };
      var hhT = 0; per.forEach(function (x) { hhT += x.hhTot || 0; });
      document.getElementById('rres').innerHTML = '<p style="margin:0">No período: <b>' + per.length + '</b> RNP(s) · ✓ ' + cnt('APROVADA') + ' aprovados · 🕓 ' + cnt('AGUARDANDO') + ' aguardando · ✗ ' + cnt('REPROVADA') + ' devolvidos · <b>' + rnpF(hhT) + ' HH</b></p>' +
        '<div class="row" style="margin-top:8px;flex-wrap:wrap;gap:6px">' + (ag.length ? '<button class="btn sm ok" id="rapall">✓ Aprovar todos aguardando (' + ag.length + ')</button>' : '') + '<button class="btn sm" id="rxls">⬇️ Planilha do período</button><button class="btn sm" id="rpdfs">📄 PDF da lista (' + vis.length + ')</button></div>';
      var L = document.getElementById('rlist');
      L.innerHTML = vis.length ? vis.map(function (x) {
        var s = x.st === 'APROVADA' ? ['✓ aprovado', '#1e8e3e'] : x.st === 'REPROVADA' ? ['✗ devolvido', '#d93025'] : ['🕓 aguardando', '#a16207'];
        var pes = 0; (x.hh || []).forEach(function (h) { pes += rnpN(h.qtd); });
        return '<div class="card"><div style="display:flex;justify-content:space-between;gap:8px"><b>' + esc(x.num) + ' · ' + br(x.date) + '</b><small style="color:' + s[1] + ';font-weight:700">' + s[0] + '</small></div>' +
          '<div class="small" style="color:#0b2a5b;font-weight:700;margin-top:2px">' + esc((x.origem || []).join(' · ')) + '</div>' +
          '<div style="margin:4px 0">' + esc(x.desc || '') + '</div>' +
          '<div class="small muted">' + esc([x.area, (x.tags || []).join(', '), (x.desenhos || []).join(', ')].filter(String).join(' · ')) + '</div>' +
          '<div class="small" style="margin-top:4px">Lançado por <b>' + esc(x.por) + '</b> (' + (x.papel === 'SUP' ? 'supervisor' : 'encarregado') + ') · Encarregado: ' + esc(x.enc) + ' · ' + pes + ' pessoa(s) · <b>' + rnpF(x.hhTot || 0) + ' HH</b>' + ((x.maq || []).length ? ' · ' + x.maq.length + ' equip.' : '') + ((x.mat || []).length ? ' · ' + x.mat.length + ' material(is)' : '') + '</div>' +
          (x.st !== 'AGUARDANDO' && x.decPor ? '<div class="small muted">' + (x.st === 'APROVADA' ? 'Aprovado' : 'Devolvido') + ' por ' + esc(x.decPor) + ' em ' + esc(x.decEm) + (x.motivo ? ' – ' + esc(x.motivo) : '') + '</div>' : '') +
          '<div class="row" style="margin-top:8px;flex-wrap:wrap;gap:6px">' + (x.st === 'AGUARDANDO' ? '<button class="btn sm ok" data-rap="' + esc(x.id) + '">Aprovar</button><button class="btn sm danger" data-rrp="' + esc(x.id) + '">Devolver</button>' : '') +
          '<button class="btn sm ghost" data-rdt="' + esc(x.id) + '">🔎 Detalhes</button><button class="btn sm ghost" data-rpdf="' + esc(x.id) + '">📄 PDF</button>' + ((x.fotos || []).length ? '<button class="btn sm ghost" data-rfo="' + esc(x.id) + '">📷 Fotos (' + x.fotos.length + ')</button>' : '') + '</div></div>';
      }).join('') : '<div class="card"><p class="empty" style="margin:0">Nenhum RNP com esses filtros.</p></div>';
      var byId = function (id) { return all.filter(function (x) { return x.id === id; })[0]; };
      var dec = function (ids, st, motivo) { busy('Salvando…'); api('admin_rnpDecide', { ids: ids, status: st, motivo: motivo || '' }).then(function () { done(st === 'APROVADA' ? 'Aprovado ✓' : 'Devolvido – quem lançou foi avisado'); rnpAdm(); }).catch(function (e) { done('Erro: ' + e.message); }); };
      var pa = document.getElementById('rapall'); if (pa) pa.onclick = function () { if (confirm('Aprovar os ' + ag.length + ' RNPs aguardando?')) dec(ag.map(function (x) { return x.id; }), 'APROVADA'); };
      [].forEach.call(L.querySelectorAll('[data-rap]'), function (b) { b.onclick = function () { dec([b.dataset.rap], 'APROVADA'); }; });
      [].forEach.call(L.querySelectorAll('[data-rrp]'), function (b) { b.onclick = function () { var m = prompt('Motivo da devolução (quem lançou vai receber):'); if (m === null) return; dec([b.dataset.rrp], 'REPROVADA', m); }; });
      [].forEach.call(L.querySelectorAll('[data-rdt]'), function (b) { b.onclick = function () { rnpDetalhe(byId(b.dataset.rdt)); }; });
      [].forEach.call(L.querySelectorAll('[data-rpdf]'), function (b) { b.onclick = function () { rnpPdf([byId(b.dataset.rpdf)]); }; });
      [].forEach.call(L.querySelectorAll('[data-rfo]'), function (b) { b.onclick = function () { rnpFotosVer(byId(b.dataset.rfo)); }; });
      document.getElementById('rpdfs').onclick = function () { if (!vis.length) return done('Nenhum RNP na lista'); rnpPdf(vis.slice().reverse()); };
      document.getElementById('rxls').onclick = function () { rnpXls(per); };
    }).catch(function (e) { document.getElementById('rres').innerHTML = '<p class="empty">Erro: ' + esc(e.message) + '</p>'; });
  }
  function rnpDetalhe(x) {
    if (!x) return;
    var tb = function (head, rows) { return '<table class="tbl" style="width:100%;font-size:12px;margin-bottom:8px"><tr>' + head.map(function (h) { return '<th>' + h + '</th>'; }).join('') + '</tr>' + (rows.length ? rows.map(function (r) { return '<tr>' + r.map(function (c) { return '<td>' + esc(c) + '</td>'; }).join('') + '</tr>'; }).join('') : '<tr><td colspan="' + head.length + '" class="muted">—</td></tr>') + '</table>'; };
    var b = sheetUI('<h3>' + esc(x.num) + ' · ' + br(x.date) + '</h3><p style="margin:0 0 4px"><b>' + esc((x.origem || []).join(' · ')) + '</b></p><p style="margin:0 0 8px">' + esc(x.desc) + '</p>' +
      '<p class="small" style="margin:0 0 8px">Encarregado: ' + esc(x.enc) + ' · Supervisor: ' + esc(x.sup) + '<br>Área: ' + esc(x.area || '—') + '<br>TAG: ' + esc((x.tags || []).join(', ') || '—') + '<br>Desenho: ' + esc((x.desenhos || []).join(', ') || '—') + '<br>Projeto: ' + esc(x.projeto || '—') + '<br>Previsão: ' + esc(x.dias || '—') + ' dia(s) · ' + br(x.ini) + ' a ' + br(x.fim) + '</p>' +
      '<b>1 - Recurso homem-hora</b>' + tb(['Função', 'Qtd', 'Início', 'Térm.', 'Horas', 'HE', 'Dias', 'HH', 'Obs'], (x.hh || []).map(function (h) { return [h.funcao, h.qtd, h.hi, h.hf, h.horas, h.he, h.dias, rnpF(rnpHHl(h)), h.obs]; })) +
      '<b>2 - Recurso máquina</b>' + tb(['Equipamento', 'Qtd', 'Início', 'Térm.', 'Horas', 'Dias', 'Obs'], (x.maq || []).map(function (m) { return [m.eq, m.qtd, m.hi, m.hf, m.horas, m.dias, m.obs]; })) +
      '<b>3 - Recursos materiais</b>' + tb(['Especificação', 'Und', 'Qtd', 'Obs'], (x.mat || []).map(function (m) { return [m.esp, m.und, m.qtd, m.obs]; })) +
      '<button class="btn block ghost" id="rdok">Fechar</button>');
    b.querySelector('#rdok').onclick = closeUI;
  }
  function rnpFotos(x) {
    return (x.fotos || []).reduce(function (c, fid) { return c.then(function (arr) { return api('admin_photo', { fileId: fid }, 120000).then(function (ph) { arr.push(ph.data); return arr; }).catch(function () { return arr; }); }); }, Promise.resolve([]));
  }
  function rnpFotosVer(x) {
    busy('Abrindo fotos…');
    rnpFotos(x).then(function (fs) { document.getElementById('toast').classList.add('hidden'); sheetUI('<h3>' + esc(x.num) + ' – fotos</h3>' + fs.map(function (d) { return '<img src="' + d + '" style="width:100%;border-radius:10px;margin-bottom:8px">'; }).join('') + '<button class="btn block ghost" id="rfok">Fechar</button>').querySelector('#rfok').onclick = closeUI; }).catch(function (e) { done('Erro: ' + e.message); });
  }
  function rnpXls(per) {
    if (!per.length) return done('Nenhum RNP no período');
    busy('Montando planilha…');
    loadScript('jszip.min.js').then(function () { return loadScript('xlsxw.js'); }).then(function () {
      var a = [['Nº RNP', 'Data', 'Status', 'Origem', 'Lançado por', 'Encarregado', 'Supervisor', 'Disciplina', 'Área', 'Equipamento / TAG', 'Nº desenho', 'Projeto', 'Descrição', 'Dias estimados', 'Início', 'Término', 'Pessoas', 'HH total', 'Horas máquina', 'Itens material', 'Fotos', 'Decidido por', 'Decidido em', 'Motivo']];
      var b = [['Nº RNP', 'Data', 'Status', 'Encarregado', 'Quadro', 'Item', 'Função / equipamento / material', 'Und', 'Qtd', 'Início', 'Término', 'Qte horas', 'Horas extras', 'Dias', 'HH / horas máq.', 'Observação']];
      per.slice().sort(function (x, y) { return (x.date + x.num).localeCompare(y.date + y.num); }).forEach(function (x) {
        var pes = 0; (x.hh || []).forEach(function (h) { pes += rnpN(h.qtd); });
        a.push([x.num, br(x.date), x.st, (x.origem || []).join(' / '), x.por, x.enc, x.sup, x.disc, x.area || '', (x.tags || []).join(', '), (x.desenhos || []).join(', '), x.projeto || '', x.desc || '', x.dias || '', br(x.ini), br(x.fim), pes, x.hhTot || 0, x.hmTot || 0, (x.mat || []).length, (x.fotos || []).length, x.decPor || '', x.decEm || '', x.motivo || '']);
        (x.hh || []).forEach(function (h, i) { b.push([x.num, br(x.date), x.st, x.enc, '1 - Homem-hora', i + 1, h.funcao, '', rnpN(h.qtd), h.hi || '', h.hf || '', rnpN(h.horas), rnpN(h.he), rnpN(h.dias) || 1, Math.round(rnpHHl(h) * 100) / 100, h.obs || '']); });
        (x.maq || []).forEach(function (m, i) { b.push([x.num, br(x.date), x.st, x.enc, '2 - Máquina', i + 1, m.eq, '', rnpN(m.qtd), m.hi || '', m.hf || '', rnpN(m.horas), '', rnpN(m.dias) || 1, Math.round(rnpN(m.qtd) * rnpN(m.horas) * (rnpN(m.dias) || 1) * 100) / 100, m.obs || '']); });
        (x.mat || []).forEach(function (m, i) { b.push([x.num, br(x.date), x.st, x.enc, '3 - Materiais', i + 1, m.esp, m.und || '', rnpN(m.qtd), '', '', '', '', '', '', m.obs || '']); });
      });
      return window.makeXlsx([{ name: 'RNP', rows: a }, { name: 'Itens', rows: b }]).then(function (blob) { download(blob, A.rDe + ' a ' + A.rAte + ' - RNP.xlsx'); done('Planilha pronta ✓ (' + per.length + ' RNPs)'); });
    }).catch(function (e) { done('Erro: ' + e.message); });
  }
  // PDF no modelo FO-07-001 (uma folha por RNP + folha de fotos)
  function rnpPdf(list) {
    busy('Gerando PDF…');
    prepPdf().then(function (logo) {
      return window.newPdfDoc().then(function (doc) {
        var i = 0;
        return list.reduce(function (c, x) {
          return c.then(function () { busy('Gerando PDF ' + (++i) + ' de ' + list.length + '…'); return rnpFotos(x).then(function (fs) { buildRnpPdf(doc, x, logo, fs); }); });
        }, Promise.resolve()).then(function () { return doc.save(list.length === 1 ? list[0].date + ' - ' + list[0].num + '.pdf' : 'RNPs ' + A.rDe + ' a ' + A.rAte + '.pdf'); });
      });
    }).then(function () { done('PDF pronto ✓'); }).catch(function (e) { done('Erro: ' + e.message); });
  }
  function buildRnpPdf(doc, x, logo, fotos) {
    if (doc.__used) doc.addPage(); doc.__used = true;
    var p0 = doc.getNumberOfPages();
    var M = 10, W = 190, y = M, NAVY = [11, 42, 91], GR = [217, 217, 217];
    var T = function (t, xx, yy, o) { o = o || {}; doc.setFont('helvetica', o.b ? 'bold' : 'normal'); doc.setFontSize(o.s || 7); doc.setTextColor.apply(doc, o.c || [0]); doc.text(Array.isArray(t) ? t : String(t == null ? '' : t), xx, yy, o.al ? { align: o.al } : undefined); };
    var R = function (xx, yy, w, h, fill) { doc.setDrawColor(0); doc.setLineWidth(0.25); if (fill) { doc.setFillColor.apply(doc, fill); doc.rect(xx, yy, w, h, 'FD'); } else doc.rect(xx, yy, w, h); };
    var fit = function (t, w, s) { doc.setFontSize(s || 7); var l = doc.splitTextToSize(String(t || ''), w); return l; };
    var cel = function (xx, yy, w, h, t, o) { o = o || {}; R(xx, yy, w, h, o.fill); var l = fit(t, w - 2, o.s || 7); if (o.one) l = l.slice(0, 1); var n = Math.min(l.length, Math.max(1, Math.floor((h - 0.6) / ((o.s || 7) * 0.41)))); T(l.slice(0, n), o.al === 'center' ? xx + w / 2 : xx + 1, yy + h / 2 + (o.s || 7) * 0.13 - (n - 1) * (o.s || 7) * 0.21, { s: o.s, b: o.b, al: o.al, c: o.c }); };
    var bar = function (t) { R(M, y, W, 4.2, GR); T(t, M + W / 2, y + 3, { b: 1, s: 7, al: 'center' }); y += 4.2; };
    // cabeçalho
    R(M, y, 38, 18); if (logo) { try { doc.addImage(logo, 'JPEG', M + 2, y + 4.5, 34, 9.2); } catch (e) { } }
    R(M + 38, y, 102, 18); T('RECURSOS NÃO PROGRAMADOS', M + 89, y + 7.5, { b: 1, s: 10, al: 'center' }); T('PABH 059/25 - PROJETO AURA - BRITAGEM - ALMAS/TO', M + 89, y + 12.5, { b: 1, s: 8, al: 'center' });
    cel(M + 140, y, 25, 9, 'DATA: ' + br(x.date), { s: 7 }); cel(M + 140, y + 9, 25, 9, 'Nº RNP: ' + x.num, { s: 7, b: 1 });
    cel(M + 165, y, 25, 4.5, 'PMO', { s: 6.5, b: 1, al: 'center' }); cel(M + 165, y + 4.5, 25, 4.5, 'FO-07-001', { s: 6.5, b: 1, al: 'center' }); cel(M + 165, y + 9, 25, 4.5, 'REV.: 0', { s: 6.5, b: 1, al: 'center' }); cel(M + 165, y + 13.5, 25, 4.5, 'PÁG.: 1 DE 1', { s: 6.5, b: 1, al: 'center' });
    y += 20;
    R(M, y, W, 4.2, GR); T('ORIGEM DA ATIVIDADE: ', M + 1, y + 3, { b: 1 }); T((x.origem || []).join(' / ').toUpperCase(), M + 33, y + 3, { b: 1, c: NAVY }); y += 4.2;
    var w3 = [64, 63, 63];
    var lin3 = function (a, b, c, h) { var xx = M; [a, b, c].forEach(function (t, i) { R(xx, y, w3[i], h); T(t[0], xx + 1, y + 2.8, { s: 6, b: 1 }); T(fit(t[1], w3[i] - 2, 7).slice(0, Math.floor((h - 3.5) / 3) || 1), xx + 1, y + 6, { s: 7 }); xx += w3[i]; }); y += h; };
    lin3(['ENCARREGADO:', x.enc], ['SUPERVISOR:', x.sup], ['ÁREA DE OCORRÊNCIA:', x.area], 9);
    lin3(['EQUIPAMENTO / TAG:', (x.tags || []).join(', ')], ['Nº DESENHO RELACIONADO:', (x.desenhos || []).join(', ')], ['PROJETO: CLIENTE/TÍTULO', x.projeto], 12);
    var dl = fit(x.desc, W - 2, 7.5), dh = Math.max(16, 5 + dl.length * 3.3); R(M, y, W, dh); T('DESCRIÇÃO:', M + 1, y + 2.8, { s: 6, b: 1 }); T(dl, M + 1, y + 6.2, { s: 7.5 }); y += dh;
    bar('PREVISÃO DE EXECUÇÃO:');
    lin3(['QUANTIDADE DE DIAS ESTIMADOS:', x.dias], ['DATA INÍCIO:', br(x.ini)], ['DATA TÉRMINO:', br(x.fim)], 8);
    var tabela = function (titulo, cols, rows, minRows) {
      bar(titulo);
      var xx = M; cols.forEach(function (c) { cel(xx, y, c[1], 6, c[0], { s: 6, b: 1, al: 'center' }); xx += c[1]; }); y += 6;
      var n = Math.max(minRows, rows.length);
      for (var i = 0; i < n; i++) { xx = M; var r = rows[i] || []; cols.forEach(function (c, j) { cel(xx, y, c[1], 4.6, j === 0 ? i + 1 : (r[j] == null ? '' : r[j]), { s: 6.5, al: c[2] ? 'center' : null, one: 1 }); xx += c[1]; }); y += 4.6; }
    };
    var hh = x.hh || [], tot = 0; hh.forEach(function (h) { tot += rnpHHl(h); });
    tabela('1 - RECURSO HOMEM HORA', [['ITEM', 10, 1], ['FUNÇÃO', 44], ['QTD', 11, 1], ['HORÁRIO INÍCIO', 15, 1], ['HORÁRIO TÉRMINO', 15, 1], ['QTE HORAS', 13, 1], ['HORAS EXTRAS', 13, 1], ['DIAS TRAB.', 13, 1], ['HH', 13, 1], ['OBSERVAÇÃO', 43]],
      hh.map(function (h) { return ['', h.funcao, h.qtd, h.hi, h.hf, h.horas, h.he, h.dias, rnpF(rnpHHl(h)), h.obs]; }), Math.min(15, Math.max(8, hh.length)));
    T('TOTAL: ' + rnpF(tot) + ' HH', M + W - 1, y + 3, { b: 1, s: 7, al: 'right' }); y += 4;
    tabela('2 - RECURSO MÁQUINA', [['ITEM', 10, 1], ['EQUIPAMENTOS', 60], ['QTD', 11, 1], ['HORÁRIO INÍCIO', 15, 1], ['HORÁRIO TÉRMINO', 15, 1], ['QTE HORAS', 13, 1], ['DIAS TRAB.', 13, 1], ['OBSERVAÇÃO', 53]],
      (x.maq || []).map(function (m) { return ['', m.eq, m.qtd, m.hi, m.hf, m.horas, m.dias, m.obs]; }), Math.max(5, (x.maq || []).length));
    y += 1;
    tabela('3 - RECURSOS MATERIAIS', [['ITEM', 10, 1], ['ESPECIFICAÇÃO DE MATERIAIS', 85], ['UND', 20, 1], ['QTD', 20, 1], ['OBSERVAÇÃO', 55]],
      (x.mat || []).map(function (m) { return ['', m.esp, m.und, m.qtd, m.obs]; }), Math.max(5, (x.mat || []).length));
    y += 3;
    var st = x.st === 'APROVADA' ? 'APROVADO por ' + x.decPor + ' em ' + x.decEm : x.st === 'REPROVADA' ? 'DEVOLVIDO por ' + x.decPor + ' em ' + x.decEm + (x.motivo ? ' – ' + x.motivo : '') : 'AGUARDANDO APROVAÇÃO';
    T('Lançado por ' + x.por + (x.papel === 'SUP' ? ' (supervisor)' : ' (encarregado)') + ' em ' + (x.enviado || '') + '  ·  Situação: ' + st, M, y + 2, { s: 6.5, c: [80] });
    // registro fotográfico: igual ao do RDA (2 × 3 fotos por folha, com legenda)
    var PM = 8, CW = 194, gw = (CW - 6) / 2, gh = 82;
    fotos.forEach(function (f, i) {
      if (i % 6 === 0) {
        doc.addPage();
        R(PM, PM, CW, 8, GR); T('REGISTRO FOTOGRÁFICO  ·  ' + x.num + '  ·  ' + br(x.date) + '  ·  ' + x.enc, PM + CW / 2, PM + 5.3, { b: 1, s: 8.5, al: 'center' });
      }
      var k = i % 6, cx = PM + (k % 2) * (gw + 6), cy = PM + 11 + Math.floor(k / 2) * (gh + 4);
      R(cx, cy, gw, gh);
      try { var pr = doc.getImageProperties(f), iw = gw - 4, ih = gh - 13, sc = Math.min(iw / pr.width, ih / pr.height), w = pr.width * sc, h = pr.height * sc; doc.addImage(f, 'JPEG', cx + (gw - w) / 2, cy + 2 + (ih - h) / 2, w, h); } catch (e) { T('(foto indisponível)', cx + gw / 2, cy + gh / 2, { al: 'center' }); }
      var cap = fit('Foto ' + (i + 1) + ' – ' + (x.origem || []).join(' / ') + (x.area ? '  ·  ' + x.area : '') + '  ·  ' + String(x.desc || '').slice(0, 90), gw - 2, 6.8).slice(0, 3);
      T(cap, cx + gw / 2, cy + gh - 6 - (cap.length - 1) * 6.8 * 0.21 + 6.8 * 0.15, { s: 6.8, al: 'center' });
    });
    // rodapé nas páginas deste RNP (como no RDA)
    var end = doc.getNumberOfPages();
    for (var pg = p0; pg <= end; pg++) { doc.setPage(pg); T(x.num + '   ·   Enviado em ' + (x.enviado || '') + '   ·   Página ' + (pg - p0 + 1) + ' de ' + (end - p0 + 1), 105, 293, { s: 6.5, c: [90], al: 'center' }); }
    doc.setPage(end);
  }

  /* ---------- 📋 Punch list: importar, verificar as baixas e exportar o avanço diário ---------- */
  function punchAdm() {
    var el = document.getElementById('adm');
    A.pDe = A.pDe || addDays(today(), -7); A.pAte = A.pAte || today();
    el.innerHTML = '<div class="card"><div class="card-h"><h2>📋 Punch list</h2></div><p class="small muted" style="margin-top:0">Os encarregados veem no RDA (botão PUNCH LIST) os itens da disciplina deles e dão baixa com o % acumulado. A baixa só vale depois de aprovada aqui.</p>' +
      '<label class="btn" style="display:inline-block">⬆️ Importar planilha da punch list (.xlsx)<input type="file" accept=".xlsx" class="hidden" id="pimp"></label><div id="presumo" style="margin-top:10px"><p class="empty">Carregando…</p></div></div>' +
      '<div class="card"><div class="card-h"><h2>🕓 Baixas para verificar</h2></div><div id="pver"><p class="empty">Carregando…</p></div></div>' +
      '<div class="card"><div class="card-h"><h2>📊 Avanço diário (para a planilha)</h2></div><p class="small muted" style="margin-top:0">Baixas aprovadas no formato da aba "Avanço Diário": Data · ID Punch · Atividade · Equipe · % acumulado · HH · Observação.</p>' +
      '<div class="grid2"><div><label class="f">De</label><input type="date" id="pde" value="' + A.pDe + '"></div><div><label class="f">Até</label><input type="date" id="pate" value="' + A.pAte + '"></div></div><button class="btn" id="pxls" style="margin-top:10px">📊 Excel do avanço diário</button><div id="phist" style="margin-top:10px"></div></div>';
    document.getElementById('pde').onchange = function () { A.pDe = this.value; punchAdm(); };
    document.getElementById('pate').onchange = function () { A.pAte = this.value; punchAdm(); };
    document.getElementById('pimp').onchange = function () { var f = this.files[0]; if (f) punchImport(f); this.value = ''; };
    api('admin_punch', {}, 120000).then(function (D) {
      var it = {}; D.itens.forEach(function (x) { it[x.id] = x; });
      var cnt = { c: 0, a: 0, n: 0 }; D.itens.forEach(function (x) { if (x.pct >= 1) cnt.c++; else if (x.pct > 0) cnt.a++; else cnt.n++; });
      var ag = D.baixas.filter(function (b) { return b.st === 'AGUARDANDO'; });
      document.getElementById('presumo').innerHTML = D.itens.length ? '<p style="margin:0"><b>' + D.itens.length + ' itens</b> · ✓ ' + cnt.c + ' concluídos · ' + cnt.a + ' em andamento · ' + cnt.n + ' não iniciados · <b>' + ag.length + '</b> baixa(s) aguardando</p>' : '<p class="empty">Nenhuma punch list importada ainda.</p>';
      document.getElementById('pver').innerHTML = ag.length ? '<button class="btn sm ok" id="papall" style="margin-bottom:8px">✓ Aprovar todas (' + ag.length + ')</button>' + ag.map(function (b) {
        var x = it[b.id] || {};
        return '<div class="rdaline" style="display:block;padding:10px 0;border-bottom:1px solid #e3e7ef"><b>' + esc(b.id) + '</b> · ' + esc(x.desc || '') + '<br><small class="muted">' + esc([x.area, x.tag, x.disc].filter(String).join(' · ')) + '</small><br>' +
          '<span>' + esc(b.enc) + ' · ' + br(b.date) + ' · <b>' + Math.round((x.pct || 0) * 100) + '% → ' + Math.round(b.pct * 100) + '%</b>' + (b.dia != null ? ' (+' + Math.round(b.dia * 100) + '% no dia)' : '') + (b.pct >= 1 ? ' ✓ conclui' : '') + '</span><br><span style="color:#0b2a5b">' + esc(b.obs) + '</span>' +
          '<div class="row" style="margin-top:6px;flex-wrap:wrap"><button class="btn sm ok" data-pap="' + esc(b.bid) + '">Aprovar</button><button class="btn sm danger" data-prp="' + esc(b.bid) + '">Reprovar</button>' + (b.foto ? '<button class="btn sm ghost" data-pfo="' + esc(b.foto) + '">📷 Ver foto</button>' : '') + '</div></div>';
      }).join('') : '<p class="empty">Nenhuma baixa aguardando.</p>';
      var dec = function (bids, st, motivo) { busy('Salvando…'); api('admin_punchDecide', { bids: bids, status: st, motivo: motivo || '' }).then(function () { done(st === 'APROVADA' ? 'Aprovado ✓' : 'Reprovado – o encarregado foi avisado'); punchAdm(); }).catch(function (e) { done('Erro: ' + e.message); }); };
      var pa = document.getElementById('papall'); if (pa) pa.onclick = function () { if (confirm('Aprovar as ' + ag.length + ' baixas?')) dec(ag.map(function (b) { return b.bid; }), 'APROVADA'); };
      [].forEach.call(document.querySelectorAll('[data-pap]'), function (bt) { bt.onclick = function () { dec([bt.dataset.pap], 'APROVADA'); }; });
      [].forEach.call(document.querySelectorAll('[data-prp]'), function (bt) { bt.onclick = function () { var m = prompt('Motivo (o encarregado vai receber):'); if (m === null) return; dec([bt.dataset.prp], 'REPROVADA', m); }; });
      [].forEach.call(document.querySelectorAll('[data-pfo]'), function (bt) { bt.onclick = function () { busy('Abrindo foto…'); api('admin_photo', { fileId: bt.dataset.pfo }, 120000).then(function (ph) { document.getElementById('toast').classList.add('hidden'); sheetUI('<img src="' + ph.data + '" style="width:100%;border-radius:10px"><button class="btn block" style="margin-top:10px" id="pfok">Fechar</button>').querySelector('#pfok').onclick = closeUI; }).catch(function (e) { done('Erro: ' + e.message); }); }; });
      // histórico do período
      var per = D.baixas.filter(function (b) { return b.date >= A.pDe && b.date <= A.pAte; }).sort(function (a, b) { return (b.date + b.enviado).localeCompare(a.date + a.enviado); });
      document.getElementById('phist').innerHTML = per.length ? '<div style="max-height:300px;overflow:auto"><table class="tbl" style="width:100%;font-size:13px"><tr><th>Data</th><th>ID</th><th>%</th><th>Encarregado</th><th>Situação</th></tr>' + per.map(function (b) { return '<tr><td>' + br(b.date).slice(0, 5) + '</td><td>' + esc(b.id) + '</td><td>' + Math.round(b.pct * 100) + '%</td><td>' + esc(b.enc.split(' ')[0]) + '</td><td>' + (b.st === 'APROVADA' ? '✓ aprovada' : b.st === 'REPROVADA' ? '✗ reprovada' : '🕓 aguardando') + '</td></tr>'; }).join('') + '</table></div>' : '<p class="empty">Nenhuma baixa no período.</p>';
      document.getElementById('pxls').onclick = function () {
        var ap = per.filter(function (b) { return b.st === 'APROVADA'; }).sort(function (a, b) { return (a.date + a.enviado).localeCompare(b.date + b.enviado); });
        if (!ap.length) return done('Nenhuma baixa aprovada no período');
        busy('Montando planilha…');
        loadScript('jszip.min.js').then(function () { return loadScript('xlsxw.js'); }).then(function () {
          var rows = [['Data', 'ID Punch', 'Atividade (automático)', 'Equipe / quem lançou', '% acumulado', 'HH do dia', 'Observação / ocorrência']];
          ap.forEach(function (b) { var x = it[b.id] || {}; rows.push([br(b.date), b.id, x.desc || '', b.enc, b.pct, '', b.obs + (b.foto ? ' (com foto)' : '')]); });
          return window.makeXlsx([{ name: 'Avanço Diário', rows: rows }]).then(function (blob) { download(blob, A.pDe + ' a ' + A.pAte + ' - Punch list avanco diario.xlsx'); done('Planilha pronta ✓ (' + ap.length + ' lançamentos)'); });
        }).catch(function (e) { done('Erro: ' + e.message); });
      };
    }).catch(function (e) { document.getElementById('presumo').innerHTML = '<p class="empty">Erro: ' + esc(e.message) + '</p>'; });
  }
  // lê a aba "Punch List" da planilha e manda os itens para o servidor
  function punchImport(file) {
    busy('Lendo a planilha…');
    libsXlsx().then(function () { return window.readXlsx(file); }).then(function (book) {
      var nome = Object.keys(book).filter(function (n) { return /punch/i.test(n); })[0] || Object.keys(book)[0], rows = book[nome] || [];
      var hi = -1; rows.some(function (r, i) { if (String(r[0] || '').trim().toUpperCase() === 'ID') { hi = i; return true; } });
      if (hi < 0) throw new Error('Não achei a linha de cabeçalho (coluna "ID") na aba ' + nome);
      var H = rows[hi].map(function (h) { return norm(String(h || '').replace(/\s+/g, ' ')); });
      var col = function (re) { for (var i = 0; i < H.length; i++) if (re.test(H[i])) return i; return -1; };
      var c = { id: 0, desc: col(/^DESCRICAO/), area: col(/^AREA/), local: col(/^LOCAL/), tag: col(/TAG/), disc: col(/^DISCIPLINA/), tipo: col(/^TIPO/), etapas: col(/ETAPAS/), cat: col(/^CAT/), prio: col(/^PRIORI/), resp: col(/^RESPONSAVEL/), ini: col(/^INICIO/), fim: col(/^TERMINO/), pct: col(/AVANCO/), status: col(/^STATUS/), origem: col(/^ORIGEM/) };
      var dt = function (v) { if (v === '' || v == null) return ''; var n = Number(v); if (!isNaN(n) && n > 30000) { var d = new Date(Date.UTC(1899, 11, 30) + n * 86400000); return d.toISOString().slice(0, 10); } var m = String(v).match(/(\d{2})\/(\d{2})\/(\d{4})/); return m ? m[3] + '-' + m[2] + '-' + m[1] : String(v).slice(0, 10); };
      var g = function (r, k) { return c[k] >= 0 ? String(r[c[k]] == null ? '' : r[c[k]]).trim() : ''; };
      var itens = rows.slice(hi + 1).filter(function (r) { return /^PL-/i.test(String(r[0] || '').trim()) && g(r, 'desc'); }).map(function (r) {
        var p = Number(String(g(r, 'pct')).replace('%', '').replace(',', '.')) || 0; if (p > 1) p = p / 100;
        return { id: String(r[0]).trim().toUpperCase(), desc: g(r, 'desc'), area: g(r, 'area'), local: g(r, 'local'), tag: g(r, 'tag'), disc: g(r, 'disc'), tipo: g(r, 'tipo'), etapas: g(r, 'etapas'), cat: g(r, 'cat'), prio: g(r, 'prio'), resp: g(r, 'resp'), ini: dt(c.ini >= 0 ? r[c.ini] : ''), fim: dt(c.fim >= 0 ? r[c.fim] : ''), pct: p, status: g(r, 'status'), origem: g(r, 'origem') };
      });
      if (!itens.length) throw new Error('Nenhum item PL- com descrição encontrado');
      if (!confirm('Importar ' + itens.length + ' itens da aba "' + nome + '"?\n\nA lista anterior é substituída. As baixas já lançadas continuam valendo.')) { done('Cancelado'); return; }
      busy('Enviando ' + itens.length + ' itens…');
      return api('admin_punchImport', { itens: itens }, 180000).then(function (r) { done('Punch list importada ✓ (' + r.n + ' itens)'); punchAdm(); });
    }).catch(function (e) { done('Erro: ' + e.message); });
  }

  /* ---------- 🔥 Solda de juntas: planilha, avanço e mapas marcados ---------- */
  var SITC = { SOLDADA: [30, 142, 62], RAIZ: [249, 168, 37], PONTEADA: [21, 101, 192] };

  // 📐 isométricos originais guardados no Drive (pasta RDA - Isométricos)
  function isoCard() {
    var up = document.getElementById('jisoup');
    if (up) up.onchange = function () {
      var f = this.files[0]; this.value = ''; if (!f) return;
      if (!/IS-\d{4}-FDS-P-\d{4}/i.test(f.name)) return done('Use o PDF com o nome original (ex.: ALM-D-IS-1015-FDS-P-0001-R2.pdf)');
      busy('Enviando ' + f.name + '… (arquivo grande pode levar 1 a 2 minutos)');
      var rd = new FileReader(); rd.onload = function () { api('admin_isoUpload', { name: f.name, data: rd.result }, 600000).then(function () { done('Isométrico guardado ✓'); isoCard(); }).catch(function (e) { done('Erro: ' + e.message); }); }; rd.readAsDataURL(f);
    };
    api('admin_isos', {}, 60000).then(function (r) {
      var el = document.getElementById('jiso'); if (!el) return;
      A.isos = r.isos;
      el.innerHTML = r.isos.length ? '<table class="tbl" style="width:100%"><tr><th>Área</th><th>Documento</th><th>Tamanho</th><th></th></tr>' + r.isos.map(function (x) {
        return '<tr><td><b>' + esc(x.area) + '</b></td><td>' + esc(x.nome) + '<br><small class="muted">guardado em ' + esc(x.em) + '</small></td><td>' + x.mb + ' MB</td><td style="white-space:nowrap"><input data-ifl="' + esc(x.id) + '" inputmode="numeric" placeholder="Folha" style="width:70px;min-height:0;padding:6px"> <button class="btn sm" data-iab="' + esc(x.id) + '">Abrir</button></td></tr>';
      }).join('') + '</table>' : '<p class="empty">Nenhum isométrico guardado ainda.</p>';
      [].forEach.call(el.querySelectorAll('[data-iab]'), function (b) {
        b.onclick = function () {
          var id = b.dataset.iab, fl = parseInt(el.querySelector('[data-ifl="' + id + '"]').value, 10) || 1;
          var w = window.open('', '_blank'); if (w) w.document.write('<p style="font-family:sans-serif">Carregando o isométrico… (pode levar alguns segundos)</p>');
          A.isoCache = A.isoCache || {};
          var get = A.isoCache[id] ? Promise.resolve(A.isoCache[id]) : (busy('Baixando o isométrico…'), api('admin_isoGet', { id: id }, 300000).then(function (j) {
            var bin = atob(j.data), u8 = new Uint8Array(bin.length); for (var i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
            A.isoCache[id] = URL.createObjectURL(new Blob([u8], { type: 'application/pdf' })); return A.isoCache[id];
          }));
          get.then(function (url) { done('Abrindo a folha ' + fl + ' ✓'); if (w) w.location.href = url + '#page=' + fl; else window.open(url + '#page=' + fl, '_blank'); })
            .catch(function (e) { if (w) w.close(); done('Erro: ' + e.message); });
        };
      });
    }).catch(function (e) { var el = document.getElementById('jiso'); if (el) el.innerHTML = '<div class="alert bad">' + esc(e.message) + '</div>'; });
  }
  function juntas() {
    var el = document.getElementById('adm');
    A.jDe = A.jDe || addDays(today(), -30); A.jAte = A.jAte || today();
    el.innerHTML = '<div class="card"><div class="card-h"><h2>🔥 Solda de juntas</h2></div><p class="small muted" style="margin-top:0">Juntas lançadas pelos encarregados no RDA (botão SOLDA DE JUNTAS). Libere o botão para cada encarregado em <b>Cadastro base › Encarregados</b>.</p>' +
      '<div class="grid2"><div><label class="f">De</label><input type="date" id="jde" value="' + A.jDe + '"></div><div><label class="f">Até</label><input type="date" id="jate" value="' + A.jAte + '"></div></div>' +
      '<div class="row" style="margin-top:10px;flex-wrap:wrap"><button class="btn" id="jxls">📊 Excel das juntas do período</button><button class="btn ghost" id="jav">📈 Excel do avanço por folha/linha</button></div><div id="jlist" style="margin-top:10px"><p class="empty">Carregando…</p></div></div>' +
      '<div class="card"><div class="card-h"><h2>📝 Juntas no papel</h2></div><p class="small muted" style="margin-top:0">Para quem faz no papel (ex.: Nilton): imprima o formulário, e quando voltar preenchido lance aqui. Fica guardado junto com as do app e entra no Excel, no avanço e nos mapas.</p><div class="row" style="flex-wrap:wrap"><button class="btn" id="jimp">🖨 Imprimir formulário</button><button class="btn orange" id="jpap">✍️ Lançar juntas do papel</button></div></div>' +
      '<div class="card"><div class="card-h"><h2>🔩 Suportes</h2></div><p class="small muted" style="margin-top:0">Suportes dos cadernos de suportes (SE-área-nº) lançados no RDA ou do papel. Avanço por unidade.</p><div id="jsup"><p class="empty">Carregando…</p></div></div>' +
      '<div class="card"><div class="card-h"><h2>📈 Avanço por folha / linha</h2></div><p class="small muted" style="margin-top:0">Soldada = verde no mapa da Qualidade ou lançada como soldada no RDA. Polegadas = Ø × juntas soldadas.</p><div id="javb"><p class="empty">Carregando…</p></div></div>' +
      '<div class="card"><div class="card-h"><h2>📐 Isométricos originais</h2></div><p class="small muted" style="margin-top:0">Todas as folhas do isométrico original de cada área, para consultar. Escolha a folha e o PDF abre direto nela. Quando sair revisão nova, envie o PDF novo aqui (substitui o anterior).</p><div id="jiso"><p class="empty">Carregando…</p></div><label class="btn ghost" style="display:inline-block;margin-top:8px">⬆️ Enviar isométrico (PDF)<input type="file" accept="application/pdf" class="hidden" id="jisoup"></label></div>' +
      '<div class="card"><div class="card-h"><h2>🗺 Mapas de juntas marcados</h2></div><p class="small muted" style="margin-top:0">Envie uma vez o PDF do mapa de juntas de cada área. Depois é só baixar: sai o mesmo mapa com as juntas lançadas no app pintadas (situação) e a data em que foram feitas.</p><div id="jmap"><p class="empty">Carregando…</p></div></div>';
    isoCard();
    var dt = function () { A.jDe = document.getElementById('jde').value; A.jAte = document.getElementById('jate').value; juntas(); };
    document.getElementById('jde').onchange = dt; document.getElementById('jate').onchange = dt;
    Promise.all([fetch('juntas.json').then(function (r) { return r.json(); }), api('admin_juntas', {}, 120000), fetch('suportes.json').then(function (r) { return r.json(); }).catch(function () { return { areas: {}, sup: [] }; })]).then(function (x) {
      var cat = x[0], all = x[1].juntas || [], mapas = x[1].mapas || {};
      A.jCat = cat; A.jAll = all; A.jMapas = mapas; A.jMelhorCache = null; A.sCat = x[2]; A.sAll = x[1].suportes || [];
      supCard();
      document.getElementById('jimp').onclick = jImprimir; document.getElementById('jpap').onclick = function () { jPapel(); };
      var per = all.filter(function (j) { return j.date >= A.jDe && j.date <= A.jAte; });
      // lista do período
      var n = { SOLDADA: 0, RAIZ: 0, PONTEADA: 0 }, pol = 0; per.forEach(function (j) { n[j.sit] = (n[j.sit] || 0) + 1; if (j.sit === 'SOLDADA') pol += j.diam || 0; });
      document.getElementById('jlist').innerHTML = per.length ? '<p style="margin:0 0 6px"><b>' + per.length + ' lançamento(s)</b> · ' + n.SOLDADA + ' soldada(s) · ' + n.RAIZ + ' raiz · ' + n.PONTEADA + ' ponteada(s) · <b>' + fmtN(pol) + ' pol</b> soldadas</p>' +
        '<div style="max-height:320px;overflow:auto"><table class="tbl" style="width:100%;font-size:13px"><tr><th>Data</th><th>Encarregado</th><th>Área/FL</th><th>Junta</th><th>Situação</th><th>Soldador</th></tr>' +
        per.slice().sort(function (a, b) { return (b.date + a.area + a.fl + a.junta).localeCompare(a.date + b.area + b.fl + b.junta); }).map(function (j) { return '<tr' + (j.num === 'PAPEL' ? ' data-jped="' + esc(j.enc + '|' + j.date) + '" style="cursor:pointer" title="Lançado do papel – toque para corrigir"' : '') + '><td>' + br(j.date).slice(0, 5) + '</td><td>' + (j.num === 'PAPEL' ? '📝 ' : '') + esc(j.enc.split(' ')[0]) + '</td><td>' + esc(j.area + ' ' + j.fl) + '</td><td><b>' + esc(j.junta) + '</b></td><td>' + esc(j.sit) + '</td><td>' + esc(j.soldador) + '</td></tr>'; }).join('') + '</table></div>'
        : '<p class="empty">Nenhuma junta lançada no período.</p>';
      document.getElementById('jxls').onclick = function () { jXlsx(per, A.sAll.filter(function (j) { return j.date >= A.jDe && j.date <= A.jAte; })); };
      [].forEach.call(document.querySelectorAll('[data-jped]'), function (tr) { tr.onclick = function () { var k = tr.dataset.jped.split('|'); jPapel(k[0], k[1]); }; });
      // avanço
      var av = jAvanco(cat, all);
      document.getElementById('javb').innerHTML = Object.keys(cat.areas).map(function (a) {
        var ls = av.filter(function (r) { return r.area === a; }); if (!ls.length) return '';
        var t = ls.reduce(function (s, r) { s.tot += r.tot; s.sol += r.sol; s.raiz += r.raiz; s.pont += r.pont; s.pol += r.pol; s.polTot += r.polTot; return s; }, { tot: 0, sol: 0, raiz: 0, pont: 0, pol: 0, polTot: 0 });
        return '<details style="margin-bottom:8px"><summary style="cursor:pointer;font-weight:700">Área ' + a + ' – ' + esc(cat.areas[a]) + ' · ' + t.sol + '/' + t.tot + ' soldadas (' + Math.round(t.sol / t.tot * 100) + '%) · ' + fmtN(t.pol) + ' de ' + fmtN(t.polTot) + ' pol</summary>' +
          '<div style="overflow:auto"><table class="tbl" style="width:100%;font-size:13px"><tr><th>Folha</th><th>Linha</th><th>Juntas</th><th>Soldadas</th><th>Raiz</th><th>Pont.</th><th>Pend.</th><th>%</th></tr>' +
          ls.map(function (r) { return '<tr><td>' + r.fl + '</td><td style="font-size:11px">' + esc(r.linha) + '</td><td>' + r.tot + '</td><td>' + r.sol + '</td><td>' + r.raiz + '</td><td>' + r.pont + '</td><td>' + (r.tot - r.sol - r.raiz - r.pont) + '</td><td><b>' + Math.round(r.sol / r.tot * 100) + '%</b></td></tr>'; }).join('') + '</table></div></details>';
      }).join('');
      document.getElementById('jav').onclick = function () { jAvXlsx(cat, av); };
      // mapas
      document.getElementById('jmap').innerHTML = Object.keys(cat.areas).map(function (a) {
        var m = mapas[a];
        return '<div class="rdaline" style="align-items:center"><div class="tx"><b>Área ' + a + ' – ' + esc(cat.areas[a]) + '</b><small>' + (m ? '📄 ' + esc(m.name) + ' · enviado em ' + esc(m.em) : '⚠️ PDF do mapa ainda não enviado') + '</small></div>' +
          '<div class="row" style="flex:0 0 auto;gap:6px"><label class="btn sm ghost" style="margin:0">📤 ' + (m ? 'Trocar' : 'Enviar') + ' PDF<input type="file" accept="application/pdf" class="hidden" data-jup="' + a + '"></label>' + (m ? '<button class="btn sm" data-jdl="' + a + '">🗺 Baixar marcado</button>' : '') + '</div></div>';
      }).join('');
      [].forEach.call(document.querySelectorAll('[data-jup]'), function (inp) {
        inp.onchange = function () {
          var f = inp.files[0]; if (!f) return; var a = inp.dataset.jup;
          if (f.name.indexOf(a) < 0 && !confirm('O nome do arquivo não tem "' + a + '". É mesmo o mapa da área ' + a + '?')) return;
          busy('Enviando mapa da área ' + a + '…');
          var rd = new FileReader(); rd.onload = function () { api('admin_mapaUpload', { area: a, name: f.name, data: rd.result }, 300000).then(function () { done('Mapa da área ' + a + ' guardado ✓'); juntas(); }).catch(function (e) { done('Erro: ' + e.message); }); }; rd.readAsDataURL(f);
        };
      });
      [].forEach.call(document.querySelectorAll('[data-jdl]'), function (b) { b.onclick = function () { jMapa(b.dataset.jdl); }; });
    }).catch(function (e) { el.querySelector('#jlist').innerHTML = '<p class="empty">Erro: ' + esc(e.message) + '</p>'; });
  }
  // 📝 juntas no papel: imprimir o formulário e lançar o que voltou preenchido
  function jEncs() {
    return api('admin_quadro', {}, 120000).then(function (j) {
      var encs = j.encarregados || {}, eq = {}, sol = {};
      (j.pessoas || []).forEach(function (p) { if (p.enc && p.enc !== j.livre && p.enc !== 'DESLIGADO') { (eq[p.enc] = eq[p.enc] || []).push(p.nome); if (/SOLDAD/.test(norm(p.funcao))) (sol[p.enc] = sol[p.enc] || []).push(p.nome); } });
      var nomes = Object.keys(encs).filter(function (n) { return encs[n].ativo !== false; }).sort(function (a, c) { return (encs[c].solda ? 1 : 0) - (encs[a].solda ? 1 : 0) || a.localeCompare(c); });
      return { encs: encs, eq: eq, sol: sol, nomes: nomes };
    });
  }
  // escolhe isométricos (busca por área, folha ou linha)
  function jIsoBusca(cat, onPick, titulo) {
    var b = sheetUI('<h3>' + (titulo || '🔍 Buscar isométrico') + '</h3><input id="jbq" placeholder="Área, folha (FL04) ou linha (ex.: 101)" autocomplete="off"><div id="jbr" style="max-height:60vh;overflow:auto;margin-top:8px"></div><button class="btn block ghost" id="jbno" style="margin-top:8px">Voltar</button>');
    var q = b.querySelector('#jbq');
    var des = function () {
      var tk = norm(q.value).split(/\s+/).filter(String);
      var l = cat.isos.filter(function (i) { var t = norm(i.area + ' ' + (cat.areas[i.area] || '') + ' ' + i.fl + ' FL' + (+i.fl.slice(2)) + ' ' + i.linha + ' ' + i.doc); return tk.every(function (k) { return t.indexOf(k) >= 0; }); });
      b.querySelector('#jbr').innerHTML = l.slice(0, 80).map(function (i) { return '<button class="btn ghost block" data-ji="' + cat.isos.indexOf(i) + '" style="text-align:left;margin-bottom:6px"><b>Área ' + i.area + ' · ' + i.fl + '</b> <small>' + esc(i.linha) + ' · ' + i.j.length + ' juntas</small></button>'; }).join('') || '<p class="empty">Nenhum isométrico.</p>';
      [].forEach.call(b.querySelectorAll('[data-ji]'), function (bt) { bt.onclick = function () { onPick(cat.isos[+bt.dataset.ji]); }; });
    };
    q.oninput = des; des(); b.querySelector('#jbno').onclick = function () { onPick(null); };
  }
  function jStatusAdm(iso, j) {
    var m = A.jMelhorCache || (A.jMelhorCache = jMelhor(A.jAll || [])), a = m[jChave(iso.area, iso.fl, j)], q = false;
    iso.j.forEach(function (x) { if (x[0] === j) q = x[3].charAt(0) === 'V'; });
    return q || (a && a.sit === 'SOLDADA') ? 'SOLDADA' : a ? a.sit : '';
  }
  // 🖨 formulário para levar a campo (em branco ou com as juntas pendentes dos isométricos escolhidos)
  function jImprimir() {
    busy('Carregando…');
    jEncs().then(function (E) {
      document.getElementById('toast').classList.add('hidden');
      var isos = [];
      var tela = function () {
        var b = sheetUI('<h3>🖨 Formulário de solda de juntas</h3><p class="small muted" style="margin-top:0">Para quem preenche no papel. Depois é só lançar aqui o que voltou preenchido.</p>' +
          '<label class="f">Encarregado</label><select id="jie">' + E.nomes.map(function (n) { return '<option' + (n === A.jPapEnc ? ' selected' : '') + '>' + esc(n) + '</option>'; }).join('') + '</select>' +
          '<label class="f">Juntas já impressas (opcional)</label><div>' + (isos.map(function (i, k) { return '<span class="rchip">Área ' + i.area + ' ' + i.fl + '<button data-jrm="' + k + '">✕</button></span>'; }).join('') || '<span class="small muted">Nenhum isométrico – sai só com linhas em branco.</span>') + '</div>' +
          '<button class="btn sm ghost" id="jiadd" style="margin-top:6px">＋ Isométrico (imprime as juntas pendentes dele)</button>' +
          '<label class="f">Folhas</label><input type="number" id="jin" min="1" max="20" value="1">' +
          '<button class="btn block" id="jiok" style="margin-top:10px">Gerar PDF</button><button class="btn block ghost" id="jino" style="margin-top:8px">Cancelar</button>');
        b.querySelector('#jie').onchange = function () { A.jPapEnc = this.value; };
        b.querySelector('#jino').onclick = closeUI;
        [].forEach.call(b.querySelectorAll('[data-jrm]'), function (x) { x.onclick = function () { isos.splice(+x.dataset.jrm, 1); tela(); }; });
        b.querySelector('#jiadd').onclick = function () { A.jPapEnc = b.querySelector('#jie').value; jIsoBusca(A.jCat, function (i) { if (i && isos.indexOf(i) < 0) isos.push(i); tela(); }); };
        b.querySelector('#jiok').onclick = function () {
          var n = b.querySelector('#jie').value, e = E.encs[n] || {}, fol = Math.max(1, Math.min(20, parseInt(b.querySelector('#jin').value, 10) || 1));
          var linhas = [];
          isos.forEach(function (i) {
            i.j.map(function (x) { return x[0]; }).sort(function (a, c) { return (parseInt(a, 10) - parseInt(c, 10)) || (a < c ? -1 : 1); })
              .forEach(function (j) { if (jStatusAdm(i, j) !== 'SOLDADA') linhas.push({ area: i.area, doc: i.doc, rev: i.rev, fl: i.fl, linha: i.linha, diam: i.diam, junta: j }); });
          });
          closeUI(); busy('Gerando PDF…');
          var agora = new Date(), hoje = ('0' + agora.getDate()).slice(-2) + '/' + ('0' + (agora.getMonth() + 1)).slice(-2) + '/' + agora.getFullYear();
          prepPdf().then(function (logo) {
            return window.newPdfDoc().then(function (doc) {
              for (var k = 0; k < fol; k++) window.buildJuntasBrancoPdf({ enc: n, supervisor: e.supervisor || '', impressoEm: hoje, linhas: k === 0 ? linhas : [], soldadores: (E.sol[n] || []).slice().sort() }, { logo: logo }, doc);
              return doc.save('Solda de juntas - formulario - ' + n + '.pdf');
            });
          }).then(function () { done('PDF pronto ✓' + (linhas.length ? ' (' + linhas.length + ' juntas pendentes impressas)' : '')); }).catch(function (e) { done('Erro: ' + e.message); });
        };
      };
      tela();
    }).catch(function (e) { done('Erro: ' + e.message); });
  }
  // ✍️ lançar o que veio no papel (por encarregado e dia); abre o que já foi lançado para corrigir
  function jPapel(enc, date) {
    busy('Carregando…');
    jEncs().then(function (E) {
      document.getElementById('toast').classList.add('hidden');
      enc = enc || A.jPapEnc || E.nomes[0]; date = date || A.jPapDia || addDays(today(), -1);
      var ls = (A.jAll || []).filter(function (j) { return j.num === 'PAPEL' && j.enc === enc && j.date === date; })
        .map(function (j) { return { area: j.area, doc: j.doc, rev: j.rev, fl: j.fl, linha: j.linha, diam: j.diam, junta: j.junta, sit: j.sit, soldador: j.soldador }; });
      var ls2 = (A.sAll || []).filter(function (j) { return j.num === 'PAPEL' && j.enc === enc && j.date === date; })
        .map(function (j) { return { area: j.area, doc: j.doc, rev: j.rev, fl: j.fl, tag: j.tag, sit: j.sit, soldador: j.soldador }; });
      var sold = {}; (A.jAll || []).forEach(function (j) { if (j.soldador) sold[j.soldador] = 1; }); (E.eq[enc] || []).forEach(function (n) { sold[n] = 1; });
      var tela = function () {
        var b = sheetUI('<h3>✍️ Lançar juntas do papel</h3>' +
          '<div class="grid2"><div><label class="f">Encarregado</label><select id="jpe">' + E.nomes.map(function (n) { return '<option' + (n === enc ? ' selected' : '') + '>' + esc(n) + '</option>'; }).join('') + '</select></div><div><label class="f">Dia</label><input type="date" id="jpd" value="' + date + '"></div></div>' +
          '<datalist id="jpsl">' + Object.keys(sold).sort().map(function (n) { return '<option value="' + esc(n) + '">'; }).join('') + '</datalist>' +
          '<div style="max-height:46vh;overflow:auto;margin-top:10px">' + (ls.length ? ls.map(function (x, k) {
            return '<div class="ativ" style="padding:8px;margin-bottom:6px"><div class="ah"><b>Junta ' + esc(x.junta) + '</b> <small class="muted">Área ' + esc(x.area) + ' ' + esc(x.fl) + ' · ' + esc(x.linha) + '</small><button class="btn sm danger" data-jpx="' + k + '">✕</button></div>' +
              '<div class="grid2"><select data-jps="' + k + '"><option value="">Situação…</option>' + ['PONTEADA', 'RAIZ', 'SOLDADA'].map(function (s) { return '<option' + (x.sit === s ? ' selected' : '') + '>' + s + '</option>'; }).join('') + '</select>' +
              '<input data-jpo="' + k + '" list="jpsl" placeholder="Soldador (opcional)" value="' + esc(x.soldador || '') + '" autocapitalize="characters"></div></div>';
          }).join('') : '<p class="empty">Nenhuma junta lançada para este dia.</p>') + '</div>' +
          '<div class="row" style="margin-top:8px"><button class="btn orange" id="jpdig">⌨️ Digitar do formulário</button><button class="btn ghost" id="jpadd">＋ Pelo isométrico</button></div>' +
          '<h3 style="margin:14px 0 6px">🔩 Suportes</h3><div style="max-height:30vh;overflow:auto">' + (ls2.length ? ls2.map(function (x, k) {
            return '<div class="ativ" style="padding:8px;margin-bottom:6px"><div class="ah"><b>' + esc(x.tag) + '</b> <small class="muted">folha ' + esc(x.fl) + '</small><button class="btn sm danger" data-spx="' + k + '">✕</button></div>' +
              '<div class="grid2"><select data-sps="' + k + '"><option value="">Situação…</option>' + ['PONTEADO', 'SOLDADO'].map(function (v) { return '<option' + (x.sit === v ? ' selected' : '') + '>' + v + '</option>'; }).join('') + '</select>' +
              '<input data-spo="' + k + '" list="jpsl" placeholder="Soldador (opcional)" value="' + esc(x.soldador || '') + '" autocapitalize="characters"></div></div>';
          }).join('') : '<p class="empty">Nenhum suporte lançado para este dia.</p>') + '</div>' +
          '<button class="btn" id="jpsup" style="margin-top:8px;background:#5d4037;border-color:#5d4037">🔩 Digitar suportes do papel</button>' +
          '<div class="row" style="margin-top:10px"><button class="btn ghost" id="jpno">Cancelar</button><button class="btn" id="jpok">Salvar (' + ls.length + ' junta(s), ' + ls2.length + ' suporte(s))</button></div>');
        b.querySelector('#jpe').onchange = function () { A.jPapEnc = this.value; jPapel(this.value, b.querySelector('#jpd').value); };
        b.querySelector('#jpd').onchange = function () { A.jPapDia = this.value; jPapel(b.querySelector('#jpe').value, this.value); };
        b.querySelector('#jpno').onclick = closeUI;
        [].forEach.call(b.querySelectorAll('[data-jpx]'), function (x) { x.onclick = function () { ls.splice(+x.dataset.jpx, 1); tela(); }; });
        [].forEach.call(b.querySelectorAll('[data-spx]'), function (x) { x.onclick = function () { ls2.splice(+x.dataset.spx, 1); tela(); }; });
        [].forEach.call(b.querySelectorAll('[data-sps]'), function (x) { x.onchange = function () { ls2[+x.dataset.sps].sit = x.value; }; });
        [].forEach.call(b.querySelectorAll('[data-spo]'), function (x) { x.oninput = function () { ls2[+x.dataset.spo].soldador = x.value.toUpperCase(); }; });
        // suportes do papel: área + número(s) do suporte (SE-área-nº), situação P/S e nº do soldador
        b.querySelector('#jpsup').onclick = function () {
          var sc = A.sCat || { areas: {}, sup: [] }, ar = Object.keys(sc.areas).sort();
          var sd = (E.sol[enc] || []).slice().sort().slice(0, 6); while (sd.length < 6) sd.push('');
          var g = sheetUI('<h3>🔩 Suportes do papel</h3><p class="small muted" style="margin-top:0">Área e número do suporte como no caderno (SE-área-<b>nº</b>). Pode pôr vários números na mesma linha (ex.: 30-31). Soldador pode ficar em branco.</p>' +
            '<label class="f">Soldadores do dia (como no topo do papel)</label><div class="grid2">' + sd.map(function (n, i) { return '<input data-sd="' + i + '" list="jpsl" placeholder="' + (i + 1) + ' – nome" value="' + esc(n) + '" autocapitalize="characters">'; }).join('') + '</div>' +
            '<div style="overflow:auto;margin-top:10px"><table class="tbl" style="width:100%"><tr><th>Área</th><th>Nº suporte</th><th>Sit.</th><th>Sold. nº</th><th></th></tr><tbody id="sdl"></tbody></table></div>' +
            '<button class="btn ghost sm" id="sdmais" style="margin-top:6px">＋ Linha</button><p class="small" id="sdmsg" style="color:#d93025"></p>' +
            '<div class="row" style="margin-top:10px"><button class="btn ghost" id="sdno">Voltar</button><button class="btn" id="sdok">Adicionar</button></div>');
          var tb = g.querySelector('#sdl');
          var mais = function (n) { for (var k = 0; k < n; k++) { var tr = document.createElement('tr'); tr.innerHTML = '<td><select data-c="a" style="min-width:74px"><option></option>' + ar.map(function (a) { return '<option>' + a + '</option>'; }).join('') + '</select></td><td><input data-c="n" style="width:96px" placeholder="30-31"></td><td><select data-c="s" style="width:60px"><option></option><option value="PONTEADO">P</option><option value="SOLDADO">S</option></select></td><td><input data-c="o" style="width:52px"></td><td><button class="btn sm ghost" data-rm>✕</button></td>'; tb.appendChild(tr); tr.querySelector('[data-rm]').onclick = function () { this.closest('tr').remove(); }; } };
          mais(5);
          tb.addEventListener('change', function (ev) { var tr = ev.target.closest('tr'); if (ev.target.dataset.c === 'a' && tr.nextElementSibling) { var nx = tr.nextElementSibling.querySelector('[data-c="a"]'); if (!nx.value) nx.value = ev.target.value; } });
          g.querySelector('#sdmais').onclick = function () { mais(3); };
          g.querySelector('#sdno').onclick = tela;
          g.querySelector('#sdok').onclick = function () {
            var nomes = [].map.call(g.querySelectorAll('[data-sd]'), function (i) { return i.value.trim().toUpperCase(); }), erros = [], novas = [];
            [].forEach.call(tb.querySelectorAll('tr'), function (tr, k) {
              var v = function (c) { return tr.querySelector('[data-c="' + c + '"]').value.trim().toUpperCase(); };
              var a = v('a'), nn = v('n'), st = v('s'), o = v('o');
              if (!nn) return;
              var nums = nn.replace(/SE-?\d{4}-?/g, ' ').split(/[^0-9]+/).filter(String);
              if (!nums.length) return erros.push('linha ' + (k + 1) + ': número do suporte inválido');
              var mA = nn.match(/SE-?(\d{4})/); if (mA) a = a || mA[1];
              if (!a) return erros.push('linha ' + (k + 1) + ': marque a área');
              if (!st) return erros.push('linha ' + (k + 1) + ': marque a situação (P ou S)');
              var sol = o && /^\d+$/.test(o) ? nomes[+o - 1] || '' : o;
              if (o && /^\d+$/.test(o) && !sol) return erros.push('linha ' + (k + 1) + ': soldador nº ' + o + ' sem nome lá em cima');
              nums.forEach(function (n) {
                var tag = 'SE-' + a + '-' + ('000' + (+n)).slice(-4), c = sc.sup.filter(function (x) { return x.tag === tag; })[0];
                if (!c) return erros.push('linha ' + (k + 1) + ': ' + tag + ' não existe no caderno de suportes');
                novas.push({ area: c.area, doc: c.doc, rev: c.rev, fl: c.fl, tag: tag, sit: st, soldador: sol });
              });
            });
            if (erros.length) { g.querySelector('#sdmsg').innerHTML = erros.map(esc).join('<br>'); return; }
            novas.forEach(function (x) { if (!ls2.some(function (y) { return y.tag === x.tag; })) ls2.push(x); });
            ls2.sort(function (x, y) { return x.tag < y.tag ? -1 : 1; });
            tela();
          };
        };
        [].forEach.call(b.querySelectorAll('[data-jps]'), function (x) { x.onchange = function () { ls[+x.dataset.jps].sit = x.value; }; });
        [].forEach.call(b.querySelectorAll('[data-jpo]'), function (x) { x.oninput = function () { ls[+x.dataset.jpo].soldador = x.value.toUpperCase(); }; });
        // digitação na mesma ordem do formulário de papel: área, folha, junta, situação, nº do soldador
        b.querySelector('#jpdig').onclick = function () {
          var sd = (E.sol[enc] || []).slice().sort().slice(0, 6); while (sd.length < 6) sd.push('');
          var nl = 0;
          var g = sheetUI('<h3>⌨️ Digitar do formulário</h3><p class="small muted" style="margin-top:0">Copie as linhas do papel. Área, folha e junta são conferidas com os mapas. Pode pôr mais de uma folha ou junta na mesma linha (ex.: FL 28-14, juntas 20-21-22). Se marcaram P e R juntos, escolha P+R. Soldador pode ficar em branco.</p>' +
            '<label class="f">Soldadores do dia (como no topo do papel)</label><div class="grid2">' + sd.map(function (n, i) { return '<input data-sd="' + i + '" list="jpsl" placeholder="' + (i + 1) + ' – nome" value="' + esc(n) + '" autocapitalize="characters">'; }).join('') + '</div>' +
            '<div style="overflow:auto;margin-top:10px"><table class="tbl" style="width:100%"><tr><th>Área</th><th>FL</th><th>Junta</th><th>Sit.</th><th>Sold. nº</th><th></th></tr><tbody id="jdl"></tbody></table></div>' +
            '<button class="btn ghost sm" id="jdmais" style="margin-top:6px">＋ Linha</button><p class="small" id="jdmsg" style="color:#d93025"></p>' +
            '<div class="row" style="margin-top:10px"><button class="btn ghost" id="jdno">Voltar</button><button class="btn" id="jdok">Adicionar</button></div>');
          var tb = g.querySelector('#jdl');
          var mais = function (n) { for (var k = 0; k < n; k++) { nl++; var tr = document.createElement('tr'); tr.innerHTML = '<td><select data-c="a" style="min-width:74px"><option></option><option>1011</option><option>1015</option><option>1026</option><option>2050</option></select></td><td><input data-c="f" style="width:64px" placeholder="28-14"></td><td><input data-c="j" style="width:84px" placeholder="20-21-22" autocapitalize="characters"></td><td><select data-c="s" style="width:64px"><option></option><option value="PONTEADA">P</option><option value="RAIZ">R</option><option value="SOLDADA">S</option><option value="RAIZ">P+R</option><option value="SOLDADA">R+S</option><option value="SOLDADA">P+R+S</option></select></td><td><input data-c="n" inputmode="numeric" style="width:46px"></td><td><button class="btn sm ghost" data-rm>✕</button></td>'; tb.appendChild(tr); tr.querySelector('[data-rm]').onclick = function () { this.closest('tr').remove(); }; } };
          mais(8);
          // a área repete a da linha de cima para agilizar
          tb.addEventListener('change', function (ev) { var tr = ev.target.closest('tr'); if (ev.target.dataset.c === 'a' && tr.nextElementSibling) { var nx = tr.nextElementSibling.querySelector('[data-c="a"]'); if (!nx.value) nx.value = ev.target.value; } });
          g.querySelector('#jdmais').onclick = function () { mais(4); };
          g.querySelector('#jdno').onclick = tela;
          g.querySelector('#jdok').onclick = function () {
            var nomes = [].map.call(g.querySelectorAll('[data-sd]'), function (i) { return i.value.trim().toUpperCase(); }), erros = [], novas = [];
            [].forEach.call(tb.querySelectorAll('tr'), function (tr, k) {
              var v = function (c) { return tr.querySelector('[data-c="' + c + '"]').value.trim().toUpperCase(); };
              var a = v('a'), f = v('f'), j = v('j'), st = v('s'), n = v('n');
              if (!f && !j) return; // linha vazia (a área pode ter vindo copiada da linha de cima)
              if (!a) return erros.push('linha ' + (k + 1) + ': marque a área');
              // várias folhas e/ou várias juntas na mesma linha do papel: "28-14" e "20-21-22"
              var parte = function (t) { return t.split(/[\s,;\/\-–]+|\bE\b/).map(function (x) { return x.trim(); }).filter(String); };
              var fls = parte(f.replace(/FL/g, ' ')).map(function (x) { return 'FL' + ('0' + x).slice(-2); }), jts = parte(j);
              if (!fls.length || !jts.length) return erros.push('linha ' + (k + 1) + ': falta folha ou junta');
              var isos = [];
              fls.forEach(function (fl) { var iso = A.jCat.isos.filter(function (i) { return i.area === a && i.fl === fl; })[0]; if (iso) isos.push(iso); else erros.push('linha ' + (k + 1) + ': área ' + a + ' ' + fl + ' não existe nos mapas'); });
              var sol = n && /^\d+$/.test(n) ? nomes[+n - 1] || '' : n;
              if (n && /^\d+$/.test(n) && !sol) return erros.push('linha ' + (k + 1) + ': soldador nº ' + n + ' sem nome lá em cima');
              jts.forEach(function (jt) {
                var jj = /^\d[A-Z]?$/.test(jt) ? '0' + jt : jt, achou = 0;
                isos.forEach(function (iso) {
                  var jr = iso.j.filter(function (x) { return x[0] === jt || x[0] === jj; })[0];
                  if (jr) { achou++; novas.push({ area: a, doc: iso.doc, rev: iso.rev, fl: iso.fl, linha: iso.linha, diam: iso.diam, junta: jr[0], sit: st, soldador: sol }); }
                });
                if (isos.length && !achou) erros.push('linha ' + (k + 1) + ': junta ' + jt + ' não existe na ' + a + ' ' + isos.map(function (i) { return i.fl; }).join(' / '));
              });
            });
            if (erros.length) { g.querySelector('#jdmsg').innerHTML = erros.map(esc).join('<br>'); return; }
            novas.forEach(function (x) { if (!ls.some(function (y) { return y.area === x.area && y.fl === x.fl && y.junta === x.junta; })) ls.push(x); });
            tela();
          };
        };
        b.querySelector('#jpadd').onclick = function () {
          jIsoBusca(A.jCat, function (iso) {
            if (!iso) return tela();
            var ja = {}; ls.forEach(function (x) { if (x.area === iso.area && x.fl === iso.fl) ja[x.junta] = 1; });
            var sel = {}, ord = iso.j.map(function (x) { return x[0]; }).sort(function (a, c) { return (parseInt(a, 10) - parseInt(c, 10)) || (a < c ? -1 : 1); });
            var g = sheetUI('<h3>Área ' + iso.area + ' · ' + iso.fl + '</h3><p class="small muted" style="margin:-4px 0 8px">' + esc(iso.linha) + ' · Ø ' + String(iso.diam).replace('.', ',') + '" · marque as juntas que vieram no papel</p><div id="jpg" style="display:grid;grid-template-columns:repeat(auto-fill,minmax(58px,1fr));gap:6px"></div>' +
              '<label class="f">Situação para as marcadas</label><select id="jpgs"><option value="">(escolher depois)</option><option>PONTEADA</option><option>RAIZ</option><option selected>SOLDADA</option></select>' +
              '<label class="f">Soldador para as marcadas</label><input id="jpgo" list="jpsl2" autocapitalize="characters"><datalist id="jpsl2">' + Object.keys(sold).sort().map(function (n) { return '<option value="' + esc(n) + '">'; }).join('') + '</datalist>' +
              '<div class="row" style="margin-top:10px"><button class="btn ghost" id="jpgno">Voltar</button><button class="btn" id="jpgok">Adicionar</button></div>');
            var des = function () {
              g.querySelector('#jpg').innerHTML = ord.map(function (j) {
                var st = jStatusAdm(iso, j), c = st === 'SOLDADA' ? '#1e8e3e' : st === 'RAIZ' ? '#f9a825' : st === 'PONTEADA' ? '#1565c0' : '#fff';
                return '<button data-jg="' + esc(j) + '" style="height:46px;border-radius:12px;font-weight:800;border:3px solid ' + (sel[j] ? '#ff6d00' : c === '#fff' ? '#0b2a5b' : c) + ';background:' + c + ';color:' + (c === '#fff' || c === '#f9a825' ? '#0b2a5b' : '#fff') + ';' + (ja[j] ? 'opacity:.35' : '') + '">' + esc(j) + (sel[j] ? ' ✓' : '') + '</button>';
              }).join('');
              [].forEach.call(g.querySelectorAll('[data-jg]'), function (bt) { bt.onclick = function () { var j = bt.dataset.jg; if (ja[j]) return; if (sel[j]) delete sel[j]; else sel[j] = 1; des(); }; });
            };
            des();
            g.querySelector('#jpgno').onclick = tela;
            g.querySelector('#jpgok').onclick = function () {
              var s = g.querySelector('#jpgs').value, o = g.querySelector('#jpgo').value.trim().toUpperCase();
              ord.filter(function (j) { return sel[j]; }).forEach(function (j) { ls.push({ area: iso.area, doc: iso.doc, rev: iso.rev, fl: iso.fl, linha: iso.linha, diam: iso.diam, junta: j, sit: s, soldador: o }); });
              tela();
            };
          }, 'Isométrico das juntas do papel');
        };
        b.querySelector('#jpok').onclick = function () {
          var e2 = b.querySelector('#jpe').value, d2 = b.querySelector('#jpd').value;
          var falta = ls.filter(function (x) { return !x.sit; }).map(function (x) { return x.junta; }).concat(ls2.filter(function (x) { return !x.sit; }).map(function (x) { return x.tag; })); // soldador pode ficar em branco
          if (falta.length) return done('Falta a situação nas juntas: ' + falta.join(', '));
          if (!d2) return done('Informe o dia');
          busy('Salvando…');
          api('admin_junPapel', { enc: e2, date: d2, juntas: ls, suportes: ls2 }, 120000).then(function (r) { A.jPapEnc = e2; A.jPapDia = d2; closeUI(); done('Juntas do papel salvas ✓ (' + r.n + ')' + (r.ns ? ' · ' + r.ns + ' suporte(s)' : '')); juntas(); }).catch(function (e) { done('Erro: ' + e.message); });
        };
      };
      tela();
    }).catch(function (e) { done('Erro: ' + e.message); });
  }
  function fmtN(v) { return (Math.round((v || 0) * 10) / 10).toString().replace('.', ','); }
  function jChave(a, fl, j) { return a + '|' + fl + '|' + j; }
  // situação mais avançada de cada junta lançada no app (com a data em que chegou a ela)
  function jMelhor(all) {
    var rk = { PONTEADA: 1, RAIZ: 2, SOLDADA: 3 }, o = {};
    all.forEach(function (j) { var k = jChave(j.area, j.fl, j.junta), a = o[k]; if (!a || (rk[j.sit] || 0) > (rk[a.sit] || 0) || ((rk[j.sit] || 0) === (rk[a.sit] || 0) && j.date < a.date)) o[k] = j; });
    return o;
  }
  function jAvanco(cat, all) {
    var m = jMelhor(all);
    return cat.isos.map(function (i) {
      var r = { area: i.area, fl: i.fl, linha: i.linha, diam: i.diam, doc: i.doc, rev: i.rev, tot: i.j.length, sol: 0, raiz: 0, pont: 0, q: 0, pol: 0, polTot: i.j.length * i.diam };
      i.j.forEach(function (x) {
        var a = m[jChave(i.area, i.fl, x[0])], q = x[3].charAt(0) === 'V';
        if (q) r.q++;
        if (q || (a && a.sit === 'SOLDADA')) { r.sol++; r.pol += i.diam; } else if (a && a.sit === 'RAIZ') r.raiz++; else if (a && a.sit === 'PONTEADA') r.pont++;
      });
      return r;
    });
  }
  // 🔩 suportes: avanço por área (unidade) e lançamentos do período
  function supCard() {
    var el = document.getElementById('jsup'); if (!el) return;
    var cat = A.sCat || { areas: {}, sup: [] }, all = A.sAll || [], RK = { PONTEADO: 1, SOLDADO: 2 }, melhor = {};
    all.forEach(function (j) { var a = melhor[j.tag]; if (!a || (RK[j.sit] || 0) > (RK[a.sit] || 0)) melhor[j.tag] = j; });
    var per = all.filter(function (j) { return j.date >= A.jDe && j.date <= A.jAte; });
    el.innerHTML = '<div style="overflow:auto"><table class="tbl" style="width:100%;font-size:13px"><tr><th>Área</th><th>Caderno</th><th>Suportes</th><th>Soldados</th><th>Ponteados</th><th>Pendentes</th><th>%</th></tr>' +
      Object.keys(cat.areas).sort().map(function (a) {
        var ls = cat.sup.filter(function (x) { return x.area === a; }), so = 0, po = 0;
        ls.forEach(function (x) { var m = melhor[x.tag]; if (m && m.sit === 'SOLDADO') so++; else if (m && m.sit === 'PONTEADO') po++; });
        return '<tr><td><b>' + a + '</b> ' + esc(cat.areas[a]) + '</td><td style="font-size:11px">' + esc((ls[0] || {}).doc || '') + ' ' + esc((ls[0] || {}).rev || '') + '</td><td>' + ls.length + '</td><td>' + so + '</td><td>' + po + '</td><td>' + (ls.length - so - po) + '</td><td><b>' + (ls.length ? Math.round(so / ls.length * 100) : 0) + '%</b></td></tr>';
      }).join('') + '</table></div>' +
      (per.length ? '<p style="margin:10px 0 6px"><b>' + per.length + ' lançamento(s) no período</b></p><div style="max-height:260px;overflow:auto"><table class="tbl" style="width:100%;font-size:13px"><tr><th>Data</th><th>Encarregado</th><th>Suporte</th><th>Situação</th><th>Soldador</th></tr>' +
        per.slice().sort(function (a, b) { return (b.date + a.tag).localeCompare(a.date + b.tag); }).map(function (j) { return '<tr><td>' + br(j.date).slice(0, 5) + '</td><td>' + (j.num === 'PAPEL' ? '📝 ' : '') + esc(j.enc.split(' ')[0]) + '</td><td>' + esc(j.tag) + '</td><td>' + esc(j.sit) + '</td><td>' + esc(j.soldador || '') + '</td></tr>'; }).join('') + '</table></div>'
        : '<p class="empty" style="margin-top:8px">Nenhum suporte lançado no período.</p>');
  }
  function jXlsx(per, sper) {
    busy('Montando planilha…');
    loadScript('jszip.min.js').then(function () { return loadScript('xlsxw.js'); }).then(function () {
      var rows = [['DATA', 'Nº RDA', 'ORIGEM', 'ENCARREGADO', 'DISCIPLINA', 'ÁREA', 'ISOMÉTRICO', 'REV', 'FOLHA', 'LINHA', 'DIÂMETRO (pol)', 'JUNTA', 'SITUAÇÃO', 'SOLDADOR', 'FOTOS']];
      per.slice().sort(function (a, b) { return (a.date + a.area + a.fl + a.junta).localeCompare(b.date + b.area + b.fl + b.junta); }).forEach(function (j) { rows.push([br(j.date), j.num === 'PAPEL' ? '' : j.num, j.num === 'PAPEL' ? 'PAPEL' : 'APP', j.enc, j.disc, j.area, j.doc, j.rev, j.fl, j.linha, j.diam, j.junta, j.sit, j.soldador, j.fotos]); });
      var rs = [['DATA', 'Nº RDA', 'ORIGEM', 'ENCARREGADO', 'ÁREA', 'CADERNO', 'REV', 'FOLHA DO CADERNO', 'SUPORTE', 'SITUAÇÃO', 'SOLDADOR']];
      (sper || []).slice().sort(function (a, b) { return (a.date + a.tag).localeCompare(b.date + b.tag); }).forEach(function (j) { rs.push([br(j.date), j.num === 'PAPEL' ? '' : j.num, j.num === 'PAPEL' ? 'PAPEL' : 'APP', j.enc, j.area, j.doc, j.rev, j.fl, j.tag, j.sit, j.soldador || '']); });
      return window.makeXlsx([{ name: 'Juntas', rows: rows }, { name: 'Suportes', rows: rs }]).then(function (blob) { download(blob, A.jDe + ' a ' + A.jAte + ' - Solda de juntas e suportes.xlsx'); done('Planilha pronta ✓ (' + per.length + ' juntas, ' + (sper || []).length + ' suportes)'); });
    }).catch(function (e) { done('Erro: ' + e.message); });
  }
  function jAvXlsx(cat, av) {
    busy('Montando planilha…');
    loadScript('jszip.min.js').then(function () { return loadScript('xlsxw.js'); }).then(function () {
      var rows = [['ÁREA', 'NOME DA ÁREA', 'ISOMÉTRICO', 'REV', 'FOLHA', 'LINHA', 'Ø (pol)', 'JUNTAS', 'SOLDADAS', 'SOLDADAS NO MAPA DA QUALIDADE', 'RAIZ', 'PONTEADAS', 'PENDENTES', '% SOLDADO', 'POL SOLDADAS', 'POL TOTAL']];
      av.forEach(function (r) { rows.push([r.area, cat.areas[r.area] || '', r.doc, r.rev, r.fl, r.linha, r.diam, r.tot, r.sol, r.q, r.raiz, r.pont, r.tot - r.sol - r.raiz - r.pont, Math.round(r.sol / r.tot * 1000) / 10, r.pol, r.polTot]); });
      var lin = {}; av.forEach(function (r) { var k = r.area + '|' + r.linha; var l = lin[k] = lin[k] || [r.area, r.linha, 0, 0, 0, 0, 0, 0]; l[2] += r.tot; l[3] += r.sol; l[4] += r.raiz; l[5] += r.pont; l[6] += r.pol; l[7] += r.polTot; });
      var rl = [['ÁREA', 'LINHA', 'JUNTAS', 'SOLDADAS', 'RAIZ', 'PONTEADAS', 'POL SOLDADAS', 'POL TOTAL', '% SOLDADO']].concat(Object.keys(lin).map(function (k) { var l = lin[k]; return l.concat([Math.round(l[3] / l[2] * 1000) / 10]); }));
      return window.makeXlsx([{ name: 'Por folha', rows: rows }, { name: 'Por linha', rows: rl }]).then(function (blob) { download(blob, today() + ' - Avanco de solda de juntas.xlsx'); done('Planilha pronta ✓'); });
    }).catch(function (e) { done('Erro: ' + e.message); });
  }
  // baixa o mapa da área e pinta as juntas lançadas no app (situação + data)
  function jMapa(area) {
    busy('Baixando o mapa da área ' + area + '…');
    Promise.all([loadScript('pdf-lib.min.js'), api('admin_mapaGet', { area: area }, 300000)]).then(function (x) {
      busy('Marcando as juntas…');
      var L = window.PDFLib, raw = Uint8Array.from(atob(x[1].data), function (c) { return c.charCodeAt(0); });
      return L.PDFDocument.load(raw).then(function (pdf) {
        return Promise.all([pdf.embedFont(L.StandardFonts.HelveticaBold), pdf.embedFont(L.StandardFonts.Helvetica)]).then(function (fs) {
          var fb = fs[0], fn = fs[1], m = jMelhor(A.jAll || []), pages = pdf.getPages(), marcadas = 0;
          A.jCat.isos.filter(function (i) { return i.area === area; }).forEach(function (iso) {
            var pg = pages[iso.pg]; if (!pg) return;
            var n = 0;
            iso.j.forEach(function (jj) {
              var a = m[jChave(area, iso.fl, jj[0])]; if (!a) return;
              var c = SITC[a.sit] || [120, 120, 120], cx = jj[1], cy = jj[2], r = 17;
              pg.drawCircle({ x: cx, y: cy, size: r, color: L.rgb(c[0] / 255, c[1] / 255, c[2] / 255), borderColor: L.rgb(1, 0.43, 0), borderWidth: 3 });
              var tw = fb.widthOfTextAtSize(jj[0], 13);
              pg.drawText(jj[0], { x: cx - tw / 2, y: cy - 4.5, size: 13, font: fb, color: a.sit === 'RAIZ' ? L.rgb(0, 0, 0) : L.rgb(1, 1, 1) });
              var lab = br(a.date).slice(0, 5) + ' ' + (a.sit === 'SOLDADA' ? 'SOLD.' : a.sit === 'RAIZ' ? 'RAIZ' : 'PONT.'), lw = fb.widthOfTextAtSize(lab, 8.5);
              pg.drawRectangle({ x: cx - lw / 2 - 2, y: cy - r - 13, width: lw + 4, height: 11, color: L.rgb(1, 1, 1), borderColor: L.rgb(1, 0.43, 0), borderWidth: 0.8 });
              pg.drawText(lab, { x: cx - lw / 2, y: cy - r - 10.5, size: 8.5, font: fb, color: L.rgb(0.75, 0.2, 0) });
              n++; marcadas++;
            });
            // legenda do app no rodapé da folha
            var lx = 150, ly = pg.getHeight() - 78;
            pg.drawRectangle({ x: lx, y: ly, width: 455, height: 40, color: L.rgb(1, 1, 1), borderColor: L.rgb(1, 0.43, 0), borderWidth: 1.2 });
            pg.drawText('LANÇAMENTOS DO APP RDA (até ' + br(today()) + ') – ' + n + ' junta(s) nesta folha', { x: lx + 8, y: ly + 26, size: 9, font: fb, color: L.rgb(0.75, 0.2, 0) });
            [['SOLDADA', 'Soldada'], ['RAIZ', 'Raiz'], ['PONTEADA', 'Ponteada']].forEach(function (s, i) {
              var c = SITC[s[0]], x0 = lx + 14 + i * 95;
              pg.drawCircle({ x: x0, y: ly + 11, size: 6, color: L.rgb(c[0] / 255, c[1] / 255, c[2] / 255), borderColor: L.rgb(1, 0.43, 0), borderWidth: 1.5 });
              pg.drawText(s[1], { x: x0 + 10, y: ly + 8, size: 8.5, font: fn, color: L.rgb(0, 0, 0) });
            });
            pg.drawText('Borda laranja + data = lançado no RDA', { x: lx + 290, y: ly + 8, size: 8, font: fn, color: L.rgb(0.3, 0.3, 0.3) });
          });
          return pdf.save().then(function (bytes) {
            download(new Blob([bytes], { type: 'application/pdf' }), 'Area ' + area + ' - Mapa de juntas marcado - ' + today() + '.pdf');
            done('Mapa pronto ✓ (' + marcadas + ' junta(s) marcada(s))');
          });
        });
      });
    }).catch(function (e) { done('Erro: ' + e.message); });
  }

  /* ---------- envio automático das escalas ao RH (e-mail com [RDA-RH]) ---------- */
  function heRh() {
    var box = document.getElementById('herh'); if (!box) return;
    api('admin_rhCfg', {}).then(function (j) {
      var c = j.cfg || {}, u = j.ultimos || {};
      var ult = Object.keys(u).sort().reverse().slice(0, 5).map(function (d) { var x = u[d]; return '<li>' + br(d) + ': <b>' + x.pessoas + '</b> pessoa(s), ' + x.pdfs + ' PDF(s) – enviado em ' + esc(String(x.em).slice(8, 10) + '/' + String(x.em).slice(5, 7) + ' ' + String(x.em).slice(11)) + '</li>'; }).join('');
      var hs = ''; for (var h = 6; h <= 22; h++) hs += '<option value="' + h + '"' + (Number(c.hora || 14) === h ? ' selected' : '') + '>' + h + 'h</option>';
      box.innerHTML = '<div class="card"><div class="card-h"><h2>📧 Envio ao RH</h2></div>' +
        '<div class="small">Todo dia, no horário escolhido, o sistema manda um e-mail para o endereço abaixo com o assunto começando por <b>[RDA-RH]</b>: um PDF da escala de cada encarregado (só colaboradores operacionais aprovados) e a lista nominal em Excel. A sua regra do Outlook repassa ao RH. Se algo mudar depois do envio, vai de novo como <b>(atualização)</b>.</div>' +
        '<label class="chk" style="display:flex;gap:8px;align-items:center;margin-top:10px"><input type="checkbox" id="rhat"' + (c.ativo ? ' checked' : '') + '> Envio automático ligado</label>' +
        '<div class="row" style="align-items:end"><div style="flex:2"><label class="f">Enviar para (seu e-mail Parex)</label><input type="email" id="rhpara" value="' + esc(c.para || '') + '" placeholder="seu.email@parex.com.br"></div><div style="flex:1"><label class="f">Horário</label><select id="rhh">' + hs + '</select></div></div>' +
        '<div class="row" style="margin-top:10px"><button class="btn" id="rhsalva">Salvar</button><button class="btn ghost" id="rhenv">Enviar agora (dia ' + br(A.heDate).slice(0, 5) + ')</button></div>' +
        (ult ? '<div class="small" style="margin-top:10px"><b>Últimos envios</b><ul style="margin:4px 0 0 18px;padding:0">' + ult + '</ul></div>' : '<div class="small" style="margin-top:10px">Nenhum envio ainda.</div>') + '</div>';
      document.getElementById('rhsalva').onclick = function () {
        busy('Salvando…');
        api('admin_rhCfg', { cfg: { ativo: document.getElementById('rhat').checked, para: document.getElementById('rhpara').value, hora: document.getElementById('rhh').value } }).then(function () { done('Salvo'); heRh(); }).catch(function (e) { done(e.message); });
      };
      document.getElementById('rhenv').onclick = function () {
        if (!confirm('Enviar agora o e-mail [RDA-RH] do dia ' + br(A.heDate) + ' com as escalas aprovadas?')) return;
        busy('Gerando PDFs e enviando…');
        api('admin_rhEnviar', { date: A.heDate }, 180000).then(function (r) { done('Enviado: ' + r.pessoas + ' pessoa(s), ' + r.pdfs + ' PDF(s)'); heRh(); }).catch(function (e) { done(e.message); });
      };
    }).catch(function (e) { box.innerHTML = '<div class="card small">Envio ao RH: ' + esc(e.message) + '</div>'; });
  }
  /* ---------- Horas extras: aprovação e documentos ---------- */
  // lista nominal de hora extra em Excel (uma linha por pessoa)
  function heXlsx(pedidos, arquivo, aba) {
    busy('Montando planilha…');
    loadScript('jszip.min.js').then(function () { return loadScript('xlsxw.js'); }).then(function () {
      var ps = pedidos.slice().sort(function (a, b) { return (a.date + (a.disciplina || '') + a.enc).localeCompare(b.date + (b.disciplina || '') + b.enc); });
      var rows = [['ITEM', 'DATA', 'TIPO', 'CHAPA', 'NOME', 'FUNÇÃO', 'TIPO MO', 'ENCARREGADO (LÍDER)', 'DISCIPLINA', 'INÍCIO', 'TÉRMINO', 'ÁREA', 'ATIVIDADE', 'EQUIPE', 'STATUS', 'PEDIDO NO PRAZO', 'OBS. DA ADMINISTRAÇÃO', 'ID DO PEDIDO']], i = 0, res = {};
      ps.forEach(function (h) {
        var daEquipe = {}; (h.equipe || []).forEach(function (x) { daEquipe[x.chapa] = 1; });
        (h.pessoas || []).forEach(function (x) {
          i++; res[h.status || 'PENDENTE'] = (res[h.status || 'PENDENTE'] || 0) + 1;
          rows.push([i, br(h.date), h.tipo || '', x.chapa, x.nome, x.funcao || '', x.mo || '', h.curto || h.enc, h.disciplina || '', x.ini || h.ini || '', x.fim || h.fim || '', h.area || '', h.motivo || '',
            (h.equipe && h.equipe.length && !daEquipe[x.chapa]) ? 'Adicionado (fora da equipe)' : 'Própria equipe', h.status || 'PENDENTE', h.noPrazo === false ? 'NÃO' : 'SIM', h.obsAdmin || '', h.id || '']);
        });
      });
      var resumo = [['STATUS', 'PESSOAS']].concat(Object.keys(res).map(function (k) { return [k, res[k]]; })).concat([['TOTAL', i]]);
      return window.makeXlsx([{ name: aba, rows: rows }, { name: 'Resumo', rows: resumo }]).then(function (blob) { download(blob, arquivo); done('Planilha pronta ✓ (' + i + ' pessoas)'); });
    }).catch(function (e) { done('Erro: ' + e.message); });
  }

  // a administração corrige um pedido de hora extra já enviado; o encarregado recebe a notificação com o que mudou
  function heEditar(x) {
    var pes = {}, ordem = [];
    var add = function (p) { var k = String(p.chapa); if (!pes[k]) { pes[k] = { chapa: p.chapa, nome: p.nome, funcao: p.funcao || '', mo: p.mo || '' }; ordem.push(k); } };
    (x.pessoas || []).forEach(add); (x.equipe || []).forEach(add);
    var sel = {}; (x.pessoas || []).forEach(function (p) { sel[String(p.chapa)] = true; });
    var b = sheetUI((x.novo ? '<h3>＋ Lançar escala / extensão</h3><p class="small muted">Para o pessoal do escritório (ADM) ou qualquer equipe. Entra nas listas, nos PDFs e na planilha como os pedidos do app.</p>' +
        '<label class="f">Responsável / setor</label><input id="ed_enc" list="ed_encl" value="' + esc(x.enc) + '" autocapitalize="characters"><datalist id="ed_encl">' + (A.encNomes || []).map(function (n) { return '<option value="' + esc(n) + '">'; }).join('') + '</datalist>' +
        '<label class="f">Situação</label><select id="ed_st"><option value="APROVADO">Já aprovado</option><option value="PENDENTE">Pendente (aprovar depois)</option></select>'
      : '<h3>✏️ Corrigir hora extra</h3><p class="small muted">' + esc(x.enc) + ' · pedido em ' + esc(String(x.pedidoEm || '').slice(0, 16)) + '. O encarregado recebe uma notificação com o que mudou. A situação (aprovado/pendente) não muda.</p>') +
      '<div class="grid2"><div><label class="f">Data da atividade</label><input type="date" id="ed_d" value="' + esc(x.date) + '"></div><div><label class="f">Tipo</label><select id="ed_t"><option value="EXTENSÃO"' + (x.tipo !== 'ESCALA' ? ' selected' : '') + '>Extensão de horário</option><option value="ESCALA"' + (x.tipo === 'ESCALA' ? ' selected' : '') + '>Escala (dia não útil)</option></select></div></div>' +
      '<div class="grid2"><div><label class="f">Início</label><input type="time" id="ed_i" value="' + esc(x.ini || '') + '"></div><div><label class="f">Término</label><input type="time" id="ed_f" value="' + esc(x.fim || '') + '"></div></div>' +
      '<div class="grid2"><div><label class="f">Turno</label><select id="ed_tu"><option' + (x.turno !== 'NOTURNO' ? ' selected' : '') + '>DIURNO</option><option' + (x.turno === 'NOTURNO' ? ' selected' : '') + '>NOTURNO</option></select></div><div><label class="f">Área</label><input id="ed_a" value="' + esc(x.area || '') + '"></div></div>' +
      '<label class="f">Atividade</label><textarea id="ed_m" rows="3">' + esc(x.motivo || '') + '</textarea>' +
      '<label class="f">Pessoas (<span id="ed_n"></span>)</label><div id="ed_p" style="max-height:34vh;overflow:auto"></div>' +
      '<input id="ed_q" placeholder="＋ Adicionar outra pessoa (nome ou chapa)" style="margin-top:6px"><div id="ed_r"></div>' +
      (x.novo ? '' : '<label class="f">Recado para o encarregado (opcional)</label><input id="ed_msg" placeholder="Ex.: estava com a data de hoje, era para amanhã">') +
      '<button class="btn block" id="ed_ok" style="margin-top:12px">' + (x.novo ? 'Lançar' : 'Salvar correção e avisar o encarregado') + '</button><button class="btn block ghost" id="ed_no" style="margin-top:8px">Cancelar</button>');
    if (x.novo) b.querySelector('#ed_t').onchange = function () { var esc2 = this.value === 'ESCALA'; b.querySelector('#ed_i').value = esc2 ? '06:30' : '16:30'; b.querySelector('#ed_f').value = esc2 ? '15:30' : '18:30'; };
    var desenha = function () {
      b.querySelector('#ed_p').innerHTML = ordem.map(function (k) { var p = pes[k]; return '<label class="person" style="cursor:pointer;padding:5px 0"><input type="checkbox" data-pc="' + esc(k) + '"' + (sel[k] ? ' checked' : '') + ' style="width:24px;height:24px;min-height:0;flex:0 0 24px"><div class="pinfo"><b style="font-size:14px">' + esc(p.nome) + '</b><small>' + esc(k + ' · ' + p.funcao) + '</small></div></label>'; }).join('');
      b.querySelector('#ed_n').textContent = Object.keys(sel).filter(function (k) { return sel[k]; }).length + ' marcada(s)';
      [].forEach.call(b.querySelectorAll('[data-pc]'), function (c) { c.onchange = function () { sel[c.dataset.pc] = c.checked; b.querySelector('#ed_n').textContent = Object.keys(sel).filter(function (k) { return sel[k]; }).length + ' marcada(s)'; }; });
    };
    desenha();
    var efe = null;
    b.querySelector('#ed_q').oninput = function () {
      var q = norm(this.value), r = b.querySelector('#ed_r');
      if (q.length < 2) { r.innerHTML = ''; return; }
      var mostra = function () {
        r.innerHTML = efe.filter(function (p) { return p.enc !== 'DESLIGADO' && (norm(p.nome).indexOf(q) >= 0 || String(p.chapa).indexOf(q) === 0); }).slice(0, 8).map(function (p) { return '<div class="rdaline" data-ad="' + esc(p.chapa) + '" style="cursor:pointer"><div class="tx"><b>' + esc(p.nome) + '</b><small>' + esc(p.chapa + ' · ' + (p.funcao || '') + ' · ' + (p.enc || '')) + '</small></div><span class="link">＋</span></div>'; }).join('') || '<p class="small muted">Ninguém encontrado</p>';
        [].forEach.call(r.querySelectorAll('[data-ad]'), function (d) { d.onclick = function () { var p = efe.filter(function (y) { return String(y.chapa) === d.dataset.ad; })[0]; add(p); sel[String(p.chapa)] = true; b.querySelector('#ed_q').value = ''; r.innerHTML = ''; desenha(); }; });
      };
      if (efe) return mostra();
      r.innerHTML = '<p class="small muted">Carregando efetivo…</p>';
      api('admin_quadro', {}, 120000).then(function (j) { efe = j.pessoas; mostra(); }).catch(function (e) { r.innerHTML = '<p class="small muted">Erro: ' + esc(e.message) + '</p>'; });
    };
    b.querySelector('#ed_no').onclick = closeUI;
    b.querySelector('#ed_ok').onclick = function () {
      var n = { date: b.querySelector('#ed_d').value, tipo: b.querySelector('#ed_t').value, ini: b.querySelector('#ed_i').value, fim: b.querySelector('#ed_f').value, turno: b.querySelector('#ed_tu').value,
        area: b.querySelector('#ed_a').value.trim(), motivo: b.querySelector('#ed_m').value.trim(), pessoas: ordem.filter(function (k) { return sel[k]; }).map(function (k) { return pes[k]; }) };
      if (!n.date) return done('Informe a data');
      if (!n.ini || !n.fim || n.fim <= n.ini) return done('Horário inválido');
      if (!n.pessoas.length) return done('Marque pelo menos uma pessoa');
      if (x.novo) {
        var enc = b.querySelector('#ed_enc').value.trim(); if (!enc) return done('Informe o responsável');
        closeUI(); busy('Lançando…');
        return api('admin_heCreate', { enc: enc, he: n, status: b.querySelector('#ed_st').value }).then(function () { done('Lançado ✓'); A.heDate = n.date; horasExtras(); }).catch(function (e) { done('Erro: ' + e.message); });
      }
      closeUI(); busy('Salvando correção…');
      api('admin_heEdit', { id: x.id, he: n, msg: b.querySelector('#ed_msg').value.trim() }).then(function (r) {
        done(r.semMudanca ? 'Nada mudou' : 'Corrigido ✓ O encarregado foi avisado.'); A.heDate = n.date; horasExtras();
      }).catch(function (e) { done('Erro: ' + e.message); });
    };
  }

  // quadro de escalas e extensões recebidas: ✓ quando chegou (pelo app ou em papel), em branco quando não veio. Não existe "pendente".
  function heQuadro() {
    var el = document.getElementById('adm');
    A.heQDate = A.heQDate || today(); A.heQIni = A.heQIni || addDays(A.heQDate, -6);
    el.innerHTML = '<div class="card">' + periodoUI(A.heQIni, A.heQDate) +
      '<div class="row" style="margin-top:10px;flex-wrap:wrap"><button class="btn sm ghost" id="qvolta">‹ Pedidos do dia</button><button class="btn sm" id="qimg2">🖼 Imagem do quadro</button></div></div><div id="qbox"><p class="empty">Carregando…</p></div>';
    periodoBind(function () { return [A.heQIni, A.heQDate]; }, function (de, ate) { A.heQIni = de; A.heQDate = ate; }, heQuadro);
    document.getElementById('qvolta').onclick = function () { A.heView = ''; horasExtras(); };
    document.getElementById('qimg2').onclick = function () { done('Aguarde o quadro carregar'); };
    var days = diasEntre(A.heQIni, A.heQDate);
    api('admin_heList', { de: days[0], ate: days[days.length - 1] }, 120000).then(function (j) {
      var encs = (j.encs || []).slice().sort(function (a, b) { return (a.disciplina + a.nome).localeCompare(b.disciplina + b.nome); });
      var cel = function (e, d) {
        var ped = j.pedidos.filter(function (h) { return h.date === d && resolve(h.enc) === e.nome; });
        var pap = (j.papel || []).filter(function (x) { return x.date === d && x.enc === e.nome; });
        return { ped: ped, pap: pap, ok: ped.length + pap.length > 0 };
      };
      var resolve = function (n) { return n; };
      var tp = function (t) { return t === 'ESCALA' ? 'ESC' : 'EXT'; };
      var tot = 0;
      var h = '<div class="card"><div class="card-h"><h2>Escalas e extensões entregues</h2></div><div class="tablewrap"><table class="ctl"><thead><tr><th>Encarregado</th><th>Entregues</th>' + days.map(function (d) { return '<th>' + DIAS[dow(d)] + '<br>' + br(d).slice(0, 5) + '</th>'; }).join('') + '</tr></thead><tbody>';
      encs.forEach(function (e) {
        var n = 0; days.forEach(function (d) { if (cel(e, d).ok) n++; }); tot += n;
        h += '<tr><td class="nm">' + esc(e.curto || e.nome) + '<br><small class="muted">' + esc(e.disciplina) + '</small></td><td><b>' + n + '</b></td>' + days.map(function (d) {
          var c = cel(e, d), k = esc(e.nome) + '|' + d;
          if (!c.ok) return '<td data-hq="' + k + '"></td>';
          return '<td class="ok" data-hq="' + k + '" title="Entregue">✓</td>';
        }).join('') + '</tr>';
      });
      h += '</tbody></table></div><p class="small muted">✓ entregue · em branco = não entregou. Toque no dia para ver o pedido ou, se chegou em papel, marcar como entregue.</p></div>';
      document.getElementById('qbox').innerHTML = '<div class="kpis"><div><b>' + tot + '</b><small>entregues no período</small></div><div><b>' + encs.length + '</b><small>encarregados</small></div></div>' + h;
      [].forEach.call(document.querySelectorAll('[data-hq]'), function (td) {
        td.onclick = function () {
          var k = td.dataset.hq.split('|'), e = encs.filter(function (x) { return x.nome === k[0]; })[0], d = k[1], c = cel(e, d);
          var b = sheetUI('<h3>' + esc(e.curto || e.nome) + ' · ' + br(d) + '</h3>' +
            (c.ped.length ? c.ped.map(function (x) { return '<div class="rdaline"><div class="tx"><b>' + (x.tipo === 'ESCALA' ? 'Escala' : 'Extensão') + ' · ' + esc(x.ini) + ' às ' + esc(x.fim) + '</b><small>' + (x.pessoas || []).length + ' pessoa(s) · ' + esc(String(x.status || '').toLowerCase()) + ' · pelo app</small></div></div>'; }).join('') : '') +
            c.pap.map(function (x) { return '<div class="rdaline"><div class="tx"><b>✓ Entregue</b><small>marcado em ' + esc(x.em) + '</small></div><button class="btn sm danger" data-rm="' + esc(x.tipo) + '">Desmarcar</button></div>'; }).join('') +
            (c.ped.length ? '<button class="btn block ghost" id="hqver" style="margin-top:8px">Abrir os pedidos deste dia</button>' : '') +
            (!c.ok ? '<p class="small muted" style="margin-top:6px">Nada recebido pelo app neste dia. Se a escala/extensão chegou em papel:</p><button class="btn block ok" data-pp2="EXTENSÃO" style="margin-top:6px">✓ Marcar como entregue</button>' : '') +
            '<button class="btn block ghost" style="margin-top:10px" id="hqno">Fechar</button>');
          b.querySelector('#hqno').onclick = closeUI;
          var ver = b.querySelector('#hqver'); if (ver) ver.onclick = function () { closeUI(); A.heView = ''; A.heDate = d; horasExtras(); };
          var salva = function (tipo, rm) { busy('Salvando…'); api('admin_hePapel', { enc: e.nome, date: d, tipo: tipo, remove: rm }).then(function () { closeUI(); done(rm ? 'Desmarcado' : 'Recebido ✓'); heQuadro(); }).catch(function (er) { done('Erro: ' + er.message); }); };
          [].forEach.call(b.querySelectorAll('[data-pp2]'), function (x) { x.onclick = function () { salva(x.dataset.pp2, false); }; });
          [].forEach.call(b.querySelectorAll('[data-rm]'), function (x) { x.onclick = function () { salva(x.dataset.rm, true); }; });
        };
      });
      document.getElementById('qimg2').onclick = function () {
        desenhaQuadro({
          titulo: 'Escalas e extensões entregues – ' + (days.length === 1 ? DIAS_EXT[dow(days[0])] + ', ' + br(days[0]) : br(days[0]).slice(0, 5) + ' a ' + br(days[days.length - 1])),
          resumo: 'Entregues no período: ' + tot, col2: 'Entregues', days: days,
          linhas: encs.map(function (e) {
            var n = 0, cs = days.map(function (d) {
              var c = cel(e, d); if (c.ok) n++;
              if (!c.ok) return { t: '', bg: '#fff', fg: '#202124' };
              return { t: days.length === 1 ? '✓ Entregue' : '✓', bg: '#e6f4ea', fg: '#1e8e3e', bold: true };
            });
            return { nome: e.curto || e.nome, tot: String(n), totCor: n ? '#1e8e3e' : '#80868b', cells: cs };
          }),
          rodape: [], legenda: ['✓ entregue · em branco = não entregou'],
          arquivo: 'Escalas e extensoes ' + (days.length === 1 ? br(days[0]).replace(/\//g, '-') : br(days[0]).slice(0, 5).replace('/', '-') + ' a ' + br(days[days.length - 1]).replace(/\//g, '-')) + '.png'
        });
      };
    }).catch(function (e) { document.getElementById('qbox').innerHTML = '<div class="alert bad">' + esc(e.message) + '</div>'; });
  }
  // desenha um quadro (tabela encarregado × dias) numa imagem PNG para compartilhar
  function desenhaQuadro(o) {
    var S2 = 2, nmW = 250, enW = 100, one = o.days.length === 1, dW = one ? 300 : 70, rH = 40, top = 118, W = nmW + enW + dW * o.days.length + 40;
    var H = top + 34 + o.linhas.length * rH + 26 + o.rodape.length * 22 + o.legenda.length * 18 + 40;
    var cv = document.createElement('canvas'); cv.width = W * S2; cv.height = H * S2; var g = cv.getContext('2d'); g.scale(S2, S2);
    g.fillStyle = '#fff'; g.fillRect(0, 0, W, H); g.fillStyle = '#0b2a5b'; g.fillRect(0, 0, W, 64);
    g.textBaseline = 'middle'; g.fillStyle = '#fff'; g.font = 'bold 21px Arial'; g.fillText(o.titulo, 20, 25);
    g.font = '13px Arial'; g.fillText('PABH 059 25 · Projeto Almas – Britagem · gerado em ' + br(today()) + ' ' + new Date().toTimeString().slice(0, 5), 20, 48);
    g.fillStyle = '#202124'; g.font = 'bold 15px Arial'; g.fillText(o.resumo, 20, 90);
    var x0 = 20, y = top;
    var cell = function (x, y2, w, txt, bg, fg, bold, al) {
      g.fillStyle = bg; g.fillRect(x, y2, w, rH); g.strokeStyle = '#dadce0'; g.lineWidth = 1; g.strokeRect(x + .5, y2 + .5, w, rH);
      g.fillStyle = fg; g.font = (bold ? 'bold ' : '') + (txt.length > 9 && !one && al !== 'left' ? '11px' : '14px') + ' Arial'; g.textAlign = al || 'center'; g.fillText(txt, al === 'left' ? x + 10 : x + w / 2, y2 + rH / 2, w - 8); g.textAlign = 'left';
    };
    cell(x0, y, nmW, 'Encarregado', '#eef1f6', '#0b2a5b', true, 'left'); cell(x0 + nmW, y, enW, o.col2, '#eef1f6', '#0b2a5b', true);
    o.days.forEach(function (d, i) { cell(x0 + nmW + enW + i * dW, y, dW, (one ? DIAS[dow(d)] + ' ' : '') + br(d).slice(0, 5), '#eef1f6', '#0b2a5b', true); });
    y += rH;
    o.linhas.forEach(function (l) {
      cell(x0, y, nmW, l.nome, '#fff', '#202124', true, 'left'); cell(x0 + nmW, y, enW, l.tot, '#fff', l.totCor || '#202124', true);
      l.cells.forEach(function (c, i) { cell(x0 + nmW + enW + i * dW, y, dW, c.t, c.bg, c.fg, c.bold); });
      y += rH;
    });
    y += 26; g.font = '15px Arial'; g.fillStyle = '#202124';
    o.rodape.forEach(function (l) { g.fillText(l, 20, y); y += 22; });
    g.font = '12px Arial'; g.fillStyle = '#5f6368';
    o.legenda.forEach(function (l) { g.fillText(l, 20, y); y += 18; });
    cv.toBlob(function (blob) {
      if (o.cb) return o.cb(blob);
      var f = null; try { f = new File([blob], o.arquivo, { type: 'image/png' }); } catch (e) { }
      if (f && navigator.canShare && navigator.canShare({ files: [f] })) navigator.share({ files: [f], title: o.arquivo }).catch(function () { download(blob, o.arquivo); });
      else download(blob, o.arquivo);
      done('Imagem pronta ✓');
    }, 'image/png');
  }

  function horasExtras() {
    var el = document.getElementById('adm');
    A.heDate = A.heDate || addDays(today(), 1);
    if (A.heView === 'quadro') return heQuadro();
    el.innerHTML = '<div class="card"><div class="row" style="align-items:end"><div><label class="f" style="margin-top:0">Dia da hora extra</label><input type="date" id="hd" value="' + A.heDate + '"></div><button class="btn" id="hdref" style="flex:0 0 auto">Atualizar</button></div><button class="btn sm ghost" id="hequad" style="margin-top:10px">🗓 Quadro de escalas e extensões entregues</button><button class="btn sm" id="henovo2" style="margin-top:10px;margin-left:6px">＋ Lançar escala / extensão</button><div id="hepend"></div></div><div id="helst"><p class="empty">Carregando…</p></div><div id="herh"></div><div id="hecfg"></div>';
    heRh();
    document.getElementById('hd').onchange = function () { A.heDate = this.value; horasExtras(); };
    document.getElementById('hdref').onclick = horasExtras;
    document.getElementById('hequad').onclick = function () { A.heView = 'quadro'; horasExtras(); };
    document.getElementById('henovo2').onclick = function () {
      var abre = function () { heEditar({ novo: true, enc: 'ADMINISTRAÇÃO', date: A.heDate, tipo: dow(A.heDate) === 0 || dow(A.heDate) === 6 ? 'ESCALA' : 'EXTENSÃO', ini: dow(A.heDate) === 0 || dow(A.heDate) === 6 ? '06:30' : '16:30', fim: dow(A.heDate) === 0 || dow(A.heDate) === 6 ? '15:30' : '18:30', turno: 'DIURNO', pessoas: [], equipe: [] }); };
      if (A.encNomes) return abre();
      api('admin_encList').then(function (r) { A.encNomes = ['ADMINISTRAÇÃO'].concat(r.encarregados.map(function (e) { return e.nome; })); abre(); }).catch(function () { A.encNomes = ['ADMINISTRAÇÃO']; abre(); });
    };
    api('admin_heList', { de: addDays(today(), -15), ate: addDays(today(), 30) }).then(function (j) {
      var all = j.pedidos, dia = all.filter(function (h) { return h.date === A.heDate; }).sort(function (a, b) { return (a.disciplina + a.enc).localeCompare(b.disciplina + b.enc); });
      var pend = all.filter(function (h) { return h.status === 'PENDENTE' && h.date !== A.heDate; });
      var dias = {}; pend.forEach(function (h) { dias[h.date] = (dias[h.date] || 0) + 1; });
      document.getElementById('hepend').innerHTML = Object.keys(dias).length ? '<div class="alert" style="margin:12px 0 0">Aguardando sua aprovação em outros dias: ' + Object.keys(dias).sort().map(function (d) { return '<button class="link" data-gd="' + d + '">' + br(d).slice(0, 5) + ' (' + dias[d] + ')</button>'; }).join(' · ') + '</div>' : '';
      [].forEach.call(document.querySelectorAll('[data-gd]'), function (b) { b.onclick = function () { A.heDate = b.dataset.gd; horasExtras(); }; });
      var nPes = dia.reduce(function (a, h) { return a + (h.status !== 'REPROVADO' && h.status !== 'CANCELADO' ? (h.pessoas || []).length : 0); }, 0);
      var h = '<div class="kpis"><div><b>' + dia.length + '</b><small>pedidos</small></div><div><b>' + dia.filter(function (x) { return x.status === 'PENDENTE'; }).length + '</b><small>a aprovar</small></div><div><b>' + nPes + '</b><small>pessoas</small></div></div>';
      h += '<div class="card"><div class="card-h"><h2>' + DIAS_EXT[dow(A.heDate)] + ', ' + br(A.heDate) + '</h2></div>' +
        '<div class="row" style="flex-wrap:wrap;margin-bottom:8px"><button class="btn sm ok" id="apall">✓ Aprovar todos pendentes</button><button class="btn sm" id="pdfperm">📄 Permissões do dia num PDF só</button><button class="btn sm" id="zipperm">🗂 Permissões do dia em PDFs separados (.zip)</button><button class="btn sm ghost" id="pdfesc">📄 Lista nominal do dia</button><button class="btn sm ghost" id="xlsesc">📊 Lista nominal do dia (Excel)</button><button class="btn sm ghost" id="xlsper">📊 Lista nominal por período (Excel)</button></div>';
      h += dia.map(function (x) {
        var stc = x.status === 'APROVADO' ? 'background:#e8f5ec;color:#11602a' : x.status === 'REPROVADO' || x.status === 'CANCELADO' ? 'background:#fde7e5;color:#d93025' : 'background:#eef1f6;color:#0b2a5b';
        return '<div class="ativ"><div class="ah"><b>' + esc(x.enc) + '</b><span class="tag" style="' + stc + '">' + esc(x.status) + '</span></div>' +
          '<div class="small">' + esc(x.tipo === 'ESCALA' ? 'Escala (dia não útil)' : 'Extensão de horário') + ' · <b>' + esc(x.ini) + ' às ' + esc(x.fim) + '</b> · ' + (x.pessoas || []).length + ' pessoa(s)' + (x.area ? ' · ' + esc(x.area) : '') + '</div>' +
          '<div class="small muted">Pedido em ' + esc(String(x.pedidoEm || '').slice(0, 16)) + ' · ' + (x.noPrazo ? 'no prazo' : '<b style="color:var(--bad)">FORA DO PRAZO</b>') + '</div>' +
          '<div class="small" style="margin:6px 0">' + esc(x.motivo || '') + '</div><details><summary class="link">Ver pessoas</summary><div class="small">' + (x.pessoas || []).map(function (p) { return esc(p.chapa + ' – ' + p.nome + ' (' + (p.funcao || '') + ')'); }).join('<br>') + '</div></details>' +
          (x.obsAdmin ? '<div class="small muted">Obs.: ' + esc(x.obsAdmin) + '</div>' : '') +
          '<div class="row" style="margin-top:8px"><button class="btn sm ok" data-ap="' + esc(x.id) + '">Aprovar</button><button class="btn sm danger" data-rp="' + esc(x.id) + '">Reprovar</button><button class="btn sm ghost" data-pp="' + esc(x.id) + '">PDF</button><button class="btn sm ghost" data-ed="' + esc(x.id) + '">✏️ Editar</button>' + (x.status === 'APROVADO' ? '<button class="btn sm" data-cx="' + esc(x.id) + '">🌧 Não aconteceu / ajustar</button>' : '') + '</div>' +
          (x.editadoEm ? '<div class="small muted" style="margin-top:4px">✏️ Corrigido por ' + esc(x.editadoPor || 'administração') + ' em ' + esc(br(String(x.editadoEm).slice(0, 10)).slice(0, 5) + ' ' + String(x.editadoEm).slice(11, 16)) + '</div>' : '') + '</div>';
      }).join('') + (dia.length ? '' : '<p class="empty">Nenhum pedido para este dia</p>') + '</div>';
      document.getElementById('helst').innerHTML = h;
      var decide = function (ids, st) {
        var obs = st === 'REPROVADO' ? prompt('Motivo da reprovação (aparece para o encarregado):', '') : '';
        if (obs === null) return;
        busy('Salvando…');
        api('admin_heDecide', { ids: ids, status: st, obs: obs }).then(function () { done(st === 'APROVADO' ? 'Aprovado ✓' : 'Reprovado'); horasExtras(); }).catch(function (e) { done('Erro: ' + e.message); });
      };
      [].forEach.call(document.querySelectorAll('[data-ap]'), function (b) { b.onclick = function () { decide([b.dataset.ap], 'APROVADO'); }; });
      [].forEach.call(document.querySelectorAll('[data-rp]'), function (b) { b.onclick = function () { decide([b.dataset.rp], 'REPROVADO'); }; });
      // hora extra aprovada que não aconteceu (ex.: chuva): cancela, ou ajusta até que horas ficaram
      [].forEach.call(document.querySelectorAll('[data-cx]'), function (bt) {
        bt.onclick = function () {
          var x = dia.filter(function (h) { return h.id === bt.dataset.cx; })[0]; if (!x) return;
          var u = sheetUI('<h3>🌧 Hora extra não aconteceu</h3><p class="small muted">' + esc(x.enc) + ' · ' + (x.tipo === 'ESCALA' ? 'escala' : 'extensão') + ' de ' + br(x.date) + ', ' + esc(x.ini) + ' às ' + esc(x.fim) + ' · ' + (x.pessoas || []).length + ' pessoa(s). O encarregado é avisado e o horário no RDA dele se corrige sozinho (ele só precisa reenviar o RDA).</p>' +
            '<label class="f">Motivo</label><input id="cx_m" value="Chuva">' +
            '<label class="chk" style="margin-top:12px"><input type="radio" name="cx" value="C" checked> <span><b>Ninguém ficou</b> – cancelar a hora extra (sai das permissões e listas)</span></label>' +
            '<label class="chk"><input type="radio" name="cx" value="A"> <span><b>Ficaram só uma parte</b> – informe até que horas ficaram:</span></label><input type="time" id="cx_f" value="' + esc(x.fim) + '" style="max-width:180px;margin-left:34px">' +
            '<div class="row" style="margin-top:14px"><button class="btn ghost" id="cx_no">Voltar</button><button class="btn danger" id="cx_ok">Confirmar</button></div>');
          u.querySelector('#cx_f').onfocus = function () { u.querySelector('input[name=cx][value=A]').checked = true; };
          u.querySelector('#cx_no').onclick = closeUI;
          u.querySelector('#cx_ok').onclick = function () {
            var mot = u.querySelector('#cx_m').value.trim(), modo = u.querySelector('input[name=cx]:checked').value;
            if (modo === 'C') {
              closeUI(); busy('Cancelando…');
              return api('admin_heDecide', { ids: [x.id], status: 'CANCELADO', obs: mot }).then(function () { done('Hora extra cancelada ✓ O encarregado foi avisado.'); horasExtras(); }).catch(function (e) { done('Erro: ' + e.message); });
            }
            var f = u.querySelector('#cx_f').value;
            if (!f || f <= x.ini) return done('Se não ficou depois das ' + x.ini + ', use "Ninguém ficou"');
            if (f >= x.fim) return done('Informe um horário antes das ' + x.fim);
            closeUI(); busy('Ajustando…');
            api('admin_heEdit', { id: x.id, he: { date: x.date, tipo: x.tipo, ini: x.ini, fim: f, turno: x.turno, area: x.area || '', motivo: x.motivo || '', pessoas: x.pessoas || [] }, msg: 'Hora extra encerrada às ' + f + (mot ? ' (' + mot + ')' : '') }).then(function () { done('Ajustado ✓ O encarregado foi avisado.'); horasExtras(); }).catch(function (e) { done('Erro: ' + e.message); });
          };
        };
      });
      document.getElementById('apall').onclick = function () { var ids = dia.filter(function (x) { return x.status === 'PENDENTE'; }).map(function (x) { return x.id; }); if (!ids.length) return done('Nada pendente neste dia'); if (confirm('Aprovar ' + ids.length + ' pedido(s) de ' + br(A.heDate) + '?')) decide(ids, 'APROVADO'); };
      var permPdf = function (lista, nome) {
        if (!lista.length) return done('Nenhum pedido');
        busy('Gerando PDF…');
        prepPdf().then(function (logo) {
          return window.newPdfDoc().then(function (doc) {
            return lista.reduce(function (c, x) {
              return c.then(function () {
                return (x.assinaturaFileId ? api('admin_sig', { fileId: x.assinaturaFileId }).then(function (r) { return r.data; }).catch(function () { return null; }) : Promise.resolve(null))
                  .then(function (sig) { window.buildPermissaoPdf(x, { logo: logo, assinatura: sig }, doc); });
              });
            }, Promise.resolve()).then(function () { return doc.save(nome); });
          });
        }).then(function () { done('PDF pronto ✓'); }).catch(function (e) { done('Erro: ' + e.message); });
      };
      [].forEach.call(document.querySelectorAll('#helst [data-ed]'), function (b) { b.onclick = function () { heEditar(dia.filter(function (y) { return y.id === b.dataset.ed; })[0]); }; });
      [].forEach.call(document.querySelectorAll('[data-pp]'), function (b) { b.onclick = function () { var x = dia.filter(function (y) { return y.id === b.dataset.pp; })[0]; permPdf([x], A.heDate + ' - Permissão HE - ' + (x.curto || x.enc) + '.pdf'); }; });
      document.getElementById('zipperm').onclick = function () {
        var lista = dia.filter(function (x) { return x.status !== 'REPROVADO' && x.status !== 'CANCELADO'; });
        if (!lista.length) return done('Nenhum pedido');
        var arqs = [], usados = {}, i = 0;
        prepPdf().then(function (logo) {
          return lista.reduce(function (c, x) {
            return c.then(function () {
              busy('Gerando PDF ' + (++i) + ' de ' + lista.length + '…');
              return (x.assinaturaFileId ? api('admin_sig', { fileId: x.assinaturaFileId }).then(function (r) { return r.data; }).catch(function () { return null; }) : Promise.resolve(null)).then(function (sig) {
                return window.newPdfDoc().then(function (doc) {
                  window.buildPermissaoPdf(x, { logo: logo, assinatura: sig }, doc);
                  return doc.output().then(function (bytes) {
                    var nome = (x.date + ' - ' + (x.tipo === 'ESCALA' ? 'ESCALA' : 'EXTENSAO') + ' - ' + (x.curto || x.enc) + ' - ' + String(x.ini || '').replace(':', 'h') + ' a ' + String(x.fim || '').replace(':', 'h')).replace(/[\\/:*?"<>|]/g, '-');
                    var k = nome, n = 2; while (usados[k]) k = nome + ' (' + (n++) + ')'; usados[k] = 1;
                    arqs.push({ nome: k + '.pdf', dados: new Uint8Array(bytes) });
                  });
                });
              });
            });
          }, Promise.resolve());
        }).then(function () {
          download(zipStore(arqs), A.heDate + ' - Permissoes de hora extra (separadas).zip');
          done(arqs.length + ' PDFs no .zip ✓');
        }).catch(function (e) { done('Erro: ' + e.message); });
      };
      document.getElementById('pdfperm').onclick = function () { permPdf(dia.filter(function (x) { return x.status !== 'REPROVADO' && x.status !== 'CANCELADO'; }), A.heDate + ' - Permissões de hora extra.pdf'); };
      document.getElementById('xlsesc').onclick = function () {
        var ap = dia.filter(function (x) { return x.status === 'APROVADO'; });
        if (!ap.length) return done('Nenhum pedido aprovado neste dia');
        heXlsx(ap, A.heDate + ' - Lista nominal de hora extra.xlsx', 'Lista nominal ' + br(A.heDate).slice(0, 5).replace('/', '-'));
      };
      document.getElementById('xlsper').onclick = function () {
        var b = sheetUI('<h3>📊 Lista nominal por período</h3><p class="small muted">Traz todos os pedidos (aprovados, pendentes e reprovados) com a coluna Status.</p><div class="grid2"><div><label class="f">De</label><input type="date" id="pde" value="' + addDays(A.heDate, -6) + '"></div><div><label class="f">Até</label><input type="date" id="pate" value="' + A.heDate + '"></div></div><button class="btn block" id="pok" style="margin-top:12px">Baixar planilha</button><button class="btn block ghost" id="pno" style="margin-top:8px">Cancelar</button>');
        b.querySelector('#pno').onclick = closeUI;
        b.querySelector('#pok').onclick = function () {
          var de = b.querySelector('#pde').value, ate = b.querySelector('#pate').value;
          if (!de || !ate || ate < de) return done('Confira as datas');
          closeUI(); busy('Buscando pedidos…');
          api('admin_heList', { de: de, ate: ate }, 120000).then(function (r) {
            if (!r.pedidos.length) return done('Nenhum pedido no período');
            heXlsx(r.pedidos, 'Lista nominal de hora extra ' + de + ' a ' + ate + '.xlsx', 'Lista nominal');
          }).catch(function (e) { done('Erro: ' + e.message); });
        };
      };
      document.getElementById('pdfesc').onclick = function () {
        var ap = dia.filter(function (x) { return x.status === 'APROVADO'; });
        if (!ap.length) return done('Nenhum pedido aprovado neste dia');
        busy('Gerando PDF…');
        prepPdf().then(function (logo) { return window.newPdfDoc().then(function (doc) { window.buildEscalaPdf(A.heDate, ap, { logo: logo }, doc); return doc.save(A.heDate + ' - Lista nominal de hora extra.pdf'); }); })
          .then(function () { done('PDF pronto ✓'); }).catch(function (e) { done('Erro: ' + e.message); });
      };
      var c = j.config;
      document.getElementById('hecfg').innerHTML = '<div class="card"><div class="card-h"><h2>Regras</h2></div><div class="small">Prazo do pedido: até <b>' + esc(c.HE_PRAZO) + '</b> (extensão: do próprio dia; escala: do último dia útil antes) · Extensão até <b>' + esc(c.HE_SEMANA_MAX) + '</b> (seg a qui) e <b>' + esc(c.HE_SEXTA_MAX) + '</b> (sexta) · Sábado: <b>' + (c.SABADO_ESCALA === 'SIM' ? 'é escala' : 'é dia útil') + '</b> · Fora do prazo: <b>' + (c.HE_FORA_PRAZO === 'BLOQUEAR' ? 'bloqueia' : 'envia com aviso para você decidir') + '</b></div></div>';
    }).catch(function (e) { document.getElementById('helst').innerHTML = '<div class="alert bad">' + esc(e.message) + '</div>'; });
  }


  /* ---------- cadastro base ---------- */
  var CADS = [['enc', '👷 Encarregados'], ['efe', '👥 Efetivo'], ['eqp', '🚜 Equipamentos'], ['area', '📍 Áreas'], ['semeq', '🙋 Sem equipe'], ['setor', '🏢 Setores'], ['sup', '👔 Supervisores'], ['form', '📝 Formulários de campo'], ['vis', '👁 Link de consulta']];
  function cadastro() {
    var el = document.getElementById('adm');
    A.cad = A.cad || 'enc';
    el.innerHTML = '<div class="chips" style="margin:0 0 10px">' + CADS.map(function (c) { return '<button data-cad="' + c[0] + '" class="' + (A.cad === c[0] ? 'sel' : '') + '">' + c[1] + '</button>'; }).join('') + '</div><div id="cadbox"><p class="empty">Carregando…</p></div>';
    [].forEach.call(el.querySelectorAll('[data-cad]'), function (b) { b.onclick = function () { A.cad = b.dataset.cad; cadastro(); }; });
    if (A.cad === 'area') cadAreas(); else if (A.cad === 'efe') cadEfe(); else if (A.cad === 'eqp') cadEqp(); else if (A.cad === 'sup') cadSup(); else if (A.cad === 'form') cadForm(); else if (A.cad === 'vis') cadVis(); else if (A.cad === 'semeq') cadSemEq(); else if (A.cad === 'setor') cadSetor(); else cadEnc();
  }

  /* ---------- 🧰 Ferramentas e equipamentos (almoxarifado) ---------- */
  function ferramentas() {
    var el = document.getElementById('adm');
    A.ferQ = A.ferQ || '';
    el.innerHTML = '<div class="card"><div class="card-h"><h2>🧰 Ferramentas e equipamentos na obra</h2></div><p class="small muted" style="margin-top:0">Saldo do RDO de 15/12/2026 (extrato 0274) + chegadas − saídas lançadas pelo almoxarifado no app (Formulários de campo › 🧰). Quem lança é liberado em <b>Cadastro › Formulários de campo</b>.</p>' +
      '<div class="row" style="flex-wrap:wrap;gap:8px"><button class="btn ok" id="ferx">📊 Excel para o RDO</button></div><div class="search" style="margin-top:10px"><input id="ferq" placeholder="Buscar item" value="' + esc(A.ferQ) + '"></div><div id="fert" style="margin-top:8px"><p class="empty">Carregando…</p></div></div>' +
      '<div class="card"><div class="card-h"><h2>Lançamentos</h2></div><div id="ferm"><p class="empty">Carregando…</p></div></div>';
    api('admin_ferr', {}, 90000).then(function (D) {
      A.ferD = D;
      var q = norm(A.ferQ), f = function (n) { return String(Math.round((Number(n) || 0) * 100) / 100).replace('.', ','); };
      var bloco = function (g) {
        var l = D.itens.filter(function (i) { return i.g === g && (!q || norm(i.d).indexOf(q) >= 0); }).sort(function (a, b) { return a.d.localeCompare(b.d); });
        return l.length ? '<h3 style="margin:12px 0 4px">' + (g === 'EQUIPAMENTOS' ? '🚜 ' : '🔧 ') + esc(g) + ' (' + l.length + ')</h3><table class="tbl" style="width:100%;font-size:13px"><tr><th style="text-align:left">Descrição</th><th>Na obra</th></tr>' + l.map(function (i) { return '<tr><td>' + esc(i.d) + '</td><td style="text-align:center;font-weight:700;color:' + (i.t > 0 ? '#0b2a5b' : '#9aa3b2') + '">' + f(i.t) + ' ' + (i.u === 'M' ? 'm' : '') + '</td></tr>'; }).join('') + '</table>' : '';
      };
      document.getElementById('fert').innerHTML = bloco('EQUIPAMENTOS') + bloco('MÁQUINAS E FERRAMENTAS') || '<p class="empty">Nada encontrado.</p>';
      var mv = D.movs.filter(function (m) { return m.tipo !== 'SALDO'; });
      document.getElementById('ferm').innerHTML = mv.length ? '<div style="max-height:420px;overflow:auto">' + mv.map(function (m) {
        return '<div class="rdaline"><div class="tx"><b>' + br(m.date) + ' · ' + (m.tipo === 'SAIDA' ? '<span style="color:#d93025">− saída</span>' : '<span style="color:#1e8e3e">+ chegada</span>') + ' ' + f(m.q) + ' ' + (m.u === 'M' ? 'm' : 'un') + '</b><small>' + esc(m.d) + (m.obs ? ' · ' + esc(m.obs) : '') + ' · ' + esc(m.por) + ' · ' + esc(m.em) + '</small></div><button class="btn sm danger" data-ferdel="' + esc(m.id) + '">✕</button></div>';
      }).join('') + '</div>' : '<p class="empty">Nenhuma chegada ou saída lançada ainda.</p>';
      [].forEach.call(document.querySelectorAll('[data-ferdel]'), function (b) { b.onclick = function () { if (!confirm('Apagar este lançamento? O total volta a ser calculado sem ele.')) return; busy('Apagando…'); api('admin_ferrDel', { id: b.dataset.ferdel }, 60000).then(function () { done('Apagado ✓'); ferramentas(); }).catch(function (e) { done('Erro: ' + e.message); }); }; });
    }).catch(function (e) { document.getElementById('fert').innerHTML = '<div class="alert bad">' + esc(e.message) + '</div>'; });
    document.getElementById('ferq').oninput = function () { A.ferQ = this.value; clearTimeout(A.ferT); A.ferT = setTimeout(function () { ferramentas(); var i = document.getElementById('ferq'); i.focus(); i.setSelectionRange(i.value.length, i.value.length); }, 400); };
    document.getElementById('ferx').onclick = function () {
      var D = A.ferD; if (!D) return done('Aguarde carregar');
      busy('Montando planilha…');
      loadScript('jszip.min.js').then(function () { return loadScript('xlsxw.js'); }).then(function () {
        var ex = [['Equipamento', 'Grupo', 'Total', 'Unid.']];
        D.itens.slice().sort(function (a, b) { return a.d.localeCompare(b.d); }).forEach(function (i) { ex.push([i.d, i.g, Math.round(i.t * 100) / 100, i.u === 'M' ? 'm' : 'un']); });
        var mv = [['Data', 'Tipo', 'Grupo', 'Descrição', 'Quantidade', 'Unid.', 'Observação', 'Lançado por', 'Enviado em']];
        D.movs.slice().reverse().forEach(function (m) { mv.push([br(m.date), m.tipo === 'SAIDA' ? 'SAÍDA' : m.tipo === 'SALDO' ? 'SALDO INICIAL' : 'CHEGADA', m.g, m.d, m.q, m.u === 'M' ? 'm' : 'un', m.obs, m.por, m.em]); });
        return window.makeXlsx([{ name: 'Para o RDO', rows: ex, head: { titulo: 'FERRAMENTAS E EQUIPAMENTOS NA OBRA' } }, { name: 'Lançamentos', rows: mv, head: { titulo: 'CHEGADAS E SAÍDAS – ALMOXARIFADO' } }]).then(function (blob) { download(blob, today() + ' - Ferramentas e equipamentos na obra.xlsx'); done('Planilha pronta ✓'); });
      }).catch(function (e) { done('Erro: ' + e.message); });
    };
  }
  /* ----- 👁 link de consulta: quem vê o quê (entra só com o nome) ----- */
  var VIS_NOMES = { he: '⏰ Escalas e extensões', qe: '👥 Quadro de equipes', eq: '🚜 Equipamentos e frota', fe: '🧰 Ferramentas (almoxarifado)' };
  function visLink() { return location.href.replace(/admin\.html.*$/, 'consulta.html'); }
  function cadVis() {
    var box = document.getElementById('cadbox');
    api('admin_visList').then(function (r) {
      box.innerHTML = '<div class="card"><div class="card-h"><h2>👁 Link de consulta</h2><button class="btn sm" id="visnovo">＋ Pessoa</button></div><p class="small muted" style="margin-top:0">A pessoa abre o link e digita o nome. Ela só <b>vê</b> o que estiver marcado aqui; não consegue alterar nada. Atenção: quem tiver o link e souber um nome cadastrado consegue entrar.</p>' +
        '<label class="f">Link para mandar</label><div style="display:flex;gap:8px"><input id="vislink" readonly value="' + esc(visLink()) + '" style="flex:1"><button class="btn sm" id="viscp">Copiar</button></div>' +
        (r.lista.length ? r.lista.map(function (v, i) { return '<div class="rdaline" data-vis="' + i + '" style="cursor:pointer"><div class="tx"><b>' + esc(v.nome) + (v.ativo ? '' : ' <span class="tag" style="background:#fdecea;color:#b71c1c">bloqueado</span>') + '</b><small>' + (v.ver.map(function (x) { return VIS_NOMES[x]; }).join(' · ') || 'nada liberado') + '</small></div><span class="go">›</span></div>'; }).join('') : '<p class="empty">Ninguém cadastrado ainda.</p>') + '</div>';
      document.getElementById('viscp').onclick = function () { var i = document.getElementById('vislink'); i.select(); try { navigator.clipboard.writeText(i.value); } catch (e) { document.execCommand('copy'); } done('Link copiado ✓'); };
      document.getElementById('visnovo').onclick = function () { visForm(null); };
      [].forEach.call(box.querySelectorAll('[data-vis]'), function (d) { d.onclick = function () { visForm(r.lista[+d.dataset.vis]); }; });
    }).catch(function (e) { box.innerHTML = '<div class="alert bad">' + esc(e.message) + '</div>'; });
  }
  function visForm(v) {
    var novo = !v; v = v || { nome: '', ver: [], ativo: true };
    var b = sheetUI('<h3>' + (novo ? 'Nova pessoa no link de consulta' : 'Editar acesso') + '</h3><label class="f">Nome (como a pessoa vai digitar)</label><input id="vsn" value="' + esc(v.nome) + '" placeholder="Ex.: MARIA EUGENIA CORDEIRO VARGAS DE MOURA">' +
      '<label class="f">O que ela pode ver</label>' + Object.keys(VIS_NOMES).map(function (k) { return '<label class="chk" style="margin:4px 0"><input type="checkbox" data-vv="' + k + '"' + (v.ver.indexOf(k) >= 0 ? ' checked' : '') + '> ' + VIS_NOMES[k] + '</label>'; }).join('') +
      '<label class="chk" style="margin-top:10px"><input type="checkbox" id="vsa"' + (v.ativo ? ' checked' : '') + '> <b>Acesso liberado</b> (desmarque para bloquear)</label>' +
      '<button class="btn block" id="vsok" style="margin-top:12px">Salvar</button>' + (novo ? '' : '<button class="btn block danger" id="vsdel" style="margin-top:8px">Remover</button>') + '<button class="btn block ghost" id="vsno" style="margin-top:8px">Cancelar</button>');
    b.querySelector('#vsno').onclick = closeUI;
    var salva = function (rem) {
      var ver = [].filter.call(b.querySelectorAll('[data-vv]'), function (c) { return c.checked; }).map(function (c) { return c.dataset.vv; });
      if (!rem && !b.querySelector('#vsn').value.trim()) return done('Informe o nome');
      if (!rem && !ver.length) return done('Marque pelo menos uma informação');
      busy('Salvando…');
      api('admin_visSave', { orig: v.nome, v: { nome: b.querySelector('#vsn').value, ver: ver, ativo: b.querySelector('#vsa').checked }, remove: !!rem }).then(function () { closeUI(); done('Salvo ✓'); cadVis(); }).catch(function (e) { done('Erro: ' + e.message); });
    };
    b.querySelector('#vsok').onclick = function () { salva(false); };
    var bd = b.querySelector('#vsdel'); if (bd) bd.onclick = function () { if (confirm('Remover ' + v.nome + ' do link de consulta?')) salva(true); };
  }
  /* ----- 👔 acessos dos supervisores (página própria, com senha) ----- */
  function supLink() { return location.href.replace(/admin\.html.*$/, 'supervisor.html'); }
  function cadSup() {
    var box = document.getElementById('cadbox');
    api('admin_supList').then(function (r) {
      box.innerHTML = '<div class="card"><div class="card-h"><h2>👔 Página dos supervisores</h2></div><p class="small muted" style="margin-top:0">O supervisor abre o link e digita só o nome dele (como está no campo Supervisor do cadastro dos encarregados). Ele vê só os encarregados ligados a ele: equipes, RDAs, escalas, formulários e o punch list completo. Pode dar baixa no punch, mudar pessoas entre os encarregados dele, comentar os RDAs e fazer a escala/hora extra dos encarregados dele.</p>' +
        '<label class="f">Link para mandar ao supervisor</label><div style="display:flex;gap:8px"><input id="suplink" readonly value="' + esc(supLink()) + '" style="flex:1"><button class="btn sm" id="supcp">Copiar</button></div></div>' +
        '<div id="supcad"></div>';
      document.getElementById('supcp').onclick = function () { var i = document.getElementById('suplink'); i.select(); try { navigator.clipboard.writeText(i.value); } catch (e) { document.execCommand('copy'); } done('Link copiado ✓'); };
      supLideranca(r.cadastro || []);
    }).catch(cadErro);
  }
  /* liderança: quem lidera cada supervisor, cadastro próprio e equipes de cada um */
  function supLideranca(L) {
    A.supCad = L;
    var box = document.getElementById('supcad'); if (!box) return;
    var ativos = L.filter(function (s) { return s.ativo; }), inat = L.filter(function (s) { return !s.ativo; });
    var gr = {}; ativos.forEach(function (s) { var k = s.lider || ''; (gr[k] = gr[k] || []).push(s); });
    var linha = function (s) {
      var eq = s.encs.length + ' equipe(s)' + (s.setores.length ? ' · ' + s.setores.length + ' setor(es)' : '');
      return '<div class="rdaline"><div class="tx" data-sup="' + esc(s.nome) + '" style="cursor:pointer"><b>' + esc(s.nome) + '</b>' + (s.geral ? ' <span class="tag" style="background:#e8f0fe;color:#1a56c4">⭐ geral · todas as disciplinas</span>' : '') + (s.projetos ? ' <span class="tag" style="background:#eef3fb;color:#0b2a5b">📁 projetos</span>' : '') + (s.logistica ? ' <span class="tag" style="background:#efebe9;color:#5d4037">🚚 logística</span>' : '') + (s.acesso === false ? ' <span class="tag" style="background:#fde8e8;color:#b42318">🔒 sem acesso à página</span>' : '') + (s.cadastrado ? '' : ' <span class="tag" style="background:#fff4e5;color:#b26a00">sem cadastro</span>') +
        '<small style="display:block">' + esc([s.disciplina, eq, s.telefone].filter(Boolean).join(' · ')) + '</small>' +
        (s.encs.length || s.setores.length ? '<small class="muted" style="display:block">' + esc(s.encs.map(function (e) { return e.curto; }).concat(s.setores.map(function (e) { return '🏢 ' + e.disciplina; })).join(', ')) + '</small>' : '') + '</div>' +
        '<button class="btn sm ghost" data-supeq="' + esc(s.nome) + '" style="flex:0 0 auto">Equipes</button></div>';
    };
    var lideres = Object.keys(gr).sort(function (a, b) { return (a ? 0 : 1) - (b ? 0 : 1) || a.localeCompare(b); });
    box.innerHTML = '<div class="card"><div class="card-h"><h2>Liderança dos supervisores</h2></div>' +
      '<p class="small muted" style="margin-top:0">Toque no nome para editar o cadastro e o líder. Em <b>Equipes</b> você escolhe quais encarregados e setores ficam com ele (vale para a página do supervisor, o quadro de equipes e os avisos).</p>' +
      '<button class="btn" id="supnovo">＋ Novo supervisor</button></div>' +
      lideres.map(function (k) {
        var cargo = gr[k].map(function (s) { return s.cargoLider; }).filter(Boolean)[0] || '';
        return '<div class="card"><div class="card-h"><h2>' + (k ? '👤 ' + esc(k) + (cargo ? ' <span class="muted small">&nbsp;· ' + esc(cargo) + '</span>' : '') : 'Sem líder definido') + '</h2><span class="muted small">' + gr[k].length + ' supervisor(es)</span></div>' + gr[k].map(linha).join('') + '</div>';
      }).join('') +
      (inat.length ? '<div class="card"><div class="card-h"><h2>Supervisores inativos</h2></div>' + inat.map(linha).join('') + '</div>' : '') +
      (L.length ? '' : '<p class="empty">Nenhum supervisor ainda.</p>');
    document.getElementById('supnovo').onclick = function () { supForm(null); };
    [].forEach.call(box.querySelectorAll('[data-sup]'), function (d) { d.onclick = function () { supForm(L.filter(function (s) { return s.nome === d.dataset.sup; })[0]); }; });
    [].forEach.call(box.querySelectorAll('[data-supeq]'), function (d) { d.onclick = function () { supEquipes(d.dataset.supeq); }; });
  }
  function supForm(s) {
    var novo = !s; s = s || { nome: '', disciplina: '', chapa: '', telefone: '', lider: '', cargoLider: '', ativo: true };
    var L = A.supCad || [], lids = {}; L.forEach(function (x) { if (x.lider) lids[x.lider] = x.cargoLider || ''; if (x.nome !== s.nome) lids[x.nome] = lids[x.nome] || 'SUPERVISOR'; });
    var cargos = {}; ['COORDENADOR', 'GERENTE DE OBRA', 'ENGENHEIRO', 'SUPERVISOR GERAL'].concat(L.map(function (x) { return x.cargoLider; })).forEach(function (c) { if (c) cargos[c] = 1; });
    var disc = (A.encCad && A.encCad.disciplinas) || [];
    var b = sheetUI('<h3>' + (novo ? '＋ Novo supervisor' : '👔 ' + esc(s.nome)) + '</h3>' + (s.cadastrado === false ? '<p class="small muted" style="margin-top:0">Ele já aparece no campo Supervisor dos encarregados. Salve para criar o cadastro dele.</p>' : '') +
      '<label class="f" style="margin-top:0">Nome</label><input id="spn" value="' + esc(s.nome) + '" autocapitalize="characters">' +
      '<label class="f">Disciplina</label><input id="spd" value="' + esc(s.disciplina) + '" autocapitalize="characters" list="spdl"><datalist id="spdl">' + disc.map(function (d) { return '<option value="' + esc(d) + '">'; }).join('') + '</datalist>' +
      '<div class="row"><div><label class="f">Chapa</label><input id="spc" value="' + esc(s.chapa) + '" inputmode="numeric"></div><div><label class="f">Telefone</label><input id="spt" value="' + esc(s.telefone) + '" inputmode="tel"></div></div>' +
      '<label class="f">Líder (a quem ele responde)</label><input id="spl" value="' + esc(s.lider) + '" autocapitalize="characters" list="spll" placeholder="Nome do coordenador / gerente"><datalist id="spll">' + Object.keys(lids).sort().map(function (n) { return '<option value="' + esc(n) + '">' + esc(lids[n]) + '</option>'; }).join('') + '</datalist>' +
      '<label class="f">Cargo do líder</label><input id="spg" value="' + esc(s.cargoLider) + '" autocapitalize="characters" list="spgl"><datalist id="spgl">' + Object.keys(cargos).sort().map(function (c) { return '<option value="' + esc(c) + '">'; }).join('') + '</datalist>' +
      '<label class="chk" style="display:flex;gap:8px;align-items:center;margin-top:12px"><input type="checkbox" id="spgeral"' + (s.geral ? ' checked' : '') + '> ⭐ Supervisor geral: vê todas as disciplinas na página do supervisor</label>' +
      '<label class="chk" style="display:flex;gap:8px;align-items:center;margin-top:8px"><input type="checkbox" id="splog"' + (s.logistica ? ' checked' : '') + '> 🚚 Logística: vê todas as escalas, a própria equipe, equipamentos dos RDAs, frota e ferramentas (só consulta)</label>' +
      '<label class="chk" style="display:flex;gap:8px;align-items:center;margin-top:8px"><input type="checkbox" id="spacs"' + (s.acesso === false ? '' : ' checked') + '> 🔓 Liberar o acesso à página do supervisor (desmarque para bloquear)</label>' +
      '<label class="chk" style="display:flex;gap:8px;align-items:center;margin-top:8px"><input type="checkbox" id="spproj"' + (s.projetos ? ' checked' : '') + '> 📁 Mostrar o link dos projetos da obra (01-ARQUIVO TÉCNICO, só consulta)</label>' +
      '<label class="chk" style="display:flex;gap:8px;align-items:center;margin-top:8px"><input type="checkbox" id="spa"' + (s.ativo ? ' checked' : '') + '> Ativo</label>' +
      (!novo && s.nome ? '<p class="small muted">Se mudar o nome, as equipes ligadas a ele passam para o nome novo.</p>' : '') +
      '<div class="row" style="margin-top:14px"><button class="btn" id="spok">' + (novo ? 'Cadastrar' : 'Salvar') + '</button>' + (novo ? '' : '<button class="btn ghost" id="speq">Equipes</button>') + '</div>');
    b.querySelector('#spok').onclick = function () {
      var v = { nome: b.querySelector('#spn').value, disciplina: b.querySelector('#spd').value, chapa: b.querySelector('#spc').value, telefone: b.querySelector('#spt').value, lider: b.querySelector('#spl').value, cargoLider: b.querySelector('#spg').value, ativo: b.querySelector('#spa').checked, geral: b.querySelector('#spgeral').checked, projetos: b.querySelector('#spproj').checked, acesso: b.querySelector('#spacs').checked, logistica: b.querySelector('#splog').checked };
      if (!v.nome.trim()) return done('Informe o nome');
      if (!v.ativo && s.ativo && (s.encs || []).length && !confirm(s.nome + ' ainda tem ' + s.encs.length + ' equipe(s). Desativar mesmo assim? (as equipes continuam com ele até você mudar em Equipes)')) return;
      busy('Salvando…');
      api('admin_supCad', { orig: novo || s.cadastrado === false ? (s.nome || '') : s.nome, s: v }, 120000).then(function (r) { closeUI(); done('Salvo ✓'); supLideranca(r.cadastro); }).catch(function (e) { done('Erro: ' + e.message); });
    };
    var be = b.querySelector('#speq'); if (be) be.onclick = function () { supEquipes(s.nome); };
  }
  function supEquipes(nome) {
    busy('Carregando equipes…');
    api('admin_encList').then(function (j) {
      done('');
      A.encCad = j;
      var lst = j.encarregados.filter(function (e) { return e.ativo && !e.equipeDe; }), N = String(nome).toUpperCase();
      var meu = function (e) { return String(e.supervisor || '').toUpperCase() === N; };
      var item = function (e) {
        var out = e.supervisor && !meu(e) ? '<small style="color:#b26a00">hoje com ' + esc(e.supervisor) + '</small>' : !e.supervisor ? '<small class="muted">sem supervisor</small>' : '';
        return '<label class="person" style="cursor:pointer"><input type="checkbox" data-se="' + esc(e.nome) + '"' + (meu(e) ? ' checked' : '') + ' style="width:22px;height:22px;min-height:0;flex:0 0 22px"><div class="pinfo"><b>' + esc(e.setor ? '🏢 ' + e.disciplina : e.curto || e.nome) + '</b><small>' + esc(e.setor ? e.nome + (e.local ? ' · ' + e.local : '') : e.disciplina + ' · ' + e.nome) + '</small>' + out + '</div></label>';
      };
      var campo = lst.filter(function (e) { return !e.setor; }).sort(function (a, b) { return (a.disciplina + a.nome).localeCompare(b.disciplina + b.nome); }), st = lst.filter(function (e) { return e.setor; }).sort(function (a, b) { return a.disciplina.localeCompare(b.disciplina); });
      var b = sheetUI('<h3>Equipes de ' + esc(nome) + '</h3><p class="small muted" style="margin-top:0">Marque quem fica com ele. Marcar alguém que está com outro supervisor passa a equipe para ' + esc(nome) + '. Desmarcar deixa a equipe sem supervisor.</p>' +
        '<input id="seq" placeholder="Procurar…" style="margin-bottom:8px"><h4 style="margin:8px 0 4px">Encarregados de campo</h4>' + campo.map(item).join('') +
        (st.length ? '<h4 style="margin:12px 0 4px">Setores (não operacionais)</h4>' + st.map(item).join('') : '') +
        '<div class="row" style="margin-top:14px;position:sticky;bottom:0;background:#fff;padding:8px 0"><button class="btn" id="seok">Salvar</button></div>');
      b.querySelector('#seq').oninput = function () { var q = U().norm(this.value); [].forEach.call(b.querySelectorAll('label.person'), function (l) { l.style.display = !q || U().norm(l.innerText).indexOf(q) >= 0 ? '' : 'none'; }); };
      b.querySelector('#seok').onclick = function () {
        var m = [].filter.call(b.querySelectorAll('[data-se]'), function (c) { return c.checked; }).map(function (c) { return c.dataset.se; });
        var tira = lst.filter(function (e) { return e.supervisor && !meu(e) && m.indexOf(e.nome) >= 0; });
        if (tira.length && !confirm('Vão passar para ' + nome + ':\n' + tira.map(function (e) { return '• ' + (e.curto || e.nome) + ' (hoje com ' + e.supervisor + ')'; }).join('\n') + '\n\nConfirma?')) return;
        busy('Salvando…');
        api('admin_supEquipes', { sup: nome, encs: m }, 120000).then(function (r) { closeUI(); done('Salvo ✓ ' + r.entraram + ' entrou(aram), ' + r.sairam + ' saiu(ram)'); supLideranca(r.cadastro); }).catch(function (e) { done('Erro: ' + e.message); });
      };
    }).catch(function (e) { done('Erro: ' + e.message); });
  }
  /* ----- 📝 quem pode abrir cada formulário de campo ----- */
  var FORMS_ADM = [['almox', '🧰 Ferramentas e equipamentos (almoxarifado)'], ['cabos', '🔌 Lançamento de cabos'], ['solda', '🔥 Solda de juntas e suportes'], ['arm', '🧱 Montagem de armação'], ['punch', '📋 Punch list'], ['he', '⏰ Escala / hora extra']];
  function cadForm() {
    var box = document.getElementById('cadbox');
    Promise.all([api('admin_supList'), api('admin_efeList')]).then(function (x) {
      var F = x[0].formularios || {}, pes = x[1].pessoas;
      box.innerHTML = '<div class="card"><p class="small muted" style="margin:0">Formulários para quem preenche <b>fora do RDA</b> (ex.: um técnico, outro colaborador). A pessoa abre o app, toca em <b>📝 FORMULÁRIOS DE CAMPO</b> e escolhe o nome. O que ela lança fica no nome dela, separado dos encarregados, e entra nos relatórios do ADM (juntas, suportes, armação, punch, escalas).</p></div>' +
        '<datalist id="fpes">' + pes.map(function (p) { return '<option value="' + esc(p.nome) + '">' + esc(p.funcao + ' · ' + p.enc) + '</option>'; }).join('') + '</datalist>' +
        FORMS_ADM.map(function (f) { return '<div class="card"><div class="card-h"><h2>' + f[1] + '</h2></div><div data-fl="' + f[0] + '"></div></div>'; }).join('');
      FORMS_ADM.forEach(function (f) {
        var cols = (F[f[0]] || []).slice(), el = box.querySelector('[data-fl="' + f[0] + '"]');
        var des = function () {
          el.innerHTML = '<div class="row" style="flex-wrap:wrap;gap:6px;margin-bottom:8px">' + (cols.map(function (c, i) { return '<span class="tag" style="font-size:14px;padding:6px 10px">' + esc(c) + ' <a href="#" data-frm="' + i + '" style="color:#d93025;text-decoration:none">✕</a></span>'; }).join('') || '<span class="muted small">Ninguém liberado</span>') + '</div>' +
            '<input data-fn list="fpes" placeholder="Nome (procure no efetivo)"><div class="row" style="margin-top:8px"><button class="btn sm" data-fadd>+ Adicionar</button><button class="btn sm ok" data-fsv>💾 Salvar</button></div>';
          [].forEach.call(el.querySelectorAll('[data-frm]'), function (a) { a.onclick = function (e) { e.preventDefault(); cols.splice(+a.dataset.frm, 1); des(); }; });
          el.querySelector('[data-fadd]').onclick = function () { var v = el.querySelector('[data-fn]').value.trim().toUpperCase(); if (!v) return; if (cols.indexOf(v) < 0) cols.push(v); des(); };
          el.querySelector('[data-fsv]').onclick = function () { busy('Salvando…'); api(f[0] === 'cabos' ? 'admin_cabosColabs' : 'admin_formColabs', { form: f[0], colabs: cols }).then(function () { done('Salvo ✓ – aparece no app na próxima atualização'); }).catch(function (e) { done('Erro: ' + e.message); }); };
        };
        des();
      });
    }).catch(cadErro);
  }
  function cadErro(e) { var b = document.getElementById('cadbox'); if (b) b.innerHTML = '<div class="alert bad">' + esc(e.message) + '</div>'; }

  /* ----- encarregados ----- */
  function encProprioUI() {
    busy('Conferindo…');
    api('admin_encProprio', {}, 120000).then(function (r) {
      done('');
      var b = sheetUI('<h3>👷 Encarregados na própria equipe</h3>' +
        (r.movidos.length ? '<p><b>' + r.movidos.length + '</b> colocado(s) agora na própria equipe: ' + esc(r.movidos.map(function (x) { return x.nome; }).join(', ')) + '</p>' : '<p class="small muted">Ninguém estava sem equipe.</p>') +
        (r.conflitos.length ? '<h4 style="margin:12px 0 4px">Estão na equipe de outro encarregado</h4>' + r.conflitos.map(function (x, i) { return '<div class="rdaline"><div class="tx"><b>' + esc(x.nome) + '</b><small>hoje na equipe de ' + esc(x.equipe) + '</small></div><button class="btn sm" data-cfm="' + i + '" style="flex:0 0 auto">Mover p/ própria</button></div>'; }).join('') : '') +
        (r.semEfetivo.length ? '<h4 style="margin:12px 0 4px">Não achei no efetivo pelo nome</h4><p class="small muted" style="margin-top:0">Confira se o nome no cadastro do encarregado é igual ao do efetivo: ' + esc(r.semEfetivo.join(', ')) + '</p>' : '') +
        '<div class="row" style="margin-top:12px"><button class="btn" id="cfok">Fechar</button></div>');
      b.querySelector('#cfok').onclick = function () { closeUI(); cadEnc(); };
      [].forEach.call(b.querySelectorAll('[data-cfm]'), function (bt) { bt.onclick = function () { var x = r.conflitos[+bt.dataset.cfm]; bt.disabled = true; api('admin_efeMover', { chapas: [x.chapa], enc: x.propria }, 60000).then(function () { bt.textContent = '✓ Movido'; }).catch(function (e) { bt.disabled = false; done('Erro: ' + e.message); }); }; });
    }).catch(function (e) { done('Erro: ' + e.message); });
  }
  function cadEnc(j) {
    var box = document.getElementById('cadbox');
    if (!j) return api('admin_encList').then(function (r) { A.encCad = r; cadEnc(r); }).catch(cadErro);
    var f = A.encBusca || '';
    var ok = function (e) { return !f || U().norm(e.nome + ' ' + e.curto + ' ' + e.disciplina + ' ' + e.supervisor).indexOf(U().norm(f)) >= 0; };
    var ativos = j.encarregados.filter(function (e) { return e.ativo && !e.setor && ok(e); }), inat = j.encarregados.filter(function (e) { return !e.ativo && !e.setor && ok(e); });
    var linha = function (e) {
      return '<div class="rdaline" data-ed="' + esc(e.nome) + '" style="cursor:pointer"><div class="tx"><b>' + esc(e.nome) + '</b><small>' + esc(e.curto) + ' · ' + esc(e.disciplina) + (e.supervisor ? ' · sup. ' + esc(e.supervisor) : '') + ' · ' + e.equipe + ' na equipe</small></div>' +
        (e.modelo === 'MURO' ? '<span class="tag">Muro</span>' : '') + (e.armacao ? '<span class="tag" style="background:#e0f2f1;color:#00695c">🔩 Armação</span>' : '') + (e.solda ? '<span class="tag" style="background:#fbe9e7;color:#bf360c">🔥 Solda</span>' : '') + (e.equipeDe ? '<span class="tag" style="background:#e8eaf6;color:#283593">👥 equipe de ' + esc(e.equipeDe.split(' ')[0]) + '</span>' : '') + (e.ativo ? (e.cobra ? '<span class="tag" style="background:#e6f4ea;color:#1e8e3e">Cobra RDA</span>' : e.papel ? '<span class="tag" style="background:#fff4e5;color:#a34600">📝 RDA em papel</span>' : '<span class="tag">Não cobra</span>') : '') + '<span class="muted">›</span></div>';
    };
    var grupos = {}; ativos.forEach(function (e) { (grupos[e.disciplina] = grupos[e.disciplina] || []).push(e); });
    var h = '<div class="card"><div class="row" style="align-items:center"><input id="ebusca" placeholder="🔍 Procurar" value="' + esc(f) + '"><button class="btn" id="enovo" style="flex:0 0 auto">＋ Novo</button></div>' +
      '<p class="small muted" style="margin-bottom:0">' + ativos.length + ' na lista do app. Toque num nome para editar, desativar ou mudar o modelo de RDA. Equipes de apoio (gerência, planejamento, suprimentos…) ficam em 🏢 Setores.</p><button class="btn sm ghost" id="eproprio" style="margin-top:8px">👷 Conferir encarregados na própria equipe</button></div>';
    Object.keys(grupos).sort().forEach(function (d) {
      h += '<div class="card"><div class="card-h"><h2>' + esc(d) + ' <span class="muted small">(' + grupos[d].length + ')</span></h2></div>' + grupos[d].sort(function (a, b) { return a.nome.localeCompare(b.nome); }).map(linha).join('') + '</div>';
    });
    if (!ativos.length) h += '<p class="empty">Ninguém encontrado</p>';
    if (inat.length) h += '<div class="card"><div class="card-h"><h2>Inativos <span class="muted small">(fora da lista, histórico guardado)</span></h2></div>' + inat.map(linha).join('') + '</div>';
    box.innerHTML = h;
    var eb = document.getElementById('ebusca');
    eb.oninput = function () { A.encBusca = eb.value; var pos = eb.selectionStart; cadEnc(j); var n = document.getElementById('ebusca'); n.focus(); n.setSelectionRange(pos, pos); };
    document.getElementById('eproprio').onclick = encProprioUI;
    document.getElementById('enovo').onclick = function () { encForm(null, j); };
    [].forEach.call(box.querySelectorAll('[data-ed]'), function (r) { r.onclick = function () { encForm(j.encarregados.filter(function (e) { return e.nome === r.dataset.ed; })[0], j); }; });
  }

  function encForm(e, j) {
    var novo = !e; e = e || { nome: '', curto: '', disciplina: '', supervisor: '', modelo: 'PADRAO', ativo: true, cobra: true, armacao: false, solda: false, equipe: 0 };
    var b = sheetUI('<h3>' + (novo ? 'Novo encarregado' : 'Editar encarregado') + '</h3>' +
      '<label class="f" style="margin-top:0">Nome completo</label><input id="cn" value="' + esc(e.nome) + '" autocapitalize="characters">' +
      '<label class="f">Nome curto</label><input id="cc" value="' + esc(e.curto) + '" autocapitalize="characters" placeholder="Ex.: ' + esc((e.nome || 'MARCIO JOEL').split(' ').slice(0, 2).join(' ')) + '"><p class="small muted" style="margin:4px 0 0">Vai no número do RDA: RDA-' + esc(e.cod || 'CIV') + '-<b>NOME CURTO</b>-0001' + (novo ? '' : '. Mudar o nome curto muda o número dos próximos RDAs.') + '</p>' +
      '<label class="f">Disciplina</label><input id="cd" list="cdl" value="' + esc(e.disciplina) + '" autocapitalize="characters" placeholder="Escolha ou digite"><datalist id="cdl">' + j.disciplinas.map(function (d) { return '<option value="' + esc(d) + '">'; }).join('') + '</datalist>' +
      '<label class="f">Supervisor</label><input id="cs" list="csl" value="' + esc(e.supervisor) + '" autocapitalize="characters" placeholder="Escolha ou digite"><datalist id="csl">' + j.supervisores.map(function (d) { return '<option value="' + esc(d) + '">'; }).join('') + '</datalist>' +
      '<label class="f">Modelo de RDA</label><select id="cm"><option value="PADRAO"' + (e.modelo !== 'MURO' ? ' selected' : '') + '>Padrão</option><option value="MURO"' + (e.modelo === 'MURO' ? ' selected' : '') + '>Muro (fiadas)</option></select>' +
      '<label class="f">Como faz o RDA</label><select id="cb"><option value="APP"' + (e.cobra ? ' selected' : '') + '>📱 Pelo app (cobra RDA e recebe alertas)</option><option value="PAPEL"' + (e.papel ? ' selected' : '') + '>📝 Em papel / manual (controle de entrega, sem alertas no app)</option><option value="NAO"' + (!e.cobra && !e.papel ? ' selected' : '') + '>Não faz RDA</option></select>' +
      '<label class="f">Faz RDA a partir de</label><input type="date" id="cini" value="' + esc(novo ? today() : (e.inicio || '')) + '"><p class="small muted" style="margin:4px 0 0">Dias antes desta data não são cobrados (aparecem com — no mapa). Em branco: cobra desde o início do app.</p>' +
      '<label class="f">Equipe</label><select id="ceq"><option value="">Equipe própria</option>' + j.encarregados.filter(function (x) { return x.ativo && x.nome !== e.nome && !x.equipeDe && !x.setor; }).map(function (x) { return '<option value="' + esc(x.nome) + '"' + (e.equipeDe === x.nome ? ' selected' : '') + '>Usa a equipe de ' + esc(x.curto || x.nome) + '</option>'; }).join('') + '</select><p class="small muted" style="margin:4px 0 0">Ex.: o Evandes (mestre) cobre a folga do Diogo: escolha “Usa a equipe de DIOGO”. A equipe continua uma só (a do Diogo), mas o RDA que ele fizer sai no nome dele, com numeração própria.</p>' +
      '<label class="person" style="cursor:pointer;margin-top:10px"><input type="checkbox" id="carm"' + (e.armacao ? ' checked' : '') + ' style="width:28px;height:28px;min-height:0;flex:0 0 28px"><div class="pinfo"><b>🔩 Relatório de montagem de armação</b><small>Mostra o botão MONTAGEM DE ARMAÇÃO no RDA deste encarregado</small></div></label>' +
      '<label class="person" style="cursor:pointer;margin-top:10px"><input type="checkbox" id="clig"' + (e.ligacao ? ' checked' : '') + ' style="width:28px;height:28px;min-height:0;flex:0 0 28px"><div class="pinfo"><b>⚡ Ligação de cabos</b><small>Mostra "Cabos ligados hoje" no RDA: os cabos marcados passam para Ligados na lista de cabos</small></div></label>' +
      '<label class="person" style="cursor:pointer;margin-top:10px"><input type="checkbox" id="csol"' + (e.solda ? ' checked' : '') + ' style="width:28px;height:28px;min-height:0;flex:0 0 28px"><div class="pinfo"><b>🔥 Solda de juntas (tubulação)</b><small>Mostra o botão SOLDA DE JUNTAS no RDA deste encarregado</small></div></label>' +
      '<div class="row" style="margin-top:14px">' + (novo ? '' : '<button class="btn ' + (e.ativo ? 'danger' : 'ghost') + '" id="cat">' + (e.ativo ? 'Desativar' : 'Reativar') + '</button>') + '<button class="btn" id="cok">' + (novo ? 'Cadastrar' : 'Salvar') + '</button></div>');
    var val = function () {
      return { nome: b.querySelector('#cn').value, curto: b.querySelector('#cc').value, disciplina: b.querySelector('#cd').value, supervisor: b.querySelector('#cs').value, modelo: b.querySelector('#cm').value, cobra: b.querySelector('#cb').value === 'APP', papel: b.querySelector('#cb').value === 'PAPEL', armacao: b.querySelector('#carm').checked, solda: b.querySelector('#csol').checked, ligacao: b.querySelector('#clig').checked, inicio: b.querySelector('#cini').value, equipeDe: b.querySelector('#ceq').value, ativo: e.ativo };
    };
    var enviar = function (v, hist) {
      busy('Salvando…');
      api('admin_encSave', { orig: novo ? '' : e.nome, e: v, historico: !!hist }, 120000).then(function (r) {
        A.encCad = r; closeUI();
        done(novo ? 'Encarregado cadastrado ✓' : (v.ativo === false && e.ativo ? 'Desativado ✓ (histórico guardado)' : (!e.ativo && v.ativo ? 'Reativado ✓' : 'Salvo ✓')));
        cadEnc(r);
      }).catch(function (x) { done('Erro: ' + x.message); });
    };
    var salvar = function (v) {
      var nn = String(v.nome || '').replace(/\s+/g, ' ').trim().toUpperCase();
      if (!nn) return done('Informe o nome');
      if (!String(v.disciplina || '').trim()) return done('Informe a disciplina');
      if (novo || nn === e.nome) return enviar(v, false);
      var s2 = sheetUI('<h3>Trocar o nome</h3><p>De <b>' + esc(e.nome) + '</b><br>para <b>' + esc(nn) + '</b></p>' +
        '<p class="small muted">A equipe, a programação, as folgas e o celular dele passam para o nome novo de qualquer forma. O RDA ainda não enviado no celular também vai com o nome novo.</p>' +
        '<p><b>E nos RDAs, horas extras e controles já enviados?</b></p>' +
        '<button class="btn block" id="h1">Trocar também nos já enviados</button><p class="small muted" style="margin:4px 0 12px">A planilha e os PDFs gerados daqui em diante saem com o nome novo.</p>' +
        '<button class="btn ghost block" id="h0">Manter o nome antigo nos já enviados</button><p class="small muted" style="margin:4px 0 12px">Os já enviados continuam como estão. O controle de recebimento entende que é a mesma pessoa.</p>' +
        '<button class="btn ghost block" id="hx">Cancelar</button>');
      s2.querySelector('#h1').onclick = function () { enviar(v, true); };
      s2.querySelector('#h0').onclick = function () { enviar(v, false); };
      s2.querySelector('#hx').onclick = function () { encForm(e, j); };
    };
    b.querySelector('#cok').onclick = function () { salvar(val()); };
    var at = b.querySelector('#cat');
    if (at) at.onclick = function () {
      var v = val();
      if (e.ativo) {
        if (!confirm(e.nome + ' sai da lista do app e do controle de recebimento.\n\nOs RDAs, horas extras e todo o histórico continuam guardados.' + (e.equipe ? '\n\nAtenção: ' + e.equipe + ' pessoa(s) ainda estão na equipe dele. Elas continuam vinculadas até alguém trazê-las para outra equipe.' : '') + '\n\nDesativar?')) return;
        v.ativo = false; v.nome = e.nome; enviar(v, false);
      } else { v.ativo = true; v.nome = e.nome; enviar(v, false); }
    };
  }

  /* ----- áreas ----- */
  /* ----- efetivo ----- */
  function cadEfeRecarrega() { if (document.getElementById('efelist')) api('admin_efeList').then(function (r) { A.efeCad = r; cadEfeLista(); }).catch(function () { }); }
  function cadEfe() {
    var box = document.getElementById('cadbox');
    Promise.all([api('admin_efeList'), api('admin_efePend')]).then(function (x) {
      A.efeCad = x[0];
      box.innerHTML = '<div id="pefe"></div><div id="ffun"></div><div id="efelist"></div>';
      desligadosUI(x[1].desligados); divergUI(x[1].divergentes); cadEfeLista();
    }).catch(cadErro);
  }
  function cadEfeLista() {
    var j = A.efeCad, el = document.getElementById('efelist'); if (!el || !j) return;
    var f = A.efeBusca || '';
    var ok = function (p) { return !f || U().norm(p.nome + ' ' + p.chapa + ' ' + p.funcao + ' ' + p.enc).indexOf(U().norm(f)) >= 0; };
    var lista = j.pessoas.filter(ok), grupos = {};
    lista.forEach(function (p) { (grupos[p.enc] = grupos[p.enc] || []).push(p); });
    var ordem = Object.keys(grupos).sort(function (a, b) { var r = function (k) { return k === 'SEM EQUIPE' ? 0 : k === 'DESLIGADO' ? 2 : 1; }; return r(a) - r(b) || a.localeCompare(b); });
    var ativos = j.pessoas.filter(function (p) { return p.enc !== 'DESLIGADO'; }).length;
    var h = '<div class="card"><div class="row" style="align-items:center"><input id="pbusca" placeholder="🔍 Procurar nome, chapa, função ou equipe" value="' + esc(f) + '"><button class="btn" id="pnovo" style="flex:0 0 auto">＋ Nova</button><button class="btn ghost" id="pquadro" style="flex:0 0 auto">🖨 Quadro</button></div>' +
      '<p class="small muted" style="margin-bottom:0">' + ativos + ' pessoas no efetivo do app. Toque num nome para editar a função, o tipo de MO ou a equipe, ou para desligar. Mudanças chegam no celular na próxima sincronização.</p></div>';
    ordem.forEach(function (k) {
      var g = grupos[k].sort(function (a, b) { return a.nome.localeCompare(b.nome); });
      var st = (j.setores || []).filter(function (x) { return x.nome === k; })[0];
      h += '<details class="card"' + (f || k === 'SEM EQUIPE' ? ' open' : '') + '><summary style="cursor:pointer"><b>' + esc(k === 'DESLIGADO' ? 'Desligados (fora do app)' : st ? '🏢 ' + st.setor + ' · ' + k : k) + '</b> <span class="muted small">(' + g.length + ')</span></summary>' +
        g.map(function (p) { return '<div class="rdaline" data-pc="' + esc(p.chapa) + '" style="cursor:pointer"><div class="tx"><b>' + esc(p.nome) + '</b><small>' + esc(p.chapa) + ' · ' + esc(p.funcao || '–') + (p.mo ? ' · ' + esc(p.mo) : '') + '</small></div><span class="muted">›</span></div>'; }).join('') + '</details>';
    });
    if (!lista.length) h += '<p class="empty">Ninguém encontrado</p>';
    el.innerHTML = h;
    var pb = document.getElementById('pbusca');
    pb.oninput = function () { A.efeBusca = pb.value; var pos = pb.selectionStart; cadEfeLista(); var n = document.getElementById('pbusca'); n.focus(); n.setSelectionRange(pos, pos); };
    document.getElementById('pnovo').onclick = function () { efeForm(null); };
    document.getElementById('pquadro').onclick = quadroUI;
    [].forEach.call(el.querySelectorAll('[data-pc]'), function (r) { r.onclick = function () { efeForm(j.pessoas.filter(function (p) { return p.chapa === r.dataset.pc; })[0]); }; });
  }
  function efeForm(p) {
    var j = A.efeCad, nova = !p; p = p || { chapa: '', nome: '', funcao: '', disciplina: '', enc: 'SEM EQUIPE', mo: 'MOD' };
    var deslig = p.enc === 'DESLIGADO';
    var encs = ['SEM EQUIPE'].concat(j.encarregados, (j.setores || []).map(function (s) { return s.nome; })); if (!deslig && encs.indexOf(p.enc) < 0) encs.push(p.enc);
    var rot = function (e) { var s = (j.setores || []).filter(function (x) { return x.nome === e; })[0]; return s ? '🏢 Setor ' + s.setor + ' (' + e + ')' : e; };
    var b = sheetUI('<h3>' + (nova ? 'Nova pessoa no efetivo' : 'Editar pessoa') + '</h3>' +
      '<label class="f" style="margin-top:0">Chapa</label><input id="pc" value="' + esc(p.chapa) + '" inputmode="numeric"' + (nova ? '' : ' disabled') + '>' +
      '<label class="f">Nome</label><input id="pn" value="' + esc(p.nome) + '" autocapitalize="characters">' +
      '<label class="f">Função</label><input id="pf" value="' + esc(p.funcao) + '" autocapitalize="characters">' +
      '<label class="f">Tipo de MO</label><select id="pm"><option' + (p.mo === 'MOD' ? ' selected' : '') + '>MOD</option><option' + (p.mo === 'MOI' ? ' selected' : '') + '>MOI</option></select>' +
      '<label class="f">Disciplina</label><input id="pd" list="pdl" value="' + esc(p.disciplina) + '" autocapitalize="characters"><datalist id="pdl">' + (j.disciplinas || []).map(function (d) { return '<option value="' + esc(d) + '">'; }).join('') + '</datalist>' +
      (deslig ? '<div class="alert" style="margin-top:10px">Esta pessoa está <b>desligada</b> e não aparece no app. Use <b>Reativar</b> para voltar (entra em Sem equipe).</div>' :
        '<label class="f">Equipe (encarregado ou setor)</label><select id="pe">' + encs.map(function (e) { return '<option value="' + esc(e) + '"' + (e === p.enc ? ' selected' : '') + '>' + esc(rot(e)) + '</option>'; }).join('') + '</select>') +
      '<div class="row" style="margin-top:14px;flex-wrap:wrap">' + (nova ? '' : (deslig ? '<button class="btn ghost" id="preat">Reativar</button>' : '<button class="btn danger" id="pdes">Desligar</button>')) + '<button class="btn" id="pok">' + (nova ? 'Cadastrar' : 'Salvar') + '</button></div>');
    var go = function (acao) {
      busy('Salvando…');
      var pe = b.querySelector('#pe');
      api('admin_efeSave', { orig: nova ? null : p.chapa, acao: acao || 'salvar', pessoa: { chapa: b.querySelector('#pc').value, nome: b.querySelector('#pn').value, funcao: b.querySelector('#pf').value, mo: b.querySelector('#pm').value, disciplina: b.querySelector('#pd').value, enc: pe ? pe.value : p.enc } })
        .then(function (r) { closeUI(); done(acao === 'desligar' ? 'Desligado ✓' : acao === 'reativar' ? 'Reativado ✓' : 'Salvo ✓'); A.efeCad = r; cadEfe(); })
        .catch(function (x) { done('Erro: ' + x.message); });
    };
    b.querySelector('#pok').onclick = function () { go('salvar'); };
    var d = b.querySelector('#pdes'); if (d) d.onclick = function () { if (confirm('Desligar ' + p.nome + '?\n\nSai da equipe, do RDA e da hora extra. O histórico fica guardado.')) go('desligar'); };
    var r = b.querySelector('#preat'); if (r) r.onclick = function () { go('reativar'); };
  }

  /* ----- 🙋 sem equipe: organizar várias pessoas de uma vez ----- */
  function nf(s) { return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().trim(); }
  function discDe(p, j) { var m = p.disciplina && p.disciplina !== 'SEM EQUIPE' ? p.disciplina : ''; return { marcada: m, sugerida: (j.sugestao || {})[nf(p.funcao)] || '' }; }
  function destinoOpts(j) {
    var info = j.encInfo || [];
    return '<option value="">Escolha a equipe…</option><optgroup label="Encarregados de campo">' + info.filter(function (e) { return !e.setor && !e.equipeDe; }).sort(function (a, b) { return (a.disciplina + a.curto).localeCompare(b.disciplina + b.curto); }).map(function (e) { return '<option value="' + esc(e.nome) + '">' + esc(e.disciplina + ' · ' + (e.curto || e.nome)) + '</option>'; }).join('') + '</optgroup>' +
      '<optgroup label="Setores de apoio">' + (j.setores || []).map(function (s) { return '<option value="' + esc(s.nome) + '">🏢 ' + esc(s.setor) + '</option>'; }).join('') + '</optgroup>';
  }
  function cadSemEq(j) {
    var box = document.getElementById('cadbox');
    if (!j) return api('admin_efeList').then(function (r) { A.efeCad = r; A.semSel = {}; cadSemEq(r); }).catch(cadErro);
    A.semSel = A.semSel || {};
    var f = nf(A.semBusca || ''), sete = new Date(Date.now() - 7 * 864e5).toISOString().slice(0, 10);
    var todos = j.pessoas.filter(function (p) { return p.enc === 'SEM EQUIPE'; });
    var lista = todos.filter(function (p) { return !f || nf(p.nome + ' ' + p.chapa + ' ' + p.funcao + ' ' + p.disciplina).indexOf(f) >= 0; });
    var grupos = {};
    lista.forEach(function (p) { var dd = discDe(p, j); (grupos[dd.marcada || dd.sugerida || '~SEM SUGESTÃO'] = grupos[dd.marcada || dd.sugerida || '~SEM SUGESTÃO'] || []).push(p); });
    var nsel = Object.keys(A.semSel).filter(function (c) { return A.semSel[c]; }).length, novos = todos.filter(function (p) { return p.em >= sete; }).length;
    var h = '<div class="card"><p style="margin-top:0">' + todos.length + ' pessoa(s) sem equipe' + (novos ? ' · <b>🆕 ' + novos + ' chegaram nos últimos 7 dias</b>' : '') + '. Marque as pessoas e escolha a equipe (ou só a disciplina) lá embaixo. A sugestão vem da função: é a disciplina de quem tem a mesma função.</p>' +
      '<input id="sbusca" placeholder="🔍 Procurar nome, chapa ou função" value="' + esc(A.semBusca || '') + '"></div>';
    Object.keys(grupos).sort().forEach(function (k) {
      var g = grupos[k].sort(function (a, b) { return a.nome.localeCompare(b.nome); }), todosSel = g.every(function (p) { return A.semSel[p.chapa]; });
      h += '<div class="card"><div class="card-h"><h2>' + esc(k === '~SEM SUGESTÃO' ? 'Sem sugestão' : k) + ' <span class="muted small">(' + g.length + ')</span></h2><button class="btn sm ghost" data-sg="' + esc(k) + '">' + (todosSel ? 'Desmarcar' : 'Marcar todos') + '</button></div>' +
        g.map(function (p) {
          var dd = discDe(p, j);
          return '<label class="person" style="cursor:pointer"><input type="checkbox" data-sc="' + esc(p.chapa) + '"' + (A.semSel[p.chapa] ? ' checked' : '') + ' style="width:26px;height:26px;min-height:0;flex:0 0 26px"><div class="pinfo"><b>' + esc(p.nome) + (p.em >= sete ? ' <span class="tag" style="background:#fff4e5;color:#a34600">🆕 novo</span>' : '') + '</b><small>' + esc(p.chapa) + ' · ' + esc(p.funcao || '–') + (p.mo ? ' · ' + esc(p.mo) : '') + (dd.marcada ? ' · 🏷 ' + esc(dd.marcada) : dd.sugerida ? ' · 💡 ' + esc(dd.sugerida) : '') + '</small></div></label>';
        }).join('') + '</div>';
    });
    if (!lista.length) h += '<p class="empty">' + (todos.length ? 'Ninguém encontrado' : 'Ninguém sem equipe 🎉') + '</p>';
    h += '<div style="height:150px"></div><div class="card" style="position:sticky;bottom:8px;box-shadow:0 4px 18px rgba(0,0,0,.18);z-index:5"><b>' + nsel + ' selecionada(s)</b>' +
      '<div class="row" style="margin-top:6px"><select id="sdest">' + destinoOpts(j) + '</select><button class="btn" id="smov" style="flex:0 0 auto"' + (nsel ? '' : ' disabled') + '>Mover</button></div>' +
      '<div class="row" style="margin-top:6px"><input id="sdisc" list="sdl" placeholder="ou só marcar a disciplina" autocapitalize="characters"><datalist id="sdl">' + (j.disciplinas || []).map(function (d) { return '<option value="' + esc(d) + '">'; }).join('') + '</datalist><button class="btn ghost" id="smar" style="flex:0 0 auto"' + (nsel ? '' : ' disabled') + '>Marcar</button></div></div>';
    box.innerHTML = h;
    var sb = document.getElementById('sbusca');
    sb.oninput = function () { A.semBusca = sb.value; var pos = sb.selectionStart; cadSemEq(j); var n = document.getElementById('sbusca'); n.focus(); n.setSelectionRange(pos, pos); };
    var redesenha = function () { var y = window.scrollY; cadSemEq(j); window.scrollTo(0, y); };
    [].forEach.call(box.querySelectorAll('[data-sc]'), function (c) { c.onchange = function () { A.semSel[c.dataset.sc] = c.checked; redesenha(); }; });
    [].forEach.call(box.querySelectorAll('[data-sg]'), function (b) { b.onclick = function () { var g = grupos[b.dataset.sg], v = !g.every(function (p) { return A.semSel[p.chapa]; }); g.forEach(function (p) { A.semSel[p.chapa] = v; }); redesenha(); }; });
    var sel = function () { return Object.keys(A.semSel).filter(function (c) { return A.semSel[c]; }); };
    var mover = function (par, msg) {
      busy('Salvando…');
      api('admin_efeMover', Object.assign({ chapas: sel() }, par), 60000).then(function (r) { A.efeCad = r; A.semSel = {}; done(msg.replace('N', r.movidas) + ' ✓'); cadSemEq(r); }).catch(function (e) { done('Erro: ' + e.message); });
    };
    document.getElementById('smov').onclick = function () { var d = document.getElementById('sdest').value; if (!d) return done('Escolha a equipe'); if (confirm('Colocar ' + sel().length + ' pessoa(s) na equipe ' + d + '?')) mover({ enc: d }, 'N pessoa(s) movida(s)'); };
    document.getElementById('smar').onclick = function () { var d = document.getElementById('sdisc').value.trim(); if (!d) return done('Escolha a disciplina'); mover({ disciplina: d }, 'Disciplina marcada em N pessoa(s)'); };
  }

  /* ----- 🏢 setores de apoio (não são equipes de campo: só cadastro) ----- */
  function cadSetor() {
    var box = document.getElementById('cadbox');
    Promise.all([api('admin_encList'), api('admin_efeList')]).then(function (x) {
      A.encCad = x[0]; A.efeCad = x[1];
      var j = x[0], ef = x[1], setores = j.encarregados.filter(function (e) { return e.setor; });
      var h = '<div class="card"><p style="margin-top:0">Setores não operacionais (canteiro, escritório da cidade, motoristas, operadores, gerência, ADM, SSMA…) não fazem RDA: ficam fora do app e da cobrança. Cada setor tem um responsável, um local e, se quiser, um supervisor (aparece no quadro de equipes dele). Hora extra deles: ⏱ Horas extras → ＋ Lançar escala / extensão.</p>' +
        '<div class="row" style="flex-wrap:wrap"><button class="btn" id="stnovo">＋ Novo setor</button><button class="btn ghost" id="stconv">↪ Transformar encarregado em setor</button></div>' +
        '<button class="btn ghost block" id="stpdf" style="margin-top:8px">🖨 Quadro de equipes (PDF)</button></div>';
      var cl = {}, sAt = {}; setores.forEach(function (e) { if (e.ativo) sAt[e.nome] = e; });
      ef.pessoas.forEach(function (p) { var e = sAt[p.enc]; if (!e) return; var l = p.local || e.local || 'SEM LOCAL'; cl[l] = (cl[l] || 0) + 1; });
      if (Object.keys(cl).length) h += '<div class="card"><div class="card-h"><h2>Pessoas por local</h2></div><div class="row" style="flex-wrap:wrap;gap:6px">' + STLOC.concat(['SEM LOCAL']).filter(function (l) { return cl[l]; }).map(function (l) { return '<span class="tag" style="font-size:14px;padding:6px 10px">📍 ' + esc(l) + ': <b>' + cl[l] + '</b></span>'; }).join('') + '</div><p class="small muted" style="margin:8px 0 0">O local de cada pessoa é o do setor, a não ser que você marque outro para ela.</p></div>';
      var locAnt = null;
      setores.filter(function (e) { return e.ativo; }).sort(function (a, b) { return ((a.local || 'ZZ') + a.disciplina).localeCompare((b.local || 'ZZ') + b.disciplina); }).forEach(function (e) {
        if (e.local !== locAnt) { locAnt = e.local; var nl = setores.filter(function (x) { return x.ativo && x.local === e.local; }), np = ef.pessoas.filter(function (p) { return nl.some(function (x) { return x.nome === p.enc; }); }).length; h += '<h3 style="margin:16px 4px 6px">📍 ' + esc(e.local || 'Sem local definido') + ' <span class="muted small">· ' + nl.length + ' setor(es) · ' + np + ' pessoa(s)</span></h3>'; }
        var ps = ef.pessoas.filter(function (p) { return p.enc === e.nome; }).sort(function (a, b) { return a.nome.localeCompare(b.nome); });
        h += '<details class="card"' + (A.stAberto === e.nome ? ' open' : '') + '><summary style="cursor:pointer"><b>🏢 ' + esc(e.disciplina) + '</b> <span class="muted small">· resp. ' + esc(e.nome) + (e.supervisor ? ' · sup. ' + esc(e.supervisor) : '') + ' · ' + ps.length + ' pessoa(s)</span></summary>' +
          (ps.length ? '<label class="small" style="display:flex;gap:6px;align-items:center;margin:6px 0"><input type="checkbox" data-sttodos="' + esc(e.nome) + '" style="width:18px;height:18px;min-height:0"> Marcar todos</label>' : '') +
          ps.map(function (p) { var lp = p.local || e.local || ''; return '<label class="person" style="cursor:pointer"><input type="checkbox" data-stp="' + esc(e.nome) + '" value="' + esc(p.chapa) + '" style="width:22px;height:22px;min-height:0;flex:0 0 22px"><div class="pinfo"><b>' + esc(p.nome) + '</b><small>' + esc(p.chapa) + ' · ' + esc(p.funcao || '–') + '</small><small style="display:block;color:' + (p.local ? '#1a73e8' : '#888') + '">📍 ' + esc(lp ? lp + (p.local ? '' : ' (do setor)') : 'sem local') + '</small></div></label>'; }).join('') +
          (ps.length ? '<div class="small muted" style="margin-top:6px">Com os marcados:</div><div class="row" style="flex-wrap:wrap;gap:6px;margin-top:4px">' + STLOC.map(function (l) { return '<button class="btn sm ghost" data-stloc="' + esc(e.nome) + '" data-l="' + esc(l) + '" style="flex:0 0 auto">📍 ' + esc(l.charAt(0) + l.slice(1).toLowerCase()) + '</button>'; }).join('') + '<button class="btn sm danger" data-stsai="' + esc(e.nome) + '" style="flex:0 0 auto">↪ Tirar do setor</button></div>' : '') +
          '<div class="row" style="margin-top:8px"><button class="btn sm" data-stadd="' + esc(e.nome) + '">＋ Pessoas</button><button class="btn sm ghost" data-sted="' + esc(e.nome) + '">Editar setor</button></div></details>';
      });
      var inat = setores.filter(function (e) { return !e.ativo; });
      if (inat.length) h += '<div class="card"><div class="card-h"><h2>Setores inativos</h2></div>' + inat.map(function (e) { return '<div class="rdaline" data-sted="' + esc(e.nome) + '" style="cursor:pointer"><div class="tx"><b>' + esc(e.disciplina) + '</b><small>' + esc(e.nome) + '</small></div><span class="muted">›</span></div>'; }).join('') + '</div>';
      if (!setores.length) h += '<p class="empty">Nenhum setor ainda. Use “Transformar encarregado em setor” para os que já existem (Daniel, Rafael, Luciane…).</p>';
      box.innerHTML = h;
      document.getElementById('stnovo').onclick = function () { setorForm(null, j); };
      document.getElementById('stpdf').onclick = function () { quadroUI(); };
      document.getElementById('stconv').onclick = function () {
        var l = j.encarregados.filter(function (e) { return e.ativo && !e.setor; }).sort(function (a, b) { return (a.disciplina + a.nome).localeCompare(b.disciplina + b.nome); });
        var b = sheetUI('<h3>Transformar em setor</h3><p class="small muted" style="margin-top:0">Ele sai da lista do app, da página do supervisor e da cobrança de RDA. A equipe dele vira o setor. Dá para desfazer depois.</p><div class="namelist">' + l.map(function (e) { return '<button data-cv="' + esc(e.nome) + '"><span><b>' + esc(e.disciplina) + ' · ' + esc(e.curto || e.nome) + '</b><small>' + esc(e.nome) + (e.cobra ? ' · cobra RDA' : '') + ' · ' + e.equipe + ' pessoa(s)</small></span></button>'; }).join('') + '</div><button class="btn block ghost" id="cvx" style="margin-top:8px">Cancelar</button>');
        b.querySelector('#cvx').onclick = closeUI;
        [].forEach.call(b.querySelectorAll('[data-cv]'), function (q) {
          q.onclick = function () {
            var e = l.filter(function (x) { return x.nome === q.dataset.cv; })[0];
            if (!confirm('Transformar ' + e.nome + ' (' + e.disciplina + ') em setor de apoio?')) return;
            setorSalva(e, { setor: true }, 'Agora é setor ✓');
          };
        });
      };
      [].forEach.call(box.querySelectorAll('[data-sted]'), function (b) { b.onclick = function (ev) { ev.preventDefault(); setorForm(j.encarregados.filter(function (e) { return e.nome === b.dataset.sted; })[0], j); }; });
      [].forEach.call(box.querySelectorAll('[data-stadd]'), function (b) { b.onclick = function () { setorPessoas(b.dataset.stadd, ef); }; });
      var marcados = function (nome) { return [].filter.call(box.querySelectorAll('[data-stp]'), function (c) { return c.dataset.stp === nome && c.checked; }).map(function (c) { return c.value; }); };
      [].forEach.call(box.querySelectorAll('[data-sttodos]'), function (t) { t.onchange = function () { [].forEach.call(box.querySelectorAll('[data-stp]'), function (c) { if (c.dataset.stp === t.dataset.sttodos) c.checked = t.checked; }); }; });
      [].forEach.call(box.querySelectorAll('details'), function (d) { d.ontoggle = function () { var b2 = d.querySelector('[data-sted]'); if (d.open && b2) A.stAberto = b2.dataset.sted; }; });
      [].forEach.call(box.querySelectorAll('[data-stloc]'), function (b) { b.onclick = function () {
        var ch = marcados(b.dataset.stloc); if (!ch.length) return done('Marque as pessoas');
        A.stAberto = b.dataset.stloc; busy('Salvando…');
        api('admin_efeLocal', { chapas: ch, local: b.dataset.l }, 60000).then(function () { done(ch.length + ' pessoa(s) em ' + b.dataset.l + ' ✓'); cadSetor(); }).catch(function (x) { done('Erro: ' + x.message); });
      }; });
      [].forEach.call(box.querySelectorAll('[data-stsai]'), function (b) { b.onclick = function () {
        var nome = b.dataset.stsai, ch = marcados(nome); if (!ch.length) return done('Marque as pessoas');
        var dest = ['SEM EQUIPE'].concat(j.encarregados.filter(function (x) { return x.ativo && x.nome !== nome && !x.equipeDe; }).sort(function (a, c) { return ((a.setor ? 'Z' : 'A') + a.disciplina + a.nome).localeCompare((c.setor ? 'Z' : 'A') + c.disciplina + c.nome); }).map(function (x) { return x.nome; }));
        var rot = function (n) { var x = j.encarregados.filter(function (y) { return y.nome === n; })[0]; return !x ? 'Sem equipe (fica livre)' : x.setor ? '🏢 Setor ' + x.disciplina + ' (' + x.nome + ')' : x.disciplina + ' – ' + (x.curto || x.nome); };
        var s2 = sheetUI('<h3>Tirar ' + ch.length + ' pessoa(s) do setor</h3><label class="f" style="margin-top:0">Para onde vão</label><select id="stdest">' + dest.map(function (n) { return '<option value="' + esc(n) + '">' + esc(rot(n)) + '</option>'; }).join('') + '</select>' +
          '<div class="row" style="margin-top:14px"><button class="btn ghost" id="stdx">Cancelar</button><button class="btn" id="stdok">Mover</button></div>');
        s2.querySelector('#stdx').onclick = closeUI;
        s2.querySelector('#stdok').onclick = function () { var d = s2.querySelector('#stdest').value; A.stAberto = nome; busy('Salvando…'); api('admin_efeMover', { chapas: ch, enc: d }, 60000).then(function (r) { closeUI(); done(r.movidas + ' pessoa(s) movida(s) ✓'); cadSetor(); }).catch(function (x) { done('Erro: ' + x.message); }); };
      }; });
    }).catch(cadErro);
  }
  var STLOC = ['CANTEIRO DE OBRA', 'ESCRITÓRIO DA CIDADE', 'FRENTE DE OBRA'];
  function setorSalva(e, mud, msg, novo) {
    var v = { nome: e.nome, curto: e.curto, disciplina: e.disciplina, supervisor: e.supervisor || '', modelo: e.modelo || 'PADRAO', cobra: false, papel: false, armacao: !!e.armacao, solda: !!e.solda, equipeDe: '', ativo: e.ativo !== false, setor: true, local: e.local || '' };
    Object.assign(v, mud);
    busy('Salvando…');
    api('admin_encSave', { orig: novo ? '' : e.nome, e: v, historico: false }, 120000).then(function () { closeUI(); done(msg); cadSetor(); }).catch(function (x) { done('Erro: ' + x.message); });
  }
  function setorForm(e, j) {
    var novo = !e; e = e || { nome: '', curto: '', disciplina: '', ativo: true };
    var b = sheetUI('<h3>' + (novo ? 'Novo setor' : 'Setor ' + esc(e.disciplina)) + '</h3>' +
      '<label class="f" style="margin-top:0">Nome do setor</label><input id="sn" value="' + esc(e.disciplina) + '" autocapitalize="characters" placeholder="Ex.: PLANEJAMENTO" list="snl"><datalist id="snl">' + j.disciplinas.map(function (d) { return '<option value="' + esc(d) + '">'; }).join('') + '</datalist>' +
      '<label class="f">Responsável</label>' + '<input id="sr" autocapitalize="characters" value="' + esc(novo ? '' : e.nome) + '" placeholder="Nome de quem responde pelo setor" list="srl"><datalist id="srl">' + j.encarregados.filter(function (x) { return x.nome !== e.nome && !(x.setor && x.ativo); }).map(function (x) { return '<option value="' + esc(x.nome) + '">' + esc(x.setor ? 'setor inativo' : 'Encarregado de campo · ' + x.disciplina) + '</option>'; }).join('') + ((A.efeCad && A.efeCad.pessoas) || []).filter(function (p) { return p.enc !== 'DESLIGADO'; }).sort(function (a, b) { return (a.enc === e.nome ? 0 : 1) - (b.enc === e.nome ? 0 : 1) || a.nome.localeCompare(b.nome); }).map(function (p) { return '<option value="' + esc(p.nome) + '">' + esc(p.funcao + (p.enc === e.nome ? ' · do setor' : '')) + '</option>'; }).join('') + '</datalist>' + (novo ? '' : '<small class="muted">Para trocar o responsável, escolha outra pessoa. As pessoas do setor continuam nele.</small>') +
      '<label class="f">Local</label><select id="sl"><option value="">— escolha —</option>' + ['CANTEIRO DE OBRA', 'ESCRITÓRIO DA CIDADE', 'FRENTE DE OBRA'].map(function (l) { return '<option' + (e.local === l ? ' selected' : '') + '>' + l + '</option>'; }).join('') + '</select>' +
      '<label class="f">Supervisor (opcional)</label><input id="ss" autocapitalize="characters" value="' + esc(e.supervisor || '') + '" placeholder="🔍 Digite para procurar o supervisor" list="ssl"><datalist id="ssl">' + j.supervisores.concat((A.supCad || []).filter(function (x) { return x.ativo; }).map(function (x) { return x.nome; })).filter(function (x, i, a) { return x && a.indexOf(x) === i; }).sort().map(function (n) { return '<option value="' + esc(n) + '">Supervisor</option>'; }).join('') + ((A.efeCad && A.efeCad.pessoas) || []).filter(function (p) { return p.enc !== 'DESLIGADO'; }).map(function (p) { return '<option value="' + esc(p.nome) + '">' + esc(p.funcao) + '</option>'; }).join('') + '</datalist><small class="muted">Deixe em branco se o setor não tem supervisor.</small>' +
      '<div class="row" style="margin-top:14px;flex-wrap:wrap">' + (novo ? '' : '<button class="btn ghost" id="svolta">↩ Voltar a ser encarregado de campo</button><button class="btn ' + (e.ativo ? 'danger' : 'ghost') + '" id="sat">' + (e.ativo ? 'Desativar' : 'Reativar') + '</button>') + '<button class="btn" id="sok">' + (novo ? 'Criar' : 'Salvar') + '</button></div>');
    b.querySelector('#sok').onclick = function () {
      var sn = b.querySelector('#sn').value.trim(); if (!sn) return done('Informe o nome do setor');
      var lc = b.querySelector('#sl').value, sp = b.querySelector('#ss').value.replace(/\s+/g, ' ').trim().toUpperCase();
      var rv = b.querySelector('#sr').value.replace(/\s+/g, ' ').trim().toUpperCase(), nrm = function (x) { return U().norm(x); };
      var enc = rv && rv !== String(e.nome || '').toUpperCase() ? j.encarregados.filter(function (x) { return nrm(x.nome) === nrm(rv); })[0] : null;
      if (enc && enc.setor && enc.ativo) return done(enc.nome + ' já é responsável do setor ' + enc.disciplina);
      if (enc) {
        var qt = ((A.efeCad && A.efeCad.pessoas) || []).filter(function (p) { return p.enc === enc.nome; }).length;
        if (!confirm(enc.nome + ' hoje é ' + (enc.ativo ? 'encarregado de campo (' + enc.disciplina + ')' : 'encarregado inativo') + '.\n\nAo virar responsável do setor ' + sn + ':\n• ele sai do campo e não faz mais RDA\n• a equipe dele (' + qt + ' pessoa(s)) vem junto para o setor' + (novo ? '' : '\n• as pessoas do setor passam para ele e ' + e.nome + ' deixa de ser o responsável') + '\n\nContinuar?')) return;
        A.stAberto = enc.nome; busy('Salvando…');
        return api('admin_setorAssume', { orig: novo ? '' : e.nome, resp: enc.nome, disciplina: sn, local: lc, supervisor: sp }, 120000).then(function (r) { closeUI(); done(r.nome + ' agora é responsável do setor ' + sn + ' ✓'); cadSetor(); }).catch(function (x) { done('Erro: ' + x.message); });
      }
      if (novo) { var r = b.querySelector('#sr').value.replace(/\s+/g, ' ').trim().toUpperCase() || sn; A.stAberto = r; setorSalva({ nome: r, curto: r.split(' ')[0], disciplina: sn, local: lc, supervisor: sp }, {}, 'Setor criado ✓', true); }
      else {
        var nr = b.querySelector('#sr').value.replace(/\s+/g, ' ').trim().toUpperCase() || e.nome, mud = { disciplina: sn, local: lc, supervisor: sp };
        if (nr !== e.nome) { if (!confirm('Trocar o responsável do setor ' + sn + ' de ' + e.nome + ' para ' + nr + '?')) return; mud.nome = nr; mud.curto = nr.split(' ')[0]; }
        A.stAberto = mud.nome || e.nome; setorSalva(e, mud, 'Salvo ✓');
      }
    };
    var vb = b.querySelector('#svolta'); if (vb) vb.onclick = function () { if (confirm(e.nome + ' volta para a lista de encarregados de campo (app e supervisor). Confira depois a cobrança de RDA no cadastro dele.')) setorSalva(e, { setor: false }, 'Voltou para encarregados ✓'); };
    var at = b.querySelector('#sat'); if (at) at.onclick = function () { if (!e.ativo || confirm('Desativar o setor ' + e.disciplina + '? As pessoas continuam vinculadas até você movê-las.')) setorSalva(e, { ativo: !e.ativo }, e.ativo ? 'Desativado ✓' : 'Reativado ✓'); };
  }
  function setorPessoas(nome, ef) {
    var sel = {}, q = '';
    var desenha = function () {
      var l = ef.pessoas.filter(function (p) { return p.enc !== nome && p.enc !== 'DESLIGADO' && (!q || nf(p.nome + ' ' + p.chapa + ' ' + p.funcao + ' ' + p.enc).indexOf(nf(q)) >= 0); }).sort(function (a, b) { return (a.enc === 'SEM EQUIPE' ? 0 : 1) - (b.enc === 'SEM EQUIPE' ? 0 : 1) || a.nome.localeCompare(b.nome); }).slice(0, 80);
      var b = sheetUI('<h3>Colocar no setor</h3><input id="spq" placeholder="🔍 Procurar" value="' + esc(q) + '"><div style="max-height:52vh;overflow:auto;margin-top:8px">' + l.map(function (p) { return '<label class="person" style="cursor:pointer"><input type="checkbox" data-spc="' + esc(p.chapa) + '"' + (sel[p.chapa] ? ' checked' : '') + ' style="width:24px;height:24px;min-height:0;flex:0 0 24px"><div class="pinfo"><b>' + esc(p.nome) + '</b><small>' + esc(p.funcao || '–') + ' · hoje: ' + esc(p.enc) + '</small></div></label>'; }).join('') + '</div><div class="row" style="margin-top:8px"><button class="btn ghost" id="spx">Cancelar</button><button class="btn" id="spok">Colocar ' + Object.keys(sel).filter(function (c) { return sel[c]; }).length + '</button></div>');
      var i = b.querySelector('#spq'); i.oninput = function () { q = i.value; desenha(); var n = document.getElementById('spq'); n.focus(); n.setSelectionRange(q.length, q.length); };
      [].forEach.call(b.querySelectorAll('[data-spc]'), function (c) { c.onchange = function () { sel[c.dataset.spc] = c.checked; desenha(); }; });
      b.querySelector('#spx').onclick = closeUI;
      b.querySelector('#spok').onclick = function () {
        var ch = Object.keys(sel).filter(function (c) { return sel[c]; }); if (!ch.length) return done('Marque as pessoas');
        busy('Salvando…'); api('admin_efeMover', { chapas: ch, enc: nome }, 60000).then(function () { closeUI(); done(ch.length + ' pessoa(s) no setor ✓'); cadSetor(); }).catch(function (e) { done('Erro: ' + e.message); });
      };
    };
    desenha();
  }

  /* ----- 🖨 quadro de equipes em PDF (A4 deitado) ----- */
  function quadroUI() {
    var b = sheetUI('<h3>🖨 Quadro de equipes</h3><p class="small muted" style="margin-top:0">A4 deitado, equipes em duas colunas, encarregado destacado no topo de cada equipe. Também sai em Excel.</p>' +
      '<label class="f">Modelo</label><select id="qmod"><option value="disc">Por disciplina (uma folha por disciplina)</option><option value="sup">Por supervisor (igual ao quadro do supervisor)</option></select>' +
      '<div id="qsupw" class="hidden"><label class="f">Supervisor</label><select id="qsup"><option value="">Carregando…</option></select></div>' +
      '<label class="person" style="cursor:pointer;margin-top:10px"><input type="checkbox" id="qjun" checked style="width:24px;height:24px;min-height:0;flex:0 0 24px"><div class="pinfo"><b>Juntar grupos pequenos na mesma folha</b><small>Só no PDF: se o grupo cabe no espaço que sobrou, não abre folha nova</small></div></label>' +
      '<label class="person" style="cursor:pointer"><input type="checkbox" id="qset" checked style="width:24px;height:24px;min-height:0;flex:0 0 24px"><div class="pinfo"><b>Incluir setores de apoio</b><small>Por supervisor: os setores entram no quadro do supervisor responsável</small></div></label>' +
      '<label class="person" style="cursor:pointer"><input type="checkbox" id="qsem" checked style="width:24px;height:24px;min-height:0;flex:0 0 24px"><div class="pinfo"><b>Incluir quem está sem equipe</b></div></label>' +
      '<div class="row" style="margin-top:12px"><button class="btn ghost" id="qx">Cancelar</button><button class="btn ok" id="qxl">📊 Gerar Excel</button><button class="btn" id="qok">📄 Gerar PDF</button></div>');
    var ef = null, selS = b.querySelector('#qsup');
    var carrega = api('admin_efeList').then(function (r) {
      ef = r; var sups = {};
      (r.encInfo || []).forEach(function (e) { if (e.supervisor) sups[e.supervisor] = 1; });
      selS.innerHTML = '<option value="*">Todos (uma folha por supervisor)</option>' + Object.keys(sups).sort().map(function (k) { return '<option>' + esc(k) + '</option>'; }).join('');
      return r;
    });
    carrega.catch(function (e) { selS.innerHTML = '<option value="">Erro: ' + esc(e.message) + '</option>'; });
    b.querySelector('#qmod').onchange = function () { b.querySelector('#qsupw').classList.toggle('hidden', this.value !== 'sup'); };
    var opc = function () { return { juntar: b.querySelector('#qjun').checked, modo: b.querySelector('#qmod').value, sup: selS.value || '*', setores: b.querySelector('#qset').checked, sem: b.querySelector('#qsem').checked }; };
    b.querySelector('#qx').onclick = closeUI;
    b.querySelector('#qok').onclick = function () { var o = opc(); closeUI(); quadroPdf(o, ef); };
    b.querySelector('#qxl').onclick = function () { var o = opc(); closeUI(); quadroXlsx(o, ef); };
  }
  function quadroDisc(ef, o) {
    var info = ef.encInfo || [], porEnc = {};
    ef.pessoas.forEach(function (p) { if (p.enc !== 'DESLIGADO') (porEnc[p.enc] = porEnc[p.enc] || []).push(p); });
    var ordena = function (enc, l) { return window.ordenaEquipe(enc, l); };
    // encarregado que está trabalhando na equipe de outro (ex.: Evandes na equipe do Diogo): sem quadro vazio
    var emOutra = function (e) { return !(porEnc[e.nome] || []).length && Object.keys(porEnc).some(function (k) { return k !== e.nome && k !== 'DESLIGADO' && porEnc[k].some(function (p) { return window.mesmoNome(p.nome, e.nome); }); }); };
    var eqDe = function (e, extra) {
      var ps = ordena(e.nome, porEnc[e.nome] || []), cob = info.filter(function (x) { return x.equipeDe === e.nome; }).map(function (x) { return x.curto || x.nome; });
      return Object.assign({ disc: e.disciplina || '', local: e.local || (e.setor ? '' : 'FRENTE DE OBRA'), sup: e.supervisor || '', enc: e.nome, obs: cob.length ? 'RDA também por ' + cob.join(', ') : '', pessoas: ps, mod: ps.filter(function (p) { return p.mo === 'MOD'; }).length, moi: ps.filter(function (p) { return p.mo === 'MOI'; }).length }, extra || {});
    };
    var campo = info.filter(function (e) { return !e.setor && !e.equipeDe && !emOutra(e); }), gr = {}, conhecidos = {};
    info.forEach(function (e) { conhecidos[e.nome] = 1; });
    campo.forEach(function (e) { var k = o.modo === 'sup' ? (e.supervisor || 'SEM SUPERVISOR') : (e.disciplina || 'SEM DISCIPLINA'); (gr[k] = gr[k] || []).push(e); });
    var grupos = Object.keys(gr).sort().map(function (k) {
      var eqs = gr[k].sort(function (a, b) { return (o.modo === 'sup' ? a.disciplina + a.curto : a.curto || a.nome).localeCompare(o.modo === 'sup' ? b.disciplina + b.curto : b.curto || b.nome); }).map(function (e) { return eqDe(e); });
      var tot = eqs.reduce(function (t, q) { return t + q.pessoas.length; }, 0), outros = {};
      gr[k].forEach(function (e) { outros[o.modo === 'sup' ? e.disciplina : e.supervisor || '–'] = 1; });
      return { titulo: (o.modo === 'sup' ? 'SUPERVISOR: ' : '') + k, sub: (o.modo === 'sup' ? 'Disciplinas: ' : 'Supervisor(es): ') + Object.keys(outros).sort().join(', ') + '   ·   ' + eqs.length + ' equipe(s)   ·   ' + tot + ' pessoa(s)', equipes: eqs };
    });
    var orf = Object.keys(porEnc).filter(function (k) { return k !== 'SEM EQUIPE' && !conhecidos[k]; });
    if (orf.length) grupos.push({ titulo: 'OUTRAS EQUIPES (encarregado inativo ou fora do cadastro)', equipes: orf.sort().map(function (k) { return { sup: '', enc: k, pessoas: ordena(k, porEnc[k]) }; }) });
    if (o.setores) { var st = info.filter(function (e) { return e.setor; }).sort(function (a, b) { return ((a.local || 'ZZ') + a.disciplina).localeCompare((b.local || 'ZZ') + b.disciplina); }); if (st.length) grupos.push({ titulo: 'SETORES DE APOIO', sub: st.length + ' setor(es)', equipes: st.map(function (e) { return eqDe(e, { rotSup: 'RESPONSÁVEL', sup: e.nome, rotulo: 'SETOR', enc: e.disciplina + (e.local ? ' – ' + e.local : ''), encLista: e.disciplina }); }) }); }
    if (o.sem && (porEnc['SEM EQUIPE'] || []).length) { var se = porEnc['SEM EQUIPE']; grupos.push({ titulo: 'SEM EQUIPE', sub: se.length + ' pessoa(s) aguardando equipe', equipes: [{ sup: '–', enc: 'SEM EQUIPE', pessoas: ordena('~', se).map(function (p) { p.lider = 0; return p; }) }] }); }
    return { titulo: 'QUADRO DE EQUIPES POR ' + (o.modo === 'sup' ? 'SUPERVISOR' : 'DISCIPLINA'), grupos: grupos };
  }
  /* lista de quadros (cada um vira um documento/aba) */
  function quadroDados(ef, o) {
    if (o.modo !== 'sup') { var D = quadroDisc(ef, o); D.nome = 'Por disciplina'; return [D]; }
    var base = quadroDisc(ef, { modo: 'sup', setores: false, sem: false }), info = ef.encInfo || [], out = [];
    var setores = o.setores ? quadroDisc(ef, { modo: 'disc', setores: true, sem: false }).grupos.filter(function (g) { return g.titulo === 'SETORES DE APOIO'; })[0] : null;
    base.grupos.forEach(function (g) {
      if (g.titulo.indexOf('SUPERVISOR: ') !== 0) { if (o.sup === '*') out.push({ titulo: 'QUADRO DE EQUIPES – OUTRAS EQUIPES', nome: 'Outras equipes', grupos: [g] }); return; }
      var nome = g.titulo.slice(12); if (o.sup !== '*' && nome !== o.sup) return;
      var gr = {};
      g.equipes.forEach(function (q) { var e = info.filter(function (x) { return x.nome === q.enc; })[0] || {}; var k = e.disciplina || 'SEM DISCIPLINA'; (gr[k] = gr[k] || []).push(q); });
      var grupos = Object.keys(gr).sort().map(function (k) { var eqs = gr[k]; return { titulo: k, sub: eqs.length + ' equipe(s)   ·   ' + eqs.reduce(function (t, q) { return t + q.pessoas.length; }, 0) + ' pessoa(s)', equipes: eqs }; });
      if (setores) { var meus = setores.equipes.filter(function (q) { var e = info.filter(function (x) { return x.setor && x.nome === q.sup; })[0]; return e && e.supervisor === nome; }); if (meus.length) grupos.push({ titulo: 'SETORES DE APOIO', sub: meus.length + ' setor(es)', equipes: meus }); }
      out.push({ titulo: 'QUADRO DE EQUIPES – SUPERVISOR ' + nome, nome: nome, grupos: grupos });
    });
    if (setores && o.sup === '*') { var sem = setores.equipes.filter(function (q) { var e = info.filter(function (x) { return x.setor && x.nome === q.sup; })[0]; return !e || !e.supervisor; }); if (sem.length) out.push({ titulo: 'QUADRO DE EQUIPES – SETORES SEM SUPERVISOR', nome: 'Setores', grupos: [{ titulo: 'SETORES DE APOIO', sub: sem.length + ' setor(es)', equipes: sem }] }); }
    if (o.sem) { var sg = quadroDisc(ef, { modo: 'disc', setores: false, sem: true }).grupos.filter(function (g) { return g.titulo === 'SEM EQUIPE'; })[0]; if (sg) out.push({ titulo: 'QUADRO DE EQUIPES – SEM EQUIPE', nome: 'Sem equipe', grupos: [sg] }); }
    return out;
  }
  function quadroEf(ef) { return ef ? Promise.resolve(ef) : api('admin_efeList'); }
  function quadroArq(o, ext) { return today() + ' - Quadro de equipes ' + (o.modo === 'sup' ? (o.sup === '*' ? 'por supervisor' : '- ' + o.sup) : 'por disciplina') + '.' + ext; }
  function quadroPdf(o, ef) {
    busy('Montando o quadro…');
    Promise.all([quadroEf(ef), prepPdf()]).then(function (x) {
      var L = quadroDados(x[0], o), agora = new Date();
      if (!L.length) throw new Error('nada para mostrar');
      return window.newPdfDoc().then(function (doc) { L.forEach(function (D) { window.buildQuadroEquipesPdf(D, { juntar: o.juntar, logo: x[1], emitido: br(today()) + ' ' + agora.toTimeString().slice(0, 5) + (o.modo === 'sup' && D.nome ? ' · ' + D.nome : '') }, doc); }); return doc.save(quadroArq(o, 'pdf')); });
    }).then(function () { done('PDF pronto ✓'); }).catch(function (e) { done('Erro: ' + e.message); });
  }
  /* Excel: uma aba por quadro no modelo do PDF + aba Lista */
  function quadroAba(D, emitido, logo) {
    var C = [], M = [], r = 0, put = function (rr, c, v, st) { C.push([rr, c, v, st]); }, mg = function (r1, c1, r2, c2, v, st) { for (var i = r1; i <= r2; i++) for (var j = c1; j <= c2; j++) put(i, j, i === r1 && j === c1 ? v : '', st); if (r2 > r1 || c2 > c1) M.push([r1, c1, r2, c2]); };
    // cabeçalho no modelo do Organograma: logo, título e Contrato/Data Status/PMO/REV
    var H = {};
    mg(0, 0, 3, 0, '', 27);
    mg(0, 1, 3, 4, D.titulo + '\n' + 'PABH 059 25 - AURA MINERALS - BRITAGEM - ALMAS-TO', 35);
    put(0, 5, 'Contrato:', '36:7'); put(1, 5, 'PABH 059 25', '37:11'); put(2, 5, 'Data Status:', '36:7'); put(3, 5, emitido, '37:11');
    put(0, 6, 'PMO', 26); put(1, 6, 'ORGANOGRAMA', 26); put(2, 6, 'REV.:00', 26); put(3, 6, 'PÁGINA: 1 DE 1', 26);
    r = 5;
    var bloco = function (eq, c, y) {
      mg(y, c, y, c, (eq.rotSup || 'SUPERVISOR') + ':', 5); mg(y, c + 1, y, c + 2, eq.sup || '–', 6); y++;
      mg(y, c, y, c, (eq.rotulo || 'ENCARREGADO') + ':', 7); mg(y, c + 1, y, c + 2, (eq.enc || '') + (eq.obs ? '   ·   ' + eq.obs : ''), 8); y++;
      ['MATRÍCULA', 'NOME', 'FUNÇÃO'].forEach(function (t, i) { put(y, c + i, t, 9); }); y++;
      if (!eq.pessoas.length) { mg(y, c, y, c + 2, 'Ninguém na equipe', 17); y++; }
      eq.pessoas.forEach(function (q) { var L = q.lider ? 3 : 0; put(y, c, q.chapa, 10 + L); put(y, c + 1, q.nome, 11 + L); put(y, c + 2, q.funcao, 12 + L); y++; });
      var mod = eq.pessoas.filter(function (q) { return q.mo === 'MOD'; }).length, moi = eq.pessoas.filter(function (q) { return q.mo === 'MOI'; }).length;
      mg(y, c, y, c + 2, 'TOTAL: ' + eq.pessoas.length + '   ·   MOD ' + mod + '   ·   MOI ' + moi, 16); return y + 1;
    };
    D.grupos.forEach(function (g) {
      mg(r, 0, r, 6, g.titulo + (g.sub ? '   ·   ' + g.sub : ''), 4); r += 2;
      for (var i = 0; i < g.equipes.length; i += 2) { var y1 = bloco(g.equipes[i], 0, r), y2 = g.equipes[i + 1] ? bloco(g.equipes[i + 1], 4, r) : r; r = Math.max(y1, y2) + 1; }
      r++;
    });
    return { cells: C, merges: M, widths: [32.1, 40, 32, 3, 14, 40, 32], heights: H, landscape: true, frame: true, img: logo ? { data: logo, c: 0, r: 0, dx: 6, dy: 7, w: 218, h: 59 } : null };
  }
  // local de trabalho na lista: o nome cadastrado (CANTEIRO DE OBRA, ESCRITÓRIO DA CIDADE, FRENTE DE OBRA)
  function localTrab(l) { return String(l || '').toUpperCase() || '-'; }
  function quadroXlsx(o, ef) {
    busy('Montando a planilha…');
    Promise.all([quadroEf(ef), loadScript('jszip.min.js').then(function () { return loadScript('xlsxw.js'); }), toDataURL('logo.jpg').catch(function () { return ''; })]).then(function (x) {
      var L = quadroDados(x[0], o), logo = x[2], emit = br(today()), usados = {}, lista = [['Quadro', 'Disciplina', 'Supervisor / Responsável', 'Encarregado / Setor', 'Local de trabalho', 'Matrícula', 'Nome', 'Função', 'MOD/MOI', 'Líder']];
      if (!L.length) throw new Error('nada para mostrar');
      var abas = L.map(function (D) {
        var n = String(D.nome || 'Quadro').replace(/[\\\/\?\*\[\]:]/g, ' ').slice(0, 28), k = n, i = 2; while (usados[k.toUpperCase()]) k = n.slice(0, 26) + ' ' + i++; usados[k.toUpperCase()] = 1;
        D.grupos.forEach(function (g) { g.equipes.forEach(function (eq) { eq.pessoas.forEach(function (q) { lista.push([D.nome || '', eq.disc || g.titulo, eq.sup || '', eq.encLista || eq.enc || '', localTrab(q.local || eq.local), q.chapa, q.nome, q.funcao, q.mo || '', q.lider ? 'SIM' : '']); }); }); });
        return Object.assign({ name: k }, quadroAba(D, emit, logo));
      });
      abas.push({ name: 'Lista', rows: lista, head: { titulo: 'LISTA NOMINAL POR EQUIPE', emitido: emit }, img: logo ? { data: logo, c: 0, r: 0, dx: 6, dy: 7, w: 218, h: 59 } : null });
      return window.makeXlsx(abas).then(function (blob) { download(blob, quadroArq(o, 'xlsx')); done('Planilha pronta ✓ (' + (lista.length - 1) + ' pessoas)'); });
    }).catch(function (e) { done('Erro: ' + e.message); });
  }

  /* ----- equipamentos ----- */
  function cadEqp(j) {
    var box = document.getElementById('cadbox');
    if (!j) return api('admin_eqpList').then(function (r) { A.eqpCad = r; cadEqp(r); }).catch(cadErro);
    var f = A.eqpBusca || '';
    var lista = j.itens.filter(function (e) { return !f || U().norm(e.d + ' ' + e.t + ' ' + e.p + ' ' + e.f).indexOf(U().norm(f)) >= 0; });
    var man = j.itens.filter(function (e) { return e.o === 'MANUAL'; }).length;
    box.innerHTML = '<div class="card"><div class="row" style="align-items:center"><input id="qbusca" placeholder="🔍 Procurar descrição, TAG, placa ou fornecedor" value="' + esc(f) + '"><button class="btn" id="qnovo" style="flex:0 0 auto">＋ Novo</button></div>' +
      '<p class="small muted" style="margin-bottom:0">' + j.itens.length + ' equipamentos' + (man ? ' (' + man + ' cadastrado(s)/editado(s) aqui)' : '') + '. É a lista que o encarregado vê no RDA. O que você cadastrar ou editar aqui <b>fica</b> mesmo quando a posição de frota for importada de novo.</p></div>' +
      '<div class="card">' + (lista.map(function (e) {
        return '<div class="rdaline" data-qi="' + e.i + '" style="cursor:pointer"><div class="tx"><b>' + esc(e.d) + '</b><small>' + [e.t && 'TAG ' + e.t, e.p && 'Placa/série ' + e.p, e.f].filter(Boolean).map(esc).join(' · ') + '</small></div>' + (e.o === 'MANUAL' ? '<span class="tag">Editado aqui</span>' : '') + '<span class="muted">›</span></div>';
      }).join('') || '<p class="empty">Nenhum equipamento encontrado</p>') + '</div>';
    var qb = document.getElementById('qbusca');
    qb.oninput = function () { A.eqpBusca = qb.value; var pos = qb.selectionStart; cadEqp(j); var n = document.getElementById('qbusca'); n.focus(); n.setSelectionRange(pos, pos); };
    document.getElementById('qnovo').onclick = function () { eqpForm(null); };
    [].forEach.call(box.querySelectorAll('[data-qi]'), function (r) { r.onclick = function () { eqpForm(j.itens.filter(function (e) { return e.i === +r.dataset.qi; })[0]); }; });
  }
  function eqpForm(e) {
    var novo = !e; e = e || { d: '', t: '', p: '', f: '' };
    var b = sheetUI('<h3>' + (novo ? 'Novo equipamento' : 'Editar equipamento') + '</h3>' +
      '<label class="f" style="margin-top:0">Descrição</label><input id="qd" value="' + esc(e.d) + '" autocapitalize="characters" placeholder="Ex.: GUINDASTE 50T">' +
      '<label class="f">TAG</label><input id="qt" value="' + esc(e.t) + '" autocapitalize="characters">' +
      '<label class="f">Placa / série</label><input id="qp" value="' + esc(e.p) + '" autocapitalize="characters">' +
      '<label class="f">Fornecedor</label><input id="qf" value="' + esc(e.f) + '" autocapitalize="characters">' +
      (novo ? '' : '<p class="small muted">RDAs já enviados continuam com o equipamento escrito como estava.</p>') +
      '<div class="row" style="margin-top:14px">' + (novo ? '' : '<button class="btn danger" id="qrm">Excluir</button>') + '<button class="btn" id="qok">' + (novo ? 'Cadastrar' : 'Salvar') + '</button></div>');
    var go = function (rm) {
      busy('Salvando…');
      api('admin_eqpSave', { orig: novo ? null : { i: e.i, d: e.d }, item: { d: b.querySelector('#qd').value, t: b.querySelector('#qt').value, p: b.querySelector('#qp').value, f: b.querySelector('#qf').value }, remove: !!rm })
        .then(function (r) { closeUI(); done(rm ? 'Excluído ✓' : 'Salvo ✓'); A.eqpCad = r; cadEqp(r); }).catch(function (x) { done('Erro: ' + x.message); });
    };
    b.querySelector('#qok').onclick = function () { go(false); };
    var rm = b.querySelector('#qrm'); if (rm) rm.onclick = function () { if (confirm('Excluir ' + e.d + ' da lista?' + (e.o === 'MANUAL' ? '' : '\n\nSe ele continuar na posição de frota, volta na próxima importação.'))) go(true); };
  }

  function cadAreas(j) {
    var box = document.getElementById('cadbox');
    if (!j) return api('admin_areas').then(function (r) { cadAreas(r); }).catch(cadErro);
    var f = A.areaBusca || '';
    var lista = j.areas.filter(function (a) { return !f || U().norm(a.c + ' ' + a.n).indexOf(U().norm(f)) >= 0; });
    box.innerHTML = '<div class="card"><div class="row" style="align-items:center"><input id="abusca" placeholder="🔍 Procurar" value="' + esc(f) + '"><button class="btn" id="anova" style="flex:0 0 auto">＋ Nova</button></div>' +
      '<p class="small muted" style="margin-bottom:0">' + j.areas.length + ' áreas. É a lista que o encarregado vê ao escolher a área da atividade. Mudanças chegam no celular na próxima vez que ele abrir o app com internet.</p></div>' +
      '<div class="card">' + (lista.map(function (a, i) {
        return '<div class="rdaline" data-ai="' + j.areas.indexOf(a) + '" style="cursor:pointer"><div class="tx"><b>' + (a.c ? esc(a.c) + ' – ' : '') + esc(a.n) + '</b><small>' + (a.c ? '' : 'sem código · ') + (a.tags ? a.tags + ' TAG(s) desta área' : 'nenhuma TAG ligada') + '</small></div><span class="muted">›</span></div>';
      }).join('') || '<p class="empty">Nenhuma área encontrada</p>') + '</div>';
    var ab = document.getElementById('abusca');
    ab.oninput = function () { A.areaBusca = ab.value; var pos = ab.selectionStart; cadAreas(j); var n = document.getElementById('abusca'); n.focus(); n.setSelectionRange(pos, pos); };
    document.getElementById('anova').onclick = function () { areaForm(null, j); };
    [].forEach.call(box.querySelectorAll('[data-ai]'), function (r) { r.onclick = function () { areaForm(j.areas[+r.dataset.ai], j); }; });
  }
  function areaForm(a, j) {
    var nova = !a; a = a || { c: '', n: '' };
    var b = sheetUI('<h3>' + (nova ? 'Nova área' : 'Editar área') + '</h3>' +
      '<label class="f" style="margin-top:0">Código <span class="muted small">(opcional, ex.: 1050)</span></label><input id="ac" value="' + esc(a.c) + '" inputmode="numeric">' +
      '<label class="f">Nome</label><input id="an" value="' + esc(a.n) + '" autocapitalize="characters" placeholder="Ex.: PENEIRAMENTO SECUNDÁRIO">' +
      (nova ? '' : '<p class="small muted">RDAs já enviados continuam com a área escrita como estava.' + (a.tags ? ' Se mudar o código, as ' + a.tags + ' TAG(s) ligadas ao código ' + esc(a.c) + ' deixam de aparecer no filtro desta área.' : '') + '</p>') +
      '<div class="row" style="margin-top:14px">' + (nova ? '' : '<button class="btn danger" id="arm">Excluir</button>') + '<button class="btn" id="aok">' + (nova ? 'Cadastrar' : 'Salvar') + '</button></div>');
    var go = function (rm) {
      busy('Salvando…');
      api('admin_areaSave', { orig: nova ? null : a, area: { c: b.querySelector('#ac').value, n: b.querySelector('#an').value }, remove: !!rm }).then(function (r) {
        closeUI(); done(rm ? 'Área excluída ✓' : 'Salvo ✓'); cadAreas(r);
      }).catch(function (x) { done('Erro: ' + x.message); });
    };
    b.querySelector('#aok').onclick = function () { go(false); };
    var rm = b.querySelector('#arm');
    if (rm) rm.onclick = function () { if (confirm('Excluir a área ' + (a.c ? a.c + ' – ' : '') + a.n + '?\n\nEla some da lista do app. RDAs já enviados continuam com a área escrita.')) go(true); };
  }

  /* ---------- quem faz RDA ---------- */
  function quemFaz() {
    busy('Carregando…');
    api('admin_list', { de: today(), ate: today() }).then(function (j) {
      done('');
      var encs = j.encarregados.slice().sort(function (a, b) { return (a.disciplina + a.nome).localeCompare(b.disciplina + b.nome); });
      var b = sheetUI('<h3>👷 Quem faz RDA</h3><p class="small muted"><b>📱 App</b>: entra no controle de recebimento e recebe os alertas de prazo e os lembretes de hora extra. <b>📝 Papel</b>: faz o RDA manual – continua no controle de recebimento (toque em “✓ Recebi” quando o papel chegar), mas não recebe alertas no app.</p>' +
        encs.map(function (e) { var m = e.cobra ? 'APP' : e.papel ? 'PAPEL' : 'NAO'; return '<div class="person"><div class="pinfo"><b>' + esc(e.nome) + '</b><small>' + esc(e.disciplina) + '</small></div><select data-cb="' + esc(e.nome) + '" data-v="' + m + '" style="flex:0 0 120px;min-height:40px"><option value="APP"' + (m === 'APP' ? ' selected' : '') + '>📱 App</option><option value="PAPEL"' + (m === 'PAPEL' ? ' selected' : '') + '>📝 Papel</option><option value="NAO"' + (m === 'NAO' ? ' selected' : '') + '>Não faz</option></select></div>'; }).join('') +
        '<button class="btn block" style="margin-top:12px" onclick="document.getElementById(\'sheet\').classList.add(\'hidden\')">Fechar</button>');
      [].forEach.call(b.querySelectorAll('[data-cb]'), function (c) {
        c.onchange = function () { var v = c.value; api('admin_setCobra', { enc: c.dataset.cb, modo: v, cobra: v === 'APP' }).then(function () { c.dataset.v = v; done('Salvo ✓'); }).catch(function (e) { done('Erro: ' + e.message); c.value = c.dataset.v; }); };
      });
    }).catch(function (e) { done('Erro: ' + e.message); });
  }

  /* ---------- avisos (sininho da administração) ---------- */
  function avisos() {
    var el = document.getElementById('adm');
    var perm = ('Notification' in window) ? Notification.permission : 'indisponível';
    el.innerHTML = '<div class="card"><div class="card-h"><h2>Notificações neste aparelho</h2></div><p class="small muted" style="margin-top:0">Você recebe um resumo a cada hora com as novidades (RDAs enviados, alterados ou atrasados, pedidos de hora extra, mudanças de equipe). O mesmo resumo vai para o seu e-mail.</p>' +
      '<div class="row"><button class="btn orange" id="anot">🔔 ' + (perm === 'granted' ? 'Reativar notificações' : 'Ativar notificações') + '</button><button class="btn ghost" id="atest">Enviar teste</button></div>' +
      '<button class="btn ghost block" style="margin-top:8px" id="ainst">📲 Instalar como aplicativo</button></div><div class="card"><div class="card-h"><h2>Últimos avisos</h2></div><div id="alist"><p class="empty">Carregando…</p></div></div>';
    document.getElementById('ainst').onclick = function () {
      if (!/admin\.html$/.test(location.pathname)) { location.href = 'admin.html#admin'; return; }
      window.RDA_INSTALL();
    };
    if (!/admin\.html$/.test(location.pathname)) document.getElementById('ainst').textContent = '📲 Instalar o app da administração';
    else document.getElementById('ainst').insertAdjacentHTML('afterend', '<p class="small muted" style="margin:6px 0 0">Instala o ícone <b>RDA Admin</b>, separado do app dos encarregados.</p>');
    document.getElementById('anot').onclick = function () {
      window.RDA_PUSH.setVapid(sessionStorage.getItem('rda_vapid'));
      window.RDA_PUSH.ativar(function (sub) { return api('admin_pushSubscribe', { sub: sub }).then(function (r) { return DB.put('kv', 'adminToken', r.token); }); });
    };
    document.getElementById('atest').onclick = function () { busy('Enviando…'); api('admin_testPush').then(function (r) { done(r.enviados ? 'Teste enviado para ' + r.enviados + ' aparelho(s)' : 'Nenhum aparelho com notificação ativa'); }).catch(function (e) { done('Erro: ' + e.message); }); };
    api('admin_inbox').then(function (r) {
      document.getElementById('alist').innerHTML = (r.mensagens || []).map(function (m) {
        return '<div style="border-left:4px solid #0b2a5b;background:#f6f8fb;border-radius:10px;padding:10px 12px;margin-bottom:8px"><b>' + esc(m.titulo) + '</b><div class="small" style="white-space:pre-line;margin-top:4px">' + esc(m.texto) + '</div><small class="muted">' + esc(br(m.em.slice(0, 10))) + ' ' + esc(m.em.slice(11, 16)) + '</small></div>';
      }).join('') || '<p class="empty">Nenhum aviso ainda. O primeiro resumo chega na próxima hora cheia em que houver novidade.</p>';
    }).catch(function (e) { document.getElementById('alist').innerHTML = '<div class="alert bad">' + esc(e.message) + '</div>'; });
  }

  /* ---------- mensagens para os encarregados ---------- */
  function mensagens() {
    var el = document.getElementById('adm');
    el.innerHTML = '<p class="empty">Carregando…</p>';
    api('admin_list', { de: today(), ate: today() }).then(function (j) {
      var encs = j.encarregados.slice().sort(function (a, b) { return (a.disciplina + a.nome).localeCompare(b.disciplina + b.nome); });
      var discs = []; encs.forEach(function (e) { if (discs.indexOf(e.disciplina) < 0) discs.push(e.disciplina); });
      var sel = {};
      el.innerHTML = '<div class="card"><div class="card-h"><h2>✉️ Novo aviso</h2></div><label class="f" style="margin-top:0">Título</label><input id="mt" maxlength="60" placeholder="Ex.: Reunião de segurança">' +
        '<label class="f">Mensagem</label><textarea id="mx" placeholder="Escreva o aviso"></textarea>' +
        '<label class="f">Para quem</label><div class="chips"><button data-q="todos">Todos</button><button data-q="rda">Quem faz RDA</button><button data-q="nenhum">Limpar</button></div>' +
        '<div class="small muted">Por disciplina:</div><div class="chips">' + discs.map(function (d) { return '<button data-d="' + esc(d) + '">' + esc(d) + '</button>'; }).join('') + '</div>' +
        '<div id="mlist" style="max-height:340px;overflow:auto;border:1px solid var(--line);border-radius:10px;padding:0 10px;margin-top:6px"></div>' +
        '<button class="btn orange block" id="msend" style="margin-top:12px">📤 Enviar aviso</button></div>';
      function draw() {
        document.getElementById('mlist').innerHTML = encs.map(function (e) { return '<label class="person" style="cursor:pointer;padding:6px 0"><input type="checkbox" data-p="' + esc(e.nome) + '"' + (sel[e.nome] ? ' checked' : '') + ' style="width:24px;height:24px;min-height:0;flex:0 0 24px"><div class="pinfo"><b style="font-size:15px">' + esc(e.nome) + '</b><small>' + esc(e.disciplina) + '</small></div></label>'; }).join('');
        [].forEach.call(document.querySelectorAll('[data-p]'), function (c) { c.onchange = function () { sel[c.dataset.p] = c.checked; cnt(); }; });
        cnt();
      }
      function cnt() { var n = Object.keys(sel).filter(function (k) { return sel[k]; }).length; document.getElementById('msend').textContent = '📤 Enviar aviso' + (n ? ' para ' + n + ' pessoa(s)' : ''); }
      [].forEach.call(el.querySelectorAll('[data-q]'), function (b) { b.onclick = function () { var q = b.dataset.q; sel = {}; if (q !== 'nenhum') encs.forEach(function (e) { if (q === 'todos' || e.cobra) sel[e.nome] = true; }); draw(); }; });
      [].forEach.call(el.querySelectorAll('[data-d]'), function (b) { b.onclick = function () { encs.forEach(function (e) { if (e.disciplina === b.dataset.d) sel[e.nome] = true; }); draw(); }; });
      draw();
      document.getElementById('msend').onclick = function () {
        var para = Object.keys(sel).filter(function (k) { return sel[k]; }), t = document.getElementById('mt').value.trim(), x = document.getElementById('mx').value.trim();
        if (!t || !x) return done('Preencha o título e a mensagem');
        if (!para.length) return done('Escolha para quem enviar');
        if (!confirm('Enviar "' + t + '" para ' + para.length + ' encarregado(s)?')) return;
        busy('Enviando…');
        api('admin_sendMsg', { para: para, titulo: t, texto: x }, 120000).then(function (r) { done('Aviso enviado para ' + r.enviados + ' encarregado(s) ✓'); mensagens(); }).catch(function (e) { done('Erro: ' + e.message); });
      };
    }).catch(function (e) { el.innerHTML = '<div class="alert bad">' + esc(e.message) + '</div>'; });
  }

  /* ---------- ajuda da administração ---------- */
  var TOUR_ADM = [
    ['🧭', 'Abas agrupadas', 'As abas ficam em 5 grupos: <b>📊 RDAs</b> (recebimento, exportação, importar), <b>📅 Escalas</b> (horas extras, folgas, feriados), <b>🛠 Campo</b> (juntas, punch list, cabos), <b>💬 Comunicação</b> (avisos, mensagens, links) e <b>🗂 Cadastro</b>. Dentro de cada grupo, os botões logo abaixo levam às partes.'],
    ['📊', 'Recebimento', 'Mostra quem entregou o RDA, quem está no prazo (até 09:00 do próximo dia de atividade) e quem está atrasado. Toque num dia sem RDA para marcar a situação (folga de campo, paralisação…). Em <b>"Quem faz RDA"</b> você escolhe quem é cobrado.'],
    ['📄', 'RDAs e exportação', 'Escolha o período e baixe o <b>PDF</b> (no modelo do RDA impresso, com as fotos) ou a <b>planilha</b> com todos os registros e o controle de recebimento.'],
    ['⏱', 'Horas extras', 'Aprove ou reprove os pedidos de extensão e escala. Daqui saem as <b>permissões</b> em PDF e a lista nominal do dia.'],
    ['🔔', 'Avisos', 'Ative as notificações neste aparelho para receber o resumo de hora em hora. O mesmo resumo vai para o seu e-mail.'],
    ['✉️', 'Mensagens', 'Envie avisos para todos, por disciplina ou para pessoas escolhidas. Eles recebem no celular e no sininho do app.'],
    ['⬆️', 'Programação, frota e projetos', 'Toda semana importe a programação semanal; quando mudar a frota, importe a posição de frota; quando sair revisão nova no Greendocs, importe a lista de projetos. Em <b>📅 Feriados</b> marque os feriados da obra.']
  ];
  function tourAdmin(force) {
    DB.get('kv', 'tourAdm1').then(function (v) {
      if (v && !force) return;
      var i = 0;
      function step() {
        var t = TOUR_ADM[i];
        var b = sheetUI('<div style="text-align:center;font-size:50px;margin:4px 0">' + t[0] + '</div><h3 style="text-align:center">' + t[1] + '</h3><div style="font-size:16px;line-height:1.5">' + t[2] + '</div>' +
          '<div style="display:flex;justify-content:center;gap:6px;margin:14px 0">' + TOUR_ADM.map(function (_, k) { return '<span style="width:9px;height:9px;border-radius:50%;background:' + (k === i ? 'var(--navy)' : '#c9d1dd') + '"></span>'; }).join('') + '</div>' +
          '<div class="row"><button class="btn ghost" id="tb">' + (i ? '‹ Voltar' : 'Pular') + '</button><button class="btn" id="tn">' + (i === TOUR_ADM.length - 1 ? 'Começar ✓' : 'Próximo ›') + '</button></div>');
        b.querySelector('#tn').onclick = function () { if (i === TOUR_ADM.length - 1) { closeUI(); DB.put('kv', 'tourAdm1', 1); } else { i++; step(); } };
        b.querySelector('#tb').onclick = function () { if (i) { i--; step(); } else { closeUI(); DB.put('kv', 'tourAdm1', 1); } };
      }
      step();
    });
  }


  /* ---------- folgas de campo ---------- */
  function folgas() {
    var el = document.getElementById('adm');
    el.innerHTML = '<p class="empty">Carregando…</p>';
    Promise.all([api('admin_folgas'), api('admin_list', { de: today(), ate: today() })]).then(function (x) {
      var lista = x[0].folgas.sort(function (a, b) { return a.ini < b.ini ? 1 : -1; }), encs = x[1].encarregados.slice().sort(function (a, b) { return a.nome.localeCompare(b.nome); });
      el.innerHTML = '<div class="card"><div class="card-h"><h2>🏖 Registrar folga de campo</h2></div>' +
        '<label class="f" style="margin-top:0">Encarregado</label><select id="fe"><option value="">Escolha…</option>' + encs.map(function (e) { return '<option>' + esc(e.nome) + '</option>'; }).join('') + '</select>' +
        '<div class="grid2"><div><label class="f">Início</label><input type="date" id="fi"></div><div><label class="f">Fim</label><input type="date" id="ff"></div></div>' +
        '<label class="f">Quem faz o RDA no período</label><select id="ft"><option value="">Ninguém (equipe transferida ou parada) – não cobra RDA</option><option value="MEMBRO">Alguém da própria equipe</option><option value="ENCARREGADO">Outro encarregado (a equipe entra no RDA dele) – não cobra RDA</option></select>' +
        '<div id="fsbox" class="hidden"><label class="f">Nome</label><input id="fs" list="fsl" placeholder="Digite o nome"><datalist id="fsl"></datalist></div>' +
        '<label class="f">Observação</label><input id="fo">' +
        '<button class="btn orange block" id="fsave" style="margin-top:12px">Salvar folga</button></div>' +
        '<div class="card"><div class="card-h"><h2>Folgas registradas</h2></div>' + (lista.map(function (f) {
          var at = f.ini <= today() && today() <= f.fim;
          return '<div class="rdaline"><div class="tx"><b>' + esc(f.enc) + (at ? ' <span class="tag" style="background:#e3f2fd;color:#0b4f9c">de folga agora</span>' : '') + '</b><small>' + br(f.ini) + ' a ' + br(f.fim) + ' · ' + (f.subst ? 'RDA por ' + esc(f.subst) + (f.tipo === 'ENCARREGADO' ? ' (encarregado)' : ' (da equipe)') : 'sem RDA no período') + (f.obs ? ' · ' + esc(f.obs) : '') + '</small></div><button class="btn sm danger" data-fdel="' + esc(f.id) + '">Excluir</button></div>';
        }).join('') || '<p class="empty">Nenhuma folga registrada</p>') + '</div>';
      var ft = document.getElementById('ft'), fe = document.getElementById('fe');
      function opts() {
        var t = ft.value; document.getElementById('fsbox').classList.toggle('hidden', !t);
        var nomes = t === 'ENCARREGADO' ? encs.filter(function (e) { return e.nome !== fe.value; }).map(function (e) { return e.nome; }) : (x[1].efetivo || []);
        document.getElementById('fsl').innerHTML = nomes.map(function (n) { return '<option value="' + esc(n) + '">'; }).join('');
      }
      ft.onchange = opts; fe.onchange = function () {
        if (ft.value === 'MEMBRO') api('bootstrap', { enc: fe.value }).then(function (b) { x[1].efetivo = b.efetivo.filter(function (p) { return p.enc === fe.value; }).map(function (p) { return p.nome; }); opts(); });
        else opts();
      };
      ft.addEventListener('change', function () { if (ft.value === 'MEMBRO' && fe.value) fe.onchange(); });
      document.getElementById('fsave').onclick = function () {
        var f = { enc: fe.value, ini: document.getElementById('fi').value, fim: document.getElementById('ff').value, tipo: ft.value, subst: ft.value ? document.getElementById('fs').value.trim() : '', obs: document.getElementById('fo').value.trim() };
        if (!f.enc || !f.ini || !f.fim) return done('Preencha encarregado, início e fim');
        if (f.fim < f.ini) return done('O fim é antes do início');
        if (f.tipo && !f.subst) return done('Informe quem faz o RDA');
        busy('Salvando…'); api('admin_setFolga', { folga: f }).then(function () { done('Folga registrada ✓'); folgas(); }).catch(function (e) { done('Erro: ' + e.message); });
      };
      [].forEach.call(el.querySelectorAll('[data-fdel]'), function (b) { b.onclick = function () { if (!confirm('Excluir esta folga?')) return; api('admin_setFolga', { folga: { id: b.dataset.fdel }, remove: true }).then(function () { done('Excluída'); folgas(); }); }; });
    }).catch(function (e) { el.innerHTML = '<div class="alert bad">' + esc(e.message) + '</div>'; });
  }

  window.RDA_ADMIN = { render: render };
  // usado pela página do supervisor (mesmo quadro do ADM)
  window.RDA_CTL = { jAvanco: jAvanco, controle: controle, DIAS: DIAS, ABREV: ABREV, prep: function (j) { j.map = {}; j.rdas.forEach(function (r) { j.map[r.enc + '|' + r.date] = r; }); j.encarregados.sort(function (a, b) { return (a.disciplina + a.nome).localeCompare(b.disciplina + b.nome); }); return j; } };
})();
