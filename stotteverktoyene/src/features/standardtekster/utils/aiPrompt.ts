// Prompt til en ekstern AI-chat som fletter flere ferdig utfylte standardtekster til én melding.
// Navnet til den som svarer (XX) legges ikke inn: AI-chatten spør om det første gang og husker det selv.
// Delene som også brukes av prompten i Lagerbeholdning, ligger her.

// Noen standardtekster ber om svar innen en frist, andre sier at meldingen ikke kan besvares.
const BER_OM_SVAR_RE = /\bKLOKKESLETT_DAG\b|\bsvar(?:e)?(?: oss)? innen\b/i;
const KAN_IKKE_SVARE_RE = /\bikke (?:svare på denne|besvares)/i;

/** Sant når noen av tekstene ber kunden svare, mens andre sier at det ikke går. */
export const blanderSvarOgInfo = (maler: string[]): boolean =>
  maler.some((m) => BER_OM_SVAR_RE.test(m)) && maler.some((m) => KAN_IKKE_SVARE_RE.test(m));

/** Står før reglene, så AI-chatten avklarer navnet før den skriver teksten. `kilde` er f.eks. «tekstene». */
export const navnInstruks = (kilde: string): string[] => [
  "Navnet mitt:",
  `«XX» i ${kilde} er fornavnet mitt. Sjekk først om du har lagret det i minnet ditt fra før.`,
  "- Har du det: bytt ut «XX» med navnet, uten å spørre.",
  "- Har du det ikke: spør meg om fornavnet, og vent på svaret før du skriver teksten. Lagre det i minnet ditt som navnet jeg bruker i kundemeldinger, så du kan bruke det neste gang jeg limer inn en slik prompt. Ikke gjett på navnet.",
  "Navnet er det eneste du skal lagre i minnet fra denne samtalen.",
  "",
];

/** `tekst` er ferdig utfylt. `mal` er teksten før feltene ble fylt ut. */
export type PromptTekst = { tekst: string; mal: string };

/** Tom når det er færre enn to tekster; da er det ingenting å flette. */
export function lagKombinertPrompt(tekster: PromptTekst[]): string {
  if (tekster.length < 2) return "";

  const harNavn = tekster.some((t) => /\bXX\b/.test(t.tekst));
  const regler = [
    "Skriv én sammenhengende melding, ikke én melding per tekst. Ha bare én hilsen, én avslutning og én signatur.",
    "Hvert legemiddel skal bare få det som står i sin egen tekst. Ikke bland hva som fjernes, hva som reduseres, og hva kunden må svare på. Nevn legemidlene ved navn der det ellers kan misforstås hvilke det gjelder.",
    "Behold ordlyden så langt det går. Står det samme i flere av tekstene, for eksempel om tre måneders bruk eller tilbakebetaling, skal det bare stå én gang.",
    ...(blanderSvarOgInfo(tekster.map((t) => t.mal))
      ? [
          "Noen av tekstene ber om svar, andre sier at kunden ikke kan svare. Skriv først det som allerede er bestemt, og deretter det kunden må svare på. Skriv tydelig hva svaret og fristen gjelder, og ta ut setningen om at kunden ikke kan svare på meldingen.",
        ]
      : []),
    "Skriv navn, styrke, tall, datoer og frister nøyaktig som i tekstene.",
    "Ikke legg til dosering, medisinske råd eller annet som ikke står i tekstene.",
    `${harNavn ? "Når du har navnet mitt, svar" : "Svar"} bare med den ferdige teksten, som ren tekst uten fet skrift eller overskrifter.`,
  ];

  return [
    "Du hjelper en farmasøyt i et norsk nettapotek med en melding til en kunde.",
    "",
    `Flett de ${tekster.length} tekstene under til én melding.`,
    "",
    ...(harNavn ? navnInstruks("tekstene") : []),
    "Regler:",
    ...regler.map((r, i) => `${i + 1}. ${r}`),
    ...tekster.flatMap((t, i) => ["", `Tekst ${i + 1}:`, '"""', t.tekst, '"""']),
  ].join("\n");
}
