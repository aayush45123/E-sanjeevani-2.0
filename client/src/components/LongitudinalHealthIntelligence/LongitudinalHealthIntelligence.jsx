import React, { useState, useEffect, useCallback } from "react";
import toast from "react-hot-toast";
import {
  Activity,
  AlertTriangle,
  TrendingDown,
  Clock,
  CheckCircle2,
  Sparkles,
  RefreshCw,
  PlusCircle,
  ShieldAlert,
  ArrowRight,
  Thermometer,
  Heart,
  Droplets,
  Layers,
  Sliders,
  X,
} from "lucide-react";
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ReferenceLine,
  AreaChart,
  Area,
} from "recharts";
import { patientHistoryApi } from "../../utils/api";
import styles from "./LongitudinalHealthIntelligence.module.css";

function renderSynopsisInline(text) {
  if (!text) return null;
  const lines = String(text).split(/\r?\n/).filter((l) => l.trim().length > 0);
  return lines.map((line, lineIdx) => {
    const parts = line.split(/(\*\*.*?\*\*)/g);
    return (
      <p key={lineIdx} className={styles.synopsisParagraph}>
        {parts.map((part, i) =>
          part.startsWith("**") && part.endsWith("**") && part.length > 4 ? (
            <strong key={i}>{part.slice(2, -2)}</strong>
          ) : (
            <React.Fragment key={i}>{part}</React.Fragment>
          )
        )}
      </p>
    );
  });
}

export default function LongitudinalHealthIntelligence({
  patientId,
  consultationId = null,
  currentComplaint = "",
  initialData = null,
  hideVitals = false,
}) {
  const [data, setData] = useState(initialData);
  const [loading, setLoading] = useState(!initialData && Boolean(patientId));
  const [error, setError] = useState("");
  const [actionError, setActionError] = useState("");
  const [activeChartTab, setActiveChartTab] = useState("temperature"); // 'temperature' | 'cardiovascular' | 'oxygen' | 'platelets'
  const [showLogModal, setShowLogModal] = useState(false);
  const [regenerating, setRegenerating] = useState(false);

  // Quick vital form state
  const [vitalForm, setVitalForm] = useState({
    temperature: "",
    systolicBp: "",
    diastolicBp: "",
    heartRate: "",
    spo2: "",
    bloodGlucose: "",
    plateletCount: "",
    notes: "",
  });
  const [vitalSubmitting, setVitalSubmitting] = useState(false);
  const [vitalError, setVitalError] = useState("");

  const fetchIntelligence = useCallback(async () => {
    if (!patientId) return;
    try {
      setLoading(true);
      setError("");
      setActionError("");
      const res = await patientHistoryApi.getLongitudinalIntelligence(patientId, currentComplaint);
      if (res.data?.intelligence) {
        setData(res.data.intelligence);
      }
    } catch (err) {
      console.error("Failed to load longitudinal intelligence:", err);
      setError(err.response?.data?.message || "Failed to load longitudinal clinical intelligence.");
    } finally {
      setLoading(false);
    }
  }, [patientId, currentComplaint]);

  useEffect(() => {
    if (initialData) {
      setData(initialData);
      setLoading(false);
      setError("");
    }
  }, [initialData]);

  useEffect(() => {
    if (!initialData && patientId) {
      fetchIntelligence();
    }
  }, [patientId, initialData, fetchIntelligence]);

  const handleRegenerate = async () => {
    if (!patientId || regenerating) return;
    try {
      setRegenerating(true);
      setActionError("");
      const res = await patientHistoryApi.regenerateAiSummary(patientId, { currentComplaint });
      if (res.data?.intelligence) {
        setData(res.data.intelligence);
        toast.success("Clinical summary refreshed.");
      }
    } catch (err) {
      console.error("Error regenerating summary:", err);
      const msg = err.response?.data?.message || "Unable to refresh AI clinical summary.";
      setActionError(msg);
      toast.error(msg);
    } finally {
      setRegenerating(false);
    }
  };

  const handleVitalSubmit = async (e) => {
    e.preventDefault();
    try {
      setVitalSubmitting(true);
      setVitalError("");
      await patientHistoryApi.recordHealthMetric(patientId, {
        ...vitalForm,
        ...(consultationId ? { consultationId } : {}),
      });
      setShowLogModal(false);
      setVitalForm({
        temperature: "",
        systolicBp: "",
        diastolicBp: "",
        heartRate: "",
        spo2: "",
        bloodGlucose: "",
        plateletCount: "",
        notes: "",
      });
      toast.success("Vitals recorded.");
      // Refresh intelligence to update trends & charts
      await fetchIntelligence();
    } catch (err) {
      console.error("Failed to record metric:", err);
      const msg = err.response?.data?.message || err.message || "Failed to log parameters.";
      setVitalError(msg);
      toast.error(msg);
    } finally {
      setVitalSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className={styles.loadingContainer}>
        <div className={styles.spinner} />
        <p className={styles.loadingText}>Synthesizing longitudinal health intelligence…</p>
        <span className={styles.loadingSub}>Analyzing recurring symptoms, vital slopes, and clinical history</span>
      </div>
    );
  }

  if (error) {
    return (
      <div className={styles.errorBox}>
        <AlertTriangle size={20} strokeWidth={1.5} className={styles.errorIcon} />
        <div className={styles.errorContent}>
          <h4>Clinical intelligence unavailable</h4>
          <p>{error}</p>
          <button type="button" className={styles.retryBtn} onClick={fetchIntelligence}>
            Retry analysis
          </button>
        </div>
      </div>
    );
  }

  const symptomIntel = data?.symptom_intelligence || {};
  const paramsIntel = data?.parameters_intelligence || {};
  const summary = data?.summary || {};
  const trajectoryAlert = symptomIntel.trajectory_alert || summary.trajectory_alert;
  const timeSeries = paramsIntel.time_series_data || [];
  const compMatrix = paramsIntel.comparative_matrix || [];
  const worseningTrends = paramsIntel.worsening_trends || [];

  return (
    <div className={styles.intelligenceWrapper}>
      {/* ── HEADER ACTION BAR ── */}
      <div className={styles.topBar}>
        <div className={styles.headerInfo}>
          <div className={styles.titleBadgeRow}>
            <span className={styles.aiTag}>
              <Sparkles size={13} strokeWidth={1.5} /> Longitudinal intelligence
            </span>
            <span className={styles.statusPill}>
              {paramsIntel.latest_mews >= 3 ? (
                <span className={styles.criticalPill}>High attention (MEWS {paramsIntel.latest_mews})</span>
              ) : (
                <span className={styles.normalPill}>Tracking active</span>
              )}
            </span>
          </div>
          <h3 className={styles.sectionHeading}>
            Longitudinal health overview
          </h3>
          <p className={styles.sectionSubtitle}>
            {hideVitals
              ? "Recurring symptoms and longitudinal clinical intelligence."
              : "Recurring symptoms, vital trajectories, and worsening thresholds."}
          </p>
        </div>

        <div className={styles.actionBtnGroup}>
          {!hideVitals && (
            <button
              type="button"
              className={styles.logVitalsBtn}
              onClick={() => {
                setVitalError("");
                setShowLogModal(true);
              }}
              title="Record current consultation vitals"
            >
              <PlusCircle size={15} strokeWidth={1.5} /> Log vitals
            </button>
          )}
          <button
            type="button"
            className={styles.regenerateBtn}
            onClick={handleRegenerate}
            disabled={regenerating}
            title="Refresh AI clinical synthesis"
          >
            <RefreshCw size={14} strokeWidth={1.5} className={regenerating ? styles.spinIcon : ""} />
            {regenerating ? "Analyzing…" : "Refresh AI"}
          </button>
        </div>
      </div>

      {actionError && (
        <div className={styles.inlineErrorBanner} role="alert">
          <AlertTriangle size={15} strokeWidth={1.5} />
          <span>{actionError}</span>
        </div>
      )}

      {/* ── 1. PROMINENT RECURRING SYMPTOM & ESCALATION TRAJECTORY ALERT ── */}
      {trajectoryAlert ? (
        <div
          className={`${styles.trajectoryAlertCard} ${
            trajectoryAlert.severity === "critical"
              ? styles.alertCritical
              : styles.alertWarning
          }`}
        >
          <div className={styles.alertHeaderRow}>
            <div className={styles.alertTitleGroup}>
              <ShieldAlert
                size={18}
                strokeWidth={1.5}
                className={
                  trajectoryAlert.severity === "critical"
                    ? styles.iconCritical
                    : styles.iconWarning
                }
              />
              <div>
                <h4 className={styles.alertMainTitle}>{trajectoryAlert.title}</h4>
                <span className={styles.alertBadgeTag}>{trajectoryAlert.badge}</span>
              </div>
            </div>
            <div className={styles.severityIndicator}>
              {trajectoryAlert.severity}
            </div>
          </div>

          <p className={styles.alertSummaryText}>{trajectoryAlert.summary}</p>

          {/* Sequential Progression Chain */}
          {trajectoryAlert.progression_chain?.length > 0 && (
            <div className={styles.progressionPathwayContainer}>
              <div className={styles.pathwayLabel}>
                <Clock size={13} strokeWidth={1.5} /> Progression pathway
              </div>
              <div className={styles.pathwaySteps}>
                {trajectoryAlert.progression_chain.map((step, idx) => (
                  <React.Fragment key={idx}>
                    <div className={styles.pathwayStep}>
                      <span className={styles.stepNum}>{idx + 1}</span>
                      <span className={styles.stepContent}>{step}</span>
                    </div>
                    {idx < trajectoryAlert.progression_chain.length - 1 && (
                      <ArrowRight size={14} strokeWidth={1.5} className={styles.pathwayArrow} />
                    )}
                  </React.Fragment>
                ))}
              </div>
            </div>
          )}

          {/* Clinician Action Recommendation */}
          {trajectoryAlert.doctor_action && (
            <div className={styles.doctorActionBox}>
              <strong>Recommended clinical action:</strong> {trajectoryAlert.doctor_action}
            </div>
          )}
        </div>
      ) : (
        <div className={styles.stableBanner}>
          <CheckCircle2 size={16} strokeWidth={1.5} className={styles.stableIcon} />
          <div>
            <strong>No recurring symptom escalation flagged</strong>
            <p>Reported symptoms appear isolated without multi-visit escalation patterns.</p>
          </div>
        </div>
      )}

      {/* ── 2. EXECUTIVE AI CLINICAL SUMMARY CARD ── */}
      <div className={styles.summaryCard}>
        <div className={styles.cardHeader}>
          <div className={styles.cardHeaderTitle}>
            <Sparkles size={16} strokeWidth={1.5} className={styles.sparkleIcon} />
            <h4>Clinical health summary</h4>
          </div>
          <span className={styles.timestampBadge}>
            Updated {new Date(data?.analysis_timestamp || Date.now()).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
          </span>
        </div>

        <div className={styles.synopsisBox}>
          <div className={styles.markdownContent}>
            {renderSynopsisInline(summary.clinical_synopsis)}
          </div>
        </div>

        {/* Worsening Parameter Alerts in Summary */}
        {!hideVitals && worseningTrends.length > 0 && (
          <div className={styles.worseningAlertList}>
            <div className={styles.worseningHeader}>
              <TrendingDown size={15} strokeWidth={1.5} /> Deteriorating trends ({worseningTrends.length})
            </div>
            <ul>
              {worseningTrends.map((trend, i) => (
                <li key={i} className={styles.worseningItem}>
                  <AlertTriangle size={13} strokeWidth={1.5} className={styles.trendAlertDot} />
                  <span>{trend}</span>
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* Actionable Clinical Recommendations for Attending Doctor */}
        {summary.actionable_recommendations?.length > 0 && (
          <div className={styles.recommendationsSection}>
            <h5 className={styles.recTitle}>Suggested investigations and next steps</h5>
            <div className={styles.recGrid}>
              {summary.actionable_recommendations.map((rec, i) => (
                <div key={i} className={styles.recItem}>
                  <span className={styles.recNum}>{i + 1}</span>
                  <span className={styles.recText}>{rec}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* ── 3. TIME-SERIES HEALTH PARAMETER VISUALIZATIONS (RECHARTS) ── */}
      {!hideVitals && (
      <div className={styles.chartSectionCard}>
        <div className={styles.chartSectionHeader}>
          <div>
            <h4><Activity size={16} strokeWidth={1.5} /> Vital parameter trends</h4>
            <p className={styles.chartSubtitle}>
              Time-series tracking across consultations with threshold markers.
            </p>
          </div>

          {/* Chart Category Switcher */}
          <div className={styles.chartTabs}>
            <button
              type="button"
              className={`${styles.chartTabBtn} ${activeChartTab === "temperature" ? styles.chartTabActive : ""}`}
              onClick={() => setActiveChartTab("temperature")}
            >
              <Thermometer size={13} strokeWidth={1.5} /> Temp &amp; pulse
            </button>
            <button
              type="button"
              className={`${styles.chartTabBtn} ${activeChartTab === "cardiovascular" ? styles.chartTabActive : ""}`}
              onClick={() => setActiveChartTab("cardiovascular")}
            >
              <Heart size={13} strokeWidth={1.5} /> Blood pressure
            </button>
            <button
              type="button"
              className={`${styles.chartTabBtn} ${activeChartTab === "oxygen" ? styles.chartTabActive : ""}`}
              onClick={() => setActiveChartTab("oxygen")}
            >
              <Droplets size={13} strokeWidth={1.5} /> SpO2 &amp; glucose
            </button>
            <button
              type="button"
              className={`${styles.chartTabBtn} ${activeChartTab === "platelets" ? styles.chartTabActive : ""}`}
              onClick={() => setActiveChartTab("platelets")}
            >
              <Layers size={13} strokeWidth={1.5} /> Platelets
            </button>
          </div>
        </div>

        {/* Render Graph based on tab */}
        {timeSeries.length > 0 ? (
          <div className={styles.chartContainer}>
            {activeChartTab === "temperature" && (
              <ResponsiveContainer width="100%" height={240}>
                <AreaChart data={timeSeries} margin={{ top: 10, right: 8, left: -12, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="date" tick={{ fontSize: 11, fill: "#64748b" }} />
                  <YAxis
                    yAxisId="left"
                    width={44}
                    domain={[97, 104]}
                    tick={{ fontSize: 11, fill: "#dc2626" }}
                    unit="°F"
                  />
                  <YAxis
                    yAxisId="right"
                    orientation="right"
                    width={42}
                    domain={[50, 130]}
                    tick={{ fontSize: 11, fill: "#0d7473" }}
                  />
                  <Tooltip
                    contentStyle={{ backgroundColor: "#ffffff", borderRadius: "8px", border: "1px solid rgba(15, 23, 42, 0.12)", fontSize: "12px" }}
                  />
                  <Legend wrapperStyle={{ fontSize: "12px" }} />
                  <ReferenceLine
                    yAxisId="left"
                    y={99.5}
                    label={{ value: "99.5°F", fill: "#d97706", fontSize: 10, position: "insideTopLeft" }}
                    stroke="#d97706"
                    strokeDasharray="4 4"
                  />
                  <ReferenceLine
                    yAxisId="left"
                    y={102.0}
                    label={{ value: "102°F", fill: "#dc2626", fontSize: 10, position: "insideTopLeft" }}
                    stroke="#dc2626"
                    strokeDasharray="4 4"
                  />
                  <Area
                    yAxisId="left"
                    type="monotone"
                    dataKey="temperature"
                    name="Temp (°F)"
                    stroke="#dc2626"
                    strokeWidth={2}
                    fill="#dc2626"
                    fillOpacity={0.08}
                  />
                  <Line
                    yAxisId="right"
                    type="monotone"
                    dataKey="heartRate"
                    name="Pulse (bpm)"
                    stroke="#0d7473"
                    strokeWidth={2}
                    dot={{ r: 3 }}
                  />
                </AreaChart>
              </ResponsiveContainer>
            )}

            {activeChartTab === "cardiovascular" && (
              <ResponsiveContainer width="100%" height={240}>
                <LineChart data={timeSeries} margin={{ top: 10, right: 8, left: -12, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="date" tick={{ fontSize: 11, fill: "#64748b" }} />
                  <YAxis width={46} domain={[50, 180]} tick={{ fontSize: 11, fill: "#64748b" }} />
                  <Tooltip
                    contentStyle={{ backgroundColor: "#ffffff", borderRadius: "8px", border: "1px solid rgba(15, 23, 42, 0.12)", fontSize: "12px" }}
                  />
                  <Legend wrapperStyle={{ fontSize: "12px" }} />
                  <ReferenceLine
                    y={130}
                    label={{ value: "130", fill: "#d97706", fontSize: 10, position: "insideTopLeft" }}
                    stroke="#d97706"
                    strokeDasharray="4 4"
                  />
                  <ReferenceLine
                    y={140}
                    label={{ value: "140", fill: "#dc2626", fontSize: 10, position: "insideTopLeft" }}
                    stroke="#dc2626"
                    strokeDasharray="4 4"
                  />
                  <Line
                    type="monotone"
                    dataKey="systolicBp"
                    name="Systolic (mmHg)"
                    stroke="#dc2626"
                    strokeWidth={2}
                    dot={{ r: 3.5 }}
                  />
                  <Line
                    type="monotone"
                    dataKey="diastolicBp"
                    name="Diastolic (mmHg)"
                    stroke="#0d7473"
                    strokeWidth={2}
                    dot={{ r: 3 }}
                  />
                </LineChart>
              </ResponsiveContainer>
            )}

            {activeChartTab === "oxygen" && (
              <ResponsiveContainer width="100%" height={240}>
                <LineChart data={timeSeries} margin={{ top: 10, right: 8, left: -12, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="date" tick={{ fontSize: 11, fill: "#64748b" }} />
                  <YAxis yAxisId="left" width={42} domain={[88, 100]} unit="%" tick={{ fontSize: 11, fill: "#0d7473" }} />
                  <YAxis yAxisId="right" width={42} orientation="right" domain={[60, 200]} tick={{ fontSize: 11, fill: "#475569" }} />
                  <Tooltip
                    contentStyle={{ backgroundColor: "#ffffff", borderRadius: "8px", border: "1px solid rgba(15, 23, 42, 0.12)", fontSize: "12px" }}
                  />
                  <Legend wrapperStyle={{ fontSize: "12px" }} />
                  <ReferenceLine
                    yAxisId="left"
                    y={95}
                    label={{ value: "95%", fill: "#d97706", fontSize: 10, position: "insideTopLeft" }}
                    stroke="#d97706"
                    strokeDasharray="4 4"
                  />
                  <Line
                    yAxisId="left"
                    type="monotone"
                    dataKey="spo2"
                    name="SpO2 (%)"
                    stroke="#0d7473"
                    strokeWidth={2}
                    dot={{ r: 3.5 }}
                  />
                  <Line
                    yAxisId="right"
                    type="monotone"
                    dataKey="bloodGlucose"
                    name="Glucose (mg/dL)"
                    stroke="#475569"
                    strokeWidth={2}
                    dot={{ r: 3 }}
                  />
                </LineChart>
              </ResponsiveContainer>
            )}

            {activeChartTab === "platelets" && (
              <ResponsiveContainer width="100%" height={240}>
                <AreaChart data={timeSeries} margin={{ top: 10, right: 8, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="date" tick={{ fontSize: 11, fill: "#64748b" }} />
                  <YAxis
                    width={54}
                    domain={[50000, 350000]}
                    tick={{ fontSize: 11, fill: "#0d7473" }}
                    tickFormatter={(v) => `${Math.round(v / 1000)}k`}
                  />
                  <Tooltip
                    contentStyle={{ backgroundColor: "#ffffff", borderRadius: "8px", border: "1px solid rgba(15, 23, 42, 0.12)", fontSize: "12px" }}
                  />
                  <Legend wrapperStyle={{ fontSize: "12px" }} />
                  <ReferenceLine
                    y={150000}
                    label={{ value: "150k min", fill: "#dc2626", fontSize: 10, position: "insideTopLeft" }}
                    stroke="#dc2626"
                    strokeDasharray="4 4"
                  />
                  <Area
                    type="monotone"
                    dataKey="plateletCount"
                    name="Platelets (/mcL)"
                    stroke="#0d7473"
                    strokeWidth={2}
                    fill="#0d7473"
                    fillOpacity={0.08}
                  />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </div>
        ) : (
          <div className={styles.noDataBox}>
            <p>No continuous time-series recorded yet. Use <strong>Log vitals</strong> above to record parameters.</p>
          </div>
        )}
      </div>
      )}

      {/* ── 4. COMPARATIVE HEALTH PARAMETERS MATRIX ── */}
      {!hideVitals && (
      <div className={styles.matrixCard}>
        <div className={styles.matrixHeader}>
          <h4><Sliders size={16} strokeWidth={1.5} /> Comparative parameter matrix</h4>
          <span className={styles.matrixSub}>Change vs previous consultation visit</span>
        </div>

        {compMatrix.length > 0 ? (
          <div className={styles.tableWrapper}>
            <table className={styles.matrixTable}>
              <thead>
                <tr>
                  <th>Parameter</th>
                  <th>Current</th>
                  <th>Previous</th>
                  <th>Baseline</th>
                  <th>Delta</th>
                  <th>Status</th>
                  <th>Interpretation</th>
                </tr>
              </thead>
              <tbody>
                {compMatrix.map((row, idx) => (
                  <tr key={idx} className={row.status === "critical" ? styles.rowCritical : row.status === "deteriorating" ? styles.rowWarning : ""}>
                    <td className={styles.paramNameCell}>
                      <strong>{row.name}</strong>
                      <span className={styles.paramUnit}>({row.unit})</span>
                    </td>
                    <td className={styles.valueCell}>
                      <span className={styles.currentVal}>{row.current}</span>
                    </td>
                    <td className={styles.prevCell}>{row.previous ?? "—"}</td>
                    <td className={styles.baseCell}>{row.baseline ?? "—"}</td>
                    <td className={styles.deltaCell}>
                      {row.delta !== 0 ? (
                        <span className={row.delta > 0 ? styles.deltaPositive : styles.deltaNegative}>
                          {row.delta > 0 ? `+${row.delta}` : row.delta} {row.unit}
                          {row.pct_change ? ` (${row.pct_change > 0 ? "+" : ""}${row.pct_change}%)` : ""}
                        </span>
                      ) : (
                        <span className={styles.deltaNeutral}>0.0 (Stable)</span>
                      )}
                    </td>
                    <td>
                      <span
                        className={`${styles.statusBadge} ${
                          row.status === "critical"
                            ? styles.badgeCritical
                            : row.status === "deteriorating"
                            ? styles.badgeWarning
                            : row.status === "elevated"
                            ? styles.badgeElevated
                            : styles.badgeNormal
                        }`}
                      >
                        {row.status}
                      </span>
                    </td>
                    <td className={styles.interpCell}>{row.interpretation}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className={styles.mutedText}>No comparative vital data available yet.</p>
        )}
      </div>
      )}

      {/* ── 5. QUICK VITALS LOGGING MODAL ── */}
      {!hideVitals && showLogModal && (
        <div className={styles.modalOverlay} onClick={() => setShowLogModal(false)}>
          <div className={styles.modalBox} onClick={(e) => e.stopPropagation()}>
            <div className={styles.modalHeader}>
              <h4>Record patient health parameters</h4>
              <button
                type="button"
                className={styles.closeBtn}
                onClick={() => setShowLogModal(false)}
                aria-label="Close modal"
              >
                <X size={16} strokeWidth={1.5} />
              </button>
            </div>
            <form onSubmit={handleVitalSubmit} className={styles.vitalForm}>
              <p className={styles.formNote}>
                Add vital signs to update longitudinal trends immediately.
              </p>

              {vitalError && (
                <div className={styles.modalError} role="alert">
                  <AlertTriangle size={14} strokeWidth={1.5} />
                  <span>{vitalError}</span>
                </div>
              )}

              <div className={styles.formGrid}>
                <div className={styles.formGroup}>
                  <label>Temperature (°F)</label>
                  <input
                    type="number"
                    step="0.1"
                    placeholder="e.g. 101.4"
                    value={vitalForm.temperature}
                    onChange={(e) => setVitalForm({ ...vitalForm, temperature: e.target.value })}
                  />
                </div>

                <div className={styles.formGroup}>
                  <label>Heart rate (bpm)</label>
                  <input
                    type="number"
                    placeholder="e.g. 88"
                    value={vitalForm.heartRate}
                    onChange={(e) => setVitalForm({ ...vitalForm, heartRate: e.target.value })}
                  />
                </div>

                <div className={styles.formGroup}>
                  <label>Systolic BP (mmHg)</label>
                  <input
                    type="number"
                    placeholder="e.g. 135"
                    value={vitalForm.systolicBp}
                    onChange={(e) => setVitalForm({ ...vitalForm, systolicBp: e.target.value })}
                  />
                </div>

                <div className={styles.formGroup}>
                  <label>Diastolic BP (mmHg)</label>
                  <input
                    type="number"
                    placeholder="e.g. 86"
                    value={vitalForm.diastolicBp}
                    onChange={(e) => setVitalForm({ ...vitalForm, diastolicBp: e.target.value })}
                  />
                </div>

                <div className={styles.formGroup}>
                  <label>SpO2 (%)</label>
                  <input
                    type="number"
                    placeholder="e.g. 96"
                    value={vitalForm.spo2}
                    onChange={(e) => setVitalForm({ ...vitalForm, spo2: e.target.value })}
                  />
                </div>

                <div className={styles.formGroup}>
                  <label>Platelets (/mcL)</label>
                  <input
                    type="number"
                    placeholder="e.g. 140000"
                    value={vitalForm.plateletCount}
                    onChange={(e) => setVitalForm({ ...vitalForm, plateletCount: e.target.value })}
                  />
                </div>

                <div className={styles.formGroup}>
                  <label>Blood glucose (mg/dL)</label>
                  <input
                    type="number"
                    placeholder="e.g. 110"
                    value={vitalForm.bloodGlucose}
                    onChange={(e) => setVitalForm({ ...vitalForm, bloodGlucose: e.target.value })}
                  />
                </div>
              </div>

              <div className={styles.formGroupFull}>
                <label>Clinical notes</label>
                <textarea
                  placeholder="Additional vital sign observations or symptoms..."
                  rows={2}
                  value={vitalForm.notes}
                  onChange={(e) => setVitalForm({ ...vitalForm, notes: e.target.value })}
                />
              </div>

              <div className={styles.modalActions}>
                <button
                  type="button"
                  className={styles.cancelBtn}
                  onClick={() => setShowLogModal(false)}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className={styles.saveBtn}
                  disabled={vitalSubmitting}
                >
                  {vitalSubmitting ? "Saving…" : "Save parameters"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

