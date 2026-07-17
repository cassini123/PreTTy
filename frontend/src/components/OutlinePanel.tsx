import { useEditorStore } from '../store';

export function OutlinePanel() {
  const deck = useEditorStore((s) => s.deck);
  const activeSlideId = useEditorStore((s) => s.activeSlideId);
  const syncStatus = useEditorStore((s) => s.syncStatus);
  const updateOutline = useEditorStore((s) => s.updateOutline);
  const setActiveSlide = useEditorStore((s) => s.setActiveSlide);

  const slide = deck.slides.find((s) => s.id === activeSlideId);

  return (
    <section className="outline">
      <div className="panel-head">
        <h2>Outline</h2>
        <span className={`sync-pill sync-${syncStatus}`}>
          {syncStatus === 'synced' && 'Synced'}
          {syncStatus === 'imported' && 'Imported · editable'}
          {syncStatus === 'editing' && 'Editing…'}
        </span>
      </div>
      <p className="panel-note">
        Edit outline text to push into the slide headline. Canvas edits sync back here.
      </p>
      <ul className="outline-list">
        {deck.slides.map((s, i) => (
          <li key={s.id} className={s.id === activeSlideId ? 'is-active' : ''}>
            <button type="button" className="outline-jump" onClick={() => setActiveSlide(s.id)}>
              {String(i + 1).padStart(2, '0')} · {s.title}
            </button>
            {s.id === activeSlideId && (
              <textarea
                className="outline-editor"
                value={s.outline ?? s.title}
                onChange={(e) => updateOutline(s.id, e.target.value)}
                rows={4}
              />
            )}
          </li>
        ))}
      </ul>
      {slide && (
        <div className="sync-check">
          <strong>Sync check</strong>
          <span>
            {slide.elements.filter((e) => e.type === 'text').length} text blocks · outline ↔ canvas
            linked
          </span>
        </div>
      )}
    </section>
  );
}
