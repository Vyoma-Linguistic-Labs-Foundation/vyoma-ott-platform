import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { requireAdmin } from '@/lib/auth';
import { buildCsvResponse } from '@/lib/csv';
import { getPlanCycleSummary } from '@/lib/access';
import { signupSourceWhere } from '@/lib/signup-source-filters';
import { buildAdminUsersWhere, formatUserDirectoryRow } from '@/lib/admin-users-query';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    await requireAdmin();
  } catch {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  const sp = req.nextUrl.searchParams;
  const now = new Date();
  const whereClause = buildAdminUsersWhere(
    {
      plan: sp.get('plan') || '',
      planStatus: sp.get('planStatus') || '',
      role: sp.get('role') || '',
      q: sp.get('q') || '',
      region: sp.get('region') || '',
      sourceWhere: signupSourceWhere({
        source: sp.get('source') || '',
        medium: sp.get('medium') ?? '',
        campaign: sp.get('campaign') ?? '',
        joined: sp.get('joined') || '',
      }),
    },
    now
  );

  const users = await prisma.user.findMany({
    where: whereClause,
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      plan: true,
      planInterval: true,
      planStartedAt: true,
      planExpiresAt: true,
      createdAt: true,
      country: true,
      signupSource: true,
      signupMedium: true,
      signupCampaign: true,
    },
  });

  const rows = users.map((u, idx) => {
    const row = formatUserDirectoryRow(u, getPlanCycleSummary(u, now));
    return [
      idx + 1,
      row.name,
      row.email,
      row.plan,
      row.interval || '',
      row.startDateLabel,
      row.endDateLabel,
      row.isPaid ? row.remainingDays : '',
      row.statusLabel,
      row.role,
      row.country,
      row.signupSource || '',
      row.joinedDateLabel,
    ];
  });

  const dateStamp = now.toISOString().slice(0, 10);
  return buildCsvResponse(
    [
      '#',
      'User Name',
      'Email ID',
      'Current Plan',
      'Interval',
      'Plan Start Date (IST)',
      'Plan End Date (IST)',
      'Remaining Days',
      'Plan Status',
      'Role',
      'Country',
      'Signup Source',
      'Joined Date (IST)',
    ],
    rows,
    `vyoma-users-plans-${dateStamp}.csv`
  );
}
