import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { studentAttendanceAPI, attendanceAPI } from '../services/api';
import { 
  GraduationCap, 
  Calendar, 
  Clock, 
  CheckCircle2, 
  Percent, 
  ShieldCheck, 
  BookOpen, 
  AlertCircle,
  Scan,
  Filter,
  RefreshCw,
  Search,
  X
} from 'lucide-react';

export const StudentPortal = ({ onNavigate }) => {
  const { user } = useAuth();
  const [studentData, setStudentData] = useState(null);
  const [statusData, setStatusData] = useState(null);
  const [loading, setLoading] = useState(true);

  // History Filter State
  const [dateFilter, setDateFilter] = useState('');
  const [monthFilter, setMonthFilter] = useState('');
  const [sessionFilter, setSessionFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  // Live Clock
  const [currentTime, setCurrentTime] = useState(new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', second: '2-digit' }));

  useEffect(() => {
    const timer = setInterval(() => {
      setCurrentTime(new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', second: '2-digit' }));
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    loadPortalData();
  }, [user]);

  const loadPortalData = async () => {
    setLoading(true);
    try {
      const [resStatus, resDetails] = await Promise.all([
        studentAttendanceAPI.getStatus(),
        user?.student_id ? attendanceAPI.getByStudent(user.student_id) : Promise.resolve({ data: { success: false } })
      ]);

      if (resStatus.data.success) {
        setStatusData(resStatus.data);
      }
      if (resDetails.data?.success) {
        setStudentData(resDetails.data.data);
      }
    } catch (err) {
      console.error("Failed to load student portal data:", err);
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh]">
        <div className="w-10 h-10 border-2 border-blue-500 border-t-transparent rounded-full animate-spin mb-3" />
        <p className="text-xs text-slate-400">Loading student attendance portal...</p>
      </div>
    );
  }

  const student = studentData?.student || statusData?.student;
  const metrics = studentData?.metrics || statusData?.summary || { total_classes: 0, present: 0, late: 0, absent: 0, percentage: 0 };
  const history = studentData?.history || [];
  const calendar_map = studentData?.calendar_map || {};

  // Filter history records
  const filteredHistory = history.filter((item) => {
    if (dateFilter && item.date !== dateFilter) return false;
    if (monthFilter && !item.date.startsWith(monthFilter)) return false;
    if (sessionFilter && !item.session_name.toLowerCase().includes(sessionFilter.toLowerCase())) return false;
    if (statusFilter && item.status.toLowerCase() !== statusFilter.toLowerCase()) return false;
    return true;
  });

  // 30-day interactive calendar
  const calendarDays = [];
  const today = new Date();
  for (let i = 29; i >= 0; i--) {
    const d = new Date();
    d.setDate(today.getDate() - i);
    const dateStr = d.toISOString().split('T')[0];
    calendarDays.push({
      date: dateStr,
      dayNumber: d.getDate(),
      dayName: d.toLocaleDateString('en-US', { weekday: 'short' }),
      status: calendar_map?.[dateStr] || null,
    });
  }

  const currentDateFormatted = new Date().toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'short', day: 'numeric' });
  const activeSession = statusData?.active_session;
  const isAlreadyMarked = statusData?.already_marked;
  const todayRecord = statusData?.attendance_record;

  return (
    <div className="space-y-6">
      {/* 1. STUDENT WELCOME BANNER */}
      <div className="p-6 rounded-3xl bg-gradient-to-r from-blue-950/40 via-slate-900 to-indigo-950/40 border border-slate-800 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="w-14 h-14 rounded-2xl bg-gradient-to-tr from-blue-600 to-indigo-600 flex items-center justify-center text-white text-xl font-bold shadow-lg shadow-blue-500/20">
            <GraduationCap className="w-8 h-8" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl font-bold text-white">{student?.name || user?.username}</h1>
              <span className="font-mono text-xs text-blue-400 bg-blue-500/10 px-2 py-0.5 rounded-full border border-blue-500/20">
                {student?.student_id || user?.student_id}
              </span>
            </div>
            <p className="text-xs text-slate-400 mt-0.5">
              {student?.course} • {student?.department} • Semester {student?.semester} ({student?.section})
            </p>
          </div>
        </div>

        {/* Overall Percentage Badge */}
        <div className="p-4 rounded-2xl bg-slate-950/80 border border-slate-800 flex items-center gap-4 min-w-[200px]">
          <Percent className="w-8 h-8 text-blue-400" />
          <div>
            <div className="text-2xl font-black text-white">{metrics.percentage}%</div>
            <div className="text-[11px] text-slate-400">Total Attendance</div>
            <span
              className={`text-[10px] font-bold px-1.5 py-0.2 rounded ${
                metrics.percentage >= 75
                  ? 'bg-emerald-500/20 text-emerald-400'
                  : 'bg-rose-500/20 text-rose-400'
              }`}
            >
              {metrics.percentage >= 75 ? 'Criteria Satisfied' : 'Attendance Shortage Warning'}
            </span>
          </div>
        </div>
      </div>

      {/* 2. PROMINENT TODAY'S ATTENDANCE CARD */}
      <div className="p-6 rounded-3xl bg-slate-900 border border-slate-800 shadow-xl relative overflow-hidden">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-blue-400 uppercase tracking-wider">
              <Clock className="w-4 h-4" />
              <span>Today's Attendance • {currentDateFormatted} ({currentTime})</span>
            </div>

            {activeSession ? (
              <div>
                <h2 className="text-xl font-bold text-white flex items-center gap-2">
                  <span>{activeSession.name}</span>
                  {activeSession.course_code && (
                    <span className="text-xs font-mono font-normal text-slate-400">({activeSession.course_code})</span>
                  )}
                </h2>
                <p className="text-xs text-slate-400 font-mono mt-0.5">
                  Scheduled: {activeSession.start_time} - {activeSession.end_time} • Grace: {activeSession.late_threshold_minutes} min
                </p>
              </div>
            ) : (
              <div>
                <h2 className="text-base font-bold text-slate-300">No active attendance session</h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  Please wait for your instructor to start the attendance session.
                </p>
              </div>
            )}
          </div>

          {/* Attendance Action or Confirmation Status */}
          <div className="flex items-center gap-4">
            {isAlreadyMarked ? (
              <div className="p-4 rounded-2xl bg-emerald-950/40 border border-emerald-500/30 flex items-center gap-4">
                <div className="w-10 h-10 rounded-xl bg-emerald-500/20 text-emerald-400 flex items-center justify-center">
                  <CheckCircle2 className="w-6 h-6" />
                </div>
                <div>
                  <div className="text-sm font-bold text-emerald-400 flex items-center gap-1.5">
                    <span>✓ Attendance Marked</span>
                  </div>
                  <div className="text-xs text-slate-300 font-mono mt-0.5">
                    Time: <strong className="text-white">{todayRecord?.time || statusData?.current_time}</strong> • Status: <strong className="text-emerald-400 uppercase">{todayRecord?.status || 'Present'}</strong>
                  </div>
                </div>
              </div>
            ) : activeSession ? (
              <div className="flex items-center gap-4">
                <div className="text-right hidden sm:block">
                  <span className="text-xs font-semibold text-amber-400 block">Status: Not Marked</span>
                  <span className="text-[11px] text-slate-400">Webcam verification required</span>
                </div>
                <button
                  onClick={() => onNavigate?.('student-attendance')}
                  className="py-3 px-6 rounded-2xl bg-blue-600 hover:bg-blue-500 text-white font-bold text-sm shadow-xl shadow-blue-600/30 flex items-center gap-2.5 transition transform hover:-translate-y-0.5"
                >
                  <Scan className="w-5 h-5" />
                  <span>Mark Attendance</span>
                </button>
              </div>
            ) : (
              <div className="p-3 px-4 rounded-xl bg-slate-950/70 border border-slate-800 text-xs text-slate-400 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-amber-400 shrink-0" />
                <span>Waiting for active session...</span>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* 3. ATTENDANCE METRICS ROW */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <div className="p-4 rounded-2xl bg-slate-900/60 border border-slate-800">
          <span className="text-[11px] text-slate-400">Total Classes</span>
          <div className="text-xl font-bold text-white mt-1">{metrics.total_classes}</div>
        </div>
        <div className="p-4 rounded-2xl bg-slate-900/60 border border-slate-800">
          <span className="text-[11px] text-emerald-400">Present</span>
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

      {/* 4. 30-DAY ATTENDANCE CALENDAR */}
      <div className="p-6 rounded-3xl bg-slate-900/80 border border-slate-800">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h3 className="text-sm font-semibold text-white flex items-center gap-2">
              <Calendar className="w-4 h-4 text-blue-400" />
              <span>30-Day Attendance Calendar</span>
            </h3>
            <p className="text-[11px] text-slate-400">Your presence verification log</p>
          </div>

          <div className="flex items-center gap-3 text-[11px] text-slate-400">
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded bg-emerald-500"></span> Present
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded bg-amber-500"></span> Late
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded bg-slate-800 border border-slate-700"></span> Absent
            </span>
          </div>
        </div>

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

      {/* 5. STUDENT ATTENDANCE HISTORY WITH FILTERS */}
      <div className="p-6 rounded-3xl bg-slate-900/80 border border-slate-800 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-white flex items-center gap-2">
              <BookOpen className="w-4 h-4 text-blue-400" />
              <span>Attendance History</span>
            </h3>
            <p className="text-[11px] text-slate-400">Complete audit trail of all recorded classes</p>
          </div>

          {/* Reset Filters Shortcut */}
          {(dateFilter || monthFilter || sessionFilter || statusFilter) && (
            <button
              onClick={() => {
                setDateFilter('');
                setMonthFilter('');
                setSessionFilter('');
                setStatusFilter('');
              }}
              className="text-xs text-rose-400 hover:text-rose-300 flex items-center gap-1"
            >
              <X className="w-3.5 h-3.5" />
              <span>Reset Filters</span>
            </button>
          )}
        </div>

        {/* Filter Controls Row */}
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 p-3 rounded-2xl bg-slate-950/60 border border-slate-800 text-xs">
          <div>
            <label className="block text-[11px] text-slate-400 mb-1">Filter by Date</label>
            <input
              type="date"
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value)}
              className="w-full bg-slate-900 border border-slate-800 rounded-xl px-2.5 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-blue-500"
            />
          </div>

          <div>
            <label className="block text-[11px] text-slate-400 mb-1">Filter by Month</label>
            <input
              type="month"
              value={monthFilter}
              onChange={(e) => setMonthFilter(e.target.value)}
              className="w-full bg-slate-900 border border-slate-800 rounded-xl px-2.5 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-blue-500"
            />
          </div>

          <div>
            <label className="block text-[11px] text-slate-400 mb-1">Subject / Session</label>
            <input
              type="text"
              placeholder="e.g. DBMS"
              value={sessionFilter}
              onChange={(e) => setSessionFilter(e.target.value)}
              className="w-full bg-slate-900 border border-slate-800 rounded-xl px-2.5 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-blue-500"
            />
          </div>

          <div>
            <label className="block text-[11px] text-slate-400 mb-1">Status</label>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="w-full bg-slate-900 border border-slate-800 rounded-xl px-2.5 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-blue-500"
            >
              <option value="">All Statuses</option>
              <option value="present">Present</option>
              <option value="late">Late</option>
            </select>
          </div>
        </div>

        {/* History Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-slate-300">
            <thead className="bg-slate-950/70 text-[11px] uppercase tracking-wider text-slate-400 border-b border-slate-800">
              <tr>
                <th className="py-3 px-4">Date</th>
                <th className="py-3 px-4">Session</th>
                <th className="py-3 px-4">Time</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4">Verification</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {filteredHistory.length === 0 ? (
                <tr>
                  <td colSpan="5" className="text-center py-8 text-slate-400">
                    No attendance records match your filter criteria.
                  </td>
                </tr>
              ) : (
                filteredHistory.map((h) => (
                  <tr key={h.id} className="hover:bg-slate-800/30 transition">
                    <td className="py-3 px-4 font-mono">{h.date}</td>
                    <td className="py-3 px-4 text-white font-medium">{h.session_name}</td>
                    <td className="py-3 px-4 font-mono text-slate-400">{h.time}</td>
                    <td className="py-3 px-4">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase ${
                          h.status.toLowerCase() === 'present'
                            ? 'bg-emerald-500/20 text-emerald-400'
                            : 'bg-amber-500/20 text-amber-400'
                        }`}
                      >
                        {h.status}
                      </span>
                    </td>
                    <td className="py-3 px-4">
                      <span className="font-mono text-blue-400 font-bold flex items-center gap-1.5">
                        <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                        {h.verification_method || 'FACE_RECOGNITION'} ({h.confidence}%)
                      </span>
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
