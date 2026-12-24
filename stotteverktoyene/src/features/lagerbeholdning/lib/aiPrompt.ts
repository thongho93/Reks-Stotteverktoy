// Prompt til en ekstern AI-chat: én felles kundetekst for flere preparater som er dekket til ulike
// datoer. Prompten inneholder bare preparatnavn, måned og standardteksten, aldri uttak eller
// opplysninger om kunden. Navnet til den som svarer (XX) legges heller ikke inn her: AI-chatten spør
// om det første gang og husker det selv.
import { removeCompanyName } from "../../standardtekster/utils/content";
import {
  getOptionalGroupIndicesWithDosering,
  replaceDenDeTokenByCount,
  replaceMedisineneTokenByCount,
  replaceOptionalGroups,
  replaceVareTokenByCount,
} from "../../standardtekster/utils/preparat";

export type PromptPreparat = { navn: string; dekketTil: Date };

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

/** Tom tekst når det er færre enn to ulike preparater; da trengs ingen felles tekst. */
export function lagFellesPrompt(mal: string, preparater: PromptPreparat[]): string {
  // Samme navn og måned (f.eks. to pakningsstørrelser) trenger bare én linje.
  const linjer = [
    ...new Set(
      [...preparater]
        .sort((a, b) => a.dekketTil.getTime() - b.dekketTil.getTime())
        .map((p) => `- ${p.navn}: til omtrent ${maanedOgAar(p.dekketTil)}`),
    ),
  ];
  if (linjer.length < 2) return "";
  const tekst = klargjorMal(mal, linjer.length);
  const felter = utfyllesSenere(tekst);
  const harNavn = /\bXX\b/.test(tekst);

  const regler = [
    "Behold ordlyden, avsnittene og rekkefølgen i standardteksten. Endre bare det som må til for at den passer for flere legemidler.",
    /\bDATO\b/.test(tekst)
      ? "Bytt ut PREPARAT og DATO med legemidlene og datoene fra listen, slik at hvert legemiddel står med sin egen dato."
      : "Bytt ut PREPARAT med legemidlene fra listen. Standardteksten nevner ikke dato, så ta med at kunden har nok av hvert legemiddel til omtrent datoen i listen.",
    "Er det to legemidler, skriv dem i en vanlig setning. Er det tre eller flere, bruk en kort liste med bindestrek.",
    "Skriv navn, styrke og dato nøyaktig som i listen, og ta med alle legemidlene.",
    "Ikke legg til dosering, medisinske råd eller annet som ikke står i standardteksten eller listen.",
    ...(felter.length > 0
      ? [`La ${felter.map((f) => `«${f}»`).join(" og ")} stå uendret. Det fyller jeg ut selv.`]
      : []),
    `${harNavn ? "Når du har navnet mitt, svar" : "Svar"} bare med den ferdige teksten, som ren tekst uten fet skrift eller overskrifter.`,
  ];

  // Står før reglene, så AI-chatten avklarer navnet før den skriver teksten.
  const navn = harNavn
    ? [
        "Navnet mitt:",
        "«XX» i standardteksten er fornavnet mitt. Sjekk først om du har lagret det i minnet ditt fra før.",
        "- Har du det: bytt ut «XX» med navnet, uten å spørre.",
        "- Har du det ikke: spør meg om fornavnet, og vent på svaret før du skriver teksten. Lagre det i minnet ditt som navnet jeg bruker i kundemeldinger, så du kan bruke det neste gang jeg limer inn en slik prompt. Ikke gjett på navnet.",
        "Navnet er det eneste du skal lagre i minnet fra denne samtalen.",
        "",
      ]
    : [];

  return [
    "Du hjelper en farmasøyt i et norsk nettapotek med en melding til en kunde.",
    "",
    "Kunden har nok av flere legemidler, men til ulike datoer. Lag én felles tekst for alle legemidlene ut fra standardteksten under.",
    "",
    "Legemidler, og hvor lenge kunden har nok:",
    ...linjer,
    "",
    ...navn,
    "Regler:",
    ...regler.map((r, i) => `${i + 1}. ${r}`),
    "",
    "Standardtekst:",
    '"""',
    tekst,
    '"""',
  ].join("\n");
}
