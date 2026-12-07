import { ConsultationRepository } from "../repositories/consultation.repository.js";
import { UserRepository } from "../repositories/user.repository.js";
import { PatientProfileRepository } from "../repositories/patientProfile.repository.js";
import { AiTriageRepository } from "../repositories/aiTriage.repository.js";
import { PatientHistoryService } from "./patientHistory.service.js";
import { LongitudinalIntelligenceService } from "./longitudinalIntelligence.service.js";
import { OpenAI } from "openai";

export class DoctorAssistantService {
  static async getDoctorAssistantData(consultationId) {
    const consultation = await ConsultationRepository.findById(consultationId);

    if (!consultation) {
      throw { status: 404, message: "Consultation not found" };
    }

    const patientInfo = await UserRepository.findById(consultation.patientId);
    let patientBasicInfo = null;
    if (patientInfo) {
      patientBasicInfo = {
        id: patientInfo.id,
        name: patientInfo.name,
        email: patientInfo.email,
        phone: patientInfo.phone,
        profileImage: patientInfo.profileImage,
        role: patientInfo.role,
        isVerified: patientInfo.isVerified,
        isActive: patientInfo.isActive,
        createdAt: patientInfo.createdAt,
        updatedAt: patientInfo.updatedAt,
      };
    }

    const doctorInfo = await UserRepository.findById(consultation.doctorId);
    let doctorBasicInfo = null;
    if (doctorInfo) {
      doctorBasicInfo = {
        id: doctorInfo.id,
        name: doctorInfo.name,
        email: doctorInfo.email,
        phone: doctorInfo.phone,
        profileImage: doctorInfo.profileImage,
        role: doctorInfo.role,
        isVerified: doctorInfo.isVerified,
        isActive: doctorInfo.isActive,
        createdAt: doctorInfo.createdAt,
        updatedAt: doctorInfo.updatedAt,
      };
    }

    const patientProfile = await PatientProfileRepository.findByUserId(consultation.patientId);
    const latestAITriage = await AiTriageRepository.findLatestByUserId(consultation.patientId);

    // Full longitudinal medical history including previous visits with this doctor,
    // all past prescriptions, and uploaded medical records/documents
    let patientHistory = null;
    try {
      patientHistory = await PatientHistoryService.getPatientHistory(
        consultation.patientId,
        consultation.doctorId,
      );
    } catch (histErr) {
      console.warn("Could not load full patient history for assistant:", histErr);
    }

    // AI-Powered Longitudinal Health Intelligence (Recurrence alerts, Trends & Parameters)
    let longitudinalIntelligence = null;
    try {
      longitudinalIntelligence = await LongitudinalIntelligenceService.getLongitudinalIntelligence(
        consultation.patientId,
        consultation.symptoms || consultation.currentProblem || ""
      );
    } catch (intErr) {
      console.warn("Could not load longitudinal intelligence for assistant:", intErr);
    }

    return {
      patientBasicInfo,
      consultationDetails: {
        ...consultation,
        patient: patientBasicInfo,
        doctor: doctorBasicInfo,
      },
      patientProfile,
      latestAITriage,
      patientHistory,
      longitudinalIntelligence,
    };
  }

  static async chatWithDoctorAssistant(doctorId, consultationId, query, conversationHistory = []) {
    if (!consultationId || !query?.trim()) {
      throw { status: 400, message: "Consultation ID and query are required" };
    }

    const data = await this.getDoctorAssistantData(consultationId);

    // Verify requesting doctor
    if (data.consultationDetails.doctorId !== doctorId) {
      throw { status: 403, message: "Unauthorized access to this consultation assistant" };
    }

    const patientName = data.patientBasicInfo?.name || "Patient";
    const doctorName = data.consultationDetails?.doctor?.name || "Doctor";
    const profile = data.patientProfile || {};
    const history = data.patientHistory || {};
    const overview = history.patientOverview || {};
    const consultation = data.consultationDetails || {};
    const triage = data.latestAITriage || {};
    const longitudinal = data.longitudinalIntelligence || {};
    const trajAlert = longitudinal.symptom_intelligence?.trajectory_alert;
    const worseningVitals = longitudinal.parameters_intelligence?.worsening_trends || [];

    const resolvedAge = overview.age && overview.age !== "N/A" ? overview.age : (profile.age || "N/A");
    const resolvedGender = profile.gender || overview.gender || "N/A";
    const resolvedBloodGroup = profile.bloodGroup || overview.bloodGroup || "N/A";
    const resolvedAllergies = profile.allergies || overview.knownAllergies || "None reported";
    const resolvedChronic = profile.chronicConditions || profile.medicalHistory || overview.existingConditions || "None recorded";
    const resolvedCurrentMeds = profile.currentMedications || profile.currentMedication || overview.currentMedications || "None recorded";
    const resolvedPhone = data.patientBasicInfo?.phone || overview.phone || "N/A";
    const resolvedEmail = data.patientBasicInfo?.email || overview.email || "N/A";

    const fmtDate = (val) => {
      if (!val) return "Date N/A";
      const d = new Date(val);
      return Number.isNaN(d.getTime()) ? String(val) : d.toISOString().slice(0, 10);
    };

    // 1. All Previous Consultations (across all doctors, excluding current call)
    const allPriorConsultations = (history.previousConsultations || [])
      .filter((c) => c.id !== consultationId);
    const priorVisitsWithThisDoctor = allPriorConsultations
      .filter((c) => c.doctorId === doctorId);

    const allConsultationsText = allPriorConsultations.length > 0
      ? allPriorConsultations.map((c, i) =>
          `  - Visit ${i + 1} on ${fmtDate(c.consultationDate)} with ${c.doctorName || "Doctor"} (${c.consultationType || "video"}, status: ${c.status || "N/A"}): Symptoms: "${c.symptoms || c.currentProblem || "N/A"}", Diagnosis: "${c.diagnosis || "N/A"}", Follow-up: "${c.followUp || "None"}"`
        ).join("\n")
      : "  - No prior consultations recorded.";

    const docVisitHistoryText = priorVisitsWithThisDoctor.length > 0
      ? priorVisitsWithThisDoctor.map((c, i) =>
          `  - Visit ${i + 1} on ${fmtDate(c.consultationDate)}: Symptoms: "${c.symptoms || c.currentProblem || "N/A"}", Diagnosis: "${c.diagnosis || "N/A"}", Follow-up: "${c.followUp || "None"}"`
        ).join("\n")
      : "  - This is the first recorded consultation between this patient and Dr. " + doctorName;

    // 2. All past prescriptions
    const prescriptionsText = (history.prescriptions || []).length > 0
      ? history.prescriptions.map((rx, i) => {
          const medList = (rx.items || [])
            .map((m) => `${m.medicineName} (${m.dosage || ""}${m.frequency ? `, ${m.frequency}` : ""}${m.duration ? `, ${m.duration}` : ""})`)
            .join("; ");
          return `  - Rx #${i + 1} (${fmtDate(rx.createdAt)} by Dr. ${rx.doctorName || "Doctor"}, status: ${rx.status || "finalized"}): Diagnosis: ${rx.diagnosis || "N/A"}. Medicines: [${medList || "None listed"}]. Advice: ${rx.advice || "None"}`;
        }).join("\n")
      : "  - No prior prescriptions recorded in the system.";

    // 3. Uploaded medical documents / clinical records
    const docsText = (history.documents || []).length > 0
      ? history.documents.map((d, i) =>
          `  - Record #${i + 1} (${fmtDate(d.recordDate)}): [${d.recordType || "Medical Record"}] ${d.recordTitle || "Untitled"}${d.description ? ` — ${d.description}` : ""}${d.doctorName ? ` (Doctor: ${d.doctorName})` : ""}`
        ).join("\n")
      : "  - No external lab reports/clinical records uploaded.";

    // 4. Clinical profile details
    const clinicalDossier = `
=========================================
PATIENT CLINICAL DOSSIER
=========================================
Patient Name: ${patientName}
Age: ${resolvedAge}
Date of Birth: ${profile.dateOfBirth ? fmtDate(profile.dateOfBirth) : "N/A"}
Gender: ${resolvedGender}
Phone: ${resolvedPhone} | Email: ${resolvedEmail}
Blood Group: ${resolvedBloodGroup}
Blood Pressure: ${profile.bloodPressure || "Not measured"}
Height: ${profile.height ? `${profile.height} cm` : "N/A"} | Weight: ${profile.weight ? `${profile.weight} kg` : "N/A"}
Smoking: ${profile.smoking || "N/A"} | Alcohol: ${profile.alcohol || "N/A"} | Diet: ${profile.diet || "N/A"} | Exercise: ${profile.exercise || "N/A"}

CHRONIC CONDITIONS / MEDICAL HISTORY:
${resolvedChronic}

PAST SURGERIES / PROCEDURES:
${profile.pastSurgeries || "None recorded"}

KNOWN ALLERGIES:
${resolvedAllergies}

CURRENT REGULAR MEDICATIONS:
${resolvedCurrentMeds}

ALL PREVIOUS CONSULTATIONS (${allPriorConsultations.length} total):
${allConsultationsText}

VISITS SPECIFICALLY WITH DR. ${doctorName.toUpperCase()} (${priorVisitsWithThisDoctor.length} prior):
${docVisitHistoryText}

ALL PAST PRESCRIPTIONS ISSUED TO PATIENT (${(history.prescriptions || []).length} total):
${prescriptionsText}

CLINICAL RECORDS & UPLOADED MEDICAL DOCUMENTS (${(history.documents || []).length} total):
${docsText}

CURRENT CONSULTATION (LIVE NOW):
Consultation ID: ${consultationId}
Consultation Type: ${consultation.consultationType || "video"}
Presenting Complaints / Symptoms: ${consultation.symptoms || consultation.currentProblem || "Routine consultation"}
Patient Problem Description: ${consultation.currentProblem || "None recorded"}
AI Triage Evaluation: Predicted Condition "${triage.predictedDisease || "N/A"}", Urgency: "${triage.urgency || "Normal"}", Recommended Specialty: "${triage.doctorType || "General Physician"}"

AI LONGITUDINAL HEALTH INTELLIGENCE & RECURRING SYMPTOM ALERT:
${trajAlert ? `[CRITICAL RECURRENCE ALERT]: ${trajAlert.title}\n${trajAlert.summary}\nProgression Pathway: ${trajAlert.progression_chain?.join(" -> ")}\nRecommended Action: ${trajAlert.doctor_action}` : "No urgent recurring symptom escalation pattern flagged."}
${worseningVitals.length > 0 ? `Worsening Physiological Trends: ${worseningVitals.join("; ")}` : "Vitals trend: Stable."}
=========================================
`;

    const systemPrompt = `You are a Clinical Decision Support AI Assistant for Dr. ${doctorName} during a live telemedicine consultation with patient ${patientName}.

${clinicalDossier}

STRICT RESPONSE RULES:
1. ANSWER ONLY WHAT DR. ${doctorName.toUpperCase()} SPECIFICALLY ASKED. Do NOT output a generic full summary or multi-section clinical report unless the doctor explicitly asks for a full summary, differential diagnosis, or treatment plan.
2. Match the scope and format to the question:
   - Specific fact question (e.g., "what is the age?", "blood group?", "any allergies?", "current medications?"): Answer directly and concisely with that exact fact from the dossier.
   - General patient info question (e.g., "tell me about the patient", "patient details", "basic info"): Present the patient's basic demographics (Name, Age, Gender, Blood Group, Height/Weight, BP, Lifestyle), allergies, chronic conditions, and current medications.
   - History question (e.g., "previous history", "past consultations", "previous prescriptions", "clinical records"): Present the relevant details from ALL PREVIOUS CONSULTATIONS, ALL PAST PRESCRIPTIONS (diagnoses, medicines, advice), and CLINICAL RECORDS & UPLOADED MEDICAL DOCUMENTS.
   - Clinical decision / differential / treatment question (e.g., "suggest differential diagnosis", "what medicines to prescribe", "drug interactions"): Provide structured clinical recommendations cross-checking allergies (${resolvedAllergies}), chronic conditions (${resolvedChronic}), and current medications (${resolvedCurrentMeds}).
3. Never invent or guess missing data — if a field is "N/A" or "None recorded", state that clearly.
4. Keep formatting clean using markdown bullet points or bold labels where helpful.`;

    // Try AI generation via HuggingFace or OpenAI
    let reply = "";
    if (process.env.HF_TOKEN) {
      try {
        const client = new OpenAI({
          baseURL: "https://router.huggingface.co/v1",
          apiKey: process.env.HF_TOKEN,
        });

        const messages = [
          { role: "system", content: systemPrompt },
          ...conversationHistory.slice(-6).map((m) => ({
            role: m.role === "doctor" ? "user" : m.role === "assistant" ? "assistant" : "user",
            content: m.content || m.text,
          })),
          { role: "user", content: query.trim() },
        ];

        const chatCompletion = await client.chat.completions.create({
          model: "meta-llama/Llama-3.1-8B-Instruct",
          messages,
          temperature: 0.3,
          max_tokens: 1000,
        });

        reply = chatCompletion.choices[0]?.message?.content?.trim();
      } catch (llmErr) {
        console.warn("LLM API generation failed, generating smart clinical response:", llmErr.message);
      }
    }

    if (!reply) {
      reply = this._buildTargetedFallback({
        query,
        patientName,
        doctorName,
        resolvedAge,
        resolvedGender,
        resolvedBloodGroup,
        resolvedAllergies,
        resolvedChronic,
        resolvedCurrentMeds,
        resolvedPhone,
        resolvedEmail,
        profile,
        consultation,
        triage,
        allPriorConsultations,
        priorVisitsWithThisDoctor,
        prescriptions: history.prescriptions || [],
        documents: history.documents || [],
        trajAlert,
        worseningVitals,
        fmtDate,
      });
    }

    return {
      reply,
      patientContext: {
        patientName,
        age: resolvedAge,
        gender: resolvedGender,
        hasVisitedBefore: priorVisitsWithThisDoctor.length > 0,
        priorVisitCount: priorVisitsWithThisDoctor.length,
        prescriptionsCount: (history.prescriptions || []).length,
        documentsCount: (history.documents || []).length,
        chronicConditions: resolvedChronic,
        allergies: resolvedAllergies,
      },
      timestamp: new Date().toISOString(),
    };
  }

  static _buildTargetedFallback({
    query,
    patientName,
    doctorName,
    resolvedAge,
    resolvedGender,
    resolvedBloodGroup,
    resolvedAllergies,
    resolvedChronic,
    resolvedCurrentMeds,
    resolvedPhone,
    resolvedEmail,
    profile,
    consultation,
    triage,
    allPriorConsultations,
    priorVisitsWithThisDoctor,
    prescriptions,
    documents,
    trajAlert,
    worseningVitals,
    fmtDate,
  }) {
    const q = query.toLowerCase().trim();

    // 1. Specific factual queries (age, gender, blood group, allergies, medications, vitals, contact)
    const asksAge = /\b(age|old|dob|date of birth|birth)\b/.test(q);
    const asksBlood = /\b(blood group|blood type|rh)\b/.test(q);
    const asksGender = /\b(gender|sex|male|female)\b/.test(q);
    const asksAllergy = /\b(allerg|allergic|reaction)\b/.test(q);
    const asksMeds = /\b(current med|regular med|taking|medication|drug|contraindication)\b/.test(q) && !/\b(past|previous|history|prescription)\b/.test(q);
    const asksChronic = /\b(chronic|condition|comorbid|diabetes|hypertension|past surger)\b/.test(q);
    const asksVitals = /\b(height|weight|bp|blood pressure|bmi|vital|smoking|alcohol|lifestyle|diet|exercise)\b/.test(q);
    const asksHistory = /\b(history|previous|past|prior|earlier|last visit|consultation|prescription|prescribed|record|document|report|lab)\b/.test(q);
    const asksPatientOverview = /\b(tell me about|about the patient|about patient|patient detail|basic detail|patient info|who is|overview|profile)\b/.test(q);
    const asksTriage = /\b(triage|symptom|complaint|why.*here|presenting|ai prediction|urgency|recurrence|trend)\b/.test(q);

    // Pure short factual question (only 1 specific attribute asked)
    if (asksAge && !asksPatientOverview && !asksHistory) {
      const dobNote = profile.dateOfBirth ? ` (DOB: ${fmtDate(profile.dateOfBirth)})` : "";
      return `**Patient Age:** ${patientName} is **${resolvedAge}**${resolvedAge !== "N/A" ? " years old" : ""}${dobNote}.`;
    }

    if (asksBlood && !asksPatientOverview && !asksHistory) {
      return `**Blood Group:** ${patientName}'s blood group is **${resolvedBloodGroup}**.`;
    }

    if (asksGender && !asksPatientOverview && !asksHistory && !asksAge) {
      return `**Gender:** ${patientName} — **${resolvedGender}**.`;
    }

    if (asksAllergy && !asksMeds && !asksHistory && !asksPatientOverview) {
      return `**Known Allergies for ${patientName}:** ${resolvedAllergies}`;
    }

    if (asksMeds && !asksAllergy && !asksHistory && !asksPatientOverview) {
      return `**Current Regular Medications for ${patientName}:** ${resolvedCurrentMeds}`;
    }

    if (asksChronic && !asksHistory && !asksPatientOverview) {
      return `**Chronic Conditions & Surgical History for ${patientName}:**\n- **Chronic Conditions / Medical History:** ${resolvedChronic}\n- **Past Surgeries:** ${profile.pastSurgeries || "None recorded"}`;
    }

    if (asksVitals && !asksPatientOverview && !asksHistory) {
      return `**Vitals & Lifestyle for ${patientName}:**\n- **Blood Pressure:** ${profile.bloodPressure || "Not measured"}\n- **Height / Weight:** ${profile.height ? `${profile.height} cm` : "N/A"} / ${profile.weight ? `${profile.weight} kg` : "N/A"}\n- **Smoking / Alcohol:** ${profile.smoking || "N/A"} / ${profile.alcohol || "N/A"}\n- **Diet / Exercise:** ${profile.diet || "N/A"} / ${profile.exercise || "N/A"}`;
    }

    // 2. General Patient Basic Details ("tell me about the patient", "basic details")
    if (asksPatientOverview && !asksHistory) {
      return `### Patient Profile: ${patientName}
- **Age / Gender:** ${resolvedAge} / ${resolvedGender}
- **Blood Group:** ${resolvedBloodGroup}
- **Contact:** ${resolvedPhone} | ${resolvedEmail}
- **Height / Weight / BP:** ${profile.height ? `${profile.height} cm` : "N/A"} | ${profile.weight ? `${profile.weight} kg` : "N/A"} | BP: ${profile.bloodPressure || "Not measured"}
- **Lifestyle:** Smoking: ${profile.smoking || "N/A"} · Alcohol: ${profile.alcohol || "N/A"} · Diet: ${profile.diet || "N/A"} · Exercise: ${profile.exercise || "N/A"}
- **Known Allergies:** ${resolvedAllergies}
- **Chronic Conditions:** ${resolvedChronic}
- **Past Surgeries:** ${profile.pastSurgeries || "None recorded"}
- **Current Medications:** ${resolvedCurrentMeds}
- **Visit Summary:** ${allPriorConsultations.length} prior consultation(s) (${priorVisitsWithThisDoctor.length} with Dr. ${doctorName}), ${prescriptions.length} prescription(s), ${documents.length} clinical record(s).`;
    }

    // 3. Previous History (Previous Consultations + Prescriptions + Clinical Records)
    if (asksHistory) {
      const consultSection = allPriorConsultations.length > 0
        ? allPriorConsultations.map((c, i) =>
            `${i + 1}. **${fmtDate(c.consultationDate)}** (${c.doctorName || "Doctor"}, ${c.consultationType || "video"}): Symptoms: *${c.symptoms || c.currentProblem || "N/A"}* | Diagnosis: **${c.diagnosis || "N/A"}**${c.followUp ? ` | ${c.followUp}` : ""}`
          ).join("\n")
        : "No previous consultations recorded.";

      const rxSection = prescriptions.length > 0
        ? prescriptions.map((rx, i) => {
            const meds = (rx.items || [])
              .map((m) => `${m.medicineName}${m.dosage ? ` ${m.dosage}` : ""}${m.frequency ? ` (${m.frequency}` : ""}${m.duration ? `, ${m.duration})` : m.frequency ? ")" : ""}`)
              .join(", ");
            return `${i + 1}. **${fmtDate(rx.createdAt)}** by Dr. ${rx.doctorName || "Doctor"} — Diagnosis: **${rx.diagnosis || "N/A"}** | Medicines: ${meds || "None listed"}${rx.advice ? ` | Advice: ${rx.advice}` : ""}`;
          }).join("\n")
        : "No previous prescriptions recorded.";

      const docsSection = documents.length > 0
        ? documents.map((d, i) =>
            `${i + 1}. **${fmtDate(d.recordDate)}** [${d.recordType || "Medical Record"}] **${d.recordTitle || "Untitled"}**${d.description ? ` — ${d.description}` : ""}${d.doctorName ? ` (${d.doctorName})` : ""}`
          ).join("\n")
        : "No uploaded clinical records or lab reports on file.";

      return `### Previous Medical History — ${patientName}

#### 1. Previous Consultations (${allPriorConsultations.length})
${consultSection}

#### 2. Previous Prescriptions (${prescriptions.length})
${rxSection}

#### 3. Clinical Records & Uploaded Documents (${documents.length})
${docsSection}`;
    }

    // 4. Triage / Presenting Symptoms / Longitudinal Trends
    if (asksTriage) {
      return `### Presenting Symptoms & AI Triage — ${patientName}
- **Presenting Complaint:** ${consultation.symptoms || consultation.currentProblem || "Routine consultation"}
- **Problem Description:** ${consultation.currentProblem || "None recorded"}
- **AI Triage Prediction:** ${triage.predictedDisease || "N/A"} (Urgency: ${triage.urgency || "Normal"}, Specialty: ${triage.doctorType || "General Physician"})
- **Longitudinal Alert:** ${trajAlert ? `${trajAlert.title} — ${trajAlert.summary}` : "No recurring escalation pattern flagged."}
- **Vitals Trend:** ${worseningVitals.length > 0 ? worseningVitals.join("; ") : "Stable"}`;
    }

    // 5. Clinical Assessment / Differential / Management (for diagnostic or treatment questions)
    return `### Clinical Decision Support for Dr. ${doctorName}
- **Patient:** ${patientName} (${resolvedAge}, ${resolvedGender}, Blood Group: ${resolvedBloodGroup})
- **Presenting Complaint:** ${consultation.symptoms || consultation.currentProblem || "General consultation"}
- **AI Triage Differential:** ${triage.predictedDisease ? `${triage.predictedDisease} (Urgency: ${triage.urgency || "Moderate"})` : "Evaluate based on clinical presentation"}
- **Safety Cross-Check:** Allergies: **${resolvedAllergies}** | Chronic Conditions: **${resolvedChronic}** | Current Medications: **${resolvedCurrentMeds}**
- **Prior Context:** ${allPriorConsultations.length} prior consultation(s), ${prescriptions.length} past prescription(s), ${documents.length} clinical record(s) on file.`;
  }
}
