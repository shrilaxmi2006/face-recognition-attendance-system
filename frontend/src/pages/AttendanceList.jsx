import React, { useState, useEffect } from 'react';
import { attendanceAPI, sessionsAPI, studentsAPI } from '../services/api';
import { Modal } from '../components/Modal';
import { 
  ClipboardList, 
  Search, 
  Filter, 
  Trash2, 
  PlusCircle, 
  Calendar, 
  Download, 
  ShieldCheck, 
  UserCheck 
} from 'lucide-react';

export const AttendanceList = ({ onShowToast, onExportNavigate }) => {
  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(true);

  // Filters
  const [search, setSearch] = useState('');
  const [dateFilter, setDateFilter] = useState('');
  const [departmentFilter, setDepartmentFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  // Manual Attendance Modal
  const [isManualModalOpen, setIsManualModalOpen] = useState(false);
  const [students, setStudents] = useState([]);
  const [sessions, setSessions] = useState([]);
  const [manualForm, setManualForm] = useState({
    student_id: '',
    session_id: '',
    status: 'present',
  });

  useEffect(() => {
    fetchAttendance();
  }, [dateFilter, departmentFilter, statusFilter]);

  const fetchAttendance = async () => {
    setLoading(true);
    try {
      const res = await attendanceAPI.getAll({
        date_from: dateFilter || undefined,
        date_to: dateFilter || undefined,
        department: departmentFilter || undefined,
        status: statusFilter || undefined,
        limit: 300,
      });
      if (res.data.success) {
        setRecords(res.data.records);
      }
    } catch (err) {
      console.error("Failed to fetch attendance:", err);
    } finally {
      setLoading(false);
    }
  };

  const handleOpenManual = async () => {
    try {
      const [stuRes, sessRes] = await Promise.all([
        studentsAPI.getAll(),
        sessionsAPI.getAll(),
      ]);
      setStudents(stuRes.data.students || []);
      setSessions(sessRes.data.sessions || []);
      setIsManualModalOpen(true);
    } catch (err) {
      onShowToast?.("Failed to prepare manual entry", "error");
    }
  };

  const handleManualSubmit = async (e) => {
    e.preventDefault();
    if (!manualForm.student_id) {
      onShowToast?.("Please choose a student", "error");
      return;
    }
    try {
      const res = await attendanceAPI.manualMark({
        student_id: manualForm.student_id,
        session_id: manualForm.session_id ? parseInt(manualForm.session_id) : null,
        status: manualForm.status,
      });
      if (res.data.success) {
        onShowToast?.(res.data.message, "success");
        setIsManualModalOpen(false);
        fetchAttendance();
      }
    } catch (err) {
      onShowToast?.(err.response?.data?.error || "Failed to mark manual attendance", "error");
    }
  };

  const handleDeleteRecord = async (id) => {
    if (!window.confirm("Are you sure you want to remove this attendance record?")) return;
    try {
      const res = await attendanceAPI.deleteRecord(id);
      if (res.data.success) {
        onShowToast?.("Record removed", "info");
        fetchAttendance();
      }
    } catch (err) {
      onShowToast?.("Failed to delete record", "error");
    }
  };

  // Filter records by search text locally
  const filteredRecords = records.filter((r) => {
    const term = search.toLowerCase();
    return (
      r.student_name.toLowerCase().includes(term) ||
      r.student_id.toLowerCase().includes(term) ||
      (r.department && r.department.toLowerCase().includes(term))
    );
  });

  return (
    <div className="space-y-6">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-6 rounded-3xl bg-slate-900/80 border border-slate-800">
        <div>
          <h1 className="text-xl font-bold text-white tracking-tight">Attendance Records Master Log</h1>
          <p className="text-xs text-slate-400 mt-1">
            Comprehensive ledger of verified facial biometric entries and overrides
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={handleOpenManual}
            className="px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold flex items-center gap-2 shadow-lg shadow-blue-600/30 transition"
          >
            <PlusCircle className="w-4 h-4" />
            <span>Manual Override</span>
          </button>
          <button
            onClick={onExportNavigate}
            className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 text-xs font-semibold flex items-center gap-2 transition"
          >
            <Download className="w-4 h-4" />
            <span>Export Reports</span>
          </button>
        </div>
      </div>

      {/* Filter Toolbar */}
      <div className="p-4 rounded-2xl bg-slate-900/60 border border-slate-800 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {/* Search */}
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search student or ID..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full bg-slate-950 border border-slate-700/80 rounded-xl py-2 pl-9 pr-3 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-blue-500"
          />
        </div>

        {/* Date Filter */}
        <div className="relative">
          <input
            type="date"
            value={dateFilter}
            onChange={(e) => setDateFilter(e.target.value)}
            className="w-full bg-slate-950 border border-slate-700/80 rounded-xl py-2 px-3 text-xs text-white focus:outline-none focus:border-blue-500"
          />
        </div>

        {/* Department Filter */}
        <div>
          <select
            value={departmentFilter}
            onChange={(e) => setDepartmentFilter(e.target.value)}
            className="w-full bg-slate-950 border border-slate-700/80 rounded-xl py-2 px-3 text-xs text-white focus:outline-none focus:border-blue-500"
          >
            <option value="">All Departments</option>
            <option value="Computer Science">Computer Science</option>
            <option value="Information Technology">Information Technology</option>
            <option value="Electronics & Comm.">Electronics & Comm.</option>
            <option value="Artificial Intelligence">Artificial Intelligence</option>
          </select>
        </div>

        {/* Status Filter */}
        <div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="w-full bg-slate-950 border border-slate-700/80 rounded-xl py-2 px-3 text-xs text-white focus:outline-none focus:border-blue-500"
          >
            <option value="">All Statuses</option>
            <option value="present">Present</option>
            <option value="late">Late</option>
            <option value="absent">Absent</option>
          </select>
        </div>
      </div>

      {/* Table */}
      <div className="rounded-3xl bg-slate-900/80 border border-slate-800 overflow-hidden shadow-xl">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-slate-300">
            <thead className="bg-slate-950/70 text-[11px] uppercase tracking-wider text-slate-400 border-b border-slate-800 font-semibold">
              <tr>
                <th className="py-3.5 px-4">Student</th>
                <th className="py-3.5 px-4">ID</th>
                <th className="py-3.5 px-4">Date & Time</th>
                <th className="py-3.5 px-4">Session</th>
                <th className="py-3.5 px-4">Status</th>
                <th className="py-3.5 px-4">Confidence</th>
                <th className="py-3.5 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {loading ? (
                <tr>
                  <td colSpan="7" className="text-center py-12 text-slate-500">
                    <div className="w-6 h-6 border-2 border-blue-500 border-t-transparent rounded-full animate-spin mx-auto mb-2" />
                    Loading attendance records...
                  </td>
                </tr>
              ) : filteredRecords.length === 0 ? (
                <tr>
                  <td colSpan="7" className="text-center py-12 text-slate-400">
                    No attendance records match your filter criteria.
                  </td>
                </tr>
              ) : (
                filteredRecords.map((r) => (
                  <tr key={r.id} className="hover:bg-slate-800/40 transition">
                    <td className="py-3 px-4">
                      <div className="font-semibold text-white">{r.student_name}</div>
                      <div className="text-[11px] text-slate-400">{r.department}</div>
                    </td>
                    <td className="py-3 px-4 font-mono font-medium text-blue-400">
                      {r.student_id}
                    </td>
                    <td className="py-3 px-4 font-mono">
                      <div>{r.date}</div>
                      <div className="text-[11px] text-slate-400">{r.time}</div>
                    </td>
                    <td className="py-3 px-4 text-white font-medium">
                      {r.session_name}
                    </td>
                    <td className="py-3 px-4">
                      <span
                        className={`px-2.5 py-1 rounded-full text-[10px] font-bold uppercase ${
                          r.status === 'present'
                            ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/30'
                            : r.status === 'late'
                            ? 'bg-amber-500/10 text-amber-400 border border-amber-500/30'
                            : 'bg-rose-500/10 text-rose-400 border border-rose-500/30'
                        }`}
                      >
                        {r.status}
                      </span>
                    </td>
                    <td className="py-3 px-4 font-mono font-bold text-blue-400">
                      {r.confidence ? `${r.confidence}%` : 'N/A'}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <button
                        onClick={() => handleDeleteRecord(r.id)}
                        title="Delete Record"
                        className="p-1.5 rounded-lg bg-rose-950/40 hover:bg-rose-900/60 text-rose-400 transition"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Manual Override Modal */}
      <Modal isOpen={isManualModalOpen} onClose={() => setIsManualModalOpen(false)} title="Manual Attendance Record">
        <form onSubmit={handleManualSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1">Select Student *</label>
            <select
              value={manualForm.student_id}
              onChange={(e) => setManualForm({ ...manualForm, student_id: e.target.value })}
              className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-blue-500"
              required
            >
              <option value="">-- Choose a student --</option>
              {students.map((s) => (
                <option key={s.student_id} value={s.student_id}>
                  {s.name} ({s.student_id}) - {s.department}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1">Select Session (Optional)</label>
            <select
              value={manualForm.session_id}
              onChange={(e) => setManualForm({ ...manualForm, session_id: e.target.value })}
              className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-blue-500"
            >
              <option value="">General Daily Attendance</option>
              {sessions.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.date})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1">Status</label>
            <select
              value={manualForm.status}
              onChange={(e) => setManualForm({ ...manualForm, status: e.target.value })}
              className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-blue-500"
            >
              <option value="present">Present</option>
              <option value="late">Late</option>
              <option value="absent">Absent</option>
            </select>
          </div>

          <div className="pt-2 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setIsManualModalOpen(false)}
              className="px-4 py-2 rounded-xl bg-slate-800 text-xs font-medium text-slate-300 hover:bg-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-blue-600 text-xs font-medium text-white hover:bg-blue-500"
            >
              Record Attendance
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
