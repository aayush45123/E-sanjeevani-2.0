import React, { useState } from "react";
import {
  X,
  Download,
  Calendar,
  User,
  Stethoscope,
  Pill,
  ShieldCheck,
} from "lucide-react";
import { prescriptionApi, triggerBlobDownload } from "../../utils/api";
import styles from "./PrescriptionDetailsModal.module.css";

export default function PrescriptionDetailsModal({ isOpen, onClose, record }) {
  const [downloading, setDownloading] = useState(false);
  if (!isOpen || !record) return null;

  const handleDownloadPdf = async () => {
    const rxId = record.prescriptionId || record.id;
    try {
      setDownloading(true);
      const res = await prescriptionApi.downloadPrescriptionPdf(rxId);
      triggerBlobDownload(res.data, `prescription-${rxId}.pdf`);
    } catch (err) {
      console.error("Failed to download signed PDF:", err);
      alert("Failed to download prescription PDF. Please ensure you have valid authorization.");
    } finally {
      setDownloading(false);
    }
  };

  const dateStr = record.recordDate || record.createdAt
    ? new Date(record.recordDate || record.createdAt).toLocaleDateString("en-IN", {
        day: "numeric",
        month: "short",
        year: "numeric",
      })
    : "Recent";

  const medicines = record.prescriptionItems || record.items || [];
  const doctorName = record.doctorName
    ? `Dr. ${record.doctorName.replace(/^Dr\.\s*/i, "")}`
    : "Authorized Medical Officer";

  return (
    <div className={styles.modalOverlay} onClick={onClose}>
      <div className={styles.modalContainer} onClick={(e) => e.stopPropagation()}>
        {/* Header */}
        <div className={styles.modalHeader}>
          <div className={styles.headerTitleBox}>
            <div className={styles.headerIcon}>
              <ShieldCheck size={18} strokeWidth={1.5} />
            </div>
            <div>
              <h3 className={styles.modalTitle}>Digital prescription details</h3>
              <p className={styles.modalSubtitle}>eSanjeevani verified telemedicine consultation</p>
            </div>
          </div>
          <button className={styles.closeBtn} onClick={onClose} aria-label="Close modal">
            <X size={16} strokeWidth={1.5} />
          </button>
        </div>

        {/* Body */}
        <div className={styles.modalBody}>
          {/* Metadata Grid */}
          <div className={styles.infoGrid}>
            <div className={styles.infoBlock}>
              <span className={styles.infoLabel}>Prescribing doctor</span>
              <span className={styles.infoValue}>
                <Stethoscope size={16} strokeWidth={1.5} /> {doctorName}
              </span>
              <span className={styles.infoSub}>{record.hospitalName || "E-Sanjeevani Teleconsultation"}</span>
            </div>

            <div className={styles.infoBlock}>
              <span className={styles.infoLabel}>Patient & date</span>
              <span className={styles.infoValue}>
                <User size={16} strokeWidth={1.5} /> {record.patientName || "Patient"}
              </span>
              <span className={styles.infoSub}>
                <Calendar size={14} strokeWidth={1.5} />
                <span>{dateStr}</span>
              </span>
            </div>
          </div>

          {/* Diagnosis */}
          {record.diagnosis && (
            <div className={styles.diagnosisCard}>
              <span className={styles.diagnosisTag}>Clinical diagnosis</span>
              <h4 className={styles.diagnosisHeading}>{record.diagnosis}</h4>
            </div>
          )}

          {/* Medicines Table */}
          <div className={styles.medSection}>
            <div className={styles.sectionHeader}>
              <h4 className={styles.sectionTitle}>
                <Pill size={16} strokeWidth={1.5} /> Prescribed medicines ({medicines.length})
              </h4>
            </div>

            {medicines.length > 0 ? (
              <div className={styles.medTableWrapper}>
                <table className={styles.medTable}>
                  <thead>
                    <tr>
                      <th>#</th>
                      <th>Medicine</th>
                      <th>Dosage</th>
                      <th>Frequency</th>
                      <th>Duration</th>
                      <th>Route</th>
                    </tr>
                  </thead>
                  <tbody>
                    {medicines.map((med, idx) => (
                      <tr key={med.id || idx}>
                        <td className={styles.medIndexCell}>{idx + 1}</td>
                        <td>
                          <div className={styles.medNameCell}>{med.medicineName}</div>
                          {med.instructions && (
                            <div className={styles.medInstructionSub}>Notes: {med.instructions}</div>
                          )}
                        </td>
                        <td><span className={styles.medDosageCell}>{med.dosage || "As directed"}</span></td>
                        <td>{med.frequency || "—"}</td>
                        <td>{med.duration || "—"}</td>
                        <td>
                          <span className={styles.routeBadge}>{med.route || "Oral"}</span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className={styles.detailCard}>
                <p className={styles.emptyMedText}>
                  {record.prescription || "No structured medicines recorded for this consultation"}
                </p>
              </div>
            )}
          </div>

          {/* Additional Clinical Details */}
          <div className={styles.detailGrid}>
            {record.advice && (
              <div className={styles.detailCard}>
                <span className={styles.detailCardLabel}>Advice & recommendations</span>
                <p className={styles.detailCardText}>{record.advice}</p>
              </div>
            )}

            {record.recommendedTests && (
              <div className={styles.detailCard}>
                <span className={styles.detailCardLabel}>Recommended tests</span>
                <p className={styles.detailCardText}>{record.recommendedTests}</p>
              </div>
            )}

            {record.referralInfo && (
              <div className={styles.detailCard}>
                <span className={styles.detailCardLabel}>Specialist referral</span>
                <p className={styles.detailCardText}>{record.referralInfo}</p>
              </div>
            )}

            {record.followUpInstructions && (
              <div className={styles.detailCard}>
                <span className={styles.detailCardLabel}>Follow-up instructions</span>
                <p className={styles.detailCardText}>{record.followUpInstructions}</p>
              </div>
            )}

            {record.followUpRequired && record.followUpDays && (
              <div className={`${styles.detailCard} ${styles.followUpCard}`}>
                <span className={styles.followUpLabel}>Follow-up schedule</span>
                <p className={styles.followUpText}>
                  Recommended follow-up appointment in {record.followUpDays} days
                </p>
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className={styles.modalFooter}>
          {record.prescriptionPdfUrl ? (
            <button
              type="button"
              onClick={handleDownloadPdf}
              disabled={downloading}
              className={styles.downloadPdfBtn}
            >
              <Download size={16} strokeWidth={1.5} /> {downloading ? "Downloading..." : "Download signed PDF"}
            </button>
          ) : (
            <div className={styles.archiveNote}>
              Digital record archived in verified electronic health record
            </div>
          )}

          <button className={styles.closeModalBtn} onClick={onClose}>
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
