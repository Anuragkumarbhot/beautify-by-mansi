"use client";

import Image from "next/image";
import Link from "next/link";
import { useState, type FormEvent } from "react";
import { StoreHeader } from "@/components/store-header";
import { useCart } from "@/features/cart/cart-context";
import { formatPrice } from "@/features/catalogue/products";
import { describeNailCustomization } from "@/features/catalogue/nail-customization";

export default function CartPage() {
  const { items, subtotal, updateQuantity, removeItem, clearCart } = useCart();
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [fulfilment, setFulfilment] = useState("pickup");
  const [addressLine1, setAddressLine1] = useState("");
  const [addressLine2, setAddressLine2] = useState("");
  const [city, setCity] = useState("");
  const [state, setState] = useState("");
  const [postalCode, setPostalCode] = useState("");
  const [notes, setNotes] = useState("");
  const [feedback, setFeedback] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [orderReference, setOrderReference] = useState("");
  const [idempotencyKey, setIdempotencyKey] = useState("");

  async function submitEnquiry(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;
    if (!items.length) {
      setFeedback("Your bag is empty.");
      return;
    }
    if (fulfilment === "delivery" && (
      addressLine1.trim().length < 5 || !city.trim() || !state.trim() || !/^[0-9]{6}$/.test(postalCode)
    )) {
      setFeedback("Enter your street address, city, state and 6-digit PIN code.");
      return;
    }

    const key = idempotencyKey || crypto.randomUUID();
    setIdempotencyKey(key);
    setSubmitting(true);
    setFeedback("");
    setOrderReference("");
    try {
      const response = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          idempotencyKey: key,
          customerName: name.trim(),
          customerPhone: phone.trim(),
          fulfilmentType: fulfilment === "delivery" ? "delivery" : "studio",
          deliveryAddressLine1: fulfilment === "delivery" ? addressLine1.trim() : "",
          deliveryAddressLine2: fulfilment === "delivery" ? addressLine2.trim() : "",
          deliveryCity: fulfilment === "delivery" ? city.trim() : "",
          deliveryState: fulfilment === "delivery" ? state.trim() : "",
          deliveryPostalCode: fulfilment === "delivery" ? postalCode : "",
          customerNotes: notes.trim(),
          items: items.map(item => ({
            productId: item.productId,
            size: item.size,
            sizingNotes: item.sizingNotes ?? "",
            quantity: item.quantity,
            ...(item.customization ? { customization: item.customization } : {}),
          })),
        }),
      });
      const payload = await response.json().catch(() => ({}));
      if (response.status === 401) {
        setFeedback("Sign in to your customer account before submitting an order. Your bag will remain saved on this device.");
        return;
      }
      if (!response.ok || !payload.order?.reference) {
        throw new Error(payload.error || "ORDER_CREATION_FAILED");
      }
      setOrderReference(payload.order.reference);
      setFeedback("Your order request has been saved. The studio will confirm availability, fulfilment and the final details. No payment has been collected.");
      clearCart();
      setIdempotencyKey(crypto.randomUUID());
    } catch {
      setFeedback("The order could not be saved. Your bag is unchanged; please retry.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <>
      <StoreHeader />
      <main className="cart-page">
        <div className="cart-page-heading">
          <p className="eyebrow">THE BEAUTY EDIT</p>
          <h1>Your bag.</h1>
          <p>Review your designs and submit an order request to the studio.</p>
        </div>

        {orderReference ? (
          <section className="empty-cart">
            <p className="eyebrow">ORDER REQUEST SAVED</p>
            <h2>Your order is now in the studio queue.</h2>
            <p>Reference: <strong>{orderReference}</strong></p>
            <p>{feedback}</p>
            <Link className="button button-primary" href="/account/orders">View order history</Link>
            <Link className="button button-secondary" href="/shop">Continue shopping</Link>
          </section>
        ) : !items.length ? (
          <section className="empty-cart">
            <h2>Your bag is waiting for something beautiful.</h2>
            <p>Explore the nail wardrobe and choose a design to get started.</p>
            <Link className="button button-primary" href="/shop">Explore press-on nails</Link>
          </section>
        ) : (
          <div className="cart-layout">
            <section className="cart-items-panel" aria-label="Items in your bag">
              {items.map((item) => (
                <article className="cart-line" key={item.key}>
                  <div className="cart-line-image">
                    <Image src={item.image} alt={item.name} fill sizes="112px" />
                  </div>
                  <div className="cart-line-copy">
                    <h2><Link href={"/shop/" + item.slug}>{item.name}</Link></h2>
                    <p>Size: {item.size}</p>
                    {item.sizingNotes && <p>Sizing note: {item.sizingNotes}</p>}
                    {item.customization && <p>Custom design concept: {describeNailCustomization(item.customization)}</p>}
                    <strong>{formatPrice(item.price)}</strong>
                    <div className="quantity-control">
                      <button type="button" aria-label={"Decrease quantity of " + item.name} onClick={() => updateQuantity(item.key, Math.max(1, item.quantity - 1))}>−</button>
                      <span>{item.quantity}</span>
                      <button type="button" aria-label={"Increase quantity of " + item.name} onClick={() => updateQuantity(item.key, item.quantity + 1)}>+</button>
                      <button className="remove-link" type="button" onClick={() => removeItem(item.key)}>Remove</button>
                    </div>
                  </div>
                  <strong className="line-total">{formatPrice(item.price * item.quantity)}</strong>
                </article>
              ))}
              <button className="clear-cart" type="button" onClick={clearCart}>Clear bag</button>
            </section>

            <aside className="checkout-panel">
              <div className="summary-row"><span>Subtotal</span><strong>{formatPrice(subtotal)}</strong></div>
              <p className="checkout-disclaimer">Order requests are saved to your account. The studio confirms availability, delivery charges and final details. No online payment is collected.</p>
              <form className="enquiry-form" onSubmit={submitEnquiry}>
                <h2>Customer order</h2>
                <label className="field-label" htmlFor="customer-name">Your name</label>
                <input id="customer-name" className="form-control" autoComplete="name" required value={name} onChange={(event) => setName(event.target.value)} />
                <label className="field-label" htmlFor="customer-phone">WhatsApp number</label>
                <input id="customer-phone" className="form-control" type="tel" inputMode="numeric" pattern="[6-9][0-9]{9}" maxLength={10} autoComplete="tel-national" placeholder="10-digit mobile number" required value={phone} onChange={(event) => setPhone(event.target.value.replace(/\D/g, "").slice(0, 10))} />
                <label className="field-label" htmlFor="fulfilment">Fulfilment preference</label>
                <select id="fulfilment" className="form-control" value={fulfilment} onChange={(event) => setFulfilment(event.target.value)}>
                  <option value="pickup">Studio pickup</option>
                  <option value="delivery">Home delivery</option>
                </select>
                {fulfilment === "delivery" && (
                  <>
                    <label className="field-label" htmlFor="delivery-address-line1">Address line 1</label>
                    <input id="delivery-address-line1" className="form-control" autoComplete="address-line1" maxLength={160} required value={addressLine1} onChange={(event) => setAddressLine1(event.target.value)} placeholder="House / flat, street, area" />
                    <label className="field-label" htmlFor="delivery-address-line2">Address line 2 (optional)</label>
                    <input id="delivery-address-line2" className="form-control" autoComplete="address-line2" maxLength={160} value={addressLine2} onChange={(event) => setAddressLine2(event.target.value)} placeholder="Landmark, apartment, etc." />
                    <label className="field-label" htmlFor="delivery-city">City</label>
                    <input id="delivery-city" className="form-control" autoComplete="address-level2" maxLength={80} required value={city} onChange={(event) => setCity(event.target.value)} />
                    <label className="field-label" htmlFor="delivery-state">State</label>
                    <input id="delivery-state" className="form-control" autoComplete="address-level1" maxLength={80} required value={state} onChange={(event) => setState(event.target.value)} />
                    <label className="field-label" htmlFor="delivery-postal-code">PIN code</label>
                    <input id="delivery-postal-code" className="form-control" autoComplete="postal-code" inputMode="numeric" pattern="[0-9]{6}" maxLength={6} minLength={6} required value={postalCode} onChange={(event) => setPostalCode(event.target.value.replace(/\D/g, "").slice(0, 6))} placeholder="6-digit Indian PIN code" />
                  </>
                )}
                <label className="field-label" htmlFor="order-notes">Additional notes (optional)</label>
                <textarea id="order-notes" className="form-control" rows={2} value={notes} onChange={(event) => setNotes(event.target.value)} />
                <button className="button button-primary submit-enquiry" type="submit" disabled={submitting}>{submitting ? "Saving order…" : "Submit order request"}</button>
                {feedback && <p className="form-feedback" role="status">{feedback}</p>}
                {feedback.includes("Sign in to your customer account") && <Link className="button button-secondary" href="/virtual-store">Sign in to continue</Link>}
                {orderReference && <p className="form-feedback" role="status">Order reference: <strong>{orderReference}</strong> · <Link href="/account/orders">View order history</Link></p>}
              </form>
            </aside>
          </div>
        )}
      </main>
    </>
  );
}
