import React, { useState, useEffect } from "react";
import { MyPatientsSkeleton } from "../../components/Skeletons";

import { useNavigate } from "react-router-dom";
import {
  Search,
  Filter,
  Users,
  Phone,
  Calendar,
  MessageSquare,
  TrendingUp,
  ChevronDown,
  Activity,
  FileText,
  CheckCircle,
} from "lucide-react";
import DoctorSidebar from "../../components/DoctorSidebar/DoctorSidebar";
import styles from "./MyPatients.module.css";
import { performLogout } from "../../utils/auth";
import { consultationApi } from "../../utils/api";
import DoctorPatientHistory from "../DoctorPatientHistory/DoctorPatientHistory";

export default function MyPatients() {
  const navigate = useNavigate();
  const doctorId = localStorage.getItem("userId");
  const [patients, setPatients] = useState([]);
  const [filteredPatients, setFilteredPatients] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [sortBy, setSortBy] = useState("consultations");
  const [expandedPatient, setExpandedPatient] = useState(null);
  const [historyPatientId, setHistoryPatientId] = useState(null);

  /*
  ==================================================
  LOGOUT
  ==================================================
  */

  const handleLogout = () => performLogout();

  // Fetch consultations and process patient data
  useEffect(() => {
    const fetchPatients = async () => {
      try {
        setLoading(true);
        const response = await consultationApi.getDoctorConsultations();
        const consultations = response.data.consultations || [];

        // Group consultations by patient
        const patientMap = {};

        consultations.forEach((consultation) => {
          const patientId = consultation.patient?._id;
          if (patientId) {
            if (!patientMap[patientId]) {
              patientMap[patientId] = {
                id: patientId,
                name: consultation.patient?.name || "Unknown",
                email: consultation.patient?.email || "",
                phone: consultation.patient?.phone || "N/A",
                age: consultation.patient?.age || "N/A",
                gender: consultation.patient?.gender || "N/A",
                bloodType: consultation.patient?.bloodType || "N/A",
                consultations: [],
                conditions: new Set(),
                consultationTypes: new Set(),
                totalSessions: 0,
                completedSessions: 0,
                lastConsultationDate: null,
              };
            }

            patientMap[patientId].consultations.push(consultation);
            patientMap[patientId].conditions.add(consultation.currentProblem);
            patientMap[patientId].consultationTypes.add(
              consultation.consultationType,
            );
            patientMap[patientId].totalSessions++;

            if (consultation.status === "completed") {
              patientMap[patientId].completedSessions++;
            }

            const consultationDate = new Date(consultation.consultationDate);
            if (
              !patientMap[patientId].lastConsultationDate ||
              consultationDate > patientMap[patientId].lastConsultationDate
            ) {
              patientMap[patientId].lastConsultationDate = consultationDate;
            }
          }
        });

        // Convert Sets to Arrays and sort
        const processedPatients = Object.values(patientMap).map((p) => ({
          ...p,
          conditions: Array.from(p.conditions),
          consultationTypes: Array.from(p.consultationTypes),
        }));

        setPatients(processedPatients);
        setFilteredPatients(processedPatients);
      } catch (error) {
        console.error("Failed to fetch patients:", error);
      } finally {
        setLoading(false);
      }
    };

    fetchPatients();
  }, []);

  // Search and filter patients
  useEffect(() => {
    let filtered = patients;

    // Search by name
    if (searchQuery) {
      filtered = filtered.filter((patient) =>
        patient.name.toLowerCase().includes(searchQuery.toLowerCase()),
      );
    }

    // Sort
    if (sortBy === "consultations") {
      filtered.sort((a, b) => b.totalSessions - a.totalSessions);
    } else if (sortBy === "name") {
      filtered.sort((a, b) => a.name.localeCompare(b.name));
    } else if (sortBy === "recent") {
      filtered.sort(
        (a, b) =>
          new Date(b.lastConsultationDate) - new Date(a.lastConsultationDate),
      );
    }

    setFilteredPatients(filtered);
  }, [searchQuery, sortBy, patients]);

  const formatDate = (date) => {
    if (!date) return "N/A";
    return new Date(date).toLocaleDateString("en-IN", {
      day: "numeric",
      month: "short",
      year: "numeric",
    });
  };

  if (loading) {
    return <MyPatientsSkeleton />;
  }

  return (
    <div className={styles.dashboardLayout}>
      <DoctorSidebar onLogout={handleLogout} />

      <main className={styles.mainContent}>
        <div className={styles.wrapper}>
          {/* Header */}
          <div className={styles.header}>
            <div>
              <h1 className={styles.title}>My patients</h1>
              <p className={styles.subtitle}>
                Manage and view all your patients&apos; consultation history
              </p>
            </div>
            <div className={styles.statsOverview}>
              <div className={`${styles.statBox} ${styles.statBoxAccent}`}>
                <div className={styles.statBoxIcon}>
                  <Users size={18} strokeWidth={1.5} />
                </div>
                <div>
                  <p className={styles.statLabel}>Total patients</p>
                  <p className={styles.statValue}>{patients.length}</p>
                </div>
              </div>
              <div className={styles.statBox}>
                <div className={styles.statBoxIcon}>
                  <TrendingUp size={18} strokeWidth={1.5} />
                </div>
                <div>
                  <p className={styles.statLabel}>Total consultations</p>
                  <p className={styles.statValue}>
                    {patients.reduce((sum, p) => sum + p.totalSessions, 0)}
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Controls */}
          <div className={styles.controls}>
            <div className={styles.searchBox}>
              <Search size={16} strokeWidth={1.5} />
              <input
                type="text"
                placeholder="Search patients by name"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </div>

            <div className={styles.filterBox}>
              <Filter size={16} strokeWidth={1.5} />
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value)}
              >
                <option value="consultations">Most consultations</option>
                <option value="recent">Most recent</option>
                <option value="name">Name (A–Z)</option>
              </select>
            </div>
          </div>

          {/* Patient List */}
          {filteredPatients.length === 0 ? (
            <div className={styles.emptyState}>
              <Users size={40} strokeWidth={1.5} />
              <h2>No patients found</h2>
              <p>
                {searchQuery
                  ? "Try adjusting your search criteria"
                  : "You haven't had any consultations yet"}
              </p>
            </div>
          ) : (
            <div className={styles.patientsList}>
              {filteredPatients.map((patient) => (
                <div
                  key={patient.id}
                  className={`${styles.patientCard} ${
                    expandedPatient === patient.id ? styles.patientCardExpanded : ""
                  }`}
                >
                  <div className={styles.cardHeader}>
                    <div className={styles.patientInfo}>
                      <div className={styles.avatar}>
                        {patient.name.charAt(0).toUpperCase()}
                      </div>
                      <div className={styles.patientBasicInfo}>
                        <h3 className={styles.patientName}>{patient.name}</h3>
                        <p className={styles.patientEmail}>{patient.email}</p>
                      </div>
                    </div>

                    <div className={styles.quickStats}>
                      <div className={styles.stat}>
                        <FileText size={14} strokeWidth={1.5} className={styles.statIcon} />
                        <span className={styles.statText}>
                          {patient.totalSessions} consultations
                        </span>
                      </div>
                      <div className={styles.stat}>
                        <CheckCircle size={14} strokeWidth={1.5} className={styles.statIcon} />
                        <span className={styles.statText}>
                          {patient.completedSessions} completed
                        </span>
                      </div>
                    </div>

                    <button
                      className={styles.aiIntelligenceBtn}
                      title="Health intelligence"
                      onClick={(e) => {
                        e.stopPropagation();
                        setHistoryPatientId(patient.id);
                      }}
                    >
                      <Activity size={14} strokeWidth={1.5} />
                      <span>Health intelligence</span>
                    </button>
                    <button
                      className={styles.expandBtn}
                      onClick={() =>
                        setExpandedPatient(
                          expandedPatient === patient.id ? null : patient.id,
                        )
                      }
                    >
                      <ChevronDown
                        size={18}
                        strokeWidth={1.5}
                        className={`${styles.expandIcon} ${
                          expandedPatient === patient.id ? styles.expandIconOpen : ""
                        }`}
                      />
                    </button>
                  </div>

                  {expandedPatient === patient.id && (
                    <div className={styles.cardDetails}>
                      {/* Personal Info */}
                      <div className={styles.detailSection}>
                        <h4 className={styles.sectionTitle}>
                          Personal information
                        </h4>
                        <div className={styles.detailsGrid}>
                          <div className={styles.detailItem}>
                            <span className={styles.label}>Phone</span>
                            <span className={styles.value}>
                              <Phone size={14} strokeWidth={1.5} />
                              {patient.phone}
                            </span>
                          </div>
                          <div className={styles.detailItem}>
                            <span className={styles.label}>Age</span>
                            <span className={styles.value}>{patient.age}</span>
                          </div>
                          <div className={styles.detailItem}>
                            <span className={styles.label}>Gender</span>
                            <span className={styles.value}>
                              {patient.gender}
                            </span>
                          </div>
                          <div className={styles.detailItem}>
                            <span className={styles.label}>Blood type</span>
                            <span className={styles.value}>
                              {patient.bloodType}
                            </span>
                          </div>
                        </div>
                      </div>

                      {/* Consultation Details */}
                      <div className={styles.detailSection}>
                        <h4 className={styles.sectionTitle}>
                          Consultation details
                        </h4>
                        <div className={styles.consultationMetrics}>
                          <div className={styles.metric}>
                            <span className={styles.metricLabel}>
                              <Calendar size={14} strokeWidth={1.5} />
                              Last consultation
                            </span>
                            <span className={styles.metricValue}>
                              {formatDate(patient.lastConsultationDate)}
                            </span>
                          </div>
                          <div className={styles.metric}>
                            <span className={styles.metricLabel}>
                              <MessageSquare size={14} strokeWidth={1.5} />
                              Consultation types
                            </span>
                            <span className={styles.metricValue}>
                              {patient.consultationTypes
                                .map(
                                  (t) => t.charAt(0).toUpperCase() + t.slice(1),
                                )
                                .join(", ")}
                            </span>
                          </div>
                        </div>
                      </div>

                      {/* Conditions */}
                      <div className={styles.detailSection}>
                        <h4 className={styles.sectionTitle}>
                          Conditions consulted for
                        </h4>
                        <div className={styles.conditionsList}>
                          {patient.conditions.map((condition, idx) => (
                            <span key={idx} className={styles.conditionTag}>
                              {condition}
                            </span>
                          ))}
                        </div>
                      </div>

                      {/* Consultation History */}
                      <div className={styles.detailSection}>
                        <h4 className={styles.sectionTitle}>
                          Recent consultations
                        </h4>
                        <div className={styles.consultationHistory}>
                          {patient.consultations
                            .slice(0, 5)
                            .map((consultation, idx) => (
                              <div key={idx} className={styles.historyItem}>
                                <div className={styles.historyDate}>
                                  {formatDate(consultation.consultationDate)}
                                </div>
                                <div className={styles.historyDetails}>
                                  <p className={styles.historyProblem}>
                                    {consultation.currentProblem}
                                  </p>
                                  <p className={styles.historyTime}>
                                    {consultation.startTime} -{" "}
                                    {consultation.endTime}
                                  </p>
                                </div>
                                <span
                                  className={`${styles.historyStatus} ${styles[`status-${consultation.status}`]}`}
                                >
                                  {consultation.status}
                                </span>
                              </div>
                            ))}
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </main>

      {/* AI Health Intelligence Modal */}
      {historyPatientId && (
        <DoctorPatientHistory
          patientId={historyPatientId}
          doctorId={doctorId}
          onClose={() => setHistoryPatientId(null)}
        />
      )}
    </div>
  );
}
