// Jogo: tudo é calculado a partir dos treinos salvos, então o histórico antigo também conta.
// Carga nunca dá ponto. Treinar no mesmo dia ou no dia seguinte a um treino também não.
import { TREINOS, SEMANAS_TESTE } from './dados.js';
import { diasEntre } from './regras.js';

export const PONTOS = { completo: 100, parcial: 50, presenca: 30, volta: 40, semana: 50, teste: 20 };

// Segunda-feira da semana da data.
export function segunda(d) {
  const x = new Date(d); x.setHours(12, 0, 0, 0);
  x.setDate(x.getDate() - ((x.getDay() + 6) % 7));
  return x;
}
const chave = (d) => segunda(d).toLocaleDateString('sv-SE');

export function calcular(sessoes, agora) {
  const semanas = new Map(), porSessao = [], ganhas = {};
  const ganhar = (id, data) => { ganhas[id] ??= data; };
  let pontos = 0, anterior = null, ultimoCompleto = null, dias = 0, completos = 0;

  for (const s of sessoes) {
    const partes = [];
    const mesmoDia = anterior && diasEntre(anterior.data, s.data) === 0;
    const semDescanso = ultimoCompleto && diasEntre(ultimoCompleto.data, s.data) <= 1;
    const folga = anterior ? diasEntre(anterior.data, s.data) : 0;
    const sem = semanas.get(chave(s.data)) ?? { dias: 0, completos: 0, cheia: false };
    semanas.set(chave(s.data), sem);

    if (!mesmoDia && !semDescanso) {
      sem.dias += 1; dias += 1;
      // Avisar dor não ganha bônus, mas também não perde os pontos do que foi feito.
      partes.push([{ completo: 'Treino feito', parcial: 'Parte do treino', presenca: 'Presença' }[s.tipo], PONTOS[s.tipo]]);
      if (!s.dor) {
        if (folga >= 4) partes.push(['Voltou depois de uma falta', PONTOS.volta]);
        if (s.tipo === 'completo') {
          sem.completos += 1;
          if (sem.completos === 3) { partes.push(['Três treinos na semana', PONTOS.semana]); ganhar('semana', s.data); }
        }
        if (s.itens.some((i) => i.teste)) partes.push(['Teste de força', PONTOS.teste]);
        if (folga >= 7) ganhar('voltei', s.data);
        if (s.tipo === 'presenca') ganhar('cinco', s.data);
      }
      if (dias === 10) ganhar('dez', s.data);
    }
    if (s.tipo === 'completo') {
      completos += 1; ultimoCompleto = s;
      ganhar('primeiro', s.data);
      if (!s.dor && s.itens.length >= TREINOS[s.treino].itens.length) ganhar('torre', s.data);
      if (completos === 18) ganhar('metade', s.data);
      if (completos === 36) ganhar('topo', s.data);
    }
    if (!s.dor && s.itens.some((i) => i.teste)) ganhar(`teste${s.semana}`, s.data);
    const total = partes.reduce((a, [, p]) => a + p, 0);
    pontos += total; porSessao.push({ total, partes, mesmoDia: Boolean(mesmoDia) });
    anterior = s;
  }

  // Semana com 2 dias ou mais soma. Com 1, segura. Só uma semana inteira parada zera.
  let sequencia = 0, melhor = 0;
  if (sessoes.length) {
    const fim = chave(agora);
    for (let d = segunda(sessoes[0].data); chave(d) <= fim; d.setDate(d.getDate() + 7)) {
      const n = semanas.get(chave(d))?.dias ?? 0;
      if (n >= 2) sequencia += 1; else if (n === 0 && chave(d) !== fim) sequencia = 0;
      melhor = Math.max(melhor, sequencia);
      if (sequencia >= 4) ganhar('seq4', new Date(d).toISOString());
    }
  }
  return { pontos, porSessao, sequencia, melhor, ganhas, completos, semana: semanas.get(chave(agora)) ?? { dias: 0, completos: 0 } };
}

export const CONQUISTAS = [
  ['primeiro', 'Primeiro degrau', 'Fazer o primeiro treino'],
  ['cinco', 'Apareci mesmo assim', 'Fazer só os 5 minutos em um dia sem vontade'],
  ['torre', 'Torre completa', 'Fazer todos os exercícios de um treino'],
  ['semana', 'Semana cheia', 'Fazer três treinos na mesma semana'],
  ['voltei', 'Voltei', 'Treinar de novo depois de uma semana parado'],
  ['dez', 'Dez dias', 'Aparecer em dez dias diferentes'],
  ['seq4', 'Quatro semanas', 'Manter a sequência por quatro semanas'],
  ...SEMANAS_TESTE.map((s) => [`teste${s}`, `Teste da semana ${s}`, 'Fazer o teste, qualquer que seja o resultado']),
  ['metade', 'Meio do espaldar', 'Chegar a 18 treinos'],
  ['topo', 'No alto', 'Chegar a 36 treinos'],
];
