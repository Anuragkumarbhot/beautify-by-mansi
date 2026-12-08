"use client";

import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import { useCart } from "@/features/cart/cart-context";
import { formatPrice, type Product } from "@/features/catalogue/products";

const standardSizes = ["XS", "S", "M", "L", "XL"] as const;
const customSize = "Custom sizing / size kit";

export function ProductDetail({ product }: { product: Product }) {
  const { addItem } = useCart();
  const [size, setSize] = useState("");
  const [sizingNotes, setSizingNotes] = useState("");
  const [message, setMessage] = useState("");

  function selectSize(value: string) {
    setSize(value);
    setMessage("");
  }

  function handleAdd() {
    if (!size) {
      setMessage("Choose a size or request a size kit before adding this design to your bag.");
      return;
    }
    if (size === customSize && !sizingNotes.trim()) {
      setMessage("Add your measurements or write “Please send a sizing kit” to continue.");
      return;
    }

    addItem({
      productId: product.id,
      slug: product.slug,
      name: product.name,
      price: product.price,
      image: product.image,
      size,
      sizingNotes: sizingNotes.trim() || undefined,
    });
    setMessage("Added to your bag. Your selected fit details will be included with the order enquiry.");
  }

  return (
    <main className="detail-page">
      <nav className="detail-breadcrumbs" aria-label="Breadcrumb">
        <Link href="/shop">The nail wardrobe</Link>
        <span aria-hidden="true">/</span>
        <span aria-current="page">{product.name}</span>
      </nav>

      <div className="detail-layout">
        <div className="detail-visual">
          <div className="detail-image">
            <Image
              src={product.image}
              alt={product.name + " press-on nail design"}
              fill
              priority
              sizes="(max-width: 760px) 100vw, 55vw"
            />
            <span className="detail-image-tag">{product.tag}</span>
          </div>
          <p className="detail-image-caption">BEAUTIFY BY MANSI <span>·</span> PRESS-ON NAILS</p>
        </div>

        <section className="detail-copy" aria-labelledby="product-title">
          <p className="detail-eyebrow">{product.tag}</p>
          <h1 id="product-title">{product.name}</h1>
          <p className="detail-price">{formatPrice(product.price)}</p>
          <p className="detail-description">{product.description}</p>

          <div className="detail-fit-block">
            <div className="detail-fit-heading">
              <label className="field-label" id="nail-size-label">Choose your nail size</label>
              <span>REQUIRED</span>
            </div>
            <p className="detail-fit-hint" id="size-selection-hint">
              Select a fit profile, or choose custom fit if you need help matching your measurements.
            </p>

            <div className="detail-size-options" role="group" aria-labelledby="nail-size-label">
              {standardSizes.map((option) => (
                <button
                  key={option}
                  className={"detail-size-option" + (size === option ? " is-selected" : "")}
                  type="button"
                  aria-pressed={size === option}
                  onClick={() => selectSize(option)}
                >
                  {option}
                </button>
              ))}
            </div>

            <button
              className={"detail-custom-size" + (size === customSize ? " is-selected" : "")}
              type="button"
              aria-pressed={size === customSize}
              onClick={() => selectSize(customSize)}
            >
              <span>
                <strong>Size kit / custom fit</strong>
                <small>Request a sizing kit or share your measurements</small>
              </span>
              <span className="detail-custom-arrow" aria-hidden="true">↗</span>
            </button>

            <p className="detail-fit-footnote">
              XS–XL are fit labels, not universal millimetre measurements. The studio will confirm the fit before finalising your order.
            </p>

            <details className="detail-size-guide">
              <summary>How to measure your nails</summary>
              <ol>
                <li>Measure the widest part of each natural nail, from sidewall to sidewall.</li>
                <li>Use a flexible tape, or press a narrow strip of paper across the nail and mark both edges.</li>
                <li>Lay the paper flat and measure the marked width in millimetres.</li>
                <li>Record all ten nails separately, keeping left and right hands labelled.</li>
              </ol>
              <p>Measure each nail rather than assuming the same size on both hands. Choose the size kit option whenever you are unsure.</p>
            </details>
          </div>

          {size === customSize && (
            <div className="custom-sizing-field">
              <label className="field-label" htmlFor="sizing-notes">Sizing details or size-kit request</label>
              <textarea
                id="sizing-notes"
                className="form-control"
                rows={4}
                maxLength={500}
                value={sizingNotes}
                onChange={(event) => {
                  setSizingNotes(event.target.value);
                  setMessage("");
                }}
                placeholder="Enter all ten nail widths in mm, or write: Please send a sizing kit."
                aria-describedby="sizing-notes-help"
              />
              <p className="field-help" id="sizing-notes-help">
                Add your measurements in millimetres, or simply request a sizing kit. Maximum 500 characters.
              </p>
            </div>
          )}

          <button className="button button-primary add-to-bag" type="button" onClick={handleAdd}>
            Add selected fit to bag
          </button>
          {message && <p className="form-feedback detail-feedback" role="status" aria-live="polite">{message}</p>}

          <div className="detail-order-note">
            <strong>Order enquiry</strong>
            <p>Your bag keeps the selected size and notes. The studio confirms sizing, availability, delivery and final details before the order is completed.</p>
          </div>
          <Link className="text-link back-to-shop" href="/shop">← Continue exploring</Link>
        </section>
      </div>
    </main>
  );
}
