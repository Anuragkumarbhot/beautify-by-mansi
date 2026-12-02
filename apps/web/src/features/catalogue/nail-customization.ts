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

export const NAIL_POSITIONS = [
  { value: "little", label: "Pinky", index: 0 },
  { value: "ring", label: "Ring", index: 1 },
  { value: "middle", label: "Middle", index: 2 },
  { value: "index", label: "Index", index: 3 },
  { value: "thumb", label: "Thumb", index: 4 },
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
export type NailPosition = (typeof NAIL_POSITIONS)[number]["value"];
export type NailCustomColor = (typeof NAIL_CUSTOM_COLORS)[number]["value"];

export type NailEdit = {
  color: NailCustomColor;
  decoration: NailDecoration;
};

export type NailCustomization = {
  shape: NailShape;
  color: NailCustomColor;
  finish: NailFinish;
  decoration: NailDecoration;
  nailEdits?: Partial<Record<NailPosition, NailEdit>>;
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
    NAIL_DECORATIONS.some((item) => item.value === candidate.decoration) &&
    (candidate.nailEdits === undefined ||
      (typeof candidate.nailEdits === "object" &&
        candidate.nailEdits !== null &&
        !Array.isArray(candidate.nailEdits) &&
        Object.entries(candidate.nailEdits as Record<string, unknown>).every(([position, edit]) =>
          NAIL_POSITIONS.some((item) => item.value === position) &&
          typeof edit === "object" &&
          edit !== null &&
          NAIL_CUSTOM_COLORS.some(
            (item) => item.value === (edit as Record<string, unknown>).color
          ) &&
          NAIL_DECORATIONS.some(
            (item) => item.value === (edit as Record<string, unknown>).decoration
          )
        )))
  );
}

export function describeNailCustomization(customization: NailCustomization): string {
  const shape = NAIL_SHAPES.find((item) => item.value === customization.shape)?.label ?? customization.shape;
  const color = NAIL_CUSTOM_COLORS.find((item) => item.value === customization.color)?.label ?? customization.color;
  const finish = NAIL_FINISHES.find((item) => item.value === customization.finish)?.label ?? customization.finish;
  const decoration = NAIL_DECORATIONS.find((item) => item.value === customization.decoration)?.label ?? customization.decoration;
  const summary: string[] = [shape, color, finish, decoration];
  const individualEdits = NAIL_POSITIONS.flatMap((position) => {
    const edit = customization.nailEdits?.[position.value];
    if (!edit) return [];
    const editColor =
      NAIL_CUSTOM_COLORS.find((item) => item.value === edit.color)?.label ?? edit.color;
    const editDecoration =
      NAIL_DECORATIONS.find((item) => item.value === edit.decoration)?.label ?? edit.decoration;
    return [position.label + ": " + editColor + " / " + editDecoration];
  });

  if (individualEdits.length) {
    summary.push("Individual nails: " + individualEdits.join("; "));
  }
  return summary.join(" · ");
}

export type SavedNailDesignPreview = {
  productId: string;
  customization: NailCustomization;
};

export function isSavedNailDesignPreview(value: unknown): value is SavedNailDesignPreview {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Record<string, unknown>;
  return (
    typeof candidate.productId === "string" &&
    candidate.productId.trim().length > 0 &&
    isNailCustomization(candidate.customization)
  );
}


/** Stable reference for the same product/customization combination. */
export function createNailDesignReferenceId(productId: string, customization: NailCustomization): string {
  const input = JSON.stringify({ productId, customization });
  let hash = 2166136261;
  for (let index = 0; index < input.length; index += 1) {
    hash ^= input.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return "BBM-" + (hash >>> 0).toString(36).toUpperCase().padStart(7, "0").slice(-7);
}

export function describeShareableNailDesign(
  productName: string,
  productId: string,
  customization: NailCustomization
): string {
  return [
    "Beautify by Mansi · Custom nail design",
    "Design: " + productName,
    "Reference: " + createNailDesignReferenceId(productId, customization),
    "Concept: " + describeNailCustomization(customization),
    "Visual concept only — final product options, sizing and price require studio confirmation.",
  ].join("\n");
}


export type SavedNailDesign = SavedNailDesignPreview & {
  id: string;
  name: string;
  createdAt: string;
};

export function isSavedNailDesign(value: unknown): value is SavedNailDesign {
  if (!isSavedNailDesignPreview(value)) return false;
  const candidate = value as Record<string, unknown>;
  return (
    typeof candidate.id === "string" && candidate.id.trim().length > 0 && candidate.id.length <= 96 &&
    typeof candidate.name === "string" && candidate.name.trim().length > 0 && candidate.name.length <= 48 &&
    typeof candidate.createdAt === "string" && candidate.createdAt.length <= 40 && !Number.isNaN(Date.parse(candidate.createdAt))
  );
}

export function isSavedNailDesignCollection(value: unknown): value is SavedNailDesign[] {
  return Array.isArray(value) && value.length <= 20 && value.every(isSavedNailDesign);
}


/** Merge local and account galleries by stable design reference, newest copy first. */
export function mergeSavedNailDesignCollections(
  localDesigns: SavedNailDesign[],
  cloudDesigns: SavedNailDesign[]
): SavedNailDesign[] {
  const byReference = new Map<string, SavedNailDesign>();
  const add = (design: SavedNailDesign) => {
    const reference = createNailDesignReferenceId(design.productId, design.customization);
    const previous = byReference.get(reference);
    if (!previous || Date.parse(design.createdAt) >= Date.parse(previous.createdAt)) {
      byReference.set(reference, design);
    }
  };

  cloudDesigns.forEach(add);
  localDesigns.forEach(add);
  return Array.from(byReference.values())
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
    .slice(0, 20);
}
