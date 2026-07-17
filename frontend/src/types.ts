export type SlideElement =
  | {
      id: string;
      type: 'text';
      x: number;
      y: number;
      w: number;
      h: number;
      text: string;
      fontFamily: string;
      fontSize: number;
      bold?: boolean;
      color: string;
      align?: 'left' | 'center' | 'right';
      syncedKey?: string;
    }
  | {
      id: string;
      type: 'rect';
      x: number;
      y: number;
      w: number;
      h: number;
      fill: string;
    }
  | {
      id: string;
      type: 'image';
      x: number;
      y: number;
      w: number;
      h: number;
      label?: string;
      src?: string;
    };

export interface Slide {
  id: string;
  title: string;
  background: string;
  elements: SlideElement[];
  outline?: string;
}

export interface DesignKit {
  fonts: {
    display: string;
    body: string;
    all: string[];
    kitName: string;
  };
  palette: Array<{ hex: string; role: string; share: number }>;
}

export interface Deck {
  id: string;
  name: string;
  width: number;
  height: number;
  slides: Slide[];
  designKit: DesignKit;
  sourceType?: 'pitch' | 'pptx' | 'pdf';
  fileName?: string;
  editable: boolean;
}

export interface ParseResponse {
  sourceType: 'pptx' | 'pdf';
  width: number;
  height: number;
  slides: Slide[];
  designKit: DesignKit;
  fileName?: string;
  editable: boolean;
}
