import { voucherState, voucherDurationLabel } from '@/lib/voucher-grant';
import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { getSessionIdentity } from '@/lib/auth';
import { buildCsvResponse } from '@/lib/csv';

export async function GET(req: Request) {
  try {
    const actor = await getSessionIdentity();
    if (!actor || !['SUPER_ADMIN', 'ADMIN', 'FINANCE'].includes(actor.role)) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    const scope = searchParams.get('scope');
    const take = scope === 'last50' ? 50 : undefined;

    const vouchers = await prisma.subscriptionVoucher.findMany({
      orderBy: { createdAt: 'desc' },
      ...(take ? { take } : {}),
    });

    const usedUserIds = [...new Set(vouchers.map((v) => v.usedById).filter(Boolean))] as string[];
    const usedUsers = usedUserIds.length
      ? await prisma.user.findMany({
          where: { id: { in: usedUserIds } },
          select: { id: true, email: true, name: true },
        })
      : [];
    const userMap = new Map(usedUsers.map((u) => [u.id, u]));

    const headers = [
      'Voucher ID',
      'Secure Code',
      'Plan',
      'Duration',
      'Redeem By',
      'State',
      'Sponsor',
      'Redeemed By Email',
      'Redeemed By User ID',
      'Created At',
    ];

    const rows = vouchers.map((v) => {
      const redeemer = v.usedById ? userMap.get(v.usedById) : null;
      return [
        v.id,
        v.code,
        v.plan,
        voucherDurationLabel(v),
        v.expiresAt ? new Date(v.expiresAt).toISOString().slice(0, 10) : '',
        voucherState(v) === 'USED' ? 'CONSUMED' : voucherState(v),
        v.sponsoredBy || 'Platform Admin',
        redeemer?.email || '',
        v.usedById || '',
        new Date(v.createdAt).toISOString(),
      ];
    });

    const stamp = new Date().toISOString().slice(0, 10);
    const filename = scope === 'last50'
      ? `vyoma-vouchers-last50-${stamp}.csv`
      : `vyoma-vouchers-all-${stamp}.csv`;

    return buildCsvResponse(headers, rows, filename);
  } catch (err) {
    console.error('Voucher export error:', err);
    return NextResponse.json({ error: 'Failed to export vouchers' }, { status: 500 });
  }
}
