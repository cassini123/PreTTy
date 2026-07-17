import { useEditorStore } from '../store';

export function SlideRail() {
  const deck = useEditorStore((s) => s.deck);
  const activeSlideId = useEditorStore((s) => s.activeSlideId);
  const setActiveSlide = useEditorStore((s) => s.setActiveSlide);

  return (
    <aside className="rail">
      <div className="rail-head">Slides</div>
      <ul className="rail-list">
        {deck.slides.map((slide, i) => (
          <li key={slide.id}>
            <button
              type="button"
              className={`rail-item ${slide.id === activeSlideId ? 'is-active' : ''}`}
              onClick={() => setActiveSlide(slide.id)}
            >
              <span className="rail-num">{String(i + 1).padStart(2, '0')}</span>
              <span className="rail-thumb" style={{ background: slide.background }}>
                <span className="rail-thumb-title">{slide.title}</span>
              </span>
            </button>
          </li>
        ))}
      </ul>
    </aside>
  );
}
