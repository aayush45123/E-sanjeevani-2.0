import React, { useEffect, useState } from "react";
import { Clock, Check } from "lucide-react";
import { useNavigate, useLocation } from "react-router-dom";
import Sidebar from "../../components/Sidebar/Sidebar";
import styles from "./ConsultationBookingForm.module.css";
import { consultationApi, doctorAvailabilityApi } from "../../utils/api";
import { formatDoctorName } from "../../utils/doctorUtils";
import toast from "react-hot-toast";

export default function ConsultationBookingForm() {
  const navigate = useNavigate();
  const location = useLocation();

  const doctor = location.state?.doctor;

  const [formData, setFormData] = useState({
    consultationType: location.state?.consultationMode || "video",
    symptoms: location.state?.symptoms || location.state?.currentProblem || "",
    currentProblem: location.state?.currentProblem || location.state?.symptoms || "",
    currentMedication: "",
    medicalHistory: "",
    allergies: "",
    consultationDate: "",
    startTime: "",
    endTime: "",
  });

  const [availableSlots, setAvailableSlots] = useState([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!doctor) {
      navigate("/consultations");
    }
  }, [doctor, navigate]);

  useEffect(() => {
    if (doctor && formData.consultationDate) {
      fetchDoctorSlots();
    }
  }, [formData.consultationDate]);

  const fetchDoctorSlots = async () => {
    try {
      const docId = doctor._id || doctor.id;
      const response = await doctorAvailabilityApi.getDoctorSlots(
        docId,
        formData.consultationDate,
      );

      setAvailableSlots(response.data.slots || []);
    } catch (error) {
      console.error(error);
      setAvailableSlots([]);
    }
  };

  const handleChange = (e) => {
    setFormData((prev) => ({
      ...prev,
      [e.target.name]: e.target.value,
    }));
  };

  const handleSlotSelect = (slot) => {
    setFormData((prev) => ({
      ...prev,
      startTime: slot.startTime,
      endTime: slot.endTime,
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (!formData.startTime || !formData.endTime) {
      toast.error("Please select a time slot before confirming the booking.");
      return;
    }

    setLoading(true);

    try {
      await consultationApi.createConsultation({
        doctorId: doctor._id || doctor.id,
        ...formData,
      });

      toast.success(`Consultation booked successfully with ${formatDoctorName(doctor.name)}!`);
      navigate("/consultations");
    } catch (error) {
      console.error(error);
      toast.error(error?.response?.data?.message || "Failed to book consultation");
    } finally {
      setLoading(false);
    }
  };

  const todayStr = new Date().toISOString().split("T")[0];

  if (!doctor) return null;

  return (
    <div className={styles.dashboardLayout}>
      <Sidebar />

      <main className={styles.mainContent}>
        <div className={styles.wrapper}>
          <div className={styles.headerBlock}>
            <h1 className={styles.title}>Book consultation</h1>
            <p className={styles.subtitle}>
              Schedule a secure consultation with <strong>{formatDoctorName(doctor.name)}</strong> ({doctor.specialization || "Specialist"})
            </p>
          </div>

          <form className={styles.form} onSubmit={handleSubmit}>
            <div className={styles.grid}>
              <div className={styles.formGroup}>
                <label>Consultation type</label>
                <select
                  name="consultationType"
                  value={formData.consultationType}
                  onChange={handleChange}
                >
                  <option value="video">Video call (recommended)</option>
                  <option value="call">Phone call</option>
                  <option value="chat">Chat</option>
                </select>
              </div>

              <div className={styles.formGroup}>
                <label>Select date</label>
                <input
                  type="date"
                  name="consultationDate"
                  min={todayStr}
                  value={formData.consultationDate}
                  onChange={handleChange}
                  required
                />
              </div>
            </div>

            <div className={styles.formGroup}>
              <label>Symptoms</label>
              <textarea
                name="symptoms"
                value={formData.symptoms}
                onChange={handleChange}
                required
              />
            </div>

            <div className={styles.formGroup}>
              <label>Current problem</label>
              <textarea
                name="currentProblem"
                value={formData.currentProblem}
                onChange={handleChange}
                required
              />
            </div>

            <div className={styles.formGroup}>
              <label>Current medication</label>
              <textarea
                name="currentMedication"
                value={formData.currentMedication}
                onChange={handleChange}
              />
            </div>

            <div className={styles.formGroup}>
              <label>Medical history</label>
              <textarea
                name="medicalHistory"
                value={formData.medicalHistory}
                onChange={handleChange}
              />
            </div>

            <div className={styles.formGroup}>
              <label>Allergies</label>
              <textarea
                name="allergies"
                value={formData.allergies}
                onChange={handleChange}
              />
            </div>

            <div className={styles.slotSection}>
              <h3 className={styles.slotHeading}>
                <Clock size={16} strokeWidth={1.5} className={styles.slotHeadingIcon} />
                <span>Available time slots</span>
              </h3>

              {availableSlots.length === 0 ? (
                <p>No slots available</p>
              ) : (
                <div className={styles.slotGrid}>
                  {availableSlots.map((slot, index) => (
                    <button
                      type="button"
                      key={index}
                      className={`${styles.slotBtn} ${
                        formData.startTime === slot.startTime
                          ? styles.activeSlot
                          : ""
                      }`}
                      onClick={() => handleSlotSelect(slot)}
                    >
                      {slot.startTime} - {slot.endTime}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <button
              type="submit"
              className={styles.submitBtn}
              disabled={loading}
            >
              {loading ? (
                <span>Booking</span>
              ) : (
                <>
                  <Check size={16} strokeWidth={1.5} />
                  <span>Confirm booking</span>
                </>
              )}
            </button>
          </form>
        </div>
      </main>
    </div>
  );
}
