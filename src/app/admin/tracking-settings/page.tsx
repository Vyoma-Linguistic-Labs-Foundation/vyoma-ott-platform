import prisma from '@/lib/prisma';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { requireStaff } from '@/lib/auth';
import { invalidateSettingsCache } from '@/lib/settings';
import { ANALYTICS_KEYS, cleanDomains, cleanGa4Id, cleanGtmId } from '@/lib/analytics-config';

export const dynamic = 'force-dynamic';

/** Admin → Tracking: Google Tag Manager / GA4 IDs and cross-domain list (admins only). */
export default async function TrackingSettingsPage({ searchParams }: { searchParams?: Promise<{ saved?: string; error?: string }> }) {
  await requireStaff('admin');
  const sp = searchParams ? await searchParams : {};

  const values: Record<string, string> = {};
  try {
    const rows = await prisma.systemSetting.findMany({ where: { key: { in: [...ANALYTICS_KEYS] } } });
    for (const r of rows) values[r.key] = r.value;
  } catch (e) {
    console.error('Failed to load tracking settings:', e);
  }

  async function save(fd: FormData) {
    'use server';
    await requireStaff('admin');
    const rawGtm = String(fd.get('gtmId') || '').trim();
    const rawGa4 = String(fd.get('ga4Id') || '').trim();
    const gtm = cleanGtmId(rawGtm);
    const ga4 = cleanGa4Id(rawGa4);
    if ((rawGtm && !gtm) || (rawGa4 && !ga4)) {
      redirect(`/admin/tracking-settings?error=${rawGtm && !gtm ? 'gtm' : 'ga4'}`);
    }
    const domains = cleanDomains(String(fd.get('linkerDomains') || ''));
    const data: [string, string][] = [
      ['ANALYTICS_GTM_ID', gtm || ''],
      ['ANALYTICS_GA4_ID', ga4 || ''],
      ['ANALYTICS_LINKER_DOMAINS', domains.join(',')],
    ];
    for (const [key, value] of data) {
      await prisma.systemSetting.upsert({ where: { key }, update: { value }, create: { key, value } });
    }
    invalidateSettingsCache();
    revalidatePath('/', 'layout'); // the tags are rendered by the root layout on every page
    redirect('/admin/tracking-settings?saved=1');
  }

  const gtm = values.ANALYTICS_GTM_ID || '';
  const ga4 = values.ANALYTICS_GA4_ID || '';
  const domains = (values.ANALYTICS_LINKER_DOMAINS || '').split(',').filter(Boolean).join('\n');
  const live = Boolean(cleanGtmId(gtm) || cleanGa4Id(ga4));

  const card: React.CSSProperties = { background: 'var(--card-bg)', padding: 24, borderRadius: 12, border: '1px solid rgba(255,255,255,0.05)', marginBottom: 20 };
  const label: React.CSSProperties = { display: 'block', color: '#aaa', fontSize: '0.8rem', marginBottom: 6 };
  const input: React.CSSProperties = { width: '100%', boxSizing: 'border-box', padding: '10px 12px', background: '#000', color: '#fff', border: '1px solid #333', borderRadius: 6, fontFamily: 'monospace' };
  const hint: React.CSSProperties = { color: '#777', fontSize: '0.75rem', marginTop: 6, lineHeight: 1.5 };

  return (
    <div style={{ maxWidth: 900 }}>
      <div className="admin-header" style={{ marginBottom: 24 }}>
        <h1 style={{ fontSize: '2rem', fontWeight: 900 }}>Tracking (GA4 &amp; Tag Manager)</h1>
        <p style={{ color: '#888', marginTop: 4 }}>
          Status: {live ? <strong style={{ color: '#4ade80' }}>On</strong> : <strong style={{ color: '#f59e0b' }}>Off (no ID set)</strong>}.
          Tags load on every page; analytics cookies are only used after the visitor accepts the cookie banner.
        </p>
      </div>

      {sp?.saved && <p role="status" style={{ color: '#4ade80' }}>Saved. The site picks this up within a minute.</p>}
      {sp?.error && <p role="alert" style={{ color: '#f87171' }}>{sp.error === 'gtm' ? 'The Tag Manager ID must look like GTM-XXXXXXX.' : 'The GA4 Measurement ID must look like G-XXXXXXXXXX.'} Nothing was saved.</p>}

      <form action={save}>
        <div style={card}>
          <label style={label} htmlFor="gtmId">Google Tag Manager container ID</label>
          <input id="gtmId" name="gtmId" defaultValue={gtm} placeholder="GTM-XXXXXXX" style={input} />
          <div style={hint}>Tag Manager → your container → the ID at the top. Set up the GA4 tag inside Tag Manager (Google tag + GA4 event tags for our events).</div>
        </div>
        <div style={card}>
          <label style={label} htmlFor="ga4Id">GA4 Measurement ID (only if NOT using Tag Manager for GA4)</label>
          <input id="ga4Id" name="ga4Id" defaultValue={ga4} placeholder="G-XXXXXXXXXX" style={input} />
          <div style={hint}>Leave empty when GA4 is configured inside Tag Manager, otherwise every page view is counted twice.</div>
        </div>
        <div style={card}>
          <label style={label} htmlFor="linkerDomains">Domains to track as one journey (one per line)</label>
          <textarea id="linkerDomains" name="linkerDomains" defaultValue={domains} rows={4} placeholder={'digitalsanskrit.com\nnew.digitalsanskrit.com'} style={{ ...input, resize: 'vertical' }} />
          <div style={hint}>Subdomains of the same site are tracked together automatically; list separate domains here (used by the GA4 ID above; with Tag Manager, set the same list in the Google tag&apos;s &quot;Configure your domains&quot;).</div>
        </div>
        <button type="submit" style={{ padding: '12px 28px', borderRadius: 8, border: 'none', background: 'var(--primary)', color: '#fff', fontWeight: 800, cursor: 'pointer' }}>Save</button>
      </form>
    </div>
  );
}
