// Enhance: customer > login > owner > subscription (ported from the LV Domains plugin).
// Each finished step is saved, so a retry never creates it twice.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

export interface EnhanceApi { baseUrl: string; apiToken: string; orgId: string; defaultPlanId?: string }
export interface CustomerState { org?: string; login?: string; member?: boolean; sub?: number }

async function call(e: EnhanceApi, method: string, route: string, body?: unknown): Promise<any> {
  let base = e.baseUrl.replace(/\/+$/, '');
  const res = await fetch(base + route, {
    method,
    redirect: 'manual',
    signal: AbortSignal.timeout(20000),
    headers: { Accept: 'application/json', 'Content-Type': 'application/json', Authorization: `Bearer ${e.apiToken}` },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  if (!res.ok) {
    const detail = text.split(e.apiToken).join('***').slice(0, 200);
    throw new Error(`Enhance ${method} ${route.split('?')[0]} returned HTTP ${res.status}${detail ? `: ${detail}` : ''}`);
  }
  try { return JSON.parse(text); } catch { return {}; }
}

const running = new Map<string, Promise<CustomerState>>();

export function ensureEnhanceCustomer(
  e: EnhanceApi, who: { key: string; email: string; name: string }, file: string
): Promise<CustomerState> {
  const key = `${e.orgId}:${who.key}`;
  let job = running.get(key);
  if (!job) {
    job = run(e, who, key, file).finally(() => running.delete(key));
    running.set(key, job);
  }
  return job;
}

async function run(e: EnhanceApi, who: { email: string; name: string }, key: string, file: string): Promise<CustomerState> {
  const planId = Number(e.defaultPlanId);
  if (!Number.isInteger(planId) || planId <= 0) throw new Error('Set the Enhance package (plan) ID in Super Admin settings.');
  const read = (): Record<string, CustomerState> => {
    if (!fs.existsSync(file)) return {};
    return JSON.parse(fs.readFileSync(file, 'utf8')); // a damaged file must stop us, not create duplicates
  };
  const st: CustomerState = read()[key] ?? {};
  const save = () => {
    const all = read();
    all[key] = st;
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(`${file}.tmp`, JSON.stringify(all, null, 2), { mode: 0o600 });
    fs.renameSync(`${file}.tmp`, file);
  };
  const master = encodeURIComponent(e.orgId);

  if (!st.org) {
    st.org = (await call(e, 'POST', `/orgs/${master}/customers`, { name: who.name })).id;
    if (!st.org) throw new Error('Enhance did not return a customer ID.');
    save();
  }
  const org = encodeURIComponent(st.org);
  if (!st.member) {
    if (!st.login) {
      // The password is never kept or shown; the owner sets their own with "Forgot password".
      const password = crypto.randomBytes(18).toString('base64url') + 'aA1!';
      st.login = (await call(e, 'POST', `/logins?orgId=${org}`, { email: who.email, password, name: who.name })).id;
      if (!st.login) throw new Error('Enhance did not return a login ID.');
      save();
    }
    await call(e, 'POST', `/orgs/${org}/members`, { loginId: st.login, roles: ['Owner'] });
    st.member = true;
    save();
  }
  if (!st.sub) {
    st.sub = Number((await call(e, 'POST', `/orgs/${master}/customers/${org}/subscriptions`, { planId })).id);
    if (!st.sub) throw new Error('Enhance did not return a subscription ID.');
    save();
  }
  return st;
}

/** Returns an error message instead of throwing, because a DKIM problem must not undo a created site. */
export async function enableDkim(e: EnhanceApi, websiteId: string, domain: string): Promise<string | undefined> {
  try {
    await call(e, 'PUT', `/websites/${encodeURIComponent(websiteId)}/domains/${encodeURIComponent(domain)}/email-auth`, { dkim: true });
  } catch (err) {
    return err instanceof Error ? err.message : 'DKIM failed';
  }
}
