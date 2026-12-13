import React, { useState, useRef, useEffect } from 'react';
import { CameraFeed } from '../components/CameraFeed';
import { studentsAPI, facesAPI } from '../services/api';
import { 
  UserPlus, 
  Camera, 
  CheckCircle2, 
  AlertCircle, 
  ShieldCheck, 
  RefreshCw, 
  Layers, 
  Sparkles,
  Info
} from 'lucide-react';

export const FaceRegistration = ({ onShowToast, onRegistrationComplete }) => {
  const cameraRef = useRef(null);

  // Form State
  const [formData, setFormData] = useState({
    student_id: '',
    name: '',
    email: '',
    phone: '',
    department: 'Computer Science',
    course: 'B.Tech Computer Science',
    semester: 6,
    section: 'A',
    academic_year: '2023-2027',
    consent_given: true,
  });

  const [existingStudents, setExistingStudents] = useState([]);
  const [selectedExistingId, setSelectedExistingId] = useState('');
  const [mode, setMode] = useState('new'); // 'new' or 'existing'
  
  // Biometric Capture Workflow
  const [isCapturing, setIsCapturing] = useState(false);
  const [capturedFrames, setCapturedFrames] = useState([]);
  const [captureSteps, setCaptureSteps] = useState([
    { label: 'Face detected', completed: false },
    { label: 'Face centered', completed: false },
    { label: 'Multiple samples captured (3 frames)', completed: false },
    { label: 'Face registration completed', completed: false },
  ]);
  const [errorMsg, setErrorMsg] = useState('');
  const [successInfo, setSuccessInfo] = useState(null);

  // Load students for existing student face re-registration
  useEffect(() => {
    loadStudents();
  }, []);

  const loadStudents = async () => {
    try {
      const res = await studentsAPI.getAll();
      if (res.data.success) {
        setExistingStudents(res.data.students);
      }
    } catch (err) {
      console.error("Failed to load students:", err);
    }
  };

  const handleChange = (e) => {
    const { name, value, type, checked } = e.target;
    setFormData((prev) => ({
      ...prev,
      [name]: type === 'checkbox' ? checked : value,
    }));
  };

  // Track whether new student was already created in database to prevent 409 on retry
  const [createdStudentId, setCreatedStudentId] = useState(null);
  const [captureProgress, setCaptureProgress] = useState('');

  // Automated Multi-Frame Capture Sequence
  const handleStartCaptureSequence = async () => {
    setErrorMsg('');
    setSuccessInfo(null);
    setCaptureProgress('');

    const targetStudentId = mode === 'new' 
      ? (createdStudentId || formData.student_id.trim().toUpperCase())
      : selectedExistingId;

    if (!targetStudentId) {
      const err = 'Please enter or select a Student ID first.';
      setErrorMsg(err);
      onShowToast?.(err, 'error', 'Validation Error');
      return;
    }

    if (!formData.consent_given) {
      const err = 'Mandatory privacy consent checkbox must be accepted.';
      setErrorMsg(err);
      onShowToast?.(err, 'warning', 'Consent Required');
      return;
    }

    // Check Camera Ready
    if (!cameraRef.current || !cameraRef.current.isReady) {
      const err = 'Camera is not ready. Please verify webcam permissions and ensure the camera preview is visible.';
      setErrorMsg(err);
      onShowToast?.(err, 'error', 'Camera Error');
      return;
    }

    setIsCapturing(true);
    setCaptureSteps([
      { label: 'Face detected', completed: false },
      { label: 'Face centered', completed: false },
      { label: 'Multiple samples captured (3 frames)', completed: false },
      { label: 'Face registration completed', completed: false },
    ]);

    // Step 1: Create student in database if in 'new' mode and not yet created
    let activeStudentId = targetStudentId;
    if (mode === 'new' && !createdStudentId) {
      try {
        setCaptureProgress('Creating student record...');
        const createRes = await studentsAPI.create(formData);
        if (createRes.data.success) {
          activeStudentId = createRes.data.student.student_id;
          setCreatedStudentId(activeStudentId);
          await loadStudents();
        }
      } catch (err) {
        setIsCapturing(false);
        setCaptureProgress('');
        const errorText = err.response?.data?.error || 'Failed to create student profile.';
        
        // Handle 409 Conflict cleanly
        if (err.response?.status === 409) {
          setErrorMsg(errorText);
          onShowToast?.(errorText, 'error', 'Registration Conflict (409)');
          // If the student already exists, switch to existing student mode so user can register face
          if (err.response?.data?.code === 'STUDENT_ID_EXISTS' || errorText.toLowerCase().includes('student id')) {
            setCreatedStudentId(formData.student_id.trim().toUpperCase());
            setSelectedExistingId(formData.student_id.trim().toUpperCase());
            onShowToast?.(`Student ${formData.student_id} exists. You can now register their face directly.`, 'info', 'Existing Student Found');
          }
          return;
        } else {
          setErrorMsg(errorText);
          onShowToast?.(errorText, 'error', 'Creation Error');
          return;
        }
      }
    }

    // Step 2: Capture 3 high-quality frames with delay
    const frames = [];
    try {
      for (let i = 1; i <= 3; i++) {
        setCaptureProgress(`Capturing frame sample ${i} of 3 (hold face steady)...`);
        await new Promise((r) => setTimeout(r, 650));
        const frame = cameraRef.current.captureFrame();
        if (!frame) {
          throw new Error(`Failed to capture camera frame sample ${i}. Please check camera feed.`);
        }
        frames.push(frame);
      }

      setCapturedFrames(frames);
      setCaptureProgress('Processing facial biometrics on server...');

      // Step 3: Send captured frames to backend for verification and embedding extraction
      const regRes = await facesAPI.register({
        student_id: activeStudentId,
        frames: frames,
        consent_confirmed: true,
      });

      if (regRes.data.success) {
        // Backend confirmed face detection, centering, sampling, and embedding storage
        setCaptureSteps([
          { label: 'Face detected ✓', completed: true },
          { label: 'Face centered ✓', completed: true },
          { label: 'Multiple samples captured ✓', completed: true },
          { label: 'Face registration completed ✓', completed: true },
        ]);
        setSuccessInfo({
          student_id: activeStudentId,
          sample_count: frames.length,
          message: regRes.data.message,
        });
        setCaptureProgress('');
        onShowToast?.(regRes.data.message, 'success', 'Face Enrolled ✓');
        await loadStudents();
        onRegistrationComplete?.();
      }
    } catch (err) {
      setCaptureProgress('');
      const serverErr = err.response?.data?.error || err.message || 'Face registration failed.';
      setErrorMsg(serverErr);
      onShowToast?.(serverErr, 'error', 'Face Verification Error');
      // Reset steps to indicate failure so user is not misled
      setCaptureSteps([
        { label: 'Face detected', completed: false },
        { label: 'Face centered', completed: false },
        { label: 'Multiple samples captured (3 frames)', completed: false },
        { label: 'Face registration completed', completed: false },
      ]);
    } finally {
      setIsCapturing(false);
    }
  };

  const handleReset = () => {
    setCapturedFrames([]);
    setErrorMsg('');
    setSuccessInfo(null);
    setCreatedStudentId(null);
    setCaptureProgress('');
    setCaptureSteps([
      { label: 'Face detected', completed: false },
      { label: 'Face centered', completed: false },
      { label: 'Multiple samples captured (3 frames)', completed: false },
      { label: 'Face registration completed', completed: false },
    ]);
  };

  return (
    <div className="space-y-6">
      {/* Title Header */}
      <div className="p-6 rounded-3xl bg-slate-900/80 border border-slate-800">
        <div className="flex items-center gap-2 mb-1">
          <h1 className="text-xl font-bold text-white tracking-tight">Student & Biometric Registration</h1>
          <span className="text-[10px] font-semibold uppercase px-2 py-0.5 rounded-full bg-blue-500/10 text-blue-400 border border-blue-500/20">
            Privacy-Preserving
          </span>
        </div>
        <p className="text-xs text-slate-400">
          Enroll student profiles and extract 128-dimensional biometric embeddings using multi-frame sampling.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Column: Student Details Form (5 cols) */}
        <div className="lg:col-span-5 space-y-4">
          <div className="p-6 rounded-3xl bg-slate-900/90 border border-slate-800 shadow-xl">
            {/* Mode Selector */}
            <div className="flex p-1 bg-slate-950 rounded-xl mb-5 border border-slate-800">
              <button
                type="button"
                onClick={() => setMode('new')}
                className={`flex-1 py-1.5 text-xs font-semibold rounded-lg transition ${
                  mode === 'new' ? 'bg-blue-600 text-white shadow-sm' : 'text-slate-400 hover:text-white'
                }`}
              >
                Register New Student
              </button>
              <button
                type="button"
                onClick={() => setMode('existing')}
                className={`flex-1 py-1.5 text-xs font-semibold rounded-lg transition ${
                  mode === 'existing' ? 'bg-blue-600 text-white shadow-sm' : 'text-slate-400 hover:text-white'
                }`}
              >
                Re-enroll Existing Student
              </button>
            </div>

            {mode === 'existing' ? (
              <div className="space-y-4">
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1.5">
                    Select Enrolled Student
                  </label>
                  <select
                    value={selectedExistingId}
                    onChange={(e) => setSelectedExistingId(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2.5 text-xs text-white focus:outline-none focus:border-blue-500"
                  >
                    <option value="">-- Choose a student --</option>
                    {existingStudents.map((s) => (
                      <option key={s.student_id} value={s.student_id}>
                        {s.name} ({s.student_id}) - {s.department}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1">Student ID *</label>
                    <input
                      type="text"
                      name="student_id"
                      placeholder="e.g. STU107"
                      value={formData.student_id}
                      onChange={handleChange}
                      className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white uppercase focus:outline-none focus:border-blue-500"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1">Full Name *</label>
                    <input
                      type="text"
                      name="name"
                      placeholder="e.g. Rohan Mehta"
                      value={formData.name}
                      onChange={handleChange}
                      className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-blue-500"
                      required
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1">Email *</label>
                    <input
                      type="email"
                      name="email"
                      placeholder="rohan@college.edu"
                      value={formData.email}
                      onChange={handleChange}
                      className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-blue-500"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1">Phone</label>
                    <input
                      type="tel"
                      name="phone"
                      placeholder="+91 98765 00000"
                      value={formData.phone}
                      onChange={handleChange}
                      className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-blue-500"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1">Department *</label>
                    <select
                      name="department"
                      value={formData.department}
                      onChange={handleChange}
                      className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-blue-500"
                    >
                      <option value="Computer Science">Computer Science</option>
                      <option value="Information Technology">Information Technology</option>
                      <option value="Electronics & Comm.">Electronics & Comm.</option>
                      <option value="Artificial Intelligence">Artificial Intelligence</option>
                      <option value="Mechanical Eng.">Mechanical Eng.</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1">Course *</label>
                    <input
                      type="text"
                      name="course"
                      value={formData.course}
                      onChange={handleChange}
                      className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-blue-500"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1">Semester</label>
                    <input
                      type="number"
                      name="semester"
                      value={formData.semester}
                      onChange={handleChange}
                      min="1"
                      max="8"
                      className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-blue-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1">Section</label>
                    <input
                      type="text"
                      name="section"
                      value={formData.section}
                      onChange={handleChange}
                      className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white uppercase focus:outline-none focus:border-blue-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1">Year</label>
                    <input
                      type="text"
                      name="academic_year"
                      value={formData.academic_year}
                      onChange={handleChange}
                      className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-blue-500"
                    />
                  </div>
                </div>
              </div>
            )}

            {/* Privacy Consent Box (Requirement 19) */}
            <div className="mt-5 p-3.5 rounded-2xl bg-blue-950/30 border border-blue-500/20 text-xs">
              <div className="flex items-start gap-2.5">
                <input
                  type="checkbox"
                  id="consent"
                  name="consent_given"
                  checked={formData.consent_given}
                  onChange={handleChange}
                  className="mt-0.5 rounded border-slate-700 text-blue-600 focus:ring-blue-500 bg-slate-900"
                />
                <label htmlFor="consent" className="text-slate-300 text-[11px] leading-relaxed cursor-pointer">
                  <span className="font-semibold text-blue-300 block mb-0.5">Biometric Consent & Privacy Notice</span>
                  Student provides informed consent to generate and securely store mathematical face embeddings for attendance verification. Raw imagery is discarded; embeddings cannot be reversed to recreate photos.
                </label>
              </div>
            </div>
          </div>
        </div>

        {/* Right Column: Webcam Capture & Validation Pipeline (7 cols) */}
        <div className="lg:col-span-7 space-y-4">
          <CameraFeed ref={cameraRef} isScanning={isCapturing} />

          {/* Validation Steps Pipeline Display */}
          <div className="p-5 rounded-3xl bg-slate-900/90 border border-slate-800">
            <h4 className="text-xs font-semibold text-slate-300 uppercase tracking-wider mb-3">
              Biometric Registration Checklist
            </h4>

            <div className="grid grid-cols-2 gap-2 mb-4 font-mono text-xs">
              {captureSteps.map((step, idx) => (
                <div
                  key={idx}
                  className={`p-2.5 rounded-xl border flex items-center gap-2 transition ${
                    step.completed
                      ? 'bg-emerald-950/40 border-emerald-500/40 text-emerald-300'
                      : 'bg-slate-950 border-slate-800 text-slate-400'
                  }`}
                >
                  <CheckCircle2 className={`w-4 h-4 shrink-0 ${step.completed ? 'text-emerald-400' : 'text-slate-600'}`} />
                  <span className="text-[11px]">{step.label}</span>
                </div>
              ))}
            </div>

            {errorMsg && (
              <div className="mb-4 p-3 rounded-xl bg-rose-950/60 border border-rose-500/40 text-xs text-rose-300 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 text-rose-400" />
                <span>{errorMsg}</span>
              </div>
            )}

            {successInfo && (
              <div className="mb-4 p-3.5 rounded-xl bg-emerald-950/60 border border-emerald-500/40 text-xs text-emerald-300 space-y-1">
                <div className="font-bold flex items-center gap-1.5 text-sm">
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Face Registration Completed ✓</span>
                </div>
                <p className="text-[11px] text-emerald-200">
                  {successInfo.message} ({successInfo.sample_count} multi-angle biometric vectors averaged and stored).
                </p>
              </div>
            )}

            {captureProgress && (
              <div className="mb-4 p-3 rounded-xl bg-blue-950/50 border border-blue-500/30 text-xs text-blue-300 flex items-center gap-2 animate-pulse">
                <RefreshCw className="w-4 h-4 animate-spin text-blue-400 shrink-0" />
                <span>{captureProgress}</span>
              </div>
            )}

            {/* Action Buttons */}
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={handleStartCaptureSequence}
                disabled={isCapturing}
                className="flex-1 py-3 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-semibold text-xs flex items-center justify-center gap-2 shadow-lg shadow-blue-600/30 transition disabled:opacity-50"
              >
                {isCapturing ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin" />
                    <span>Processing Facial Biometrics...</span>
                  </>
                ) : (
                  <>
                    <Camera className="w-4 h-4" />
                    <span>Capture Face & Enroll Student</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={handleReset}
                className="px-4 py-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold transition"
              >
                Reset
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
