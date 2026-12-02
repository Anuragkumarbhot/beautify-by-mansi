import path from "node:path";
import { fileURLToPath } from "node:url";
import { readFile, stat } from "node:fs/promises";
import ts from "typescript";

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const CATALOGUE_FILE = path.join(REPO_ROOT, "apps/web/src/features/catalogue/products.ts");
const PUBLIC_DIR = path.join(REPO_ROOT, "apps/web/public");
const MODELS_DIR = path.join(PUBLIC_DIR, "models");
const MAX_MODEL_BYTES = 8 * 1024 * 1024;

function propertyValue(objectLiteral, propertyName) {
  const property = objectLiteral.properties.find(
    (item) =>
      ts.isPropertyAssignment(item) &&
      ((ts.isIdentifier(item.name) && item.name.text === propertyName) ||
        (ts.isStringLiteral(item.name) && item.name.text === propertyName))
  );
  return property?.initializer;
}

function readStringLiteral(node, fieldName, productId) {
  if (!node || (!ts.isStringLiteral(node) && !ts.isNoSubstitutionTemplateLiteral(node))) {
    throw new Error(
      'Product "' + productId + '" has a non-literal ' + fieldName + ' value. Use a string literal.'
    );
  }
  return node.text;
}

/** Parse configured product models from the static TypeScript catalogue. */
export function extractConfiguredModels(source, fileName = "products.ts") {
  const sourceFile = ts.createSourceFile(
    fileName,
    source,
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind.TS
  );

  if (sourceFile.parseDiagnostics.length > 0) {
    const details = sourceFile.parseDiagnostics
      .map((diagnostic) =>
        ts.flattenDiagnosticMessageText(diagnostic.messageText, "\n")
      )
      .join("; ");
    throw new Error("Catalogue TypeScript could not be parsed: " + details);
  }

  let productsDeclaration;
  function visit(node) {
    if (
      ts.isVariableDeclaration(node) &&
      ts.isIdentifier(node.name) &&
      node.name.text === "products"
    ) {
      productsDeclaration = node;
    }
    ts.forEachChild(node, visit);
  }
  visit(sourceFile);

  if (!productsDeclaration || !productsDeclaration.initializer ||
      !ts.isArrayLiteralExpression(productsDeclaration.initializer)) {
    throw new Error('Could not find a static products array in the catalogue.');
  }

  const productIds = [];
  const models = [];

  for (const item of productsDeclaration.initializer.elements) {
    if (!ts.isObjectLiteralExpression(item)) continue;

    const rawId = propertyValue(item, "id");
    if (!rawId) continue;
    const productId = readStringLiteral(rawId, "id", "unknown");
    productIds.push(productId);

    const modelNode = propertyValue(item, "model3d");
    if (!modelNode) continue;

    models.push({
      productId,
      publicPath: readStringLiteral(modelNode, "model3d", productId),
    });
  }

  return { productIds, models };
}

async function fileSize(filePath, label) {
  let details;
  try {
    details = await stat(filePath);
  } catch {
    throw new Error(label + " does not exist: " + filePath);
  }
  if (!details.isFile()) {
    throw new Error(label + " is not a regular file: " + filePath);
  }
  return details.size;
}

function resolveModelPath(publicPath) {
  if (
    typeof publicPath !== "string" ||
    !publicPath.startsWith("/models/") ||
    publicPath.includes("\\") ||
    publicPath.includes("%") ||
    publicPath.includes("?") ||
    publicPath.includes("#")
  ) {
    throw new Error(
      'Model path "' + publicPath + '" must be a clean local path under /models/.'
    );
  }

  const resolved = path.resolve(PUBLIC_DIR, "." + publicPath);
  const relative = path.relative(MODELS_DIR, resolved);
  if (!relative || relative.startsWith("..") || path.isAbsolute(relative)) {
    throw new Error('Model path "' + publicPath + '" escapes the models directory.');
  }

  const extension = path.extname(resolved).toLowerCase();
  if (extension !== ".glb" && extension !== ".gltf") {
    throw new Error('Model "' + publicPath + '" must use .glb or .gltf format.');
  }

  return { resolved, extension };
}

async function validateGltfReferences(document, modelFile, productId) {
  const references = [
    ...(Array.isArray(document.buffers) ? document.buffers : []),
    ...(Array.isArray(document.images) ? document.images : []),
  ];
  let totalBytes = 0;
  const modelDirectory = path.dirname(modelFile);

  for (const reference of references) {
    if (!reference || typeof reference.uri !== "string") continue;
    const uri = reference.uri;
    if (uri.startsWith("data:")) continue;

    if (
      uri.startsWith("/") ||
      uri.includes("\\") ||
      uri.includes("?") ||
      uri.includes("#") ||
      /^[a-z][a-z0-9+.-]*:/i.test(uri)
    ) {
      throw new Error(
        'Product "' + productId + '" has a non-local GLTF resource URI: ' + uri
      );
    }

    const resourcePath = path.resolve(modelDirectory, uri);
    const relative = path.relative(MODELS_DIR, resourcePath);
    if (relative.startsWith("..") || path.isAbsolute(relative)) {
      throw new Error(
        'Product "' + productId + '" has a GLTF resource outside /models/: ' + uri
      );
    }

    totalBytes += await fileSize(resourcePath, "GLTF resource");
  }

  return totalBytes;
}

async function validateModel(model) {
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(model.productId)) {
    throw new Error('Invalid catalogue product ID for 3D model: "' + model.productId + '".');
  }

  const { resolved, extension } = resolveModelPath(model.publicPath);
  const modelBytes = await fileSize(resolved, "3D model");
  let totalBytes = modelBytes;

  if (extension === ".glb") {
    const binary = await readFile(resolved);
    if (binary.length < 20 || binary.readUInt32LE(0) !== 0x46546c67) {
      throw new Error('Product "' + model.productId + '" is not a valid GLB container.');
    }
    if (binary.readUInt32LE(4) !== 2) {
      throw new Error('Product "' + model.productId + '" must use GLB version 2.');
    }
    if (binary.readUInt32LE(8) !== binary.length) {
      throw new Error('Product "' + model.productId + '" has an inconsistent GLB file length.');
    }
  } else {
    let document;
    try {
      document = JSON.parse(await readFile(resolved, "utf8"));
    } catch {
      throw new Error('Product "' + model.productId + '" contains invalid GLTF JSON.');
    }
    if (document?.asset?.version !== "2.0") {
      throw new Error('Product "' + model.productId + '" must use glTF 2.0.');
    }
    totalBytes += await validateGltfReferences(document, resolved, model.productId);
  }

  if (totalBytes > MAX_MODEL_BYTES) {
    throw new Error(
      'Product "' + model.productId + '" exceeds the 8 MiB mobile model budget (' +
      (totalBytes / (1024 * 1024)).toFixed(2) + " MiB)."
    );
  }

  return totalBytes;
}

export async function runValidation() {
  const source = await readFile(CATALOGUE_FILE, "utf8");
  const catalogue = extractConfiguredModels(source);
  const uniqueIds = new Set(catalogue.productIds);

  if (uniqueIds.size !== catalogue.productIds.length) {
    throw new Error("The product catalogue contains duplicate product IDs.");
  }

  const configuredIds = new Set();
  let totalBytes = 0;

  for (const model of catalogue.models) {
    if (!uniqueIds.has(model.productId)) {
      throw new Error('3D model references unknown product ID "' + model.productId + '".');
    }
    if (configuredIds.has(model.productId)) {
      throw new Error('Product "' + model.productId + '" has more than one 3D model entry.');
    }
    configuredIds.add(model.productId);
    totalBytes += await validateModel(model);
  }

  if (catalogue.models.length === 0) {
    console.log("3D asset validation passed: no product models configured; illustrative previews remain active.");
  } else {
    console.log(
      "3D asset validation passed: " + catalogue.models.length +
      " product model(s), " + (totalBytes / (1024 * 1024)).toFixed(2) + " MiB total."
    );
  }
}

const invokedPath = process.argv[1] ? path.resolve(process.argv[1]) : "";
if (invokedPath === fileURLToPath(import.meta.url)) {
  runValidation().catch((error) => {
    console.error("3D asset validation failed:", error.message);
    process.exitCode = 1;
  });
}
