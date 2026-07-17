import { useRef } from 'react';
import { exportPptx, parseDocument } from '../api';
import { useEditorStore } from '../store';
import type { Deck } from '../types';

export function TopBar() {
  const inputRef = useRef<HTMLInputElement>(null);
  const deck = useEditorStore((s) => s.deck);
  const isParsing = useEditorStore((s) => s.isParsing);
  const parseError = useEditorStore((s) => s.parseError);
  const loadParsedDeck = useEditorStore((s) => s.loadParsedDeck);
  const resetToPitch = useEditorStore((s) => s.resetToPitch);
  const setParsing = useEditorStore((s) => s.setParsing);
  const setParseError = useEditorStore((s) => s.setParseError);

  async function onFile(file: File | undefined) {
    if (!file) return;
    setParsing(true);
    setParseError(null);
    try {
      const data = await parseDocument(file);
      const next: Deck = {
        id: `import-${Date.now()}`,
        name: data.fileName || file.name,
        width: data.width,
        height: data.height,
        slides: (data.slides || []).map((s: Deck['slides'][number]) => ({
          ...s,
          outline: s.title,
        })),
        designKit: data.designKit,
        sourceType: data.sourceType,
        fileName: data.fileName || file.name,
        editable: true,
      };
      loadParsedDeck(next);
    } catch (e) {
      setParseError(e instanceof Error ? e.message : 'Parse failed');
    } finally {
      setParsing(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  }

  return (
    <header className="topbar">
      <div className="brand-lockup">
        <span className="brand">PreTTy</span>
        <span className="deck-name">{deck.name}</span>
      </div>
      <div className="top-actions">
        <button type="button" className="ghost-btn" onClick={resetToPitch}>
          Pitch deck
        </button>
        <button
          type="button"
          className="ghost-btn"
          onClick={() => exportPptx(deck).catch((e) => setParseError(String(e)))}
        >
          Export PPTX
        </button>
        <button
          type="button"
          className="primary-btn"
          disabled={isParsing}
          onClick={() => inputRef.current?.click()}
        >
          {isParsing ? 'Parsing…' : 'Upload PPT / PDF'}
        </button>
        <input
          ref={inputRef}
          type="file"
          accept=".pptx,.pdf,application/pdf,application/vnd.openxmlformats-officedocument.presentationml.presentation"
          hidden
          onChange={(e) => onFile(e.target.files?.[0])}
        />
      </div>
      {parseError && <div className="parse-error">{parseError}</div>}
    </header>
  );
}
