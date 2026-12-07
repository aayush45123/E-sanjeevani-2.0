import React, { useState, useEffect, useCallback } from "react";
import {
  Calendar, FileText, Pill, Activity, Download, ChevronDown,
  ChevronUp, Clock, CheckCircle, XCircle, AlertCircle, User, Shield, Stethoscope, ClipboardList,
} from "lucide-react";
import Sidebar from "../../components/Sidebar/Sidebar";
import { patientHistoryApi, prescriptionApi, getFullFileUrl } from "../../utils/api";
import LongitudinalHealthIntelligence from "../../components/LongitudinalHealthIntelligence/LongitudinalHealthIntelligence";
import styles from "./PatientHistory.module.css";

export default function PatientHistory() {
  const [history, setHistory] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [activeTab, setActiveTab] = useState("timeline");
  const [expandedRx, setExpandedRx] = useState(null);

  const getPatientId = () => {
    let id = localStorage.getItem("userId");
    if (!id || id === "null" || id === "undefined") {
      try {
        const u = JSON.parse(localStorage.getItem("user"));
        id = u?.id || u?._id;
      } catch (e) {}
    }
    return id || "me";
  };
  const patientId = getPatientId();

  const load = useCallback(async () => {
    try {
      setLoading(true);
      // getPatientClinicalRecords returns { success, patientOverview, prescriptions, documents, timeline }
      const histRes = await patientHistoryApi.getPatientClinicalRecords(patientId);
      setHistory(histRes.data);
    } catch (err) {
      setError("Failed to load clinical history. Please try again.");
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, [patientId]);

  useEffect(() => { load(); }, [load]);

  if (loading) return <LoadingState />;
  if (error) return <ErrorState message={error} onRetry={load} />;

  const { patientOverview, prescriptions = [], documents = [], timeline = [] } = history || {};
  // Derive active / completed meds directly from the prescriptions already fetched
  const allItems = prescriptions.flatMap((rx) => rx.items || []);
  const activeMeds = allItems.filter((i) => (i.currentStatus || i.status) === "active");
  const completedMeds = allItems.filter((i) => (i.currentStatus || i.status) === "completed");

  return (
    <div className={styles.layout}>
      <Sidebar onLogout={() => {}} />

      <main className={styles.main}>
        <div className={styles.contentWrapper}>
        {/* ── Header ── */}
        <div className={styles.header}>
          <div>
            <h1 className={styles.title}>Clinical history</h1>
            <p className={styles.subtitle}>
              Longitudinal medical record — consultations, prescriptions, and uploaded documents
            </p>
          </div>
          <div className={styles.statsRow}>
            <StatChip icon={<Calendar size={14} strokeWidth={1.5} />} label="Consultations"
              value={patientOverview?.totalConsultations ?? "—"} color="blue" />
            <StatChip icon={<FileText size={14} strokeWidth={1.5} />} label="Prescriptions"
              value={patientOverview?.totalPrescriptions ?? "—"} color="green" />
            <StatChip icon={<Pill size={14} strokeWidth={1.5} />} label="Active medicines"
              value={activeMeds.length} color="amber" />
          </div>
        </div>

        {/* ── Patient Summary Card ── */}
        {patientOverview && (
          <div className={styles.patientCard}>
            <div className={styles.patientCardRow}>
              <div className={styles.avatarCircle}>
                <User size={20} strokeWidth={1.5} />
              </div>
              <div>
                <div className={styles.patientName}>{patientOverview.name}</div>
                <div className={styles.patientMeta}>
                  {[patientOverview.gender, patientOverview.age, patientOverview.bloodGroup]
                    .filter(Boolean).join(" · ")}
                </div>
              </div>
            </div>
            <div className={styles.patientAlerts}>
              {patientOverview.knownAllergies !== "None reported" && (
                <div className={styles.alertChip}>
                  <AlertCircle size={14} strokeWidth={1.5} /> Allergies: {patientOverview.knownAllergies}
                </div>
              )}
              {patientOverview.existingConditions !== "None reported" && (
                <div className={styles.conditionChip}>
                  <Shield size={14} strokeWidth={1.5} /> {patientOverview.existingConditions}
                </div>
              )}
            </div>
          </div>
        )}

        {/* ── Tabs ── */}
        <div className={styles.tabs}>
          {[
            { id: "intelligence", label: "Health intelligence & trends", icon: <Activity size={16} strokeWidth={1.5} /> },
            { id: "timeline", label: "Timeline", icon: <Clock size={16} strokeWidth={1.5} /> },
            { id: "prescriptions", label: "Prescriptions", icon: <FileText size={16} strokeWidth={1.5} /> },
            { id: "medications", label: "Medications", icon: <Pill size={16} strokeWidth={1.5} /> },
            { id: "documents", label: "Documents", icon: <ClipboardList size={16} strokeWidth={1.5} /> },
          ].map((t) => (
            <button
              key={t.id}
              className={`${styles.tab} ${activeTab === t.id ? styles.tabActive : ""}`}
              onClick={() => setActiveTab(t.id)}
            >
              {t.icon} {t.label}
            </button>
          ))}
        </div>

        {/* ── TAB: AI HEALTH INTELLIGENCE ── */}
        {activeTab === "intelligence" && (
          <div className={styles.intelligenceSection}>
            <LongitudinalHealthIntelligence
              patientId={patientId}
              patientName={patientOverview?.name}
            />
          </div>
        )}

        {/* ── TAB: TIMELINE ── */}
        {activeTab === "timeline" && (
          <div className={styles.timeline}>
            {timeline.length === 0 ? (
              <EmptyState text="No clinical events yet" />
            ) : (
              timeline.map((group) => (
                <div key={group.period} className={styles.timelineGroup}>
                  <div className={styles.timelinePeriod}>{group.period}</div>
                  <div className={styles.timelineEvents}>
                    {group.events.map((evt) => (
                      <TimelineEvent key={evt.id} event={evt} />
                    ))}
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {/* ── TAB: PRESCRIPTIONS ── */}
        {activeTab === "prescriptions" && (
          <div className={styles.rxList}>
            {prescriptions.length === 0 ? (
              <EmptyState text="No prescriptions issued yet" />
            ) : (
              prescriptions.map((rx) => (
                <PrescriptionCard
                  key={rx.id}
                  rx={rx}
                  expanded={expandedRx === rx.id}
                  onToggle={() => setExpandedRx(expandedRx === rx.id ? null : rx.id)}
                />
              ))
            )}
          </div>
        )}

        {/* ── TAB: MEDICATIONS ── */}
        {activeTab === "medications" && (
          <div className={styles.medSection}>
            {activeMeds.length > 0 && (
              <>
                <h3 className={styles.medGroupTitle}>
                  <span className={styles.activeDot} /> Active medications ({activeMeds.length})
                </h3>
                <div className={styles.medGrid}>
                  {activeMeds.map((med) => (
                    <MedCard key={med.id} med={med} status="active" />
                  ))}
                </div>
              </>
            )}
            {completedMeds.length > 0 && (
              <>
                <h3 className={`${styles.medGroupTitle} ${styles.completedTitle}`}>
                  Completed medications ({completedMeds.length})
                </h3>
                <div className={styles.medGrid}>
                  {completedMeds.map((med) => (
                    <MedCard key={med.id} med={med} status="completed" />
                  ))}
                </div>
              </>
            )}
            {activeMeds.length === 0 && completedMeds.length === 0 && (
              <EmptyState text="No medication history found" />
            )}
          </div>
        )}

        {/* ── TAB: DOCUMENTS ── */}
        {activeTab === "documents" && (
          <div className={styles.docList}>
            {documents.length === 0 ? (
              <EmptyState text="No supporting documents uploaded" />
            ) : (
              documents.map((doc) => <DocumentCard key={doc.id} doc={doc} />)
            )}
          </div>
        )}
        </div>
      </main>
    </div>
  );
}

// ── Sub-components ────────────────────────────────────────────────────────────

function StatChip({ icon, label, value, color }) {
  return (
    <div className={`${styles.statChip} ${styles[`statChip_${color}`]}`}>
      {icon}
      <span className={styles.statValue}>{value}</span>
      <span className={styles.statLabel}>{label}</span>
    </div>
  );
}

function TimelineEvent({ event }) {
  const iconMap = {
    consultation: <Stethoscope size={16} strokeWidth={1.5} />,
    prescription: <Pill size={16} strokeWidth={1.5} />,
    document_upload: <FileText size={16} strokeWidth={1.5} />,
  };
  return (
    <div className={styles.timelineEvent}>
      <div className={styles.timelineIcon}>{iconMap[event.type] || <ClipboardList size={16} strokeWidth={1.5} />}</div>
      <div className={styles.timelineBody}>
        <div className={styles.timelineTitle}>{event.title}</div>
        <div className={styles.timelineDate}>
          {event.date ? new Date(event.date).toLocaleDateString("en-IN", {
            day: "2-digit", month: "short", year: "numeric",
          }) : "—"}
        </div>
        {event.details?.diagnosis && (
          <div className={styles.timelineDiag}>Diagnosis: {event.details.diagnosis}</div>
        )}
        {event.details?.pdfUrl && (
          <a href={getFullFileUrl(event.details.pdfUrl)} target="_blank" rel="noopener noreferrer"
            className={styles.pdfLink}>
            <Download size={14} strokeWidth={1.5} /> Download PDF
          </a>
        )}
      </div>
    </div>
  );
}

function PrescriptionCard({ rx, expanded, onToggle }) {
  const statusColorMap = { finalized: "green", draft: "amber", amended: "blue" };
  const badgeColor = statusColorMap[rx.status] || "green";
  return (
    <div className={`${styles.rxCard} ${expanded ? styles.rxCardExpanded : ""}`}>
      <div className={styles.rxCardHeader} onClick={onToggle}>
        <div>
          <div className={styles.rxDiagnosis}>{rx.diagnosis || "Prescription"}</div>
          <div className={styles.rxMeta}>
            {new Date(rx.createdAt).toLocaleDateString("en-IN", {
              day: "2-digit", month: "short", year: "numeric",
            })}
            {rx.doctorName && ` · Dr. ${rx.doctorName.replace(/^Dr\.\s*/i, "")}`}
            {rx.items?.length > 0 && ` · ${rx.items.length} medicine${rx.items.length > 1 ? "s" : ""}`}
          </div>
        </div>
        <div className={styles.rxCardActions}>
          <span className={`${styles.statusBadge} ${styles[`status_${badgeColor}`]}`}>
            {rx.status || "Finalized"}
          </span>
          {rx.pdfUrl && (
            <a href={getFullFileUrl(rx.pdfUrl)} target="_blank" rel="noopener noreferrer"
              className={styles.pdfIconBtn} onClick={(e) => e.stopPropagation()}
              title="Download PDF">
              <Download size={14} strokeWidth={1.5} />
            </a>
          )}
          <span className={styles.expandIcon}>
            {expanded ? <ChevronUp size={16} strokeWidth={1.5} /> : <ChevronDown size={16} strokeWidth={1.5} />}
          </span>
        </div>
      </div>

      {expanded && (
        <div className={styles.rxCardBody}>
          {rx.diagnosis?.trim() && (
            <div className={styles.rxSection}>
              <span className={styles.rxSectionLabel}>Diagnosis</span>
              <p>{rx.diagnosis}</p>
            </div>
          )}
          {rx.advice?.trim() && (
            <div className={styles.rxSection}>
              <span className={styles.rxSectionLabel}>Advice</span>
              <p>{rx.advice}</p>
            </div>
          )}
          {rx.recommendedTests?.trim() && (
            <div className={styles.rxSection}>
              <span className={styles.rxSectionLabel}>Recommended tests</span>
              <p>{rx.recommendedTests}</p>
            </div>
          )}
          {rx.referralInfo?.trim() && (
            <div className={styles.rxSection}>
              <span className={styles.rxSectionLabel}>Referral</span>
              <p>{rx.referralInfo}</p>
            </div>
          )}
          {rx.followUpInstructions?.trim() && (
            <div className={styles.rxSection}>
              <span className={styles.rxSectionLabel}>Follow-up instructions</span>
              <p>{rx.followUpInstructions}</p>
            </div>
          )}
          {rx.followUpRequired && (
            <div className={styles.rxSection}>
              <span className={styles.rxSectionLabel}>Follow-up required</span>
              <p>In {rx.followUpDays || "?"} days</p>
            </div>
          )}
          {rx.items?.length > 0 ? (
            <div className={styles.rxSection}>
              <span className={styles.rxSectionLabel}>Medicines ({rx.items.length})</span>
              <div className={styles.medTable}>
                <div className={styles.medTableHead}>
                  <span>Medicine</span><span>Dosage</span><span>Route</span>
                  <span>Frequency</span><span>Duration</span><span>Status</span>
                </div>
                {rx.items.map((item) => (
                  <div key={item.id} className={styles.medTableRow}>
                    <span>{item.medicineName}</span>
                    <span>{item.dosage || "—"}</span>
                    <span>{item.route || "Oral"}</span>
                    <span>{item.frequency || "—"}</span>
                    <span>{item.duration || "—"}</span>
                    <span>
                      <MedStatusBadge status={item.currentStatus || item.status} />
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className={styles.rxSection}>
              <span className={styles.rxSectionLabel}>Medicines</span>
              <p className={styles.rxEmptyNote}>No medicines listed in this prescription</p>
            </div>
          )}
          {!rx.advice?.trim() && !rx.recommendedTests?.trim() && !rx.referralInfo?.trim() && !rx.followUpInstructions?.trim() && !rx.items?.length && (
            <p className={styles.rxEmptyNote}>No additional details recorded for this prescription</p>
          )}
        </div>
      )}
    </div>
  );
}

function MedCard({ med, status }) {
  const endStr = med.endDate
    ? new Date(med.endDate).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" })
    : "—";

  return (
    <div className={`${styles.medCard} ${styles[`medCard_${status}`]}`}>
      <div className={styles.medName}>{med.medicineName}</div>
      <div className={styles.medDetail}>{med.dosage} · {med.route || "Oral"}</div>
      <div className={styles.medDetail}>{med.frequency} · {med.duration}</div>
      {med.instructions && <div className={styles.medInstr}>{med.instructions}</div>}
      <div className={styles.medFooter}>
        <MedStatusBadge status={status} />
        <span className={styles.medEnd}>
          {status === "active" ? `Until ${endStr}` : `Ended ${endStr}`}
        </span>
      </div>
    </div>
  );
}

function MedStatusBadge({ status }) {
  const cfg = {
    active: { icon: <CheckCircle size={14} strokeWidth={1.5} />, cls: styles.badge_active, label: "Active" },
    completed: { icon: <Clock size={14} strokeWidth={1.5} />, cls: styles.badge_completed, label: "Completed" },
    discontinued: { icon: <XCircle size={14} strokeWidth={1.5} />, cls: styles.badge_discontinued, label: "Discontinued" },
  };
  const c = cfg[status] || cfg.completed;
  return (
    <span className={`${styles.medBadge} ${c.cls}`}>
      {c.icon} {c.label}
    </span>
  );
}

function DocumentCard({ doc }) {
  return (
    <div className={styles.docCard}>
      <div className={styles.docIcon}><FileText size={16} strokeWidth={1.5} /></div>
      <div className={styles.docBody}>
        <div className={styles.docTitle}>{doc.recordTitle || "Document"}</div>
        <div className={styles.docMeta}>
          {doc.recordType?.replace("_", " ")} ·{" "}
          {doc.recordDate ? new Date(doc.recordDate).toLocaleDateString("en-IN") : ""}
        </div>
        {doc.description && <p className={styles.docDesc}>{doc.description}</p>}
        {doc.attachments?.map((att) => (
          <a key={att.id} href={getFullFileUrl(att.fileUrl)} target="_blank" rel="noopener noreferrer"
            download
            className={styles.attLink}>
            <Download size={14} strokeWidth={1.5} /> {att.fileName}
          </a>
        ))}
      </div>
    </div>
  );
}

function EmptyState({ text }) {
  return <div className={styles.empty}><FileText size={24} strokeWidth={1.5} /><p>{text}</p></div>;
}

function LoadingState() {
  return (
    <div className={styles.loading}>
      <div className={styles.spinner} />
      <p>Loading clinical history</p>
    </div>
  );
}

function ErrorState({ message, onRetry }) {
  return (
    <div className={styles.error}>
      <AlertCircle size={24} strokeWidth={1.5} />
      <p>{message}</p>
      <button onClick={onRetry}>Retry</button>
    </div>
  );
}
