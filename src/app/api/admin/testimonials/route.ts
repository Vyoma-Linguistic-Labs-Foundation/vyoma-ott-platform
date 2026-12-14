import { NextRequest, NextResponse } from 'next/server';
import { revalidatePath } from 'next/cache';
import prisma from '@/lib/prisma';
import { requireStaff } from '@/lib/auth';
import {
  normalizeTestimonialStatus,
  serializeAdminTestimonial,
  validateAdminTestimonialInput,
} from '@/lib/testimonials';

const SESSION_ENDED = 'Your admin session has ended or lacks content access. Please sign in again.';

const ADMIN_SELECT = {
  id: true,
  userId: true,
  name: true,
  role: true,
  content: true,
  rating: true,
  status: true,
  createdAt: true,
} as const;

function safeRevalidateTestimonialPaths() {
  for (const path of ['/', '/testimonials', '/admin/testimonials']) {
    try {
      revalidatePath(path);
    } catch (err) {
      console.error(`Failed to revalidate ${path}:`, err);
    }
  }
}

async function authorizeContentStaff() {
  try {
    await requireStaff('content');
    return null;
  } catch {
    return NextResponse.json({ success: false, error: SESSION_ENDED }, { status: 403 });
  }
}

export async function GET() {
  const denied = await authorizeContentStaff();
  if (denied) return denied;

  try {
    const rows = await prisma.testimonial.findMany({
      select: ADMIN_SELECT,
      orderBy: { createdAt: 'desc' },
    });
    return NextResponse.json({
      success: true,
      testimonials: rows.map(serializeAdminTestimonial),
    });
  } catch (err: any) {
    console.error('Failed to list testimonials:', err);
    return NextResponse.json(
      { success: false, error: err?.message || 'Failed to load testimonials.' },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  const denied = await authorizeContentStaff();
  if (denied) return denied;

  try {
    const body = await req.json();
    const parsed = validateAdminTestimonialInput(body || {});
    if (!parsed.ok) {
      return NextResponse.json({ success: false, error: parsed.error }, { status: 400 });
    }

    const created = await prisma.testimonial.create({
      data: parsed.data,
      select: ADMIN_SELECT,
    });
    safeRevalidateTestimonialPaths();

    return NextResponse.json(
      { success: true, testimonial: serializeAdminTestimonial(created) },
      { status: 201 }
    );
  } catch (err: any) {
    console.error('Error creating admin testimonial:', err);
    return NextResponse.json(
      { success: false, error: err?.message || 'Failed to save testimonial.' },
      { status: 500 }
    );
  }
}

export async function PATCH(req: NextRequest) {
  const denied = await authorizeContentStaff();
  if (denied) return denied;

  try {
    const body = await req.json();
    const id = typeof body?.id === 'string' ? body.id.trim() : '';
    const status = normalizeTestimonialStatus(body?.status);

    if (!id || !status) {
      return NextResponse.json(
        { success: false, error: 'Valid testimonial ID and status are required.' },
        { status: 400 }
      );
    }

    const updated = await prisma.testimonial.update({
      where: { id },
      data: { status },
      select: ADMIN_SELECT,
    });
    safeRevalidateTestimonialPaths();

    return NextResponse.json({
      success: true,
      testimonial: serializeAdminTestimonial(updated),
    });
  } catch (err: any) {
    if (err?.code === 'P2025') {
      return NextResponse.json({ success: false, error: 'Testimonial not found.' }, { status: 404 });
    }
    console.error('Error updating testimonial status:', err);
    return NextResponse.json(
      { success: false, error: err?.message || 'Failed to update testimonial status.' },
      { status: 500 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  const denied = await authorizeContentStaff();
  if (denied) return denied;

  try {
    let id = req.nextUrl.searchParams.get('id')?.trim() || '';
    if (!id) {
      const body = await req.json().catch(() => ({}));
      id = typeof body?.id === 'string' ? body.id.trim() : '';
    }

    if (!id) {
      return NextResponse.json({ success: false, error: 'Testimonial ID is required.' }, { status: 400 });
    }

    await prisma.testimonial.delete({ where: { id } });
    safeRevalidateTestimonialPaths();

    return NextResponse.json({ success: true, id });
  } catch (err: any) {
    if (err?.code === 'P2025') {
      return NextResponse.json({ success: false, error: 'Testimonial not found.' }, { status: 404 });
    }
    console.error('Error deleting testimonial:', err);
    return NextResponse.json(
      { success: false, error: err?.message || 'Failed to delete testimonial.' },
      { status: 500 }
    );
  }
}
