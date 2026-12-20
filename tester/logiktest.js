const fs = require('fs'), vm = require('vm'), assert = require('assert');
const html = fs.readFileSync(require('path').join(__dirname, '..', 'jobbmatchning2.html'), 'utf8');
const src = html.match(/<script id="core">([\s\S]*?)<\/script>/)[1];
const ctx = { module: { exports: {} } }; ctx.globalThis = ctx; vm.createContext(ctx); vm.runInContext(src, ctx);
const core = ctx.JobCore;
const ui = html.match(/<script>\n\(function \(\) \{[\s\S]*?<\/script>/)[0].replace(/<\/?script>/g, ''); new vm.Script(ui);
const J = (x) => JSON.stringify(x);
// Spåren som objekt efter id, för korta uppslag i testerna.
const V = (s) => Object.fromEntries(s.tracks.map((t) => [t.id, t]));

const mk = (id, head, emp, code, muni, text, extra = {}) => Object.assign({
  id, headline: head, employer: { name: emp }, workplace_address: { municipality: muni, municipality_code: code },
  description: { text }, publication_date: '2026-10-20T00:00:00', webpage_url: 'https://x/' + id
}, extra);

// ---------- Körkort ----------
const L = (text, hit = {}) => core.licenseInfo(hit, text);
assert.strictEqual(L('Körkort B krävs för tjänsten.'), 'krävs');
assert.strictEqual(L('Körkort är ett krav.'), 'krävs');
assert.strictEqual(L('Krav:\nKörkort B\nErfarenhet av ekonomi'), 'krävs');
assert.strictEqual(L('Körkort B är meriterande.'), 'meriterande');
assert.strictEqual(L('Meriterande:\nKörkort B'), 'meriterande');
assert.strictEqual(L('Du har körkort och egen bil.'), 'krävs');
assert.strictEqual(L('Du har körkort.'), 'nämns');
// egen bil och andra tydliga formuleringar
assert.strictEqual(L('Egen bil är ett krav.'), 'krävs');
assert.strictEqual(L('Tillgång till egen bil krävs.'), 'krävs');
assert.strictEqual(L('Du disponerar egen bil.'), 'krävs');
assert.strictEqual(L('Innehav av BE-körkort och YKB krävs.'), 'krävs');
assert.strictEqual(L('Vi söker dig med taxiförarlegitimation.'), 'krävs');
assert.strictEqual(L('Du ska köra bil i tjänsten.'), 'krävs');
assert.strictEqual(L('Krav:\n- Körkort B\n- Svenska'), 'krävs');
// ska inte döljas
assert.strictEqual(L('Egen bil är meriterande.'), 'meriterande');
assert.strictEqual(L('Vi erbjuder tillgång till bil.'), 'nämns');
assert.strictEqual(L('Körkort krävs inte.'), 'nämns');
assert.strictEqual(L('Inget krav på körkort.'), 'nämns');
assert.strictEqual(L('Körkort är ej ett krav.'), 'nämns');
assert.strictEqual(L('Du behöver inte ha körkort.'), 'nämns');
assert.strictEqual(L('Egen bil krävs ej.'), 'nämns');
assert.strictEqual(L('Resor ingår i tjänsten.'), '');
assert.strictEqual(L('Hembesök och tjänstebil förekommer.'), '');
assert.strictEqual(L('Kontor i Linköping. Det är ett krav att du kan Excel. Körkort är meriterande.'), 'meriterande');
assert.strictEqual(core.licenseCheck({}, 'Körkort B krävs för tjänsten.').hide, true);
assert.strictEqual(core.licenseCheck({}, 'Körkort B är meriterande.').hide, false);
assert(core.licenseCheck({}, 'Körkort B krävs för tjänsten.').reason.includes('Körkort B krävs'));
assert.strictEqual(core.licenseCheck({ driving_license_required: true }, '').reason, 'Platsbankens fält: körkort krävs');
assert.strictEqual(L('Inget om det här.'), '');
assert.strictEqual(L('Inget', { driving_license_required: true }), 'krävs');
assert.strictEqual(L('Inget', { driving_license: [{ label: 'B' }], driving_license_required: false }), 'meriterande');
assert.strictEqual(L('Körkort B är ett krav, svenska är meriterande.'), 'krävs');

// ---------- Heltid/deltid ----------
assert.strictEqual(core.hoursLabel({ working_hours_type: { label: 'Heltid' } }, ''), 'Heltid');
assert.strictEqual(core.hoursLabel({ working_hours_type: { label: 'Deltid' }, scope_of_work: { min: 50, max: 75 } }, ''), 'Deltid 50–75 %');
assert.strictEqual(core.hoursLabel({ working_hours_type: { label: 'Heltid' }, scope_of_work: { min: 100, max: 100 } }, ''), 'Heltid');
assert.strictEqual(core.hoursLabel({}, 'Tjänsten är på heltid'), 'Heltid');
assert.strictEqual(core.hoursLabel({}, 'Inget'), '');

// ---------- Distans och kontor ----------
const O = (text, remote = true) => core.officeMode({ headline: '', text }, remote);
assert.strictEqual(O('Du arbetar helt på distans.').mode, 'distans');
assert.strictEqual(O('Vi arbetar hybrid, 2-3 dagar i veckan på kontoret i Stockholm.').mode, 'kontor>1');
assert.strictEqual(O('Vi arbetar hybrid, 2-3 dagar i veckan på kontoret i Stockholm.').days, 3);
assert.strictEqual(O('Du är på plats på kontoret tre dagar per vecka.').mode, 'kontor>1');
assert.strictEqual(O('Du förväntas vara på kontoret en dag i veckan.').mode, 'kontor≤1');
assert.strictEqual(O('Distansarbete möjligt. Kontor i Göteborg.').mode, 'oklart');
assert.strictEqual(O('Du arbetar hemma 3 dagar i veckan och på kontoret övriga dagar.').mode, 'oklart');
assert.strictEqual(O('Vanlig annons på plats i Linköping.', false), null);
assert.strictEqual(O('Hybridarbete.', false).mode, 'oklart');

// ---------- Datum ----------
assert.strictEqual(core.isExpired('2026-10-27T00:00:00', '2026-10-28'), true);
assert.strictEqual(core.isExpired('2026-10-28T00:00:00', '2026-10-28'), false);
assert.strictEqual(core.isExpired('', '2026-10-28'), false);
assert.strictEqual(core.daysLeft('2026-11-02', '2026-10-28'), 5);

// ---------- Ranking med poäng per ord ----------
const ad = { headline: 'Verksamhetsutvecklare', text: 'Statsbidrag och GDPR. Säljare.' };
const sc = core.scoreAd(ad, core.parseWords('verksamhetsutvecklare:2\nstatsbidrag:2\nGDPR\nfinns inte'), core.parseWords('säljare'));
assert.strictEqual(sc.score, 6 + 2 + 1 - 1);
assert.strictEqual(J(sc.hits), J([{ term: 'verksamhetsutvecklare', pts: 6 }, { term: 'statsbidrag', pts: 2 }, { term: 'GDPR', pts: 1 }]));
assert.strictEqual(J(sc.negHits), J([{ term: 'säljare', pts: -1 }]));

// ---------- Kompetenskrav ----------
const R = (text, hit = {}) => core.requirements(hit, text);
let rq = R('Om tjänsten\nDu leder kansliet.\n\nKrav:\n- Akademisk examen\n- Erfarenhet av statsbidrag\n• God svenska i tal och skrift\n\nMeriterande:\n- Erfarenhet av GDPR\n- Körkort B\n\nVi erbjuder\n- Friskvård');
assert.strictEqual(J(rq.req), J(['Akademisk examen', 'Erfarenhet av statsbidrag', 'God svenska i tal och skrift']));
assert.strictEqual(J(rq.mer), J(['Erfarenhet av GDPR', 'Körkort B']));
// rubrik utan kolon, löptext delas i meningar, meriterande mening flyttas
rq = R('Vi söker dig som\nhar arbetat med föreningar i minst tre år. Du har god datavana och har arbetat i Google Sheets. Det är meriterande om du har arbetat med MUCF. Du är strukturerad och tar ansvar för helheten i arbetet varje dag.\n\nOm oss\nVi är ett förbund.');
assert.strictEqual(rq.req.length, 3, J(rq.req));
assert(rq.req[0].startsWith('Har arbetat med föreningar'));
assert.strictEqual(J(rq.mer), J(['Det är meriterande om du har arbetat med MUCF']));
// tom rad avslutar avsnittet om nästa rad inte är en punkt
rq = R('Kvalifikationer\n- Högskoleexamen\n\nArbetet sker i team och du rapporterar till kanslichefen.');
assert.strictEqual(J(rq.req), J(['Högskoleexamen']));
// tom rad följd av punkt fortsätter avsnittet
rq = R('Krav\n- Examen\n\n- Erfarenhet av ekonomi');
assert.strictEqual(J(rq.req), J(['Examen', 'Erfarenhet av ekonomi']));
// "Krav: X" på samma rad
rq = R('Krav: Erfarenhet av ekonomiadministration\nMeriterande: Kunskap i Visma');
assert.strictEqual(J(rq.req), J(['Erfarenhet av ekonomiadministration']));
assert.strictEqual(J(rq.mer), J(['Kunskap i Visma']));
// inga rubriker ger inga krav
assert.strictEqual(J(R('Du har körkort. Vi erbjuder bra villkor.')), J({ req: [], mer: [] }));
// Platsbankens fält först, dubbletter tas bort
rq = R('Krav:\n- Svenska\n- Projektledning', { must_have: { skills: [{ label: 'Projektledning' }], languages: [{ label: 'Svenska' }] }, nice_to_have: { skills: [{ label: 'Excel' }] } });
assert.strictEqual(J(rq.req), J(['Projektledning', 'Svenska']));
assert.strictEqual(J(rq.mer), J(['Excel']));
// högst 10 per lista
rq = R('Krav:\n' + Array.from({ length: 15 }, (_, i) => '- Krav nummer ' + i).join('\n'));
assert.strictEqual(rq.req.length, 10);
// markering mot plusord
assert.strictEqual(J(core.markReqs(['Erfarenhet av GDPR', 'Akademisk examen'], core.parseWords('GDPR'))),
  J([{ text: 'Erfarenhet av GDPR', ok: true }, { text: 'Akademisk examen', ok: false }]));

// ---------- Sökord utifrån CV och brev (2026-11-11) ----------
const D = V(core.mergeSettings(null));
const itPos = core.parseWords(D.it.positive); const itNeg = core.parseWords(D.it.negative);
const idPos = core.parseWords(D.ideell.positive); const idNeg = core.parseWords(D.ideell.negative);
const W = (list, term) => (list.find((x) => x.term === term) || {}).w;
// utvecklarord: rubriken ger −9, verksamhetsutvecklare i alla former ger inget avdrag
const devNeg = (headline) => core.scoreAd(core.normalize(mk('x', headline, 'A', '0580', 'Linköping', '')), [], itNeg).negHits;
assert.strictEqual(J(devNeg('Verksamhetsutvecklare')), '[]');
assert.strictEqual(J(devNeg('verksamhetsutvecklare IT')), '[]');
assert.strictEqual(J(devNeg('Verksamhetsutvecklare med IT-fokus')), '[]');
assert.strictEqual(J(devNeg('Verksamhets-utvecklare')), '[]');
assert.strictEqual(J(devNeg('Verksamhets­utvecklare')), '[]');
assert.strictEqual(J(devNeg('Verksamhets- utvecklare')), '[]');
assert.strictEqual(J(devNeg('Utvecklare till vårt team')), J([{ term: 'utvecklare', pts: -9 }]));
assert.strictEqual(J(devNeg('IT-utvecklare')), J([{ term: 'utvecklare', pts: -9 }]));
assert.strictEqual(J(devNeg('Programmerare')), J([{ term: 'programmerare', pts: -9 }]));
assert.strictEqual(J(devNeg('Systemutvecklare')), J([{ term: 'systemutvecklare', pts: -9 }]));
assert.strictEqual(J(devNeg('HR-utvecklare')), J([{ term: 'utvecklare', pts: -9 }, { term: 'HR-utvecklare', pts: -9 }]));
assert.strictEqual(J(devNeg('Organisationsutvecklare')), '[]');
assert.strictEqual(J(devNeg('Föreningsutvecklare')), '[]');
assert.strictEqual(J(devNeg('Nätverkstekniker')), J([{ term: 'nätverkstekniker', pts: -9 }]));
assert.strictEqual(J(devNeg('Drifttekniker')), J([{ term: 'drifttekniker', pts: -9 }]));
// i texten blir avdraget −3, så en systemförvaltare som samarbetar med utvecklare hamnar ändå högt
const sf = core.scoreAd(core.normalize(mk('y', 'Systemförvaltare', 'A', '0580', 'Linköping', 'Du samarbetar med utvecklare.')), itPos, itNeg);
assert.strictEqual(J(sf.negHits), J([{ term: 'utvecklare', pts: -3 }]));
assert(sf.score >= 6, 'systemförvaltare med utvecklare i texten: ' + sf.score);
// verksamhetsutvecklare med bindestreck får pluspoäng i båda spåren
assert.strictEqual(core.scoreAd(core.normalize(mk('z', 'Verksamhets-utvecklare', 'A', '0', 'x', '')), itPos, []).score, 6);
assert.strictEqual(core.scoreAd(core.normalize(mk('z', 'Verksamhets-utvecklare', 'A', '0', 'x', '')), idPos, []).score, 6);
// vikter
assert.strictEqual(W(itPos, 'systemförvaltare'), 3); assert.strictEqual(W(itPos, 'produktägare'), 3);
assert.strictEqual(W(itPos, 'verksamhetsutvecklare'), 2);
assert.strictEqual(W(idPos, 'administrativ chef'), 3); assert.strictEqual(W(idPos, 'kanslichef'), 3);
assert.strictEqual(W(idPos, 'organisationsutvecklare'), 2); assert.strictEqual(W(itPos, 'organisationsutvecklare'), 1);
assert.strictEqual(W(itNeg, 'servicedesk'), 1);
// projektledare och AI i IT-spåret (2026-11-25)
assert.strictEqual(W(itPos, 'projektledare'), 2); assert.strictEqual(W(itPos, 'project manager'), 2);
assert.strictEqual(W(itPos, 'AI'), 2); assert.strictEqual(W(itPos, 'affärssystem'), 1);
assert(core.parseLines(D.it.apiTerms).includes('projektledare IT') && core.parseLines(D.it.apiTerms).includes('project manager'));
const pm = core.scoreAd(core.normalize(mk('pm', 'Project Manager – AI & Business Systems', 'X AB', '0580', 'Linköping', 'Projekt inom AI, ERP och affärssystem. Projektledare med erfarenhet av verksamhetsutveckling.')), itPos, itNeg);
assert(pm.score >= 10, 'projektledarannons med AI ska hamna högt: ' + pm.score);
// minusorden gäller bara IT-spåret
assert.strictEqual(J(idNeg.map((x) => x.term)), J(['säljare', 'chaufför']));
// söktermer
const itTerms = core.parseLines(D.it.apiTerms); const idTerms = core.parseLines(D.ideell.apiTerms);
assert(!itTerms.includes('Google Workspace') && itTerms.includes('systemägare'));
assert(!itTerms.includes('förvaltare'));
['IT-samordnare', 'systemförvaltare', 'produktägare', 'förvaltningsledare', 'applikationsförvaltare', 'IT-förvaltare']
  .forEach((t) => assert(itTerms.includes(t), t));
assert.strictEqual(J(idTerms), J(['förening', 'förbund', 'kanslichef', 'generalsekreterare', 'verksamhetsutvecklare', 'administrativ chef']));
// arbetsgivarfilter på namn (version 1-inställningar behåller namnfiltret)
const V1i = V(core.loadSettings({ v: 1 })).ideell;
const must = core.parseWords(V1i.employerMust); const excl = core.parseWords(V1i.employerExclude);
const emp = (name) => core.employerOk({ employer: name }, must, excl);
assert(emp('Stiftelsen Ungdomens Hus')); assert(emp('Svenska Missionskyrkans samfund')); assert(emp('Ideell Arena'));
assert(!emp('Region Östergötland')); assert(!emp('Fackförbundet ST')); assert(!emp('Bostadsrättsföreningen Ekan'));
// återställ standard ger de nya orden (gränssnittet kopierar spåret ur core.DEFAULTS)
const reset = core.clone(core.trackById(core.DEFAULTS, 'it'));
assert(reset.positive.includes('systemförvaltare:3') && reset.negative.includes('utvecklare:3'));
// sparade gamla inställningar vinner tills man återställer
assert(V(core.mergeSettings({ it: { positive: 'gammal' } })).it.positive === 'gammal');
// rensningen ändrar inte hashen
assert.strictEqual(core.normalize(mk('h', 'Verksamhets-utvecklare', 'A', '0', 'x', 'a­b')).hash,
  core.hash(['Verksamhets-utvecklare', 'A', 'a­b', '', '', 'x'].join('|')));

// ---------- Hela sökflödet med exempeldata ----------
(async () => {
  const calls = [];
  const data = {
    'förening': [
      mk('1', 'Verksamhetsutvecklare', 'Riksförbundet Exempel', '0180', 'Stockholm', 'Statsbidrag, MUCF och GDPR. Kansli. Distans möjligt, 2 dagar i veckan på kontoret.', { application_deadline: '2026-12-01T00:00:00', working_hours_type: { label: 'Heltid' } }),
      mk('2', 'Kanslichef', 'Fackförbundet X', '0180', 'Stockholm', 'styrelse'),
      mk('3', 'Praktikplats', 'Idrottsföreningen', '0580', 'Linköping', 'kansli'),
      mk('4', 'Säljare', 'Sparbanksföreningen', '0580', 'Linköping', 'statsbidrag'),
      mk('5', 'Administratör', 'Bostadsrättsföreningen Y', '0580', 'Linköping', 'bidrag'),
      mk('6', 'Projektledare', 'Kulturföreningen Z', '0581', 'Norrköping', 'statsbidrag', { removed: true })],
    'förbund': [
      mk('1', 'Verksamhetsutvecklare', 'Riksförbundet Exempel', '0180', 'Stockholm', 'Statsbidrag, MUCF och GDPR. Kansli. Distans möjligt, 2 dagar i veckan på kontoret.', { application_deadline: '2026-12-01T00:00:00', working_hours_type: { label: 'Heltid' } }),
      mk('7', 'Förbundssekreterare', 'Ungdomsförbundet', '0586', 'Mjölby', 'årsmöte och protokoll. Körkort B krävs.')]
  };
  const fetchFn = async (url) => {
    calls.push(url); const u = new URL(url); const q = u.searchParams.get('q');
    return { ok: true, json: async () => ({ total: { value: (data[q] || []).length }, hits: u.searchParams.get('offset') === '0' ? (data[q] || []) : [] }) };
  };
  const s = core.mergeSettings(null);
  const r = await core.runTrack('ideell', s, fetchFn);
  assert.strictEqual(J(r.ads.map((a) => a.id).sort()), J(['1']), 'annons 7 döljs pga körkortskrav');
  const a1 = r.ads.find((a) => a.id === '1');
  assert.strictEqual(a1.office, 'kontor>1'); assert.strictEqual(a1.filtered, false, 'ideell filtreras aldrig');
  assert.strictEqual(a1.hours, 'Heltid');
  const a1s = core.snapshot(a1);
  assert(Array.isArray(a1s.req) && Array.isArray(a1s.mer), 'krav följer med till stjärnmärkta och sökta');
  assert.strictEqual(r.licenseHidden.length, 1); assert.strictEqual(r.licenseHidden[0].id, '7');
  assert(r.licenseHidden[0].reason.includes('Körkort B krävs')); assert(r.licenseHidden[0].url);
  assert(calls.some((u) => u.includes('municipality=0180') && u.includes('municipality=0586')));
  assert(calls.some((u) => u.includes('remote=true')));

  // sedd / ändrad
  const seen = { '1': { hash: a1.hash, ts: 1 } };
  assert.strictEqual(core.classify(a1, seen), 'sedd');
  const changed = core.normalize(mk('1', 'Verksamhetsutvecklare', 'Riksförbundet Exempel', '0180', 'Stockholm', 'NY TEXT'));
  assert.strictEqual(core.classify(changed, seen), 'ändrad');
  assert.strictEqual(core.classify(core.normalize(mk('9', 'x', 'y', '0', 'z', '')), seen), 'ny');

  // IT: reservort-avdrag och kontorsfilter
  const itData = {
    'systemförvaltare': [
      mk('10', 'Systemförvaltare', 'A', '0580', 'Linköping', 'Google Workspace och GDPR'),
      mk('11', 'Systemförvaltare', 'B', '0581', 'Norrköping', 'Google Workspace och GDPR')],
  };
  const remoteHits = [
    mk('20', 'Systemförvaltare', 'C', '0180', 'Stockholm', 'Google Workspace. Hybrid, 3 dagar i veckan på kontoret.'),
    mk('21', 'Systemförvaltare', 'D', '0180', 'Stockholm', 'Google Workspace. Distansarbete möjligt.'),
    mk('22', 'Systemförvaltare', 'E', '0180', 'Stockholm', 'Google Workspace. Du arbetar helt på distans.'),
    mk('23', 'Systemförvaltare', 'F', '0580', 'Linköping', 'Google Workspace. 4 dagar i veckan på kontoret.')];
  const itCalls = [];
  const f2 = async (url) => {
    itCalls.push(url);
    const u = new URL(url); const q = u.searchParams.get('q'); const rem = u.searchParams.get('remote');
    const hits = rem ? remoteHits : (itData[q] || []);
    return { ok: true, json: async () => ({ total: { value: hits.length }, hits: u.searchParams.get('offset') === '0' ? hits : [] }) };
  };
  const r2 = await core.runTrack('it', core.mergeSettings({ it: { apiTerms: 'systemförvaltare' } }), f2);
  const by = Object.fromEntries(r2.ads.map((a) => [a.id, a]));
  assert(!itCalls.some((u) => u.includes('remote=true')), 'ingen distanssökning för IT');
  assert(!by['20'] && !by['21'] && !by['22'] && !by['23'], 'inga annonser utanför närområdet för IT');
  assert.strictEqual(by['11'].reserve, true); assert(by['10'].score > by['11'].score);

  // Admin-jobb: bara arbetsgivare som inte är ideella, inte Data/IT, reservortsavdrag, ingen distanssökning
  const adm = V(core.mergeSettings(null)).admin;
  assert.strictEqual(J(core.parseLines(adm.apiTerms)), J(['verksamhetsutvecklare', 'administrativ chef', 'kanslichef', 'kontorschef', 'administrativ samordnare', 'verksamhetsstrateg']));
  assert(!core.parseLines(adm.apiTerms).includes('generalsekreterare'));
  assert.strictEqual(adm.remoteSearch, false); assert.strictEqual(adm.reservePenalty, 5);
  const IT = { occupation_field: { label: 'Data/IT' } }; const ADM = { occupation_field: { label: 'Administration, ekonomi, juridik' } };
  const admHits = [
    mk('30', 'Administrativ chef', 'Linköpings kommun', '0580', 'Linköping', 'Ledningsgrupp och budget.', ADM),
    mk('31', 'Kontorschef', 'Exempel AB', '0580', 'Linköping', 'Personalansvar.', ADM),
    mk('32', 'Kanslichef', 'Riksförbundet Exempel', '0580', 'Linköping', 'Kansli.', ADM),
    mk('33', 'Verksamhetsutvecklare IT', 'Exempel AB', '0580', 'Linköping', 'GDPR.', IT),
    mk('34', 'Administrativ samordnare', 'Fackförbundet ST', '0581', 'Norrköping', 'Protokoll.', ADM),
    mk('35', 'Kontorschef', 'Stiftelsen Hus', '0586', 'Mjölby', 'Budget.', ADM),
    mk('36', 'Administrativ chef', 'Bolaget AB', '0586', 'Mjölby', 'Budget och ledningsgrupp.', ADM)];
  // Organisationsnummer: 2 = kommun, 5 = aktiebolag, 8 = ideell förening eller stiftelse
  const ORG = { 30: '212000-0449', 31: '556000-0001', 32: '802000-0001', 33: '556000-0002', 34: '802000-0002', 35: '802000-0003', 36: '556000-0003' };
  admHits.forEach((h) => { h.employer.organization_number = ORG[h.id]; });
  const admCalls = [];
  const f3 = async (url) => {
    admCalls.push(url); const u = new URL(url);
    const hits = u.searchParams.get('offset') === '0' ? admHits : [];
    return { ok: true, json: async () => ({ total: { value: hits.length }, hits }) };
  };
  const r3 = await core.runTrack('admin', core.mergeSettings(null), f3);
  const by3 = Object.fromEntries(r3.ads.map((a) => [a.id, a]));
  assert.strictEqual(J(Object.keys(by3).sort()), J(['30', '31', '36']), 'förening/förbund/stiftelse och Data/IT ska bort: ' + J(Object.keys(by3)));
  assert(!admCalls.some((u) => u.includes('remote=true')), 'ingen distanssökning för Admin');
  assert(admCalls.every((u) => u.includes('municipality=0580') && u.includes('municipality=0581') && u.includes('municipality=0586')));
  assert.strictEqual(by3['36'].reserve, true); assert.strictEqual(by3['30'].reserve, false);
  assert.strictEqual(by3['30'].score - by3['36'].score, 5, 'samma annons i reservort ger 5 poäng mindre');
  assert.strictEqual(by3['30'].track, 'admin');
  // samma annonser i ideella spåret: bara de som klarar arbetsgivarfiltret
  const r4 = await core.runTrack('ideell', core.mergeSettings(null), f3);
  assert.strictEqual(J(r4.ads.map((a) => a.id).sort()), J(['32', '35']));
  // uteslutna yrkesområden går att ändra
  const r5 = await core.runTrack('admin', core.mergeSettings({ admin: { excludeFields: '' } }), f3);
  assert(r5.ads.some((a) => a.id === '33'));
  // återställ standard
  assert(core.trackById(core.DEFAULTS, 'admin').positive.includes('kontorschef:3'));

  // snapshot och CSV
  const snap = core.snapshot(by['10']);
  assert(snap.hits.length > 0 && snap.hits.every((h) => typeof h === 'string') && snap.hits.includes('GDPR'));
  assert(!('text' in snap), 'annonstexten sparas inte');
  const csv = core.appliedCsv({
    a: { snap: Object.assign({}, snap, { employer: 'Org "A"; AB', headline: 'Chef', hours: 'Heltid', deadline: '2026-11-15T00:00:00' }), date: '2026-10-20', ts: 1 },
    b: { snap: Object.assign({}, snap, { employer: 'Senare AB', headline: 'Chef 2' }), date: '2026-10-25', ts: 2 }
  });
  const lines = csv.replace('﻿', '').trim().split('\r\n');
  assert.strictEqual(lines.length, 3);
  assert(lines[1].startsWith('"2026-10-25"'), 'senaste ansökan överst');
  assert(lines[2].includes('"Org ""A""; AB"'));
  assert(csv.startsWith('﻿'));

  // beständighet: sparade poster får inte rensas
  const pr = core.pruneSeen({ x: { ts: 1 }, y: { ts: 1 }, z: { ts: Date.now() } }, Date.now(), 120, { x: 1 });
  assert.strictEqual(J(Object.keys(pr).sort()), J(['x', 'z']));

  // paginering, fel
  let pages = 0; await core.fetchAll({ q: 'x' }, 3, async () => { pages++; return { ok: true, json: async () => ({ total: { value: 250 }, hits: Array.from({ length: 100 }, () => ({ id: 1 })) }) }; });
  assert.strictEqual(pages, 3);
  const bad = await core.runTrack('ideell', s, async () => ({ ok: false, status: 400, text: async () => 'bad' }));
  assert(bad.errors.length > 0 && bad.ads.length === 0);
  console.log('ALLA TESTER OK');
})().catch((e) => { console.error('FEL', e.message); process.exit(1); });
