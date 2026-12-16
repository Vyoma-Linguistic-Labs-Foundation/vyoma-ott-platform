"use client";
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { bulkCreateCourses } from '../courses/actions';
import EmojiIcon from '@/app/components/EmojiIcon';

function parseCsvLine(line: string): string[] {
  const cells: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      cells.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  cells.push(current.trim());
  return cells;
}

export default function BulkUploader() {
  const router = useRouter();
  const [uploading, setUploading] = useState(false);
  const [status, setStatus] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const input = e.target;
    const file = input.files?.[0];
    if (!file) return;
    setUploading(true);
    setStatus(null);

    const reader = new FileReader();
    reader.onload = async (event) => {
      try {
        const text = event.target?.result as string;
        if (!text || !text.trim()) {
          setStatus({ type: 'error', text: 'The selected CSV file is empty.' });
          return;
        }

        const rows = text.split(/\r?\n/).filter((line) => line.trim().length > 0);
        if (rows.length <= 1) {
          setStatus({ type: 'error', text: 'CSV must contain a header row and at least one course row.' });
          return;
        }

        const header = parseCsvLine(rows[0]).map((h) => h.replace(/^["']|["']$/g, '').trim());
        const data = rows.slice(1).map((row) => {
          const cols = parseCsvLine(row);
          const obj: Record<string, string> = {};
          header.forEach((key, i) => {
            obj[key] = cols[i] ?? '';
          });
          return obj;
        });

        const res = await bulkCreateCourses(data);
        if (res.success) {
          setStatus({ type: 'success', text: `Successfully imported ${res.count} course(s)!` });
          router.refresh();
        } else {
          setStatus({ type: 'error', text: res.error || 'Failed to import courses.' });
        }
      } catch (err: any) {
        setStatus({ type: 'error', text: err?.message || 'Failed to parse or upload CSV.' });
      } finally {
        setUploading(false);
        input.value = '';
      }
    };
    reader.onerror = () => {
      setStatus({ type: 'error', text: 'Could not read the selected CSV file.' });
      setUploading(false);
      input.value = '';
    };
    reader.readAsText(file);
  };

  return (
    <div style={{ background: 'rgba(255,255,255,0.03)', border: '1px dashed #444', padding: '25px', borderRadius: '10px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '15px' }}>
        <div>
          <h3 style={{ fontWeight: 700, fontSize: '1.1rem', marginBottom: '5px' }}><EmojiIcon char="📊" /> Bulk Sheet Ingest</h3>
          <p style={{ fontSize: '0.85rem', color: '#888' }}>Requires valid Title &amp; Description per row (blank or placeholder rows are rejected).</p>
        </div>
        <div style={{ fontSize: '0.75rem', background: '#111', border: '1px solid #222', padding: '8px', borderRadius: '4px' }}>
          <strong>Required + Optional CSV Headers:</strong><br/>
          <code>title,description,category,contentType,accessLevel,price,thumbnailUrl,videoUrl</code>
        </div>
      </div>

      <input 
        type="file" 
        accept=".csv" 
        onChange={handleFileUpload} 
        disabled={uploading}
        style={{ width: '100%', padding: '20px', border: '2px dashed var(--primary)', textAlign: 'center', background: 'rgba(242,100,34,0.05)', borderRadius: '6px', cursor: uploading ? 'wait' : 'pointer', color: '#f26422', fontWeight: 700 }}
      />
      {uploading && <div style={{ marginTop: '10px', color: 'var(--primary)', fontWeight: 'bold' }}><EmojiIcon char="⏱" /> Parsing & Synchronizing DB...</div>}
      {status && (
        <div style={{
          marginTop: '12px',
          padding: '10px 14px',
          borderRadius: '8px',
          background: status.type === 'success' ? 'rgba(70, 211, 105, 0.12)' : 'rgba(255, 77, 79, 0.12)',
          border: `1px solid ${status.type === 'success' ? 'rgba(70, 211, 105, 0.4)' : 'rgba(255, 77, 79, 0.4)'}`,
          color: status.type === 'success' ? '#46d369' : '#ff4d4f',
          fontSize: '0.85rem',
          fontWeight: 700,
        }}>
          {status.text}
        </div>
      )}
    </div>
  );
}
