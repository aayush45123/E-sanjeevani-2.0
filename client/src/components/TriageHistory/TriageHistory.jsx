import React, { useState, useEffect } from "react";
import styles from "./TriageHistory.module.css";
import { apiClient } from "../../utils/api";
import { PanelRightClose, PanelRightOpen, History, Trash2, Check } from "lucide-react";
import toast from "react-hot-toast";

const TriageHistory = ({
  onSelectTriage,
  onDeleteTriage,
  activeSessionId,
  isMinimized,
  onToggleMinimize,
  refreshTrigger,
}) => {
  const [triageHistory, setTriageHistory] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [selectedTriageId, setSelectedTriageId] = useState(activeSessionId || null);

  useEffect(() => {
    if (activeSessionId) {
      setSelectedTriageId(activeSessionId);
    }
  }, [activeSessionId]);

  useEffect(() => {
    fetchTriageHistory();
  }, [refreshTrigger, activeSessionId]);

  useEffect(() => {
    fetchTriageHistory();

    // Refetch when user focuses on window (comes back to tab)
    window.addEventListener("focus", fetchTriageHistory);

    // Also set up interval to check for new triages every 8 seconds
    const interval = setInterval(fetchTriageHistory, 8000);

    return () => {
      window.removeEventListener("focus", fetchTriageHistory);
      clearInterval(interval);
    };
  }, []);

  const fetchTriageHistory = async () => {
    try {
      const response = await apiClient.get("/triage/history");
      setTriageHistory(response.data.triageHistory || []);
    } catch (error) {
      console.error("Error fetching triage history:", error);
    } finally {
      setIsLoading(false);
    }
  };

  const handleDeleteSession = async (e, sessionId) => {
    e.stopPropagation();
    if (!window.confirm("Are you sure you want to delete this triage conversation?")) return;

    try {
      await apiClient.delete(`/triage/history/${sessionId}`);
      setTriageHistory((prev) => prev.filter((item) => (item._id || item.id) !== sessionId));
      if (onDeleteTriage) onDeleteTriage(sessionId);
      toast.success("Triage conversation deleted");
    } catch (error) {
      console.error("Error deleting session:", error);
      toast.error(error.response?.data?.message || "Failed to delete triage session");
    }
  };

  const getUrgencyColor = (score) => {
    if (score >= 8) return "#dc2626"; // critical
    if (score >= 6) return "#b45309"; // high
    if (score >= 4) return "#0d7473"; // moderate
    return "#475569"; // low
  };

  const getUrgencyLabel = (level) => {
    const labels = {
      critical: "Critical",
      high: "High",
      moderate: "Moderate",
      low: "Low",
    };
    return labels[level] || level;
  };

  const formatDate = (dateString) => {
    if (!dateString) return "";
    const date = new Date(dateString);
    const today = new Date();
    const yesterday = new Date(today);
    yesterday.setDate(yesterday.getDate() - 1);

    if (date.toDateString() === today.toDateString()) {
      return (
        "Today " +
        date.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" })
      );
    } else if (date.toDateString() === yesterday.toDateString()) {
      return (
        "Yesterday " +
        date.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" })
      );
    } else {
      return date.toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
      });
    }
  };

  if (isMinimized) {
    return (
      <div className={`${styles.container} ${styles.containerMinimized}`}>
        <button
          className={styles.toggleBtn}
          onClick={onToggleMinimize}
          title="Expand Triage History"
        >
          <PanelRightOpen size={16} strokeWidth={1.5} />
        </button>
        <div className={styles.minimizedBadge} title={`${triageHistory.length} Sessions`}>
          <History size={16} strokeWidth={1.5} />
          <span className={styles.minimizedCount}>{triageHistory.length}</span>
        </div>
      </div>
    );
  }

  if (isLoading) {
    return (
      <div className={styles.container}>
        <div className={styles.loading}>Loading history...</div>
      </div>
    );
  }

  return (
    <div className={styles.container}>
      <div className={styles.header}>
        <div className={styles.headerLeft}>
          <h3>Triage history</h3>
          <span className={styles.count}>{triageHistory.length}</span>
        </div>
        {onToggleMinimize && (
          <button
            className={styles.toggleBtn}
            onClick={onToggleMinimize}
            title="Minimize Triage History"
          >
            <PanelRightClose size={16} strokeWidth={1.5} />
          </button>
        )}
      </div>

      {triageHistory.length === 0 ? (
        <div className={styles.empty}>
          <p>No triage assessments yet</p>
          <small>Your assessment history will appear here</small>
        </div>
      ) : (
        <div className={styles.historyList}>
          {triageHistory.map((triage) => {
            const sessionId = triage._id || triage.id;
            const isSelected = selectedTriageId === sessionId;

            return (
              <div
                key={sessionId}
                className={`${styles.historyItem} ${isSelected ? styles.active : ""}`}
                onClick={() => {
                  setSelectedTriageId(sessionId);
                  onSelectTriage && onSelectTriage(sessionId);
                }}
              >
                <div className={styles.itemHeader}>
                  <div
                    className={styles.urgencyBadge}
                    style={{
                      backgroundColor: getUrgencyColor(triage.urgencyScore || 0),
                    }}
                  >
                    {triage.urgencyScore || 0}
                  </div>
                  <div className={styles.itemTitle}>
                    <h4>{triage.summaryTitle || "Triage Session"}</h4>
                    <small className={styles.date}>
                      {formatDate(triage.createdAt)}
                    </small>
                  </div>
                  <button
                    className={styles.deleteBtn}
                    onClick={(e) => handleDeleteSession(e, sessionId)}
                    title="Delete Conversation"
                  >
                    <Trash2 size={14} strokeWidth={1.5} />
                  </button>
                </div>

                <div className={styles.itemBody}>
                  <p className={styles.description}>
                    {triage.summaryDescription
                      ? triage.summaryDescription.substring(0, 100) + "..."
                      : "Triage conversation stored"}
                  </p>

                  {triage.recommendedSpecialty && (
                    <div className={styles.specialty}>
                      <small>Specialty: {triage.recommendedSpecialty}</small>
                    </div>
                  )}

                  {triage.status === "assigned_doctor" && (
                    <div className={styles.badge}>
                      <Check size={14} strokeWidth={1.5} />
                      <span>Doctor assigned</span>
                    </div>
                  )}
                </div>

                <div className={styles.itemFooter}>
                  <small className={styles.urgencyLevel}>
                    {getUrgencyLabel(triage.urgencyLevel || "low")}
                  </small>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <div className={styles.footer}>
        <small>Select an assessment to load its thread</small>
      </div>
    </div>
  );
};

export default TriageHistory;

