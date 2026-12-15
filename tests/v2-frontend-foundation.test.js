const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const read = (file) => fs.readFileSync(path.join(root, file), "utf8");

test("global stylesheet begins with valid CSS, not an undefined token", () => {
  const css = read("apps/web/src/app/globals.css");
  assert.doesNotMatch(css, /^\s*undefined\b/);
});

test("homepage layout classes have dedicated Atelier styles", () => {
  const css = read("apps/web/src/app/atelier-tokens.css");
  for (const selector of [
    ".site-header", ".wordmark", ".hero", ".hero-copy",
    ".hero-actions", ".hero-note", ".services", ".service-grid",
    ".service-card", ".card-index", ".site-footer",
    ".button-primary", ".button-secondary",
  ]) assert.ok(css.includes(selector), "Missing homepage style: " + selector);
});

test("homepage makeup enquiry no longer points to a missing route", () => {
  const page = read("apps/web/src/app/page.tsx");
  assert.doesNotMatch(page, /\/services\/makeup/);
  assert.match(page, /title:\s*"Makeup artistry"[\s\S]*?href:\s*"\/book"/i);
  assert.match(page, /<Link href=\{item\.href\} className="home-card-link">/);
  assert.ok(fs.existsSync(path.join(root, "apps/web/src/app/book/page.tsx")));
});

test("shared storefront navigation includes appointments", () => {
  const header = read("apps/web/src/components/store-header.tsx");
  assert.match(header, /<Link\s+href="\/book"\s+onClick=\{closeMenu\}>\s*Appointments\s*<\/Link>/);
});

test("cart layout and form controls have responsive styles", () => {
  const css = read("apps/web/src/app/atelier-tokens.css");
  for (const selector of [
    ".cart-page", ".cart-layout", ".cart-line", ".cart-items-panel",
    ".checkout-panel", ".enquiry-form", ".cart-page .form-control",
    ".cart-page .submit-enquiry", ".cart-page .form-feedback",
  ]) assert.ok(css.includes(selector), "Missing cart style: " + selector);
  assert.match(css, /@media \(max-width: 680px\)[\s\S]*?\.cart-layout/);
});
