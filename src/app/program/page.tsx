import GenreShowcase from '../components/GenreShowcase';

export const dynamic = 'force-dynamic';

export default function ProgramGenrePage() {
  return (
    <GenreShowcase 
      contentType="PROGRAM" 
      title="Programmes" 
      description="Longer guided programmes that take you step by step, with a certificate when you finish."
    />
  );
}
