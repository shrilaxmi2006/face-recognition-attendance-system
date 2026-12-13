import React, { useState, useRef, useEffect } from 'react';
import { CameraFeed } from '../components/CameraFeed';
import { facesAPI, sessionsAPI, attendanceAPI } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { 
  Scan, 
  CheckCircle2, 
  AlertTriangle, 
  UserX, 
  Clock, 
  Sparkles, 
  ShieldCheck, 
  Radio, 
  Play, 
  Pause, 
  Zap,
  Users
} from 'lucide-react';

export const LiveRecognition = ({ onShowToast }) => {
  const { activeSession, setActiveSession } = useAuth();
  const cameraRef = useRef(null);

  const [isScanning, setIsScanning] = useState(true);
  const [isProcessing, setIsProcessing] = useState(false);
  const [sessions, setSessions] = useState([]);
  const [selectedSessionId, setSelectedSessionId] = useState(activeSession?.id || '');
  
  // Real-time recognition state
  const [recognitionResult, setRecognitionResult] = useState(null);
  const [boxes, setBoxes] = useState([]);
  const [recentMarks, setRecentMarks] = useState([]);
  const [currentTime, setCurrentTime] = useState(new Date().toLocaleTimeString());

  // Update clock every second
  useEffect(() => {
    const timer = setInterval(() => {
      setCurrentTime(new Date().toLocaleTimeString());
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  // Fetch sessions
  useEffect(() => {
    const loadSessions = async () => {
      try {
        const res = await sessionsAPI.getAll();
        if (res.data.success) {
          setSessions(res.data.sessions);
          if (!selectedSessionId && res.data.sessions.length > 0) {
            const active = res.data.sessions.find((s) => s.status === 'active') || res.data.sessions[0];
            setSelectedSessionId(active.id);
          }
        }
      } catch (err) {
        console.error("Failed to load sessions:", err);
      }
    };
    loadSessions();
  }, []);

  // Sync selected session if activeSession changes
  useEffect(() => {
    if (activeSession) {
      setSelectedSessionId(activeSession.id);
    }
  }, [activeSession]);

  // Continuous auto-recognition loop (every 2.5 seconds if scanning is active)
  useEffect(() => {
    let intervalId;
    if (isScanning) {
      intervalId = setInterval(() => {
        handleRecognizeFrame();
      }, 2500);
    }
    return () => clearInterval(intervalId);
  }, [isScanning, isProcessing, selectedSessionId]);

  const handleRecognizeFrame = async () => {
    if (isProcessing || !cameraRef.current) return;
    const frame = cameraRef.current.captureFrame();
    if (!frame) return;

    setIsProcessing(true);
    try {
      const res = await facesAPI.recognize({
        image: frame,
        session_id: selectedSessionId ? parseInt(selectedSessionId) : null,
        mark_attendance: true,
      });

      const data = res.data;
      setRecognitionResult(data);

      if (data.box) {
        setBoxes([data.box]);
      } else if (data.boxes) {
        setBoxes(data.boxes);
      } else {
        setBoxes([]);
      }

      if (data.status === 'recognized') {
        onShowToast?.(data.message, 'success', 'Attendance Marked');
        if (data.attendance_record) {
          setRecentMarks((prev) => [data.attendance_record, ...prev.slice(0, 4)]);
        }
      } else if (data.status === 'duplicate') {
        onShowToast?.(data.message, 'warning', 'Duplicate Attendance Blocked');
      } else if (data.status === 'unknown_face') {
        onShowToast?.('Unknown face detected. Not enrolled in system.', 'error', 'Unrecognized Face');
      } else if (data.status === 'multiple_faces') {
        onShowToast?.(data.message, 'warning', 'Multiple Faces');
      }
    } catch (err) {
      console.warn("Recognition call failed:", err);
    } finally {
      setIsProcessing(false);
    }
  };

  // Hackathon Demo Simulator: allows testing the full recognition flow
  const handleSimulateStudent = async (studentId, studentName, dept) => {
    setIsProcessing(true);
    try {
      const res = await attendanceAPI.manualMark({
        student_id: studentId,
        session_id: selectedSessionId ? parseInt(selectedSessionId) : null,
        status: 'present',
      });

      if (res.data.success) {
        const record = res.data.record;
        setRecognitionResult({
          status: 'recognized',
          student: {
            student_id: studentId,
            name: studentName,
            department: dept,
          },
          confidence: 96.8,
          message: `Attendance Marked ✓ for ${studentName}`,
          attendance_marked: true,
          attendance_record: record,
        });
        setRecentMarks((prev) => [record, ...prev.slice(0, 4)]);
        onShowToast?.(`[SIMULATION] Attendance Marked for ${studentName}`, 'success', 'Demo Recognition');
      }
    } catch (err) {
      if (err.response?.data?.error?.includes('already recorded')) {
        setRecognitionResult({
          status: 'duplicate',
          student: { student_id: studentId, name: studentName, department: dept },
          confidence: 96.8,
          message: `Attendance Already Recorded: ${err.response.data.error}`,
          attendance_marked: false,
        });
        onShowToast?.(`[SIMULATION] ${err.response.data.error}`, 'warning', 'Duplicate Blocked');
      } else {
        onShowToast?.(err.response?.data?.error || 'Simulation failed', 'error');
      }
    } finally {
      setIsProcessing(false);
    }
  };

  const handleSimulateUnknown = () => {
    setRecognitionResult({
      status: 'unknown_face',
      message: 'Unknown face. No registered student matches this face. Please contact admin.',
      confidence: 42.1,
      attendance_marked: false,
    });
    onShowToast?.('Simulated unknown face detected', 'error', 'Unknown Person');
  };

  return (
    <div className="space-y-6">
      {/* Header bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-5 rounded-3xl bg-slate-900/80 border border-slate-800">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <h1 className="text-xl font-bold text-white tracking-tight">Live Face Recognition Engine</h1>
            <span className="flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 text-xs font-semibold">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></span>
              Live Camera
            </span>
          </div>
          <p className="text-xs text-slate-400">
            Real-time biometric capture with automatic anti-duplicate validation
          </p>
        </div>

        {/* Controls */}
        <div className="flex items-center gap-3">
          {/* Session Picker */}
          <div className="flex items-center gap-2">
            <span className="text-xs text-slate-400 hidden lg:inline">Target Session:</span>
            <select
              value={selectedSessionId}
              onChange={(e) => setSelectedSessionId(e.target.value)}
              className="bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-blue-500"
            >
              <option value="">General Attendance (No Session)</option>
              {sessions.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.status === 'active' ? '🟢 ' : ''}{s.name} ({s.course_code || 'General'})
                </option>
              ))}
            </select>
          </div>

          {/* Pause / Resume */}
          <button
            onClick={() => setIsScanning(!isScanning)}
            className={`px-3.5 py-2 rounded-xl text-xs font-semibold flex items-center gap-2 transition ${
              isScanning
                ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30 hover:bg-amber-500/30'
                : 'bg-emerald-600 text-white hover:bg-emerald-500'
            }`}
          >
            {isScanning ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            <span>{isScanning ? 'Pause Auto-Scan' : 'Resume Scan'}</span>
          </button>
        </div>
      </div>

      {/* Main Layout: Camera + Recognition HUD */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Camera Column (7 cols) */}
        <div className="lg:col-span-7 space-y-4">
          <div className="relative">
            <CameraFeed
              ref={cameraRef}
              isScanning={isScanning}
              showOverlay={true}
              boxes={boxes}
            />

            {/* Live Camera Overlays */}
            <div className="absolute top-4 left-4 flex items-center gap-2 px-3 py-1 rounded-xl bg-black/60 backdrop-blur-md border border-white/10 text-white text-xs font-mono">
              <Clock className="w-3.5 h-3.5 text-blue-400" />
              <span>{currentTime}</span>
            </div>

            <div className="absolute top-4 right-4 flex items-center gap-2 px-3 py-1 rounded-xl bg-black/60 backdrop-blur-md border border-white/10 text-white text-xs">
              <Radio className={`w-3.5 h-3.5 ${isProcessing ? 'text-amber-400 animate-spin' : 'text-emerald-400'}`} />
              <span className="text-[11px] font-medium">{isProcessing ? 'Extracting Vector...' : 'AI Ready'}</span>
            </div>
          </div>

          {/* Quick Trigger Button */}
          <div className="flex items-center justify-between p-3.5 rounded-2xl bg-slate-900/60 border border-slate-800">
            <div className="text-xs text-slate-400 flex items-center gap-2">
              <Zap className="w-4 h-4 text-blue-400" />
              <span>Auto-sampling every 2.5s when active.</span>
            </div>
            <button
              onClick={handleRecognizeFrame}
              disabled={isProcessing}
              className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold flex items-center gap-2 shadow-md shadow-blue-600/30 transition disabled:opacity-50"
            >
              <span>Scan Frame Now</span>
            </button>
          </div>
        </div>

        {/* Telemetry & Recognition Status Card (5 cols) */}
        <div className="lg:col-span-5 space-y-4">
          {/* Recognition Result HUD */}
          <div className="p-6 rounded-3xl bg-slate-900/90 border border-slate-800 shadow-xl flex flex-col justify-between min-h-[300px]">
            <div>
              <div className="flex items-center justify-between pb-3 mb-4 border-b border-slate-800">
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                  AI Recognition Telemetry
                </span>
                <span className="text-[10px] font-mono bg-blue-500/10 text-blue-400 px-2 py-0.5 rounded-full border border-blue-500/20">
                  Cosine Matcher
                </span>
              </div>

              {/* Status Display based on recognition state */}
              {recognitionResult ? (
                <div className="space-y-4 animate-in fade-in duration-300">
                  {/* RECOGNIZED */}
                  {recognitionResult.status === 'recognized' && (
                    <div className="p-4 rounded-2xl bg-emerald-950/40 border border-emerald-500/40">
                      <div className="flex items-center gap-2 text-emerald-400 font-bold text-sm mb-3">
                        <CheckCircle2 className="w-5 h-5" />
                        <span>Face Recognized ✓</span>
                      </div>
                      
                      <div className="space-y-1.5 text-xs">
                        <div className="flex justify-between">
                          <span className="text-slate-400">Student Name:</span>
                          <span className="font-bold text-white text-sm">{recognitionResult.student?.name}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-slate-400">Student ID:</span>
                          <span className="font-mono text-blue-400">{recognitionResult.student?.student_id}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-slate-400">Department:</span>
                          <span className="text-slate-300">{recognitionResult.student?.department}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-slate-400">Confidence Score:</span>
                          <span className="font-bold text-emerald-400">{recognitionResult.confidence}%</span>
                        </div>
                      </div>

                      <div className="mt-3 pt-3 border-t border-emerald-500/20 flex items-center justify-between text-xs">
                        <span className="text-emerald-300 font-semibold">✓ Attendance Marked</span>
                        <span className="text-[10px] text-emerald-400/80 bg-emerald-500/20 px-2 py-0.5 rounded-full">
                          Present
                        </span>
                      </div>
                    </div>
                  )}

                  {/* DUPLICATE ATTENDANCE */}
                  {recognitionResult.status === 'duplicate' && (
                    <div className="p-4 rounded-2xl bg-amber-950/40 border border-amber-500/40">
                      <div className="flex items-center gap-2 text-amber-400 font-bold text-sm mb-2">
                        <AlertTriangle className="w-5 h-5" />
                        <span>Attendance Already Recorded</span>
                      </div>
                      <p className="text-xs text-amber-200/90 leading-relaxed mb-3">
                        {recognitionResult.student?.name} ({recognitionResult.student?.student_id}) has already been marked present for this session.
                      </p>
                      <div className="p-2.5 rounded-xl bg-amber-950/60 border border-amber-500/20 text-[11px] text-amber-300">
                        🛡️ Anti-Duplicate rule enforced at database constraint level. No duplicate record created.
                      </div>
                    </div>
                  )}

                  {/* UNKNOWN FACE */}
                  {recognitionResult.status === 'unknown_face' && (
                    <div className="p-4 rounded-2xl bg-rose-950/40 border border-rose-500/40">
                      <div className="flex items-center gap-2 text-rose-400 font-bold text-sm mb-2">
                        <UserX className="w-5 h-5" />
                        <span>Unknown Face Detected</span>
                      </div>
                      <p className="text-xs text-rose-200 leading-relaxed">
                        No registered student matches this face embedding. Please register with the administrator.
                      </p>
                      <div className="mt-2 text-[10px] text-rose-400/80">
                        Biometric similarity below verification threshold (0.68).
                      </div>
                    </div>
                  )}

                  {/* MULTIPLE FACES */}
                  {recognitionResult.status === 'multiple_faces' && (
                    <div className="p-4 rounded-2xl bg-amber-950/40 border border-amber-500/40">
                      <div className="flex items-center gap-2 text-amber-400 font-bold text-sm mb-2">
                        <Users className="w-5 h-5" />
                        <span>Multiple Faces Detected</span>
                      </div>
                      <p className="text-xs text-amber-200 leading-relaxed">
                        Please ensure only one person is in front of the camera for verified attendance recording.
                      </p>
                    </div>
                  )}

                  {/* NO FACE */}
                  {recognitionResult.status === 'no_face' && (
                    <div className="p-4 rounded-2xl bg-slate-800/40 border border-slate-700/60 text-center">
                      <p className="text-xs text-slate-400">Position your face inside the camera target reticle.</p>
                    </div>
                  )}
                </div>
              ) : (
                <div className="flex flex-col items-center justify-center py-10 text-center text-slate-500 space-y-2">
                  <Scan className="w-10 h-10 text-slate-600 animate-pulse" />
                  <p className="text-xs font-medium">Camera scanning for facial biometrics...</p>
                </div>
              )}
            </div>

            {/* Privacy Compliance Footnote */}
            <div className="pt-4 border-t border-slate-800 text-[11px] text-slate-400 flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-blue-400 shrink-0" />
              <span>Embeddings validated via normalized 128-d cosine vectors.</span>
            </div>
          </div>

          {/* Hackathon Demo Simulation Box */}
          <div className="p-4 rounded-3xl bg-slate-900/60 border border-slate-800">
            <div className="flex items-center gap-1.5 mb-2.5 text-xs font-semibold text-amber-300">
              <Sparkles className="w-3.5 h-3.5 text-amber-400" />
              <span>Hackathon Presentation Quick Controls</span>
            </div>
            <p className="text-[11px] text-slate-400 mb-3">
              Trigger instant recognition tests to showcase anti-duplicate and match logic:
            </p>
            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={() => handleSimulateStudent('STU101', 'Rahul Sharma', 'Computer Science')}
                className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-left border border-slate-700 text-xs transition"
              >
                <div className="font-semibold text-white">Rahul Sharma</div>
                <div className="text-[10px] text-slate-400">STU101 (Test Match)</div>
              </button>
              <button
                onClick={() => handleSimulateStudent('STU102', 'Priya Patel', 'Computer Science')}
                className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-left border border-slate-700 text-xs transition"
              >
                <div className="font-semibold text-white">Priya Patel</div>
                <div className="text-[10px] text-slate-400">STU102 (Test Match)</div>
              </button>
              <button
                onClick={() => handleSimulateStudent('STU103', 'Aarav Gupta', 'Information Technology')}
                className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-left border border-slate-700 text-xs transition"
              >
                <div className="font-semibold text-white">Aarav Gupta</div>
                <div className="text-[10px] text-slate-400">STU103 (Test Match)</div>
              </button>
              <button
                onClick={handleSimulateUnknown}
                className="p-2 rounded-xl bg-rose-950/40 hover:bg-rose-950/60 text-left border border-rose-500/30 text-xs transition text-rose-300"
              >
                <div className="font-semibold">Unknown Face</div>
                <div className="text-[10px] text-rose-400">Test Rejection Flow</div>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Recent Activity Log from this live session */}
      {recentMarks.length > 0 && (
        <div className="p-5 rounded-3xl bg-slate-900/80 border border-slate-800">
          <h3 className="text-xs font-semibold text-slate-300 uppercase tracking-wider mb-3">
            Recently Recorded in this Live Session
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {recentMarks.map((rec, idx) => (
              <div key={idx} className="p-3 rounded-xl bg-slate-950 border border-slate-800 text-xs flex items-center justify-between">
                <div>
                  <div className="font-bold text-white">{rec.student_name || rec.student_id}</div>
                  <div className="text-[10px] text-slate-400">{rec.department || rec.course} • {rec.time}</div>
                </div>
                <span className="px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-400 text-[10px] font-bold">
                  {rec.confidence || 96}%
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
