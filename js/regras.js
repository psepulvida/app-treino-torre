// Regras do treino: sem tela e sem armazenamento, para poder testar.
import { EXERCICIOS, TREINOS, SEMANAS_TESTE, TESTES, exercicio } from './dados.js';

export const TOTAL_TREINOS = 36;
const DIA = 86400000;

export const completos = (sessoes) => sessoes.filter((s) => s.tipo === 'completo');
export const semanaAtual = (sessoes) => Math.min(12, Math.floor(completos(sessoes).length / 3) + 1);

// Segue a ordem A, B, C. Faltar não pula treino: a próxima letra continua esperando.
export function proximoTreino(sessoes) {
  const ultimo = completos(sessoes).at(-1);
  return ultimo ? { A: 'B', B: 'C', C: 'A' }[ultimo.treino] : 'A';
}

const meiaNoite = (d) => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x.getTime(); };
export const diasEntre = (antes, depois) => Math.round((meiaNoite(depois) - meiaNoite(antes)) / DIA);
export function diasParado(sessoes, agora) {
  const ultimo = completos(sessoes).at(-1);
  return ultimo ? diasEntre(ultimo.data, agora) : null;
}

const fase = (semana) => (semana <= 2 ? 0 : semana <= 6 ? 1 : 2);
const series = (semana) => (semana <= 4 ? 2 : 3);

export function metaBase(ex, papel, semana) {
  const e = exercicio(ex), f = fase(semana);
  const [min, max] = e.metas ? e.metas[f] : f === 0 ? [10, 12] : f === 1 || papel !== 'principal' || e.leve ? [8, 12] : [6, 8];
  return { series: series(semana), min, max };
}

// Degraus usados enquanto o próximo peso ainda é um salto grande ou desconhecido.
const degraus = (e) => ['repeticoes', 'lento', ...(e.umLado ? ['umLado'] : [])];

export function ajuste(ex, nivel) {
  const e = exercicio(ex);
  if (!nivel) return { extra: 0, aviso: null };
  if (e.metas) {
    const passo = e.unidade === 'seg' ? 5 : 2;
    if (nivel <= 2) return { extra: nivel * passo, aviso: null };
    return { extra: 0, aviso: e.maisDificil };
  }
  const d = degraus(e);
  const tipo = d[Math.min(nivel, d.length) - 1];
  const alem = Math.max(0, nivel - d.length) * 2;
  if (tipo === 'repeticoes') return { extra: 2, aviso: null };
  if (tipo === 'umLado') return { extra: alem, aviso: e.umLado };
  return { extra: alem, aviso: e.medida === 'placas' ? 'Na volta, conte até 4, sem deixar as placas baterem.' : 'Desça contando até 4 em cada repetição.' };
}

export function meta(ex, papel, semana, nivel = 0) {
  const base = metaBase(ex, papel, semana);
  const { extra, aviso } = ajuste(ex, nivel);
  const teto = exercicio(ex).unidade === 'seg' ? 60 : 20;
  const max = Math.min(teto, base.max + extra);
  return { series: base.series, min: Math.min(max, base.min + extra), max, aviso };
}

/* ---------- halteres ---------- */
// Do mais leve ao mais pesado. Só reordena pelos quilos quando todos foram informados.
export function emOrdem(halteres) {
  return halteres.every((h) => h.kg) ? [...halteres].sort((a, b) => a.kg - b.kg) : halteres;
}
export const posicao = (halteres, id) => emOrdem(halteres).findIndex((h) => h.id === id) + 1;

// Cargas possíveis em ordem. Halter: o id. Estação: número de placas.
export function opcoesDeCarga(ex, halteres, placas) {
  const m = exercicio(ex).medida;
  if (m === 'kg') return emOrdem(halteres).filter((h) => h.tem).map((h) => h.id);
  if (m === 'placas') return Array.from({ length: placas || 30 }, (_, i) => i + 1);
  return [];
}

// Quanto o próximo peso aumenta (1,1 = 10%). null quando os quilos não foram informados.
function razao(ex, halteres, de, para) {
  if (exercicio(ex).medida === 'placas') return para / de;
  const kg = (id) => halteres.find((h) => h.id === id)?.kg;
  return kg(de) && kg(para) ? kg(para) / kg(de) : null;
}

/* ---------- progressão ---------- */
export function passouDaMeta(reg, ex) {
  if (reg.series.length < 2 || reg.sens === 'dificil') return false;
  const { max } = reg;
  if (!reg.series.every((r) => r >= max)) return false;
  // O cronômetro para na meta, então em tempo basta completar todas as séries.
  if (exercicio(ex).unidade === 'seg') return true;
  return reg.sens === 'facil' || reg.series.at(-1) >= max + 1;
}

function ficouAbaixo(reg) {
  const abaixo = reg.series.filter((r) => r < reg.min).length;
  return abaixo >= 2 || (abaixo >= 1 && reg.sens === 'dificil');
}

export const registros = (sessoes, ex) => sessoes.flatMap((s) => s.itens.filter((x) => x.ex === ex).map((x) => ({ ...x, data: s.data, semana: s.semana ?? null })));
export const ultimoRegistro = (sessoes, ex) => registros(sessoes, ex).at(-1) ?? null;

// Se o peso mudou no meio do exercício, só contam as séries feitas com o último.
const comUltimaCarga = (r) => (r?.cargas ? { ...r, series: r.series.filter((_, i) => r.cargas[i] === r.carga) } : r);

// Decide carga, nível e meta do exercício de hoje a partir do último registro.
export function sugerir({ ex, papel, semana, sessoes, halteres, placas, dores = [], agora }) {
  const e = EXERCICIOS[ex];
  const opcoes = opcoesDeCarga(ex, halteres, placas);
  // O mesmo exercício pode ter metas diferentes em dois treinos: compara com o mesmo papel.
  const todos = registros(sessoes, ex), mesmo = todos.filter((r) => !r.papel || r.papel === papel);
  const hist = (mesmo.length ? mesmo : todos).map(comUltimaCarga), reg = hist.at(-1), anterior = hist.at(-2);
  const comCarga = opcoes.length > 0;
  const ordem = e.medida === 'kg' ? emOrdem(halteres).map((h) => h.id) : opcoes;
  const lugar = (c) => ordem.indexOf(c);

  const pronto = (carga, nivel, tipo, motivo) => {
    const m = meta(ex, papel, semana, nivel);
    if (tipo === 'volta' || tipo === 'dor') {
      m.series = 2;
      // Sem peso menor para usar, o alívio vem da meta.
      if (carga == null || !reg || lugar(carga) >= lugar(reg.carga)) { m.min = Math.ceil(m.min * 0.6); m.max = Math.ceil(m.max * 0.6); }
    }
    return { carga, nivel, tipo, motivo, ...m };
  };

  const dor = dores.includes(ex);
  if (!reg || (comCarga && (lugar(reg.carga) < 0 || lugar(reg.carga) < lugar(opcoes[0])))) {
    if (dor) return pronto(opcoes[0] ?? null, 0, 'dor', 'Da última vez você sentiu dor neste. Se incomodar de novo, pare e toque em Trocar.');
    if (comCarga) return pronto(opcoes[0], 0, 'inicio', 'Primeira vez: comece no mais leve e faça 5 repetições de teste. Se sobrar muita força, toque em + e teste de novo. Na dúvida, fique no mais leve.');
    return pronto(null, 0, 'inicio', 'Primeira vez: faça com calma e capriche no movimento.');
  }

  const i = comCarga ? opcoes.findLastIndex((c) => lugar(c) <= lugar(reg.carga)) : -1;
  const atual = comCarga ? opcoes[i] : null;
  const menor = comCarga ? opcoes[Math.max(0, i - 1)] : null;

  if (dor) return pronto(menor, 0, 'dor', 'Da última vez você sentiu dor neste. Hoje é mais leve. Se incomodar de novo, pare e toque em Trocar.');
  if (diasEntre(reg.data, agora) >= 14) return pronto(menor, 0, 'volta', 'Você ficou um tempo sem fazer este. Hoje é mais leve, para voltar bem.');
  if (comCarga && atual !== reg.carga) return pronto(atual, 0, 'mantem', 'O peso da última vez não está disponível. Este é o mais próximo, sem passar dele.');

  if (ficouAbaixo(reg)) {
    if (reg.nivel > 0) return pronto(atual, reg.nivel - 1, 'desce', 'Da última vez ficou pesado. Hoje a meta é um pouco menor.');
    if (comCarga && menor !== atual) {
      // Retoma o degrau já conquistado no peso menor, sem refazer a escada.
      const nivel = hist.findLast((r) => r.carga === menor)?.nivel ?? 0;
      return pronto(menor, nivel, 'desce', 'Da última vez ficou pesado. Hoje é um peso abaixo.');
    }
    return pronto(atual, 0, 'mantem', 'Mesma meta. Descanse um pouco mais entre as séries.');
  }

  // Depois da sessão leve de volta, retoma o peso e o degrau de antes da pausa.
  if (anterior && reg.sens !== 'dificil') {
    const pausa = diasEntre(anterior.data, reg.data);
    const cabe = !comCarga || (opcoes.includes(anterior.carga) && lugar(anterior.carga) >= lugar(reg.carga));
    if (pausa >= 14 && pausa <= 60 && cabe) return pronto(comCarga ? anterior.carga : null, meta(ex, papel, semana, anterior.nivel).max === anterior.max ? anterior.nivel : 0, 'sobe', 'A volta foi bem. Hoje você retoma de onde parou.');
  }

  const ate10 = comCarga ? opcoes.slice(i + 1).filter((c) => { const r = razao(ex, halteres, atual, c); return r && r >= 1.02 - 1e-9 && r <= 1.1 + 1e-9; }) : [];
  // Halter com quilos conhecidos: salto acima de 25% só depois de chegar a 20 repetições.
  const podeSaltar = () => {
    if (opcoes[i + 1] === undefined) return false;
    const r = razao(ex, halteres, atual, opcoes[i + 1]);
    return e.medida === 'placas' || r === null || r <= 1.25 + 1e-9 || reg.max >= 20;
  };
  const agoraMax = meta(ex, papel, semana, reg.nivel).max;
  // A faixa aumentou (outra fase ou outro papel): só a meta sobe, nunca meta e peso juntos.
  if (agoraMax > reg.max) return pronto(comCarga && reg.max <= 8 ? menor : atual, 0, 'mantem', 'Nesta fase a meta de repetições é maior. Comece por ela.');
  // A faixa diminuiu (semana 7): menos repetições pedem mais dificuldade, se houver folga de 2.
  if (agoraMax < reg.max && comCarga) {
    const base = metaBase(ex, papel, semana).max;
    if (reg.sens === 'dificil' || !reg.series.length || !reg.series.every((r) => r >= base + 2)) return pronto(atual, 0, 'mantem', 'Nova fase: menos repetições, com mais capricho em cada uma.');
    if (ate10.length) return pronto(ate10[0], 0, 'sobe', 'Nova fase: menos repetições, com um peso maior.');
    if (reg.nivel >= degraus(e).length && passouDaMeta(reg, ex) && podeSaltar()) return pronto(opcoes[i + 1], 0, 'sobe', 'Nova fase: menos repetições, com o próximo peso. Teste com 5 repetições: se ficar difícil, volte um peso.');
    return pronto(atual, 2, 'sobe', 'Nova fase: menos repetições, mais lentas.');
  }

  if (!passouDaMeta(reg, ex)) return pronto(atual, reg.nivel, 'mantem', 'Mesma meta da última vez. Tente uma repetição a mais, sem perder o jeito certo.');
  // Na semana 5 entra uma série a mais: o peso espera.
  if (reg.semana && reg.semana <= 4 && semana >= 5) return pronto(atual, reg.nivel, 'mantem', 'A partir de hoje tem uma série a mais. O resto fica igual.');
  if (!comCarga) return pronto(null, Math.min(3, reg.nivel + 1), 'sobe', reg.nivel >= 2 ? 'Você passou da meta. Hoje tem uma variação mais difícil.' : 'Você passou da meta. Hoje ela sobe um pouco.');
  if (ate10.length) return pronto(ate10[0], 0, 'sobe', 'Você passou da meta. Hoje o peso sobe um pouco.');

  const proximo = opcoes[i + 1], nivel = reg.nivel + 1;
  if (podeSaltar() && nivel > degraus(e).length) return pronto(proximo, 0, 'sobe', 'Você dominou o peso anterior. Teste o próximo com 5 repetições: se ficar difícil, volte um peso.');
  return pronto(atual, nivel, 'sobe', proximo !== undefined ? 'Você passou da meta. Antes de mudar de peso, hoje a dificuldade sobe de outro jeito.' : 'Você passou da meta com o maior peso que tem. Hoje a dificuldade sobe de outro jeito.');
}

// Último degrau feito com uma carga, para retomar de onde estava.
export const nivelEm = (sessoes, ex, papel, carga) => registros(sessoes, ex).findLast((r) => r.carga === carga && (!r.papel || r.papel === papel))?.nivel ?? 0;

export const descanso = (papel) => (papel === 'principal' ? 90 : 60);

// Estimativa em minutos: aquecimento, montagem de cada exercício, séries e descansos.
export function duracao(itens) {
  let s = 300;
  for (const it of itens) {
    const e = EXERCICIOS[it.ex];
    const lento = it.aviso && /até 4|segundos/.test(it.aviso);
    const trabalho = (e.unidade === 'seg' ? it.max + 5 : it.max * (lento ? 6 : 3.5)) * (e.porLado || (it.aviso && it.aviso === e.umLado) ? 2 : 1);
    s += 60 + it.series * trabalho + (it.series - 1) * descanso(it.papel) + 20;
  }
  return Math.round(s / 60);
}

// Teste de força: última série mais longa, com a carga normal, parando com 2 sobrando.
// Não acontece em exercício novo, na volta de uma pausa nem depois de dor.
export const MAX_TESTE = 20;
export function eTeste({ ex, treino, semana, sessoes, tipo }) {
  return SEMANAS_TESTE.includes(semana) && completos(sessoes).length < TOTAL_TREINOS && TESTES[treino] === ex && !['inicio', 'volta', 'dor'].includes(tipo);
}

// Sugestão do dia, já com o teste de força. Em semana de teste não se estreia peso novo.
export function sugestaoDoDia({ treino, ...dados }) {
  const { ex, papel, semana, sessoes } = dados;
  let s = sugerir(dados);
  const teste = eTeste({ ex, treino, semana, sessoes, tipo: s.tipo });
  if (teste && s.tipo === 'sobe' && s.carga !== null) {
    const reg = registros(sessoes, ex).findLast((r) => !r.papel || r.papel === papel);
    if (reg && reg.carga !== s.carga && opcoesDeCarga(ex, dados.halteres, dados.placas).includes(reg.carga)) s = { ...s, carga: reg.carga, nivel: reg.nivel, tipo: 'mantem', motivo: 'Semana de teste: mesmo peso da última vez.', ...meta(ex, papel, semana, reg.nivel) };
  }
  return { ...s, teste };
}

export const MAX_MINUTOS = 50;
export function montarTreino({ treino, ...dados }) {
  const itens = TREINOS[treino].itens.map(([ex, papel]) => ({ ex, papel, original: ex, ...sugestaoDoDia({ ex, papel, treino, ...dados }) }));
  // Passou de 50 minutos: tira séries dos exercícios menores, do último para o primeiro.
  for (const it of itens.filter((i) => i.papel === 'demais' && !i.teste).reverse()) if (duracao(itens) > MAX_MINUTOS && it.series > 2) it.series -= 1;
  return itens;
}

// Alguns exercícios só aparecem depois de dominar outro.
export function liberado(ex, sessoes, dores = []) {
  const { exige } = EXERCICIOS[ex];
  if (!exige) return true;
  const r = registros(sessoes, exige);
  return semanaAtual(sessoes) >= 5 && !dores.includes(exige) && r.length >= 4 && r.slice(-4).every((x) => x.sens !== 'dificil' && x.series.every((n) => n >= x.min));
}

// Original e trocas dele: sem estação reprovada, sem repetir exercício do dia.
export function trocasPossiveis(item, itens, estacaoOk, sessoes, dores = []) {
  return [...new Set([item.original, ...EXERCICIOS[item.original].trocas])].filter((k) => k === item.ex
    || (!(EXERCICIOS[k].estacao && estacaoOk === false) && liberado(k, sessoes, dores) && !itens.some((o) => o !== item && o.ex === k)));
}

// Pelo menos metade dos exercícios conta como treino. Menos que isso conta presença.
export const tipoDaSessao = (feitos, total) => (feitos >= total / 2 ? 'completo' : feitos > 0 ? 'parcial' : 'presenca');

/* ---------- evolução ---------- */
const epley = (kg, reps) => kg * (1 + reps / 30);

// modo 'pct': variação da força (quilos conhecidos) ou das repetições (peso do corpo).
// modo 'ordem': qual halter ou placa e quantas repetições, sem falar em quilos.
export function evolucao(sessoes, ex, halteres) {
  const e = exercicio(ex), temCarga = e.medida !== 'corpo';
  const regs = registros(sessoes, ex).filter((r) => r.series.length && Math.max(...r.series) > 0 && (!temCarga || r.carga != null));
  const cargas = (r) => r.cargas ?? r.series.map(() => r.carga);
  const kg = (id) => (e.medida === 'kg' ? halteres.find((h) => h.id === id)?.kg : null);
  const lugar = (c) => (e.medida === 'kg' ? posicao(halteres, c) : c);
  const modo = !temCarga || (e.medida === 'kg' && regs.every((r) => cargas(r).every(kg))) ? 'pct' : 'ordem';
  const valor = (c, r) => (!temCarga ? r : modo === 'pct' ? epley(kg(c), r) : lugar(c) + (Math.min(r, 20) / 20) * 0.8);
  const pontos = regs.map((r) => {
    const melhor = r.series.map((n, i) => ({ carga: cargas(r)[i], melhor: n, valor: valor(cargas(r)[i], n) })).reduce((a, b) => (b.valor > a.valor ? b : a));
    return { data: r.data, ...melhor };
  });
  return { modo, pontos: pontos.map((p) => ({ ...p, ganho: Math.round((p.valor / pontos[0].valor - 1) * 100) })) };
}

export const testesFeitos = (sessoes) => sessoes.flatMap((s) => s.itens.filter((i) => i.teste).map((i) => ({ semana: s.semana, ex: i.ex, carga: (i.cargas ?? []).at(-1) ?? i.carga, reps: i.series.at(-1) })));
