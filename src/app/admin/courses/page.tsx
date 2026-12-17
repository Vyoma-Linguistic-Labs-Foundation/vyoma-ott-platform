import { Suspense } from 'react';
import Link from 'next/link';
import prisma from '@/lib/prisma';
import BulkUploader from '../components/BulkUploader';
import CoursesClientTable from './CoursesClientTable';
import { TableSectionSkeleton } from '../components/AdminSkeletons';
import { getCoursePreviewPath } from '@/lib/course-preview-token';
import { getCardDescriptionSnippet, realDescription } from '@/lib/course-text';
import { EXCLUDE_MICRO_LEARNING_WHERE } from '@/lib/micro-learning';

async function CoursesListSection() {
  const rawCourses = await prisma.course.findMany({
    where: { ...EXCLUDE_MICRO_LEARNING_WHERE },
    orderBy: { createdAt: 'desc' },
    select: {
      id: true,
      title: true,
      description: true,
      category: true,
      accessLevel: true,
      contentType: true,
      thumbnailUrl: true,
      isPrivate: true,
      createdAt: true,
      announcedAt: true,
      _count: {
        select: { episodes: true },
      },
    },
  });

  const courses = rawCourses.map(({ description, ...rest }) => {
    const validDesc = realDescription(description);
    return {
      ...rest,
      hasDescription: Boolean(validDesc),
      descriptionPreview: getCardDescriptionSnippet(validDesc, 80),
      previewPath: rest.isPrivate ? getCoursePreviewPath(rest.id) : null,
    };
  });

  return <CoursesClientTable initialCourses={courses} />;
}

export default function AdminCoursesList() {
  return (
    <div>
      <div
        className="admin-header"
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          marginBottom: '30px',
        }}
      >
        <div>
          <h1 style={{ fontSize: '2rem', fontWeight: 900 }}>
            Course Distribution Hub
          </h1>
          <p style={{ color: '#aaa', fontSize: '0.85rem', marginTop: '4px' }}>
            Manage curriculum catalog items, edit modules, broadcast updates, or
            provision new assets.
          </p>
        </div>
        <Link
          href="/admin/courses/new"
          className="btn btn-primary"
          style={{ padding: '12px 24px', borderRadius: '8px', fontWeight: 800 }}
        >
          + Add Single Course
        </Link>
      </div>

      <div style={{ marginBottom: '30px' }}>
        <BulkUploader />
      </div>

      <Suspense fallback={<TableSectionSkeleton rows={8} showKpis={false} />}>
        <CoursesListSection />
      </Suspense>
    </div>
  );
}
