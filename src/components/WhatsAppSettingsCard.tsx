import React, { useEffect, useState } from 'react';
import { Check, Copy, MessageCircle, Plus, RefreshCw, ShieldCheck, Trash2 } from 'lucide-react';
import { COUNTRY_PROFILES } from '../data/countryConfig';
import { getDefaultQuickReplies } from '../data/whatsappDefaults';
import { uid } from '../store/storage';
import type { OmniGrowData, WhatsAppQuickReply } from '../types/omnigrow';
import { whatsappApi, type WhatsAppMode, type WhatsAppTenantConfigView } from '../utils/whatsappApi';

interface WhatsAppSettingsCardProps {
  data: OmniGrowData;
  onUpdateData: (updater: (prev: OmniGrowData) => OmniGrowData) => void;
  onNotify: (msg: string) => void;
}

export const WhatsAppSettingsCard: React.FC<WhatsAppSettingsCardProps> = ({
  data,
  onUpdateData,
  onNotify,
}) => {
  const { settings } = data;
  const profile = COUNTRY_PROFILES[settings.country];
  const [mode, setMode] = useState<WhatsAppMode>(settings.whatsappMode ?? 'number');
  const [displayPhone, setDisplayPhone] = useState(settings.whatsappNumber || '');
  const [phoneNumberId, setPhoneNumberId] = useState('');
  const [wabaId, setWabaId] = useState('');
  const [accessToken, setAccessToken] = useState('');
  const [appSecret, setAppSecret] = useState('');
  const [serverCfg, setServerCfg] = useState<WhatsAppTenantConfigView | null>(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{ ok: boolean; text: string } | null>(null);
  const [serverAvailable, setServerAvailable] = useState(true);

  // Quick reply editor state
  const activeReplies =
    settings.whatsappQuickReplies && settings.whatsappQuickReplies.length > 0
      ? settings.whatsappQuickReplies
      : getDefaultQuickReplies(settings);
  const [newLabel, setNewLabel] = useState('');
  const [newText, setNewText] = useState('');

  useEffect(() => {
    let active = true;
    setLoading(true);
    whatsappApi
      .getConfig()
      .then(({ config }) => {
        if (!active) return;
        setServerCfg(config);
        setMode(config.mode);
        if (config.displayPhone) setDisplayPhone(config.displayPhone);
        setPhoneNumberId(config.phoneNumberId);
        setWabaId(config.wabaId);
        setServerAvailable(true);
      })
      .catch(() => {
        if (!active) return;
        setServerAvailable(false);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleSave = async () => {
    setSaving(true);
    setTestResult(null);
    // Always sync local workspace settings so number mode works even offline/local
    onUpdateData((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        whatsappNumber: displayPhone.trim() || prev.settings.whatsappNumber,
        whatsappMode: mode,
      },
    }));

    if (!serverAvailable && mode === 'number') {
      setSaving(false);
      onNotify('Saved WhatsApp number mode.');
      return;
    }

    try {
      const { config } = await whatsappApi.updateConfig({
        mode,
        displayPhone: displayPhone.trim(),
        phoneNumberId: phoneNumberId.trim(),
        wabaId: wabaId.trim(),
        accessToken: accessToken.trim() || undefined,
        appSecret: appSecret.trim() || undefined,
      });
      setServerCfg(config);
      setAccessToken('');
      setAppSecret('');
      onNotify(
        mode === 'cloud_api'
          ? 'WhatsApp Business API settings saved securely on the server.'
          : 'Switched to direct WhatsApp number mode.'
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not save WhatsApp settings.');
    } finally {
      setSaving(false);
    }
  };

  const handleTest = async () => {
    setTesting(true);
    setTestResult(null);
    try {
      const res = await whatsappApi.testConnection();
      if (res.ok) {
        setTestResult({
          ok: true,
          text: `Connected${res.verifiedName ? ` to ${res.verifiedName}` : ''}${
            res.displayPhoneNumber ? ` (${res.displayPhoneNumber})` : ''
          }.`,
        });
      } else {
        setTestResult({ ok: false, text: res.error || 'Could not verify credentials.' });
      }
    } catch (err) {
      setTestResult({
        ok: false,
        text: err instanceof Error ? err.message : 'Connection test failed.',
      });
    } finally {
      setTesting(false);
    }
  };

  const copyText = (val: string, label: string) => {
    navigator.clipboard?.writeText(val).catch(() => {});
    onNotify(`${label} copied.`);
  };

  const addQuickReply = (e: React.FormEvent) => {
    e.preventDefault();
    const label = newLabel.trim();
    const text = newText.trim();
    if (!label || !text) return;
    const next: WhatsAppQuickReply[] = [...activeReplies, { id: uid('qr'), label, text }];
    onUpdateData((prev) => ({
      ...prev,
      settings: { ...prev.settings, whatsappQuickReplies: next },
    }));
    setNewLabel('');
    setNewText('');
    onNotify(`Added quick reply "${label}".`);
  };

  const removeQuickReply = (id: string) => {
    const next = activeReplies.filter((r) => r.id !== id);
    onUpdateData((prev) => ({
      ...prev,
      settings: { ...prev.settings, whatsappQuickReplies: next },
    }));
  };

  const resetQuickReplies = () => {
    onUpdateData((prev) => ({
      ...prev,
      settings: { ...prev.settings, whatsappQuickReplies: getDefaultQuickReplies(prev.settings) },
    }));
    onNotify('Reset quick replies to sector defaults.');
  };

  return (
    <section className="bg-white border border-[#E4E7EC] rounded-xl p-5 md:p-6 space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-0.5">
          <h2 className="font-display text-lg font-semibold text-[#0F172A] inline-flex items-center gap-2">
            <MessageCircle className="w-5 h-5 text-[#15803D]" />
            WhatsApp messaging &amp; quick replies
          </h2>
          <p className="text-xs text-[#64748B]">
            Use your normal WhatsApp phone number immediately, or connect your own Meta WhatsApp Business API to send and receive replies right inside the Inbox.
          </p>
        </div>
        {loading && (
          <span className="text-xs text-[#64748B] inline-flex items-center gap-1">
            <RefreshCw className="w-3.5 h-3.5 animate-spin" />
            Loading…
          </span>
        )}
      </div>

      {/* Mode selector */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <button
          type="button"
          onClick={() => setMode('number')}
          className={`p-4 rounded-xl border text-left transition-colors cursor-pointer space-y-1 ${
            mode === 'number'
              ? 'border-[#0F5C4D] bg-[#EAF3F1]/60'
              : 'border-[#E4E7EC] bg-white hover:border-[#D0D5DD]'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-sm font-semibold text-[#0F172A]">Just my WhatsApp number</span>
            {mode === 'number' && <Check className="w-4 h-4 text-[#0F5C4D]" />}
          </div>
          <p className="text-xs text-[#64748B]">
            No API setup or fees. Opens WhatsApp on your phone or desktop with the message ready to send.
          </p>
        </button>

        <button
          type="button"
          onClick={() => setMode('cloud_api')}
          className={`p-4 rounded-xl border text-left transition-colors cursor-pointer space-y-1 ${
            mode === 'cloud_api'
              ? 'border-[#0F5C4D] bg-[#EAF3F1]/60'
              : 'border-[#E4E7EC] bg-white hover:border-[#D0D5DD]'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-sm font-semibold text-[#0F172A]">My WhatsApp Business API</span>
            {mode === 'cloud_api' && <Check className="w-4 h-4 text-[#0F5C4D]" />}
          </div>
          <p className="text-xs text-[#64748B]">
            Connect your own Meta Cloud API credentials to send directly, track read ticks, and see customer replies inside the CRM Inbox.
          </p>
        </button>
      </div>

      {/* Shared display number */}
      <div className="max-w-sm space-y-1">
        <label className="block text-xs font-medium text-[#0F172A]">
          Your business WhatsApp number
        </label>
        <input
          type="tel"
          value={displayPhone}
          onChange={(e) => setDisplayPhone(e.target.value)}
          placeholder={profile.phonePlaceholder}
          className="w-full h-10 px-3 rounded-lg border border-[#D0D5DD] font-mono-num text-sm focus:outline-none focus:ring-2 focus:ring-[#0F5C4D]/25 focus:border-[#0F5C4D]"
        />
      </div>

      {/* Optional Meta Cloud API fields */}
      {mode === 'cloud_api' && (
        <div className="pt-4 border-t border-[#E4E7EC] space-y-4">
          {!serverAvailable && (
            <div className="p-3 rounded-lg bg-[#FEF3C7] text-[#92400E] text-xs">
              Sign in to a workspace account to save WhatsApp Business API credentials securely on the server. Until then, direct WhatsApp number links still work immediately.
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="block text-xs font-medium text-[#0F172A]">
                Meta Phone Number ID
              </label>
              <input
                type="text"
                value={phoneNumberId}
                onChange={(e) => setPhoneNumberId(e.target.value)}
                placeholder="e.g. 123456789012345"
                className="w-full h-10 px-3 rounded-lg border border-[#D0D5DD] font-mono-num text-sm"
              />
            </div>
            <div className="space-y-1">
              <label className="block text-xs font-medium text-[#0F172A]">
                WhatsApp Business Account ID (optional)
              </label>
              <input
                type="text"
                value={wabaId}
                onChange={(e) => setWabaId(e.target.value)}
                placeholder="e.g. 987654321098765"
                className="w-full h-10 px-3 rounded-lg border border-[#D0D5DD] font-mono-num text-sm"
              />
            </div>
            <div className="space-y-1">
              <label className="block text-xs font-medium text-[#0F172A]">
                Permanent Access Token
              </label>
              <input
                type="password"
                value={accessToken}
                onChange={(e) => setAccessToken(e.target.value)}
                placeholder={
                  serverCfg?.hasAccessToken
                    ? `Saved (${serverCfg.accessTokenPreview}) — paste to replace`
                    : 'EAAG…'
                }
                autoComplete="off"
                className="w-full h-10 px-3 rounded-lg border border-[#D0D5DD] font-mono-num text-sm"
              />
            </div>
            <div className="space-y-1">
              <label className="block text-xs font-medium text-[#0F172A]">
                App Secret (recommended for webhook verification)
              </label>
              <input
                type="password"
                value={appSecret}
                onChange={(e) => setAppSecret(e.target.value)}
                placeholder={
                  serverCfg?.hasAppSecret
                    ? 'Saved securely — paste to replace'
                    : 'Optional Meta App Secret'
                }
                autoComplete="off"
                className="w-full h-10 px-3 rounded-lg border border-[#D0D5DD] font-mono-num text-sm"
              />
            </div>
          </div>

          <p className="text-[11px] text-[#64748B] inline-flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5 text-[#0F5C4D] shrink-0" />
            Tokens and secrets are stored server-side only and are never returned to the browser.
          </p>

          {serverCfg && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2">
              <div className="p-3 rounded-lg bg-[#F7F8FA] border border-[#E4E7EC] space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold text-[#475569]">Webhook Callback URL</span>
                  <button
                    type="button"
                    onClick={() => copyText(serverCfg.webhookUrl, 'Webhook URL')}
                    className="text-[11px] font-medium text-[#0F5C4D] hover:underline inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Copy className="w-3 h-3" />
                    Copy
                  </button>
                </div>
                <p className="font-mono text-[11px] text-[#0F172A] break-all">{serverCfg.webhookUrl}</p>
              </div>
              <div className="p-3 rounded-lg bg-[#F7F8FA] border border-[#E4E7EC] space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold text-[#475569]">Verify Token</span>
                  <button
                    type="button"
                    onClick={() => copyText(serverCfg.verifyToken, 'Verify token')}
                    className="text-[11px] font-medium text-[#0F5C4D] hover:underline inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Copy className="w-3 h-3" />
                    Copy
                  </button>
                </div>
                <p className="font-mono text-[11px] text-[#0F172A] break-all">{serverCfg.verifyToken}</p>
              </div>
            </div>
          )}

          {testResult && (
            <div
              className={`p-3 rounded-lg text-xs ${
                testResult.ok
                  ? 'bg-[#EAF3F1] text-[#0F5C4D]'
                  : 'bg-[#FEF2F2] text-[#B91C1C]'
              }`}
            >
              {testResult.text}
            </div>
          )}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={handleSave}
          disabled={saving}
          className="px-4 py-2 text-xs font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B4A3E] disabled:opacity-60 rounded-lg cursor-pointer"
        >
          {saving ? 'Saving…' : 'Save WhatsApp settings'}
        </button>
        {mode === 'cloud_api' && serverAvailable && (
          <button
            type="button"
            onClick={handleTest}
            disabled={testing}
            className="px-3.5 py-2 text-xs font-medium text-[#0F172A] bg-white border border-[#E4E7EC] hover:border-[#0F5C4D] rounded-lg cursor-pointer"
          >
            {testing ? 'Testing…' : 'Test API connection'}
          </button>
        )}
      </div>

      {/* Saved quick replies editor */}
      <div className="pt-5 border-t border-[#E4E7EC] space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-[#0F172A]">Saved quick replies</h3>
            <p className="text-xs text-[#64748B]">
              One-tap snippets shown inside the CRM Inbox. Use{' '}
              <span className="font-mono">{'{{name}}'}</span>,{' '}
              <span className="font-mono">{'{{business}}'}</span>,{' '}
              <span className="font-mono">{'{{subject}}'}</span>,{' '}
              <span className="font-mono">{'{{balance}}'}</span>, or{' '}
              <span className="font-mono">{'{{when}}'}</span>.
            </p>
          </div>
          <button
            type="button"
            onClick={resetQuickReplies}
            className="text-xs font-medium text-[#64748B] hover:text-[#0F172A] cursor-pointer"
          >
            Reset defaults
          </button>
        </div>

        <div className="divide-y divide-[#F1F5F9] border border-[#E4E7EC] rounded-lg overflow-hidden">
          {activeReplies.map((reply) => (
            <div key={reply.id} className="px-3.5 py-2.5 flex items-start justify-between gap-3 text-xs">
              <div className="min-w-0">
                <p className="font-semibold text-[#0F172A]">{reply.label}</p>
                <p className="text-[#64748B] mt-0.5 break-words">{reply.text}</p>
              </div>
              <button
                type="button"
                onClick={() => removeQuickReply(reply.id)}
                aria-label={`Delete ${reply.label}`}
                className="p-1.5 text-[#94A3B8] hover:text-[#B91C1C] cursor-pointer shrink-0"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>

        <form onSubmit={addQuickReply} className="grid grid-cols-1 sm:grid-cols-12 gap-2">
          <input
            type="text"
            value={newLabel}
            onChange={(e) => setNewLabel(e.target.value)}
            placeholder="Button label (e.g. Bank details)"
            className="sm:col-span-3 h-10 px-3 rounded-lg border border-[#D0D5DD] text-xs"
          />
          <input
            type="text"
            value={newText}
            onChange={(e) => setNewText(e.target.value)}
            placeholder="Hi {{name}}, our EFT details are..."
            className="sm:col-span-7 h-10 px-3 rounded-lg border border-[#D0D5DD] text-xs"
          />
          <button
            type="submit"
            className="sm:col-span-2 h-10 px-3 rounded-lg bg-[#EAF3F1] hover:bg-[#DCECE8] text-[#0F5C4D] text-xs font-semibold inline-flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            Add reply
          </button>
        </form>
      </div>
    </section>
  );
};
