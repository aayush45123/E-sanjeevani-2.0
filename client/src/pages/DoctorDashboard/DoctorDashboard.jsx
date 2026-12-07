import React, { useEffect, useState } from "react";
import { DoctorDashboardSkeleton } from "../../components/Skeletons";

import {
  Users,
  Calendar,
  CheckCircle,
  Clock,
  Video,
  Phone,
  ChevronRight,
  TrendingUp,
  AlertCircle,
  AlertTriangle,
  Info,
} from "lucide-react";
import io from "socket.io-client";
import DoctorSidebar from "../../components/DoctorSidebar/DoctorSidebar";
import NotificationService from "../../utils/notificationService";
import { useNavigate } from "react-router-dom";
import styles from "./DoctorDashboard.module.css";
import {
  authApi,
  consultationApi,
  apiClient,
  feedbackApi,
  analyticsApi,
} from "../../utils/api";
import { performLogout } from "../../utils/auth";
import { getCleanDoctorName, formatDoctorName } from "../../utils/doctorUtils";
import toast from "react-hot-toast";

export default function DoctorDashboard({ isProfileIncomplete = false }) {
  const navigate = useNavigate();
  const [user, setUser] = useState(null);
  const [consultations, setConsultations] = useState([]);
  const [todaySchedule, setTodaySchedule] = useState([]);
  const [urgencyMap, setUrgencyMap] = useState({}); // Map consultation ID to urgency data
  const [loading, setLoading] = useState(true);
  const [showAllPatients, setShowAllPatients] = useState(false);
  const [weeklyData, setWeeklyData] = useState([10, 10, 10, 10, 10, 10, 10]);
  const [consultationCounts, setConsultationCounts] = useState([
    0, 0, 0, 0, 0, 0, 0,
  ]);
  const [dayLabels, setDayLabels] = useState([
    "Sun",
    "Mon",
    "Tue",
    "Wed",
    "Thu",
    "Fri",
    "Sat",
  ]);
  const [profileStatus, setProfileStatus] = useState({
    clinicAddressComplete: false,
    missingItems: [],
  });

  const [doctorRating, setDoctorRating] = useState(null);
  const [followUps, setFollowUps] = useState([]);
  const [overviewStats, setOverviewStats] = useState(null);
  const [stats, setStats] = useState({
    totalPatients: 0,
    todayConsultations: 0,
    completedToday: 0,
    completedSessions: 0,
    avgRating: "—",
  });


  /*
  ==================================================
  FETCH LOGGED IN DOCTOR + CONSULTATIONS
  ==================================================
  */

  useEffect(() => {
    async function init() {
      try {
        const [userRes, consultationRes, statusRes, followUpRes, overviewRes] = await Promise.all([
          authApi.me().catch((err) => {
            if (err.status === 401 || err.response?.status === 401) {
              performLogout();
            }
            return null;
          }),
          consultationApi.getDoctorConsultations().catch((err) => {
            console.error("Failed to fetch doctor consultations:", err);
            return { data: { consultations: [] } };
          }),
          consultationApi.checkDoctorProfileStatus?.().catch(() => null),
          analyticsApi.getDoctorFollowUps?.().catch(() => ({ data: { data: [] } })),
          analyticsApi.getDoctorOverview?.().catch(() => ({ data: { data: null } })),
        ]);

        let doctorData = null;
        if (userRes?.data) {
          doctorData = userRes.data.user || userRes.data;
          setUser(doctorData);
        }

        let ratingData = null;
        if (doctorData?.id) {
          try {
            const ratingRes = await feedbackApi.getDoctorRating(doctorData.id);
            ratingData = ratingRes?.data?.data || ratingRes?.data;
            setDoctorRating(ratingData);
          } catch (rErr) {
            console.warn("Could not fetch doctor rating:", rErr);
          }
        }

        const allConsultations = consultationRes?.data?.consultations || [];
        setConsultations(allConsultations);
        calculateStats(allConsultations, ratingData);

        if (followUpRes?.data?.data) {
          setFollowUps(followUpRes.data.data);
        }

        if (overviewRes?.data?.data) {
          setOverviewStats(overviewRes.data.data);
        }

        if (statusRes?.data) {
          setProfileStatus({
            clinicAddressComplete: statusRes.data.clinicAddressComplete || false,
            hasClinic: statusRes.data.hasClinic || false,
            missingItems: statusRes.data.missingItems || [],
          });
        }
      } catch (err) {
        console.error(err);
      } finally {
        setLoading(false);
      }
    }

    init();
  }, []);

  const handleCompleteFollowUp = async (consultationId) => {
    try {
      await analyticsApi.updateFollowUpStatus(consultationId, "completed");
      setFollowUps((prev) =>
        prev.map((f) =>
          f.consultationId === consultationId ? { ...f, status: "completed" } : f
        )
      );
      toast.success("Follow-up marked as completed!");
    } catch (err) {
      console.error("Failed to update follow-up status:", err);
      toast.error("Could not update follow-up status");
    }
  };

  // ─── Refetch profile status (called after doctor saves clinic address) ────
  const refreshProfileStatus = async () => {
    try {
      const statusRes = await consultationApi.checkDoctorProfileStatus?.();
      if (statusRes?.data) {
        setProfileStatus({
          clinicAddressComplete: statusRes.data.clinicAddressComplete || false,
          hasClinic: statusRes.data.hasClinic || false,
          missingItems: statusRes.data.missingItems || [],
        });
      }
    } catch (err) {
      console.log("Profile status check not available (backward compatible)");
    }
  };

  // ── Socket listener for consultation notifications ───────────────────────
  useEffect(() => {
const SOCKET_URL =
    import.meta.env.VITE_API_URL?.replace(/\/api\/?$/, "");
        const socket = io(SOCKET_URL, { transports: ["websocket"] });

    socket.on(
      "participant-waiting",
      ({ waitingUserRole, waitingUserName, message }) => {
        console.log(`⏳ ${message}`);
        const roleText = waitingUserRole === "doctor" ? "Dr." : "Patient";
        NotificationService.showToast(
          `${roleText} ${waitingUserName} is waiting for you to join the consultation!`,
          "warning",
        );
        // Play alert sound
        NotificationService.playSound("alert");
      },
    );

    return () => {
      socket.disconnect();
    };
  }, []);

  // ── Refetch profile status when window regains focus ───────────────────────
  useEffect(() => {
    const handleFocus = () => {
      refreshProfileStatus();
    };

    window.addEventListener("focus", handleFocus);
    return () => window.removeEventListener("focus", handleFocus);
  }, []);

  /*
  ==================================================
  CALCULATE DASHBOARD STATS
  ==================================================
  */

  const calculateStats = (data, ratingDataParam = null) => {
    const uniquePatients = new Set(
      data.filter((item) => item.patient?._id).map((item) => item.patient._id),
    );

    const today = new Date().toDateString();

    const todayList = data.filter(
      (item) => new Date(item.consultationDate).toDateString() === today,
    );
    const todayConsultations = todayList.length;

    const completedToday = todayList.filter(
      (item) => item.status === "completed",
    ).length;

    const completedSessions = data.filter(
      (item) => item.status === "completed",
    ).length;

    // Sort today's consultations and set to state
    const sortedTodayList = [...todayList].sort((a, b) => {
      // Scheduled first, then others
      if (a.status === "scheduled" && b.status !== "scheduled") return -1;
      if (a.status !== "scheduled" && b.status === "scheduled") return 1;
      // Within same status, sort by time
      return new Date(b.consultationDate) - new Date(a.consultationDate);
    });
    setTodaySchedule(sortedTodayList);

    // Fetch urgency levels for today's consultations
    fetchUrgencyForConsultations(sortedTodayList);

    // Calculate weekly overview data (Mon-Sat)
    calculateWeeklyData(data);

    const activeRating = ratingDataParam !== null ? ratingDataParam : doctorRating;

    setStats({
      totalPatients: uniquePatients.size,
      todayConsultations,
      completedToday,
      completedSessions,
      avgRating: activeRating?.totalReviews > 0
        ? `${Number(activeRating.averageRating).toFixed(1)} (${activeRating.totalReviews} reviews)`
        : "New (No reviews yet)",
    });
  };

  /*
  ==================================================
  FETCH URGENCY LEVELS FOR CONSULTATIONS USING AI
  ==================================================
  */
  const fetchUrgencyForConsultations = async (consultationList) => {
    try {
      const newUrgencyMap = {};

      for (const consultation of consultationList) {
        try {
          const symptomsText =
            `${consultation.symptoms || ""} ${consultation.currentProblem || ""}`.trim();

          if (!symptomsText) {
            newUrgencyMap[consultation._id] = { urgency: "medium" };
            continue;
          }

          const response = await apiClient.post(
            "/ai-triage/predict",
            {
              userId: consultation.patient?._id,
              message: symptomsText,
            }
          );

          const data = response.data;
          newUrgencyMap[consultation._id] = {
            urgency: data.data?.urgency || "medium",
            predictedDisease: data.data?.predictedDisease,
            doctorType: data.data?.doctorType,
          };
        } catch (err) {
          // Fallback to medium urgency if AI triage API fails
          newUrgencyMap[consultation._id] = { urgency: "medium" };
        }
      }

      setUrgencyMap(newUrgencyMap);
    } catch (err) {
      console.error("Error fetching urgencies:", err);
    }
  };

  const calculateWeeklyData = (data) => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const sevenDaysAgo = new Date(today);
    sevenDaysAgo.setDate(today.getDate() - 6);

    const dayLabels = [];
    for (let i = 6; i >= 0; i--) {
      const date = new Date(today);
      date.setDate(today.getDate() - i);
      dayLabels.push(date.toLocaleDateString("en-IN", { weekday: "short" }));
    }

    const consultationCounts = [0, 0, 0, 0, 0, 0, 0];

    data.forEach((consultation) => {
      const dateField =
        consultation.consultationDate ||
        consultation.createdAt ||
        consultation.date ||
        consultation.appointmentDate;

      if (!dateField) return;

      try {
        const consultationDate = new Date(dateField);
        consultationDate.setHours(0, 0, 0, 0);

        const dayDiff = Math.floor(
          (consultationDate - sevenDaysAgo) / (1000 * 60 * 60 * 24),
        );

        if (dayDiff >= 0 && dayDiff < 7) {
          consultationCounts[dayDiff]++;
        }
      } catch (err) {
        // Skip invalid dates silently
      }
    });

    const maxCount = Math.max(...consultationCounts, 1);
    const heights = consultationCounts.map((count) => {
      const percentage = (count / maxCount) * 100;
      return Math.max(percentage, 10);
    });

    setDayLabels(dayLabels);
    setConsultationCounts(consultationCounts);
    setWeeklyData(heights);
  };

  /*
  ==================================================
  LOGOUT
  ==================================================
  */

  const handleLogout = () => performLogout();

  /*
  ==================================================
  HELPERS
  ==================================================
  */

  const firstName = user?.name?.split(" ")[1] || "Doctor";

  const todayFormatted = new Date().toLocaleDateString("en-IN", {
    weekday: "long",
    day: "numeric",
    month: "long",
  });

  const recentPatients = showAllPatients
    ? consultations
    : consultations.slice(0, 5);

  const handleViewAllPatients = () => {
    setShowAllPatients(!showAllPatients);
  };

  const getAvatarColor = (name) => {
    const colors = [
      "#f1f5f9",
      "rgba(13, 116, 115, 0.08)",
      "#e2e8f0",
      "#f8fafc",
    ];
    const textColors = [
      "#0f172a",
      "#0d7473",
      "#334155",
      "#475569",
    ];
    let hash = 0;
    const safeName = name || "Patient";
    for (let i = 0; i < safeName.length; i++) {
      hash = safeName.charCodeAt(i) + ((hash << 5) - hash);
    }
    const index = Math.abs(hash) % colors.length;
    return { bg: colors[index], text: textColors[index] };
  };

  /*
  ==================================================
  LOADING
  ==================================================
  */

  if (loading) {
    return <DoctorDashboardSkeleton />;
  }

  const progressPercent =
    stats.todayConsultations > 0
      ? (stats.completedToday / stats.todayConsultations) * 100
      : 0;

  return (
    <div className={styles.dashboardLayout}>
      <DoctorSidebar
        user={user}
        onLogout={handleLogout}
        isProfileIncomplete={isProfileIncomplete}
      />

      <main className={styles.mainContent}>
        {/* HEADER */}

        <header className={styles.pageHeader}>
          <div className={styles.headerLeft}>
            <h1 className={styles.pageTitle}>Clinical overview</h1>

            <p className={styles.pageSubtitle}>
              {(() => {
                const hour = new Date().getHours();
                const greeting = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
                return `${greeting}, Dr. ${getCleanDoctorName(user?.name)} · ${todayFormatted}`;
              })()}
            </p>
          </div>

          <div className={styles.headerRight}>
            <div className={styles.progressTextRow}>
              <span className={styles.progressLabel}>Today&apos;s progress</span>
              <span className={styles.progressCount}>
                {stats.completedToday} / {stats.todayConsultations}
              </span>
            </div>
            <div className={styles.progressBarTrack}>
              <div
                className={styles.progressBarFill}
                style={{ width: `${progressPercent}%` }}
              />
            </div>
          </div>
        </header>

        {/* Profile Incompleteness Banner - Only show if doctor HAS clinic but address incomplete */}
        {profileStatus.hasClinic && !profileStatus.clinicAddressComplete && (
          <div className={styles.profileAlertBanner}>
            <div className={styles.profileAlertContent}>
              <p className={styles.profileAlertTitle}>
                <AlertCircle size={16} strokeWidth={1.5} />
                Complete your profile
              </p>
              <p className={styles.profileAlertDesc}>
                Add your clinic address to appear in location-based searches and
                make it easier for patients to find you.
              </p>
            </div>
            <button
              onClick={() => navigate("/doctor-profile-edit")}
              className={styles.profileAlertBtn}
            >
              Add address
            </button>
          </div>
        )}

        <div className={styles.contentGrid}>
          {/* STATS */}

          <section className={styles.statsRow}>
            <StatCard
              icon={Calendar}
              isAccent
              label="Today's consultations"
              value={stats.todayConsultations}
              trend={`${stats.completedToday} completed today`}
            />

            <StatCard
              icon={Users}
              label="Total patients"
              value={overviewStats?.totalPatients || stats.totalPatients}
              trend="Consulted patient portfolio"
            />

            <StatCard
              icon={AlertCircle}
              label="Urgent patients"
              value={
                overviewStats?.urgentPatients ??
                Object.values(urgencyMap).filter(
                  (u) => u?.urgency === "critical" || u?.urgency === "urgent"
                ).length
              }
              trend="Priority clinical review"
            />

            <StatCard
              icon={Clock}
              label="Follow-ups due"
              value={
                overviewStats?.followUpsDue ??
                followUps.filter(
                  (f) =>
                    f.status === "due_today" ||
                    f.status === "due_soon" ||
                    f.status === "overdue"
                ).length
              }
              trend="Requires clinician check"
            />
          </section>

          <div className={styles.mainGrid}>
            {/* TODAY SCHEDULE */}

            <section className={styles.scheduleCard}>
              <div className={styles.cardHeader}>
                <div className={styles.cardTitleGroup}>
                  <Clock size={16} strokeWidth={1.5} className={styles.cardIcon} />
                  <h2 className={styles.cardTitle}>Today&apos;s schedule</h2>
                </div>

                <span className={styles.badge}>
                  {todaySchedule.length} appointments
                </span>
              </div>

              <div className={styles.appointmentList}>
                {todaySchedule.length === 0 ? (
                  <div className={styles.emptyState}>No appointments today</div>
                ) : (
                  todaySchedule.map((appt) => (
                    <AppointmentRow
                      key={appt._id}
                      appt={appt}
                      avatarColor={getAvatarColor(appt.patient?.name)}
                      urgency={urgencyMap[appt._id]}
                    />
                  ))
                )}
              </div>
            </section>

            {/* RIGHT COLUMN */}

            <div className={styles.rightCol}>
              {/* WEEKLY OVERVIEW */}

              <section className={styles.quickCard}>
                <div className={styles.cardHeader}>
                  <div className={styles.cardTitleGroup}>
                    <TrendingUp size={16} strokeWidth={1.5} className={styles.cardIcon} />
                    <div>
                      <h2 className={styles.cardTitle}>Weekly consultations overview</h2>
                      <p className={styles.cardSubtitle}>
                        Consultation volume per day
                      </p>
                    </div>
                  </div>
                </div>

                <div className={styles.weeklyBars}>
                  {dayLabels.map((day, i) => {
                    const hasConsultations = consultationCounts[i] > 0;
                    return (
                      <div
                        key={day + i}
                        className={styles.barGroup}
                        style={{
                          opacity: hasConsultations ? 1 : 0.3,
                          pointerEvents: hasConsultations ? "auto" : "none",
                        }}
                      >
                        {hasConsultations && (
                          <span className={styles.countLabel}>
                            {consultationCounts[i]}
                          </span>
                        )}
                        <div className={styles.barTrack}>
                          <div
                            className={styles.bar}
                            style={{
                              height: `${hasConsultations ? weeklyData[i] : 0}%`,
                            }}
                            title={
                              hasConsultations
                                ? `${consultationCounts[i]} consultation(s)`
                                : "No consultations"
                            }
                          />
                        </div>

                        <span className={styles.barLabel}>{day}</span>
                      </div>
                    );
                  })}
                </div>

                <div className={styles.chartAxisFooter}>
                  <span>X-axis: Day of week</span>
                  <span>Y-axis: Consultations</span>
                </div>
              </section>

              {/* RECENT PATIENTS */}

              <section className={styles.recentCard}>
                <div className={styles.cardHeader}>
                  <div className={styles.cardTitleGroup}>
                    <Users size={16} strokeWidth={1.5} className={styles.cardIcon} />
                    <h2 className={styles.cardTitle}>Recent patients</h2>
                  </div>

                  <button
                    className={styles.viewAllBtn}
                    onClick={handleViewAllPatients}
                  >
                    {showAllPatients ? "Show less" : "View all"}
                    <ChevronRight size={14} strokeWidth={1.5} />
                  </button>
                </div>

                <div className={styles.patientList}>
                  {recentPatients.map((p) => {
                    const color = getAvatarColor(p.patient?.name);
                    return (
                      <div key={p._id} className={styles.patientRow}>
                        <div
                          className={styles.patientAvatar}
                          style={{
                            backgroundColor: color.bg,
                            color: color.text,
                          }}
                        >
                          {p.patient?.name?.charAt(0) || "P"}
                        </div>

                        <div className={styles.patientInfo}>
                          <p className={styles.patientName}>
                            {p.patient?.name || "Patient"}
                          </p>

                          <p className={styles.patientMeta}>
                            {p.currentProblem}
                          </p>
                        </div>

                        <div className={styles.patientRight}>
                          <span
                            className={`${styles.statusPill} ${
                              p.status === "completed"
                                ? styles.statusStable
                                : styles.statusReview
                            }`}
                          >
                            {p.status}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            </div>
          </div>

          {/* FOLLOW-UPS REQUIRED */}
          <section className={styles.followUpsCard}>
            <div className={styles.cardHeader}>
              <div className={styles.cardTitleGroup}>
                <Clock size={16} strokeWidth={1.5} className={styles.accentIcon} />
                <div>
                  <h2 className={styles.cardTitle}>Follow-ups required</h2>
                  <p className={styles.cardSubtitle}>
                    Patients requiring proactive clinical follow-up based on consultation records
                  </p>
                </div>
              </div>

              <span className={styles.pendingBadge}>
                {followUps.length} pending
              </span>
            </div>

            {followUps.length === 0 ? (
              <div className={styles.emptyState}>
                <p>No pending patient follow-ups recorded at this time.</p>
              </div>
            ) : (
              <div className={styles.tableWrapper}>
                <table className={styles.followUpTable}>
                  <thead>
                    <tr>
                      <th>Patient</th>
                      <th>Last consultation</th>
                      <th>Follow-up due</th>
                      <th>Reason / Clinical note</th>
                      <th>Status</th>
                      <th>Priority</th>
                      <th>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {followUps.slice(0, 10).map((fu) => (
                      <tr key={fu.id || fu.consultationId}>
                        <td>
                          <strong>{fu.patientName || "Patient"}</strong>
                          {fu.patientPhone && (
                            <div className={styles.fuPatientMeta}>{fu.patientPhone}</div>
                          )}
                        </td>
                        <td className={styles.tabularCell}>
                          {fu.lastConsultationDate
                            ? new Date(fu.lastConsultationDate).toLocaleDateString("en-IN", {
                                day: "numeric",
                                month: "short",
                                year: "numeric",
                              })
                            : "—"}
                        </td>
                        <td className={styles.tabularCell}>
                          <strong>
                            {fu.followUpDate
                              ? new Date(fu.followUpDate).toLocaleDateString("en-IN", {
                                  day: "numeric",
                                  month: "short",
                                  year: "numeric",
                                })
                              : "Scheduled"}
                          </strong>
                        </td>
                        <td className={styles.reasonCell}>{fu.reason || "Clinical follow-up"}</td>
                        <td>
                          <span
                            className={`${styles.fuStatusPill} ${
                              fu.status === "due_today"
                                ? styles.statusDueToday
                                : fu.status === "due_soon"
                                ? styles.statusDueSoon
                                : fu.status === "overdue"
                                ? styles.statusOverdue
                                : fu.status === "completed"
                                ? styles.statusCompleted
                                : styles.statusScheduled
                            }`}
                          >
                            {fu.status === "due_today"
                              ? "Due today"
                              : fu.status === "due_soon"
                              ? "Due soon"
                              : fu.status === "overdue"
                              ? "Overdue"
                              : fu.status === "completed"
                              ? "Completed"
                              : "Scheduled"}
                          </span>
                        </td>
                        <td>
                          <span
                            className={`${styles.priorityBadge} ${
                              fu.priority === "high"
                                ? styles.priorityHigh
                                : fu.priority === "medium"
                                ? styles.priorityMed
                                : styles.priorityNormal
                            }`}
                          >
                            {fu.priority}
                          </span>
                        </td>
                        <td>
                          {fu.status === "completed" ? (
                            <span className={styles.completedCheck}>
                              <CheckCircle size={14} strokeWidth={1.5} /> Done
                            </span>
                          ) : (
                            <button
                              type="button"
                              className={styles.markCompleteBtn}
                              onClick={() => handleCompleteFollowUp(fu.consultationId)}
                              title="Mark this follow-up as completed"
                            >
                              <CheckCircle size={14} strokeWidth={1.5} /> Mark done
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      </main>
    </div>
  );
}

/*
==================================================
STAT CARD
==================================================
*/

function StatCard({ icon: Icon, isAccent = false, label, value, trend }) {
  return (
    <div className={`${styles.statCard} ${isAccent ? styles.statCardAccent : ""}`}>
      <div className={`${styles.statIconWrapper} ${isAccent ? styles.statIconAccent : ""}`}>
        <Icon size={18} strokeWidth={1.5} />
      </div>

      <div className={styles.statBody}>
        <p className={styles.statLabel}>{label}</p>

        <p className={styles.statValue}>{value}</p>

        <p className={styles.statTrend}>{trend}</p>
      </div>
    </div>
  );
}

/*
==================================================
APPOINTMENT ROW
==================================================
*/

function AppointmentRow({ appt, avatarColor, urgency }) {
  const navigate = useNavigate();
  const handleJoinConsultation = () => {
    if (!appt?._id) {
      console.error("Consultation ID missing");
      return;
    }

    console.log(
      "Joining consultation room:",
      appt._id,
      "| Patient:",
      appt.patient?.name,
      "| Problem:",
      appt.currentProblem,
    );

    /*
    VERY IMPORTANT:
    Must use consultation._id
    NOT doctor._id
    NOT patient._id
    */

    navigate(`/video-call/${appt._id}`);
  };

  // Get urgency class and icon based on level
  const getUrgencyStyles = () => {
    const level = urgency?.urgency?.toLowerCase() || "medium";

    const urgencyConfig = {
      critical: {
        variantClass: styles.urgencyCritical,
        icon: <AlertCircle size={14} strokeWidth={1.5} />,
        label: "Critical",
      },
      high: {
        variantClass: styles.urgencyHigh,
        icon: <AlertTriangle size={14} strokeWidth={1.5} />,
        label: "High",
      },
      medium: {
        variantClass: styles.urgencyMedium,
        icon: <Info size={14} strokeWidth={1.5} />,
        label: "Medium",
      },
      low: {
        variantClass: styles.urgencyLow,
        icon: <CheckCircle size={14} strokeWidth={1.5} />,
        label: "Low",
      },
    };

    return urgencyConfig[level] || urgencyConfig.medium;
  };

  const urgencyStyle = getUrgencyStyles();

  return (
    <div className={styles.appointmentRow}>
      {/* TIME */}

      <div className={styles.apptTime}>
        <Clock size={14} strokeWidth={1.5} />
        {appt.startTime || "N/A"}
      </div>

      {/* AVATAR */}

      <div
        className={styles.apptAvatar}
        style={{ backgroundColor: avatarColor?.bg, color: avatarColor?.text }}
      >
        {appt.patient?.name?.charAt(0) || "P"}
      </div>

      {/* INFO */}

      <div className={styles.apptInfo}>
        <p className={styles.apptName}>{appt.patient?.name || "Patient"}</p>

        <p className={styles.apptReason}>
          {appt.currentProblem || "Consultation"}
        </p>

        {/* URGENCY BADGE */}
        {urgency && (
          <div
            className={`${styles.urgencyBadge} ${urgencyStyle.variantClass}`}
            title={`Urgency: ${urgencyStyle.label} | Disease: ${urgency.predictedDisease || "N/A"} | Specialist: ${urgency.doctorType || "General"}`}
          >
            <span className={styles.urgencyIcon}>{urgencyStyle.icon}</span>
            <span>{urgencyStyle.label}</span>
            {urgency.predictedDisease && (
              <span className={styles.urgencyDisease}>
                · {urgency.predictedDisease}
              </span>
            )}
          </div>
        )}
      </div>

      {/* ACTIONS */}

      <div className={styles.apptActions}>
        <span
          className={`${styles.typePill} ${
            appt.consultationType === "video"
              ? styles.typeVideo
              : styles.typeCall
          }`}
        >
          {appt.consultationType === "video" ? (
            <Video size={12} strokeWidth={1.5} />
          ) : (
            <Phone size={12} strokeWidth={1.5} />
          )}

          {appt.consultationType || "video"}
        </span>

        {/* JOIN BUTTON - ONLY FOR NON-COMPLETED SESSIONS */}

        {appt.status !== "completed" ? (
          <button className={styles.joinBtn} onClick={handleJoinConsultation}>
            Join
          </button>
        ) : (
          <span className={styles.completedBadge}>
            <CheckCircle size={12} strokeWidth={1.5} /> Completed
          </span>
        )}
      </div>
    </div>
  );
}
