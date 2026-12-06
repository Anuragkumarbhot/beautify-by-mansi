export type ShipmentReadinessData = {
  fulfilment_type: string;
  customer_name: string;
  customer_phone: string;
  delivery_address_line1: string;
  delivery_city: string;
  delivery_state: string;
  delivery_postal_code: string;
  delivery_country: string;
  parcel_weight_grams: number | null;
  parcel_length_cm: number | string | null;
  parcel_width_cm: number | string | null;
  parcel_height_cm: number | string | null;
};

function isText(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

/** Shared physical-data gate used by manual shipping readiness and dispatch. */
export function getShipmentDataBlockers(order: ShipmentReadinessData): string[] {
  const blockers: string[] = [];
  if (order.fulfilment_type !== "delivery") blockers.push("This order is not a home-delivery order.");
  if (!isText(order.customer_name)) blockers.push("Recipient name is missing.");
  const phoneDigits = typeof order.customer_phone === "string"
    ? order.customer_phone.replace(/[^0-9]/g, "")
    : "";
  if (phoneDigits.length < 10 || phoneDigits.length > 15) {
    blockers.push("A valid recipient phone number is missing.");
  }
  if (!isText(order.delivery_address_line1) || order.delivery_address_line1.trim().length < 5) {
    blockers.push("Address line 1 is missing or too short.");
  }
  if (!isText(order.delivery_city)) blockers.push("City is missing.");
  if (!isText(order.delivery_state)) blockers.push("State is missing.");
  if (!/^[0-9]{6}$/.test(order.delivery_postal_code || "")) {
    blockers.push("A valid six-digit Indian PIN code is missing.");
  }
  if (order.delivery_country !== "India") blockers.push("Destination country must be India.");

  const weight = order.parcel_weight_grams;
  if (!Number.isInteger(weight) || (weight ?? 0) < 1 || (weight ?? 0) > 30000) {
    blockers.push("Packed parcel weight has not been recorded or is outside the accepted range.");
  }
  const dimensions = [
    order.parcel_length_cm,
    order.parcel_width_cm,
    order.parcel_height_cm,
  ].map(value => value === null ? Number.NaN : Number(value));
  if (dimensions.some(value =>
    !Number.isFinite(value) || value < 1 || value > 120 || Math.round(value * 100) !== value * 100
  )) {
    blockers.push("All three packed outer dimensions must be recorded between 1 and 120 cm.");
  }
  return blockers;
}
