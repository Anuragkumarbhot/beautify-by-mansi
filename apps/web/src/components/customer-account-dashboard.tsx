"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import {
  describeNailCustomization,
  isSavedNailDesignCollection,
  type SavedNailDesign,
} from "@/features/catalogue/nail-customization";
import styles from "./customer-account.module.css";

const LOCAL_GALLERY_KEY = "beautify-by-mansi-v2-saved-nail-preview";

type AccountUser = {
  id: string;
  email?: string;
  fullName?: string;
};

type AccountResponse = {
  user: AccountUser | null;
};

function escapeCsv(value: string): string {
  return '"' + value.replace(/"/g, '""') + '"';
}

function downloadFile(filename: string, contents: string, mimeType: string) {
  const blob = new Blob([contents], { type: mimeType + ";charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

function readLocalGallery(): SavedNailDesign[] {
  try {
    const raw = window.localStorage.getItem(LOCAL_GALLERY_KEY);
    if (!raw) return [];
    const value: unknown = JSON.parse(raw);
    return isSavedNailDesignCollection(value) ? value : [];
  } catch {
    return [];
  }
}

export function CustomerAccountDashboard() {
  const [user, setUser] = useState<AccountUser | null>(null);
  const [displayName, setDisplayName] = useState("");
  const [localDesigns, setLocalDesigns] = useState<SavedNailDesign[]>([]);
  const [cloudDesigns, setCloudDesigns] = useState<SavedNailDesign[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [cloudAvailable, setCloudAvailable] = useState(true);

  useEffect(() => {
    let active = true;
    setLocalDesigns(readLocalGallery());

    fetch("/api/customer-account", { cache: "no-store" })
      .then(async (response) => response.ok ? response.json() as Promise<AccountResponse> : null)
      .then(async (payload) => {
        if (!active) return;
        if (!payload?.user?.id) {
          setUser(null);
          return;
        }
        setUser(payload.user);
        setDisplayName(payload.user.fullName ?? "");
        const galleryResponse = await fetch("/api/customer-designs", { cache: "no-store" });
        if (!galleryResponse.ok) throw new Error("CLOUD_GALLERY_UNAVAILABLE");
        const galleryPayload: unknown = await galleryResponse.json();
        const designs = galleryPayload && typeof galleryPayload === "object" &&
          isSavedNailDesignCollection((galleryPayload as { designs?: unknown }).designs)
          ? (galleryPayload as { designs: SavedNailDesign[] }).designs
          : [];
        if (active) {
          setCloudDesigns(designs);
          setCloudAvailable(true);
        }
      })
      .catch(() => {
        if (active) {
          setCloudAvailable(false);
          setMessage("Cloud account information could not be loaded. Local exports remain available.");
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => { active = false; };
  }, []);

  async function updateProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!displayName.trim()) {
      setMessage("Enter a name before saving your profile.");
      return;
    }
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch("/api/customer-account", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "update_profile", displayName: displayName.trim() }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok || !payload.user?.id) throw new Error("PROFILE_UPDATE_FAILED");
      setUser(payload.user);
      setDisplayName(payload.user.fullName ?? displayName.trim());
      setMessage("Profile saved to your account.");
    } catch {
      setMessage("Profile could not be saved. Check your session and try again.");
    } finally {
      setBusy(false);
    }
  }

  function exportJson() {
    const exportedAt = new Date().toISOString();
    downloadFile(
      "beautify-by-mansi-account-export.json",
      JSON.stringify({
        exportedAt,
        account: { email: user?.email ?? null, fullName: user?.fullName ?? null },
        localDesigns,
        cloudDesigns,
      }, null, 2),
      "application/json"
    );
    setMessage("Your account profile and available saved-design collections were exported.");
  }

  function exportCsv() {
    const rows = [
      ["source", "design_id", "design_name", "product_id", "created_at", "customization"],
      ...localDesigns.map((item) => [
        "device",
        item.id,
        item.name,
        item.productId,
        item.createdAt,
        describeNailCustomization(item.customization),
      ]),
      ...cloudDesigns.map((item) => [
        "cloud",
        item.id,
        item.name,
        item.productId,
        item.createdAt,
        describeNailCustomization(item.customization),
      ]),
    ];
    downloadFile(
      "beautify-by-mansi-saved-designs.csv",
      rows.map((row) => row.map((cell) => escapeCsv(String(cell))).join(",")).join("\r\n"),
      "text/csv"
    );
    setMessage("Saved designs were exported as CSV.");
  }

  function clearLocalGallery() {
    if (!window.confirm("Remove all saved nail designs from this device? This does not delete your cloud gallery.")) return;
    window.localStorage.removeItem(LOCAL_GALLERY_KEY);
    setLocalDesigns([]);
    setMessage("Saved designs were removed from this device.");
  }

  async function deleteCloudGallery() {
    if (!window.confirm("Permanently delete the saved nail-design gallery from your account? This cannot be undone.")) return;
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch("/api/customer-designs", { method: "DELETE" });
      if (!response.ok) throw new Error("CLOUD_DELETE_FAILED");
      setCloudDesigns([]);
      setMessage("Your account's cloud design gallery was deleted.");
    } catch {
      setMessage("The cloud gallery could not be deleted. Please retry.");
    } finally {
      setBusy(false);
    }
  }

  async function signOut() {
    setBusy(true);
    try {
      const response = await fetch("/api/customer-account", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "sign_out" }),
      });
      if (!response.ok) throw new Error("SIGN_OUT_FAILED");
      setUser(null);
      setCloudDesigns([]);
      setMessage("You are signed out. Your device gallery remains on this browser.");
    } catch {
      setMessage("Sign-out could not be confirmed. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  if (loading) {
    return <section className={styles.dashboard}><p className={styles.status} role="status">Loading your account…</p></section>;
  }

  if (!user) {
    return (
      <section className={styles.dashboard}>
        <p className={styles.eyebrow}>YOUR BEAUTY SPACE</p>
        <h1>Your account,<br /><em>all in one place.</em></h1>
        <p className={styles.lede}>Sign in through the virtual store to manage your profile and private saved-design gallery.</p>
        {message && <p className={styles.status} role="status">{message}</p>}
        <Link className={styles.primaryLink} href="/virtual-store">Sign in or create an account</Link>
        <p className={styles.note}>You can continue using the shop and your device-only gallery without an account.</p>
      </section>
    );
  }

  return (
    <section className={styles.dashboard}>
      <div className={styles.hero}>
        <div>
          <p className={styles.eyebrow}>BEAUTIFY BY MANSI · CUSTOMER SPACE</p>
          <h1>Your account,<br /><em>beautifully organised.</em></h1>
          <p className={styles.lede}>Manage your profile, keep track of saved nail concepts and control the data stored by this account.</p>
        </div>
        <div className={styles.accountCard}>
          <span className={styles.cardLabel}>SIGNED IN AS</span>
          <strong>{user.email || "Customer account"}</strong>
          <span className={styles.userId}>Account ID · {user.id.slice(0, 8)}…</span>
        </div>
      </div>

      <div className={styles.sectionGrid}>
        <section className={styles.panel}>
          <p className={styles.eyebrow}>PROFILE DETAILS</p>
          <h2>Your profile</h2>
          <form className={styles.profileForm} onSubmit={updateProfile}>
            <label>
              Display name
              <input value={displayName} onChange={(event) => setDisplayName(event.target.value)} maxLength={80} placeholder="Your name" required />
            </label>
            <label>
              Email address
              <input value={user.email ?? ""} readOnly />
            </label>
            <button type="submit" disabled={busy}>{busy ? "Saving…" : "Save profile"}</button>
          </form>
          <p className={styles.note}>Your email is managed by the sign-in provider. This screen updates your display name only.</p>
        </section>

        <section className={styles.panel}>
          <p className={styles.eyebrow}>SAVED DESIGN COLLECTIONS</p>
          <h2>Your saved concepts</h2>
          <div className={styles.stats}>
            <div><strong>{localDesigns.length}</strong><span>On this device</span></div>
            <div><strong>{cloudDesigns.length}</strong><span>In your account</span></div>
          </div>
          {!cloudAvailable && <p className={styles.note}>Cloud collection is currently unavailable. The device collection can still be exported.</p>}
          <Link className={styles.textLink} href="/virtual-store">Open the design studio ↗</Link>
          <Link className={styles.textLink} href="/account/activity">View appointment activity ↗</Link>
          <Link className={styles.textLink} href="/account/orders">View order history ↗</Link>
        </section>
      </div>

      <section className={styles.panel}>
        <p className={styles.eyebrow}>YOUR DATA</p>
        <h2>Export and privacy controls</h2>
        <p className={styles.ledeSmall}>Download a copy before removing data. Device and cloud galleries are managed separately.</p>
        <div className={styles.actions}>
          <button type="button" onClick={exportJson}>Export account data (JSON)</button>
          <button type="button" onClick={exportCsv}>Export saved designs (CSV)</button>
          <button type="button" disabled={busy} onClick={clearLocalGallery}>Clear device gallery</button>
          <button type="button" className={styles.danger} disabled={busy || !cloudAvailable} onClick={() => void deleteCloudGallery()}>Delete cloud gallery</button>
          <button type="button" disabled={busy} onClick={() => void signOut()}>Sign out</button>
        </div>
        <p className={styles.note}>These controls delete saved nail-design records only. They do not close your Supabase account or delete orders, bookings or other records.</p>
      </section>

      {message && <p className={styles.status} role="status">{message}</p>}
    </section>
  );
}
