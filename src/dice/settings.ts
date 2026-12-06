import { prefStore } from '@/lib/storage';

export type EventRate = 'off' | 'low' | 'normal' | 'high';
export interface DiceSettings { sound: boolean; voice: boolean; rate: EventRate }
export const DEFAULT_DICE_SETTINGS: DiceSettings = { sound: true, voice: false, rate: 'normal' };
export const loadDiceSettings = (): DiceSettings => ({ ...DEFAULT_DICE_SETTINGS, ...prefStore.get('dice', {}) });
export const saveDiceSettings = (s: DiceSettings) => prefStore.set('dice', s);
export const RATE_LABEL: Record<EventRate, string> = { off: '끄기', low: '가끔', normal: '보통', high: '자주' };
