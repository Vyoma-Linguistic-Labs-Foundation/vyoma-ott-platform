/**
 * Turns a Razorpay SDK / API failure into a message a customer can act on, instead of always
 * saying "keys are missing". The full error is logged on the server; secrets never appear here.
 */
export function describeRazorpayError(err: any): string {
  const status = Number(err?.statusCode ?? err?.status ?? 0);
  const description = String(err?.error?.description ?? err?.description ?? err?.message ?? '').trim();
  const lower = description.toLowerCase();

  if (/credentials missing|not configured/.test(lower)) {
    return 'Online payments are not set up yet. Please try again later or contact support.';
  }
  if (status === 401 || /authentication failed|invalid key|unauthori/.test(lower)) {
    return 'Our payment gateway rejected the connection. Please try again later or contact support.';
  }
  if (/currency/.test(lower) && /(not supported|invalid|international)/.test(lower)) {
    return 'Payments in this currency are not available right now. Please contact support.';
  }
  if (/amount/.test(lower) && /(minimum|less than|at least|invalid)/.test(lower)) {
    return 'This amount cannot be charged online. Please contact support.';
  }
  if (status === 429 || /too many requests|rate limit/.test(lower)) {
    return 'The payment gateway is busy. Please wait a minute and try again.';
  }
  if (status >= 500 || /timeout|ECONN|network|socket/i.test(description)) {
    return 'The payment gateway did not respond. Please try again in a moment.';
  }
  return description
    ? `The payment could not be started: ${description.slice(0, 160)}`
    : 'The payment could not be started. Please try again or contact support.';
}
