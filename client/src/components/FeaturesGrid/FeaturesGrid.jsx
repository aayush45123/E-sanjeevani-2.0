// FeaturesGrid.jsx — Clinical capability overview grid
import React from "react";
import {
  Video,
  Activity,
  Calendar,
  FileText,
  Shield,
  BarChart3,
} from "lucide-react";
import styles from "./FeaturesGrid.module.css";

const features = [
  {
    tag: "Core",
    title: "HD video consultations",
    desc: "Consult face-to-face with verified doctors over encrypted WebRTC sessions without clinic travel.",
    icon: <Video size={18} strokeWidth={1.5} />,
  },
  {
    tag: "Triage",
    title: "AI symptom triage",
    desc: "Answer structured clinical prompts to receive urgency guidance and specialist matching before booking.",
    icon: <Activity size={18} strokeWidth={1.5} />,
  },
  {
    tag: "Scheduling",
    title: "Slot-based scheduling",
    desc: "Browse live doctor availability and book confirmed consultation slots without double-booking conflicts.",
    icon: <Calendar size={18} strokeWidth={1.5} />,
  },
  {
    tag: "Records",
    title: "Digital prescriptions",
    desc: "Receive structured prescriptions with dosage schedules and follow-up plans immediately after each visit.",
    icon: <FileText size={18} strokeWidth={1.5} />,
  },
  {
    tag: "Privacy",
    title: "Longitudinal health records",
    desc: "Access past consultations, clinical notes, and triage assessments in a single patient timeline.",
    icon: <Shield size={18} strokeWidth={1.5} />,
  },
  {
    tag: "For doctors",
    title: "Clinical workload analytics",
    desc: "Track consultation volume, triage urgency distributions, follow-up queues, and diagnosis trends.",
    icon: <BarChart3 size={18} strokeWidth={1.5} />,
  },
];

const FeaturesGrid = () => (
  <section className={styles.section} id="platform">
    <div className={styles.container}>
      <div className={styles.header}>
        <span className={styles.eyebrow}>Platform capabilities</span>
        <h2 className={styles.title}>Core clinical capabilities.</h2>
        <p className={styles.subtitle}>
          From pre-visit triage to digital prescriptions, every stage of the consultation lives in one workflow.
        </p>
      </div>
      <div className={styles.grid}>
        {features.map((f) => (
          <div key={f.title} className={styles.card}>
            <div className={styles.cardTop}>
              <div className={styles.iconBox}>{f.icon}</div>
              <span className={styles.tag}>{f.tag}</span>
            </div>
            <h3 className={styles.cardTitle}>{f.title}</h3>
            <p className={styles.cardDesc}>{f.desc}</p>
          </div>
        ))}
      </div>
    </div>
  </section>
);

export default FeaturesGrid;
