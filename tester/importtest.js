// Tester för import och export av spår och sammanslagning. Kör: node tester/importtest.js
const fs = require('fs'), vm = require('vm'), assert = require('assert');
const html = fs.readFileSync(require('path').join(__dirname, '..', 'jobbmatchning2.html'), 'utf8');
const ctx = { URL }; ctx.globalThis = ctx; vm.createContext(ctx);
vm.runInContext(html.match(/<script id="core">([\s\S]*?)<\/script>/)[1], ctx);
const core = ctx.JobCore;
const J = (x) => JSON.stringify(x);
const S0 = () => core.loadSettings(null);
const T = (s, id) => core.trackById(s, id);

// ---------- Standardspåren har en bas ----------
const s0 = S0();
assert(s0.tracks.every((t) => t.base && !t.base.base), 'varje spår har senaste import som bas');
assert.strictEqual(core.diffTrack(T(s0, 'it').base, T(s0, 'it')).length, 0);
// en sparning från version 1 med egna ord: de egna orden räknas som dina ändringar
const v1 = core.loadSettings({ it: { positive: 'eget ord:2' } });
assert(core.diffTrack(T(v1, 'it').base, T(v1, 'it')).some((d) => d.text.includes('eget ord')));

// ---------- Export och import utan ändringar ger inga skillnader ----------
const ex = core.exportTracks(s0);
assert.strictEqual(ex.format, 'jobbmatchning-spår'); assert.strictEqual(ex.spår.length, 3);
assert.strictEqual(J(ex.spår[1].orter), J({ plus: ['Linköping'], reserv: ['Norrköping', 'Mjölby'], minus: [] }));
assert.strictEqual(ex.spår[1].plusord['systemförvaltare'], 3);
const p0 = core.parseImport(JSON.stringify(ex));
assert.strictEqual(J(p0.errors), '[]'); assert.strictEqual(J(p0.warnings), '[]');
const plan0 = core.planImport(s0, p0);
assert(plan0.every((p) => p.existing), 'alla tre känns igen');
for (const p of plan0) assert.strictEqual(J(core.diffTrack(p.existing, core.mergeTrack(p.existing, p.incoming, 'plus').track)), '[]', p.incoming.name);
const s0b = core.applyImport(s0, p0, {}, true);
assert.strictEqual(s0b.tracks.length, 3);
s0b.tracks.forEach((t, i) => assert.strictEqual(core.diffTrack(s0.tracks[i], t).length, 0));
// inklistrad text med kodblock och kringtext går också
assert.strictEqual(core.parseImport('Här är dina inställningar:\n```json\n' + JSON.stringify(ex) + '\n```\nLycka till!').errors.length, 0);

// ---------- Kontroll av texten ----------
const errs = (o) => core.parseImport(typeof o === 'string' ? o : JSON.stringify(o)).errors;
assert(errs('inte json')[0].startsWith('Texten är inte giltig JSON'));
assert(errs({ format: 'fel', spår: [{ namn: 'X' }] }).some((e) => e.includes('"format"')));
assert(errs({ format: 'jobbmatchning-spår', spår: [] }).some((e) => e.includes('minst ett spår')));
assert(errs({ format: 'jobbmatchning-spår', spår: [{ namn: 'X', plusOrd: {} }] }).some((e) => e.includes('okänt fält "plusOrd"')));
assert(errs({ format: 'jobbmatchning-spår', spår: [{}] }).some((e) => e.includes('"namn" saknas')));
assert(errs({ format: 'jobbmatchning-spår', spår: [{ namn: 'X', plusord: { a: -1 } }] }).some((e) => e.includes('vikter större än 0')));
assert(errs({ format: 'jobbmatchning-spår', spår: [{ namn: 'X', plusord: ['a'] }] }).some((e) => e.includes('"plusord"')));
assert(errs({ format: 'jobbmatchning-spår', spår: [{ namn: 'X', typ: 'konstig' }] }).some((e) => e.includes('okänd typ')));
assert(errs({ format: 'jobbmatchning-spår', spår: [{ namn: 'X', distansplus: { helt: -2 } }] }).some((e) => e.includes('aldrig minus')));
assert(errs({ format: 'jobbmatchning-spår', spår: [{ namn: 'X', minstaVaraktighet: '2 år' }] }).some((e) => e.includes('okänd varaktighet')));
assert(errs({ format: 'jobbmatchning-spår', spår: [{ namn: 'X', orter: { favorit: ['Linköping'] } }] }).some((e) => e.includes('okänd ortgrupp')));
const w = core.parseImport(JSON.stringify({ format: 'jobbmatchning-spår', spår: [{ namn: 'X', orter: { plus: ['Linkåping'] }, yrkesgrupper: ['Påhittat yrke'] }] }));
assert.strictEqual(w.errors.length, 0, 'okända orter och yrkesgrupper är varningar');
assert(w.warnings.some((x) => x.includes('okänd ort "Linkåping"')) && w.warnings.some((x) => x.includes('okänd yrkesgrupp')));
const ok = core.parseImport(JSON.stringify({ format: 'jobbmatchning-spår', version: 1, profil: { körkort: 'B', egenBil: true },
  spår: [{ id: 'butik', namn: 'Butik', typ: 'bredd', yrkesgrupper: ['Butikssäljare, dagligvaror'], orter: { plus: ['linköping'], reserv: ['Östergötland'] },
    plusord: { kassa: 1, butik: 2 }, minstaVaraktighet: '6 månader', lägstaOmfattning: 50, distansplus: { helt: 4 }, mål: 2 }] }));
assert.strictEqual(ok.errors.length, 0, J(ok.errors));
const bt = ok.tracks[0];
assert.strictEqual(bt.kind, 'bredd'); assert.strictEqual(bt.positive, 'kassa\nbutik:2'); assert.strictEqual(bt.minDuration, '6m');
assert.strictEqual(J(bt.places), J([{ name: 'Linköping', prio: 'plus' }, { name: 'Östergötlands län', prio: 'reserv' }]), 'ortnamn rättas till');
assert.strictEqual(bt.remoteBonusFull, 4); assert.strictEqual(bt.goal, 2);
assert.strictEqual(J(ok.profile), J({ license: 'B', ownCar: true }));

// ---------- Nya spår läggs till, profilen bara om den väljs ----------
const s1 = core.applyImport(s0, ok, {}, false);
assert.strictEqual(s1.tracks.length, 4); assert.strictEqual(T(s1, 'butik').name, 'Butik');
assert.strictEqual(s1.profile.license, '', 'profilen ändras inte utan val');
assert.strictEqual(core.applyImport(s0, ok, {}, true).profile.license, 'B');
assert(T(s1, 'butik').base && T(s1, 'butik').base.positive === 'kassa\nbutik:2');
// samma spår två gånger blir ett spår
const s1b = core.applyImport(s1, ok, {}, false);
assert.strictEqual(s1b.tracks.length, 4);
// igenkänning på namn när id saknas, och unikt id för nytt spår med upptaget id
const byName = core.parseImport(JSON.stringify({ format: 'jobbmatchning-spår', spår: [{ namn: 'it-jobb', plusord: { nytt: 1 } }] }));
assert.strictEqual(core.planImport(s0, byName)[0].existing.id, 'it');
const clash = core.parseImport(JSON.stringify({ format: 'jobbmatchning-spår', spår: [{ id: 'it', namn: 'Annat namn' }] }));
assert.strictEqual(core.planImport(s0, clash)[0].existing.id, 'it', 'id går före namn');

// ---------- Sammanslagning: dina ändringar vinner ----------
const base = core.newTrack({ id: 'x', name: 'X', apiTerms: 'a\nb', positive: 'gdpr\nsql:2', places: [{ name: 'Linköping', prio: 'plus' }, { name: 'Mjölby', prio: 'reserv' }], goal: 1 });
const cur = core.newTrack(Object.assign(core.clone(base), {
  apiTerms: 'a\nmin term',                      // tog bort b, lade till "min term"
  positive: 'gdpr:2\nsql:2\neget',               // ändrade vikt på gdpr, lade till eget
  places: [{ name: 'Linköping', prio: 'plus' }, { name: 'Stockholm', prio: 'reserv' }], // tog bort Mjölby, lade till Stockholm
  goal: 3 }));
cur.base = core.stripBase(base);
const inc = { name: 'X', apiTerms: 'a\nb\nc', positive: 'gdpr:3\nsql:2\nai:2', places: [{ name: 'Linköping', prio: 'plus' }, { name: 'Mjölby', prio: 'reserv' }, { name: 'Norrköping', prio: 'reserv' }], goal: 2 };
const { track: m, kept } = core.mergeTrack(cur, inc, 'plus');
assert.strictEqual(J(core.parseLines(m.apiTerms).sort()), J(['a', 'c', 'min term']), 'b förblir borttaget, c är nytt, ditt tillägg finns kvar');
const mw = Object.fromEntries(core.parseWords(m.positive).map((x) => [x.term, x.w]));
assert.strictEqual(J(mw), J({ gdpr: 2, sql: 2, ai: 2, eget: 1 }), 'din vikt 2 för gdpr vinner över importens 3');
assert.strictEqual(J(m.places.map((p) => p.name + '/' + p.prio).sort()), J(['Linköping/plus', 'Norrköping/reserv', 'Stockholm/reserv']));
assert.strictEqual(m.goal, 3, 'ditt mål behålls');
assert(kept.some((k) => k.includes('gdpr') && k.includes('importen föreslår 3')));
assert(kept.some((k) => k.includes('Mål') && k.includes('importen föreslår 2')));
assert.strictEqual(m.base.goal, 2, 'basen blir den nya importen');
assert.strictEqual(m.base.positive, 'gdpr:3\nsql:2\nai:2');
// bara de nya
const bara = core.mergeTrack(cur, inc, 'bara').track;
assert.strictEqual(bara.apiTerms, 'a\nb\nc'); assert.strictEqual(bara.goal, 2); assert.strictEqual(bara.positive, 'gdpr:3\nsql:2\nai:2');
// behåll som det är
const beh = core.mergeTrack(cur, inc, 'behall').track;
assert.strictEqual(core.diffTrack(cur, beh).length, 0);
assert.strictEqual(beh.base.goal, 1, 'basen ändras inte när du behåller');
// utelämnade fält i importen är oförändrade, inte standard
const partial = core.mergeTrack(cur, { name: 'X', positive: 'gdpr\nsql:2' }, 'plus').track;
assert.strictEqual(partial.goal, 3); assert.strictEqual(J(core.parseLines(partial.apiTerms)), J(['a', 'min term']));
// skillnader för förhandsvisningen
const diff = core.diffTrack(cur, m);
assert(diff.some((d) => d.op === '+' && d.label === 'Söktermer' && d.text === 'c'));
assert(diff.some((d) => d.op === '+' && d.label === 'Plusord' && d.text === 'ai:2'));
assert(diff.some((d) => d.op === '+' && d.label === 'Orter' && d.text.startsWith('Norrköping')));
console.log('IMPORTTESTER OK');

// ---------- Organisationsform (2.04) ----------
assert.strictEqual(core.orgForm('802000-1234'), 'ideell');
assert.strictEqual(core.orgForm('5560001234'), 'aktiebolag');
assert.strictEqual(core.orgForm('212000-0449'), 'offentlig');
assert.strictEqual(core.orgForm('769600-1234'), 'ekonomisk');
assert.strictEqual(core.orgForm('969600-1234'), 'handelsbolag');
assert.strictEqual(core.orgForm('199001011234'), 'ovrigt');
assert.strictEqual(core.orgForm(''), '');
const of = core.parseImport(JSON.stringify({ format: 'jobbmatchning-spår', spår: [{ namn: 'Ideellt', organisationsformer: ['ideell', 'Ekonomisk förening'] }] }));
assert.strictEqual(of.errors.length, 0); assert.strictEqual(of.tracks[0].orgForms, 'ideell\nekonomisk');
assert(core.parseImport(JSON.stringify({ format: 'jobbmatchning-spår', spår: [{ namn: 'X', organisationsformer: ['kyrka'] }] })).errors.some((e) => e.includes('okänd organisationsform')));
assert.strictEqual(JSON.stringify(core.trackToExport(core.newTrack({ name: 'X', orgForms: 'ideell\noffentlig' })).organisationsformer), JSON.stringify(['ideell', 'offentlig']));
// standardspåren för nya användare
assert.strictEqual(core.trackById(core.DEFAULTS, 'ideell').orgForms, 'ideell');
assert.strictEqual(core.trackById(core.DEFAULTS, 'ideell').employerMust, '');
assert(!core.parseLines(core.trackById(core.DEFAULTS, 'admin').orgForms).includes('ideell'));
assert.strictEqual(core.trackById(core.DEFAULTS, 'admin').excludeEmployersOfTrack, '');
// tom start
assert.strictEqual(core.emptySettings().tracks.length, 0);
assert.strictEqual(core.loadSettings({ v: 2, tracks: [] }).tracks.length, 0, 'alla spår kan tas bort');
console.log('ORGANISATIONSFORM OK');

// ---------- Organisationsnummer och Allabolag (2.05) ----------
assert.strictEqual(core.formatOrgNr('5560360793'), '556036-0793');
assert.strictEqual(core.formatOrgNr('802000-1234'), '802000-1234');
assert.strictEqual(core.formatOrgNr('165560360793'), '556036-0793', 'tolvsiffrigt med 16 först');
assert.strictEqual(core.formatOrgNr('8001011234'), '', 'personnummer (enskild firma) visas aldrig');
assert.strictEqual(core.formatOrgNr('197001011234'), '', 'tolvsiffrigt personnummer visas aldrig');
assert.strictEqual(core.formatOrgNr(''), '');
assert.strictEqual(core.allabolagUrl('556036-0793'), 'https://www.allabolag.se/5560360793');
const na = core.normalize({ id: 'o', headline: 'X', employer: { name: 'Y AB', organization_number: '5560360793' }, description: { text: '' } }, {});
assert.strictEqual(na.orgNr, '556036-0793'); assert.strictEqual(core.snapshot(na).orgNr, '556036-0793');
const csvO = core.appliedCsv({ a: { snap: core.snapshot(na), date: '2026-11-25', ts: 1 } }).replace('﻿', '').split('\r\n');
assert(csvO[0].startsWith('"Ansökningsdatum";"Arbetsgivare";"Organisationsnummer"') && csvO[1].includes('"Y AB";"556036-0793"'));
console.log('ORGANISATIONSNUMMER OK');

// ---------- Sortering av Intressanta (2.06) ----------
const F = [{ id: 'a', deadline: '2026-12-10', score: 5 }, { id: 'b', deadline: '2026-12-01', score: 2 }, { id: 'c', deadline: '', score: 9 },
  { id: 'd', deadline: '2026-12-01', score: 7 }, { id: 'e', deadline: '2026-12-20', score: 7 }];
assert.strictEqual(core.sortFav(F, 'deadline').map((x) => x.id).join(''), 'dbaec', 'närmast först, lika datum: högst poäng först, utan datum sist');
assert.strictEqual(core.sortFav(F, 'score').map((x) => x.id).join(''), 'cdeab', 'högst poäng först, lika poäng: närmast sista dag först');
console.log('SORTERING OK');

// ---------- Läget tillägg (2.09) ----------
{
  const s0 = core.loadSettings(null);
  const it0 = core.trackById(s0, 'it');
  const firstPos = core.parseWords(it0.positive)[0];
  const txt = JSON.stringify({ format: 'jobbmatchning-spår', version: 1, läge: 'tillägg', spår: [
    { id: 'it', namn: it0.name, plusord: { 'nytt plusord': 2, [firstPos.term]: firstPos.w + 1 }, minusord: { 'nytt minusord': 3 }, undvik: ['nattarbete förekommer', 'NATTARBETE FÖREKOMMER'], dölj: ['sommarjobb'] },
    { id: 'finns-inte', namn: 'Finns inte', plusord: { x: 1 } }] });
  const pa = core.parseImport(txt);
  assert(!pa.errors.length && pa.mode === 'tillagg', JSON.stringify(pa.errors));
  const s1 = core.applyImport(s0, pa, {}, false);
  const it1 = core.trackById(s1, 'it');
  assert.strictEqual(s1.tracks.length, s0.tracks.length, 'ett spår som inte finns ska inte skapas');
  // Inget tas bort: alla gamla ord och rader finns kvar
  core.parseWords(it0.positive).forEach((w) => assert(core.parseWords(it1.positive).some((v) => v.term === w.term), 'plusord försvann: ' + w.term));
  core.parseWords(it0.negative).forEach((w) => assert(core.parseWords(it1.negative).some((v) => v.term === w.term), 'minusord försvann: ' + w.term));
  core.parseLines(it0.hide).forEach((l) => assert(core.parseLines(it1.hide).includes(l), 'dölj försvann: ' + l));
  // Nya ord läggs till, och vikten ändras för ett befintligt ord
  assert(core.parseWords(it1.positive).some((v) => v.term === 'nytt plusord' && v.w === 2));
  assert.strictEqual(core.parseWords(it1.positive).find((v) => v.term === firstPos.term).w, firstPos.w + 1);
  assert.strictEqual(core.parseWords(it1.positive).length, core.parseWords(it0.positive).length + 1);
  assert(core.parseWords(it1.negative).some((v) => v.term === 'nytt minusord' && v.w === 3));
  assert.strictEqual(core.parseLines(it1.avoid).filter((l) => l.toLowerCase() === 'nattarbete förekommer').length, 1, 'dubbletter ska inte läggas till');
  assert(core.parseLines(it1.hide).includes('sommarjobb'));
  // Inga andra fält ändras, och base är orörd (tilläggen räknas som egna ändringar)
  ['name', 'kind', 'apiTerms', 'occupationGroups', 'places', 'minScope', 'goal', 'orgForms', 'employmentExclude'].forEach((k) => assert.strictEqual(JSON.stringify(it1[k]), JSON.stringify(it0[k]), k));
  assert.strictEqual(JSON.stringify(it1.base), JSON.stringify(it0.base));
  assert.strictEqual(JSON.stringify(s1.profile), JSON.stringify(s0.profile));
  // Tilläggen finns kvar efter en ny import av spåret
  const again = core.parseImport(JSON.stringify(core.exportTracks(s0)));
  const s2 = core.applyImport(s1, again, {}, false);
  assert(core.parseWords(core.trackById(s2, 'it').positive).some((v) => v.term === 'nytt plusord'), 'tillägget försvann vid ny import');
  // Fel: andra fält, profil och okänt läge
  assert(core.parseImport(JSON.stringify({ format: 'jobbmatchning-spår', läge: 'tillägg', spår: [{ id: 'it', namn: 'IT', söktermer: ['x'] }] })).errors.some((e) => e.includes('i läget tillägg')));
  assert(core.parseImport(JSON.stringify({ format: 'jobbmatchning-spår', läge: 'tillägg', profil: { körkort: 'B' }, spår: [{ id: 'it', namn: 'IT' }] })).errors.some((e) => e.includes('profilen')));
  assert(core.parseImport(JSON.stringify({ format: 'jobbmatchning-spår', läge: 'ersätt', spår: [{ id: 'it', namn: 'IT' }] })).errors.some((e) => e.includes('Okänt läge')));
  // Vanlig import påverkas inte
  assert.strictEqual(core.parseImport(JSON.stringify(core.exportTracks(s0))).mode, '');
  console.log('LÄGET TILLÄGG OK');
}

// ---------- Ansök via extern webbplats (2.10) ----------
{
  const hit = { id: '42', headline: 'X', employer: { name: 'Y AB' }, description: { text: 'Text' },
    application_details: { url: 'https://example.varbi.com/apply:1', email: null, via_af: false } };
  const a = core.normalize(hit, {});
  assert.strictEqual(a.applyUrl, 'https://example.varbi.com/apply:1');
  assert.strictEqual(core.snapshot(a).applyUrl, 'https://example.varbi.com/apply:1');
  assert.strictEqual(core.normalize(Object.assign({}, hit, { application_details: { url: 'javascript:alert(1)' } }), {}).applyUrl, '');
  assert.strictEqual(core.normalize(Object.assign({}, hit, { application_details: null }), {}).applyUrl, '');
  assert.strictEqual(core.normalize(Object.assign({}, hit, { application_details: { email: 'jobb@example.org' } }), {}).applyUrl, '');
  // En gammal sparad annons utan länk får den när annonsen syns igen, men en befintlig länk skrivs inte över
  const old = core.snapshot(Object.assign({}, a, { applyUrl: '' })); delete old.applyUrl;
  assert(core.fillSnap(old, a) && old.applyUrl === 'https://example.varbi.com/apply:1');
  const keep = core.snapshot(a); assert(!core.fillSnap(keep, Object.assign({}, a, { applyUrl: 'https://annan.example/' })) && keep.applyUrl === a.applyUrl);
  // Prompten tar med länken
  const p = core.buildMatchPrompt(core.matchInfo(a));
  assert(p.includes('- Ansök via extern webbplats: https://example.varbi.com/apply:1'));
  assert(!core.buildMatchPrompt(core.matchInfo(Object.assign({}, a, { applyUrl: '' }))).includes('Ansök via extern webbplats'));
  console.log('ANSÖKNINGSLÄNK OK');
}
