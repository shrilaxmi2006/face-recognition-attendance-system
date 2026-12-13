import React, { useState } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { Navbar } from './components/Navbar';
import { Sidebar } from './components/Sidebar';
import { Toast } from './components/Toast';
import { Login } from './pages/Login';
import { Dashboard } from './pages/Dashboard';
import { LiveRecognition } from './pages/LiveRecognition';
import { FaceRegistration } from './pages/FaceRegistration';
import { Students } from './pages/Students';
import { StudentProfile } from './pages/StudentProfile';
import { AttendanceList } from './pages/AttendanceList';
import { Sessions } from './pages/Sessions';
import { Reports } from './pages/Reports';
import { StudentPortal } from './pages/StudentPortal';
import { StudentAttendance } from './pages/StudentAttendance';
import { PrivacyNotice } from './pages/PrivacyNotice';

function MainApp() {
  const { user, loading, isStudent } = useAuth();
  
  // Navigation State
  const [activeTab, setActiveTab] = useState('dashboard');
  const [viewingStudentId, setViewingStudentId] = useState(null);

  // Sync active tab with user role
  React.useEffect(() => {
    if (isStudent && activeTab === 'dashboard') {
      setActiveTab('portal');
    }
  }, [isStudent]);

  // Global Toast State
  const [toast, setToast] = useState(null);

  const showToast = (message, type = 'info', title = '') => {
    setToast({ message, type, title });
  };

  const handleSelectStudentProfile = (studentId) => {
    setViewingStudentId(studentId);
    setActiveTab('profile');
  };

  const handleRegisterFaceShortcut = (studentId) => {
    setActiveTab('registration');
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-950 flex flex-col items-center justify-center text-white">
        <div className="w-12 h-12 border-3 border-blue-500 border-t-transparent rounded-full animate-spin mb-4"></div>
        <p className="text-sm font-medium text-slate-400">Loading FaceTrack AI Platform...</p>
      </div>
    );
  }

  // If not logged in, render Login page
  if (!user) {
    return <Login />;
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col font-sans">
      <Navbar />

      <div className="flex-1 flex overflow-hidden">
        {/* Sidebar */}
        <Sidebar activeTab={activeTab} setActiveTab={setActiveTab} />

        {/* Content Area */}
        <main className="flex-1 overflow-y-auto p-6 lg:p-8 bg-[#0b0f19]">
          <div className="max-w-7xl mx-auto">
            {activeTab === 'dashboard' && <Dashboard onNavigate={setActiveTab} />}
            {activeTab === 'live' && <LiveRecognition onShowToast={showToast} />}
            {activeTab === 'registration' && (
              <FaceRegistration
                onShowToast={showToast}
                onRegistrationComplete={() => setActiveTab('students')}
              />
            )}
            {activeTab === 'students' && (
              <Students
                onSelectStudent={handleSelectStudentProfile}
                onRegisterFace={handleRegisterFaceShortcut}
                onShowToast={showToast}
              />
            )}
            {activeTab === 'profile' && (
              <StudentProfile
                studentId={viewingStudentId}
                onBack={() => setActiveTab('students')}
              />
            )}
            {activeTab === 'attendance' && (
              <AttendanceList
                onShowToast={showToast}
                onExportNavigate={() => setActiveTab('reports')}
              />
            )}
            {activeTab === 'sessions' && (
              <Sessions
                onShowToast={showToast}
                onNavigateToLive={() => setActiveTab('live')}
              />
            )}
            {activeTab === 'reports' && <Reports onShowToast={showToast} />}
            {activeTab === 'portal' && <StudentPortal onNavigate={setActiveTab} />}
            {activeTab === 'student-attendance' && (
              <StudentAttendance
                onNavigateToDashboard={() => setActiveTab('portal')}
                onShowToast={showToast}
              />
            )}
            {activeTab === 'privacy' && <PrivacyNotice />}
          </div>
        </main>
      </div>

      {/* Floating Notification Toast */}
      {toast && (
        <Toast
          message={toast.message}
          type={toast.type}
          title={toast.title}
          onClose={() => setToast(null)}
        />
      )}
    </div>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <MainApp />
    </AuthProvider>
  );
}
