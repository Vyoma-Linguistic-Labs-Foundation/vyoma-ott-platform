import prisma from '@/lib/prisma';
import { revalidatePath } from 'next/cache';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import CourseMetadataForm from '../../components/CourseMetadataForm';
import QuizUploader from './quiz-uploader';
import { requireStaff } from '@/lib/auth';
import { deriveCourseSeoDefaults } from '@/lib/seo-schema';
import { getCoursePreviewPath } from '@/lib/course-preview-token';
import { invalidateCourseCatalogCaches } from '@/app/actions/analytics';
import ConfirmDeleteForm from '@/app/admin/components/ConfirmDeleteForm';
import { validateProductDescription } from '@/lib/course-text';
import EmojiIcon from '@/app/components/EmojiIcon';
import {
  MODULE_CONTENT_TYPE_OPTIONS,
  buildModulesFromCourse,
  normalizeEpisodeContentType,
} from '@/lib/course-module-import';
import { syncCourseInFrontSliderOrder } from '@/app/admin/front-slider/sync';
import { accessRank, normalizeAccessLevel } from '@/lib/access';

export default async function CourseEditorPage(props: any) {
  const params = await props.params;
  const courseId = params.id;

  let course = await prisma.course.findUnique({
    where: { id: courseId },
    include: { episodes: { orderBy: { order: 'asc' } } }
  });

  // Self-healing URI decoding fallback
  if (!course && courseId.includes('%')) {
    try {
      course = await prisma.course.findUnique({
        where: { id: decodeURIComponent(courseId) },
        include: { episodes: { orderBy: { order: 'asc' } } }
      });
    } catch (e) {}
  }

  if (!course) {
    return (
      <div style={{ padding: '100px', textAlign: 'center', color: '#fff' }}>
        <h2 style={{ marginBottom: '20px' }}>Course payload structure not found.</h2>
        <Link href="/admin/courses" style={{ color: 'var(--primary)' }}>← Return to Hub</Link>
      </div>
    );
  }

  // Get available categories from taxonomy & other courses for module import
  let categories: any[] = [];
  let availableCourses: Array<{
    id: string;
    title: string;
    contentType: string;
    accessLevel: string;
    _count: { episodes: number };
  }> = [];
  try {
    [categories, availableCourses] = await Promise.all([
      prisma.category.findMany({ orderBy: { name: 'asc' } }),
      prisma.course.findMany({
        where: { id: { not: course.id } },
        orderBy: { title: 'asc' },
        select: {
          id: true,
          title: true,
          contentType: true,
          accessLevel: true,
          _count: { select: { episodes: true } },
        },
      }),
    ]);
  } catch (e) {}

  const targetId = course.id;

  // Server Action: Update Core Metadata
  async function updateCourse(formData: FormData) {
    "use server";
    await requireStaff('content');
    const title = String(formData.get('title') ?? '').trim();
    if (!title) {
      throw new Error('Main title is required.');
    }
    const descCheck = validateProductDescription(String(formData.get('description') ?? ''));
    if (!descCheck.valid) {
      throw new Error(descCheck.error);
    }
    const description = descCheck.description;
    const thumbnailUrl = formData.get('thumbnailUrl') as string;
    const trailerUrl = formData.get('trailerUrl') as string;
    const category = formData.get('category') as string;
    const contentType = formData.get('contentType') as string;
    const accessLevel = normalizeAccessLevel(formData.get('accessLevel') as string);
    const price = parseFloat(formData.get('price') as string || '0');
    const showRibbon = formData.get('showRibbon') === 'on';
    const seoDefaults = deriveCourseSeoDefaults({ title, description, category, contentType });
    const seoKeywords = (formData.get('seoKeywords') as string)?.trim() || seoDefaults.seoKeywords;
    const metaTitle = (formData.get('metaTitle') as string)?.trim() || seoDefaults.metaTitle;
    const metaDescription = (formData.get('metaDescription') as string)?.trim() || seoDefaults.metaDescription;
    const imageAlt = (formData.get('imageAlt') as string)?.trim() || seoDefaults.imageAlt;
    const roadmapOrder = parseInt(formData.get('roadmapOrder') as string || '0', 10);
    const hasFreeTrial = formData.get('hasFreeTrial') === 'on';
    const featuredInSlider = formData.get('featuredInSlider') === 'on';
    const isPrivate = formData.get('isPrivate') === 'on';

    await prisma.course.update({
      where: { id: targetId }, // Use sanitized fetched model ID
      data: { 
        title, 
        description, 
        thumbnailUrl, 
        trailerUrl,
        category, 
        contentType, 
        accessLevel, 
        price,
        isPrivate,
        featuredInSlider,
        showRibbon,
        hasFreeTrial,
        seoKeywords,
        metaTitle,
        metaDescription,
        imageAlt,
        roadmapOrder
      } as any
    });

    // Keep child episode tiers aligned when updating course tier:
    // - single-episode courses mirror the course tier so flipping FREE <-> GOLD <-> PLATINUM updates the unit
    // - multi-episode courses clamp any episode stricter than the new course tier down to the course tier
    const existingEpisodes = await prisma.episode.findMany({
      where: { courseId: targetId },
      select: { id: true, accessLevel: true },
    });
    if (existingEpisodes.length === 1) {
      if (normalizeAccessLevel(existingEpisodes[0].accessLevel) !== accessLevel) {
        await prisma.episode.update({
          where: { id: existingEpisodes[0].id },
          data: { accessLevel },
        });
      }
    } else if (existingEpisodes.length > 1) {
      const targetRank = accessRank(accessLevel);
      const stricterIds = existingEpisodes
        .filter((ep) => accessRank(ep.accessLevel) > targetRank)
        .map((ep) => ep.id);
      if (stricterIds.length > 0) {
        await prisma.episode.updateMany({
          where: { id: { in: stricterIds } },
          data: { accessLevel },
        });
      }
    }

    await syncCourseInFrontSliderOrder(targetId, featuredInSlider);
    await invalidateCourseCatalogCaches();
    revalidatePath('/');
    revalidatePath('/explore');
    revalidatePath('/trending');
    revalidatePath('/whats-new');
    revalidatePath(`/watch/${targetId}`);
    revalidatePath('/admin/front-slider');
    revalidatePath(`/admin/courses/${courseId}`);
    revalidatePath(`/admin/courses`);
  }

  // Server Action: Spawn Episode
  async function addEpisode(formData: FormData) {
    "use server";
    await requireStaff('content');
    const epTitle = String(formData.get('epTitle') ?? '').trim();
    const epVideo = String(formData.get('epVideo') ?? '').trim();
    const epDesc = String(formData.get('epDesc') ?? '').trim();
    const epAccess = String(formData.get('epAccess') ?? 'FREE');
    const epContentType = normalizeEpisodeContentType(formData.get('epContentType') as string);
    const epOrder = parseInt(formData.get('epOrder') as string || "0", 10);

    await prisma.episode.create({
      data: {
        title: epTitle,
        videoUrl: epVideo,
        description: epDesc || null,
        accessLevel: epAccess,
        contentType: epContentType,
        order: Number.isFinite(epOrder) ? epOrder : 0,
        courseId: targetId
      }
    });
    revalidatePath(`/watch/${targetId}`);
    revalidatePath('/admin/episodes');
    revalidatePath(`/admin/courses/${courseId}`);
  }

  // Server Action: Import an existing Course as Curriculum Module(s) / Episode(s)
  async function importCourseAsModules(formData: FormData) {
    "use server";
    await requireStaff('content');
    const sourceCourseId = String(formData.get('sourceCourseId') ?? '').trim();
    if (!sourceCourseId || sourceCourseId === targetId) return;

    const moduleContentType = String(formData.get('moduleContentType') ?? '');
    const moduleAccessLevel = String(formData.get('moduleAccessLevel') ?? 'INHERIT');
    const customTitle = String(formData.get('customTitle') ?? '');

    const [sourceCourse, maxOrderAgg] = await Promise.all([
      prisma.course.findUnique({
        where: { id: sourceCourseId },
        include: { episodes: { orderBy: { order: 'asc' } } },
      }),
      prisma.episode.aggregate({
        where: { courseId: targetId },
        _max: { order: true },
      }),
    ]);

    if (!sourceCourse) {
      throw new Error('Selected source course could not be found.');
    }

    const startingOrder = (maxOrderAgg._max.order ?? 0) + 1;
    const modules = buildModulesFromCourse(sourceCourse, {
      startingOrder,
      overrideContentType: moduleContentType,
      overrideAccessLevel: moduleAccessLevel,
      customTitle,
    });

    if (modules.length === 0) {
      throw new Error(`"${sourceCourse.title}" has no episodes or playable media URL yet.`);
    }

    await prisma.episode.createMany({
      data: modules.map((m) => ({
        ...m,
        courseId: targetId,
      })),
    });

    revalidatePath(`/watch/${targetId}`);
    revalidatePath('/admin/episodes');
    revalidatePath(`/admin/courses/${courseId}`);
  }

  // Server Action: Purge Episode
  async function deleteEpisode(formData: FormData) {
    "use server";
    await requireStaff('content');
    const epId = formData.get('epId') as string;
    // Wipe dependency records
    await prisma.progress.deleteMany({ where: { episodeId: epId } });
    await prisma.episode.delete({ where: { id: epId } });
    revalidatePath(`/watch/${targetId}`);
    revalidatePath('/admin/episodes');
    revalidatePath(`/admin/courses/${courseId}`);
  }

  const previewPath = getCoursePreviewPath(course.id);

  return (
    <div style={{ paddingBottom: '50px', fontFamily: 'system-ui, sans-serif', color: '#fff' }}>
      <div style={{ marginBottom: '20px' }}>
         <Link href="/admin/courses" style={{ color: '#777', fontSize: '0.85rem', textDecoration: 'none', fontWeight: 800 }}>← RETURN TO COURSE HUB</Link>
      </div>
      <h1 style={{ fontSize: '2rem', fontWeight: 900, marginBottom: '5px' }}>Curriculum Orchestrator</h1>
      <p style={{ color: '#888', marginBottom: '30px' }}>Editing: <span style={{color: 'var(--primary)', fontWeight: 'bold'}}>{course.title}</span></p>

      <div className="admin-course-editor-grid">
        
        {/* 1. PARENT COURSE METADATA */}
        <div style={{ minWidth: 0 }}>
          <CourseMetadataForm course={course} categories={categories} previewPath={previewPath} updateCourseAction={updateCourse} />
          
          <QuizUploader episodes={course.episodes} courseId={course.id} />

          <div style={{ marginTop: '20px', background: 'var(--card-bg)', padding: '25px', borderRadius: '12px', border: '1px solid rgba(242, 100, 34, 0.2)' }}>
             <h3 style={{ fontSize: '1.1rem', fontWeight: 800, marginBottom: '10px' }}><EmojiIcon char="🎓" /> Validation & Quizzing</h3>
             <p style={{ fontSize: '0.8rem', color: '#777', marginBottom: '20px' }}>Attach modular quizzes yielding automated certification detachment and rewards upon course completion.</p>
             <Link href={`/admin/courses/${course.id}/quiz`} style={{ display: 'block', width: '100%', padding: '15px', background: 'var(--primary, #f26422)', color: '#fff', textAlign: 'center', borderRadius: '8px', fontWeight: 900, textDecoration: 'none', boxShadow: '0 4px 15px rgba(242, 100, 34, 0.2)' }}>
                MANAGE COURSE QUIZ & CERTIFICATE
             </Link>
          </div>
        </div>

        {/* 2. EPISODE INJECTOR & ORDERING (ALBUM STRUCTURE) */}
        <div style={{ minWidth: 0 }}>
          <div style={{ background: 'var(--card-bg, #111)', padding: '25px', borderRadius: '12px', border: '1px solid rgba(255,255,255,0.05)', marginBottom: '25px' }}>
             <h3 style={{ marginBottom: '15px', fontSize: '1.1rem', fontWeight: 800, display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px', borderBottom: '1px solid #222', paddingBottom: '10px' }}>
                <span><EmojiIcon char="📺" /> Curriculum Modules / Episodes</span>
                <span style={{ fontSize: '0.75rem', background: '#000', padding: '4px 10px', borderRadius: '20px', border: '1px solid #333', fontWeight: 'normal', color: '#aaa' }}>{course.episodes.length} Units Configured</span>
             </h3>

             {/* List existing episodes */}
             <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginBottom: '25px', maxHeight: '400px', overflowY: 'auto', paddingRight: '5px' }}>
                {course.episodes.length === 0 ? (
                  <div style={{ padding: '40px', textAlign: 'center', color: '#555', border: '1px dashed #222', borderRadius: '8px', fontSize: '0.9rem' }}>No modules instantiated yet. Convert this envelope into an Album by adding modules below.</div>
                ) : (
                  course.episodes.map((ep) => (
                    <div key={ep.id} style={{ background: 'rgba(255,255,255,0.02)', border: '1px solid rgba(255,255,255,0.04)', padding: '15px', borderRadius: '8px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
                       <div style={{ display: 'flex', gap: '12px', alignItems: 'center', flex: '1 1 220px', minWidth: 0 }}>
                          <div style={{ background: '#000', color: 'var(--primary)', border: '1px solid #333', width: '28px', height: '28px', borderRadius: '6px', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '0.75rem', fontWeight: 900, flexShrink: 0 }}>{ep.order}</div>
                          <div style={{ minWidth: 0, flex: 1 }}>
                             <div style={{ fontSize: '0.95rem', fontWeight: 'bold', color: '#fff', display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '8px', overflowWrap: 'anywhere' }}>
                               <span>{ep.title}</span>
                               <span style={{ fontSize: '0.65rem', background: ep.contentType ? 'rgba(242,100,34,0.16)' : '#111', border: `1px solid ${ep.contentType ? 'rgba(242,100,34,0.45)' : '#333'}`, padding: '2px 6px', borderRadius: '4px', color: ep.contentType ? '#ff9f6e' : '#888', fontWeight: 'bold' }}>
                                 {ep.contentType ? ep.contentType : `INHERIT (${course.contentType || 'VIDEO'})`}
                               </span>
                               <span style={{ fontSize: '0.65rem', background: '#111', border: '1px solid #333', padding: '2px 6px', borderRadius: '4px', color: '#aaa', fontWeight: 'bold' }}>
                                 <EmojiIcon char="🛡" /> {ep.accessLevel || 'FREE'}
                               </span>
                             </div>
                             <div style={{ fontSize: '0.7rem', color: '#666', fontFamily: 'monospace', marginTop: '4px', overflowWrap: 'anywhere' }}>{ep.contentType || course.contentType || 'VIDEO'}: {ep.videoUrl ? (ep.videoUrl.length > 45 ? ep.videoUrl.substring(0,45)+'...' : ep.videoUrl) : 'None'}</div>
                          </div>
                       </div>
                        <div style={{ display: 'flex', gap: '10px', alignItems: 'center', flexShrink: 0 }}>
                           <Link href={`/admin/episodes/${ep.id}`} style={{ background: 'rgba(70,211,105,0.1)', border: '1px solid rgba(70,211,105,0.3)', color: '#46d369', padding: '6px 12px', borderRadius: '6px', cursor: 'pointer', fontSize: '0.75rem', fontWeight: 'bold', textDecoration: 'none' }}><EmojiIcon char="✎" /> EDIT</Link>
                           <ConfirmDeleteForm
                              action={deleteEpisode}
                              title="Delete Episode"
                              message={`Are you sure you want to permanently delete "${ep.title}"?`}
                              confirmLabel="Delete"
                           >
                              <input type="hidden" name="epId" value={ep.id} />
                              <button type="submit" style={{ background: 'rgba(229,9,20,0.1)', border: '1px solid rgba(229,9,20,0.3)', color: '#e50914', padding: '6px 10px', borderRadius: '6px', cursor: 'pointer', fontSize: '0.75rem', fontWeight: 'bold' }}><EmojiIcon char="✕" /> PURGE</button>
                           </ConfirmDeleteForm>
                        </div>
                    </div>
                  ))
                )}
             </div>

             {/* Add New Episode Form with granular access config */}
             <div style={{ borderTop: '1px solid rgba(255,255,255,0.05)', paddingTop: '20px', background: '#0a0a0a', padding: '20px', borderRadius: '8px', border: '1px solid #222' }}>
               <h4 style={{ fontSize: '0.95rem', fontWeight: 'bold', color: '#f26422', marginBottom: '15px', display: 'flex', alignItems: 'center', gap: '8px' }}><EmojiIcon char="➕" /> Append Sequence Module</h4>
               <form action={addEpisode} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '10px' }}>
                    <div style={{ minWidth: 0 }}>
                      <label style={{ display: 'block', fontSize: '0.65rem', color: '#888', textTransform: 'uppercase', fontWeight: 'bold', marginBottom: '4px' }}>Module Title</label>
                      <input required type="text" name="epTitle" placeholder="e.g. Balakanda - Part 1" style={{ width: '100%', padding: '10px', background: '#000', border: '1px solid #333', borderRadius: '6px', color: '#fff', fontSize: '0.85rem' }} />
                    </div>
                    <div style={{ minWidth: 0 }}>
                      <label style={{ display: 'block', fontSize: '0.65rem', color: '#888', textTransform: 'uppercase', fontWeight: 'bold', marginBottom: '4px' }}>Media / Flipbook / Stream URL</label>
                      <input required type="text" name="epVideo" placeholder="https://... (MP4, PDF, Audio, HTML Game)" style={{ width: '100%', padding: '10px', background: '#000', border: '1px solid #333', borderRadius: '6px', color: '#fff', fontSize: '0.85rem' }} />
                    </div>
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(135px, 1fr))', gap: '10px' }}>
                    <div>
                      <label style={{ display: 'block', fontSize: '0.65rem', color: '#888', textTransform: 'uppercase', fontWeight: 'bold', marginBottom: '4px' }}>Module Type / Category</label>
                      <select name="epContentType" defaultValue="" style={{ width: '100%', padding: '10px', background: '#000', border: '1px solid #333', borderRadius: '6px', color: '#fff', fontSize: '0.85rem' }}>
                        <option value="">Inherit ({course.contentType || 'VIDEO'})</option>
                        {MODULE_CONTENT_TYPE_OPTIONS.map((opt) => (
                          <option key={opt.value} value={opt.value}>{opt.label}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label style={{ display: 'block', fontSize: '0.65rem', color: '#888', textTransform: 'uppercase', fontWeight: 'bold', marginBottom: '4px' }}>Module Synopsis (Optional)</label>
                      <input type="text" name="epDesc" placeholder="Short context..." style={{ width: '100%', padding: '10px', background: '#000', border: '1px solid #333', borderRadius: '6px', color: '#fff', fontSize: '0.85rem' }} />
                    </div>
                    <div>
                      <label style={{ display: 'block', fontSize: '0.65rem', color: '#888', textTransform: 'uppercase', fontWeight: 'bold', marginBottom: '4px' }}>Episode Lock Tier</label>
                      <select name="epAccess" style={{ width: '100%', padding: '10px', background: '#000', border: '1px solid #333', borderRadius: '6px', color: '#fff', fontSize: '0.85rem' }}>
                        <option value="FREE">FREE ACCESS</option>
                        <option value="GOLD_MONTHLY">GOLD (MONTHLY)</option>
                        <option value="GOLD_YEARLY">GOLD (YEARLY)</option>
                        <option value="PLATINUM_MONTHLY">PLATINUM (MONTHLY)</option>
                        <option value="PLATINUM_YEARLY">PLATINUM (YEARLY)</option>
                      </select>
                    </div>
                    <div>
                      <label style={{ display: 'block', fontSize: '0.65rem', color: '#888', textTransform: 'uppercase', fontWeight: 'bold', marginBottom: '4px' }}>Seq</label>
                      <input type="number" name="epOrder" defaultValue={course.episodes.length + 1} style={{ width: '100%', padding: '10px', background: '#000', border: '1px solid #333', borderRadius: '6px', color: '#fff', fontSize: '0.85rem' }} />
                    </div>
                  </div>

                  <button type="submit" style={{ marginTop: '5px', width: '100%', padding: '12px', background: 'rgba(242, 100, 34, 0.1)', color: '#f26422', border: '1px solid rgba(242, 100, 34, 0.3)', borderRadius: '6px', fontSize: '0.85rem', fontWeight: 900, cursor: 'pointer', letterSpacing: '0.5px' }}>
                     <EmojiIcon char="🚀" /> INJECT MODULE INTO SEQUENCE
                  </button>
               </form>
             </div>

             {/* Import Existing Course as Curriculum Modules / Episodes */}
             <div style={{ marginTop: '16px', background: '#0a0a0a', padding: '20px', borderRadius: '8px', border: '1px solid rgba(56, 189, 248, 0.22)' }}>
               <h4 style={{ fontSize: '0.95rem', fontWeight: 'bold', color: '#38bdf8', marginBottom: '6px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                 <EmojiIcon char="🔗" /> Select Course to Add as Curriculum Module(s) / Episode(s)
               </h4>
               <p style={{ fontSize: '0.75rem', color: '#888', marginTop: 0, marginBottom: '14px' }}>
                 Pick any existing course, e-book, audio, or game from the catalog to append its unit(s) into this course&apos;s curriculum sequence.
               </p>
               <form action={importCourseAsModules} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                 <div>
                   <label style={{ display: 'block', fontSize: '0.65rem', color: '#888', textTransform: 'uppercase', fontWeight: 'bold', marginBottom: '4px' }}>
                     Select Source Course
                   </label>
                   <select required name="sourceCourseId" defaultValue="" style={{ width: '100%', padding: '10px', background: '#000', border: '1px solid #333', borderRadius: '6px', color: '#fff', fontSize: '0.85rem' }}>
                     <option value="">-- Choose a Course / E-book / Video / Audio --</option>
                     {availableCourses.map((c) => (
                       <option key={c.id} value={c.id}>
                         {c.title} [{c.contentType || 'VIDEO'}] ({c._count.episodes} {c._count.episodes === 1 ? 'unit' : 'units'})
                       </option>
                     ))}
                   </select>
                 </div>

                 <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(145px, 1fr))', gap: '10px' }}>
                   <div>
                     <label style={{ display: 'block', fontSize: '0.65rem', color: '#888', textTransform: 'uppercase', fontWeight: 'bold', marginBottom: '4px' }}>
                       Module Type / Category
                     </label>
                     <select name="moduleContentType" defaultValue="" style={{ width: '100%', padding: '10px', background: '#000', border: '1px solid #333', borderRadius: '6px', color: '#fff', fontSize: '0.85rem' }}>
                       <option value="">Keep Source Format (Auto)</option>
                       {MODULE_CONTENT_TYPE_OPTIONS.map((opt) => (
                         <option key={opt.value} value={opt.value}>{opt.label}</option>
                       ))}
                     </select>
                   </div>
                   <div>
                     <label style={{ display: 'block', fontSize: '0.65rem', color: '#888', textTransform: 'uppercase', fontWeight: 'bold', marginBottom: '4px' }}>
                       Episode Lock Tier
                     </label>
                     <select name="moduleAccessLevel" defaultValue="INHERIT" style={{ width: '100%', padding: '10px', background: '#000', border: '1px solid #333', borderRadius: '6px', color: '#fff', fontSize: '0.85rem' }}>
                       <option value="INHERIT">Keep Source Tier</option>
                       <option value="FREE">FREE ACCESS</option>
                       <option value="GOLD_MONTHLY">GOLD (MONTHLY)</option>
                       <option value="GOLD_YEARLY">GOLD (YEARLY)</option>
                       <option value="PLATINUM_MONTHLY">PLATINUM (MONTHLY)</option>
                       <option value="PLATINUM_YEARLY">PLATINUM (YEARLY)</option>
                     </select>
                   </div>
                   <div>
                     <label style={{ display: 'block', fontSize: '0.65rem', color: '#888', textTransform: 'uppercase', fontWeight: 'bold', marginBottom: '4px' }}>
                       Custom Title (Optional)
                     </label>
                     <input type="text" name="customTitle" placeholder="Auto from source course" style={{ width: '100%', padding: '10px', background: '#000', border: '1px solid #333', borderRadius: '6px', color: '#fff', fontSize: '0.85rem' }} />
                   </div>
                 </div>

                 <button type="submit" style={{ marginTop: '4px', width: '100%', padding: '12px', background: 'rgba(56, 189, 248, 0.12)', color: '#38bdf8', border: '1px solid rgba(56, 189, 248, 0.35)', borderRadius: '6px', fontSize: '0.85rem', fontWeight: 900, cursor: 'pointer', letterSpacing: '0.5px' }}>
                   <EmojiIcon char="📥" /> ADD SELECTED COURSE AS MODULE(S)
                 </button>
               </form>
             </div>
          </div>
        </div>

      </div>
    </div>
  );
}
