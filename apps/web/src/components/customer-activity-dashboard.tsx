"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import styles from "./customer-account.module.css";

type BookingItem = {
  service_name_snapshot: string;
  duration_snapshot_minutes: number;
  unit_price_snapshot_amount: number | null;
  currency: string;
};

type AccountBooking = {
  id: string;
  reference: string;
  event_type: string;
  location_type: "studio" | "home";
  starts_at: string;
  ends_at: string;
  status: "confirmed" | "cancelled" | "completed" | "no_show";
  payment_status: string;
  created_at: string;
  updated_at: string;
  appointment_booking_items?: BookingItem[];
};

type GuestBooking = {
  reference: string;
  eventType: string;
  startsAt: string;
  endsAt: string;
  status: "confirmed" | "cancelled" | "completed" | "no_show";
  locationType: "studio" | "home";
  services?: { name: string; durationMinutes: number }[];
};

type ActivityPayload = { bookings: AccountBooking[] };

const statusLabels: Record<AccountBooking["status"], string> = {
  confirmed: "Confirmed",
  cancelled: "Cancelled",
  completed: "Completed",
  no_show: "No-show",
};

function formatDate(value: string) {
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(new Date(value));
}

function formatTime(value: string) {
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(value));
}

function formatAmount(value: number | null, currency = "INR") {
  if (value === null || !Number.isFinite(value)) return "To be confirmed";
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency,
    maximumFractionDigits: 0,
  }).format(value);
}

export function CustomerActivityDashboard() {
  const [bookings, setBookings] = useState<AccountBooking[]>([]);
  const [guestBooking, setGuestBooking] = useState<GuestBooking | null>(null);
  const [loading, setLoading] = useState(true);
  const [signedIn, setSignedIn] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    const activityRequest = fetch("/api/customer-activity", { cache: "no-store" })
      .then(async response => {
        if (response.status === 401) return { kind: "signed_out" as const };
        if (!response.ok) throw new Error("ACTIVITY_LOAD_FAILED");
        return { kind: "signed_in" as const, payload: await response.json() as ActivityPayload };
      });
    const guestRequest = fetch("/api/guest-booking", { cache: "no-store" })
      .then(async response => response.ok ? await response.json() : null)
      .catch(() => null);

    Promise.allSettled([activityRequest, guestRequest]).then(([activityResult, guestResult]) => {
      if (!active) return;
      if (activityResult.status === "fulfilled") {
        if (activityResult.value.kind === "signed_in") {
          setSignedIn(true);
          const rows = activityResult.value.payload?.bookings;
          setBookings(Array.isArray(rows) ? rows : []);
        }
      } else {
        setError("Account appointment activity could not be loaded. Try again later.");
      }
      if (guestResult.status === "fulfilled") {
        const possibleGuest = guestResult.value?.booking as GuestBooking | undefined;
        if (possibleGuest && typeof possibleGuest.reference === "string") {
          setGuestBooking(possibleGuest);
        }
      }
      setLoading(false);
    });
    return () => { active = false; };
  }, []);

  const mergedBookings = useMemo(() => {
    const result = [...bookings];
    if (guestBooking && !result.some(item => item.reference === guestBooking.reference)) {
      result.unshift({
        id: "guest-" + guestBooking.reference,
        reference: guestBooking.reference,
        event_type: guestBooking.eventType,
        location_type: guestBooking.locationType,
        starts_at: guestBooking.startsAt,
        ends_at: guestBooking.endsAt,
        status: guestBooking.status,
        payment_status: "not_required",
        created_at: guestBooking.startsAt,
        updated_at: guestBooking.startsAt,
        appointment_booking_items: (guestBooking.services ?? []).map(service => ({
          service_name_snapshot: service.name,
          duration_snapshot_minutes: service.durationMinutes,
          unit_price_snapshot_amount: null,
          currency: "INR",
        })),
      });
    }
    return result.sort((a, b) => Date.parse(b.starts_at) - Date.parse(a.starts_at));
  }, [bookings, guestBooking]);

  const upcoming = mergedBookings.filter(item =>
    item.status === "confirmed" && Date.parse(item.starts_at) >= Date.now()
  );
  const past = mergedBookings.filter(item => !upcoming.includes(item));

  if (loading) {
    return <section className={styles.dashboard}><p className={styles.status} role="status">Loading appointment activity…</p></section>;
  }

  if (!signedIn) {
    return (
      <section className={styles.dashboard}>
        <p className={styles.eyebrow}>CUSTOMER ACTIVITY</p>
        <h1>Your appointments,<br /><em>in one place.</em></h1>
        <p className={styles.lede}>Sign in to see appointments linked to your account. A guest booking can also be viewed on the same browser where it was created.</p>
        {guestBooking && (
          <article className={styles.activityCard}>
            <p className={styles.eyebrow}>GUEST APPOINTMENT · THIS BROWSER</p>
            <h2>{guestBooking.reference}</h2>
            <p>{formatDate(guestBooking.startsAt)} · {formatTime(guestBooking.startsAt)}</p>
            <p>Status: <strong>{statusLabels[guestBooking.status]}</strong></p>
            <Link href="/booking/manage" className={styles.textLink}>Manage this appointment ↗</Link>
          </article>
        )}
        {error && <p className={styles.status} role="alert">{error}</p>}
        <Link href="/virtual-store" className={styles.primaryLink}>Sign in through the virtual store</Link>
      </section>
    );
  }

  return (
    <section className={styles.dashboard}>
      <div className={styles.hero}>
        <div>
          <p className={styles.eyebrow}>BEAUTIFY BY MANSI · CUSTOMER ACTIVITY</p>
          <h1>Your appointments,<br /><em>at a glance.</em></h1>
          <p className={styles.lede}>Review account-linked appointments and their latest recorded status.</p>
        </div>
        <div className={styles.accountCard}>
          <span className={styles.cardLabel}>APPOINTMENTS</span>
          <strong>{mergedBookings.length} recorded</strong>
          <span className={styles.userId}>{upcoming.length} upcoming · {past.length} past or inactive</span>
        </div>
      </div>

      <section className={styles.panel}>
        <p className={styles.eyebrow}>UPCOMING</p>
        <h2>Next appointments</h2>
        {upcoming.length ? (
          <div className={styles.activityList}>
            {upcoming.map(item => (
              <article className={styles.activityCard} key={item.reference}>
                <div className={styles.activityTop}>
                  <strong>{item.reference}</strong>
                  <span className={styles.statusConfirmed}>Confirmed</span>
                </div>
                <h3>{item.event_type}</h3>
                <p>{formatDate(item.starts_at)} · {formatTime(item.starts_at)}–{formatTime(item.ends_at)}</p>
                <p>{item.location_type === "studio" ? "Studio appointment" : "Home service"}</p>
                <ul>{(item.appointment_booking_items ?? []).map((service, index) => (
                  <li key={service.service_name_snapshot + index}>
                    {service.service_name_snapshot} · {service.duration_snapshot_minutes} min · {formatAmount(service.unit_price_snapshot_amount)}
                  </li>
                ))}</ul>
                {guestBooking?.reference === item.reference && <Link href="/booking/manage" className={styles.textLink}>Manage appointment ↗</Link>}
              </article>
            ))}
          </div>
        ) : <p className={styles.note}>No upcoming account-linked appointments were found.</p>}
      </section>

      <section className={styles.panel}>
        <p className={styles.eyebrow}>APPOINTMENT HISTORY</p>
        <h2>Past and inactive</h2>
        {past.length ? (
          <div className={styles.activityList}>
            {past.map(item => (
              <article className={styles.activityCard} key={item.reference}>
                <div className={styles.activityTop}>
                  <strong>{item.reference}</strong>
                  <span className={item.status === "confirmed" ? styles.statusConfirmed : styles.statusInactive}>
                    {statusLabels[item.status]}
                  </span>
                </div>
                <h3>{item.event_type}</h3>
                <p>{formatDate(item.starts_at)} · {formatTime(item.starts_at)}</p>
                <p>{item.location_type === "studio" ? "Studio appointment" : "Home service"}</p>
              </article>
            ))}
          </div>
        ) : <p className={styles.note}>Your past appointment activity will appear here.</p>}
      </section>

      <section className={styles.sectionGrid}>
        <div className={styles.panel}>
          <p className={styles.eyebrow}>ORDER ENQUIRIES</p>
          <h2>Press-on order history</h2>
          <p className={styles.note}>The current cart sends order enquiries to WhatsApp and does not create website order records. This section will become order history after a saved checkout is implemented.</p>
          <Link href="/shop" className={styles.textLink}>Browse the collection ↗</Link>
        </div>
        <div className={styles.panel}>
          <p className={styles.eyebrow}>ACTIVITY UPDATES</p>
          <h2>Notifications</h2>
          <p className={styles.note}>This page displays the latest recorded appointment status. Email and push notifications are not configured, so no delivery of external alerts is claimed.</p>
        </div>
      </section>

      {guestBooking && !mergedBookings.some(item => item.reference === guestBooking.reference) && (
        <p className={styles.status}>A separate guest appointment is available on this browser: {guestBooking.reference}. <Link href="/booking/manage">Manage it</Link></p>
      )}
      {error && <p className={styles.status} role="alert">{error}</p>}
      <Link href="/account" className={styles.textLink}>Back to account ↗</Link>
    </section>
  );
}
