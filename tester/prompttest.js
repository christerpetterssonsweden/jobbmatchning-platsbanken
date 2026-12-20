// Tester för prompten. Kör: node tester/prompttest.js
const fs = require('fs'), vm = require('vm'), assert = require('assert'), path = require('path');
const html = fs.readFileSync(path.join(__dirname, '..', 'jobbmatchning2.html'), 'utf8');
const readme = fs.readFileSync(path.join(__dirname, '..', 'README.md'), 'utf8');
const ctx = { URL }; ctx.globalThis = ctx; vm.createContext(ctx);
vm.runInContext(html.match(/<script id="core">([\s\S]*?)<\/script>/)[1], ctx);
const core = ctx.JobCore;

// Prompten i README är exakt samma text som i appen
const m = readme.match(/<!-- PROMPT START -->\n````text\n([\s\S]*?)\n````\n<!-- PROMPT SLUT -->/);
assert(m, 'README saknar prompten mellan markeringarna');
assert.strictEqual(m[1], core.PROMPT_BASE, 'prompten i README och i appen skiljer sig');

// Exemplet i prompten går igenom appens import utan fel och varningar
const ex = core.PROMPT_BASE.match(/```json\n([\s\S]*?)```/)[1];
const r = core.parseImport(ex);
assert.strictEqual(JSON.stringify(r.errors), '[]'); assert.strictEqual(JSON.stringify(r.warnings), '[]');

// Varje fält som prompten beskriver finns i formatet (och tvärtom)
const fields = ['namn', 'id', 'typ', 'söktermer', 'yrkesgrupper', 'orter', 'distanssökning', 'plusord', 'minusord', 'dölj', 'undvik',
  'anställningsformerAttDölja', 'minstaVaraktighet', 'lägstaOmfattning', 'distansplus', 'mål', 'arbetsgivareMåste', 'organisationsformer'];
fields.forEach((f) => assert(core.PROMPT_BASE.includes('**' + f + '**') || ['namn', 'id'].includes(f), 'prompten beskriver inte ' + f));
const probe = {}; fields.forEach((f) => { probe[f] = undefined; });
assert.strictEqual(core.parseImport(JSON.stringify({ format: 'jobbmatchning-spår', spår: [{ namn: 'X', id: 'x', typ: 'vanligt', söktermer: [], yrkesgrupper: [],
  orter: { plus: [] }, distanssökning: false, plusord: {}, minusord: {}, dölj: [], undvik: [], anställningsformerAttDölja: [],
  minstaVaraktighet: '6 månader', lägstaOmfattning: 50, distansplus: { helt: 1 }, mål: 1, arbetsgivareMåste: [] }] })).errors.length, 0);

// Personuppgifter och samtalsregler finns med
['Börja alltid med att be användaren klistra in sitt CV', 'När du har CV:t: fråga om användaren redan vet', 'När du har CV:t: fråga om användaren redan har yrken', 'upprepa dem aldrig', 'EN fråga i taget', 'vet inte', 'Fråga 3 av ungefär 10', 'ett enda meddelande'].forEach((x) => assert(core.PROMPT_BASE.includes(x), x));

// Lägena
const S = core.loadSettings(null);
const p1 = core.buildPrompt('skapa', S), p2 = core.buildPrompt('lagg', S), p3 = core.buildPrompt('bredd', S);
assert(p1.trim().endsWith('Börja samtalet nu.') && p1.includes('## Läge\nSKAPA SPÅR'));
assert(p2.includes('## Läge\nLÄGG TILL ETT SPÅR') && p3.includes('## Läge\nFÖRESLÅ BREDDSPÅR'));
assert(!p1.includes('## Användarens nuvarande spår och profil'), 'skapa-läget skickar inte med befintliga spår');
const cur = p2.match(/## Användarens nuvarande spår och profil\n```json\n([\s\S]*?)\n```/);
assert(cur, 'lägg till-läget skickar med nuvarande spår');
assert.strictEqual(core.parseImport(cur[1]).errors.length, 0);
// alla 400 yrkesgrupper finns med, och alla namn känns igen av appen
const list = p1.match(/## Yrkesgrupper\n([\s\S]*?)\n\n## Läge/)[1].split('\n');
assert.strictEqual(list.length, 400);
assert(list.every((n) => core.findGroup(n)));
console.log('PROMPTTESTER OK (prompten är ' + core.PROMPT_BASE.length + ' tecken, hela med yrkesgrupper ' + p1.length + ' tecken)');

// ---------- Bedöm en annons med AI (2.07) ----------
const mm = readme.match(/<!-- MATCHPROMPT START -->\n````text\n([\s\S]*?)\n````\n<!-- MATCHPROMPT SLUT -->/);
assert(mm, 'README saknar bedömningsprompten');
assert.strictEqual(mm[1], core.MATCH_PROMPT_BASE, 'bedömningsprompten i README och i appen skiljer sig');
['CLAUDE.md och FAKTA.md', 'Påstå aldrig mer', 'EN fråga i taget', 'högst två sidor', 'säger "bygg"'].forEach((x) => assert(core.MATCH_PROMPT_BASE.includes(x), x));
const info = { headline: 'Systemförvaltare', employer: 'Linköpings kommun', orgNr: '212000-0449', orgForm: 'offentlig', municipality: 'Linköping',
  hours: 'Heltid', deadline: '2026-12-20T23:59:59', published: '2026-11-20T08:00:00', url: 'https://arbetsformedlingen.se/platsbanken/annonser/1',
  req: [{ text: 'Högskoleutbildning inom IT', ok: true }], mer: ['ITIL'], text: 'Vi söker en systemförvaltare.\nDu har erfarenhet av förvaltning.' };
const mp1 = core.buildMatchPrompt(info);
['- Rubrik: Systemförvaltare', '- Organisationsnummer: 212000-0449 (Offentlig)', '- Sista ansökningsdag: 2026-12-20', '- Länk: https://arbetsformedlingen.se/platsbanken/annonser/1',
  'Krav enligt appen:\n- Högskoleutbildning inom IT', 'Meriterande enligt appen:\n- ITIL', '## Annonstext\nVi söker en systemförvaltare.'].forEach((x) => assert(mp1.includes(x), x));
assert(mp1.trim().endsWith('Börja samtalet nu.'));
const mp2 = core.buildMatchPrompt(Object.assign({}, info, { text: null, orgNr: '' }));
assert(mp2.includes('Annonstexten kunde inte hämtas') && !mp2.includes('Organisationsnummer'));
const ad = core.normalize({ id: '9', headline: 'X', employer: { name: 'Y AB', organization_number: '5560360793' }, description: { text: 'Krav:\n- Körkort B' } }, {});
const mi = core.matchInfo(ad); assert.strictEqual(mi.text, 'Krav:\n- Körkort B'); assert(mi.req.includes('Körkort B'));
console.log('BEDÖMNINGSPROMPT OK');

// ---------- Önskemål från appen (2.08) ----------
assert(core.MATCH_PROMPT_BASE.includes('Dina önskemål enligt appen') && core.MATCH_PROMPT_BASE.includes('inget nattarbete'), 'varningsregeln saknas');
const tr = core.newTrack({ id: 'x', name: 'Ideell sektor', kind: 'normal', apiTerms: 'hemlig sökterm', occupationGroups: 'Hemlig yrkesgrupp',
  avoid: 'nattarbete\nhelgarbete', negative: 'säljare:3', employmentExclude: 'Behovsanställning', minDuration: '6m', minScope: 50, orgForms: 'ideell\nekonomisk' });
const pr = core.matchPrefs(tr, { license: 'B', ownCar: true }, { score: 12, hits: ['kansli'], negHits: [], reserve: true });
const mp3 = core.buildMatchPrompt(Object.assign({}, info, { text: 'Nattarbete förekommer.', prefs: pr }));
['## Dina önskemål enligt appen', '- Spår: Ideell sektor (vanligt spår), id "x"', '- Appens poäng: 12', '- Plusord som träffade: kansli', '- Orten är en reservort i spåret.',
  '- Körkort: B. Egen bil: ja.', '- Undvik: nattarbete, helgarbete', '- Dölj: praktik, feriearbete, feriejobb', '- Minusord med vikt: säljare (3)', '- Anställningsformer att dölja: Behovsanställning',
  '- Varaktighet: minst 6 månader', '- Lägsta omfattning: 50 %', '- Organisationsformer som söks: ideell förening eller stiftelse, ekonomisk förening'].forEach((x) => assert(mp3.includes(x), x));
assert(!mp3.includes('Minusord som träffade') && !mp3.includes('hemlig sökterm') && !mp3.includes('Hemlig yrkesgrupp'), 'tomma rader eller söktermer kom med');
assert(mp3.indexOf('## Dina önskemål') < mp3.indexOf('## Annonstext'));
const tom = core.newTrack({ id: 'y', name: 'Tomt', hide: '' });
const pr2 = core.matchPrefs(tom, null, {});
assert.strictEqual(JSON.stringify(pr2), JSON.stringify(['Spår: Tomt (vanligt spår), id "y"']));
assert(!core.buildMatchPrompt(Object.assign({}, info, { prefs: [] })).includes('## Dina önskemål'), 'tomt avsnitt visas');
console.log('ÖNSKEMÅL I BEDÖMNINGSPROMPTEN OK');

// ---------- Förslag på tillägg (2.09) ----------
['"läge": "tillägg"', 'Föreslå inte ord som redan finns', 'Var försiktig: dölj tar bort annonsen helt'].forEach((x) => assert(core.MATCH_PROMPT_BASE.includes(x), x));
const blk = core.MATCH_PROMPT_BASE.match(/```json\n([\s\S]*?)\n```/); assert(blk, 'mallen saknas');
const pm = core.parseImport(blk[1]); assert(!pm.errors.length && pm.mode === 'tillagg', JSON.stringify(pm.errors));
assert(mp3.includes('id "x"'), 'spårets id saknas');
const pr4 = core.matchPrefs(core.newTrack({ id: 'z', name: 'Z', positive: 'kansli:3\nGDPR' }), null, {});
assert(pr4.includes('Plusord med vikt: kansli (3), GDPR (1)'), JSON.stringify(pr4));
console.log('TILLÄGG I BEDÖMNINGSPROMPTEN OK');

// ---------- Kort version för CV-sessionen (2.12) ----------
{
  const base = { id: '31764506', headline: 'Systemförvaltare', employer: 'Statens Servicecenter', url: 'https://arbetsformedlingen.se/platsbanken/annonser/31764506',
    applyUrl: 'https://ansok.example.org/1', text: 'Annonstext som inte ska följa med.', req: ['Krav som inte ska följa med'] };
  const prefs = core.matchPrefs(core.newTrack({ id: 'it', name: 'IT-jobb', avoid: 'nattarbete', positive: 'systemförvaltare:3' }), { license: 'B', ownCar: false }, { score: 14, hits: ['systemförvaltare'] });
  const k1 = core.buildShortMatch(Object.assign({}, base, { prefs }));
  assert(k1.startsWith('Bedöm annons 31764506 från Platsbanken enligt CLAUDE.md.'), k1);
  ['- Rubrik: Systemförvaltare', '- Arbetsgivare: Statens Servicecenter', '- Länk: https://arbetsformedlingen.se/platsbanken/annonser/31764506',
    '- Ansök via extern webbplats: https://ansok.example.org/1', '## Dina önskemål enligt appen', '- Spår: IT-jobb (vanligt spår), id "it"',
    '- Undvik: nattarbete', '- Plusord med vikt: systemförvaltare (3)', '- Appens poäng: 14'].forEach((x) => assert(k1.includes(x), x));
  ['Annonstext som inte ska följa med', 'Krav som inte ska följa med', 'Sanningsregler', 'kunde inte hämta'].forEach((x) => assert(!k1.includes(x), x));
  assert(k1.length < 1500, 'den korta versionen är för lång: ' + k1.length);
  const k2 = core.buildShortMatch(Object.assign({}, base, { applyUrl: '', text: null, prefs: [] }));
  assert(!k2.includes('## Dina önskemål') && !k2.includes('Ansök via') && k2.includes('Appen kunde inte hämta annonsen'), k2);
  const ad = core.normalize({ id: '77', headline: 'X', employer: { name: 'Y AB' }, description: { text: 'T' } }, {});
  assert.strictEqual(core.matchInfo(ad).id, '77');
  console.log('KORT VERSION OK');
}
