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
  delivery_address_line1: string;
  delivery_address_line2: string;
  delivery_city: string;
  delivery_state: string;
  delivery_postal_code: string;
  delivery_country: string;
  parcel_weight_grams: number | null;
  parcel_length_cm: number | string | null;
  parcel_width_cm: number | string | null;
  parcel_height_cm: number | string | null;
  customer_notes: string;
  order_status: string;
  payment_status: string;
  delivery_status: "not_applicable" | "pending" | "dispatched" | "delivered";
  courier_name: string;
  tracking_reference: string;
  tracking_url: string;
  dispatched_at: string | null;
  delivered_at: string | null;
};

type ShiprocketReadiness = {
  readyForManualBooking: boolean;
  blockers: string[];
  integrationMode: "manual_only";
  apiBookingEnabled: false;
  note: string;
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
  const [readinessByOrder,setReadinessByOrder]=useState<Record<string,ShiprocketReadiness>>({});
  const [checkingReadinessId,setCheckingReadinessId]=useState("");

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

  async function updateDelivery(order:StaffOrder,event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if(!token)return;
    const form=new FormData(event.currentTarget);
    const payload={
      deliveryStatus:String(form.get("deliveryStatus")??"pending"),
      courierName:String(form.get("courierName")??"").trim(),
      trackingReference:String(form.get("trackingReference")??"").trim(),
      trackingUrl:String(form.get("trackingUrl")??"").trim(),
    };
    setSavingId(order.id);setError("");setNotice("");
    try {
      const response=await fetch("/api/staff/orders/"+order.id+"/tracking",{
        method:"PATCH",
        headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"},
        body:JSON.stringify(payload)
      });
      const result=await response.json();
      if(!response.ok)throw new Error(result.error==="COURIER_AND_TRACKING_REFERENCE_REQUIRED"
        ?"Enter the courier and tracking reference before dispatch."
        :result.error||"Delivery tracking update failed.");
      setNotice(order.reference+" delivery details saved.");
      await loadOrders(token);
    } catch(e) {setError(e instanceof Error?e.message:"Delivery tracking update failed.");}
    finally {setSavingId("");}
  }

  async function updateParcel(order:StaffOrder,event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if(!token)return;
    const form=new FormData(event.currentTarget);
    const payload={
      weightGrams:Number(form.get("weightGrams")),
      lengthCm:Number(form.get("lengthCm")),
      widthCm:Number(form.get("widthCm")),
      heightCm:Number(form.get("heightCm")),
    };
    setSavingId(order.id);setError("");setNotice("");
    try {
      const response=await fetch("/api/staff/orders/"+order.id+"/parcel",{
        method:"PATCH",
        headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"},
        body:JSON.stringify(payload)
      });
      const result=await response.json();
      if(!response.ok)throw new Error(result.error||"Parcel details update failed.");
      setNotice(order.reference+" parcel measurements saved.");
      await loadOrders(token);
    } catch(e) {setError(e instanceof Error?e.message:"Parcel details update failed.");}
    finally {setSavingId("");}
  }

  async function checkShiprocketReadiness(order:StaffOrder) {
    if(!token)return;
    setCheckingReadinessId(order.id);setError("");
    try {
      const response=await fetch("/api/staff/orders/"+order.id+"/shiprocket-readiness",{
        headers:{Authorization:"Bearer "+token},cache:"no-store"
      });
      const result=await response.json();
      if(!response.ok)throw new Error(result.error||"Could not check shipment readiness.");
      setReadinessByOrder(current=>({...current,[order.id]:result.readiness as ShiprocketReadiness}));
    } catch(e) {setError(e instanceof Error?e.message:"Could not check shipment readiness.");}
    finally {setCheckingReadinessId("");}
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
                <p>{order.fulfilment_type==="delivery"?"Delivery: "+(order.delivery_address_line1
                  ? [order.delivery_address_line1,order.delivery_address_line2,order.delivery_city,order.delivery_state,order.delivery_postal_code,order.delivery_country].filter(Boolean).join(", ")
                  : order.delivery_address):"Studio pickup"} · <strong>{money(order.total,order.currency)}</strong></p>
                {order.customer_notes&&<p className={styles.note}>Customer note: {order.customer_notes}</p>}
                <p className={styles.note}>Payment: {order.payment_status} · No online payment is collected.</p>
                {order.fulfilment_type==="delivery"&&(
                  <>
                  <form className={styles.deliveryForm} onSubmit={event=>void updateDelivery(order,event)}>
                    <h3>DELIVERY TRACKING</h3>
                    <label>Delivery status
                      <select name="deliveryStatus" defaultValue={order.delivery_status==="not_applicable"?"pending":order.delivery_status} disabled={order.delivery_status==="delivered"}>
                        {order.delivery_status==="pending"?<><option value="pending">Pending dispatch</option><option value="dispatched">Dispatched</option></>:null}
                        {order.delivery_status==="dispatched"?<><option value="dispatched">Dispatched</option><option value="delivered">Delivered</option></>:null}
                        {order.delivery_status==="delivered"?<option value="delivered">Delivered</option>:null}
                      </select>
                    </label>
                    <label>Courier / delivery partner
                      <input name="courierName" maxLength={80} defaultValue={order.courier_name || "Shiprocket"} disabled={order.delivery_status==="delivered"} placeholder="Shiprocket (or another courier)"/>
                    </label>
                    <label>Tracking reference
                      <input name="trackingReference" maxLength={120} defaultValue={order.tracking_reference??""} disabled={order.delivery_status==="delivered"} placeholder="AWB / tracking number"/>
                    </label>
                    <label>Tracking link (HTTPS)
                      <input name="trackingUrl" type="url" maxLength={500} defaultValue={order.tracking_url??""} disabled={order.delivery_status==="delivered"} placeholder="https://…"/>
                    </label>
                    <button type="submit" disabled={savingId===order.id||order.delivery_status==="delivered"}>
                      {savingId===order.id?"Saving…":order.delivery_status==="delivered"?"Delivery completed":"Save delivery details"}
                    </button>
                    <p className={styles.note}>Shiprocket hand-off: book the shipment in Shiprocket first, then enter its AWB and HTTPS tracking URL above. This website does not create labels or receive automatic carrier scans yet. Mark as dispatched only after the parcel is handed to the courier. Delivery cannot be reverted once completed.</p>
                  </form>
                  <form className={styles.deliveryForm} onSubmit={event=>void updateParcel(order,event)}>
                    <h3>SHIPMENT PACKAGE DETAILS</h3>
                    <label>Packed weight (grams)
                      <input name="weightGrams" type="number" min="1" max="30000" step="1" required defaultValue={order.parcel_weight_grams??""}/>
                    </label>
                    <label>Length (cm)
                      <input name="lengthCm" type="number" min="1" max="120" step="0.1" required defaultValue={order.parcel_length_cm??""}/>
                    </label>
                    <label>Width (cm)
                      <input name="widthCm" type="number" min="1" max="120" step="0.1" required defaultValue={order.parcel_width_cm??""}/>
                    </label>
                    <label>Height (cm)
                      <input name="heightCm" type="number" min="1" max="120" step="0.1" required defaultValue={order.parcel_height_cm??""}/>
                    </label>
                    <button type="submit" disabled={savingId===order.id}>{savingId===order.id?"Saving…":"Save package details"}</button>
                    <p className={styles.note}>Measure the fully packed parcel, not the nail product alone. Record actual packed weight and outer dimensions before booking in Shiprocket.</p>
                  </form>
                  <section className={styles.readinessPanel}>
                    <h3>SHIPROCKET BOOKING READINESS</h3>
                    <button type="button" onClick={()=>void checkShiprocketReadiness(order)} disabled={checkingReadinessId===order.id}>
                      {checkingReadinessId===order.id?"Checking…":"Check shipment readiness"}
                    </button>
                    {readinessByOrder[order.id]&&(
                      <div className={styles.readinessResult} role="status">
                        <strong>{readinessByOrder[order.id].readyForManualBooking?"Ready for manual Shiprocket booking":"More details required"}</strong>
                        {readinessByOrder[order.id].blockers.length>0&&(
                          <ul>{readinessByOrder[order.id].blockers.map(item=><li key={item}>{item}</li>)}</ul>
                        )}
                        <p className={styles.note}>API booking is disabled. This check does not create a shipment; book it in Shiprocket manually and copy the real AWB back here.</p>
                      </div>
                    )}
                  </section>
                  </>
                )}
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
