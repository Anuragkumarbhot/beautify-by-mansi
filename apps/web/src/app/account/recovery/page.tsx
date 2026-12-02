"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import styles from "@/components/virtual-store.module.css";

export default function CustomerPasswordRecoveryPage() {
  const router = useRouter();
  const [checking, setChecking] = useState(true);
  const [authorized, setAuthorized] = useState(false);
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    let active = true;
    fetch("/api/customer-account", { cache: "no-store" })
      .then(async (response) => response.ok ? response.json() : null)
      .then((payload) => {
        if (!active) return;
        setAuthorized(Boolean(payload?.user?.id));
        if (!payload?.user?.id) setMessage("This password reset link is invalid or has expired. Request a new link from the virtual store.");
      })
      .catch(() => {
        if (active) setMessage("We could not verify this recovery session. Request a new reset link.");
      })
      .finally(() => {
        if (active) setChecking(false);
      });
    return () => { active = false; };
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");
    if (password !== confirmPassword) {
      setMessage("The passwords do not match.");
      return;
    }
    if (password.length < 8) {
      setMessage("Use at least 8 characters for your new password.");
      return;
    }
    setBusy(true);
    try {
      const response = await fetch("/api/customer-account", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "update_password", password }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.error || "PASSWORD_UPDATE_FAILED");
      setMessage("Password updated. Returning to your saved design gallery…");
      router.replace("/virtual-store?account=password_updated");
    } catch {
      setMessage("The password could not be updated. Request a fresh reset link and try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className={styles.page}>
      <section className={styles.cloudAccountPanel} style={{ maxWidth: 560, margin: "48px auto", padding: 24 }}>
        <p className={styles.eyebrow}>BEAUTIFY BY MANSI · CUSTOMER ACCOUNT</p>
        <h1 style={{ margin: 0, color: "#603b4b", fontFamily: "Georgia,serif", fontWeight: 400 }}>Reset your password</h1>
        {checking ? (
          <p className={styles.cloudAccountStatus} role="status">Checking your secure recovery link…</p>
        ) : authorized ? (
          <form className={styles.cloudAccountForm} onSubmit={submit}>
            <p>Choose a new password for your Beautify by Mansi account.</p>
            <label>
              New password
              <input type="password" autoComplete="new-password" minLength={8} maxLength={72} required value={password} onChange={(event) => setPassword(event.target.value)} />
            </label>
            <label>
              Confirm new password
              <input type="password" autoComplete="new-password" minLength={8} maxLength={72} required value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} />
            </label>
            <div className={styles.cloudAccountActions}>
              <button type="submit" disabled={busy}>{busy ? "Updating…" : "Update password"}</button>
              <Link href="/virtual-store">Cancel</Link>
            </div>
          </form>
        ) : (
          <p className={styles.cloudAccountStatus} role="status">{message}</p>
        )}
        {message && authorized && <p className={styles.cloudAccountStatus} role="status">{message}</p>}
        <Link href="/virtual-store">Return to the virtual store</Link>
      </section>
    </main>
  );
}
