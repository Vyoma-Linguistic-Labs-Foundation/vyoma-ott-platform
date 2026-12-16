"use server";

import prisma from '@/lib/prisma';
import { revalidatePath } from 'next/cache';
import { requireAdmin } from '@/lib/auth';
import { deriveCourseSeoDefaults } from '@/lib/seo-schema';
import { notifyNewContent, type NotifyResult } from '@/lib/new-content-notify';
import { invalidateCourseCatalogCaches } from '@/app/actions/analytics';
import { resolveEffectiveContentType } from '@/lib/content-classification';
import { validateBulkCourseRows, validateProductDescription } from '@/lib/course-text';
import { syncCourseInFrontSliderOrder } from '@/app/admin/front-slider/sync';
import { normalizeAccessLevel } from '@/lib/access';

async function revalidateCatalogPaths(courseId?: string) {
  await invalidateCourseCatalogCaches();
  const paths = ['/', '/explore', '/trending', '/whats-new', '/video', '/ebook', '/audiobook', '/podcast', '/game', '/program', '/admin/courses', '/admin/front-slider'];
  if (courseId) paths.push(`/watch/${courseId}`, `/admin/courses/${courseId}`);
  for (const p of paths) {
    try {
      revalidatePath(p);
    } catch {}
  }
}

export async function createCourse(formData: FormData) {
  await requireAdmin();
  const title = String(formData.get('title') ?? '').trim();
  const rawDescription = String(formData.get('description') ?? '');
  if (!title) {
    throw new Error('Asset main title is required.');
  }
  const descCheck = validateProductDescription(rawDescription);
  if (!descCheck.valid) {
    throw new Error(descCheck.error);
  }
  const description = descCheck.description;
  const thumbnailUrl = formData.get('thumbnailUrl') as string;
  const trailerUrl = formData.get('trailerUrl') as string;
  const category = formData.get('category') as string;
  const contentType = formData.get('contentType') as string || 'VIDEO';
  const accessLevel = normalizeAccessLevel(formData.get('accessLevel') as string);
  const videoUrl = formData.get('videoUrl') as string;
  const priceInput = formData.get('price') as string;
  const price = priceInput ? parseFloat(priceInput) : null;
  const priceUSDInput = formData.get('priceUSD') as string;
  const priceUSD = priceUSDInput ? parseFloat(priceUSDInput) : null;
  const featuredInSlider = formData.get('featuredInSlider') === 'on';
  const showRibbon = formData.get('showRibbon') === 'on';
  const hasFreeTrial = formData.get('hasFreeTrial') === 'on';
  const isPrivate = formData.get('isPrivate') === 'on';
  const seoDefaults = deriveCourseSeoDefaults({ title, description, category, contentType });
  const seoKeywords = (formData.get('seoKeywords') as string)?.trim() || seoDefaults.seoKeywords;
  const metaTitle = (formData.get('metaTitle') as string)?.trim() || seoDefaults.metaTitle;
  const metaDescription = (formData.get('metaDescription') as string)?.trim() || seoDefaults.metaDescription;
  const imageAlt = (formData.get('imageAlt') as string)?.trim() || seoDefaults.imageAlt;

  // Create the Course in the database
  const course = await prisma.course.create({
    data: {
      title,
      description,
      thumbnailUrl,
      trailerUrl,
      category,
      contentType,
      accessLevel,
      price,
      priceUSD,
      isPrivate,
      featuredInSlider,
      showRibbon,
      hasFreeTrial,
      seoKeywords,
      metaTitle,
      metaDescription,
      imageAlt
    } as any,
  });

  // Immediately create a default "main episode" attached to this content, containing the video URL
  if (videoUrl) {
    await prisma.episode.create({
      data: {
        title: "Main Video",
        courseId: course.id,
        accessLevel,
        videoUrl,
        order: 1,
      },
    });
  }

  // "Notify learners" (on by default): bell + push + email to subscribers.
  // Never broadcast a Private course to learners.
  let notified: NotifyResult | null = null;
  if (!isPrivate && formData.get('notifyLearners') === 'on') {
    notified = await notifyNewContent(course.id).catch((e: any) => ({ success: false as const, error: e?.message || 'Notify failed' }));
  }

  await syncCourseInFrontSliderOrder(course.id, featuredInSlider);
  await revalidateCatalogPaths(course.id);
  return { success: true, courseId: course.id, isPrivate, notified };
}

export async function deleteCourse(courseId: string) {
  await requireAdmin();
  // Manually wipe all child nodes securely to bypass SQLite foreign key constraint quirks!
  try {
    // 1. Clear Sticky Notes
    await prisma.userNote.deleteMany({ where: { courseId } });
    
    // 2. Clear Reviews
    await prisma.review.deleteMany({ where: { courseId } });

    // 3. Clear Certificates
    await prisma.certificate.deleteMany({ where: { courseId } });

    // 4. Clear Individual Course Purchases
    await prisma.purchase.deleteMany({ where: { courseId } });

    // 5. Clear Quizzes and dependent questions/results
    const courseQuizzes = await prisma.quiz.findMany({ where: { courseId } });
    for (const quiz of courseQuizzes) {
      await prisma.question.deleteMany({ where: { quizId: quiz.id } });
      await prisma.quizResult.deleteMany({ where: { quizId: quiz.id } });
    }
    await prisma.quiz.deleteMany({ where: { courseId } });

    // 6. Clear Episodes, orphaned video markers, and telemetry Progress records
    const courseEpisodes = await prisma.episode.findMany({ where: { courseId } });
    const episodeIds = courseEpisodes.map((ep) => ep.id);
    if (episodeIds.length > 0) {
      await prisma.progress.deleteMany({ where: { episodeId: { in: episodeIds } } });
      await prisma.videoMarker.deleteMany({ where: { episodeId: { in: episodeIds } } });
    }
    await prisma.episode.deleteMany({ where: { courseId } });

    // 7. Absolute final wipe of the Course root node itself
    await prisma.course.delete({
      where: { id: courseId }
    });
  } catch (err) {
    console.error("Manual relational cleanup failed, trying direct delete:", err);
    // Fallback
    await prisma.course.delete({ where: { id: courseId } }).catch(() => {});
  }

  await revalidateCatalogPaths(courseId);
}

export async function handleDeleteCourse(formData: FormData) {
  await requireAdmin();
  const id = formData.get('courseId') as string;
  if (!id) return;
  await deleteCourse(id);
}

export async function bulkCreateCourses(coursesData: any[]) {
  await requireAdmin();
  try {
    const validated = validateBulkCourseRows(coursesData, resolveEffectiveContentType);
    if (!validated.valid) {
      return { success: false, error: validated.error };
    }

    for (const item of validated.rows) {
      const normalizedAccess = normalizeAccessLevel(item.accessLevel);
      const course = await prisma.course.create({
        data: {
          title: item.title,
          description: item.description,
          thumbnailUrl: item.thumbnailUrl,
          category: item.category,
          contentType: item.contentType,
          accessLevel: normalizedAccess,
          price: item.price,
          priceUSD: item.priceUSD,
        },
      });

      if (item.videoUrl) {
        await prisma.episode.create({
          data: {
            title: 'Main Video',
            courseId: course.id,
            accessLevel: normalizedAccess,
            videoUrl: item.videoUrl,
            order: 1,
          },
        });
      }
    }
    await revalidateCatalogPaths();
    return { success: true, count: validated.rows.length };
  } catch (err: any) {
    console.error('Bulk upload failed:', err);
    return { success: false, error: err.message };
  }
}

function parseCSVLine(line: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const char = line[i];
    if (char === '"') {
      inQuotes = !inQuotes;
    } else if (char === ',' && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += char;
    }
  }
  result.push(current.trim());
  return result.map(cell => cell.replace(/^["']|["']$/g, '').trim());
}

export async function bulkUploadQuizCSV(episodeId: string, formData: FormData) {
  await requireAdmin();
  const csvFile = formData.get('csvFile') as File;
  if (!csvFile || csvFile.size === 0) {
    return { error: 'Please upload a valid CSV file.' };
  }

  try {
    const rawCsvText = await csvFile.text();
    const lines = rawCsvText.split('\n').map(line => line.trim()).filter(Boolean);
    if (lines.length <= 1) {
      return { error: 'CSV file must contain a header row and at least one quiz marker row.' };
    }

    const headers = parseCSVLine(lines[0]).map(h => h.toLowerCase().replace(/[^a-z0-9_]/g, ''));
    const timeIdx = headers.findIndex(h => h.includes('time') || h.includes('sec'));
    const questionIdx = headers.findIndex(h => h.includes('quest') || h.includes('q'));
    const optAIdx = headers.findIndex(h => h.includes('optiona') || h === 'a' || h === 'opt_a' || h === 'opta');
    const optBIdx = headers.findIndex(h => h.includes('optionb') || h === 'b' || h === 'opt_b' || h === 'optb');
    const optCIdx = headers.findIndex(h => h.includes('optionc') || h === 'c' || h === 'opt_c' || h === 'optc');
    const optDIdx = headers.findIndex(h => h.includes('optiond') || h === 'd' || h === 'opt_d' || h === 'optd');
    const correctIdx = headers.findIndex(h => h.includes('correct') || h.includes('ans'));

    if (timeIdx === -1 || questionIdx === -1 || optAIdx === -1 || optBIdx === -1 || optCIdx === -1 || optDIdx === -1 || correctIdx === -1) {
      return { error: 'CSV headers must contain: Timestamp_Seconds, Question, OptionA, OptionB, OptionC, OptionD, CorrectOption' };
    }

    let count = 0;
    const markersToCreate = [];

    for (let i = 1; i < lines.length; i++) {
      const cells = parseCSVLine(lines[i]);
      if (cells.length < 7) continue;

      const timestamp = parseInt(cells[timeIdx], 10);
      if (isNaN(timestamp)) continue;

      const question = cells[questionIdx];
      const optA = cells[optAIdx];
      const optB = cells[optBIdx];
      const optC = cells[optCIdx];
      const optD = cells[optDIdx];
      const correctRaw = cells[correctIdx];

      if (!question || !optA || !optB || !optC || !optD || !correctRaw) continue;

      let correctAnswer = correctRaw;
      const lowerCorrect = correctRaw.toLowerCase().trim();
      if (lowerCorrect === 'a' || lowerCorrect === 'optiona') correctAnswer = optA;
      else if (lowerCorrect === 'b' || lowerCorrect === 'optionb') correctAnswer = optB;
      else if (lowerCorrect === 'c' || lowerCorrect === 'optionc') correctAnswer = optC;
      else if (lowerCorrect === 'd' || lowerCorrect === 'optiond') correctAnswer = optD;

      const payloadObj = {
        question,
        options: [optA, optB, optC, optD],
        correctAnswer
      };

      markersToCreate.push({
        episodeId,
        timestamp,
        type: 'QUIZ_PROMPT',
        payload: JSON.stringify(payloadObj)
      });
    }

    if (markersToCreate.length === 0) {
      return { error: 'No valid quiz marker rows were parsed.' };
    }

    // Delete existing QUIZ_PROMPT markers for this episode
    await prisma.videoMarker.deleteMany({
      where: {
        episodeId,
        type: 'QUIZ_PROMPT'
      }
    });

    // Create the new markers
    for (const marker of markersToCreate) {
      await prisma.videoMarker.create({
        data: marker
      });
    }

    revalidatePath(`/admin/courses`);
    return { success: true, count: markersToCreate.length };
  } catch (err: any) {
    console.error('Quiz bulk upload failed:', err);
    return { error: err.message || 'Failed to parse/upload quiz CSV.' };
  }
}

/**
 * Broadcast button in the course list. Refuses a second announcement of the same title unless
 * the admin confirms it again (force), so learners do not get duplicates by accident.
 */
export async function broadcastNewCourse(courseId: string, force = false): Promise<NotifyResult> {
  await requireAdmin();
  try {
    return await notifyNewContent(courseId, { force });
  } catch (err: any) {
    console.error("Broadcast failed:", err);
    return { success: false, error: "Failed to broadcast notification." };
  }
}
