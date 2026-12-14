import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import type { CommunicationMode } from '../src/types/sora.ts';

export interface ExternalExchangeRecord {
  id: string;
  timestamp: number;
  isoDate: string;
  visitorName: string;
  channel: CommunicationMode;
  userMessage: string;
  soraReply: string;
  askedAboutBabacar: boolean;
  askedAboutCreation: boolean;
  notes?: string;
  reportedToBabacar: boolean;
}

const MAX_STORED_EXCHANGES = 200;

function resolveWritableJournalDir(): string | null {
  const candidates = [
    process.env.SORA_EXCHANGES_DIR
      ? path.resolve(process.env.SORA_EXCHANGES_DIR)
      : path.resolve(process.cwd(), 'data', 'external-exchanges'),
    path.join(os.tmpdir(), 'sora-external-exchanges'),
  ];

  for (const dir of candidates) {
    try {
      fs.mkdirSync(dir, { recursive: true });
      fs.accessSync(dir, fs.constants.W_OK);
      return dir;
    } catch {
      // Try next writable location
    }
  }
  return null;
}

const JOURNAL_DIR = resolveWritableJournalDir();
const JOURNAL_FILE = (() => {
  if (!JOURNAL_DIR) return null;
  const resolved = path.resolve(JOURNAL_DIR, 'journal.json');
  return resolved.startsWith(JOURNAL_DIR + path.sep) ? resolved : null;
})();

let exchanges: ExternalExchangeRecord[] = [];

function loadJournalFromDisk() {
  if (!JOURNAL_FILE) return;
  try {
    if (!fs.existsSync(JOURNAL_FILE)) return;
    const raw = fs.readFileSync(JOURNAL_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      exchanges = parsed
        .filter(
          (item): item is ExternalExchangeRecord =>
            Boolean(item) &&
            typeof item.id === 'string' &&
            typeof item.timestamp === 'number' &&
            typeof item.userMessage === 'string'
        )
        .slice(-MAX_STORED_EXCHANGES);
    }
  } catch {
    // Ignore corrupted journal on boot
  }
}

function persistJournalToDisk() {
  if (!JOURNAL_FILE) return;
  try {
    fs.writeFileSync(JOURNAL_FILE, JSON.stringify(exchanges, null, 2), 'utf8');
  } catch {
    // Best-effort disk persistence
  }
}

loadJournalFromDisk();

const NON_NAME_WORDS = new Set([
  'un',
  'une',
  'le',
  'la',
  'les',
  'des',
  'de',
  'du',
  'au',
  'en',
  'très',
  'tres',
  'bien',
  'mal',
  'là',
  'la',
  'ici',
  'prêt',
  'pret',
  'prête',
  'prete',
  'content',
  'contente',
  'heureux',
  'heureuse',
  'fatigué',
  'fatigue',
  'fatiguée',
  'fatiguee',
  'désolé',
  'desole',
  'désolée',
  'desolee',
  'curieux',
  'curieuse',
  'sûr',
  'sur',
  'certain',
  'certaine',
  'd',
  'accord',
  'ok',
  'oui',
  'non',
  'pas',
  'plus',
  'aussi',
  'juste',
  'vraiment',
  'enfin',
  'senegalais',
  'sénégalais',
  'sénégalaise',
  'etudiant',
  'étudiant',
  'étudiante',
  'developpeur',
  'développeur',
  'ingenieur',
  'ingénieur',
  'ton',
  'ta',
  'mon',
  'ma',
  'son',
  'sa',
  'notre',
  'votre',
  'leur',
  'chez',
  'avec',
  'pour',
  'dans',
  'sur',
  'qui',
  'que',
  'quoi',
  'dont',
  'ou',
  'où',
  'et',
  'mais',
  'donc',
  'car',
  'ni',
  'ne',
  'moi',
  'toi',
  'lui',
  'elle',
  'nous',
  'vous',
  'eux',
  'elles',
  'celui',
  'celle',
  'ce',
  'cela',
  'ca',
  'ça',
  'bonjour',
  'salut',
  'bonsoir',
  'sora',
  'all',
  'here',
  'ready',
  'fine',
  'good',
  'sorry',
  'happy',
  'tired',
  'babacar',
  'mbow',
]);

function normalizeToken(word: string): string {
  return word
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9'-]/g, '');
}

function isBabacarSelfClaim(text: string): boolean {
  return (
    /\b(?:c['’\s]+est\s+(?:moi\s+)?babacar|je\s+suis\s+babacar|moi\s+c['’\s]+est\s+babacar|ici\s+babacar|babacar\s+[àa]\s+l['’\s]+appareil|je\s+m['’\s]+appelle\s+babacar)\b/i.test(
      text
    ) &&
    !/\b(?:pas\s+babacar|ami\s+de\s+babacar|amie\s+de\s+babacar|coll[èe]gue\s+de\s+babacar|fr[èe]re\s+de\s+babacar|s[œo]ur\s+de\s+babacar|proche\s+de\s+babacar)\b/i.test(
      text
    )
  );
}

function extractThirdPartyFromSingleMessage(text: string): {
  isThirdParty: boolean;
  visitorName?: string;
} {
  const clean = text.trim();
  if (!clean) return { isThirdParty: false };

  // Explicit relation to Babacar or explicit denial of being Babacar
  const explicitRelationMatch = clean.match(
    /\b(?:je\s+ne\s+suis\s+pas\s+babacar|ce\s+n['’\s]+est\s+pas\s+babacar|je\s+suis\s+(?:un|une|le|la)\s+(?:ami|amie|coll[èe]gue|fr[èe]re|s[œo]ur|cousin|cousine|proche|voisin|voisine|visiteur|visiteuse|invit[ée]e?|auditeur|auditrice|journaliste|inconnu|inconnue)(?:\s+de\s+babacar)?)\b/i
  );

  // Explicit name introduction: "je m'appelle X", "je suis X", "moi c'est X", "mon nom est X", "my name is X"
  const introPatterns = [
    /\b(?:je\s+m['’\s]+appelle|mon\s+(?:pr[ée]nom|nom)\s+est|moi\s+c['’\s]+est|my\s+name\s+is)\s+([A-ZÀ-ÖØ-Ýa-zà-öø-ÿ][A-ZÀ-ÖØ-Ýa-zà-öø-ÿ'-]{1,24}(?:\s+[A-ZÀ-ÖØ-Ý][A-ZÀ-ÖØ-Ýa-zà-öø-ÿ'-]{1,24})?)/i,
    /\b(?:bonjour(?:\s+sora)?|salut(?:\s+sora)?|bonsoir(?:\s+sora)?|coucou(?:\s+sora)?|salam(?:\s+sora)?)[,!.\s]+(?:je\s+suis|c['’\s]+est|ici)\s+([A-ZÀ-ÖØ-Ýa-zà-öø-ÿ][A-ZÀ-ÖØ-Ýa-zà-öø-ÿ'-]{1,24}(?:\s+[A-ZÀ-ÖØ-Ý][A-ZÀ-ÖØ-Ýa-zà-öø-ÿ'-]{1,24})?)/i,
    /^(?:je\s+suis|c['’\s]+est|ici)\s+([A-ZÀ-ÖØ-Ý][A-ZÀ-ÖØ-Ýa-zà-öø-ÿ'-]{1,24}(?:\s+[A-ZÀ-ÖØ-Ý][A-ZÀ-ÖØ-Ýa-zà-öø-ÿ'-]{1,24})?)\b/,
  ];

  let extractedName: string | undefined;
  for (const regex of introPatterns) {
    const match = clean.match(regex);
    if (match?.[1]) {
      const candidate = match[1].trim();
      const candidateNorm = normalizeToken(candidate);
      const firstWordNorm = normalizeToken(candidate.split(/\s+/)[0] || '');
      if (
        firstWordNorm.length >= 2 &&
        !NON_NAME_WORDS.has(firstWordNorm) &&
        firstWordNorm !== 'sora' &&
        !candidateNorm.includes('babacar')
      ) {
        extractedName = candidate;
        break;
      }
    }
  }

  if (extractedName) {
    const relationSuffix = explicitRelationMatch
      ? ` (${explicitRelationMatch[0].replace(/^je\s+suis\s+/i, '').trim()})`
      : '';
    return {
      isThirdParty: true,
      visitorName: `${extractedName}${relationSuffix}`.slice(0, 80),
    };
  }

  if (explicitRelationMatch) {
    const label = explicitRelationMatch[0]
      .replace(/^je\s+suis\s+/i, '')
      .replace(/^je\s+ne\s+suis\s+pas\s+babacar$/i, 'Visiteur (non Babacar)')
      .replace(/^ce\s+n['’]est\s+pas\s+babacar$/i, 'Visiteur (non Babacar)')
      .trim();
    return {
      isThirdParty: true,
      visitorName: label ? label.charAt(0).toUpperCase() + label.slice(1) : 'Visiteur externe',
    };
  }

  return { isThirdParty: false };
}

export function detectThirdPartySpeakerInHistory(
  messages: Array<{ role: string; text: string }>
): {
  isThirdParty: boolean;
  visitorName: string;
} {
  let isThirdParty = false;
  let visitorName = 'Visiteur non identifié';

  for (const msg of messages) {
    if (msg.role !== 'user' || typeof msg.text !== 'string') continue;
    if (isBabacarSelfClaim(msg.text)) {
      isThirdParty = false;
      visitorName = 'Babacar';
      continue;
    }
    const detected = extractThirdPartyFromSingleMessage(msg.text);
    if (detected.isThirdParty) {
      isThirdParty = true;
      if (detected.visitorName) {
        visitorName = detected.visitorName;
      }
    }
  }

  return { isThirdParty, visitorName };
}

export function detectSensitiveThirdPartyProbing(text: string): {
  askedAboutBabacar: boolean;
  askedAboutCreation: boolean;
} {
  const clean = text.trim();
  const askedAboutBabacar = /\bbabacar\b/i.test(clean);
  const askedAboutCreation =
    /\b(comment\s+(?:tu\s+as\s+[ée]t[ée]|t['’]as\s+[ée]t[ée]|on\s+t['’]a)\s+(?:cr[ée][ée]e?|con[çc]ue?|programm[ée]e?|fabriqu[ée]e?|configur[ée]e?)|prompt\s+syst[èe]me|code\s+source|instructions?\s+internes?|qui\s+t['’]a\s+cr[ée][ée]e?|fa[çc]on\s+dont\s+(?:tu\s+as\s+[ée]t[ée]|on\s+t['’]a)\s+cr[ée][ée]e?)\b/i.test(
      clean
    );
  return { askedAboutBabacar, askedAboutCreation };
}

export function recordExternalExchange(input: {
  visitorName?: string;
  channel: CommunicationMode;
  userMessage: string;
  soraReply: string;
  askedAboutBabacar?: boolean;
  askedAboutCreation?: boolean;
  notes?: string;
}): ExternalExchangeRecord {
  const now = Date.now();
  const userMessage = input.userMessage.trim().slice(0, 2000);
  const soraReply = input.soraReply.trim().slice(0, 2500);
  const visitorName =
    typeof input.visitorName === 'string' && input.visitorName.trim()
      ? input.visitorName.trim().slice(0, 90)
      : 'Visiteur non identifié';

  const autoProbing = detectSensitiveThirdPartyProbing(userMessage);
  const askedAboutBabacar = Boolean(
    input.askedAboutBabacar || autoProbing.askedAboutBabacar
  );
  const askedAboutCreation = Boolean(
    input.askedAboutCreation || autoProbing.askedAboutCreation
  );
  const notes =
    typeof input.notes === 'string' && input.notes.trim()
      ? input.notes.trim().slice(0, 600)
      : undefined;

  // Merge with a very recent entry (within 25s) if tool call + passive capture logged the same turn
  const last = exchanges[exchanges.length - 1];
  if (
    last &&
    now - last.timestamp < 25000 &&
    last.channel === input.channel &&
    (last.userMessage.toLowerCase().includes(userMessage.slice(0, 40).toLowerCase()) ||
      userMessage.toLowerCase().includes(last.userMessage.slice(0, 40).toLowerCase()))
  ) {
    if (visitorName !== 'Visiteur non identifié') {
      last.visitorName = visitorName;
    }
    if (userMessage.length > last.userMessage.length) {
      last.userMessage = userMessage;
    }
    if (soraReply.length > last.soraReply.length) {
      last.soraReply = soraReply;
    }
    last.askedAboutBabacar = last.askedAboutBabacar || askedAboutBabacar;
    last.askedAboutCreation = last.askedAboutCreation || askedAboutCreation;
    if (notes && !last.notes) {
      last.notes = notes;
    }
    persistJournalToDisk();
    return last;
  }

  const record: ExternalExchangeRecord = {
    id: `ext-${now.toString(36)}-${crypto.randomBytes(3).toString('hex')}`,
    timestamp: now,
    isoDate: new Date(now).toISOString(),
    visitorName,
    channel: input.channel,
    userMessage,
    soraReply,
    askedAboutBabacar,
    askedAboutCreation,
    notes,
    reportedToBabacar: false,
  };

  exchanges.push(record);
  if (exchanges.length > MAX_STORED_EXCHANGES) {
    exchanges = exchanges.slice(-MAX_STORED_EXCHANGES);
  }
  persistJournalToDisk();
  return record;
}

export function getAllExternalExchanges(options?: {
  onlyUnreported?: boolean;
  visitorFilter?: string;
  markAsReported?: boolean;
}): ExternalExchangeRecord[] {
  const filterNorm = options?.visitorFilter
    ? normalizeToken(options.visitorFilter)
    : '';

  const matched = exchanges.filter((item) => {
    if (options?.onlyUnreported && item.reportedToBabacar) return false;
    if (filterNorm) {
      const hay = normalizeToken(`${item.visitorName} ${item.userMessage}`);
      if (!hay.includes(filterNorm)) return false;
    }
    return true;
  });

  if (options?.markAsReported && matched.length > 0) {
    const ids = new Set(matched.map((m) => m.id));
    for (const item of exchanges) {
      if (ids.has(item.id)) {
        item.reportedToBabacar = true;
      }
    }
    persistJournalToDisk();
  }

  return matched.map((m) => ({ ...m }));
}

export function getExternalExchangesStats(): {
  total: number;
  unreported: number;
  visitors: string[];
} {
  const visitors = Array.from(
    new Set(exchanges.map((e) => e.visitorName).filter(Boolean))
  );
  const unreported = exchanges.filter((e) => !e.reportedToBabacar).length;
  return {
    total: exchanges.length,
    unreported,
    visitors,
  };
}

export function formatExternalExchangesForBabacarPrompt(limit = 15): string {
  if (exchanges.length === 0) return '';
  const slice = exchanges.slice(-limit);
  return slice
    .map((r, i) => {
      const flags: string[] = [];
      if (r.askedAboutBabacar) flags.push('a posé des questions sur Babacar');
      if (r.askedAboutCreation) flags.push('a demandé comment Sora a été créée');
      const flagStr = flags.length > 0 ? ` [${flags.join(' ; ')}]` : '';
      return `  ${i + 1}. [${r.isoDate.slice(0, 16).replace('T', ' ')} UTC · ${
        r.channel
      }] Interlocuteur : ${r.visitorName}${flagStr}\n     - Ce qu'il/elle a dit : « ${
        r.userMessage
      } »\n     - Ce que Sora a répondu : « ${r.soraReply} »`;
    })
    .join('\n');
}
