const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const read = (name) => fs.readFileSync(path.join(root, name), "utf8");

test("customer booking defaults to home service and marks studio as coming soon", () => {
  const page = read("apps/web/src/app/book/page.tsx");
  assert.match(page, /const locationType = "home" as const/);
  assert.match(page, /Studio appointments are coming soon/);
  assert.doesNotMatch(page, /value="studio"/);
  assert.doesNotMatch(page, /setLocationType/);
});

test("booking page discloses ₹50 per km from PIN 141003 and requires acknowledgement", () => {
  const page = read("apps/web/src/app/book/page.tsx");
  assert.match(page, /₹50\/km/);
  assert.match(page, /141003/);
  assert.match(page, /There is no free-travel allowance/);
  assert.match(page, /travelFeeAcknowledged: true/);
  assert.match(page, /disabled=.*travelFeeAcknowledged/);
});

test("booking API requires the travel policy acknowledgement and rejects studio bookings", () => {
  const route = read("apps/web/src/app/api/bookings/route.ts");
  assert.match(route, /travelFeeAcknowledged: z\.literal\(true\)/);
  assert.match(route, /booking\.locationType !== "home"/);
  assert.match(route, /STUDIO_SERVICE_COMING_SOON/);
  assert.match(route, /Customer acknowledged travel charges of INR 50 per km from starting PIN 141003/);
});

test("availability API rejects studio slots while studio is closed", () => {
  const route = read("apps/web/src/app/api/booking/availability/route.ts");
  assert.match(route, /locationType === "studio"/);
  assert.match(route, /STUDIO_SERVICE_COMING_SOON/);
});

test("home-service policy panels have responsive styling", () => {
  const css = read("apps/web/src/app/storefront-responsive.css");
  assert.match(css, /\.booking-location-summary/);
  assert.match(css, /\.booking-travel-policy/);
  assert.match(css, /\.booking-travel-ack/);
  assert.match(css, /@media \(max-width: 560px\)[\s\S]*\.booking-page/);
});
