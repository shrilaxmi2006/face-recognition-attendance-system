import React, { useEffect } from 'react';
import { CheckCircle2, AlertCircle, AlertTriangle, Info, X } from 'lucide-react';

export const Toast = ({ message, type = 'info', title, onClose, duration = 4000 }) => {
  useEffect(() => {
    if (duration > 0) {
      const timer = setTimeout(() => {
        onClose();
      }, duration);
      return () => clearTimeout(timer);
    }
  }, [duration, onClose]);

  const config = {
    success: {
      bg: 'bg-emerald-950/90 border-emerald-500/50 text-emerald-200',
      icon: <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />,
      defaultTitle: 'Success',
    },
    error: {
      bg: 'bg-rose-950/90 border-rose-500/50 text-rose-200',
      icon: <AlertCircle className="w-5 h-5 text-rose-400 shrink-0" />,
      defaultTitle: 'Attention',
    },
    warning: {
      bg: 'bg-amber-950/90 border-amber-500/50 text-amber-200',
      icon: <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0" />,
      defaultTitle: 'Notice',
    },
    info: {
      bg: 'bg-blue-950/90 border-blue-500/50 text-blue-200',
      icon: <Info className="w-5 h-5 text-blue-400 shrink-0" />,
      defaultTitle: 'Information',
    },
  }[type] || {
    bg: 'bg-slate-900/90 border-slate-700 text-slate-200',
    icon: <Info className="w-5 h-5 text-blue-400 shrink-0" />,
    defaultTitle: 'Notice',
  };

  return (
    <div
      className={`fixed bottom-5 right-5 z-50 flex items-start gap-3 p-4 rounded-xl border shadow-2xl backdrop-blur-md max-w-md transition-all duration-300 animate-in fade-in slide-in-from-bottom-5 ${config.bg}`}
    >
      {config.icon}
      <div className="flex-1">
        <h4 className="font-semibold text-sm leading-tight">{title || config.defaultTitle}</h4>
        <p className="text-xs mt-1 text-slate-300 leading-relaxed">{message}</p>
      </div>
      <button
        onClick={onClose}
        className="text-slate-400 hover:text-white transition-colors p-0.5 rounded-lg"
      >
        <X className="w-4 h-4" />
      </button>
    </div>
  );
};
