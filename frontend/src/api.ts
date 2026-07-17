const API_BASE = import.meta.env.VITE_API_BASE || '';

export async function parseDocument(file: File) {
  const form = new FormData();
  form.append('file', file);
  const res = await fetch(`${API_BASE}/api/parse`, {
    method: 'POST',
    body: form,
  });
  if (!res.ok) {
    const text = await res.text();
    let detail = text;
    try {
      detail = JSON.parse(text).detail || text;
    } catch {
      /* ignore */
    }
    throw new Error(detail || `Parse failed (${res.status})`);
  }
  return res.json();
}

export async function exportPptx(deck: { slides: unknown[] }) {
  const res = await fetch(`${API_BASE}/api/export/pptx`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ slides: deck.slides }),
  });
  if (!res.ok) throw new Error('Export failed');
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'pretty-export.pptx';
  a.click();
  URL.revokeObjectURL(url);
}

export { API_BASE };
