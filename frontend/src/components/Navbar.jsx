import React from 'react';
import { useAuth } from '../context/AuthContext';
import { ScanFace, Sparkles, LogOut, Radio, User, ShieldCheck } from 'lucide-react';

export const Navbar = () => {
  const { user, logout, activeSession } = useAuth();

  return (
    <header className="h-16 border-b border-slate-800 bg-slate-900/80 backdrop-blur-md px-6 flex items-center justify-between sticky top-0 z-30">
      <div className="flex items-center gap-3">
        <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-blue-600 to-indigo-500 flex items-center justify-center shadow-lg shadow-blue-500/20 text-white">
          <ScanFace className="w-6 h-6" />
        </div>
        <div>
          <div className="flex items-center gap-2">
            <span className="font-bold text-lg text-white tracking-tight">FaceTrack</span>
            <span className="text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded-full bg-blue-500/10 text-blue-400 border border-blue-500/20">
              v1.0 Pro
            </span>
          </div>
          <p className="text-[11px] text-slate-400 hidden sm:block">Intelligent Biometric Attendance System</p>
        </div>
      </div>

      <div className="flex items-center gap-4">
        {/* Active Session Badge */}
        {activeSession ? (
          <div className="hidden md:flex items-center gap-2.5 px-3 py-1.5 rounded-xl bg-emerald-950/60 border border-emerald-500/30 text-emerald-300 text-xs">
            <span className="relative flex h-2 w-2">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
              <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
            </span>
            <span className="font-medium">Active: {activeSession.name}</span>
            <span className="text-emerald-400/80 text-[10px] bg-emerald-500/20 px-1.5 py-0.5 rounded">
              {activeSession.start_time} - {activeSession.end_time}
            </span>
          </div>
        ) : (
          <div className="hidden md:flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-800/80 border border-slate-700 text-slate-400 text-xs">
            <Radio className="w-3.5 h-3.5" />
            <span>No Active Session</span>
          </div>
        )}

      
        {/* User Profile info */}
        {user && (
          <div className="flex items-center gap-3 pl-2 border-l border-slate-800">
            <div className="hidden sm:flex flex-col text-right">
              <span className="text-xs font-medium text-slate-200">{user.username}</span>
              <span className="text-[10px] capitalize text-blue-400 flex items-center justify-end gap-1">
                {user.role === 'admin' ? <ShieldCheck className="w-3 h-3" /> : <User className="w-3 h-3" />}
                {user.role}
              </span>
            </div>
            <button
              onClick={logout}
              title="Sign Out"
              className="p-2 rounded-xl bg-slate-800 hover:bg-rose-950/50 hover:text-rose-400 text-slate-400 border border-slate-700/60 transition"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>
    </header>
  );
};
