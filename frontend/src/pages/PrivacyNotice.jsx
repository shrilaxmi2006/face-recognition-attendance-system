import React from 'react';
import { 
  ShieldCheck, 
  Lock, 
  Trash2, 
  EyeOff, 
  CheckCircle2, 
  AlertTriangle, 
  FileKey 
} from 'lucide-react';

export const PrivacyNotice = () => {
  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      {/* Header */}
      <div className="p-6 rounded-3xl bg-slate-900/80 border border-slate-800">
        <div className="flex items-center gap-2 mb-1">
          <div className="w-8 h-8 rounded-xl bg-blue-500/20 text-blue-400 flex items-center justify-center">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <h1 className="text-xl font-bold text-white tracking-tight">Biometric Privacy & Ethical AI Framework</h1>
        </div>
        <p className="text-xs text-slate-400">
          Principles governing biometric feature protection, encryption, user consent, and regulatory compliance.
        </p>
      </div>

      {/* Grid of Privacy Guarantees */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Consent First */}
        <div className="p-5 rounded-2xl bg-slate-900/60 border border-slate-800 space-y-2">
          <div className="flex items-center gap-2 text-sm font-semibold text-white">
            <CheckCircle2 className="w-4 h-4 text-emerald-400" />
            <span>Explicit Informed Consent</span>
          </div>
          <p className="text-xs text-slate-400 leading-relaxed">
            Biometric data is only registered after active consent confirmation. Students must explicitly opt-in before facial vector extraction is triggered.
          </p>
        </div>

        {/* Vector Representation */}
        <div className="p-5 rounded-2xl bg-slate-900/60 border border-slate-800 space-y-2">
          <div className="flex items-center gap-2 text-sm font-semibold text-white">
            <EyeOff className="w-4 h-4 text-blue-400" />
            <span>Mathematical Vectors Only</span>
          </div>
          <p className="text-xs text-slate-400 leading-relaxed">
            Raw camera frames are processed in-memory and discarded. Only 128-dimensional floating point vectors (embeddings) are stored. These vectors cannot be reverse-engineered into facial photos.
          </p>
        </div>

        {/* Right to Erasure */}
        <div className="p-5 rounded-2xl bg-slate-900/60 border border-slate-800 space-y-2">
          <div className="flex items-center gap-2 text-sm font-semibold text-white">
            <Trash2 className="w-4 h-4 text-rose-400" />
            <span>Right to Biometric Erasure</span>
          </div>
          <p className="text-xs text-slate-400 leading-relaxed">
            Under data protection policies, students or administrators can permanently purge biometric embeddings at any time without forfeiting academic attendance records.
          </p>
        </div>

        {/* Cryptographic Protection */}
        <div className="p-5 rounded-2xl bg-slate-900/60 border border-slate-800 space-y-2">
          <div className="flex items-center gap-2 text-sm font-semibold text-white">
            <Lock className="w-4 h-4 text-amber-400" />
            <span>Zero Plaintext Credentials</span>
          </div>
          <p className="text-xs text-slate-400 leading-relaxed">
            User credentials are encrypted via PBKDF2:SHA256 salted hashes. API endpoints are safeguarded by cryptographic JWT Bearer tokens and role-based permissions.
          </p>
        </div>
      </div>

      {/* Disclaimer Banner */}
      <div className="p-5 rounded-2xl bg-blue-950/30 border border-blue-500/20 flex items-start gap-3">
        <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
        <div className="text-xs text-slate-300 leading-relaxed">
          <span className="font-semibold text-white block mb-1">Notice on Automated Attendance Aids</span>
          This software operates as an administrative verification aid using deep learning face detection and cosine metric matching. In cases of low lighting, severe occlusions, or sensor ambiguity, administrative manual overrides are accessible.
        </div>
      </div>
    </div>
  );
};
