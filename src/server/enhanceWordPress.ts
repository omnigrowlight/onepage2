// WordPress, theme and plugins on a free platform site (ported from the LV Domains plugin).
// Finished steps are saved, so clicking again only does what is left.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

export interface WpApi { baseUrl: string; apiToken: string; orgId: string }
interface State { app: string; existing?: boolean; theme?: string; plugins?: string[] }
export interface WpResult {
  message: string;
  login?: { url: string; username: string; password: string };
  warnings: string[];
}

export const WP_PLUGINS: Record<string, string> = { woocommerce: 'woocommerce', seo: 'wordpress-seo', cache: 'litespeed-cache' };

async function call(e: WpApi, method: string, route: string, body?: unknown, okStatus?: number): Promise<any> {
  const res = await fetch(e.baseUrl.replace(/\/+$/, '') + route, {
    method,
    redirect: 'manual',
    signal: AbortSignal.timeout(120000),
    headers: { Accept: 'application/json', 'Content-Type': 'application/json', Authorization: `Bearer ${e.apiToken}` },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  if (!res.ok && res.status !== okStatus) {
    const detail = text.split(e.apiToken).join('***').slice(0, 200);
    throw new Error(`Enhance ${method} ${route.split('?')[0].split('/').pop()} returned HTTP ${res.status}${detail ? `: ${detail}` : ''}`);
  }
  try { return JSON.parse(text); } catch { return {}; }
}

const busy = new Set<string>();

export async function installWordPress(
  e: WpApi,
  p: { domain: string; email: string; theme: string; plugins: string[]; file: string }
): Promise<WpResult> {
  if (busy.has(p.domain)) throw new Error('WordPress is already being installed. Please wait.');
  busy.add(p.domain);
  try {
    const org = encodeURIComponent(e.orgId);
    // The website is looked up by its domain, never by an ID sent from the browser.
    const sites = await call(e, 'GET', `/orgs/${org}/websites?search=${encodeURIComponent(p.domain)}`);
    const site = (sites.items ?? []).find((w: any) => String(w?.domain?.domain ?? '').toLowerCase() === p.domain);
    if (!site) throw new Error(`${p.domain} was not found in Enhance. Create the site first.`);
    const base = `/orgs/${org}/websites/${encodeURIComponent(site.id)}/apps`;

    const read = (): Record<string, State> => {
      if (!fs.existsSync(p.file)) return {};
      try {
        const parsed = JSON.parse(fs.readFileSync(p.file, 'utf8'));
        return parsed && typeof parsed === 'object' ? (parsed as Record<string, State>) : {};
      } catch {
        return {};
      }
    };
    const save = (st: State) => {
      const all = read();
      all[site.id] = st;
      fs.mkdirSync(path.dirname(p.file), { recursive: true });
      const tmp = `${p.file}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(all, null, 2), { mode: 0o600 });
      fs.renameSync(tmp, p.file);
    };

    const listed = await call(e, 'GET', base);
    const found = (listed.items ?? (Array.isArray(listed) ? listed : [])).find((a: any) => a?.app === 'wordpress' && !a.path);
    let st = read()[site.id];
    let login: WpResult['login'];
    if (found && st?.app !== String(found.id)) st = { app: String(found.id), existing: true };
    if (!found) {
      const username = `admin_${crypto.randomBytes(3).toString('hex')}`;
      const password = `${crypto.randomBytes(15).toString('base64url')}aA1!`;
      const r = await call(e, 'POST', base, { app: 'wordpress', adminUsername: username, adminPassword: password, adminEmail: p.email });
      if (!r.id) throw new Error('Enhance did not return an app ID.');
      st = { app: String(r.id) };
      save(st);
      login = { url: `https://${p.domain}/wp-admin/`, username, password };
    }
    // Never change a site that was already there.
    if (st!.existing) return { message: 'WordPress was already installed, so it was left unchanged.', warnings: [] };

    const wp = `${base}/${encodeURIComponent(st!.app)}/wordpress`;
    const warnings: string[] = [];
    const attempt = async (label: string, run: () => Promise<void>) => {
      try { await run(); save(st!); } catch (err) { warnings.push(`${label}: ${err instanceof Error ? err.message : 'failed'}`); }
    };
    if (st!.theme !== p.theme) {
      await attempt(`Theme ${p.theme}`, async () => {
        await call(e, 'POST', `${wp}/themes`, { name: p.theme, activate: true });
        st!.theme = p.theme;
      });
    }
    for (const slug of p.plugins) {
      if (st!.plugins?.includes(slug)) continue;
      await attempt(`Plugin ${slug}`, async () => {
        await call(e, 'POST', `${wp}/plugins`, { pluginName: slug }, 409);
        st!.plugins = [...(st!.plugins ?? []), slug];
      });
    }
    return {
      message: warnings.length ? 'WordPress is installed, but some items failed. Click again to retry them.' : `WordPress is ready on ${p.domain}.`,
      login,
      warnings,
    };
  } finally {
    busy.delete(p.domain);
  }
}
