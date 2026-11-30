export const NAIL_SHAPES = [
  { value: "almond", label: "Almond" },
  { value: "coffin", label: "Coffin" },
  { value: "square", label: "Square" },
] as const;

export const NAIL_FINISHES = [
  { value: "gloss", label: "Gloss" },
  { value: "matte", label: "Matte" },
  { value: "chrome", label: "Chrome" },
  { value: "pearl", label: "Pearl" },
] as const;

export const NAIL_DECORATIONS = [
  { value: "none", label: "No extra art" },
  { value: "gold-lines", label: "Fine gold lines" },
  { value: "pearls", label: "Pearl accents" },
] as const;

export const NAIL_CUSTOM_COLORS = [
  { value: "#d9a7a0", label: "Blush rose" },
  { value: "#c99d8d", label: "Soft nude" },
  { value: "#641c37", label: "Velvet wine" },
  { value: "#a51f43", label: "Cherry red" },
  { value: "#e9dcd0", label: "Pearl ivory" },
  { value: "#30223f", label: "Midnight plum" },
  { value: "#c49a55", label: "Golden sand" },
  { value: "#f2cbd1", label: "Petal pink" },
] as const;

export type NailShape = (typeof NAIL_SHAPES)[number]["value"];
export type NailFinish = (typeof NAIL_FINISHES)[number]["value"];
export type NailDecoration = (typeof NAIL_DECORATIONS)[number]["value"];

export type NailCustomization = {
  shape: NailShape;
  color: (typeof NAIL_CUSTOM_COLORS)[number]["value"];
  finish: NailFinish;
  decoration: NailDecoration;
};

export const DEFAULT_NAIL_CUSTOMIZATION: NailCustomization = {
  shape: "square",
  color: "#d9a7a0",
  finish: "gloss",
  decoration: "none",
};

export function isNailCustomization(value: unknown): value is NailCustomization {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Record<string, unknown>;
  return (
    NAIL_SHAPES.some((item) => item.value === candidate.shape) &&
    NAIL_CUSTOM_COLORS.some((item) => item.value === candidate.color) &&
    NAIL_FINISHES.some((item) => item.value === candidate.finish) &&
    NAIL_DECORATIONS.some((item) => item.value === candidate.decoration)
  );
}

export function describeNailCustomization(customization: NailCustomization): string {
  const shape = NAIL_SHAPES.find((item) => item.value === customization.shape)?.label ?? customization.shape;
  const color = NAIL_CUSTOM_COLORS.find((item) => item.value === customization.color)?.label ?? customization.color;
  const finish = NAIL_FINISHES.find((item) => item.value === customization.finish)?.label ?? customization.finish;
  const decoration = NAIL_DECORATIONS.find((item) => item.value === customization.decoration)?.label ?? customization.decoration;
  return [shape, color, finish, decoration].join(" · ");
}
