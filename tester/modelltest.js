// Tester för inställningsmodell version 2 (valfria spår). Kör: node tester/modelltest.js
const fs = require('fs'), vm = require('vm'), assert = require('assert');
const html = fs.readFileSync(require('path').join(__dirname, '..', 'jobbmatchning2.html'), 'utf8');
const src = html.match(/<script id="core">([\s\S]*?)<\/script>/)[1];
const ctx = { URL }; ctx.globalThis = ctx; vm.createContext(ctx); vm.runInContext(src, ctx);
const core = ctx.JobCore;
const J = (x) => JSON.stringify(x);
const mk = (id, head, emp, code, muni, text, extra = {}) => Object.assign({
  id, headline: head, employer: { name: emp }, workplace_address: { municipality: muni, municipality_code: code },
  description: { text }, publication_date: '2026-11-20T00:00:00', webpage_url: 'https://x/' + id
}, extra);
// Låtsad sökning som respekterar kommun, län och distans, som Platsbanken.
const fakeFetch = (hits, calls) => async (url) => {
  calls.push(url); const u = new URL(url);
  const mun = u.searchParams.getAll('municipality'), reg = u.searchParams.getAll('region');
  const geo = mun.length || reg.length;
  const sel = hits.filter((x) => { const c = x.workplace_address.municipality_code;
    return !geo || mun.includes(c) || reg.includes(c.slice(0, 2)); });
  const h = u.searchParams.get('offset') === '0' ? sel : [];
  return { ok: true, json: async () => ({ total: { value: h.length }, hits: h }) };
};

// ---------- Inbyggda listor ----------
assert.strictEqual(core.KOMMUNER.length, 290);
assert.strictEqual(Object.keys(core.LAN).length, 21);
assert.strictEqual(core.YRKESGRUPPER.length, 400);
assert.strictEqual(J(core.findPlace('Linköping')), J({ type: 'kommun', code: '0580', name: 'Linköping' }));
assert.strictEqual(J(core.findPlace('linköpings kommun')), J({ type: 'kommun', code: '0580', name: 'Linköping' }));
assert.strictEqual(core.findPlace('Östergötland').code, '05');
assert.strictEqual(core.findPlace('Östergötlands län').code, '05');
assert.strictEqual(core.findPlace('Stockholm').type, 'kommun', 'kommunen går före länet');
assert.strictEqual(core.findPlace('Stockholms län').type, 'lan');
assert.strictEqual(core.findPlace('Skåne').code, '12');
assert.strictEqual(core.findPlace('Atlantis'), null);
assert.strictEqual(core.findGroup('Butikssäljare, dagligvaror').ssyk, '5222');
assert.strictEqual(core.findGroup('5222').name, 'Butikssäljare, dagligvaror');
const rp = core.resolvePlaces([{ name: 'Linköping', prio: 'plus' }, { name: 'Östergötland', prio: 'reserv' }, { name: 'Stockholm', prio: 'minus' }, { name: 'Atlantis' }]);
assert.strictEqual(J(rp.plus.kommun), J(['0580'])); assert.strictEqual(J(rp.reserv.lan), J(['05']));
assert.strictEqual(J(rp.minus.kommun), J(['0180'])); assert.strictEqual(J(rp.unknown), J(['Atlantis']));

// ---------- Överföring från version 1 ----------
const v1 = { minScore: 2, maxPages: 2, ideell: { positive: 'egen:3', areas: '0580 Linköping\n0180 Stockholm', remote: false },
  it: { areas: '0580 Linköping', reserveAreas: '0581 Norrköping' }, admin: { excludeFields: 'Data/IT\nPedagogik' } };
const m = core.loadSettings(v1);
assert.strictEqual(m.v, 2); assert.strictEqual(m.minScore, 2); assert.strictEqual(m.maxPages, 2);
const mi = core.trackById(m, 'ideell'), mit = core.trackById(m, 'it'), ma = core.trackById(m, 'admin');
assert.strictEqual(mi.positive, 'egen:3', 'egna ord behålls');
assert.strictEqual(mi.remoteSearch, false);
assert.strictEqual(J(mi.places), J([{ name: 'Linköping', prio: 'plus' }, { name: 'Stockholm', prio: 'plus' }]));
assert.strictEqual(J(mit.places), J([{ name: 'Linköping', prio: 'plus' }, { name: 'Norrköping', prio: 'reserv' }]));
assert.strictEqual(ma.excludeFields, 'Data/IT\nPedagogik'); assert.strictEqual(ma.excludeEmployersOfTrack, 'ideell');
assert.strictEqual(m.profile.license, ''); assert.strictEqual(m.profile.ownCar, false);
// version 2 läses som den är och kompletteras
const v2 = core.loadSettings({ v: 2, tracks: [{ id: 'x', name: 'X', places: [{ name: 'Mjölby', prio: 'plus' }] }] });
assert.strictEqual(v2.tracks.length, 1); assert.strictEqual(v2.tracks[0].reservePenalty, 5); assert.strictEqual(v2.tracks[0].kind, 'normal');
assert.strictEqual(core.slug('IT, utanför dagpendling', ['it']), 'it-utanfor-dagpendling');
assert.strictEqual(core.slug('IT', ['it']), 'it-2');

// ---------- Körkort och bil enligt profil ----------
const lic = (hit, text, p) => core.licenseCheck(hit, text, p);
assert.strictEqual(lic({ driving_license_required: true, driving_license: [{ label: 'B' }] }, '', {}).hide, true);
assert.strictEqual(lic({ driving_license_required: true, driving_license: [{ label: 'B' }] }, '', {}).reason, 'Platsbankens fält: körkort B krävs');
assert.strictEqual(lic({ driving_license_required: true, driving_license: [{ label: 'B' }] }, '', { license: 'B' }).hide, false);
assert.strictEqual(lic({ driving_license_required: true, driving_license: [{ label: 'C' }] }, '', { license: 'B' }).hide, true);
assert.strictEqual(lic({ driving_license_required: true, driving_license: [{ label: 'B' }, { label: 'BE' }] }, '', { license: 'b, be' }).hide, false);
assert.strictEqual(lic({ access_to_own_car: true }, '', { license: 'B' }).hide, true);
assert.strictEqual(lic({ access_to_own_car: true }, '', { license: 'B', ownCar: true }).hide, false);
assert.strictEqual(lic({}, 'Körkort B krävs.', { license: 'B' }).hide, false, 'med körkort döljs inte textkravet');
assert.strictEqual(lic({}, 'Du har egen bil.', { license: 'B' }).hide, true, 'egen bil i texten döljs utan bil');
assert.strictEqual(lic({}, 'Du har egen bil.', { license: 'B', ownCar: true }).hide, false);
assert.strictEqual(lic({}, 'Körkort B krävs.', {}).hide, true, 'utan körkort som tidigare');

// ---------- Fält och texter att undvika ----------
const T = core.newTrack({ id: 't', name: 'T', employmentExclude: 'Behovsanställning', minDuration: '6m', minScope: 75, avoid: 'tunga lyft\nnattarbete' });
const ad = (extra, text) => core.normalize(mk('a', 'Butikssäljare', 'Butik AB', '0580', 'Linköping', text || 'Trevligt jobb.', extra), {});
assert(core.hideReason(ad({ employment_type: { label: 'Behovsanställning' } }), T).includes('Behovsanställning'));
assert.strictEqual(core.hideReason(ad({ employment_type: { label: 'Vanlig anställning' } }), T), '');
assert(core.hideReason(ad({ duration: { label: '3 månader – upp till 6 månader' } }), T).includes('varaktighet'));
assert.strictEqual(core.hideReason(ad({ duration: { label: '6 månader eller längre' } }), T), '');
assert.strictEqual(core.hideReason(ad({ duration: { label: 'Tills vidare' } }), T), '');
assert.strictEqual(core.hideReason(ad({}), T), '', 'utan uppgift visas annonsen');
assert(core.hideReason(ad({ scope_of_work: { min: 25, max: 50 } }), T).includes('50 %'));
assert.strictEqual(core.hideReason(ad({ scope_of_work: { min: 0, max: 100 } }), T), '');
assert(core.hideReason(ad({}, 'Arbetet innebär tunga lyft varje dag.'), T).startsWith('Texten: Arbetet innebär tunga lyft'));
assert.strictEqual(core.hideReason(ad({}, 'Arbetet sker dagtid.'), T), '');
// nekande formuleringar döljer inte
assert.strictEqual(core.hideReason(ad({}, 'Tjänsten innebär inget nattarbete.'), T), '');
assert.strictEqual(core.hideReason(ad({}, 'Du slipper tunga lyft tack vare bra hjälpmedel.'), T), '');
assert.strictEqual(core.hideReason(ad({}, 'Det är inte aktuellt med nattarbete här.'), T), '');
assert(core.hideReason(ad({}, 'Inget nattarbete på avdelning A. På avdelning B ingår nattarbete.'), T).includes('avdelning B'), 'en annan mening utan nekande döljer');
assert(core.hideReason(ad({}, 'Schemat omfattar dag, kväll och nattarbete.'), T).startsWith('Texten:'));

// ---------- Distans ger bara plus ----------
const RT = core.newTrack({ remoteBonusFull: 6, remoteBonusPartial: 3 });
const om = (wm, text) => core.officeMode(core.normalize(mk('o', 'X', 'Y', '0180', 'Stockholm', text || '', { workplace_model: { label: wm } }), {}), false);
assert.strictEqual(om('Distansarbete').mode, 'distans');
assert.strictEqual(om('Hybridarbete').mode, 'hybrid');
assert.strictEqual(om('Hybridarbete', 'Du är på kontoret tre dagar per vecka.').mode, 'kontor>1');
assert.strictEqual(om('Arbete på plats').mode, 'plats');
assert.strictEqual(core.remoteBonus('distans', RT), 6);
assert.strictEqual(core.remoteBonus('hybrid', RT), 3);
assert.strictEqual(core.remoteBonus('kontor>1', RT), 3);
assert.strictEqual(core.remoteBonus('plats', RT), 0, 'aldrig minus');
assert.strictEqual(core.remoteBonus('oklart', RT), 0);
assert.strictEqual(core.remoteBonus('', RT), 0);

(async () => {
  // ---------- Sökning: kommun, län, yrkesgrupp, reserv, minus, fält ----------
  const S = { v: 2, minScore: 1, maxPages: 1, profile: { license: '', ownCar: false }, tracks: [
    core.newTrack({ id: 'b', name: 'Butik', kind: 'bredd', apiTerms: 'butik', occupationGroups: 'Butikssäljare, dagligvaror\nFinns inte',
      places: [{ name: 'Linköping', prio: 'plus' }, { name: 'Östergötland', prio: 'reserv' }, { name: 'Stockholm', prio: 'minus' }, { name: 'Atlantis', prio: 'plus' }],
      remoteSearch: true, positive: 'butik:2\nkassa', employmentExclude: 'Behovsanställning', avoid: 'tunga lyft',
      remoteBonusFull: 4, remoteBonusPartial: 2, goal: 2 })
  ] };
  const hits = [
    mk('1', 'Butikssäljare', 'ICA', '0580', 'Linköping', 'Kassa och butik.'),
    mk('2', 'Butikssäljare', 'Coop', '0583', 'Motala', 'Kassa och butik.'),
    mk('3', 'Butikssäljare', 'Hemköp', '0180', 'Stockholm', 'Kassa och butik.'),
    mk('4', 'Butikssäljare', 'Willys', '0580', 'Linköping', 'Kassa och butik.', { employment_type: { label: 'Behovsanställning' } }),
    mk('5', 'Butikssäljare', 'Lidl', '0580', 'Linköping', 'Butik med tunga lyft.'),
    mk('6', 'Butikssäljare', 'Online AB', '0180', 'Stockholm', 'Kassa och butik.', { workplace_model: { label: 'Distansarbete' } }),
    mk('7', 'Butikssäljare', 'Bil AB', '0580', 'Linköping', 'Kassa och butik.', { driving_license_required: true, driving_license: [{ label: 'B' }] })
  ];
  const calls = []; const r = await core.runTrack('b', S, fakeFetch(hits, calls));
  const geoCalls = calls.filter((u) => !u.includes('remote=true'));
  assert(geoCalls.every((u) => u.includes('municipality=0580') && u.includes('region=05')), 'kommun och län i samma anrop');
  assert(calls.some((u) => u.includes('occupation-group=s1Qk_o98_2o1')), 'yrkesgruppen söks med id');
  assert(calls.some((u) => u.includes('remote=true')));
  assert(r.errors.some((e) => e.includes('Atlantis')) && r.errors.some((e) => e.includes('Finns inte')), 'okända orter och yrkesgrupper rapporteras');
  const by = Object.fromEntries(r.ads.map((a) => [a.id, a]));
  assert(by['1'] && !by['1'].reserve, 'Linköping är plusort');
  assert(by['2'] && by['2'].reserve, 'Motala är reserv via länet');
  assert.strictEqual(by['1'].score - by['2'].score, 5);
  const hid = Object.fromEntries(r.hidden.map((h) => [h.id, h.reason]));
  assert(hid['4'].includes('Behovsanställning'));
  assert(hid['5'].startsWith('Texten:'));
  assert(hid['7'].includes('körkort B'));
  // Stockholm kommer bara via distanssökningen i testet, och Stockholm är minusort
  assert(hid['3'] && hid['3'].startsWith('Minusort'), 'minusort döljs vid distanssökning');
  assert(hid['6'] && hid['6'].startsWith('Minusort'));
  assert.strictEqual(by['1'].kind, 'bredd'); assert.strictEqual(by['1'].track, 'b');

  // distansbonus syns i poängen
  const S2 = { v: 2, minScore: 0, maxPages: 1, profile: {}, tracks: [core.newTrack({ id: 'u', name: 'Utanför', kind: 'utanfor', apiTerms: 'x',
    places: [{ name: 'Stockholm', prio: 'plus' }], positive: 'säljare', remoteBonusFull: 6, remoteBonusPartial: 3 })] };
  const r2 = await core.runTrack('u', S2, fakeFetch([
    mk('d', 'Säljare', 'A', '0180', 'Stockholm', '', { workplace_model: { label: 'Distansarbete' } }),
    mk('p', 'Säljare', 'B', '0180', 'Stockholm', '', { workplace_model: { label: 'Arbete på plats' } })], []));
  const b2 = Object.fromEntries(r2.ads.map((a) => [a.id, a]));
  assert.strictEqual(b2.d.score, 9); assert.strictEqual(b2.d.remoteBonus, 6);
  assert.strictEqual(b2.p.score, 3, 'arbete på plats ger inget avdrag');

  // ---------- Mål och CSV ----------
  const snapU = core.snapshot(Object.assign({}, b2.d, { trackName: 'Utanför' }));
  assert.strictEqual(snapU.kind, 'utanfor'); assert.strictEqual(snapU.trackName, 'Utanför');
  const applied = {
    a: { snap: snapU, date: '2026-11-03', ts: 1 },
    b: { snap: Object.assign({}, snapU, { id: 'b' }), date: '2026-10-30', ts: 2 },
    c: { snap: core.snapshot(Object.assign({}, by['1'], { trackName: 'Butik' })), date: '2026-11-05', ts: 3 }
  };
  const goals = core.goalStats(applied, { tracks: [core.newTrack({ id: 'u', name: 'Utanför', kind: 'utanfor', goal: 2 }), core.newTrack({ id: 'b', name: 'Butik', goal: 0 })] }, '2026-11');
  assert.strictEqual(J(goals.map((g) => [g.id, g.count, g.goal])), J([['u', 1, 2]]));
  const csv = core.appliedCsv(applied).replace('﻿', '').trim().split('\r\n');
  assert(csv[0].endsWith('"Spår";"Utanför dagpendlingsavstånd";"Breddspår"'));
  assert(csv.some((l) => l.includes('"Utanför";"Ja";"Nej"')));
  assert(csv.some((l) => l.includes('"Butik";"Nej";"Ja"')));
  console.log('MODELLTESTER OK');
})().catch((e) => { console.error('FEL', e.message); process.exit(1); });

// Versionen är densamma i kärnan, fliken och rubriken
const ver = core.VERSION;
assert(/^2\.\d\d$/.test(ver), 'versionen ska se ut som 2.01: ' + ver);
assert(html.includes('<title>Jobbmatchning ' + ver + '</title>'), 'fliken visar versionen');
assert(html.includes('<span id="app-version">' + ver + '</span>'), 'rubriken visar versionen');

// Organisationsform i sökningen (2.04)
(async () => {
  const E = (id, emp, orgnr) => mk(id, 'Kanslichef', emp, '0580', 'Linköping', 'Kansli.', orgnr ? { employer: { name: emp, organization_number: orgnr } } : {});
  const hits = [E('a', 'Röda Korset', '802000-1111'), E('b', 'Föreningskonsult AB', '556000-1111'), E('c', 'Linköpings kommun', '212000-0449'),
    E('d', 'Svenska kyrkan Linköpings pastorat', '252004-1111'), E('e', 'Okänd förening', ''), E('f', 'Okänt AB', ''), E('g', 'Fackförbundet X', '802000-2222')];
  const run = async (o) => (await core.runTrack('t', { v: 2, minScore: 0, maxPages: 1, profile: {}, tracks: [core.newTrack(Object.assign({ id: 't', name: 'T', apiTerms: 'x', places: [{ name: 'Linköping', prio: 'plus' }], positive: 'kanslichef' }, o))] }, fakeFetch(hits, []))).ads.map((a) => a.id).sort().join('');
  assert.strictEqual(await run({ orgForms: 'ideell', employerExclude: 'fack' }), 'aef', 'ideella via orgnr, utan orgnr visas annonsen');
  // namnet är ett komplement (eller): ett aktiebolag med förening i namnet visas, ett utan orgnr avgörs av namnet
  assert.strictEqual(await run({ orgForms: 'ideell', employerMust: 'förening', employerExclude: 'fack' }), 'abe', 'namn som komplement');
  assert.strictEqual(await run({ orgForms: 'offentlig' }), 'cdef', 'församlingar räknas som offentliga, utan orgnr och namnfilter visas annonsen');
  assert.strictEqual(await run({ orgForms: 'ekonomisk\naktiebolag\nhandelsbolag\noffentlig\novrigt' }), 'bcdef', 'allt utom ideella');
  assert.strictEqual(await run({}), 'abcdefg', 'inget valt = alla');
  console.log('ORGANISATIONSFORM I SÖKNINGEN OK');
})().catch((e) => { console.error('FEL', e.message); process.exit(1); });
