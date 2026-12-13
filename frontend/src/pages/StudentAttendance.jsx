import React, { useState, useEffect, useRef } from 'react';
import { useAuth } from '../context/AuthContext';
import { studentAttendanceAPI, facesAPI } from '../services/api';
import { 
  Scan, 
  Camera, 
  CheckCircle2, 
  AlertCircle, 
  RefreshCw, 
  ArrowLeft, 
  ShieldCheck, 
  Clock, 
  Calendar,
  AlertTriangle,
  UserCheck
} from 'lucide-react';

export const StudentAttendance = ({ onNavigateToDashboard, onShowToast }) => {
  const { user } = useAuth();

  // Status & session state
  const [statusLoading, setStatusLoading] = useState(true);
  const [statusData, setStatusData] = useState(null);

  // Camera state
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const streamRef = useRef(null);

  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState(null);
  const [faceDetected, setFaceDetected] = useState(false);
  const [isVerifying, setIsVerifying] = useState(false);

  // Result state
  const [verificationResult, setVerificationResult] = useState(null);
  const [errorMessage, setErrorMessage] = useState(null);
  const [errorReason, setErrorReason] = useState(null);

  // Fetch status on mount
  useEffect(() => {
    loadAttendanceStatus();
    return () => {
      stopCamera();
    };
  }, []);

  const loadAttendanceStatus = async () => {
    setStatusLoading(true);
    setErrorMessage(null);
    setErrorReason(null);
    try {
      const res = await studentAttendanceAPI.getStatus();
      if (res.data.success) {
        setStatusData(res.data);
        // If ready to mark (active session exists, not already marked, has face registered), start camera
        if (res.data.has_active_session && !res.data.already_marked && res.data.has_face_registered) {
          setTimeout(() => startCamera(), 150);
        }
      }
    } catch (err) {
      console.error("Failed to load attendance status:", err);
      const data = err.response?.data;
      setErrorMessage(data?.error || "Unable to check attendance session status.");
      setErrorReason(data?.reason || "SERVER_ERROR");
    } finally {
      setStatusLoading(false);
    }
  };

  // Start webcam
  const startCamera = async () => {
    setCameraError(null);
    try {
      if (streamRef.current) {
        stopCamera();
      }

      const mediaStream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: 'user',
          width: { ideal: 640 },
          height: { ideal: 480 },
        },
        audio: false,
      });

      streamRef.current = mediaStream;
      if (videoRef.current) {
        videoRef.current.srcObject = mediaStream;
        await videoRef.current.play();
        setCameraActive(true);
        // Start periodic face detection feedback
        startFaceDetectionLoop();
      }
    } catch (err) {
      console.warn("Webcam access error:", err);
      if (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError') {
        setCameraError({
          reason: 'CAMERA_PERMISSION_DENIED',
          message: 'Camera permission denied. Please allow camera access in your browser settings to verify your attendance.'
        });
      } else if (err.name === 'NotFoundError' || err.name === 'DevicesNotFoundError') {
        setCameraError({
          reason: 'CAMERA_NOT_AVAILABLE',
          message: 'No camera device detected. Please connect a working webcam.'
        });
      } else {
        setCameraError({
          reason: 'CAMERA_NOT_AVAILABLE',
          message: `Camera error: ${err.message}`
        });
      }
    }
  };

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  };

  // Periodic lightweight face detector to show "Face detected ✓" indicator
  const detectionTimerRef = useRef(null);
  const startFaceDetectionLoop = () => {
    if (detectionTimerRef.current) clearInterval(detectionTimerRef.current);

    detectionTimerRef.current = setInterval(async () => {
      if (!videoRef.current || !canvasRef.current || !streamRef.current || isVerifying) return;
      const video = videoRef.current;
      if (video.readyState !== 4) return;

      const canvas = canvasRef.current;
      canvas.width = 320;
      canvas.height = 240;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

      try {
        const frameData = canvas.toDataURL('image/jpeg', 0.6);
        const res = await facesAPI.detectOnly({ image: frameData });
        if (res.data.success) {
          setFaceDetected(res.data.face_count === 1);
        }
      } catch (err) {
        // Silently skip periodic detection errors
      }
    }, 1200);
  };

  useEffect(() => {
    return () => {
      if (detectionTimerRef.current) clearInterval(detectionTimerRef.current);
    };
  }, []);

  // Capture frame & verify attendance
  const handleVerifyAttendance = async () => {
    if (!videoRef.current || !canvasRef.current) return;
    if (isVerifying) return;

    setIsVerifying(true);
    setErrorMessage(null);
    setErrorReason(null);

    const video = videoRef.current;
    const canvas = canvasRef.current;
    canvas.width = video.videoWidth || 640;
    canvas.height = video.videoHeight || 480;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

    const frameBase64 = canvas.toDataURL('image/jpeg', 0.9);

    try {
      const res = await studentAttendanceAPI.verifyAndMark({
        image: frameBase64,
      });

      if (res.data.success) {
        stopCamera();
        setVerificationResult(res.data);
        onShowToast?.("Attendance marked successfully!", "success", "Verified");
      }
    } catch (err) {
      const data = err.response?.data;
      const reason = data?.reason || "SERVER_ERROR";
      const message = data?.error || data?.message || "Attendance verification failed. Please try again.";

      setErrorReason(reason);
      setErrorMessage(message);

      if (reason === 'ALREADY_MARKED') {
        onShowToast?.("You have already marked attendance for this session.", "info", "Already Recorded");
      } else {
        onShowToast?.(message, "error", "Verification Failed");
      }
    } finally {
      setIsVerifying(false);
    }
  };

  if (statusLoading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh]">
        <div className="w-12 h-12 border-3 border-blue-500 border-t-transparent rounded-full animate-spin mb-4" />
        <p className="text-sm font-medium text-slate-300">Checking Attendance Session Status...</p>
        <p className="text-xs text-slate-500 mt-1">Connecting to FaceTrack AI Biometric Verification</p>
      </div>
    );
  }

  // 1. SUCCESS SCREEN
  if (verificationResult) {
    const student = verificationResult.student;
    const attendance = verificationResult.attendance;
    return (
      <div className="max-w-xl mx-auto py-8 space-y-6">
        <div className="p-8 rounded-3xl bg-slate-900 border border-emerald-500/40 shadow-2xl shadow-emerald-500/10 text-center relative overflow-hidden">
          <div className="absolute top-0 left-0 right-0 h-1.5 bg-gradient-to-r from-emerald-500 via-teal-400 to-emerald-500" />
          
          <div className="w-20 h-20 rounded-full bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 flex items-center justify-center mx-auto mb-5 shadow-lg shadow-emerald-500/20">
            <CheckCircle2 className="w-12 h-12" />
          </div>

          <h2 className="text-2xl font-black text-white tracking-tight">Attendance Marked ✓</h2>
          <p className="text-xs text-emerald-400 font-semibold tracking-wide uppercase mt-1">
            Status: {attendance.status}
          </p>

          <div className="my-6 p-5 rounded-2xl bg-slate-950/80 border border-slate-800 text-left space-y-3 font-sans">
            <div className="flex items-center justify-between pb-3 border-b border-slate-800/80">
              <div>
                <div className="text-base font-bold text-white">{student.name}</div>
                <div className="text-xs text-slate-400">{student.department} • {student.course}</div>
              </div>
              <span className="font-mono text-xs font-semibold px-2.5 py-1 rounded-md bg-blue-500/20 text-blue-300 border border-blue-500/30">
                {student.student_id}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs pt-1">
              <div>
                <span className="text-slate-400 text-[11px] block">Session / Class</span>
                <span className="text-white font-semibold">{attendance.session}</span>
              </div>
              <div>
                <span className="text-slate-400 text-[11px] block">Date</span>
                <span className="text-white font-mono">{attendance.date}</span>
              </div>
              <div>
                <span className="text-slate-400 text-[11px] block">Recorded Time</span>
                <span className="text-white font-mono">{attendance.time}</span>
              </div>
              <div>
                <span className="text-slate-400 text-[11px] block">Verification Method</span>
                <span className="text-emerald-400 font-semibold flex items-center gap-1">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  Face Recognition ✓ ({attendance.confidence}%)
                </span>
              </div>
            </div>
          </div>

          <button
            onClick={onNavigateToDashboard}
            className="w-full py-3 px-4 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-semibold text-sm shadow-lg shadow-blue-600/30 transition flex items-center justify-center gap-2"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Go to Dashboard</span>
          </button>
        </div>
      </div>
    );
  }

  // 2. ALREADY MARKED STATE
  if (statusData?.already_marked) {
    const record = statusData.attendance_record;
    const session = statusData.active_session;
    return (
      <div className="max-w-xl mx-auto py-8 space-y-6">
        <div className="p-8 rounded-3xl bg-slate-900 border border-slate-800 text-center">
          <div className="w-16 h-16 rounded-2xl bg-blue-500/20 text-blue-400 border border-blue-500/30 flex items-center justify-center mx-auto mb-4">
            <CheckCircle2 className="w-10 h-10" />
          </div>
          <h2 className="text-xl font-bold text-white">Attendance Already Marked</h2>
          <p className="text-xs text-slate-400 mt-1 max-w-sm mx-auto">
            You have already recorded your presence for today's active session.
          </p>

          <div className="my-6 p-4 rounded-2xl bg-slate-950/70 border border-slate-800/80 text-left space-y-2 text-xs">
            <div className="flex justify-between items-center pb-2 border-b border-slate-800">
              <span className="text-slate-400">Class / Session:</span>
              <span className="text-white font-semibold">{session?.name || record?.session_name || "General Attendance"}</span>
            </div>
            <div className="flex justify-between items-center pb-2 border-b border-slate-800">
              <span className="text-slate-400">Session Timing:</span>
              <span className="text-slate-300 font-mono">{session ? `${session.start_time} - ${session.end_time}` : '—'}</span>
            </div>
            <div className="flex justify-between items-center pb-2 border-b border-slate-800">
              <span className="text-slate-400">Recorded Time:</span>
              <span className="text-emerald-400 font-mono font-bold">{record?.time || statusData.current_time}</span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-slate-400">Status:</span>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-emerald-500/20 text-emerald-400">
                {record?.status || "Present"}
              </span>
            </div>
          </div>

          <div className="flex gap-3">
            <button
              onClick={onNavigateToDashboard}
              className="flex-1 py-2.5 px-4 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-semibold transition"
            >
              Back to Dashboard
            </button>
            <button
              onClick={loadAttendanceStatus}
              className="py-2.5 px-4 rounded-xl bg-slate-800/60 hover:bg-slate-700/60 text-slate-300 text-xs font-semibold flex items-center gap-1.5 transition"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Refresh</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  // 3. NO ACTIVE SESSION STATE
  if (!statusData?.has_active_session) {
    return (
      <div className="max-w-xl mx-auto py-8 space-y-6">
        <div className="p-8 rounded-3xl bg-slate-900 border border-amber-500/30 text-center relative overflow-hidden">
          <div className="w-16 h-16 rounded-2xl bg-amber-500/20 text-amber-400 border border-amber-500/30 flex items-center justify-center mx-auto mb-4">
            <AlertCircle className="w-10 h-10" />
          </div>
          <h2 className="text-xl font-bold text-white">No Active Attendance Session</h2>
          <p className="text-xs text-slate-300 mt-2 max-w-sm mx-auto leading-relaxed">
            Please wait for your instructor or administrator to start the attendance session.
          </p>

          <div className="p-4 my-6 rounded-2xl bg-slate-950/80 border border-slate-800 text-left text-xs space-y-2">
            <div className="flex items-center gap-2 text-slate-400 font-medium">
              <Clock className="w-4 h-4 text-blue-400" />
              <span>Server Time: <strong className="text-white font-mono">{statusData?.current_time}</strong></span>
            </div>
            <div className="flex items-center gap-2 text-slate-400 font-medium">
              <Calendar className="w-4 h-4 text-blue-400" />
              <span>Date: <strong className="text-white font-mono">{statusData?.current_date}</strong></span>
            </div>
          </div>

          <div className="flex gap-3">
            <button
              onClick={onNavigateToDashboard}
              className="flex-1 py-2.5 px-4 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-semibold transition"
            >
              Back to Dashboard
            </button>
            <button
              onClick={loadAttendanceStatus}
              className="py-2.5 px-4 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold flex items-center gap-2 shadow-lg shadow-blue-600/30 transition"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Check Again</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  // 4. UNREGISTERED FACE STATE
  if (!statusData?.has_face_registered) {
    return (
      <div className="max-w-xl mx-auto py-8 space-y-6">
        <div className="p-8 rounded-3xl bg-slate-900 border border-rose-500/30 text-center">
          <div className="w-16 h-16 rounded-2xl bg-rose-500/20 text-rose-400 border border-rose-500/30 flex items-center justify-center mx-auto mb-4">
            <AlertTriangle className="w-10 h-10" />
          </div>
          <h2 className="text-xl font-bold text-white">Biometric Face Not Registered</h2>
          <p className="text-xs text-slate-300 mt-2 max-w-sm mx-auto leading-relaxed">
            No registered facial biometrics were found for student ID <span className="font-mono text-rose-300 font-bold">{user?.student_id}</span>.
            Please visit your faculty or college administrator to complete your facial enrollment.
          </p>
          <div className="mt-6">
            <button
              onClick={onNavigateToDashboard}
              className="py-2.5 px-5 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-semibold transition"
            >
              Back to Dashboard
            </button>
          </div>
        </div>
      </div>
    );
  }

  // 5. CAMERA & FACE VERIFICATION INTERFACE
  const session = statusData.active_session;

  return (
    <div className="max-w-2xl mx-auto space-y-6">
      {/* Top Header */}
      <div className="flex items-center justify-between p-4 px-6 rounded-3xl bg-slate-900/80 border border-slate-800">
        <div>
          <h1 className="text-lg font-bold text-white flex items-center gap-2">
            <Scan className="w-5 h-5 text-blue-400" />
            <span>Verify Your Identity</span>
          </h1>
          <p className="text-xs text-slate-400 mt-0.5">
            Face Recognition Biometric Attendance Verification
          </p>
        </div>
        <button
          onClick={onNavigateToDashboard}
          className="text-xs text-slate-400 hover:text-white px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 transition flex items-center gap-1.5"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Dashboard</span>
        </button>
      </div>

      {/* Active Session Badge */}
      <div className="p-4 rounded-2xl bg-blue-950/30 border border-blue-500/30 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-3 h-3 rounded-full bg-emerald-500 animate-pulse" />
          <div>
            <div className="text-xs font-bold text-white">
              Active Session: <span className="text-blue-400">{session.name}</span> {session.course_code && `(${session.course_code})`}
            </div>
            <div className="text-[11px] text-slate-400 font-mono">
              Timing: {session.start_time} - {session.end_time} • Late Grace: {session.late_threshold_minutes} min
            </div>
          </div>
        </div>
        <div className="text-right">
          <span className="text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">
            Open for Attendance
          </span>
        </div>
      </div>

      {/* Camera Error Alert */}
      {cameraError && (
        <div className="p-4 rounded-2xl bg-rose-950/40 border border-rose-500/40 text-xs text-rose-300 flex items-start gap-3">
          <AlertCircle className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" />
          <div className="flex-1">
            <div className="font-semibold text-white">Camera Initialization Failed</div>
            <p className="mt-0.5 text-rose-200">{cameraError.message}</p>
            <button
              onClick={startCamera}
              className="mt-2.5 px-3 py-1 rounded-lg bg-rose-600/30 hover:bg-rose-600 text-white font-medium text-[11px] transition flex items-center gap-1.5"
            >
              <RefreshCw className="w-3 h-3" />
              <span>Retry Camera Access</span>
            </button>
          </div>
        </div>
      )}

      {/* Verification Error Alert */}
      {errorMessage && (
        <div className="p-4 rounded-2xl bg-rose-950/40 border border-rose-500/40 text-xs text-rose-300 flex items-start gap-3">
          <AlertCircle className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" />
          <div className="flex-1">
            <div className="font-semibold text-white">
              {errorReason === 'FACE_MISMATCH' ? 'Face Verification Failed' : 'Verification Issue'}
            </div>
            <p className="mt-0.5 text-rose-200">{errorMessage}</p>
            <p className="text-[11px] text-slate-400 mt-1">
              Please align your face directly toward the camera with good lighting and click "Verify & Mark Attendance" again.
            </p>
          </div>
        </div>
      )}

      {/* Camera Live Feed & Frame Guide */}
      <div className="relative rounded-3xl overflow-hidden bg-slate-950 border border-slate-800 shadow-2xl flex flex-col items-center justify-center aspect-[4/3] max-h-[460px] mx-auto w-full">
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted
          className="w-full h-full object-cover transform -scale-x-100"
        />
        <canvas ref={canvasRef} className="hidden" />

        {/* Live Framing Overlay */}
        <div className="absolute inset-0 pointer-events-none flex flex-col items-center justify-between p-6">
          {/* Top Status Pill */}
          <div className="px-3.5 py-1.5 rounded-full bg-slate-900/80 backdrop-blur-md border border-slate-700/80 text-xs flex items-center gap-2 shadow-lg">
            <span
              className={`w-2.5 h-2.5 rounded-full ${
                faceDetected ? 'bg-emerald-500 animate-pulse' : 'bg-amber-500'
              }`}
            />
            <span className={faceDetected ? 'text-emerald-300 font-semibold' : 'text-slate-300'}>
              {faceDetected ? 'Face detected ✓' : 'Position face inside the frame'}
            </span>
          </div>

          {/* Oval Face Guide Target */}
          <div className="relative w-56 h-72 rounded-[45%] border-2 border-dashed border-blue-400/50 flex items-center justify-center shadow-[0_0_50px_rgba(59,130,246,0.15)]">
            {/* Corner Markers */}
            <div className="absolute top-2 left-6 w-5 h-5 border-t-3 border-l-3 border-blue-400 rounded-tl-lg" />
            <div className="absolute top-2 right-6 w-5 h-5 border-t-3 border-r-3 border-blue-400 rounded-tr-lg" />
            <div className="absolute bottom-2 left-6 w-5 h-5 border-b-3 border-l-3 border-blue-400 rounded-bl-lg" />
            <div className="absolute bottom-2 right-6 w-5 h-5 border-b-3 border-r-3 border-blue-400 rounded-br-lg" />
          </div>

          {/* Bottom Guidance */}
          <div className="text-center text-[11px] text-slate-300 bg-slate-950/70 backdrop-blur-sm px-4 py-1.5 rounded-full border border-slate-800">
            Authenticated as: <strong className="text-white font-mono">{user?.student_id}</strong> ({user?.username})
          </div>
        </div>
      </div>

      {/* Action Button & Instructions */}
      <div className="p-6 rounded-3xl bg-slate-900 border border-slate-800 space-y-4">
        <button
          onClick={handleVerifyAttendance}
          disabled={isVerifying || !cameraActive}
          className={`w-full py-3.5 px-6 rounded-2xl font-bold text-sm flex items-center justify-center gap-3 transition shadow-xl ${
            isVerifying || !cameraActive
              ? 'bg-slate-800 text-slate-500 cursor-not-allowed'
              : 'bg-blue-600 hover:bg-blue-500 text-white shadow-blue-600/30'
          }`}
        >
          {isVerifying ? (
            <>
              <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
              <span>Matching Face Biometrics...</span>
            </>
          ) : (
            <>
              <UserCheck className="w-5 h-5" />
              <span>Verify & Mark Attendance</span>
            </>
          )}
        </button>

        <p className="text-[11px] text-slate-400 text-center leading-relaxed">
          Biometric embeddings are computed locally using OpenCV SFace 128-d neural descriptors.
          Only your authenticated identity (<span className="text-blue-400 font-mono font-semibold">{user?.student_id}</span>) is matched.
        </p>
      </div>
    </div>
  );
};
