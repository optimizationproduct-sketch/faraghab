export type SoilId = 1 | 2 | 3 | 4;
export type SteelId = "st37" | "st52";
export type SystemId = "smrf" | "imrf";
export type HazardId = "urmia" | "tabriz" | "moderate";
export type PresetId = "short" | "mid" | "tall";

export type Problem = {
  presetId: PresetId;
  presetName: string;
  stories: number;
  bays: number;
  storyHeight: number;
  bayWidth: number;
  tributary: number;
  dead: number;
  roofDead: number;
  live: number;
  roofLive: number;
  fy: number;
  steelId: SteelId;
  steelName: string;
  A: number;
  hazardId: HazardId;
  hazardName: string;
  hazardHigh: boolean;
  soil: SoilId;
  importance: number;
  ru: number;
  cd: number;
  systemId: SystemId;
  systemName: string;
};

export const PRESETS: { id: PresetId; name: string; note: string; stories: number; bays: number; storyHeight: number; bayWidth: number }[] = [
  { id: "short", name: "قاب کوتاه", note: "۳ طبقه · ۲ دهانه", stories: 3, bays: 2, storyHeight: 3.2, bayWidth: 5 },
  { id: "mid", name: "قاب میانی", note: "۶ طبقه · ۳ دهانه", stories: 6, bays: 3, storyHeight: 3.2, bayWidth: 5.5 },
  { id: "tall", name: "قاب بلند", note: "۱۰ طبقه · ۳ دهانه", stories: 10, bays: 3, storyHeight: 3.4, bayWidth: 6 },
];

export const HAZARDS: { id: HazardId; name: string; zone: string; A: number; high: boolean }[] = [
  { id: "urmia", name: "ارومیه", zone: "زیاد", A: 0.3, high: true },
  { id: "tabriz", name: "تبریز", zone: "خیلی زیاد", A: 0.35, high: true },
  { id: "moderate", name: "پهنه متوسط", zone: "متوسط", A: 0.25, high: false },
];

export const SOILS: { id: SoilId; name: string }[] = [
  { id: 2, name: "II" },
  { id: 3, name: "III" },
  { id: 4, name: "IV" },
];

export const STEELS: { id: SteelId; name: string; fy: number }[] = [
  { id: "st37", name: "ST37", fy: 240 },
  { id: "st52", name: "ST52", fy: 360 },
];

export const SYSTEMS: { id: SystemId; name: string; ru: number; cd: number }[] = [
  { id: "smrf", name: "خمشی ویژه", ru: 7.5, cd: 5.5 },
  { id: "imrf", name: "خمشی متوسط", ru: 5, cd: 4 },
];

export function buildProblem(input: {
  presetId: PresetId;
  hazardId: HazardId;
  soil: SoilId;
  steelId: SteelId;
  systemId: SystemId;
}): Problem {
  const preset = PRESETS.find((p) => p.id === input.presetId) ?? PRESETS[1];
  const hazard = HAZARDS.find((h) => h.id === input.hazardId) ?? HAZARDS[0];
  const steel = STEELS.find((s) => s.id === input.steelId) ?? STEELS[0];
  const system = SYSTEMS.find((s) => s.id === input.systemId) ?? SYSTEMS[0];
  return {
    presetId: preset.id,
    presetName: preset.name,
    stories: preset.stories,
    bays: preset.bays,
    storyHeight: preset.storyHeight,
    bayWidth: preset.bayWidth,
    tributary: 6,
    dead: 5.5,
    roofDead: 4.5,
    live: 2,
    roofLive: 1.5,
    fy: steel.fy,
    steelId: steel.id,
    steelName: steel.name,
    A: hazard.A,
    hazardId: hazard.id,
    hazardName: hazard.name,
    hazardHigh: hazard.high,
    soil: input.soil,
    importance: 1,
    ru: system.ru,
    cd: system.cd,
    systemId: system.id,
    systemName: system.name,
  };
}
