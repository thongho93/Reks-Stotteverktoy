// Varer der PIM bare har tallet og ikke enheten («Losartan/HCT teva tab 50/12,5 30»). Uten enhet kan ikke
// styrken leses fra navnet, og den falt bort i standardteksten. Styrkene her er slått opp per varenummer i
// FEST, Felleskatalogen eller produsentens preparatomtale. Ikke legg til en vare uten å slå den opp.
const VARENUMRE_PER_STYRKE: Record<string, number[]> = {
  "160 mg": [183386, 351744, 275419], // Acetylsalisylsyre, Acetylsalisyl, Propal
  "10000 SQ-E/ml": [546069, 546010], // Alutard
  "245 mg": [414621, 478124], // Tenofovir
  "2,5 mg": [201879, 332998], // Temesta
  "75 mg": [499151], // Acetylsalisylsyre
  "500 mg/400 IE": [516880, 165534, 531751, 454125], // Calcigran, Kalsium, Nycoplus
  "20 mg/12,5 mg": [11998, 20007, 19996, 18592, 19086], // Lisinopril/HCT, Enalapril/HCT
  "10 mg/12,5 mg": [11987, 19126, 18570], // Lisinopril/HCT
  "50 mg/12,5 mg": [74298, 96192, 96203, 74309, 50604, 568254, 710759], // Losartan/HCT
  "100 mg/12,5 mg": [519914, 106432, 108124, 30977, 508111, 27221], // Losartan/HCT
  "25 mg/100 mg": [144030], // Sinemet
  "160 mg/12,5 mg": [406719, 89053, 155201, 125121, 257997, 249057, 89042], // Valsartan/HCT
  "80 mg/12,5 mg": [520389, 89031, 599485, 519980, 429646, 336611, 89020], // Valsartan/HCT
  "320 mg/12,5 mg": [421140, 564016, 130188, 241504], // Valsartan/HCT
  "8 mg/12,5 mg": [29570, 384490], // Candesartan/HCT
  "16 mg/12,5 mg": [191568, 40475, 492337, 120419, 102924], // Candesartan/HCT, Kandesartan/HCT
  "150 mg/300 mg": [96060], // Combivir
  "150 mg/12,5 mg": [85763, 508047], // Irbesartan/HCT
  "5 mg/10 mg/15 mg/20 mg": [559014], // Memantine
  "1200 mg": [495645], // Mezavant
  "300 mg/12,5 mg": [33353, 500969], // Irbesartan/HCT
  "50 mg/12,5 mg/200 mg": [42951], // Stalevo
  "100 mg/25 mg/200 mg": [42961], // Stalevo
  "150 mg/37,5 mg/200 mg": [42970], // Stalevo
  "500 mg": [627, 628, 166031, 37288, 480935, 463558, 321620, 192458, 204824, 260601, 219928, 46754, 629], // Paracetamol, Pemetrexed, Vancomycin
  "0,5 mg": [111154], // Nitroglycerin
  "100 mg": [418246, 302118, 424122, 551519, 233315], // Pemetrexed, Spironolactone, Anidulafungin-Phar
  "300 mg": [525756, 238564], // Orfiril, Pentacarinat
  "55 mikrog/22 mikrog": [32592, 187764, 164105], // Anoro
  "400 mg": [135615, 398082, 451293], // Targocid, Abilify
  "9 mg/2 mg": [564827], // NexGard
  "2,5 %": [242227], // Calcium
  "150 mg/144 mg/50 mg": [378630, 528538], // Veloxa
  "525 mg/504 mg/175 mg": [385268, 88834], // Veloxa
  "100000 SQ-E/ml": [367342, 276063, 367359, 282855, 278143, 278085], // Alutard, Aquag, Aquagen
  "1000 mg/800 IE": [170227], // Calcigran
  "40 mg/ml/10 mg/ml": [201967], // Depo-Medrol
  "160 mg/25 mg": [516602], // Valsartan/HCT
  "320 mg/25 mg": [78556], // Valsartan/HCT
  "60 mg": [230223, 230056], // Nurofen
  "25 mg": [92582, 221058, 369278], // Hydrochlorothiaz, Spironolactone, Solu-DecortinH
  "125 mg": [321834, 211386], // Nurofen
  "12,5 mg": [424232], // Hydrochlorothiaz
  "500 mg/800 IE": [166539], // Calcigran
  "10 mg": [243917], // Dextroamphetamine
  "15 mg": [295788], // Dextroamphetamine
  "25 mg/2,5 mg": [357963], // Comilorid-mep
  "54 mg": [210586], // Methylphenidate
  "18 mg": [229102], // Methylphenidate
  "0,5 mg/ml": [244564], // Neostigmin-Rotexmedica
  "36 mg": [248043], // Methylphenidate
  "50 mg": [255585], // Spironolactone
  "16 mg": [264007], // Methylprednisolon
  "1000 mg/200 mg": [280982], // Co-Amoxi-Mepha
  "500 mikrog": [283581, 283706], // Cosmegen
  "150 mg/ml": [296929], // Clamoxyl
  "4 mg": [299730], // Methylprednisolon
  "1000 IE/2400 IE": [556854], // Haemate
  "80 mg": [235223], // Propal
  "1000 mg": [903527, 891182], // Nycoplus
  "500 mg/200 IE": [491605], // Nycoplus
  "0,8 mg/ml": [100519], // Bromhexine
  "20 mg/ml/5 mg/ml": [404735, 596067, 30149, 30127], // Dorzolamid/Timol
  "0,05 mg/ml/5 mg/ml": [74174, 557039], // Latanoprost/Timo
  "50 mikrog/5 mikrog": [173317], // Flutiform
  "125 mikrog/5 mikrog": [403393], // Flutiform
  "1000 IE/ml": [202095, 282038], // Heparin
  "50 mg/ml/12,5 mg/ml": [317431], // Co-amoxiclav
  "25000 IE/ml": [323059], // Heparin
  "5000 IE/ml": [353444], // Heparin
};

const STYRKE_PER_VARENUMMER = new Map(
  Object.entries(VARENUMRE_PER_STYRKE).flatMap(([styrke, varenumre]) =>
    varenumre.map((varenummer) => [String(varenummer), styrke] as const),
  ),
);

/** Setter inn enheten i navnet: «Losartan/HCT teva tab 50/12,5 30» blir «… tab 50 mg/12,5 mg 30». */
export function settInnStyrke(navn: string, varenummer: string | null | undefined): string {
  const styrke = STYRKE_PER_VARENUMMER.get(String(varenummer ?? "").replace(/^0+/, ""));
  if (!styrke) return navn;

  // Tallene slik de står i katalogen, med mulig tusenskille («100 000») og «sq» bak.
  const tall = [...styrke.matchAll(/\d+(?:,\d+)?/g)].map(([t]) => (/^\d{5,}$/.test(t) ? [...t].join(" ?") : t));
  return navn.replace(new RegExp(`(?<![\\d,.])${tall.join("\\s*[/+]\\s*")}(?:\\s*sq)?(?![\\d,.])`, "i"), styrke);
}
