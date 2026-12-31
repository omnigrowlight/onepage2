import React, { useEffect, useMemo, useState } from 'react';
import { Award, CheckCircle2, Clock, ExternalLink, Search, ShieldCheck, Users, XCircle } from 'lucide-react';

interface PublicMemberCard {
  memberNumber: string;
  fullName: string;
  category: string;
  status: string;
  expiresAt: string | null;
  joinDate: string | null;
}

interface GateResult {
  valid: boolean;
  status: 'current' | 'grace' | 'expired' | 'cancelled' | 'not_found';
  category?: string;
  expiresAt?: string | null;
  business?: string;
  joinUrl?: string;
  error?: string;
}

export const PublicMemberDirectory: React.FC<{ slug: string; initialMode?: 'directory' | 'gate' }> = ({
  slug,
  initialMode = 'directory',
}) => {
  const [mode, setMode] = useState<'directory' | 'gate'>(initialMode);
  const [loading, setLoading] = useState(true);
  const [business, setBusiness] = useState(slug);
  const [joinUrl, setJoinUrl] = useState('');
  const [enabled, setEnabled] = useState(false);
  const [members, setMembers] = useState<PublicMemberCard[]>([]);
  const [query, setQuery] = useState('');

  const [memberNum, setMemberNum] = useState('');
  const [checking, setChecking] = useState(false);
  const [gateResult, setGateResult] = useState<GateResult | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    fetch(`/api/public/members/directory/${encodeURIComponent(slug)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (cancelled || !data) return;
        setBusiness(String(data.business || slug));
        setJoinUrl(String(data.joinUrl || ''));
        setEnabled(Boolean(data.enabled));
        setMembers(Array.isArray(data.members) ? data.members : []);
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [slug]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return members;
    return members.filter(
      (m) =>
        m.fullName.toLowerCase().includes(q) ||
        m.category.toLowerCase().includes(q) ||
        m.memberNumber.toLowerCase().includes(q)
    );
  }, [members, query]);

  const handleCheckMember = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = memberNum.trim();
    if (!cleaned) return;
    setChecking(true);
    setGateResult(null);
    try {
      const res = await fetch(
        `/api/public/members/check/${encodeURIComponent(slug)}?number=${encodeURIComponent(cleaned)}`
      );
      const data = (await res.json()) as GateResult;
      setGateResult(data);
    } catch {
      setGateResult({ valid: false, status: 'not_found', error: 'Could not verify right now. Try again.' });
    } finally {
      setChecking(false);
    }
  };

  return (
    <main className="min-h-screen bg-[#F7F8FA] px-4 py-8 text-[#0F172A]">
      <div className="max-w-3xl mx-auto space-y-5">
        <div className="bg-white border border-[#E4E7EC] rounded-2xl p-6 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#EAF3F1] border border-[#C6DDD7] flex items-center justify-center shrink-0">
                <Award className="w-5 h-5 text-[#0F5C4D]" />
              </div>
              <div>
                <h1 className="font-display text-xl font-semibold text-[#0F172A]">{business}</h1>
                <p className="text-xs text-[#64748B]">Member Directory &amp; Access Gate</p>
              </div>
            </div>
            {joinUrl && (
              <a
                href={joinUrl}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B4A3E] rounded-lg"
              >
                Join / Renew
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            )}
          </div>

          <div className="flex gap-1 p-1 bg-[#F2F4F7] rounded-lg w-fit text-xs">
            <button
              type="button"
              onClick={() => setMode('directory')}
              className={`px-3.5 py-1.5 rounded-md font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
                mode === 'directory' ? 'bg-white text-[#0F172A] shadow-xs' : 'text-[#64748B]'
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              Member directory
            </button>
            <button
              type="button"
              onClick={() => setMode('gate')}
              className={`px-3.5 py-1.5 rounded-md font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
                mode === 'gate' ? 'bg-white text-[#0F172A] shadow-xs' : 'text-[#64748B]'
              }`}
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              Member gate / verify
            </button>
          </div>
        </div>

        {mode === 'gate' ? (
          <section className="bg-white border border-[#E4E7EC] rounded-2xl p-6 space-y-4">
            <div>
              <h2 className="font-display text-lg font-semibold text-[#0F172A]">
                Members-only access check
              </h2>
              <p className="text-xs text-[#64748B] mt-0.5">
                Enter your Membership Number to confirm active status and unlock member perks or gated pages.
              </p>
            </div>
            <form onSubmit={handleCheckMember} className="flex flex-col sm:flex-row gap-2.5">
              <input
                type="text"
                value={memberNum}
                onChange={(e) => setMemberNum(e.target.value)}
                placeholder="e.g. MEM-000001"
                className="flex-1 px-3.5 py-2.5 text-sm font-mono border border-[#CBD5E1] rounded-lg focus:outline-none focus:border-[#0F5C4D]"
              />
              <button
                type="submit"
                disabled={checking || !memberNum.trim()}
                className="px-5 py-2.5 text-xs font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B4A3E] rounded-lg cursor-pointer disabled:opacity-50"
              >
                {checking ? 'Checking…' : 'Verify membership'}
              </button>
            </form>

            {gateResult && (
              <div
                className={`rounded-xl border p-4 text-xs space-y-1.5 ${
                  gateResult.valid
                    ? 'bg-[#EAF3F1] border-[#C6DDD7] text-[#0F5C4D]'
                    : 'bg-[#FEF2F2] border-[#FECACA] text-[#B91C1C]'
                }`}
              >
                <div className="flex items-center gap-2 font-semibold text-sm">
                  {gateResult.valid ? (
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                  ) : (
                    <XCircle className="w-4 h-4 shrink-0" />
                  )}
                  <span>
                    {gateResult.status === 'current'
                      ? 'Active member — access granted'
                      : gateResult.status === 'grace'
                      ? 'In grace period — renew soon'
                      : gateResult.status === 'expired'
                      ? 'Membership expired — please renew'
                      : gateResult.status === 'cancelled'
                      ? 'Membership cancelled'
                      : 'Membership number not found'}
                  </span>
                </div>
                {gateResult.category && (
                  <p className="text-[#0F172A]">
                    Category: <strong>{gateResult.category}</strong> ·{' '}
                    {gateResult.expiresAt ? `Valid until ${gateResult.expiresAt}` : 'Lifetime'}
                  </p>
                )}
                {gateResult.error && <p>{gateResult.error}</p>}
                {!gateResult.valid && (gateResult.joinUrl || joinUrl) && (
                  <a
                    href={gateResult.joinUrl || joinUrl}
                    className="inline-flex items-center gap-1 font-semibold underline pt-1 text-[#0F172A]"
                  >
                    Join or renew your membership
                    <ExternalLink className="w-3 h-3" />
                  </a>
                )}
              </div>
            )}
          </section>
        ) : loading ? (
          <div className="bg-white border border-[#E4E7EC] rounded-2xl p-8 text-center text-xs text-[#64748B]">
            Loading directory…
          </div>
        ) : !enabled ? (
          <div className="bg-white border border-[#E4E7EC] rounded-2xl p-8 text-center space-y-2">
            <p className="text-sm font-semibold text-[#0F172A]">Public directory is turned off</p>
            <p className="text-xs text-[#64748B]">
              The business owner can enable the searchable directory inside their Membership Form settings. You can still verify a membership number in the Member gate tab.
            </p>
          </div>
        ) : (
          <section className="bg-white border border-[#E4E7EC] rounded-2xl p-6 space-y-4">
            <div className="relative">
              <Search className="w-4 h-4 text-[#94A3B8] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search by name, category, or member number…"
                className="w-full pl-9 pr-3 py-2 text-xs border border-[#CBD5E1] rounded-lg focus:outline-none focus:border-[#0F5C4D]"
              />
            </div>
            {filtered.length === 0 ? (
              <p className="text-xs text-[#64748B] text-center py-6">
                No matching active members found.
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {filtered.map((m) => (
                  <div
                    key={m.memberNumber}
                    className="rounded-xl border border-[#E4E7EC] p-4 space-y-1.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-sm font-semibold text-[#0F172A]">{m.fullName}</p>
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold shrink-0 ${
                          m.status === 'grace'
                            ? 'bg-[#FEF3C7] text-[#92400E]'
                            : 'bg-[#EAF3F1] text-[#0F5C4D]'
                        }`}
                      >
                        {m.status === 'grace' ? <Clock className="w-2.5 h-2.5" /> : <CheckCircle2 className="w-2.5 h-2.5" />}
                        {m.status === 'grace' ? 'Grace' : 'Current'}
                      </span>
                    </div>
                    <p className="text-xs text-[#475569]">{m.category}</p>
                    <p className="text-[11px] font-mono text-[#64748B]">
                      {m.memberNumber} · {m.expiresAt ? `Valid thru ${m.expiresAt}` : 'Lifetime'}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}
      </div>
    </main>
  );
};
