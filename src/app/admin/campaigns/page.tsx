import prisma from '@/lib/prisma';
import { revalidatePath } from 'next/cache';
import { sendPromotionalCampaignEmail } from '@/lib/mail';
import EmailCampaignForge from '../components/EmailCampaignForge';
import { requireStaff } from '@/lib/auth';
import { sendPushBlast } from '@/lib/push';
import { invalidateSettingsCache } from '@/lib/settings';
import { redirect } from 'next/navigation';

async function getSetting(key: string) {
  try {
    const res = await prisma.systemSetting.findUnique({ where: { key } });
    return res?.value || "";
  } catch (e) { return ""; }
}

export default async function CampaignsPage({ searchParams }: { searchParams: Promise<{ push?: string }> }) {
  const pushStatus = (await searchParams).push || '';
  const appId = await getSetting('ONESIGNAL_APP_ID');
  // The saved REST API key never goes to the browser; the form only shows whether one is set.
  const apiKeySet = Boolean(await getSetting('ONESIGNAL_API_KEY'));
  const totalUsersCount = await prisma.user.count();

  // Server Action: Loop over users and dispatch email blast
  async function dispatchEmailCampaign(fd: FormData) {
    "use server";
    await requireStaff('content');
    const subject = fd.get('subject') as string;
    const bannerUrl = fd.get('bannerUrl') as string;
    const body = fd.get('body') as string;
    const ctaText = fd.get('ctaText') as string;
    const ctaUrl = fd.get('ctaUrl') as string;

    const users = await prisma.user.findMany({
      select: { email: true, name: true }
    });

    let dispatchedCount = 0;
    for (const u of users) {
      try {
        await sendPromotionalCampaignEmail(u.email, u.name || "", subject, bannerUrl, body, ctaText, ctaUrl);
        dispatchedCount++;
      } catch (err) {
        console.error(`Failed to send campaign mail to ${u.email}`, err);
      }
    }

    return { success: true, dispatched: dispatchedCount };
  }

  async function saveConfig(fd: FormData) {
    "use server";
    await requireStaff('admin');
    const aid = fd.get('appId') as string;
    const akey = fd.get('apiKey') as string;
    
    const now = new Date();
    await prisma.systemSetting.upsert({
      where: { key: 'ONESIGNAL_APP_ID' },
      update: { value: aid, updatedAt: now },
      create: { key: 'ONESIGNAL_APP_ID', value: aid, updatedAt: now }
    });
    // Blank key field = keep the saved one
    if (akey) {
      await prisma.systemSetting.upsert({
        where: { key: 'ONESIGNAL_API_KEY' },
        update: { value: akey, updatedAt: now },
        create: { key: 'ONESIGNAL_API_KEY', value: akey, updatedAt: now }
      });
    }
    
    invalidateSettingsCache();
    revalidatePath('/admin/campaigns');
  }

  async function dispatchBlast(fd: FormData) {
    "use server";
    await requireStaff('content');
    const title = String(fd.get('title') || '').trim();
    const message = String(fd.get('message') || '').trim();
    const url = String(fd.get('url') || '').trim();

    // Goes to every subscribed browser with offers on (tag promotions = on)
    const result = await sendPushBlast({ title, body: message, url: url || undefined });
    const status = result.success ? `sent-${result.recipients ?? 0}` : 'failed';
    redirect(`/admin/campaigns?push=${status}`);
  }

  return (
    <div style={{ paddingBottom: '50px' }}>
      <div className="admin-header" style={{ marginBottom: '30px' }}>
         <h1 style={{ fontSize: '2rem', fontWeight: 900 }}>Campaign Blast Forge</h1>
         <p style={{ color: '#888', marginTop: '4px' }}>Commandeer direct broadcast conduits yielding immediate engagement saturation across mobile and desktop surfaces.</p>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 2fr', gap: '30px' }}>
        
        {/* LEFT: Integration */}
        <div style={{ background: 'var(--card-bg)', borderRadius: '12px', padding: '25px', border: '1px solid rgba(255,255,255,0.05)', alignSelf: 'start' }}>
          <h3 style={{ marginBottom: '15px', fontSize: '1rem', fontWeight: 800 }}>🛰️ OneSignal Conduits</h3>
          <p style={{ fontSize: '0.75rem', color: '#666', marginBottom: '20px' }}>Map your external app handles powering browser push vectors.</p>
          
          <form action={saveConfig} style={{ display: 'flex', flexDirection: 'column', gap: '15px' }}>
             <div>
               <label style={{ fontSize: '0.7rem', color: '#aaa', display: 'block', marginBottom: '5px' }}>App ID</label>
               <input type="text" name="appId" defaultValue={appId} placeholder="xxxx-xxxx-xxxx" style={{ width: '100%', background: '#111', border: '1px solid #333', color: '#fff', padding: '10px', borderRadius: '6px' }} />
             </div>
             <div>
               <label style={{ fontSize: '0.7rem', color: '#aaa', display: 'block', marginBottom: '5px' }}>REST API Key (Sensitive)</label>
               <input type="password" name="apiKey" autoComplete="new-password" placeholder={apiKeySet ? 'Saved. Leave blank to keep it' : 'Not set'} style={{ width: '100%', background: '#111', border: '1px solid #333', color: '#fff', padding: '10px', borderRadius: '6px' }} />
             </div>
             <button type="submit" style={{ background: '#444', color: '#fff', padding: '10px', borderRadius: '6px', cursor: 'pointer', border: 'none', fontWeight: 'bold', fontSize: '0.8rem' }}>
               Save Keys
             </button>
          </form>
        </div>

        {/* RIGHT: Creator */}
        <div style={{ background: 'var(--card-bg)', borderRadius: '12px', padding: '25px', border: '1px solid rgba(255,255,255,0.05)' }}>
           <h3 style={{ marginBottom: '8px', fontSize: '1.2rem', fontWeight: 800 }}>🚀 Spawn Instant Campaign</h3>
           <p style={{ fontSize: '0.75rem', color: '#777', marginBottom: '20px' }}>Browser push to everyone who allowed notifications and has offers on. Scheduled and segmented pushes can be sent from the OneSignal dashboard.</p>
           {pushStatus && (
             <div role="status" style={{ marginBottom: '20px', padding: '12px 16px', borderRadius: '8px', fontSize: '0.85rem', fontWeight: 700,
               background: pushStatus.startsWith('sent') ? 'rgba(70,211,105,0.1)' : 'rgba(255,107,107,0.1)',
               color: pushStatus.startsWith('sent') ? '#46d369' : '#ff6b6b' }}>
               {pushStatus.startsWith('sent')
                 ? `Push sent to ${pushStatus.slice(5)} subscribed browsers.`
                 : 'Push failed. Check the OneSignal keys and the app log.'}
             </div>
           )}
           
           <form action={dispatchBlast} style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
              <div>
                <label style={{ display: 'block', color: '#aaa', fontSize: '0.8rem', marginBottom: '8px' }}>Notification Title</label>
                <input required type="text" name="title" placeholder="e.g., Live Stream Commencing Soon!" style={{ width: '100%', background: '#111', border: '1px solid #333', padding: '15px', borderRadius: '8px', color: '#fff', fontSize: '1rem' }} />
              </div>

              <div>
                <label style={{ display: 'block', color: '#aaa', fontSize: '0.8rem', marginBottom: '8px' }}>Push Body Message</label>
                <textarea required name="message" rows={3} placeholder="Capture immediate user awareness with actionable text segments..." style={{ width: '100%', background: '#111', border: '1px solid #333', padding: '15px', borderRadius: '8px', color: '#fff', fontSize: '0.95rem', fontFamily: 'inherit', resize: 'none' }}></textarea>
              </div>

              <div>
                <label style={{ display: 'block', color: '#aaa', fontSize: '0.8rem', marginBottom: '8px' }}>Launch Target URL (Optional)</label>
                <input type="text" name="url" placeholder="https://..." style={{ width: '100%', background: '#111', border: '1px solid #333', padding: '12px', borderRadius: '8px', color: '#fff' }} />
              </div>

              <div style={{ marginTop: '10px', borderTop: '1px solid rgba(255,255,255,0.05)', paddingTop: '20px' }}>
                 {(!appId || !apiKeySet) ? (
                   <div style={{ color: '#f26422', fontSize: '0.85rem', background: 'rgba(242,100,34,0.1)', padding: '12px', borderRadius: '6px', textAlign: 'center', border: '1px solid rgba(242,100,34,0.2)' }}>
                     ⚠️ Deployment locked. Resolve OneSignal Conduits configuration to unfreeze ignition triggers.
                   </div>
                 ) : (
                   <button type="submit" style={{ width: '100%', background: 'var(--primary)', color: '#fff', padding: '15px', borderRadius: '8px', border: 'none', fontSize: '1.1rem', fontWeight: 900, cursor: 'pointer', boxShadow: '0 10px 30px rgba(242, 100, 34, 0.2)' }}>
                     IGNITE PUSH BLAST NOW
                   </button>
                 )}
              </div>
           </form>
        </div>

      </div>

      <div style={{ marginTop: '40px' }}>
        <EmailCampaignForge totalUsersCount={totalUsersCount} dispatchEmailCampaign={dispatchEmailCampaign} />
      </div>
    </div>
  );
}
