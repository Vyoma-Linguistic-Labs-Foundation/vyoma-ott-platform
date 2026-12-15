import { listMicroClips, type MicroClipRow } from '../../shorts/actions';
import MicroLearningAdmin from './MicroLearningAdmin';

export const dynamic = 'force-dynamic';

export default async function AdminShortsPage() {
  let clips: MicroClipRow[] = [];
  let loadError: string | null = null;
  try {
    clips = await listMicroClips();
  } catch (e) {
    console.error('Admin Micro Learning: could not load clips', e);
    loadError = 'Could not load Micro Learning clips right now.';
  }
  return <MicroLearningAdmin initialClips={clips} loadError={loadError} />;
}
