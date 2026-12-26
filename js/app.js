import { EXERCICIOS, TREINOS, PARQ, AQUECIMENTO, CORES_HALTER, TORRE, SEMANAS_TESTE, exercicio } from './dados.js';
import * as R from './regras.js';
import * as T from './cronometro.js';
import * as E from './estado.js';
import * as J from './jogo.js';
import * as C from './calendario.js';

const CORES = ['#1b1e24', '#1f56c9', '#0c8757', '#a5173c', '#e4505c', '#5c4bb5', '#c27a00'];
const SENS = { facil: 'Fácil', bom: 'Bom', dificil: 'Difícil' };
const $ = (s) => document.querySelector(s);
const tela = $('#tela'), menu = $('#menu');

let e = E.carregar();
let ver = 'inicio';           // telas fora do treino
let parqResp = [];
let escolhido = null;         // exercício do gráfico
let importando = null;
let ultimaTroca = 0;
let resumo = null;
let segurandoAqui = false;     // a contagem da prancha só vale se a tela ficou aberta
let perguntarDor = Boolean(e.alerta);
let videoAberto = null;
let convite = null;             // instalação oferecida pelo Chrome
let alarmes = { hora: '', noite: '21:00' };
T.definirSom(e.som); T.definirVibracao(e.vibra);
E.salvar(e);

// Um treino salvo por uma versão diferente do app não pode travar a abertura.
const ETAPAS = ['escolher', 'aquecer', 'decidir', 'estacao', 'exercicio', 'registrar'];
if (e.emCurso && !(ETAPAS.includes(e.emCurso.etapa) && TREINOS[e.emCurso.treino] && Array.isArray(e.emCurso.itens) && e.emCurso.itens.length && e.emCurso.itens.every((i) => EXERCICIOS[i.ex] && EXERCICIOS[i.original] && Array.isArray(i.series) && Array.isArray(i.cargas)) && e.emCurso.itens[e.emCurso.idx])) e.emCurso = null;

/* ---------- utilidades ---------- */
const numero = (n) => String(n).replace('.', ',');
const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;
const dataCurta = (d) => new Date(d).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
const agora = () => new Date().toISOString();
const halter = (cor, cheio = true, classe = '') => `<svg class="halter ${cheio ? '' : 'vazio'} ${classe}" viewBox="0 0 96 40" aria-hidden="true"><g ${cheio ? `fill="${cor}"` : 'fill="#dfe6e8" stroke="#8f9aa1" stroke-width="3"'}><rect x="26" y="14" width="44" height="12" rx="4"/><circle cx="20" cy="20" r="16"/><circle cx="76" cy="20" r="16"/></g>${cheio ? '<path d="M10 14a11 11 0 0 1 8-6M66 14a11 11 0 0 1 8-6" stroke="#fff" stroke-opacity=".55" stroke-width="3.5" stroke-linecap="round" fill="none"/>' : ''}</svg>`;
const unidade = (ex) => (exercicio(ex).unidade === 'seg' ? 'segundos' : 'repetições');
const halterDe = (id) => e.halteres.find((h) => h.id === id);
const corHalter = (id) => CORES_HALTER[halterDe(id)?.cor] ?? CORES_HALTER.preto;
const textoCarga = (ex, c) => {
  if (exercicio(ex).medida === 'placas') return plural(c, 'placa', 'placas');
  const kg = halterDe(c)?.kg;
  return kg ? `${numero(kg)} kg` : `Halter ${R.posicao(e.halteres, c)}`;
};
const contexto = () => ({ sessoes: e.sessoes, halteres: e.halteres, placas: e.placas, dores: e.dores, agora: agora() });
const limpo = (t) => t.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const PEQ = 'style="min-height:3.25rem;font-size:1.0625rem"';
function textoMeta(it) {
  const faixa = EXERCICIOS[it.ex].unidade === 'seg' ? `${it.max} segundos` : `${it.min} a ${it.max} repetições`;
  return `${plural(it.series, 'série', 'séries')} de ${faixa}${EXERCICIOS[it.ex].porLado ? ', cada lado' : ''}`;
}
let sumir;
function avisar(t) { clearTimeout(sumir); $('#aviso').textContent = t; sumir = setTimeout(() => { $('#aviso').textContent = ''; }, 5000); }
function gravar() { if (!E.salvar(e)) avisar('Não consegui salvar neste aparelho. Verifique o espaço livre.'); }

let telaAntes = '';
function mostrar(html, { nav = null, id = '' } = {}) {
  tela.innerHTML = html;
  menu.hidden = !nav;
  document.body.classList.toggle('com-menu', Boolean(nav));
  if (nav) menu.innerHTML = [['inicio', 'Treino'], ['mapa', 'Mapa'], ['forca', 'Força'], ['ajustes', 'Ajustes']].map(([k, n]) => `<button data-a="ir" data-v="${k}" ${k === nav ? 'aria-current="page"' : ''}>${n}</button>`).join('');
  if (id !== telaAntes) {
    window.scrollTo(0, 0);
    const h = tela.querySelector('h1');
    if (h) { h.tabIndex = -1; h.focus({ preventScroll: true }); }
    telaAntes = id;
  }
}

/* ---------- desenho ---------- */
function desenhar() {
  T.parar();
  T.manterTelaAcesa(Boolean(e.emCurso) && ver === 'treino');
  if (!e.parq) return telaParq();
  if (e.parq.respostas.some(Boolean) && !e.parq.liberado) return telaMedico();
  if (!e.halteresVistos) return telaHalteres();
  if (e.alerta && perguntarDor) return telaAlerta();
  if (ver === 'treino' && e.emCurso) return { escolher: telaEscolher, aquecer: telaAquecer, decidir: telaDecidir, estacao: telaEstacao, exercicio: telaExercicio, registrar: telaRegistrar }[e.emCurso.etapa]();
  return ({ fim: telaFim, mapa: telaMapa, descanso: telaDescanso, halteres: telaHalteres, forca: telaForca, ajustes: telaAjustes, mal: telaMal, sair: telaSair }[ver] ?? telaInicio)();
}

function telaParq() {
  const i = parqResp.length;
  mostrar(`
    ${i === 0 ? '<p>Antes do primeiro treino, sete perguntas rápidas sobre sua saúde. As respostas ficam só neste aparelho.</p>' : ''}
    <p class="fraco">Pergunta ${i + 1} de 7</p>
    <h1>${PARQ[i]}</h1>
    <div class="pe"><div class="dupla"><button data-a="parq" data-v="sim">Sim</button><button data-a="parq" data-v="nao">Não</button></div>
    ${i ? '<button class="texto" data-a="parqVoltar">Voltar uma pergunta</button>' : ''}</div>`, { id: `parq${i}` });
}

function telaMedico() {
  const sim = PARQ.filter((_, i) => e.parq.respostas[i]);
  mostrar(`
    <h1>Fale com um médico antes de começar</h1>
    <p>Você respondeu “sim” a ${plural(sim.length, 'pergunta', 'perguntas')}. Mostre a ele o que marcou e diga que pretende fazer musculação com pesos, por conta própria, três vezes por semana.</p>
    <ul class="instrucoes">${sim.map((p) => `<li>${p}</li>`).join('')}</ul>
    <div class="pe"><button class="principal" data-a="liberado">Um médico já me liberou</button><button class="texto" data-a="refazerParq">Errei uma resposta</button></div>`, { id: 'medico' });
}

function telaHalteres() {
  const primeira = !e.halteresVistos, ordem = R.emOrdem(e.halteres);
  mostrar(`
    <h1>${primeira ? 'Confira a torre de halteres' : 'Meus halteres'}</h1>
    <p>${primeira ? 'Você não precisa saber os quilos. O app chama cada halter pelo lugar na torre, começando pelo mais leve.' : 'Se descobrir os quilos, anote aqui. Seu histórico continua.'}</p>
    <ol class="torre lista">${ordem.map((h, i) => `<li>${halter(CORES_HALTER[h.cor] ?? CORES_HALTER.preto, h.tem)}<span>Halter ${i + 1}<small>${h.cor ?? ''}${primeira && i === 0 ? ' (mais leve)' : ''}</small></span>${primeira ? '' : `<label class="kg"><input data-kg="${h.id}" inputmode="decimal" autocomplete="off" value="${h.kg ? numero(h.kg) : ''}" aria-label="Quilos do halter ${i + 1}"> kg</label>`}<button class="texto" data-a="tenho" data-v="${h.id}" aria-label="Halter ${i + 1}: ${h.tem ? 'marcar que não tenho' : 'marcar que tenho'}">${h.tem ? 'Tirar' : 'Pôr'}</button></li>`).join('')}</ol>
    <p>Pegue o halter 1 e o halter 2 para comparar. ${ordem.some((h) => h.kg) ? '' : 'Se o mais leve fica embaixo na torre, toque em “Inverter a ordem”.'}</p>
    ${ordem.some((h) => h.kg) ? '' : '<button class="secundario" data-a="inverter">Inverter a ordem</button>'}
    <button class="secundario" data-a="maisHalter">Adicionar um halter mais pesado</button>
    <div class="pe"><button class="principal" data-a="halteresProntos">${primeira ? 'Está certo' : 'Pronto'}</button></div>`, { id: 'halteres' });
}

function telaAlerta() {
  const grave = e.alerta !== 'dor';
  mostrar(`
    <h1>${grave ? 'Converse com um médico antes de voltar' : 'A dor passou?'}</h1>
    <p>${{ dor: 'No último treino você parou por causa de uma dor. Só volte se ela sumiu por completo. Se continua, procure um médico ou fisioterapeuta.', tontura: 'No último treino você sentiu tontura.', peito: 'No último treino você sentiu dor no peito ou falta de ar fora do normal.' }[e.alerta]}</p>
    <div class="pe">${grave ? '<button class="principal" data-a="alertaDepois">Ainda não fui ao médico</button><button class="secundario" data-a="alertaOk">Um médico já me liberou</button>' : '<button class="principal" data-a="alertaOk">Passou, posso treinar</button><button class="secundario" data-a="alertaDepois">Ainda dói</button>'}</div>`, { id: 'alerta' });
}

function treinoDeHoje() {
  const treino = R.proximoTreino(e.sessoes), semana = R.semanaAtual(e.sessoes);
  const itens = R.montarTreino({ treino, semana, ...contexto() });
  return { treino, semana, itens, minutos: R.duracao(itens) };
}

function telaInicio() {
  const c = e.emCurso;
  const t = c ? { ...c, minutos: 0 } : treinoDeHoje();
  const n = R.completos(e.sessoes).length, dias = R.diasParado(e.sessoes, agora());
  const hoje = new Date().getDay(), jogo = J.calcular(e.sessoes, agora());
  const recado = c ? '' : e.alerta ? (e.alerta === 'dor' ? 'Descanse até a dor sumir por completo.' : 'Fale com um médico antes do próximo treino.') : dias === 0 ? 'Treino de hoje feito. O próximo fica para depois de um dia de descanso.'
    : dias === 1 && hoje !== 1 && hoje !== 3 && hoje !== 5 ? 'Você treinou ontem. Hoje é dia de descansar, e isso também faz parte.'
      : dias >= 14 ? 'Que bom ver você de volta. O treino de hoje está mais leve.' : '';
  mostrar(`
    <div><h1>${c ? `Treino ${t.treino} em andamento` : `Treino ${t.treino}, uns ${t.minutos} minutos`}</h1>
    <p class="fraco">${n < R.TOTAL_TREINOS ? `Treino ${n + 1} de ${R.TOTAL_TREINOS}, semana ${t.semana}` : `Plano completo. Treino extra ${n - R.TOTAL_TREINOS + 1}`}</p></div>
    ${e.sessoes.length ? `<p><strong>${plural(jogo.sequencia, 'semana', 'semanas')}</strong> de sequência e <strong>${jogo.pontos} pontos</strong></p>` : ''}
    ${recado ? `<p class="nota">${recado}</p>` : ''}
    <ol class="torre">${t.itens.map((it, i) => `<li>${halter(CORES[i], !c || it.pronto)}<span>${EXERCICIOS[it.ex].nome}<small>${EXERCICIOS[it.ex].local}${it.teste ? ', com teste de força' : ''}</small></span></li>`).join('')}</ol>
    <div class="pe">${c
    ? '<button class="principal" data-a="continuar">Continuar treino</button><button class="texto" data-a="ir" data-v="sair">Encerrar este treino</button>'
    : '<button class="principal" data-a="comecar" data-v="normal">Começar treino</button><button class="texto" data-a="comecar" data-v="cinco">Sem vontade? Só 5 minutos</button>'}</div>`, { nav: 'inicio', id: 'inicio' });
}

const topo = () => {
  const c = e.emCurso;
  return `<div class="linha topo"><div class="trilho" role="img" aria-label="${c.itens.filter((i) => i.pronto).length} de ${c.itens.length} exercícios feitos">${c.itens.map((it, i) => halter(CORES[i], it.pronto, i === c.idx && c.etapa !== 'aquecer' ? 'agora' : '')).join('')}</div>${c.etapa === 'exercicio' ? '<button class="texto" data-a="mal">Senti dor</button>' : ''}<button class="texto" data-a="ir" data-v="sair">Sair</button></div>`;
};

const cartaoAudio = () => (e.audio.nome ? `<div class="nota"><p>Hora de ouvir: <strong>${limpo(e.audio.nome)}</strong>. Guarde só para o treino.</p>${e.audio.link ? `<a class="texto" href="${limpo(e.audio.link)}" target="_blank" rel="noopener noreferrer">Abrir agora</a>` : ''}</div>` : '');
// O aquecimento pode ter terminado com o app fechado.
function conferirAquecimento(c) { if (c.etapa === 'aquecer' && c.fim && c.fim <= Date.now()) c.aqueceu = true; }

function telaEscolher() {
  const cinco = e.emCurso.modo === 'cinco';
  mostrar(`${topo()}
    <h1>${cinco ? 'Cinco minutos. Depois você decide.' : 'Onde você quer aquecer?'}</h1>
    <p>${cinco ? 'Se quiser parar depois do aquecimento, a presença de hoje já está garantida.' : 'São 5 minutos leves, para soltar o corpo.'}</p>
    ${cartaoAudio()}
    <div class="pe"><button class="principal" data-a="aquecer" data-v="trampolim">Mini trampolim</button><button class="secundario" data-a="aquecer" data-v="step">Step</button></div>`, { id: 'escolher' });
}

function telaAquecer() {
  const c = e.emCurso, a = AQUECIMENTO[c.aquec];
  mostrar(`${topo()}
    <h1 id="passo" aria-live="polite"></h1>
    <div class="relogio" id="relogio" role="timer"></div>
    <p class="fraco">${a.aviso}</p>
    ${cartaoAudio()}
    <div class="pe"><button class="secundario" data-a="fimAquecer">Pular o resto do aquecimento</button><button class="texto" data-a="mal">Senti dor ou mal-estar</button></div>`, { id: 'aquecer' });
  let passo = -1;
  T.contar(c.fim, (s) => {
    $('#relogio').textContent = T.relogio(s);
    const p = Math.min(4, Math.floor((300 - s) / 60));
    if (p !== passo) { if (passo >= 0) T.bipe(880, 0.25); passo = p; $('#passo').textContent = a.passos[p]; }
  }, () => { T.somFim(); c.aqueceu = true; depoisDoAquecimento(); });
}
function depoisDoAquecimento() {
  const c = e.emCurso;
  if (c.modo === 'cinco') c.etapa = 'decidir'; else seguirParaExercicio();
  gravar(); desenhar();
}

function telaDecidir() {
  mostrar(`
    <h1>${e.emCurso.aqueceu ? 'Presença garantida' : 'E agora?'}</h1>
    <p>${e.emCurso.aqueceu ? 'Você apareceu, e essa é a parte mais difícil.' : 'A presença conta quando os 5 minutos terminam. Você ainda pode treinar.'} Quer fazer o primeiro exercício?</p>
    <div class="pe"><button class="principal" data-a="seguir">Continuar o treino</button><button class="secundario" data-a="encerrar">Parar por hoje</button></div>`, { id: 'decidir' });
}

// A estação é conferida uma vez por treino, antes do primeiro exercício que a usa.
function seguirParaExercicio() {
  const c = e.emCurso;
  c.etapa = EXERCICIOS[c.itens[c.idx].ex].estacao && c.estacaoOk == null ? 'estacao' : 'exercicio';
}

function telaEstacao() {
  mostrar(`${topo()}
    <h1>Antes de usar a estação, confira</h1>
    <ul class="instrucoes">
      <li>Cabos sem fios soltos ou partes amassadas. Puxe uma vez com 1 placa: deve correr liso.</li>
      <li>Parafusos firmes e nada balançando.</li>
      <li>Pino encaixado até o fim nas placas.</li>
      <li>Pés da estação apoiados e sem ferrugem que esfarele.</li>
    </ul>
    <p>Há ferrugem no chão embaixo dela. Peça ao responsável pela sala para examinar a base.</p>
    <div class="pe"><button class="principal" data-a="estacao" data-v="ok">Conferi, está tudo firme</button><button class="secundario" data-a="estacao" data-v="nao">Tem algo errado, trocar exercícios</button></div>`, { id: 'estacao' });
}

// Original e trocas dele, sem voltar para a estação reprovada.
const trocasDe = (it) => R.trocasPossiveis(it, e.emCurso.itens, e.emCurso.estacaoOk, e.sessoes, e.dores);

function telaExercicio() {
  const c = e.emCurso, it = c.itens[c.idx], x = EXERCICIOS[it.ex];
  const opcoes = R.opcoesDeCarga(it.ex, e.halteres, e.placas), pos = opcoes.indexOf(it.carga);
  const tempo = x.unidade === 'seg';
  if (c.contagem === 'segurar' && c.fim && !segurandoAqui) { c.fim = null; gravar(); }
  const descansando = c.fim && c.contagem === 'descanso' && c.fim > Date.now();
  const segurando = c.fim && c.contagem === 'segurar';
  const ultima = it.feitas === it.series_ - 1;
  mostrar(`${topo()}
    <div><h1>${x.nome}</h1><p class="meta">${textoMeta({ ...it, series: it.series_ })}</p></div>
    ${opcoes.length ? `<div class="carga"><button class="passo" data-a="carga" data-v="-1" aria-label="Diminuir peso" ${pos <= 0 ? 'disabled' : ''}>−</button><div aria-live="polite">${x.medida === 'kg' ? halter(corHalter(it.carga)) : ''}<strong>${textoCarga(it.ex, it.carga)}</strong>${x.medida === 'placas' ? 'pino da estação' : `${halterDe(it.carga)?.kg ? `halter ${R.posicao(e.halteres, it.carga)}, ` : ''}${x.maos}`}</div><button class="passo" data-a="carga" data-v="1" aria-label="Aumentar peso" ${pos >= opcoes.length - 1 ? 'disabled' : ''}>+</button></div>` : ''}
    ${it.feitas === 0 || it.aviso ? `<p class="nota">${it.feitas === 0 ? it.motivo : ''}${it.aviso ? ` <strong>${it.aviso}</strong>` : ''}</p>` : ''}
    ${x.alerta ? `<p class="cuidado">${x.alerta}</p>` : ''}
    ${it.feitas === 0 && !segurando && trocasDe(it).length > 1 ? '<button class="secundario" data-a="trocar">Trocar exercício</button>' : ''}
    <div class="video so-online">${videoAberto === it.ex ? `<iframe src="https://www.youtube-nocookie.com/embed/${x.video}?rel=0&playsinline=1" title="Vídeo: ${x.nome}" allow="encrypted-media; picture-in-picture; fullscreen" referrerpolicy="strict-origin-when-cross-origin" allowfullscreen></iframe><a class="texto" href="https://www.youtube.com/watch?v=${x.video}" target="_blank" rel="noopener noreferrer">Não abriu? Veja no YouTube</a>` : `<button class="secundario" data-a="video" data-v="${it.ex}">Ver vídeo${x.ingles ? ' (em inglês)' : ''}</button>`}</div>
    <div class="instrucoes" style="--c:${CORES[c.idx]}">
      <div><h2>Como ficar</h2><p>${x.preparo}</p></div>
      <div><h2>Como fazer</h2><ul>${x.dicas.map((d) => `<li>${d}</li>`).join('')}</ul></div>
      <div><h2>Erro mais comum</h2><p>${x.erro}</p></div>
      <div><h2>Onde sentir</h2><p>${x.sentir}</p></div>
    </div>
    <div class="pe">${descansando || segurando
    ? `<div class="contagem"><span id="rotulo">${segurando ? 'Prepare-se' : `Descanse. ${it.feitas ? `Depois, série ${it.feitas + 1} de ${it.series_}` : 'Prepare o próximo'}`}</span><b id="relogio" role="timer"></b><div class="barra"><i id="barra"></i></div></div>
       ${segurando ? '<button class="secundario" data-a="soltar">Parar antes</button>' : '<div class="dupla"><button class="secundario" style="min-height:3.25rem;font-size:1.0625rem" data-a="mais">Mais 15 s</button><button class="secundario" style="min-height:3.25rem;font-size:1.0625rem" data-a="pular">Já descansei</button></div>'}`
    : `<p>${tempo ? 'Pare antes se perder a posição.' : ultima && it.teste ? `Teste de força: faça quantas conseguir, até ${R.MAX_TESTE}, e pare com 2 sobrando.` : ultima ? `Última série. Se der, passe de ${it.max}, mas pare com 2 repetições sobrando.` : 'Pare quando ainda der para fazer mais 2.'}</p>
       <button class="principal" data-a="${tempo ? 'segurar' : 'serie'}">${tempo ? `Começar a série ${it.feitas + 1} de ${it.series_}` : `Terminei a série ${it.feitas + 1} de ${it.series_}`}</button>`}</div>`, { id: `ex${c.idx}${it.ex}` });

  if (descansando) contarBarra(() => { T.somFim(); c.fim = null; gravar(); desenhar(); });
  if (segurando) {
    let comecou = false;
    T.contar(c.fim, (s) => {
      const prep = s > it.max;
      if (!prep && !comecou) { comecou = true; T.bipe(880, 0.3); }
      $('#rotulo').textContent = prep ? 'Prepare-se' : 'Segure';
      $('#relogio').textContent = prep ? s - it.max : s;
      $('#barra').style.transform = `scaleX(${prep ? 1 : s / it.max})`;
    }, () => { T.somFim(); fecharSerie(it.max); });
  }
}
function contarBarra(fim) {
  const c = e.emCurso;
  T.contar(c.fim, (s) => { $('#relogio').textContent = T.relogio(s); $('#barra').style.transform = `scaleX(${Math.min(1, s / c.total)})`; }, fim);
}
function descansar(s) { const c = e.emCurso; c.contagem = 'descanso'; c.total = s; c.fim = Date.now() + s * 1000; }

function fecharSerie(valor) {
  const c = e.emCurso, it = c.itens[c.idx];
  segurandoAqui = false;
  videoAberto = null;
  it.feitas += 1; it.series.push(valor); it.cargas.push(it.carga);
  if (it.feitas >= it.series_) c.etapa = 'registrar';
  descansar(R.descanso(it.papel));
  gravar(); desenhar();
}

function telaRegistrar() {
  const c = e.emCurso, it = c.itens[c.idx], x = EXERCICIOS[it.ex];
  const passo = x.unidade === 'seg' ? 5 : 1;
  mostrar(`${topo()}
    <div><h1>Quantas você fez?</h1><p>${x.nome}. Ajuste para o número real de ${unidade(it.ex)}${x.porLado ? ' de cada lado' : ''}.</p></div>
    ${it.series.map((v, i) => `<div class="carga"><button class="passo" data-a="reps" data-i="${i}" data-v="${-passo}" aria-label="Diminuir série ${i + 1}" ${v <= 0 ? 'disabled' : ''}>−</button><div aria-live="polite">Série ${i + 1}${it.cargas[i] ? `, ${textoCarga(it.ex, it.cargas[i])}` : ''}${it.teste && i === it.series_ - 1 ? ', teste' : ''}<strong>${v}</strong></div><button class="passo" data-a="reps" data-i="${i}" data-v="${passo}" aria-label="Aumentar série ${i + 1}" ${it.teste && v >= R.MAX_TESTE ? 'disabled' : ''}>+</button></div>`).join('')}
    <h2>Como foi?</h2>
    <div class="sens">${[['facil', 'sobrou muito'], ['bom', 'sobraram 2'], ['dificil', 'quase falhei']].map(([k, s]) => `<button data-a="sens" data-v="${k}" aria-pressed="${it.sens === k}">${SENS[k]}<small>${s}</small></button>`).join('')}</div>
    <div class="pe"><div class="linha"><span class="fraco">Descanso</span><b id="relogio" role="timer">0:00</b><i id="barra" hidden></i></div><button class="principal" data-a="salvarEx" ${it.sens ? '' : 'disabled'}>${it.sens ? 'Salvar exercício' : 'Escolha como foi'}</button><button class="texto" data-a="mal">Senti dor ou mal-estar</button></div>`, { id: `reg${c.idx}` });
  if (c.fim > Date.now()) contarBarra(() => { T.somFim(); });
}

function telaSair() {
  const c = e.emCurso;
  if (!c) { ver = 'inicio'; return telaInicio(); }
  conferirAquecimento(c);
  const n = c.itens.filter((i) => i.pronto).length, tipo = R.tipoDaSessao(n, c.itens.length);
  const nada = n === 0 && !c.aqueceu, atual = c.itens[c.idx];
  if (atual.series.length && !atual.pronto) return mostrar(`
    <h1>Falta registrar um exercício</h1>
    <p>Você fez ${plural(atual.series.length, 'série', 'séries')} de ${EXERCICIOS[atual.ex].nome}. Registre antes de sair para não perder.</p>
    <div class="pe"><button class="principal" data-a="registrarESair">Registrar e encerrar</button><button class="secundario" data-a="continuar">Voltar ao treino</button><button class="texto" data-a="encerrar">Encerrar sem registrar</button></div>`, { id: 'sair' });
  mostrar(`
    <h1>Encerrar o treino?</h1>
    <p>${nada ? 'Ainda não há nada para salvar. O treino fica para a próxima vez.' : tipo === 'completo' ? `Você fez ${n} de ${c.itens.length} exercícios. Conta como treino feito.` : `${n ? `Você fez ${plural(n, 'exercício', 'exercícios')}. ` : ''}Conta presença, e o treino ${c.treino} continua sendo o próximo.`}</p>
    <div class="pe"><button class="principal" data-a="continuar">Voltar ao treino</button><button class="secundario" data-a="encerrar">Encerrar agora</button></div>`, { id: 'sair' });
}

function telaDescanso() {
  mostrar(`
    <h1>Hoje o corpo pede descanso</h1>
    <p>Seu último treino foi ${R.diasParado(e.sessoes, agora()) === 0 ? 'hoje' : 'ontem'}. O músculo fica mais forte no dia de folga, e treinar agora não soma pontos.</p>
    <div class="pe"><button class="principal" data-a="ir" data-v="inicio">Descansar hoje</button><button class="texto" data-a="comecar" data-v="semDescanso">Treinar mesmo assim</button></div>`, { id: 'descanso' });
}

function telaMal() {
  const c = e.emCurso, it = c.itens[c.idx], leve = c.etapa === 'exercicio' && it.feitas === 0 && trocasDe(it).length > 1;
  mostrar(`
    <h1>Pare agora. O que você sentiu?</h1>
    <p>Solte o peso e sente. O que você já fez fica salvo.${leve ? '' : ' Se for só um incômodo leve, volte com menos peso e pare se continuar.'}</p>
    <div class="pe"><button class="principal perigo" data-a="dor" data-v="peito">Dor no peito ou falta de ar</button><button class="principal perigo" data-a="dor" data-v="tontura">Tontura ou quase desmaio</button><button class="secundario" data-a="dor" data-v="dor">Dor forte em outro lugar</button>${leve ? '<button class="secundario" data-a="incomodo">Incômodo leve, trocar exercício</button>' : ''}<button class="texto" data-a="continuar">Foi só cansaço, voltar</button></div>`, { id: 'mal' });
}

function encerrar(motivo = null) {
  const c = e.emCurso;
  if (!c) return;
  conferirAquecimento(c);
  const it = c.itens[c.idx];
  if (motivo === 'dor' && ['exercicio', 'registrar'].includes(c.etapa) && !e.dores.includes(it.ex)) e.dores.push(it.ex);
  // Ao parar por mal-estar, as séries feitas ficam salvas como difíceis, o que nunca faz a carga subir.
  if (motivo && it.series.length && !it.pronto) Object.assign(it, { pronto: true, sens: 'dificil' });
  const prontos = c.itens.filter((i) => i.pronto);
  if (prontos.length || c.aqueceu) {
    const antes = e.sessoes.slice();
    const s = {
      data: agora(), treino: c.treino, tipo: R.tipoDaSessao(prontos.length, c.itens.length),
      minutos: Math.min(180, Math.max(1, Math.round((Date.now() - c.inicio) / 60000))),
      semana: c.semana, dor: Boolean(motivo),
      itens: prontos.map(({ ex, papel, carga, cargas, nivel, min, max, series, sens, teste, series_ }) => ({ ex, papel, carga, cargas, nivel, min, max, series, sens, teste: Boolean(teste) && !motivo && series.length >= series_ })),
    };
    const ganhasAntes = J.calcular(e.sessoes, agora()).ganhas;
    e.sessoes.push(s);
    const jogo = J.calcular(e.sessoes, agora());
    resumo = { s, total: c.itens.length, antes, motivo, pontos: jogo.porSessao.at(-1), novas: J.CONQUISTAS.filter(([id]) => jogo.ganhas[id] && !ganhasAntes[id]) };
  } else resumo = motivo ? { motivo } : null;
  e.emCurso = null;
  ver = resumo ? 'fim' : 'inicio';
  // A pergunta aparece na próxima abertura ou ao tentar treinar de novo.
  if (motivo) { e.alerta = motivo; perguntarDor = false; }
  gravar(); desenhar();
}

function telaFim() {
  if (!resumo) { ver = 'inicio'; return telaInicio(); }
  const { s, total, antes, motivo, pontos, novas } = resumo;
  if (motivo) {
    return mostrar(`<h1>${{ peito: 'Ligue 192 (SAMU) agora', tontura: 'Sente ou deite com as pernas para cima', dor: 'Treino encerrado' }[motivo]}</h1>
      <p>${{ peito: 'Dor no peito ou falta de ar fora do normal precisa de atendimento. Não dirija. Chame alguém para ficar com você.', tontura: 'Chame alguém para ficar com você. Se não melhorar em alguns minutos, se desmaiar ou se tiver dor no peito, ligue 192 (SAMU).', dor: 'Não force a região. Se a dor for muito forte, houver inchaço ou ela durar mais de alguns dias, procure atendimento.' }[motivo]}</p>
      <div class="pe"><button class="secundario" data-a="ir" data-v="inicio">Entendi</button></div>`, { id: 'fim' });
  }
  const ordem = (ex, c) => (EXERCICIOS[ex].medida === 'kg' ? R.posicao(e.halteres, c) : c);
  const linhas = s.itens.map((it) => {
    const p = R.ultimoRegistro(antes, it.ex);
    if (!p) return [it, 'primeira marca'];
    if (it.carga && p.carga && ordem(it.ex, it.carga) > ordem(it.ex, p.carga)) return [it, `subiu de ${textoCarga(it.ex, p.carga)} para ${textoCarga(it.ex, it.carga)}`];
    const d = Math.max(...it.series) - Math.max(...p.series);
    if (it.carga === p.carga && d > 0) return [it, `mais ${d} ${unidade(it.ex)}`];
    return [it, 'marca registrada'];
  });
  mostrar(`
    <h1>${s.tipo === 'completo' ? (s.itens.length === total ? 'Torre completa' : 'Treino feito') : 'Presença garantida'}</h1>
    <p>${s.tipo === 'completo' ? `${plural(s.minutos, 'minuto', 'minutos')} de treino. O próximo é o ${R.proximoTreino(e.sessoes)}, depois de um dia de descanso.` : `Você apareceu mesmo sem muita vontade. O treino ${s.treino} espera por você na próxima.`}</p>
    ${novas.map(([, nome, texto]) => `<div class="nota"><strong>Conquista: ${nome}</strong><br>${texto}</div>`).join('')}
    ${pontos.total ? `<table><tbody>${pontos.partes.map(([n, v]) => `<tr><td>${n}</td><td class="num">+${v}</td></tr>`).join('')}</tbody></table>` : `<p>${pontos.mesmoDia ? 'Você já somou pontos hoje.' : 'Hoje não somou pontos: o corpo precisa de um dia de descanso entre os treinos.'}</p>`}
    <ol class="torre encaixa" ${linhas.length ? '' : 'hidden'}>${linhas.map(([it, t], i) => `<li style="--i:${linhas.length - i}">${halter(CORES[i])}<span>${EXERCICIOS[it.ex].nome}<small>${t}</small></span></li>`).join('')}</ol>
    <div class="pe"><button class="principal" data-a="ir" data-v="${s.itens.length ? 'forca' : 'inicio'}">${s.itens.length ? 'Ver minha força' : 'Voltar ao início'}</button></div>`, { id: 'fim' });
}

/* ---------- força ---------- */
function telaForca() {
  const ver_ = (k) => R.evolucao(e.sessoes, k, e.halteres);
  const feitos = [...new Set(e.sessoes.flatMap((s) => s.itens.map((i) => i.ex)))].filter((k) => ver_(k).pontos.length);
  if (!feitos.length) return mostrar(`<h1>Sua força aparece aqui</h1><p>Termine o primeiro treino para marcar o ponto de partida. A partir do segundo, você vê quanto ganhou.</p><div class="torre">${halter('', false)}</div><div class="pe"><button class="principal" data-a="ir" data-v="inicio">Ver o treino de hoje</button></div>`, { nav: 'forca', id: 'forca' });
  if (!feitos.includes(escolhido)) escolhido = feitos.reduce((a, b) => (ver_(b).pontos.at(-1).ganho > ver_(a).pontos.at(-1).ganho ? b : a));
  const { modo, pontos: pts } = ver_(escolhido), x = exercicio(escolhido), ini = pts[0], fim = pts.at(-1);
  const topo_ = pts.reduce((a, b) => (b.valor > a.valor ? b : a)), queda = topo_.valor > fim.valor;
  const [grande, legenda] = resumoForca(modo, ini, topo_, queda, pts.length);
  const testes = R.testesFeitos(e.sessoes), jogo = J.calcular(e.sessoes, agora());
  mostrar(`
    <h1>Sua força</h1>
    <div><label for="qual">Exercício</label><select id="qual" data-c="qual">${feitos.map((k) => `<option value="${k}" ${k === escolhido ? 'selected' : ''}>${exercicio(k).nome}</option>`).join('')}</select></div>
    <div><p class="ganho">${grande}</p><p>${legenda}</p></div>
    ${pts.length > 1 ? grafico(pts, modo) : ''}
    <details><summary>Ver os números</summary><table><thead><tr><th>Dia</th>${fim.carga ? '<th>Peso</th>' : ''}<th>${x.unidade === 'seg' ? 'Segundos' : 'Repetições'}</th></tr></thead><tbody>${pts.map((p) => `<tr><td>${dataCurta(p.data)}</td>${fim.carga ? `<td>${textoCarga(escolhido, p.carga)}</td>` : ''}<td>${p.melhor}</td></tr>`).join('')}</tbody></table>
    <p class="fraco">${modo === 'ordem' ? 'A linha sobe quando você faz mais repetições ou passa para um peso maior.' : fim.carga ? 'A força é uma estimativa que junta o peso e as repetições da sua melhor série.' : `Aqui a conta usa os números da sua melhor série, em ${unidade(escolhido)}.`} Os primeiros treinos são leves de propósito, então parte do ganho inicial é só acerto de peso.</p></details>
    <section class="bloco"><h2>Testes de força</h2>${testes.length ? `<table><thead><tr><th>Semana</th><th>Exercício</th><th>Resultado</th></tr></thead><tbody>${testes.map((t) => `<tr><td>${t.semana}</td><td>${exercicio(t.ex).nome}</td><td>${t.carga ? `${textoCarga(t.ex, t.carga)}, ` : ''}${t.reps} repetições</td></tr>`).join('')}</tbody></table>` : '<p>Nas semanas 4, 8 e 12, uma série de cada treino vira teste. Usa o peso normal do dia e para antes de cansar por completo.</p>'}</section>
    <p>${plural(jogo.completos, 'treino feito', 'treinos feitos')}${e.sessoes.length > jogo.completos ? ` e mais ${plural(e.sessoes.length - jogo.completos, 'presença', 'presenças')}` : ''}.</p>`, { nav: 'forca', id: 'forca' });
  if (pts.length > 1) ligarGrafico(pts, modo);
}

function resumoForca(modo, ini, melhor, queda, n) {
  if (n < 2) return ['Partida', 'Este é o seu ponto de partida. Faça este exercício de novo para ver a linha subir.'];
  if (melhor.valor <= ini.valor) return queda ? ['Retomando', 'A última marca foi mais leve que a primeira. Dias assim fazem parte.'] : ['Mantendo', 'Mesma marca do começo. Uma repetição a mais já faz a linha subir.'];
  const final = queda ? `, sua melhor marca, em ${dataCurta(melhor.data)}. A última foi mais leve, e dias assim fazem parte.` : ` desde ${dataCurta(ini.data)}`;
  if (modo === 'pct') return [`+${melhor.ganho}%`, `${ini.carga ? "de força" : unidade(escolhido) === "segundos" ? "de tempo" : "de repetições"}${final}`];
  if (melhor.carga === ini.carga) return [`+${melhor.melhor - ini.melhor}`, `${unidade(escolhido)} com o mesmo peso${final}`];
  return [textoCarga(escolhido, melhor.carga), `Você começou com ${textoCarga(escolhido, ini.carga).toLowerCase()}${final}`];
}
const textoPonto = (p, modo) => (modo === 'ordem' ? '' : `${p.ganho > 0 ? '+' : ''}${p.ganho}%`);

let geo;
function grafico(pts, modo) {
  const L = 340, A = 200, dir = modo === 'ordem' ? 16 : 64, esq = modo === 'ordem' ? 72 : 44, cima = 18, baixo = 28, ordem = modo === 'ordem';
  const v = pts.map((p) => (ordem ? p.valor : p.ganho)), min = ordem ? Math.floor(Math.min(...v)) : Math.min(0, ...v), max = ordem ? Math.floor(Math.max(...v)) + 1 : Math.max(10, ...v);
  const bruto = (max - min) / (ordem ? 6 : 3), passo = (ordem ? [1, 2, 5, 10] : [5, 10, 20, 25, 50, 100, 200, 500, 1000]).find((p) => p >= bruto) ?? 2000;
  const y0 = ordem ? min : Math.floor(min / passo) * passo, y1 = ordem ? max : Math.ceil(max / passo) * passo;
  const X = (i) => esq + (i * (L - esq - dir)) / (pts.length - 1), Y = (g) => cima + ((y1 - g) * (A - cima - baixo)) / (y1 - y0);
  geo = { X, Y, L, v };
  const marcas = []; for (let g = y0; g <= y1; g += passo) marcas.push(g);
  const nomes = R.emOrdem(e.halteres), rotulo = (g) => (!ordem ? `${g}%` : exercicio(escolhido).medida === 'placas' ? plural(g, 'placa', 'placas') : g <= nomes.length ? `Halter ${g}` : '');
  const u = pts.length - 1;
  return `<div class="grafico" id="grafico"><svg viewBox="0 0 ${L} ${A}" role="img" aria-label="Evolução de ${dataCurta(pts[0].data)} a ${dataCurta(pts[u].data)}. Os valores estão em Ver os números.">
    ${marcas.map((g) => `<line x1="${esq}" x2="${L - dir}" y1="${Y(g)}" y2="${Y(g)}" stroke="${g === 0 ? '#8f9aa1' : '#d5dddf'}"/><text x="${esq - 6}" y="${Y(g) + 4}" text-anchor="end">${rotulo(g)}</text>`).join('')}
    <text x="${esq}" y="${A - 6}">${dataCurta(pts[0].data)}</text><text x="${L - dir}" y="${A - 6}" text-anchor="end">${dataCurta(pts[u].data)}</text>
    <line id="mira" y1="${cima}" y2="${A - baixo}" stroke="#505b66" visibility="hidden"/>
    <polyline points="${v.map((g, i) => `${X(i)},${Y(g)}`).join(' ')}" fill="none" stroke="#1f56c9" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>
    <circle id="ponto" cx="${X(u)}" cy="${Y(v[u])}" r="5" fill="#1f56c9" stroke="#f6f9f9" stroke-width="2"/>
    <text class="rotulo" x="${X(u) + 9}" y="${Y(v[u]) + 5}">${textoPonto(pts[u], modo)}</text></svg><div class="dica" id="dica" hidden></div></div>`;
}
function ligarGrafico(pts, modo) {
  const g = $('#grafico'), svg = g.querySelector('svg'), dica = $('#dica'), mira = $('#mira'), ponto = $('#ponto');
  const marcar = (i) => { ponto.setAttribute('cx', geo.X(i)); ponto.setAttribute('cy', geo.Y(geo.v[i])); };
  const mover = (ev) => {
    const r = svg.getBoundingClientRect(), x = ((ev.clientX - r.left) / r.width) * geo.L;
    const i = pts.reduce((m, _, k) => (Math.abs(geo.X(k) - x) < Math.abs(geo.X(m) - x) ? k : m), 0), p = pts[i];
    mira.setAttribute('x1', geo.X(i)); mira.setAttribute('x2', geo.X(i)); mira.setAttribute('visibility', 'visible'); marcar(i);
    dica.hidden = false;
    dica.textContent = `${dataCurta(p.data)}: ${p.carga ? `${textoCarga(escolhido, p.carga)}, ` : ''}${p.melhor} ${unidade(escolhido)} ${textoPonto(p, modo)}`;
    dica.style.left = `${Math.max(4, Math.min(g.clientWidth - dica.offsetWidth - 4, (geo.X(i) / geo.L) * r.width - dica.offsetWidth / 2))}px`;
    dica.style.top = '4px';
  };
  const sair = () => { dica.hidden = true; mira.setAttribute('visibility', 'hidden'); marcar(pts.length - 1); };
  svg.addEventListener('pointermove', mover); svg.addEventListener('pointerdown', mover); svg.addEventListener('pointerleave', sair);
}

/* ---------- mapa ---------- */
function telaMapa() {
  const jogo = J.calcular(e.sessoes, agora()), n = Math.min(R.TOTAL_TREINOS, jogo.completos);
  const CORES_FASE = ['#1f56c9', '#0c8757', '#a5173c'];
  const degraus = Array.from({ length: 12 }, (_, i) => 12 - i).map((sem) => {
    const inicio = (sem - 1) * 3, aqui = n >= inicio && n < inicio + 3;
    return `<li class="${aqui ? 'aqui' : ''}"><span class="sem">${sem}${SEMANAS_TESTE.includes(sem) ? '<small>teste</small>' : ''}</span>${[0, 1, 2].map((k) => `<span class="fase ${inicio + k === n ? 'proxima' : ''}" role="img" aria-label="Treino ${inicio + k + 1}${inicio + k < n ? ', feito' : inicio + k === n ? ', próximo' : ''}">${halter(CORES_FASE[k], inicio + k < n)}</span>`).join('')}</li>`;
  });
  mostrar(`
    <div><h1>${n >= R.TOTAL_TREINOS ? 'Você chegou ao alto' : n ? `${plural(n, 'treino', 'treinos')} de subida` : 'A subida começa no degrau 1'}</h1>
    <p>Cada degrau do espaldar é uma semana do plano, com três treinos.</p></div>
    <dl class="placar"><div><dt>Pontos</dt><dd>${jogo.pontos}</dd></div><div><dt>Semanas seguidas</dt><dd>${jogo.sequencia}</dd></div><div><dt>Dias nesta semana</dt><dd>${jogo.semana.dias}</dd></div></dl>
    <ol class="espaldar">${degraus.join('')}</ol>
    <p class="fraco">Duas presenças na semana mantêm a sequência, mesmo com uma falta. Os 5 minutos contam. Peso maior não dá ponto.</p>
    <section class="bloco"><h2>Conquistas</h2><ul class="conquistas">${J.CONQUISTAS.map(([id, nome, texto]) => `<li class="${jogo.ganhas[id] ? 'ganha' : ''}"><strong>${nome}</strong><small>${texto}${jogo.ganhas[id] ? `. Feito em ${dataCurta(jogo.ganhas[id])}` : ''}</small></li>`).join('')}</ul></section>`, { nav: 'mapa', id: 'mapa' });
}

/* ---------- ajustes ---------- */
function telaAjustes() {
  mostrar(`
    <h1>Ajustes</h1>
    ${importando ? `<div class="nota" id="confirmar"><h2>Trocar os dados deste aparelho?</h2><p>A cópia tem ${plural(importando.sessoes.length, 'registro', 'registros')}. Hoje este aparelho tem ${e.sessoes.length}. Os dados atuais serão substituídos.</p><div class="dupla" style="margin-top:.75rem"><button data-a="importarNao" style="min-height:3.25rem;font-size:1.0625rem">Cancelar</button><button data-a="importarSim" style="min-height:3.25rem;font-size:1.0625rem">Substituir</button></div></div>` : ''}
    <section class="bloco" style="border:0;padding:0"><h2>Meus halteres</h2><p>${e.halteres.filter((h) => h.tem).every((h) => h.kg) ? 'Quilos anotados.' : 'O app usa o lugar na torre. Os quilos são opcionais.'}</p><button class="secundario" data-a="ir" data-v="halteres">Ver halteres</button></section>
    <section class="bloco"><h2>Colocar no celular</h2>${matchMedia('(display-mode: standalone)').matches ? '<p>O app já está instalado e funciona sem internet.</p>' : `${convite ? '<button class="secundario" data-a="instalar">Instalar agora</button>' : ''}<ol class="passos"><li>Abra este endereço no Chrome do Android.</li><li>Toque nos três pontinhos, no alto à direita.</li><li>Toque em “Adicionar à tela inicial” e em “Instalar”.</li><li>Abra pelo ícone uma vez com internet. Depois funciona sem.</li></ol><p class="fraco">No iPhone: abra no Safari, toque em Compartilhar e em “Adicionar à Tela de Início”.</p>`}</section>
    <section class="bloco"><h2>Alarmes do treino</h2><p>Segunda, quarta e sexta: um aviso na noite anterior e outro 30 minutos antes.</p>
      <div class="dupla"><label>Hora do treino<input type="time" id="hora" value="${alarmes.hora}"></label><label>Aviso da noite<input type="time" id="noite" value="${alarmes.noite}"></label></div>
      <button class="secundario" data-a="google" data-v="treino">Pôr o treino na Agenda Google</button><button class="secundario" data-a="google" data-v="vespera">Pôr o aviso da noite na Agenda</button><button class="texto" data-a="ics">Baixar arquivo de calendário</button>
      <p class="fraco">Na Agenda, toque em Salvar e confira a notificação: 30 minutos antes no treino e “no horário do evento” no aviso da noite.</p></section>
    <section class="bloco"><h2>Podcast ou playlist do treino</h2><p>Escolha algo de que você gosta e ouça só enquanto treina.</p><form data-f="audio"><label for="audioNome">Nome</label><div class="campo"><input id="audioNome" maxlength="80" autocomplete="off" value="${limpo(e.audio.nome)}"></div><label for="audioLink">Link, se quiser</label><div class="campo"><input id="audioLink" inputmode="url" autocomplete="off" placeholder="https://" value="${limpo(e.audio.link)}"><button class="secundario">Salvar</button></div></form></section>
    <section class="bloco"><h2>Placas da estação</h2><form data-f="placas"><label for="placas">Quantas placas existem na pilha? Conte a de cima também.</label><div class="campo"><input id="placas" inputmode="numeric" autocomplete="off" value="${e.placas ?? ''}"><button class="secundario">Salvar</button></div></form></section>
    <section class="bloco"><h2>Som e vibração</h2><div class="dupla"><button data-a="som" data-v="1" aria-pressed="${e.som}" ${PEQ}>Com som</button><button data-a="som" data-v="0" aria-pressed="${!e.som}" style="min-height:3.25rem;font-size:1.0625rem">Sem som</button></div><div class="dupla"><button data-a="vibra" data-v="1" aria-pressed="${e.vibra}" ${PEQ}>Vibrar</button><button data-a="vibra" data-v="0" aria-pressed="${!e.vibra}" ${PEQ}>Não vibrar</button></div></section>
    <section class="bloco"><h2>Cópia de segurança</h2><p>Seus treinos ficam só neste aparelho. Guarde uma cópia de vez em quando.</p><button class="secundario" data-a="exportar">Salvar uma cópia</button><button class="secundario" data-a="escolherArquivo">Recuperar de uma cópia</button><input type="file" id="arquivo" accept=".json,application/json" hidden></section>
    <section class="bloco"><h2>Saúde</h2><p>Mudou algo na sua saúde ou começou um remédio novo? Responda de novo às sete perguntas.</p><button class="secundario" data-a="refazerParq">Refazer as perguntas</button></section>`, { nav: 'ajustes', id: 'ajustes' });
}

function baixar(texto, nome, type) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([texto], { type })); a.download = nome; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  avisar(`Arquivo salvo: ${nome}`);
}
async function exportar() {
  const nome = `torre-treino-${new Date().toLocaleDateString('sv-SE')}.json`;
  const arq = new File([E.copia(e)], nome, { type: 'application/json' });
  if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [arq] })) {
    try { await navigator.share({ files: [arq], title: 'Cópia do treino' }); return; } catch (er) { if (er.name === 'AbortError') return; }
  }
  baixar(E.copia(e), nome, 'application/json');
}
function dadosAlarme() {
  alarmes = { hora: $('#hora').value, noite: $('#noite').value };
  if (!alarmes.hora || !alarmes.noite) { avisar('Escolha primeiro os dois horários.'); return null; }
  return { ...alarmes, audio: e.audio, agora: Date.now() };
}

/* ---------- ações ---------- */
function trocarItem(it, para) {
  const s = R.sugestaoDoDia({ ex: para, papel: it.papel, treino: e.emCurso.treino, semana: e.emCurso.semana, ...contexto() });
  Object.assign(it, { ex: para, ...s, sugerido: { carga: s.carga, nivel: s.nivel }, series_: s.series, series: [], cargas: [], feitas: 0, sens: null });
  videoAberto = null;
}
const AJUSTES_RAPIDOS = new Set(['carga', 'reps', 'tenho', 'sens', 'som', 'vibra']);

const acoes = {
  ir: (v) => { ver = v; segurandoAqui = false; videoAberto = null; importando = null; if (v !== 'sair') resumo = null; desenhar(); },
  parq: (v) => { parqResp.push(v === 'sim'); if (parqResp.length === 7) { e.parq = { respostas: parqResp, data: agora(), liberado: false }; parqResp = []; gravar(); navigator.storage?.persist?.(); } desenhar(); },
  parqVoltar: () => { parqResp.pop(); desenhar(); },
  refazerParq: () => { e.parq = null; parqResp = []; ver = 'inicio'; gravar(); desenhar(); },
  liberado: () => { e.parq.liberado = true; gravar(); desenhar(); },
  alertaDepois: () => { perguntarDor = false; ver = 'inicio'; desenhar(); },
  registrarESair: () => { const c = e.emCurso; c.etapa = 'registrar'; c.sairDepois = true; ver = 'treino'; gravar(); desenhar(); },
  alertaOk: () => { e.alerta = null; ver = 'inicio'; gravar(); desenhar(); },
  tenho: (v) => {
    const h = halterDe(Number(v));
    if (h.tem && e.halteres.filter((x) => x.tem).length === 1) return avisar('Deixe pelo menos um halter.');
    // Halter adicionado por engano e nunca usado sai de vez.
    if (h.tem && h.id > TORRE.length && !e.sessoes.some((s) => s.itens.some((i) => exercicio(i.ex).medida === 'kg' && i.cargas.includes(h.id)))) e.halteres = e.halteres.filter((x) => x !== h);
    else h.tem = !h.tem;
    gravar(); desenhar();
  },
  inverter: () => { e.halteres.reverse(); gravar(); desenhar(); },
  maisHalter: () => { e.halteres = [...R.emOrdem(e.halteres), { id: Math.max(...e.halteres.map((h) => h.id)) + 1, cor: null, kg: null, tem: true }]; gravar(); desenhar(); },
  halteresProntos: () => { ver = e.halteresVistos ? 'ajustes' : 'inicio'; e.halteresVistos = true; gravar(); desenhar(); },
  video: (v) => { videoAberto = v; desenhar(); },
  instalar: async () => { const c = convite; convite = null; await c.prompt(); desenhar(); },
  google: (v) => { const d = dadosAlarme(); if (d) window.open(C.linkGoogle(d, v), '_blank', 'noopener'); },
  ics: () => { const d = dadosAlarme(); if (d) baixar(C.arquivo(d), 'torre-alarmes.ics', 'text/calendar'); },
  vibra: (v) => { e.vibra = v === '1'; T.definirVibracao(e.vibra); gravar(); desenhar(); if (e.vibra) T.vibrar(); },
  comecar: (modo) => {
    if (e.alerta) { perguntarDor = true; return desenhar(); }
    if (modo === 'normal' && (R.diasParado(e.sessoes, agora()) ?? 9) <= 1) { ver = 'descanso'; return desenhar(); }
    const t = treinoDeHoje();
    e.emCurso = { inicio: Date.now(), treino: t.treino, semana: t.semana, modo, etapa: 'escolher', idx: 0, estacaoOk: null, aqueceu: false, fim: null, itens: t.itens.map((i) => ({ ...i, sugerido: { carga: i.carga, nivel: i.nivel }, series_: i.series, series: [], cargas: [], feitas: 0, sens: null, pronto: false })) };
    ver = 'treino'; gravar(); desenhar();
  },
  continuar: () => { ver = 'treino'; desenhar(); },
  encerrar: () => encerrar(),
  aquecer: (v) => { const c = e.emCurso; c.aquec = v; c.etapa = 'aquecer'; c.fim = Date.now() + 300000; gravar(); desenhar(); },
  fimAquecer: () => { e.emCurso.fim = null; depoisDoAquecimento(); },
  seguir: () => { e.emCurso.fim = null; seguirParaExercicio(); gravar(); desenhar(); },
  estacao: (v) => {
    const c = e.emCurso; c.estacaoOk = v === 'ok';
    if (!c.estacaoOk) for (const it of c.itens) if (!it.pronto && EXERCICIOS[it.ex].estacao) trocarItem(it, trocasDe(it).find((k) => !EXERCICIOS[k].estacao));
    c.etapa = 'exercicio'; gravar(); desenhar();
    if (!c.estacaoOk) avisar('Pronto: hoje o treino é sem a estação. Avise o responsável pela sala.');
  },
  carga: (v) => { const it = e.emCurso.itens[e.emCurso.idx], o = R.opcoesDeCarga(it.ex, e.halteres, e.placas); it.carga = o[Math.max(0, Math.min(o.length - 1, o.indexOf(it.carga) + Number(v)))];
    // Outro peso retoma o degrau que já tinha, ou começa do zero.
    it.nivel = it.carga === it.sugerido.carga ? it.sugerido.nivel : R.nivelEm(e.sessoes, it.ex, it.papel, it.carga);
    const { min, max, aviso } = R.meta(it.ex, it.papel, e.emCurso.semana, it.nivel); Object.assign(it, { min, max, aviso });
    gravar(); desenhar(); },
  trocar: () => {
    const c = e.emCurso, it = c.itens[c.idx];
    const roda = trocasDe(it);
    trocarItem(it, roda[(roda.indexOf(it.ex) + 1) % roda.length]);
    seguirParaExercicio(); gravar(); desenhar();
    avisar(it.ex === it.original ? 'Voltou ao exercício do plano.' : `Trocado por ${EXERCICIOS[it.ex].nome}. Toque de novo para outra opção.`);
  },
  incomodo: () => {
    const it = e.emCurso.itens[e.emCurso.idx];
    if (!e.dores.includes(it.ex)) e.dores.push(it.ex);
    ver = 'treino'; acoes.trocar();
  },
  serie: () => { const c = e.emCurso; fecharSerie(c.itens[c.idx].max); },
  segurar: () => { const c = e.emCurso; segurandoAqui = true; c.contagem = 'segurar'; c.fim = Date.now() + (c.itens[c.idx].max + 5) * 1000; gravar(); desenhar(); },
  soltar: () => { const c = e.emCurso, max = c.itens[c.idx].max, resta = Math.ceil((c.fim - Date.now()) / 1000); if (resta >= max) { c.fim = null; gravar(); desenhar(); } else fecharSerie(max - resta); },
  mais: () => { const c = e.emCurso; c.fim += 15000; c.total += 15; gravar(); desenhar(); },
  pular: () => { e.emCurso.fim = null; gravar(); desenhar(); },
  reps: (v, d) => { const it = e.emCurso.itens[e.emCurso.idx]; it.series[d.i] = Math.max(0, Math.min(it.teste ? R.MAX_TESTE : 300, it.series[d.i] + Number(v))); gravar(); desenhar(); },
  sens: (v) => { e.emCurso.itens[e.emCurso.idx].sens = v; gravar(); desenhar(); },
  salvarEx: () => {
    const c = e.emCurso, it = c.itens[c.idx];
    it.pronto = true;
    e.dores = e.dores.filter((d) => d !== it.ex);
    if (c.sairDepois || c.idx + 1 >= c.itens.length) return encerrar();
    c.idx += 1; seguirParaExercicio(); gravar(); desenhar();
  },
  mal: () => { ver = 'mal'; segurandoAqui = false; desenhar(); },
  dor: (v) => encerrar(v),
  som: (v) => { e.som = v === '1'; T.definirSom(e.som); gravar(); desenhar(); if (e.som) T.somFim(); },
  exportar,
  escolherArquivo: () => $('#arquivo').click(),
  importarNao: () => { importando = null; desenhar(); },
  importarSim: () => { E.guardarAntesDeImportar(); e = importando; importando = null; T.definirSom(e.som); T.definirVibracao(e.vibra); perguntarDor = Boolean(e.alerta); gravar(); desenhar(); avisar('Dados recuperados.'); },
};

document.addEventListener('click', (ev) => {
  const b = ev.target.closest('[data-a]');
  if (!b || b.disabled) return;
  const a = b.dataset.a;
  // Toque duplo não pode acionar o botão que apareceu no mesmo lugar.
  if (!AJUSTES_RAPIDOS.has(a)) { if (Date.now() - ultimaTroca < 450) return; ultimaTroca = Date.now(); }
  const foco = b.dataset;
  acoes[a](b.dataset.v, b.dataset);
  if (AJUSTES_RAPIDOS.has(a)) tela.querySelector(`[data-a="${a}"][data-v="${foco.v}"]${foco.i ? `[data-i="${foco.i}"]` : ''}`)?.focus({ preventScroll: true });
});
document.addEventListener('pointerdown', T.liberarSom);
document.addEventListener('keydown', T.liberarSom);
document.addEventListener('submit', (ev) => {
  ev.preventDefault();
  if (ev.target.dataset.f === 'audio') {
    const link = $('#audioLink').value.trim();
    if (link && !E.linkOk(link)) return avisar('O link precisa começar com https://');
    e.audio = { nome: $('#audioNome').value.trim(), link: E.linkOk(link) };
    if (e.audio.link && !e.audio.nome) e.audio.nome = 'minha playlist';
    gravar(); avisar(e.audio.nome ? 'Salvo. Aparece no aquecimento.' : 'Lembrete apagado.');
  } else {
    const t = $('#placas').value.trim(), n = Number(t);
    if (t && !(Number.isInteger(n) && n >= 1 && n <= 30)) return avisar('Digite um número de 1 a 30.');
    e.placas = t ? n : null; gravar(); avisar(t ? `${plural(n, 'placa salva', 'placas salvas')}.` : 'Número de placas apagado.');
  }
});
document.addEventListener('change', async (ev) => {
  if (ev.target.id === 'qual') { escolhido = ev.target.value; desenhar(); $('#qual').focus(); }
  if (ev.target.dataset.kg) {
    const h = halterDe(Number(ev.target.dataset.kg)), t = ev.target.value.trim(), p = Number(t.replace(',', '.'));
    if (t && !(p >= 0.25 && p <= 100)) { ev.target.value = h.kg ? numero(h.kg) : ''; return avisar('Digite um peso entre 0,25 e 100 kg.'); }
    h.kg = t ? p : null; gravar();
    const tem = R.emOrdem(e.halteres), kgs = tem.map((x) => x.kg).filter(Boolean);
    avisar(kgs.some((k, i) => i && k < kgs[i - 1]) ? 'Salvo. Confira: um halter mais abaixo na lista está mais leve.' : 'Salvo.');
  }
  if (ev.target.id === 'hora' || ev.target.id === 'noite') alarmes[ev.target.id] = ev.target.value;
  if (ev.target.id === 'arquivo') {
    const f = ev.target.files[0]; if (!f) return;
    try { if (f.size > 5e6) throw new Error(); importando = E.validar(JSON.parse(await f.text())); desenhar(); window.scrollTo(0, 0); } catch { ev.target.value = ''; avisar('Este arquivo não é uma cópia do app. Nada foi alterado.'); }
  }
});
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && e.emCurso && ver === 'treino') T.manterTelaAcesa(true); });

const rede = () => document.body.classList.toggle('offline', !navigator.onLine);
addEventListener('online', rede); addEventListener('offline', rede); rede();
addEventListener('beforeinstallprompt', (ev) => { ev.preventDefault(); convite = ev; if (ver === 'ajustes') desenhar(); });

desenhar();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
