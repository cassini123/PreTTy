import { useEditorStore } from '../store';

export function DesignKitPanel() {
  const kit = useEditorStore((s) => s.deck.designKit);
  const applyDesignKit = useEditorStore((s) => s.applyDesignKit);
  const selectedElementId = useEditorStore((s) => s.selectedElementId);
  const deck = useEditorStore((s) => s.deck);
  const updateElementStyle = useEditorStore((s) => s.updateElementStyle);

  const selected = deck.slides
    .flatMap((s) => s.elements)
    .find((e) => e.id === selectedElementId);

  return (
    <section className="design-kit">
      <div className="panel-head">
        <h2>Design kit</h2>
        <button type="button" className="ghost-btn" onClick={() => applyDesignKit(kit)}>
          Apply kit
        </button>
      </div>

      <div className="kit-block">
        <h3>Font pair</h3>
        <p className="kit-name">{kit.fonts.kitName}</p>
        <div className="font-rows">
          <div>
            <span className="muted">Display</span>
            <strong style={{ fontFamily: `"${kit.fonts.display}", Georgia, serif` }}>
              {kit.fonts.display}
            </strong>
          </div>
          <div>
            <span className="muted">Body</span>
            <strong style={{ fontFamily: `"${kit.fonts.body}", system-ui, sans-serif` }}>
              {kit.fonts.body}
            </strong>
          </div>
        </div>
        {kit.fonts.all.length > 2 && (
          <ul className="font-all">
            {kit.fonts.all.map((f) => (
              <li key={f}>{f}</li>
            ))}
          </ul>
        )}
      </div>

      <div className="kit-block">
        <h3>Color palette</h3>
        <div className="swatches">
          {kit.palette.map((c) => (
            <button
              key={c.hex}
              type="button"
              className="swatch"
              title={`${c.hex} · ${c.role}`}
              style={{ background: c.hex }}
              onClick={() => {
                if (selected && selected.type === 'text') {
                  updateElementStyle(selected.id, { color: c.hex });
                }
              }}
            >
              <span>{c.role}</span>
              <code>{c.hex}</code>
            </button>
          ))}
        </div>
        <p className="muted tiny">Select a text block, then click a swatch to recolor.</p>
      </div>
    </section>
  );
}
