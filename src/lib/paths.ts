// Paths: themed 7-day programs. Each day's Talk move becomes a real-life prompt in
// the path's framework; day 7 is a harder "boss" prompt. Prompts are per language;
// `topic` fills the {word} placeholder in starters.

import type { ShapeId } from './talk';
import type { ConnectSkill } from './scenes';

export type PathId = 'meetings' | 'interviews' | 'smalltalk' | 'presenting';
export const PATH_IDS: PathId[] = ['meetings', 'interviews', 'smalltalk', 'presenting'];
export const PATH_DAYS = 7;

export interface PathPrompt { q: string; topic: string }

export const PATHS: Record<PathId, { shape: ShapeId; scene: ConnectSkill; prompts: Record<string, PathPrompt[]> }> = {
  meetings: {
    shape: 'update',
    scene: 'listen',
    prompts: {
      en: [
        { q: 'Give a quick update on what you worked on this week.', topic: 'this week' },
        { q: 'Your project is two days late. Tell your manager.', topic: 'the delay' },
        { q: 'Explain a decision your team made, and why.', topic: 'the decision' },
        { q: 'Share a risk you see in a project you are on.', topic: 'the risk' },
        { q: "Sum up yesterday's meeting for someone who missed it.", topic: 'the meeting' },
        { q: 'Ask your team for help with a problem.', topic: 'the problem' },
        { q: 'Open a meeting: the goal, the plan, and what you need from everyone.', topic: 'the meeting' },
      ],
      ar: [
        { q: 'قدّم تحديثاً سريعاً عمّا عملت عليه هذا الأسبوع.', topic: 'هذا الأسبوع' },
        { q: 'مشروعك متأخر يومين. أخبر مديرك.', topic: 'التأخير' },
        { q: 'اشرح قراراً اتخذه فريقك، ولماذا.', topic: 'القرار' },
        { q: 'شارك خطراً تراه في مشروع تعمل عليه.', topic: 'الخطر' },
        { q: 'لخّص اجتماع الأمس لشخص فاته.', topic: 'الاجتماع' },
        { q: 'اطلب من فريقك المساعدة في مشكلة.', topic: 'المشكلة' },
        { q: 'افتتح اجتماعاً: الهدف، والخطة، وما تحتاجه من الجميع.', topic: 'الاجتماع' },
      ],
    },
  },
  interviews: {
    shape: 'star',
    scene: 'persuade',
    prompts: {
      en: [
        { q: 'Tell me about a time you solved a hard problem.', topic: 'the problem' },
        { q: 'Tell me about a time you worked with a difficult person.', topic: 'that person' },
        { q: 'Tell me about a mistake you made, and what you learned.', topic: 'the mistake' },
        { q: 'Tell me about a time you led without being the boss.', topic: 'leading' },
        { q: 'Tell me about a time you had too much to do.', topic: 'the workload' },
        { q: 'Tell me about the achievement you are proudest of.', topic: 'the achievement' },
        { q: 'Why should we hire you?', topic: 'you' },
      ],
      ar: [
        { q: 'حدّثني عن مرة حللت فيها مشكلة صعبة.', topic: 'المشكلة' },
        { q: 'حدّثني عن مرة عملت فيها مع شخص صعب.', topic: 'ذلك الشخص' },
        { q: 'حدّثني عن خطأ ارتكبته، وماذا تعلّمت.', topic: 'الخطأ' },
        { q: 'حدّثني عن مرة قُدت فيها دون أن تكون المدير.', topic: 'القيادة' },
        { q: 'حدّثني عن مرة كان لديك فيها عمل أكثر من اللازم.', topic: 'ضغط العمل' },
        { q: 'حدّثني عن الإنجاز الذي تفخر به أكثر.', topic: 'الإنجاز' },
        { q: 'لماذا يجب أن نوظّفك؟', topic: 'أنت' },
      ],
    },
  },
  smalltalk: {
    shape: 'story',
    scene: 'converse',
    prompts: {
      en: [
        { q: 'How was your weekend?', topic: 'the weekend' },
        { q: 'What do you do for fun?', topic: 'fun' },
        { q: 'What is the best place you have travelled to?', topic: 'travel' },
        { q: 'What is something you are learning lately?', topic: 'learning' },
        { q: 'What did you think of the last film you watched?', topic: 'the film' },
        { q: 'What is the best meal you have had this year?', topic: 'the meal' },
        { q: 'Introduce yourself to a stranger at a wedding.', topic: 'the wedding' },
      ],
      ar: [
        { q: 'كيف كانت عطلة نهاية الأسبوع؟', topic: 'العطلة' },
        { q: 'ماذا تفعل للمتعة؟', topic: 'المتعة' },
        { q: 'ما أجمل مكان سافرت إليه؟', topic: 'السفر' },
        { q: 'ما الشيء الذي تتعلّمه هذه الأيام؟', topic: 'التعلّم' },
        { q: 'ما رأيك في آخر فيلم شاهدته؟', topic: 'الفيلم' },
        { q: 'ما أفضل وجبة تناولتها هذا العام؟', topic: 'الوجبة' },
        { q: 'عرّف بنفسك لشخص غريب في حفل زفاف.', topic: 'الزفاف' },
      ],
    },
  },
  presenting: {
    shape: 'three',
    scene: 'persuade',
    prompts: {
      en: [
        { q: 'Introduce your company in one minute.', topic: 'your company' },
        { q: 'Explain what you do to a ten-year-old.', topic: 'your job' },
        { q: 'Present one idea to improve your team.', topic: 'your idea' },
        { q: "Give a short toast at a friend's wedding.", topic: 'your friend' },
        { q: 'Convince someone to try your favourite app.', topic: 'the app' },
        { q: 'Explain your city to a first-time visitor.', topic: 'your city' },
        { q: 'Pitch a new project to your manager in one minute.', topic: 'your project' },
      ],
      ar: [
        { q: 'قدّم شركتك في دقيقة واحدة.', topic: 'شركتك' },
        { q: 'اشرح عملك لطفل في العاشرة.', topic: 'عملك' },
        { q: 'اعرض فكرة واحدة لتحسين فريقك.', topic: 'فكرتك' },
        { q: 'ألقِ كلمة قصيرة في زفاف صديقك.', topic: 'صديقك' },
        { q: 'أقنع شخصاً بتجربة تطبيقك المفضّل.', topic: 'التطبيق' },
        { q: 'اشرح مدينتك لزائر يأتي أول مرة.', topic: 'مدينتك' },
        { q: 'اعرض مشروعاً جديداً على مديرك في دقيقة.', topic: 'مشروعك' },
      ],
    },
  },
};

export function pathPrompt(id: PathId, lang: string, day: number): PathPrompt {
  const list = PATHS[id].prompts[lang] ?? PATHS[id].prompts.en;
  return list[Math.min(Math.max(day, 1), list.length) - 1];
}
