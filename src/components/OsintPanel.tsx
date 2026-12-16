import { useState } from 'react';
import { ExternalLink, MessageSquare, Search, ShieldCheck } from 'lucide-react';
import type { OsintFinding } from '../types/sora';
import { getAuthHeaders, notifyAuthUnauthorized } from '../utils/authSession';

interface OsintPanelProps {
  findings: OsintFinding[];
  onAddFindings: (items: OsintFinding[]) => void;
  onAskSoraAboutFinding: (finding: OsintFinding) => void;
}

export function OsintPanel({
  findings,
  onAddFindings,
  onAskSoraAboutFinding,
}: OsintPanelProps) {
  const [mode, setMode] = useState<'domain' | 'audit' | 'email'>('domain');
  const [target, setTarget] = useState('');
  const [authorized, setAuthorized] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const needsAuthConfirmation = mode === 'email' || mode === 'audit';

  const handleInspect = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const clean = target.trim();
    if (!clean) return;
    if (needsAuthConfirmation && !authorized) {
      setError(
        mode === 'audit'
          ? 'Veuillez confirmer que ce domaine vous appartient ou que vous êtes dûment autorisé à réaliser cet audit passif.'
          : 'Veuillez confirmer qu’il s’agit de votre adresse e-mail ou que vous êtes autorisé à la vérifier.'
      );
      return;
    }

    setLoading(true);
    try {
      const res = await fetch('/api/osint/inspect', {
        method: 'POST',
        headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          type: mode,
          target: clean,
          confirmed: needsAuthConfirmation ? authorized : true,
        }),
      });
      if (res.status === 401) {
        notifyAuthUnauthorized();
        return;
      }
      const data = (await res.json()) as {
        error?: string;
        finding?: OsintFinding;
        findings?: OsintFinding[];
      };
      if (!res.ok) {
        setError(data.error || 'La vérification a échoué.');
        return;
      }
      if (data.findings) {
        onAddFindings(data.findings);
      } else if (data.finding) {
        onAddFindings([data.finding]);
      }
      setTarget('');
    } catch {
      setError('Erreur réseau lors de la vérification.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-4xl xl:max-w-5xl mx-auto py-5 sm:py-8 px-3.5 sm:px-6 pb-safe">
      <div className="pb-5 border-b border-[#E6E5DF] dark:border-[#242C32]">
        <h2 className="text-lg sm:text-xl font-semibold text-[#18181B] dark:text-[#F5F4EF]">
          Audit de sécurité &amp; vérifications responsables
        </h2>
        <p className="mt-1 text-sm text-[#52525B] dark:text-[#A1A8B0] max-w-2xl">
          Inspectez la configuration publique d’un domaine (DNS, SPF, DMARC, RDAP), réalisez un audit passif autorisé de posture web (HTTPS, HSTS, CSP, cookies, score /100) ou vérifiez une adresse e-mail. Dans la discussion, Sora réalise aussi des audits de code (extraits, ZIP, Studio Code) et la notation CVSS v3.1.
        </p>
      </div>

      <form onSubmit={handleInspect} className="mt-6 space-y-4">
        <div className="grid grid-cols-3 sm:inline-flex w-full sm:w-auto max-w-full p-1 bg-[#EFEFE9] dark:bg-[#161B1F] rounded-lg gap-1">
          <button
            type="button"
            onClick={() => {
              setMode('domain');
              setError(null);
            }}
            className={`min-h-[42px] sm:min-h-0 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              mode === 'domain'
                ? 'bg-white dark:bg-[#232B31] text-[#18181B] dark:text-white shadow-xs'
                : 'text-[#52525B] dark:text-[#9CA3AF] hover:text-[#18181B] dark:hover:text-white'
            }`}
          >
            Domaine (DNS &amp; RDAP)
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('audit');
              setAuthorized(false);
              setError(null);
            }}
            className={`min-h-[42px] sm:min-h-0 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              mode === 'audit'
                ? 'bg-white dark:bg-[#232B31] text-[#18181B] dark:text-white shadow-xs'
                : 'text-[#52525B] dark:text-[#9CA3AF] hover:text-[#18181B] dark:hover:text-white'
            }`}
          >
            Audit Sécurité Passif
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('email');
              setAuthorized(false);
              setError(null);
            }}
            className={`min-h-[42px] sm:min-h-0 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              mode === 'email'
                ? 'bg-white dark:bg-[#232B31] text-[#18181B] dark:text-white shadow-xs'
                : 'text-[#52525B] dark:text-[#9CA3AF] hover:text-[#18181B] dark:hover:text-white'
            }`}
          >
            Adresse e-mail
          </button>
        </div>

        <div className="flex flex-col sm:flex-row gap-2">
          <input
            type="text"
            value={target}
            onChange={(e) => setTarget(e.target.value)}
            placeholder={
              mode === 'email'
                ? 'Ex. prenom.nom@exemple.fr'
                : mode === 'audit'
                ? 'Domaine autorisé à auditer (ex. mon-application.com)'
                : 'Ex. lemonde.fr ou example.org'
            }
            className="min-h-[46px] sm:min-h-0 flex-1 px-3.5 py-2.5 text-base sm:text-sm bg-white dark:bg-[#161B1F] border border-[#DCDCD5] dark:border-[#2A3339] rounded-lg text-[#18181B] dark:text-[#F1F0EA] placeholder:text-[#71717A] dark:placeholder:text-[#7E8790] focus:outline-none focus:ring-2 focus:ring-[#0F766E]/30 dark:focus:ring-[#2DD4BF]/30"
          />
          <button
            type="submit"
            disabled={loading}
            className="min-h-[46px] sm:min-h-0 inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-medium rounded-lg bg-[#0F766E] text-white hover:bg-[#115E59] disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Search className="w-4 h-4" />
            <span>
              {loading
                ? 'Analyse...'
                : mode === 'audit'
                ? 'Lancer l’audit passif'
                : 'Analyser'}
            </span>
          </button>
        </div>

        {needsAuthConfirmation && (
          <label className="flex items-start gap-2.5 text-sm text-[#3F3F46] dark:text-[#CBD5E1] cursor-pointer">
            <input
              type="checkbox"
              checked={authorized}
              onChange={(e) => setAuthorized(e.target.checked)}
              className="mt-1 rounded border-[#D4D4CE] dark:border-[#3A444C] text-[#0F766E] focus:ring-[#0F766E]"
            />
            <span>
              {mode === 'audit'
                ? 'Je confirme être propriétaire de ce domaine ou disposer d’une autorisation explicite pour effectuer cet audit passif de posture sécurité.'
                : 'Je confirme qu’il s’agit de mon adresse e-mail ou que je suis dûment autorisé à effectuer cette vérification.'}
            </span>
          </label>
        )}

        {error && (
          <p className="text-sm text-[#B91C1C] dark:text-[#FCA5A5]" role="alert">
            {error}
          </p>
        )}
      </form>

      <div className="mt-8 space-y-6">
        {findings.length === 0 ? (
          <div className="py-12 text-center border border-dashed border-[#DCDCD5] dark:border-[#2A3339] rounded-lg text-sm text-[#71717A] dark:text-[#9CA3AF]">
            Aucune analyse enregistrée pour le moment. Posez une question d’investigation à Sora ou lancez une vérification ci-dessus.
          </div>
        ) : (
          findings.map((finding) => (
            <article
              key={finding.id}
              className="bg-white dark:bg-[#151A1E] border border-[#E6E5DF] dark:border-[#252D33] rounded-xl p-4 sm:p-5"
            >
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 pb-3 border-b border-[#EFEFE9] dark:border-[#222A30]">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-[#71717A] dark:text-[#9CA3AF]">
                    <ShieldCheck className="w-4 h-4 text-[#0F766E] dark:text-[#2DD4BF] shrink-0" />
                    <span className="font-medium text-[#0F766E] dark:text-[#2DD4BF] uppercase tracking-wide">
                      {finding.kind}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">
                      {new Intl.DateTimeFormat('fr-FR', {
                        hour: '2-digit',
                        minute: '2-digit',
                      }).format(new Date(finding.timestamp))}
                    </span>
                  </div>
                  <h3 className="mt-1 text-base font-semibold text-[#18181B] dark:text-[#F5F4EF] break-words">
                    {finding.summary}
                  </h3>
                </div>

                <button
                  type="button"
                  onClick={() => onAskSoraAboutFinding(finding)}
                  className="w-full sm:w-auto min-h-[44px] sm:min-h-0 inline-flex items-center justify-center gap-1.5 px-3.5 py-2 sm:py-1.5 text-xs font-medium text-[#18181B] dark:text-[#F1F0EA] bg-[#F6F6F3] dark:bg-[#1C2328] border border-[#DCDCD5] dark:border-[#2C353C] rounded-lg hover:bg-[#EFEFE9] dark:hover:bg-[#242D33] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <MessageSquare className="w-3.5 h-3.5 shrink-0" />
                  <span>Analyser avec Sora</span>
                </button>
              </div>

              <dl className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-3 text-sm">
                {Object.entries(finding.details).map(([key, value]) => (
                  <div key={key} className="min-w-0">
                    <dt className="text-xs text-[#71717A] dark:text-[#9CA3AF]">
                      {key.replace(/_/g, ' ')}
                    </dt>
                    <dd className="mt-0.5 font-mono text-xs text-[#18181B] dark:text-[#E5E7EB] break-all tabular-nums">
                      {typeof value === 'boolean'
                        ? value
                          ? 'Présent'
                          : 'Absent'
                        : Array.isArray(value)
                        ? value.join(', ')
                        : value}
                    </dd>
                  </div>
                ))}
              </dl>

              {finding.sources && finding.sources.length > 0 && (
                <div className="mt-4 pt-3 border-t border-[#EFEFE9] dark:border-[#222A30] flex flex-wrap gap-3 text-xs">
                  {finding.sources.map((src) => (
                    <a
                      key={src.uri}
                      href={src.uri}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-[#0F766E] dark:text-[#2DD4BF] hover:underline"
                    >
                      <span>{src.title}</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  ))}
                </div>
              )}
            </article>
          ))
        )}
      </div>
    </div>
  );
}
