import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import ts from "typescript";

const source = await readFile(
  new URL("../apps/web/src/lib/shipping/adapter.ts", import.meta.url),
  "utf8"
);
const compiled = ts.transpileModule(source, {
  compilerOptions: {
    module: ts.ModuleKind.ESNext,
    target: ts.ScriptTarget.ES2022,
  },
}).outputText;
const moduleUrl = "data:text/javascript;base64," + Buffer.from(compiled).toString("base64");
const shipping = await import(moduleUrl);

const validInput = () => ({
  orderId: "b6c2c7c6-2ee6-4f9f-a6a8-84f30e5a8f41",
  orderReference: "BBM-ORD-2026-001",
  idempotencyKey: "bbm-order:b6c2c7c6-2ee6-4f9f-a6a8-84f30e5a8f41",
  recipient: {
    name: "Test Customer",
    phone: "+919876543210",
    addressLine1: "12 Model Town",
    addressLine2: "Near Main Market",
    city: "Ludhiana",
    state: "Punjab",
    postalCode: "141002",
    countryCode: "IN",
  },
  parcel: {
    weightGrams: 450,
    lengthCm: 18,
    widthCm: 12,
    heightCm: 5.5,
  },
});

function fakeAdapter(overrides = {}) {
  const calls = [];
  const adapter = {
    provider: "test-carrier",
    async createShipment(input) {
      calls.push(input);
      return {
        provider: "test-carrier",
        providerShipmentId: "test-shipment-001",
        trackingReference: "TEST-AWB-001",
        trackingUrl: "https://tracking.example.test/TEST-AWB-001",
        labelUrl: "https://labels.example.test/test-shipment-001.pdf",
        privateDebug: "must-not-escape",
        ...overrides,
      };
    },
  };
  return { adapter, calls };
}

test("shipping gateway fails closed when no provider adapter is injected", async () => {
  const gateway = shipping.createShippingGateway();
  await assert.rejects(
    gateway.createShipment(validInput()),
    error => error.code === "SHIPPING_INTEGRATION_DISABLED"
  );
});

test("shipping gateway validates destination and packed parcel before calling an adapter", async () => {
  const { adapter, calls } = fakeAdapter();
  const gateway = shipping.createShippingGateway(adapter);
  const input = validInput();
  input.recipient.postalCode = "14100";

  await assert.rejects(
    gateway.createShipment(input),
    error => error.code === "INVALID_SHIPPING_REQUEST"
  );
  assert.equal(calls.length, 0);
});

test("shipping gateway validates the idempotency key before calling an adapter", async () => {
  const { adapter, calls } = fakeAdapter();
  const gateway = shipping.createShippingGateway(adapter);
  const input = validInput();
  input.idempotencyKey = " ";

  await assert.rejects(
    gateway.createShipment(input),
    error => error.code === "INVALID_SHIPPING_REQUEST"
  );
  assert.equal(calls.length, 0);
});

test("shipping gateway forwards the idempotency key and returns canonical provider data", async () => {
  const { adapter, calls } = fakeAdapter();
  const gateway = shipping.createShippingGateway(adapter);
  const input = validInput();
  const result = await gateway.createShipment(input);

  assert.equal(calls.length, 1);
  assert.equal(calls[0].idempotencyKey, input.idempotencyKey);
  assert.equal(result.provider, "test-carrier");
  assert.equal(result.providerShipmentId, "test-shipment-001");
  assert.equal(result.trackingReference, "TEST-AWB-001");
  assert.equal("privateDebug" in result, false);
});

test("shipping gateway rejects non-HTTPS provider links", async () => {
  const { adapter } = fakeAdapter({ trackingUrl: "http://tracking.example.test/awb" });
  const gateway = shipping.createShippingGateway(adapter);

  await assert.rejects(
    gateway.createShipment(validInput()),
    error => error.code === "INVALID_SHIPPING_PROVIDER_RESPONSE"
  );
});

test("shipping gateway rejects provider response that does not match its adapter", async () => {
  const { adapter } = fakeAdapter({ provider: "another-carrier" });
  const gateway = shipping.createShippingGateway(adapter);

  await assert.rejects(
    gateway.createShipment(validInput()),
    error => error.code === "INVALID_SHIPPING_PROVIDER_RESPONSE"
  );
});

test("shipping adapter contract contains no carrier endpoint, fetch call or live credentials", async () => {
  assert.doesNotMatch(source, /fetch\s*\(/);
  assert.doesNotMatch(source, /https?:\/\//);
  assert.doesNotMatch(source, /SHIPROCKET_API|SHIPROCKET_TOKEN|API_KEY\s*=/);
});
