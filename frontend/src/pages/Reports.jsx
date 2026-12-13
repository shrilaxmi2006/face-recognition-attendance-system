import React, { useState, useEffect } from 'react';
import { reportsAPI } from '../services/api';
import { 
  BarChart3, 
  FileSpreadsheet, 
  FileText, 
  Download, 
  Filter, 
  Calendar, 
  Building2, 
  CheckCircle2, 
  Clock 
} from 'lucide-react';

export const Reports = ({ onShowToast }) => {
  const [reportData, setReportData] = useState(null);
  const [loading, setLoading] = useState(true);

  // Filters
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [department, setDepartment] = useState('');

  useEffect(() => {
    fetchReportPreview();
  }, [dateFrom, dateTo, department]);

  const fetchReportPreview = async () => {
    setLoading(true);
    try {
      const res = await reportsAPI.getSummary({
        date_from: dateFrom || undefined,
        date_to: dateTo || undefined,
        department: department || undefined,
      });
      if (res.data.success) {
        setReportData(res.data);
      }
    } catch (err) {
      console.error("Failed to load report summary:", err);
    } finally {
      setLoading(false);
    }
  };

  const handleDownload = (format) => {
    const token = localStorage.getItem('attendance_token');
    const url = reportsAPI.exportReportUrl(format, {
      date_from: dateFrom,
      date_to: dateTo,
      department: department,
    });

    // Create an anchor or trigger fetch to send token
    fetch(url, {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    })
      .then((res) => {
        if (!res.ok) throw new Error("Report export failed");
        return res.blob();
      })
      .then((blob) => {
        const downloadUrl = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = downloadUrl;
        a.download = `attendance_report_${new Date().toISOString().slice(0, 10)}.${format === 'excel' ? 'xlsx' : 'csv'}`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        onShowToast?.(`Report successfully exported as ${format.toUpperCase()}!`, 'success');
      })
      .catch((err) => {
        onShowToast?.(`Failed to download report: ${err.message}`, 'error');
      });
  };

  const summary = reportData?.summary || {
    total_records: 0,
    present_count: 0,
    late_count: 0,
    absent_count: 0,
    attendance_rate: 0,
  };

  return (
    <div className="space-y-6">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-6 rounded-3xl bg-slate-900/80 border border-slate-800">
        <div>
          <h1 className="text-xl font-bold text-white tracking-tight">Institutional Attendance Reports</h1>
          <p className="text-xs text-slate-400 mt-1">
            Generate and export compliant audit logs for academic administration and faculty reviews
          </p>
        </div>

        {/* Download Buttons */}
        <div className="flex items-center gap-3">
          <button
            onClick={() => handleDownload('csv')}
            className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 text-xs font-semibold flex items-center gap-2 transition"
          >
            <FileText className="w-4 h-4 text-blue-400" />
            <span>Export CSV</span>
          </button>
          <button
            onClick={() => handleDownload('excel')}
            className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold flex items-center gap-2 shadow-lg shadow-emerald-600/30 transition"
          >
            <FileSpreadsheet className="w-4 h-4" />
            <span>Export Excel (.xlsx)</span>
          </button>
        </div>
      </div>

      {/* Filter Parameters */}
      <div className="p-5 rounded-3xl bg-slate-900/60 border border-slate-800 space-y-3">
        <span className="text-xs font-semibold text-slate-300 uppercase tracking-wider block">
          Report Filter Parameters
        </span>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="block text-[11px] text-slate-400 mb-1">From Date</label>
            <input
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-blue-500"
            />
          </div>
          <div>
            <label className="block text-[11px] text-slate-400 mb-1">To Date</label>
            <input
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-blue-500"
            />
          </div>
          <div>
            <label className="block text-[11px] text-slate-400 mb-1">Department</label>
            <select
              value={department}
              onChange={(e) => setDepartment(e.target.value)}
              className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-blue-500"
            >
              <option value="">All Departments</option>
              <option value="Computer Science">Computer Science</option>
              <option value="Information Technology">Information Technology</option>
              <option value="Electronics & Comm.">Electronics & Comm.</option>
              <option value="Artificial Intelligence">Artificial Intelligence</option>
            </select>
          </div>
        </div>
      </div>

      {/* Metric Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <div className="p-4 rounded-2xl bg-slate-900/80 border border-slate-800">
          <span className="text-[11px] text-slate-400">Total Filtered Records</span>
          <div className="text-2xl font-bold text-white mt-1">{summary.total_records}</div>
        </div>
        <div className="p-4 rounded-2xl bg-slate-900/80 border border-slate-800">
          <span className="text-[11px] text-emerald-400">Present Records</span>
          <div className="text-2xl font-bold text-emerald-400 mt-1">{summary.present_count}</div>
        </div>
        <div className="p-4 rounded-2xl bg-slate-900/80 border border-slate-800">
          <span className="text-[11px] text-amber-400">Late Records</span>
          <div className="text-2xl font-bold text-amber-400 mt-1">{summary.late_count}</div>
        </div>
        <div className="p-4 rounded-2xl bg-slate-900/80 border border-slate-800">
          <span className="text-[11px] text-blue-400">Attendance Percentage</span>
          <div className="text-2xl font-bold text-blue-400 mt-1">{summary.attendance_rate}%</div>
        </div>
      </div>

      {/* Preview Table */}
      <div className="rounded-3xl bg-slate-900/80 border border-slate-800 overflow-hidden shadow-xl">
        <div className="px-6 py-4 border-b border-slate-800 flex items-center justify-between">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-300">
            Report Data Sample Preview (First 50 Rows)
          </h3>
          <span className="text-[11px] text-slate-500 font-mono">
            {reportData?.records?.length || 0} rows displayed
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-slate-300">
            <thead className="bg-slate-950/70 text-[11px] uppercase tracking-wider text-slate-400 border-b border-slate-800">
              <tr>
                <th className="py-3 px-4">Student ID</th>
                <th className="py-3 px-4">Student Name</th>
                <th className="py-3 px-4">Department</th>
                <th className="py-3 px-4">Date</th>
                <th className="py-3 px-4">Time</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4">Confidence</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {loading ? (
                <tr>
                  <td colSpan="7" className="text-center py-10 text-slate-500">
                    Generating report preview...
                  </td>
                </tr>
              ) : reportData?.records?.length === 0 ? (
                <tr>
                  <td colSpan="7" className="text-center py-10 text-slate-400">
                    No data found for the selected date range.
                  </td>
                </tr>
              ) : (
                reportData?.records?.map((r) => (
                  <tr key={r.id} className="hover:bg-slate-800/30 transition">
                    <td className="py-2.5 px-4 font-mono text-blue-400">{r.student_id}</td>
                    <td className="py-2.5 px-4 font-medium text-white">{r.student_name}</td>
                    <td className="py-2.5 px-4">{r.department}</td>
                    <td className="py-2.5 px-4 font-mono">{r.date}</td>
                    <td className="py-2.5 px-4 font-mono text-slate-400">{r.time}</td>
                    <td className="py-2.5 px-4">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                          r.status === 'present'
                            ? 'bg-emerald-500/10 text-emerald-400'
                            : r.status === 'late'
                            ? 'bg-amber-500/10 text-amber-400'
                            : 'bg-rose-500/10 text-rose-400'
                        }`}
                      >
                        {r.status}
                      </span>
                    </td>
                    <td className="py-2.5 px-4 font-mono">{r.confidence}%</td>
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
