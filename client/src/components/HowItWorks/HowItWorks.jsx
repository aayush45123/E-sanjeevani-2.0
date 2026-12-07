// HowItWorks.jsx — Numbered clinical consultation workflow
import React from "react";
import { Activity, Search, Video, FileText } from "lucide-react";
import styles from "./HowItWorks.module.css";

const steps = [
  {
    num: "01",
    icon: <Activity size={18} strokeWidth={1.5} />,
    title: "Submit symptom assessment",
    desc: "Answer guided clinical triage questions to summarize symptoms and urgency.",
    detail: "About 2 min",
  },
  {
    num: "02",
    icon: <Search size={18} strokeWidth={1.5} />,
    title: "Match with a specialist",
    desc: "Review recommended clinicians filtered by specialty and real-time slot availability.",
    detail: "Live slot matching",
  },
  {
    num: "03",
    icon: <Video size={18} strokeWidth={1.5} />,
    title: "Join your consultation",
    desc: "Connect over encrypted WebRTC video or audio directly from your browser.",
    detail: "End-to-end encrypted",
  },
  {
    num: "04",
    icon: <FileText size={18} strokeWidth={1.5} />,
    title: "Receive digital prescription",
    desc: "Access signed prescriptions, medication guidance, and follow-up reminders.",
    detail: "Recorded in timeline",
  },
];

const HowItWorks = () => (
  <section className={styles.section} id="how-it-works">
    <div className={styles.container}>
      <div className={styles.header}>
        <span className={styles.eyebrow}>Clinical workflow</span>
        <h2 className={styles.title}>From symptom intake to prescription.</h2>
        <p className={styles.subtitle}>
          Four structured steps for patients and clinicians.
        </p>
      </div>
      <div className={styles.steps}>
        {steps.map((s) => (
          <div key={s.num} className={styles.step}>
            <div className={styles.stepNum}>{s.num}</div>
            <div className={styles.stepIcon}>{s.icon}</div>
            <h3 className={styles.stepTitle}>{s.title}</h3>
            <p className={styles.stepDesc}>{s.desc}</p>
            <div className={styles.stepDetail}>
              <span className={styles.stepDetailDot} />
              {s.detail}
            </div>
          </div>
        ))}
      </div>
    </div>
  </section>
);

export default HowItWorks;
