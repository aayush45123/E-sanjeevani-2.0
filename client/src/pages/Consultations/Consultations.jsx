import React, { useState, useEffect } from "react";
import { ConsultationsSkeleton } from "../../components/Skeletons";

import {
  Search,
  Filter,
  Clock,
  Phone,
  Video,
  FileText,
  Calendar,
  ArrowRight,
  MapPin,
  CheckCircle,
  Lightbulb,
} from "lucide-react";
import Sidebar from "../../components/Sidebar/Sidebar";
import styles from "./Consultations.module.css";
import { useNavigate } from "react-router-dom";
import { consultationApi } from "../../utils/api";
import { formatDoctorName } from "../../utils/doctorUtils";
import toast from "react-hot-toast";

export default function Consultations() {
  const [activeTab, setActiveTab] = useState("upcoming");
  const [consultations, setConsultations] = useState([]);
  const [doctors, setDoctors] = useState([]);
  const [loading, setLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [specialization, setSpecialization] = useState("");
  const [showNearMe, setShowNearMe] = useState(false);
  const [userLocation, setUserLocation] = useState(null);
  const [locationLoading, setLocationLoading] = useState(false);
  const navigate = useNavigate();

  /*
  ==================================================
  FETCH PATIENT CONSULTATIONS
  ==================================================
  */

  useEffect(() => {
    if (activeTab === "history" || activeTab === "upcoming") {
      fetchConsultations();
    }
  }, [activeTab]);

  /*
  ==================================================
  FETCH DOCTORS
  ==================================================
  */

  useEffect(() => {
    if (activeTab === "doctors") {
      if (showNearMe && userLocation) {
        fetchDoctorsNearMe();
      } else {
        fetchDoctors();
      }
    }
  }, [activeTab, specialization, showNearMe, userLocation]);

  const fetchConsultations = async () => {
    try {
      setLoading(true);

      const response = await consultationApi.getMyConsultations();

      setConsultations(response.data.consultations || []);
    } catch (error) {
      console.error("Failed to fetch consultations:", error);
    } finally {
      setLoading(false);
    }
  };

  const fetchDoctors = async () => {
    try {
      setLoading(true);

      const response = await consultationApi.getAvailableDoctors({
        specialization: specialization || undefined,
      });

      setDoctors(response.data.doctors || []);
    } catch (error) {
      console.error("Failed to fetch doctors:", error);
    } finally {
      setLoading(false);
    }
  };

  const fetchDoctorsNearMe = async () => {
    try {
      setLoading(true);

      const response = await consultationApi.getDoctorsNearMe({
        latitude: userLocation.latitude,
        longitude: userLocation.longitude,
        radiusKm: 50,
        specialization: specialization || undefined,
      });

      setDoctors(response.data.data.doctors || []);
    } catch (error) {
      console.error("Failed to fetch nearby doctors:", error);
    } finally {
      setLoading(false);
    }
  };

  const handleGetUserLocation = () => {
    setLocationLoading(true);

    if (!navigator.geolocation) {
      toast.error("Geolocation is not supported by your browser");
      setLocationLoading(false);
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (position) => {
        const { latitude, longitude } = position.coords;
        setUserLocation({ latitude, longitude });
        setShowNearMe(true);
        setLocationLoading(false);
        toast.success("Location acquired. Showing nearby doctors.");
      },
      (error) => {
        let message = "Unable to get your location";
        if (error.code === error.PERMISSION_DENIED) {
          message = "Location permission denied. Please enable it in browser settings.";
        } else if (error.code === error.POSITION_UNAVAILABLE) {
          message = "Location unavailable. Please try again.";
        }
        toast.error(message);
        setLocationLoading(false);
      },
    );
  };

  /*
  ==================================================
  NAVIGATE TO FULL CONSULTATION FORM
  ==================================================
  */

  const handleBookConsultation = (doctor) => {
    navigate("/consultation-booking", {
      state: {
        doctor,
      },
    });
  };

  /*
  ==================================================
  STATUS COLORS
  ==================================================
  */

  const getStatusClass = (status) => {
    switch (status) {
      case "scheduled":
        return styles.scheduled;
      case "ongoing":
        return styles.ongoing;
      case "completed":
        return styles.completed;
      case "cancelled":
        return styles.cancelled;
      default:
        return styles.defaultStatus;
    }
  };

  /*
  ==================================================
  SEPARATE CONSULTATIONS INTO UPCOMING & HISTORY
  ==================================================
  */

  const separateConsultations = () => {
    const now = new Date();

    const upcoming = consultations
      .filter((consultation) => {
        const consultationDate = new Date(consultation.consultationDate);
        // Upcoming: scheduled status OR future date
        return consultation.status === "scheduled" || consultationDate > now;
      })
      .sort((a, b) => {
        return new Date(a.consultationDate) - new Date(b.consultationDate);
      });

    const history = consultations
      .filter((consultation) => {
        const consultationDate = new Date(consultation.consultationDate);
        // History: completed status OR past date
        return (
          consultation.status === "completed" ||
          (consultationDate <= now && consultation.status !== "scheduled")
        );
      })
      .sort((a, b) => {
        return new Date(b.consultationDate) - new Date(a.consultationDate);
      });

    return { upcoming, history };
  };

  const { upcoming, history } = separateConsultations();

  if (loading) {
    return <ConsultationsSkeleton />;
  }

  return (
    <div className={styles.dashboardLayout}>
      <Sidebar />

      <main className={styles.mainContent}>
        <div className={styles.contentWrapper}>
          {/* ================= HEADER ================= */}

          <div className={styles.pageHeader}>
            <h1 className={styles.pageTitle}>Consultations</h1>
            <p className={styles.pageSubtitle}>
              Manage upcoming visits, review past consultations, and connect with doctors
            </p>
          </div>

          {/* ================= TABS ================= */}

          <div className={styles.tabsContainer}>
            <button
              className={`${styles.tabButton} ${
                activeTab === "upcoming" ? styles.activeTab : ""
              }`}
              onClick={() => setActiveTab("upcoming")}
            >
              Upcoming consultations
            </button>

            <button
              className={`${styles.tabButton} ${
                activeTab === "history" ? styles.activeTab : ""
              }`}
              onClick={() => setActiveTab("history")}
            >
              Consultation history
            </button>

            <button
              className={`${styles.tabButton} ${
                activeTab === "doctors" ? styles.activeTab : ""
              }`}
              onClick={() => setActiveTab("doctors")}
            >
              Available doctors
            </button>
          </div>

          {/* ================= UPCOMING CONSULTATIONS TAB ================= */}

          {activeTab === "upcoming" && (
            <div className={styles.historySection}>
              {loading ? (
                <div className={styles.loadingState}>
                  <div className={styles.spinner}></div>
                </div>
              ) : upcoming.length === 0 ? (
                <div className={styles.emptyState}>
                  <FileText size={24} strokeWidth={1.5} className={styles.emptyIcon} />
                  <p className={styles.emptyTitle}>No upcoming consultations</p>
                  <p className={styles.emptySub}>
                    Book a consultation with an available doctor
                  </p>
                </div>
              ) : (
                <div className={styles.consultationList}>
                  {upcoming.map((consultation) => (
                    <div
                      key={consultation._id}
                      className={`${styles.consultationCard} ${styles.consultationCardUpcoming}`}
                    >
                      <div className={styles.cardHeader}>
                        <div className={styles.doctorProfile}>
                          <div className={styles.avatar}>
                            {consultation.doctor?.name?.charAt(0) || "D"}
                          </div>
                          <div className={styles.doctorInfoText}>
                            <h3 className={styles.doctorName}>
                              {formatDoctorName(consultation.doctor?.name)}
                            </h3>
                            <p className={styles.specialization}>
                              {consultation.doctor?.specialization ||
                                "Specialist"}
                            </p>
                          </div>
                        </div>
                        <span
                          className={`${styles.statusBadge} ${getStatusClass(
                            consultation.status,
                          )}`}
                        >
                          {consultation.status}
                        </span>
                      </div>

                      <div className={styles.cardDetails}>
                        <div className={styles.detailRow}>
                          <span className={styles.detailLabel}>Symptoms</span>
                          <span className={styles.detailValue}>
                            {consultation.symptoms || "Not provided"}
                          </span>
                        </div>
                        <div className={styles.detailRow}>
                          <span className={styles.detailLabel}>
                            Current problem
                          </span>
                          <span className={styles.detailValue}>
                            {consultation.currentProblem || "Not provided"}
                          </span>
                        </div>
                      </div>

                      <div className={styles.cardFooter}>
                        <div className={styles.metaInfo}>
                          <div className={styles.metaItem}>
                            <Calendar size={14} strokeWidth={1.5} />
                            <span>
                              {new Date(
                                consultation.consultationDate,
                              ).toLocaleDateString(undefined, {
                                month: "short",
                                day: "numeric",
                                year: "numeric",
                              })}
                            </span>
                          </div>
                          <div className={styles.metaItem}>
                            <Clock size={14} strokeWidth={1.5} />
                            <span>
                              {consultation.startTime} - {consultation.endTime}
                            </span>
                          </div>
                          <div className={styles.metaItemBadge}>
                            {consultation.consultationType || "Video"}
                          </div>
                        </div>

                        <button
                          className={styles.joinBtn}
                          onClick={() =>
                            navigate(`/video-call/${consultation._id}`)
                          }
                        >
                          <span>Join call</span>
                          <ArrowRight size={14} strokeWidth={1.5} />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* ================= HISTORY TAB ================= */}

          {activeTab === "history" && (
            <div className={styles.historySection}>
              {loading ? (
                <div className={styles.loadingState}>
                  <div className={styles.spinner}></div>
                </div>
              ) : history.length === 0 ? (
                <div className={styles.emptyState}>
                  <FileText size={24} strokeWidth={1.5} className={styles.emptyIcon} />
                  <p className={styles.emptyTitle}>No consultation history</p>
                  <p className={styles.emptySub}>
                    Your completed consultations will appear here
                  </p>
                </div>
              ) : (
                <div className={styles.consultationList}>
                  {history.map((consultation) => (
                    <div
                      key={consultation._id}
                      className={styles.consultationCard}
                    >
                      <div className={styles.cardHeader}>
                        <div className={styles.doctorProfile}>
                          <div className={styles.avatar}>
                            {consultation.doctor?.name?.charAt(0) || "D"}
                          </div>
                          <div className={styles.doctorInfoText}>
                            <h3 className={styles.doctorName}>
                              {formatDoctorName(consultation.doctor?.name)}
                            </h3>
                            <p className={styles.specialization}>
                              {consultation.doctor?.specialization ||
                                "Specialist"}
                            </p>
                          </div>
                        </div>
                        <span
                          className={`${styles.statusBadge} ${getStatusClass(
                            consultation.status,
                          )}`}
                        >
                          {consultation.status}
                        </span>
                      </div>

                      <div className={styles.cardDetails}>
                        <div className={styles.detailRow}>
                          <span className={styles.detailLabel}>Symptoms</span>
                          <span className={styles.detailValue}>
                            {consultation.symptoms || "Not provided"}
                          </span>
                        </div>
                        <div className={styles.detailRow}>
                          <span className={styles.detailLabel}>
                            Current problem
                          </span>
                          <span className={styles.detailValue}>
                            {consultation.currentProblem || "Not provided"}
                          </span>
                        </div>
                      </div>

                      <div className={styles.cardFooter}>
                        <div className={styles.metaInfo}>
                          <div className={styles.metaItem}>
                            <Calendar size={14} strokeWidth={1.5} />
                            <span>
                              {new Date(
                                consultation.consultationDate,
                              ).toLocaleDateString(undefined, {
                                month: "short",
                                day: "numeric",
                                year: "numeric",
                              })}
                            </span>
                          </div>
                          <div className={styles.metaItem}>
                            <Clock size={14} strokeWidth={1.5} />
                            <span>
                              {consultation.startTime} - {consultation.endTime}
                            </span>
                          </div>
                          <div className={styles.metaItemBadge}>
                            {consultation.consultationType || "Video"}
                          </div>
                        </div>

                        {consultation.status === "completed" ? (
                          <button
                            className={styles.viewPrescriptionBtn}
                            onClick={() => navigate("/clinical-records")}
                          >
                            <FileText size={14} strokeWidth={1.5} /> View prescription
                          </button>
                        ) : consultation.status !== "cancelled" ? (
                          <button
                            className={styles.joinBtn}
                            onClick={() =>
                              navigate(`/video-call/${consultation._id}`)
                            }
                          >
                            <span>Join call</span>
                            <ArrowRight size={14} strokeWidth={1.5} />
                          </button>
                        ) : (
                          <span className={styles.cancelledNote}>Cancelled</span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* ================= DOCTORS TAB ================= */}

          {activeTab === "doctors" && (
            <div className={styles.doctorsSection}>
              {/* FILTERS */}

              <div className={styles.filterBar}>
                <div className={styles.searchBox}>
                  <Search size={16} strokeWidth={1.5} className={styles.filterIcon} />
                  <input
                    type="text"
                    placeholder="Search doctor by name"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                  />
                </div>

                <div className={styles.selectBox}>
                  <Filter size={16} strokeWidth={1.5} className={styles.filterIcon} />
                  <select
                    value={specialization}
                    onChange={(e) => setSpecialization(e.target.value)}
                  >
                    <option value="">All specializations</option>
                    <option value="Cardiology">Cardiology</option>
                    <option value="Dermatology">Dermatology</option>
                    <option value="Neurology">Neurology</option>
                    <option value="Orthopedics">Orthopedics</option>
                    <option value="General Medicine">General Medicine</option>
                  </select>
                </div>

                {/* Doctors Near Me Button */}
                <button
                  className={`${styles.nearMeButton} ${showNearMe ? styles.active : ""}`}
                  onClick={handleGetUserLocation}
                  disabled={locationLoading}
                  title="Find doctors near your location"
                >
                  <MapPin size={16} strokeWidth={1.5} />
                  <span>{locationLoading ? "Getting location" : "Doctors near me"}</span>
                </button>
              </div>

              {/* Location Info */}
              {showNearMe && userLocation && (
                <div className={styles.locationInfo}>
                  <CheckCircle size={16} strokeWidth={1.5} />
                  <span>Showing doctors within 50km of your location</span>
                </div>
              )}

              {/* DOCTOR GRID */}

              {loading ? (
                <div className={styles.loadingState}>
                  <div className={styles.spinner}></div>
                </div>
              ) : doctors.length === 0 ? (
                <div className={styles.emptyState}>
                  <FileText size={24} strokeWidth={1.5} className={styles.emptyIcon} />
                  <p className={styles.emptyTitle}>No doctors found</p>
                  {showNearMe && (
                    <div className={styles.emptyLocationNote}>
                      <p>
                        No doctors with clinic addresses in your area yet
                      </p>
                      <p className={styles.emptyTipRow}>
                        <Lightbulb size={14} strokeWidth={1.5} />
                        <span>
                          Encourage doctors to add their clinic location in their profile settings
                        </span>
                      </p>
                    </div>
                  )}
                </div>
              ) : (
                <div className={styles.doctorsGrid}>
                  {doctors.map((doctor) => (
                    <div key={doctor._id} className={styles.doctorCard}>
                      {/* Distance Badge */}
                      {showNearMe && doctor.distanceInKm && (
                        <div className={styles.distanceBadge}>
                          <MapPin size={14} strokeWidth={1.5} /> {doctor.distanceInKm.toFixed(1)} km away
                        </div>
                      )}

                      <div className={styles.doctorAvatar}>
                        {doctor.name?.charAt(0) || "D"}
                      </div>

                      <h3>{formatDoctorName(doctor.name)}</h3>

                      <p className={styles.docSpec}>
                        {doctor.specialization || "Specialist"}
                      </p>
                      <p className={styles.docQual}>
                        {doctor.qualification || "Qualified"}
                      </p>
                      <p className={styles.docExp}>
                        {doctor.experience || 0} years exp
                      </p>

                      <div className={styles.actionRow}>
                        <button className={styles.iconBtn}>
                          <Video size={16} strokeWidth={1.5} />
                        </button>

                        <button className={styles.iconBtn}>
                          <Phone size={16} strokeWidth={1.5} />
                        </button>

                        <button
                          className={styles.bookBtn}
                          onClick={() => handleBookConsultation(doctor)}
                        >
                          Book appointment
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
