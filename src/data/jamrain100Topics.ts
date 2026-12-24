import type { JamrainTopicSpec, Question, Topic } from '../types/jamr.ts';
import { SPORTS_TOPICS } from './jamrain/sports.ts';
import { CINEMA_TOPICS } from './jamrain/cinema.ts';
import { SCIENCE_TOPICS } from './jamrain/science.ts';
import { CULTURE_TOPICS } from './jamrain/culture.ts';
import { GAMING_TOPICS } from './jamrain/gaming.ts';
import { FOOD_TOPICS } from './jamrain/food.ts';
import { HISTORY_TOPICS } from './jamrain/history.ts';
import { RELIGION_TOPICS } from './jamrain/religion.ts';
import { resolveQuestionVisualImage } from './jamrainImagePools.ts';

import religionExpanded from './jamrain/expanded/religion.json' with { type: 'json' };
import cultureExpanded from './jamrain/expanded/culture.json' with { type: 'json' };
import scienceExpanded from './jamrain/expanded/science.json' with { type: 'json' };
import foodExpanded from './jamrain/expanded/food.json' with { type: 'json' };
import sportsExpanded from './jamrain/expanded/sports.json' with { type: 'json' };
import historyExpanded from './jamrain/expanded/history.json' with { type: 'json' };
import gamingExpanded from './jamrain/expanded/gaming.json' with { type: 'json' };
import cinemaExpanded from './jamrain/expanded/cinema.json' with { type: 'json' };

interface ExpandedPackItem {
  q: string;
  a: string;
  h?: string;
  i?: string;
}

interface ExpandedTopicPack {
  t200: ExpandedPackItem[];
  t400: ExpandedPackItem[];
  t600: ExpandedPackItem[];
  tLeg: ExpandedPackItem[];
}

const EXPANDED_BY_TOPIC: Record<string, ExpandedTopicPack> = {
  ...(religionExpanded as Record<string, ExpandedTopicPack>),
  ...(cultureExpanded as Record<string, ExpandedTopicPack>),
  ...(scienceExpanded as Record<string, ExpandedTopicPack>),
  ...(foodExpanded as Record<string, ExpandedTopicPack>),
  ...(sportsExpanded as Record<string, ExpandedTopicPack>),
  ...(historyExpanded as Record<string, ExpandedTopicPack>),
  ...(gamingExpanded as Record<string, ExpandedTopicPack>),
  ...(cinemaExpanded as Record<string, ExpandedTopicPack>),
};

function mapExpandedItems(items?: ExpandedPackItem[]): JamrainTopicSpec['tier200'] {
  if (!Array.isArray(items)) return [];
  return items.map((item) => ({
    q: item.q,
    a: item.a,
    ...(item.h ? { hint: item.h } : {}),
    ...(item.i ? { image: item.i } : {}),
  }));
}

const BASE_JAMRAIN_TOPIC_SPECS: JamrainTopicSpec[] = [
  ...SPORTS_TOPICS,
  ...CINEMA_TOPICS,
  ...SCIENCE_TOPICS,
  ...CULTURE_TOPICS,
  ...GAMING_TOPICS,
  ...FOOD_TOPICS,
  ...HISTORY_TOPICS,
  ...RELIGION_TOPICS,
];

export const ALL_JAMRAIN_TOPIC_SPECS: JamrainTopicSpec[] = BASE_JAMRAIN_TOPIC_SPECS.map((spec) => {
  const exp = EXPANDED_BY_TOPIC[spec.id];
  if (!exp) return spec;
  return {
    ...spec,
    tier200: Array.isArray(exp.t200) && exp.t200.length > 0 ? mapExpandedItems(exp.t200) : spec.tier200,
    tier400: Array.isArray(exp.t400) && exp.t400.length > 0 ? mapExpandedItems(exp.t400) : spec.tier400,
    tier600: Array.isArray(exp.t600) && exp.t600.length > 0 ? mapExpandedItems(exp.t600) : spec.tier600,
    tierLegendary: Array.isArray(exp.tLeg) && exp.tLeg.length > 0 ? mapExpandedItems(exp.tLeg) : spec.tierLegendary,
  };
});

export const WORLD_CUP_COVER_IMAGE = '/assets/aistudio/_____________________31_Oct_2026__3.35_pm_269b227a.png';

export const TRANSPARENT_LOGO_TOPIC_IDS = new Set<string>([
  'top_roshn_league',
  'top_saudi_national',
  'top_saudi_clubs',
  'top_world_leagues',
  'top_premier_league',
  'top_champions_league',
  'top_football_legends',
  'top_basketball',
  'top_f1',
  'top_combat',
  'top_olympics',
  'top_spacetoon',
  'top_animation',
  'top_disney',
  'top_marvel',
  'top_one_piece',
  'top_superheroes',
  'top_youtube_creators',
  'top_almajd_network',
  'top_arabic_podcasts',
  'top_tech_devices',
  'top_programming',
  'top_saudi_vision',
  'top_fifa',
  'top_minecraft',
  'top_fortnite',
  'top_gta',
  'top_cod',
  'top_pubg',
  'top_playstation',
  'top_nintendo',
  'top_souls',
  'top_rlcs',
  'top_valorant',
  'top_overwatch',
]);

export function getDefaultTopicCoverImage(topicId: string): string | undefined {
  if (topicId === 'top_world_cup') {
    return WORLD_CUP_COVER_IMAGE;
  }
  if (TRANSPARENT_LOGO_TOPIC_IDS.has(topicId)) {
    return `/assets/jamrain/${topicId}.png`;
  }
  return undefined;
}

export const DEFAULT_100_TOPICS: Topic[] = ALL_JAMRAIN_TOPIC_SPECS.map((spec) => {
  const totalCount =
    spec.tier200.length +
    spec.tier400.length +
    spec.tier600.length +
    (Array.isArray(spec.tierLegendary) ? spec.tierLegendary.length : 0);
  return {
    id: spec.id,
    name: spec.name,
    category: spec.category,
    sectionId: spec.sectionId,
    icon: spec.icon,
    coverImage: getDefaultTopicCoverImage(spec.id),
    illustrationKey: spec.id,
    description: `موضوع ${spec.name} ضمن قسم ${spec.category} — ${totalCount} سؤالاً حقيقياً (200 / 400 / 600 + الأسطوري ×5)`,
  };
});

export function buildDefaultJamrainQuestions(): Question[] {
  const result: Question[] = [];

  ALL_JAMRAIN_TOPIC_SPECS.forEach((spec) => {
    const coverImage = getDefaultTopicCoverImage(spec.id);
    let seed = 0;

    const tiers: Array<{ points: 200 | 400 | 600; items: JamrainTopicSpec['tier200'] }> = [
      { points: 200, items: spec.tier200 },
      { points: 400, items: spec.tier400 },
      { points: 600, items: spec.tier600 },
    ];

    tiers.forEach(({ points, items }) => {
      items.forEach((fact, idx) => {
        const visualImage =
          fact.image ||
          resolveQuestionVisualImage(fact.q, spec.id, spec.sectionId, seed++, coverImage);
        result.push({
          id: `q_${spec.id}_${points}_${idx + 1}`,
          topicId: spec.id,
          points,
          difficulty: 'normal',
          question: fact.q,
          answer: fact.a,
          hint: fact.hint,
          explanation: fact.explanation,
          image: visualImage,
        });
      });
    });

    if (Array.isArray(spec.tierLegendary)) {
      const len = spec.tierLegendary.length;
      spec.tierLegendary.forEach((fact, idx) => {
        const ratio = len > 0 ? idx / len : 0;
        const points: 200 | 400 | 600 = ratio < 1 / 3 ? 200 : ratio < 2 / 3 ? 400 : 600;
        const visualImage =
          fact.image ||
          resolveQuestionVisualImage(fact.q, spec.id, spec.sectionId, seed++, coverImage);
        result.push({
          id: `q_${spec.id}_legendary_${idx + 1}`,
          topicId: spec.id,
          points,
          difficulty: 'legendary',
          question: fact.q,
          answer: fact.a,
          hint: fact.hint,
          explanation: fact.explanation,
          image: visualImage,
        });
      });
    }
  });

  return result;
}

// Backward-compatible export alias used by App.tsx and server.ts
export function buildDefault6000Questions(): Question[] {
  return buildDefaultJamrainQuestions();
}

const LEGACY_FILLER_SNIPPETS = [
  'كم مرة تقريباً تتجدد خلايا التذوق في اللسان',
  'سؤال سرعة مرتبط بـ',
  'ما القارة التي لا تحتوي على أي صحراء حارة',
  'ما عاصمة سويسرا الإدارية الفعلية',
  'معلومة ذهبية في "',
  'في سباق النقاط بـ "',
  'لغز ذكاء لـ "',
  'سؤال معارف لـ "',
  'تحدي النجوم في "',
  'سؤال ثقافي لـ "',
  'جولة سريعة في "',
  'سؤال عام في "',
  'تحدي المعرفة في "',
  'نقطة حاسمة في "',
  'معلومة دقيقة في "',
  'سؤال متقدم في "',
  'تحدي الـ 600 في "',
  'سؤال الختام في "',
];

export function isLegacyFillerQuestion(q: Partial<Question>): boolean {
  if (!q) return true;
  const id = String(q.id || '');
  const text = String(q.question || '');
  // Old generator IDs were q_top_xxx_1..60 without tier suffix (_200_, _400_, _600_, _legendary_)
  if (/^q_top_[a-z0-9_]+_\d+$/i.test(id) && !/_(?:200|400|600|legendary)_\d+$/i.test(id)) return true;
  if (LEGACY_FILLER_SNIPPETS.some((snippet) => text.includes(snippet))) return true;
  return false;
}
