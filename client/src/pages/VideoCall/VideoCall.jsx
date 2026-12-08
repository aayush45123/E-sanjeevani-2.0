import React, { useEffect, useRef, useState, useCallback } from "react";
import { useParams, useNavigate } from "react-router-dom";
import io from "socket.io-client";
import {
  consultationApi,
  medicalRecordApi,
  apiClient,
  feedbackApi,
  doctorAssistantApi,
  prescriptionApi,
  patientHistoryApi,
  triggerBlobDownload,
  getAccessToken,
} from "../../utils/api";
import { formatDoctorName } from "../../utils/doctorUtils";
import NotificationService from "../../utils/notificationService";
import Sidebar from "../../components/Sidebar/Sidebar";
import DoctorSidebar from "../../components/DoctorSidebar/DoctorSidebar";
import { VideoCallSkeleton } from "../../components/Skeletons";
import {
  CheckCircle,
  FileText,
  X,
  Mic,
  MicOff,
  Video,
  VideoOff,
  Volume2,
  ShieldCheck,
  PhoneCall,
  PhoneOff,
  ArrowLeft,
  Star,
  Clock,
  Sparkles,
  Send,
  Pill,
  User,
  Activity,
  MessageSquare,
  ChevronLeft,
  Maximize2,
  Minus,
  AlertTriangle,
  Plus,
  Download,
  RefreshCw,
} from "lucide-react";
import LongitudinalHealthIntelligence from "../../components/LongitudinalHealthIntelligence/LongitudinalHealthIntelligence";
import styles from "./VideoCall.module.css";

function formatClinicalDate(value) {
  if (!value) return "—";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return String(value);
  return d.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function renderInlineBold(text, keyPrefix) {
  const parts = String(text).split(/(\*\*.*?\*\*)/g);
  return parts.map((part, idx) =>
    part.startsWith("**") && part.endsWith("**") && part.length > 4 ? (
      <strong key={`${keyPrefix}-${idx}`}>{part.slice(2, -2)}</strong>
    ) : (
      <React.Fragment key={`${keyPrefix}-${idx}`}>{part}</React.Fragment>
    )
  );
}

function renderFormattedClinicalText(text) {
  if (!text) return null;
  const lines = String(text).split(/\r?\n/);
  const blocks = [];
  let listItems = [];

  const flushList = (keySeed) => {
    if (listItems.length > 0) {
      blocks.push(
        <ul key={`ul-${keySeed}`} className={styles.aiMdList}>
          {listItems.map((item, idx) => (
            <li key={idx}>{renderInlineBold(item, `li-${keySeed}-${idx}`)}</li>
          ))}
        </ul>
      );
      listItems = [];
    }
  };

  lines.forEach((rawLine, idx) => {
    const line = rawLine.trim();
    if (!line) {
      flushList(idx);
      return;
    }

    const headingMatch = line.match(/^#{1,4}\s+(.+)$/);
    if (headingMatch) {
      flushList(idx);
      blocks.push(
        <h5 key={`h-${idx}`} className={styles.aiMdHeading}>
          {renderInlineBold(headingMatch[1], `h-${idx}`)}
        </h5>
      );
      return;
    }

    const bulletMatch = line.match(/^(?:[-*]|\d+\.)\s+(.+)$/);
    if (bulletMatch) {
      listItems.push(bulletMatch[1]);
      return;
    }

    flushList(idx);
    blocks.push(
      <p key={`p-${idx}`} className={styles.aiMdParagraph}>
        {renderInlineBold(line, `p-${idx}`)}
      </p>
    );
  });

  flushList("end");
  return blocks;
}

const SOCKET_URL =
  import.meta.env.VITE_API_URL?.replace(/\/api\/?$/, "") ||
  import.meta.env.VITE_API_BASE_URL?.replace(/\/api\/?$/, "") ||
  "https://e-sanjeevani-2-0.onrender.com";

const getInitials = (name) => {
  if (!name) return "U";
  const cleaned = name.replace(/^(Dr\.|Mr\.|Mrs\.|Ms\.)\s+/i, "").trim();
  const parts = cleaned.split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "U";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
};

export default function VideoCall() {
  const { consultationId } = useParams();
  const navigate = useNavigate();

  const userRole = localStorage.getItem("userRole");
  const userName =
    localStorage.getItem("userName") ||
    (userRole === "doctor" ? "Doctor" : "Patient");

  const [connectionError, setConnectionError] = useState("");
  const [usersInRoom, setUsersInRoom] = useState(1);
  const [callStatus, setCallStatus] = useState("connecting");
  const [patientJoined, setPatientJoined] = useState(false);
  const [doctorJoined, setDoctorJoined] = useState(false);
  const [remoteStream, setRemoteStream] = useState(null);
  const [localStream, setLocalStream] = useState(null);
  const [remoteVideoEnabled, setRemoteVideoEnabled] = useState(true);

  // Pre-join audio-only state
  const [isPreJoin, setIsPreJoin] = useState(true);
  const [joinWithVideoOff, setJoinWithVideoOff] = useState(false);
  const [joinWithMicMuted, setJoinWithMicMuted] = useState(false);

  // Doctor AI Assistant State
  const [doctorAssistantData, setDoctorAssistantData] = useState(null);
  const [doctorAssistantLoading, setDoctorAssistantLoading] = useState(userRole === "doctor");
  const [doctorAssistantError, setDoctorAssistantError] = useState("");
  const [doctorAiQuery, setDoctorAiQuery] = useState("");
  const [doctorAiLoading, setDoctorAiLoading] = useState(false);
  const [aiChatHistory, setAiChatHistory] = useState([]);
  const [downloadingRxId, setDownloadingRxId] = useState(null);
  const [downloadingAttachmentId, setDownloadingAttachmentId] = useState(null);
  const aiThreadEndRef = useRef(null);

  // Doctor Clinical Workspace State
  const [clinicalTab, setClinicalTab] = useState("info"); // 'info' | 'prescription' | 'ai'
  const [rxDiagnosis, setRxDiagnosis] = useState("");
  const [rxMedicines, setRxMedicines] = useState([
    { medicineName: "", dosage: "", route: "Oral", frequency: "", duration: "", instructions: "" },
  ]);
  const [rxAdvice, setRxAdvice] = useState("");
  const [rxTests, setRxTests] = useState("");
  const [rxReferralInfo, setRxReferralInfo] = useState("");
  const [rxFollowUpRequired, setRxFollowUpRequired] = useState(false);
  const [rxFollowUpDays, setRxFollowUpDays] = useState(7);
  const [rxDoctorNotes, setRxDoctorNotes] = useState("");
  const [rxSubmitting, setRxSubmitting] = useState(false);
  const [rxSuccess, setRxSuccess] = useState(null); // { pdfUrl, message }
  const [rxError, setRxError] = useState("");
  const [pipMinimized, setPipMinimized] = useState(false);

  // Patient: live prescription received during call
  const [livePrescription, setLivePrescription] = useState(null); // set when doctor issues during call
  const [showLiveRx, setShowLiveRx] = useState(false);

  // Feedback modal state
  const [showFeedbackModal, setShowFeedbackModal] = useState(false);
  const [feedbackRating, setFeedbackRating] = useState(0);
  const [feedbackHover, setFeedbackHover] = useState(0);
  const [feedbackComment, setFeedbackComment] = useState("");
  const [feedbackSubmitting, setFeedbackSubmitting] = useState(false);
  const [feedbackError, setFeedbackError] = useState("");
  const [pendingNavigate, setPendingNavigate] = useState(false);

  // Consultation scheduled time and doctor for 10-min restriction and feedback
  const [consultationScheduledTime, setConsultationScheduledTime] = useState(null);
  const [consultationDoctor, setConsultationDoctor] = useState(null);
  const [timeCheckError, setTimeCheckError] = useState("");

  // Chat state
  const [messages, setMessages] = useState([]);
  const [chatInput, setChatInput] = useState("");
  const [isChatOpen, setIsChatOpen] = useState(true);
  const [unreadCount, setUnreadCount] = useState(0);
  const [isTyping, setIsTyping] = useState(false);
  const typingTimeoutRef = useRef(null);
  const chatEndRef = useRef(null);

  // Video refs
  const myVideo = useRef(null);
  const remoteVideo = useRef(null);
  const socketRef = useRef(null);
  const peerRef = useRef(null);
  const localStreamRef = useRef(null);
  const remoteStreamRef = useRef(null);
  const dataChannelRef = useRef(null);
  // Buffer ICE candidates that arrive before setRemoteDescription
  const iceCandidateQueueRef = useRef([]);
  const isInitiatorRef = useRef(false);
  const iceServersRef = useRef([
    { urls: "stun:stun.l.google.com:19302" },
    { urls: "stun:stun1.l.google.com:19302" },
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
  ]);

  // Mic/camera toggles
  const [isMuted, setIsMuted] = useState(false);
  const [isCameraOff, setIsCameraOff] = useState(false);

  // Call timer
  const [callDuration, setCallDuration] = useState(0);
  const timerRef = useRef(null);

  /*
  =============================================
  LOAD CHAT HISTORY
  =============================================
  */
  const loadChatHistory = async () => {
    try {
      const response = await apiClient.get(
        `/chat/consultation/${consultationId}/messages`
      );

      const data = response.data;

      if (data && data.data) {
        const formattedMessages = data.data.map((msg) => ({
          id: msg._id,
          sender:
            msg.senderId === localStorage.getItem("userId") ? "me" : "remote",
          senderName:
            msg.senderName ||
            (msg.senderRole === "doctor" ? "Doctor" : "Patient"),
          text: msg.text,
          timestamp: new Date(msg.createdAt),
        }));
        setMessages(formattedMessages);
      }
    } catch (error) {
      console.error("Error loading chat history:", error);
    }
  };

  /*
  =============================================
  SAVE MESSAGE TO BACKEND
  =============================================
  */
  const saveMessageToBackend = async (text, senderName) => {
    try {
      await apiClient.post(`/chat/consultation/${consultationId}/save`, {
        consultationId,
        text,
        senderName,
      });
    } catch (error) {
      console.error("Error saving message:", error);
    }
  };

  /*
  =============================================
  CREATE PEER CONNECTION WITH DATA CHANNEL
  =============================================
  */
  const createPeerConnection = useCallback(() => {
    console.log("[WebRTC] Creating new RTCPeerConnection");
    const peer = new RTCPeerConnection({
      iceServers: iceServersRef.current,
      iceCandidatePoolSize: 10,
    });

    peer.onicecandidate = (event) => {
      if (event.candidate) {
        console.log(`[ICE] Gathered candidate (${event.candidate.type || "unknown"})`);
        socketRef.current?.emit("ice-candidate", {
          consultationId,
          candidate: event.candidate,
        });
      }
    };

    peer.ontrack = (event) => {
      console.log("[WebRTC] Remote stream track received:", event.track?.kind, event.streams);
      const baseStream = event.streams?.[0] || remoteStreamRef.current || new MediaStream();
      if (event.track && !baseStream.getTracks().some((t) => t.id === event.track.id)) {
        baseStream.addTrack(event.track);
      }

      // Create a new MediaStream reference so React & <video> always re-bind when video track arrives after audio
      const updatedStream = new MediaStream(baseStream.getTracks());
      remoteStreamRef.current = updatedStream;
      setRemoteStream(updatedStream);

      if (event.track?.kind === "video") {
        setRemoteVideoEnabled(event.track.enabled);
        event.track.onended = () => setRemoteVideoEnabled(false);
        event.track.onunmute = () => setRemoteVideoEnabled(true);
      }

      setCallStatus("active");
      startTimer();
    };

    peer.oniceconnectionstatechange = async () => {
      console.log("[WebRTC] ICE connection state:", peer.iceConnectionState);
      if (
        peer.iceConnectionState === "connected" ||
        peer.iceConnectionState === "completed"
      ) {
        setCallStatus("active");
      } else if (peer.iceConnectionState === "failed" && isInitiatorRef.current) {
        try {
          console.log("[WebRTC] ICE failed — attempting ICE restart...");
          const offer = await peer.createOffer({ iceRestart: true });
          await peer.setLocalDescription(offer);
          socketRef.current?.emit("call-user", {
            consultationId,
            signalData: offer,
            from: socketRef.current.id,
          });
        } catch (restartErr) {
          console.warn("[WebRTC] ICE restart failed:", restartErr);
        }
      }
    };

    peer.ondatachannel = (event) => {
      console.log("[DataChannel] Remote data channel received");
      const channel = event.channel;
      setupDataChannel(channel);
      dataChannelRef.current = channel;
    };

    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((track) => {
        try {
          peer.addTrack(track, localStreamRef.current);
          console.log(`➕ [WebRTC] Added local track (${track.kind})`);
        } catch (e) {
          console.warn("Track addition warning:", e);
        }
      });
    } else {
      console.warn("⚠️ [WebRTC] localStreamRef.current is empty when creating peer connection!");
    }

    peerRef.current = peer;
    return peer;
  }, [consultationId, isCameraOff]);

  /*
  =============================================
  SETUP DATA CHANNEL (CHAT)
  =============================================
  */
  const setupDataChannel = (channel) => {
    channel.onopen = () => {
      console.log("[DataChannel] Chat channel open");
      try {
        channel.send(
          JSON.stringify({
            type: "video-status",
            videoEnabled: !isCameraOff,
          })
        );
      } catch (e) {
        console.warn("Initial video-status emit error:", e);
      }
    };

    channel.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);

        if (data.type === "video-status") {
          console.log("[DataChannel] Remote peer video status:", data.videoEnabled);
          setRemoteVideoEnabled(data.videoEnabled);
          return;
        }

        if (data.type === "typing") {
          setIsTyping(true);
          clearTimeout(typingTimeoutRef.current);
          typingTimeoutRef.current = setTimeout(() => setIsTyping(false), 2000);
          return;
        }

        if (data.type === "message") {
          const newMsg = {
            id: Date.now(),
            sender: "remote",
            senderName:
              data.senderName || (userRole === "doctor" ? "Patient" : "Doctor"),
            text: data.text,
            timestamp: new Date(),
          };
          setMessages((prev) => [...prev, newMsg]);
          saveMessageToBackend(data.text, newMsg.senderName);

          if (!isChatOpen) {
            setUnreadCount((c) => c + 1);
          }
        }
      } catch (err) {
        console.error("[DataChannel] Parse error:", err);
      }
    };

    channel.onclose = () => {
      console.log("[DataChannel] Chat channel closed");
    };
  };

  /*
  =============================================
  SEND CHAT MESSAGE
  =============================================
  */
  const sendMessage = () => {
    if (!chatInput.trim()) return;

    const payload = {
      type: "message",
      text: chatInput.trim(),
      senderName: userName,
    };

    const myMsg = {
      id: Date.now(),
      sender: "me",
      senderName: "You",
      text: chatInput.trim(),
      timestamp: new Date(),
    };

    setMessages((prev) => [...prev, myMsg]);
    saveMessageToBackend(chatInput.trim(), userName);

    if (dataChannelRef.current?.readyState === "open") {
      dataChannelRef.current.send(JSON.stringify(payload));
    }

    setChatInput("");
  };

  const sendTypingIndicator = () => {
    if (dataChannelRef.current?.readyState === "open") {
      dataChannelRef.current.send(JSON.stringify({ type: "typing" }));
    }
  };

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  useEffect(() => {
    if (isChatOpen) setUnreadCount(0);
  }, [isChatOpen]);

  /*
  =============================================
  TIMER
  =============================================
  */
  const startTimer = () => {
    if (timerRef.current) return;
    timerRef.current = setInterval(() => {
      setCallDuration((d) => d + 1);
    }, 1000);
  };

  const formatDuration = (secs) => {
    const m = Math.floor(secs / 60)
      .toString()
      .padStart(2, "0");
    const s = (secs % 60).toString().padStart(2, "0");
    return `${m}:${s}`;
  };

  /*
  =============================================
  DOCTOR ASSISTANT DATA FETCH
  =============================================
  */
  const fetchDoctorAssistantData = useCallback(async () => {
    if (userRole !== "doctor") return;

    try {
      setDoctorAssistantLoading(true);
      setDoctorAssistantError("");
      const response = await apiClient.get(
        `/doctor-assistant/data/${consultationId}`
      );

      if (response.data?.success) {
        setDoctorAssistantData(response.data.data);
      }
    } catch (error) {
      if (error?.response?.status !== 404) {
        console.warn("Doctor Assistant Warning:", error);
      }
      setDoctorAssistantError(
        error.response?.data?.message || "Unable to load patient clinical dossier."
      );
    } finally {
      setDoctorAssistantLoading(false);
    }
  }, [consultationId, userRole]);

  useEffect(() => {
    fetchDoctorAssistantData();
  }, [fetchDoctorAssistantData]);

  /*
  =============================================
  INIT
  =============================================
  */
  /*
  =============================================
  VIDEO STREAM ATTACHMENT EFFECTS
  =============================================
  */
  useEffect(() => {
    if (myVideo.current && localStream) {
      if (myVideo.current.srcObject !== localStream) {
        myVideo.current.srcObject = localStream;
      }
      myVideo.current.play?.().catch((err) =>
        console.warn("[Video] myVideo play:", err)
      );
    }
  }, [localStream, pipMinimized, isCameraOff, callStatus]);

  useEffect(() => {
    if (remoteVideo.current && remoteStream) {
      if (remoteVideo.current.srcObject !== remoteStream) {
        remoteVideo.current.srcObject = remoteStream;
      }
      remoteVideo.current.play?.().catch((err) =>
        console.warn("[Video] remoteVideo play:", err)
      );
    }
  }, [remoteStream, remoteVideoEnabled, callStatus]);

  useEffect(() => {
    NotificationService.requestPermission().catch((err) =>
      console.error("Notification permission error:", err),
    );
    apiClient
      .get("/consultations/ice-servers")
      .then((res) => {
        if (Array.isArray(res.data?.iceServers) && res.data.iceServers.length > 0) {
          iceServersRef.current = res.data.iceServers;
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (isPreJoin) return;
    let mounted = true;

    const init = async () => {
      try {
        console.log(
          `[Media] Requesting getUserMedia — video: ${!joinWithVideoOff}, audio: true`
        );
        const stream = await navigator.mediaDevices.getUserMedia({
          video: !joinWithVideoOff,
          audio: true,
        });

        if (!mounted) return;
        localStreamRef.current = stream;
        setLocalStream(stream);

        if (joinWithMicMuted) {
          stream.getAudioTracks().forEach((t) => (t.enabled = false));
          setIsMuted(true);
        }

        if (joinWithVideoOff) {
          setIsCameraOff(true);
        } else if (myVideo.current) {
          myVideo.current.srcObject = stream;
          myVideo.current.play?.().catch((err) =>
            console.warn("[Video] myVideo initial play:", err)
          );
        }

        setCallStatus("connected");


        const socket = io(SOCKET_URL, {
          transports: ["websocket", "polling"],
          withCredentials: true,
          auth: {
            token: getAccessToken(),
          },
        });
        socketRef.current = socket;

        socket.on("connect_error", (err) => {
          console.error("[Socket Connect Error]", err.message);
          setConnectionError(`Connection failed: ${err.message}`);
          NotificationService.showToast(`Call connection error: ${err.message}`, "error");
        });

        socket.on("room-error", ({ message }) => {
          console.error("[Socket Room Error]", message);
          setConnectionError(message || "Unauthorized to enter this consultation room.");
          NotificationService.showToast(message || "Access denied to consultation room", "error");
        });

        socket.on("connect", () => {
          console.log("Socket connected, joining room...");
          socket.emit("join-room", {
            consultationId,
            userRole,
            userName,
            videoEnabled: !joinWithVideoOff,
          });
        });

        socket.on(
          "room-join-confirmed",
          async ({ consultationId: roomId, usersInRoom }) => {
            console.log(
              `Successfully joined room ${roomId}. Users in room: ${usersInRoom}`,
            );

            apiClient
              .post(`/consultations/${consultationId}/mark-joined`)
              .then((res) => {
                if (res.data?.success) {
                  console.log("✅ User marked as joined:", res.data.consultation);
                }
              })
              .catch((error) =>
                console.error("Error marking user joined:", error),
              );
          },
        );

        // Helper: flush queued ICE candidates after remote description is set
        const flushIceCandidateQueue = async () => {
          if (!peerRef.current || !peerRef.current.remoteDescription) return;
          const queue = [...iceCandidateQueueRef.current];
          iceCandidateQueueRef.current = [];
          if (queue.length > 0) {
            console.log(`[ICE] Flushing ${queue.length} queued ICE candidates...`);
          }
          for (const c of queue) {
            try {
              await peerRef.current.addIceCandidate(new RTCIceCandidate(c));
              console.log("✅ [ICE] Flushed candidate added successfully");
            } catch (err) {
              console.warn("[ICE] Failed to flush queued candidate:", err);
            }
          }
        };

        // First user — create offer + data channel
        socket.on("other-user", async ({ shouldInitiate, usersInRoom }) => {
          console.log("[WebRTC] other-user event. shouldInitiate:", shouldInitiate);
          setUsersInRoom(usersInRoom || 2);
          loadChatHistory();

          if (!shouldInitiate) {
            isInitiatorRef.current = false;
            return;
          }

          isInitiatorRef.current = true;
          const peer = createPeerConnection();

          const channel = peer.createDataChannel("chat");
          setupDataChannel(channel);
          dataChannelRef.current = channel;

          console.log("[WebRTC] Creating offer...");
          const offer = await peer.createOffer();
          await peer.setLocalDescription(offer);

          socket.emit("call-user", {
            consultationId,
            signalData: offer,
            from: socket.id,
          });
        });

        // Second user — receive offer
        socket.on("incoming-call", async ({ signal, from }) => {
          console.log("[WebRTC] incoming-call event from:", from);
          let peer = peerRef.current || createPeerConnection();
          await peer.setRemoteDescription(new RTCSessionDescription(signal));
          console.log("✅ [WebRTC] Remote description set (Offer)");
          await flushIceCandidateQueue();

          console.log("[WebRTC] Creating answer...");
          const answer = await peer.createAnswer();
          await peer.setLocalDescription(answer);

          socket.emit("answer-call", { consultationId, signal: answer });
        });

        // First user — receive answer
        socket.on("call-accepted", async (signal) => {
          console.log("✅ [WebRTC] call-accepted answer received");
          if (!peerRef.current) return;
          await peerRef.current.setRemoteDescription(
            new RTCSessionDescription(signal),
          );
          console.log("✅ [WebRTC] Remote description set (Answer)");
          await flushIceCandidateQueue();
        });

        // ICE exchange
        socket.on("ice-candidate", async ({ candidate }) => {
          if (!candidate) return;
          if (
            peerRef.current &&
            peerRef.current.remoteDescription &&
            peerRef.current.remoteDescription.type
          ) {
            try {
              await peerRef.current.addIceCandidate(
                new RTCIceCandidate(candidate),
              );
              console.log("✅ [ICE] Candidate added directly");
            } catch (err) {
              console.warn("[ICE] addIceCandidate error:", err);
            }
          } else {
            console.log("[ICE] Queueing candidate (remote description not set)");
            iceCandidateQueueRef.current.push(candidate);
          }
        });

        socket.on("existing-user", ({ usersInRoom }) => {
          setUsersInRoom(usersInRoom || 2);
        });

        socket.on("user-joined", async ({ userRole, userName, videoEnabled }) => {
          console.log(`✅ ${userRole} ${userName} has joined! Video enabled: ${videoEnabled}`);
          if (videoEnabled !== undefined) {
            setRemoteVideoEnabled(videoEnabled);
          }
          await NotificationService.userJoinedNotification(userName, userRole);
          const roleText = userRole === "doctor" ? "Dr." : "Patient";
          NotificationService.showToast(
            `${roleText} ${userName} has joined the consultation!`,
            "success",
          );
        });

        socket.on("peer-video-toggle", ({ videoEnabled }) => {
          console.log("[Socket] peer-video-toggle:", videoEnabled);
          setRemoteVideoEnabled(videoEnabled);
        });

        socket.on(
          "user-status-updated",
          ({
            userRole,
            userJoined,
            message,
            patientJoined: patJoined,
            doctorJoined: docJoined,
          }) => {
            console.log(`Status Update: ${message}`);
            setPatientJoined(patJoined);
            setDoctorJoined(docJoined);

            const roleText = userRole === "doctor" ? "Doctor" : "Patient";
            if (userJoined) {
              NotificationService.showToast(`${message}`, "info");
              console.log(`${roleText} has joined the consultation`);
            }
            console.log(
              `Patient joined: ${patJoined}, Doctor joined: ${docJoined}`,
            );
          },
        );

        socket.on(
          "participant-waiting",
          ({ waitingUserRole, waitingUserName, message }) => {
            console.log(`⏳ ${message}`);
            const roleText = waitingUserRole === "doctor" ? "Dr." : "Patient";
            NotificationService.showToast(
              `${roleText} ${waitingUserName} is waiting for you to join the consultation!`,
              "warning",
            );
            NotificationService.playSound("alert");
          },
        );

        socket.on("call-ended", ({ message }) => {
          console.log("Call ended by the other participant");
          NotificationService.showToast(
            message || "Consultation has ended",
            "warning",
          );
          leaveCall(true, false);
        });

        // ── Patient receives real-time prescription from doctor ─────────────
        socket.on("prescription-ready", ({ prescription, issuedAt }) => {
          console.log("[Socket] Prescription received from doctor");
          setLivePrescription({ ...prescription, issuedAt });
          setShowLiveRx(true);
          NotificationService.showToast(
            "Your doctor has issued your prescription!",
            "success",
          );
        });

        try {
          await consultationApi.updateConsultationStatus(consultationId, {
            status: "ongoing",
          });
        } catch (err) {
          // Quietly ignore status permission error if already set
        }

      } catch (err) {
        console.warn("Media devices / connection notice:", err?.name, err?.message || err);
        
        // If camera failed or was blocked, attempt audio-only fallback automatically
        if (!joinWithVideoOff) {
          try {
            console.log("Attempting audio-only stream fallback...");
            const audioStream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
            if (!mounted) return;
            localStreamRef.current = audioStream;
            setIsCameraOff(true);
            setConnectionError("Camera is unavailable or in use (Audio-only consultation active).");
            NotificationService.showToast("Camera unavailable: switched to audio-only", "warning");
            setCallStatus("connected");

            const socket = io(SOCKET_URL, {
              transports: ["websocket", "polling"],
              withCredentials: true,
              auth: {
                token: getAccessToken(),
              },
            });
            socketRef.current = socket;

            socket.on("connect_error", (err) => {
              console.error("[Socket Connect Error]", err.message);
              setConnectionError(`Connection failed: ${err.message}`);
              NotificationService.showToast(`Call connection error: ${err.message}`, "error");
            });

            socket.on("room-error", ({ message }) => {
              console.error("[Socket Room Error]", message);
              setConnectionError(message || "Unauthorized to enter this consultation room.");
              NotificationService.showToast(message || "Access denied to consultation room", "error");
            });

            socket.on("connect", () => {
              socket.emit("join-room", {
                consultationId,
                userRole,
                userName,
                videoEnabled: false,
              });
            });

            return;
          } catch (audioErr) {
            console.warn("Audio fallback also failed:", audioErr);
          }
        }
        setConnectionError("Camera or microphone permission required. Please allow access in your browser.");
        setCallStatus("ready");
      }
    };

    init();

    return () => {
      mounted = false;
      clearInterval(timerRef.current);
      clearTimeout(typingTimeoutRef.current);
      localStreamRef.current?.getTracks().forEach((t) => t.stop());
      peerRef.current?.close();
      socketRef.current?.disconnect();
    };
  }, [isPreJoin, consultationId]);

  /*
  =============================================
  DOCTOR AI QUERY
  =============================================
  */
  useEffect(() => {
    aiThreadEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [aiChatHistory]);

  const handleDoctorAiQuery = async (overridePrompt) => {
    const q = (overridePrompt || doctorAiQuery || "").trim();
    if (!q || doctorAiLoading) return;

    const priorHistory = [...aiChatHistory];
    setDoctorAiLoading(true);
    setAiChatHistory([...priorHistory, { role: "doctor", content: q }]);
    setDoctorAiQuery("");

    try {
      const response = await doctorAssistantApi.chat({
        consultationId,
        query: q,
        history: priorHistory,
      });

      const reply =
        response.data?.data?.reply ||
        response.data?.reply ||
        "No AI response generated.";

      setAiChatHistory((prev) => [...prev, { role: "assistant", content: reply }]);
    } catch (error) {
      console.error("Doctor AI chat error:", error);
      const errMsg =
        error.response?.data?.message || "Failed to get AI assistant advice.";
      setAiChatHistory((prev) => [...prev, { role: "assistant", content: errMsg }]);
    } finally {
      setDoctorAiLoading(false);
    }
  };

  const handleDownloadPrescriptionPdf = async (rxId) => {
    if (!rxId) {
      NotificationService.showToast(
        "Prescription download is available from your Clinical Records.",
        "info"
      );
      return;
    }
    try {
      setDownloadingRxId(rxId);
      const res = await prescriptionApi.downloadPrescriptionPdf(rxId);
      triggerBlobDownload(res.data, `prescription-${rxId}.pdf`);
    } catch (err) {
      NotificationService.showToast(
        err.response?.data?.message || "Failed to download prescription PDF.",
        "error"
      );
    } finally {
      setDownloadingRxId(null);
    }
  };

  const handleDownloadClinicalAttachment = async (attachmentId, fileName) => {
    if (!attachmentId) return;
    try {
      setDownloadingAttachmentId(attachmentId);
      const res = await patientHistoryApi.downloadAttachment(attachmentId);
      triggerBlobDownload(res.data, fileName || `medical-record-${attachmentId}`);
    } catch (err) {
      NotificationService.showToast(
        err.response?.data?.message || "Failed to download medical document.",
        "error"
      );
    } finally {
      setDownloadingAttachmentId(null);
    }
  };


  /*
  =============================================
  PRESCRIPTION PANEL HELPERS
  =============================================
  */
  const addMedicineRow = () => {
    setRxMedicines((prev) => [
      ...prev,
      { medicineName: "", dosage: "", route: "Oral", frequency: "", duration: "", instructions: "" },
    ]);
  };

  const removeMedicineRow = (idx) => {
    setRxMedicines((prev) => prev.filter((_, i) => i !== idx));
  };

  const updateMedicineRow = (idx, field, value) => {
    setRxMedicines((prev) =>
      prev.map((row, i) => (i === idx ? { ...row, [field]: value } : row)),
    );
  };

  const handleIssuePrescription = async () => {
    setRxError("");
    if (!rxDiagnosis.trim()) {
      const msg = "Diagnosis is required before issuing a prescription.";
      setRxError(msg);
      NotificationService.showToast(msg, "error");
      return;
    }

    const validMeds = rxMedicines.filter((m) => m.medicineName.trim());

    setRxSubmitting(true);
    try {
      const res = await medicalRecordApi.issuePrescription({
        consultationId,
        diagnosis: rxDiagnosis.trim(),
        prescriptionItems: validMeds,
        advice: rxAdvice.trim(),
        recommendedTests: rxTests.trim(),
        referralInfo: rxReferralInfo.trim(),
        followUpRequired: rxFollowUpRequired,
        followUpDays: rxFollowUpRequired ? Number(rxFollowUpDays) : null,
        doctorNotes: rxDoctorNotes.trim(),
      });

      const prescriptionId = res.data.record?.id || null;
      const pdfUrl = res.data.record?.pdfUrl || res.data.record?.prescriptionPdfUrl || null;

      setRxSuccess({
        prescriptionId,
        message: res.data.message || "Prescription issued successfully!",
        pdfUrl,
      });
      NotificationService.showToast("Digital prescription issued!", "success");

      // ── Notify patient in real-time via socket ──────────────────────────────
      if (socketRef.current?.connected) {
        socketRef.current.emit("prescription-issued", {
          consultationId,
          prescription: {
            prescriptionId,
            diagnosis: rxDiagnosis.trim(),
            medicines: validMeds,
            advice: rxAdvice.trim(),
            recommendedTests: rxTests.trim(),
            referralInfo: rxReferralInfo.trim(),
            followUpRequired: rxFollowUpRequired,
            followUpDays: rxFollowUpRequired ? Number(rxFollowUpDays) : null,
            pdfUrl,
            doctorName: userName,
          },
        });
      }
    } catch (err) {
      const msg = err.response?.data?.message || err.message || "Failed to issue prescription.";
      setRxError(msg);
      NotificationService.showToast(msg, "error");
    } finally {
      setRxSubmitting(false);
    }
  };

  /*
  =============================================
  CONTROLS
  =============================================
  */
  const toggleMic = () => {
    const audioTrack = localStreamRef.current?.getAudioTracks()[0];
    if (audioTrack) {
      audioTrack.enabled = !audioTrack.enabled;
      setIsMuted(!audioTrack.enabled);
      NotificationService.showToast(
        !audioTrack.enabled ? "Microphone muted" : "Microphone active",
        "info",
      );
    }
  };

  const toggleCamera = async () => {
    const localStream = localStreamRef.current;
    if (!localStream) return;

    const existingVideoTrack = localStream.getVideoTracks()[0];

    if (existingVideoTrack) {
      const nextState = !existingVideoTrack.enabled;
      existingVideoTrack.enabled = nextState;
      setIsCameraOff(!nextState);

      socketRef.current?.emit("toggle-video", {
        consultationId,
        videoEnabled: nextState,
      });
      if (dataChannelRef.current?.readyState === "open") {
        dataChannelRef.current.send(
          JSON.stringify({ type: "video-status", videoEnabled: nextState }),
        );
      }
      NotificationService.showToast(
        nextState ? "Camera enabled" : "Camera disabled (Audio only)",
        "info",
      );
    } else {
      // User joined in audio-only mode and now wants video enabled
      try {
        const videoStream = await navigator.mediaDevices.getUserMedia({
          video: true,
        });
        const newTrack = videoStream.getVideoTracks()[0];
        localStream.addTrack(newTrack);
        setLocalStream(new MediaStream(localStream.getTracks()));

        if (myVideo.current) {
          myVideo.current.srcObject = localStream;
          myVideo.current.play?.().catch(() => {});
        }


        if (peerRef.current) {
          peerRef.current.addTrack(newTrack, localStream);
        }

        setIsCameraOff(false);
        socketRef.current?.emit("toggle-video", {
          consultationId,
          videoEnabled: true,
        });
        if (dataChannelRef.current?.readyState === "open") {
          dataChannelRef.current.send(
            JSON.stringify({ type: "video-status", videoEnabled: true }),
          );
        }
        NotificationService.showToast("Camera enabled", "success");
      } catch (camErr) {
        console.warn("Could not activate camera:", camErr);
        NotificationService.showToast(
          "Could not access camera: " + (camErr.message || "Permission denied"),
          "error",
        );
      }
    }
  };

  /*
  =============================================
  LEAVE CALL
  - shouldNavigate: redirect to dashboard?
  - shouldEmit: send end-call signal to peer?
    (false when WE received the signal to avoid loop)
  =============================================
  */
  const leaveCall = async (shouldNavigate = true, shouldEmit = true) => {
    clearInterval(timerRef.current);

    try {
      await consultationApi.updateConsultationStatus(consultationId, {
        status: "completed",
      });
    } catch (err) {
      console.log(err);
    }

    dataChannelRef.current?.close();
    localStreamRef.current?.getTracks().forEach((t) => t.stop());
    peerRef.current?.close();

    if (shouldEmit && socketRef.current) {
      socketRef.current.emit("end-call");
      console.log("End call signal sent to other participant");
      setTimeout(() => {
        socketRef.current?.disconnect();
      }, 100);
    } else {
      socketRef.current?.disconnect();
    }

    if (shouldNavigate) {
      // Patients must rate; doctors navigate directly
      if (userRole === "patient") {
        setPendingNavigate(true);
        setShowFeedbackModal(true);
      } else {
        setTimeout(() => {
          navigate("/dashboard");
        }, 200);
      }
    }
  };

  // ── 10-MINUTE PRE-JOIN RESTRICTION ──────────────────────────────────────────
  // Fetch consultation details to get scheduled time and doctor info
  useEffect(() => {
    const fetchConsultationTime = async () => {
      try {
        const res = await consultationApi.getConsultationDetails(consultationId);
        const consultation = res.data?.consultation || res.data;
        if (consultation?.startTime && consultation?.consultationDate) {
          setConsultationScheduledTime({
            date: consultation.consultationDate,
            startTime: consultation.startTime,
          });
        }
        if (consultation?.doctor) {
          setConsultationDoctor(consultation.doctor);
        }
      } catch (err) {
        console.warn("Could not fetch consultation time for restriction check", err);
      }
    };
    fetchConsultationTime();
  }, [consultationId]);

  const getScheduledDateTime = useCallback(() => {
    if (!consultationScheduledTime?.date || !consultationScheduledTime?.startTime) return null;
    try {
      const d = new Date(consultationScheduledTime.date);
      if (isNaN(d.getTime())) return null;

      let timeStr = String(consultationScheduledTime.startTime).trim().toUpperCase();
      const isPM = timeStr.includes("PM");
      const isAM = timeStr.includes("AM");
      timeStr = timeStr.replace(/AM|PM/g, "").trim();

      const [hoursPart, minutesPart] = timeStr.split(":");
      let hours = parseInt(hoursPart, 10);
      const minutes = parseInt(minutesPart, 10) || 0;

      if (isPM && hours < 12) hours += 12;
      if (isAM && hours === 12) hours = 0;

      const scheduled = new Date(d.getFullYear(), d.getMonth(), d.getDate(), hours, minutes, 0);
      return isNaN(scheduled.getTime()) ? null : scheduled;
    } catch {
      return null;
    }
  }, [consultationScheduledTime]);

  const canJoinNow = () => {
    const scheduled = getScheduledDateTime();
    if (!scheduled) return true; // No data = allow (fail open)
    const now = new Date();
    const diffMinutes = (scheduled.getTime() - now.getTime()) / 60000;
    // Allow joining 10 minutes before or any time after scheduled start
    return diffMinutes <= 10;
  };

  const getMinutesUntilJoin = () => {
    const scheduled = getScheduledDateTime();
    if (!scheduled) return null;
    const now = new Date();
    const diffMinutes = Math.ceil((scheduled.getTime() - now.getTime()) / 60000);
    return diffMinutes > 0 ? diffMinutes : 0;
  };

  // ── FEEDBACK HANDLERS ────────────────────────────────────────────────────────
  const handleFeedbackSubmit = async () => {
    if (feedbackRating === 0) {
      setFeedbackError("Please select a star rating before submitting.");
      return;
    }
    setFeedbackSubmitting(true);
    setFeedbackError("");
    try {
      await feedbackApi.submitFeedback({
        consultationId,
        rating: feedbackRating,
        comment: feedbackComment.trim(),
      });
      NotificationService.showToast("Thank you for your feedback!", "success");
      setShowFeedbackModal(false);
      navigate("/dashboard");
    } catch (err) {
      const msg = err.response?.data?.message || "Failed to submit feedback. Please try again.";
      // If already submitted, just navigate away
      if (err.response?.status === 409) {
        setShowFeedbackModal(false);
        navigate("/dashboard");
        return;
      }
      setFeedbackError(msg);
    } finally {
      setFeedbackSubmitting(false);
    }
  };

  const handleSkipFeedback = () => {
    setShowFeedbackModal(false);
    navigate("/dashboard");
  };

  if (isPreJoin) {
    const joinAllowed = canJoinNow();
    const minsLeft = getMinutesUntilJoin();

    return (
      <div className={styles.root}>
        {userRole === "doctor" ? <DoctorSidebar /> : <Sidebar />}

        <div className={styles.callLayout}>
          <div className={styles.prejoinContainer}>
            <div className={styles.prejoinCard}>
              <div className={styles.prejoinHeader}>
                <div className={styles.prejoinBadge}>
                  <ShieldCheck size={14} strokeWidth={1.5} /> Consultation room check-in
                </div>
                <h2 className={styles.prejoinTitle}>Ready for your consultation?</h2>
                <p className={styles.prejoinSubtitle}>
                  Room {consultationId?.slice(-6)?.toUpperCase()} · Joining as{" "}
                  <strong>{userRole === "doctor" ? formatDoctorName(userName) : userName}</strong>
                </p>
              </div>

              {/* Preview Area */}
              <div className={styles.prejoinPreviewArea}>
                {joinWithVideoOff ? (
                  <div className={styles.prejoinAudioOnlyPlaceholder}>
                    <div className={styles.prejoinAvatarCircle}>
                      {getInitials(userName)}
                    </div>
                    <div className={styles.prejoinPreviewName}>{userName}</div>
                    <div className={styles.prejoinModeTag}>
                      <Volume2 size={14} strokeWidth={1.5} /> Audio-only mode selected
                    </div>
                    <p className={styles.prejoinPreviewNote}>
                      Camera permission will not be requested. You will join with voice only.
                    </p>
                  </div>
                ) : (
                  <div className={styles.prejoinVideoPlaceholder}>
                    <div className={styles.prejoinCamPlaceholder}>
                      <Video size={36} strokeWidth={1.5} className={styles.prejoinCamIcon} />
                      <p>Video mode active (camera starts on join)</p>
                    </div>
                    <div className={styles.prejoinPreviewBadge}>HD video enabled</div>
                  </div>
                )}
              </div>

              {/* 10-minute restriction banner */}
              {!joinAllowed && minsLeft !== null && (
                <div className={styles.prejoinWaitBanner}>
                  <Clock size={18} strokeWidth={1.5} className={styles.prejoinWaitIcon} />
                  <div>
                    <strong className={styles.prejoinWaitTitle}>
                      Consultation starts in {minsLeft} minute{minsLeft !== 1 ? "s" : ""}
                    </strong>
                    <span className={styles.prejoinWaitText}>
                      You can join up to 10 minutes before your scheduled time ({consultationScheduledTime?.startTime}).
                    </span>
                  </div>
                </div>
              )}

              {/* Settings & Toggles */}
              <div className={styles.prejoinControlsArea}>
                <label className={styles.prejoinToggleCard} htmlFor="join-with-video-off-toggle">
                  <input
                    id="join-with-video-off-toggle"
                    type="checkbox"
                    checked={joinWithVideoOff}
                    onChange={(e) => setJoinWithVideoOff(e.target.checked)}
                    className={styles.prejoinCheckboxInput}
                  />
                  <div className={styles.prejoinToggleContent}>
                    <div className={styles.prejoinToggleTitleRow}>
                      {joinWithVideoOff ? (
                        <VideoOff size={18} strokeWidth={1.5} className={styles.iconDanger} />
                      ) : (
                        <Video size={18} strokeWidth={1.5} className={styles.iconAccent} />
                      )}
                      <span className={styles.prejoinToggleHeading}>Join with video off</span>
                    </div>
                    <p className={styles.prejoinToggleSubtext}>
                      Consultation will start in audio-only mode. Saves bandwidth and keeps your camera disabled.
                    </p>
                  </div>
                </label>

                <div className={styles.prejoinQuickRow}>
                  <button
                    type="button"
                    className={`${styles.prejoinQuickBtn} ${joinWithMicMuted ? styles.prejoinQuickBtnMuted : ""}`}
                    onClick={() => setJoinWithMicMuted(!joinWithMicMuted)}
                  >
                    {joinWithMicMuted ? <MicOff size={16} strokeWidth={1.5} /> : <Mic size={16} strokeWidth={1.5} />}
                    <span>{joinWithMicMuted ? "Mute microphone on join" : "Microphone active"}</span>
                  </button>

                  <div className={styles.prejoinBandwidthNote}>
                    <ShieldCheck size={14} strokeWidth={1.5} className={styles.iconAccent} />
                    <span>WebRTC encrypted</span>
                  </div>
                </div>
              </div>

              {/* Action Buttons */}
              <div className={styles.prejoinActionRow}>
                <button
                  type="button"
                  className={styles.prejoinBackBtn}
                  onClick={() => navigate("/dashboard")}
                >
                  <ArrowLeft size={16} strokeWidth={1.5} /> Dashboard
                </button>

                <button
                  type="button"
                  id="prejoin-join-btn"
                  className={styles.prejoinJoinBtn}
                  disabled={!joinAllowed}
                  onClick={() => {
                    if (!joinAllowed) return;
                    setIsPreJoin(false);
                    setCallStatus("connecting");
                  }}
                >
                  <PhoneCall size={18} strokeWidth={1.5} />
                  <span>{joinAllowed ? "Join consultation" : `Opens in ${minsLeft ?? "…"} min`}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (callStatus === "connecting") {
    return <VideoCallSkeleton />;
  }

  return (
    <div className={styles.root}>
      {userRole === "doctor" ? <DoctorSidebar /> : <Sidebar />}

      <div className={styles.callLayout}>
        {/* ── TOP BAR ── */}
        <div className={styles.topBar}>
          <div className={styles.topBarLeft}>
            <div className={styles.statusDot} data-status={callStatus} />
            <span className={styles.topBarTitle}>Live consultation</span>
            {callStatus === "active" && (
              <span className={styles.timer}>
                {formatDuration(callDuration)}
              </span>
            )}
          </div>
          <div className={styles.topBarRight}>
            <span className={styles.roomTag}>
              Room {consultationId?.slice(-6)?.toUpperCase()} · {usersInRoom}/2
              participants
            </span>
          </div>
        </div>

        {connectionError && (
          <div className={styles.errorBanner}>{connectionError}</div>
        )}

        {/* ── MAIN BODY ── */}
        <div className={styles.mainBody}>
          {/* ── CHAT PANEL ── */}
          <div
            className={`${styles.chatPanel} ${isChatOpen ? styles.chatOpen : styles.chatClosed}`}
          >
            <div className={styles.chatHeader}>
              <div className={styles.chatHeaderLeft}>
                <MessageSquare size={16} strokeWidth={1.5} />
                <span>Live chat</span>
              </div>
              <button
                className={styles.chatToggleBtn}
                onClick={() => setIsChatOpen(false)}
                title="Collapse chat"
              >
                <ChevronLeft size={16} strokeWidth={1.5} />
              </button>
            </div>

            <div className={styles.chatMessages}>
              {messages.length === 0 && (
                <div className={styles.chatEmpty}>
                  <MessageSquare size={30} strokeWidth={1.5} className={styles.chatEmptyIcon} />
                  <p>No messages yet</p>
                  <span>Messages are end-to-end encrypted via WebRTC</span>
                </div>
              )}

              {messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`${styles.msgBubble} ${msg.sender === "me" ? styles.msgMe : styles.msgThem}`}
                >
                  <div className={styles.msgSender}>{msg.senderName}</div>
                  <div className={styles.msgText}>{msg.text}</div>
                  <div className={styles.msgTime}>
                    {msg.timestamp.toLocaleTimeString([], {
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </div>
                </div>
              ))}

              {isTyping && (
                <div className={`${styles.msgBubble} ${styles.msgThem}`}>
                  <div className={styles.typingIndicator}>
                    <span />
                    <span />
                    <span />
                  </div>
                </div>
              )}

              <div ref={chatEndRef} />
            </div>

            <div className={styles.chatInputRow}>
              <input
                className={styles.chatInput}
                placeholder="Type a message"
                value={chatInput}
                onChange={(e) => {
                  setChatInput(e.target.value);
                  sendTypingIndicator();
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    sendMessage();
                  }
                }}
              />
              <button
                className={styles.chatSendBtn}
                onClick={sendMessage}
                disabled={!chatInput.trim()}
                title="Send message"
              >
                <Send size={16} strokeWidth={1.5} />
              </button>
            </div>
          </div>

          {/* ── VIDEO AREA ── */}
          <div className={styles.videoArea}>
            {!isChatOpen && (
              <button
                className={styles.chatOpenBtn}
                onClick={() => setIsChatOpen(true)}
                title="Open chat"
              >
                <MessageSquare size={18} strokeWidth={1.5} />
                {unreadCount > 0 && (
                  <span className={styles.unreadBadge}>{unreadCount}</span>
                )}
              </button>
            )}

            {/* Main (remote) video */}
            <div className={styles.mainVideoWrapper}>
              <video
                ref={remoteVideo}
                autoPlay
                playsInline
                className={`${styles.mainVideo} ${(!remoteVideoEnabled || callStatus !== "active") ? styles.videoHidden : ""}`}
              />

              {callStatus === "active" && !remoteVideoEnabled && (
                <div className={styles.remoteAudioOnlyOverlay}>
                  <div className={styles.remoteAvatarCircle}>
                    {getInitials(
                      userRole === "doctor"
                        ? (doctorAssistantData?.patientBasicInfo?.name || "Patient")
                        : (doctorAssistantData?.doctorInfo?.name || "Doctor")
                    )}
                  </div>
                  <h3 className={styles.remoteAudioOnlyName}>
                    {userRole === "doctor"
                      ? (doctorAssistantData?.patientBasicInfo?.name || "Patient")
                      : formatDoctorName(doctorAssistantData?.doctorInfo?.name)}
                  </h3>
                  <div className={styles.remoteAudioOnlyBadge}>
                    <Volume2 size={15} strokeWidth={1.5} />
                    <span>Audio-only consultation</span>
                  </div>
                  <p className={styles.remoteAudioOnlySub}>Participant is speaking with camera off</p>
                </div>
              )}

              {callStatus !== "active" && (
                <div className={styles.waitingOverlay}>
                  <div className={styles.waitingSpinner} />
                  <p>Waiting for participant to join…</p>
                  <div className={styles.waitingStatusBox}>
                    <p>
                      Status:{" "}
                      {userRole === "doctor" ? (
                        <>
                          Patient:{" "}
                          <strong className={patientJoined ? styles.statusJoined : styles.statusPending}>
                            {patientJoined ? "Joined" : "Waiting…"}
                          </strong>
                        </>
                      ) : (
                        <>
                          Doctor:{" "}
                          <strong className={doctorJoined ? styles.statusJoined : styles.statusPending}>
                            {doctorJoined ? "Joined" : "Waiting…"}
                          </strong>
                        </>
                      )}
                    </p>
                  </div>
                </div>
              )}
              <div className={styles.mainVideoLabel}>
                {userRole === "doctor" ? "Patient" : "Doctor"}{" "}
                {!remoteVideoEnabled && callStatus === "active" ? "(Audio only)" : ""}
              </div>
            </div>

            {/* PiP (self) video — click the toggle to minimize/expand */}
            <div
              className={`${styles.pipWrapper} ${pipMinimized ? styles.pipMinimized : ""}`}
              title={pipMinimized ? "Expand camera" : "Minimize camera"}
            >
              {!pipMinimized && (
                <>
                  <video
                    ref={myVideo}
                    autoPlay
                    playsInline
                    muted
                    className={`${styles.pipVideo} ${isCameraOff ? styles.videoOff : ""}`}
                  />
                  {isCameraOff && (
                    <div className={styles.cameraOffOverlay}>
                      <div className={styles.selfAvatarCircle}>{getInitials(userName)}</div>
                      <div className={styles.selfAvatarText}>
                        <span className={styles.selfAvatarName}>{userName}</span>
                        <span className={styles.selfAvatarBadge}>Audio only</span>
                      </div>
                    </div>
                  )}
                  {!isCameraOff && <div className={styles.pipLabel}>You</div>}
                </>
              )}

              {/* Minimize / expand toggle button */}
              <button
                className={styles.pipToggleBtn}
                onClick={(e) => {
                  e.stopPropagation();
                  setPipMinimized(!pipMinimized);
                }}
                title={pipMinimized ? "Expand camera" : "Minimize camera"}
              >
                {pipMinimized ? <Maximize2 size={12} strokeWidth={1.5} /> : <Minus size={12} strokeWidth={1.5} />}
              </button>
            </div>

            {/* Bottom Controls */}
            <div className={styles.controls}>
              <button
                className={`${styles.controlBtn} ${isMuted ? styles.controlDanger : ""}`}
                onClick={toggleMic}
                title={isMuted ? "Unmute" : "Mute"}
              >
                {isMuted ? (
                  <MicOff size={18} strokeWidth={1.5} />
                ) : (
                  <Mic size={18} strokeWidth={1.5} />
                )}
                <span>{isMuted ? "Unmute" : "Mute"}</span>
              </button>

              <button
                className={`${styles.controlBtn} ${isCameraOff ? styles.controlDanger : ""}`}
                onClick={toggleCamera}
                title={isCameraOff ? "Start video" : "Stop video"}
              >
                {isCameraOff ? (
                  <VideoOff size={18} strokeWidth={1.5} />
                ) : (
                  <Video size={18} strokeWidth={1.5} />
                )}
                <span>{isCameraOff ? "Start video" : "Stop video"}</span>
              </button>

              <button
                className={`${styles.controlBtn} ${isChatOpen ? styles.controlActive : ""}`}
                onClick={() => setIsChatOpen(!isChatOpen)}
                title="Toggle chat"
              >
                <MessageSquare size={18} strokeWidth={1.5} />
                <span>Chat</span>
                {unreadCount > 0 && !isChatOpen && (
                  <span className={styles.controlBadge}>{unreadCount}</span>
                )}
              </button>

              <button
                className={styles.endBtn}
                onClick={() => leaveCall(true, true)}
                title="End call"
              >
                <PhoneOff size={18} strokeWidth={1.5} />
                <span>End call</span>
              </button>
            </div>
          </div>

          {/* DOCTOR CLINICAL WORKSPACE PANEL (Independent right sidebar, unobstructed by call controls) */}
          {userRole === "doctor" && (
            <div className={styles.clinicalPanel}>
              {/* Panel Header */}
              <div className={styles.clinicalPanelHeader}>
                <div className={styles.clinicalHeaderLeft}>
                  <span className={styles.clinicalPanelTitle}>Clinical workspace</span>
                  {doctorAssistantData?.patientHistory?.patientOverview?.doctorStats?.consultationCount > 1 ? (
                    <span className={styles.repeatPatientBadge}>
                      Repeat patient ({doctorAssistantData.patientHistory.patientOverview.doctorStats.consultationCount} visits)
                    </span>
                  ) : (
                    <span className={styles.firstVisitBadge}>First visit with you</span>
                  )}
                </div>
                <span className={styles.clinicalPanelPatient}>
                  {doctorAssistantData?.patientBasicInfo?.name || "Patient"}
                </span>
              </div>

              {/* Trajectory Recurrence Alert Banner in Call */}
              {doctorAssistantData?.longitudinalIntelligence?.symptom_intelligence?.trajectory_alert && (
                <div
                  className={styles.trajectoryAlertBanner}
                  onClick={() => setClinicalTab("intelligence")}
                  title="Click to view complete Longitudinal Intelligence"
                >
                  <span className={styles.trajectoryAlertText}>
                    <AlertTriangle size={14} strokeWidth={1.5} />
                    <span>
                      <strong>Recurring symptom alert:</strong> {doctorAssistantData.longitudinalIntelligence.symptom_intelligence.trajectory_alert.badge}
                    </span>
                  </span>
                  <span className={styles.trajectoryAlertAction}>Inspect</span>
                </div>
              )}

              {/* Tab Bar */}
              <div className={styles.clinicalTabs}>
                <button
                  className={`${styles.clinicalTab} ${clinicalTab === "intelligence" ? styles.clinicalTabActive : ""}`}
                  onClick={() => setClinicalTab("intelligence")}
                >
                  <Activity size={14} strokeWidth={1.5} className={styles.clinicalTabIcon} />
                  <span>Intelligence</span>
                  {doctorAssistantData?.longitudinalIntelligence?.symptom_intelligence?.trajectory_alert && (
                    <span className={styles.clinicalAlertDot} />
                  )}
                </button>
                <button
                  className={`${styles.clinicalTab} ${clinicalTab === "info" ? styles.clinicalTabActive : ""}`}
                  onClick={() => setClinicalTab("info")}
                >
                  <User size={14} strokeWidth={1.5} className={styles.clinicalTabIcon} />
                  <span>Patient info</span>
                </button>
                <button
                  className={`${styles.clinicalTab} ${clinicalTab === "prescription" ? styles.clinicalTabActive : ""}`}
                  onClick={() => setClinicalTab("prescription")}
                >
                  <FileText size={14} strokeWidth={1.5} className={styles.clinicalTabIcon} />
                  <span>Prescription</span>
                </button>
                <button
                  className={`${styles.clinicalTab} ${clinicalTab === "ai" ? styles.clinicalTabActive : ""}`}
                  onClick={() => setClinicalTab("ai")}
                >
                  <Sparkles size={14} strokeWidth={1.5} className={styles.clinicalTabIcon} />
                  <span>AI assistant</span>
                </button>
              </div>

              {/* Tab Content */}
              <div className={styles.clinicalTabContent}>
                {/* ── AI LONGITUDINAL HEALTH INTELLIGENCE TAB ── */}
                {clinicalTab === "intelligence" && (
                  <div className={styles.intelligenceTabWrap}>
                    {doctorAssistantLoading && !doctorAssistantData ? (
                      <div className={styles.clinicalStateCard}>
                        <div className={styles.clinicalSpinner} />
                        <p className={styles.clinicalStateText}>Loading patient health intelligence…</p>
                      </div>
                    ) : doctorAssistantError && !doctorAssistantData ? (
                      <div className={styles.clinicalErrorCard}>
                        <AlertTriangle size={18} strokeWidth={1.5} className={styles.clinicalErrorIcon} />
                        <p className={styles.clinicalStateText}>{doctorAssistantError}</p>
                        <button
                          type="button"
                          className={styles.clinicalRetryBtn}
                          onClick={fetchDoctorAssistantData}
                        >
                          <RefreshCw size={13} strokeWidth={1.5} /> Retry
                        </button>
                      </div>
                    ) : (
                      <LongitudinalHealthIntelligence
                        patientId={doctorAssistantData?.patientBasicInfo?.id}
                        doctorId={doctorAssistantData?.consultationDetails?.doctorId}
                        consultationId={consultationId}
                        patientName={doctorAssistantData?.patientBasicInfo?.name}
                        currentComplaint={
                          doctorAssistantData?.consultationDetails?.symptoms ||
                          doctorAssistantData?.consultationDetails?.currentProblem ||
                          ""
                        }
                        initialData={doctorAssistantData?.longitudinalIntelligence}
                        hideVitals={true}
                      />
                    )}
                  </div>
                )}

                {/* ── PATIENT INFO TAB ── */}
                {clinicalTab === "info" && (
                  <div className={styles.infoTab}>
                    {doctorAssistantLoading && !doctorAssistantData ? (
                      <div className={styles.clinicalStateCard}>
                        <div className={styles.clinicalSpinner} />
                        <p className={styles.clinicalStateText}>Loading patient dossier…</p>
                      </div>
                    ) : doctorAssistantError && !doctorAssistantData ? (
                      <div className={styles.clinicalErrorCard}>
                        <AlertTriangle size={18} strokeWidth={1.5} className={styles.clinicalErrorIcon} />
                        <p className={styles.clinicalStateText}>{doctorAssistantError}</p>
                        <button
                          type="button"
                          className={styles.clinicalRetryBtn}
                          onClick={fetchDoctorAssistantData}
                        >
                          <RefreshCw size={13} strokeWidth={1.5} /> Retry
                        </button>
                      </div>
                    ) : (
                      <>
                    {/* Basic Information */}
                    <div className={styles.infoSection}>
                      <div className={styles.infoSectionTitle}>Demographics &amp; profile</div>
                      <div className={styles.infoGrid}>
                        <div className={styles.infoItem}>
                          <span className={styles.infoLabel}>Name</span>
                          <span className={styles.infoValue}>{doctorAssistantData?.patientBasicInfo?.name || "—"}</span>
                        </div>
                        <div className={styles.infoItem}>
                          <span className={styles.infoLabel}>Age / Gender</span>
                          <span className={styles.infoValue}>
                            {doctorAssistantData?.patientProfile?.age ? `${doctorAssistantData.patientProfile.age} yrs` : "—"} / {doctorAssistantData?.patientProfile?.gender || "—"}
                          </span>
                        </div>
                        <div className={styles.infoItem}>
                          <span className={styles.infoLabel}>Blood group</span>
                          <span className={styles.infoValue}>{doctorAssistantData?.patientProfile?.bloodGroup || "—"}</span>
                        </div>
                        <div className={styles.infoItem}>
                          <span className={styles.infoLabel}>Phone</span>
                          <span className={styles.infoValue}>{doctorAssistantData?.patientBasicInfo?.phone || "—"}</span>
                        </div>
                      </div>
                    </div>

                    {/* Vitals & Lifestyle */}
                    <div className={styles.infoSection}>
                      <div className={styles.infoSectionTitle}>Vitals &amp; lifestyle history</div>
                      <div className={styles.infoGrid}>
                        <div className={styles.infoItem}>
                          <span className={styles.infoLabel}>Blood pressure</span>
                          <span className={styles.infoValue}>{doctorAssistantData?.patientProfile?.bloodPressure || "Not recorded"}</span>
                        </div>
                        <div className={styles.infoItem}>
                          <span className={styles.infoLabel}>Height / Weight</span>
                          <span className={styles.infoValue}>
                            {doctorAssistantData?.patientProfile?.height ? `${doctorAssistantData.patientProfile.height} cm` : "—"} / {doctorAssistantData?.patientProfile?.weight ? `${doctorAssistantData.patientProfile.weight} kg` : "—"}
                          </span>
                        </div>
                        <div className={styles.infoItem}>
                          <span className={styles.infoLabel}>Diet / Exercise</span>
                          <span className={styles.infoValue}>
                            {doctorAssistantData?.patientProfile?.diet || "—"} / {doctorAssistantData?.patientProfile?.exercise || "—"}
                          </span>
                        </div>
                        <div className={styles.infoItem}>
                          <span className={styles.infoLabel}>Smoking / Alcohol</span>
                          <span className={styles.infoValue}>
                            {doctorAssistantData?.patientProfile?.smoking || "—"} / {doctorAssistantData?.patientProfile?.alcohol || "—"}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Chronic Conditions */}
                    <div className={styles.infoSection}>
                      <div className={styles.infoSectionTitle}>Chronic conditions &amp; past surgeries</div>
                      <div className={styles.infoChipRow}>
                        {doctorAssistantData?.patientProfile?.chronicConditions ? (
                          <span className={styles.infoChipWarning}>{doctorAssistantData.patientProfile.chronicConditions}</span>
                        ) : (
                          <span className={styles.infoNone}>No chronic conditions recorded</span>
                        )}
                      </div>
                      {doctorAssistantData?.patientProfile?.pastSurgeries && (
                        <div className={styles.pastSurgeriesBox}>
                          <span className={styles.infoMiniLabel}>Past surgeries / procedures:</span>
                          <p className={styles.infoText}>{doctorAssistantData.patientProfile.pastSurgeries}</p>
                        </div>
                      )}
                    </div>

                    {/* Known Allergies */}
                    <div className={styles.infoSection}>
                      <div className={styles.infoSectionTitle}>Known allergies</div>
                      <div className={styles.infoChipRow}>
                        {doctorAssistantData?.patientProfile?.allergies ? (
                          <span className={`${styles.infoChip} ${styles.infoChipRed}`}>
                            <AlertTriangle size={13} strokeWidth={1.5} />
                            <span>{doctorAssistantData.patientProfile.allergies}</span>
                          </span>
                        ) : (
                          <span className={styles.infoNone}>No allergies reported</span>
                        )}
                      </div>
                    </div>

                    {/* Current Medications */}
                    <div className={styles.infoSection}>
                      <div className={styles.infoSectionTitle}>Current regular medications</div>
                      <div className={styles.infoChipRow}>
                        {doctorAssistantData?.patientProfile?.currentMedications ? (
                          <span className={styles.infoChip}>{doctorAssistantData.patientProfile.currentMedications}</span>
                        ) : (
                          <span className={styles.infoNone}>No regular medications recorded</span>
                        )}
                      </div>
                    </div>

                    {/* Visit History with THIS Doctor */}
                    <div className={styles.infoSection}>
                      <div className={styles.infoSectionTitle}>Prior consultations with you</div>
                      {doctorAssistantData?.patientHistory?.previousConsultations?.filter(
                        (c) => c.doctorId === localStorage.getItem("userId") && c.id !== consultationId
                      )?.length > 0 ? (
                        <div className={styles.historyList}>
                          {doctorAssistantData.patientHistory.previousConsultations
                            .filter((c) => c.doctorId === localStorage.getItem("userId") && c.id !== consultationId)
                            .map((c, i) => (
                              <div key={i} className={styles.historyCard}>
                                <div className={styles.historyCardHeader}>
                                  <span className={styles.historyDate}>{formatClinicalDate(c.consultationDate)}</span>
                                  <span className={styles.historyStatus}>{c.status}</span>
                                </div>
                                <p className={styles.historyDiagnosis}>
                                  <strong>Diagnosis:</strong> {c.diagnosis || "General evaluation"}
                                </p>
                                {c.symptoms && (
                                  <p className={styles.historySymptoms}>
                                    <strong>Symptoms:</strong> {c.symptoms}
                                  </p>
                                )}
                              </div>
                            ))}
                        </div>
                      ) : (
                        <span className={styles.infoNone}>This is the patient&apos;s first consultation with you.</span>
                      )}
                    </div>

                    {/* Past Prescriptions */}
                    <div className={styles.infoSection}>
                      <div className={styles.infoSectionTitle}>
                        Past prescriptions ({doctorAssistantData?.patientHistory?.prescriptions?.length || 0})
                      </div>
                      {doctorAssistantData?.patientHistory?.prescriptions?.length > 0 ? (
                        <div className={styles.historyList}>
                          {doctorAssistantData.patientHistory.prescriptions.slice(0, 5).map((rx, idx) => (
                            <div key={idx} className={styles.rxHistoryCard}>
                              <div className={styles.rxHistoryHeader}>
                                <span className={styles.historyDate}>
                                  {rx.createdAt ? new Date(rx.createdAt).toLocaleDateString() : "Past Rx"}
                                </span>
                                <span className={styles.rxDoctorName}>Dr. {rx.doctorName || "Doctor"}</span>
                              </div>
                              {rx.diagnosis && (
                                <p className={styles.rxHistoryDiag}>
                                  <strong>Dx:</strong> {rx.diagnosis}
                                </p>
                              )}
                              <div className={styles.rxMedChips}>
                                {(rx.items || []).map((m, mi) => (
                                  <span key={mi} className={styles.rxMedChip}>
                                    {m.medicineName} ({m.dosage})
                                  </span>
                                ))}
                              </div>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <span className={styles.infoNone}>No past prescriptions found in records.</span>
                      )}
                    </div>

                    {/* Uploaded Lab Reports & Documents */}
                    {doctorAssistantData?.patientHistory?.documents?.length > 0 && (
                      <div className={styles.infoSection}>
                        <div className={styles.infoSectionTitle}>
                          Patient medical records &amp; lab reports ({doctorAssistantData.patientHistory.documents.length})
                        </div>
                        <div className={styles.historyList}>
                          {doctorAssistantData.patientHistory.documents.map((doc, idx) => {
                            const attachments = doc.attachments || [];
                            return (
                              <div key={doc.id || idx} className={styles.docCard}>
                                <FileText size={15} strokeWidth={1.5} className={styles.docIcon} />
                                <div className={styles.docInfo}>
                                  <span className={styles.docTitle}>{doc.recordTitle || doc.recordType || "Medical document"}</span>
                                  <span className={styles.docDate}>
                                    {doc.recordDate ? formatClinicalDate(doc.recordDate) : "Uploaded document"}
                                  </span>
                                </div>
                                {attachments.length > 0 && (
                                  <div className={styles.docActions}>
                                    {attachments.map((att, aIdx) => (
                                      <button
                                        key={att.id || aIdx}
                                        type="button"
                                        className={styles.docDownloadBtn}
                                        disabled={downloadingAttachmentId === att.id}
                                        onClick={() =>
                                          handleDownloadClinicalAttachment(
                                            att.id,
                                            att.originalName || att.fileName || doc.recordTitle
                                          )
                                        }
                                        title={att.originalName || "Download attachment"}
                                      >
                                        <Download size={13} strokeWidth={1.5} />
                                        <span>
                                          {downloadingAttachmentId === att.id
                                            ? "Downloading…"
                                            : attachments.length > 1
                                            ? `File ${aIdx + 1}`
                                            : "View"}
                                        </span>
                                      </button>
                                    ))}
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {/* AI Triage Result */}
                    {doctorAssistantData?.latestAITriage && (
                      <div className={styles.infoSection}>
                        <div className={styles.infoSectionTitle}>Initial AI triage assessment</div>
                        <div className={styles.aiTriageBadge}>
                          <div className={styles.triageRow}>
                            <span className={styles.triageLabel}>Predicted condition</span>
                            <span className={styles.triageValue}>{doctorAssistantData.latestAITriage.predictedDisease || "—"}</span>
                          </div>
                          <div className={styles.triageRow}>
                            <span className={styles.triageLabel}>Urgency level</span>
                            <span className={`${styles.triageValue} ${styles.urgencyBadge}`} data-urgency={doctorAssistantData.latestAITriage.urgency?.toLowerCase()}>
                              {doctorAssistantData.latestAITriage.urgency || "—"}
                            </span>
                          </div>
                          <div className={styles.triageRow}>
                            <span className={styles.triageLabel}>Specialty match</span>
                            <span className={styles.triageValue}>{doctorAssistantData.latestAITriage.doctorType || "—"}</span>
                          </div>
                        </div>
                      </div>
                    )}

                    {/* Presenting Complaints for this consultation */}
                    {doctorAssistantData?.consultationDetails && (
                      <div className={styles.infoSection}>
                        <div className={styles.infoSectionTitle}>Presenting complaints (today)</div>
                        <p className={styles.infoText}>
                          {doctorAssistantData.consultationDetails.symptoms ||
                            doctorAssistantData.consultationDetails.currentProblem ||
                            "No complaints recorded."}
                        </p>
                      </div>
                    )}
                      </>
                    )}
                  </div>
                )}

                {/* ── PRESCRIPTION TAB ── */}
                {clinicalTab === "prescription" && (
                  <div className={styles.rxTab}>
                    {rxSuccess ? (
                      <div className={styles.rxSuccessCard}>
                        <div className={styles.rxSuccessIcon}>
                          <CheckCircle size={30} strokeWidth={1.5} />
                        </div>
                        <h3>Prescription issued</h3>
                        <p>{rxSuccess.message}</p>
                        {(rxSuccess.prescriptionId || rxSuccess.pdfUrl) && (
                          <button
                            type="button"
                            className={styles.rxPdfDownload}
                            disabled={downloadingRxId === rxSuccess.prescriptionId}
                            onClick={() => handleDownloadPrescriptionPdf(rxSuccess.prescriptionId)}
                          >
                            <FileText size={16} strokeWidth={1.5} />
                            <span>
                              {downloadingRxId === rxSuccess.prescriptionId
                                ? "Downloading PDF…"
                                : "Download prescription PDF"}
                            </span>
                          </button>
                        )}
                        <button
                          className={styles.rxNewBtn}
                          onClick={() => {
                            setRxSuccess(null);
                            setRxDiagnosis("");
                            setRxMedicines([{ medicineName: "", dosage: "", route: "Oral", frequency: "", duration: "", instructions: "" }]);
                            setRxAdvice("");
                            setRxTests("");
                            setRxReferralInfo("");
                            setRxFollowUpRequired(false);
                            setRxFollowUpDays(7);
                            setRxDoctorNotes("");
                          }}
                        >
                          Write new prescription
                        </button>
                      </div>
                    ) : (
                      <>
                        {/* Diagnosis */}
                        <div className={styles.rxField}>
                          <label className={styles.rxLabel}>Diagnosis *</label>
                          <input
                            className={styles.rxInput}
                            placeholder="e.g. Acute bronchitis / Viral pharyngitis"
                            value={rxDiagnosis}
                            onChange={(e) => setRxDiagnosis(e.target.value)}
                          />
                        </div>

                        {/* Medicines */}
                        <div className={styles.rxField}>
                          <label className={styles.rxLabel}>Medicines (Rx)</label>
                          <div className={styles.rxMedsList}>
                            {rxMedicines.map((med, idx) => (
                              <div key={idx} className={styles.rxMedCard}>
                                <div className={styles.rxMedHeader}>
                                  <span className={styles.rxMedNum}>Medicine #{idx + 1}</span>
                                  {rxMedicines.length > 1 && (
                                    <button
                                      type="button"
                                      className={styles.rxMedRemove}
                                      onClick={() => removeMedicineRow(idx)}
                                      title="Remove medicine"
                                    >
                                      <X size={14} strokeWidth={1.5} />
                                    </button>
                                  )}
                                </div>
                                <div className={styles.rxMedRow}>
                                  <div className={styles.rxMedFieldFull}>
                                    <label className={styles.rxMiniLabel}>Medicine name</label>
                                    <input
                                      className={styles.rxInput}
                                      placeholder="e.g. Paracetamol 500mg"
                                      value={med.medicineName}
                                      onChange={(e) => updateMedicineRow(idx, "medicineName", e.target.value)}
                                    />
                                  </div>
                                </div>
                                <div className={styles.rxMedRow}>
                                  <div className={styles.rxMedField}>
                                    <label className={styles.rxMiniLabel}>Dosage</label>
                                    <input
                                      className={styles.rxInput}
                                      placeholder="e.g. 1 Tab"
                                      value={med.dosage}
                                      onChange={(e) => updateMedicineRow(idx, "dosage", e.target.value)}
                                    />
                                  </div>
                                  <div className={styles.rxMedField}>
                                    <label className={styles.rxMiniLabel}>Route</label>
                                    <select
                                      className={styles.rxSelect}
                                      value={med.route || "Oral"}
                                      onChange={(e) => updateMedicineRow(idx, "route", e.target.value)}
                                    >
                                      <option value="Oral">Oral</option>
                                      <option value="Sublingual">Sublingual</option>
                                      <option value="Intravenous">IV</option>
                                      <option value="Intramuscular">IM</option>
                                      <option value="Topical">Topical</option>
                                      <option value="Inhaled">Inhaled</option>
                                      <option value="Nasal">Nasal</option>
                                    </select>
                                  </div>
                                  <div className={styles.rxMedField}>
                                    <label className={styles.rxMiniLabel}>Frequency</label>
                                    <select
                                      className={styles.rxSelect}
                                      value={med.frequency}
                                      onChange={(e) => updateMedicineRow(idx, "frequency", e.target.value)}
                                    >
                                      <option value="">Select</option>
                                      <option value="Once daily">Once daily (OD)</option>
                                      <option value="Twice daily">Twice daily (BD)</option>
                                      <option value="Three times daily">Three times daily (TDS)</option>
                                      <option value="Four times daily">Four times daily (QID)</option>
                                      <option value="At night">At bedtime (HS)</option>
                                      <option value="As needed">As needed (SOS)</option>
                                    </select>
                                  </div>
                                </div>
                                <div className={styles.rxMedRow}>
                                  <div className={styles.rxMedField}>
                                    <label className={styles.rxMiniLabel}>Duration</label>
                                    <input
                                      className={styles.rxInput}
                                      placeholder="e.g. 5 days"
                                      value={med.duration}
                                      onChange={(e) => updateMedicineRow(idx, "duration", e.target.value)}
                                    />
                                  </div>
                                  <div className={styles.rxMedField}>
                                    <label className={styles.rxMiniLabel}>Instructions</label>
                                    <input
                                      className={styles.rxInput}
                                      placeholder="After food"
                                      value={med.instructions}
                                      onChange={(e) => updateMedicineRow(idx, "instructions", e.target.value)}
                                    />
                                  </div>
                                </div>
                              </div>
                            ))}
                            <button
                              type="button"
                              className={styles.rxAddMedBtn}
                              onClick={addMedicineRow}
                            >
                              <Plus size={14} strokeWidth={1.5} />
                              <span>Add another medicine</span>
                            </button>
                          </div>
                        </div>

                        {/* Advice */}
                        <div className={styles.rxField}>
                          <label className={styles.rxLabel}>Clinical advice</label>
                          <textarea
                            className={styles.rxTextarea}
                            placeholder="Rest, hydration, steam inhalation"
                            value={rxAdvice}
                            onChange={(e) => setRxAdvice(e.target.value)}
                            rows={2}
                          />
                        </div>

                        {/* Recommended Tests */}
                        <div className={styles.rxField}>
                          <label className={styles.rxLabel}>Recommended lab / diagnostic tests</label>
                          <input
                            className={styles.rxInput}
                            placeholder="e.g. CBC, Chest X-Ray PA view"
                            value={rxTests}
                            onChange={(e) => setRxTests(e.target.value)}
                          />
                        </div>

                        {/* Referral Info */}
                        <div className={styles.rxField}>
                          <label className={styles.rxLabel}>Referral info</label>
                          <input
                            className={styles.rxInput}
                            placeholder="e.g. Refer to Pulmonologist if fever persists"
                            value={rxReferralInfo}
                            onChange={(e) => setRxReferralInfo(e.target.value)}
                          />
                        </div>

                        {/* Follow-Up */}
                        <div className={styles.rxField}>
                          <label className={styles.rxLabel}>Follow-up</label>
                          <div className={styles.rxFollowRow}>
                            <label className={styles.rxCheckboxLabel}>
                              <input
                                type="checkbox"
                                checked={rxFollowUpRequired}
                                onChange={(e) => setRxFollowUpRequired(e.target.checked)}
                              />
                              Follow-up required
                            </label>
                            {rxFollowUpRequired && (
                              <div className={styles.rxFollowDays}>
                                <span>After</span>
                                <input
                                  type="number"
                                  min={1}
                                  max={90}
                                  value={rxFollowUpDays}
                                  onChange={(e) => setRxFollowUpDays(e.target.value)}
                                  className={styles.rxDaysInput}
                                />
                                <span>days</span>
                              </div>
                            )}
                          </div>
                        </div>

                        {/* Doctor Notes */}
                        <div className={styles.rxField}>
                          <label className={styles.rxLabel}>Private doctor notes (internal)</label>
                          <textarea
                            className={styles.rxTextarea}
                            placeholder="Internal clinical notes"
                            value={rxDoctorNotes}
                            onChange={(e) => setRxDoctorNotes(e.target.value)}
                            rows={2}
                          />
                        </div>

                        {/* Sticky Action Footer */}
                        <div className={styles.rxActionsSticky}>
                          {rxError && <div className={styles.rxErrorMsg}>{rxError}</div>}
                          <button
                            type="button"
                            className={styles.rxIssueBtn}
                            onClick={handleIssuePrescription}
                            disabled={rxSubmitting}
                          >
                            {rxSubmitting ? "Generating PDF…" : <><FileText size={16} strokeWidth={1.5} /> Issue final prescription</>}
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                )}

                {/* ── AI ASSISTANT TAB ── */}
                {clinicalTab === "ai" && (
                  <div className={styles.aiTab}>
                    {doctorAssistantError && !doctorAssistantData && (
                      <div className={styles.clinicalErrorInline}>
                        <span>{doctorAssistantError}</span>
                        <button
                          type="button"
                          className={styles.clinicalRetryBtn}
                          onClick={fetchDoctorAssistantData}
                        >
                          <RefreshCw size={12} strokeWidth={1.5} /> Retry
                        </button>
                      </div>
                    )}

                    {/* Clinical Context Banner */}
                    <div className={styles.aiContextBanner}>
                      <div className={styles.aiContextTitle}>
                        <Sparkles size={14} strokeWidth={1.5} className={styles.sparkleIcon} />
                        <span>Live clinical dossier active</span>
                      </div>
                      <p className={styles.aiContextDesc}>
                        AI has full context: Patient profile, chronic conditions (
                        {doctorAssistantData?.patientProfile?.chronicConditions || "None"}
                        ), allergies (
                        {doctorAssistantData?.patientProfile?.allergies || "None"}
                        ), {doctorAssistantData?.patientHistory?.prescriptions?.length || 0} past prescriptions &amp; visit history with Dr. {userName}.
                      </p>
                    </div>

                    {/* Quick Prompts */}
                    <div className={styles.aiQuickPromptsRow}>
                      <button
                        type="button"
                        className={styles.aiQuickBtn}
                        disabled={doctorAiLoading}
                        onClick={() => handleDoctorAiQuery("Based on this patient's symptoms, chronic conditions, and previous visits with me, suggest a comprehensive differential diagnosis and initial treatment.")}
                      >
                        Differential diagnosis &amp; plan
                      </button>
                      <button
                        type="button"
                        className={styles.aiQuickBtn}
                        disabled={doctorAiLoading}
                        onClick={() => handleDoctorAiQuery("Review this patient's known allergies and current regular medications. Are there any drug-drug or drug-disease contraindications?")}
                      >
                        Check drug interactions &amp; allergies
                      </button>
                      <button
                        type="button"
                        className={styles.aiQuickBtn}
                        disabled={doctorAiLoading}
                        onClick={() => handleDoctorAiQuery("Summarize the previous prescriptions issued to this patient and evaluate clinical response or disease progression.")}
                      >
                        Review past prescriptions
                      </button>
                    </div>

                    {/* Chat Conversation Thread */}
                    {aiChatHistory.length > 0 && (
                      <div className={styles.aiChatThread}>
                        {aiChatHistory.map((item, idx) => (
                          <div
                            key={idx}
                            className={
                              item.role === "doctor"
                                ? styles.aiMsgDoctor
                                : styles.aiMsgAssistant
                            }
                          >
                            <span className={styles.aiMsgRole}>
                              {item.role === "doctor" ? `Dr. ${userName}` : "Clinical AI"}
                            </span>
                            <div className={styles.aiMsgText}>
                              {item.role === "assistant"
                                ? renderFormattedClinicalText(item.content)
                                : item.content}
                            </div>
                          </div>
                        ))}
                        <div ref={aiThreadEndRef} />
                      </div>
                    )}

                    {/* Ask Input */}
                    <div className={styles.aiInputArea}>
                      <textarea
                        className={styles.aiTextarea}
                        value={doctorAiQuery}
                        onChange={(e) => setDoctorAiQuery(e.target.value)}
                        placeholder="Ask clinical assistant (e.g. 'Suggest dosage of Amoxicillin-Clavulanate given patient age and history')"
                        rows={3}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" && !e.shiftKey) {
                            e.preventDefault();
                            handleDoctorAiQuery();
                          }
                        }}
                      />
                      <button
                        className={styles.aiAskBtn}
                        onClick={() => handleDoctorAiQuery()}
                        disabled={doctorAiLoading || !doctorAiQuery.trim()}
                      >
                        {doctorAiLoading ? (
                          "Analyzing patient dossier…"
                        ) : (
                          <><Send size={14} strokeWidth={1.5} /> <span>Ask clinical assistant</span></>
                        )}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ── PATIENT: LIVE PRESCRIPTION PANEL (received from doctor during call) ── */}
          {userRole === "patient" && livePrescription && (
            <div className={`${styles.liveRxDrawer} ${showLiveRx ? styles.liveRxDrawerOpen : ""}`}>
              {/* Header */}
              <div className={styles.liveRxHeader}>
                <div className={styles.liveRxHeaderLeft}>
                  <div className={styles.liveRxHeaderIcon}>
                    <Pill size={18} strokeWidth={1.5} />
                  </div>
                  <div>
                    <div className={styles.liveRxHeaderTitle}>Prescription issued</div>
                    <div className={styles.liveRxHeaderSub}>
                      Dr. {livePrescription.doctorName} · Just now
                    </div>
                  </div>
                </div>
                <button
                  onClick={() => setShowLiveRx(false)}
                  className={styles.liveRxCloseBtn}
                  title="Minimize prescription"
                >
                  <X size={16} strokeWidth={1.5} />
                </button>
              </div>

              {/* Body */}
              <div className={styles.liveRxBody}>
                {/* Diagnosis */}
                {livePrescription.diagnosis && (
                  <div className={styles.liveRxSection}>
                    <div className={styles.liveRxSectionTitle}>Diagnosis</div>
                    <div className={styles.liveRxDiagnosis}>
                      {livePrescription.diagnosis}
                    </div>
                  </div>
                )}

                {/* Medicines */}
                {livePrescription.medicines?.length > 0 && (
                  <div className={styles.liveRxSection}>
                    <div className={styles.liveRxSectionTitle}>Medicines</div>
                    <div className={styles.liveRxMedsList}>
                      {livePrescription.medicines.map((med, i) => (
                        <div key={i} className={styles.liveRxMedCard}>
                          <div className={styles.liveRxMedName}>
                            {med.medicineName}{" "}
                            {med.dosage && <span className={styles.liveRxMedDosage}>· {med.dosage}</span>}
                          </div>
                          <div className={styles.liveRxMedMeta}>
                            {[med.route, med.frequency, med.duration && `for ${med.duration}`].filter(Boolean).join(" · ")}
                          </div>
                          {med.instructions && (
                            <div className={styles.liveRxMedNotes}>{med.instructions}</div>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Advice */}
                {livePrescription.advice && (
                  <div className={styles.liveRxSection}>
                    <div className={styles.liveRxSectionTitle}>Clinical advice</div>
                    <p className={styles.liveRxText}>{livePrescription.advice}</p>
                  </div>
                )}

                {/* Tests */}
                {livePrescription.recommendedTests && (
                  <div className={styles.liveRxSection}>
                    <div className={styles.liveRxSectionTitle}>Recommended tests</div>
                    <p className={styles.liveRxText}>{livePrescription.recommendedTests}</p>
                  </div>
                )}

                {/* Follow-up */}
                {livePrescription.followUpRequired && (
                  <div className={styles.liveRxFollowUp}>
                    <Clock size={14} strokeWidth={1.5} />
                    <span>
                      Follow-up in {livePrescription.followUpDays} day{livePrescription.followUpDays !== 1 ? "s" : ""}
                    </span>
                  </div>
                )}

                {/* PDF Download */}
                {(livePrescription.prescriptionId || livePrescription.id || livePrescription.pdfUrl) && (
                  <button
                    type="button"
                    className={styles.liveRxDownloadBtn}
                    disabled={downloadingRxId === (livePrescription.prescriptionId || livePrescription.id)}
                    onClick={() =>
                      handleDownloadPrescriptionPdf(
                        livePrescription.prescriptionId || livePrescription.id
                      )
                    }
                  >
                    <FileText size={15} strokeWidth={1.5} />
                    <span>
                      {downloadingRxId &&
                      downloadingRxId === (livePrescription.prescriptionId || livePrescription.id)
                        ? "Downloading PDF…"
                        : "Download prescription PDF"}
                    </span>
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Show-prescription toggle button for patient when panel is hidden */}
          {userRole === "patient" && livePrescription && !showLiveRx && (
            <button
              onClick={() => setShowLiveRx(true)}
              className={styles.liveRxFloatingBtn}
            >
              <Pill size={16} strokeWidth={1.5} /> View prescription
            </button>
          )}
        </div>

        {/* Mandatory Post-Call Feedback Modal for Patients */}
        {showFeedbackModal && (
          <div className={styles.feedbackOverlay}>
            <div className={styles.feedbackCard}>
              <div className={styles.feedbackIconBadge}>
                <Star size={26} strokeWidth={1.5} />
              </div>

              <h2 className={styles.feedbackTitle}>Rate your consultation</h2>
              <p className={styles.feedbackSubtitle}>
                Consultation feedback is required. Please rate your experience with{" "}
                <strong>{formatDoctorName(consultationDoctor?.name)}</strong> to complete this consultation.
              </p>

              {/* Stars */}
              <div className={styles.feedbackStarsRow}>
                {[1, 2, 3, 4, 5].map((star) => (
                  <button
                    key={star}
                    type="button"
                    onClick={() => {
                      setFeedbackRating(star);
                      setFeedbackError("");
                    }}
                    onMouseEnter={() => setFeedbackHover(star)}
                    onMouseLeave={() => setFeedbackHover(0)}
                    className={`${styles.feedbackStarBtn} ${(feedbackHover || feedbackRating) >= star ? styles.feedbackStarBtnActive : ""}`}
                  >
                    <Star
                      size={32}
                      fill={
                        (feedbackHover || feedbackRating) >= star
                          ? "#0d7473"
                          : "none"
                      }
                      color={
                        (feedbackHover || feedbackRating) >= star
                          ? "#0d7473"
                          : "#cbd5e1"
                      }
                      strokeWidth={1.5}
                    />
                  </button>
                ))}
              </div>

              {/* Rating Label */}
              <div className={styles.feedbackRatingWrap}>
                <span
                  className={`${styles.feedbackRatingLabel} ${(feedbackHover || feedbackRating) ? styles.feedbackRatingLabelActive : ""}`}
                >
                  {(feedbackHover || feedbackRating) === 1
                    ? "1 / 5 — Poor"
                    : (feedbackHover || feedbackRating) === 2
                    ? "2 / 5 — Fair"
                    : (feedbackHover || feedbackRating) === 3
                    ? "3 / 5 — Good"
                    : (feedbackHover || feedbackRating) === 4
                    ? "4 / 5 — Very good"
                    : (feedbackHover || feedbackRating) === 5
                    ? "5 / 5 — Excellent"
                    : "Tap a star to rate"}
                </span>
              </div>

              <div className={styles.feedbackCommentWrap}>
                <label className={styles.feedbackCommentLabel}>
                  Feedback comments (optional):
                </label>
                <textarea
                  placeholder="Share notes on consultation quality, audio/video clarity, or medical guidance"
                  value={feedbackComment}
                  onChange={(e) => setFeedbackComment(e.target.value)}
                  rows={3}
                  className={styles.feedbackTextarea}
                />
              </div>

              {feedbackError && (
                <div className={styles.feedbackErrorBox}>{feedbackError}</div>
              )}

              <button
                type="button"
                disabled={feedbackSubmitting}
                onClick={handleFeedbackSubmit}
                className={styles.feedbackSubmitBtn}
              >
                {feedbackSubmitting
                  ? "Submitting rating…"
                  : "Submit rating & finish"}
              </button>

              {feedbackError && (
                <button
                  type="button"
                  onClick={handleSkipFeedback}
                  className={styles.feedbackSkipBtn}
                >
                  Having trouble? Continue to dashboard
                </button>
              )}
            </div>
          </div>
        )}

        {/* Toast Notifications Container */}
        <div id="toast-container" className={styles.toastContainer}></div>
      </div>
    </div>
  );
}
