import React from 'react';
import { 
  LayoutDashboard, 
  Users, 
  UserPlus, 
  Scan, 
  ClipboardList, 
  CalendarDays, 
  BarChart3, 
  ShieldAlert,
  GraduationCap
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export const Sidebar = ({ activeTab, setActiveTab }) => {
  const { isAdmin, isStudent } = useAuth();

  const adminNavItems = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'live', label: 'Live Recognition', icon: Scan, badge: 'AI Live', special: true },
    { id: 'students', label: 'Student Directory', icon: Users },
    { id: 'registration', label: 'Face Registration', icon: UserPlus },
    { id: 'attendance', label: 'Attendance Records', icon: ClipboardList },
    { id: 'sessions', label: 'Attendance Sessions', icon: CalendarDays },
    { id: 'reports', label: 'Reports & Export', icon: BarChart3 },
    { id: 'privacy', label: 'Privacy & Security', icon: ShieldAlert },
  ];

  const studentNavItems = [
    { id: 'portal', label: 'Student Dashboard', icon: GraduationCap },
    { id: 'student-attendance', label: 'Mark Attendance', icon: Scan, badge: 'Face AI', special: true },
    { id: 'privacy', label: 'Privacy Notice', icon: ShieldAlert },
  ];

  const navItems = isStudent ? studentNavItems : adminNavItems;

  return (
    <aside className="w-64 border-r border-slate-800 bg-slate-900/50 backdrop-blur-md flex flex-col justify-between shrink-0 h-[calc(100vh-4rem)] sticky top-16">
      <div className="p-4 space-y-1">
        <div className="px-3 py-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
          Navigation
        </div>

        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              onClick={() => setActiveTab(item.id)}
              className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-sm font-medium transition-all ${
                isActive
                  ? item.special
                    ? 'bg-blue-600 text-white shadow-lg shadow-blue-600/30'
                    : 'bg-slate-800 text-white border border-slate-700/80 shadow-sm'
                  : item.special
                  ? 'text-blue-400 hover:bg-blue-950/40 hover:text-blue-300'
                  : 'text-slate-400 hover:bg-slate-800/60 hover:text-slate-200'
              }`}
            >
              <div className="flex items-center gap-3">
                <Icon className={`w-4 h-4 ${isActive && !item.special ? 'text-blue-400' : ''}`} />
                <span>{item.label}</span>
              </div>
              {item.badge && (
                <span
                  className={`text-[10px] font-bold px-1.5 py-0.5 rounded-md ${
                    isActive
                      ? 'bg-white/20 text-white'
                      : 'bg-blue-500/20 text-blue-400 border border-blue-500/30'
                  }`}
                >
                  {item.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      <div className="p-4 border-t border-slate-800">
        <div className="p-3 rounded-xl bg-slate-800/40 border border-slate-800 text-xs text-slate-400 space-y-1.5">
          <div className="flex items-center gap-1.5 font-medium text-slate-300">
            <span className="w-2 h-2 rounded-full bg-emerald-500"></span>
            <span>Local AI Model</span>
          </div>
          <p className="text-[11px] leading-relaxed text-slate-400">
            OpenCV YuNet + SFace ONNX engine with 128-d cosine biometrics.
          </p>
        </div>
      </div>
    </aside>
  );
};
