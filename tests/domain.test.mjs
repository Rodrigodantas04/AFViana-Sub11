import test from 'node:test';
import assert from 'node:assert/strict';
import { buildFixtureWorkbook, fixtureConfig } from './fixtures/workbook.mjs';
import { importCompetition } from '../lib/competition.js';
import { projectDataset } from '../lib/projection.js';
import { validateDataset, normalize, rankScorers, matchStatus, upcomingMatches, recentMatches, filterMatches, teamAnalysis, groupAverages, pointsRace, teamFixtures, daysUntil } from '../src/domain.js';
import { renderView, prefs, tabBar, footer, teamFirst } from '../src/views.js';
import { esc, niceTicks, raceChart, matchGrid } from '../src/components.js';

const { data: internal } = importCompetition(buildFixtureWorkbook(), fixtureConfig, { today: '2026-11-16' });
const data = projectDataset(internal, { scorerNames: 'public' }, { mode: 'public', today: '2026-11-16', importedAt: '2026-11-16T10:00:00Z' });
const url = route => new URL(route, 'https://minho11.test');

test('projection satisfies the public contract', () => assert.equal(validateDataset(data), data));
test('accent-insensitive search and combined phase/group/status filters', () => {
  assert.equal(normalize(' ÂNCORA-PRAIA '), 'ancora-praia');
  const games = filterMatches(data, { q: 'vila', phase: 'fase-1', group: '1a', status: 'finished' }, '2026-11-16');
  assert.ok(games.length > 0 && games.every(m => m.groupId === '1a' && m.status === 'finished'));
});
test('a past scheduled game is "por confirmar", never an invented postponement', () => {
  assert.equal(matchStatus({ status: 'scheduled', date: '2026-10-10' }, '2026-11-16'), 'unconfirmed');
  assert.ok(upcomingMatches(data, '2026-11-16').every(m => m.date >= '2026-11-16' && m.status === 'scheduled'));
});
test('scorer ties share a rank with deterministic alphabetical ordering', () => {
  const ranked = rankScorers([{ id: 'a', name: 'B', goals: 8, teamId: 'a' }, { id: 'b', name: 'A', goals: 10, teamId: 'a' }, { id: 'c', name: 'C', goals: 8, teamId: 'b' }, { id: 'd', name: 'D', goals: 7, teamId: 'b' }]);
  assert.deepEqual(ranked.map(s => s.rank), [1, 2, 2, 4]);
  assert.deepEqual(ranked.map(s => s.tied), [false, true, true, false]);
});
test('invalid references and incorrect totals reject a dataset', () => {
  const mutations = [d => d.matches.push(d.matches[0]), d => { d.matches[0].homeId = 'missing'; }, d => { d.matches[0].homeGoals = -1; }, d => { d.stats.goals = 0; }, d => { d.matches[0].groupId = '2a'; }];
  for (const mutate of mutations) { const copy = structuredClone(data); mutate(copy); assert.throws(() => validateDataset(copy)); }
});
test('team analysis uses only finished games and correct home/away denominators', () => {
  const vila = data.teams.find(t => t.name === 'Vila Azul');
  const a = teamAnalysis(data, vila.id, 'fase-1');
  assert.deepEqual([a.all.played, a.home.played, a.away.played, a.all.points], [2, 1, 1, 4]);
  assert.deepEqual(a.timeline.map(t => t.points), [1, 4]);
  assert.equal(groupAverages(data, '1a').teams, 3);
});
test('views: phases, pending phase 2, legacy URL, match goals, escaping', () => {
  assert.match(renderView(data, url('/competicoes/teste-sub11')), /2\.ª Fase por definir/);
  assert.match(renderView(data, url('/competicoes/teste-sub11/serie-a')), /Série A/, 'old one-phase URL still resolves');
  assert.match(renderView(data, url('/competicoes/teste-sub11/fase-2/serie-a')), /Série A por definir/);
  const match = data.matches.find(m => m.scoring.home.ownGoals || m.scoring.away.ownGoals);
  assert.match(renderView(data, url(`/jogos/${match.id}`)), /Autogolo/);
  assert.match(renderView(data, url('/marcadores?fase=fase-2')), /por definir/);
  assert.equal(esc('<script>"x"</script>'), '&lt;script&gt;&quot;x&quot;&lt;/script&gt;');
  const hostile = structuredClone(data); hostile.teams[0].name = '<img src=x onerror=alert(1)>';
  assert.doesNotMatch(renderView(hostile, url('/clubes')), /<img src=x/);
});
test('compare page: two teams side by side, head-to-head, empty state', () => {
  const [a, b] = data.groups.find(g => g.id === '1a').teamIds;
  const html = renderView(data, url(`/comparar?a=${a}&b=${b}`));
  assert.match(html, /Os números/);
  assert.match(html, /Quando se encontraram/);
  assert.match(renderView(data, url('/comparar')), /Escolhe duas equipas/);
});
test('player profile: live names only, hidden or unknown ids show nothing personal', () => {
  const top = data.scorers.total[0];
  const html = renderView(data, url(`/jogadores/${top.id}`));
  assert.match(html, new RegExp(top.name));
  assert.match(html, /Os golos/);
  assert.match(renderView(data, url('/jogadores/s-000000000000')), /Perfil indisponível/);
  const repo = projectDataset(internal, { scorerNames: 'public' }, { mode: 'repository', today: '2026-11-16', importedAt: '2026-11-16T10:00:00Z' });
  assert.doesNotMatch(renderView(repo, url(`/jogadores/${top.id}`)), new RegExp(top.name));
  const hidden = projectDataset(internal, { scorerNames: 'public', excludedScorerIds: [top.id] }, { mode: 'public', today: '2026-11-16', importedAt: '2026-11-16T10:00:00Z' });
  assert.match(renderView(hidden, url(`/jogadores/${top.id}`)), /Perfil indisponível/);
  assert.ok(data.matches.some(m => m.scoring.home.scorers.some(e => e.id === top.id) || m.scoring.away.scorers.some(e => e.id === top.id)), 'goal entries link to the profile id');
});
import { clubColors } from '../lib/projection.js';
import { badgeInk, badge } from '../src/components.js';
test('club colours: only valid, reliable entries; initials always legible', () => {
  assert.deepEqual(clubColors({ clubs: { a: { primary: '#1F7A3A', secondary: '#ffffff', confidence: 'high' }, b: { primary: '#111111', secondary: '#222222', confidence: 'low' }, c: { primary: 'green', secondary: '#fff', confidence: 'high' } } }), { a: { primary: '#1f7a3a', secondary: '#ffffff' } });
  assert.equal(badgeInk({ primary: '#1f7a3a', secondary: '#ffffff' }), '#ffffff');
  assert.equal(badgeInk({ primary: '#f2c200', secondary: '#ffffff' }), '#111111', 'white on yellow is not legible');
  assert.equal(badgeInk({ primary: '#1f4e9e', secondary: '#f2c200' }), '#f2c200');
  assert.match(badge('Neves FC', false, null, { primary: '#1f7a3a', secondary: '#ffffff' }), /--club-1:#1f7a3a/);
});

test('points race: the last round matches the official standings of every group', () => {
  for (const g of data.groups.filter(x => x.defined)) {
    const race = pointsRace(data, g.id);
    if (!race.rounds.length) continue;
    for (const t of race.teams) {
      const official = g.standings.find(s => s.teamId === t.teamId);
      assert.equal(t.points.at(-1), official.points, `${g.id} ${t.teamId} pontos`);
      assert.equal(t.positions.at(-1), official.position, `${g.id} ${t.teamId} lugar`);
      assert.ok(t.points.every((v, i) => i === 0 || v >= t.points[i - 1]), 'pontos nunca descem');
    }
  }
});

test('team fixtures: next games in date order, past games without result apart, countdown in days', () => {
  const team = data.groups.find(g => g.id === '1a').teamIds[0];
  const fx = teamFixtures(data, team, '2026-11-16');
  assert.ok(fx.upcoming.every(m => m.status === 'scheduled' && (!m.date || m.date >= '2026-11-16')));
  assert.deepEqual(fx.upcoming.map(m => m.date ?? '9999'), fx.upcoming.map(m => m.date ?? '9999').toSorted());
  assert.ok(fx.unconfirmed.every(m => m.date < '2026-11-16' && m.status === 'scheduled'));
  assert.ok(fx.played.every(m => m.status === 'finished'));
  assert.equal(daysUntil('2026-11-21', '2026-11-16'), 5);
  assert.equal(daysUntil(null), null);
});

test('my team: picker without a choice, full page with next game, charts, rival and highlighted table', () => {
  const g = data.groups.find(x => x.id === '1a'), [me, rival] = g.teamIds;
  prefs.myTeam = null;
  assert.match(renderView(data, url('/minha-equipa')), /Qual é a tua equipa\?/);
  const html = renderView(data, url(`/minha-equipa?equipa=${me}&vs=${rival}`));
  assert.match(html, /Seguir esta equipa/);
  assert.match(html, /Corrida aos pontos/);
  assert.match(html, /O ADN da equipa/);
  assert.match(html, new RegExp(`vs=${rival}" data-keep-scroll aria-current="true"`));
  assert.match(html, /class="[^"]*my-row[^"]*" aria-current="true"/);
  assert.match(html, /Calendário da época/);
  const games = data.matches.filter(m => m.homeId === me || m.awayId === me);
  assert.equal((html.match(/class="cal-row[^"]*"><a href="\/jogos\//g) ?? []).length, games.length, 'uma linha por jornada');
  assert.match(html, /aria-label="Jornada 1"><small>Jorn\.<\/small><b>1<\/b>/);
  assert.doesNotMatch(html, /webcal|\.ics|calendar\.google/, 'nada de calendários externos');
  prefs.myTeam = me;
  const saved = renderView(data, url('/minha-equipa'));
  assert.match(saved, /A tua equipa/);
  assert.match(renderView(data, url('/minha-equipa?escolher=1')), /Qual é a tua equipa\?/);
  assert.match(renderView(data, url('/')), /A tua equipa/);
  prefs.myTeam = null;
  assert.match(renderView(data, url('/')), /Segue a tua equipa/);
});


test('phone tab bar: five tabs, current page marked, the chosen team in the middle', () => {
  prefs.myTeam = null;
  const bar = tabBar(data, '/jogos');
  assert.equal((bar.match(/<a href=|<a class="tab-team"|data-more-open/g) ?? []).length, 5);
  assert.match(bar, /<a href="\/jogos" aria-current="page">/);
  assert.match(bar, /aria-label="Escolher a minha equipa"/);
  const team = data.teams[0];
  prefs.myTeam = team.id;
  assert.match(tabBar(data, '/minha-equipa'), new RegExp(`aria-label="A minha equipa: ${esc(team.name)}" aria-current="page"`));
  assert.match(tabBar(data, '/clubes/x'), /class="is-current"/, '«Mais» fica ativo nas páginas que abre');
  prefs.myTeam = null;
  assert.match(footer(data), /id="more-sheet"/);
});

test('charts: readable Y axis values and a weekend card for every round', () => {
  assert.deepEqual(niceTicks(13), { top: 15, ticks: [0, 5, 10, 15] });
  assert.deepEqual(niceTicks(4), { top: 4, ticks: [0, 1, 2, 3, 4] });
  assert.deepEqual(niceTicks(0).ticks, [0, 1]);
  const html = raceChart({ title: 'T', labels: ['J1', 'J2', 'J3'], series: [{ label: 'A', values: [3, 4, 7], role: 'me' }, { label: 'B', values: [1, 1, 2], role: 'other' }], yLabel: 'Pontos' });
  assert.equal((html.match(/class="chart-y"/g) ?? []).length, 1);
  assert.match(html, /<span style="--y:100.00%">8<\/span>/, "máximo 7 → eixo até 8");
  assert.equal((html.match(/data-chart-col/g) ?? []).length, 3);
  assert.match(html, /aria-label="J2: A: 4"/);
  const g = data.groups.find(x => x.id === '1a'), [me] = g.teamIds;
  const page = renderView(data, url(`/minha-equipa?equipa=${me}`));
  assert.match(page, /class="tip-game">[VED] \d+–\d+ (vs|em) /);
});

test('standings: every column is in the page, with a simple/detailed switch for phones and the team name kept', () => {
  const g = data.groups.find(x => x.id === '1a');
  const html = renderView(data, url(`/competicoes/${data.competition.slug}/fase-1/serie-a`));
  assert.match(html, /data-table-toggle aria-pressed="false"/);
  for (const col of ['Jogos', 'Vitórias', 'Empates', 'Derrotas', 'Golos marcados', 'Golos sofridos', 'Diferença de golos', 'Pontos']) assert.match(html, new RegExp(`<abbr title="${col}">`));
  assert.equal((html.match(/class="table-team" href="[^"]+" title="/g) ?? []).length >= g.teamIds.length, true);
});

test('crests: every registered crest is a local PNG/SVG/WEBP with source and publication reference', async () => {
  const { readFile, stat } = await import('node:fs/promises');
  const crests = JSON.parse(await readFile(new URL('../config/crests.json', import.meta.url), 'utf8'));
  for (const [id, entry] of Object.entries(crests.clubs)) {
    assert.match(entry.file, /^assets\/crests\/[a-z0-9-]+\.(png|svg|webp)$/, id);
    assert.ok(entry.source && entry.authorizationReference, `${id}: origem e referência`);
    assert.ok((await stat(new URL('../' + entry.file, import.meta.url))).size > 1000, `${id}: ficheiro existe`);
  }
});

test('installable app: install button and iPhone help in every page, offline worker never touches the desk', async () => {
  const { readFile } = await import('node:fs/promises');
  assert.match(footer(data), /data-install hidden/);
  assert.match(footer(data), /id="install-help"/);
  const sw = await readFile(new URL('../src/sw.js', import.meta.url), 'utf8');
  assert.match(sw, /startsWith\('\/admin'\) \|\| url\.pathname\.startsWith\('\/api\/'\)\) return;/);
});

import { brand } from '../src/components.js';
import { readFileSync } from 'node:fs';
test('one MINHO11 mark: the shield with the 11 in the header, the desk and the favicon', () => {
  const shield = 'M0 0h28v25.74L14 33 0 25.74Z';
  const header = brand();
  assert.match(header, /class="brand-mark"/);
  assert.ok(header.includes(shield) && header.includes('mark-number'));
  assert.ok(!header.includes('class="icon'), 'the ball icon is no longer the logo');
  assert.ok(readFileSync(new URL('../src/admin.html', import.meta.url), 'utf8').split(shield).length === 3, 'desk header + login use the same shield');
  assert.ok(readFileSync(new URL('../scripts/build.mjs', import.meta.url), 'utf8').includes(shield), 'favicon uses the shield');
});

test('polish: hover only on devices that hover, a stale-data banner, lime kept for actions and the leader', () => {
  const css = readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8');
  const unwrapped = css.split('\n').filter(line => line.includes(':hover') && !line.includes('hover:hover'));
  assert.deepEqual(unwrapped, [], 'every :hover rule sits inside @media (hover:hover)');
  assert.match(css, /@media \(pointer:coarse\)/);
  assert.match(css, /\.pill-final \{ color:var\(--text\)/);
  assert.match(css, /\.leader-row \.points, \.my-row \.points \{ color:var\(--accent\) \}/);
  assert.ok(readFileSync(new URL('../scripts/build.mjs', import.meta.url), 'utf8').includes('id="data-banner"'));
  const app = readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
  assert.match(app, /Sem rede\. Estás a ver os últimos dados guardados/);
  assert.match(app, /Não foi possível atualizar/);
});

test('home with a followed team: its game, then the rest of that jornada in its series, then the others', () => {
  const recent = recentMatches(data);
  prefs.myTeam = null;
  assert.deepEqual(teamFirst(data, recent, 6), recent.slice(0, 6), 'sem equipa: ordem de sempre');
  const g = data.groups.find(x => x.id === '1a'), me = g.teamIds.at(-1);
  prefs.myTeam = me;
  const list = teamFirst(data, recent, 6);
  const plays = m => m.homeId === me || m.awayId === me;
  assert.ok(plays(list[0]), 'o jogo da minha equipa primeiro');
  const round = list.filter(m => m.groupId === list[0].groupId && m.round === list[0].round);
  assert.deepEqual(list.slice(0, round.length), round, 'depois a mesma jornada da série');
  assert.deepEqual(list.slice(round.length), recent.filter(m => !round.includes(m)).slice(0, 6 - round.length), 'o resto pela ordem de sempre');
  assert.equal(list.length, Math.min(6, recent.length));
  assert.equal(new Set(list).size, list.length, 'sem repetidos');
  const html = renderView(data, url('/'));
  assert.ok(html.indexOf(`/jogos/${list[0].id}"`) < html.indexOf(`/jogos/${list.at(-1).id}"`));
  const other = data.groups.find(x => x.phaseId === g.phaseId && x.id !== g.id);
  assert.match(html, new RegExp(`<option value="${g.id}" selected`), 'classificação abre na série da minha equipa');
  assert.match(renderView(data, url(`/?serie=${other.id}`)), new RegExp(`<option value="${other.id}" selected`), 'escolher outra série continua a funcionar');
  assert.match(html, /class="[^"]*my-row[^"]*" aria-current="true"/, 'a minha equipa destacada na tabela da página inicial');
  assert.match(renderView(data, url('/jogos')), /class="match-card is-mine"[\s\S]*?class="match-team is-mine"/, 'e nos cartões de jogo');
  prefs.myTeam = null;
  assert.doesNotMatch(renderView(data, url('/jogos')), /is-mine/, 'sem equipa, nada destacado');
  prefs.myTeam = null;
});

test('A and B teams are never joined: Bota de Ouro filters by team, club page and clubs list show each team apart', () => {
  const [a, b] = ['A', 'B'].map(l => data.teams.find(t => t.name === `Clube Norte "${l}"`));
  const html = renderView(data, url(`/marcadores?equipa=${a.id}`));
  assert.match(html, new RegExp(`<option value="${a.id}" selected`));
  assert.match(html, new RegExp(`<option value="${b.id}">`), 'A e B são opções diferentes');
  const teams = [...html.matchAll(/class="scorer-row[^"]*">[\s\S]*?<a href="[^"]*">([^<]+)<\/a><\/div>/g)].map(m => m[1]);
  assert.ok(teams.length && teams.every(t => t === esc(a.name)), 'só a equipa escolhida, nunca a outra do mesmo clube');
  assert.doesNotMatch(html, /name="clube"/);
  // Changing B's games must never change a character of A's pages (other than B's own name elsewhere).
  const changed = structuredClone(data);
  for (const g of changed.groups) for (const r of g.standings) if (r.teamId === b.id) { r.goalsFor += 77; r.points += 77; r.played += 77; }
  for (const m of changed.matches) if (m.status === 'finished') { if (m.homeId === b.id) m.homeGoals += 77; if (m.awayId === b.id) m.awayGoals += 77; }
  for (const list of Object.values(changed.scorers)) for (const r of list) if (r.teamId === b.id) r.goals += 77;
  for (const path of [`/clubes/${a.clubId}`, `/minha-equipa?equipa=${a.id}`, `/marcadores?equipa=${a.id}`]) {
    const part = html => path.startsWith('/marcadores') ? html.match(/<ol class="scorer-list">[\s\S]*?<\/ol>/)[0] : html.replace(/\d+\.º na Bota de Ouro/g, ''); // the overall rank compares every player
    assert.equal(part(renderView(changed, url(path))), part(renderView(data, url(path))), path);
  }
  const page = renderView(data, url(`/clubes/${a.clubId}`));
  assert.ok(page.includes(esc(a.name)) && !page.includes(esc(b.name)), 'a página da A não fala da B');
  const list = renderView(data, url('/clubes'));
  for (const t of [a, b]) assert.ok(list.includes(`href="/clubes/${t.id}"`), t.name);
  assert.doesNotMatch(renderView(data, url('/estatisticas')), /Golos por clube|Qualidade dos dados/);
});

test('games sit under series and matchday titles; the cards carry no identifiers', () => {
  const games = recentMatches(data);
  const html = matchGrid(data, games);
  const cards = html.match(/<a class="match-card[\s\S]*?<\/a>/g);
  assert.equal(cards.length, games.length);
  assert.ok(cards.every(c => !/Série|Jornada|J\d|Fase/.test(c.replace(/aria-label="[^"]*"/, ''))));
  const groups = new Set(games.map(m => m.groupId));
  assert.equal((html.match(/class="match-series-title"/g) ?? []).length, groups.size > 1 ? groups.size : 0);
  const oneSeries = games.filter(m => m.groupId === games[0].groupId);
  const single = matchGrid(data, oneSeries);
  assert.ok(!single.includes('match-series-title'));
  assert.equal((single.match(/class="match-round-title"/g) ?? []).length, new Set(oneSeries.map(m => m.round)).size);
});

test('series page: only the calendar before the first game, only results after the last one', () => {
  const page = change => { const d = structuredClone(data); d.matches = d.matches.filter(m => m.groupId === '1a').map(m => ({ ...m, ...change })); return renderView(d, url('/competicoes/teste-sub11/fase-1/serie-a')); };
  const before = page({ status: 'scheduled', homeGoals: null, awayGoals: null, date: '2099-01-09' });
  assert.match(before, /Calendário<\/h2>/); assert.doesNotMatch(before, /Resultados da série|Sem jogos para mostrar/); assert.match(before, /Todos os jogos/);
  const after = page({ status: 'finished', homeGoals: 1, awayGoals: 0 });
  assert.match(after, /Resultados da série/); assert.doesNotMatch(after, /Calendário<\/h2>|Sem jogos para mostrar/); assert.match(after, /Todos os jogos/);
});

test('the live phase comes first: home, competition page and phase tabs', () => {
  assert.match(renderView(data, url('/')), /1\.ª Fase em curso/);
  const next = structuredClone(data), [one, two] = next.phases;
  one.state = 'finished'; two.state = 'running';
  next.matches = next.matches.filter(m => m.status === 'finished');
  const teamIds = next.groups.find(g => g.id === '1a').teamIds;
  Object.assign(next.groups.find(g => g.id === '2a'), { defined: true, teamIds, standings: next.groups.find(g => g.id === '1a').standings.map(s => ({ ...s, played: 0, points: 0 })) });
  next.matches.push({ ...next.matches[0], id: 'm-next', phaseId: two.id, groupId: '2a', homeId: teamIds[0], awayId: teamIds[1], status: 'scheduled', homeGoals: null, awayGoals: null, date: '2099-01-09' });
  const before = (html, a, b) => assert.ok(html.includes(a) && html.includes(b) && html.indexOf(a) < html.indexOf(b), `${a} antes de ${b}`);
  const home = renderView(next, url('/'));
  assert.match(home, /2\.ª Fase começa/); assert.doesNotMatch(home, /em curso/);
  before(home, 'Próximos jogos', 'Últimos resultados'); assert.match(home, /Séries · 2\.ª Fase/);
  const competition = renderView(next, url('/competicoes/teste-sub11'));
  before(competition, '/fase-2/serie-a', '/fase-1/serie-a'); assert.match(competition, /Primeira jornada/);
  before(renderView(next, url('/competicoes/teste-sub11/fase-1')).split('phase-tabs')[1], 'fase-2', 'fase-1');
  const list = filterMatches(next, {});
  assert.equal(list[0].id, 'm-next', 'os jogos da fase a decorrer vêm primeiro'); assert.equal(list.length, next.matches.length);
  before(renderView(next, url('/jogos')), 'value="fase-2"', 'value="fase-1"');
  // With the first result it is a phase like any other.
  Object.assign(next.matches.at(-1), { status: 'finished', homeGoals: 1, awayGoals: 0, date: '2027-01-09' });
  assert.match(renderView(next, url('/')), /2\.ª Fase em curso/);
});

test('my team: phase labels, the live phase open by default, scorers also added up', () => {
  const next = structuredClone(data), [one, two] = next.phases, first = next.groups.find(g => g.id === '1a'), [me, rival] = first.teamIds;
  one.state = 'finished'; two.state = 'running';
  next.matches = next.matches.filter(m => m.status === 'finished');
  const second = next.groups.find(g => g.id === '2a');
  Object.assign(second, { defined: true, teamIds: first.teamIds, standings: first.standings.map(s => ({ ...s, played: 0, wins: 0, draws: 0, losses: 0, goalsFor: 0, goalsAgainst: 0, goalDifference: 0, points: 0 })) });
  next.matches.push({ ...next.matches[0], id: 'm-next', phaseId: two.id, groupId: '2a', homeId: me, awayId: rival, status: 'scheduled', homeGoals: null, awayGoals: null, date: '2099-01-09' });
  const page = query => renderView(next, url(`/minha-equipa?equipa=${me}${query}`));
  const chosen = (html, label) => html.split(`aria-label="${label}"`)[1].split('</nav>')[0].match(/aria-current="true">([^<]+)</)[1];
  const labels = ['Fase da comparação', 'Fase dos marcadores', 'Fase dos números', 'Fase da classificação'];
  const open = page('');
  for (const l of labels) assert.equal(chosen(open, l), '2.ª Fase', l);
  assert.match(open, /A 2\.ª Fase começa/); assert.doesNotMatch(open, /Corrida aos pontos/);
  const old = page('&fase=fase-1');
  for (const l of labels) assert.equal(chosen(old, l), '1.ª Fase', l);
  assert.match(old, /Corrida aos pontos/); assert.doesNotMatch(old, /A 2\.ª Fase começa/);
  assert.ok(old.includes(`fase=fase-1&vs=${rival}`), 'escolher outra equipa mantém a fase');
  const all = page('&fase=fase-1&golos=total');
  assert.equal(chosen(all, 'Fase dos marcadores'), 'Acumulado'); assert.equal(chosen(all, 'Fase da comparação'), '1.ª Fase');
  assert.match(all, /Acumulado das duas fases/);
  const duel = renderView(next, url(`/comparar?a=${me}&b=${rival}`));
  assert.match(duel, /A 2\.ª Fase começa/); assert.match(duel, /Quando se encontram</); assert.doesNotMatch(duel, /—%|0 pts/);
  // One phase only: nothing to switch.
  assert.doesNotMatch(renderView(data, url(`/minha-equipa?equipa=${me}`)), /Fase da comparação/);
});
