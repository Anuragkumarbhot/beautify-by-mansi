import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import ts from "typescript";

const source = await readFile(
  new URL("../apps/web/src/features/catalogue/nail-customization.ts", import.meta.url),
  "utf8"
);
const compiled = ts.transpileModule(source, {
  compilerOptions: {
    module: ts.ModuleKind.ESNext,
    target: ts.ScriptTarget.ES2020,
  },
}).outputText;
const moduleUrl = "data:text/javascript;base64," + Buffer.from(compiled).toString("base64");
const customizationModule = await import(moduleUrl);

test("default nail customization is a valid supported configuration", () => {
  assert.equal(
    customizationModule.isNailCustomization(customizationModule.DEFAULT_NAIL_CUSTOMIZATION),
    true
  );
});

test("validates shape, colour, finish and decoration against supported options", () => {
  assert.equal(
    customizationModule.isNailCustomization({
      shape: "coffin",
      color: "#641c37",
      finish: "chrome",
      decoration: "pearls",
    }),
    true
  );

  assert.equal(
    customizationModule.isNailCustomization({
      shape: "stiletto",
      color: "#641c37",
      finish: "chrome",
      decoration: "pearls",
    }),
    false
  );
  assert.equal(
    customizationModule.isNailCustomization({
      shape: "square",
      color: "#123456",
      finish: "gloss",
      decoration: "none",
    }),
    false
  );
  assert.equal(
    customizationModule.isNailCustomization({
      shape: "almond",
      color: "#d9a7a0",
      finish: "glitter",
      decoration: "none",
    }),
    false
  );
  assert.equal(
    customizationModule.isNailCustomization({
      shape: "almond",
      color: "#d9a7a0",
      finish: "gloss",
      decoration: "charms",
    }),
    false
  );
});

test("validates per-nail colour and decoration overrides", () => {
  assert.equal(
    customizationModule.isNailCustomization({
      shape: "coffin",
      color: "#d9a7a0",
      finish: "gloss",
      decoration: "none",
      nailEdits: {
        little: { color: "#a51f43", decoration: "pearls" },
        middle: { color: "#c49a55", decoration: "gold-lines" },
      },
    }),
    true
  );

  assert.equal(
    customizationModule.isNailCustomization({
      shape: "coffin",
      color: "#d9a7a0",
      finish: "gloss",
      decoration: "none",
      nailEdits: {
        unknown: { color: "#a51f43", decoration: "pearls" },
      },
    }),
    false
  );

  assert.equal(
    customizationModule.isNailCustomization({
      shape: "coffin",
      color: "#d9a7a0",
      finish: "gloss",
      decoration: "none",
      nailEdits: {
        thumb: { color: "#123456", decoration: "pearls" },
      },
    }),
    false
  );

  assert.equal(
    customizationModule.isNailCustomization({
      shape: "coffin",
      color: "#d9a7a0",
      finish: "gloss",
      decoration: "none",
      nailEdits: {
        ring: { color: "#a51f43", decoration: "charms" },
      },
    }),
    false
  );
});

test("includes individual nail instructions in the saved design summary", () => {
  assert.equal(
    customizationModule.describeNailCustomization({
      shape: "almond",
      color: "#d9a7a0",
      finish: "gloss",
      decoration: "none",
      nailEdits: {
        little: { color: "#a51f43", decoration: "pearls" },
      },
    }),
    "Almond · Blush rose · Gloss · No extra art · Individual nails: Pinky: Cherry red / Pearl accents"
  );
});

test("validates saved per-product design previews", () => {
  const validPreview = {
    productId: "rose-french",
    customization: {
      shape: "square",
      color: "#d9a7a0",
      finish: "gloss",
      decoration: "none",
      nailEdits: {
        thumb: { color: "#641c37", decoration: "gold-lines" },
      },
    },
  };

  assert.equal(customizationModule.isSavedNailDesignPreview(validPreview), true);
  assert.equal(
    customizationModule.isSavedNailDesignPreview({
      productId: "",
      customization: validPreview.customization,
    }),
    false
  );
  assert.equal(
    customizationModule.isSavedNailDesignPreview({
      productId: "rose-french",
      customization: { ...validPreview.customization, nailEdits: { unknown: {} } },
    }),
    false
  );
  assert.equal(customizationModule.isSavedNailDesignPreview(null), false);
});

test("nail position map covers the five fingers in render order", () => {
  assert.deepEqual(
    customizationModule.NAIL_POSITIONS.map((item) => [item.value, item.index]),
    [
      ["little", 0],
      ["ring", 1],
      ["middle", 2],
      ["index", 3],
      ["thumb", 4],
    ]
  );
});

test("creates a customer-readable customization summary", () => {
  assert.equal(
    customizationModule.describeNailCustomization({
      shape: "almond",
      color: "#d9a7a0",
      finish: "gloss",
      decoration: "none",
    }),
    "Almond · Blush rose · Gloss · No extra art"
  );
});


test("creates a stable design reference for identical product customizations", () => {
  const design = { shape: "almond", color: "#d9a7a0", finish: "gloss", decoration: "none" };
  const first = customizationModule.createNailDesignReferenceId("rose-french", design);
  assert.match(first, /^BBM-[A-Z0-9]{7}$/);
  assert.equal(customizationModule.createNailDesignReferenceId("rose-french", design), first);
  assert.notEqual(customizationModule.createNailDesignReferenceId("velvet-wine", design), first);
});

test("creates a shareable design summary with a reference and concept disclaimer", () => {
  const summary = customizationModule.describeShareableNailDesign("Rose French", "rose-french", {
    shape: "almond", color: "#d9a7a0", finish: "gloss", decoration: "none",
  });
  assert.match(summary, /Beautify by Mansi/);
  assert.match(summary, /Design: Rose French/);
  assert.match(summary, /Reference: BBM-/);
  assert.match(summary, /Almond · Blush rose · Gloss · No extra art/);
  assert.match(summary, /Visual concept only/);
});


test("validates gallery records and rejects malformed collection entries", () => {
  const saved = {
    id: "BBM-1234567-abc",
    name: "Bridal set",
    productId: "rose-french",
    customization: { shape: "almond", color: "#d9a7a0", finish: "gloss", decoration: "none" },
    createdAt: "2026-12-01T12:00:00.000Z",
  };
  assert.equal(customizationModule.isSavedNailDesign(saved), true);
  assert.equal(customizationModule.isSavedNailDesignCollection([saved]), true);
  assert.equal(customizationModule.isSavedNailDesignCollection([]), true);
  assert.equal(customizationModule.isSavedNailDesignCollection([saved, { ...saved, name: "" }]), false);
  assert.equal(customizationModule.isSavedNailDesignCollection(Array(21).fill(saved)), false);
});
