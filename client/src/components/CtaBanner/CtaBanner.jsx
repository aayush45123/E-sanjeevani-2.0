// CtaBanner.jsx — Clean clinical role entry CTA
import React from "react";
import { useNavigate } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import styles from "./CtaBanner.module.css";

const CtaBanner = () => {
  const navigate = useNavigate();
  return (
    <section className={styles.section} id="doctors">
      <div className={styles.container}>
        <span className={styles.eyebrow}>
          <span className={styles.eyebrowDot} aria-hidden="true" />
          Get started
        </span>
        <h2 className={styles.title}>Access clinical care or manage your practice.</h2>
        <p className={styles.sub}>
          Sign in or register as a patient or clinician to access triage, scheduling, and video consultations.
        </p>
        <div className={styles.buttons}>
          <button className={styles.btnPrimary} onClick={() => navigate("/auth")} id="cta-patient">
            <span>I&apos;m a patient</span>
            <ArrowRight size={14} strokeWidth={1.5} />
          </button>
          <button className={styles.btnSecondary} onClick={() => navigate("/auth")} id="cta-doctor">
            <span>I&apos;m a doctor</span>
            <ArrowRight size={14} strokeWidth={1.5} />
          </button>
        </div>
        <p className={styles.trust}>Role-based access · Verified clinician profiles · Encrypted video consultations</p>
      </div>
    </section>
  );
};

export default CtaBanner;
