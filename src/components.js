import { dateLabel, matchStatus, statusLabels, teamById, teamClubPath, groupPath, groupById, phaseById, phasesLiveFirst } from './domain.js';
/** The visitor's followed team (saved on this phone by app.js); views and components highlight it everywhere. */
export const prefs = { myTeam: null };
const isMine = teamId => !!prefs.myTeam && teamId === prefs.myTeam;
export const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export function icon(name, cls = '') {
  const paths = {
    arrow: '<path d="M5 12h14m-6-6 6 6-6 6"/>', search: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 4.5 4.5"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"/>',
    trophy: '<path d="M7 3h10v6a5 5 0 0 1-10 0V3Zm0 2H3v2a4 4 0 0 0 4 4m10-6h4v2a4 4 0 0 1-4 4M12 14v6m-4 1h8"/>',
    shield: '<path d="m12 2 8 4v6c0 5-8 10-8 10S4 17 4 12V6l8-4Z"/>', calendar: '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 2v6m10-6v6M3 11h18"/>',
    ball: '<circle cx="12" cy="12" r="9"/><path d="m12 7 5 4-2 6H9l-2-6 5-4Zm0 0V3m5 8 4-1m-6 7 2 3M9 17l-2 3m0-9-4-1"/>',
    lock: '<rect x="5" y="10" width="14" height="11" rx="3"/><path d="M8 10V6a4 4 0 0 1 8 0v4m-4 5v2"/>', close: '<path d="m6 6 12 12M6 18 18 6"/>', menu: '<path d="M4 6h16M4 12h16M4 18h16"/>', chart: '<path d="M4 3v18h17M8 16v-5m5 5V6m5 10V9"/>', check: '<path d="m5 12 4 4L19 6"/>', home: '<path d="m3 10 9-7 9 7M5 9v12h14V9m-10 12v-7h6v7"/>', person: '<circle cx="12" cy="8" r="4"/><path d="M4 22v-2a8 8 0 0 1 16 0v2"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>', star: '<path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9L12 3Z"/>', grid: '<rect x="4" y="4" width="6.5" height="6.5" rx="1.5"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.5"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.5"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.5"/>', info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6m0-10v.5"/>'
  };
  return `<svg class="icon ${esc(cls)}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name] ?? paths.ball}</svg>`;
}
/** Club crest when an authorised file exists; otherwise initials. Decorative (the name is always next to it). */
function initialsOf(name) {
  const words = String(name).replace(/[^\p{L}\p{N}\s]/gu, '').split(/\s+/).filter(Boolean);
  return (words.length > 1 ? words.slice(0, 3).map(w => w[0]).join('') : words[0]?.slice(0, 3) ?? 'M11').toUpperCase();
}
const lum = hex => { const c = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255).map(v => v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
const contrast = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
/** Text colour on the club's main colour: its second colour if legible, otherwise white or black. */
export function badgeInk(colors) {
  if (contrast(colors.primary, colors.secondary) >= 3) return colors.secondary;
  return contrast(colors.primary, '#ffffff') >= contrast(colors.primary, '#111111') ? '#ffffff' : '#111111';
}
export function badge(name, large = false, crest = null, colors = null) {
  if (crest) return `<span class="badge badge-crest ${large ? 'badge-large' : ''}" aria-hidden="true"><img src="${esc(crest)}" alt="" width="${large ? 72 : 36}" height="${large ? 72 : 36}" loading="lazy" decoding="async"></span>`;
  const initials = initialsOf(name);
  if (colors) return `<span class="badge badge-club ${large ? 'badge-large' : ''}" style="--club-1:${colors.primary};--club-2:${colors.secondary};--club-ink:${badgeInk(colors)}" aria-hidden="true"><span>${esc(initialsOf(name))}</span></span>`;
  let hue = 0; for (const c of String(name)) hue = (hue * 31 + c.codePointAt(0)) % 360;
  return `<span class="badge ${large ? 'badge-large' : ''}" style="--badge-hue:${hue}" aria-hidden="true"><span>${esc(initials)}</span></span>`;
}
export const clubBadge = (club, large = false) => badge(club.name, large, club.crestUrl, club.colors);
export function teamBadge(data, teamOrId, large = false) {
  const team = typeof teamOrId === 'string' ? teamById(data, teamOrId) : teamOrId;
  const club = data.clubs.find(c => c.id === team?.clubId);
  return badge(team?.name ?? '', large, club?.crestUrl, club?.colors);
}
// The MINHO11 mark (same shield as the app icon and favicon); colours follow the theme accent.
export const brandMark = (cls = 'brand-mark') => `<svg class="${cls}" viewBox="0 0 28 33" aria-hidden="true" focusable="false"><path class="mark-shield" d="M0 0h28v25.74L14 33 0 25.74Z"/><path class="mark-number" d="M10.55 6.1h3.58v17h-3.58V11.2l-3.01 2.72V8.48ZM18.37 6.1h3.58v17h-3.58V11.2l-3.01 2.72V8.48Z"/></svg>`;
export const brand = () => `<a class="brand" href="/" aria-label="MINHO11 — início">${brandMark()}<span>MINHO<span class="brand-number">11</span></span></a>`;
/** Section title. The first argument (a small label above the title) is no longer shown: plain titles only (18/11/2026). */
export function heading(_label, title, description = '', action = '') {
  return `<div class="section-heading"><div><h2>${esc(title)}</h2>${description ? `<p class="muted">${esc(description)}</p>` : ''}</div>${action}</div>`;
}
export function pageHeading(eyebrow, title, description = '') {
  return `<header class="page-heading">${eyebrow ? `<p class="eyebrow">${esc(eyebrow)}</p>` : ''}<h1 tabindex="-1">${esc(title)}</h1>${description ? `<p class="muted">${esc(description)}</p>` : ''}</header>`;
}
export const textLink = (href, label) => `<a class="text-link" href="${esc(href)}">${esc(label)} ${icon('arrow')}</a>`;
export function statusPill(match) {
  const status = matchStatus(match);
  return `<span class="pill ${status === 'finished' ? 'pill-final' : ''}">${esc(statusLabels[status])}</span>`;
}
export function groupShort(data, groupId) {
  const g = groupById(data, groupId), p = g && phaseById(data, g.phaseId);
  return g ? `${p.number}.ª Fase <span class="separator">/</span> Série ${g.letter}` : '';
}
/** One game: the two teams, the score and the state. Series and matchday are titles above it (matchGrid), never inside the card (23/11/2026). */
export function matchCard(data, match, mark = true, showDate = true) {
  const home = teamById(data, match.homeId), away = teamById(data, match.awayId);
  const mine = side => mark && isMine(side.id) ? ' is-mine' : '';
  return `<a class="match-card${mine(home) || mine(away)}" href="/jogos/${match.id}" aria-label="${esc(home.name)} ${match.homeGoals ?? 'contra'} ${esc(away.name)} ${match.awayGoals ?? ''}, ${esc(dateLabel(match.date))}, ${esc(statusLabels[matchStatus(match)])}">
    ${showDate || matchStatus(match) !== 'finished' ? `<div class="match-meta"><span>${showDate ? `${icon('calendar')}${dateLabel(match.date)}` : ''}</span>${matchStatus(match) !== 'finished' ? statusPill(match) : ''}</div>` : ''}
    <div class="match-team${mine(home)}">${teamBadge(data, home)}<span>${esc(home.name)}</span><strong>${match.homeGoals ?? '–'}</strong></div>
    <div class="match-team${mine(away)}">${teamBadge(data, away)}<span>${esc(away.name)}</span><strong>${match.awayGoals ?? '–'}</strong></div>
  </a>`;
}
/** Buckets in order of first appearance, so the list keeps its own order (most recent first, the followed team first…). */
function bucket(items, keyOf) {
  const map = new Map();
  for (const item of items) { const k = keyOf(item); if (!map.has(k)) map.set(k, []); map.get(k).push(item); }
  return [...map.values()];
}
const roundDay = date => new Intl.DateTimeFormat('pt-PT', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'Europe/Lisbon' }).format(new Date(date + 'T12:00:00Z'));
/**
 * Games under titles: series (only when the list mixes series), then matchday with its date.
 * A card shows its own date only when it differs from the matchday's (a game moved to another day).
 */
export function matchGrid(data, matches) {
  if (!matches.length) return emptyState('Sem jogos para mostrar', 'Experimenta outra série ou limpa os filtros.');
  const mark = !matches.every(x => isMine(x.homeId) || isMine(x.awayId));
  const manyPhases = new Set(matches.map(m => groupById(data, m.groupId)?.phaseId)).size > 1;
  const rounds = games => bucket(games, m => m.round).map(list => {
    const dates = list.map(m => m.date).filter(Boolean);
    const day = dates.length ? [...dates].sort((a, b) => dates.filter(d => d === b).length - dates.filter(d => d === a).length)[0] : null;
    return `<div class="match-round"><h4 class="match-round-title">Jornada ${list[0].round}${day ? `<span>${esc(roundDay(day))}</span>` : ''}</h4><div class="match-grid">${list.map(m => matchCard(data, m, mark, m.date !== day)).join('')}</div></div>`;
  }).join('');
  const series = bucket(matches, m => m.groupId);
  if (series.length === 1) return `<div class="match-groups">${rounds(series[0])}</div>`;
  return `<div class="match-groups">${series.map(list => {
    const g = groupById(data, list[0].groupId), p = g && phaseById(data, g.phaseId);
    return `<section class="match-series"><h3 class="match-series-title">Série ${esc(g?.letter ?? '')}${manyPhases && p ? `<span>${p.number}.ª Fase</span>` : ''}</h3>${rounds(list)}</section>`;
  }).join('')}</div>`;
}
export function emptyState(title, description = '', link = '') {
  return `<div class="empty-state">${icon('search')}<h3>${esc(title)}</h3><p>${esc(description)}</p>${link}</div>`;
}
export function standings(data, group, { highlight = prefs.myTeam } = {}) {
  if (!group.defined) return pendingGroup(data, group);
  return `<div class="standings-wrap"><button type="button" class="table-toggle" data-table-toggle aria-pressed="false">${icon('chart')}<span>Ver classificação detalhada</span></button><div class="table-scroll" tabindex="0" role="region" aria-label="Classificação da Série ${group.letter}"><table class="standings"><caption class="sr-only">Série ${group.letter}, ${esc(phaseById(data, group.phaseId).name)}: classificação calculada com as fórmulas do Excel</caption><thead><tr><th scope="col">Pos.</th><th scope="col">Equipa</th>${[['J', 'Jogos'], ['V', 'Vitórias'], ['E', 'Empates'], ['D', 'Derrotas'], ['GM', 'Golos marcados'], ['GS', 'Golos sofridos'], ['DG', 'Diferença de golos'], ['Pts', 'Pontos']].map(([s, l], i) => `<th scope="col" class="${i > 0 && i < 7 ? 'secondary-stat' : ''}"><abbr title="${l}">${s}</abbr></th>`).join('')}</tr></thead><tbody>${group.standings.map(s => {
    const team = teamById(data, s.teamId);
    return `<tr class="${s.position === 1 ? 'leader-row' : ''} ${team.withdrawn ? 'withdrawn-row' : ''} ${s.teamId === highlight ? 'my-row' : ''}"${s.teamId === highlight ? ' aria-current="true"' : ''}><td><span class="position">${s.position}</span></td><th scope="row"><a class="table-team" href="${teamClubPath(data, s.teamId)}" title="${esc(team.name)}">${teamBadge(data, team)}<span>${esc(team.name)}${team.withdrawn ? '<small>Desistiu da prova</small>' : ''}</span></a></th>${['played', 'wins', 'draws', 'losses', 'goalsFor', 'goalsAgainst', 'goalDifference', 'points'].map((k, i) => `<td class="${i > 0 && i < 7 ? 'secondary-stat' : ''} ${k === 'points' ? 'points' : ''}">${k === 'goalDifference' && s[k] > 0 ? '+' : ''}${s[k]}</td>`).join('')}</tr>`;
  }).join('')}</tbody></table></div></div>`;
}
export function pendingGroup(data, group) {
  return `<div class="pending-state">${icon('clock')}<h3>Série ${esc(group.letter)} por definir</h3><p>As equipas da ${esc(phaseById(data, group.phaseId).name)} ainda não foram indicadas. Os jogos e a classificação aparecem aqui assim que forem definidas.</p></div>`;
}
export function groupTabs(data, active) {
  const current = groupById(data, active);
  return `<nav class="group-tabs" aria-label="Selecionar série">${data.groups.filter(g => g.phaseId === current?.phaseId).map(g => `<a href="${groupPath(data, g.id)}" ${g.id === active ? 'aria-current="page"' : ''}>Série ${g.letter}</a>`).join('')}</nav>`;
}
export function phaseTabs(data, activePhase, hrefFor) {
  return `<nav class="group-tabs phase-tabs" aria-label="Selecionar fase">${phasesLiveFirst(data).map(p => `<a href="${esc(hrefFor(p))}" ${p.id === activePhase ? 'aria-current="page"' : ''}>${esc(p.name)}${p.state === 'pending' ? ' <small>por definir</small>' : ''}</a>`).join('')}</nav>`;
}
export function notes(group) {
  return group.notes.map(note => `<p class="notice">${icon('shield')}<span>${esc(note)}</span></p>`).join('');
}
export function metric(value, label, symbol = 'ball', caption = '') {
  return `<div class="metric"><span class="metric-label">${icon(symbol)}${esc(label)}</span><strong>${esc(value)}</strong>${caption ? `<small>${esc(caption)}</small>` : ''}</div>`;
}
export function scorerRows(data, scorers) {
  const mark = !scorers.every(s => isMine(s.teamId));
  return scorers.map(s => `<li class="scorer-row${mark && isMine(s.teamId) ? ' is-mine' : ''}"><span class="scorer-rank" title="${s.tied ? 'Posição partilhada' : ''}">${s.rank}.${s.tied ? '<small>=</small>' : ''}</span>${teamBadge(data, s.teamId)}<div><a class="player-link" href="/jogadores/${esc(s.id)}"><strong>${esc(s.name)}</strong></a><a href="${teamClubPath(data, s.teamId)}">${esc(teamById(data, s.teamId).name)}</a></div><strong class="goal-count">${s.goals}<small>${s.goals === 1 ? 'golo' : 'golos'}</small></strong></li>`).join('');
}
export function privateScorers(data) {
  const mode = data?.publication?.scorerNames;
  const text = mode === 'redacted'
    ? 'Os nomes dos marcadores chegam com os dados ao vivo. Se esta mensagem continuar, atualiza a página.'
    : 'Os marcadores individuais estão ocultos nesta publicação.';
  return `<div class="privacy-state">${icon('lock')}<p class="eyebrow">Bota de Ouro</p><h3>O golo tem protagonistas.</h3><p>${text}</p><span class="subtle-label">${data?.stats ? `${data.stats.individualGoals} golos com marcador identificado` : ''}</span></div>`;
}
/** Two horizontal bars: this team vs a reference (series average or another team). */
export function compareBars({ label, a, b, aLabel, bLabel, digits = 1, lowerIsBetter = false }) {
  const fmt = v => v === null || v === undefined ? '—' : Number(v).toLocaleString('pt-PT', { maximumFractionDigits: digits });
  const max = Math.max(a ?? 0, b ?? 0, 0.0001);
  const better = a === null || b === null ? '' : (lowerIsBetter ? a < b : a > b) ? 'is-better' : a === b ? '' : 'is-worse';
  return `<div class="compare-row ${better}"><div class="compare-head"><span>${esc(label)}</span><strong>${fmt(a)}</strong></div><div class="compare-bars" aria-hidden="true"><span class="cbar cbar-a" style="--v:${Math.round((a ?? 0) / max * 100)}%"></span><span class="cbar cbar-b" style="--v:${Math.round((b ?? 0) / max * 100)}%"></span></div><small>${esc(bLabel)}: ${fmt(b)}${aLabel ? '' : ''}</small></div>`;
}
/**
 * Radar ("ADN da equipa"): each axis is scaled between the worst and best team of the group, so the
 * outer ring is "the best in the series". axes: [{ label, format(v) }]; series: [{ label, role, raw, score }].
 */
export function radarChart({ title, axes, series, caption = '' }) {
  const n = axes.length, angle = i => -Math.PI / 2 + i * 2 * Math.PI / n;
  const point = (i, r) => [Math.cos(angle(i)) * r, Math.sin(angle(i)) * r];
  const ring = r => axes.map((_, i) => point(i, r).map(v => v.toFixed(3)).join(',')).join(' ');
  const grid = [0.25, 0.5, 0.75, 1].map(r => `<polygon class="radar-ring" points="${ring(r)}"/>`).join('') + axes.map((_, i) => `<line class="radar-spoke" x1="0" y1="0" x2="${point(i, 1)[0].toFixed(3)}" y2="${point(i, 1)[1].toFixed(3)}"/>`).join('');
  const shapes = series.map(s => `<polygon class="radar-shape radar-${s.role}" points="${s.score.map((v, i) => point(i, 0.12 + 0.88 * v).map(c => c.toFixed(3)).join(',')).join(' ')}"/>`).join('');
  const me = series.find(s => s.role === 'me');
  const labels = axes.map((a, i) => { const [cx, cy] = point(i, 1); return `<span class="radar-label" style="--lx:${(50 + cx * 54).toFixed(2)}%;--ly:${(50 + cy * 54).toFixed(2)}%;--ox:${(cx * 50 - 50).toFixed(1)}%;--oy:${(cy * 50 - 50).toFixed(1)}%">${esc(a.label)}${me ? `<b>${esc(a.format(me.raw[i]))}</b>` : ''}</span>`; }).join('');
  const legend = series.map(s => `<span class="legend-item radar-key-${s.role}">${esc(s.label)}</span>`).join('');
  return `<figure class="chart radar-chart"><figcaption>${esc(title)}<span class="chart-legend">${legend}</span></figcaption><div class="radar-box" role="img" aria-label="${esc(title)}. ${esc(series.map(s => `${s.label}: ${axes.map((a, i) => `${a.label} ${a.format(s.raw[i])}`).join(', ')}`).join('; '))}"><div class="radar-area"><svg viewBox="-1 -1 2 2" aria-hidden="true">${grid}${shapes}</svg>${labels}</div></div>${caption ? `<p class="chart-note">${esc(caption)}</p>` : ''}<details class="chart-data"><summary>Ver dados</summary><div class="table-scroll"><table><thead><tr><th scope="col"></th>${series.map(s => `<th scope="col">${esc(s.label)}</th>`).join('')}</tr></thead><tbody>${axes.map((a, i) => `<tr><th scope="row">${esc(a.label)}</th>${series.map(s => `<td>${esc(a.format(s.raw[i]))}</td>`).join('')}</tr>`).join('')}</tbody></table></div></details></figure>`;
}

/** Round axis maximum to a readable step so the Y axis shows whole, evenly spaced values. */
export function niceTicks(max, count = 4) {
  const step = [1, 2, 3, 5, 10, 15, 20, 25, 50].find(n => Math.ceil(Math.max(max, 1) / n) <= count) ?? Math.ceil(max / count);
  const top = Math.max(step, Math.ceil(Math.max(max, 1) / step) * step);
  return { top, ticks: Array.from({ length: top / step + 1 }, (_, i) => i * step) };
}
const yAxis = (ticks, pos, fmt = v => v) => `<div class="chart-y" aria-hidden="true">${ticks.map(t => `<span style="--y:${pos(t).toFixed(2)}%">${fmt(t)}</span>`).join('')}</div><div class="chart-grid" aria-hidden="true">${ticks.map(t => `<i style="--y:${pos(t).toFixed(2)}%"></i>`).join('')}</div>`;
/** Accessible bar chart in HTML/CSS: bars scale with the container, text keeps its real size; Y axis with values. */
export function barChart({ title, rows, keys, yLabel = 'Golos', xLabel = 'Jornada' }) {
  if (!rows.length) return '';
  const { top, ticks } = niceTicks(Math.max(...rows.flatMap(r => keys.map(k => r[k.key]))));
  const cols = rows.map((r, i) => `<div class="bc-col ${rows.length > 2 && i / (rows.length - 1) < 0.3 ? 'tip-start' : rows.length > 2 && i / (rows.length - 1) > 0.7 ? 'tip-end' : ''}" tabindex="0" data-chart-col><div class="bc-bars">${keys.map(k => `<span class="bc-bar ${k.cls}" style="--h:${(r[k.key] / top * 100).toFixed(1)}%"><b>${r[k.key]}</b></span>`).join('')}</div><span class="bc-label">${esc(r.short ?? r.label)}</span><span class="chart-tip" role="tooltip"><strong>${esc(r.label)}</strong>${keys.map(k => `<span class="tip-line"><i class="tip-dot ${k.cls}"></i>${esc(k.label)}<b>${r[k.key]}</b></span>`).join('')}</span></div>`).join('');
  return `<figure class="chart"><figcaption>${esc(title)} <span class="chart-legend">${keys.map(k => `<span class="legend-item ${k.cls}">${esc(k.label)}</span>`).join('')}</span></figcaption><div class="axis-title">${esc(yLabel)}</div><div class="bar-plot">${yAxis(ticks, t => t / top * 100)}<div class="bar-chart" role="img" aria-label="${esc(title)}: ${rows.map(r => `${r.label} ${keys.map(k => `${r[k.key]} ${k.label.toLowerCase()}`).join(', ')}`).join('; ')}" style="--cols:${rows.length}">${cols}</div></div><div class="axis-title axis-x">${esc(xLabel)}</div><details class="chart-data"><summary>Ver dados</summary><table><thead><tr><th scope="col">Jogo</th>${keys.map(k => `<th scope="col">${esc(k.label)}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr><th scope="row">${esc(r.label)}</th>${keys.map(k => `<td>${r[k.key]}</td>`).join('')}</tr>`).join('')}</tbody></table></details></figure>`;
}
/**
 * Lines across rounds (one team, or several racing). Lines are a stretchable SVG; dots, axes and labels are HTML.
 * Hover, focus or tap a round to see that weekend (tips: safe HTML per round).
 * series: [{ label, values, role: 'me' | 'rival' | 'other' }]. invert: 1 is the top (table positions).
 */
export function raceChart({ title, labels, series, tips = [], invert = false, max, unit = '', caption = '', yLabel = '', xLabel = 'Jornada', area = false }) {
  if (labels.length < 2) return '';
  const n = labels.length, x = i => i / (n - 1) * 100;
  const scale = invert ? { top: max, ticks: Array.from({ length: max }, (_, i) => i + 1) } : niceTicks(max ?? Math.max(...series.flatMap(s => s.values)));
  const pos = v => invert ? 100 - (v - 1) / Math.max(scale.top - 1, 1) * 100 : v / scale.top * 100; // % from the bottom
  const order = { other: 0, rival: 1, me: 2 };
  const drawn = [...series].sort((a, b) => order[a.role] - order[b.role]);
  const pts = s => s.values.map((v, i) => `${x(i).toFixed(2)},${(100 - pos(v)).toFixed(2)}`).join(' ');
  const lines = (area ? drawn.filter(s => s.role === 'me').map(s => `<polygon class="race-area" points="0,100 ${pts(s)} 100,100"/>`).join('') : '') + drawn.map(s => `<polyline class="race-line race-${s.role}" points="${pts(s)}"/>`).join('');
  const marked = drawn.filter(s => s.role !== 'other');
  const fmt = v => invert ? `${v}.º` : v;
  const dots = marked.map(s => s.values.map((v, i) => `<span class="race-dot race-${s.role}${i === n - 1 ? ' race-end' : ''}" style="--x:${x(i).toFixed(2)}%;--y:${pos(v).toFixed(2)}%">${i === n - 1 ? `<b>${fmt(v)}</b>` : ''}</span>`).join('')).join('');
  const cols = labels.map((l, i) => { const v = marked.map(s => `${s.label}: ${fmt(s.values[i])}${unit ? ` ${unit}` : ''}`).join(', '); return `<span class="race-col ${x(i) < 30 ? 'tip-start' : x(i) > 70 ? 'tip-end' : ''}" style="--x:${x(i).toFixed(2)}%;--w:${(100 / (n - 1)).toFixed(2)}%" tabindex="0" data-chart-col aria-label="${esc(l)}: ${esc(v)}"><span class="chart-tip" role="tooltip">${tips[i] ?? `<strong>${esc(l)}</strong>${marked.map(s => `<span class="tip-line"><i class="tip-dot race-key-${s.role}"></i>${esc(s.label)}<b>${fmt(s.values[i])}${unit ? ` ${esc(unit)}` : ''}</b></span>`).join('')}`}</span></span>`; }).join('');
  const ticks = labels.map((l, i) => `<span style="--x:${x(i).toFixed(2)}%">${esc(l)}</span>`).join('');
  const legend = marked.length > 1 || series.some(s => s.role === 'other') ? `<span class="chart-legend">${marked.map(s => `<span class="legend-item race-key-${s.role}">${esc(s.label)}</span>`).join('')}${series.some(s => s.role === 'other') ? '<span class="legend-item race-key-other">Restantes equipas</span>' : ''}</span>` : '';
  const summary = marked.map(s => `${s.label}: ${s.values.map((v, i) => `${labels[i]} ${fmt(v)}`).join(', ')}`).join('; ');
  return `<figure class="chart race-chart${invert ? ' race-positions' : ''}"><figcaption>${esc(title)}${legend}</figcaption>${yLabel ? `<div class="axis-title">${esc(yLabel)}</div>` : ''}<div class="race-plot" role="img" aria-label="${esc(title)}. ${esc(summary)}">${yAxis(scale.ticks, pos, fmt)}<svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">${lines}</svg>${dots}<div class="race-cols">${cols}</div></div><div class="lc-labels race-ticks" aria-hidden="true">${ticks}</div><div class="axis-title axis-x">${esc(xLabel)}</div>${caption ? `<p class="chart-note">${esc(caption)}</p>` : ''}<details class="chart-data"><summary>Ver dados</summary><div class="table-scroll"><table><thead><tr><th scope="col">Equipa</th>${labels.map(l => `<th scope="col">${esc(l)}</th>`).join('')}</tr></thead><tbody>${marked.map(s => `<tr><th scope="row">${esc(s.label)}</th>${s.values.map(v => `<td>${fmt(v)}</td>`).join('')}</tr>`).join('')}</tbody></table></div></details></figure>`;
}
/** Cumulative line of one team (kept for the team analysis): a one-series race chart with an area. */
export function lineChart({ title, points, label }) {
  if (points.length < 2) return '';
  return raceChart({ title, labels: points.map(p => p.short ?? p.label), series: [{ label, values: points.map(p => p.value), role: 'me' }], tips: points.map(p => `<strong>${esc(p.label)}</strong><span class="tip-line"><i class="tip-dot race-key-me"></i>${esc(label)}<b>${p.value}</b></span>${p.detail ?? ''}`), unit: label, yLabel: label[0].toUpperCase() + label.slice(1), area: true });
}
