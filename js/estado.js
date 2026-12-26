import { TREINOS, TORRE, CORES_HALTER, exercicio } from './dados.js';

const CHAVE = 'torre-treino';
const torrePadrao = () => TORRE.map((cor, i) => ({ id: i + 1, cor, kg: null, tem: true }));
export const novo = () => ({ versao: 2, parq: null, halteres: torrePadrao(), placas: null, halteresVistos: false, som: true, vibra: true, audio: { nome: '', link: '' }, sessoes: [], alerta: null, dores: [], emCurso: null });

const num = (v, min, max) => typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max;
const falha = () => { throw new Error('formato'); };
const dataOk = (d) => (typeof d === 'string' && !Number.isNaN(Date.parse(d)) ? new Date(d).toISOString() : falha());
export const linkOk = (t) => { try { const u = new URL(t); return u.protocol === 'https:' ? u.href : ''; } catch { return ''; } };

// Versão 1 guardava quilos direto na série. Aqui cada peso vira um halter com nome próprio.
export function migrar(x) {
  if (x?.versao !== 1) return x;
  if (!Array.isArray(x.pesos) || !Array.isArray(x.sessoes)) falha();
  const usados = x.sessoes.flatMap((s) => (Array.isArray(s?.itens) ? s.itens : falha())).filter((i) => exercicio(i?.ex)?.medida === 'kg' && i.carga != null).map((i) => i.carga);
  const kgs = [...new Set([...x.pesos, ...usados])].map((p) => (num(p, 0.25, 100) ? p : falha())).sort((a, b) => a - b);
  const halteres = kgs.length ? kgs.map((kg, i) => ({ id: i + 1, cor: null, kg, tem: x.pesos.includes(kg) || !x.pesos.length })) : torrePadrao();
  const carga = (i) => ({ kg: i.carga == null ? null : kgs.indexOf(i.carga) + 1, placas: i.carga ?? null }[exercicio(i.ex)?.medida] ?? null);
  return { ...novo(), ...x, versao: 2, halteres, halteresVistos: x.pesosVistos === true, emCurso: null, sessoes: x.sessoes.map((s) => ({ ...s, itens: s.itens.map((i) => ({ ...i, carga: carga(i) })) })) };
}

// Reconstrói campo a campo: nada que o app não conheça entra no aparelho.
export function validar(bruto) {
  const x = migrar(bruto);
  if (!x || typeof x !== 'object' || x.versao !== 2 || !Array.isArray(x.sessoes) || x.sessoes.length > 5000 || !Array.isArray(x.halteres) || !x.halteres.length || x.halteres.length > 60) falha();
  const e = novo();
  if (x.parq) {
    if (!Array.isArray(x.parq.respostas) || x.parq.respostas.length !== 7 || !x.parq.respostas.every((r) => typeof r === 'boolean')) falha();
    e.parq = { respostas: x.parq.respostas, data: dataOk(x.parq.data), liberado: x.parq.liberado === true };
  }
  e.halteres = x.halteres.map((h) => (h && num(h.id, 1, 1000) && Number.isInteger(h.id) && (h.kg == null || num(h.kg, 0.25, 100)) ? { id: h.id, cor: Object.hasOwn(CORES_HALTER, h.cor ?? '') ? h.cor : null, kg: h.kg ?? null, tem: h.tem !== false } : falha()));
  if (new Set(e.halteres.map((h) => h.id)).size !== e.halteres.length) falha();
  if (!e.halteres.some((h) => h.tem)) e.halteres[0].tem = true;
  e.placas = x.placas == null ? null : num(x.placas, 1, 30) && Number.isInteger(x.placas) ? x.placas : falha();
  e.halteresVistos = x.halteresVistos === true;
  e.som = x.som !== false; e.vibra = x.vibra !== false;
  if (x.audio && typeof x.audio.nome === 'string' && typeof x.audio.link === 'string') e.audio = { nome: x.audio.nome.slice(0, 80), link: linkOk(x.audio.link) };
  if (x.alerta) e.alerta = ['dor', 'tontura', 'peito'].includes(x.alerta) ? x.alerta : falha();
  e.dores = Array.isArray(x.dores) ? x.dores.filter((d) => typeof d === 'string' && exercicio(d)) : [];
  const ids = new Set(e.halteres.map((h) => h.id));
  const cargaOk = (ex, c) => { const m = exercicio(ex).medida; return m === 'corpo' ? null : c == null ? null : (m === 'kg' ? ids.has(c) : num(c, 1, 100)) ? c : falha(); };
  e.sessoes = x.sessoes.map((s) => {
    if (!s || !Object.hasOwn(TREINOS, s.treino) || !['completo', 'parcial', 'presenca'].includes(s.tipo) || !Array.isArray(s.itens)) falha();
    return {
      data: dataOk(s.data), treino: s.treino, tipo: s.tipo, minutos: num(s.minutos, 0, 600) ? s.minutos : 0, semana: num(s.semana, 1, 12) ? s.semana : null, dor: s.dor === true,
      itens: s.itens.map((i) => {
        if (!i || typeof i.ex !== 'string' || !Object.hasOwn(exercicio(i.ex) ?? {}, 'nome') || !Array.isArray(i.series) || !i.series.every((r) => num(r, 0, 300)) || !['facil', 'bom', 'dificil'].includes(i.sens) || !num(i.min, 0, 300) || !num(i.max, 1, 300) || !num(i.nivel, 0, 50)) falha();
        const carga = cargaOk(i.ex, i.carga);
        const cargas = Array.isArray(i.cargas) && i.cargas.length === i.series.length ? i.cargas.map((c) => cargaOk(i.ex, c)) : i.series.map(() => carga);
        return { ex: i.ex, papel: ['principal', 'demais'].includes(i.papel) ? i.papel : null, carga, cargas, nivel: i.nivel, min: i.min, max: i.max, series: i.series, sens: i.sens, teste: i.teste === true };
      }),
    };
  }).sort((a, b) => a.data.localeCompare(b.data));
  return e;
}

export function carregar() {
  const chave = localStorage.getItem(CHAVE) ? CHAVE : Object.keys(localStorage).find((k) => /^treino-[a-z]+$/.test(k));
  const texto = chave && localStorage.getItem(chave);
  if (!texto) return novo();
  try {
    const bruto = JSON.parse(texto), e = validar(bruto);
    if (bruto.versao === 2) e.emCurso = bruto.emCurso ?? null;
    else if (bruto.emCurso) fecharAntigo(e, bruto);
    // A chave antiga continua guardada, como reserva.
    if (chave !== CHAVE) salvar(e);
    return e;
  } catch {
    // Guarda o que não deu para ler em vez de apagar.
    localStorage.setItem(`${CHAVE}-ilegivel`, texto);
    return novo();
  }
}
// Treino aberto na versão antiga: salva os exercícios já registrados.
function fecharAntigo(e, bruto) {
  const c = bruto.emCurso, prontos = (c.itens ?? []).filter((i) => i.pronto);
  if (!prontos.length) return;
  const s = { data: new Date(c.inicio).toISOString(), treino: c.treino, tipo: prontos.length >= c.itens.length / 2 ? 'completo' : 'parcial', minutos: 0, itens: prontos };
  try { Object.assign(e, validar({ ...bruto, sessoes: [...bruto.sessoes, s] })); } catch { /* fica sem o treino aberto */ }
}
export function salvar(e) {
  try { localStorage.setItem(CHAVE, JSON.stringify(e)); return true; } catch { return false; }
}
export function guardarAntesDeImportar() {
  const t = localStorage.getItem(CHAVE);
  if (t) localStorage.setItem(`${CHAVE}-antes-de-importar`, t);
}
export const copia = (e) => JSON.stringify({ ...e, emCurso: null }, null, 1);
