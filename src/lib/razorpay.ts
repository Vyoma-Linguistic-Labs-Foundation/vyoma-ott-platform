import Razorpay from 'razorpay';
import prisma from './prisma';

/**
 * Direct runtime-resilient fetch helper bypassing Prisma model caching
 */
async function getSafeSetting(key: string): Promise<string> {
  try {
    const setting = await prisma.systemSetting.findUnique({ where: { key } });
    return setting?.value || "";
  } catch (e) {
    return "";
  }
}

/**
 * Razorpay keys come as a pair from ONE place, so a key id never meets another account's secret:
 * - the server environment (AWS Secrets Manager on ECS) when both values are set there; the
 *   Admin console cannot override these, so production payment keys stay out of the database;
 * - otherwise the Admin console (SystemSetting), as before.
 */
export function razorpayKeysFromEnvironment(): boolean {
  return Boolean(process.env.RAZORPAY_KEY_ID?.trim() && process.env.RAZORPAY_KEY_SECRET?.trim());
}

async function getRazorpayKeys(): Promise<{ keyId: string; keySecret: string }> {
  if (razorpayKeysFromEnvironment()) {
    return { keyId: process.env.RAZORPAY_KEY_ID!.trim(), keySecret: process.env.RAZORPAY_KEY_SECRET!.trim() };
  }
  return { keyId: await getSafeSetting('RAZORPAY_KEY_ID'), keySecret: await getSafeSetting('RAZORPAY_KEY_SECRET') };
}

/**
 * Webhook secret: the server environment when set, otherwise the Admin console.
 */
export async function getRazorpayWebhookSecret(): Promise<string> {
  return process.env.RAZORPAY_WEBHOOK_SECRET?.trim() || (await getSafeSetting('RAZORPAY_WEBHOOK_SECRET'));
}

export async function getRazorpayClient() {
  const { keyId, keySecret } = await getRazorpayKeys();

  if (!keyId || !keySecret) {
    throw new Error("Razorpay credentials missing. Please configure via Admin Payment Orchestration console.");
  }

  return new Razorpay({
    key_id: keyId,
    key_secret: keySecret
  });
}

/**
 * Helper to retrieve just the public-facing key for standard client-side checkout injection.
 */
export async function getRazorpayPublicKey() {
  return (await getRazorpayKeys()).keyId;
}

/**
 * Helper to retrieve Razorpay secret key securely on the server.
 */
export async function getRazorpaySecretKey() {
  return (await getRazorpayKeys()).keySecret;
}

/**
 * Cryptographically verifies one-time order payment signature with timing-safe comparison.
 */
export async function verifyRazorpayOrderSignature(orderId: string, paymentId: string, signature: string): Promise<boolean> {
  const secret = await getRazorpaySecretKey();
  if (!secret || !orderId || !paymentId || !signature) return false;
  try {
    const crypto = await import('crypto');
    const expected = crypto.createHmac('sha256', secret).update(`${orderId}|${paymentId}`).digest('hex');
    const sigBuffer = Buffer.from(signature);
    const expBuffer = Buffer.from(expected);
    return sigBuffer.length === expBuffer.length && crypto.timingSafeEqual(sigBuffer, expBuffer);
  } catch {
    return false;
  }
}

/**
 * Cryptographically verifies recurring mandate subscription payment signature with timing-safe comparison.
 */
export async function verifyRazorpaySubscriptionSignature(subscriptionId: string, paymentId: string, signature: string): Promise<boolean> {
  const secret = await getRazorpaySecretKey();
  if (!secret || !subscriptionId || !paymentId || !signature) return false;
  try {
    const crypto = await import('crypto');
    const expected = crypto.createHmac('sha256', secret).update(`${paymentId}|${subscriptionId}`).digest('hex');
    const sigBuffer = Buffer.from(signature);
    const expBuffer = Buffer.from(expected);
    return sigBuffer.length === expBuffer.length && crypto.timingSafeEqual(sigBuffer, expBuffer);
  } catch {
    return false;
  }
}
