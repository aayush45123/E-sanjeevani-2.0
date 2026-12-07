import React, { useEffect, useState } from "react";
import { DoctorAnalyticsSkeleton } from "../../components/Skeletons";
import { useNavigate } from "react-router-dom";
import {
  Calendar,
  CheckCircle,
  TrendingUp,
  Users,
  FileText,
  Activity,
} from "lucide-react";
import DoctorSidebar from "../../components/DoctorSidebar/DoctorSidebar";
import { authApi, analyticsApi } from "../../utils/api";
import styles from "./DoctorAnalytics.module.css";
import { performLogout } from "../../utils/auth";
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  Legend,
} from "recharts";

export default function DoctorAnalytics({ isProfileIncomplete = false }) {
  const navigate = useNavigate();
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [timeRange, setTimeRange] = useState(30); // 7, 30, or "all"

  const [analyticsData, setAnalyticsData] = useState({
    stats: {
      total: 0,
      completed: 0,
      cancelled: 0,
      ongoing: 0,
      scheduled: 0,
      todayConsultations: 0,
      thisWeekConsultations: 0,
      thisMonthConsultations: 0,
    },
    trend: [],
    modalities: [],
    peakHours: [],
    demographics: { gender: [], age: [] },
    retention: { new: 0, returning: 0, firstTime: 0 },
    followUps: [],
    triage: { distribution: [], urgentPatients: [] },
    diseases: { diagnosedConditions: [], predictedConditions: [] },
    prescriptions: {
      prescriptions: { total: 0, active: 0, amended: 0, draft: 0 },
      medications: { active: 0, completed: 0, discontinued: 0 },
    },
    summaryCards: {},
  });

  const MODALITY_COLORS = ["#0d7473", "#475569", "#94a3b8", "#0f172a"];
  const GENDER_COLORS = ["#0d7473", "#475569", "#94a3b8"];
  const TRIAGE_COLORS = ["#b91c1c", "#b45309", "#0d7473"]; // Critical, Moderate, Low

  const handleLogout = () => performLogout();

  const fetchAnalytics = async (rangeDays = timeRange) => {
    try {
      setLoading(true);

      const [userRes, analyticsRes] = await Promise.all([
        authApi.me().catch((err) => {
          if (err.status === 401 || err.response?.status === 401) {
            performLogout();
          }
          return null;
        }),
        analyticsApi.getDoctorAnalytics({ range: rangeDays }).catch((err) => {
          console.error("Failed to fetch analytics:", err);
          return { data: { data: null } };
        }),
      ]);

      if (userRes?.data) {
        const userData = userRes.data.user || userRes.data;
        setUser(userData);
      }

      if (analyticsRes?.data?.data) {
        setAnalyticsData((prev) => ({
          ...prev,
          ...analyticsRes.data.data,
        }));
      }
    } catch (err) {
      console.error("Error fetching analytics:", err);
      setError("Failed to load analytics data.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAnalytics(timeRange);
  }, [timeRange]);

  // Custom Tooltip for Charts
  const CustomTooltip = ({ active, payload, label, unit = "consultations" }) => {
    if (active && payload && payload.length) {
      return (
        <div className={styles.customTooltip}>
          <p className={styles.tooltipLabel}>{label}</p>
          <div className={styles.tooltipData}>
            {payload.map((entry, index) => {
              let entryName = entry.name;
              if (entryName === "total") entryName = "Total Booked";
              if (entryName === "completed") entryName = "Completed";
              if (entryName === "consultations") entryName = "Consultations";
              if (entryName === "value") entryName = "Count";

              return (
                <div key={index} className={styles.tooltipItem}>
                  <div
                    className={styles.tooltipDot}
                    style={{ backgroundColor: entry.color || entry.fill }}
                  />
                  <span>
                    <strong>{entryName}:</strong> {entry.value} {unit}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      );
    }
    return null;
  };

  if (loading && !analyticsData.trend.length) {
    return <DoctorAnalyticsSkeleton />;
  }

  if (error) {
    return (
      <div className={styles.analyticsLayout}>
        <DoctorSidebar
          user={user}
          isProfileIncomplete={isProfileIncomplete}
          onLogout={handleLogout}
        />
        <div className={styles.mainContent}>
          <div className={styles.emptyState}>
            <p>{error}</p>
          </div>
        </div>
      </div>
    );
  }

  const {
    stats,
    trend,
    modalities,
    peakHours,
    demographics,
    retention,
    triage,
    diseases,
    prescriptions: rxStats,
    followUps,
  } = analyticsData;

  const completionRate =
    stats.total > 0 ? Math.round((stats.completed / stats.total) * 100) : 0;

  return (
    <div className={styles.analyticsLayout}>
      <DoctorSidebar
        user={user}
        isProfileIncomplete={isProfileIncomplete}
        onLogout={handleLogout}
      />

      <main className={styles.mainContent}>
        {/* Header */}
        <div className={styles.pageHeader}>
          <div className={styles.headerLeft}>
            <h1 className={styles.pageTitle}>Clinical &amp; practice analytics</h1>
            <p className={styles.pageSubtitle}>
              Actionable clinical workload, triage, disease patterns, and patient follow-up metrics.
            </p>
          </div>

          {/* Time Range Switcher */}
          <div className={styles.rangeToggle}>
            <button
              type="button"
              className={`${styles.rangeBtn} ${
                timeRange === 7 ? styles.rangeBtnActive : ""
              }`}
              onClick={() => setTimeRange(7)}
            >
              Last 7 days
            </button>
            <button
              type="button"
              className={`${styles.rangeBtn} ${
                timeRange === 30 ? styles.rangeBtnActive : ""
              }`}
              onClick={() => setTimeRange(30)}
            >
              Last 30 days
            </button>
            <button
              type="button"
              className={`${styles.rangeBtn} ${
                timeRange === "all" ? styles.rangeBtnActive : ""
              }`}
              onClick={() => setTimeRange("all")}
            >
              Overall
            </button>
          </div>
        </div>

        <div className={styles.contentGrid}>
          {/* Top Summary Cards */}
          <div className={styles.statsRow}>
            <div className={`${styles.statCard} ${styles.statCardAccent}`}>
              <div className={styles.statHeader}>
                <h3 className={styles.statTitle}>Total consultations</h3>
                <Calendar className={styles.statIconAccent} size={18} strokeWidth={1.5} />
              </div>
              <p className={styles.statValue}>{stats.total}</p>
              <p className={styles.statSubtitle}>
                {timeRange === "all" ? "All time recorded" : `Last ${timeRange} days`}
              </p>
            </div>

            <div className={styles.statCard}>
              <div className={styles.statHeader}>
                <h3 className={styles.statTitle}>Completed visits</h3>
                <CheckCircle className={styles.statIcon} size={18} strokeWidth={1.5} />
              </div>
              <p className={styles.statValue}>{stats.completed}</p>
              <p className={styles.statSubtitle}>{completionRate}% completion rate</p>
            </div>

            <div className={styles.statCard}>
              <div className={styles.statHeader}>
                <h3 className={styles.statTitle}>First-time patients</h3>
                <Users className={styles.statIcon} size={18} strokeWidth={1.5} />
              </div>
              <p className={styles.statValue}>{retention?.firstTime || retention?.new || 0}</p>
              <p className={styles.statSubtitle}>Single-visit consultations</p>
            </div>

            <div className={styles.statCard}>
              <div className={styles.statHeader}>
                <h3 className={styles.statTitle}>Returning patients</h3>
                <TrendingUp className={styles.statIcon} size={18} strokeWidth={1.5} />
              </div>
              <p className={styles.statValue}>{retention?.returning || 0}</p>
              <p className={styles.statSubtitle}>Multi-visit consultations</p>
            </div>
          </div>

          {/* Chart Section 1: Consultation Volume Over Time */}
          <div className={`${styles.chartCard} ${styles.chartCardAccent}`}>
            <div className={styles.cardHeader}>
              <div>
                <div className={styles.cardTitle}>
                  {timeRange === "all"
                    ? "Consultations over time (Overall)"
                    : `Consultations over time (${timeRange} days)`}
                </div>
                <div className={styles.cardSubtitle}>
                  Daily volume of scheduled vs completed consultations
                </div>
              </div>
            </div>
            <div className={styles.chartBody}>
              <ResponsiveContainer width="100%" height={280}>
                <AreaChart
                  data={trend}
                  margin={{ top: 20, right: 25, left: 10, bottom: 20 }}
                >
                  <XAxis
                    dataKey="displayDate"
                    axisLine={{ stroke: "#cbd5e1" }}
                    tickLine={false}
                    tick={{ fill: "#64748b", fontSize: 12 }}
                    dy={8}
                    label={{
                      value: "Date",
                      position: "insideBottom",
                      offset: -12,
                      fill: "#475569",
                      fontSize: 12,
                      fontWeight: 500,
                    }}
                  />
                  <YAxis
                    axisLine={{ stroke: "#cbd5e1" }}
                    tickLine={false}
                    tick={{ fill: "#64748b", fontSize: 12 }}
                    allowDecimals={false}
                    label={{
                      value: "Consultations",
                      angle: -90,
                      position: "insideLeft",
                      offset: 0,
                      fill: "#475569",
                      fontSize: 12,
                      fontWeight: 500,
                    }}
                  />
                  <CartesianGrid stroke="#f1f5f9" strokeDasharray="3 3" />
                  <Tooltip content={<CustomTooltip unit="consultations" />} />
                  <Legend
                    verticalAlign="top"
                    align="right"
                    wrapperStyle={{ paddingBottom: "10px", fontSize: "13px" }}
                  />
                  <Area
                    type="monotone"
                    name="Total scheduled"
                    dataKey="total"
                    stroke="#64748b"
                    strokeWidth={2}
                    fillOpacity={1}
                    fill="rgba(100, 116, 139, 0.08)"
                  />
                  <Area
                    type="monotone"
                    name="Completed"
                    dataKey="completed"
                    stroke="#0d7473"
                    strokeWidth={2}
                    fillOpacity={1}
                    fill="rgba(13, 116, 115, 0.14)"
                  />
                </AreaChart>
              </ResponsiveContainer>
              <div className={styles.chartAxisNotes}>
                <span>X-axis: Timeline (day/month)</span>
                <span>Y-axis: Number of consultations</span>
              </div>
            </div>
          </div>

          {/* Chart Section 2: Clinical Urgency & Disease Conditions */}
          <div className={styles.chartsGrid}>
            {/* Triage Urgency Distribution */}
            <div className={styles.chartCard}>
              <div className={styles.cardHeader}>
                <div>
                  <div className={styles.cardTitle}>Consultation triage distribution</div>
                  <div className={styles.cardSubtitle}>
                    Clinical urgency severity scored across doctor consultations
                  </div>
                </div>
              </div>
              <div className={styles.chartBody}>
                {triage?.distribution && triage.distribution.some((d) => d.count > 0) ? (
                  <ResponsiveContainer width="100%" height={260}>
                    <BarChart
                      data={triage.distribution}
                      margin={{ top: 15, right: 15, left: 10, bottom: 20 }}
                    >
                      <CartesianGrid stroke="#f1f5f9" vertical={false} />
                      <XAxis
                        dataKey="name"
                        axisLine={{ stroke: "#cbd5e1" }}
                        tickLine={false}
                        tick={{ fill: "#64748b", fontSize: 12 }}
                        dy={6}
                        label={{
                          value: "Urgency category",
                          position: "insideBottom",
                          offset: -12,
                          fill: "#475569",
                          fontSize: 12,
                          fontWeight: 500,
                        }}
                      />
                      <YAxis
                        axisLine={{ stroke: "#cbd5e1" }}
                        tickLine={false}
                        tick={{ fill: "#64748b", fontSize: 12 }}
                        allowDecimals={false}
                        label={{
                          value: "Consultations",
                          angle: -90,
                          position: "insideLeft",
                          offset: 0,
                          fill: "#475569",
                          fontSize: 12,
                          fontWeight: 500,
                        }}
                      />
                      <Tooltip content={<CustomTooltip unit="consultations" />} />
                      <Bar
                        dataKey="count"
                        name="Consultations"
                        radius={[6, 6, 0, 0]}
                        barSize={40}
                      >
                        {triage.distribution.map((entry, index) => (
                          <Cell
                            key={`triage-cell-${index}`}
                            fill={TRIAGE_COLORS[index % TRIAGE_COLORS.length]}
                          />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                ) : (
                  <div className={styles.emptyState}>
                    <p>No triage assessment records recorded yet.</p>
                  </div>
                )}
                <div className={styles.chartAxisNotes}>
                  <span>X-axis: Urgency level</span>
                  <span>Y-axis: Number of consultations</span>
                </div>
              </div>
            </div>

            {/* Consultation Modality Pie Chart */}
            <div className={styles.chartCard}>
              <div className={styles.cardHeader}>
                <div>
                  <div className={styles.cardTitle}>Consultation modality breakdown</div>
                  <div className={styles.cardSubtitle}>
                    Distribution of video vs audio vs in-person sessions
                  </div>
                </div>
              </div>
              <div className={styles.chartBody}>
                {modalities && modalities.length > 0 ? (
                  <ResponsiveContainer width="100%" height={260}>
                    <PieChart>
                      <Pie
                        data={modalities}
                        cx="50%"
                        cy="50%"
                        innerRadius={55}
                        outerRadius={85}
                        paddingAngle={5}
                        dataKey="value"
                        nameKey="name"
                      >
                        {modalities.map((entry, index) => (
                          <Cell
                            key={`modality-${index}`}
                            fill={MODALITY_COLORS[index % MODALITY_COLORS.length]}
                          />
                        ))}
                      </Pie>
                      <Tooltip content={<CustomTooltip unit="consultations" />} />
                      <Legend verticalAlign="bottom" height={36} />
                    </PieChart>
                  </ResponsiveContainer>
                ) : (
                  <div className={styles.emptyState}>
                    <p>No modality data available yet.</p>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Disease / Condition Distribution Section */}
          <div className={styles.chartCard}>
            <div className={styles.cardHeader}>
              <div>
                <div className={styles.cardTitle}>
                  Patient disease &amp; condition distribution
                </div>
                <div className={styles.cardSubtitle}>
                  Confirmed clinical diagnoses compared with AI-assisted triage predictions
                </div>
              </div>
            </div>

            <div className={styles.diseaseSectionGrid}>
              {/* Confirmed Diagnoses */}
              <div className={styles.diseaseSubCard}>
                <h4 className={styles.diseaseSubTitle}>
                  <FileText size={16} strokeWidth={1.5} className={styles.diseaseIconAccent} />
                  Confirmed clinical diagnoses
                </h4>
                <p className={styles.diseaseSubNote}>
                  Verified by doctor through issued medical prescriptions
                </p>

                {diseases?.diagnosedConditions &&
                diseases.diagnosedConditions.length > 0 ? (
                  <div className={styles.diseaseList}>
                    {diseases.diagnosedConditions.map((d, idx) => (
                      <div key={idx} className={styles.diseaseItem}>
                        <span>{d.name}</span>
                        <span className={styles.diseaseCountBadge}>
                          {d.count} {d.count === 1 ? "case" : "cases"}
                        </span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className={styles.emptySubText}>
                    No confirmed prescription diagnoses recorded yet.
                  </p>
                )}
              </div>

              {/* AI-Predicted Conditions */}
              <div className={styles.diseaseSubCard}>
                <h4 className={styles.diseaseSubTitle}>
                  <Activity size={16} strokeWidth={1.5} className={styles.diseaseIconNeutral} />
                  AI-predicted conditions
                </h4>
                <p className={styles.diseaseSubNote}>
                  Screened during pre-consultation patient triage assessment
                </p>

                {diseases?.predictedConditions &&
                diseases.predictedConditions.length > 0 ? (
                  <div className={styles.diseaseList}>
                    {diseases.predictedConditions.map((p, idx) => (
                      <div key={idx} className={styles.diseaseItem}>
                        <span>{p.name}</span>
                        <span className={styles.diseaseCountBadge}>
                          {p.count} {p.count === 1 ? "consultation" : "consultations"}
                        </span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className={styles.emptySubText}>
                    No AI triage predictions recorded for your patients yet.
                  </p>
                )}
              </div>
            </div>
          </div>

          {/* Prescription & Medication Status */}
          <div className={styles.chartCard}>
            <div className={styles.cardHeader}>
              <div>
                <div className={styles.cardTitle}>
                  Prescription &amp; medication management
                </div>
                <div className={styles.cardSubtitle}>
                  Prescription issuance status and medication treatment courses
                </div>
              </div>
            </div>

            <div className={styles.rxStatsGrid}>
              <div className={styles.rxMiniCard}>
                <div className={styles.rxMiniVal}>
                  {rxStats?.prescriptions?.active || 0}
                </div>
                <div className={styles.rxMiniLabel}>Finalized prescriptions</div>
              </div>

              <div className={styles.rxMiniCard}>
                <div className={styles.rxMiniVal}>
                  {rxStats?.prescriptions?.amended || 0}
                </div>
                <div className={styles.rxMiniLabel}>Amended prescriptions</div>
              </div>

              <div className={styles.rxMiniCard}>
                <div className={`${styles.rxMiniVal} ${styles.rxMiniValAccent}`}>
                  {rxStats?.medications?.active || 0}
                </div>
                <div className={styles.rxMiniLabel}>Active medications</div>
              </div>

              <div className={styles.rxMiniCard}>
                <div className={`${styles.rxMiniVal} ${styles.rxMiniValDanger}`}>
                  {rxStats?.medications?.discontinued || 0}
                </div>
                <div className={styles.rxMiniLabel}>Discontinued medications</div>
              </div>
            </div>
          </div>

          {/* Bottom Grid: Peak Hours & Demographics */}
          <div className={styles.bottomChartsGrid}>
            {/* Peak Hours Chart */}
            <div className={styles.chartCard}>
              <div className={styles.cardHeader}>
                <div>
                  <div className={styles.cardTitle}>Peak consultation hours</div>
                  <div className={styles.cardSubtitle}>Busiest hours of the day</div>
                </div>
              </div>
              <div className={styles.chartBody}>
                {peakHours && peakHours.length > 0 ? (
                  <ResponsiveContainer width="100%" height={220}>
                    <BarChart
                      data={peakHours}
                      margin={{ top: 10, right: 10, left: -10, bottom: 20 }}
                    >
                      <CartesianGrid stroke="#f1f5f9" vertical={false} />
                      <XAxis
                        dataKey="hour"
                        axisLine={{ stroke: "#cbd5e1" }}
                        tickLine={false}
                        tick={{ fill: "#64748b", fontSize: 12 }}
                        dy={6}
                        label={{
                          value: "Hour (24h)",
                          position: "insideBottom",
                          offset: -12,
                          fill: "#475569",
                          fontSize: 12,
                          fontWeight: 500,
                        }}
                      />
                      <YAxis
                        axisLine={{ stroke: "#cbd5e1" }}
                        tickLine={false}
                        tick={{ fill: "#64748b", fontSize: 12 }}
                        allowDecimals={false}
                      />
                      <Tooltip content={<CustomTooltip unit="consultations" />} />
                      <Bar
                        dataKey="consultations"
                        name="Consultations"
                        fill="#0d7473"
                        radius={[4, 4, 0, 0]}
                        barSize={32}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                ) : (
                  <div className={styles.emptyState}>
                    <p>No activity recorded yet</p>
                  </div>
                )}
                <div className={styles.chartAxisNotes}>
                  <span>X-axis: Hour of day</span>
                  <span>Y-axis: Consultations</span>
                </div>
              </div>
            </div>

            {/* Age Distribution Chart */}
            <div className={styles.chartCard}>
              <div className={styles.cardHeader}>
                <div>
                  <div className={styles.cardTitle}>Patient age brackets</div>
                  <div className={styles.cardSubtitle}>Demographic age cohorts</div>
                </div>
              </div>
              <div className={styles.chartBody}>
                {demographics?.age && demographics.age.length > 0 ? (
                  <ResponsiveContainer width="100%" height={220}>
                    <BarChart
                      data={demographics.age}
                      margin={{ top: 10, right: 10, left: -10, bottom: 20 }}
                    >
                      <CartesianGrid stroke="#f1f5f9" vertical={false} />
                      <XAxis
                        dataKey="name"
                        axisLine={{ stroke: "#cbd5e1" }}
                        tickLine={false}
                        tick={{ fill: "#64748b", fontSize: 12 }}
                        dy={6}
                        label={{
                          value: "Age group",
                          position: "insideBottom",
                          offset: -12,
                          fill: "#475569",
                          fontSize: 12,
                          fontWeight: 500,
                        }}
                      />
                      <YAxis
                        axisLine={{ stroke: "#cbd5e1" }}
                        tickLine={false}
                        tick={{ fill: "#64748b", fontSize: 12 }}
                        allowDecimals={false}
                      />
                      <Tooltip content={<CustomTooltip unit="patients" />} />
                      <Bar
                        dataKey="value"
                        name="Patients"
                        fill="#475569"
                        radius={[4, 4, 0, 0]}
                        barSize={28}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                ) : (
                  <div className={styles.emptyState}>
                    <p>No demographic data available</p>
                  </div>
                )}
                <div className={styles.chartAxisNotes}>
                  <span>X-axis: Age group (years)</span>
                  <span>Y-axis: Patients</span>
                </div>
              </div>
            </div>

            {/* Gender Demographics Pie Chart */}
            <div className={styles.chartCard}>
              <div className={styles.cardHeader}>
                <div>
                  <div className={styles.cardTitle}>Gender demographics</div>
                  <div className={styles.cardSubtitle}>Patient gender representation</div>
                </div>
              </div>
              <div className={styles.chartBody}>
                {demographics?.gender && demographics.gender.some((g) => g.value > 0) ? (
                  <ResponsiveContainer width="100%" height={220}>
                    <PieChart>
                      <Pie
                        data={demographics.gender}
                        cx="50%"
                        cy="50%"
                        innerRadius={45}
                        outerRadius={70}
                        paddingAngle={5}
                        dataKey="value"
                        nameKey="name"
                      >
                        {demographics.gender.map((entry, index) => (
                          <Cell
                            key={`gender-cell-${index}`}
                            fill={GENDER_COLORS[index % GENDER_COLORS.length]}
                          />
                        ))}
                      </Pie>
                      <Tooltip content={<CustomTooltip unit="patients" />} />
                      <Legend verticalAlign="bottom" height={32} />
                    </PieChart>
                  </ResponsiveContainer>
                ) : (
                  <div className={styles.emptyState}>
                    <p>No gender data recorded yet</p>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
