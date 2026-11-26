window.WEEKS_META = {
  1: { stage: 'Sisseelamine', targetRIR: '3', defaultRIR: '3', totalSets: 60, rule: 'Leia sobivad raskused ja jäta igas seerias ~3 kordust varusse (RIR 3).' },
  2: { stage: 'Korduste lisamine', targetRIR: '2–3', defaultRIR: '2', totalSets: 60, rule: 'Tavamaht (60 seeriat). Varu 2–3 kordust; lisa kordusi seal, kus tehnika lubab.' },
  3: { stage: 'Tavamaht', targetRIR: '1–2', defaultRIR: '2', totalSets: 60, rule: 'Põhiharjutustes varu ~2, väiksemates 1–2 kordust. Tõsta raskust kordusvahemiku täitumisel.' },
  4: { stage: 'Kergem nädal (Deload)', targetRIR: '4', defaultRIR: '4', totalSets: 35, isDeload: true, rule: 'Taastumisnädal: vähendatud seeriate arv, jäta ~4 kordust varusse.' },
  5: { stage: 'Tavamahu taastamine', targetRIR: '3', defaultRIR: '3', totalSets: 60, rule: 'Taasta tavamaht ~3 korduse varuga. Neljapäeval küljeplank mõlemale poole.' },
  6: { stage: 'Intensiivsuse tõus', targetRIR: '1–2', defaultRIR: '2', totalSets: 60, rule: 'Põhiharjutustes varu ~2, väiksemates 1–2 kordust. Topeltprogressioon + kontrollitud 2–3s negatiiv.' },
  7: { stage: 'Tippmahu nädal', targetRIR: '1–2', defaultRIR: '2', totalSets: 60, rule: 'Hoia tehnika range ja liikumisulatus võrreldav. Ära ohverda kontrolli raskuse nimel.' },
  8: { stage: 'Võrdlusnädal', targetRIR: '1–2', defaultRIR: '2', totalSets: 60, rule: 'Võrdle N1 ja N8 tulemusi sarnase varuga. Pärast N8 saad alustada uut tsüklit.' }
};

window.MOLLER_OPTIONS = [
  { ml: 0, label: '0 ml', sub: 'Võtmata', d3: 0 },
  { ml: 5, label: '5 ml', sub: '10 µg D3', d3: 10 },
  { ml: 10, label: '10 ml', sub: '20 µg (Siht)', d3: 20 },
  { ml: 15, label: '15 ml', sub: '30 µg D3', d3: 30 }
];

window.UNIVERSAL_MEAL_SLOTS = [
  { id: 'hommik', title: '1. Hommikusöök', hint: '2 muna, Kreeka jogurt, puuvili, mesi, pähklivõi' },
  { id: 'louna', title: '2. Lõunasöök (tööl / väljas)', hint: 'Söökla, R-Kiosk või kaasavõetud toit' },
  { id: 'oode', title: '3. Õhtuoode (enne trenni)', hint: 'Kana/sealiha + riis/pasta/oad' },
  { id: 'ohtu', title: '4. Õhtusöök / vahepala', hint: 'Kohupiim, sai või muu taastav eine' }
];

window.QUICK_FOOD_TAGS = [
  'Munad', 'Kreeka jogurt', 'Kana / Liha', 'Riis / Pasta',
  'Oad tomatikastmes', 'Söökla lõuna', 'R-Kiosk', 'Kohupiim / Skyr',
  'Sai / Leib', 'Puuvili / Pähklivõi'
];

window.MUSCLE_LABELS = {
  chest: { name: 'Rind', optMin: 8, optMax: 14 },
  back: { name: 'Selg', optMin: 10, optMax: 16 },
  shoulders: { name: 'Õlad', optMin: 8, optMax: 14 },
  quads: { name: 'Reie esiosa', optMin: 8, optMax: 14 },
  hamstrings: { name: 'Tagareis / tuhar', optMin: 6, optMax: 12 },
  calves: { name: 'Sääred', optMin: 6, optMax: 12 },
  biceps: { name: 'Biitseps', optMin: 6, optMax: 12 },
  triceps: { name: 'Triitseps', optMin: 6, optMax: 12 },
  core: { name: 'Kere / kõht', optMin: 6, optMax: 14 }
};

window.WORKOUT_DAYS = {
  E: {
    code: 'E', dayIndex: 0, isWeekendFree: false,
    shortTitle: 'Üla 1', fullTitle: 'Esmaspäev — Ülakeha 1', durationText: '60–75 min',
    exercises: [
      {
        id: 'E1', name: 'Lamades surumine kangiga',
        setsNormal: 3, setsDeload: 2, setsQuick: 3,
        repRange: '6–8', minRep: 6, maxRep: 8, stepKg: 2.5,
        restSec: 150, restLabel: '2,5 min',
        variants: ['Kangiga', 'Hantlitega (1 hantli kg)', 'Rinna trenažöör'],
        muscles: { chest: 1.0, triceps: 0.5, shoulders: 0.5 },
        tempo: '2–3s alla, pausita üles',
        noteHint: 'Kangi koguraskus (hantlitel 1 hantli kg).'
      },
      {
        id: 'E2', name: 'Kummargil kangi tõmbed vastu kõhtu',
        setsNormal: 3, setsDeload: 2, setsQuick: 3,
        repRange: '6–8', minRep: 6, maxRep: 8, stepKg: 2.5,
        restSec: 150, restLabel: '2,5 min',
        muscles: { back: 1.0, biceps: 0.5 },
        tempo: 'Tõmme nabani, 2s kontrollitud langetus',
        noteHint: 'Kangi koguraskus. Hoia selja nurk stabiilne.'
      },
      {
        id: 'E3', name: 'Kaldpingil hantlitega surumine',
        setsNormal: 2, setsDeload: 1, setsQuick: 0,
        repRange: '8–10', minRep: 8, maxRep: 10, stepKg: 2.0, isDumbbell: true,
        restSec: 105, restLabel: '90–120 s',
        muscles: { chest: 1.0, shoulders: 0.5, triceps: 0.4 },
        tempo: '2–3s sügav venitus alla',
        noteHint: 'Märgi ühe hantli raskus (kg).'
      },
      {
        id: 'E4', name: 'Istudes ploki tõmbed vastu kõhtu, kitsas haare',
        setsNormal: 2, setsDeload: 1, setsQuick: 0,
        repRange: '10–12', minRep: 10, maxRep: 12, stepKg: 5.0,
        restSec: 105, restLabel: '90–120 s',
        muscles: { back: 1.0, biceps: 0.4 },
        tempo: '1s abaluude kokkuvedu lõpus, 2s tagasi',
        noteHint: 'Kitsas haare; võrdle sama plokijaama raskusi.'
      },
      {
        id: 'E5', name: 'Kangi surumine pea kohale seistes',
        setsNormal: 2, setsDeload: 1, setsQuick: 2,
        repRange: '6–8', minRep: 6, maxRep: 8, stepKg: 2.0,
        restSec: 120, restLabel: '2 min',
        muscles: { shoulders: 1.0, triceps: 0.5, core: 0.3 },
        tempo: 'Tuhar ja kõht pinges, 2s kontrollitud langetus',
        noteHint: 'Kangi koguraskus seistes.'
      },
      {
        id: 'E6', name: 'Prantsuse surumine VÕI ploki allasurumine',
        setsNormal: 2, setsDeload: 1, setsQuick: 2,
        repRange: '10–12', minRep: 10, maxRep: 12, stepKg: 2.5,
        restSec: 75, restLabel: '60–90 s',
        variants: ['Prantsuse surumine', 'Ploki allasurumine'],
        muscles: { triceps: 1.0 },
        tempo: 'Küünarnukid paigal, 2s negatiiv',
        noteHint: 'Hoia valitud varianti mitu nädalat järjest.'
      }
    ]
  },
  T: {
    code: 'T', dayIndex: 1, isWeekendFree: false,
    shortTitle: 'Ala 1', fullTitle: 'Teisipäev — Alakeha 1 ja kõht', durationText: '60–80 min',
    exercises: [
      {
        id: 'T1', name: 'Kükk kangiga',
        setsNormal: 3, setsDeload: 2, setsQuick: 3,
        repRange: '6–8', minRep: 6, maxRep: 8, stepKg: 2.5,
        restSec: 150, restLabel: '2,5 min',
        muscles: { quads: 1.0, hamstrings: 0.5, core: 0.4 },
        tempo: '2–3s kontrollitud laskumine, jõuline tõus',
        noteHint: 'Kangi koguraskus, ühtlane sügavus.'
      },
      {
        id: 'T2', name: 'Rumeenia jõutõmme',
        setsNormal: 3, setsDeload: 2, setsQuick: 3,
        repRange: '8–10', minRep: 8, maxRep: 10, stepKg: 2.5,
        restSec: 150, restLabel: '2,5 min',
        muscles: { hamstrings: 1.0, back: 0.4 },
        tempo: '3s puusa taha viimine, tunneta tagareie venitust',
        noteHint: 'Kui haare väsib enne jalgu, kasuta tõsterihmasid.'
      },
      {
        id: 'T3', name: 'Jalapress',
        setsNormal: 2, setsDeload: 1, setsQuick: 0,
        repRange: '10–12', minRep: 10, maxRep: 12, stepKg: 5.0,
        restSec: 120, restLabel: '2 min',
        muscles: { quads: 1.0, hamstrings: 0.3 },
        tempo: '2s alla ilma alaselga pingilt tõstmata',
        noteHint: 'Võrdle ainult sama masina raskusi.'
      },
      {
        id: 'T4', name: 'Säärte pöialetõusud',
        setsNormal: 3, setsDeload: 2, setsQuick: 2,
        repRange: '15–20', minRep: 15, maxRep: 20, stepKg: 5.0,
        restSec: 75, restLabel: '60–90 s',
        variants: ['Trenažööril', 'Hantliga'],
        muscles: { calves: 1.0 },
        tempo: '1s paus all venituses, 1s paus üleval',
        noteHint: 'Täielik liikumisulatus ilma põrketa.'
      },
      {
        id: 'T5', name: 'Kõhulihased negatiivsel kaldpingil raskusega',
        setsNormal: 2, setsDeload: 1, setsQuick: 2,
        repRange: '12–20', minRep: 12, maxRep: 20, stepKg: 2.5,
        restSec: 75, restLabel: '60–90 s', defaultZeroWeight: true,
        muscles: { core: 1.0 },
        tempo: 'Rulli selgroog lülide kaupa, 2s alla',
        noteHint: 'Märgi lisaraskus rinnal (keharaskusega = 0 kg).'
      },
      {
        id: 'T6', name: 'Plank',
        setsNormal: 2, setsDeload: 1, setsQuick: 0,
        repRange: '20–75 s', minRep: 45, maxRep: 75, stepKg: 0,
        restSec: 60, restLabel: '60 s', defaultZeroWeight: true, isPlank: true,
        muscles: { core: 1.0 },
        tempo: 'Tuhar ja kõht tugevalt pinges',
        noteHint: 'Märgi sekundid. Lõpeta enne alaselja vajumist.'
      }
    ]
  },
  K: {
    code: 'K', dayIndex: 2, isWeekendFree: false,
    shortTitle: 'Üla 2', fullTitle: 'Kolmapäev — Ülakeha 2', durationText: '60–75 min',
    exercises: [
      {
        id: 'K1', name: 'Lõuatõmbed (4–8) VÕI ploki allatõmbed (8–10)',
        setsNormal: 3, setsDeload: 2, setsQuick: 3,
        repRange: '4–8 / 8–10', minRep: 5, maxRep: 8, stepKg: 2.5,
        restSec: 150, restLabel: '2,5 min', defaultZeroWeight: true, isBodyweight: true,
        variants: ['Keharaskusega', 'Lisaraskusega', 'Abiga', 'Plokil (8–10)'],
        muscles: { back: 1.0, biceps: 0.5 },
        tempo: 'Täielikust rippest lõug üle kangi, 2s alla',
        noteHint: 'Keharaskusega kasvata kordusi 3×5 -> 3×8, seejärel lisa raskust.'
      },
      {
        id: 'K2', name: 'Hantlitega istudes üles surumine',
        setsNormal: 2, setsDeload: 1, setsQuick: 2,
        repRange: '8–10', minRep: 8, maxRep: 10, stepKg: 2.0, isDumbbell: true,
        restSec: 120, restLabel: '2 min',
        muscles: { shoulders: 1.0, triceps: 0.5 },
        tempo: '2s kontrollitud langetus kõrvade kõrguseni',
        noteHint: 'Märgi ühe hantli raskus (kg).'
      },
      {
        id: 'K3', name: 'Rööbaspuudel surumine',
        setsNormal: 2, setsDeload: 1, setsQuick: 2,
        repRange: '6–10', minRep: 6, maxRep: 10, stepKg: 2.5,
        restSec: 120, restLabel: '2 min', defaultZeroWeight: true, isBodyweight: true,
        variants: ['Keharaskusega (0 kg)', 'Lisaraskusega', 'Abiga'],
        muscles: { chest: 0.7, triceps: 1.0, shoulders: 0.4 },
        tempo: '2s kontrollitud laskumine, ära lukusta jõnksuga',
        noteHint: 'Märgi lisaraskus (keharaskusega = 0 kg).'
      },
      {
        id: 'K4', name: 'Hantlitega lendamine küljele',
        setsNormal: 3, setsDeload: 2, setsQuick: 2,
        repRange: '12–15', minRep: 12, maxRep: 15, stepKg: 1.0, isDumbbell: true,
        restSec: 75, restLabel: '60–90 s',
        muscles: { shoulders: 1.0 },
        tempo: 'Ilma kehahoovõtuta, 2s langetus',
        noteHint: 'Märgi ühe hantli raskus (kg).'
      },
      {
        id: 'K5', name: 'Lendamine ettekallutatult',
        setsNormal: 2, setsDeload: 1, setsQuick: 0,
        repRange: '12–15', minRep: 12, maxRep: 15, stepKg: 1.0, isDumbbell: true,
        restSec: 75, restLabel: '60–90 s',
        muscles: { shoulders: 1.0, back: 0.3 },
        tempo: 'Vii küünarnukid laiali, 2s tagasi',
        noteHint: 'Tagumisele õlale; ühe hantli raskus (kg).'
      },
      {
        id: 'K6', name: 'Biitsepsitõsted kangiga seistes',
        setsNormal: 2, setsDeload: 1, setsQuick: 0,
        repRange: '8–12', minRep: 8, maxRep: 12, stepKg: 2.5,
        restSec: 75, restLabel: '60–90 s',
        muscles: { biceps: 1.0 },
        tempo: 'Küünarnukid külgedel paigal, 2–3s alla',
        noteHint: 'Kangi koguraskus (kg).'
      },
      {
        id: 'K7', name: 'Haamertõsted hantlitega',
        setsNormal: 2, setsDeload: 1, setsQuick: 0,
        repRange: '10–12 (20 kokku)', minRep: 10, maxRep: 20, stepKg: 2.0, isDumbbell: true,
        restSec: 75, restLabel: '60–90 s',
        muscles: { biceps: 1.0 },
        tempo: 'Kontrollitud vaheldumisi või koos, 2s alla',
        noteHint: 'Ühe hantli raskus (20 kokku = 10 mõlemale käele).'
      }
    ]
  },
  N: {
    code: 'N', dayIndex: 3, isWeekendFree: false,
    shortTitle: 'Ala 2', fullTitle: 'Neljapäev — Alakeha 2 ja kõht', durationText: '60–75 min',
    exercises: [
      {
        id: 'N1', name: 'Kükk kangiga VÕI jalapress',
        setsNormal: 3, setsDeload: 2, setsQuick: 3,
        repRange: '10–12', minRep: 10, maxRep: 12, stepKg: 5.0,
        restSec: 120, restLabel: '2 min',
        variants: ['Jalapress', 'Kükk kangiga'],
        muscles: { quads: 1.0, hamstrings: 0.3 },
        tempo: '2–3s kontrollitud laskumine',
        noteHint: 'Võrdle sama varianti eraldi teisipäevasest kükist.'
      },
      {
        id: 'N2', name: 'Reie sirutus trenažööril',
        setsNormal: 2, setsDeload: 1, setsQuick: 0,
        repRange: '12–15', minRep: 12, maxRep: 15, stepKg: 5.0,
        restSec: 75, restLabel: '60–90 s',
        muscles: { quads: 1.0 },
        tempo: '1s tipus hoidmine, 2s alla',
        noteHint: 'Kontrollitud liikumisulatus.'
      },
      {
        id: 'N3', name: 'Reie kõverdus trenažööril',
        setsNormal: 3, setsDeload: 2, setsQuick: 3,
        repRange: '10–12', minRep: 10, maxRep: 12, stepKg: 5.0,
        restSec: 90, restLabel: '90 s',
        muscles: { hamstrings: 1.0 },
        tempo: 'Puusad pingil paigal, 2–3s negatiiv',
        noteHint: 'Hoia sama seade ja pingi seadistus.'
      },
      {
        id: 'N4', name: 'Säärte pöialetõusud',
        setsNormal: 3, setsDeload: 2, setsQuick: 2,
        repRange: '15–20', minRep: 15, maxRep: 20, stepKg: 5.0,
        restSec: 75, restLabel: '60–90 s',
        variants: ['Trenažööril', 'Hantliga'],
        muscles: { calves: 1.0 },
        tempo: '1s all venituses, 1s üleval',
        noteHint: 'Trenažööril või hantliga.'
      },
      {
        id: 'N5', name: 'Jalgade tõsted rippus',
        setsNormal: 2, setsDeload: 1, setsQuick: 2,
        repRange: '8–15', minRep: 10, maxRep: 15, stepKg: 0,
        restSec: 75, restLabel: '60–90 s', defaultZeroWeight: true, isBodyweight: true,
        muscles: { core: 1.0 },
        tempo: 'Ilma kiikumiseta, keera vaagen üles',
        noteHint: 'Ilma kiikumiseta; vajadusel põlved kõverdatud.'
      },
      {
        id: 'N6', name: 'Vene keerd / Küljeplank',
        setsNormal: 2, setsDeload: 1, setsQuick: 0,
        repRange: '20 kokku', minRep: 20, maxRep: 20, stepKg: 0,
        restSec: 60, restLabel: '60 s', defaultZeroWeight: true,
        muscles: { core: 1.0 },
        tempo: 'Kontrollitud kerelihaste pinge',
        noteHint: 'N1–N4 Vene keerd (2×20), N5–N8 Küljeplank (sekundid V/P).'
      }
    ]
  },
  R: { code: 'R', dayIndex: 4, isWeekendFree: true, shortTitle: 'Vaba', fullTitle: 'Reede — Taastumine või vaba trenn', durationText: 'Vaba vorm', exercises: [] },
  L: { code: 'L', dayIndex: 5, isWeekendFree: true, shortTitle: 'Vaba', fullTitle: 'Laupäev — Taastumine või vaba trenn', durationText: 'Vaba vorm', exercises: [] },
  P: { code: 'P', dayIndex: 6, isWeekendFree: true, shortTitle: 'Vaba', fullTitle: 'Pühapäev — Taastumine või vaba trenn', durationText: 'Vaba vorm', exercises: [] }
};

window.ALL_DAYS_WEEK = [
  { code: 'E', name: 'Esmaspäev', index: 0, workout: 'Ülakeha 1' },
  { code: 'T', name: 'Teisipäev', index: 1, workout: 'Alakeha 1 + kõht' },
  { code: 'K', name: 'Kolmapäev', index: 2, workout: 'Ülakeha 2' },
  { code: 'N', name: 'Neljapäev', index: 3, workout: 'Alakeha 2 + kõht' },
  { code: 'R', name: 'Reede', index: 4, workout: 'Taastumine / Vaba trenn' },
  { code: 'L', name: 'Laupäev', index: 5, workout: 'Taastumine / Vaba trenn' },
  { code: 'P', name: 'Pühapäev', index: 6, workout: 'Taastumine / Vaba trenn' }
];

window.FEELING_LABELS = {
  1: { text: '1 — Kurnatud' },
  2: { text: '2 — Väsinud' },
  3: { text: '3 — Tavaline' },
  4: { text: '4 — Hea' },
  5: { text: '5 — Väga hea' }
};
