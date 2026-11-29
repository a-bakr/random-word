// Paths: real-life contexts (meetings, interviews, small talk, presenting). Each has a
// default framework and a bank of prompts. The first PATH_DAYS prompts are the 7-day
// program (day 7 is a harder "boss" prompt); the whole bank feeds endless practice.
// `topic` fills the {word} placeholder in starters, from the speaker's point of view.
// A prompt may suggest a better framework than its context's default (`shape`).

import type { ShapeId } from './talk';
import type { ConnectSkill } from './scenes';

export type PathId = 'meetings' | 'interviews' | 'smalltalk' | 'presenting';
export const PATH_IDS: PathId[] = ['smalltalk', 'meetings', 'interviews', 'presenting'];
export const PATH_DAYS = 7;

export interface PathPrompt { q: string; topic: string }
interface BankItem { shape?: ShapeId; en: PathPrompt; ar: PathPrompt }

const p = (en: [string, string], ar: [string, string], shape?: ShapeId): BankItem => ({
  shape,
  en: { q: en[0], topic: en[1] },
  ar: { q: ar[0], topic: ar[1] },
});

export const PATHS: Record<PathId, { shape: ShapeId; scene: ConnectSkill; prompts: BankItem[] }> = {
  meetings: {
    shape: 'update',
    scene: 'listen',
    prompts: [
      p(['Give a quick update on what you worked on this week.', 'this week'], ['قدّم تحديثاً سريعاً عمّا عملت عليه هذا الأسبوع.', 'هذا الأسبوع']),
      p(['Your project is two days late. Tell your manager.', 'the delay'], ['مشروعك متأخر يومين. أخبر مديرك.', 'التأخير']),
      p(['Explain a decision your team made, and why.', 'the decision'], ['اشرح قراراً اتخذه فريقك، ولماذا.', 'القرار']),
      p(['Share a risk you see in a project you are on.', 'the risk'], ['شارك خطراً تراه في مشروع تعمل عليه.', 'الخطر']),
      p(["Sum up yesterday's meeting for someone who missed it.", 'the meeting'], ['لخّص اجتماع الأمس لشخص فاته.', 'الاجتماع']),
      p(['Ask your team for help with a problem.', 'the problem'], ['اطلب من فريقك المساعدة في مشكلة.', 'المشكلة']),
      p(['Open a meeting: the goal, the plan, and what you need from everyone.', 'the meeting'], ['افتتح اجتماعاً: الهدف، والخطة، وما تحتاجه من الجميع.', 'الاجتماع']),
      p(['Give an update on a project that is at risk.', 'the project'], ['قدّم تحديثاً عن مشروع في خطر.', 'المشروع']),
      p(['Report a mistake you made this week.', 'the mistake'], ['أبلغ عن خطأ ارتكبته هذا الأسبوع.', 'الخطأ']),
      p(['Explain why a number went down this month.', 'the number'], ['اشرح لماذا انخفض رقمٌ هذا الشهر.', 'الرقم']),
      p(['Close a meeting: the decisions, who does what, and by when.', 'the decisions'], ['اختم اجتماعاً: القرارات، ومن يفعل ماذا، ومتى.', 'القرارات'], 'three'),
      p(['Say no to a new task politely, and offer another option.', 'the task'], ['ارفض مهمة جديدة بلطف، واقترح بديلاً.', 'المهمة'], 'point'),
      p(["Disagree with your manager's plan, kindly.", 'the plan'], ['اعترض على خطة مديرك بلطف.', 'الخطة'], 'point'),
      p(["Give feedback on a colleague's idea.", 'the idea'], ['أعطِ رأيك في فكرة زميلك.', 'الفكرة'], 'point'),
      p(['Explain a technical problem to someone who is not technical.', 'the problem'], ['اشرح مشكلة تقنية لشخص غير تقني.', 'المشكلة']),
      p(['Suggest a better way to run the weekly meeting.', 'the weekly meeting'], ['اقترح طريقة أفضل لإدارة الاجتماع الأسبوعي.', 'الاجتماع الأسبوعي'], 'point'),
      p(['Thank your team after a hard week.', 'the team'], ['اشكر فريقك بعد أسبوع صعب.', 'الفريق'], 'three'),
      p(['Ask for more time before a deadline.', 'the deadline'], ['اطلب وقتاً إضافياً قبل الموعد النهائي.', 'الموعد النهائي']),
      p(['Explain what your team does to a new manager.', 'my team'], ['اشرح ما يفعله فريقك لمدير جديد.', 'فريقي'], 'three'),
      p(['Share good news from your project.', 'the good news'], ['شارك خبراً جيداً عن مشروعك.', 'الخبر الجيد']),
    ],
  },
  interviews: {
    shape: 'star',
    scene: 'persuade',
    prompts: [
      p(['Tell me about a time you solved a hard problem.', 'the problem'], ['حدّثني عن مرة حللت فيها مشكلة صعبة.', 'المشكلة']),
      p(['Tell me about a time you worked with a difficult person.', 'that person'], ['حدّثني عن مرة عملت فيها مع شخص صعب.', 'ذلك الشخص']),
      p(['Tell me about a mistake you made, and what you learned.', 'the mistake'], ['حدّثني عن خطأ ارتكبته، وماذا تعلّمت.', 'الخطأ']),
      p(['Tell me about a time you led without being the boss.', 'leading'], ['حدّثني عن مرة قُدت فيها دون أن تكون المدير.', 'القيادة']),
      p(['Tell me about a time you had too much to do.', 'the workload'], ['حدّثني عن مرة كان لديك فيها عمل أكثر من اللازم.', 'ضغط العمل']),
      p(['Tell me about the achievement you are proudest of.', 'the achievement'], ['حدّثني عن الإنجاز الذي تفخر به أكثر.', 'الإنجاز']),
      p(['Why should we hire you?', 'me'], ['لماذا يجب أن نوظّفك؟', 'نفسي'], 'three'),
      p(['Tell me about yourself.', 'me'], ['حدّثني عن نفسك.', 'نفسي'], 'three'),
      p(['Tell me about a time you failed.', 'failing'], ['حدّثني عن مرة فشلت فيها.', 'الفشل']),
      p(['Tell me about a time you disagreed with your manager.', 'the disagreement'], ['حدّثني عن مرة اختلفت فيها مع مديرك.', 'الخلاف']),
      p(['Tell me about a time you learned something fast.', 'learning fast'], ['حدّثني عن مرة تعلّمت فيها شيئاً بسرعة.', 'التعلّم السريع']),
      p(['Tell me about a time you helped a teammate.', 'my teammate'], ['حدّثني عن مرة ساعدت فيها زميلاً.', 'زميلي']),
      p(['Tell me about a time you decided without all the facts.', 'the decision'], ['حدّثني عن مرة اتخذت فيها قراراً دون كل المعلومات.', 'القرار']),
      p(['Tell me about a time you got hard feedback.', 'the feedback'], ['حدّثني عن مرة تلقّيت فيها نقداً صعباً.', 'النقد']),
      p(["Tell me about a time you changed someone's mind.", 'persuading'], ['حدّثني عن مرة غيّرت فيها رأي شخص.', 'الإقناع']),
      p(['What is your biggest weakness?', 'my weakness'], ['ما أكبر نقطة ضعف لديك؟', 'نقطة ضعفي'], 'point'),
      p(['Why do you want this job?', 'this job'], ['لماذا تريد هذه الوظيفة؟', 'هذه الوظيفة'], 'three'),
      p(['Where do you see yourself in five years?', 'my next five years'], ['أين ترى نفسك بعد خمس سنوات؟', 'سنواتي الخمس القادمة'], 'three'),
      p(['Tell me about a time you missed a deadline.', 'the deadline'], ['حدّثني عن مرة فاتك فيها موعد نهائي.', 'الموعد النهائي']),
      p(['Tell me about a project you led from start to finish.', 'the project'], ['حدّثني عن مشروع قُدته من البداية إلى النهاية.', 'المشروع']),
    ],
  },
  smalltalk: {
    shape: 'story',
    scene: 'converse',
    prompts: [
      p(['How was your weekend?', 'the weekend'], ['كيف كانت عطلة نهاية الأسبوع؟', 'العطلة']),
      p(['What do you do for fun?', 'fun'], ['ماذا تفعل للمتعة؟', 'المتعة']),
      p(['What is the best place you have travelled to?', 'travel'], ['ما أجمل مكان سافرت إليه؟', 'السفر']),
      p(['What is something you are learning lately?', 'learning'], ['ما الشيء الذي تتعلّمه هذه الأيام؟', 'التعلّم']),
      p(['What did you think of the last film you watched?', 'the film'], ['ما رأيك في آخر فيلم شاهدته؟', 'الفيلم'], 'point'),
      p(['What is the best meal you have had this year?', 'the meal'], ['ما أفضل وجبة تناولتها هذا العام؟', 'الوجبة']),
      p(['Introduce yourself to a stranger at a wedding.', 'me'], ['عرّف بنفسك لشخص غريب في حفل زفاف.', 'نفسي'], 'three'),
      p(['What did you do last night?', 'last night'], ['ماذا فعلت ليلة أمس؟', 'ليلة أمس']),
      p(['Tell me about the city you grew up in.', 'my city'], ['حدّثني عن المدينة التي نشأت فيها.', 'مدينتي'], 'three'),
      p(['What is the best advice anyone gave you?', 'the advice'], ['ما أفضل نصيحة سمعتها؟', 'النصيحة']),
      p(['What made you smile this week?', 'this week'], ['ما الذي أسعدك هذا الأسبوع؟', 'هذا الأسبوع']),
      p(['What was your first job like?', 'my first job'], ['كيف كانت وظيفتك الأولى؟', 'وظيفتي الأولى']),
      p(['Coffee or tea? Why?', 'coffee or tea'], ['قهوة أم شاي؟ ولماذا؟', 'القهوة أو الشاي'], 'point'),
      p(['What book or show would you recommend?', 'the show'], ['ما الكتاب أو المسلسل الذي تنصح به؟', 'المسلسل'], 'point'),
      p(['What is something new you tried this year?', 'something new'], ['ما الشيء الجديد الذي جرّبته هذا العام؟', 'شيء جديد']),
      p(['Tell me about a friend who changed your life.', 'my friend'], ['حدّثني عن صديق غيّر حياتك.', 'صديقي']),
      p(['What would you do with a whole free day?', 'a free day'], ['ماذا تفعل في يوم إجازة كامل؟', 'يوم الإجازة'], 'three'),
      p(['What do you miss about being a kid?', 'being a kid'], ['ما الذي تشتاق إليه من طفولتك؟', 'الطفولة']),
      p(['Tell me about a trip that did not go to plan.', 'the trip'], ['حدّثني عن رحلة لم تسر كما خططت.', 'الرحلة']),
      p(['What is the best gift you ever got?', 'the gift'], ['ما أجمل هدية حصلت عليها؟', 'الهدية']),
    ],
  },
  presenting: {
    shape: 'three',
    scene: 'persuade',
    prompts: [
      p(['Introduce your company in one minute.', 'my company'], ['قدّم شركتك في دقيقة واحدة.', 'شركتي']),
      p(['Explain what you do to a ten-year-old.', 'my job'], ['اشرح عملك لطفل في العاشرة.', 'عملي']),
      p(['Present one idea to improve your team.', 'my idea'], ['اعرض فكرة واحدة لتحسين فريقك.', 'فكرتي'], 'point'),
      p(["Give a short toast at a friend's wedding.", 'my friend'], ['ألقِ كلمة قصيرة في زفاف صديقك.', 'صديقي'], 'story'),
      p(['Convince someone to try your favourite app.', 'the app'], ['أقنع شخصاً بتجربة تطبيقك المفضّل.', 'التطبيق'], 'point'),
      p(['Explain your city to a first-time visitor.', 'my city'], ['اشرح مدينتك لزائر يأتي أول مرة.', 'مدينتي']),
      p(['Pitch a new project to your manager in one minute.', 'my project'], ['اعرض مشروعاً جديداً على مديرك في دقيقة.', 'مشروعي'], 'point'),
      p(['Give three reasons to visit your country.', 'my country'], ['أعطِ ثلاثة أسباب لزيارة بلدك.', 'بلدي']),
      p(["Present your team's results this quarter.", 'our results'], ['اعرض نتائج فريقك هذا الربع.', 'نتائجنا'], 'update'),
      p(['Explain how to make your favourite dish.', 'the dish'], ['اشرح كيف تُحضّر طبقك المفضّل.', 'الطبق']),
      p(['Teach us one thing you know well.', 'this skill'], ['علّمنا شيئاً تتقنه.', 'هذه المهارة']),
      p(['Introduce a speaker at an event.', 'our speaker'], ['قدّم متحدثاً في فعالية.', 'ضيفنا']),
      p(['Explain why everyone should learn a second language.', 'a second language'], ['اشرح لماذا يجب أن يتعلّم الجميع لغة ثانية.', 'لغة ثانية'], 'point'),
      p(['Present a book that changed how you think.', 'the book'], ['اعرض كتاباً غيّر طريقة تفكيرك.', 'الكتاب'], 'story'),
      p(['Explain a new rule to your team.', 'the new rule'], ['اشرح قاعدة جديدة لفريقك.', 'القاعدة الجديدة'], 'update'),
      p(['Give three tips to someone starting their first job.', 'a first job'], ['أعطِ ثلاث نصائح لمن يبدأ وظيفته الأولى.', 'الوظيفة الأولى']),
      p(['Present your plan for next month.', 'next month'], ['اعرض خطتك للشهر القادم.', 'الشهر القادم']),
      p(['Welcome new people to your team on their first day.', 'the team'], ['رحّب بزملاء جدد في يومهم الأول.', 'الفريق']),
      p(['Sell me this pen.', 'this pen'], ['بِعني هذا القلم.', 'هذا القلم'], 'point'),
      p(['Thank the people who helped you finish a big project.', 'the project'], ['اشكر من ساعدوك في إنهاء مشروع كبير.', 'المشروع'], 'story'),
    ],
  },
};

/** The prompt at index `i` of a context's bank, in `lang` (English when missing). */
export function promptAt(id: PathId, i: number, lang: string): PathPrompt & { shape?: ShapeId } {
  const list = PATHS[id].prompts;
  const item = list[Math.min(Math.max(i, 0), list.length - 1)];
  const text = (item as unknown as Record<string, PathPrompt | undefined>)[lang] ?? item.en;
  return { ...text, shape: item.shape };
}

/** The framework a prompt is best answered with. */
export function promptShape(id: PathId, i: number): ShapeId {
  return PATHS[id].prompts[i]?.shape ?? PATHS[id].shape;
}

export function pathPrompt(id: PathId, lang: string, day: number): PathPrompt {
  return promptAt(id, Math.min(Math.max(day, 1), PATH_DAYS) - 1, lang);
}

export function isPathId(v: unknown): v is PathId {
  return typeof v === 'string' && (PATH_IDS as string[]).includes(v);
}
