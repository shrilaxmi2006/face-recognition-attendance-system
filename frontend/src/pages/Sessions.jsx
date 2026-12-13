import React, { useState, useEffect } from 'react';
import { sessionsAPI } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { Modal } from '../components/Modal';
import { 
  CalendarDays, 
  PlusCircle, 
  Play, 
  CheckCircle, 
  Trash2, 
  Clock, 
  Users, 
  Radio, 
  AlertCircle 
} from 'lucide-react';

export const Sessions = ({ onShowToast, onNavigateToLive }) => {
  const { activeSession, setActiveSession, fetchActiveSession } = useAuth();
  const [sessions, setSessions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);

  // Form State
  const [formData, setFormData] = useState({
    name: '',
    course_code: '',
    date: new Date().toISOString().split('T')[0],
    start_time: '10:00',
    end_time: '11:30',
    late_threshold_minutes: 15,
  });

  useEffect(() => {
    loadSessions();
  }, []);

  const loadSessions = async () => {
    setLoading(true);
    try {
      const res = await sessionsAPI.getAll();
      if (res.data.success) {
        setSessions(res.data.sessions);
      }
    } catch (err) {
      console.error("Failed to load sessions:", err);
    } finally {
      setLoading(false);
    }
  };

  const handleCreateSubmit = async (e) => {
    e.preventDefault();
    try {
      const res = await sessionsAPI.create(formData);
      if (res.data.success) {
        onShowToast?.(`Session '${formData.name}' created!`, 'success');
        setIsCreateModalOpen(false);
        loadSessions();
      }
    } catch (err) {
      onShowToast?.(err.response?.data?.error || 'Failed to create session', 'error');
    }
  };

  const handleStartSession = async (id, name) => {
    try {
      const res = await sessionsAPI.start(id);
      if (res.data.success) {
        onShowToast?.(`Session '${name}' is now ACTIVE!`, 'success');
        await fetchActiveSession();
        loadSessions();
        if (onNavigateToLive) {
          onNavigateToLive();
        }
      }
    } catch (err) {
      onShowToast?.(err.response?.data?.error || 'Failed to start session', 'error');
    }
  };

  const handleEndSession = async (id) => {
    try {
      const res = await sessionsAPI.end(id);
      if (res.data.success) {
        onShowToast?.('Session marked as completed.', 'info');
        await fetchActiveSession();
        loadSessions();
      }
    } catch (err) {
      onShowToast?.('Failed to end session', 'error');
    }
  };

  const handleDeleteSession = async (id) => {
    if (!window.confirm("Delete this session and its session linkage?")) return;
    try {
      const res = await sessionsAPI.delete(id);
      if (res.data.success) {
        onShowToast?.('Session deleted', 'info');
        await fetchActiveSession();
        loadSessions();
      }
    } catch (err) {
      onShowToast?.('Failed to delete session', 'error');
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-6 rounded-3xl bg-slate-900/80 border border-slate-800">
        <div>
          <h1 className="text-xl font-bold text-white tracking-tight">Class Attendance Sessions</h1>
          <p className="text-xs text-slate-400 mt-1">
            Create scheduled lecture/lab sessions, activate live scanning windows, and configure late thresholds
          </p>
        </div>

        <button
          onClick={() => setIsCreateModalOpen(true)}
          className="px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold flex items-center gap-2 shadow-lg shadow-blue-600/30 transition shrink-0"
        >
          <PlusCircle className="w-4 h-4" />
          <span>New Session</span>
        </button>
      </div>

      {/* Active Session Highlight Banner */}
      {activeSession ? (
        <div className="p-6 rounded-3xl bg-gradient-to-r from-emerald-950/60 via-slate-900 to-teal-950/60 border border-emerald-500/40 shadow-xl flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 rounded-2xl bg-emerald-500/20 text-emerald-400 flex items-center justify-center">
              <Radio className="w-6 h-6 animate-pulse" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold uppercase tracking-wider text-emerald-400 bg-emerald-500/20 px-2 py-0.5 rounded-full">
                  CURRENTLY ACTIVE
                </span>
                <span className="text-xs font-mono text-slate-400">{activeSession.date}</span>
              </div>
              <h2 className="text-lg font-bold text-white mt-1">{activeSession.name}</h2>
              <div className="text-xs text-slate-300 flex items-center gap-2 mt-0.5">
                <span>Course: {activeSession.course_code || 'General'}</span>
                <span>•</span>
                <span>Time: {activeSession.start_time} - {activeSession.end_time}</span>
                <span>•</span>
                <span>Late Threshold: {activeSession.late_threshold_minutes}m</span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={onNavigateToLive}
              className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold flex items-center gap-1.5 transition shadow-lg shadow-emerald-600/30"
            >
              <span>Scan Students Live</span>
            </button>
            <button
              onClick={() => handleEndSession(activeSession.id)}
              className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-medium transition"
            >
              End Session
            </button>
          </div>
        </div>
      ) : (
        <div className="p-5 rounded-2xl bg-slate-900/60 border border-slate-800 flex items-center justify-between">
          <div className="text-xs text-slate-400 flex items-center gap-2">
            <Radio className="w-4 h-4 text-slate-500" />
            <span>No session is currently broadcasting. Start an attendance session to begin scanning.</span>
          </div>
        </div>
      )}

      {/* Sessions Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {loading ? (
          <div className="col-span-full text-center py-12 text-slate-500 text-xs">
            Loading session schedules...
          </div>
        ) : sessions.length === 0 ? (
          <div className="col-span-full text-center py-12 text-slate-400 text-xs">
            No attendance sessions scheduled. Click "New Session" to create one.
          </div>
        ) : (
          sessions.map((sess) => {
            const isActive = sess.status === 'active';
            const isCompleted = sess.status === 'completed';

            return (
              <div
                key={sess.id}
                className={`p-5 rounded-3xl border transition-all flex flex-col justify-between ${
                  isActive
                    ? 'bg-emerald-950/20 border-emerald-500/40 shadow-lg shadow-emerald-950/30'
                    : 'bg-slate-900/80 border-slate-800 hover:border-slate-700'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <span className="font-mono text-xs text-blue-400 bg-blue-500/10 px-2 py-0.5 rounded-md">
                      {sess.course_code || 'GEN'}
                    </span>
                    <span
                      className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full ${
                        isActive
                          ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                          : isCompleted
                          ? 'bg-slate-800 text-slate-400'
                          : 'bg-blue-500/10 text-blue-400 border border-blue-500/20'
                      }`}
                    >
                      {sess.status}
                    </span>
                  </div>

                  <h3 className="font-bold text-white text-sm mb-1">{sess.name}</h3>

                  <div className="text-xs text-slate-400 space-y-1 mb-4">
                    <div className="flex items-center gap-1.5 font-mono">
                      <CalendarDays className="w-3.5 h-3.5 text-slate-500" />
                      <span>{sess.date}</span>
                    </div>
                    <div className="flex items-center gap-1.5 font-mono">
                      <Clock className="w-3.5 h-3.5 text-slate-500" />
                      <span>{sess.start_time} - {sess.end_time}</span>
                    </div>
                  </div>

                  {/* Attendance counts */}
                  <div className="grid grid-cols-2 gap-2 p-2.5 rounded-xl bg-slate-950/70 border border-slate-800/80 text-center mb-4">
                    <div>
                      <div className="text-[10px] text-slate-400">Total Scanned</div>
                      <div className="text-sm font-bold text-white">{sess.total_attendance || 0}</div>
                    </div>
                    <div>
                      <div className="text-[10px] text-emerald-400">Present (On-time)</div>
                      <div className="text-sm font-bold text-emerald-400">{sess.present_count || 0}</div>
                    </div>
                  </div>
                </div>

                {/* Card Controls */}
                <div className="flex items-center justify-between pt-3 border-t border-slate-800">
                  <button
                    onClick={() => handleDeleteSession(sess.id)}
                    className="p-1.5 rounded-lg bg-rose-950/30 hover:bg-rose-900/50 text-rose-400 transition"
                    title="Delete session"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>

                  <div className="flex items-center gap-2">
                    {!isActive && !isCompleted && (
                      <button
                        onClick={() => handleStartSession(sess.id, sess.name)}
                        className="px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold flex items-center gap-1 transition"
                      >
                        <Play className="w-3 h-3" />
                        <span>Start Attendance</span>
                      </button>
                    )}
                    {isActive && (
                      <button
                        onClick={() => handleEndSession(sess.id)}
                        className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium transition"
                      >
                        Conclude
                      </button>
                    )}
                    {isCompleted && (
                      <button
                        onClick={() => handleStartSession(sess.id, sess.name)}
                        className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-medium transition"
                      >
                        Re-open
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Create Session Modal */}
      <Modal isOpen={isCreateModalOpen} onClose={() => setIsCreateModalOpen(false)} title="Create Attendance Session">
        <form onSubmit={handleCreateSubmit} className="space-y-3">
          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1">Session / Subject Name *</label>
            <input
              type="text"
              required
              placeholder="e.g. Database Management Systems"
              value={formData.name}
              onChange={(e) => setFormData({ ...formData, name: e.target.value })}
              className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-blue-500"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Course Code</label>
              <input
                type="text"
                placeholder="e.g. CS-302"
                value={formData.course_code}
                onChange={(e) => setFormData({ ...formData, course_code: e.target.value })}
                className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white uppercase focus:outline-none focus:border-blue-500"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Date *</label>
              <input
                type="date"
                required
                value={formData.date}
                onChange={(e) => setFormData({ ...formData, date: e.target.value })}
                className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-blue-500"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Start Time *</label>
              <input
                type="time"
                required
                value={formData.start_time}
                onChange={(e) => setFormData({ ...formData, start_time: e.target.value })}
                className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-blue-500"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">End Time *</label>
              <input
                type="time"
                required
                value={formData.end_time}
                onChange={(e) => setFormData({ ...formData, end_time: e.target.value })}
                className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-blue-500"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1">
              Late Grace Threshold (Minutes)
            </label>
            <input
              type="number"
              min="0"
              max="60"
              value={formData.late_threshold_minutes ?? ''}
              onChange={(e) => setFormData({ ...formData, late_threshold_minutes: e.target.value === '' ? '' : parseInt(e.target.value, 10) || 0 })}
              className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-blue-500"
            />
            <p className="text-[10px] text-slate-500 mt-1">
              Students scanned after start_time + threshold will be automatically designated as "Late".
            </p>
          </div>

          <div className="pt-3 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setIsCreateModalOpen(false)}
              className="px-4 py-2 rounded-xl bg-slate-800 text-xs font-medium text-slate-300 hover:bg-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-blue-600 text-xs font-medium text-white hover:bg-blue-500"
            >
              Create Session
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
