"use server";

import prisma from '@/lib/prisma';
import { revalidatePath } from 'next/cache';
import { getCurrentUser, requireStaff } from '@/lib/auth';
import {
  clampTestimonialRating,
  normalizeTestimonialStatus,
  validateAdminTestimonialInput,
} from '@/lib/testimonials';

const SESSION_ENDED = 'Your admin session has ended or lacks content access. Please sign in again.';

function safeRevalidateTestimonials() {
  for (const path of ['/', '/testimonials', '/admin/testimonials']) {
    try {
      revalidatePath(path);
    } catch (err) {
      console.error(`Failed to revalidate ${path}:`, err);
    }
  }
}

/** Returns an error result instead of throwing: thrown messages are hidden in production. */
async function checkContentStaff() {
  try {
    await requireStaff('content');
    return null;
  } catch {
    return { success: false, error: SESSION_ENDED };
  }
}

export async function submitTestimonial(formData: FormData) {
  try {
    const name = formData.get('name') as string;
    const role = formData.get('role') as string;
    const content = formData.get('content') as string;
    const rating = parseInt(formData.get('rating') as string || "5");

    if (!name || !name.trim() || !content || !content.trim()) {
      return { success: false, error: "Please enter your name and testimonial experience." };
    }

    const user = await getCurrentUser();
    if (!user) {
      return { success: false, error: "Please sign in to share your experience." };
    }

    await prisma.testimonial.create({
      data: {
        userId: user?.id || null,
        name: name.trim(),
        role: role ? role.trim() : null,
        content: content.trim(),
        rating: clampTestimonialRating(rating),
        avatarUrl: (user as any)?.avatarUrl || null,
        status: "PENDING"
      }
    });

    safeRevalidateTestimonials();
    return { success: true };
  } catch (err: any) {
    console.error("Error submitting testimonial:", err);
    return { success: false, error: err?.message || "Failed to submit testimonial. Please try again." };
  }
}

export async function adminCreateTestimonial(formData: FormData) {
  const denied = await checkContentStaff();
  if (denied) return denied;
  try {
    const parsed = validateAdminTestimonialInput({
      name: formData.get('name'),
      role: formData.get('role'),
      content: formData.get('content'),
      rating: formData.get('rating'),
      status: formData.get('status'),
    });
    if (!parsed.ok) {
      return { success: false, error: parsed.error };
    }

    await prisma.testimonial.create({
      data: parsed.data,
    });

    safeRevalidateTestimonials();
    return { success: true };
  } catch (err: any) {
    console.error("Error creating admin testimonial:", err);
    return { success: false, error: err?.message || "Failed to save testimonial." };
  }
}

export async function updateTestimonialStatus(id: string, status: string) {
  const denied = await checkContentStaff();
  if (denied) return denied;
  try {
    const normalizedStatus = normalizeTestimonialStatus(status);
    if (!id || !normalizedStatus) {
      return { success: false, error: 'Valid testimonial ID and status are required.' };
    }

    await prisma.testimonial.update({
      where: { id },
      data: { status: normalizedStatus }
    });
    safeRevalidateTestimonials();
    return { success: true };
  } catch (err: any) {
    console.error("Error updating testimonial status:", err);
    return { success: false, error: err?.message || "Failed to update status." };
  }
}

export async function deleteTestimonial(id: string) {
  const denied = await checkContentStaff();
  if (denied) return denied;
  try {
    await prisma.testimonial.delete({ where: { id } });
    safeRevalidateTestimonials();
    return { success: true };
  } catch (err: any) {
    console.error("Error deleting testimonial:", err);
    return { success: false, error: err?.message || "Failed to delete testimonial." };
  }
}
