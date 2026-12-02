"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import styles from "./customer-account.module.css";

type OrderItem = {
  productId: string;
  name: string;
  size: string;
  sizingNotes?: string;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
};

type CustomerOrder = {
  id: string;
  reference: string;
  created_at: string;
  items: OrderItem[];
  total: number;
  currency: string;
  fulfilment_type: string;
  order_status: string;
  payment_status: string;
};

const statusStyles: Record<string, string> = {
  New: "statusConfirmed",
  Contacted: "statusConfirmed",
  Confirmed: "statusConfirmed",
  "In Progress": "statusConfirmed",
  Ready: "statusConfirmed",
  Completed: "statusInactive",
  Cancelled: "statusInactive",
};

function money(amount: number, currency = "INR") {
  return new Intl.NumberFormat("en-IN", {
    style: "currency", currency, maximumFractionDigits: 0,
  }).format(amount);
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short",
  }).format(new Date(value));
}

export function CustomerOrdersDashboard() {
  const [orders, setOrders] = useState<CustomerOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [signedOut, setSignedOut] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    fetch("/api/orders", { cache: "no-store" })
      .then(async response => {
        if (response.status === 401) {
          if (active) setSignedOut(true);
          return null;
        }
        if (!response.ok) throw new Error("ORDERS_UNAVAILABLE");
        return response.json();
      })
      .then(payload => {
        if (active && payload) setOrders(Array.isArray(payload.orders) ? payload.orders : []);
      })
      .catch(() => {
        if (active) setError("Order history could not be loaded. Try again later.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, []);

  if (loading) return <section className={styles.dashboard}><p className={styles.status} role="status">Loading your orders…</p></section>;

  if (signedOut) {
    return (
      <section className={styles.dashboard}>
        <p className={styles.eyebrow}>YOUR ORDERS</p>
        <h1>Your order history,<br /><em>in one place.</em></h1>
        <p className={styles.lede}>Sign in to view orders saved to your customer account.</p>
        <Link href="/virtual-store" className={styles.primaryLink}>Sign in to your account</Link>
      </section>
    );
  }

  return (
    <section className={styles.dashboard}>
      <div className={styles.hero}>
        <div>
          <p className={styles.eyebrow}>BEAUTIFY BY MANSI · ORDER HISTORY</p>
          <h1>Your orders,<br /><em>beautifully tracked.</em></h1>
          <p className={styles.lede}>Your saved order requests and latest studio status appear here.</p>
        </div>
        <div className={styles.accountCard}>
          <span className={styles.cardLabel}>SAVED ORDERS</span>
          <strong>{orders.length} orders</strong>
          <span className={styles.userId}>Most recent first</span>
        </div>
      </div>
      {error && <p className={styles.status} role="alert">{error}</p>}
      {orders.length === 0 ? (
        <section className={styles.panel}>
          <h2>No saved orders yet</h2>
          <p className={styles.note}>Orders submitted through website checkout appear here. Your bag is ready when you are.</p>
          <Link href="/shop" className={styles.textLink}>Explore press-on nails ↗</Link>
        </section>
      ) : (
        <div className={styles.activityList}>
          {orders.map(order => (
            <article className={styles.activityCard} key={order.id}>
              <div className={styles.activityTop}>
                <strong>{order.reference}</strong>
                <span className={styles[statusStyles[order.order_status] ?? "statusInactive"]}>{order.order_status}</span>
              </div>
              <p>Placed {formatDate(order.created_at)}</p>
              <ul>{(Array.isArray(order.items) ? order.items : []).map((item,index) => (
                <li key={item.productId + "-" + index}>
                  {item.name} · Size {item.size} · Qty {item.quantity} · {money(item.lineTotal, order.currency)}
                </li>
              ))}</ul>
              <div className={styles.activityTop}>
                <span>{order.fulfilment_type === "delivery" ? "Home delivery" : "Studio pickup"}</span>
                <strong>{money(order.total, order.currency)}</strong>
              </div>
              <p>Payment: {order.payment_status}. No online payment is collected in this workflow.</p>
              {(order.order_status === "New" || order.order_status === "Contacted") && (
                <p className={styles.note}>The studio will confirm availability, fulfilment and final order details.</p>
              )}
            </article>
          ))}
        </div>
      )}
      <Link href="/account" className={styles.textLink}>Back to account ↗</Link>
    </section>
  );
}
