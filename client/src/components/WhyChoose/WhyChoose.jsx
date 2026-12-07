// WhyChoose.jsx — Technical architecture and clinical workflow highlights
import React from "react";
import {
  Activity,
  Search,
  Video,
  FileText,
  Database,
  Bell,
} from "lucide-react";
import styles from "./WhyChoose.module.css";

const strengths = [
  {
    id: "ai-triage",
    label: "AI triage",
    title: "Structured symptom assessment",
    desc: "Uses a trained clinical triage pipeline with II-Medical-8B to produce urgency levels, specialist recommendations, and structured intake notes.",
    badge: "II-Medical-8B",
    icon: <Activity size={18} strokeWidth={1.5} />,
  },
  {
    id: "matching",
    label: "Matching",
    title: "Specialty and slot matching",
    desc: "Matches patient triage outcomes with verified specialists and open appointment slots so booking stays direct and predictable.",
    badge: "Real-time availability",
    icon: <Search size={18} strokeWidth={1.5} />,
  },
  {
    id: "video",
    label: "Consultations",
    title: "Encrypted video consultations",
    desc: "Browser-based WebRTC video and audio consultations connect patients and clinicians directly without external plugins.",
    badge: "WebRTC · Encrypted",
    icon: <Video size={18} strokeWidth={1.5} />,
  },
  {
    id: "prescriptions",
    label: "Prescriptions",
    title: "Verifiable digital prescriptions",
    desc: "Issues structured prescriptions with dosage schedules and amendment records immediately after a completed consultation.",
    badge: "Digitally signed",
    icon: <FileText size={18} strokeWidth={1.5} />,
  },
  {
    id: "database",
    label: "Architecture",
    title: "Relational clinical records",
    desc: "Backed by PostgreSQL with structured medical histories, follow-up queues, and consistent transactional state across workflows.",
    badge: "PostgreSQL · Node.js",
    icon: <Database size={18} strokeWidth={1.5} />,
  },
  {
    id: "notifications",
    label: "Real-time",
    title: "Live clinical notifications",
    desc: "Socket.io event delivery updates schedules, consultation rooms, and prescription availability for both roles.",
    badge: "Socket.io",
    icon: <Bell size={18} strokeWidth={1.5} />,
  },
];

const WhyChoose = () => (
  <section className={styles.section} id="triage">
    <div className={styles.container}>
      <div className={styles.header}>
        <span className={styles.eyebrow}>System architecture</span>
        <h2 className={styles.title}>Built for clinical workflows.</h2>
        <p className={styles.subtitle}>
          Purpose-built around triage severity, real-time scheduling, encrypted consultations, and auditable medical records.
        </p>
      </div>

      <div className={styles.grid}>
        {strengths.map((item, idx) => (
          <div
            key={item.id}
            className={`${styles.card} ${idx === 0 ? styles.cardFeatured : ""}`}
            id={`why-${item.id}`}
          >
            <div className={styles.cardHeader}>
              <div className={styles.iconBox}>{item.icon}</div>
              <span className={styles.label}>{item.label}</span>
            </div>
            <h3 className={styles.cardTitle}>{item.title}</h3>
            <p className={styles.cardDesc}>{item.desc}</p>
            <div className={styles.badge}>{item.badge}</div>
          </div>
        ))}
      </div>
    </div>
  </section>
);

export default WhyChoose;
