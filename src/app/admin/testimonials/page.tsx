import prisma from '@/lib/prisma';
import { serializeAdminTestimonial, type AdminTestimonialDTO } from '@/lib/testimonials';
import TestimonialsClient from './TestimonialsClient';
import EmojiIcon from '@/app/components/EmojiIcon';

export const dynamic = 'force-dynamic';

export default async function AdminTestimonialsPage() {
  let testimonials: AdminTestimonialDTO[] = [];
  let loadError: string | null = null;

  try {
    const rows = await prisma.testimonial.findMany({
      select: {
        id: true,
        userId: true,
        name: true,
        role: true,
        content: true,
        rating: true,
        status: true,
        createdAt: true,
      },
      orderBy: { createdAt: 'desc' },
    });
    testimonials = rows.map(serializeAdminTestimonial);
  } catch (err: any) {
    console.error('Error loading admin testimonials:', err);
    loadError = err?.message || 'Unable to load testimonials from the database right now.';
  }

  return (
    <div>
      <div className="admin-header" style={{ marginBottom: '20px' }}>
        <h1 style={{ fontSize: '2rem', fontWeight: 'bold' }}><EmojiIcon char="🌟" /> Testimonial Approvals</h1>
        <p style={{ color: '#aaa', marginTop: '5px' }}>
          Review user submissions, approve them for the frontend, or add custom testimonials.
        </p>
      </div>

      <TestimonialsClient testimonials={testimonials} initialError={loadError} />
    </div>
  );
}
