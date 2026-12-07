# E-Sanjeevani 2.0 — Feature Reference Guide

> **Last Updated**: November 7, 2026  
> **Version**: 2.0 (Phases 1–6 Complete)  
> **Stack**: Node.js / Express 5 · React 19 · Python Flask · Neon PostgreSQL · Drizzle ORM · Socket.IO · WebRTC

This document describes every major feature of E-Sanjeevani 2.0 in detail — what it does, how it works, what data it takes as input, what it produces as output, and how AI is applied within it.

---

## Table of Contents

1. [Authentication & Role-Based Access Control](#1-authentication--role-based-access-control)
2. [AI Clinical Triage Chatbot](#2-ai-clinical-triage-chatbot)
3. [Unified Disease Assessment Engine (AiTriage Widget)](#3-unified-disease-assessment-engine-aitriage-widget)
4. [WebRTC Video Consultation](#4-webrtc-video-consultation)
5. [Consultation Scheduling & Availability Management](#5-consultation-scheduling--availability-management)
6. [Prescription Management & PDF Generation](#6-prescription-management--pdf-generation)
7. [Clinical Records & Medical Document Management](#7-clinical-records--medical-document-management)
8. [AI Longitudinal Health Intelligence](#8-ai-longitudinal-health-intelligence)
9. [In-Call Doctor Assistant](#9-in-call-doctor-assistant)
10. [Doctor Analytics Dashboard](#10-doctor-analytics-dashboard)
11. [Doctor Discovery & Smart Matching](#11-doctor-discovery--smart-matching)
12. [Automated Consultation Reminder System](#12-automated-consultation-reminder-system)

---

## 1. Authentication & Role-Based Access Control

### What It Does
Provides secure multi-role authentication (Patient, Doctor, Admin) with JWT access tokens and httpOnly refresh cookie rotation, ensuring every API endpoint is protected by identity and role verification.

### How It Does It
On login, the server signs a short-lived JWT access token (stored in memory on the client, never in `localStorage`) and sets a long-lived refresh token as an httpOnly cookie. When the access token expires, the client's Axios interceptor silently calls `/auth/refresh` with the cookie to obtain a new token without user interaction. All routes are wrapped in `authMiddleware` that verifies the JWT and attaches the decoded user to `req.user`.

| Point | Detail |
|---|---|
| **Input** | Email + password (login), name + email + password + role (register) |
| **Output** | Signed JWT access token (in-memory on client), httpOnly refresh token cookie, user profile object |
| **AI Used** | None |
| **Roles** | `patient`, `doctor`, `admin` — each gets a distinct dashboard and permission set |
| **Token Strategy** | Access token stored in JS memory (`accessTokenInMemory` variable); refresh token is httpOnly cookie, never accessible to JS |
| **Refresh Flow** | 401 response interceptor in `api.js` silently calls `/auth/refresh`; sets new in-memory token; retries original request transparently |
| **Password Security** | bcrypt hashing with salt rounds; passwords never returned in any API response |
| **Route Protection** | `authMiddleware.js` validates JWT signature and expiry; `adminMiddleware.js` additionally checks `role === 'admin'` |
| **Profile Completion** | First-time login for doctors and patients redirects to a profile-completion flow before accessing main features |
| **Email Verification** | Welcome email dispatched on register via Nodemailer with Zoho/SMTP transporter; account activation tracked via `isVerified` flag |
| **Session Persistence** | Non-sensitive UI state (`userRole`, `userId`, `user` name) stored in `localStorage`; sensitive auth tokens never persisted to disk |
| **Security Hardening** | `fixDoctorPassword` backdoor route removed in Phase 6; CORS restricted to known origins; cookie `SameSite=Strict` |

---

## 2. AI Clinical Triage Chatbot

### What It Does
An interactive conversational AI chatbot that accepts freeform patient symptom descriptions in natural language and returns a structured clinical differential assessment, recommended home remedies, and a matched doctor suggestion.

### How It Does It
The chatbot supports two AI engine modes. In **E-Sanjeevani Triage mode**, it proxies to the Python Flask microservice (port 8000) which runs five trained ML classifiers. In **LLM mode**, it calls `meta-llama/Llama-3.1-8B-Instruct` via Hugging Face Inference Router with a clinical system prompt. Both paths persist the full multi-turn conversation to PostgreSQL (`triageMessages` table) so the AI maintains session context. Each assessment is also logged to `aiTriageChats` for doctor analytics.

| Point | Detail |
|---|---|
| **Input** | Freeform symptom text (natural language), optional GPS coordinates, optional session ID for multi-turn continuity |
| **Output** | Structured markdown report: predicted condition, confidence %, urgency level, specialist recommendation, home remedies, nearest matched doctor card |
| **AI Used (Primary)** | Custom Python ML microservice — 5 category-specific trained classifiers (Fever, Respiratory, Digestive, Skin, Urinary Tract) |
| **AI Used (Secondary)** | `meta-llama/Llama-3.1-8B-Instruct` via Hugging Face Router (`openai`-compatible SDK) for free-text LLM conversation |
| **Fallback** | If Python microservice times out (3.5 s timeout), the system synthesizes a clinical summary from rule-based urgency scoring helpers |
| **Diseases Covered** | 25 conditions across 5 categories: Dengue, Malaria, Typhoid, Chikungunya, Viral Fever · Common Cold, Asthma, Pneumonia, Bronchitis, Influenza · GERD, Gastritis, Gastroenteritis, Peptic Ulcer, IBS · Acne, Eczema, Psoriasis, Fungal Infection, Urticaria · UTI, Kidney Stones, Pyelonephritis, Overactive Bladder, BPH |
| **Red Flag Detection** | Python model and rule engine both detect bleeding, breathing difficulty, loss of consciousness, acute pain — trigger EMERGENCY alert with 99% score |
| **Context Persistence** | Full conversation history loaded from DB for each API call; AI sees all prior turns in the session |
| **Doctor Matching** | `findBestDoctorForPatient()` matches recommended specialist to nearest available registered doctor using coordinates or city |
| **Home Remedies** | `getHomemadeRemediesText()` returns condition-specific Ayurvedic / household remedies; suppressed for red-flag cases |
| **Session Management** | Triage sessions stored in `triageSessions` table; messages in `triageMessages`; response snapshots in `triageResponses` |
| **UI** | Multi-model selector (E-Sanjeevani Triage / II-Medical-8B); chat bubble interface with markdown rendering; "Start New Chat" creates a new session |

---

## 3. Unified Disease Assessment Engine (AiTriage Widget)

### What It Does
A structured symptom-checkbox widget (not free text) that presents clinical symptom checklists per disease category and returns a probabilistic differential diagnosis with confidence scores, urgency level, and an EMERGENCY banner when red flags are detected.

### How It Does It
The patient selects checkboxes from category-specific symptom lists (Fever / Respiratory / Digestive / Skin / Urinary). The frontend posts a structured `{ symptoms: {...}, red_flags: {...}, category }` object to `POST /api/fever/assess`. The server first attempts the Python Flask microservice (3.5 s timeout); if unavailable, `evaluateClinicalFallback()` runs a deterministic rule engine covering all 5 categories and 25 diseases. The result is formatted into a unified `assessment` object returned to the React widget.

| Point | Detail |
|---|---|
| **Input** | Boolean symptom map (e.g., `{ high_fever: true, joint_pain: true }`), red-flag map, optional disease category |
| **Output** | `prediction`, `confidence %`, `riskLevel`, `topMatches[]`, `suggestedSpecialist`, `recommendations[]`, `disclaimer`, optional red-flag EMERGENCY message |
| **AI Used** | Python Flask microservice (port 8000) hosting 5 Scikit-learn classifiers, one per disease category |
| **Models** | Gradient Boosting / Random Forest classifiers trained on clinical symptom datasets; SHAP used for feature importance |
| **Confidence Scores** | Per-class probability scores (0–100%); top-3 ranked candidates shown to user |
| **Red Flag Engine** | Checks for bleeding, blood in vomit/stool, severe abdominal pain, respiratory distress, facial swelling, acute urinary retention — overrides ML and returns critical alert |
| **Fallback Indicator** | When Python is offline, response includes `isProvisionalRuleAssessment: true` and `engineStatus: "fallback_rules_engine"`; UI shows amber "PROVISIONAL" banner |
| **Fallback Rules** | Category-auto-detection from symptom pattern; deterministic top-disease selection via symptom key priority tree |
| **Doctor Recommendation** | After assessment, `findBestDoctorForPatient()` searches DB for a doctor whose specialization matches `suggestedSpecialist` near the user's coordinates |
| **Persistence** | Each assessment creates/updates a `triageSession` row + saves an `assistant` message + logs to `aiTriageChats` for doctor analytics |
| **API Route** | `POST /api/fever/assess` (also mounted at `/api/triage-assessment/assess`) |
| **Health Endpoint** | `GET /api/fever/health` returns HTTP 200 (ML ready) or 503 (fallback mode); polled by UI on mount |

---

## 4. WebRTC Video Consultation

### What It Does
Enables real-time, peer-to-peer encrypted video and audio calls between patients and doctors within the platform, without requiring any third-party video service.

### How It Does It
Socket.IO (WebSocket) acts as the signaling layer. When both participants join a room (keyed by `consultationId`), the server exchanges WebRTC offer/answer SDP and ICE candidates between them. The browser then establishes a direct P2P media stream using `RTCPeerConnection`. Audio-only fallback activates if video permission is denied. The Socket.IO handshake is JWT-authenticated (`io.use()` middleware) and participant membership is validated against `ConsultationRepository` before room access is granted.

| Point | Detail |
|---|---|
| **Input** | Consultation room ID, JWT access token (passed as `socket.handshake.auth.token`), user's camera/microphone streams |
| **Output** | Live bidirectional video + audio stream; screen share toggle; mute/camera toggle controls; call duration timer |
| **AI Used** | None in core video; AI Longitudinal Intelligence data loaded in sidebar during the call |
| **Socket Auth** | JWT verified at handshake by `io.use()` middleware; checks `auth.token` → Authorization header → cookie fallback |
| **Room Validation** | On `join-room`, server verifies the user is the patient or doctor for that consultation via `ConsultationRepository.findById()` |
| **Signaling Events** | `offer`, `answer`, `ice-candidate`, `user-joined`, `user-left`, `room-ready`, `room-error` |
| **Audio Fallback** | If `getUserMedia({ video: true })` fails, retries with `{ audio: true }`; notifies user via toast |
| **Screen Share** | `getDisplayMedia()` replaces video track dynamically; stops restores webcam |
| **Waiting Room** | "Waiting for other participant" state shown until both join; `sendMeetingWaitingEmail()` sent to remind the other party |
| **Post-Call** | Consultation status auto-updated to `completed`; both parties notified via Socket.IO `consultation-ended` event |
| **Error UX** | `connect_error` and `room-error` socket events trigger toast notifications with actionable messages |
| **CORS Policy** | `origin` validator allows localhost dev ports + `*.vercel.app` production; all others rejected with explicit error |

---

## 5. Consultation Scheduling & Availability Management

### What It Does
Allows patients to browse verified doctors, view their real-time availability slots, and book a 30-minute video or in-clinic consultation, with instant email confirmation to both parties.

### How It Does It
Doctors define their working days and hours in their profile. The system auto-generates 30-minute slots from these hours when a patient requests availability for a given date (`ensureAvailability()`). When a slot is booked, it's marked as `booked` and locked against double-booking via a DB transaction. Confirmation emails are dispatched via Nodemailer. Doctors can also create custom availability overrides for specific dates. Socket.IO notifies the doctor in real time when a new booking arrives.

| Point | Detail |
|---|---|
| **Input** | Doctor ID, desired date, consultation type (video/in-clinic), patient symptoms/notes |
| **Output** | Booked consultation record with unique room ID, appointment confirmation email to both patient and doctor |
| **AI Used** | Auto-triage urgency score (from prior triage session) can trigger auto-matched consultation with high-urgency specialist (urgency > 8/10) |
| **Slot Generation** | `buildSlots()` splits doctor's `startTime`–`endTime` window into 30-min blocks; respects `workingDays[]` |
| **Auto-Availability** | If no explicit availability exists for a date, system generates from profile's working hours automatically |
| **Double-Booking Guard** | Slot status set to `booked` before email dispatch; concurrent requests resolved by DB constraints on `(doctorId, date, startTime)` |
| **Auto-Match (AI)** | If triage urgency > 8: `matchDoctorBySpecialty()` finds the nearest available specialist and calls `createAutoMatchedConsultation()` |
| **Statuses** | `scheduled` → `ongoing` (when both join) → `completed` / `cancelled` / `no_show` |
| **Email Notifications** | `sendAppointmentEmail()` dispatches booking confirmation; `sendMeetingWaitingEmail()` sent when one party joins but the other hasn't |
| **Real-Time Updates** | `io.emit()` pushes new booking notifications to the doctor's connected socket |
| **Cancellation** | Patients can cancel up to their policy limit; slot is released back to available; cancellation email sent |
| **History** | Full consultation history with status, type, doctor/patient info, notes accessible from patient and doctor dashboards |

---

## 6. Prescription Management & PDF Generation

### What It Does
Enables doctors to issue, finalize, and amend digital prescriptions during or after a consultation, with automatic PDF generation, immutable record storage, and authenticated download for authorized parties only.

### How It Does It
`PrescriptionLifecycleService` orchestrates a 4-step pipeline: create draft → save medication items → generate PDF via `PDFKit` → finalize (status = `finalized`). Once finalized, prescriptions are immutable — only formal amendments are allowed, each creating a new linked prescription with `amendedFrom` reference. The PDF is stored in `uploads/prescriptions/` and accessed only via an authenticated streaming endpoint (`GET /prescriptions/:id/pdf`) that enforces RBAC before serving the file.

| Point | Detail |
|---|---|
| **Input** | Consultation ID, diagnosis text, medication items (name, dosage, frequency, duration, instructions), advice, recommended tests, referral info, follow-up schedule |
| **Output** | Finalized prescription record in DB, PDFKit-generated PDF stored server-side, authenticated download URL |
| **AI Used** | None in prescription itself; prescription data fed to Longitudinal Intelligence and Doctor Assistant for downstream AI analysis |
| **PDF Generation** | `PDFKit` renders doctor letterhead (name, qualification, MCI registration, hospital), patient details, medication table, diagnosis, advice, follow-up date, digital signature block |
| **Immutability** | Status transitions: `draft` → `finalized`; finalized prescriptions cannot be edited, only amended |
| **Amendment Chain** | `amendPrescription()` creates a new prescription row linked via `amendedFrom`; original marked `superseded`; full chain queryable |
| **Medication Items** | Each item stored separately in `prescriptionItems` table: drug name, dosage, route, frequency, duration, special instructions |
| **RBAC on Download** | `streamPrescriptionPdf()` controller: patient can only download own prescriptions; doctor must have an existing consultation with the patient; admin unrestricted |
| **Secure Streaming** | Server streams file using `fs.createReadStream()` with `Content-Type: application/pdf` and `Content-Disposition: inline`; path traversal prevented via `path.resolve()` check |
| **Discontinuation** | Individual medication items can be marked `discontinued` by the issuing doctor without invalidating the whole prescription |
| **History View** | Full amendment chain rendered in `PrescriptionDetailsModal.jsx` with version timeline and superseded indicators |
| **Client Download** | `prescriptionApi.downloadPrescriptionPdf()` fetches as `blob` responseType; `triggerBlobDownload()` or `viewBlobInNewTab()` handles browser delivery |

---

## 7. Clinical Records & Medical Document Management

### What It Does
Provides patients and doctors a centralized, authenticated repository for all medical records — uploaded documents, consultation reports, prescriptions — with RBAC-protected file access and full search/filter capabilities.

### How It Does It
Patients can upload clinical records (lab reports, previous doctor notes, imaging results) via Multer with strict file-type validation. All records are stored in `medicalRecords` and `medicalRecordAttachments` tables in Neon PostgreSQL. File streaming for downloads is handled server-side with RBAC checks — the static `/uploads` route is disabled; every file access goes through an authenticated API endpoint. Doctors see only records for their own patients.

| Point | Detail |
|---|---|
| **Input** | Medical record files (PDF, JPEG, PNG only — enforced by MIME type AND extension check), record metadata (record type, date, provider name, notes) |
| **Output** | Stored record with metadata, authenticated streaming URL, searchable/filterable list in `ClinicalRecords.jsx` |
| **AI Used** | Record data aggregated into AI Longitudinal Intelligence for pattern detection; latest triage loaded alongside records in Doctor Assistant |
| **File Validation** | Multer `fileFilter` checks both `file.mimetype` AND file extension to prevent MIME spoofing attacks |
| **RBAC on Files** | `streamClinicalRecordAttachment()`: patients access only own records; doctors must have an existing consultation relationship with the patient; admins unrestricted |
| **Static Route Disabled** | `app.use("/uploads", express.static(...))` commented out in `app.js`; unauthenticated direct URL access impossible |
| **Record Types** | Consultation reports, prescription PDFs, patient-uploaded documents (lab reports, imaging, discharge summaries) |
| **Secure Streaming** | `fs.createReadStream()` with `path.resolve()` directory-traversal prevention; sets correct `Content-Type` from stored MIME type |
| **Search & Filter** | Client-side filter by record type (`all`, `consultation`, `patient_upload`), date range, doctor name, text search across record title and notes |
| **Amendment Display** | Prescription records show full amendment chain indicator (original / amended / superseded status badges) |
| **Upload UX** | `AddPreviousRecordModal` guides patients through record upload with drag-and-drop; file size and type validation on client before upload |
| **Doctor View** | Doctors see patient records in both `ClinicalRecords.jsx` and the In-Call Doctor Assistant sidebar during video consultations |

---

## 8. AI Longitudinal Health Intelligence

### What It Does
Tracks a patient's physiological vitals and lab metrics over time across multiple consultations and generates AI-powered trend analysis, deterioration alerts, and health trajectories visualized in a 4-tab Recharts dashboard.

### How It Does It
Doctors and patients log vitals (BP, heart rate, SpO₂, temperature, glucose, weight, BMI, CBC, CRP, etc.) via a Quick Vitals Logger modal. The `LongitudinalIntelligenceService` compiles all recorded metrics and historical consultation/prescription data, then calls the Python AI microservice (`POST /longitudinal-intelligence`) which runs time-series regression, MEWS scoring, and trajectory classification. If Python is offline, a full JavaScript fallback engine runs client-side slope calculations and rule-based MEWS scoring to ensure zero downtime.

| Point | Detail |
|---|---|
| **Input** | Timestamped vital readings (systolic/diastolic BP, heart rate, SpO₂, temperature, respiratory rate, blood glucose, weight, height, platelet count, WBC, hemoglobin, CRP), consultation history, prescription history, medical records |
| **Output** | 4-tab dashboard: Vital Trends (Recharts line charts), Trajectory Analysis (escalation/improvement patterns), MEWS Score (physiological acuity), Health Summary (AI narrative) |
| **AI Used** | Python Flask microservice: time-series linear regression for 14 vitals, MEWS score calculation, symptom trajectory clustering, deterioration detection |
| **MEWS Scoring** | Modified Early Warning Score computed on every vital entry: scores respiration, SpO₂, temperature, BP, heart rate; triggers acute deterioration alert if score ≥ 5 |
| **JS Fallback Engine** | Full JavaScript implementation mirrors Python ML: linear regression slope computation, MEWS calculation, trajectory rules — activates when Python microservice is offline |
| **Trajectory Detection** | Identifies multi-visit escalation chains (e.g., Fever visit → Fatigue visit → Joint Pain visit) using symptom history cross-visit comparison |
| **Vitals Tracked** | 14 metrics: systolic BP, diastolic BP, heart rate, SpO₂, temperature (°F/°C), respiratory rate, blood glucose (fasting/post-prandial/random), weight, BMI, platelet count, WBC, hemoglobin, CRP |
| **BMI Auto-Calc** | Automatically computed from weight + height on record if not provided: `weight / (height_m)²` |
| **Summary Persistence** | AI-generated health summaries stored in `patientHealthSummaries` table with timestamp; avoids redundant AI calls within 24 hours |
| **Quick Vitals Logger** | Modal in Patient Dashboard for self-logging vitals; doctors log via In-Call Doctor Assistant during consultations |
| **Recharts Visualization** | Interactive line charts with dot markers, responsive containers, custom tooltips showing value + date; color-coded per vital type |
| **Access Control** | Patients see own data; doctors see data for their own patients only (relationship enforced in `getPatientLongitudinalIntelligence`) |

---

## 9. In-Call Doctor Assistant

### What It Does
A real-time AI-powered sidebar that appears during video consultations, showing the doctor a comprehensive patient briefing — current triage, full medical history, prescriptions, longitudinal health trends — and an AI chat interface to query the patient's history during the call.

### How It Does It
`DoctorAssistantService.getDoctorAssistantData()` fetches the consultation record, patient profile, latest AI triage result, full patient history (via `PatientHistoryService`), and longitudinal health intelligence (via `LongitudinalIntelligenceService`) in a single call. It then opens an AI chat powered by `meta-llama/Llama-3.1-8B-Instruct` (via Hugging Face) with a system prompt pre-loaded with patient context, allowing the doctor to ask questions like "What was their last glucose reading?" during the live call.

| Point | Detail |
|---|---|
| **Input** | Active consultation ID (auto-identified from current video call session) |
| **Output** | Patient briefing card (demographics, allergies, blood group), latest AI triage summary, all past prescriptions, medical records, vital trends, AI chat interface |
| **AI Used** | `meta-llama/Llama-3.1-8B-Instruct` via Hugging Face Inference Router — context-aware clinical assistant pre-loaded with patient summary |
| **Patient Context** | System prompt includes: patient name, age, blood group, allergies, latest triage disease prediction, top 3 recent medications, MEWS score alert (if any) |
| **Triage Data** | Loads the most recent `aiTriageChat` record for the patient — predicted disease, urgency level, recommended specialist |
| **History Depth** | Loads all consultations, prescriptions + items, medical records, uploaded attachments for the patient — relationship-restricted to only consultations shared with this doctor |
| **Longitudinal Intelligence** | MEWS scores, vital trends, trajectory analysis loaded and displayed in the assistant sidebar tabs |
| **Real-Time** | Data loaded at call start; doctor can ask AI follow-up questions in the sidebar chat without leaving the video call |
| **Prescription Shortcut** | "Issue Prescription" button in assistant opens the prescription form pre-filled with consultation ID and patient data |
| **API Route** | `GET /api/doctor-assistant/:consultationId` — requires doctor's JWT; returns all patient data in a single response object |
| **Privacy** | Doctors can only load assistant data for consultations where they are the assigned doctor — enforced by `ConsultationRepository.findById()` ownership check |
| **UI** | Collapsible sidebar tabs: Overview · Triage · History · AI Chat; minimizable so doctor can focus on video |

---

## 10. Doctor Analytics Dashboard

### What It Does
Provides doctors with a comprehensive data analytics view of their practice — consultation volumes, patient demographics, disease distribution, prescription trends, peak hours, patient retention, and AI triage insights — visualized with interactive Recharts graphs.

### How It Does It
`AnalyticsService.getDoctorAnalytics()` fires 10 parallel `Promise.all()` queries to `AnalyticsRepository`, which uses Drizzle ORM to aggregate Neon PostgreSQL data: consultation counts (total/completed/cancelled), day-by-day trend timeline, consultation modality (video vs in-clinic), hour-of-day distribution, patient gender/age demographics, follow-up rates, AI triage disease patterns, prescription drug frequency, and summary KPI cards.

| Point | Detail |
|---|---|
| **Input** | Doctor's JWT (identity), time range filter (7 days / 30 days) |
| **Output** | 10 analytics modules: KPI summary cards, consultation trend chart, modality breakdown, peak hours heatmap, age/gender demographics, follow-up rate, AI triage disease chart, disease analytics, prescription analytics, retention (new vs returning patients) |
| **AI Used** | AI triage data from `aiTriageChats` table aggregated to show most-predicted diseases, urgency distribution, and specialist routing patterns for the doctor's patient panel |
| **Consultation Trend** | Day-by-day timeline (7 or 30 days) with total/completed/cancelled lines — gap-filled for days with zero consultations so chart is continuous |
| **Modality Breakdown** | Pie chart of video vs in-clinic consultations; helps doctors understand practice channel mix |
| **Peak Hours** | Bar chart showing consultation count by hour of day — reveals busiest appointment slots |
| **Demographics** | Age groups (Under 18 / 18–35 / 36–50 / 51+) and gender (male/female/other) distribution of doctor's patient base |
| **Patient Retention** | New vs returning patient counts; first-time patient share — key for practice growth tracking |
| **Triage Insights** | Most frequent AI-predicted diseases from triage sessions for this doctor's patients; urgency level breakdown (critical/moderate/low) |
| **Prescription Analytics** | Top prescribed medications by frequency; helps doctors track their own prescribing patterns |
| **UI Library** | Recharts: `LineChart`, `BarChart`, `PieChart`, `AreaChart` — all responsive with custom tooltips and color themes |

---

## 11. Doctor Discovery & Smart Matching

### What It Does
Allows patients to search and browse verified doctors filtered by specialization, location, availability, consultation fee, and experience, with AI-assisted urgency-based auto-matching for critical cases.

### How It Does It
`AvailableDoctors.jsx` fetches the full doctor listing from `GET /api/doctors` with query parameters for specialty and city. Each doctor card shows their profile photo, qualification, hospital, experience, fee, and a real-time availability indicator. For high-urgency triage cases (urgency score > 8/10), `matchDoctorBySpecialty()` runs server-side: queries doctors by `recommendedSpecialties[]` priority list, scores availability, and calls `createAutoMatchedConsultation()` to book instantly without patient input.

| Point | Detail |
|---|---|
| **Input** | Search filters: specialization, city, consultation type, date; or urgency score + specialty list (for auto-match) |
| **Output** | Paginated doctor cards with profile data; for auto-match: a pre-booked consultation record with doctor details |
| **AI Used** | Triage urgency scoring (`calculateUrgencyScore()`) determines if auto-match is triggered; `getRecommendedSpecialties()` ranks specialists by symptom pattern |
| **Urgency Score** | Composite score (0–10) from symptom severity weights, age-risk factors, medical history flags; score > 8 triggers auto-match |
| **Specialty Matching** | `matchDoctorBySpecialty()` tries recommended specialties in priority order; returns first available doctor with open slots |
| **Auto-Match Flow** | Triage → urgency > 8 → find specialist → create consultation → return consultation ID with doctor profile to patient |
| **Location Matching** | `findBestDoctorForPatient()` uses GPS coordinates or city name to rank geographically nearest doctors; proximity is a tiebreaker when multiple specialists are available |
| **Doctor Profiles** | Full profile: photo, name, qualification, specialization, MCI registration, hospital name, experience years, consultation fee, working days/hours, available languages |
| **Verified Doctors** | Only doctors with `isVerified: true` and completed profile setup are surfaced in discovery; prevents unvetted accounts appearing |
| **ConsultedDoctors** | `ConsultedDoctors.jsx` shows the patient's history of previously seen doctors — enables quick re-booking with familiar physicians |
| **Filter UX** | Multi-select specialty chips, city text search, available-today toggle — all client-side filtered from pre-loaded doctor list |
| **Seed Data** | 50 Mumbai-area doctor profiles seeded via `seedFiftyMumbaiDoctors.js` for realistic dev/demo environments |

---

## 12. Automated Consultation Reminder System

### What It Does
Automatically sends email reminders to both the patient and doctor 5–10 minutes before an upcoming scheduled consultation, using a background cron job that runs every minute.

### How It Does It
`initializeConsultationReminders()` registers a `node-cron` job (`* * * * *` — every minute). On each tick, it queries the `consultations` table for `scheduled` consultations where `startTime` falls within a 6-minute sliding window (1 minute in the past to 5 minutes ahead, to absorb event-loop latency). For each due consultation, it calls `sendConsultationReminderEmail()` which dispatches emails to both parties via Nodemailer. `reminderSent` is only flagged `true` for real email sends — simulated/mock sends are logged but do not mark the flag, so a real send can still occur later.

| Point | Detail |
|---|---|
| **Input** | Scheduled consultation records with `startTime`, patient email, doctor email, consultation type, date — no manual trigger needed |
| **Output** | Email reminders to patient and doctor with consultation details; `reminderSent = true` + `reminderSentAt` timestamp written to DB on success |
| **AI Used** | None |
| **Cron Schedule** | `* * * * *` — fires every 60 seconds; initialized at server startup via `initializeConsultationReminders()` |
| **Sliding Window Query** | `startTime >= (now - 1 min)` AND `startTime <= (now + 5 min)` using Drizzle `gte()`/`lte()` operators — prevents missed reminders from exact-second timing mismatches |
| **Guard Conditions** | Only queries consultations with `status = "scheduled"`, `reminderSent = false`, `patientJoined = false`, `doctorJoined = false` — avoids duplicate sends and skips already-ongoing calls |
| **Email Transport** | Nodemailer with Zoho/SMTP credentials from environment; gracefully handles missing credentials in dev mode |
| **Mock Detection** | Checks if returned message ID looks like a mock/simulated ID; if so, logs "simulated" and does NOT set `reminderSent = true` |
| **Error Isolation** | Per-consultation try/catch — one failed email does not abort the entire cron batch; all errors logged with consultation ID |
| **Idempotency** | `reminderSent = true` acts as a one-time flag; re-querying the same consultation on the next tick finds it excluded by the `reminderSent = false` filter |
| **Logging** | Console output per tick: consultation count in window, success (✅), simulated (ℹ️), or failure (❌) per consultation |
| **Startup** | Called in `server.js` after DB connection is verified; logs "✅ Consultation Reminder Cron Job Initialized" on ready |

---

## Appendix: AI Models & Services Summary

| Feature | AI Engine | Model / Library | Fallback |
|---|---|---|---|
| AI Triage Chatbot (structured) | Python Flask :8000 | 5 Scikit-learn classifiers (Gradient Boosting / Random Forest) | Rule-based clinical differential engine |
| AI Triage Chatbot (freetext) | Hugging Face Router | `meta-llama/Llama-3.1-8B-Instruct` | Static clinical guidance text |
| AI Triage Widget | Python Flask :8000 | Same 5 classifiers + SHAP feature importance | `evaluateClinicalFallback()` rule engine |
| In-Call Doctor Assistant | Hugging Face Router | `meta-llama/Llama-3.1-8B-Instruct` | History data shown without AI chat |
| Longitudinal Health Intelligence | Python Flask :8000 | Time-series regression + MEWS scoring | Full JavaScript fallback engine |
| Doctor Auto-Matching | Rule Engine | Urgency score calculation | Manual doctor search |

## Appendix: Disease Coverage by Category

| Category | Diseases |
|---|---|
| **A — Fever / Infectious** | Dengue, Malaria, Typhoid, Chikungunya, Viral Fever |
| **B — Respiratory** | Common Cold, Asthma, Pneumonia, Bronchitis, Influenza |
| **C — Digestive** | GERD (Acid Reflux), Gastritis, Gastroenteritis, Peptic Ulcer Disease, Irritable Bowel Syndrome (IBS) |
| **D — Skin** | Acne, Eczema, Psoriasis, Fungal Skin Infection, Urticaria (Hives) |
| **E — Urinary Tract** | UTI, Kidney Stones, Pyelonephritis, Overactive Bladder, Benign Prostatic Hyperplasia (BPH) |

