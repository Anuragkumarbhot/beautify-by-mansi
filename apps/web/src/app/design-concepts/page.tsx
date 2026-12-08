import Link from "next/link";
import styles from "./page.module.css";

const concepts = [
  {
    number: "01",
    name: "Atelier Minimal",
    descriptor: "Quiet luxury · Product first",
    palette: ["#F8F7F4", "#242326", "#F2DFE2", "#B78C83"],
    copy: "A warm, precise showroom where the 3D nail set takes centre stage. Calm typography and a compact inspector keep the shopping journey clear.",
    features: ["Floating 3D product stage", "Slim product rail", "Compact customization inspector"],
    recommended: true,
  },
  {
    number: "02",
    name: "Rose Atelier",
    descriptor: "Editorial beauty · Soft expression",
    palette: ["#FBF4F2", "#49353D", "#F0D7DC", "#B98E87"],
    copy: "A softer editorial direction with campaign imagery, gentle blush surfaces, and refined serif headlines paired with clean utility text.",
    features: ["Editorial campaign hero", "Horizontal shade selection", "Studio customization drawer"],
    recommended: false,
  },
  {
    number: "03",
    name: "Digital Gallery",
    descriptor: "Cinematic · Precision controls",
    palette: ["#242326", "#F8F7F4", "#DAB9B7", "#B78C83"],
    copy: "A high-contrast gallery built around a dramatic product stage, clear camera controls, and a compact technical inspector.",
    features: ["Charcoal 3D stage", "Explicit camera controls", "Split inspector on desktop"],
    recommended: false,
  },
];

export default function DesignConceptsPage() {
  return (
    <main className={styles.page}>
      <header className={styles.header}>
        <Link href="/" className={styles.brand}>BEAUTIFY <span>by Mansi</span></Link>
        <nav aria-label="Concept navigation">
          <Link href="/virtual-store">Existing showroom</Link>
          <Link href="/shop">Shop</Link>
        </nav>
      </header>

      <section className={styles.intro}>
        <p className={styles.eyebrow}>V2 DESIGN STUDY · STAGING ONLY</p>
        <h1>Three ways to<br /><em>experience beauty.</em></h1>
        <p>One design language, three distinct showroom directions. Each concept keeps the press-on nail model at the centre of the experience.</p>
      </section>

      <section className={styles.concepts} aria-label="Three showroom concepts">
        {concepts.map((concept) => (
          <article className={styles.concept} key={concept.number}>
            <div className={styles.preview}>
              <div className={styles.previewTop}>
                <span>BEAUTIFY <i>by Mansi</i></span>
                <span>COLLECTION&nbsp;&nbsp; STUDIO&nbsp;&nbsp; BAG</span>
              </div>
              <div className={styles.previewBody}>
                <div className={styles.previewCopy}>
                  <span className={styles.previewEyebrow}>THE NAIL WARDROBE / 2026</span>
                  <strong>{concept.name === "Digital Gallery" ? "A new dimension\nof nail design." : concept.name === "Rose Atelier" ? "Little details.\nBeautifully yours." : "Designed to be\nnoticed quietly."}</strong>
                  <small>Discover your signature set</small>
                  <span className={styles.previewLink}>EXPLORE THE COLLECTION ↗</span>
                </div>
                <div className={styles.modelStage} aria-label={concept.name + " visual stage"}>
                  <div className={styles.halo} />
                  <div className={styles.nailSet}>
                    {[0, 1, 2, 3, 4].map((n) => <span key={n} className={styles.nail} />)}
                  </div>
                  <span className={styles.stageLabel}>3D · INTERACTIVE PREVIEW</span>
                </div>
              </div>
              <div className={styles.previewBottom}>
                <span>01 / SIGNATURE COLLECTION</span>
                <span>DRAG TO EXPLORE ↗</span>
              </div>
            </div>
            <div className={styles.conceptInfo}>
              <div className={styles.conceptTitle}>
                <div><span className={styles.number}>{concept.number}</span><h2>{concept.name}</h2></div>
                {concept.recommended && <span className={styles.recommend}>RECOMMENDED</span>}
              </div>
              <p className={styles.descriptor}>{concept.descriptor}</p>
              <p className={styles.description}>{concept.copy}</p>
              <div className={styles.palette} aria-label="Concept colour palette">
                {concept.palette.map((colour) => <span key={colour} title={colour} style={{ background: colour }} />)}
              </div>
              <ul>{concept.features.map((feature) => <li key={feature}>{feature}</li>)}</ul>
            </div>
          </article>
        ))}
      </section>

      <section className={styles.foundation}>
        <p className={styles.eyebrow}>SHARED INTERACTION FOUNDATION</p>
        <h2>One showroom. Every angle.</h2>
        <div className={styles.interactions}>
          <div><b>360°</b><span>Continuous rotation</span></div>
          <div><b>＋ / −</b><span>Zoom and reset</span></div>
          <div><b>TRY</b><span>Virtual preview entry</span></div>
          <div><b>3D</b><span>Three.js nail model</span></div>
        </div>
        <p className={styles.note}>The existing 3D viewer already supports drag rotation and zoom. Camera-based hand tracking is a separate feature and is not represented as live functionality in this concept board.</p>
        <Link href="/virtual-store" className={styles.cta}>Explore the existing 3D boutique <span>↗</span></Link>
      </section>

      <footer className={styles.footer}>BEAUTIFY BY MANSI <span>V2 · STAGING DESIGN STUDY</span></footer>
    </main>
  );
}
