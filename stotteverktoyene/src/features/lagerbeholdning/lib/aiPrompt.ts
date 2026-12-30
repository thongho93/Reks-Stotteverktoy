// Prompt til en ekstern AI-chat: én felles kundetekst for flere preparater som er dekket til ulike
// datoer, eller som skal ha hver sin standardtekst. Prompten inneholder bare preparatnavn, måned og standardteksten, aldri uttak eller
// opplysninger om kunden. Navnet til den som svarer (XX) legges heller ikke inn her: AI-chatten spør
// om det første gang og husker det selv.
import { removeCompanyName } from "../../standardtekster/utils/content";
import {
  getOptionalGroupIndicesWithDosering,
  replaceDenDeTokenByCount,
  replaceKlokkeslettDagTokens,
  replaceMedisineneTokenByCount,
  replaceOptionalGroups,
  replaceVareTokenByCount,
  templateHasKlokkeslettDagToken,
} from "../../standardtekster/utils/preparat";

export type PromptPreparat = { navn: string; dekketTil: Date };
/** Preparatene som skal ha samme standardtekst. */
export type PromptGruppe = { mal: string; preparater: PromptPreparat[] };

/** «mars 2027», samme form som DATO får i standardtekstene. */
export const maanedOgAar = (d: Date): string =>
  d.toLocaleDateString("nb-NO", { month: "long", year: "numeric" });

// Felter som ikke fylles ut her. De skal stå urørt i svaret, så de er lette å finne etterpå.
const UTFYLLES_SENERE_RE = /\b(?:KLOKKESLETT_DAG|DOSERING\d*|FORMULERING\d*|TALL\d*|PAKKE|VIRKESTOFF|FRITEKST\d*)\b/g;

/**
 * Gjør malen klar for prompten: doseringen tas ut (én felles dosering stemmer ikke for flere
 * preparater, samme regel som i Standardtekster), og ord som varen/varene får riktig tall.
 */
export function klargjorMal(mal: string, antall: number): string {
  const medDosering = new Set(getOptionalGroupIndicesWithDosering(mal));
  let tekst = replaceOptionalGroups(mal ?? "", (i) => medDosering.has(i));
  tekst = removeCompanyName(tekst);
  tekst = replaceVareTokenByCount(tekst, antall);
  tekst = replaceDenDeTokenByCount(tekst, antall);
  tekst = replaceMedisineneTokenByCount(tekst, antall);
  return tekst
    .replace(/\{\{\s*PREPARAT\d*\s*\}\}|\bPREPARAT\d*\b/g, "PREPARAT")
    .replace(/\{\{\s*DATO(?:_MND)?\s*\}\}|\bDATO(?:_MND)?\b/g, "DATO")
    .replace(/[ \t]+$/gm, "")
    .trim();
}

/** Feltene i malen som må fylles ut for hånd etterpå, f.eks. KLOKKESLETT_DAG. */
export const utfyllesSenere = (klarMal: string): string[] => [...new Set(klarMal.match(UTFYLLES_SENERE_RE) ?? [])];

// Noen standardtekster ber om svar innen en frist, andre sier at meldingen ikke kan besvares.
const BER_OM_SVAR_RE = /\bKLOKKESLETT_DAG\b|\bsvar(?:e)?(?: oss)? innen\b/i;
const KAN_IKKE_SVARE_RE = /\bikke (?:svare på denne|besvares)/i;

/** Sant når noen av tekstene ber kunden svare, mens andre sier at det ikke går. */
export const blanderSvarOgInfo = (maler: string[]): boolean =>
  maler.some((m) => BER_OM_SVAR_RE.test(m)) && maler.some((m) => KAN_IKKE_SVARE_RE.test(m));

// Samme navn og måned (f.eks. to pakningsstørrelser) trenger bare én linje.
const preparatlinjer = (preparater: PromptPreparat[]): string[] => [
  ...new Set(
    [...preparater]
      .sort((a, b) => a.dekketTil.getTime() - b.dekketTil.getTime())
      .map((p) => `- ${p.navn}: til omtrent ${maanedOgAar(p.dekketTil)}`),
  ),
];

/**
 * Én prompt for alle gruppene. Har preparatene ulike standardtekster, bes AI-chatten flette tekstene
 * til én melding der hvert preparat bare får det som står i sin egen tekst.
 * `svarfrist` settes inn for KLOKKESLETT_DAG, f.eks. «14 i dag» eller «i løpet av dagen».
 * Tom tekst når det er færre enn to ulike preparater; da trengs ingen felles tekst.
 */
export function lagFellesPrompt(grupper: PromptGruppe[], svarfrist = ""): string {
  const deler = grupper
    .map((g) => ({ mal: g.mal, linjer: preparatlinjer(g.preparater) }))
    .filter((g) => g.linjer.length > 0)
    .map((g) => {
      const klar = klargjorMal(g.mal, g.linjer.length);
      return { ...g, tekst: svarfrist ? replaceKlokkeslettDagTokens(klar, svarfrist) : klar };
    });
  if (new Set(deler.flatMap((d) => d.linjer)).size < 2) return "";

  const flere = deler.length > 1;
  const alleTekster = deler.map((d) => d.tekst).join("\n");
  const felter = utfyllesSenere(alleTekster);
  const harNavn = /\bXX\b/.test(alleTekster);
  const harSvarfrist = Boolean(svarfrist) && deler.some((d) => templateHasKlokkeslettDagToken(d.mal));
  const alleHarDato = deler.every((d) => /\bDATO\b/.test(d.tekst));
  const ingenHarDato = deler.every((d) => !/\bDATO\b/.test(d.tekst));

  const flettregler = [
    "Skriv én sammenhengende melding, ikke én melding per standardtekst. Ha bare én hilsen, én avslutning og én signatur.",
    "Hvert legemiddel skal bare få det som står i sin egen standardtekst. Ikke bland hva som fjernes, hva som reduseres, og hva kunden må svare på. Nevn legemidlene ved navn der det ellers kan misforstås hvilke det gjelder.",
    "Behold ordlyden i standardtekstene så langt det går. Står det samme i flere av dem, for eksempel om tre måneders bruk eller tilbakebetaling, skal det bare stå én gang.",
    ...(blanderSvarOgInfo(deler.map((d) => d.mal))
      ? [
          "Noen av standardtekstene ber om svar, andre sier at kunden ikke kan svare. Skriv først det som allerede er bestemt, og deretter det kunden må svare på. Skriv tydelig hvilke legemidler svaret og fristen gjelder, og ta ut setningen om at kunden ikke kan svare på meldingen.",
        ]
      : []),
    "Bytt ut PREPARAT og DATO med legemidlene og datoene som står over samme standardtekst, slik at hvert legemiddel står med sin egen dato." +
      (alleHarDato
        ? ""
        : " Nevner standardteksten ikke dato, så ta med at kunden har nok av legemidlet til omtrent datoen i listen."),
  ];
  const enTekstRegler = [
    "Behold ordlyden, avsnittene og rekkefølgen i standardteksten. Endre bare det som må til for at den passer for flere legemidler.",
    ingenHarDato
      ? "Bytt ut PREPARAT med legemidlene fra listen. Standardteksten nevner ikke dato, så ta med at kunden har nok av hvert legemiddel til omtrent datoen i listen."
      : "Bytt ut PREPARAT og DATO med legemidlene og datoene fra listen, slik at hvert legemiddel står med sin egen dato.",
  ];

  const regler = [
    ...(flere ? flettregler : enTekstRegler),
    flere
      ? "Er det ett eller to legemidler til samme standardtekst, skriv dem i en vanlig setning. Er det tre eller flere, bruk en kort liste med bindestrek."
      : "Er det to legemidler, skriv dem i en vanlig setning. Er det tre eller flere, bruk en kort liste med bindestrek.",
    `Skriv navn, styrke og dato nøyaktig som i ${flere ? "listene" : "listen"}, og ta med alle legemidlene.`,
    `Ikke legg til dosering, medisinske råd eller annet som ikke står i ${flere ? "standardtekstene eller listene" : "standardteksten eller listen"}.`,
    ...(harSvarfrist ? [`Behold svarfristen «${svarfrist}» akkurat slik den står.`] : []),
    ...(felter.length > 0
      ? [`La ${felter.map((f) => `«${f}»`).join(" og ")} stå uendret. Det fyller jeg ut selv.`]
      : []),
    `${harNavn ? "Når du har navnet mitt, svar" : "Svar"} bare med den ferdige teksten, som ren tekst uten fet skrift eller overskrifter.`,
  ];

  // Står før reglene, så AI-chatten avklarer navnet før den skriver teksten.
  const navn = harNavn
    ? [
        "Navnet mitt:",
        `«XX» i ${flere ? "standardtekstene" : "standardteksten"} er fornavnet mitt. Sjekk først om du har lagret det i minnet ditt fra før.`,
        "- Har du det: bytt ut «XX» med navnet, uten å spørre.",
        "- Har du det ikke: spør meg om fornavnet, og vent på svaret før du skriver teksten. Lagre det i minnet ditt som navnet jeg bruker i kundemeldinger, så du kan bruke det neste gang jeg limer inn en slik prompt. Ikke gjett på navnet.",
        "Navnet er det eneste du skal lagre i minnet fra denne samtalen.",
        "",
      ]
    : [];

  const innledning = flere
    ? [
        "Kunden har bestilt flere legemidler som skal behandles ulikt. Flett standardtekstene under til én melding.",
        "",
      ]
    : [
        "Kunden har nok av flere legemidler, men til ulike datoer. Lag én felles tekst for alle legemidlene ut fra standardteksten under.",
        "",
        "Legemidler, og hvor lenge kunden har nok:",
        ...deler[0].linjer,
        "",
      ];

  const standardtekster = flere
    ? deler.flatMap((d, i) => [
        "",
        `Standardtekst ${i + 1} gjelder disse legemidlene, med hvor lenge kunden har nok:`,
        ...d.linjer,
        '"""',
        d.tekst,
        '"""',
      ])
    : ["", "Standardtekst:", '"""', deler[0].tekst, '"""'];

  return [
    "Du hjelper en farmasøyt i et norsk nettapotek med en melding til en kunde.",
    "",
    ...innledning,
    ...navn,
    "Regler:",
    ...regler.map((r, i) => `${i + 1}. ${r}`),
    ...standardtekster,
  ].join("\n");
}
