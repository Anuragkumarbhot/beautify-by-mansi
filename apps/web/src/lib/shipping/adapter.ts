/**
 * Provider-neutral shipping boundary.
 *
 * This module deliberately contains no network client, credentials, provider
 * endpoint, or production adapter. A live carrier adapter must be implemented
 * only after its current API contract has been verified.
 */

export type ShippingBookingInput = {
  orderId: string;
  orderReference: string;
  idempotencyKey: string;
  recipient: {
    name: string;
    phone: string;
    addressLine1: string;
    addressLine2?: string;
    city: string;
    state: string;
    postalCode: string;
    countryCode: "IN";
  };
  parcel: {
    weightGrams: number;
    lengthCm: number;
    widthCm: number;
    heightCm: number;
  };
};

export type ShippingShipmentResult = {
  provider: string;
  providerShipmentId: string;
  trackingReference?: string;
  trackingUrl?: string;
  labelUrl?: string;
};

/**
 * Implementations must forward idempotencyKey to the carrier when the verified
 * provider API supports it, and must never fabricate tracking or label data.
 */
export interface ShippingProviderAdapter {
  readonly provider: string;
  createShipment(input: ShippingBookingInput): Promise<ShippingShipmentResult>;
}

export class ShippingIntegrationDisabledError extends Error {
  readonly code = "SHIPPING_INTEGRATION_DISABLED";

  constructor() {
    super("Shipping provider integration is not configured.");
    this.name = "ShippingIntegrationDisabledError";
  }
}

export class InvalidShippingRequestError extends Error {
  readonly code = "INVALID_SHIPPING_REQUEST";

  constructor(message: string) {
    super(message);
    this.name = "InvalidShippingRequestError";
  }
}

export class InvalidShippingProviderResponseError extends Error {
  readonly code = "INVALID_SHIPPING_PROVIDER_RESPONSE";

  constructor(message: string) {
    super(message);
    this.name = "InvalidShippingProviderResponseError";
  }
}

function hasText(value: unknown, maxLength: number): value is string {
  return typeof value === "string" && value.trim().length > 0 && value.length <= maxLength;
}

function isHttpsUrl(value: string): boolean {
  try {
    return new URL(value).protocol === "https:";
  } catch {
    return false;
  }
}

function validateInput(input: ShippingBookingInput): void {
  if (!input || !hasText(input.orderId, 80) || !hasText(input.orderReference, 120)) {
    throw new InvalidShippingRequestError("A valid order ID and reference are required.");
  }
  if (!hasText(input.idempotencyKey, 128) || !/^[A-Za-z0-9:_-]+$/.test(input.idempotencyKey)) {
    throw new InvalidShippingRequestError("A stable idempotency key is required.");
  }

  const recipient = input.recipient;
  if (!recipient || !hasText(recipient.name, 120) || !hasText(recipient.phone, 30) ||
      recipient.phone.trim().length < 5 ||
      !hasText(recipient.addressLine1, 250) || recipient.addressLine1.trim().length < 5 ||
      (recipient.addressLine2 !== undefined && recipient.addressLine2.length > 250) ||
      !hasText(recipient.city, 80) || !hasText(recipient.state, 80) ||
      !/^[0-9]{6}$/.test(recipient.postalCode) || recipient.countryCode !== "IN") {
    throw new InvalidShippingRequestError("A complete Indian delivery destination is required.");
  }

  const parcel = input.parcel;
  const dimensions = parcel
    ? [parcel.lengthCm, parcel.widthCm, parcel.heightCm]
    : [];
  if (!parcel || !Number.isInteger(parcel.weightGrams) ||
      parcel.weightGrams < 1 || parcel.weightGrams > 30000 ||
      dimensions.length !== 3 ||
      dimensions.some(value => !Number.isFinite(value) || value < 1 || value > 120 ||
        Math.round(value * 10) !== value * 10)) {
    throw new InvalidShippingRequestError("Valid packed parcel weight and dimensions are required.");
  }
}

function normalizeResult(
  adapter: ShippingProviderAdapter,
  result: ShippingShipmentResult
): ShippingShipmentResult {
  if (!hasText(adapter.provider, 48) || !/^[a-z0-9-]+$/.test(adapter.provider)) {
    throw new InvalidShippingProviderResponseError("The adapter provider identifier is invalid.");
  }
  if (!result || result.provider !== adapter.provider ||
      !hasText(result.providerShipmentId, 120)) {
    throw new InvalidShippingProviderResponseError("The provider shipment reference is missing or inconsistent.");
  }
  if (result.trackingReference !== undefined && !hasText(result.trackingReference, 120)) {
    throw new InvalidShippingProviderResponseError("The tracking reference is invalid.");
  }
  if (result.trackingUrl !== undefined &&
      (!hasText(result.trackingUrl, 500) || !isHttpsUrl(result.trackingUrl))) {
    throw new InvalidShippingProviderResponseError("The tracking URL must use HTTPS.");
  }
  if (result.labelUrl !== undefined &&
      (!hasText(result.labelUrl, 500) || !isHttpsUrl(result.labelUrl))) {
    throw new InvalidShippingProviderResponseError("The label URL must use HTTPS.");
  }

  // Return only the canonical fields. Adapter-specific payloads and secrets
  // are never passed through to application callers.
  return {
    provider: adapter.provider,
    providerShipmentId: result.providerShipmentId,
    ...(result.trackingReference ? { trackingReference: result.trackingReference } : {}),
    ...(result.trackingUrl ? { trackingUrl: result.trackingUrl } : {}),
    ...(result.labelUrl ? { labelUrl: result.labelUrl } : {}),
  };
}

/**
 * Creates a gateway around an explicitly injected provider adapter.
 * No adapter is selected from environment variables or enabled by default.
 */
export function createShippingGateway(adapter: ShippingProviderAdapter | null = null) {
  return {
    async createShipment(input: ShippingBookingInput): Promise<ShippingShipmentResult> {
      validateInput(input);
      if (!adapter) throw new ShippingIntegrationDisabledError();
      const result = await adapter.createShipment(input);
      return normalizeResult(adapter, result);
    },
  };
}
