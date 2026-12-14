import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { getCurrentUser } from '@/lib/auth';
import { hasAccess } from '@/lib/access';
import { extractMediaUrl, isOwnMediaUrl, isSigningEnabled, signedFolderCookies } from '@/lib/cloudfront-signing';
import { canViewCourse, shouldBypassLockForPrivatePreview } from '@/lib/course-visibility';
import { verifyCoursePreviewToken } from '@/lib/course-preview-token';

export const dynamic = 'force-dynamic';

/**
 * Gate for HTML media packages (flipbooks, Storyline games) on the signed CloudFront CDN.
 *
 * The watch page points the player's iframe here instead of at CloudFront. If the visitor may
 * play the episode, this sets CloudFront signed cookies limited to the package folder and
 * redirects to the package; the browser then sends those cookies with every asset request.
 * The path after the episode ID only keeps the URL recognisable to the player (".../index.html");
 * the redirect target always comes from the episode itself, so the gate cannot be pointed at
 * other content.
 */
export async function GET(request: NextRequest, props: { params: Promise<{ episodeId: string; path: string[] }> }) {
  const { episodeId } = await props.params;
  const noStore = { 'Cache-Control': 'private, no-store' };
  const previewToken = request.nextUrl.searchParams.get('preview');

  const episode = await prisma.episode.findUnique({
    where: { id: episodeId },
    select: { videoUrl: true, accessLevel: true, course: { select: { id: true, accessLevel: true, isPrivate: true } } },
  });
  const target = extractMediaUrl(episode?.videoUrl);
  if (!episode || !isOwnMediaUrl(target)) {
    return new NextResponse('Not found', { status: 404, headers: noStore });
  }

  const user = await getCurrentUser();
  const courseId = episode.course?.id || '';
  const isPrivate = Boolean(episode.course?.isPrivate);

  if (!canViewCourse({
    courseId,
    isPrivate,
    userRole: user?.role,
    previewToken,
    verifyPreviewToken: verifyCoursePreviewToken,
  })) {
    return new NextResponse('Not found', { status: 404, headers: noStore });
  }

  const previewBypass = shouldBypassLockForPrivatePreview({
    courseId,
    isPrivate,
    userRole: user?.role,
    previewToken,
    verifyPreviewToken: verifyCoursePreviewToken,
  });

  if (!previewBypass && (!hasAccess(user, episode.course?.accessLevel, courseId) || !hasAccess(user, episode.accessLevel, courseId))) {
    return new NextResponse('This content needs a plan or purchase that includes it.', { status: 403, headers: noStore });
  }

  const response = NextResponse.redirect(target, { status: 302, headers: noStore });
  if (isSigningEnabled()) {
    for (const cookie of signedFolderCookies(target)) {
      response.cookies.set(cookie.name, cookie.value, cookie.options);
    }
  }
  return response;
}
