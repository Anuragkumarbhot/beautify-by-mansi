"use client";

import dynamic from "next/dynamic";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent } from "react";
import { useCart } from "@/features/cart/cart-context";
import {
  formatPrice,
  products,
  type Product,
  type ProductCategory,
} from "@/features/catalogue/products";
import {
  DEFAULT_NAIL_CUSTOMIZATION,
  NAIL_CUSTOM_COLORS,
  NAIL_DECORATIONS,
  NAIL_FINISHES,
  NAIL_SHAPES,
  type NailCustomization,
} from "@/features/catalogue/nail-customization";
import styles from "./virtual-store.module.css";

type Nail3DViewerProps = {
  productId: string;
  productName: string;
  category: ProductCategory;
  image: string;
  model3d?: string;
  customization?: NailCustomization;
};

const Nail3DViewer = dynamic(
  () => import("./nail-3d-viewer").then((module) => module.Nail3DViewer),
  {
    ssr: false,
    loading: () => (
      <div className={styles.viewerLoading} role="status">
        Preparing interactive 3D preview…
      </div>
    ),
  }
);

function DeferredNail3DViewer(props: Nail3DViewerProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const [shouldLoad, setShouldLoad] = useState(false);

  useEffect(() => {
    if (shouldLoad) return;

    const host = hostRef.current;
    if (!host) return;

    if (typeof IntersectionObserver === "undefined") {
      setShouldLoad(true);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setShouldLoad(true);
          observer.disconnect();
        }
      },
      { rootMargin: "180px 0px", threshold: 0 }
    );

    observer.observe(host);
    return () => observer.disconnect();
  }, [shouldLoad]);

  return (
    <div ref={hostRef} className={styles.deferredViewerHost}>
      {shouldLoad ? (
        <Nail3DViewer {...props} />
      ) : (
        <div className={styles.viewerLoading} role="status">
          Interactive 3D preview loads as you reach this section
        </div>
      )}
    </div>
  );
}

type Filter = "all" | ProductCategory;

const filters: { value: Filter; label: string }[] = [
  { value: "all", label: "All designs" },
  { value: "minimal", label: "Minimal" },
  { value: "glam", label: "Glam" },
  { value: "bridal", label: "Bridal" },
];

const nailSizes = ["XS", "S", "M", "L", "XL", "Custom sizing / size kit"];

export function VirtualStore() {
  const { addItem } = useCart();
  const [filter, setFilter] = useState<Filter>("all");
  const [selectedId, setSelectedId] = useState(products[0]?.id ?? "");
  const [rotation, setRotation] = useState(0);
  const [tilt, setTilt] = useState(0);
  const [zoom, setZoom] = useState(0.96);
  const dragRef = useRef<{ x: number; y: number } | null>(null);
  const [size, setSize] = useState("");
  const [sizingNotes, setSizingNotes] = useState("");
  const [feedback, setFeedback] = useState("");
  const [customization, setCustomization] = useState<NailCustomization>(DEFAULT_NAIL_CUSTOMIZATION);
  const [customizationEnabled, setCustomizationEnabled] = useState(false);

  const visibleProducts = products.filter(
    (product) => filter === "all" || product.category === filter
  );
  const selectedProduct: Product =
    visibleProducts.find((product) => product.id === selectedId) ??
    visibleProducts[0] ??
    products[0];

  function handlePointerDown(event: ReactPointerEvent<HTMLDivElement>) {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    if ((event.target as HTMLElement).closest("button, a, input, select, textarea")) return;
    dragRef.current = { x: event.clientX, y: event.clientY };
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function handlePointerMove(event: ReactPointerEvent<HTMLDivElement>) {
    if (!dragRef.current) return;
    const deltaX = event.clientX - dragRef.current.x;
    const deltaY = event.clientY - dragRef.current.y;
    dragRef.current = { x: event.clientX, y: event.clientY };
    setRotation((value) => Math.max(-38, Math.min(38, value + deltaX * 0.42)));
    setTilt((value) => Math.max(-9, Math.min(9, value - deltaY * 0.18)));
  }

  function handlePointerEnd() {
    dragRef.current = null;
  }

  function resetCamera() {
    setRotation(0);
    setTilt(0);
    setZoom(0.96);
  }

  function selectProduct(product: Product) {
    setSelectedId(product.id);
    setSize("");
    setSizingNotes("");
    setFeedback("");
  }

  function handleAddToBag() {
    if (!size) {
      setFeedback("Choose a nail size before adding this design to your bag.");
      return;
    }
    if (size === "Custom sizing / size kit" && !sizingNotes.trim()) {
      setFeedback("Add a sizing note or request a size kit before continuing.");
      return;
    }

    addItem({
      productId: selectedProduct.id,
      slug: selectedProduct.slug,
      name: selectedProduct.name,
      price: selectedProduct.price,
      image: selectedProduct.image,
      size,
      sizingNotes: sizingNotes.trim() || undefined,
      customization: customizationEnabled ? customization : undefined,
    });
    setFeedback(selectedProduct.name + " has been added to your bag.");
  }

  return (
    <main className={styles.page}>
      <section className={styles.intro}>
        <p className={styles.eyebrow}>BEAUTIFY BY MANSI · DIGITAL FLAGSHIP</p>
        <h1>Step inside the<br /><em>nail boutique.</em></h1>
        <p className={styles.lede}>
          Explore the collection in an interactive showroom with a live 3D nail preview. Select a display
          to discover its design, choose your fit, and add it to your bag.
        </p>
        <div className={styles.introLinks}>
          <Link href="/shop">Browse the standard shop <span aria-hidden="true">↗</span></Link>
          <span>Designed for mobile and desktop</span>
        </div>
      </section>

      <section className={styles.showroomSection} aria-label="Interactive virtual nail showroom">
        <div className={styles.showroomHeading}>
          <div>
            <p className={styles.eyebrow}>THE VIRTUAL SHOWROOM</p>
            <h2>Choose your display.</h2>
          </div>
          <div className={styles.viewControls} aria-label="Showroom camera controls">
            <button type="button" onClick={() => setRotation((value) => Math.max(-38, value - 8))} aria-label="Rotate showroom left">↶</button>
            <button type="button" onClick={() => setZoom((value) => Math.max(0.78, Number((value - 0.08).toFixed(2))))} aria-label="Zoom out">−</button>
            <button type="button" onClick={resetCamera} aria-label="Reset showroom camera">Reset</button>
            <button type="button" onClick={() => setZoom((value) => Math.min(1.2, Number((value + 0.08).toFixed(2))))} aria-label="Zoom in">+</button>
            <button type="button" onClick={() => setRotation((value) => Math.min(38, value + 8))} aria-label="Rotate showroom right">↷</button>
          </div>
        </div>

        <div className={styles.filterBar} aria-label="Filter showroom displays">
          {filters.map((item) => (
            <button
              key={item.value}
              type="button"
              className={filter === item.value ? styles.activeFilter : ""}
              aria-pressed={filter === item.value}
              onClick={() => {
                setFilter(item.value);
                setFeedback("");
                setSize("");
                setSizingNotes("");
              }}
            >
              {item.label}
            </button>
          ))}
          <span>{visibleProducts.length} {visibleProducts.length === 1 ? "design" : "designs"} on display</span>
        </div>

        <div className={styles.sceneFrame}>
          <div
            className={styles.scene}
            style={{
              "--yaw": rotation + "deg",
              "--tilt": tilt + "deg",
              "--zoom": String(zoom),
            } as CSSProperties}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerEnd}
            onPointerCancel={handlePointerEnd}
            onLostPointerCapture={handlePointerEnd}
          >
            <div className={styles.room}>
              <div className={styles.backWall}>
                <div className={styles.wallBrand}>
                  <span>BEAUTIFY</span>
                  <small>by Mansi</small>
                  <i>THE NAIL BOUTIQUE</i>
                </div>
                <div className={styles.wallShelf}>
                  <div className={styles.shelfLabel}>THE SIGNATURE COLLECTION</div>
                  <div className={styles.displayGrid}>
                    {visibleProducts.map((product, index) => (
                      <button
                        key={product.id}
                        type="button"
                        className={
                          product.id === selectedProduct.id
                            ? styles.displayCard + " " + styles.selectedDisplay
                            : styles.displayCard
                        }
                        onClick={() => selectProduct(product)}
                        aria-pressed={product.id === selectedProduct.id}
                        aria-label={"View " + product.name + ", " + formatPrice(product.price)}
                      >
                        <span className={styles.displayImage}>
                          <Image
                            src={product.image}
                            alt=""
                            fill
                            sizes="(max-width: 680px) 34vw, 150px"
                          />
                          <span className={styles.displayNumber}>{String(index + 1).padStart(2, "0")}</span>
                        </span>
                        <span className={styles.displayName}>{product.name}</span>
                        <span className={styles.displayPrice}>{formatPrice(product.price)}</span>
                      </button>
                    ))}
                  </div>
                </div>
                <div className={styles.wallPlinth} aria-hidden="true" />
              </div>

              <div className={styles.leftWall} aria-hidden="true">
                <span className={styles.wallSconce} />
                <span className={styles.wallArt}>B<br />M</span>
              </div>
              <div className={styles.rightWall} aria-hidden="true">
                <span className={styles.wallSconce} />
                <span className={styles.rightWallText}>BEAUTY<br />IN EVERY<br />DETAIL</span>
              </div>
              <div className={styles.floor} aria-hidden="true">
                <span className={styles.floorInlay} />
              </div>
              <div className={styles.centerIsland} aria-hidden="true">
                <span className={styles.islandTop} />
                <span className={styles.islandFront}>BEAUTIFY <i>by Mansi</i></span>
              </div>
              <div className={styles.sceneCaption}>
                <span>01 — THE PRESS-ON COLLECTION</span>
                <span>SELECT A PRODUCT TO EXPLORE</span>
              </div>
            </div>
          </div>
          <div className={styles.sceneHint}>
            <span className={styles.liveDot} />
            Interactive showroom
            <span>Drag to look around · Use + / − to zoom · Tap a product to inspect it</span>
          </div>
        </div>

        <div className={styles.productPanel} aria-live="polite">
          <div className={styles.selectedImage}>
            <DeferredNail3DViewer
              productId={selectedProduct.id}
              productName={selectedProduct.name}
              category={selectedProduct.category}
              image={selectedProduct.image}
              model3d={selectedProduct.model3d}
              customization={customizationEnabled ? customization : undefined}
            />
          </div>
          <div className={styles.productInfo}>
            <p className={styles.eyebrow}>{selectedProduct.tag}</p>
            <h3>{selectedProduct.name}</h3>
            <p className={styles.productDescription}>{selectedProduct.description}</p>
            <fieldset className={styles.customizer}>
              <legend>Try the 3D design customizer</legend>
              <p className={styles.customizerNote}>
                Select any option to activate a visual concept. Custom settings are saved with your enquiry but are not yet confirmed product options.
              </p>
              <div className={styles.customizerGrid}>
                <label>
                  Nail shape
                  <select
                    value={customization.shape}
                    onChange={(event) => {
                      setCustomizationEnabled(true);
                      setCustomization((current) => ({
                        ...current,
                        shape: event.target.value as NailCustomization["shape"],
                      }));
                    }}
                  >
                    {NAIL_SHAPES.map((option) => (
                      <option key={option.value} value={option.value}>{option.label}</option>
                    ))}
                  </select>
                </label>
                <label>
                  Base colour
                  <select
                    value={customization.color}
                    onChange={(event) => {
                      setCustomizationEnabled(true);
                      setCustomization((current) => ({
                        ...current,
                        color: event.target.value as NailCustomization["color"],
                      }));
                    }}
                  >
                    {NAIL_CUSTOM_COLORS.map((option) => (
                      <option key={option.value} value={option.value}>{option.label}</option>
                    ))}
                  </select>
                </label>
                <label>
                  Finish
                  <select
                    value={customization.finish}
                    onChange={(event) => {
                      setCustomizationEnabled(true);
                      setCustomization((current) => ({
                        ...current,
                        finish: event.target.value as NailCustomization["finish"],
                      }));
                    }}
                  >
                    {NAIL_FINISHES.map((option) => (
                      <option key={option.value} value={option.value}>{option.label}</option>
                    ))}
                  </select>
                </label>
                <label>
                  Decoration
                  <select
                    value={customization.decoration}
                    onChange={(event) => {
                      setCustomizationEnabled(true);
                      setCustomization((current) => ({
                        ...current,
                        decoration: event.target.value as NailCustomization["decoration"],
                      }));
                    }}
                  >
                    {NAIL_DECORATIONS.map((option) => (
                      <option key={option.value} value={option.value}>{option.label}</option>
                    ))}
                  </select>
                </label>
              </div>
              <button
                className={styles.customizerReset}
                type="button"
                onClick={() => {
                  setCustomization(DEFAULT_NAIL_CUSTOMIZATION);
                  setCustomizationEnabled(false);
                }}
              >
                Reset design
              </button>
            </fieldset>
            <strong className={styles.productPrice}>{formatPrice(selectedProduct.price)}</strong>
            <label className={styles.fieldLabel} htmlFor="virtual-nail-size">Choose your nail size</label>
            <select
              id="virtual-nail-size"
              value={size}
              onChange={(event) => {
                setSize(event.target.value);
                setFeedback("");
              }}
            >
              <option value="">Select a size</option>
              {nailSizes.map((nailSize) => (
                <option key={nailSize} value={nailSize}>{nailSize}</option>
              ))}
            </select>
            {size === "Custom sizing / size kit" && (
              <label className={styles.fieldLabel} htmlFor="virtual-sizing-notes">
                Sizing details
                <textarea
                  id="virtual-sizing-notes"
                  value={sizingNotes}
                  onChange={(event) => {
                    setSizingNotes(event.target.value);
                    setFeedback("");
                  }}
                  placeholder="Request a size kit or share your measurements."
                  rows={3}
                />
              </label>
            )}
            <div className={styles.productActions}>
              <button type="button" onClick={handleAddToBag}>Add to bag</button>
              <Link href={"/shop/" + selectedProduct.slug}>Full product details ↗</Link>
            </div>
            {feedback && <p className={styles.feedback} role="status">{feedback}</p>}
            <p className={styles.finePrint}>
              The studio confirms final sizing, availability, delivery and price before accepting an order.
            </p>
          </div>
        </div>
      </section>
      <p className={styles.footerNote}>BEAUTY, THOUGHTFULLY CREATED. <span>© {new Date().getFullYear()} BEAUTIFY BY MANSI</span></p>
    </main>
  );
}
