import React, { useState, useEffect } from 'react';
import { studentsAPI } from '../services/api';
import { 
  User, 
  Calendar as CalendarIcon, 
  Clock, 
  CheckCircle2, 
  XCircle, 
  AlertCircle, 
  Percent, 
  ArrowLeft,
  ShieldCheck,
  Award
} from 'lucide-react';

export const StudentProfile = ({ studentId, onBack }) => {
  const [profileData, setProfileData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (studentId) {
      loadProfile(studentId);
    }
  }, [studentId]);

  const loadProfile = async (id) => {
    setLoading(true);
    try {
      const res = await studentsAPI.getById(id);
      if (res.data.success) {
        setProfileData(res.data.data);
      }
    } catch (err) {
      console.error("Failed to load student profile:", err);
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh]">
        <div className="w-10 h-10 border-2 border-blue-500 border-t-transparent rounded-full animate-spin mb-3" />
        <p className="text-xs text-slate-400">Loading student attendance profile...</p>
      </div>
    );
  }

  if (!profileData) {
    return (
      <div className="p-8 text-center bg-slate-900/60 rounded-3xl border border-slate-800">
        <p className="text-sm text-slate-400">Student record not found.</p>
        <button
          onClick={onBack}
          className="mt-4 px-4 py-2 rounded-xl bg-slate-800 text-xs text-slate-200"
        >
          Return to Directory
        </button>
      </div>
    );
  }

  const { student, metrics, history, calendar_map } = profileData;

  // Generate 30-day interactive attendance calendar
  const generateCalendarDays = () => {
    const days = [];
    const today = new Date();
    for (let i = 29; i >= 0; i--) {
      const d = new Date();
      d.setDate(today.getDate() - i);
      const dateStr = d.toISOString().split('T')[0];
      const status = calendar_map?.[dateStr] || null;
      days.push({
        date: dateStr,
        dayNumber: d.getDate(),
        dayName: d.toLocaleDateString('en-US', { weekday: 'short' }),
        status: status,
      });
    }
    return days;
  };

  const calendarDays = generateCalendarDays();

  return (
    <div className="space-y-6">
      {/* Top back button & title */}
      <div className="flex items-center gap-3">
        {onBack && (
          <button
            onClick={onBack}
            className="p-2 rounded-xl bg-slate-900 border border-slate-800 hover:bg-slate-800 text-slate-300 transition"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
        )}
        <div>
          <h1 className="text-xl font-bold text-white tracking-tight">Student Attendance Profile</h1>
          <p className="text-xs text-slate-400">Biometric identity record and longitudinal attendance records</p>
        </div>
      </div>

      {/* Profile Header Card */}
      <div className="p-6 rounded-3xl bg-slate-900/80 border border-slate-800 shadow-xl flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div className="flex items-center gap-4">
          <div className="w-16 h-16 rounded-2xl bg-gradient-to-tr from-blue-600 to-indigo-600 flex items-center justify-center text-white text-2xl font-bold shadow-lg shadow-blue-500/20">
            {student.name.charAt(0)}
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-xl font-bold text-white">{student.name}</h2>
              <span className="font-mono text-xs text-blue-400 bg-blue-500/10 px-2 py-0.5 rounded-full border border-blue-500/20">
                {student.student_id}
              </span>
            </div>
            <div className="text-xs text-slate-400 mt-1">
              {student.course} • {student.department} • Semester {student.semester} ({student.section})
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5 font-mono">
              {student.email} {student.phone && `• ${student.phone}`}
            </div>
          </div>
        </div>

        {/* Attendance Percentage Badge */}
        <div className="p-4 rounded-2xl bg-slate-950 border border-slate-800 flex items-center gap-4 min-w-[220px]">
          <div className="relative flex items-center justify-center">
            <Percent className="w-8 h-8 text-blue-400" />
          </div>
          <div>
            <div className="text-2xl font-black text-white">{metrics.percentage}%</div>
            <div className="text-[11px] text-slate-400">Cumulative Attendance</div>
            <span
              className={`text-[10px] font-bold px-1.5 py-0.2 rounded ${
                metrics.percentage >= 75
                  ? 'bg-emerald-500/20 text-emerald-400'
                  : 'bg-rose-500/20 text-rose-400'
              }`}
            >
              {metrics.percentage >= 75 ? 'Good Standing' : 'Attendance Shortage Warning'}
            </span>
          </div>
        </div>
      </div>

      {/* Metrics Row */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <div className="p-4 rounded-2xl bg-slate-900/60 border border-slate-800">
          <span className="text-[11px] text-slate-400">Total Classes Held</span>
          <div className="text-xl font-bold text-white mt-1">{metrics.total_classes}</div>
        </div>
        <div className="p-4 rounded-2xl bg-slate-900/60 border border-slate-800">
          <span className="text-[11px] text-emerald-400">Present Sessions</span>
          <div className="text-xl font-bold text-emerald-400 mt-1">{metrics.present}</div>
        </div>
        <div className="p-4 rounded-2xl bg-slate-900/60 border border-slate-800">
          <span className="text-[11px] text-amber-400">Late Arrivals</span>
          <div className="text-xl font-bold text-amber-400 mt-1">{metrics.late}</div>
        </div>
        <div className="p-4 rounded-2xl bg-slate-900/60 border border-slate-800">
          <span className="text-[11px] text-rose-400">Absences</span>
          <div className="text-xl font-bold text-rose-400 mt-1">{metrics.absent}</div>
        </div>
      </div>

      {/* Attendance Calendar (Past 30 Days) */}
      <div className="p-6 rounded-3xl bg-slate-900/80 border border-slate-800">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h3 className="text-sm font-semibold text-white flex items-center gap-2">
              <CalendarIcon className="w-4 h-4 text-blue-400" />
              <span>30-Day Attendance Calendar</span>
            </h3>
            <p className="text-[11px] text-slate-400">Daily verification status history</p>
          </div>

          <div className="flex items-center gap-3 text-[11px] text-slate-400">
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded bg-emerald-500"></span> Present
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded bg-amber-500"></span> Late
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded bg-slate-800 border border-slate-700"></span> Absent / Off
            </span>
          </div>
        </div>

        {/* Days Grid */}
        <div className="grid grid-cols-5 sm:grid-cols-10 gap-2">
          {calendarDays.map((d, idx) => (
            <div
              key={idx}
              className={`p-2 rounded-xl text-center border transition ${
                d.status === 'present'
                  ? 'bg-emerald-950/50 border-emerald-500/40 text-emerald-300'
                  : d.status === 'late'
                  ? 'bg-amber-950/50 border-amber-500/40 text-amber-300'
                  : 'bg-slate-950/60 border-slate-800/80 text-slate-500'
              }`}
            >
              <div className="text-[10px] text-slate-400">{d.dayName}</div>
              <div className="text-sm font-bold text-white my-0.5">{d.dayNumber}</div>
              <div className="text-[10px] font-semibold">
                {d.status === 'present' ? '✓' : d.status === 'late' ? '⏰' : '—'}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Detailed History Table */}
      <div className="p-6 rounded-3xl bg-slate-900/80 border border-slate-800">
        <h3 className="text-sm font-semibold text-white mb-4">Verification Audit Log</h3>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-slate-300">
            <thead className="bg-slate-950/70 text-[11px] uppercase tracking-wider text-slate-400 border-b border-slate-800">
              <tr>
                <th className="py-3 px-4">Date</th>
                <th className="py-3 px-4">Time</th>
                <th className="py-3 px-4">Session</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4">Confidence</th>
                <th className="py-3 px-4">Verification Method</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {history.length === 0 ? (
                <tr>
                  <td colSpan="6" className="text-center py-8 text-slate-400">
                    No attendance records logged yet for this student.
                  </td>
                </tr>
              ) : (
                history.map((h) => (
                  <tr key={h.id} className="hover:bg-slate-800/30 transition">
                    <td className="py-3 px-4 font-mono">{h.date}</td>
                    <td className="py-3 px-4 font-mono text-slate-400">{h.time}</td>
                    <td className="py-3 px-4 text-white font-medium">{h.session_name}</td>
                    <td className="py-3 px-4">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase ${
                          h.status === 'present'
                            ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                            : h.status === 'late'
                            ? 'bg-amber-500/20 text-amber-400 border border-amber-500/30'
                            : 'bg-rose-500/20 text-rose-400 border border-rose-500/30'
                        }`}
                      >
                        {h.status}
                      </span>
                    </td>
                    <td className="py-3 px-4 font-mono font-bold text-blue-400">
                      {h.confidence ? `${h.confidence}%` : 'N/A'}
                    </td>
                    <td className="py-3 px-4 text-slate-400 flex items-center gap-1.5">
                      <ShieldCheck className="w-3.5 h-3.5 text-blue-400" />
                      <span>{h.verification_method || 'face_recognition'}</span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
