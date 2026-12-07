# eSanjeevani 2.0

eSanjeevani 2.0 is a full-stack teleconsultation and clinical decision-support platform connecting patients and doctors through WebRTC video consultations, structured clinical records, and longitudinal health analytics. The repository comprises a React + Vite web client, an Express + Socket.IO API server backed by PostgreSQL (NeonDB via Drizzle ORM), and a Python/Flask machine learning microservice for multi-category symptom triage and patient trajectory analysis.

At runtime, REST API calls and real-time signaling run over Express 5 and Socket.IO 4, peer audio/video and encrypted in-call chat flow over WebRTC (`RTCPeerConnection` + `RTCDataChannel`), and clinical decision support integrates scikit-learn/SHAP category models with Hugging Face OpenAI-compatible inference (`meta-llama/Llama-3.1-8B-Instruct`).

---

## System Architecture

```mermaid
flowchart LR
    Client["React 19 + Vite Client\n(WebRTC Media, DataChannel Chat, Clinical UI)"]

    subgraph NodeBackend["Node.js Backend (Express 5 + Socket.IO 4)"]
        API["Express REST API\n(Auth, Consultations, Prescriptions, Records)"]
        Socket["Socket.IO Signaling Server\n(JWT Handshake, Room State, WebRTC SDP/ICE, Live Rx)"]
        PDF["PDFKit & Multer\n(Rx PDF Generation & Auth Streaming)"]
    end

    subgraph DataLayer["PostgreSQL / NeonDB"]
        DB["Drizzle ORM Schema\n(Users, Profiles, Consultations, Prescriptions,\nMedical Records, Triage, Vitals)"]
    end

    subgraph AIServices["AI & ML Services"]
        Flask["Python Flask ML Service (ai-model)\n(5 Triage Models, SHAP, Longitudinal Pipeline)"]
        HF["Hugging Face Router API\n(meta-llama/Llama-3.1-8B-Instruct)"]
    end

    Peer["Remote Peer Browser\n(WebRTC Video/Audio & DataChannel)"]

    Client -- "HTTPS + Cookies / Bearer JWT" --> API
    Client -- "WebSocket + JWT Handshake" --> Socket
    Client <-- "Peer-to-Peer SRTP Media + DataChannel\n(Google/Twilio STUN)" --> Peer

    API --> PDF
    API --> DB
    Socket --> DB
    API -- "HTTP (PYTHON_AI_URL)" --> Flask
    API -- "HTTPS (HF_TOKEN)" --> HF
```

---

## Key Capabilities

### Patient Portal
- **Guided Discovery & Booking:** Browse verified doctors, inspect availability slots, and book teleconsultations (`AvailableDoctors`, `ConsultationBookingForm`).
- **Triage & Symptom Intake:** Run structured 5-category clinical triage assessments (Fever, Respiratory, Digestive, Skin, Urinary Tract) or converse with the AI triage assistant (`AiTriage`, `TriageHistory`, `TriageDetailView`).
- **Clinical Records & Prescriptions:** Upload lab reports and medical documents (PDF/JPG/PNG), view consultation history (`PatientHistory`, `ClinicalRecords`), and download authenticated prescription PDFs (`prescriptionApi.downloadPrescriptionPdf`).
- **Post-Call Feedback:** Submit consultation ratings and feedback that feed doctor rating metrics.

### Doctor Workspace
- **Operational Dashboard & Schedule:** View daily queue status, consultation metrics, and manage recurring availability windows (`DoctorDashboard`, `DoctorSchedule`).
- **Patient Directory & History:** Inspect linked patients, longitudinal visit timelines, uploaded clinical attachments, and historical prescriptions (`MyPatients`, `DoctorPatientHistory`).
- **Practice Analytics & Profile Management:** Track consultation trends via Recharts visualizations (`DoctorAnalytics`) and configure specialization, credentials, and consultation metadata (`DoctorProfileSetup`, `DoctorProfileEdit`).

### Real-Time Teleconsultation & Clinical Sidebar
- **Pre-Join Check-In & Scheduling Guard:** Audio-only or HD video join options, microphone pre-mute toggle, and a 10-minute pre-scheduled join window guard (`VideoCall`).
- **WebRTC Media & Encrypted Chat:** Peer-to-peer audio/video streaming with automatic audio-only fallback on camera unavailability, ICE candidate buffering, remote video status sync, and end-to-end encrypted `RTCDataChannel` messaging persisted to PostgreSQL.
- **Live Doctor Clinical Workspace (`.clinicalPanel`):** Four integrated in-call tabs—**Intelligence**, **Patient info**, **Prescription**, and **AI assistant**—with real-time Socket.IO prescription delivery (`prescription-issued` / `prescription-ready`) to the patient's in-call drawer.

### AI & Longitudinal Health Intelligence
- **Multi-Category ML Triage (`ai-model`):** Serves trained category-specific scikit-learn models with red-flag rule screening and SHAP explainability across Fever, Respiratory, Digestive, Skin, and Urinary Tract conditions.
- **Longitudinal Trajectory Engine (`LongitudinalHealthIntelligence`):** Computes Modified Early Warning Score (MEWS) metrics, comparative delta matrices (current vs. previous visit vs. baseline), recurring symptom escalation pathways, and Recharts vital trends (temperature/pulse, blood pressure, SpO2/glucose, platelets).
- **Doctor AI Clinical Assistant:** Synthesizes patient demographics, allergies, chronic conditions, prior prescriptions, and longitudinal vitals into structured clinical guidance with automatic deterministic fallback when `HF_TOKEN` is absent or unavailable.

---

## Tech Stack

| Layer | Technologies | Source Reference |
| --- | --- | --- |
| **Frontend** | React 19, Vite 8, React Router DOM 7, Axios, Recharts 3, Lucide React, React Hot Toast, React Markdown, CSS Modules | [client/package.json](client/package.json) |
| **Backend API** | Node.js (ESM), Express 5, Zod, Multer 2, Nodemailer 9, Node Cron, bcryptjs, jsonwebtoken, cookie-parser, CORS | [server/package.json](server/package.json) |
| **Real-Time** | Socket.IO 4.8 (client & server), WebRTC (`RTCPeerConnection`, `RTCDataChannel`, STUN) | [server/src/socket/socketServer.js](server/src/socket/socketServer.js) |
| **Database / ORM** | PostgreSQL (NeonDB via `@neondatabase/serverless`), Drizzle ORM, Drizzle Kit | [server/drizzle.config.js](server/drizzle.config.js) |
| **AI / ML** | Python 3.12, Flask 3.0, Flask-CORS, Gunicorn, scikit-learn 1.6, pandas, NumPy, joblib, SHAP, OpenAI SDK (Hugging Face Router) | [ai-model/requirements.txt](ai-model/requirements.txt) |
| **Document / PDF** | PDFKit (`prescriptionPdfService`) | [server/package.json](server/package.json) |

---

## Project Structure

```text
E-sanjeevani-2.0/
├── ai-model/                         # Python 3.12 Flask ML & longitudinal analytics service
│   ├── data/                         # Training datasets & symptom metadata
│   ├── evaluation_results/           # Model evaluation outputs
│   ├── fever_model/                  # Legacy / fever model artifacts
│   ├── models/                       # Serialized triage models (5 clinical categories)
│   ├── scripts/                      # Training & verification scripts
│   ├── tests/                        # Model test suite
│   ├── app.py                        # Flask server entry point (default port 8000)
│   ├── longitudinal_intelligence.py  # Vital slope, MEWS & trajectory analysis pipeline
│   └── requirements.txt              # Python dependencies
├── client/                           # React 19 + Vite frontend application
│   ├── public/                       # Static assets (/logo-svg.svg, icons)
│   ├── src/
│   │   ├── components/               # Reusable UI (Sidebars, Navbar, AiTriage, LongitudinalHealthIntelligence, Skeletons)
│   │   ├── hooks/                    # Custom React hooks
│   │   ├── pages/                    # Route views (Home, Auth, Dashboards, Consultations, VideoCall, ClinicalRecords, Profile)
│   │   ├── styles/                   # Shared design tokens / base styles
│   │   ├── utils/                    # Axios client, auth token helpers, blob download, notifications
│   │   ├── App.jsx                   # Router & global Toaster configuration
│   │   └── main.jsx                  # React entry point
│   ├── package.json
│   └── vite.config.js
├── server/                           # Express 5 + Socket.IO backend API
│   ├── drizzle/                      # Generated Drizzle SQL migrations
│   ├── src/
│   │   ├── ai/                       # Python ML HTTP client (triageClient.js)
│   │   ├── config/                   # Neon/PostgreSQL connection setup (neonDb.js)
│   │   ├── constants/                # Domain constants
│   │   ├── controllers/              # Route controllers
│   │   ├── cron/                     # Scheduled consultation reminder job
│   │   ├── database/schema/          # Drizzle ORM PostgreSQL table definitions & enums
│   │   ├── emails/                   # OAuth2 Nodemailer transporter & email templates
│   │   ├── helpers/                  # Cookie configuration & doctor recommendation helpers
│   │   ├── middlewares/              # JWT/cookie auth middleware (authMiddleware.js)
│   │   ├── repositories/             # Drizzle database query repositories
│   │   ├── routes/                   # Express route modules mounted under /api/*
│   │   ├── scripts/                  # Operational maintenance scripts
│   │   ├── seeds/                    # Database seed & backfill scripts
│   │   ├── services/                 # Business logic (auth, consultations, PDF lifecycle, AI assistant, longitudinal service)
│   │   ├── socket/                   # Socket.IO server & WebRTC room signaling
│   │   ├── validators/               # Request validation schemas
│   │   ├── app.js                    # Express app configuration & route mounting
│   │   └── server.js                 # HTTP server, Socket.IO & cron initialization
│   ├── drizzle.config.js
│   └── package.json
└── vercel.json                       # Deployment rewrite/build configuration
```

---

## Getting Started (Local Development)

### Prerequisites
- **Node.js** `>= 20` and **npm** (lockfiles use `package-lock.json`)
- **Python** `3.12` (see [ai-model/.python-version](ai-model/.python-version))
- **PostgreSQL** database URL (NeonDB serverless or standard PostgreSQL)
- Optional: **Hugging Face API token** (`HF_TOKEN`) for LLM triage chat & doctor assistant responses; **Gmail OAuth2 credentials** if enabling appointment emails

### 1. Clone and Install Dependencies

```bash
git clone <repository-url>
cd E-sanjeevani-2.0
```

Install dependencies for each service:

```bash
# Backend API
cd server
npm install

# Frontend Client
cd ../client
npm install

# Python ML Microservice
cd ../ai-model
python -m venv .venv
# Windows PowerShell: .venv\Scripts\Activate.ps1
# macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
```

### 2. Environment Configuration

Create `.env` files inside `client/`, `server/`, and optionally `ai-model/` using the variables referenced in source code below.

#### `client/.env`

| Variable | Required | Default | Description |
| --- | --- | --- | --- |
| `VITE_API_URL` | No | `https://e-sanjeevani-2-0.onrender.com/api` | Express API base URL (also used without `/api` for Socket.IO connections), e.g. `http://localhost:5000/api` |
| `VITE_API_BASE_URL` | No | Fallback to `VITE_API_URL` | Alternate API base URL fallback if `VITE_API_URL` is unset |

#### `server/.env`

| Variable | Required | Default | Description |
| --- | --- | --- | --- |
| `DATABASE_URL` | Yes | — | PostgreSQL / NeonDB connection string used by Drizzle ORM & Drizzle Kit |
| `JWT_SECRET` | Yes | — | Secret key for signing and verifying JWT access tokens |
| `PORT` | No | `5000` | HTTP and Socket.IO server port |
| `NODE_ENV` | No | `development` | Set to `production` to enable secure cookie attributes |
| `CLIENT_URL` | No | `http://localhost:5173` | Additional allowed origin appended to Express and Socket.IO CORS allowlists |
| `FRONTEND_URL` | No | `http://localhost:5173` | Base frontend URL used in email notification links |
| `PYTHON_AI_URL` | No | `http://127.0.0.1:8000` | Base URL of the Python ML microservice (`ai-model`) |
| `HF_TOKEN` | No | — | Hugging Face API token used by `https://router.huggingface.co/v1/chat/completions` |
| `HF_MEDICAL_MODEL` | No | `meta-llama/Llama-3.1-8B-Instruct` | Hugging Face Router chat completion model override |
| `ACCESS_TOKEN_TTL` | No | `15m` | Access JWT expiration duration |
| `REFRESH_TOKEN_TTL_DAYS` | No | `30` | Database refresh token lifetime in days |
| `ACCESS_COOKIE_NAME` | No | `access_token` | Cookie name storing the access JWT |
| `REFRESH_COOKIE_NAME` | No | `refresh_token` | Cookie name storing the refresh token |
| `ACCESS_COOKIE_TTL_MS` | No | `900000` | Access cookie `maxAge` in milliseconds (15 minutes) |
| `REFRESH_COOKIE_TTL_MS` | No | `2592000000` | Refresh cookie `maxAge` in milliseconds (30 days) |
| `COOKIE_SAMESITE` | No | `lax` | Cookie `SameSite` policy (`lax`, `strict`, or `none`) |
| `ENABLE_EMAIL` | No | `false` | Set to `true` to activate Nodemailer Gmail OAuth2 email sending |
| `EMAIL_USER` | Conditional | — | Sender email address when `ENABLE_EMAIL=true` |
| `CLIENT_ID` | Conditional | — | Google OAuth2 client ID for Nodemailer |
| `CLIENT_SECRET` | Conditional | — | Google OAuth2 client secret for Nodemailer |
| `REFRESH_TOKEN` | Conditional | — | Google OAuth2 refresh token for Nodemailer |

#### `ai-model/.env` (Optional)

| Variable | Required | Default | Description |
| --- | --- | --- | --- |
| `PORT` | No | `8000` | Port for the Flask ML server |

### 3. Database Setup & Migrations

From `server/`:

```bash
# Push Drizzle schema directly to PostgreSQL / NeonDB
npm run db:push

# Or generate & run SQL migrations
npm run db:generate
npm run db:migrate

# Optional: inspect database schema & rows via Drizzle Studio
npm run db:studio
```

Optional seed scripts are available in `server/src/seeds/` (e.g., `node src/seeds/seedDoctors.js`).

### 4. Start Services in Development

Run each service in a separate terminal:

```bash
# Terminal 1 — Python ML Microservice (http://localhost:8000)
cd ai-model
python app.py

# Terminal 2 — Express + Socket.IO Backend (http://localhost:5000)
cd server
npm run dev

# Terminal 3 — React + Vite Client (http://localhost:5173)
cd client
npm run dev
```

For production builds of the client:

```bash
cd client
npm run build
```

---

## API Overview

### Node.js Express Endpoints (`server/src/app.js`)

| Route Group | Responsibility |
| --- | --- |
| `/api/auth` | Registration, login, token refresh, logout, and authenticated session identity |
| `/api/consultations` | Consultation booking, status transitions, room join tracking, and consultation details |
| `/api/patient/profile` | Patient demographics, vitals, allergies, chronic conditions, and address data |
| `/api/doctor-availability` | Doctor weekly schedules and bookable time slots |
| `/api/doctor-profile` | Doctor directory search, specialty filtering, and profile setup/editing |
| `/api/triage` | Authenticated AI triage chat sessions, history, and doctor recommendations |
| `/api/triage-assessment`, `/api/fever` | Unified 5-category ML triage prediction proxied to the Python Flask microservice |
| `/api/doctor-assistant` | In-call clinical dossier aggregation and doctor-to-AI clinical chat |
| `/api/analytics` | Doctor consultation and clinical practice analytics |
| `/api/medical-records` | Consultation record retrieval and legacy medical record/prescription operations |
| `/api/prescriptions` | Prescription creation, finalization, amendment, discontinuation, and authenticated PDF streaming (`/api/prescriptions/:id/pdf`) |
| `/api/patient-history` | Patient longitudinal history, health metrics logging, AI health summary regeneration, clinical record uploads, and authenticated attachment streaming |
| `/api/chat` | Triage chat fallback (`ChatService`) and persistent consultation chat message history |
| `/api/feedback` | Post-call consultation star ratings and comments |

### Python ML Microservice Endpoints (`ai-model/app.py`)

| Endpoint | Method | Responsibility |
| --- | --- | --- |
| `/triage-health` | `GET` | Health status of all 5 category ML models |
| `/categories` | `GET` | Category metadata, symptom schemas, and red-flag definitions |
| `/predict-triage` | `POST` | Multi-category symptom prediction, red-flag check, and SHAP feature explanations |
| `/predict-category` | `POST` | Category-targeted clinical risk assessment |
| `/analyze-longitudinal-intelligence` | `POST` | Vital trajectory trends, MEWS scoring, comparative deltas, and symptom progression alerts |

---

## Security & Design Notes

- **Dual-Mode Token & Cookie Authentication:** Sessions issue `httpOnly` `access_token` and `refresh_token` cookies (`cookieSettings.helper.js`) alongside in-memory access tokens on the client (`api.js`), prioritizing `Authorization: Bearer` headers in `authMiddleware` and Socket.IO handshakes for localhost port isolation while validating user existence and active status directly against PostgreSQL.
- **Role-Based Access Control & Relationship Guards:** Protected endpoints enforce `patient` vs. `doctor` ownership checks, including `PatientHistoryService.verifyDoctorPatientRelationship` guards on patient histories, longitudinal vitals, health summaries, and clinical attachments.
- **Protected Medical Document & PDF Streaming:** Public static serving of `/uploads` is explicitly disabled in `server/src/app.js`; prescription PDFs and uploaded lab attachments are served strictly through authenticated streaming routes (`/api/prescriptions/:id/pdf` and `/api/patient-history/attachments/:attachmentId`) via blob downloads (`triggerBlobDownload`).
- **Clinical Slate-and-Teal Design System:** Frontend views share CSS Module tokens anchored on a `#f8fafc` slate canvas, `#ffffff` 12px cards with `rgba(15, 23, 42, 0.08)` hairline borders, `#0d7473` clinical teal as the single primary accent with 2px left-rail active indicators, `tabular-nums` alignment for timestamps/vitals/counts, and uniform 1.5-stroke `lucide-react` iconography.
