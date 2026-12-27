import { useSyncExternalStore } from 'react';
import type { GameOptions } from '../storage/db.ts';
import { cleanOptions } from '../storage/pbpfile.ts';
import type { Volumes } from '../audio/audio.ts';
import { audio } from '../audio/audio.ts';
import { CLOTHS } from '../render/renderer.ts';
import { setLang, type Lang } from './i18n.ts';
import type { Cloth } from './wallet.ts';

export interface Settings {
  lang: Lang; theme: 'auto' | 'light' | 'dark'; volumes: Volumes; haptics: boolean; calm: boolean; quality: 'high' | 'low'; table: number; touchAid: boolean; options: GameOptions; coached: boolean;
}
const phone = matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 600;
const base: Settings = {
  lang: navigator.language.startsWith('ko') ? 'ko' : 'en', theme: 'auto', volumes: { master: 0.8, effects: 0.9, music: 0.35, muted: false }, haptics: true,
  calm: matchMedia('(prefers-reduced-motion: reduce)').matches, quality: phone && ((navigator as { deviceMemory?: number }).deviceMemory ?? 8) <= 3 ? 'low' : 'high',
  table: 0, touchAid: true, options: { ...cleanOptions({}), count: 25, start: phone ? 'tray' : 'table' }, coached: false,
};
const KEY = 'pbp:settings';
let state: Settings = base;
try {
  const s = JSON.parse(localStorage.getItem(KEY) ?? '{}');
  state = { ...base, ...s, volumes: { ...base.volumes, ...s.volumes }, options: s.options ? cleanOptions(s.options) : base.options };
} catch { /* first run or blocked storage */ }

const subs = new Set<() => void>();
export const getSettings = () => state;
export function setSettings(p: Partial<Settings>) {
  state = { ...state, ...p };
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* keep in memory */ }
  apply(); subs.forEach((f) => f());
}
const darkQuery = matchMedia('(prefers-color-scheme: dark)');
export const isDark = () => state.theme === 'dark' || (state.theme === 'auto' && darkQuery.matches);
export function apply() {
  setLang(state.lang);
  document.documentElement.dataset.theme = isDark() ? 'dark' : 'light';
  document.documentElement.dataset.calm = state.calm ? '1' : '0';
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', isDark() ? '#17211f' : '#dce5df');
  audio.setVolumes(state.volumes);
  audio.setMusic(state.volumes.music > 0 && !state.volumes.muted);
}
darkQuery.addEventListener('change', () => { apply(); state = { ...state }; subs.forEach((f) => f()); });
export const useSettings = () => useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, getSettings);

/** Table colours: [light theme, dark theme]. */
export const TABLES: [string, string][] = [['#cfdad3', '#22302c'], ['#e4ddd0', '#2f2a24'], ['#c9d6e2', '#212b38'], ['#e2cfcf', '#352628'], ['#8fa79a', '#17221e'], ['#f4f4f1', '#141616']];
export const rgb = (h: string): [number, number, number] => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255) as [number, number, number];

const CLOTH_TINT: Record<Exclude<Cloth, 'plain'>, [string, string]> = { wood: ['#c9a57c', '#3d2d21'], picnic: ['#f4ece1', '#2d2624'], sea: ['#9ccad2', '#15394a'], marble: ['#e6e5e1', '#25282c'], night: ['#1f2745', '#10152b'] };
/** Colours and cover of the table, as the renderer wants them. */
export function tableLook(cloth: Cloth, colour: number): { table: [number, number, number]; dark: boolean; cloth: number } {
  const d = isDark();
  return cloth === 'plain' ? { table: rgb(TABLES[colour][d ? 1 : 0]), dark: d || colour === 4, cloth: 0 } : { table: rgb(CLOTH_TINT[cloth][d ? 1 : 0]), dark: d || cloth === 'night', cloth: CLOTHS.indexOf(cloth) };
}

export function buzz(p: number | number[]) { if (state.haptics) try { navigator.vibrate?.(p); } catch { /* unsupported */ } }
