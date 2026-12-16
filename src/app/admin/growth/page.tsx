import prisma from '@/lib/prisma';
import { requireStaff } from '@/lib/auth';
import { getSystemSettingsMap } from '@/lib/settings';
import { ui, pill, type Tone } from '../components/adminUi';
import ConfirmDeleteForm from '../components/ConfirmDeleteForm';
import { saveAnnouncementAction, saveUpcomingAction, deleteUpcomingAction, unsubscribeLeadAction, deleteLeadAction } from './actions';
import EmojiIcon from '@/app/components/EmojiIcon';

export const dynamic = 'force-dynamic';

const th: React.CSSProperties = { textAlign: 'left', padding: '10px 12px', color: '#888', fontSize: '0.75rem', fontWeight: 800, borderBottom: '1px solid #1c1c24', whiteSpace: 'nowrap' };
const td: React.CSSProperties = { padding: '10px 12px', borderBottom: '1px solid #15151b', fontSize: '0.84rem', color: '#ddd', verticalAlign: 'top' };
const grid2: React.CSSProperties = { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 260px), 1fr))', gap: '14px' };
const smallBtn: React.CSSProperties = { ...ui.secondaryBtn, padding: '6px 12px', fontSize: '0.75rem' };

/** ISO time → "YYYY-MM-DDTHH:mm" in IST, for the datetime-local input. */
function toIstInput(iso: string | undefined) {
  if (!iso) return '';
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return '';
  return new Date(t + 330 * 60 * 1000).toISOString().slice(0, 16);
}

/**
 * Growth & Leads: visitor email sign-ups, the site-wide announcement bar and "Coming soon" releases.
 * Lead emails are personal data, so this page is for admins only (not managers or finance).
 */
export default async function GrowthPage() {
  await requireStaff('admin');
  const weekAgo = new Date(Date.now() - 7 * 24 * 3600 * 1000);

  const [settings, releases, leads, subscribed, unsubscribed, converted, lastWeek, bySource] = await Promise.all([
    getSystemSettingsMap(),
    prisma.upcomingRelease.findMany({ orderBy: [{ order: 'asc' }, { createdAt: 'desc' }] }),
    prisma.lead.findMany({ orderBy: { createdAt: 'desc' }, take: 100 }),
    prisma.lead.count({ where: { status: 'SUBSCRIBED', userId: null } }),
    prisma.lead.count({ where: { status: 'UNSUBSCRIBED' } }),
    prisma.lead.count({ where: { userId: { not: null } } }),
    prisma.lead.count({ where: { createdAt: { gte: weekAgo } } }),
    prisma.lead.groupBy({ by: ['source'], _count: { _all: true } }),
  ]);
  const interestCounts = new Map<string, number>(await Promise.all(
    releases.map(async r => [r.id, await prisma.lead.count({ where: { interests: { has: r.id } } })] as [string, number]),
  ));
  const titles = new Map(releases.map(r => [r.id, r.title]));

  const a = {
    enabled: settings.get('ANNOUNCEMENT_ENABLED') === 'true',
    text: settings.get('ANNOUNCEMENT_TEXT') || '',
    linkUrl: settings.get('ANNOUNCEMENT_LINK_URL') || '',
    linkLabel: settings.get('ANNOUNCEMENT_LINK_LABEL') || '',
    tone: settings.get('ANNOUNCEMENT_TONE') === 'news' ? 'news' : 'offer',
    endsAt: settings.get('ANNOUNCEMENT_ENDS_AT') || '',
  };
  const expired = a.endsAt && Date.parse(a.endsAt) < Date.now();
  const announcementTone: Tone = a.enabled && a.text && !expired ? 'ok' : 'off';

  const stat = (label: string, value: number, hint: string) => (
    <div style={{ ...ui.card, padding: '18px 20px' }}>
      <div style={{ fontSize: '0.75rem', color: '#888', fontWeight: 700 }}>{label}</div>
      <div style={{ fontSize: '1.8rem', fontWeight: 900, color: '#fff', marginTop: 4 }}>{value}</div>
      <div style={ui.hint}>{hint}</div>
    </div>
  );

  const releaseForm = (r?: (typeof releases)[number]) => (
    <form action={saveUpcomingAction} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      {r && <input type="hidden" name="id" value={r.id} />}
      <div style={grid2}>
        <label style={ui.label}>Title *<input name="title" required maxLength={120} defaultValue={r?.title} style={ui.input} /></label>
        <label style={ui.label}>Release label<input name="releaseLabel" maxLength={40} defaultValue={r?.releaseLabel ?? ''} placeholder="e.g. January 2027" style={ui.input} /></label>
      </div>
      <label style={ui.label}>Short description<textarea name="description" maxLength={400} rows={2} defaultValue={r?.description ?? ''} style={{ ...ui.input, resize: 'vertical' }} /></label>
      <div style={grid2}>
        <label style={ui.label}>Image URL<input name="imageUrl" maxLength={500} defaultValue={r?.imageUrl ?? ''} placeholder="https://… (16:9 works best)" style={ui.input} /></label>
        <label style={ui.label}>Learn-more link<input name="linkUrl" maxLength={500} defaultValue={r?.linkUrl ?? ''} placeholder="/watch/… or https://…" style={ui.input} /></label>
      </div>
      <div style={{ display: 'flex', gap: 18, alignItems: 'center', flexWrap: 'wrap' }}>
        <label style={{ ...ui.label, flexDirection: 'row', alignItems: 'center' }}>Order<input name="order" type="number" defaultValue={r?.order ?? 0} style={{ ...ui.input, width: 90 }} /></label>
        <label style={{ ...ui.label, flexDirection: 'row', alignItems: 'center', gap: 8 }}><input type="checkbox" name="active" defaultChecked={r ? r.active : true} /> Show on the site</label>
        <button type="submit" style={ui.primaryBtn}>{r ? 'Save changes' : 'Add release'}</button>
      </div>
    </form>
  );

  return (
    <div style={ui.page}>
      <h1 style={ui.h1}>Growth &amp; Leads</h1>
      <p style={ui.intro}>
        Visitors who leave their email (footer form, What&apos;s New page, &quot;Notify me&quot;), the announcement bar shown across the site,
        and the &quot;Coming soon&quot; releases on the home page. Email blasts from Campaign Forge also go to subscribed leads.
      </p>

      {/* LEADS */}
      <section style={ui.section}>
        <h2 style={ui.h2}>Email sign-ups</h2>
        <p style={ui.sectionIntro}>People without an account get a confirmation email with an unsubscribe link. Leads who later register are linked to their account, and from then on their Profile email preference applies.</p>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 180px), 1fr))', gap: 14 }}>
          {stat('Subscribed (no account)', subscribed, 'Receive email blasts')}
          {stat('Became users', converted, 'Signed up after subscribing')}
          {stat('Unsubscribed', unsubscribed, 'No more emails')}
          {stat('Last 7 days', lastWeek, 'New sign-ups')}
        </div>
        <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap', margin: '16px 0' }}>
          <a href="/api/admin/leads/export" style={{ ...ui.primaryBtn, textDecoration: 'none' }}>Download all as CSV</a>
          {bySource.map(s => <span key={s.source} style={pill('off')}>{s.source}: {s._count._all}</span>)}
        </div>
        <div style={{ ...ui.card, padding: 0, overflowX: 'auto' }}>
          {leads.length === 0 ? <p style={{ ...ui.hint, padding: 20 }}>No sign-ups yet.</p> : (
            <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: 760 }}>
              <thead><tr><th style={th}>Email</th><th style={th}>Name</th><th style={th}>Source</th><th style={th}>Status</th><th style={th}>Notify me</th><th style={th}>Joined</th><th style={th}></th></tr></thead>
              <tbody>
                {leads.map(l => (
                  <tr key={l.id}>
                    <td style={td}>{l.email}</td>
                    <td style={td}>{l.name || '-'}</td>
                    <td style={td}>{l.source}</td>
                    <td style={td}>
                      <span style={pill(l.userId ? 'off' : l.status === 'SUBSCRIBED' ? 'ok' : 'warn')}>
                        {l.userId ? 'Has account' : l.status === 'SUBSCRIBED' ? 'Subscribed' : 'Unsubscribed'}
                      </span>
                    </td>
                    <td style={td}>{l.interests.map(id => titles.get(id) || 'Removed release').join(', ') || '-'}</td>
                    <td style={{ ...td, whiteSpace: 'nowrap' }}>{l.createdAt.toISOString().slice(0, 10)}</td>
                    <td style={{ ...td, whiteSpace: 'nowrap' }}>
                      <div style={{ display: 'flex', gap: 6 }}>
                        {l.status === 'SUBSCRIBED' && !l.userId && (
                          <form action={unsubscribeLeadAction}><input type="hidden" name="id" value={l.id} /><button type="submit" style={smallBtn}>Unsubscribe</button></form>
                        )}
                        <ConfirmDeleteForm action={deleteLeadAction} title="Delete this sign-up?" message={`${l.email} will be removed permanently. Use this for data deletion requests.`}>
                          <input type="hidden" name="id" value={l.id} />
                          <button type="submit" style={{ ...smallBtn, color: '#ff6b6b' }}>Delete</button>
                        </ConfirmDeleteForm>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
        {leads.length === 100 && <p style={ui.hint}>Showing the latest 100. The CSV has everyone.</p>}
      </section>

      {/* ANNOUNCEMENT */}
      <section style={ui.section}>
        <h2 style={{ ...ui.h2, display: 'flex', gap: 10, alignItems: 'center' }}>
          Announcement bar <span style={pill(announcementTone)}>{announcementTone === 'ok' ? 'Live' : expired ? 'Ended' : 'Off'}</span>
        </h2>
        <p style={ui.sectionIntro}>One line shown on every public page (top bar on desktop, bottom strip on phones) for new releases, programmes or offers. Visitors can dismiss it; changing the text shows it again. Not shown on player, checkout, login or admin pages.</p>
        <form action={saveAnnouncementAction} style={{ ...ui.card, display: 'flex', flexDirection: 'column', gap: 14 }}>
          <label style={{ ...ui.label, flexDirection: 'row', alignItems: 'center', gap: 8 }}><input type="checkbox" name="enabled" defaultChecked={a.enabled} /> Show the announcement</label>
          <label style={ui.label}>Text (max 200)<input name="text" maxLength={200} defaultValue={a.text} placeholder="e.g. 30% off yearly Platinum until 31 December" style={ui.input} /></label>
          <div style={grid2}>
            <label style={ui.label}>Link<input name="linkUrl" maxLength={500} defaultValue={a.linkUrl} placeholder="/subscribe or /whats-new" style={ui.input} /></label>
            <label style={ui.label}>Link text<input name="linkLabel" maxLength={40} defaultValue={a.linkLabel} placeholder="Learn more" style={ui.input} /></label>
            <label style={ui.label}>Type
              <select name="tone" defaultValue={a.tone} style={ui.input}>
                <option value="offer">Offer (orange)</option>
                <option value="news">News / release (blue)</option>
              </select>
            </label>
            <label style={ui.label}>Ends at, IST (optional)<input type="datetime-local" name="endsAt" defaultValue={toIstInput(a.endsAt)} style={ui.input} />
              <span style={ui.hint}>India time. Hidden automatically after this.</span>
            </label>
          </div>
          <div><button type="submit" style={ui.primaryBtn}>Save announcement</button></div>
        </form>
      </section>

      {/* COMING SOON */}
      <section style={ui.section}>
        <h2 style={ui.h2}>Coming soon</h2>
        <p style={ui.sectionIntro}>Upcoming programmes and releases on the home page and the What&apos;s New page. Visitors click &quot;Notify me&quot;; the count shows how many asked. When it launches, export the CSV (Notify me column) or send a campaign.</p>
        <details style={ui.details}>
          <summary style={ui.summary}>+ Add a release</summary>
          <div style={ui.detailsBody}>{releaseForm()}</div>
        </details>
        {releases.map(r => (
          <details key={r.id} style={ui.details}>
            <summary style={ui.summary}>
              <span>{r.title} {r.releaseLabel && <span style={{ color: '#888', fontWeight: 400 }}>· {r.releaseLabel}</span>}</span>
              <span style={{ display: 'flex', gap: 8 }}>
                <span style={pill('off')}><EmojiIcon char="🔔" /> {interestCounts.get(r.id) ?? 0}</span>
                <span style={pill(r.active ? 'ok' : 'off')}>{r.active ? 'Shown' : 'Hidden'}</span>
              </span>
            </summary>
            <div style={ui.detailsBody}>
              {releaseForm(r)}
              <ConfirmDeleteForm action={deleteUpcomingAction} title="Delete this release?" message={`"${r.title}" will be removed from the site. People who asked to be notified stay in the lead list.`} style={{ marginTop: 14 }}>
                <input type="hidden" name="id" value={r.id} />
                <button type="submit" style={{ ...smallBtn, color: '#ff6b6b' }}>Delete release</button>
              </ConfirmDeleteForm>
            </div>
          </details>
        ))}
      </section>
    </div>
  );
}
