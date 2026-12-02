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

type OrderStatusEvent = {
  id: string;
  status: string;
  event_type: "order_placed" | "status_changed" | "status_snapshot";
  created_at: string;
  read_at: string | null;
};

type CustomerOrder = {
  id: string;
  reference: string;
  created_at: string;
  items: OrderItem[];
  total: number;
  currency: string;
  fulfilment_type: string;
  delivery_address_line1?: string;
  delivery_address_line2?: string;
  delivery_city?: string;
  delivery_state?: string;
  delivery_postal_code?: string;
  delivery_country?: string;
  order_status: string;
  payment_status: string;
  delivery_status?: "not_applicable" | "pending" | "dispatched" | "delivered";
  courier_name?: string;
  tracking_reference?: string;
  tracking_url?: string;
  dispatched_at?: string | null;
  delivered_at?: string | null;
  order_status_events?: OrderStatusEvent[];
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

const statusTitles: Record<string, string> = {
  New: "Order request received",
  Contacted: "Studio has contacted you",
  Confirmed: "Order confirmed",
  "In Progress": "Preparation in progress",
  Ready: "Ready for pickup or dispatch",
  Completed: "Order completed",
  Cancelled: "Order cancelled",
};

const statusDescriptions: Record<string, string> = {
  New: "Your order request has been saved for the studio.",
  Contacted: "The studio has recorded that it contacted you.",
  Confirmed: "The studio has confirmed your order details.",
  "In Progress": "The studio has started preparing your order.",
  Ready: "The studio has marked your order ready.",
  Completed: "The studio has marked this order complete.",
  Cancelled: "The studio has cancelled this order.",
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

function eventTitle(event: OrderStatusEvent) {
  if (event.event_type === "order_placed") return "Order request received";
  if (event.event_type === "status_snapshot") return "Latest status on record";
  return statusTitles[event.status] ?? "Order status updated";
}

function eventDescription(event: OrderStatusEvent) {
  if (event.event_type === "order_placed") return "Your order request was saved to your account.";
  if (event.event_type === "status_snapshot") return "This is the latest status available for this order.";
  return statusDescriptions[event.status] ?? "The studio updated your order status.";
}

export function CustomerOrdersDashboard() {
  const [orders, setOrders] = useState<CustomerOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [signedOut, setSignedOut] = useState(false);
  const [error, setError] = useState("");
  const [markingRead, setMarkingRead] = useState(false);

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

  const unreadCount = orders.reduce((count, order) =>
    count + (order.order_status_events ?? []).filter(event => !event.read_at).length, 0
  );

  async function markAllAsRead() {
    if (unreadCount === 0 || markingRead) return;
    setMarkingRead(true);
    setError("");
    try {
      const response = await fetch("/api/orders/notifications", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "mark_all_read" }),
      });
      if (!response.ok) throw new Error("NOTIFICATIONS_UPDATE_FAILED");
      const readAt = new Date().toISOString();
      setOrders(current => current.map(order => ({
        ...order,
        order_status_events: (order.order_status_events ?? []).map(event =>
          event.read_at ? event : { ...event, read_at: readAt }
        ),
      })));
    } catch {
      setError("Order updates could not be marked as read. Please retry.");
    } finally {
      setMarkingRead(false);
    }
  }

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
          <p className={styles.lede}>Your saved order requests and studio status updates appear here.</p>
        </div>
        <div className={styles.accountCard}>
          <span className={styles.cardLabel}>SAVED ORDERS</span>
          <strong>{orders.length} orders</strong>
          <span className={styles.userId}>Most recent first</span>
        </div>
      </div>
      {unreadCount > 0 && (
        <div className={styles.notificationBar}>
          <p><strong>{unreadCount}</strong> unread order update{unreadCount === 1 ? "" : "s"}</p>
          <button type="button" onClick={() => void markAllAsRead()} disabled={markingRead}>
            {markingRead ? "Updating…" : "Mark all as read"}
          </button>
        </div>
      )}
      {error && <p className={styles.status} role="alert">{error}</p>}
      {orders.length === 0 ? (
        <section className={styles.panel}>
          <h2>No saved orders yet</h2>
          <p className={styles.note}>Orders submitted through website checkout appear here. Your bag is ready when you are.</p>
          <Link href="/shop" className={styles.textLink}>Explore press-on nails ↗</Link>
        </section>
      ) : (
        <div className={styles.activityList}>
          {orders.map(order => {
            const events = Array.isArray(order.order_status_events) ? order.order_status_events : [];
            return (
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
                {order.fulfilment_type==="delivery"&&order.delivery_address_line1&&(
                  <p className={styles.note}>Delivery address: {[order.delivery_address_line1,order.delivery_address_line2,order.delivery_city,order.delivery_state,order.delivery_postal_code,order.delivery_country].filter(Boolean).join(", ")}</p>
                )}
                <p>Payment: {order.payment_status}. No online payment is collected in this workflow.</p>
                {order.fulfilment_type==="delivery"&&(
                  <section className={styles.deliveryTracking} aria-label={"Delivery tracking for "+order.reference}>
                    <h3>DELIVERY TRACKING</h3>
                    <p>Status: <strong>{order.delivery_status==="delivered"?"Delivered":order.delivery_status==="dispatched"?"Dispatched":"Awaiting dispatch"}</strong></p>
                    {order.courier_name&&<p>Courier: {order.courier_name}</p>}
                    {order.tracking_reference&&<p>Tracking reference: <strong>{order.tracking_reference}</strong></p>}
                    {order.dispatched_at&&<p>Dispatched: {formatDate(order.dispatched_at)}</p>}
                    {order.delivered_at&&<p>Delivered: {formatDate(order.delivered_at)}</p>}
                    {order.tracking_url&&/^https:\/\//i.test(order.tracking_url)&&(
                      <a href={order.tracking_url} target="_blank" rel="noopener noreferrer">Track parcel with courier ↗</a>
                    )}
                    {order.delivery_status!=="delivered"&&<p className={styles.note}>Courier updates depend on the tracking reference supplied by the studio.</p>}
                  </section>
                )}
                <section className={styles.orderTimeline} aria-label={"Order updates for " + order.reference}>
                  <h3>ORDER UPDATES</h3>
                  {events.length === 0 ? (
                    <p className={styles.note}>No status updates have been recorded yet.</p>
                  ) : (
                    <ol>
                      {events.map(event => (
                        <li key={event.id} className={!event.read_at ? styles.unreadEvent : undefined}>
                          <span className={styles.timelineDot} aria-hidden="true" />
                          <div>
                            <strong>{eventTitle(event)}{!event.read_at && <span className={styles.unreadLabel}>NEW</span>}</strong>
                            <p>{eventDescription(event)}</p>
                            <time dateTime={event.created_at}>{formatDate(event.created_at)}</time>
                          </div>
                        </li>
                      ))}
                    </ol>
                  )}
                </section>
                {(order.order_status === "New" || order.order_status === "Contacted") && (
                  <p className={styles.note}>The studio will confirm availability, fulfilment and final order details.</p>
                )}
              </article>
            );
          })}
        </div>
      )}
      <Link href="/account" className={styles.textLink}>Back to account ↗</Link>
    </section>
  );
}
