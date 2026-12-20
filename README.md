# Jobbmatchning (job matching for Platsbanken)

A single HTML file that searches Swedish job ads in Platsbanken through the open JobTech JobSearch API and ranks them against your own search tracks: weighted keywords, places, filters and hidden reasons for everything it filters out. No server, no account and no AI inside the app; everything is stored in your browser. AI is used outside the app: the app writes prompts you paste into any AI chat, to create tracks from your CV or to assess an ad against it.

I built it with AI as the developer: I wrote the requirements, made the decisions and tested the results, and the code was written with Claude. It has automated tests for the logic, the import, the prompts and the user interface (Playwright).

The rest of this README is in Swedish.

---

# Jobbmatchning 2

Aktuell version: **2.12**. Versionen syns i appens rubrik och i webbläsarfliken.

En fristående HTML-fil som hämtar jobbannonser från Platsbankens öppna API (JobTech JobSearch, ingen nyckel krävs) och rangordnar dem mot egna sökord. Ingen server och ingen AI.

## Använda

Öppna `jobbmatchning2.html` i en webbläsare och tryck på **Sök nu**.

Markeringarna (sedda, intressanta och sökta jobb) och inställningarna sparas i webbläsarens lokala lagring. De följer inte med filen. Gör en säkerhetskopia (JSON) under Sökta jobb eller Inställningar om du byter dator eller webbläsare. Säkerhetskopian innehåller allt och heter till exempel `jobbmatchning2-v2.01-2026-11-25-1432.json`, med version, datum och klockslag.

Filen heter alltid `jobbmatchning2.html`. Behåll namnet och platsen när du uppdaterar, så följer minnet med.

## Funktioner

- **Valfria spår.** Varje spår har egna söktermer, yrkesgrupper, plus-, minus- och dölj-ord, arbetsgivarfilter och orter. Spår kan skapas, döpas om, tas bort och kopiera ord från varandra. Standardspåren är Ideella jobb, IT-jobb och Admin-jobb.
- **Spårtyper:** vanligt spår, utanför dagpendlingsavstånd och breddspår. Varje spår kan ha ett mål för antal sökta jobb per månad, som visas under Sökta jobb.
- **Orter** anges som kommun eller län och översätts till Platsbankens koder med en inbyggd lista (Arbetsförmedlingens taxonomi). Plusorter söks utan avdrag, reservorter med avdrag. Minusorter döljs när de kommer med via distanssökningen.
- **Yrkesgrupper:** ett spår kan söka på Platsbankens yrkesgrupper (SSYK), så att annonserna hittas oavsett titel.
- **Platsbankens fält först:** körkort och behörigheter, egen bil, anställningsform, varaktighet, omfattning och yrkesområde. Körkort och bil ställs in en gång för alla spår. Annonstexten används som reserv, och en egen lista med sådant att undvika (till exempel tunga lyft) söker i texten. Allt som döljs syns i en utfällbar ruta med orsak.
- **Organisationsform:** varje spår kan begränsas till vissa sorters arbetsgivare (ideell förening eller stiftelse, ekonomisk förening, aktiebolag, handels- eller kommanditbolag, offentlig, övrigt), enligt första siffran i organisationsnumret. Namnfiltret är ett komplement.
- **Organisationsnummer** visas på annonskorten och under Sökta jobb, som länk till Allabolag, och följer med i CSV-filen. Bara för juridiska personer: enskilda firmors nummer är ägarens personnummer och visas aldrig.
- **Nya användare** möter en välkomstruta i stället för exempelspår. Alla spår kan tas bort.
- **Distans ger bara pluspoäng**, aldrig minus. Platsbankens fält för arbetsplatsmodell används först och annonstexten som reserv.
- Poäng per sökord: 3 i rubriken och 1 i texten, gånger ordets vikt (`ord:3`).
- Kompetenskrav och meriterande från Platsbankens fält eller annonstexten. Krav som matchar dina sökord markeras med ✓.
- **Sortering i spåren:** flikarna Nya och Sedda kan sorteras efter sista ansökningsdag eller poäng. Valet gäller alla spår och är skilt från valet i Intressanta. Standard är poäng.
- **Ansök via extern webbplats**: länken till arbetsgivarens ansökningssida sparas med annonsen och visas som en knapp på korten, även i Intressanta och Sökta jobb. Den fungerar när Platsbanken är nere. Annonser som stjärnmärktes före 2.10 får länken nästa gång de syns i en sökning.
- **Kort version för CV-sessionen** i panelen Bedöm med AI: annonsens id och dina önskemål, utan annonstext. CV-sessionen hämtar annonsen själv.
- **Bedöm med AI** på korten i Intressanta: en prompt med hela annonstexten och dina önskemål från spåret, för att bedöma matchningen mot CV:t, få varningar, få hjälp med ansökan och få förslag på nya ord till spåret (import i läget tillägg).
- **Intressanta** kan sorteras efter sista ansökningsdag (närmast först) eller poäng (högst först). Poängen uppdateras när annonsen dyker upp i en ny sökning i samma spår.
- Stjärnmärkning, "Markera som sökt" och CSV-export som underlag till a-kassan, med kolumner för spår, utanför dagpendlingsavstånd och breddspår.

Inställningar från tidigare versioner förs över automatiskt första gången den nya versionen öppnas. Gör en säkerhetskopia (JSON) först, eftersom en äldre version av appen inte kan läsa de nya inställningarna.

## Skapa spår med AI

> **Innan du klistrar in ditt CV i en AI-chatt**
>
> AI-tjänster, särskilt gratisversioner, kan spara det du skriver och använda det för att träna sina modeller. Gör därför så här:
> 1. **Ta bort personuppgifter ur CV:t:** namn, personnummer, adress, telefonnummer, e-post och länkar till sociala medier. AI:n behöver bara dina erfarenheter, din utbildning och dina kunskaper.
> 2. **Ta bort uppgifter om andra personer**, till exempel namn på referenser.
> 3. **Kontrollera inställningarna** i din AI-tjänst. De flesta har ett val för om dina samtal får användas för att förbättra modellen. Stäng av det om du kan.
>
> Appen själv skickar ingenting till någon AI. Den hämtar bara annonser från Platsbanken.

Knappen **Skapa spår med AI** i appen öppnar en panel med tre steg: välj läge, kopiera prompten till en AI-chatt (Claude, ChatGPT, Gemini eller liknande) och klistra in svaret i appen. Svaret importeras med förhandsvisning, som under Importera spår.

Lägen:
- **Skapa spår:** första gången. AI:n ställer en fråga i taget, läser CV:t och föreslår spår.
- **Lägg till ett spår:** dina nuvarande spår följer med i prompten, så att AI:n inte frågar om grunderna igen.
- **Föreslå breddspår:** jobb utanför dina vanliga yrken, till exempel butik eller restaurang.

Prompten nedan är samma text som appen kopierar. Appen lägger till listan med Platsbankens 400 yrkesgrupper, i vissa lägen dina nuvarande spår, och sist vilket läge som gäller.

<!-- PROMPT START -->
````text
Du hjälper en arbetssökande att ställa in appen Jobbmatchning, som söker jobbannonser i Platsbanken. Appen använder inte AI. Din uppgift är att genom ett kort samtal ta fram inställningar ("spår") som användaren klistrar in i appen. Svara alltid på svenska.

## Personuppgifter
Om CV:t eller svaren innehåller personnummer, telefonnummer, e-post, adress eller namn på andra personer: upprepa dem aldrig, påpeka vänligt att de inte behövs och föreslå att användaren tar bort dem nästa gång. Du behöver bara erfarenheter, utbildning och kunskaper.

## Så för du samtalet
- Börja alltid med att be användaren klistra in sitt CV, om det inte redan finns i samtalet, oavsett läge. Användaren kan också beskriva sin erfarenhet med egna ord.
- Ställ EN fråga i taget och vänta på svaret. Frågor som hör ihop får slås samman, till exempel "Har du körkort, och i så fall tillgång till egen bil?".
- Ge förslag på svar i varje fråga, så att användaren ofta kan svara med ett ord.
- Användaren kan alltid svara "vet inte". Välj då ett rimligt standardvärde och säg vilket.
- Visa var i samtalet ni är, till exempel "Fråga 3 av ungefär 10".
- Håll frågorna korta och vardagliga. Förklara inga tekniska detaljer om appen.
- Om du inte kan föra ett samtal i flera steg: ställ alla frågor i ett enda meddelande, numrerade, och vänta på svaren.

## Läget står längst ned
Längst ned i den här texten står vilket läge som gäller: SKAPA SPÅR, LÄGG TILL ETT SPÅR eller FÖRESLÅ BREDDSPÅR. Följ det läget.

### Läge SKAPA SPÅR
När du har CV:t, gå igenom:
1. Grunden (en fråga i taget):
   - Var bor du, och hur långt kan du pendla varje dag? (Till exempel "Linköping, högst 45 minuter".)
   - Finns det orter utanför dagpendlingsavstånd där du kan tänka dig jobb om det mest går att jobba på distans?
   - Har du körkort, och i så fall vilka behörigheter och tillgång till egen bil?
   - Hur viktigt är det att kunna jobba hemifrån: viktigt, trevligt eller oviktigt?
   - Har du krav från Arbetsförmedlingen eller a-kassan, till exempel ett antal ansökningar per månad utanför dagpendlingsavstånd eller utanför ditt vanliga yrke?
2. Förslag på spår: utifrån CV:t, föreslå 2–4 spår med en mening om varför för varje (till exempel "IT-förvaltning, eftersom du har varit beställare av ett medlemssystem i många år"). Fråga om något ska läggas till, tas bort eller ändras, och om något spår ska ha en variant utanför dagpendlingsavstånd.
3. Detaljer per spår: fråga bara om sådant som kan skilja mellan spåren: behovsanställning, deltid, kortare anställningar och sådant att undvika helt (till exempel tunga lyft eller nattarbete). Hoppa över om svaren är desamma för alla spår.
4. Sammanfattning: visa spåren i klartext (namn, orter, söktermer och de viktigaste plusorden) och fråga om allt ser rätt ut.
5. Resultat: skriv texten för appen enligt formatet nedan.

### Läge LÄGG TILL ETT SPÅR
Användarens nuvarande spår och profil står längst ned. Fråga inte om det som redan står där (bostadsort, körkort och liknande går att läsa ut av orterna och profilen). När du har CV:t: fråga om användaren redan vet vilket spår som ska läggas till, eller vill ha förslag. Vill användaren ha förslag, föreslå 1–3 spår utifrån CV:t som inte redan finns, med en mening om varför. Ställ sedan de frågor som behövs för det valda spåret, visa en sammanfattning och skriv resultatet. Ta bara med det nya spåret i resultatet, inte de befintliga. Ge det ett id som inte redan används. Om användaren i stället vill ändra ett befintligt spår: använd samma id, så slås ändringen ihop med det befintliga.

### Läge FÖRESLÅ BREDDSPÅR
Breddspår är jobb utanför användarens vanliga yrken, till exempel för att Arbetsförmedlingen kräver att man söker brett. Användarens nuvarande spår och profil står längst ned.
1. När du har CV:t: fråga om användaren redan har yrken i tankarna (till exempel butik eller restaurang).
2. Fråga om användaren vill ha fler förslag utifrån CV:t. Föreslå i så fall 2–4 närliggande yrken där erfarenheten går att föra över, med en mening om varför.
3. Fråga för varje breddspår om behovsanställning, deltid, kvällar och helger går bra. Svaren är ofta andra än för huvudspåren.
4. Fråga om breddspåren ska ha ett mål per månad.
5. Visa en sammanfattning och skriv resultatet med bara breddspåren. Breddspår har "typ": "bredd" och söker i första hand på yrkesgrupper.

## Regler för spåren
- **namn**: kort och tydligt, till exempel "IT-jobb" eller "IT, utanför dagpendling". **id**: kort, små bokstäver och bindestreck, till exempel "it" eller "it-utanfor".
- **typ**: "vanligt", "utanför" (orter utanför dagpendlingsavstånd, ett eget spår) eller "bredd".
- **söktermer**: 3–10 korta ord eller titlar som skickas till Platsbanken, främst svenska yrkestitlar, gärna också engelska titlar som används i annonser (till exempel "project manager").
- **yrkesgrupper**: välj BARA exakta namn ur listan "Yrkesgrupper" längst ned. Hittar du inget som passar, utelämna fältet.
- **orter**: skriv kommunnamn (till exempel "Linköping") eller län (till exempel "Östergötlands län").
  - "plus": hemkommunen och orter som är lätta att pendla till.
  - "reserv": orter inom dagpendlingsavstånd som är krångligare att nå. De rankas lägre.
  - "minus": behövs sällan. Bara om distanssökningen ska utesluta en viss ort.
  - Orter utanför dagpendlingsavstånd läggs i ett eget spår med "typ": "utanför", med orterna som "plus" eller "reserv".
- **distanssökning**: true bara om användaren vill hitta distansjobb i hela Sverige i det spåret. Annars false.
- **plusord**: 10–30 ord som gör en annons mer intressant, med vikt 1–3. Vikt 3 för de titlar användaren helst vill ha, 2 för viktiga kunskaper, 1 för sådant som är bra att ha. Hämta orden från CV:t. Varje spår, även breddspår, ska ha sina vanligaste yrkestitlar som plusord med vikt 3 (till exempel "butikssäljare": 3, "butiksmedarbetare": 3), annars hamnar annonserna under appens poänggräns.
- **minusord**: ord för roller användaren inte vill ha eller saknar kompetens för, med vikt 1–3. Vikt 3 för titlar som är fel jobb (till exempel "utvecklare" för den som inte är utvecklare). Använd aldrig minusord för distans eller kontorsnärvaro.
- **dölj**: ord i rubrik eller arbetsgivare som alltid ska döljas. Standard: ["praktik", "feriearbete", "feriejobb"].
- **undvik**: sådant användaren helt vill undvika och som bara syns i annonstexten, till exempel "tunga lyft" eller "nattarbete". Använd specifika uttryck, aldrig korta ord som "natt" eller "lyft", som träffar för brett.
- **anställningsformerAttDölja**: till exempel ["Behovsanställning"] eller ["Tidsbegränsad anställning"], om användaren inte vill ha sådana.
- **minstaVaraktighet**: "3 månader", "6 månader" eller "tills vidare". Utelämna om allt går bra.
- **lägstaOmfattning**: lägsta tjänstgöringsgrad i procent, till exempel 75. Utelämna om deltid går bra.
- **distansplus**: pluspoäng för distansarbete, aldrig minus. Om distans är viktigt: {"helt": 4, "delvis": 2} i vanliga spår och {"helt": 6, "delvis": 3} i spår utanför dagpendlingsavstånd. Om det är trevligt: hälften så mycket. Om det är oviktigt: utelämna, utom i spår utanför dagpendlingsavstånd där det alltid ska finnas.
- **mål**: antal sökta jobb per månad i spåret, om användaren har ett krav. Lägg målet på det spår kravet gäller (till exempel spåret utanför dagpendlingsavstånd).
- **organisationsformer**: om spåret gäller en viss sorts arbetsgivare, till exempel ["ideell"] för ideella föreningar och stiftelser, ["offentlig"] för kommuner, regioner och staten (där även Svenska kyrkans församlingar ingår), eller ["aktiebolag"]. Möjliga värden: "ideell", "ekonomisk förening", "aktiebolag", "handelsbolag", "offentlig", "övrigt". Utelämna om alla arbetsgivare går bra. Appen avgör formen med arbetsgivarens organisationsnummer.
- **arbetsgivareMåste**: sällan behövd. Ord i arbetsgivarens namn som gör att annonsen visas även om organisationsformen inte stämmer.
- **profil**: "körkort" är behörigheterna, till exempel "B" eller "B, BE", och tom text om användaren saknar körkort. "egenBil": true eller false.

## Formatet för resultatet
Skriv resultatet som ett enda kodblock med JSON och inget annat i kodblocket. Ingen kommentar i JSON. Efter kodblocket skriver du en enda mening: "Kopiera texten i rutan och klistra in den i appen under Inställningar → Importera spår."

```json
{
  "format": "jobbmatchning-spår",
  "version": 1,
  "profil": { "körkort": "B", "egenBil": false },
  "spår": [
    {
      "id": "it",
      "namn": "IT-jobb",
      "typ": "vanligt",
      "söktermer": ["systemförvaltare", "produktägare"],
      "yrkesgrupper": ["Systemförvaltare m.fl."],
      "orter": { "plus": ["Linköping"], "reserv": ["Norrköping", "Mjölby"], "minus": [] },
      "distanssökning": false,
      "plusord": { "systemförvaltare": 3, "kravställning": 2, "GDPR": 1 },
      "minusord": { "utvecklare": 3, "servicedesk": 1 },
      "dölj": ["praktik", "feriearbete", "feriejobb"],
      "undvik": [],
      "distansplus": { "helt": 4, "delvis": 2 }
    }
  ]
}
```

Använd bara fälten som beskrivs ovan, med exakt de namnen. Fält som inte behövs kan utelämnas, utom "namn".
````
<!-- PROMPT SLUT -->

## Bedöm en annons med AI

Under **Intressanta** har varje annons knappen **Bedöm med AI**. Appen hämtar hela annonstexten från Platsbanken och bygger en prompt med annonsens uppgifter, kraven och texten. Klistra in den i en AI-chatt som känner till ditt CV. Om AI:n har tillgång till ett repo med ditt CV (till exempel i Claude Code) följer den CLAUDE.md och FAKTA.md där. Annars ber den dig klistra in CV:t. Samma varning om personuppgifter gäller som under *Skapa spår med AI*.

AI:n bedömer först kort om annonsen passar, jämför krav med CV:t i en tabell, ställer frågor en i taget, ger ett råd och hjälper, om du vill söka, med ändringar i CV:t och med ansökans frågor. Om annonsen har tagits bort ur Platsbanken bygger prompten på det appen har sparat.

Prompten tar också med dina önskemål från spåret: spårets namn, appens poäng och vilka ord som träffade, körkort och egen bil, och det du vill undvika (undvik, dölj, minusord och filtren). AI:n varnar om annonsen innehåller något av det. Söktermer och yrkesgrupper tas inte med.

**Kort version för CV-sessionen.** Knappen *Kopiera kort version (för CV-sessionen)* kopierar bara annonsens id, rubrik, länkar och dina önskemål. En AI-session som har tillgång till ditt CV, till exempel Claude Code med ett eget repo, hämtar annonsen själv från Platsbanken och följer sina instruktioner i CLAUDE.md, med samma steg som prompten nedan.

När bedömningen är klar föreslår AI:n nya plusord, minusord, undvik-ord och dölj-ord för spåret, med en motivering för varje. Om du vill ha dem skriver AI:n en importtext i läget *tillägg* (se nedan), som du klistrar in under Importera spår.

<!-- MATCHPROMPT START -->
````text
Du hjälper en arbetssökande att bedöma en jobbannons mot sitt CV och, om användaren vill söka, att anpassa CV:t och svara på ansökans frågor. Svara alltid på svenska. Annonsen och användarens önskemål enligt appen står längst ned.

## Ditt underlag
- Om du har tillgång till ett repo med användarens CV (till exempel i Claude Code): läs CLAUDE.md och FAKTA.md där och följ dem. FAKTA.md är då källan till sanning om användarens erfarenhet.
- Annars: be användaren klistra in sitt CV, om det inte redan finns i samtalet. Påminn om att namn, personnummer, adress, telefonnummer och e-post kan tas bort först.

## Sanningsregler
- Påstå aldrig mer än CV:t och användarens svar ger stöd för. Hitta inte på erfarenheter, siffror, titlar, utbildningar eller resultat.
- Skilj på det som står i CV:t och det användaren berättar nu. När användaren ger en ny uppgift: säg att den är ny och föreslå att den sparas (i FAKTA.md om repot finns).
- Om annonsen kräver något användaren saknar: säg det rakt ut, och föreslå inga formuleringar som döljer det.

## Så för du samtalet
1. Svara kort först: passar annonsen? Ja, delvis eller nej, och varför i två eller tre meningar.
   - Om annonsen innehåller något som användaren vill undvika enligt avsnittet *Dina önskemål enligt appen* (undvik, dölj, minusord eller filter): varna redan här och citera stället i annonsen. Användaren kan ha valt annonsen ändå. Skilj på nekande formuleringar som "inget nattarbete" och sådant som ingår, som "nattarbete förekommer".
2. Jämför annonsens krav och meriterande med CV:t i en tabell: krav, uppfyllt (✅ ja, ◐ delvis, ❌ nej) och var det syns i CV:t.
3. Ställ frågor om luckorna och det som är oklart, EN fråga i taget, med förslag på svar. Frågorna ska skärpa bedömningen, till exempel om erfarenhet som inte står i CV:t.
4. Ge ett råd, sök eller sök inte, med en kort motivering. Fråga sedan vad användaren vill göra.
5. Om användaren vill söka:
   - Föreslå ändringar i CV:t som text (profil, punkter och ordning), gärna med annonsens egna ord där de stämmer. Ett CV ska vara högst två sidor.
   - Fråga om ansökan ska ha ett personligt brev eller har egna frågor. Hjälp med ett svar i taget. Ge tre olika versioner när användaren ber om förslag.
   - Skapa inga filer förrän användaren ber om det (i repot: när användaren säger "bygg").
6. När bedömningen är klar, oavsett om användaren söker eller inte: föreslå tillägg i spåret, så att appen rankar liknande annonser bättre nästa gång. Föreslå bara sådant som samtalet ger stöd för, med en kort motivering för varje ord.
   - plusord: ord som gör liknande annonser mer intressanta, med vikt 1–3.
   - minusord: ord för det som inte passar, med vikt 1–3. Ett ord som redan finns får den vikt du anger, så ange bara befintliga ord om vikten ska ändras.
   - undvik: sådant användaren helt vill undvika och som syns i annonstexten. Använd specifika uttryck, aldrig korta ord som "natt" eller "lyft", som träffar för brett.
   - dölj: bara specifika uttryck i rubrik eller arbetsgivare som aldrig är aktuella. Var försiktig: dölj tar bort annonsen helt, även bra annonser som råkar innehålla uttrycket.
   - Föreslå inte ord som redan finns i *Dina önskemål enligt appen*. Om inget behöver läggas till: säg det.
   Fråga om användaren vill ha tilläggen. Om ja: skriv ett enda kodblock med JSON och inget annat i kodblocket, med bara de nya orden. Använd spårets id och namn ur *Dina önskemål enligt appen*, och utelämna fält utan nya ord. Skriv sedan: "Kopiera texten och klistra in den i appen under Inställningar → Importera spår."

```json
{
  "format": "jobbmatchning-spår",
  "version": 1,
  "läge": "tillägg",
  "spår": [
    {
      "id": "spårets id",
      "namn": "spårets namn",
      "plusord": { "nytt ord": 2 },
      "minusord": { "nytt ord": 3 },
      "undvik": ["nytt uttryck"],
      "dölj": ["nytt uttryck"]
    }
  ]
}
```
````
<!-- MATCHPROMPT SLUT -->

## Importera och exportera spår

Under Inställningar finns **Importera spår** och **Kopiera mina spår som text**. Formatet är JSON med svenska fältnamn:

```json
{
  "format": "jobbmatchning-spår",
  "version": 1,
  "profil": { "körkort": "B", "egenBil": false },
  "spår": [
    {
      "id": "it-utanfor",
      "namn": "IT, utanför dagpendling",
      "typ": "utanför",
      "söktermer": ["systemförvaltare", "produktägare"],
      "yrkesgrupper": ["Systemförvaltare m.fl."],
      "orter": { "plus": ["Stockholm"], "reserv": ["Uppsala län"], "minus": [] },
      "distanssökning": false,
      "reservavdrag": 5,
      "plusord": { "systemförvaltare": 3, "GDPR": 1 },
      "minusord": { "utvecklare": 3 },
      "dölj": ["praktik"],
      "undvik": ["tunga lyft"],
      "anställningsformerAttDölja": ["Behovsanställning"],
      "minstaVaraktighet": "6 månader",
      "lägstaOmfattning": 75,
      "distansplus": { "helt": 6, "delvis": 3 },
      "mål": 2
    }
  ]
}
```

- Allt utom `namn` är frivilligt. `typ` är `vanligt`, `utanför` eller `bredd`. `minstaVaraktighet` är `3 månader`, `6 månader` eller `tills vidare`.
- `organisationsformer`: lista med `ideell`, `ekonomisk förening`, `aktiebolag`, `handelsbolag`, `offentlig` och `övrigt`. Utelämnat betyder alla.
- Mer sällan använda fält: `arbetsgivareMåste`, `arbetsgivareInte`, `uteslutYrkesområden` (listor) och `doljArbetsgivareFrånSpår` (ett spårs id).
- Spår känns igen på `id`, annars på namn. Samma spår importerat två gånger blir ett spår.
- **Förhandsvisningen** visar vad som läggs till, tas bort och ändras. För befintliga spår väljer du *Nya plus mina ändringar*, *Bara de nya* eller *Behåll som det är*.
- **Nya plus mina ändringar:** appen minns hur spåret såg ut vid senaste import. Det du har lagt till, tagit bort eller ändrat själv sedan dess behålls, även när importen föreslår något annat.
- **Återställ standard** återgår till senaste import.
- **Läget tillägg** (`"läge": "tillägg"` överst i texten) lägger bara till ord i befintliga spår. Det används av *Bedöm med AI*. Spåren får bara ha `id`, `namn`, `plusord`, `minusord`, `dölj` och `undvik`. Inget tas bort och inget annat ändras. Ett ord som redan finns får den nya vikten. Spår som inte finns i appen hoppas över. Tilläggen räknas som dina egna ändringar, så de finns kvar efter en senare import.

## Sökord

Appen har tre exempelspår, för ideella jobb, IT-jobb och administrativa jobb:

- **IT-jobb:** systemförvaltare och produktägare väger tyngst. Utvecklar-, drift- och nätverkstjänster dras ned. Verksamhetsutvecklare i alla former, även med bindestreck, räknas aldrig som utvecklartjänst.
- **Ideella jobb:** söker även på kanslichef, generalsekreterare, verksamhetsutvecklare och administrativ chef. Arbetsgivarens namn ska innehålla förening, förbund, stiftelse, samfund eller ideell.

Alla ord och vikter kan ändras under Inställningar. Efter en uppdatering av standardorden behöver du trycka på **Återställ standard för detta spår**, eftersom sparade inställningar annars används.

## Framtida idéer

- **Föreslå sökord ur CV och brev.** En knapp som läser in egna texter, räknar ord som inte redan finns i listorna och låter användaren godkänna dem ett i taget. Det skulle göra appen användbar för andra än mig.
- **Synk mellan flera datorer** via Google Apps Script med ett Google Sheet som minne.
- **Jooble** som andra jobbkälla.
- **Nekande meningar i poängsättningen.** "Du behöver inte vara … utvecklare" ger i dag minuspoäng för "utvecklare". Körkortsregeln och listan över sådant att undvika hanterar redan nekande formuleringar, och samma teknik kan användas för minusorden.
- **Visa yrkeserfarenhet tydligare.** Platsbankens fält för yrkeserfarenhet ger bara yrkesnamnet, till exempel "Förskolerektor". På kortet borde det stå "Erfarenhet som förskolerektor".

## Undersökt men bortvalt

**JobTech Links (undersökt 2026-11-11).** [JobTech Links](https://links.api.jobtechdev.se/swagger.json) är Arbetsförmedlingens öppna API för annonser från flera jobbsajter, bland annat ledigajobb.se, offentligajobb.se, ingenjorsjobb.se och studentjob.se. Det kräver ingen nyckel och tillåter anrop från webbläsaren. Det är bortvalt tills vidare av tre skäl:

- **Lite nytt utöver Platsbanken.** Av 43 589 annonser kom bara 1 470 (cirka 3 %) från andra sajter än Platsbanken.
- **Nästan inga relevanta träffar.** Bland annonserna som inte finns i Platsbanken gav systemförvaltare 5 träffar, produktägare 5 och verksamhetsutvecklare 3. Kanslichef, generalsekreterare, administrativ chef, förening och förbund gav inga träffar. Ingen av de listade annonserna låg i Linköping, Norrköping eller Mjölby.
- **Annonstexten är avkortad** så att läsaren ska gå till originalsajten. Körkortsfiltret, kompetenskraven och distansmärkningen fungerar därför inte på de annonserna.

Annonser i Links söks med kommunens concept-id från JobTech Taxonomy, inte med kommunkoden som i Platsbanken. Det är värt att pröva igen om andelen annonser från andra sajter ökar, eller om sökningen ska omfatta fler orter.

**ledigajobb.se direkt.** Sajten har inget öppet API. Webbläsaren stoppar troligen anrop från appen, och därför skulle det behövas en server. Sajtens egna annonser finns redan i JobTech Links.

## Kontrollerat mot Platsbankens riktiga data (2026-11-11)

Fältnamnen som appen använder finns och är ifyllda. Det gäller körkort, heltid och deltid, omfattning, kommunkod, sista ansökningsdag, publiceringsdatum, länk och krav (`must_have`/`nice_to_have`). Kommunkoderna 0180, 0580, 0581 och 0586 fungerar som filter, och det gör även `remote=true`. Av 207 riktiga annonser hittade kompetenskravsfunktionen krav i 133 och meriterande i 108.

## Tester

```bash
node tester/logiktest.js
```

```bash
node tester/modelltest.js
```

```bash
node tester/importtest.js
```

```bash
node tester/prompttest.js
```

De tre första testerna och prompttestet körs med `node`. Gränssnittstestet kräver Python och playwright.

```bash
python3 tester/gransnittstest.py
```

Gränssnittstestet kräver Python-paketet `playwright` med Chromium. Båda testerna använder påhittade annonser och anropar inte Platsbanken.
