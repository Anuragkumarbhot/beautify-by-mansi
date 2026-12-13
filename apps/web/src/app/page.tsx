import Link from "next/link";
import { StoreHeader } from "@/components/store-header";

const highlights = [
  {
    number: "01",
    title: "Makeup artistry",
    copy: "Explore occasion and bridal makeup enquiries with the studio.",
    href: "/book",
    action: "Appointment enquiries",
  },
  {
    number: "02",
    title: "Press-on nails",
    copy: "Browse nail designs, review product details, and build your bag.",
    href: "/shop",
    action: "Explore the shop",
  },
  {
    number: "03",
    title: "Training & academy",
    copy: "Discover learning formats and send an enquiry about a course.",
    href: "/academy",
    action: "Explore the academy",
  },
];

export default function HomePage() {
  return (
    <>
      <StoreHeader />
      <main className="home-page">
        <section className="home-hero" aria-labelledby="home-title">
          <div className="home-hero-copy">
            <p className="home-eyebrow">MAKEUP ARTISTRY · NAIL DESIGN · EDUCATION</p>
            <h1 id="home-title">Beauty, thoughtfully <em>created.</em></h1>
            <p className="home-lead">
              Personal beauty experiences, expressive press-on nails, and
              practical artistry learning — brought together by Beautify by Mansi.
            </p>
            <div className="home-actions">
              <Link className="home-button home-button-primary" href="/book">
                Explore appointments
              </Link>
              <Link className="home-button home-button-secondary" href="/shop">
                Shop press-on nails
              </Link>
            </div>
            <p className="home-availability-note">
              Appointment times are shown only when the studio has published live availability.
            </p>
          </div>
          <div className="home-hero-art" aria-hidden="true">
            <span className="home-art-orbit home-art-orbit-one" />
            <span className="home-art-orbit home-art-orbit-two" />
            <span className="home-art-monogram">B<span>·</span>M</span>
            <span className="home-art-caption">BEAUTY IN EVERY DETAIL</span>
          </div>
        </section>

        <section className="home-highlights" aria-labelledby="home-highlights-title">
          <div className="home-section-heading">
            <p className="home-eyebrow">THE BEAUTY EDIT</p>
            <h2 id="home-highlights-title">Find your next <em>favourite.</em></h2>
            <p>Choose a starting point and explore the studio experience.</p>
          </div>
          <div className="home-highlight-grid">
            {highlights.map((item) => (
              <article className="home-highlight-card" key={item.number}>
                <p className="home-card-number">{item.number}</p>
                <h3>{item.title}</h3>
                <p className="home-card-copy">{item.copy}</p>
                <Link href={item.href} className="home-card-link">
                  {item.action} <span aria-hidden="true">↗</span>
                </Link>
              </article>
            ))}
          </div>
          <div className="home-services-link">
            <p>Looking for a particular studio service?</p>
            <Link href="/services">View the services catalogue <span aria-hidden="true">→</span></Link>
          </div>
        </section>

        <section className="home-booking-strip" aria-label="Appointment information">
          <div>
            <p className="home-eyebrow">A MOMENT FOR YOURSELF</p>
            <h2>Let’s plan your beauty appointment.</h2>
            <p>Check the appointment page for the studio’s current booking setup and contact options.</p>
          </div>
          <Link className="home-button home-button-primary" href="/book">Go to appointments</Link>
        </section>
      </main>
      <footer className="home-footer">
        <span>© {new Date().getFullYear()} Beautify by Mansi</span>
        <span>Beauty, thoughtfully created.</span>
      </footer>
    </>
  );
}
