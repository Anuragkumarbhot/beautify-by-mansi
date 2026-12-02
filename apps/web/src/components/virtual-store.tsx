"use client";

import dynamic from "next/dynamic";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent, type FormEvent } from "react";
import { useCart } from "@/features/cart/cart-context";
import {
  formatPrice,
  products,
  type Product,
  type ProductCategory,
} from "@/features/catalogue/products";
import {
  DEFAULT_NAIL_CUSTOMIZATION,
  createNailDesignReferenceId,
  describeShareableNailDesign,
  describeNailCustomization,
  isSavedNailDesignPreview,
  isSavedNailDesignCollection,
  mergeSavedNailDesignCollections,
  NAIL_CUSTOM_COLORS,
  NAIL_DECORATIONS,
  NAIL_FINISHES,
  NAIL_POSITIONS,
  NAIL_SHAPES,
  type NailCustomization,
  type NailEdit,
  type NailPosition,
  type SavedNailDesignPreview,
  type SavedNailDesign,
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
const SAVED_DESIGN_KEY = "beautify-by-mansi-v2-saved-nail-preview";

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
  const [selectedNailPosition, setSelectedNailPosition] = useState<NailPosition>("little");
  const [savedDesigns, setSavedDesigns] = useState<SavedNailDesign[]>([]);
  const [customerUser, setCustomerUser] = useState<{ id: string; email?: string } | null>(null);
  const [customerEmail, setCustomerEmail] = useState("");
  const [customerPassword, setCustomerPassword] = useState("");
  const [accountMode, setAccountMode] = useState<"sign_in" | "sign_up" | "recover">("sign_in");
  const [accountBusy, setAccountBusy] = useState(false);
  const [cloudStatus, setCloudStatus] = useState("");
  const selectedNailEdit = customization.nailEdits?.[selectedNailPosition];
  const selectedNailColor = selectedNailEdit?.color ?? customization.color;
  const selectedNailDecoration = selectedNailEdit?.decoration ?? customization.decoration;
  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(SAVED_DESIGN_KEY);
      if (!raw) return;
      const parsed: unknown = JSON.parse(raw);
      if (isSavedNailDesignCollection(parsed)) {
        setSavedDesigns(parsed);
      } else if (isSavedNailDesignPreview(parsed)) {
        // Migrate the earlier single-preview format into the gallery.
        const migrated: SavedNailDesign = {
          ...parsed,
          id: "legacy-" + parsed.productId,
          name: "My " + parsed.productId + " design",
          createdAt: new Date().toISOString(),
        };
        setSavedDesigns([migrated]);
        window.localStorage.setItem(SAVED_DESIGN_KEY, JSON.stringify([migrated]));
      }
    } catch {
      // A saved preview is optional; malformed storage must not block the showroom.
    }
  }, []);

  useEffect(() => {
    let active = true;
    fetch("/api/customer-account", { cache: "no-store" })
      .then(async (response) => response.ok ? response.json() : null)
      .then((payload) => {
        if (active && payload?.user && typeof payload.user.id === "string") {
          setCustomerUser({ id: payload.user.id, email: payload.user.email });
          void syncCustomerGallery(true);
        }
      })
      .catch(() => {
        // The virtual store remains usable when cloud account services are not configured.
      });
    return () => { active = false; };
  }, []);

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
    setCustomization(DEFAULT_NAIL_CUSTOMIZATION);
    setCustomizationEnabled(false);
    setSelectedNailPosition("little");
    setSize("");
    setSizingNotes("");
    setFeedback("");
  }

  function updateSelectedNail(patch: Partial<NailEdit>) {
    setCustomizationEnabled(true);
    setCustomization((current) => {
      const existing = current.nailEdits?.[selectedNailPosition];
      return {
        ...current,
        nailEdits: {
          ...current.nailEdits,
          [selectedNailPosition]: {
            color: existing?.color ?? current.color,
            decoration: existing?.decoration ?? current.decoration,
            ...patch,
          },
        },
      };
    });
  }

  function persistSavedDesigns(nextDesigns: SavedNailDesign[]) {
    window.localStorage.setItem(SAVED_DESIGN_KEY, JSON.stringify(nextDesigns));
    setSavedDesigns(nextDesigns);
    if (customerUser) {
      void fetch("/api/customer-designs", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ designs: nextDesigns }),
      }).then((response) => {
        setCloudStatus(response.ok
          ? "Your saved gallery is synced to your account."
          : "Saved on this device. Cloud sync needs another try.");
      }).catch(() => setCloudStatus("Saved on this device. Cloud sync needs another try."));
    }
  }

  function saveDesignPreview() {
    const reference = createNailDesignReferenceId(selectedProduct.id, customization);
    const snapshot: SavedNailDesign = {
      id: reference + "-" + Date.now().toString(36),
      name: selectedProduct.name + " design",
      productId: selectedProduct.id,
      customization,
      createdAt: new Date().toISOString(),
    };
    try {
      persistSavedDesigns([snapshot, ...savedDesigns].slice(0, 20));
      setCustomizationEnabled(true);
      setFeedback("Design saved to your gallery on this device.");
    } catch {
      setFeedback("This device could not save the design. You can still share its details.");
    }
  }

  function loadSavedDesignPreview(design: SavedNailDesign) {
    const product = products.find((item) => item.id === design.productId);
    if (!product) {
      setFeedback("This saved design refers to a product that is no longer available.");
      return;
    }
    setFilter("all");
    setSelectedId(product.id);
    setCustomization(design.customization);
    setCustomizationEnabled(true);
    setSelectedNailPosition("little");
    setFeedback("Loaded " + design.name + " into the design studio.");
  }

  function renameSavedDesign(design: SavedNailDesign) {
    const nextName = window.prompt("Name this design", design.name)?.trim();
    if (!nextName) return;
    try {
      persistSavedDesigns(savedDesigns.map((item) => item.id === design.id ? { ...item, name: nextName.slice(0, 48) } : item));
      setFeedback("Design name updated.");
    } catch {
      setFeedback("Could not update this design name on this device.");
    }
  }

  function deleteSavedDesign(design: SavedNailDesign) {
    if (!window.confirm("Delete \"" + design.name + "\" from your saved gallery?")) return;
    try {
      persistSavedDesigns(savedDesigns.filter((item) => item.id !== design.id));
      setFeedback("Design removed from your gallery.");
    } catch {
      setFeedback("Could not update the saved gallery on this device.");
    }
  }


  async function syncCustomerGallery(force = false) {
    if (!customerUser && !force) return;
    setAccountBusy(true);
    setCloudStatus("Merging this device's gallery with your account…");
    try {
      const response = await fetch("/api/customer-designs", { cache: "no-store" });
      if (!response.ok) throw new Error("CLOUD_GALLERY_READ_FAILED");
      const payload: unknown = await response.json();
      const cloudDesigns = payload && typeof payload === "object" &&
        isSavedNailDesignCollection((payload as { designs?: unknown }).designs)
        ? (payload as { designs: SavedNailDesign[] }).designs
        : [];
      const localRaw = window.localStorage.getItem(SAVED_DESIGN_KEY);
      let localDesigns: SavedNailDesign[] = [];
      if (localRaw) {
        try {
          const parsed: unknown = JSON.parse(localRaw);
          if (isSavedNailDesignCollection(parsed)) localDesigns = parsed;
        } catch {
          localDesigns = [];
        }
      }
      const merged = mergeSavedNailDesignCollections(localDesigns, cloudDesigns);
      const saveResponse = await fetch("/api/customer-designs", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ designs: merged }),
      });
      if (!saveResponse.ok) throw new Error("CLOUD_GALLERY_WRITE_FAILED");
      window.localStorage.setItem(SAVED_DESIGN_KEY, JSON.stringify(merged));
      setSavedDesigns(merged);
      setCloudStatus("Synced " + merged.length + " design" + (merged.length === 1 ? "" : "s") + " across this device and your account.");
    } catch {
      setCloudStatus("Cloud sync is unavailable. Your device gallery is unchanged.");
    } finally {
      setAccountBusy(false);
    }
  }

  async function handleCustomerAccount(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setAccountBusy(true);
    setCloudStatus("");
    try {
      const response = await fetch("/api/customer-account", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: accountMode === "recover" ? "request_recovery" : accountMode,
          email: customerEmail.trim(),
          password: customerPassword,
        }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.error || "ACCOUNT_REQUEST_FAILED");
      if (payload.recoveryEmailSent) {
        setCloudStatus("If an account exists for that email, a password reset link will be sent.");
        setAccountMode("sign_in");
        setCustomerPassword("");
        return;
      }
      if (payload.confirmationRequired) {
        setCloudStatus("Check your email to confirm the account, then sign in here.");
        setAccountMode("sign_in");
        setCustomerPassword("");
        return;
      }
      if (!payload.user || typeof payload.user.id !== "string") {
        throw new Error("ACCOUNT_SESSION_MISSING");
      }
      setCustomerUser({ id: payload.user.id, email: payload.user.email });
      setCustomerPassword("");
      await syncCustomerGallery(true);
    } catch (error) {
      setCloudStatus(error instanceof Error && error.message === "SUPABASE_NOT_CONFIGURED"
        ? "Cloud accounts are not configured for this deployment."
        : "Could not complete that account request. Check your details and try again.");
    } finally {
      setAccountBusy(false);
    }
  }

  async function handleCustomerSignOut() {
    setAccountBusy(true);
    try {
      await fetch("/api/customer-account", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "sign_out" }),
      });
      setCustomerUser(null);
      setCloudStatus("Signed out. Your device gallery remains available here.");
    } catch {
      setCloudStatus("Sign-out could not be confirmed. Please try again.");
    } finally {
      setAccountBusy(false);
    }
  }

  async function shareDesignDetails() {
    const shareText = describeShareableNailDesign(
      selectedProduct.name,
      selectedProduct.id,
      customization
    );
    try {
      if (typeof navigator.share === "function") {
        await navigator.share({ title: "Beautify by Mansi · Nail design", text: shareText });
        setFeedback("Design details shared.");
        return;
      }
      if (!navigator.clipboard?.writeText) throw new Error("Clipboard unavailable");
      await navigator.clipboard.writeText(shareText);
      setFeedback("Design details copied. You can paste them into a message.");
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError") return;
      setFeedback("Sharing is unavailable in this browser. Try the preview export instead.");
    }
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
              <section className={styles.perNailEditor} aria-label="Individual nail editor">
                <div className={styles.perNailHeading}>
                  <strong>Individual nail editor</strong>
                  <span>Choose a nail, then set its colour and decoration.</span>
                </div>
                <div className={styles.nailSelector} aria-label="Choose a nail to edit">
                  {NAIL_POSITIONS.map((position) => (
                    <button
                      key={position.value}
                      type="button"
                      className={selectedNailPosition === position.value ? styles.activeNail : ""}
                      aria-pressed={selectedNailPosition === position.value}
                      onClick={() => setSelectedNailPosition(position.value)}
                    >
                      {position.label}
                    </button>
                  ))}
                </div>
                <p className={styles.selectedNailLabel}>
                  Editing: {NAIL_POSITIONS.find((position) => position.value === selectedNailPosition)?.label}
                </p>
                <div className={styles.customizerGrid}>
                  <label>
                    Selected nail colour
                    <select
                      value={selectedNailColor}
                      onChange={(event) => updateSelectedNail({
                        color: event.target.value as NailCustomization["color"],
                      })}
                    >
                      {NAIL_CUSTOM_COLORS.map((option) => (
                        <option key={option.value} value={option.value}>{option.label}</option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Selected nail decoration
                    <select
                      value={selectedNailDecoration}
                      onChange={(event) => updateSelectedNail({
                        decoration: event.target.value as NailCustomization["decoration"],
                      })}
                    >
                      {NAIL_DECORATIONS.map((option) => (
                        <option key={option.value} value={option.value}>{option.label}</option>
                      ))}
                    </select>
                  </label>
                </div>
              </section>
              <div className={styles.shareDesignPanel}>
                <strong>Share your design</strong>
                <p>Reference: {createNailDesignReferenceId(selectedProduct.id, customization)}</p>
                <p>{describeNailCustomization(customization)}</p>
                <button className={styles.customizerSave} type="button" onClick={shareDesignDetails}>
                  Share design details
                </button>
              </div>
              <div className={styles.savedDesignActions}>
                <button className={styles.customizerSave} type="button" onClick={saveDesignPreview}>
                  Save to design gallery
                </button>
              </div>
              <button
                className={styles.customizerReset}
                type="button"
                onClick={() => {
                  setCustomization(DEFAULT_NAIL_CUSTOMIZATION);
                  setCustomizationEnabled(false);
                  setSelectedNailPosition("little");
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

        <section className={styles.designGallery} aria-labelledby="saved-design-gallery-title">
          <div className={styles.galleryHeading}>
            <div>
              <p className={styles.eyebrow}>YOUR PERSONAL COLLECTION</p>
              <h2 id="saved-design-gallery-title">Saved design gallery</h2>
            </div>
            <span>{savedDesigns.length} / 20 saved</span>
          </div>
          <div className={styles.cloudAccountPanel}>
            {customerUser ? (
              <div className={styles.cloudAccountSignedIn}>
                <p>Signed in{customerUser.email ? " as " + customerUser.email : ""}. Your device gallery is kept separately until you sync it.</p>
                <div className={styles.cloudAccountActions}>
                  <button type="button" disabled={accountBusy} onClick={() => void syncCustomerGallery()}>
                    {accountBusy ? "Syncing…" : "Sync local + cloud gallery"}
                  </button>
                  <button type="button" disabled={accountBusy} onClick={() => void handleCustomerSignOut()}>Sign out</button>
                </div>
              </div>
            ) : (
              <form className={styles.cloudAccountForm} onSubmit={handleCustomerAccount}>
                <div>
                  <strong>Keep your designs across devices</strong>
                  <p>Create an account or sign in to sync your saved gallery securely.</p>
                </div>
                <label>
                  Email
                  <input type="email" autoComplete="email" required maxLength={254} value={customerEmail} onChange={(event) => setCustomerEmail(event.target.value)} />
                </label>
                {accountMode !== "recover" && (
                  <label>
                    Password
                    <input type="password" autoComplete={accountMode === "sign_up" ? "new-password" : "current-password"} required minLength={6} maxLength={72} value={customerPassword} onChange={(event) => setCustomerPassword(event.target.value)} />
                  </label>
                )}
                <div className={styles.cloudAccountActions}>
                  <button type="submit" disabled={accountBusy}>
                    {accountBusy ? "Please wait…" : accountMode === "sign_up" ? "Create account" : accountMode === "recover" ? "Send reset link" : "Sign in"}
                  </button>
                  {accountMode === "sign_in" && (
                    <button type="button" disabled={accountBusy} onClick={() => setAccountMode("sign_up")}>Create an account</button>
                  )}
                  {accountMode === "sign_up" && (
                    <button type="button" disabled={accountBusy} onClick={() => setAccountMode("sign_in")}>I already have an account</button>
                  )}
                  {accountMode === "sign_in" && (
                    <button type="button" disabled={accountBusy} onClick={() => setAccountMode("recover")}>Forgot password?</button>
                  )}
                  {accountMode === "recover" && (
                    <button type="button" disabled={accountBusy} onClick={() => setAccountMode("sign_in")}>Back to sign in</button>
                  )}
                </div>
              </form>
            )}
            {cloudStatus && <p className={styles.cloudAccountStatus} role="status">{cloudStatus}</p>}
          </div>
          {savedDesigns.length === 0 ? (
            <p className={styles.galleryEmpty}>Your gallery is empty. Save a custom nail design to keep it here on this device.</p>
          ) : (
            <div className={styles.galleryGrid}>
              {savedDesigns.map((design) => {
                const product = products.find((item) => item.id === design.productId);
                if (!product) return null;
                return (
                  <article className={styles.galleryCard} key={design.id}>
                    <div className={styles.galleryImage}>
                      <Image src={product.image} alt="" fill sizes="(max-width: 600px) 45vw, 220px" />
                    </div>
                    <div className={styles.galleryCardBody}>
                      <strong>{design.name}</strong>
                      <span>{product.name}</span>
                      <p>{describeNailCustomization(design.customization)}</p>
                      <small>{new Date(design.createdAt).toLocaleDateString()}</small>
                      <div className={styles.galleryActions}>
                        <button type="button" onClick={() => loadSavedDesignPreview(design)}>Open in studio</button>
                        <button type="button" onClick={() => renameSavedDesign(design)}>Rename</button>
                        <button type="button" onClick={() => deleteSavedDesign(design)}>Delete</button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
            <p className={styles.footerNote}>BEAUTY, THOUGHTFULLY CREATED. <span>© {new Date().getFullYear()} BEAUTIFY BY MANSI</span></p>
    </main>
  );
}
