import type { Lang } from './i18n.ts';
import list from './photos.json';
import sizes from './art-size.json';
const photos = list as Omit<Art, 'photo'>[];
export interface Art { id: string; w: number; h: number; title: [string, string]; by: [string, string]; own?: boolean; themes: Theme[]; /** A photograph: kept in ./photo and only stored for offline play once used. */ photo?: boolean }
export const THEMES = ['nature', 'animals', 'flowers', 'sea', 'space', 'food', 'city', 'painting'] as const;
export type Theme = (typeof THEMES)[number];
/** Bundled pictures. All paintings are Met Open Access (CC0); see docs/CREDITS.md. */
export const ART: Art[] = ([
  { id: 'cypresses', themes: ['painting', 'nature'], title: ['사이프러스가 있는 밀밭', 'Wheat Field with Cypresses'], by: ['빈센트 반 고흐, 1889', 'Vincent van Gogh, 1889'] },
  { id: 'wave', themes: ['painting', 'sea'], title: ['가나가와 해변의 높은 파도', 'Under the Wave off Kanagawa'], by: ['가쓰시카 호쿠사이, 1830–32년경', 'Katsushika Hokusai, ca. 1830–32'] },
  { id: 'balloons', themes: ['nature'], title: ['새벽의 열기구', 'Balloons at Dawn'], by: ['Piece by Piece 그림', 'Piece by Piece original'], own: true },
  { id: 'harvesters', themes: ['painting'], title: ['추수하는 사람들', 'The Harvesters'], by: ['피터르 브뤼헐, 1565', 'Pieter Bruegel the Elder, 1565'] },
  { id: 'chrysanthemums', themes: ['painting', 'flowers'], title: ['국화 꽃다발', 'Bouquet of Chrysanthemums'], by: ['오귀스트 르누아르, 1881', 'Auguste Renoir, 1881'] },
  { id: 'harbour', themes: ['city', 'sea'], title: ['밤의 항구 마을', 'Harbour Town at Night'], by: ['Piece by Piece 그림', 'Piece by Piece original'], own: true },
  { id: 'lion', themes: ['painting', 'animals'], title: ['사자의 식사', 'The Repast of the Lion'], by: ['앙리 루소, 1907년경', 'Henri Rousseau, ca. 1907'] },
  { id: 'unicorn', themes: ['painting', 'animals'], title: ['정원에서 쉬는 유니콘', 'The Unicorn Rests in a Garden'], by: ['작자 미상, 1495–1505', 'Unknown maker, 1495–1505'] },
  { id: 'irises', themes: ['painting', 'flowers'], title: ['붓꽃', 'Irises'], by: ['빈센트 반 고흐, 1890', 'Vincent van Gogh, 1890'] },
  { id: 'pitcher', themes: ['painting'], title: ['물주전자를 든 여인', 'Young Woman with a Water Pitcher'], by: ['요하네스 페르메이르, 1662년경', 'Johannes Vermeer, ca. 1662'] },
  { id: 'andes', themes: ['painting', 'nature'], title: ['안데스의 심장', 'Heart of the Andes'], by: ['프레더릭 에드윈 처치, 1859', 'Frederic Edwin Church, 1859'] },
  { id: 'primroses', themes: ['painting', 'food'], title: ['사과와 앵초 화분', 'Apples and a Pot of Primroses'], by: ['폴 세잔, 1890년경', 'Paul Cézanne, ca. 1890'] },
] as Omit<Art, 'w' | 'h'>[]).map((a): Art => ({ ...a, w: sizes[a.id as keyof typeof sizes][0], h: sizes[a.id as keyof typeof sizes][1] })).concat(photos.map((p) => ({ ...p, photo: true }) as Art));
const PHOTO = new Set(photos.map((p) => p.id));
export const artUrl = (id: string, small = false) => `./${PHOTO.has(id) ? 'photo' : 'art'}/${id}${small ? '-s' : ''}.webp`;
export const artTitle = (a: Art, l: Lang) => a.title[l === 'ko' ? 0 : 1];
