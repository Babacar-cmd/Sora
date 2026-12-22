import type {
  MusicChordMeasure,
  MusicNoteEvent,
  MusicPerformance,
  MusicSection,
  MusicStyle,
} from '../src/types/sora.ts';

export interface MusicSectionInput {
  name?: string;
  mood?: string;
  dynamic?: 'pp' | 'p' | 'mp' | 'mf' | 'f';
  vocalLine?: string;
  chordSymbols?: string[];
  expressionCue?: string;
}

export interface BuildMusicPerformanceInput {
  title: string;
  artist: string;
  interpretationTitle?: string;
  style?: string;
  key?: string;
  scale?: string;
  bpm?: number;
  timeSignature?: string;
  mood?: string;
  language?: string;
  harmonicAnalysis?: string;
  grooveDescription?: string;
  recommendedRange?: string;
  breathingTip?: string;
  resonanceTip?: string;
  phrasingTip?: string;
  warmupExercises?: string[];
  sections?: MusicSectionInput[];
}

const NOTE_NAMES_SHARP = [
  'C',
  'C#',
  'D',
  'D#',
  'E',
  'F',
  'F#',
  'G',
  'G#',
  'A',
  'A#',
  'B',
];

const NOTE_TO_SEMITONE: Record<string, number> = {
  C: 0,
  'B#': 0,
  'C#': 1,
  DB: 1,
  D: 2,
  'D#': 3,
  EB: 3,
  E: 4,
  FB: 4,
  F: 5,
  'E#': 5,
  'F#': 6,
  GB: 6,
  G: 7,
  'G#': 8,
  AB: 8,
  A: 9,
  'A#': 10,
  BB: 10,
  B: 11,
  CB: 11,
};

const SCALE_INTERVALS: Record<string, number[]> = {
  majeur: [0, 2, 4, 5, 7, 9, 11],
  'mineur naturel': [0, 2, 3, 5, 7, 8, 10],
  'mineur harmonique': [0, 2, 3, 5, 7, 8, 11],
  dorien: [0, 2, 3, 5, 7, 9, 10],
  mixolydien: [0, 2, 4, 5, 7, 9, 10],
  'pentatonique majeur': [0, 2, 4, 7, 9],
  'pentatonique mineur': [0, 3, 5, 7, 10],
};

const STYLE_LABELS: Record<MusicStyle, string> = {
  ballade: 'Ballade vocale',
  soul: 'Soul & Néo-Soul',
  rnb: 'R&B contemporain',
  pop: 'Pop mélodique',
  chanson_fr: 'Chanson française',
  afrobeats: 'Afrobeats',
  mbalax: 'Mbalax / Rythmes ouest-africains',
  jazz: 'Jazz vocal',
  gospel: 'Gospel & Chœur',
  acoustique: 'Acoustique épuré',
  reggae: 'Reggae / Dub doux',
  classique: 'Classique / Lyrique',
};

const STYLE_DEFAULTS: Record<
  MusicStyle,
  {
    bpm: number;
    timeSignature: '4/4' | '3/4' | '6/8';
    key: string;
    scale: string;
    groove: string;
    range: string;
    progVerse: string[];
    progChorus: string[];
  }
> = {
  ballade: {
    bpm: 74,
    timeSignature: '4/4',
    key: 'C',
    scale: 'majeur',
    groove: 'Nappes douces, arpèges réguliers sur chaque temps et soutien legato',
    range: 'Mezzo-soprano · La3 – Mi5',
    progVerse: ['C', 'G/B', 'Am7', 'Fmaj7'],
    progChorus: ['Fmaj7', 'G', 'Em7', 'Am7'],
  },
  soul: {
    bpm: 82,
    timeSignature: '4/4',
    key: 'Eb',
    scale: 'majeur',
    groove: 'Balancement ternaire feutré (shuffle léger), accords 7e et 9e chaleureux',
    range: 'Mezzo-soprano soul · Sol3 – Fa5',
    progVerse: ['Ebmaj9', 'Cm7', 'Fm7', 'Bb7'],
    progChorus: ['Abmaj7', 'Gm7', 'Cm7', 'Bb7'],
  },
  rnb: {
    bpm: 88,
    timeSignature: '4/4',
    key: 'F',
    scale: 'mineur naturel',
    groove: 'Syncope douce sur les contretemps, basse ronde et mélismes souples',
    range: 'Soprano léger / Mezzo · La3 – Fa5',
    progVerse: ['Fm7', 'Dbmaj7', 'Bbm7', 'C7'],
    progChorus: ['Dbmaj7', 'Eb', 'Cm7', 'Fm7'],
  },
  pop: {
    bpm: 108,
    timeSignature: '4/4',
    key: 'G',
    scale: 'majeur',
    groove: 'Pulse clair à la noire, dynamique progressive couplet → refrain',
    range: 'Mezzo-soprano · Sol3 – Re5',
    progVerse: ['G', 'D', 'Em7', 'Cadd9'],
    progChorus: ['C', 'G', 'D', 'Em7'],
  },
  chanson_fr: {
    bpm: 86,
    timeSignature: '3/4',
    key: 'Am',
    scale: 'mineur naturel',
    groove: 'Valse ou balancement lyrique mettant en avant la diction et les silences',
    range: 'Alto / Mezzo-soprano · Sol3 – Do5',
    progVerse: ['Am', 'Dm7', 'G7', 'Cmaj7'],
    progChorus: ['Fmaj7', 'Dm7', 'E7', 'Am'],
  },
  afrobeats: {
    bpm: 104,
    timeSignature: '4/4',
    key: 'A',
    scale: 'majeur',
    groove: 'Clé rythmique afrobeats (3-3-2), guitare étouffée et basse syncopée',
    range: 'Mezzo-soprano · La3 – Mi5',
    progVerse: ['A', 'F#m7', 'Bm7', 'E7'],
    progChorus: ['Dmaj7', 'E', 'C#m7', 'F#m7'],
  },
  mbalax: {
    bpm: 120,
    timeSignature: '6/8',
    key: 'G',
    scale: 'mixolydien',
    groove: 'Impulsion 6/8 vive inspirée du sabar, accents percussifs et phrasé lumineux',
    range: 'Mezzo-soprano dynamique · Sol3 – Fa5',
    progVerse: ['G', 'F', 'C', 'G'],
    progChorus: ['C', 'G', 'D7', 'G'],
  },
  jazz: {
    bpm: 92,
    timeSignature: '4/4',
    key: 'Bb',
    scale: 'majeur',
    groove: 'Cadences ii–V–I feutrées, swing léger et placement légèrement en arrière du temps',
    range: 'Alto / Mezzo jazz · Fa3 – Re5',
    progVerse: ['Cm7', 'F7', 'Bbmaj7', 'Gm7'],
    progChorus: ['Ebmaj7', 'Dm7', 'Cm7', 'F7'],
  },
  gospel: {
    bpm: 78,
    timeSignature: '6/8',
    key: 'Ab',
    scale: 'majeur',
    groove: 'Élan 6/8 fervent, montées progressives par renversements et harmonies amples',
    range: 'Mezzo-soprano / Soprano · Lab3 – Fa5',
    progVerse: ['Ab', 'Db/Ab', 'Eb7', 'Fm7'],
    progChorus: ['Dbmaj7', 'Ab/C', 'Bbm7', 'Eb7'],
  },
  acoustique: {
    bpm: 80,
    timeSignature: '4/4',
    key: 'D',
    scale: 'majeur',
    groove: 'Arpèges intimistes proches du silence, nuances délicates au souffle',
    range: 'Alto / Mezzo · La3 – Re5',
    progVerse: ['D', 'A', 'Bm7', 'G'],
    progChorus: ['G', 'D', 'A', 'Bm7'],
  },
  reggae: {
    bpm: 78,
    timeSignature: '4/4',
    key: 'C',
    scale: 'majeur',
    groove: 'Skank régulier sur les temps 2 et 4, basse mélodique profonde',
    range: 'Mezzo-soprano · Sol3 – Do5',
    progVerse: ['C', 'G', 'Am', 'F'],
    progChorus: ['F', 'C', 'G', 'Am'],
  },
  classique: {
    bpm: 68,
    timeSignature: '3/4',
    key: 'F',
    scale: 'majeur',
    groove: 'Respiration ample en rubato mesuré, conduite des voix et legato soyeux',
    range: 'Soprano lyrique · Do4 – Sol5',
    progVerse: ['F', 'C', 'Dm', 'Bb'],
    progChorus: ['Bb', 'F', 'C7', 'F'],
  },
};

function clampStr(val: unknown, maxLen: number, fallback = ''): string {
  if (typeof val !== 'string') return fallback;
  const trimmed = val.trim();
  if (!trimmed) return fallback;
  return trimmed.length > maxLen ? `${trimmed.slice(0, maxLen - 1).trim()}…` : trimmed;
}

export function normalizeMusicStyle(raw?: string): MusicStyle {
  const s = String(raw || '').toLowerCase();
  if (s.includes('mbalax') || s.includes('sabar') || s.includes('youssou') || s.includes('wolof')) {
    return 'mbalax';
  }
  if (s.includes('afro')) return 'afrobeats';
  if (s.includes('jazz') || s.includes('swing') || s.includes('bossa')) return 'jazz';
  if (s.includes('gospel') || s.includes('chœur') || s.includes('choeur')) return 'gospel';
  if (s.includes('soul')) return 'soul';
  if (s.includes('r&b') || s.includes('rnb') || s.includes('rap')) return 'rnb';
  if (s.includes('reggae') || s.includes('dub') || s.includes('ska')) return 'reggae';
  if (s.includes('class') || s.includes('lyriq') || s.includes('opér') || s.includes('oper')) {
    return 'classique';
  }
  if (s.includes('acoust') || s.includes('folk') || s.includes('guitare')) return 'acoustique';
  if (s.includes('chanson') || s.includes('variét') || s.includes('variet') || s.includes('franc')) {
    return 'chanson_fr';
  }
  if (s.includes('pop') || s.includes('rock') || s.includes('electro')) return 'pop';
  return 'ballade';
}

export function midiToFreq(midi: number): number {
  return Number((440 * Math.pow(2, (midi - 69) / 12)).toFixed(2));
}

export function midiToNoteName(midi: number): string {
  const pitch = ((midi % 12) + 12) % 12;
  const octave = Math.floor(midi / 12) - 1;
  return `${NOTE_NAMES_SHARP[pitch]}${octave}`;
}

function parseRootPitch(symbol: string): { root: number; rest: string; bass?: number } {
  const clean = symbol.trim();
  const slashParts = clean.split('/');
  const mainPart = slashParts[0] || 'C';
  const bassPart = slashParts[1];

  const m = mainPart.match(/^([A-Ga-g])([#b]?)(.*)$/);
  if (!m) return { root: 0, rest: '' };
  const letter = `${m[1].toUpperCase()}${m[2] === 'b' ? 'B' : m[2] === '#' ? '#' : ''}`;
  const root = NOTE_TO_SEMITONE[letter] ?? 0;
  const rest = (m[3] || '').trim();

  let bass: number | undefined;
  if (bassPart) {
    const bm = bassPart.match(/^([A-Ga-g])([#b]?)/);
    if (bm) {
      const bl = `${bm[1].toUpperCase()}${bm[2] === 'b' ? 'B' : bm[2] === '#' ? '#' : ''}`;
      bass = NOTE_TO_SEMITONE[bl];
    }
  }
  return { root, rest, bass };
}

function chordIntervals(rest: string): number[] {
  const r = rest.toLowerCase();
  if (r.includes('maj9')) return [0, 4, 7, 11, 14];
  if (r.includes('maj7')) return [0, 4, 7, 11];
  if (r.includes('m9')) return [0, 3, 7, 10, 14];
  if (r.includes('m7')) return [0, 3, 7, 10];
  if (r.startsWith('dim')) return [0, 3, 6];
  if (r.startsWith('sus4')) return [0, 5, 7];
  if (r.startsWith('sus2')) return [0, 2, 7];
  if (r.includes('add9')) return [0, 4, 7, 14];
  if (r.startsWith('m') && !r.startsWith('maj')) {
    return r.includes('7') ? [0, 3, 7, 10] : [0, 3, 7];
  }
  if (r.includes('7')) return [0, 4, 7, 10];
  return [0, 4, 7];
}

function romanNumeralForChord(
  rootPitch: number,
  rest: string,
  keyRoot: number,
  isMinorKey: boolean
): string {
  const rel = ((rootPitch - keyRoot) % 12 + 12) % 12;
  const mapMaj: Record<number, string> = {
    0: 'I',
    2: 'II',
    3: '♭III',
    4: 'III',
    5: 'IV',
    7: 'V',
    8: '♭VI',
    9: 'VI',
    10: '♭VII',
    11: 'VII',
  };
  const mapMin: Record<number, string> = {
    0: 'i',
    2: 'ii',
    3: 'III',
    5: 'iv',
    7: 'v',
    8: 'VI',
    10: 'VII',
    11: 'vii°',
  };
  let base = (isMinorKey ? mapMin[rel] : mapMaj[rel]) || 'I';
  const isMinorChord = rest.toLowerCase().startsWith('m') && !rest.toLowerCase().startsWith('maj');
  if (isMinorChord) base = base.toLowerCase();
  if (rest.includes('maj7')) return `${base}maj7`;
  if (rest.includes('m7')) return `${base}7`;
  if (rest.includes('7')) return `${base}7`;
  return base;
}

function buildChordMeasure(
  symbol: string,
  keyRoot: number,
  isMinorKey: boolean,
  durationBeats: number
): MusicChordMeasure {
  const { root, rest, bass } = parseRootPitch(symbol);
  const intervals = chordIntervals(rest);
  // Place chord voicing comfortably in octave 3/4 (MIDI 53..74)
  const baseMidi = root + 48 <= 59 ? root + 60 : root + 48;
  const midis = intervals.map((semi) => baseMidi + semi);
  const bassMidi = (bass ?? root) + 36; // warm octave 2 bass

  return {
    symbol: symbol.trim(),
    roman: romanNumeralForChord(root, rest, keyRoot, isMinorKey),
    notes: midis.map(midiToNoteName),
    midis,
    bassMidi,
    durationBeats,
  };
}

function generateExpressiveMelody(
  chords: MusicChordMeasure[],
  scaleMidis: number[],
  startBeatOffset: number,
  vocalLine: string,
  dynamic: MusicSection['dynamic'],
  isChorus: boolean
): MusicNoteEvent[] {
  const words = vocalLine
    .split(/\s+/)
    .map((w) => w.trim())
    .filter(Boolean);
  let wordIdx = 0;
  let currentBeat = startBeatOffset;
  const notes: MusicNoteEvent[] = [];

  // Choose melodic contour patterns that sound lyrical and musical
  const pattern = isChorus ? [0, 1, 2, 1] : [0, 2, 1];
  const minMelody = isChorus ? 62 : 59; // D4..G5 for chorus, B3..D5 for verse
  const maxMelody = isChorus ? 76 : 71;

  for (let ci = 0; ci < chords.length; ci++) {
    const chord = chords[ci];
    const dur = chord.durationBeats;
    const chordPitchClasses = new Set(chord.midis.map((m) => m % 12));
    const candidates = scaleMidis.filter((m) => m >= minMelody && m <= maxMelody);
    const chordTones = candidates.filter((m) => chordPitchClasses.has(m % 12));
    const pool = chordTones.length > 0 ? chordTones : candidates;

    const noteCount = dur >= 4 ? (isChorus ? 4 : 3) : 2;
    const stepDurs =
      dur === 4 && noteCount === 3
        ? [1.5, 1.0, 1.5]
        : Array.from({ length: noteCount }, () => dur / noteCount);

    for (let ni = 0; ni < stepDurs.length; ni++) {
      const pIdx = (pattern[ni % pattern.length] + ci) % pool.length;
      const midi = pool[pIdx] ?? 64;
      const noteDur = Number(stepDurs[ni].toFixed(2));
      const isLongNote = noteDur >= 1.25;
      notes.push({
        note: midiToNoteName(midi),
        midi,
        frequencyHz: midiToFreq(midi),
        startBeat: Number(currentBeat.toFixed(2)),
        durationBeats: noteDur,
        lyricCue: words.length > 0 ? words[wordIdx++ % words.length] : undefined,
        dynamic,
        vibrato: isLongNote,
      });
      currentBeat += noteDur;
    }
  }

  return notes;
}

export function buildMusicPerformance(
  input: BuildMusicPerformanceInput
): MusicPerformance {
  const requestedTitle = clampStr(input.title, 160);
  const requestedArtist = clampStr(input.artist, 120);
  if (!requestedTitle || !requestedArtist) {
    throw new Error('Le titre du morceau et le nom du chanteur sont requis.');
  }

  const style = normalizeMusicStyle(input.style);
  const defaults = STYLE_DEFAULTS[style];
  const styleLabel = STYLE_LABELS[style];

  const keyRaw = clampStr(input.key, 12, defaults.key);
  const parsedKey = parseRootPitch(keyRaw);
  const keyRoot = parsedKey.root;
  const isMinorKey =
    keyRaw.toLowerCase().includes('m') && !keyRaw.toLowerCase().includes('maj')
      ? true
      : String(input.scale || defaults.scale)
          .toLowerCase()
          .includes('mineur');
  const scaleName = clampStr(
    input.scale,
    40,
    isMinorKey ? 'mineur naturel' : defaults.scale
  );
  const scaleSteps = SCALE_INTERVALS[scaleName.toLowerCase()] ??
    (isMinorKey ? SCALE_INTERVALS['mineur naturel'] : SCALE_INTERVALS.majeur);

  const scaleMidis: number[] = [];
  for (let oct = 3; oct <= 5; oct++) {
    for (const s of scaleSteps) {
      scaleMidis.push(oct * 12 + keyRoot + s);
    }
  }

  const bpm =
    typeof input.bpm === 'number' && Number.isFinite(input.bpm)
      ? Math.min(180, Math.max(52, Math.round(input.bpm)))
      : defaults.bpm;

  const rawTs = clampStr(input.timeSignature, 8, defaults.timeSignature);
  const timeSignature: '4/4' | '3/4' | '6/8' =
    rawTs === '3/4' || rawTs === '6/8' ? rawTs : '4/4';
  const beatsPerMeasure = timeSignature === '3/4' ? 3 : timeSignature === '6/8' ? 3 : 4;

  const mood = clampStr(input.mood, 120, 'Chaleureuse, expressive et lumineuse');
  const language = clampStr(input.language, 40, 'Français');
  const interpretationTitle = clampStr(
    input.interpretationTitle,
    180,
    `Interprétation originale inspirée de « ${requestedTitle} »`
  );

  const rawSections =
    Array.isArray(input.sections) && input.sections.length > 0
      ? input.sections.slice(0, 6)
      : [
          {
            name: 'Intro instrumentale',
            mood: 'Douce et posée',
            dynamic: 'p' as const,
            vocalLine: '',
            chordSymbols: defaults.progVerse.slice(0, 2),
            expressionCue: 'Laisser respirer les harmonies avant l’entrée de la voix.',
          },
          {
            name: 'Couplet',
            mood: 'Intime et narrative',
            dynamic: 'mp' as const,
            vocalLine:
              'Sous la lumière douce du soir qui s’étend, la mélodie s’éveille lentement au creux du silence.',
            chordSymbols: defaults.progVerse,
            expressionCue: 'Voix proche, legato soyeux, attaques feutrées.',
          },
          {
            name: 'Refrain',
            mood: 'Rayonnante et ample',
            dynamic: 'mf' as const,
            vocalLine:
              'Et je laisse chanter mon cœur au fil des accords, une note libre et vraie qui traverse le temps.',
            chordSymbols: defaults.progChorus,
            expressionCue: 'Ouverture de la résonance, vibrato léger sur les finales tenues.',
          },
          {
            name: 'Outro',
            mood: 'Apaisée',
            dynamic: 'p' as const,
            vocalLine: 'Comme un écho tranquille qui s’endort doucement.',
            chordSymbols: [defaults.progVerse[0], defaults.progVerse[0]],
            expressionCue: 'Ralentir subtilement (ritardando) et fondre la dernière note.',
          },
        ];

  let beatCursor = 0;
  const sections: MusicSection[] = rawSections.map((sec, idx) => {
    const name = clampStr(sec.name, 60, `Section ${idx + 1}`);
    const isIntro = name.toLowerCase().includes('intro');
    const isChorus =
      name.toLowerCase().includes('refrain') || name.toLowerCase().includes('chorus');
    const dynamic: MusicSection['dynamic'] =
      sec.dynamic === 'pp' ||
      sec.dynamic === 'p' ||
      sec.dynamic === 'mp' ||
      sec.dynamic === 'mf' ||
      sec.dynamic === 'f'
        ? sec.dynamic
        : isChorus
          ? 'mf'
          : isIntro
            ? 'p'
            : 'mp';
    const symbols =
      Array.isArray(sec.chordSymbols) && sec.chordSymbols.length > 0
        ? sec.chordSymbols.slice(0, 8).map((c) => String(c || defaults.progVerse[0]))
        : isChorus
          ? defaults.progChorus
          : defaults.progVerse;

    const chords = symbols.map((sym) =>
      buildChordMeasure(sym, keyRoot, isMinorKey, beatsPerMeasure)
    );
    const vocalLine = clampStr(
      sec.vocalLine,
      400,
      isIntro ? '' : 'Une mélodie douce qui s’élève en harmonie.'
    );
    const melody = isIntro
      ? []
      : generateExpressiveMelody(
          chords,
          scaleMidis,
          beatCursor,
          vocalLine,
          dynamic,
          isChorus
        );

    const sectionBeats = chords.reduce((acc, c) => acc + c.durationBeats, 0);
    beatCursor += sectionBeats;

    return {
      id: `sec-${idx + 1}`,
      name,
      mood: clampStr(sec.mood, 100, mood),
      dynamic,
      vocalLine,
      chords,
      melody,
      expressionCue: clampStr(sec.expressionCue, 240) || undefined,
    };
  });

  const totalBeats = beatCursor;
  const estimatedDurationSec = Math.round((totalBeats / bpm) * 60);

  const spokenLyricsScript = sections
    .map((s) => s.vocalLine.trim())
    .filter(Boolean)
    .join(' … ');

  return {
    id: `music-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    requestedTitle,
    requestedArtist,
    interpretationTitle,
    style,
    styleLabel,
    key: keyRaw,
    scale: scaleName,
    bpm,
    timeSignature,
    mood,
    language,
    grooveDescription: clampStr(input.grooveDescription, 280, defaults.groove),
    harmonicAnalysis: clampStr(
      input.harmonicAnalysis,
      500,
      `Progression originale en ${keyRaw} (${scaleName}) à ${bpm} BPM (${timeSignature}), bâtie autour d’un équilibre entre stabilité tonique et tension expressive pour soutenir la ligne vocale.`
    ),
    structureSummary: sections.map((s) => s.name).join(' → '),
    totalBeats,
    estimatedDurationSec,
    sections,
    vocalGuide: {
      recommendedRange: clampStr(input.recommendedRange, 120, defaults.range),
      breathingTip: clampStr(
        input.breathingTip,
        280,
        'Inspiration basse diaphragmatique avant chaque phrase, relâchement des épaules et gestion régulière du débit d’air jusqu’au bout des finales.'
      ),
      resonanceTip: clampStr(
        input.resonanceTip,
        280,
        'Placer la voix en avant (masque) pour préserver la clarté des voyelles et passer en douceur vers le registre mixte sur les notes aiguës.'
      ),
      phrasingTip: clampStr(
        input.phrasingTip,
        280,
        'Soigner l’intention expressive des consonnes, laisser vibrer uniquement les notes longues et respecter les respirations musicales.'
      ),
      warmupExercises:
        Array.isArray(input.warmupExercises) && input.warmupExercises.length > 0
          ? input.warmupExercises.slice(0, 5).map((w) => clampStr(w, 180)).filter(Boolean)
          : [
              'Trilles de lèvres (lip roll) sur une quinte ascendante et descendante pendant 2 minutes.',
              'Sirènes douces sur « ng » ou « ou » pour unifier grave, médium et aigu.',
              'Vocalise en arpège majeur/mineur (1–3–5–3–1) en nuance piano puis mezzo-forte.',
            ],
    },
    spokenLyricsScript,
    integrityNotice:
      'Interprétation originale inspirée du style, de la tonalité et de l’émotion demandés : Sora ne clone pas la voix d’un artiste réel et ne reproduit pas mot pour mot des paroles protégées.',
    createdAt: Date.now(),
  };
}
