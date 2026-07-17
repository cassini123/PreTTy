import { useEffect, useRef, useState } from 'react';
import { useEditorStore } from '../store';
import type { SlideElement } from '../types';

function ElementView({
  el,
  selected,
  scale,
  editable,
  onSelect,
  onChangeText,
}: {
  el: SlideElement;
  selected: boolean;
  scale: number;
  editable: boolean;
  onSelect: () => void;
  onChangeText: (t: string) => void;
}) {
  const style: React.CSSProperties = {
    left: el.x * scale,
    top: el.y * scale,
    width: el.w * scale,
    height: el.h * scale,
  };

  if (el.type === 'rect') {
    return (
      <div
        className={`el el-rect ${selected ? 'is-selected' : ''}`}
        style={{ ...style, background: el.fill }}
        onClick={(e) => {
          e.stopPropagation();
          onSelect();
        }}
      />
    );
  }

  if (el.type === 'image') {
    return (
      <div
        className={`el el-image ${selected ? 'is-selected' : ''}`}
        style={style}
        onClick={(e) => {
          e.stopPropagation();
          onSelect();
        }}
      >
        {el.src ? <img src={el.src} alt="" /> : <span>{el.label || 'Image'}</span>}
      </div>
    );
  }

  return (
    <div
      className={`el el-text ${selected ? 'is-selected' : ''}`}
      style={{
        ...style,
        color: el.color,
        fontFamily: `"${el.fontFamily}", Georgia, serif`,
        fontSize: Math.max(el.fontSize * scale, 8),
        fontWeight: el.bold ? 700 : 400,
        textAlign: el.align || 'left',
      }}
      onClick={(e) => {
        e.stopPropagation();
        onSelect();
      }}
    >
      {editable ? (
        <textarea
          value={el.text}
          onChange={(e) => onChangeText(e.target.value)}
          spellCheck={false}
          aria-label="Editable text"
        />
      ) : (
        <pre>{el.text}</pre>
      )}
    </div>
  );
}

export function Canvas() {
  const deck = useEditorStore((s) => s.deck);
  const activeSlideId = useEditorStore((s) => s.activeSlideId);
  const selectedElementId = useEditorStore((s) => s.selectedElementId);
  const selectElement = useEditorStore((s) => s.selectElement);
  const updateElementText = useEditorStore((s) => s.updateElementText);
  const wrapRef = useRef<HTMLDivElement>(null);
  const [wrapW, setWrapW] = useState(960);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const update = () => setWrapW(el.clientWidth);
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const slide = deck.slides.find((s) => s.id === activeSlideId) ?? deck.slides[0];
  const scale = wrapW / deck.width;

  if (!slide) return null;

  return (
    <div className="canvas-wrap" ref={wrapRef}>
      <div
        className="canvas"
        style={{
          width: deck.width * scale,
          height: deck.height * scale,
          background: slide.background,
        }}
        onClick={() => selectElement(null)}
      >
        {slide.elements.map((el) => (
          <ElementView
            key={el.id}
            el={el}
            selected={selectedElementId === el.id}
            scale={scale}
            editable={deck.editable}
            onSelect={() => selectElement(el.id)}
            onChangeText={(t) => updateElementText(el.id, t)}
          />
        ))}
      </div>
      <div className="canvas-meta">
        <span>{slide.title}</span>
        <span>
          {deck.sourceType || 'deck'} · {deck.editable ? 'editable' : 'locked'}
        </span>
      </div>
    </div>
  );
}
