/**
 * Puts the official 2.ª fase programme in the workbook.
 *
 * The workbook came prepared for six series of six teams; the AF Viana programme
 * has four series of eight (14 matchdays). This rebuilds ONLY the 2.ª fase sheets
 * and the two scorer tables that read them, with the same formulas, styles and
 * columns; the 1.ª fase sheets are kept byte for byte. The writer then fills the
 * cached values and reads everything back before the file is uploaded.
 */
import { readSheet, encodeXml, strFromU8, strToU8, WorkbookError } from './xlsx.js';

const fail = (message, status = 422) => { throw new WorkbookError(message, status); };
const FIRST_TEAM = 6;

/** Every game of the programme: [{ letter, round, date, homeId, awayId }]. */
export function programGames(program) {
  return Object.entries(program.groups).flatMap(([letter, teams]) => program.rounds.flatMap((r, i) => r.games.map(([home, away]) => ({ letter, round: i + 1, date: r.date, homeId: teams[home - 1], awayId: teams[away - 1] }))));
}

/** What the desk shows before loading; null when there is no programme or its layout is already in the workbook. */
export function programSummary(data, context, program) {
  if (!program) return null;
  const letters = Object.keys(program.groups), size = program.groups[letters[0]].length;
  const phase2 = data.groups.filter(g => g.phaseId === 'fase-2');
  if (phase2.length === letters.length && phase2.every(g => context.series[g.id].slotIds.length === size && context.series[g.id].fixtures.length === program.rounds.flatMap(r => r.games).length)) return null;
  return { groups: letters.length, teams: size, rounds: program.rounds.length, games: programGames(program).length, first: program.rounds[0].date, last: program.rounds.at(-1).date };
}

const ddmmyyyy = iso => iso.split('-').reverse().join('/');
const quoted = name => `'${name.replaceAll("'", "''")}'`;

/** Cells and rows that keep the look of the sheet they replace. */
function painter(sheet) {
  const prefix = /<([\w.-]+:)?worksheet\b/.exec(sheet.xml)?.[1] ?? '';
  if (prefix) fail('O Excel usa um formato interno que esta operação não conhece. Nada foi gravado.', 409);
  const rowAttrs = new Map([...sheet.xml.matchAll(/<row\b([^>]*?)\/?>/g)].map(m => [Number(/\br="(\d+)"/.exec(m[1])?.[1]), m[1].replace(/\s(?:r|spans)="[^"]*"/g, '')]));
  const cell = (address, like, content) => {
    const style = sheet.cells.get(like)?.style, s = style ? ` s="${style}"` : '';
    if (content?.formula) return `<c r="${address}"${s}><f>${encodeXml(content.formula)}</f></c>`;
    if (content === null || content === undefined || content === '') return style ? `<c r="${address}"${s}/>` : '';
    return `<c r="${address}"${s} t="inlineStr"><is><t xml:space="preserve">${encodeXml(content)}</t></is></c>`;
  };
  const row = (number, like, cells) => `<row r="${number}"${rowAttrs.get(like) ?? ''}>${cells.join('')}</row>`;
  const original = number => new RegExp(`<row\\b[^>]*\\br="${number}"[^>]*?(?:/>|>[\\s\\S]*?</row>)`).exec(sheet.xml)?.[0] ?? '';
  const finish = (rows, edits) => {
    const start = sheet.xml.indexOf('<sheetData>'), end = sheet.xml.indexOf('</sheetData>');
    if (start < 0 || end < 0) fail(`${sheet.name}: folha sem dados.`, 409);
    let tail = sheet.xml.slice(end);
    for (const [from, to] of edits.tail ?? []) tail = tail.replaceAll(`"${from}"`, `"${to}"`);
    return strToU8(sheet.xml.slice(0, start).replace(/(<dimension ref=")[^"]*/, `$1${edits.dimension}`) + '<sheetData>' + rows.join('') + tail);
  };
  return { cell, row, original, finish };
}

function seriesXml(sheet, letter, teams, rounds) {
  const { cell, row, original, finish } = painter(sheet);
  const lastTeam = FIRST_TEAM + teams.length - 1, title = lastTeam + 1, header = title + 1, first = header + 1;
  const games = rounds.flatMap((r, i) => r.games.map(([home, away]) => ({ round: i + 1, date: r.date, home, away })));
  const end = first + (games.length - 1) * 2;
  const range = col => `$${col}$${first}:$${col}$${end}`, [C, D, F, G] = [...'CDFG'].map(range), both = `ISNUMBER(${D})*ISNUMBER(${F})`;
  const rows = [original(1),
    row(2, 2, [...'ABCDEFGHIJ'].map(c => cell(c + 2, c + 2, c === 'A' ? `2.ª FASE - SÉRIE ${letter} - ${teams.length} EQUIPAS` : ''))),
    row(3, 3, [...'ABCDEFGHIJ'].map(c => cell(c + 3, c + 3, c === 'A' ? 'Equipas, jogos e datas do programa oficial da AF Viana do Castelo.' : ''))),
    original(4), original(5)];
  teams.forEach((team, i) => {
    const k = FIRST_TEAM + i, like = 7; // row 7: an ordinary line of the table
    const result = (op, x, y) => `SUMPRODUCT((${x}=M${k})*${both}*(${y[0]}${op}${y[1]}))`;
    const count = op => `IF(M${k}="",0,${result(op, C, [D, F])}+${result(op, G, [F, D])})`;
    const formulas = {
      ...Object.fromEntries([...'BCDEFGHIJ'].map((col, n) => [col, `IFERROR(INDEX($${'MNOPQRSTU'[n]}$6:$${'MNOPQRSTU'[n]}$${lastTeam}, MATCH(${i + 1}, $W$6:$W$${lastTeam}, 0)), "")`])),
      N: `IF(M${k}="",0,COUNTIFS(${C},M${k},${D},"<>")+COUNTIFS(${G},M${k},${F},"<>"))`,
      O: count('>'), P: count('='), Q: count('<'),
      R: `IF(M${k}="",0,SUMIFS(${D},${C},M${k})+SUMIFS(${F},${G},M${k}))`,
      S: `IF(M${k}="",0,SUMIFS(${F},${C},M${k})+SUMIFS(${D},${G},M${k}))`,
      T: `R${k}-S${k}`, U: `O${k}*3+P${k}`,
      V: `IF(M${k}="",-1000000000-${i},IF(ISNUMBER(SEARCH("Desistiu",M${k})),-999999999-${i}*0.01,U${k}*1000000+T${k}*1000+R${k}-${i}*0.01))`,
      W: `RANK(V${k},$V$6:$V$${lastTeam})`,
    };
    rows.push(row(k, like, [cell('A' + k, 'A' + like, `${i + 1}.º`), ...[...'BCDEFGHIJ'].map(c => cell(c + k, c + like, { formula: formulas[c] })), cell('M' + k, 'M' + like, team), ...[...'NOPQRSTUVW'].map(c => cell(c + k, c + like, { formula: formulas[c] }))]));
  });
  rows.push(row(title, 12, [...'ABCDEFG'].map(c => cell(c + title, c + 12, sheet.get(c + 12)))), row(header, 13, [...'ABCDEFG'].map(c => cell(c + header, c + 13, sheet.get(c + 13)))));
  games.forEach((g, i) => {
    const r = first + i * 2, team = n => ({ formula: `IF(M${FIRST_TEAM + n - 1}="","",M${FIRST_TEAM + n - 1})` });
    const values = { A: `J${g.round}`, B: ddmmyyyy(g.date), C: team(g.home), E: sheet.get('E14'), G: team(g.away) };
    rows.push(row(r, 14, [...'ABCDEFG'].map(c => cell(c + r, c + 14, values[c]))), row(r + 1, 15, [...'ABCDEFG'].map(c => cell(c + (r + 1), c + 15, c === 'E' ? sheet.get('E15') : ''))));
  });
  return { xml: finish(rows, { dimension: `A1:W${end + 1}`, tail: [['A12:G12', `A${title}:G${title}`], ['A6:J11', `A6:J${lastTeam}`]] }), rows: games.map((_, i) => first + i * 2) };
}

/** sources: [{ sheet, rows }] in reading order; each game has a home (C) and an away (G) list of up to 10 names. */
function scorersXml(sheet, sources) {
  const { cell, row, original, finish } = painter(sheet);
  let rankingRows = 0; while (sheet.cells.get('B' + (5 + rankingRows))?.hasFormula) rankingRows++;
  const slots = sources.flatMap(s => s.rows.flatMap(r => ['C', 'G'].flatMap(col => Array.from({ length: 10 }, (_, i) => ({ sheet: quoted(s.sheet), text: col + (r + 1), team: col + r, slot: i + 1 })))));
  const last = 4 + slots.length, col = c => `$${c}$5:$${c}$${last}`;
  const rows = [1, 2, 3, 4].map(original);
  for (let i = 0; i < Math.max(slots.length, rankingRows); i++) {
    const r = 5 + i, s = slots[i], cells = [];
    if (i < rankingRows) cells.push(cell('A' + r, 'A' + r, sheet.get('A' + r)),
      cell('B' + r, 'B' + r, { formula: `IFERROR(INDEX(${col('N')},MATCH(${i + 1},${col('R')},0)),"")` }),
      cell('C' + r, 'C' + r, { formula: `IFERROR(INDEX(${col('O')},MATCH(${i + 1},${col('R')},0)),"")` }),
      cell('D' + r, 'D' + r, { formula: `IF(B${r}="","",INDEX(${col('P')},MATCH(${i + 1},${col('R')},0)))` }));
    if (s) for (const [c, formula] of Object.entries({
      G: `TRIM(MID(SUBSTITUTE(${s.sheet}!${s.text},",",REPT(" ",200)),(${s.slot}-1)*200+1,200))`,
      H: `IF(G${r}="","",TRIM(IF(ISNUMBER(FIND("(",G${r})),LEFT(G${r},FIND("(",G${r})-1),G${r})))`,
      I: `IF(H${r}="","",${s.sheet}!${s.team})`,
      J: `IF(H${r}="",0,IF(ISNUMBER(SEARCH("(PB)",G${r})),0,IF(ISNUMBER(FIND("(",G${r})),IFERROR(VALUE(MID(G${r},FIND("(",G${r})+1,FIND(")",G${r})-FIND("(",G${r})-1)),1),1)))`,
      L: `IF(AND(H${r}<>"",I${r}<>""),H${r}&"|"&I${r},"")`,
      M: `IF(L${r}="",0,IF(COUNTIF($L$5:L${r},L${r})=1,MAX($M$4:M${r - 1})+1,0))`,
      N: `IFERROR(INDEX(${col('H')},MATCH(${i + 1},${col('M')},0)),"")`,
      O: `IFERROR(INDEX(${col('I')},MATCH(${i + 1},${col('M')},0)),"")`,
      P: `IF(N${r}="",0,SUMIFS(${col('J')},${col('H')},N${r},${col('I')},O${r}))`,
      Q: `IF(N${r}="",-1,P${r}*100000-${i}*0.01)`,
      R: `IF(N${r}="","",RANK(Q${r},${col('Q')}))`,
    })) cells.push(cell(c + r, c + 5, { formula }));
    rows.push(row(r, i < rankingRows ? r : 5 + rankingRows, cells));
  }
  return finish(rows, { dimension: `A1:R${last}` });
}

/** Removes sheets that no longer exist from every index of the package. */
function dropSheets(files, sheets) {
  const edit = (path, change) => { if (files[path]) files[path] = strToU8(change(strFromU8(files[path]))); };
  const drop = path => { delete files[path]; edit('[Content_Types].xml', x => x.replace(new RegExp(`<Override\\b[^>]*PartName="/${path.replaceAll('.', '\\.')}"[^>]*/>`), '')); };
  for (const { name, path } of sheets) {
    let id;
    edit('xl/workbook.xml', x => x.replace(/<sheet\b[^>]*\/>/g, tag => tag.includes(`name="${encodeXml(name)}"`) ? (id = /\br:id="([^"]+)"/.exec(tag)?.[1], '') : tag));
    if (!id) fail(`Não consegui retirar a folha ${name}. Nada foi gravado.`, 409);
    edit('xl/_rels/workbook.xml.rels', x => x.replace(new RegExp(`<Relationship\\b[^>]*\\bId="${id}"[^>]*/>`), ''));
    edit('docProps/app.xml', x => x.replace(`<vt:lpstr>${encodeXml(name)}</vt:lpstr>`, ''));
    drop(path);
  }
  edit('docProps/app.xml', x => x.replace(/(<TitlesOfParts><vt:vector size=")(\d+)/, (_, a, n) => a + (n - sheets.length)).replace(/(<vt:i4>)(\d+)(<\/vt:i4>)/, (_, a, n, b) => a + (n - sheets.length) + b));
  edit('xl/workbook.xml', x => x.replace(/(<workbookView\b[^>]*?)\s(?:activeTab|firstSheet)="\d+"/g, '$1').replace(/(<workbookView\b[^>]*?)\s(?:activeTab|firstSheet)="\d+"/g, '$1'));
  // The calculation order is rebuilt by Excel when the file opens.
  if (files['xl/calcChain.xml']) { drop('xl/calcChain.xml'); edit('xl/_rels/workbook.xml.rels', x => x.replace(/<Relationship\b[^>]*Target="calcChain\.xml"[^>]*\/>/, '')); }
}

/** @returns {{ files, check, skipGenericCheck, summary }} the same contract as the writer's other operations. */
export function buildPhase2Files(base, program) {
  const { data, context } = base, pkg = context.pkg;
  if (!program) fail('Ainda não há programa oficial para carregar.', 409);
  if (!programSummary(data, context, program)) fail('O programa da 2.ª fase já está carregado.', 409);
  if (Object.entries(context.series).some(([id, s]) => id.startsWith('2') && s.fixtures.some(f => f.played))) fail('A 2.ª fase já tem resultados. Carregar o programa apagava-os, por isso nada foi gravado.', 409);
  if (/<(?:[\w.-]+:)?definedName\b/.test(pkg.workbookXml)) fail('O Excel tem nomes definidos que esta operação não conhece. Nada foi gravado.', 409);
  const names = new Map(data.teams.filter(t => !t.withdrawn).map(t => [t.id, t.name]));
  const listed = Object.values(program.groups).flat(), unknown = listed.find(id => !names.has(id));
  if (unknown) fail(`Equipa do programa não encontrada no Excel: ${unknown}.`, 409);
  if (new Set(listed).size !== listed.length) fail('O programa tem uma equipa repetida.', 409);

  const files = { ...pkg.files }, letters = Object.keys(program.groups), built = [], removed = [];
  const template = readSheet(pkg, context.series['2a'].sheetName);
  for (const [groupId, series] of Object.entries(context.series)) if (groupId.startsWith('2')) {
    const letter = groupId[1].toUpperCase(), sheet = pkg.sheets.find(s => s.name === series.sheetName);
    if (!letters.includes(letter)) { removed.push(sheet); continue; }
    const { xml, rows } = seriesXml(letter === 'A' ? template : readSheet(pkg, series.sheetName), letter, program.groups[letter].map(id => names.get(id)), program.rounds);
    files[sheet.path] = xml; built.push({ sheet: sheet.name, rows });
  }
  if (built.length !== letters.length) fail('Faltam folhas da 2.ª fase no Excel. Nada foi gravado.', 409);
  const phase1 = Object.entries(context.series).filter(([id]) => id.startsWith('1')).map(([, s]) => ({ sheet: s.sheetName, rows: s.rows }));
  for (const [key, sources] of [['fase-2', built], ['total', [...phase1, ...built]]]) {
    const sheet = readSheet(pkg, context.scorerSheets[key]);
    files[sheet.path] = scorersXml(sheet, sources);
  }
  dropSheets(files, removed);

  const games = programGames(program), key = g => [g.letter, g.round, g.date, g.homeId, g.awayId].join('|');
  return {
    files,
    skipGenericCheck: true,
    check: verified => {
      const v = verified.data, broken = text => fail(`Verificação interna falhou: ${text}. Nada foi gravado.`, 500);
      const first = d => JSON.stringify([d.matches.filter(m => m.phaseId === 'fase-1'), d.groups.filter(g => g.phaseId === 'fase-1'), d.scorers['fase-1'], d.scorers.total, d.teams]);
      if (first(v) !== first(data)) broken('a 1.ª fase mudaria');
      const read = v.matches.filter(m => m.phaseId === 'fase-2').map(m => key({ ...m, letter: m.groupId[1].toUpperCase() })).sort();
      if (JSON.stringify(read) !== JSON.stringify(games.map(key).sort())) broken('os jogos relidos não são os do programa');
    },
    summary: { phaseId: 'fase-2', before: null, after: { groups: letters.length, games: games.length } },
  };
}
