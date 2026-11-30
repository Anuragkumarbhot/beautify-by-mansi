import test from "node:test";
import assert from "node:assert/strict";
import { extractConfiguredModels } from "../scripts/validate-3d-assets.mjs";

test("extracts product IDs and only explicitly configured 3D models", () => {
  const source = [
    "export const products = [",
    '  { id: "rose-french", slug: "rose-french", model3d: "/models/rose-french.glb" },',
    '  { id: "soft-nude", slug: "soft-nude" },',
    "];",
  ].join("\n");

  assert.deepEqual(extractConfiguredModels(source), {
    productIds: ["rose-french", "soft-nude"],
    models: [{ productId: "rose-french", publicPath: "/models/rose-french.glb" }],
  });
});

test("rejects a computed model path", () => {
  const source = [
    'const modelPath = "/models/rose-french.glb";',
    "export const products = [",
    '  { id: "rose-french", model3d: modelPath },',
    "];",
  ].join("\n");

  assert.throws(
    () => extractConfiguredModels(source),
    /non-literal model3d value/
  );
});

test("rejects a malformed TypeScript catalogue", () => {
  assert.throws(
    () => extractConfiguredModels("export const products = ["),
    /could not be parsed/
  );
});
