import { ConsultationService } from "../services/consultation.service.js";

const handleControllerError = (res, error, defaultMessage) => {
  console.error(defaultMessage, error);
  if (error.statusCode) {
    return res.status(error.statusCode).json({
      success: false,
      message: error.message,
    });
  }
  if (error.code === "22P02") {
    return res.status(400).json({
      success: false,
      message: "Invalid consultation data or status format",
    });
  }
  return res.status(error.status || 500).json({
    success: false,
    message: error.message || defaultMessage,
    error: error.error || error.message,
  });
};

export const getAvailableDoctors = async (req, res) => {
  try {
    const result = await ConsultationService.getAvailableDoctors(req.query);
    return res.status(200).json({
      success: true,
      ...result,
    });
  } catch (error) {
    return handleControllerError(res, error, "Failed to fetch doctors");
  }
};

export const getDoctorSpecialties = async (req, res) => {
  try {
    const specialties = await ConsultationService.getDoctorSpecialties();
    return res.status(200).json({
      success: true,
      specialties,
    });
  } catch (error) {
    return handleControllerError(res, error, "Failed to fetch doctor specialties");
  }
};

export const getDoctorAvailableSlots = async (req, res) => {
  try {
    const slots = await ConsultationService.getDoctorAvailableSlots(req.query);
    return res.status(200).json({
      success: true,
      slots,
    });
  } catch (error) {
    return handleControllerError(res, error, "Failed to fetch doctor slots");
  }
};

export const createConsultation = async (req, res) => {
  try {
    const result = await ConsultationService.createConsultation(
      req.user.id,
      req.user.role,
      req.body,
    );
    return res.status(201).json({
      success: true,
      message: "Consultation booked successfully",
      consultation: result,
    });
  } catch (error) {
    return handleControllerError(res, error, "Failed to create consultation");
  }
};

export const getDoctorConsultations = async (req, res) => {
  try {
    const consultationsList = await ConsultationService.getDoctorConsultations(
      req.user.id,
      req.user.role,
    );
    return res.status(200).json({
      success: true,
      consultations: consultationsList,
    });
  } catch (error) {
    return handleControllerError(res, error, "Failed to fetch doctor consultations");
  }
};

export const getPatientConsultations = async (req, res) => {
  try {
    const consultationsList = await ConsultationService.getPatientConsultations(
      req.user.id,
      req.user.role,
    );
    return res.status(200).json({
      success: true,
      consultations: consultationsList,
    });
  } catch (error) {
    return handleControllerError(res, error, "Failed to fetch patient consultations");
  }
};

export const getDoctorsNearMe = async (req, res) => {
  try {
    const doctors = await ConsultationService.getDoctorsNearMe(req.query);
    return res.status(200).json({
      success: true,
      doctors,
    });
  } catch (error) {
    return handleControllerError(res, error, "Failed to fetch nearby doctors");
  }
};

export const updateConsultationStatus = async (req, res) => {
  try {
    const { consultationId } = req.params;
    const { status } = req.body;
    const result = await ConsultationService.updateConsultationStatus(
      req.user.id,
      req.user.role,
      consultationId,
      status,
    );
    return res.status(200).json({
      success: true,
      message: "Consultation status updated successfully",
      consultation: result,
    });
  } catch (error) {
    return handleControllerError(res, error, "Failed to update consultation status");
  }
};

export const addDoctorNotes = async (req, res) => {
  try {
    const { consultationId } = req.params;
    const result = await ConsultationService.addDoctorNotes(
      req.user.id,
      req.user.role,
      consultationId,
      req.body,
    );
    return res.status(200).json({
      success: true,
      message: "Doctor notes updated successfully",
      consultation: result,
    });
  } catch (error) {
    return handleControllerError(res, error, "Failed to update doctor notes");
  }
};

export const markUserJoined = async (req, res) => {
  try {
    const { consultationId } = req.params;
    const result = await ConsultationService.markUserJoined(
      req.user.id,
      req.user.role,
      consultationId,
    );
    return res.status(200).json({
      success: true,
      message: `${req.user.role} marked as joined`,
      consultation: result,
    });
  } catch (error) {
    return handleControllerError(res, error, "Failed to update meeting join status");
  }
};

export const getConsultationById = async (req, res) => {
  try {
    const { consultationId } = req.params;
    const result = await ConsultationService.getConsultationById(
      req.user.id,
      req.user.role,
      consultationId,
    );
    return res.status(200).json({
      success: true,
      consultation: result,
    });
  } catch (error) {
    return handleControllerError(res, error, "Failed to fetch consultation details");
  }
};

const DEFAULT_ICE_SERVERS = [
  { urls: "stun:stun.l.google.com:19302" },
  { urls: "stun:stun1.l.google.com:19302" },
  { urls: "stun:stun2.l.google.com:19302" },
  { urls: "stun:global.stun.twilio.com:3478" },
  {
    urls: [
      "turn:openrelay.metered.ca:80",
      "turn:openrelay.metered.ca:443",
      "turn:openrelay.metered.ca:443?transport=tcp",
      "turns:openrelay.metered.ca:443?transport=tcp",
    ],
    username: "openrelayproject",
    credential: "openrelayproject",
  },
];

let cachedMeteredIce = null;
let cachedMeteredExpiry = 0;

export const getIceServers = async (req, res) => {
  try {
    // 1. Custom TURN via env vars (e.g. Coturn / Twilio / Metered static)
    if (process.env.TURN_URLS) {
      const urls = process.env.TURN_URLS.split(",").map((u) => u.trim()).filter(Boolean);
      return res.status(200).json({
        success: true,
        iceServers: [
          { urls: "stun:stun.l.google.com:19302" },
          { urls: "stun:global.stun.twilio.com:3478" },
          {
            urls,
            username: process.env.TURN_USERNAME || "",
            credential: process.env.TURN_CREDENTIAL || "",
          },
        ],
      });
    }

    // 2. Dynamic Metered.ca TURN API if configured
    if (process.env.METERED_DOMAIN && process.env.METERED_API_KEY) {
      if (cachedMeteredIce && Date.now() < cachedMeteredExpiry) {
        return res.status(200).json({ success: true, iceServers: cachedMeteredIce });
      }
      const resp = await fetch(
        `https://${process.env.METERED_DOMAIN}/api/v1/turn/credentials?apiKey=${process.env.METERED_API_KEY}`
      );
      if (resp.ok) {
        const iceServers = await resp.json();
        if (Array.isArray(iceServers) && iceServers.length > 0) {
          cachedMeteredIce = iceServers;
          cachedMeteredExpiry = Date.now() + 60 * 60 * 1000;
          return res.status(200).json({ success: true, iceServers });
        }
      }
    }

    // 3. Default STUN + OpenRelay TURN fallback
    return res.status(200).json({
      success: true,
      iceServers: DEFAULT_ICE_SERVERS,
    });
  } catch (error) {
    console.warn("getIceServers fallback:", error.message);
    return res.status(200).json({
      success: true,
      iceServers: DEFAULT_ICE_SERVERS,
    });
  }
};
