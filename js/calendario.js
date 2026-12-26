// Alarmes: arquivo .ics e links para a Agenda Google. Fuso fixo de São Paulo.
const FUSO = 'America/Sao_Paulo';
const dois = (n) => String(n).padStart(2, '0');
const carimbo = (d, hora) => `${d.getFullYear()}${dois(d.getMonth() + 1)}${dois(d.getDate())}T${hora.replace(':', '')}00`;
const mais = (hora, min) => { const t = (Number(hora.slice(0, 2)) * 60 + Number(hora.slice(3)) + min) % 1440; return `${dois(Math.floor(t / 60))}:${dois(t % 60)}`; };
const limpar = (t) => t.replace(/\\/g, '\\\\').replace(/\r?\n/g, '\\n').replace(/([;,])/g, '\\$1');

// Primeira data, a partir de amanhã, que caia em um dos dias (0 = domingo).
function primeira(dias, agora) {
  const d = new Date(agora); d.setHours(12, 0, 0, 0);
  do d.setDate(d.getDate() + 1); while (!dias.includes(d.getDay()));
  return d;
}

export function eventos({ hora, noite, audio, agora }) {
  const ouvir = audio?.nome ? ` Hoje tem: ${audio.nome}.` : '';
  const treino = primeira([1, 3, 5], agora);
  const vespera = primeira([0, 2, 4], agora);
  return [
    { id: 'treino', nome: 'Treino', texto: `Abra o app Torre.${ouvir} Sem vontade? Faça só 5 minutos.`, data: treino, hora, fim: mais(hora, 50), dias: 'MO,WE,FR', aviso: '-PT30M' },
    { id: 'vespera', nome: 'Separar a roupa do treino', texto: `Amanhã tem treino às ${hora}. Deixe roupa, tênis e água prontos.`, data: vespera, hora: noite, fim: mais(noite, 10), dias: 'SU,TU,TH', aviso: 'PT0S' },
  ];
}

// Linhas de até 75 bytes, como o formato pede.
function dobrar(linha) {
  const partes = []; let atual = '', n = 0;
  for (const c of linha) {
    const b = new TextEncoder().encode(c).length;
    if (n + b > 73) { partes.push(atual); atual = ''; n = 0; }
    atual += c; n += b;
  }
  return [...partes, atual].join('\r\n ');
}

export function arquivo(opcoes) {
  const criado = `${new Date(opcoes.agora).toISOString().replace(/[-:]|\.\d+/g, '')}`;
  const fimDoDia = (d, hora, fim) => { const x = new Date(d); if (fim < hora) x.setDate(x.getDate() + 1); return carimbo(x, fim); };
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Torre//Treino//PT', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
    'BEGIN:VTIMEZONE', `TZID:${FUSO}`, 'BEGIN:STANDARD', 'DTSTART:19700101T000000', 'TZOFFSETFROM:-0300', 'TZOFFSETTO:-0300', 'TZNAME:-03', 'END:STANDARD', 'END:VTIMEZONE',
    ...eventos(opcoes).flatMap((e) => ['BEGIN:VEVENT', `UID:torre-${e.id}@app-torre`, `DTSTAMP:${criado}`, `DTSTART;TZID=${FUSO}:${carimbo(e.data, e.hora)}`, `DTEND;TZID=${FUSO}:${fimDoDia(e.data, e.hora, e.fim)}`,
      `RRULE:FREQ=WEEKLY;BYDAY=${e.dias};COUNT=36`, `SUMMARY:${limpar(e.nome)}`, `DESCRIPTION:${limpar(e.texto)}`, 'BEGIN:VALARM', 'ACTION:DISPLAY', `TRIGGER:${e.aviso}`, `DESCRIPTION:${limpar(e.nome)}`, 'END:VALARM', 'END:VEVENT']),
    'END:VCALENDAR', ''].map(dobrar).join('\r\n');
}

export function linkGoogle(opcoes, id) {
  const e = eventos(opcoes).find((x) => x.id === id);
  const fim = new Date(e.data); if (e.fim < e.hora) fim.setDate(fim.getDate() + 1);
  return `https://calendar.google.com/calendar/render?${new URLSearchParams({ action: 'TEMPLATE', text: e.nome, details: e.texto, dates: `${carimbo(e.data, e.hora)}/${carimbo(fim, e.fim)}`, ctz: FUSO, recur: `RRULE:FREQ=WEEKLY;BYDAY=${e.dias};COUNT=36` })}`;
}
