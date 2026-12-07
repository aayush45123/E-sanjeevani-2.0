import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import { useAuthGuard } from "../../hooks/useAuthGuard";
import dashboardMockupImg from "../../assets/dashboard_mockup.png";
import styles from "./Hero.module.css";

const Hero = () => {
  const navigate = useNavigate();
  const { checkAuthAndNavigate } = useAuthGuard();
  const [imageLoaded, setImageLoaded] = useState(false);

  const handleBook = () => checkAuthAndNavigate("/consultation-booking");

  return (
    <section className={styles.hero}>
      <div className={styles.container}>
        {/* ── Text Content ── */}
        <div className={styles.content}>
          {/* Announcement pill */}
          <a href="#platform" className={styles.pill} id="hero-announce-pill">
            <span className={styles.pillDot} aria-hidden="true" />
            <span>AI symptom triage &amp; clinical workflow</span>
            <ArrowRight size={13} strokeWidth={1.5} aria-hidden="true" />
          </a>

          {/* Main headline */}
          <h1 className={styles.headline}>
            Clinical care,
            <br />
            <span className={styles.highlight}>coordinated securely.</span>
          </h1>

          {/* Subheadline */}
          <p className={styles.sub}>
            Structured AI symptom triage, scheduled video consultations, and digital prescriptions in one patient and clinician workspace.
          </p>

          {/* CTA buttons */}
          <div className={styles.ctas}>
            <button
              className={styles.btnPrimary}
              onClick={handleBook}
              id="hero-book-btn"
            >
              Book a consultation
            </button>
            <button
              className={styles.btnSecondary}
              onClick={() => navigate("/auth")}
              id="hero-doctors-btn"
            >
              <span>Clinician sign in</span>
              <ArrowRight size={14} strokeWidth={1.5} aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* ── Dashboard Mockup ── */}
        <div className={styles.dashboardAnchor}>
          <div className={styles.dashboardContainer}>
            <figure className={styles.mockupContent}>
              <img
                src={dashboardMockupImg}
                alt="eSanjeevani patient dashboard showing AI-powered triage interface, symptom input, clinical records, and consultation history"
                className={styles.dashboardImage}
                loading="lazy"
                onLoad={() => setImageLoaded(true)}
                width="1080"
                height="600"
              />
              {!imageLoaded && (
                <div className={styles.mockupSkeleton} aria-hidden="true" />
              )}
            </figure>
          </div>
        </div>
      </div>
    </section>
  );
};

export default Hero;