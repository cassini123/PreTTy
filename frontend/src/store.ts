import { create } from 'zustand';
import { pitchDeck } from './data/pitchDeck';
import type { Deck, DesignKit, Slide, SlideElement } from './types';

interface EditorState {
  deck: Deck;
  activeSlideId: string;
  selectedElementId: string | null;
  syncStatus: 'synced' | 'editing' | 'imported';
  isParsing: boolean;
  parseError: string | null;
  setActiveSlide: (id: string) => void;
  selectElement: (id: string | null) => void;
  updateElementText: (elementId: string, text: string) => void;
  updateOutline: (slideId: string, outline: string) => void;
  updateElementStyle: (
    elementId: string,
    patch: Partial<Extract<SlideElement, { type: 'text' }>>,
  ) => void;
  applyDesignKit: (kit: DesignKit) => void;
  loadParsedDeck: (deck: Deck) => void;
  resetToPitch: () => void;
  setParsing: (v: boolean) => void;
  setParseError: (msg: string | null) => void;
}

function mapSlides(
  slides: Slide[],
  mapEl: (el: SlideElement, slide: Slide) => SlideElement,
): Slide[] {
  return slides.map((slide) => ({
    ...slide,
    elements: slide.elements.map((el) => mapEl(el, slide)),
  }));
}

export const useEditorStore = create<EditorState>((set, get) => ({
  deck: pitchDeck,
  activeSlideId: pitchDeck.slides[0].id,
  selectedElementId: null,
  syncStatus: 'synced',
  isParsing: false,
  parseError: null,

  setActiveSlide: (id) => set({ activeSlideId: id, selectedElementId: null }),

  selectElement: (id) => set({ selectedElementId: id }),

  updateElementText: (elementId, text) => {
    const { deck } = get();
    const slides = mapSlides(deck.slides, (el, slide) => {
      if (el.id !== elementId || el.type !== 'text') return el;
      const next = { ...el, text };
      // Keep outline in sync when editing the primary headline-ish block
      if (el.syncedKey && (el.syncedKey.includes('Headline') || el.syncedKey === 'tagline' || el.syncedKey === 'brand')) {
        slide.outline = text.split('\n')[0];
      }
      return next;
    }).map((slide) => {
      const el = slide.elements.find((e) => e.id === elementId);
      if (el && el.type === 'text' && el.syncedKey && (el.syncedKey.includes('Headline') || el.syncedKey === 'tagline' || el.syncedKey === 'brand')) {
        return { ...slide, outline: text.split('\n')[0], title: text.split('\n')[0].slice(0, 48) || slide.title };
      }
      return slide;
    });
    set({ deck: { ...deck, slides }, syncStatus: 'synced' });
  },

  updateOutline: (slideId, outline) => {
    const { deck } = get();
    const slides = deck.slides.map((slide) => {
      if (slide.id !== slideId) return slide;
      // Push outline into the first synced headline / first text block
      let applied = false;
      const elements = slide.elements.map((el) => {
        if (applied || el.type !== 'text') return el;
        const isTarget =
          (el.syncedKey && (el.syncedKey.includes('Headline') || el.syncedKey === 'brand' || el.syncedKey === 'tagline')) ||
          (!applied && el.type === 'text');
        if (!isTarget) return el;
        // Prefer headline keys
        return el;
      });

      const headline = elements.find(
        (el) => el.type === 'text' && el.syncedKey && (el.syncedKey.includes('Headline') || el.syncedKey === 'brand'),
      );
      const targetId = headline?.id ?? elements.find((el) => el.type === 'text')?.id;

      const nextElements = slide.elements.map((el) => {
        if (el.id === targetId && el.type === 'text') {
          applied = true;
          return { ...el, text: outline };
        }
        return el;
      });

      return {
        ...slide,
        outline,
        title: outline.split('\n')[0].slice(0, 48) || slide.title,
        elements: nextElements,
      };
    });
    set({ deck: { ...deck, slides }, syncStatus: 'synced' });
  },

  updateElementStyle: (elementId, patch) => {
    const { deck } = get();
    const slides = mapSlides(deck.slides, (el) => {
      if (el.id !== elementId || el.type !== 'text') return el;
      return { ...el, ...patch, type: 'text' };
    });
    set({ deck: { ...deck, slides }, syncStatus: 'synced' });
  },

  applyDesignKit: (kit) => {
    const { deck } = get();
    const display = kit.fonts.display;
    const body = kit.fonts.body;
    const ink = kit.palette.find((p) => p.role === 'ink')?.hex;
    const warm = kit.palette.find((p) => p.role === 'warm')?.hex;
    const slides = mapSlides(deck.slides, (el) => {
      if (el.type !== 'text') return el;
      const isDisplay = (el.fontSize || 0) >= 40 || !!el.bold;
      return {
        ...el,
        fontFamily: isDisplay ? display : body,
        color: el.color,
        ...(ink && el.syncedKey?.includes('Headline') ? { color: ink } : {}),
        ...(warm && el.syncedKey?.toLowerCase().includes('label') ? { color: warm } : {}),
      };
    });
    set({ deck: { ...deck, slides, designKit: kit }, syncStatus: 'synced' });
  },

  loadParsedDeck: (deck) =>
    set({
      deck: { ...deck, editable: true },
      activeSlideId: deck.slides[0]?.id ?? '',
      selectedElementId: null,
      syncStatus: 'imported',
      parseError: null,
    }),

  resetToPitch: () =>
    set({
      deck: pitchDeck,
      activeSlideId: pitchDeck.slides[0].id,
      selectedElementId: null,
      syncStatus: 'synced',
      parseError: null,
    }),

  setParsing: (v) => set({ isParsing: v }),
  setParseError: (msg) => set({ parseError: msg }),
}));
