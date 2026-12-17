"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { StoreHeader } from "@/components/store-header";

type AppointmentService = {
  id: string;
  slug: string;
  name: string;
  category: string;
  description: string;
  duration_minutes: number;
  price_amount: number | null;
  currency: "INR";
  supports_studio: boolean;
  supports_home: boolean;
};

function formatPrice(service: AppointmentService) {
  if (typeof service.price_amount !== "number") return null;
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: service.currency || "INR",
    maximumFractionDigits: 0,
  }).format(service.price_amount);
}

export default function ServicesPage() {
  const [services, setServices] = useState<AppointmentService[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  async function loadServices(signal?: AbortSignal) {
    setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/booking/services", {
        cache: "no-store",
        signal,
      });
      const payload = await response.json();
      if (!response.ok) {
        throw new Error(payload.message || "The service catalogue is temporarily unavailable.");
      }
      setServices(Array.isArray(payload.services) ? payload.services : []);
    } catch (loadError) {
      if (!signal?.aborted) {
        setError(
          loadError instanceof Error
            ? loadError.message
            : "The service catalogue is temporarily unavailable."
        );
      }
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }

  useEffect(() => {
    const controller = new AbortController();
    void loadServices(controller.signal);
    return () => controller.abort();
  }, []);

  return (
    <>
      <StoreHeader />
      <main className="services-page">
        <header className="services-intro">
          <p className="home-eyebrow">BEAUTIFY BY MANSI · THE STUDIO</p>
          <h1>Services, with a <em>personal touch.</em></h1>
          <p>
            Explore the services the studio has currently published. Durations,
            prices, and appointment options appear only when supplied by the live catalogue.
          </p>
        </header>

        <section className="services-catalogue" aria-labelledby="services-catalogue-title">
          <div className="services-section-heading">
            <div>
              <p className="home-eyebrow">LIVE STUDIO CATALOGUE</p>
              <h2 id="services-catalogue-title">Available services</h2>
            </div>
            {!loading && !error ? <span>{services.length} listed</span> : null}
          </div>

          {loading ? (
            <div className="services-state" role="status" aria-live="polite">
              <span className="services-state-mark" aria-hidden="true">✦</span>
              <h3>Loading the service catalogue</h3>
              <p>Checking the services currently published by the studio.</p>
            </div>
          ) : error ? (
            <div className="services-state services-state-unavailable" role="alert">
              <span className="services-state-mark" aria-hidden="true">!</span>
              <h3>The catalogue is temporarily unavailable</h3>
              <p>{error}</p>
              <button className="services-retry" type="button" onClick={() => void loadServices()}>
                Try again
              </button>
              <Link href="/book" className="services-text-link">View appointment enquiries</Link>
            </div>
          ) : services.length === 0 ? (
            <div className="services-state">
              <span className="services-state-mark" aria-hidden="true">✦</span>
              <h3>Services are being prepared</h3>
              <p>
                The studio has not published bookable services yet. No prices or
                appointment times are being displayed until the catalogue is configured.
              </p>
              <Link href="/book" className="services-text-link">View appointment enquiries</Link>
            </div>
          ) : (
            <div className="services-grid">
              {services.map((service) => (
                <article className="services-card" key={service.id}>
                  <p className="services-card-category">{service.category}</p>
                  <h3>{service.name}</h3>
                  {service.description ? <p className="services-card-description">{service.description}</p> : null}
                  <dl className="services-meta">
                    <div><dt>Duration</dt><dd>{service.duration_minutes} min</dd></div>
                    <div><dt>Price</dt><dd>{formatPrice(service) ?? "To be confirmed"}</dd></div>
                    <div>
                      <dt>Location</dt>
                      <dd>{[
                        service.supports_studio ? "Studio" : "",
                        service.supports_home ? "Home" : "",
                      ].filter(Boolean).join(" / ") || "To be confirmed"}</dd>
                    </div>
                  </dl>
                  <Link className="services-card-link" href="/book">Enquire about this service <span aria-hidden="true">↗</span></Link>
                </article>
              ))}
            </div>
          )}
        </section>
      </main>
    </>
  );
}
