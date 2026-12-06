import type { Color } from './types';

export const COLORS: Record<Color, { hex: string; soft: string; text: string; name: string }> = {
  R: { hex: '#F04452', soft: '#FFEEEE', text: '#FFFFFF', name: '빨강' },
  G: { hex: '#03B26C', soft: '#E5F8EF', text: '#FFFFFF', name: '초록' },
  B: { hex: '#3182F6', soft: '#E8F3FF', text: '#FFFFFF', name: '파랑' },
  Y: { hex: '#FFC342', soft: '#FFF6DE', text: '#191F28', name: '노랑' },
};
export const COLOR_ORDER: Color[] = ['R', 'G', 'B', 'Y'];
