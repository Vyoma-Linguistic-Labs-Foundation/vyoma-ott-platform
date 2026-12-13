import { Suspense } from 'react';
import { razorpayKeysFromEnvironment } from '@/lib/razorpay';
import prisma from '@/lib/prisma';
import { revalidatePath } from 'next/cache';
import { requireStaff } from '@/lib/auth';
import ConfirmDeleteForm from '@/app/admin/components/ConfirmDeleteForm';
import { PanelListSkeleton } from '../components/AdminSkeletons';

export const dynamic = 'force-dynamic';

async function getSafeSetting(key: string): Promise<string> {
  try {
    const setting = await prisma.systemSetting.findUnique({ where: { key } });
    return setting?.value || "";
  } catch (e) {
    console.error(`[SafeConfig] Read failure on key ${key}:`, e);
    return "";
  }
}

async function upsertSafeSetting(key: string, value: string) {
  try {
    await prisma.systemSetting.upsert({
      where: { key },
      update: { value, updatedAt: new Date() },
      create: { key, value, updatedAt: new Date() }
    });
  } catch (e) {
    console.error(`[SafeConfig] Upsert failed for ${key}:`, e);
  }
}

async function updateKeys(formData: FormData) {
  "use server";
  await requireStaff('admin');
  const key = formData.get('keyId') as string;
  const secret = formData.get('keySecret') as string;
  const webhookSecret = formData.get('webhookSecret') as string;

  if (key) await upsertSafeSetting('RAZORPAY_KEY_ID', key);
  if (secret) await upsertSafeSetting('RAZORPAY_KEY_SECRET', secret);
  if (webhookSecret) await upsertSafeSetting('RAZORPAY_WEBHOOK_SECRET', webhookSecret);

  revalidatePath('/admin/subscriptions');
}

async function updatePlanPrice(formData: FormData) {
  "use server";
  await requireStaff('billing');
  const planId = formData.get('planId') as string;
  const inr = parseFloat(formData.get('inr') as string);
  const usd = parseFloat(formData.get('usd') as string);

  await prisma.plan.update({
    where: { id: planId },
    data: { priceINR: inr, priceUSD: usd }
  });
  revalidatePath('/admin/subscriptions');
}

async function addPlan(formData: FormData) {
  "use server";
  await requireStaff('billing');
  const name = (formData.get('name') as string || '').toUpperCase();
  const interval = (formData.get('interval') as string || 'MONTHLY').toUpperCase();
  const priceINR = parseFloat(formData.get('priceINR') as string || '0');
  const priceUSD = parseFloat(formData.get('priceUSD') as string || '0');

  if (!name) return;

  await prisma.plan.create({
    data: {
      name,
      interval,
      priceINR,
      priceUSD
    }
  });

  revalidatePath('/admin/subscriptions');
}

async function deletePlan(formData: FormData) {
  "use server";
  await requireStaff('billing');
  const planId = formData.get('planId') as string;
  if (!planId) return;

  await prisma.plan.delete({
    where: { id: planId }
  });

  revalidatePath('/admin/subscriptions');
}

async function RazorpayGatewayPanel() {
  const keysFromServer = razorpayKeysFromEnvironment();
  const webhookFromServer = Boolean(process.env.RAZORPAY_WEBHOOK_SECRET?.trim());
  const [dbKey, dbSecret, dbWebhook] = await Promise.all([
    keysFromServer ? Promise.resolve(process.env.RAZORPAY_KEY_ID!.trim()) : getSafeSetting('RAZORPAY_KEY_ID'),
    keysFromServer ? Promise.resolve(process.env.RAZORPAY_KEY_SECRET!.trim()) : getSafeSetting('RAZORPAY_KEY_SECRET'),
    webhookFromServer ? Promise.resolve('configured') : getSafeSetting('RAZORPAY_WEBHOOK_SECRET'),
  ]);
  const currentKey = dbKey;
  const currentSecret = dbSecret;
  const webhookSecretSet = webhookFromServer || Boolean(dbWebhook);

  let connectionStatus: 'ACTIVE' | 'INACTIVE' | 'PENDING' = 'PENDING';
  let statusMsg = "Keys not provided.";

  if (currentKey && currentSecret) {
    try {
      const auth = Buffer.from(`${currentKey}:${currentSecret}`).toString('base64');
      const res = await fetch('https://api.razorpay.com/v1/plans?count=1', {
        headers: { Authorization: `Basic ${auth}` },
        next: { revalidate: 0 },
        signal: AbortSignal.timeout(3000),
      });

      if (res.ok) {
        connectionStatus = 'ACTIVE';
        statusMsg = "Successfully synchronized with Razorpay Production Grid.";
      } else {
        connectionStatus = 'INACTIVE';
        statusMsg = "Remote accepted connect but rejected credentials. Verify live keys.";
      }
    } catch {
      connectionStatus = 'INACTIVE';
      statusMsg = "Network conduit timeout/failure while verifying Razorpay cluster.";
    }
  }

  return (
    <div style={{ background: 'var(--card-bg)', padding: '25px', borderRadius: '12px', border: '1px solid rgba(255,255,255,0.1)', marginBottom: '40px', position: 'relative', overflow: 'hidden' }}>
      <div style={{ position: 'absolute', top: '25px', right: '25px', display: 'flex', alignItems: 'center', gap: '10px', background: 'rgba(0,0,0,0.3)', padding: '8px 15px', borderRadius: '20px', border: '1px solid rgba(255,255,255,0.05)' }}>
        <div style={{
          width: '10px',
          height: '10px',
          borderRadius: '50%',
          background: connectionStatus === 'ACTIVE' ? '#46d369' : (connectionStatus === 'INACTIVE' ? '#e50914' : '#555'),
          boxShadow: connectionStatus === 'ACTIVE' ? '0 0 10px #46d369' : (connectionStatus === 'INACTIVE' ? '0 0 10px #e50914' : 'none')
        }}></div>
        <span style={{ fontWeight: 'bold', fontSize: '0.8rem', letterSpacing: '0.5px' }}>
          {connectionStatus === 'ACTIVE' ? 'LIVE CONNECTION' : (connectionStatus === 'INACTIVE' ? 'DISCONNECTED' : 'AWAITING INPUT')}
        </span>
      </div>

      <h2 style={{ fontSize: '1.2rem', fontWeight: 'bold', display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '5px' }}>
        💳 Razorpay Key Infrastructure
      </h2>
      <p style={{ fontSize: '0.9rem', color: statusMsg.includes('Success') ? '#46d369' : '#888', marginBottom: '25px' }}>
        {statusMsg}
      </p>

      {keysFromServer && (
        <p style={{ fontSize: '0.85rem', color: '#46d369', background: 'rgba(70,211,105,0.08)', border: '1px solid rgba(70,211,105,0.3)', borderRadius: '6px', padding: '12px', marginBottom: '20px' }}>
          Payment keys are set on the server (AWS Secrets Manager) and are used instead of the fields below.
          Active Key ID: <code>{currentKey}</code>{webhookFromServer ? ', webhook secret also set on the server.' : '.'}
        </p>
      )}

      <form action={updateKeys} style={{ display: 'grid', gridTemplateColumns: '1fr 1fr auto', gap: '15px', alignItems: 'flex-end' }}>
        <div>
          <label style={{ display: 'block', fontSize: '0.75rem', color: '#aaa', textTransform: 'uppercase', marginBottom: '5px' }}>Key ID</label>
          <input
            type="text"
            name="keyId"
            defaultValue={currentKey}
            placeholder="rzp_live_..."
            style={{ width: '100%', padding: '12px', background: '#000', border: '1px solid #333', borderRadius: '6px', color: '#fff', fontFamily: 'monospace' }}
          />
        </div>
        <div>
          <label style={{ display: 'block', fontSize: '0.75rem', color: '#aaa', textTransform: 'uppercase', marginBottom: '5px' }}>Key Secret</label>
          <input
            type="password"
            name="keySecret"
            autoComplete="new-password"
            placeholder={currentSecret ? 'Saved. Leave blank to keep it' : 'Not set'}
            style={{ width: '100%', padding: '12px', background: '#000', border: '1px solid #333', borderRadius: '6px', color: '#fff', fontFamily: 'monospace' }}
          />
        </div>
        <div style={{ gridColumn: 'span 2' }}>
          <label style={{ display: 'block', fontSize: '0.75rem', color: '#aaa', textTransform: 'uppercase', marginBottom: '5px' }}>Webhook Secret</label>
          <input
            type="password"
            name="webhookSecret"
            autoComplete="new-password"
            placeholder={webhookSecretSet ? 'Saved. Leave blank to keep it' : 'Webhook Validation Secret (not set)'}
            style={{ width: '100%', padding: '12px', background: '#000', border: '1px solid #333', borderRadius: '6px', color: '#fff', fontFamily: 'monospace' }}
          />
        </div>
        <button type="submit" style={{ gridColumn: 'span 1', background: 'linear-gradient(to right, #2563eb, #4f46e5)', border: 'none', color: 'white', padding: '13px 25px', borderRadius: '6px', fontWeight: 'bold', cursor: 'pointer' }}>
          Apply & Link
        </button>
      </form>
    </div>
  );
}

async function RegionalPricingPanel() {
  let plans = await prisma.plan.findMany();
  if (plans.length === 0) {
    await prisma.plan.createMany({
      data: [
        { name: 'GOLD', interval: 'MONTHLY', priceINR: 39, priceUSD: 5 },
        { name: 'GOLD', interval: 'YEARLY', priceINR: 399, priceUSD: 50 },
        { name: 'PLATINUM', interval: 'MONTHLY', priceINR: 49, priceUSD: 10 },
        { name: 'PLATINUM', interval: 'YEARLY', priceINR: 499, priceUSD: 100 }
      ]
    });
    plans = await prisma.plan.findMany();
  }

  return (
    <>
      <div style={{ marginBottom: '15px' }}>
        <h2 style={{ fontSize: '1.4rem', fontWeight: 'bold' }}>Regional Pricing Engine</h2>
        <p style={{ color: '#666', fontSize: '0.9rem' }}>Modulate dynamic plan fees reflecting local buying power.</p>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
        {plans.map((plan) => (
          <div key={plan.id} style={{ background: 'var(--card-bg)', padding: '25px', borderRadius: '10px', border: '1px solid rgba(255,255,255,0.05)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '16px' }}>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <h2 style={{ fontSize: '1.2rem', fontWeight: '700', color: plan.name === 'PLATINUM' ? '#e50914' : '#f26422' }}>
                  {plan.name}
                </h2>
                <span style={{ background: 'rgba(255,255,255,0.1)', padding: '2px 6px', fontSize: '0.7rem', borderRadius: '4px' }}>{plan.interval}</span>
              </div>
              <p style={{ color: '#666', fontSize: '0.9rem', marginTop: '5px' }}>Last updated: {new Date(plan.updatedAt).toLocaleDateString()}</p>
            </div>

            <div style={{ display: 'flex', gap: '12px', alignItems: 'flex-end', flexWrap: 'wrap' }}>
              <form action={updatePlanPrice} style={{ display: 'flex', gap: '12px', alignItems: 'flex-end', flexWrap: 'wrap' }}>
                <input type="hidden" name="planId" value={plan.id} />
                <div>
                  <label style={{ display: 'block', color: '#aaa', fontSize: '0.8rem', marginBottom: '5px' }}>Domestic (INR ₹)</label>
                  <input type="number" step="0.01" name="inr" defaultValue={plan.priceINR} style={{ background: '#0f1014', border: '1px solid #333', color: 'white', padding: '10px', borderRadius: '4px', width: '120px', fontSize: '1rem', fontWeight: 'bold' }} />
                </div>
                <div>
                  <label style={{ display: 'block', color: '#aaa', fontSize: '0.8rem', marginBottom: '5px' }}>Abroad (USD $)</label>
                  <input type="number" step="0.01" name="usd" defaultValue={plan.priceUSD} style={{ background: '#0f1014', border: '1px solid #333', color: '#46d369', padding: '10px', borderRadius: '4px', width: '120px', fontSize: '1rem', fontWeight: 'bold' }} />
                </div>
                <button type="submit" style={{ background: 'var(--primary)', color: 'white', border: 'none', padding: '10px 20px', borderRadius: '6px', cursor: 'pointer', fontWeight: 'bold', height: '42px' }}>Save Plan</button>
              </form>
              <ConfirmDeleteForm
                action={deletePlan}
                title="Delete Subscription Plan"
                message={`Are you sure you want to delete "${plan.name} (${plan.interval})"? This action cannot be undone.`}
                confirmLabel="Delete"
              >
                <input type="hidden" name="planId" value={plan.id} />
                <button type="submit" style={{ background: 'transparent', color: '#ff4d4f', border: '1px solid rgba(255,77,79,0.3)', padding: '10px 15px', borderRadius: '6px', cursor: 'pointer', fontWeight: 'bold', height: '42px' }}>
                  Delete
                </button>
              </ConfirmDeleteForm>
            </div>
          </div>
        ))}
      </div>
    </>
  );
}

export default function SubscriptionManagementPage() {
  return (
    <div style={{ maxWidth: '900px', paddingBottom: '80px' }}>
      <div className="admin-header" style={{ marginBottom: '30px' }}>
        <h1 style={{ fontSize: '2rem', fontWeight: 'bold' }}>Payment & Gateway Orchestration</h1>
        <p style={{ color: '#aaa', marginTop: '5px' }}>Secure deployment of processing conduits and regional pricing vectors.</p>
      </div>

      {/* 1. Razorpay Connection Panel - Streams independently */}
      <Suspense fallback={<div style={{ marginBottom: '40px' }}><PanelListSkeleton rows={3} titleWidth="45%" /></div>}>
        <RazorpayGatewayPanel />
      </Suspense>

      {/* 2. Pricing Grid - Streams independently */}
      <Suspense fallback={<PanelListSkeleton rows={4} titleWidth="38%" />}>
        <RegionalPricingPanel />
      </Suspense>

      {/* 3. Add New Plan Card - Immediate */}
      <div style={{ background: 'linear-gradient(to right, #0f1624, #070b14)', border: '1px solid rgba(255,255,255,0.06)', padding: '25px', borderRadius: '12px', marginTop: '40px' }}>
        <h2 style={{ fontSize: '1.2rem', fontWeight: 'bold', display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '8px' }}>
          ➕ Add New Subscription Plan
        </h2>
        <p style={{ color: '#aaa', fontSize: '0.85rem', marginBottom: '20px' }}>Inject a brand new tier or custom billing period into the regional pricing matrix.</p>
        <form action={addPlan} style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr 1fr auto', gap: '15px', alignItems: 'flex-end' }}>
          <div>
            <label style={{ display: 'block', color: '#aaa', fontSize: '0.8rem', marginBottom: '5px' }}>Plan Name (e.g. MEMBERSHIP, GOLD, BASIC)</label>
            <input required type="text" name="name" placeholder="MEMBERSHIP" style={{ width: '100%', padding: '10px', background: '#000', border: '1px solid #333', borderRadius: '5px', color: '#fff', fontWeight: 'bold' }} />
          </div>
          <div>
            <label style={{ display: 'block', color: '#aaa', fontSize: '0.8rem', marginBottom: '5px' }}>Billing Cycle</label>
            <select name="interval" style={{ width: '100%', padding: '10px', background: '#000', border: '1px solid #333', borderRadius: '5px', color: '#fff', height: '42px', fontWeight: 'bold' }}>
              <option value="MONTHLY">Monthly</option>
              <option value="YEARLY">Yearly</option>
              <option value="QUARTERLY">Quarterly</option>
              <option value="WEEKLY">Weekly</option>
              <option value="DAILY">Daily</option>
            </select>
          </div>
          <div>
            <label style={{ display: 'block', color: '#aaa', fontSize: '0.8rem', marginBottom: '5px' }}>Domestic (INR ₹)</label>
            <input required type="number" step="0.01" name="priceINR" placeholder="299" style={{ width: '100%', padding: '10px', background: '#000', border: '1px solid #333', borderRadius: '5px', color: '#fff' }} />
          </div>
          <div>
            <label style={{ display: 'block', color: '#aaa', fontSize: '0.8rem', marginBottom: '5px' }}>Abroad (USD $)</label>
            <input required type="number" step="0.01" name="priceUSD" placeholder="9.99" style={{ width: '100%', padding: '10px', background: '#000', border: '1px solid #333', borderRadius: '5px', color: '#fff' }} />
          </div>
          <button type="submit" style={{ background: '#f26422', color: 'white', border: 'none', padding: '10px 20px', borderRadius: '6px', cursor: 'pointer', fontWeight: 'bold', height: '42px' }}>
            Create Plan
          </button>
        </form>
      </div>
    </div>
  );
}
