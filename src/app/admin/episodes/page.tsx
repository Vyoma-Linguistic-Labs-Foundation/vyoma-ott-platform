import prisma from '@/lib/prisma';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import Link from 'next/link';
import { requireStaff } from '@/lib/auth';
import ConfirmDeleteForm from '@/app/admin/components/ConfirmDeleteForm';
import EmojiIcon from '@/app/components/EmojiIcon';
import { MODULE_CONTENT_TYPE_OPTIONS, normalizeEpisodeContentType } from '@/lib/course-module-import';
import { normalizeAccessLevel } from '@/lib/access';

export default async function AdminEpisodesPage() {
  // 1. Fetch ALL Episodes with Parent Course relations
  const episodes = await prisma.episode.findMany({
    include: { course: true },
    orderBy: [{ courseId: 'asc' }, { order: 'asc' }]
  });

  // 2. Fetch ALL Courses to populate relational selection list
  const courses = await prisma.course.findMany({
    orderBy: { title: 'asc' }
  });

  // 3. SERVER ACTION: Atomic creation of new episode with relational linking
  async function handleCreateEpisode(fd: FormData) {
    "use server";
    await requireStaff('content');
    const title = fd.get('title') as string;
    const courseId = fd.get('courseId') as string;
    const videoUrl = fd.get('videoUrl') as string;
    const thumbnailUrl = fd.get('thumbnailUrl') as string;
    const orderStr = fd.get('order') as string;
    const description = fd.get('description') as string;
    const contentType = normalizeEpisodeContentType(fd.get('contentType') as string);
    const rawAccessLevel = (fd.get('accessLevel') as string | null)?.trim();

    if (!title || !courseId) return;

    let accessLevel = rawAccessLevel && rawAccessLevel !== 'INHERIT'
      ? normalizeAccessLevel(rawAccessLevel)
      : '';
    if (!accessLevel) {
      const parentCourse = await prisma.course.findUnique({
        where: { id: courseId },
        select: { accessLevel: true },
      });
      accessLevel = normalizeAccessLevel(parentCourse?.accessLevel);
    }

    await prisma.episode.create({
      data: {
        title,
        courseId,
        videoUrl: videoUrl || "https://digitalsanskrit.b-cdn.net/Videos/Raghuveera_Gadyam_Chanting/01_Balakanda.mp4",
        thumbnailUrl: thumbnailUrl || null,
        contentType,
        accessLevel,
        order: Number(orderStr) || 1,
        description: description || ''
      }
    });

    revalidatePath(`/watch/${courseId}`);
    revalidatePath(`/admin/courses/${courseId}`);
    revalidatePath('/admin/episodes');
  }

  // 4. SERVER ACTION: Atomic deletion logic
  async function handleDeleteEpisode(fd: FormData) {
    "use server";
    await requireStaff('content');
    const id = fd.get('id') as string;
    if (id) {
      await prisma.progress.deleteMany({ where: { episodeId: id } });
      await prisma.videoMarker.deleteMany({ where: { episodeId: id } });
      await prisma.episode.delete({ where: { id } });
      revalidatePath('/admin/episodes');
    }
  }

  return (
    <div style={{ fontFamily: 'system-ui, sans-serif' }}>
      <div style={{ marginBottom: '30px' }}>
         <h1 style={{ fontSize: '2.2rem', fontWeight: 900, color: '#fff' }}><EmojiIcon char="🎬" /> Episodes & Video Stream Asset Management</h1>
         <p style={{ color: '#888', marginTop: '5px' }}>Manage discrete curriculum assets, upload streams, and establish parent-child relationship binds.</p>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 400px', gap: '30px' }}>
         
         {/* MAIN EPISODES LISTINGS */}
         <div style={{ background: 'var(--card-bg)', padding: '30px', borderRadius: '16px', border: '1px solid rgba(255,255,255,0.05)' }}>
            <h3 style={{ marginBottom: '20px', fontWeight: 800 }}><EmojiIcon char="📂" /> Active Learning Catalog ({episodes.length})</h3>
            
            <div style={{ display: 'flex', flexDirection: 'column', gap: '15px' }}>
               {episodes.map(ep => (
                  <div key={ep.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '15px', padding: '20px', background: 'rgba(255,255,255,0.02)', borderRadius: '12px', border: '1px solid rgba(255,255,255,0.05)' }}>
                     <div style={{ minWidth: 0, flex: '1 1 260px' }}>
                        <div style={{ fontSize: '1.1rem', fontWeight: 'bold', color: '#fff' }}>{ep.title}</div>
                        <div style={{ fontSize: '0.8rem', marginTop: '5px', display: 'flex', flexWrap: 'wrap', gap: '6px 15px', color: '#aaa' }}>
                           <span><EmojiIcon char="📚" /> Parent Course: <strong style={{ color: 'var(--primary)' }}>{ep.course.title}</strong></span>
                           <span><EmojiIcon char="🎬" /> Type: <strong style={{ color: '#fff' }}>{ep.contentType || ep.course.contentType || 'VIDEO'}</strong></span>
                           <span><EmojiIcon char="🔢" /> Position Order: <strong style={{ color: '#fff' }}>{ep.order}</strong></span>
                        </div>
                        <div style={{ fontSize: '0.7rem', fontFamily: 'monospace', color: '#555', marginTop: '5px', wordBreak: 'break-all' }}>
                           Stream: {ep.videoUrl}
                        </div>
                     </div>
                     
                     <div style={{ display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap' }}>
                        <Link href={`/admin/episodes/${ep.id}`} style={{ background: 'rgba(70,211,105,0.1)', color: '#46d369', border: '1px solid rgba(70,211,105,0.3)', padding: '8px 12px', borderRadius: '6px', fontSize: '0.8rem', fontWeight: 'bold', cursor: 'pointer', textDecoration: 'none' }}>
                           <EmojiIcon char="✎" /> Edit
                        </Link>
                        <ConfirmDeleteForm
                           action={handleDeleteEpisode}
                           title="Delete Episode"
                           message={`Are you sure you want to permanently delete "${ep.title}"?`}
                           confirmLabel="Delete"
                        >
                           <input type="hidden" name="id" value={ep.id} />
                           <button type="submit" style={{ background: 'rgba(255,0,0,0.1)', color: 'red', border: '1px solid rgba(255,0,0,0.2)', padding: '8px 12px', borderRadius: '6px', fontSize: '0.8rem', fontWeight: 'bold', cursor: 'pointer' }}>
                              <EmojiIcon char="🗑" /> Delete
                           </button>
                        </ConfirmDeleteForm>
                     </div>
                  </div>
               ))}
               {episodes.length === 0 && (
                  <div style={{ padding: '50px', textAlign: 'center', color: '#555' }}>
                     No child episodes provisioned yet. Deploy one using console on right.
                  </div>
               )}
            </div>
         </div>

         {/* CREATION CONSOLE WITH EXPLICIT DROP DOWN SELECT */}
         <div>
            <div style={{ background: '#111', padding: '30px', borderRadius: '16px', border: '1px solid rgba(242,100,34,0.2)', position: 'sticky', top: '20px' }}>
               <h3 style={{ marginBottom: '20px', display: 'flex', alignItems: 'center', gap: '10px', fontSize: '1.2rem', color: 'var(--primary)' }}>
                  <EmojiIcon char="✨" /> Provision Episode / Lesson
               </h3>
               
               <form action={handleCreateEpisode} style={{ display: 'flex', flexDirection: 'column', gap: '15px' }}>
                  
                  {/* RECURSIVE RELATIONAL SELECT DROPDOWN (Ultimate Request Solved) */}
                  <div>
                     <label style={{ display: 'block', color: '#aaa', fontSize: '0.75rem', fontWeight: 'bold', marginBottom: '6px', textTransform: 'uppercase' }}><EmojiIcon char="🔗" /> Select Parent Course</label>
                     <select name="courseId" required style={{ width: '100%', background: '#000', border: '1px solid #333', color: '#fff', padding: '12px', borderRadius: '6px', outline: 'none', fontWeight: 'bold' }}>
                        <option value="">-- Select Target Parent Course --</option>
                        {courses.map(c => (
                           <option key={c.id} value={c.id}>{c.title} ({c.accessLevel})</option>
                        ))}
                     </select>
                  </div>

                  <div>
                     <label style={{ display: 'block', color: '#aaa', fontSize: '0.75rem', fontWeight: 'bold', marginBottom: '6px', textTransform: 'uppercase' }}>Episode Title</label>
                     <input type="text" name="title" required placeholder="e.g. Lesson 01: Introduction to Sanskrit Grammar" style={{ width: '100%', background: '#000', border: '1px solid #333', color: '#fff', padding: '12px', borderRadius: '6px', outline: 'none' }} />
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                     <div>
                        <label style={{ display: 'block', color: '#aaa', fontSize: '0.75rem', fontWeight: 'bold', marginBottom: '6px', textTransform: 'uppercase' }}>Position Order</label>
                        <input type="number" name="order" defaultValue={episodes.length + 1} required style={{ width: '100%', background: '#000', border: '1px solid #333', color: '#fff', padding: '12px', borderRadius: '6px', outline: 'none' }} />
                     </div>
                     <div>
                        <label style={{ display: 'block', color: '#aaa', fontSize: '0.75rem', fontWeight: 'bold', marginBottom: '6px', textTransform: 'uppercase' }}>Module Type / Category</label>
                        <select name="contentType" defaultValue="" style={{ width: '100%', background: '#000', border: '1px solid #333', color: '#fff', padding: '12px', borderRadius: '6px', outline: 'none' }}>
                           <option value="">Inherit from Course</option>
                           {MODULE_CONTENT_TYPE_OPTIONS.map((opt) => (
                             <option key={opt.value} value={opt.value}>{opt.label}</option>
                           ))}
                        </select>
                     </div>
                  </div>

                  <div>
                     <label style={{ display: 'block', color: '#aaa', fontSize: '0.75rem', fontWeight: 'bold', marginBottom: '6px', textTransform: 'uppercase' }}>Access Restriction Level</label>
                     <select name="accessLevel" defaultValue="INHERIT" style={{ width: '100%', background: '#000', border: '1px solid #333', color: '#fff', padding: '12px', borderRadius: '6px', outline: 'none' }}>
                        <option value="INHERIT">Inherit from Parent Course (Recommended)</option>
                        <option value="FREE">FREE ACCESS</option>
                        <option value="GOLD_MONTHLY">GOLD (MONTHLY)</option>
                        <option value="GOLD_YEARLY">GOLD (YEARLY)</option>
                        <option value="PLATINUM_MONTHLY">PLATINUM (MONTHLY)</option>
                        <option value="PLATINUM_YEARLY">PLATINUM (YEARLY)</option>
                        <option value="PAID">INDIVIDUAL PAID PURCHASE</option>
                     </select>
                  </div>

                  <div>
                     <label style={{ display: 'block', color: '#aaa', fontSize: '0.75rem', fontWeight: 'bold', marginBottom: '6px', textTransform: 'uppercase' }}>Video Stream URL (HLS / MP4)</label>
                     <input type="url" name="videoUrl" placeholder="https://cdn.example.com/stream.m3u8" style={{ width: '100%', background: '#000', border: '1px solid #333', color: '#fff', padding: '12px', borderRadius: '6px', outline: 'none' }} />
                  </div>

                  <div>
                     <label style={{ display: 'block', color: '#aaa', fontSize: '0.75rem', fontWeight: 'bold', marginBottom: '6px', textTransform: 'uppercase' }}>Episode Thumbnail URL (Separate Image)</label>
                     <input type="text" name="thumbnailUrl" placeholder="e.g. /uploads/custom-episode.jpg" style={{ width: '100%', background: '#000', border: '1px solid #333', color: '#fff', padding: '12px', borderRadius: '6px', outline: 'none' }} />
                  </div>

                  <div>
                     <label style={{ display: 'block', color: '#aaa', fontSize: '0.75rem', fontWeight: 'bold', marginBottom: '6px', textTransform: 'uppercase' }}>Short Summary / Description</label>
                     <textarea name="description" placeholder="Optional short descriptive synopsis..." style={{ width: '100%', minHeight: '80px', background: '#000', border: '1px solid #333', color: '#fff', padding: '12px', borderRadius: '6px', outline: 'none', resize: 'none', fontFamily: 'inherit' }}></textarea>
                  </div>

                  <button type="submit" style={{ marginTop: '10px', width: '100%', background: 'linear-gradient(135deg, var(--primary) 0%, #ff8c53 100%)', color: '#fff', border: 'none', padding: '15px', borderRadius: '8px', fontWeight: 900, cursor: 'pointer', fontSize: '1rem', boxShadow: '0 10px 25px rgba(242,100,34,0.15)' }}>
                     <EmojiIcon char="➕" /> PROVISION VIDEO EPISODE
                  </button>

               </form>
            </div>
         </div>

      </div>
    </div>
  );
}
