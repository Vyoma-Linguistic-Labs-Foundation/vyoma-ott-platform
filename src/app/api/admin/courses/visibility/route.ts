import { NextRequest, NextResponse } from 'next/server';
import { revalidatePath } from 'next/cache';
import prisma from '@/lib/prisma';
import { requireStaff } from '@/lib/auth';
import { getCoursePreviewPath } from '@/lib/course-preview-token';
import { invalidateCourseCatalogCaches } from '@/app/actions/analytics';

export async function POST(req: NextRequest) {
  try {
    await requireStaff('content');
  } catch {
    return NextResponse.json(
      { success: false, error: 'Your admin session has ended or lacks content access. Please sign in again.' },
      { status: 403 }
    );
  }

  try {
    const body = await req.json();
    const courseId = typeof body?.courseId === 'string' ? body.courseId.trim() : '';
    const isPrivate = Boolean(body?.isPrivate);

    if (!courseId) {
      return NextResponse.json({ success: false, error: 'Course ID is required.' }, { status: 400 });
    }

    const updated = await prisma.course.update({
      where: { id: courseId },
      data: { isPrivate },
      select: { id: true, title: true, isPrivate: true },
    });

    await invalidateCourseCatalogCaches();
    for (const path of ['/', '/explore', '/trending', '/whats-new', '/video', '/ebook', '/audiobook', '/podcast', '/game', '/program', '/admin/courses', `/admin/courses/${courseId}`, `/watch/${courseId}`]) {
      try {
        revalidatePath(path);
      } catch {}
    }

    return NextResponse.json({
      success: true,
      courseId: updated.id,
      isPrivate: updated.isPrivate,
      previewPath: updated.isPrivate ? getCoursePreviewPath(updated.id) : null,
    });
  } catch (err: any) {
    if (err?.code === 'P2025') {
      return NextResponse.json({ success: false, error: 'Course not found.' }, { status: 404 });
    }
    console.error('Failed to update course visibility:', err);
    return NextResponse.json(
      { success: false, error: err?.message || 'Failed to update course visibility.' },
      { status: 500 }
    );
  }
}
