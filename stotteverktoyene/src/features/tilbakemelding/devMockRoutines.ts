import type { RoutineVersion } from "./routineStore";

/** Tittelen på mock-rutinen som i dev later som om en kollega redigerer den. */
export const DEV_MOCK_PRESENCE_TITLE = "Varemottak";

/** Kun dev: oppdiktede eldre versjoner, så historikk-dialogen kan prøves uten Firestore. */
export function buildMockRoutineVersions(routineId: string, nowMs: number): RoutineVersion[] {
  const HOUR = 60 * 60 * 1000;
  const DAY = 24 * HOUR;
  const make = (n: number, ago: number, by: string, html: string): RoutineVersion => ({
    id: routineId + "-v" + n,
    title: "Eldre versjon " + n,
    content: html,
    updatedAtMs: nowMs - ago - HOUR,
    updatedByName: by,
    savedAtMs: nowMs - ago,
  });
  return [
    make(3, 2 * HOUR, "Ingrid", "<h1>Eksempel</h1><p>Nyeste eldre versjon: med <strong>én ekstra setning</strong> om kontroll.</p><ul><li>Punkt A</li><li>Punkt B</li></ul>"),
    make(2, 1 * DAY, "Kari", "<h1>Eksempel</h1><p>Forrige dags versjon, uten punktlisten.</p>"),
    make(1, 9 * DAY, "Ukjent bruker", "<p>Aller første utkast.</p>"),
  ];
}

// Kun dev: oppdiktede rutiner som vises når fake admin (VITE_DEV_ADMIN) er på og det ikke
// finnes noen Firebase-bruker. Ingenting her skrives til Firestore. Alt er oppdiktet og
// skal ikke leses som faglige eller interne instrukser.

export type DevMockRoutineDocument = {
  id: string;
  title: string;
  content: string;
  updatedAtMs: number;
  updatedByUid: string | null;
  updatedByName: string | null;
  parentId: string | null;
  emoji: string | null;
  order: number;
};

const HOUR = 3_600_000;
const DAY = 86_400_000;

/**
 * Bygger rutinene relativt til nå, så «Sist oppdatert» alltid ser fersk ut.
 * Rekkefølgen er viktig: undersider ligger rett etter forelderen, slik sidemenyen tegner dem.
 */
export function buildMockRoutineDocuments(now: number = Date.now()): DevMockRoutineDocument[] {
  const make = (
    id: string,
    title: string,
    content: string,
    opts: { parentId?: string; emoji?: string; by?: string; ago?: number } = {}
  ): DevMockRoutineDocument => ({
    id: `mock-rutine-${id}`,
    title,
    content,
    updatedAtMs: now - (opts.ago ?? DAY),
    updatedByUid: opts.by ? `mock-${opts.by.toLowerCase()}` : null,
    updatedByName: opts.by ?? null,
    parentId: opts.parentId ? `mock-rutine-${opts.parentId}` : null,
    emoji: opts.emoji ?? null,
    order: 0, // settes etter listeplassering under
  });

  const docs: DevMockRoutineDocument[] = [
    make(
      "velkommen",
      "Velkommen til rutinene",
      `<h1>Velkommen til rutinene</h1>
<p>Dette er <b>testdata</b> som bare vises i dev-miljøet. Her kan du prøve overskrifter, lister, farger og lenker uten at noe lagres.</p>
<h2>Slik bruker du siden</h2>
<ol><li>Velg en rutine i listen til venstre.</li><li>Bruk søkefeltet for å finne tittel eller innhold.</li><li>Trykk på <b>+</b> for å lage en ny fane, eller på menyen på en fane for flere valg.</li></ol>
<p>Se også <a href="https://example.no/intern-veiledning">intern veiledning (eksempellenke)</a>.</p>`,
      { emoji: "👋", by: "Ingrid", ago: 2 * HOUR }
    ),

    make(
      "resept",
      "Resepthåndtering",
      `<h1>Resepthåndtering</h1>
<p>Oversikt over hvordan en resept følges fra mottak til utlevering. Detaljene ligger i undersidene.</p>
<ul><li>Mottak av e-resept</li><li>Mengdejustering og generikabytte</li><li>Resepter med uklarheter</li></ul>
<p><span style="color: rgb(204, 0, 0)">Merk:</span> faglige vurderinger gjøres alltid av farmasøyt.</p>`,
      { emoji: "📋", by: "Silje", ago: 3 * DAY }
    ),
    make(
      "resept-mottak",
      "Mottak av e-resept",
      `<h2>Mottak av e-resept</h2>
<ol><li>Åpne resepten i ekspedisjonssystemet.</li><li>Kontroller at kunden og resepten stemmer.</li><li>Sjekk om det finnes merknader fra forskriver.</li><li>Send uklarheter videre til farmasøyt før ekspedering.</li></ol>
<p>Husk å notere avvik i kundehistorikken.</p>`,
      { parentId: "resept", by: "Silje", ago: 3 * DAY }
    ),
    make(
      "resept-generika",
      "Mengdejustering og generikabytte",
      `<h2>Mengdejustering og generikabytte</h2>
<p>Kunden skal få en kort og tydelig forklaring når pakningen eller preparatet er byttet.</p>
<ul><li>Forklar <b>hvorfor</b> det er byttet.</li><li>Pek på virkestoffet på pakningen.</li><li>Tilby å skrive ned hva som er byttet mot hva.</li></ul>`,
      { parentId: "resept", by: "Magnus", ago: 5 * DAY }
    ),
    make(
      "resept-uklar",
      "Resepter med uklarheter",
      `<h2>Resepter med uklarheter</h2>
<p>Kontakt forskriver når noe er uklart. Dokumenter hvem du snakket med og hva som ble avtalt.</p>`,
      { parentId: "resept", by: "Silje", ago: 9 * DAY }
    ),

    make(
      "restordre",
      "Restordre og leveringsproblemer",
      `<h1>Restordre og leveringsproblemer</h1>
<p>Når en vare ikke kan leveres som planlagt:</p>
<ol><li>Sjekk leveringsstatus hos grossist.</li><li>Finn eventuelle likeverdige alternativer.</li><li>Gi kunden beskjed så tidlig som mulig.</li><li>Noter forventet leveringsdato i ordren.</li></ol>
<p><b>Tips:</b> bruk standardtekstene for restordre, så får kundene lik informasjon.</p>`,
      { emoji: "📦", by: "Nora", ago: 6 * HOUR }
    ),

    make(
      "lager",
      "Lagerrutiner",
      `<h1>Lagerrutiner</h1>
<p>Daglige og ukentlige oppgaver på lageret.</p>
<ul><li>Varemottak</li><li>Utgåtte varer og kassasjon</li><li>Temperaturkontroll</li></ul>`,
      { emoji: "🗃️", by: "Magnus", ago: 2 * DAY }
    ),
    make(
      "lager-mottak",
      "Varemottak",
      `<h2>Varemottak</h2>
<ol><li>Kontroller at antall og varenummer stemmer med følgeseddelen.</li><li>Se etter skader på pakker og forsegling.</li><li>Registrer mottaket samme dag.</li><li>Sett kjølevarer i kjøleskap umiddelbart.</li></ol>`,
      { parentId: "lager", by: "Magnus", ago: 2 * DAY }
    ),
    make(
      "lager-kassasjon",
      "Utgåtte varer og kassasjon",
      `<h2>Utgåtte varer og kassasjon</h2>
<p>Gå gjennom hyllene første mandag i måneden og trekk ut varer som utløper innen tre måneder.</p>
<ul><li>Merk varene og flytt dem til egen hylle.</li><li>Registrer kassasjon i lagersystemet.</li><li>Legemidler leveres til forsvarlig destruksjon.</li></ul>`,
      { parentId: "lager", by: "Camilla", ago: 12 * DAY }
    ),
    make(
      "lager-temp",
      "Temperaturkontroll",
      `<h2>Temperaturkontroll</h2>
<p>Les av og logg temperaturen i kjøleskapet hver morgen. Avvik meldes til vakthavende farmasøyt <b>med en gang</b>.</p>`,
      { parentId: "lager", by: "Magnus", ago: 20 * DAY }
    ),

    make(
      "kunde",
      "Kundehenvendelser",
      `<h1>Kundehenvendelser</h1>
<p>Felles retningslinjer for tone og oppfølging av kunder på telefon, chat og e-post.</p>
<ul><li>Svar innen én virkedag.</li><li>Bruk et enkelt og vennlig språk.</li><li>Ikke be kunder oppgi mer personlig informasjon enn nødvendig.</li></ul>`,
      { emoji: "💬", by: "Jonas", ago: 4 * DAY }
    ),
    make(
      "kunde-reklamasjon",
      "Reklamasjon",
      `<h2>Reklamasjon</h2>
<ol><li>Noter varenummer, batchnummer og hva reklamasjonen gjelder.</li><li>Be om bilde ved synlige feil.</li><li>Send saken til kvalitetsansvarlig.</li><li>Gi kunden beskjed om hva som skjer videre.</li></ol>`,
      { parentId: "kunde", by: "Jonas", ago: 7 * DAY }
    ),

    make(
      "nyansatt",
      "Nye medarbeidere",
      `<h1>Nye medarbeidere</h1>
<p>Sjekkliste for første uke:</p>
<ol><li>Gjennomgå sikkerhet og personvern (GDPR).</li><li>Få tilgang til nødvendige systemer.</li><li>Følg en erfaren kollega på minst to vakter.</li><li>Les gjennom rutinene på denne siden.</li></ol>
<p><span style="color: rgb(21, 101, 192)">Spør gjerne</span> når du lurer på noe. Det finnes ingen dumme spørsmål.</p>`,
      { emoji: "🎓", by: "Ingrid", ago: 15 * DAY }
    ),

    make(
      "handbok",
      "Håndbok for vakten (lang rutine)",
      `<h1>Håndbok for vakten</h1>
<p>Lang testrutine med flere overskrifter, brukt til å prøve innholdsfortegnelsen.</p>
<h2>Åpning</h2>
<p>Dette er avsnitt 1 med fyllstoff som bare finnes for å få siden til å bli lang nok til å teste innholdsfortegnelsen og rulling i lesemodus.</p>\n<p>Dette er avsnitt 2 med fyllstoff som bare finnes for å få siden til å bli lang nok til å teste innholdsfortegnelsen og rulling i lesemodus.</p>\n<p>Dette er avsnitt 3 med fyllstoff som bare finnes for å få siden til å bli lang nok til å teste innholdsfortegnelsen og rulling i lesemodus.</p>\n<p>Dette er avsnitt 4 med fyllstoff som bare finnes for å få siden til å bli lang nok til å teste innholdsfortegnelsen og rulling i lesemodus.</p>\n<p>Dette er avsnitt 5 med fyllstoff som bare finnes for å få siden til å bli lang nok til å teste innholdsfortegnelsen og rulling i lesemodus.</p>\n<p>Dette er avsnitt 6 med fyllstoff som bare finnes for å få siden til å bli lang nok til å teste innholdsfortegnelsen og rulling i lesemodus.</p>
<h2>Gjennom dagen</h2>
<p>Dette er avsnitt 1 med fyllstoff som bare finnes for å få siden til å bli lang nok til å teste innholdsfortegnelsen og rulling i lesemodus.</p>\n<p>Dette er avsnitt 2 med fyllstoff som bare finnes for å få siden til å bli lang nok til å teste innholdsfortegnelsen og rulling i lesemodus.</p>\n<p>Dette er avsnitt 3 med fyllstoff som bare finnes for å få siden til å bli lang nok til å teste innholdsfortegnelsen og rulling i lesemodus.</p>\n<p>Dette er avsnitt 4 med fyllstoff som bare finnes for å få siden til å bli lang nok til å teste innholdsfortegnelsen og rulling i lesemodus.</p>\n<p>Dette er avsnitt 5 med fyllstoff som bare finnes for å få siden til å bli lang nok til å teste innholdsfortegnelsen og rulling i lesemodus.</p>\n<p>Dette er avsnitt 6 med fyllstoff som bare finnes for å få siden til å bli lang nok til å teste innholdsfortegnelsen og rulling i lesemodus.</p>
<h2>Stenging</h2>
<p>Dette er avsnitt 1 med fyllstoff som bare finnes for å få siden til å bli lang nok til å teste innholdsfortegnelsen og rulling i lesemodus.</p>\n<p>Dette er avsnitt 2 med fyllstoff som bare finnes for å få siden til å bli lang nok til å teste innholdsfortegnelsen og rulling i lesemodus.</p>\n<p>Dette er avsnitt 3 med fyllstoff som bare finnes for å få siden til å bli lang nok til å teste innholdsfortegnelsen og rulling i lesemodus.</p>\n<p>Dette er avsnitt 4 med fyllstoff som bare finnes for å få siden til å bli lang nok til å teste innholdsfortegnelsen og rulling i lesemodus.</p>\n<p>Dette er avsnitt 5 med fyllstoff som bare finnes for å få siden til å bli lang nok til å teste innholdsfortegnelsen og rulling i lesemodus.</p>\n<p>Dette er avsnitt 6 med fyllstoff som bare finnes for å få siden til å bli lang nok til å teste innholdsfortegnelsen og rulling i lesemodus.</p>
<h2>Ved avvik</h2>
<p>Meld avvik til vakthavende farmasøyt så snart som mulig.</p>`,
      { emoji: "📖", by: "Ingrid", ago: 8 * DAY }
    ),

    make("tom", "Tom fane (test av plassholder)", "", { emoji: "📝", ago: 30 * DAY }),
  ];

  return docs.map((item, index) => ({ ...item, order: (index + 1) * 1000 }));
}
