"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import { getStaffAccessToken, staffSignIn, staffSignOut } from "@/lib/staff-auth";
import styles from "./staff-orders.module.css";

type StaffOrderItem = {
  name: string;
  size: string;
  quantity: number;
  lineTotal: number;
};

type StaffOrder = {
  id: string;
  reference: string;
  created_at: string;
  customer_name: string;
  customer_phone: string;
  customer_email: string;
  items: StaffOrderItem[];
  total: number;
  currency: string;
  fulfilment_type: string;
  delivery_address: string;
  customer_notes: string;
  order_status: string;
  payment_status: string;
};

const filters = ["all", "New", "Contacted", "Confirmed", "In Progress", "Ready", "Completed", "Cancelled"];
const nextStatuses: Record<string, string[]> = {
  New: ["Contacted", "Confirmed", "Cancelled"],
  Contacted: ["Confirmed", "Cancelled"],
  Confirmed: ["In Progress", "Cancelled"],
  "In Progress": ["Ready", "Cancelled"],
  Ready: ["Completed", "Cancelled"],
  Completed: [],
  Cancelled: [],
};

function money(value: number, currency = "INR") {
  return new Intl.NumberFormat("en-IN", { style: "currency", currency, maximumFractionDigits: 0 }).format(value);
}

function orderDate(value: string) {
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short",
  }).format(new Date(value));
}

export function StaffOrdersDashboard() {
  const [email,setEmail]=useState("");
  const [password,setPassword]=useState("");
  const [token,setToken]=useState<string|null>(null);
  const [filter,setFilter]=useState("all");
  const [orders,setOrders]=useState<StaffOrder[]>([]);
  const [loading,setLoading]=useState(false);
  const [loginLoading,setLoginLoading]=useState(false);
  const [savingId,setSavingId]=useState("");
  const [error,setError]=useState("");
  const [notice,setNotice]=useState("");

  async function loadOrders(accessToken:string,selectedFilter=filter) {
    setLoading(true);setError("");
    try {
      const response=await fetch("/api/staff/orders?status="+encodeURIComponent(selectedFilter),{
        headers:{Authorization:"Bearer "+accessToken},cache:"no-store"
      });
      const payload=await response.json();
      if(!response.ok) throw new Error(payload.error==="MANAGER_ACCESS_REQUIRED"||payload.error==="STAFF_ACCESS_REQUIRED"
        ?"Order management is restricted to active studio owners and managers."
        :payload.error||"Could not load orders.");
      setOrders(Array.isArray(payload.orders)?payload.orders:[]);
    } catch(e) {
      setOrders([]);setError(e instanceof Error?e.message:"Could not load orders.");
    } finally {setLoading(false);}
  }

  useEffect(()=>{
    let active=true;
    getStaffAccessToken().then(accessToken=>{
      if(!active||!accessToken)return;
      setToken(accessToken);void loadOrders(accessToken,"all");
    }).catch(()=>{if(active)setError("Could not restore staff access. Sign in again.");});
    return ()=>{active=false;};
    // Initial staff-session restore runs once on page entry.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  },[]);

  async function login(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();setLoginLoading(true);setError("");
    try {
      const accessToken=await staffSignIn(email,password);
      setToken(accessToken);setPassword("");await loadOrders(accessToken,"all");
    } catch(e) {setError(e instanceof Error?e.message:"Sign-in failed.");}
    finally {setLoginLoading(false);}
  }

  async function signOut() {
    await staffSignOut();setToken(null);setOrders([]);setNotice("");setError("");
  }

  async function updateStatus(order:StaffOrder,nextStatus:string) {
    if(!token)return;
    if(nextStatus==="Cancelled"&&!window.confirm("Cancel order "+order.reference+"?"))return;
    setSavingId(order.id);setError("");setNotice("");
    try {
      const response=await fetch("/api/staff/orders/"+order.id,{
        method:"PATCH",
        headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"},
        body:JSON.stringify({orderStatus:nextStatus})
      });
      const payload=await response.json();
      if(!response.ok)throw new Error(payload.error||"Order update failed.");
      setNotice(order.reference+" moved to "+nextStatus+".");
      await loadOrders(token);
    } catch(e) {setError(e instanceof Error?e.message:"Order update failed.");}
    finally {setSavingId("");}
  }

  return (
    <main className={styles.shell}>
      <header className={styles.header}>
        <Link href="/" className={styles.wordmark}>BEAUTIFY <span>BY MANSI</span></Link>
        <div>STUDIO OPERATIONS {token&&<button type="button" onClick={signOut}>Sign out</button>}</div>
      </header>
      {!token?(
        <section className={styles.login}>
          <p className={styles.eyebrow}>PRIVATE STAFF AREA</p>
          <h1>Customer orders</h1>
          <p>Sign in with an active studio owner or manager account.</p>
          <form onSubmit={login}>
            <label>Email address<input type="email" autoComplete="username" required value={email} onChange={e=>setEmail(e.target.value)}/></label>
            <label>Password<input type="password" autoComplete="current-password" required value={password} onChange={e=>setPassword(e.target.value)}/></label>
            <button type="submit" disabled={loginLoading}>{loginLoading?"Signing in…":"Sign in securely"}</button>
          </form>
          {error&&<p role="alert">{error}</p>}
          <p className={styles.note}>Access is checked against the appointment_staff_members table. Signing in alone does not grant order access.</p>
        </section>
      ):(
        <section className={styles.dashboard}>
          <div className={styles.heading}>
            <div><p className={styles.eyebrow}>ORDER WORKFLOW</p><h1>Studio order queue</h1><p>Review customer requests and advance each order through the studio workflow.</p></div>
            <strong>{orders.length} orders</strong>
          </div>
          <div className={styles.toolbar}>
            <label>Order status<select value={filter} onChange={e=>{const next=e.target.value;setFilter(next);void loadOrders(token,next);}}>
              {filters.map(value=><option key={value} value={value}>{value==="all"?"All statuses":value}</option>)}
            </select></label>
            <button type="button" onClick={()=>void loadOrders(token)} disabled={loading}>{loading?"Refreshing…":"Refresh orders"}</button>
          </div>
          {error&&<p className={styles.alert} role="alert">{error}</p>}
          {notice&&<p className={styles.notice} role="status">{notice}</p>}
          {!loading&&orders.length===0?<div className={styles.empty}>No orders match this filter.</div>:null}
          <div className={styles.list}>
            {orders.map(order=>(
              <article className={styles.card} key={order.id}>
                <div className={styles.cardHeading}>
                  <div><strong>{order.reference}</strong><span>{orderDate(order.created_at)}</span></div>
                  <span className={styles.badge}>{order.order_status}</span>
                </div>
                <h2>{order.customer_name}</h2>
                <p><a href={"tel:"+order.customer_phone}>{order.customer_phone}</a>{order.customer_email?" · "+order.customer_email:""}</p>
                <ul>{(Array.isArray(order.items)?order.items:[]).map((item,index)=><li key={order.id+"-"+index}>{item.name} · {item.size} · Qty {item.quantity} · {money(item.lineTotal,order.currency)}</li>)}</ul>
                <p>{order.fulfilment_type==="delivery"?"Delivery: "+order.delivery_address:"Studio pickup"} · <strong>{money(order.total,order.currency)}</strong></p>
                {order.customer_notes&&<p className={styles.note}>Customer note: {order.customer_notes}</p>}
                <p className={styles.note}>Payment: {order.payment_status} · No online payment is collected.</p>
                {nextStatuses[order.order_status]?.length?(
                  <div className={styles.actions}>
                    {nextStatuses[order.order_status].map(next=><button key={next} type="button" disabled={savingId===order.id} className={next==="Cancelled"?styles.danger:""} onClick={()=>void updateStatus(order,next)}>{savingId===order.id?"Saving…":next}</button>)}
                  </div>
                ):<p className={styles.note}>This order is closed.</p>}
              </article>
            ))}
          </div>
          <Link href="/staff" className={styles.back}>Back to appointment calendar ↗</Link>
        </section>
      )}
    </main>
  );
}
