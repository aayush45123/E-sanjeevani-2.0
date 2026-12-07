// FULL FINAL UPDATED ProfileCompletion.jsx
// Minimalist, polished SaaS design (e.g. Vercel, Linear style)
// FOR PATIENTS ONLY - Medical history, vitals, lifestyle, address
// Doctors should use DoctorProfileSetup instead

import React, { useEffect, useState } from "react";
import {
  User,
  Activity,
  HeartPulse,
  ClipboardList,
  MapPin,
  FilePen,
  Check,
} from "lucide-react";
import { ProfileCompletionSkeleton } from "../../components/Skeletons";
import Sidebar from "../../components/Sidebar/Sidebar";
import AddressInput from "../../components/AddressInput/AddressInput";
import styles from "./ProfileCompletion.module.css";
import { apiClient, authApi } from "../../utils/api";
import { useNavigate } from "react-router-dom";
import toast from "react-hot-toast";

const initialFormState = {
  age: "",
  gender: "",
  bloodGroup: "",
  maritalStatus: "",

  height: "",
  weight: "",
  bloodPressure: "",

  smoking: "",
  alcohol: "",
  diet: "",
  exercise: "",

  allergies: "",
  chronicConditions: "",
  currentMedications: "",
  pastSurgeries: "",

  patientAddress: {
    apartment: "",
    street: "",
    district: "",
    city: "",
    pinCode: "",
    state: "",
  },
  patientCoordinates: {},
};

const ProfileCompletion = () => {
  const navigate = useNavigate();
  const [formData, setFormData] = useState(initialFormState);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [isEditMode, setIsEditMode] = useState(false);
  const [isProfileComplete, setIsProfileComplete] = useState(false);
  const [hasProfile, setHasProfile] = useState(false);

  useEffect(() => {
    const fetchProfile = async () => {
      try {
        const response = await apiClient.get("/patient/profile");
        const profile = response.data?.data?.profile || null;
        const complete = response.data?.data?.isProfileComplete || false;

        if (profile) {
          setFormData({
            ...initialFormState,
            ...profile,
            patientAddress:
              profile.patientAddress || initialFormState.patientAddress,
            patientCoordinates: profile.patientCoordinates || {},
          });
          setHasProfile(true);
          setIsEditMode(false);
        } else {
          setHasProfile(false);
          setIsEditMode(true);
        }
        setIsProfileComplete(complete);
      } catch (error) {
        console.error("Profile fetch failed:", error);
      } finally {
        setLoading(false);
      }
    };
    fetchProfile();
  }, []);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({
      ...prev,
      [name]: value,
    }));
  };

  const handleAddressChange = (address, coordinates) => {
    setFormData((prev) => ({
      ...prev,
      patientAddress: address,
      patientCoordinates: coordinates,
    }));
  };

  const handleEdit = () => {
    setIsEditMode(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const submitData = {
        ...formData,
        age: formData.age !== "" ? Number(formData.age) : undefined,
        height: formData.height !== "" ? Number(formData.height) : undefined,
        weight: formData.weight !== "" ? Number(formData.weight) : undefined,
        patientLatitude: formData.patientCoordinates?.latitude,
        patientLongitude: formData.patientCoordinates?.longitude,
      };

      const isInitialSetup = !hasProfile;

      if (hasProfile) {
        await apiClient.patch("/patient/profile", submitData);
      } else {
        await apiClient.post("/patient/profile", submitData);
        setHasProfile(true);
      }

      setIsEditMode(false);
      setIsProfileComplete(true);
      window.dispatchEvent(new Event("profileUpdated"));

      if (isInitialSetup) {
        toast.success("Profile completed successfully! Welcome to your dashboard.");
        navigate("/dashboard");
      } else {
        toast.success("Profile updated successfully!");
      }

    } catch (error) {
      console.error("Profile save failed:", error);
      toast.error(error?.response?.data?.message || "Failed to save profile");
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <ProfileCompletionSkeleton />;
  }

  return (
    <div className={styles.pageLayout}>
      <Sidebar />

      <div className={styles.contentArea}>
        <div className={styles.pageContainer}>
          <div className={styles.header}>
            <div>
              <div className={styles.titleRow}>
                <h1>Profile settings</h1>
                <span
                  className={`${styles.statusBadge} ${
                    isProfileComplete ? styles.statusComplete : ""
                  }`}
                >
                  <span className={styles.statusDot} />
                  {isProfileComplete ? "Profile complete" : "Setup required"}
                </span>
              </div>
              <p>Manage your personal details, physical vitals, lifestyle, and medical history</p>
            </div>

            {!isEditMode && (
              <button className={styles.editButton} onClick={handleEdit}>
                <FilePen size={14} strokeWidth={1.5} /> Edit profile
              </button>
            )}
          </div>

          <form onSubmit={handleSubmit} className={styles.formContainer}>
            {/* ===================================== */}
            {/* PERSONAL DETAILS */}
            {/* ===================================== */}
            <div className={`${styles.section} ${isEditMode ? styles.sectionActive : ""}`}>
              <div className={styles.sectionHeader}>
                <span className={styles.sectionIndex}>01</span>
                <User size={16} strokeWidth={1.5} className={styles.sectionIcon} />
                <h2 className={styles.sectionTitle}>Personal details</h2>
              </div>
              <div className={styles.formGrid}>
                <div className={styles.inputGroup}>
                  <label>Age</label>
                  <input
                    type="number"
                    name="age"
                    placeholder="Enter age"
                    value={formData.age}
                    onChange={handleChange}
                    disabled={!isEditMode}
                  />
                </div>

                <div className={styles.inputGroup}>
                  <label>Gender</label>
                  <select
                    name="gender"
                    value={formData.gender}
                    onChange={handleChange}
                    disabled={!isEditMode}
                  >
                    <option value="" disabled>
                      Select
                    </option>
                    <option value="Male">Male</option>
                    <option value="Female">Female</option>
                    <option value="Other">Other</option>
                  </select>
                </div>

                <div className={styles.inputGroup}>
                  <label>Blood group</label>
                  <select
                    name="bloodGroup"
                    value={formData.bloodGroup}
                    onChange={handleChange}
                    disabled={!isEditMode}
                  >
                    <option value="" disabled>
                      Select
                    </option>
                    <option value="A+">A+</option>
                    <option value="A-">A-</option>
                    <option value="B+">B+</option>
                    <option value="B-">B-</option>
                    <option value="O+">O+</option>
                    <option value="O-">O-</option>
                    <option value="AB+">AB+</option>
                    <option value="AB-">AB-</option>
                  </select>
                </div>

                <div className={styles.inputGroup}>
                  <label>Marital status</label>
                  <select
                    name="maritalStatus"
                    value={formData.maritalStatus}
                    onChange={handleChange}
                    disabled={!isEditMode}
                  >
                    <option value="" disabled>
                      Select
                    </option>
                    <option value="Single">Single</option>
                    <option value="Married">Married</option>
                    <option value="Divorced">Divorced</option>
                  </select>
                </div>
              </div>
            </div>

            {/* ===================================== */}
            {/* PHYSICAL VITALS */}
            {/* ===================================== */}
            <div className={`${styles.section} ${isEditMode ? styles.sectionActive : ""}`}>
              <div className={styles.sectionHeader}>
                <span className={styles.sectionIndex}>02</span>
                <Activity size={16} strokeWidth={1.5} className={styles.sectionIcon} />
                <h2 className={styles.sectionTitle}>Physical vitals</h2>
              </div>
              <div className={styles.formGrid}>
                <div className={styles.inputGroup}>
                  <label>Height (cm)</label>
                  <input
                    type="number"
                    name="height"
                    placeholder="175"
                    value={formData.height}
                    onChange={handleChange}
                    disabled={!isEditMode}
                  />
                </div>

                <div className={styles.inputGroup}>
                  <label>Weight (kg)</label>
                  <input
                    type="number"
                    name="weight"
                    placeholder="70"
                    value={formData.weight}
                    onChange={handleChange}
                    disabled={!isEditMode}
                  />
                </div>

                <div className={styles.inputGroup}>
                  <label>Blood pressure</label>
                  <input
                    name="bloodPressure"
                    placeholder="120/80"
                    value={formData.bloodPressure}
                    onChange={handleChange}
                    disabled={!isEditMode}
                  />
                </div>
              </div>
            </div>

            {/* ===================================== */}
            {/* LIFESTYLE */}
            {/* ===================================== */}
            <div className={`${styles.section} ${isEditMode ? styles.sectionActive : ""}`}>
              <div className={styles.sectionHeader}>
                <span className={styles.sectionIndex}>03</span>
                <HeartPulse size={16} strokeWidth={1.5} className={styles.sectionIcon} />
                <h2 className={styles.sectionTitle}>Lifestyle</h2>
              </div>
              <div className={styles.formGrid}>
                <div className={styles.inputGroup}>
                  <label>Smoking habit</label>
                  <select
                    name="smoking"
                    value={formData.smoking}
                    onChange={handleChange}
                    disabled={!isEditMode}
                  >
                    <option value="" disabled>
                      Select
                    </option>
                    <option value="Yes">Yes</option>
                    <option value="No">No</option>
                  </select>
                </div>

                <div className={styles.inputGroup}>
                  <label>Alcohol consumption</label>
                  <select
                    name="alcohol"
                    value={formData.alcohol}
                    onChange={handleChange}
                    disabled={!isEditMode}
                  >
                    <option value="" disabled>
                      Select
                    </option>
                    <option value="Yes">Yes</option>
                    <option value="No">No</option>
                  </select>
                </div>

                <div className={styles.inputGroup}>
                  <label>Diet preference</label>
                  <select
                    name="diet"
                    value={formData.diet}
                    onChange={handleChange}
                    disabled={!isEditMode}
                  >
                    <option value="" disabled>
                      Select
                    </option>
                    <option value="Vegetarian">Vegetarian</option>
                    <option value="Non-Vegetarian">Non-Vegetarian</option>
                    <option value="Vegan">Vegan</option>
                  </select>
                </div>

                <div className={styles.inputGroup}>
                  <label>Exercise routine</label>
                  <select
                    name="exercise"
                    value={formData.exercise}
                    onChange={handleChange}
                    disabled={!isEditMode}
                  >
                    <option value="" disabled>
                      Select
                    </option>
                    <option value="Daily">Daily</option>
                    <option value="Weekly">Weekly</option>
                    <option value="Rarely">Rarely</option>
                    <option value="Never">Never</option>
                  </select>
                </div>
              </div>
            </div>

            {/* ===================================== */}
            {/* MEDICAL HISTORY */}
            {/* ===================================== */}
            <div className={`${styles.section} ${isEditMode ? styles.sectionActive : ""}`}>
              <div className={styles.sectionHeader}>
                <span className={styles.sectionIndex}>04</span>
                <ClipboardList size={16} strokeWidth={1.5} className={styles.sectionIcon} />
                <h2 className={styles.sectionTitle}>Medical history</h2>
              </div>
              <div className={styles.formGrid}>
                <div className={`${styles.inputGroup} ${styles.fullWidth}`}>
                  <label>Allergies</label>
                  <textarea
                    name="allergies"
                    placeholder="List any known allergies"
                    value={formData.allergies}
                    onChange={handleChange}
                    disabled={!isEditMode}
                  />
                </div>

                <div className={`${styles.inputGroup} ${styles.fullWidth}`}>
                  <label>Chronic conditions</label>
                  <textarea
                    name="chronicConditions"
                    placeholder="Diabetes, asthma, or other chronic conditions"
                    value={formData.chronicConditions}
                    onChange={handleChange}
                    disabled={!isEditMode}
                  />
                </div>

                <div className={`${styles.inputGroup} ${styles.fullWidth}`}>
                  <label>Current medications</label>
                  <textarea
                    name="currentMedications"
                    placeholder="List current medications and dosages"
                    value={formData.currentMedications}
                    onChange={handleChange}
                    disabled={!isEditMode}
                  />
                </div>

                <div className={`${styles.inputGroup} ${styles.fullWidth}`}>
                  <label>Past surgeries</label>
                  <textarea
                    name="pastSurgeries"
                    placeholder="List any past surgeries"
                    value={formData.pastSurgeries}
                    onChange={handleChange}
                    disabled={!isEditMode}
                  />
                </div>
              </div>
            </div>

            {/* ===================================== */}
            {/* ADDRESS INFORMATION */}
            {/* ===================================== */}
            {isEditMode && (
              <div className={`${styles.section} ${styles.sectionActive}`}>
                <div className={styles.sectionHeader}>
                  <span className={styles.sectionIndex}>05</span>
                  <MapPin size={16} strokeWidth={1.5} className={styles.sectionIcon} />
                  <h2 className={styles.sectionTitle}>Residential address</h2>
                </div>
                <AddressInput
                  label="Patient Address"
                  address={formData.patientAddress}
                  coordinates={formData.patientCoordinates}
                  onChange={handleAddressChange}
                  showGeolocation={true}
                  required={false}
                />
              </div>
            )}

            {/* ===================================== */}
            {/* ACTIONS */}
            {/* ===================================== */}
            {isEditMode && (
              <div className={styles.submitRow}>
                <button
                  type="button"
                  className={styles.cancelButton}
                  onClick={() => setIsEditMode(false)}
                  disabled={saving}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className={styles.saveButton}
                  disabled={saving}
                >
                  {saving ? (
                    <span className={styles.buttonSpinner}></span>
                  ) : (
                    <>
                      <Check size={16} strokeWidth={1.5} />
                      <span>Save profile</span>
                    </>
                  )}
                </button>
              </div>
            )}
          </form>
        </div>
      </div>
    </div>
  );
};

export default ProfileCompletion;
