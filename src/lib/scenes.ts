// Role-play scenes for the Connect skills (listen, converse, persuade, hard talks).
// Content lives in scenes-data.json. Characters speak their line in Gemini's voice
// (/api/voice/scene/<id>-<lang>-<hash>, made once and cached).
// Shared by the client (TalkScene UI) and the server (/api/ai/scene judge).

import data from './scenes-data.json';
import { sceneClipUrl } from './voiceClips';

export type ConnectSkill = 'listen' | 'converse' | 'persuade' | 'hard';

export interface SceneCheck {
  id: string;
  label: string;
  /** What the judge looks for. */
  rule: string;
}

export interface SceneText {
  who: string;
  line: string;
  task: string;
  checks: SceneCheck[];
}

export interface Scene {
  id: string;
  skill: ConnectSkill;
  voice: string;
  en: SceneText;
  ar: SceneText;
}

export const SCENES = data.scenes as Scene[];

export function getScene(id: string): Scene | undefined {
  return SCENES.find(s => s.id === id);
}

export function sceneText(scene: Scene, lang: string): SceneText {
  return (scene as unknown as Record<string, SceneText>)[lang] ?? scene.en;
}

export function sceneStarters(lang: string, skill: ConnectSkill): string[] {
  const all = data.starters as Record<string, Record<string, string[]>>;
  return (all[lang] ?? all.en)[skill] ?? [];
}

export function sceneAudioUrl(scene: Scene, lang: string): string {
  const l = lang === 'ar' ? 'ar' : 'en';
  return sceneClipUrl(scene.id, l, sceneText(scene, l).line);
}

export function scenesFor(skill: ConnectSkill): Scene[] {
  return SCENES.filter(s => s.skill === skill);
}
