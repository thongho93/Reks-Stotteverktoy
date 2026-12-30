import { useCallback, useState } from "react";
import type { PreparatRow } from "../types";
import { erInkontinensutstyr } from "./inkontinensutstyr";
import { settInnStyrke } from "./styrkeUtenEnhet";

// Produsentnavn slik de står i preparatnavnene. Listen er med vilje streng: å fjerne et ord
// som hører til produktet ("La Roche Posay", "Apotek 1") er verre enn å la en produsent stå.
// Det første ordet i et navn regnes aldri som produsent ("Orion melatonin").
const PRODUCER_NAMES = [
  // Navn på flere ord må stå før kortere navn de inneholder
  "medical valley", "medic valley", "medical val", "medic val", "fresenius kabi", "b braun",
  "nordic drugs", "nordic prime", "life medical", "ever pharma", "orion pharma", "leo pharma",
  "air liquide", "natures way", "source naturals", "pure encapsulations", "pure encaps", "cp farm",
  "1a pharma", "aa pharma", "cd pharmaceuticals", "cd pharma", "gl pharma", "sgs pharma", "sun pharma", "poa pharma",
  "essential pharma", "basic pharma", "nippon gases scandinavia", "nippon gases", "american regent", "consilient health",
  "consilient", "apotheke roter ochsen", "allergy research group", "brown & burk", "arrow lab",
  "novo nordisk", "county line", "galenica senese", "gedeon richter", "healthy origins",
  "life extension", "natures one", "smart nutrition", "vital nutrients", "focus care",
  "21st century", "köhler chemie", "natures answer", "aurora medical", "nordic pill",
  "american health", "alliance pharma", "par pharm", "karo pharma", "karo phar", "cd phar", "apo prod",
  "farma mondo", "farma mond", "pharma nord", "pha nord", "bausch & lomb", "healthy orig",
  "2c4", "2car4", "2care", "2care4", "abacus", "abboxia", "abcur", "accord", "accordphar", "acis",
  "actavis", "advanz", "aguettant", "alembic", "aliud", "allergan", "altamedics", "alternova",
  "amarox", "amdipharm", "amivas", "amneal", "apotex", "aristo", "aspar", "aurobindo", "aurovitas",
  "avet", "axunio", "bausch", "baxter", "bayer", "behring", "belupo", "bendalis", "besins",
  "betapharm", "biofactor", "biogaran", "bioglan", "bipharma", "bluefish", "bluepoint",
  "bradex", "carlson", "centrafarm", "cheplapharm", "cipla", "circius", "desitin", "dipharma",
  "douglas", "eberth", "ebewe", "eifelfango", "ennogen", "eql", "esteve", "ethypharm",
  "euromedica", "evolan", "fair-med", "farmagon", "farmigea", "ferring", "fresenius",
  "frostpharma", "genericon", "genethics", "gilvasan", "glenmark", "glostrup", "greenstone",
  "grindeks", "guerbet", "hameln", "heumann", "hexal", "hikma", "infai", "infectopharm", "inresa",
  "jarrow", "jenapharm", "kabi", "kalceks", "karuna", "kohlpharma", "kragerø", "krka", "labesfal",
  "lamberts", "lannett", "leadiant", "lidco", "lipomed", "lumacina", "macure", "mallinckrodt",
  "martindale", "medac", "medicval", "medlite", "medochemie", "medval", "megamax", "mip", "monico",
  "morningside", "msd", "mylan", "natrol", "navamedic", "neuraxpharm", "neutec", "newbury",
  "noridem", "novadoz", "novitium", "oceanside", "oresund", "orifar", "orifarm", "orion",
  "padagis", "panpharma", "paranova", "pascoe", "pd-rx", "pensa", "pfizer", "pharmvit", "pilum",
  "piramal", "polfarmex", "provepharm", "puren", "qilu", "ratiopharm", "renaudin", "rosemont",
  "rph", "sagent", "salf", "sandoz", "sanofi", "santen", "sciegen", "seacross", "searchlight",
  "seqirus", "servier", "sigmapharm", "sintetica", "solaray", "solco", "stada", "sterop",
  "stragen", "streuli", "strides", "syri", "syrimed", "takeda", "teva", "theramex", "thorne",
  "tillomed", "tiofarma", "unimedic", "vantive", "viatris", "vitabalans", "vitacost", "vivanta",
  "wala", "weleda", "west-ward", "winthrop", "wockhardt", "xgx", "xiromed", "zentiva",
  "accordpharma", "aop", "bbraun", "copyfarm", "euromedic", "farmalogg", "oba", "sanoswiss", "solgar",
  "unimed", "villerton", "vingmed", "waymade", "weifa", "norfri", "apotektilvirket",
  // Sykehusapotekenes endosepakninger i PIM («Cymbalta SySk enterokaps 60 mg»)
  "sysk", "syøk",
].map((name) => name.split(" "));

// Forkortelser som også kan være vanlige ord. De regnes bare som produsent når en
// legemiddelform kommer rett etter ("Meropenem san inf", men ikke "Abena san premium").
const PRODUCER_ABBREVIATIONS = new Set([
  "abac", "abbox", "acc", "accor", "act", "acta", "actav", "ani", "arrow", "aspen", "aurob",
  "aurobin", "aurobind", "aurum", "bax", "baxt", "biocare", "blue", "bluef", "bms", "brau",
  "braun", "camber", "crescent", "dne", "doug", "effik", "eg", "emerald", "eon", "epic", "ern",
  "evol", "far", "farm", "farma", "forza", "fres", "fresen", "galen", "glen", "glenm", "glost",
  "grin", "gsk", "ham", "hamel", "henning", "hex", "heyl", "hos", "kalc", "krk", "laser", "leo",
  "life", "lorien", "lupin", "mac", "mercury", "myl", "nav", "navam", "nmd", "now", "ori", "orif",
  "orio", "pai", "quinn", "ratio", "recip", "reddy", "ria", "rising", "rovi", "san", "sand",
  "serb", "siga", "specif", "str", "sun", "tev", "tiof", "viat", "vil", "vill", "viller",
  "windmill", "wock", "zent",
  // Forkortelser som er entydige når en legemiddelform følger etter
  "naf", "farmag", "hosp", "hos", "campus", "bmm", "dak", "agb", "euromed", "eurom", "hospira", "apl",
  "abz", "ac", "acs", "ahn", "al", "alg", "altern", "as", "aurora", "bio", "bl", "br", "ca", "cam", "camp", "cf", "essential",
  "eur", "fa", "farl", "farlic", "fm", "fr", "hexa", "kal", "lil", "lineph", "may", "med", "nor", "norf", "or", "para", "pch", "pen", "pf", "pfiz", "phar", "pharm",
  "sp", "spe", "spec", "specific", "unim", "unime",
]);

// Forkortelser som også betyr noe annet foran enkelte former: «br tab» er brusetablett, og
// «Dekas Essential kaps» er et merkenavn. Disse regnes bare som produsent foran formene som står her.
const PRODUCER_ONLY_BEFORE: Record<string, RegExp> = {
  br: /^(?:inf|ahn)/i,
  med: /^inf/i,
  essential: /^(?:inj|inf|mikst|stikkpille)/i,
  hexa: /^tab/i, // ikke «Infanrix Hexa»
  para: /^(?:inf|inj)/i,
  pen: /^enterotab/i, // ikke «Metex Pen»
  pf: /^(?:pu|inf|øyedråper)/i, // ikke «Emthexate PF»
  life: /^(?:inj|inf|tab|gel|kons)/i, // ikke «Provox Life»
  nor: /^(?:tab|brusetab|gel)/i,
};

// Selskapsord som følger med når navnet foran fjernes ("Orifarm Healthcare").
const PRODUCER_SUFFIXES = new Set([
  "generics", "healthcare", "kabi", "lab", "medical", "pharma", "pharmaceuticals",
]);

const DOSAGE_FORM_AFTER_PRODUCER =
  /^(?:tab|tabl|tablett|etab|enttab|enterotab|enterokaps?|depottab|deptab|depkaps?|depotkaps?|dep|depot|smeltetab|brusetab|brustab|tyggetab|tytab|sugetab|vagtab|kaps|kapsel|inj|injsu|inf|infsu|infko|infkons?|infkoinj|mikst|inh|inhpu|inhpulv|inhaer|øyedr|øredr|depotpl|stikkpil|stikkp|supp|nesespr|pulv|kons|disperg|p t|entkaps|infk|infinj|miks|nesespray|nespr|øyed|krem|salve|lin|gran|subst|subs|su|pl|plast|tytab|tyggegum|disp|liniment|stikkpille|sirup|dråper|mik|pu|infinhinjs|infsub|injsub|impl|implan|implantat|øyesalve|øyedråper|øredråper|enterogran|tyggtab|tygtab|smeltab|sublingvaltab|dtab|detab|depotab|dkap|dkaps|munnvann|medisinert|medisin|plaster|påflekk|påfl|tyggegum|tygg|kjede|kon|nesedr|emul)(?!\p{L})/iu;

const DOSAGE_FORM_TOKENS = new Set(
  [
    // common Norwegian dosage form tokens that often appear in FEST strings
    "tab",
    "tablett",
    "tabl",
    "enterotab",
    "enterotablett",
    "depottab",
    "retardtab",
    "retardtablett",
    "smeltetab",
    "smeltetablett",
    "susp",
    "inj",
    "inf",
    "oppl",
    "pulv",
    "pulver",
    "aerosol",
    "inh",
    "spray",
    "dråper",
    "dr",
    "kaps",
    "kapsel",
    "supp",
    "depotkaps",
    "enterodepottab",
    "enterokaps",
    "spr",
  ].map((s) => s.toLowerCase()),
);

// Styrke leses som én hel kjede, f.eks. "0,1 mg/dose", "80/4,5mcg", "20+200mg/g" eller
// "10000 IE/8000 IE/600 IE". Kuttes kjeden, mister kombinasjonspreparater virkestoff.
const STRENGTH_UNIT = [
  "mg alfa-TE", "mg I(?=\\/)", "mgI", "mg", "mikrogram", "mikrog", "mcg", "µg", "ug", "ng", "g",
  "mmol", "ml", "mikroliter", "MBq", "kBq", "GBq", "MIE", "mill\\.? ?I?E", "IE", "iu", "i\\.e\\.", "ELISA +[EU]", "CCID50", "AgE", "10E9 bakterier", "U(?=\\/)", "mrd(?=\\/)", "SQ-E", "HEP", "RI(?=\\/|,|$)", "IC(?=\\/)", "U(?= \\d+$)", "E",
  "%(?: ?(?:w\\/v|v\\/v|w\\/w))?",
].join("|");
// Tusenskille ("12 500 IE") bare rett foran en enhet, så "4mg/100 100" ikke slås sammen.
// Etter bindestrek er første tall en del av navnet ("Omega-3 500 mg").
const STRENGTH_NUMBER =
  `(?:(?<!-)\\d{1,3}(?: \\d{3})+(?= ?(?:${STRENGTH_UNIT})(?![\\p{L}\\p{N}]))|\\d+)(?:[.,]\\d+)?`;

// En styrke må stå som egne ord: ingen bokstav eller tall rett foran tallet eller rett etter
// enheten. Uten dette ble «2care4 enterokap» lest som «4 e» og «30Gx1/2» som «30 g».
// \b kan ikke brukes, siden den ikke regner æøå som bokstaver.
// Heller ikke midt i et desimaltall, eller rett etter "/" ("t/750ml").
const WORD_START = "(?<![\\p{L}\\p{N}\\/]|\\p{N}[.,])";
const WORD_END = "(?![\\p{L}\\p{N}])";

const STRENGTH_CHAIN =
  // Første ledd: "40 mg", eller flere tall som deler enhet ("80/4,5mcg", "20+200mg").
  `${WORD_START}${STRENGTH_NUMBER}(?:\\s*[\\/+]\\s*${STRENGTH_NUMBER})*\\s*(?:${STRENGTH_UNIT})${WORD_END}` +
  // Videre ledd etter "/": "/ml", "/24 timer", "/500 mikrog". Etter "+" kreves tall og enhet.
  `(?:(?:\\s*\\/\\s*(?:(?:[<>] ?)?${STRENGTH_NUMBER}(?:\\s*(?:${STRENGTH_UNIT}|\\p{L}+\\d*))?|(?:${STRENGTH_UNIT}|\\p{L}+\\d*))` +
  `|\\s*\\+\\s*${STRENGTH_NUMBER}\\s*(?:${STRENGTH_UNIT}))${WORD_END})*`;

// Det som kan stå mellom en prosentstyrke og slutten av feltet: pakningsstørrelse.
const TRAILING_PACK = "(?:\\s+\\d+(?:[.,]\\d+)?(?:\\s*x\\s*\\d+(?:[.,]\\d+)?)*(?:\\s*(?:stk\\.?|doser?))?)*";

// Teksten kuttes ved disse legemiddelformene. Det som står foran formen er navnet.
const FORM_WORDS = [
  "tab", "tablett", "tabl", "enterotab", "enterotablett", "depottab", "smeltetab", "smeltetablett",
  "kaps", "kapsel", "inj", "inh", "aerosol", "pulv", "oppl", "susp",
  "granulat", "drasj", "supp", "mikrog", "mikrogram", "brusepulv", "emul",
  // «kons» er konsentrat, men «u/kons» betyr uten konserveringsmiddel og skal bli stående.
  "(?<!u\\/)kons",
  // Lange formbeskrivelser: «pulver til konsentrat til injeksjonsvæske», «prep sett til radioaktive legemidler»
  "(?:pulver|konsentrat|væske|enterogran|depotgran|gran|pu) til", "lyofil", "prep sett", "mikst i",
  // Forkortede injeksjoner og infusjoner i PIM
  "inf(?:k|ko|kon|kons|su|sub|inj|koinj|inhinjs)", "inj(?:su|sub)",
].join("|");
// Former som hjelper leseren å kjenne igjen varen. Uten styrke blir de stående («Scheriproct stikkpille»).
const FORM_WORDS_WITH_STRENGTH = `${FORM_WORDS}|mikst|plaster|spray|\\+(?:krem|kr|salve)`;

// Enheter som kan stå klistret til tallet i PIM-navn uten eget styrkefelt ("7,5mg", "75mcg").
const GLUED_UNITS = "MIE|HEP|U|mg|g|µg|ug|mcg|mikrog|mikrogram|ng|mmol|ml|IE|iu|MBq|kBq|GBq|mikroliter";

/**
 * Samme skrivemåte på styrken uansett kilde: «7,5mg» blir «7,5 mg», «75 mikrog» og «75mikrog» blir «75 mcg»
 * og «/24t» blir «/24 timer». FEST-navn har allerede denne skrivemåten og berøres ikke.
 */
function normalizeStrengthText(value: string): string {
  return value
    .replace(new RegExp(`(\\d)(?=(?:${GLUED_UNITS})(?![\\p{L}\\p{N}]))`, "giu"), "$1 ")
    .replace(/(?<![\p{L}\p{N}])mikrog(?:ram)?(?![\p{L}\p{N}])/giu, "mcg")
    .replace(/\/(\d+)\s*t(?![\p{L}\p{N}])/giu, "/$1 timer")
    .replace(/\/t(?![\p{L}\p{N}])/giu, "/time")
    .replace(/\/spr?(?![\p{L}\p{N}])/giu, "/sprøyte")
    .replace(/(mg\/\d+)$/, "$1 ml") // «4mg/100 100»: PIM utelater «ml»
    // «0,1 % w/w» sier ikke leseren mer enn «0,1 %».
    .replace(/(%) ?(?:w\/v|v\/v|w\/w)/gi, "$1");
}

function findStrength(nfs: string): string {
  // Prosent på slutten av feltet går foran, f.eks. "Humalog Mix25 100 E/ml inj, susp 25 %/75 %".
  const percentAtEnd = [...nfs.matchAll(new RegExp(`(${STRENGTH_CHAIN})(?=,\\s|$)`, "giu"))]
    .map((m) => m[1])
    .find((chain) => chain.includes("%"));
  if (percentAtEnd) return percentAtEnd;

  const chains = [...nfs.matchAll(new RegExp(STRENGTH_CHAIN, "giu"))];
  const first = chains.find((m) => !m[0].includes("%"));
  if (first) {
    // Står samme styrke igjen senere med flere ledd ("1mg … 1 mg/96 mg"), brukes den fullstendige.
    const squash = (v: string) => v.replace(/\s+/g, "").toLowerCase();
    const fuller = chains.find((m) => squash(m[0]).startsWith(`${squash(first[0])}/`));
    return (fuller ?? first)[0];
  }

  // Prosent midt i et navn ("100% bomull") er ikke en styrke. Den regnes med når bare
  // pakningsstørrelsen følger etter, eller når den ellers ville blitt kuttet bort ("inj 1% F").
  const percent = chains.find(
    (m) =>
      new RegExp(`^${TRAILING_PACK}(?:,\\s|$)`, "iu").test(nfs.slice(m.index + m[0].length)) ||
      new RegExp(`\\b(?:${FORM_WORDS_WITH_STRENGTH})\\b`, "i").test(nfs.slice(0, m.index)) ||
      /(?<!\p{L})(?:øye|øre|nese)dråper(?!\p{L})/iu.test(nfs.slice(0, m.index)),
  );
  return percent?.[0] ?? "";
}

// Forkortelser i PIM som skrives helt ut før navnet leses. Bindestrek og skråstrek regnes med som del av
// ordet, så «pl-48», «gel-forming» og «inf/inj» ikke klippes i to.
const asWord = (pattern: string) => new RegExp(`(?<![\\p{L}\\p{N}/-])(?:${pattern})(?![\\p{L}\\p{N}/-])`, "giu");
const FORM_ABBREVIATIONS: Array<[RegExp, string]> = [
  [asWord("nesespr|nespr"), "nesespray"],
  [asWord("dep(?= mite)"), "Depot"], // «Sinemet Dep Mite»
  [asWord("br tab"), "brusetab"],
  [asWord("ent tab"), "enterotab"],
  [asWord("sm tab"), "smeltetab"],
  [asWord("subl tab"), "sublingvaltab"],
  [asWord("vag krem"), "vaginalkrem"],
  [asWord("vag gel"), "vaginalgel"],
  [asWord("(?<=\\S )lin(?: emulsjon)?"), "liniment"],
  [asWord("øyedr|øyed|øye(?= [\\d,]+ mg\\/ml)"), "øyedråper"],
  [asWord("øredr"), "øredråper"],
  [asWord("nesedr"), "nesedråper"],
  [asWord("stikkpil|stikkp"), "stikkpille"],
  [asWord("pumik"), "pulv til mikst"],
  // «mg/sp» er per sprøyte, men per spray når det er en munnspray
  [/(?<=(?:munnspr|spray).*)\/spr?(?![\p{L}\p{N}])/giu, "/spray"],
  [/(?<=nesespray.*)\/d(?![\p{L}\p{N}])/giu, "/dose"],
  [/ \d+ tabl$/iu, " tabl"], // «Priorin 180 tabl»: pakningen står foran formen
];
const writeOutForms = (text: string) =>
  FORM_ABBREVIATIONS.reduce((out, [pattern, form]) => out.replace(pattern, form), text);

// Tabletter og kapsler tas alltid bort. De sier lite om hvilken vare det er («Idoform tyggetab»).
const TABLET_WORDS = [
  "tyggetab\\/disperg", "disperg", "dispergerbar(?:e)?", "depottyggetab", "tyggetab", "tyggtab", "tygtab", "tytab",
  "tyggetabletter?", "brusetab", "brusetabletter?", "brustab", "sugetab", "sugetabletter?", "klebetab", "smeltetab",
  "smeltab", "sublingvaltab", "vagtab", "deptab", "depotab", "detab", "dtab", "enttab", "etab", "entdeptab",
  "(?:\\d+ )?(?:tabletter|kapsler)", "kap", "entkaps", "enterokap", "depkaps?", "dkaps?", "depotkap",
].join("|");

// Legemiddelformer som kan bli stående i navnet når teksten kuttes ved «tab», «kaps» osv. Standardteksten
// skal bare ha navn og styrke, så de tas bort når preparatet har en styrke. Ord som kan være en del av
// et merkenavn (retard, depot, forte, xr) røres ikke. Krem, salve, gel, liniment, skum og sjampo er med
// vilje utelatt: samme navn finnes ofte som både krem og salve, så de skrives «Locoid krem 0,1 %».
const EXTRA_FORM_WORDS = [
  TABLET_WORDS,
  "sublingvalspray", "sublingvalfilm", "munnspray", "transdermalspray", "vag", "vagitorie", "stikkpiller?", "kjede til impl",
  "øyedråper", "øredråper", "nesedråper", "øye-\\/øredr", "øre\\/øye\\/nesedråper", "nesedr\\/munnvann", "øyelamell", "sirup",
  "munnvann", "munnskyllevæske", "(?:medisinsk )?(?:tyggegum(?:mi)?|ty gum|tygg)", "bukkaltab", "bukkalfilm", "munnsmeltende film", "munnspr", "oralpasta", "implantat", "implan", "impl", "innlegg",
  "depotplaster", "depotplast", "(?:påflekk|påfl|påhell)(?: væ)?", "depotinj", "depotøyedr", "depotgranulat", "enterogran", "medisinpellet", "medisinert", "intramam",
  "væske", "påflekkingsvæske", "rektalvæske", "skyllevæske", "blæreskyllevæske", "påhellingsvæske", "dentalvæske",
  "peritonealdialysevæske", "bikubeoppl", "transdermaloppl", "gran til enteromikst",
  // Forkortelser fra PIM-navn («Metoprolol deptab 50mg», «Omeprazol entkaps 20mg»)
  "(?:enterogran|depgran|gran)(?: (?:t|i)(?: miks?t?| kaps)?)?", "kons t(?:il)? miks?t?", "pu\\+væ(?: t(?: liniment)?)?", "pu(?: t)?", "p t",
  "inf\\/injsu", "miks\\/rektalvæske?", "dråp", "dep", "ent", "miks?", "subst", "subs", "su", "pl",
  "plast", "depotpl", "infkon", "infkons", "infko", "infkoinj", "infk", "infsu", "infsub", "infinj", "infinhinjs", "injsu", "injsub",
  "inhpu", "inhpulv", "inhaer", "endos", "disp", "kon",
].join("|");
const ANIMAL = "(?:hund|katt|storfe|kalv|gris|svin|hest|ponni|sau|geit|ilder|kanin|kylling|kalkun|høns|due|fisk|prydfugl|reptil)";
const ANIMALS = `${ANIMAL}(?:(?:, ?|&| og )${ANIMAL})*`;
// Smak og dyreart som følger rett etter formen («tyggetab med appelsinsmak», «tyggetab hund»), tas med ut.
const EXTRA_FORM_RE = new RegExp(
  `${asWord(EXTRA_FORM_WORDS).source}(?: med \\S*smak| (?:til )?${ANIMALS}(?![\\p{L}/,-]))*`,
  "giu",
);
const TABLET_RE = new RegExp(`(?<=\\S )${asWord(TABLET_WORDS).source}`, "giu");
// Dyreart og smak sist i navnet («Isaderm vet gel hund», «Daktarin oralgel med appelsinsmak»)
const TRAILING_ANIMALS_RE = new RegExp(` (?:til )?${ANIMALS}$`, "iu");
const TRAILING_FLAVOUR_RE = / med \S*smak$/iu;
const SKIN_FORM = "krem|salve|gel|liniment|sjampo";
// «Divigel gel» og «Sinkliniment liniment»: formen står allerede i navnet.
const REPEATED_SKIN_FORM_RE = new RegExp(`(\\p{L}{2,}(${SKIN_FORM}))\\s+\\2(?!\\p{L})`, "giu");
const ENDS_IN_VET_OR_GEL_RE = new RegExp(`(?:(?<!\\p{L})vet\\.?(?: .*)?|(?:${SKIN_FORM}))$`, "iu");

function stripExtraFormWords(name: string): string {
  const stripped = name
    .replace(EXTRA_FORM_RE, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(TRAILING_FLAVOUR_RE, "")
    .replace(REPEATED_SKIN_FORM_RE, "$1");
  const withoutAnimals = stripped.replace(TRAILING_ANIMALS_RE, "");
  return (ENDS_IN_VET_OR_GEL_RE.test(withoutAnimals) ? withoutAnimals : stripped) || name;
}

// Uten styrke: bare tabletter og kapsler tas bort, resten av formen skrives ut.
function formatNameWithoutStrength(name: string): string {
  return name
    .replace(TABLET_RE, " ")
    .replace(/(?<=\S )miks?t(?!\p{L})/giu, "mikstur")
    .replace(/(?<=\S )dråp(?!\p{L})/giu, "dråper")
    .replace(REPEATED_SKIN_FORM_RE, "$1")
    .replace(/(?<=\p{L}) \d+\+\d+\s*$/u, "") // pakning: «plaster 5+5»
    .replace(/\s+/g, " ")
    .trim();
}

// Disse blir stående når preparatet ikke har noen styrke («Infludo dråper»).
const KEPT_WITHOUT_STRENGTH = new Set(["spray", "dråper", "dr"]);

function stripDosageFormFromName(name: string, hasStrength: boolean): string {
  const tokens = name.replace(/\s+/g, " ").trim().split(" ").filter(Boolean);

  if (tokens.length === 0) return "";

  const kept = tokens.filter((t, i) => {
    if (i === 0) return true; // «Dr Greve», «Spray …»: første ord er en del av navnet
    const key = t.replace(/[()\[\]{},.;:&]+/g, "").toLowerCase();
    return !DOSAGE_FORM_TOKENS.has(key) || (!hasStrength && KEPT_WITHOUT_STRENGTH.has(key));
  });

  return kept.join(" ").replace(/\s+/g, " ").trim() || name.trim();
}

// Plassholder der en produsent sto. Uten den blir et tall foran ("Tardocillin 1200 macure")
// stående sist og ryddet bort som pakningsstørrelse, så teksten skiller seg på mer enn produsenten.
const REMOVED_PRODUCER = "\u0001";

// Selskapsformer ("Teva B.V.", "Krka d.d") tas bort når de står rett etter en produsent. Andre steder
// betyr ordene noe annet ("Mepilex Ag", "AB tea tree oil"). "SA" og "SRO" er med vilje utelatt.
const COMPANY_FORM =
  /^(?:a\/s|a\.s|as|k\.s|b\.v|n\.v|d\.d|d\.o\.o|s\.r\.o|s\.p\.a|s\.r\.l|ab|ag|aps|gmbh|inc|ltd|oy|plc)[.,]?$/i;

// Merkinger som kan stå mellom produsenten og legemiddelformen ("sun SA", "arrow LP").
const BETWEEN_PRODUCER_AND_FORM = new Set(["lp", "sa"]);

/** Fjerner selskapsformen etter produsentnavnet, og selve produsenten når den ikke skal være med. */
function applyProducerChoice(text: string, includeProducer: boolean): string {
  const tokens = text.split(" ").filter(Boolean);
  const keys = tokens.map((t) => t.replace(/[()\[\]{},.;:]+/g, "").toLowerCase());

  const nameLengthAt = (i: number) =>
    PRODUCER_NAMES.find((words) => words.every((word, n) => keys[i + n] === word))?.length ?? 0;

  const isAbbreviationAt = (i: number): boolean => {
    // «sa» med små bokstaver er en produsent, «SA» er sykehusapotekenes egne preparater og blir stående.
    if (!PRODUCER_ABBREVIATIONS.has(keys[i]) && tokens[i] !== "sa") return false;
    const onlyBefore = PRODUCER_ONLY_BEFORE[keys[i]];
    if (onlyBefore) return onlyBefore.test(keys[i + 1] ?? "");
    // Det kan stå flere produsenter etter hverandre ("brau ori inf").
    const between = BETWEEN_PRODUCER_AND_FORM.has(keys[i + 1]) || COMPANY_FORM.test(tokens[i + 1] ?? "");
    const next = i + (between ? 2 : 1);
    return (
      DOSAGE_FORM_AFTER_PRODUCER.test(tokens.slice(next).join(" ")) ||
      nameLengthAt(next) > 0 ||
      (next < tokens.length && isAbbreviationAt(next))
    );
  };

  const kept = tokens.slice(0, 1);
  for (let i = 1; i < tokens.length; ) {
    let length = nameLengthAt(i) || (isAbbreviationAt(i) ? 1 : 0);
    if (!length) {
      kept.push(tokens[i]);
      i += 1;
      continue;
    }
    while (PRODUCER_SUFFIXES.has(keys[i + length])) length += 1;
    kept.push(...(includeProducer ? tokens.slice(i, i + length) : [REMOVED_PRODUCER]));
    i += length;
    while (COMPANY_FORM.test(tokens[i] ?? "")) i += 1;
  }

  return kept.join(" ");
}

/**
 * Pakningsstørrelsen som står sist i et PIM/HV-varenavn: "100", "13,5", "30x1",
 * "2x90x1", "11+42" eller "3x56 doser". Tom streng når navnet ikke slutter med en.
 * "+" må stå uten mellomrom, ellers leses "SPF 50+ 250" som én størrelse.
 */
export function packSizeFromName(name: string): string {
  const text = (name ?? "").replace(/\s+/g, " ").trim();
  const match = text.match(
    /\s(\d+(?:,\d+)?(?:(?:\s*x\s*|\+)\d+(?:,\d+)?)*(?:\s*(?:doser?|stk\.?))?)$/i,
  );
  return match?.[1] ?? "";
}

/** Pakningsstørrelsen til et søketreff. FEST har ingen: et tall sist der er del av navnet. */
export const packSizeOf = (med: { source?: string; varenavn: string | null }) =>
  med.source === "FEST" ? "" : packSizeFromName(med.varenavn ?? "");

export function formatPreparatRowText(
  row: {
    baseText: string | null;
    producerText: string | null;
    packSize: string | null;
  },
  opts: { includeManufacturer: boolean; includePackSize: boolean },
): string {
  const baseText = (row.baseText ?? "").trim();
  if (!baseText) return "";

  // Begge tekstene har samme styrke; de skiller seg bare på produsentnavnet.
  let out = (opts.includeManufacturer && row.producerText?.trim()) || baseText;

  const packSize = (row.packSize ?? "").trim();
  if (opts.includePackSize && packSize) {
    const escaped = packSize.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    if (!new RegExp(`\\s${escaped}\\s*$`).test(out)) {
      out = `${out} ${packSize}`;
    }
  }

  return out;
}

// Allergivaksiner i smelte-/sublingvaltablett. Styrken (SQ-T, SQ-HDM, SQ-Bet) sier brukeren
// lite og gjør teksten tung å lese, så preparatet står bare med merkenavnet i standardteksten.
const KUN_MERKENAVN = ["Grazax", "Itulazax", "Acarizax"];

type PreparatNavn = {
  varenavn: string | null;
  // Sources differ; support both spellings.
  navnForStyrke?: string | null;
  navnFormStyrke?: string | null;
  farmaloggNumber?: string | null;
};

const NESESPRAY_RE = /(?<![\p{L}\p{N}])nesespray(?![\p{L}\p{N}])/iu;

// Nesesprayene i katalogen, og svarene harFlereStyrker allerede har funnet.
let nesesprayer: { tekst: string; med: PreparatNavn }[] = [];
const flereStyrkerCache = new Map<string, boolean>();

/** Katalogen meldes inn når den er lastet, slik at nesesprayer med flere styrker kan stå med styrke. */
export function setNesesprayKatalog(meds: PreparatNavn[]) {
  nesesprayer = [];
  flereStyrkerCache.clear();
  for (const med of meds) {
    const tekst = (med.navnForStyrke ?? med.navnFormStyrke ?? med.varenavn ?? "").toLowerCase();
    if (/nesespr|nespr/.test(tekst)) nesesprayer.push({ tekst, med });
  }
}

/**
 * Finnes nesesprayen i flere styrker? Merket («Imigran» og «Imigran Juvenil») og måten styrken er oppgitt på
 * må være like. Da sammenlignes ikke 2 mg/ml med 200 mcg/dose, og Otrivin Comp holdes utenfor Otrivin.
 */
function harFlereStyrker(name: string, strengthText: string): boolean {
  if (!strengthText) return false;
  const merke = name.split(" ")[0].toLowerCase();
  const enhet = (styrke: string) => styrke.replace(/\d+(?:[.,]\d+)?/g, "#");
  const key = `${merke} ${enhet(strengthText)}`;

  let svar = flereStyrkerCache.get(key);
  if (svar === undefined) {
    svar = nesesprayer.some(({ tekst, med }) => {
      if (!tekst.startsWith(merke)) return false;
      const annen = readNameAndStrength(med, false);
      return (
        NESESPRAY_RE.test(annen.name) &&
        annen.name.split(" ")[0].toLowerCase() === merke &&
        enhet(annen.strengthText) === enhet(strengthText) &&
        annen.strengthText !== strengthText
      );
    });
    flereStyrkerCache.set(key, svar);
  }
  return svar;
}

/** Leser navn og styrke ut av katalogteksten. Styrken er tom når den ikke finnes eller ikke hjelper leseren. */
function readNameAndStrength(med: PreparatNavn, includeProducer: boolean) {
  const nfsRaw = (med.navnForStyrke ?? med.navnFormStyrke ?? "").trim();
  const nfs = writeOutForms(settInnStyrke(nfsRaw.replace(/\s+/g, " "), med.farmaloggNumber))
    .replace(/(\d) ?(?:gram|gr\.)(?!\p{L})/giu, "$1 g") // "70 gr." er vekt, ikke «grå»
    .trim();

  const readStrength = findStrength(nfs);
  // Startpakninger med allergener lister hver flaske («10 RI/ml/10 RI/ml/300 RI/ml»). Hver styrke tas med én
  // gang, og er det flere enn to, hjelper listen ikke leseren.
  const flasker = /(?:RI|IC|SQ-E)\/ml/.test(readStrength) ? [...new Set(readStrength.split(/(?<=\/ml)\//))] : [];
  const picked = flasker.length > 2 ? "" : readStrength;

  const strength = picked
    .replace(/\s*\/\s*/g, "/")
    .replace(/\s*%/g, " %")
    .replace(/%(?=\p{L})/gu, "% ")
    .replace(/\s+/g, " ")
    .trim();
  const strengthText = normalizeStrengthText(flasker.length ? flasker.join("/") : strength);

  // Only treat comma as a field separator when it is followed by whitespace (", ").
  // This avoids cutting decimal commas like "0,1mg/ml" or "2,5".
  const nameAndForm = nfs.replace(/,\s+.*$/, "").trim();
  const head = applyProducerChoice(nameAndForm, includeProducer);

  // Styrken fjernes før teksten kuttes ved legemiddelformen, ellers kan kuttet dele den i to
  // og la rester stå igjen i navnet. Den legges til igjen til slutt.
  const pickedPattern = picked
    .replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
    .replace(/\s+/g, "\\s*")
    .replace(/\//g, "\\s*\\/\\s*");
  let headWithoutStrength = head;
  const found = picked ? new RegExp(`${WORD_START}${pickedPattern}${WORD_END}`, "iu").exec(head) : null;
  if (found) {
    const after = head.slice(found.index + found[0].length);
    // Etter en prosentstyrke kan det stå pakning ("0,9% 6x30") som ikke skal bli med i navnet.
    const onlyPack = picked.includes("%") && new RegExp(`^${TRAILING_PACK}$`, "iu").test(after);
    headWithoutStrength = `${head.slice(0, found.index)} ${onlyPack ? "" : after}`;
  }

  // Skråstrek-former deles ikke i to: "inf/inj" og "t/inj" kuttes i sin helhet.
  const formWords = picked ? FORM_WORDS_WITH_STRENGTH : FORM_WORDS;
  const formStart = new RegExp(`(?:\\binf(?: ?kon)? ?)?(?:\\S*\\/)?\\b(?:${formWords})\\b`, "i");
  const beforeForm = headWithoutStrength.split(formStart)[0]?.trim() ?? "";
  const nameFromNfs = beforeForm.replace(/\s+/g, " ").trim();

  const varenavn = writeOutForms((med.varenavn ?? "").trim());
  const fallbackName = applyProducerChoice(varenavn, includeProducer);
  let rawName = nameFromNfs || fallbackName;

  // Er teksten kuttet ved en legemiddelform, står pakningen etter formen. Et tall foran formen er da en
  // del av navnet («Prevenar 13 inj») og skal ikke ryddes bort som pakning. Har preparatet styrke, tas
  // tallet likevel ut: «Mercilon 28 150 mcg/20 mcg» kan leses som 28 150 mcg.
  const keepTrailingNumber = !picked && Boolean(nameFromNfs) && nameFromNfs.length < headWithoutStrength.replace(/\s+/g, " ").trim().length;

  // Drop trailing pack-size tokens that often appear at the end of PIM/HV names.
  // Handles "... 24 24 stk." (Norwegian pack-size format) and plain trailing numbers like "... 120".
  // Keep strengths intact (we already extracted `strength` separately).
  rawName = rawName
    .replace(/[,;:]+\s*$/g, " ") // rest etter kuttet form: "øre/øyedr,". «+» beholdes ("f50+", "50+").
    .replace(/\s+\d+\s*x\s*\d+\s*(?:doser?|stk\.?)\s*$/gi, " ") // "3x56 doser", "3 x 56 stk."
    .replace(
      // Pakning midt i navnet: "3x16", "60x0,25". Mål ("10x20 cm") og produkter med mål i
      // mm/cm (kanyler, kompresser) røres ikke.
      /\d\s*(?:cm|mm)\b/i.test(rawName)
        ? /(?!)/
        : /(?<=\s)\d+x\d+(?:[.,]\d+)?(?=\s|$)(?!\s*(?:cm|mm|m|g|ml|l)(?![\p{L}\p{N}]))/giu,
      " ",
    )
    // «3x30x1» er pakning når preparatet har styrke. Uten styrke er det gjerne mål («madrasstrekk 75x160x20»).
    .replace(picked ? /(?<=\s)\d+(?:x\d+){2,}(?:,\d+)?(?=\s|$)/giu : /(?!)/, " ")
    .replace(/\s+\d+\s*(?:doser?|stk\.?)\s*$/gi, " ")            // "120 doser", "60 stk"
    .replace(/(?:\s+\d+)+\s*stk\.?\s*$/gi, " ")  // "24 24 stk." / "24stk"
    .replace(keepTrailingNumber ? /(?!)/ : /(?:\s+\d+){2,}\s*$/g, " ") // "24 24" (two+ consecutive pack-count numbers)
    .replace(keepTrailingNumber ? /(?!)/ : /\s+\d+(?:[.,]\d+)?\s*$/g, " ") // single trailing number or decimal
    .replace(/\s+/g, " ")
    .trim();

  // Strip dosage-form tokens (enterotab/depottab/smeltetab etc.)
  const withoutPlaceholder = rawName.replaceAll(REMOVED_PRODUCER, " ").replace(/\s+/g, " ").trim();
  const name = withoutPlaceholder ? stripDosageFormFromName(withoutPlaceholder, Boolean(picked)) : "";

  return { nfs, name, strength, strengthText };
}

export function formatPreparatForTemplate(
  med: PreparatNavn,
  // Produsenten tas med slik den står i preparatnavnet; FEST sitt juridiske navn brukes ikke.
  opts: { includeManufacturer?: boolean } = {},
): string {
  const merkenavn = KUN_MERKENAVN.find((navn) =>
    new RegExp(`^${navn}(?![\\p{L}\\p{N}])`, "iu").test((med.navnFormStyrke ?? med.navnForStyrke ?? med.varenavn ?? "").trim()) ||
    new RegExp(`^${navn}(?![\\p{L}\\p{N}])`, "iu").test((med.varenavn ?? "").trim()),
  );
  if (merkenavn) return merkenavn;

  const { nfs, name, strength, strengthText } = readNameAndStrength(med, opts.includeManufacturer ?? false);

  // Nesespray står uten styrke i standardteksten («Avamys nesespray»), siden styrken sier brukeren lite.
  // Finnes den i flere styrker, må styrken med («Instanyl nesespray 100 mcg/dose»).
  if (name && NESESPRAY_RE.test(name) && !harFlereStyrker(name, strengthText)) return name;

  const normalizeStrengthComparable = (value: string) =>
    value
      .toLowerCase()
      .replace(/\b(mg|g|µg|mcg|ug|mikrog|mikrogram|iu|ie|i\.e\.|mmol|ml|e)\b/g, "")
      .replace(/\s+/g, "")
      .replace(/\s*\/\s*/g, "/")
      .trim();

  if (name && strength) {
    // Bare navn og styrke: legemiddelformen som ble igjen i navnet fjernes.
    const nameOnly = stripExtraFormWords(name);
    const esc = strengthText.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    // Står styrkens tall også sist i navnet ("Metoprolol 50" + "50 mg"), tas det ut av navnet.
    const firstNumber = strength.match(/^\d+(?:[.,]\d+)?/)?.[0];
    const baseName = firstNumber
      ? nameOnly.replace(new RegExp(`\\s+${firstNumber.replace(/[.,]/g, "[.,]")}$`), "") || nameOnly
      : nameOnly;
    const hasEquivalentStrengthInName =
      normalizeStrengthComparable(baseName).endsWith(normalizeStrengthComparable(strength));

    let result = (hasEquivalentStrengthInName
      ? `${baseName.replace(/\s+\d+(?:[.,]\d+)?(?:\s*\/\s*\d+(?:[.,]\d+)?)+\s*$/i, "").trim()} ${strengthText}`
      : `${baseName} ${strengthText}`)
      .replace(/\s+/g, " ")
      .trim();

    // Deduplicate identical strengths if they still end up adjacent (e.g. "0,75 % 0,75 %")
    result = result.replace(new RegExp(`${esc}\\s+${esc}`, "i"), strengthText);

    // Fix a common artifact where "0,1mg/ml" becomes "0 0,1mg/ml"
    result = result.replace(/\b0\s+0([.,]\d)/g, "0$1").replace(/\b0\s+0,/g, "0,");

    return result.replace(/\s+/g, " ").trim();
  }

  if (name) return formatNameWithoutStrength(name);
  return nfs || "";
}

export function replaceNextPreparatToken(text: string, value: string) {
  if (!text) return text;

  // Deterministic rule:
  // - Only replace the generic PREPARAT token
  // - Never touch PREPARAT1 or PREPARAT2
  // This guarantees PREPARAT1 can never end up inside PREPARAT2
  // when only one preparat is selected.
  return text.replace(tokenRegex("PREPARAT"), value);
}

export const replaceVareTokenByCount = (text: string, count: number): string => {
  if (!text) return text;

  const replacement = count <= 1 ? "varen" : "varene";

  return (
    text
      // Ny anbefalt syntaks
      .replace(
        /(^|[^A-Z0-9_])VAREN\(E\)(?=[^A-Z0-9_]|$)/gi,
        (_m, p1: string) => `${p1}${replacement}`,
      )
      .replace(/\{\{\s*VAREN\(E\)\s*\}\}/gi, replacement)

      // Bakoverkompatibilitet
      .replace(/\{\{\s*VAREN\s*\}\}/gi, replacement)
      .replace(/\{\{\s*VARENE\s*\}\}/gi, replacement)
      .replace(/\{\{\s*VARE\(N?E?\)\s*\}\}/gi, replacement)
  );
};

export const replaceDenDeTokenByCount = (text: string, count: number): string => {
  if (!text) return text;

  const replacement = count <= 1 ? "den" : "de";

  return (
    text
      // Ny anbefalt syntaks
      .replace(
        /(^|[^A-Z0-9_])DEN_DE(?=[^A-Z0-9_]|$)/gi,
        (_m, p1: string) => `${p1}${replacement}`,
      )
      .replace(/\{\{\s*DEN_DE\s*\}\}/gi, replacement)

      // Bakoverkompatibilitet for ev. tidlige varianter
      .replace(/\{\{\s*DEN\/DE\s*\}\}/gi, replacement)
      .replace(/\{\{\s*DEN_DE\b[^}]*\}\}/gi, replacement)
  );
};

export const replaceMedisineneTokenByCount = (text: string, count: number): string => {
  if (!text) return text;

  const replacement = count <= 1 ? "medisinen" : "medisinene";

  return (
    text
      // Ny anbefalt syntaks
      .replace(
        /(^|[^A-Z0-9_])MEDISIN\(ENE\)(?=[^A-Z0-9_]|$)/gi,
        (_m, p1: string) => `${p1}${replacement}`,
      )
      .replace(/\{\{\s*MEDISIN\(ENE\)\s*\}\}/gi, replacement)

      // Bakoverkompatibilitet / aliaser
      .replace(/(^|[^A-Z0-9_])MEDISINENE(?=[^A-Z0-9_]|$)/gi, (_m, p1: string) => `${p1}${replacement}`)
      .replace(/\{\{\s*MEDISINENE\s*\}\}/gi, replacement)
  );
};

// Token-matching skal speile visningen i render.tsx: et token UTEN {{ }} må stå i
// VERSALER for å telle. Ellers blir vanlige ord i brødteksten – «dosering»,
// «dato», «pakke», «preparat» – tolket som tokens, og kopieringen krever
// utfylling av felter som aldri vises i teksten. Inne i {{ }} godtas alle
// skrivemåter, slik render.tsx også gjør (se isReservedBraceToken).
// Samme resonnement som for PAKKE i replacePakkeTokens.
const anyCaseSource = (word: string) =>
  word.replace(/[A-Z]/g, (c) => `[${c}${c.toLowerCase()}]`);

/**
 * Regex-kilde for et token. `indexPattern` er det som følger navnet – f.eks.
 * `"\\d*"`, `"(\\d*)"` for en capture-gruppe, eller et konkret tall.
 * Merk: med capture-gruppe gir mønsteret to grupper (én for {{ }}-varianten og
 * én for den bare) – bruk `m[1] ?? m[2]`.
 */
export function tokenRegexSource(name: string, indexPattern = ""): string {
  return `\\{\\{\\s*${anyCaseSource(name)}${indexPattern}\\s*\\}\\}|\\b${name}${indexPattern}\\b`;
}

export function tokenRegex(name: string, indexPattern = "", flags = ""): RegExp {
  return new RegExp(tokenRegexSource(name, indexPattern), flags);
}

export function replaceNextTallToken(text: string, value: string) {
  // Replace ONLY the next (first) occurrence.
  // Supports {{TALL}}, {{TALL1}}, TALL, TALL1
  return text.replace(tokenRegex("TALL", "\\d*"), value);
}

export function replaceTallTokens(text: string, value: string) {
  // Replace ALL occurrences.
  // Supports {{TALL}}, {{TALL1}}, TALL, TALL1
  return text.replace(tokenRegex("TALL", "\\d*", "g"), value);
}

export function templateHasTallToken(text: string): boolean {
  return tokenRegex("TALL", "\\d*").test(text);
}

export function getTallTokenIndices(text: string): number[] {
  const indices = new Set<number>();

  const re = tokenRegex("TALL", "(\\d*)", "g");
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    const raw = (m[1] ?? m[2] ?? "").trim();
    if (!raw) {
      indices.add(0);
    } else {
      const n = Number(raw);
      if (Number.isFinite(n)) indices.add(n);
    }
  }

  return Array.from(indices).sort((a, b) => a - b);
}

export function replaceTallTokenByIndex(text: string, index: number, value: string): string {
  if (!text) return text;
  const safeValue = value ?? "";

  if (index === 0) {
    return text.replace(tokenRegex("TALL", "", "g"), safeValue);
  }

  const re = tokenRegex("TALL", String(index), "g");

  return text.replace(re, safeValue);
}

// DOSERING er fritekst, i motsetning til TALL som valideres som et tall og styrer
// entall/flertall for PAKKE og FORMULERING. Doseringer lar seg ofte ikke uttrykke
// som ett tall – «2-3 doser inntil 4 ganger daglig» for inhalasjonsmedisiner er et
// typisk eksempel – og med nummererte tokens (DOSERING1/DOSERING2) kan én mal gi
// ulik dosering per preparat.
export function templateHasDoseringToken(text: string): boolean {
  return tokenRegex("DOSERING", "\\d*").test(text ?? "");
}

export function getDoseringTokenIndices(text: string): number[] {
  const indices = new Set<number>();

  const re = tokenRegex("DOSERING", "(\\d*)", "g");
  let m: RegExpExecArray | null;
  while ((m = re.exec(text ?? ""))) {
    const raw = (m[1] ?? m[2] ?? "").trim();
    if (!raw) {
      indices.add(0);
    } else {
      const n = Number(raw);
      if (Number.isFinite(n)) indices.add(n);
    }
  }

  return Array.from(indices).sort((a, b) => a - b);
}

export function replaceDoseringTokenByIndex(text: string, index: number, value: string): string {
  if (!text) return text;
  const safeValue = value ?? "";

  if (index === 0) {
    return text.replace(tokenRegex("DOSERING", "", "g"), safeValue);
  }

  const re = tokenRegex("DOSERING", String(index), "g");

  return text.replace(re, safeValue);
}

// FRITEKST er et helt åpent felt: hva som helst av tekst, tall, store eller små
// bokstaver, uten validering og uten avledet grammatikk. Flere maler har en
// plassholder som verken er dosering eller tall – en fraktkode eller rabattkode
// som limes inn per kunde er det typiske tilfellet. DOSERING kunne vært brukt,
// men det feltet er smalt og heter noe annet enn det det da fylles med.
// Nummererte tokens (FRITEKST1/FRITEKST2) gir flere frie felt i samme mal.
//
// Som for DATO og PAKKE er kun STORE bokstaver et token, slik at ordet
// «fritekst» i vanlig brødtekst står i fred.
export function templateHasFritekstToken(text: string): boolean {
  return tokenRegex("FRITEKST", "\\d*").test(text ?? "");
}

export function getFritekstTokenIndices(text: string): number[] {
  const indices = new Set<number>();

  const re = tokenRegex("FRITEKST", "(\\d*)", "g");
  let m: RegExpExecArray | null;
  while ((m = re.exec(text ?? ""))) {
    const raw = (m[1] ?? m[2] ?? "").trim();
    if (!raw) {
      indices.add(0);
    } else {
      const n = Number(raw);
      if (Number.isFinite(n)) indices.add(n);
    }
  }

  return Array.from(indices).sort((a, b) => a - b);
}

export function replaceFritekstTokenByIndex(text: string, index: number, value: string): string {
  if (!text) return text;
  // Verdien settes inn slik brukeren skrev den – ingen normalisering av tegn,
  // store/små bokstaver eller mellomrom inni. Det er hele poenget med tokenet.
  const safeValue = value ?? "";

  if (index === 0) {
    return text.replace(tokenRegex("FRITEKST", "", "g"), safeValue);
  }

  const re = tokenRegex("FRITEKST", String(index), "g");

  return text.replace(re, safeValue);
}

export function templateHasPakkeToken(text: string): boolean {
  // Case-sensitivt: kun store bokstaver PAKKE er et token. Det vanlige norske
  // ordet «pakke»/«pakker» i vanlig brødtekst skal IKKE tolkes som token –
  // samme regel som visningen (render.tsx) og øvrige tokens (DATO m.fl.).
  return /\{\{\s*PAKKE\s*\}\}|\bPAKKE\b/.test(text ?? "");
}

// "pakke" ved nøyaktig 1, ellers "pakker" (også ved tomt/ugyldig tall).
export function pakkeWordForValue(value: string): string {
  const n = Number((value ?? "").trim().replace(",", "."));
  return Number.isFinite(n) && n === 1 ? "pakke" : "pakker";
}

// Erstatt PAKKE-tokens med "pakke"/"pakker" ut fra NÆRMESTE foranstående TALL-token.
// Må kjøres FØR TALL-tokenene selv erstattes med tall (den leser token-posisjonene).
export function replacePakkeTokens(
  text: string,
  getTallValue: (index: number) => string,
): string {
  if (!text) return text;
  // Case-sensitivt (ingen /i): kun store bokstaver TALL/PAKKE er tokens. Ellers
  // ville det vanlige ordet «pakke» i brødteksten blitt tolket som et PAKKE-token
  // og pluralisert til «pakker» ved kopiering – i strid med visningen (render.tsx
  // splitter også case-sensitivt) og øvrige tokens (DATO erstattes med \bDATO\b/g).
  const re = /\{\{\s*TALL(\d*)\s*\}\}|\bTALL(\d*)\b|\{\{\s*PAKKE\s*\}\}|\bPAKKE\b/g;
  let lastTallIdx: number | null = null;
  return text.replace(re, (match, braceIdx, plainIdx) => {
    if (/PAKKE/i.test(match)) {
      const val = lastTallIdx != null ? getTallValue(lastTallIdx) : "";
      return pakkeWordForValue(val);
    }
    const raw = (braceIdx ?? plainIdx ?? "").trim();
    lastTallIdx = raw ? Number(raw) : 0;
    return match; // behold TALL-tokenet – det erstattes i eget steg
  });
}

// Alternativ-gruppe: {{alternativ 1 / alternativ 2 / alternativ 3}}. Kun tekst som
// eksplisitt er pakket inn i {{ }} og inneholder "/" telles – vanlig "/" ellers i
// malen (f.eks. "og/eller") berøres ikke.
const ALT_GROUP_RE = () => /\{\{([^{}]*\/[^{}]*)\}\}/g;

const splitAltSegments = (inner: string): string[] =>
  inner
    .split("/")
    .map((s) => s.trim())
    .filter(Boolean);

export function templateHasAltToken(text: string): boolean {
  if (!text) return false;
  const re = ALT_GROUP_RE();
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    if (splitAltSegments(m[1]).length >= 2) return true;
  }
  return false;
}

/** Antall alternativ-grupper i malen, i rekkefølgen de forekommer. */
export function getAltGroupCount(text: string): number {
  if (!text) return 0;
  const re = ALT_GROUP_RE();
  let count = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    if (splitAltSegments(m[1]).length >= 2) count += 1;
  }
  return count;
}

/**
 * Erstatt hver alternativ-gruppe med det valgte alternativet (rå tekst, kan
 * fortsatt inneholde andre tokens som DATO/PREPARAT1 – de resolves i egne steg).
 * `getSelected(occurrenceIndex)` returnerer valgt segment-indeks, eller null hvis
 * ikke valgt ennå (da beholdes gruppen uendret – kopiering skal være blokkert før
 * dette kan skje).
 */
export function replaceAltGroups(
  text: string,
  getSelected: (occurrenceIndex: number) => number | null,
): string {
  if (!text) return text;
  const re = ALT_GROUP_RE();
  let occurrence = -1;
  return text.replace(re, (match, inner: string) => {
    const segments = splitAltSegments(inner);
    if (segments.length < 2) return match;
    occurrence += 1;
    const selected = getSelected(occurrence);
    if (selected == null || !segments[selected]) return match;
    return segments[selected];
  });
}

// Reserverte token-navn som også kan stå i {{ }} (f.eks. {{TALL}}). Disse skal
// IKKE tolkes som valgfri setning eller alternativ-gruppe.
const RESERVED_BRACE_TOKEN_RE =
  /^(?:TALL\d*|PAKKE|KLOKKESLETT_DAG|DATO_MND|DATO|VIRKESTOFF|FORMULERING\d*|DOSERING\d*|FRITEKST\d*|PREPARAT\d*|DEN_DE|VAREN\(E\)|MEDISIN\(ENE\)|XX)$/i;

export function isReservedBraceToken(inner: string): boolean {
  return RESERVED_BRACE_TOKEN_RE.test((inner ?? "").trim());
}

// Avkryssbar setning. To varianter, som telles i samme rekkefølge de forekommer:
//   [[ ... ]]  – kan nestes: innholdet kan inneholde alternativ-grupper
//                ({{a / b}}), tokens ({{TALL}}, FORMULERING …) og skråstrek.
//   {{setning}} – eldre variant uten skråstrek. Grupper MED "/" er
//                alternativ-grupper (se over), og kjente tokens i {{ }} er ikke
//                valgfrie.
// Rekkefølgen i alternasjonen betyr at [[ ... ]] konsumeres som ett hele, så en
// indre {{ }} aldri telles separat.
const OPTIONAL_ANY_RE = () => /\[\[[\s\S]+?\]\]|\{\{([^{}/]+)\}\}/g;

/** Antall avkryssbare setninger i malen, i rekkefølgen de forekommer. */
export function getOptionalGroupCount(text: string): number {
  if (!text) return 0;
  const re = OPTIONAL_ANY_RE();
  let count = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    if (m[0].startsWith("[[")) {
      if (m[0].slice(2, -2).trim()) count += 1;
      continue;
    }
    // {{ }}-variant: m[1] er innholdet.
    if (m[1] != null && !isReservedBraceToken(m[1]) && m[1].trim()) count += 1;
  }
  return count;
}

/**
 * Indeksene (samme telling som i getOptionalGroupCount) til avkryssbare setninger som
 * inneholder et DOSERING-felt. Brukes til å velge dem bort automatisk når flere preparater
 * er lagt inn, siden én felles dosering da ikke stemmer for alle.
 */
export function getOptionalGroupIndicesWithDosering(text: string): number[] {
  if (!text) return [];
  const re = OPTIONAL_ANY_RE();
  const hasDosering = (s: string) => /\bDOSERING\d*\b/i.test(s);
  const indices: number[] = [];
  let count = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    let inner: string | null = null;
    if (m[0].startsWith("[[")) {
      const body = m[0].slice(2, -2);
      if (body.trim()) inner = body;
    } else if (m[1] != null && !isReservedBraceToken(m[1]) && m[1].trim()) {
      inner = m[1];
    }
    if (inner === null) continue;
    if (hasDosering(inner)) indices.push(count);
    count += 1;
  }
  return indices;
}

/**
 * Fjern bortvalgte avkryssbare setninger og pakk ut resten (uten [[ ]] / {{ }}).
 * Begge variantene håndteres i samme venstre-til-høyre-pass, så forekomst-
 * indeksene stemmer med rekkefølgen render teller dem i. Rydder opp doble
 * mellomrom som oppstår der en setning ble fjernet midt i en linje, og mellomrom
 * som blir stående foran tegnsetting når setningen sto rett foran den
 * ("... legen har skrevet [[(...)]]." ga ellers "... skrevet ."). Innholdet i en
 * beholdt [[...]] pakkes ut uendret, så indre {{a / b}} og tokens resolves i
 * senere steg.
 */
export function replaceOptionalGroups(
  text: string,
  isRemoved: (occurrenceIndex: number) => boolean,
): string {
  if (!text) return text;
  let occurrence = -1;
  let removedAny = false;
  const re = /\[\[([\s\S]+?)\]\]( ?)|\{\{([^{}/]+)\}\}( ?)/g;
  let result = text.replace(
    re,
    (
      match: string,
      bracketInner: string | undefined,
      bracketTrailing: string | undefined,
      braceInner: string | undefined,
      braceTrailing: string | undefined,
    ) => {
      // [[ ... ]]-variant.
      if (bracketInner !== undefined) {
        if (!bracketInner.trim()) return match;
        occurrence += 1;
        if (isRemoved(occurrence)) {
          removedAny = true;
          return "";
        }
        return bracketInner.trim() + (bracketTrailing ?? "");
      }

      // {{ fritekst }}-variant.
      if (braceInner === undefined || isReservedBraceToken(braceInner) || !braceInner.trim()) {
        return match;
      }
      occurrence += 1;
      if (isRemoved(occurrence)) {
        removedAny = true;
        return "";
      }
      return braceInner.trim() + (braceTrailing ?? "");
    },
  );
  if (removedAny) {
    result = result
      .replace(/ {2,}/g, " ")
      .replace(/ +([.,;:!?])/g, "$1")
      .replace(/ +$/gm, "");
  }
  return result;
}

export function templateHasKlokkeslettDagToken(text: string): boolean {
  return /\{\{\s*KLOKKESLETT_DAG\s*\}\}|\bKLOKKESLETT_DAG\b/i.test(text ?? "");
}

// For forhåndsvisning i frasemodus ("i løpet av dagen"): fjern «(innen) klokken/kl.»
// rett foran tokenet, men BEHOLD selve tokenet så det fortsatt vises som chip.
// Speiler prefiks-fjerningen i replaceKlokkeslettDagTokens slik at preview og
// kopiert tekst blir like.
export function stripKlokkenPrefixBeforeToken(text: string): string {
  if (!text) return text;
  return text.replace(
    /\b(?:innen\s+)?(?:klokken|klokka|kl\.?)\s+(\{\{\s*KLOKKESLETT_DAG\s*\}\}|\bKLOKKESLETT_DAG\b)/gi,
    "$1",
  );
}

export function replaceKlokkeslettDagTokens(text: string, value: string): string {
  if (!text) return text;
  const v = value ?? "";
  const tokenRe = /\{\{\s*KLOKKESLETT_DAG\s*\}\}|\bKLOKKESLETT_DAG\b/gi;

  // Frasemodus (verdien starter ikke med et siffer, f.eks. "i løpet av dagen"):
  // fjern «(innen) klokken/kl.» rett foran tokenet så setningen leser naturlig
  // («... ber vi om tilbakemelding i løpet av dagen.»). Vanlige klokkeslett
  // ("14 i dag") starter med siffer og beholder «innen klokken» uendret.
  const isPhrase = v.trim().length > 0 && !/^\d/.test(v.trim());
  if (isPhrase) {
    const withPrefix =
      /\b(?:innen\s+)?(?:klokken|klokka|kl\.?)\s+(?:\{\{\s*KLOKKESLETT_DAG\s*\}\}|\bKLOKKESLETT_DAG\b)/gi;
    return text.replace(withPrefix, v).replace(tokenRe, v);
  }

  return text.replace(tokenRe, v);
}

export function migrateLegacyClockTallTokens(text: string): string {
  if (!text) return text;
  // Migrate legacy templates like "klokken TALL" / "kl TALL1" to the explicit clock token.
  return text.replace(
    /\b(klokken|kl)\.?\s+(?:\{\{\s*TALL\d*\s*\}\}|\bTALL\d*\b)/gi,
    (_m, prefix: string) => `${prefix} KLOKKESLETT_DAG`,
  );
}

// New helpers for DATO tokens
export function replaceNextDatoToken(text: string, value: string) {
  // Replace ONLY the next (first) occurrence.
  // Supports {{DATO}} and DATO
  return text.replace(tokenRegex("DATO"), value);
}

export function replaceDatoTokens(text: string, value: string) {
  // Replace ALL occurrences.
  // Supports {{DATO}} and DATO
  return text.replace(tokenRegex("DATO", "", "g"), value);
}

export function templateHasDatoToken(text: string): boolean {
  return tokenRegex("DATO").test(text);
}

export function templateHasDatoMndToken(text: string): boolean {
  return tokenRegex("DATO_MND").test(text ?? "");
}

export function getFormuleringTokenIndices(text: string): number[] {
  const indices = new Set<number>();

  const re = tokenRegex("FORMULERING", "(\\d*)", "g");
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    const raw = (m[1] ?? m[2] ?? "").trim();
    if (!raw) indices.add(0);
    else {
      const n = Number(raw);
      if (Number.isFinite(n)) indices.add(n);
    }
  }

  return Array.from(indices).sort((a, b) => a - b);
}

export function replaceFormuleringTokenByIndex(text: string, index: number, value: string): string {
  if (!text) return text;
  const safeValue = value ?? "";

  if (index === 0) {
    return text.replace(tokenRegex("FORMULERING", "", "g"), safeValue);
  }

  const re = tokenRegex("FORMULERING", String(index), "g");
  return text.replace(re, safeValue);
}

export function replaceDatoMndTokens(text: string, value: string) {
  if (!text) return text;
  return text.replace(tokenRegex("DATO_MND", "", "g"), value);
}

export function replaceNextDatoMndToken(text: string, value: string) {
  if (!text) return text;
  return text.replace(tokenRegex("DATO_MND"), value);
}

export function usePreparatRows() {
  const [preparatRows, setPreparatRows] = useState<PreparatRow[]>([
    {
      id: 0,
      picked: null,
      pickedKey: null,
      baseText: null,
      producerText: null,
      packSize: null,
    },
  ]);

  const addPreparatRow = useCallback(() => {
    setPreparatRows((prev) => {
      const nextId = (prev[prev.length - 1]?.id ?? 0) + 1;
      return [
        ...prev,
        {
          id: nextId,
          picked: null,
          pickedKey: null,
          baseText: null,
          producerText: null,
          packSize: null,
        },
      ];
    });
  }, []);

  const removePreparatRow = useCallback((id: number) => {
    setPreparatRows((prev) => {
      const next = prev.filter((r) => r.id !== id);
      return next.length
        ? next
        : [
            {
              id: 0,
              picked: null,
              pickedKey: null,
              baseText: null,
              producerText: null,
              packSize: null,
            },
          ];
    });
  }, []);

  const setPickedForRow = useCallback(
    (id: number, picked: string | null, pickedKey?: string | null) => {
      setPreparatRows((prev) =>
        prev.map((r) =>
          r.id === id
            ? {
                ...r,
              picked,
              pickedKey: picked ? (pickedKey ?? r.pickedKey ?? picked) : null,
              baseText: picked ? r.baseText : null,
              producerText: picked ? r.producerText : null,
              packSize: picked ? r.packSize : null,
            }
          : r,
        ),
      );
    },
    [],
  );

  const resetPreparatRows = useCallback(() => {
    setPreparatRows([
      {
        id: 0,
        picked: null,
        pickedKey: null,
        baseText: null,
        producerText: null,
        packSize: null,
      },
    ]);
  }, []);

  const clearPreparats = useCallback(() => {
    setPreparatRows([
      {
        id: 0,
        picked: null,
        pickedKey: null,
        baseText: null,
        producerText: null,
        packSize: null,
      },
    ]);
  }, []);

  // Preparatnavn skrevet rett i teksten før noe varenummer er valgt.
  const addFreeTextPreparat = useCallback((text: string) => {
    setPreparatRows((prev) => {
      const nextId = (prev[prev.length - 1]?.id ?? 0) + 1;
      const kept = prev.filter((r) => r.picked);
      return [
        ...kept,
        {
          id: nextId,
          picked: text,
          pickedKey: `fritekst-${nextId}`,
          baseText: null,
          producerText: null,
          packSize: null,
          freeText: true,
        },
      ];
    });
  }, []);

  const addPickedPreparat = useCallback(
    (
      picked: string,
      pickedKey?: string | null,
      meta?: {
        baseText?: string | null;
        producerText?: string | null;
        packSize?: string | null;
      },
    ) => {
      setPreparatRows((prev) => {
        const key = String((pickedKey ?? picked).trim());

        const alreadyPicked = prev
          .map((r) => r.pickedKey ?? r.picked)
          .filter(Boolean)
          .includes(key);

        if (alreadyPicked) return prev;

        const nextId = (prev[prev.length - 1]?.id ?? 0) + 1;
        // Et valgt varenummer erstatter fritekst som er skrevet inn på forhånd.
        const kept = prev.filter((r) => r.picked && !r.freeText);
        return [
          ...kept,
          {
            id: nextId,
            picked,
            pickedKey: key,
            baseText: meta?.baseText ?? null,
            producerText: meta?.producerText ?? null,
            packSize: meta?.packSize ?? null,
            inkontinensutstyr: erInkontinensutstyr(meta?.baseText ?? picked),
          },
        ];
      });
    },
    [],
  );

  // Rettet fellesnavn for inkontinensutstyr. null = standardnavnet.
  const setGruppenavn = useCallback((ids: number[], gruppenavn: string | null) => {
    setPreparatRows((prev) => prev.map((r) => (ids.includes(r.id) ? { ...r, gruppenavn } : r)));
  }, []);

  const removePreparatById = useCallback((id: number) => {
    setPreparatRows((prev) => {
      const remaining = prev.filter((r) => r.id !== id);
      return remaining.length > 0
        ? remaining
        : [
            {
              id: 0,
              picked: null,
              pickedKey: null,
              baseText: null,
              producerText: null,
              packSize: null,
            },
          ];
    });
  }, []);

  const reformatPickedPreparats = useCallback(
    (
      formatter: (row: Pick<PreparatRow, "picked" | "baseText" | "producerText" | "packSize">) =>
        | string
        | null,
    ) => {
      setPreparatRows((prev) =>
        prev.map((row) => {
          if (!row.picked || row.freeText) return row;
          const nextPicked = formatter(row);
          return { ...row, picked: (nextPicked ?? row.picked).trim() };
        }),
      );
    },
    [],
  );

  return {
    preparatRows,
    addPreparatRow,
    removePreparatRow,
    setPickedForRow,
    resetPreparatRows,
    clearPreparats,
    addPickedPreparat,
    addFreeTextPreparat,
    removePreparatById,
    reformatPickedPreparats,
    setGruppenavn,
    /** Setter tilbake rader som er tatt vare på tidligere. */
    restorePreparatRows: setPreparatRows,
  };
}

export function formatPreparatList(values: Array<string | null | undefined>): string {
  const items = values.map((v) => (v ?? "").trim()).filter(Boolean);
  if (items.length === 0) return "";
  if (items.length === 1) return items[0];
  if (items.length === 2) return `${items[0]} og ${items[1]}`;
  return `${items.slice(0, -1).join(", ")} og ${items[items.length - 1]}`;
}

export function replacePreparatTokenWithList(text: string, listValue: string) {
  if (!text) return text;

  // Only replace generic PREPARAT tokens.
  // IMPORTANT: do NOT touch PREPARAT1 / PREPARAT2 here, otherwise
  // PREPARAT2 may accidentally become PREPARAT1 when only one
  // preparat is present (the issue seen when pasting text back
  // into the editor).
  return text.replace(/\{\{\s*PREPARAT\s*\}\}|\bPREPARAT\b/g, listValue);
}

export function replacePreparatTokensPrimarySecondary(
  text: string,
  primary: string | null | undefined,
  secondary: string | null | undefined,
) {
  let out = text;

  const p = (primary ?? "").trim();
  let s = (secondary ?? "").trim();

  // If only one preparat is selected some pipelines accidentally
  // pass the same value twice. In that case we MUST treat secondary
  // as missing so PREPARAT2 remains visible in the template.
  if (p && s && p === s) {
    s = "";
  }

  if (p) {
    out = out.replace(/\{\{\s*PREPARAT1\s*\}\}|\bPREPARAT1\b/g, p);
  }

  if (s) {
    out = out.replace(/\{\{\s*PREPARAT2\s*\}\}|\bPREPARAT2\b/g, s);
  }

  return out;
}

export type StandardTekstTokenGroup = "PREPARAT" | "TALL" | "VARE" | "ANNET";

export type StandardTekstTokenDef = {
  label: string;
  insert: string;
  help?: string;
  group?: StandardTekstTokenGroup;
};

export const STANDARDTEKST_TOKEN_DEFS: StandardTekstTokenDef[] = [
  { label: "PREPARAT1", insert: "PREPARAT1", help: "Første preparat", group: "PREPARAT" },
  { label: "PREPARAT2", insert: "PREPARAT2", help: "Andre preparat", group: "PREPARAT" },
  { label: "VIRKESTOFF", insert: "VIRKESTOFF", help: "Virkestoff fra valgt preparat", group: "PREPARAT" },
  { label: "DEN_DE", insert: "DEN_DE", help: "Setter inn den (1 preparat) eller de (flere preparater)", group: "PREPARAT" },
  { label: "DOSERING", insert: "DOSERING", help: "Fri tekst for dosering (f.eks. «2 tabletter daglig» eller «2-3 doser inntil 4 ganger daglig»)", group: "ANNET" },
  { label: "DOSERING1", insert: "DOSERING1", help: "Dosering for preparat 1", group: "ANNET" },
  { label: "DOSERING2", insert: "DOSERING2", help: "Dosering for preparat 2", group: "ANNET" },
  {
    label: "FRITEKST",
    insert: "FRITEKST",
    help: "Helt fritt felt – tekst, tall, store og små bokstaver (f.eks. en fraktkode)",
    group: "ANNET",
  },
  { label: "FRITEKST1", insert: "FRITEKST1", help: "Andre frie felt i samme tekst", group: "ANNET" },
  { label: "FRITEKST2", insert: "FRITEKST2", help: "Tredje frie felt i samme tekst", group: "ANNET" },
  { label: "FORMULERING", insert: "FORMULERING", help: "Fri tekst (f.eks. tablett/kapsel/nesespray)", group: "ANNET" },
  { label: "FORMULERING1", insert: "FORMULERING1", help: "Formulering for preparat 1", group: "ANNET" },
  { label: "FORMULERING2", insert: "FORMULERING2", help: "Formulering for preparat 2", group: "ANNET" },
  { label: "KLOKKESLETT_DAG", insert: "KLOKKESLETT_DAG", help: "Klokkeslett med dag (f.eks. 11 i dag)", group: "ANNET" },

  { label: "TALL", insert: "TALL", help: "Første tall", group: "TALL" },
  { label: "TALL1", insert: "TALL1", help: "Andre tall", group: "TALL" },
  { label: "PAKKE", insert: "PAKKE", help: "Skriver «pakke»/«pakker» ut fra tallet foran", group: "TALL" },
  {
    label: "ALTERNATIV",
    insert: "{{alternativ 1 / alternativ 2}}",
    help: "Bruker velger ett alternativ før kopiering. Skill med skråstrek: {{a / b}}",
    group: "ANNET",
  },
  {
    label: "VALGFRI SETNING",
    insert: "[[Denne setningen kan velges bort.]]",
    help: "Setning i [[ ]] tas med som standard, men kan krysses av. Kan inneholde tokens og alternativ.",
    group: "ANNET",
  },

  { label: "VAREN(E)", insert: "VAREN(E)", group: "VARE" },
  { label: "MEDISIN(ENE)", insert: "MEDISIN(ENE)", help: "Setter inn medisinen (1 preparat) eller medisinene (flere preparater)", group: "VARE" },

  { label: "DATO", insert: "DATO", help: "Dato (DD.MM.YYYY)", group: "ANNET" },
  { label: "DATO_MND", insert: "DATO_MND", help: "Måned/år (MM.YYYY)", group: "ANNET" },
];

// \b i JavaScript regner ikke æ, ø og å som bokstaver, så «øyedr» ble aldri truffet.
// Ordgrensene bygges derfor selv.
const formWord = (pattern: string) =>
  new RegExp(`(?<![a-zæøå])(?:${pattern})(?![a-zæøå])`);

// Rekkefølgen teller: første treff vinner. Mønstrene dekker både hele ord og
// forkortelsene i FEST og PIM (enterotab, entkaps, inhpu, nesespr …).
const FORMULERING_RULES: Array<[RegExp, string]> = [
  // Teststrimler for blodsukker (Accu-Chek, Contour, FreeStyle, OneTouch …) og andre teststrimler.
  // Navnene varierer: strimmel, teststrimmel, blodsukkstrim, blodsukkerstriml, «glukose u/brik»,
  // «blodsukkertest». Pastastrimler til stomi hører ikke hjemme her.
  [
    /^(?!.*(?<![a-zæøå])pasta(?![a-zæøå]))(?=.*(?:(?<![a-zæøå])[a-zæøå]*strim(?:m?el|l|ler)?(?![a-zæøå])|glukose [um]\/brik|(?<![a-zæøå])blodsukkertest(?![a-zæøå])|(?<![a-zæøå])blodsukkerte(?![a-zæøå])))/,
    "teststrimmel",
  ],
  // Doseres i «doser»: inhalasjon, nesespray, injeksjon, krem og liniment.
  [formWord("inh|inhpulv|inhpu|inhp|inhaer|inhdamp|inhalasjon[a-zæøå]*"), "doser"],
  [formWord("nesespray|nesesprayer|nesespr|nespr|nese spray"), "doser"],
  [formWord("(?:depot|auto|inf|infko)?inj(?:su|sub|eksjon[a-zæøå]*)?"), "doser"],
  [formWord("[a-zæøå]*krem(?:er)?"), "doser"],
  [formWord("lin|liniment(?:er)?"), "doser"],

  [formWord("depotplaster|depotplastre|depotplast|depotpl"), "depotplaster"],
  [formWord("tyggegummi"), "tyggegummi"],

  [formWord("(?:depot)?(?:tyggetab|tyggtab|tygtab|tytab|tyggetablett(?:er)?)"), "tyggetablett"],
  [formWord("enterotab|enttab|etab|enterodepottab|entdeptab|enterotablett(?:er)?"), "enterotablett"],
  [formWord("depottab|deptab|depotab|detab|dtab|depottablett(?:er)?"), "depottablett"],
  [formWord("smeltetab|smelttab|smeltab|smtab|velotab|smeltetablett(?:er)?"), "smeltetablett"],
  [formWord("sublingvaltab|sublingtab|subltab|subtab|sublingvaltablett(?:er)?"), "sublingvaltablett"],
  [formWord("brusetab|brustab|brutab|brusetablett(?:er)?"), "brusetablett"],
  [formWord("sugetab|sugetablett(?:er)?"), "sugetablett"],
  [formWord("vag tab|vagtab|vaginaltab|vaginaltablett(?:er)?"), "vaginaltablett"],
  [formWord("bukkaltab|bukkaltablett(?:er)?"), "bukkaltablett"],
  [formWord("tab|tabl|tbl|disptab|tablett(?:er)?"), "tablett"],

  [formWord("enterokaps|enterokap|entkaps|enterokapsel|enterokapsler"), "enterokapsel"],
  [formWord("depotkaps|depkaps|dkaps|depotkap|depotkapsel|depotkapsler"), "depotkapsel"],
  [formWord("vag kaps|vaginalkaps|vaginalkapsel|vaginalkapsler"), "vaginalkapsel"],
  [formWord("kaps|kapsel|kapsler"), "kapsel"],

  [formWord("inf|infk|infko|infkon|infkons|infsu|infusjon(?:er|svæske)?"), "infusjon"],
  // Flytende preparat til å drikke doseres i ml, som i Lagerbeholdning.
  [formWord("mikst|mikstur(?:er)?|sirup"), "ml"],
  [formWord("munnskyllevæske|munnvann"), "munnskyllevæske"],
  [formWord("rektalvæske"), "rektalvæske"],
  [formWord("enterogran|enterogranulat"), "enterogranulat"],
  [formWord("depotgran|depotgranulat"), "depotgranulat"],
  [formWord("gran|granulat(?:er)?"), "granulat"],
  [formWord("plaster|plastre"), "plaster"],

  [formWord("(?:depot)?(?:øyedr|oyedr|øyedråper?)"), "øyedråpe"],
  [formWord("øredr|oredr|øredråper?"), "øredråpe"],
  [formWord("nesedr|nesedråper?"), "nesedråpe"],
  [formWord("dr|dråper?"), "dråpe"],
  [formWord("stikkpille(?:r)?|stikkpil|stikkp|supp"), "stikkpille"],
  [formWord("vagitorie(?:r)?"), "vagitorie"],

  [formWord("(?:øye|nese|rektal|munn|sink|sår)?salve(?:r)?"), "salve"],
  [formWord("(?:øye|oral|vag|vaginal|dental|munn|transdermal|rektal|intestinal|periodontal)?gel(?:er)?"), "gel"],
  [formWord("munnspray|munnspr"), "munnspray"],
  [formWord("(?:sublingval|hud|transdermal)?spray(?:er)?|sublspray|sublspr"), "spray"],
  [formWord("pastill(?:er)?"), "pastill"],
  [formWord("(?:sublingval|bukkal|munnsmeltende )?film"), "film"],
];

const matchFormulering = (values: unknown[]): string => {
  const hay = values
    .map((v) => (typeof v === "string" ? v.toLowerCase() : ""))
    .filter(Boolean)
    .join(" ");

  return FORMULERING_RULES.find(([re]) => re.test(hay))?.[1] ?? "";
};

// Utleder formulering (tablett, kapsel, …) fra et preparat/navn, til FORMULERING-tokenet.
export const deriveFormuleringBase = (m: any): string =>
  matchFormulering([
    m?.navnForStyrke,
    m?.navnFormStyrke,
    m?.nameFormStrength,
    m?.varenavn,
    m?.name,
    m?.displayName,
    m?.label,
  ]) || matchFormulering([m?.searchText]);
