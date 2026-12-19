// Innholdet i fanen «Migrene». Overført fra PDF-en «Legemidler ved migrenebehandling»
// (Farmasiet, intern faglig veileder, april 2026). Endringer i tall og regler skal kontrolleres
// mot kildene nederst før de legges inn her.
//
// Tekst kan ha **fet** og *kursiv* markering.

export type Gruppe = "triptan" | "gepant";
export type Tone = "gul" | "gronn" | "rod";
export type FormuleringType = "tablett" | "smeltetablett" | "nesespray" | "injeksjon";

export interface Verdi {
  main?: string; // uthevet hovedverdi, f.eks. «300 mg peroralt»
  suffix?: string; // liten tilleggsinfo etter hovedverdien, f.eks. «(50 mg)»
  details?: string[]; // dempede linjer under
}

export type KommentarDel = { tekst: string } | { badge: string; tone: Tone };

export interface MigrenePreparat {
  id: string;
  gruppe: Gruppe;
  virkestoff: string;
  merkenavn: string[];
  badges?: { tekst: string; tone: Tone }[];
  formuleringer: { type: FormuleringType; label: string; note?: string }[];
  maksDogndose: Verdi[];
  doseringsprinsipp: { tekst: string; dempet?: boolean }[];
  maksUtlevering: Verdi[];
  kommentar: KommentarDel[];
}

const TRIPTAN_PRINSIPP = [{ tekst: "Kan gjentas etter ≥ 2 timer" }, { tekst: "Maks **2 enkeltdoser** per 24 t." }];

export const MIGRENE_PREPARATER: MigrenePreparat[] = [
  {
    id: "sumatriptan",
    gruppe: "triptan",
    virkestoff: "Sumatriptan",
    merkenavn: [
      "Imigran",
      "Sumatriptan Advanz Pharma",
      "Sumatriptan Aristo",
      "Sumatriptan Bluefish",
      "Sumatriptan SUN",
      "Sumatriptan Teva",
    ],
    formuleringer: [
      { type: "tablett", label: "Tablett" },
      { type: "nesespray", label: "Nesespray" },
      { type: "injeksjon", label: "Injeksjon s.c." },
    ],
    maksDogndose: [
      { main: "300 mg peroralt", details: ["50–100 mg per dose"] },
      { main: "40 mg nesespray", details: ["20 mg per dose (2×)"] },
      { main: "12 mg s.c.", details: ["(6 mg per dose)"] },
    ],
    doseringsprinsipp: TRIPTAN_PRINSIPP,
    maksUtlevering: [
      { main: "180 tabletter", suffix: "(50 mg)" },
      { main: "90 tabletter", suffix: "(100 mg)" },
      {
        main: "60 enheter",
        suffix: "(spray/inj.)",
        details: ["Beregnet separat per formulering.", "NB: maks døgndose gjelder samlet."],
      },
    ],
    kommentar: [{ tekst: "Vanlig kilde til overforbruk. Maks døgndose inkluderer alle formuleringer." }],
  },
  {
    id: "rizatriptan",
    gruppe: "triptan",
    virkestoff: "Rizatriptan",
    merkenavn: ["Maxalt", "Maxalt Rapitab"],
    formuleringer: [
      { type: "tablett", label: "Tablett" },
      { type: "smeltetablett", label: "Smeltetablett" },
    ],
    maksDogndose: [{ main: "20 mg", details: ["10 mg — 2 ganger daglig"] }],
    doseringsprinsipp: TRIPTAN_PRINSIPP,
    maksUtlevering: [{ main: "60 tabletter", details: ["= maks 20 doser/måned"] }],
    kommentar: [{ tekst: "Lett å overskride månedsgrensen." }],
  },
  {
    id: "zolmitriptan",
    gruppe: "triptan",
    virkestoff: "Zolmitriptan",
    merkenavn: ["Zomig", "Zomig Rapimelt", "Zomig Nasal"],
    formuleringer: [
      { type: "tablett", label: "Tablett" },
      { type: "smeltetablett", label: "Smeltetablett" },
      { type: "nesespray", label: "Nesespray" },
    ],
    maksDogndose: [{ main: "10 mg", details: ["2,5–5 mg per dose"] }],
    doseringsprinsipp: TRIPTAN_PRINSIPP,
    maksUtlevering: [
      { main: "60 enheter totalt", details: ["= maks 20 doser/måned", "(alle formuleringer samlet)"] },
    ],
    kommentar: [
      { tekst: "Nesespray + tablett summeres — risiko for overdosering." },
      { tekst: "Startdose 2,5 mg; 5 mg kan vurderes ved utilstrekkelig effekt ved senere anfall." },
    ],
  },
  {
    id: "eletriptan",
    gruppe: "triptan",
    virkestoff: "Eletriptan",
    merkenavn: ["Relpax", "Eletriptan Pensa"],
    formuleringer: [{ type: "tablett", label: "Tablett" }],
    maksDogndose: [{ main: "80 mg", details: ["40 mg — 2 ganger daglig"] }],
    doseringsprinsipp: TRIPTAN_PRINSIPP,
    maksUtlevering: [{ main: "60 tabletter", details: ["= maks 20 doser/måned"] }],
    kommentar: [{ tekst: "40 mg — 2 ganger daglig er vanligst." }],
  },
  {
    id: "almotriptan",
    gruppe: "triptan",
    virkestoff: "Almotriptan",
    merkenavn: ["Almogran", "Almotriptan Orifarm"],
    formuleringer: [{ type: "tablett", label: "Tablett" }],
    maksDogndose: [{ main: "25 mg", details: ["12,5 mg — 2 ganger daglig"] }],
    doseringsprinsipp: TRIPTAN_PRINSIPP,
    maksUtlevering: [{ main: "60 tabletter", details: ["= maks 20 doser/måned"] }],
    kommentar: [{ tekst: "Effekt tilsvarende andre triptaner." }],
  },
  {
    id: "naratriptan",
    gruppe: "triptan",
    virkestoff: "Naratriptan",
    merkenavn: ["Naramig", "Naratriptan Orifarm"],
    formuleringer: [{ type: "tablett", label: "Tablett" }],
    maksDogndose: [{ main: "5 mg", details: ["2,5 mg — 2 ganger daglig"] }],
    doseringsprinsipp: [{ tekst: "Kan gjentas etter ≥ **4 t.**" }, { tekst: "Maks **2 enkeltdoser** per 24 t." }],
    maksUtlevering: [{ main: "30 tabletter", details: ["= maks 10 doser/måned"] }],
    kommentar: [{ tekst: "Lav bivirkningsprofil — kan gi hyppigere bruk. Vær ekstra oppmerksom." }],
  },
  {
    id: "rimegepant",
    gruppe: "gepant",
    virkestoff: "Rimegepant",
    merkenavn: ["Vydura"],
    badges: [{ tekst: "Anfall + profylakse", tone: "gul" }],
    formuleringer: [{ type: "smeltetablett", label: "Smeltetablett", note: "(orodispersibel)" }],
    maksDogndose: [
      { main: "75 mg (anfall)", details: ["1 dose per 24 t, ved behov"] },
      { main: "75 mg (profylakse)", details: ["Annenhver dag, fast"] },
    ],
    doseringsprinsipp: [
      { tekst: "**Anfall:** 1 tabl. ved behov, maks 1×/dag" },
      { tekst: "**Profylakse:** 1 tabl. annenhver dag" },
      { tekst: "NB: kan brukes som anfallsbehandling på ikke-planlagte profylaksedager", dempet: true },
    ],
    maksUtlevering: [
      { main: "30 smeltetabletter (anfall)", details: ["= maks 10 doser/måned"] },
      {
        main: "45 smeltetabletter (profylakse)",
        details: ["ca. 15 smeltetabletter/måned (annenhver dag)"],
      },
    ],
    kommentar: [
      { tekst: "Godkjent for **både** anfall og profylakse." },
      { badge: "§2 Anfall — forhåndsgodkjent", tone: "gronn" },
      { badge: "Profylakse — §3 individuelt vedtak", tone: "rod" },
      { tekst: "§2-vilkår: svikt/intoleranse/KI mot ≥ 3 triptaner" },
    ],
  },
  {
    id: "atogepant",
    gruppe: "gepant",
    virkestoff: "Atogepant",
    merkenavn: ["Aquipta"],
    badges: [{ tekst: "Kun profylakse", tone: "gronn" }],
    formuleringer: [{ type: "tablett", label: "Tablett", note: "(10 mg / 60 mg)" }],
    maksDogndose: [
      { main: "60 mg", details: ["1 gang daglig", "10 mg daglig ved sterke CYP3A4- eller OATP-hemmere"] },
    ],
    doseringsprinsipp: [{ tekst: "1 tablett daglig" }, { tekst: "Fast forebyggende behandling — ikke ved behov" }],
    maksUtlevering: [{ main: "90 tabletter / 3 mnd", details: ["= daglig bruk"] }],
    kommentar: [
      { tekst: "**Kun forebyggende** — ikke anfallsbehandling." },
      { badge: "§3 Individuelt vedtak (Helfo)", tone: "rod" },
      { tekst: "Kontroller at vedtak foreligger og er gyldig (12 mnd)." },
    ],
  },
];

export const MIGRENE_TITTEL = "Legemidler ved migrenebehandling";
export const MIGRENE_UNDERTITTEL =
  "Anfallsbehandling og profylaktisk behandling — dosering, maks utlevering og refusjon";
export const MIGRENE_PRINSIPPER =
  "Maksimal døgndose iht. preparatomtale · Praktisk maks utlevering for 3 måneders forbruk · Utlevering baseres alltid på doseringen oppgitt på resepten";

export const MIGRENE_HOY_DOSERING = {
  tittel: "Høy eller uvanlig dosering",
  tekst:
    "Dersom doseringen fremstår som høyere eller hyppigere enn ordinært, bør det kontrolleres om resepten er rekvirert av en spesialist. Eventuelt vurder kontakt med kunde eller rekvirent for å avklare.",
};

export const MIGRENE_HOVEDREGEL = {
  tittel: "Hovedregel",
  linjer: [
    "Anfallsbehandling: maks 10 behandlingsdager/måned",
    "3 måneder = døgndose × 10 × 3 = **døgndose × 30**",
    "Vydura profylakse: annenhver dag ≈ 45 tabl. / 3 måneder",
    "Aquipta: 1 tabl. daglig = 90 tabl. / 3 måneder",
  ],
};

export const MIGRENE_FOTNOTE =
  "Utlevering for 3 måneder hjemlet i Legemiddelforskriften § 5-2 · Vydura profylakse: annenhver dag ≈ 45 tabl./3 måneder · Aquipta: daglig = 90 tabl./3 måneder";

export const MIGRENE_VEILEDNING = {
  tittel: "Veiledning til tabellen",
  undertittel:
    "Supplement til tabellen over maksimal døgndose og praktisk maks utlevering for 3 måneders forbruk",
  beregning: {
    tittel: "Slik beregner du maks utlevering",
    innledning:
      "Utgangspunktet er **døgndosen oppgitt på resepten**. For anfallsbehandling kan denne dosen brukes **maks 10 ganger per måned**:",
    formel: "3 måneders forbruk = døgndose × 10 × 3 = døgndose × 30",
    formelNote: "Antall enheter (tabletter, sprayer eller injeksjoner)",
    linjer: [
      "**Vydura – profylakse:** Annenhver dag = ca. 15 smeltetabletter/måned = **45 tabl. per 3 måneder**",
      "**Aquipta:** Daglig dosering = **90 tabl. per 3 måneder**",
    ],
    avslutning:
      "Utlevering utover 3 måneder krever særlige årsaker og bør dokumenteres (Legemiddelforskriften § 5-2).",
  },
  kontrollpunkter: {
    tittel: "Viktige kontrollpunkter",
    punkter: [
      "Sjekk total bruk av **alle** anfallsmidler pasienten bruker — ikke kun én type.",
      ">10 behandlingsdager/måned gir økt risiko for **medikamentoverforbrukshodepine (MOH)**.",
      "Bruk av **flere** migrenepreparater samtidig øker risikoen ytterligere.",
      "Spør pasienten ved større uttak: *«Hvor ofte bruker du dette?»*",
      "Vydura: avklar om resepten er skrevet for **anfall eller profylakse** — påvirker refusjon og mengde.",
      "Dokumenter vurderingen og eventuell kontakt med rekvirent.",
    ],
  },
  huske: {
    tittel: "Viktig å huske",
    punkter: [
      "Følg alltid doseringen som står på resepten.",
      "Dersom doseringen virker feil eller ikke samsvarer med anbefalingene, kontakt kunden og innhent ny resept.",
      "Ved hyppig bruk (>10 behandlingsdager/måned) — vurder om forebyggende behandling bør anbefales.",
      "Naratriptan: lavere bivirkningsprofil kan gi hyppigere bruk — vær ekstra oppmerksom på utleveringshistorikk.",
      "Vydura kan brukes som anfallsbehandling på dagene pasienten *ikke* tar profylaksedosen.",
    ],
  },
  tips: {
    tittel: "Tips for bedre reseptkontroll",
    punkter: [
      "Se etter mønstre i utleveringshistorikken over tid — hyppige uttak eller kombinasjonsbruk er varseltegn.",
      "Vurder intervensjon og kontakt med rekvirent dersom bruksmønsteret tilsier overforbruk.",
      "Informer pasienten om risikoen ved overbruk og fordelen av forebyggende behandling.",
      "Aquipta-resepter: individuelt HELFO-vedtak (§3) er alltid påkrevd — kontroller gyldighet og tidsbegrensning (12 mnd).",
      "Vydura-profylakse: §3-vedtak må foreligge — §2 gjelder *kun* anfallsbehandling.",
    ],
  },
};

export type RefusjonCelle = { tekst: string; tone?: Tone | "dempet" };

export const MIGRENE_REFUSJON = {
  tittel: "Refusjonsoversikt — per april 2026",
  kolonner: ["Preparat", "Anfallsbehandling", "Forebyggende behandling", "Vilkår og merknader"],
  rader: [
    {
      preparat: "TRIP",
      anfall: { tekst: "✔ §2 forhåndsgodkjent", tone: "gronn" } as RefusjonCelle,
      forebyggende: { tekst: "— ikke aktuelt", tone: "dempet" } as RefusjonCelle,
      vilkar: ["Direkte blåresept. Ingen søknad nødvendig."],
    },
    {
      preparat: "Vydura",
      virkestoff: "rimegepant",
      anfall: { tekst: "✔ §2 forhåndsgodkjent", tone: "gronn" } as RefusjonCelle,
      forebyggende: { tekst: "§3 individuelt vedtak (HELFO)", tone: "gul" } as RefusjonCelle,
      vilkar: [
        "§2-vilkår anfall: svikt/intoleranse/KI mot ≥ 3 triptaner.",
        "Profylakse: separat HELFO-vedtak (§3) påkrevd.",
      ],
    },
    {
      preparat: "Aquipta",
      virkestoff: "atogepant",
      anfall: { tekst: "— ikke indikasjon", tone: "dempet" } as RefusjonCelle,
      forebyggende: { tekst: "§3 individuelt vedtak (HELFO)", tone: "gul" } as RefusjonCelle,
      vilkar: [
        "Kronisk migrene (≥15 hodepinedager/måned). Søknad fra spesialist i nevrologi eller lege ved offentlig sykehus.",
        "Vedtak tidsbegrenset 12 mnd — kontroller gyldighet ved utlevering.",
      ],
    },
  ],
};

export const MIGRENE_KILDER =
  "Kilder: Felleskatalogen (preparatomtaler) · Nasjonal faglig retningslinje for hodepine, Helsedirektoratet 2021 · RELIS – Migrene · Legemiddelforskriften § 5-2 · Helfo.no (sist faglig endret nov. 2024)";
export const MIGRENE_EIER = "Farmasiet — intern faglig veileder · April 2026";
