export const TESTIMONIAL_STATUSES = ['PENDING', 'APPROVED', 'REJECTED'] as const;

export type TestimonialStatus = (typeof TESTIMONIAL_STATUSES)[number];

export interface AdminTestimonialDTO {
  id: string;
  userId: string | null;
  name: string;
  role: string | null;
  content: string;
  rating: number;
  status: TestimonialStatus;
  createdAt: string;
}

export function normalizeTestimonialStatus(raw: unknown): TestimonialStatus | null {
  if (typeof raw !== 'string') return null;
  const upper = raw.trim().toUpperCase();
  return (TESTIMONIAL_STATUSES as readonly string[]).includes(upper)
    ? (upper as TestimonialStatus)
    : null;
}

export function clampTestimonialRating(raw: unknown): number {
  const num = typeof raw === 'number' ? raw : parseInt(String(raw ?? '5'), 10);
  if (!Number.isFinite(num)) return 5;
  return Math.max(1, Math.min(5, Math.round(num)));
}

export function serializeAdminTestimonial(row: {
  id: string;
  userId: string | null;
  name: string;
  role: string | null;
  content: string;
  rating: number;
  status: string;
  createdAt: Date | string;
}): AdminTestimonialDTO {
  const createdIso =
    row.createdAt instanceof Date
      ? row.createdAt.toISOString()
      : new Date(row.createdAt).toISOString();
  return {
    id: row.id,
    userId: row.userId ?? null,
    name: row.name,
    role: row.role ?? null,
    content: row.content,
    rating: clampTestimonialRating(row.rating),
    status: normalizeTestimonialStatus(row.status) ?? 'PENDING',
    createdAt: createdIso,
  };
}

export function validateAdminTestimonialInput(input: {
  name: unknown;
  role?: unknown;
  content: unknown;
  rating?: unknown;
  status?: unknown;
}):
  | {
      ok: true;
      data: {
        name: string;
        role: string | null;
        content: string;
        rating: number;
        status: TestimonialStatus;
      };
    }
  | { ok: false; error: string } {
  const name = typeof input.name === 'string' ? input.name.trim() : '';
  const roleRaw = typeof input.role === 'string' ? input.role.trim() : '';
  const content = typeof input.content === 'string' ? input.content.trim() : '';

  if (!name || !content) {
    return { ok: false, error: 'Author name and testimonial content are required.' };
  }

  const status = normalizeTestimonialStatus(input.status ?? 'APPROVED') ?? 'APPROVED';
  const rating = clampTestimonialRating(input.rating);

  return {
    ok: true,
    data: {
      name,
      role: roleRaw || null,
      content,
      rating,
      status,
    },
  };
}
