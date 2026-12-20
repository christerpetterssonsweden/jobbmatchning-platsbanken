import json
from playwright.sync_api import sync_playwright
import pathlib
APP = (pathlib.Path(__file__).resolve().parent.parent / 'jobbmatchning2.html').as_uri()
import datetime
D = (datetime.date.today()+datetime.timedelta(days=3)).isoformat()
P = (datetime.date.today()-datetime.timedelta(days=2)).isoformat()
F = (datetime.date.today()+datetime.timedelta(days=40)).isoformat()
mock = """
window.__urls = [];
const mk=(id,h,e,c,m,t,x)=>Object.assign({id,headline:h,employer:{name:e},workplace_address:{municipality:m,municipality_code:c},description:{text:t},publication_date:'2026-10-20T00:00:00',webpage_url:'https://example.org/'+id},x||{});
const ITEMS=[
  mk('1','Verksamhetsutvecklare till förbundet','Riksförbundet Exempel','0180','Stockholm','Statsbidrag, MUCF, GDPR, kansli och styrelse. Du arbetar med Google Sheets. Distans möjligt, 2 dagar i veckan på kontoret. Körkort är meriterande.',{application_deadline:'%(D)sT00:00:00',working_hours_type:{label:'Heltid'}}),
  mk('2','Kanslichef','Ungdomsförening Norr','0580','Linköping','Personalansvar, årsmöte, protokoll. Körkort B krävs.',{application_deadline:'%(F)sT00:00:00'}),
  mk('3','Förbundssekreterare','Gamla Förbundet','0586','Mjölby','kansli och protokoll och styrelse',{application_deadline:'%(P)sT00:00:00'}),
  mk('4','Chef kansli','Förening Utan Datum','0581','Norrköping','kansli, personalansvar. Du har egen bil och reser i tjänsten.'),
  mk('5','Kanslist','Förening Bil Fält','0580','Linköping','kansli, personalansvar', {driving_license_required:true}),
  mk('6','Kanslichef','Förbund Negation','0580','Linköping','kansli, personalansvar. Körkort krävs inte.\\n\\nKrav:\\n- Erfarenhet av GDPR\\n- Akademisk examen\\n- Svenska\\n- Engelska\\n- Ledarskap\\n\\nMeriterande:\\n- Statsbidrag'),
  mk('7','Administrativ chef','Exempel AB','0580','Linköping','Ledningsgrupp, budget och personalansvar.')
];
// Organisationsnummer som i Platsbanken: aktiebolag börjar på 5, ideella föreningar på 8
window.__ITEMS = ITEMS;
ITEMS.forEach((x) => { if (x.id !== '7') x.application_details = { url: 'https://ansok.example.org/' + x.id, via_af: false }; });
ITEMS.forEach((x) => { x.employer.organization_number = / AB$/.test(x.employer.name) ? '556000-0001' : '802000-0001'; });
window.fetch = async (url) => {
  window.__urls.push(url);
  const u = new URL(url);
  if (u.pathname.startsWith('/ad/')) { const it = ITEMS.find((x) => x.id === u.pathname.slice(4)); return it ? {ok:true, status:200, json: async()=>it} : {ok:false, status:404, json: async()=>({})}; }
  const hits = u.searchParams.get('offset')==='0' ? ITEMS : [];
  return {ok:true, json: async()=>({total:{value:hits.length}, hits})};
};
""" % dict(D=D,F=F,P=P)
with sync_playwright() as p:
    b = p.chromium.launch()
    ctx = b.new_context(viewport={'width':900,'height':1000}, accept_downloads=True)
    pg = ctx.new_page()
    errs=[]; pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: errs.append(m.text) if m.type=='error' else None)
    pg.add_init_script(mock)
    pg.goto(APP)
    # Ny användare (som i inkognitoläge): inga spår, välkomstruta med fyra val
    assert pg.locator('#welcome').count() == 1, 'välkomstrutan saknas'
    wt = pg.inner_text('#welcome'); print('Välkomstruta:', wt.split(chr(10))[0])
    for x in ['Skapa spår med AI', 'Importera spår', 'Skapa ett tomt spår', 'Importera säkerhetskopia']: assert x in wt, x
    assert pg.locator('#track-tabs button').count() == 0 and not pg.is_visible('#btn-search')
    # Lägg in exempelspåren och fortsätt testet med dem
    pg.evaluate("localStorage.setItem('jobbmatchning.v1', JSON.stringify({ settings: JobCore.loadSettings(null), seen: {}, fav: {}, applied: {}, lastSearch: {} }))")
    pg.reload()
    assert pg.locator('#tab-ideell').count() == 1
    pg.click('#btn-search'); pg.wait_for_selector('.card', timeout=5000)
    print('Titlar i Nya:', pg.locator('.card .title').all_inner_texts())
    # Sortering i spåren: eget val, skilt från Intressanta. Standard är poäng.
    def order(): return pg.evaluate("[...document.querySelectorAll('#results .card')].map(c => [c.querySelector('.title').firstChild.textContent, Number((c.querySelector('.score')||{}).textContent?.replace(' p','') ?? NaN), c.querySelector('.meta').textContent])")
    assert pg.get_attribute('#track-sort-score', 'aria-selected') == 'true', 'standard ska vara poäng'
    sc0 = [x[1] for x in order()]; assert len(sc0) >= 2 and sc0 == sorted(sc0, reverse=True), sc0
    pg.click('#track-sort-deadline')
    dls = pg.evaluate("window.__ITEMS.map(x => [x.headline, x.employer.name, (x.application_deadline || '9999').slice(0, 10)])")
    got0 = [(h, next(d for hh, e, d in dls if hh == h and e in meta)) for h, _, meta in order()]
    print('Spår efter sista ansökningsdag:', got0)
    assert [d for _, d in got0] == sorted(d for _, d in got0) and got0[0][1] != '9999', got0
    p0 = pg.evaluate("JSON.parse(localStorage.getItem('jobbmatchning.v1')).prefs")
    assert p0.get('trackSort') == 'deadline' and 'favSort' not in p0, p0
    pg.click('#sub-old'); assert pg.locator('#track-sort-deadline').count() == 0; pg.click('#sub-new')
    pg.click('#track-sort-score'); assert [x[1] for x in order()] == sc0
    print('Sortering i spåren: ok')
    summ = pg.locator('details.lic summary').inner_text(); print('Rad:', summ)
    assert '3 annonser dolda' in summ, summ
    assert pg.locator('details.lic li').first.is_hidden()
    pg.locator('details.lic summary').click()
    items = pg.locator('details.lic li').all_inner_texts(); print('Utfälld:', items)
    assert len(items) == 3 and any('Körkort B krävs' in i for i in items) and any('Platsbankens fält' in i for i in items) and any('egen bil' in i for i in items)
    assert not any('Förbund Negation' in t for t in pg.locator('details.lic li').all_inner_texts())
    titles = pg.locator('.card .title').all_inner_texts()
    assert not any(t.startswith('Kanslist') for t in titles) and any(t.startswith('Kanslichef') for t in titles)  # id 6 (negation) visas
    # Kompetenskrav på kortet för annons 6
    c6 = pg.locator('.card', has_text='Förbund Negation')
    print('Krav:', c6.locator('.reqs').inner_text().replace('\n', ' | '))
    assert c6.locator('.req-line').count() == 2
    assert c6.locator('.chip.req.ok', has_text='GDPR').count() == 1
    assert c6.locator('.chip.req.extra').first.is_hidden()
    c6.locator('button.linkbtn').click()
    assert c6.locator('.chip.req.extra').first.is_visible()
    pg.screenshot(path=str(pathlib.Path(__file__).resolve().parent / 'skarmbild.png'), full_page=True)
    # Stjärna, sökt, ångra, export (flöde från förra bygget)
    pg.evaluate("document.querySelectorAll('a.open').forEach(a=>a.addEventListener('click',e=>e.preventDefault(),true))")
    pg.locator('.card').first.locator('a.open').click(); pg.wait_for_timeout(150)
    pg.locator('.card').first.locator('button:has-text("Intressant")').click()
    pg.locator('.card').nth(1).locator('button:has-text("Markera som sökt")').click()
    print('Flikar:', pg.inner_text('#tab-fav'), '|', pg.inner_text('#tab-applied'))
    pg.click('#tab-applied')
    with pg.expect_download() as dl: pg.click('button:has-text("Exportera CSV")')
    txt=open(dl.value.path(), encoding='utf-8-sig').read(); print('CSV:', repr(txt[:400]))
    with pg.expect_download() as dl2: pg.click('button:has-text("Säkerhetskopia (JSON)")')
    import re, json as _json
    fn = dl2.value.suggested_filename; print('Säkerhetskopia:', fn)
    assert re.fullmatch(r'jobbmatchning2-v2\.\d\d-\d{4}-\d\d-\d\d-\d{4}\.json', fn), fn
    bk = _json.load(open(dl2.value.path(), encoding='utf-8'))
    assert bk['app'] == 'Jobbmatchning' and bk['version'].startswith('2.') and bk['settings']['v'] == 2
    assert pg.title().startswith('Jobbmatchning 2.'), pg.title()
    # IT-flik: ingen distanssökning
    pg.click('#tab-it'); pg.evaluate("window.__urls.length = 0"); pg.click('#btn-search'); pg.wait_for_timeout(600)
    urls = pg.evaluate("window.__urls"); print('IT-anrop:', len(urls), 'varav remote:', sum('remote=true' in u for u in urls))
    assert not any('remote=true' in u for u in urls)
    pg.click('#btn-settings'); pg.wait_for_selector('#settings.open')
    # Alla spår har nu kryssrutan för distanssökning. IT söker inte på distans, ideella gör det.
    print('Distanssökning i IT:', pg.is_checked('#settings input[data-remote]'))
    assert not pg.is_checked('#settings input[data-remote]')
    pg.click('#tab-ideell'); print('Distanssökning i ideell:', pg.is_checked('#settings input[data-remote]'))
    assert pg.is_checked('#settings input[data-remote]')
    # Återställ standard ger de nya sökorden även när gamla inställningar är sparade
    pg.click('#tab-it'); pg.wait_for_selector('#settings.open')
    pg.fill('#settings textarea[data-key=positive]', 'gammal')
    pg.click('#settings button:has-text("Spara")')
    pg.click('#btn-settings'); pg.wait_for_selector('#settings.open')
    assert pg.input_value('#settings textarea[data-key=positive]') == 'gammal'
    pg.once('dialog', lambda d: d.accept())
    pg.click('#settings button:has-text("Återställ standard")')
    pos = pg.input_value('#settings textarea[data-key=positive]'); neg = pg.input_value('#settings textarea[data-key=negative]')
    assert 'systemförvaltare:3' in pos and 'utvecklare:3' in neg and 'servicedesk' in neg, pos[:80]
    print('Återställ standard: nya ord finns')
    # Admin-jobb: egen flik, föreningar och förbund visas inte, inställningar har yrkesområden
    pg.click('#btn-settings')
    pg.click('#tab-admin'); pg.evaluate("window.__urls.length = 0"); pg.click('#btn-search'); pg.wait_for_timeout(600)
    urls = pg.evaluate("window.__urls"); assert urls and not any('remote=true' in u for u in urls)
    emps = pg.locator('.card .meta').all_inner_texts()
    print('Admin-jobb, arbetsgivare:', emps)
    assert not any(('förening' in e.lower() or 'förbund' in e.lower()) for e in emps)
    assert any('Exempel AB' in e for e in emps)
    pg.click('#btn-settings'); pg.wait_for_selector('#settings.open')
    assert 'Admin-jobb' in pg.inner_text('#settings h2')
    assert pg.input_value('#settings textarea[data-key=excludeFields]') == 'Data/IT'
    assert not pg.is_checked('#settings input[data-remote]')
    # Orterna visas grupperade: Linköping som plus, Norrköping och Mjölby som reserv
    groups = pg.locator('#places summary').all_inner_texts(); print('Ortgrupper:', groups)
    assert 'Linköping' in groups[0] and 'Norrköping' in groups[1] and 'Mjölby' in groups[1]
    # Lägg till ett län som reserv och kontrollera att det sparas
    pg.fill('#place-add', 'Östergötland'); pg.select_option('#place-prio', 'reserv'); pg.click('#settings button:has-text("Lägg till")')
    assert 'Östergötlands län' in pg.locator('#places summary').nth(1).inner_text()
    # Nytt spår utanför dagpendlingsavstånd med mål
    pg.once('dialog', lambda d: d.accept('IT, utanför dagpendling'))
    pg.click('#settings button:has-text("Nytt spår")')
    assert pg.locator('#tab-it-utanfor-dagpendling').count() == 1
    pg.select_option('#settings select[data-sel=kind]', 'utanfor')
    pg.fill('#settings input[data-num=goal]', '2')
    pg.click('#settings button:has-text("Spara")')
    pg.click('#tab-applied')
    assert 'IT, utanför dagpendling: 0 av 2 sökta' in pg.inner_text('#results'), pg.inner_text('#results')[:200]
    print('Nytt spår och mål: ok')
    # Inställningarna har gått över till version 2 och sparas
    v = pg.evaluate("JSON.parse(localStorage.getItem('jobbmatchning.v1')).settings.v"); assert v == 2, v
    # Etapp 2: exportera spåren som text, ändra, förhandsgranska och genomför
    pg.click('#tab-it'); pg.click('#btn-settings'); pg.wait_for_selector('#settings.open')
    pg.fill('#settings textarea[data-key=positive]', pg.input_value('#settings textarea[data-key=positive]') + '\nmitt ord:2')
    pg.click('#settings button:has-text("Kopiera mina spår som text")')
    pg.wait_for_selector('#importer.open')
    data = json.loads(pg.input_value('#import-text'))
    assert data['format'] == 'jobbmatchning-spår' and any(t['id'] == 'it' for t in data['spår'])
    it_t = next(t for t in data['spår'] if t['id'] == 'it')
    assert it_t['plusord'].get('mitt ord') == 2
    # utan ändringar: förhandsvisningen visar inga ändringar
    pg.click('#import-preview')
    assert pg.locator('.imp-track').count() == len(data['spår'])
    assert 'Inga ändringar.' in pg.locator('.imp-track', has_text='spår: IT-jobb').inner_text()
    # ändra i texten: nytt plusord, ny vikt på mitt ord (som är din ändring) och ett nytt spår
    it_t['plusord']['nytt importord'] = 1
    it_t['plusord']['mitt ord'] = 5
    data['spår'].append({'namn': 'Butik', 'typ': 'bredd', 'yrkesgrupper': ['Butikssäljare, dagligvaror'], 'orter': {'plus': ['Linköping']}, 'mål': 2})
    pg.fill('#import-text', json.dumps(data, ensure_ascii=False)); pg.click('#import-preview')
    itbox = pg.locator('.imp-track', has_text='spår: IT-jobb').inner_text(); print('Förhandsvisning IT:', itbox.replace('\n', ' | ')[:300])
    assert 'Uppdaterar befintligt spår: IT-jobb' in itbox and '+ Plusord: nytt importord' in itbox
    assert 'mitt ord – din vikt 2 behålls (importen föreslår 5)' in itbox
    assert pg.locator('.imp-track', has_text='Nytt spår: Butik').count() == 1
    # "Bara de nya" visar importens vikt
    pg.locator('.imp-track', has_text='spår: IT-jobb').locator('select.import-mode').select_option('bara')
    assert 'mitt ord: 2 → 5' in pg.locator('.imp-track', has_text='spår: IT-jobb').inner_text()
    pg.locator('.imp-track', has_text='spår: IT-jobb').locator('select.import-mode').select_option('plus')
    pg.click('#import-apply')
    assert pg.locator('#tab-butik').count() == 1, 'nytt spår har flik'
    st = pg.evaluate("JSON.parse(localStorage.getItem('jobbmatchning.v1')).settings")
    itp = next(t for t in st['tracks'] if t['id'] == 'it')['positive']
    assert 'nytt importord' in itp and 'mitt ord:2' in itp, itp[-80:]
    assert len([t for t in st['tracks'] if t['name'] == 'Butik']) == 1
    # samma import en gång till ger inte två Butik-spår
    pg.click('#tab-it'); pg.click('#btn-settings'); pg.wait_for_selector('#settings.open')
    pg.click('#settings button:has-text("Importera spår")'); pg.fill('#import-text', json.dumps(data, ensure_ascii=False))
    pg.click('#import-preview'); assert 'Uppdaterar befintligt spår: Butik' in pg.inner_text('#import-result'); pg.click('#import-apply')
    st = pg.evaluate("JSON.parse(localStorage.getItem('jobbmatchning.v1')).settings")
    assert len([t for t in st['tracks'] if t['name'] == 'Butik']) == 1
    # felaktig text ger tydligt fel
    pg.click('#tab-it'); pg.click('#btn-settings'); pg.wait_for_selector('#settings.open')
    pg.click('#settings button:has-text("Importera spår")'); pg.fill('#import-text', '{"format": "jobbmatchning-spår", "spår": [{"namn": "X", "plusOrd": {}}]}')
    pg.click('#import-preview'); assert 'okänt fält "plusOrd"' in pg.inner_text('#import-result')
    print('Import och export: ok')
    # Etapp 3: panelen Skapa spår med AI
    pg.click('#btn-ai'); pg.wait_for_selector('#aipanel.open')
    assert 'Ta bort personuppgifter ur CV:t' in pg.inner_text('#ai-warning')
    pg.check('#aipanel input[value=lagg]'); pg.click('#ai-copy')
    pt = pg.input_value('#ai-prompt')
    assert pt.rstrip().endswith('Börja samtalet nu.') and '## Läge\nLÄGG TILL ETT SPÅR' in pt and '## Användarens nuvarande spår och profil' in pt
    assert 'Butikssäljare, dagligvaror' in pt
    pg.check('#aipanel input[value=skapa]'); pg.click('#ai-copy')
    assert '## Användarens nuvarande spår och profil' not in pg.input_value('#ai-prompt')
    pg.click('#ai-paste'); pg.wait_for_selector('#importer.open')
    assert not pg.is_visible('#aipanel')
    print('Skapa spår med AI: ok')
    pg.click('#importer button:has-text("Stäng")')
    # Organisationsform i inställningarna: ideella spåret har bara ideell förening ikryssad
    pg.click('#tab-ideell'); pg.click('#btn-settings'); pg.wait_for_selector('#settings.open')
    assert pg.is_checked('#settings input[data-org=ideell]') and not pg.is_checked('#settings input[data-org=aktiebolag]')
    pg.check('#settings input[data-org=offentlig]'); pg.click('#settings button:has-text("Spara")')
    st = pg.evaluate("JSON.parse(localStorage.getItem('jobbmatchning.v1')).settings")
    assert next(t for t in st['tracks'] if t['id'] == 'ideell')['orgForms'] == 'ideell\noffentlig'
    # Organisationsnummer som länk till Allabolag på korten
    pg.click('#tab-ideell'); pg.click('#btn-search'); pg.wait_for_function("!document.getElementById('btn-search').disabled")
    if pg.locator('.card a.orgnr').count() == 0: pg.click('#sub-seen')
    pg.wait_for_selector('.card a.orgnr')
    link = pg.locator('.card a.orgnr').first
    assert link.inner_text().startswith('Org.nr 802000-0001') and link.get_attribute('href') == 'https://www.allabolag.se/8020000001'
    assert 'Ideell förening eller stiftelse' in pg.locator('.card .meta').first.inner_text()
    # Intressanta kan sorteras på sista ansökningsdag och poäng (2.06)
    pg.click('#tab-it'); pg.click('#btn-search'); pg.wait_for_function("!document.getElementById('btn-search').disabled")
    for subtab in ['#sub-new', '#sub-seen']:
        pg.click(subtab)
        while pg.locator('.card button:has-text("☆ Intressant")').count():
            pg.locator('.card button:has-text("☆ Intressant")').first.click()
    nfav = pg.evaluate("Object.keys(JSON.parse(localStorage.getItem('jobbmatchning.v1')).fav).length"); print('Stjärnmärkta:', nfav)
    pg.click('#tab-fav'); pg.wait_for_selector('#fav-sort-score')
    def order(): return pg.evaluate("[...document.querySelectorAll('#results .card')].map(c => [c.querySelector('.title').firstChild.textContent, Number((c.querySelector('.score')||{}).textContent?.replace(' p','') ?? NaN)])")
    pg.click('#fav-sort-score'); sc = [x[1] for x in order()]; print('Intressanta efter poäng:', sc)
    assert len(sc) >= 2 and sc == sorted(sc, reverse=True)
    st = pg.evaluate("JSON.parse(localStorage.getItem('jobbmatchning.v1')).prefs.favSort"); assert st == 'score'
    pg.click('#fav-sort-deadline')
    assert pg.evaluate("JSON.parse(localStorage.getItem('jobbmatchning.v1')).prefs.trackSort") == 'score', 'Intressanta påverkade spåren'
    exp = pg.evaluate("JobCore.sortFav(Object.values(JSON.parse(localStorage.getItem('jobbmatchning.v1')).fav).map(f => f.snap).filter(x => !x.deadline || x.deadline.slice(0,10) >= new Date().toISOString().slice(0,10)), 'deadline').map(x => x.headline)")
    got = [x[0] for x in order()]; print('Intressanta efter sista ansökningsdag:', got)
    assert got == [h for h in exp if h in got], (got, exp)
    # Bedöm med AI: prompten har annonsens uppgifter och hela texten
    card = pg.locator('#results .card').first
    head = card.locator('.title').first.evaluate("e => e.firstChild.textContent")
    card.locator('.match-ai').click(); pg.wait_for_function("document.querySelector('#match-prompt') && document.querySelector('#match-prompt').value.length > 0")
    mp = pg.input_value('#match-prompt')
    assert '- Rubrik: ' + head in mp and '## Annonstext\n' in mp and 'Annonstexten kunde inte hämtas' not in mp and mp.strip().endswith('Börja samtalet nu.'), mp[-400:]
    assert 'FAKTA.md' in mp and pg.locator('#match-copy').count() == 1
    assert '## Dina önskemål enligt appen\n- Spår: ' in mp and '- Appens poäng: ' in mp and '- Körkort: ' in mp, mp
    assert mp.index('## Dina önskemål') < mp.index('## Annonstext')
    # Kort version för CV-sessionen: id och önskemål, ingen annonstext
    pg.click('#match-copy-short'); kv = pg.input_value('#match-prompt')
    assert kv.startswith('Bedöm annons ') and 'enligt CLAUDE.md' in kv and '- Rubrik: ' + head in kv and '## Dina önskemål enligt appen' in kv, kv
    assert '## Annonstext' not in kv and 'Sanningsregler' not in kv and len(kv) < len(mp) / 3, len(kv)
    pg.click('#match-copy'); assert pg.input_value('#match-prompt') == mp
    print('Kort version för CV-sessionen: ok')
    # Borttagen annons: prompten bygger på det sparade
    pg.evaluate("(() => { const f = window.fetch; window.fetch = async (u) => String(u).includes('/ad/') ? {ok:false, status:404, json: async()=>({})} : f(u); })()")
    card.locator('.match-ai').click(); pg.wait_for_function("document.querySelector('#match-prompt') && document.querySelector('#match-prompt').value.includes('kunde inte hämtas')")
    assert '- Rubrik: ' + head in pg.input_value('#match-prompt')
    pg.click('#aipanel button:has-text("Stäng")')
    print('Bedöm med AI: ok')
    # Ansök via extern webbplats: knappen finns i Intressanta och fungerar utan Platsbanken
    pg.click('#tab-fav'); pg.wait_for_selector('#fav-sort-score')
    links = pg.evaluate("[...document.querySelectorAll('#results .card')].map(c => [c.querySelector('.title').firstChild.textContent, (c.querySelector('a.apply-ext')||{}).href || '', (c.querySelector('a.apply-ext')||{}).textContent || '', (c.querySelector('a.apply-ext')||{}).target || ''])")
    print('Ansökningslänkar i Intressanta:', links)
    for h, href, txt, tgt in links:
        if h == 'Administrativ chef': assert href == '', 'annons utan länk ska inte ha knapp'
        else: assert href.startswith('https://ansok.example.org/') and txt == 'Ansök via extern webbplats' and tgt == '_blank', (h, href)
    assert any(x[1] for x in links)
    # Gamla stjärnmärkta annonser utan länk får den vid nästa sökning
    pg.evaluate("(() => { const s = JSON.parse(localStorage.getItem('jobbmatchning.v1')); Object.values(s.fav).forEach(f => { delete f.snap.applyUrl; }); localStorage.setItem('jobbmatchning.v1', JSON.stringify(s)); })()")
    pg.reload(); pg.click('#tab-fav'); pg.wait_for_selector('#fav-sort-score')
    assert pg.locator('#results a.apply-ext').count() == 0
    favTracks = pg.evaluate("[...new Set(Object.values(JSON.parse(localStorage.getItem('jobbmatchning.v1')).fav).map(f => f.snap.track))]")
    for tr in favTracks:
        pg.click('#tab-' + tr); pg.click('#btn-search'); pg.wait_for_timeout(800)
    pg.click('#tab-fav'); pg.wait_for_selector('#fav-sort-score')
    assert pg.locator('#results a.apply-ext').count() >= 1, 'länken fylldes inte i'
    pg.click('#tab-applied'); assert pg.get_attribute('#results a.apply-ext', 'href') == 'https://ansok.example.org/1'
    print('Ansök via extern webbplats: ok')
    # Tillägg från AI-bedömningen: bara nya ord, inget tas bort
    before = pg.evaluate("JSON.parse(localStorage.getItem('jobbmatchning.v1')).settings.tracks.find(t => t.id === 'it')")
    add = json.dumps({'format': 'jobbmatchning-spår', 'version': 1, 'läge': 'tillägg', 'spår': [{'id': 'it', 'namn': before['name'], 'plusord': {'nytt plusord': 2}, 'undvik': ['nattarbete förekommer']}]}, ensure_ascii=False)
    pg.click('#tab-it'); pg.click('#btn-settings'); pg.wait_for_selector('#settings.open')
    pg.click('#settings button:has-text("Importera spår")'); pg.fill('#import-text', 'Här är tilläggen:\n```json\n' + add + '\n```'); pg.click('#import-preview')
    res = pg.inner_text('#import-result')
    assert 'Läget tillägg' in res and 'Tillägg till spåret: ' + before['name'] in res and 'nytt plusord:2' in res and 'nattarbete förekommer' in res and '− ' not in res, res
    assert pg.locator('#import-result select.import-mode').count() == 0
    pg.click('#import-apply')
    after = pg.evaluate("JSON.parse(localStorage.getItem('jobbmatchning.v1')).settings.tracks.find(t => t.id === 'it')")
    assert after['positive'].startswith(before['positive']) and after['positive'].endswith('nytt plusord:2'), after['positive']
    assert 'nattarbete förekommer' in after['avoid'] and after['apiTerms'] == before['apiTerms'] and after['hide'] == before['hide']
    print('Tillägg från AI-bedömningen: ok')
    # Alla spår kan tas bort, och då visas välkomstrutan
    n = pg.locator('#track-tabs button').count()
    for _ in range(n):
        pg.locator('#track-tabs button').first.click(); pg.click('#btn-settings'); pg.wait_for_selector('#settings.open')
        pg.once('dialog', lambda d: d.accept()); pg.click('#settings button:has-text("Ta bort spåret")')
    assert pg.locator('#track-tabs button').count() == 0 and pg.locator('#welcome').count() == 1
    print('Organisationsform och ta bort alla spår: ok')
    print('FEL:', errs); assert not errs
    # Överföring: en sparning från version 1 med egna ord, stjärnor och sökta jobb
    import json
    old = {'settings': {'v': 1, 'minScore': 2, 'maxPages': 3, 'it': {'positive': 'mitt eget ord:3', 'areas': '0580 Linköping', 'reserveAreas': '0581 Norrköping'}},
           'seen': {'99': {'hash': 'h', 'ts': 1}}, 'lastSearch': {}, 'fav': {}, 'applied': {'77': {'snap': {'id': '77', 'headline': 'Gammalt sökt jobb', 'employer': 'X', 'municipality': 'Linköping', 'track': 'it'}, 'date': '2026-11-02', 'ts': 1}}}
    ctx2 = b.new_context(); pg2 = ctx2.new_page()
    pg2.add_init_script("localStorage.setItem('jobbmatchning.v1', " + json.dumps(json.dumps(old)) + ")")
    pg2.goto(APP)
    assert pg2.locator('#tab-it').count() == 1 and pg2.locator('#tab-ideell').count() == 1 and pg2.locator('#tab-admin').count() == 1
    pg2.click('#tab-it'); pg2.click('#btn-settings'); pg2.wait_for_selector('#settings.open')
    assert 'mitt eget ord:3' in pg2.input_value('#settings textarea[data-key=positive]')
    assert pg2.input_value('#settings input[data-global=minScore]') == '2'
    pg2.click('#tab-applied'); assert 'Gammalt sökt jobb' in pg2.inner_text('#results')
    print('Överföring från version 1: ok')
    b.close()
