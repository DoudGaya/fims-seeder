'use client';

import { useState, useEffect, useCallback } from 'react';
import Layout from '../components/Layout';

interface Stats {
  totalProcessed: number;
  validated: number;
  validationFailed: number;
  seeded: number;
  skippedDuplicate: number;
  skippedNoCluster: number;
  errors: number;
  startTime: string;
  endTime?: string;
  currentBatch: number;
  totalBatches: number;
}

interface DBStats {
  farmers: number;
  farms: number;
  clusters: number;
}

interface SeederStatus {
  isRunning: boolean;
  stats: Stats | null;
  csvLoaded: boolean;
  csvRowCount: number;
}

export default function Dashboard() {
  const [status, setStatus] = useState<SeederStatus | null>(null);
  const [dbStats, setDbStats] = useState<DBStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);
  const [csvPath, setCsvPath] = useState('../farmers NIN.csv');
  const [testNin, setTestNin] = useState('');
  const [testResult, setTestResult] = useState<any>(null);
  const [logs, setLogs] = useState<string[]>([]);

  const addLog = (message: string) => {
    const timestamp = new Date().toLocaleTimeString();
    setLogs(prev => [`[${timestamp}] ${message}`, ...prev.slice(0, 99)]);
  };

  const fetchStatus = useCallback(async () => {
    try {
      const [seederRes, statsRes] = await Promise.all([
        fetch('/api/seeder'),
        fetch('/api/stats'),
      ]);

      if (seederRes.ok) {
        const data = await seederRes.json();
        setStatus(data);
      }

      if (statsRes.ok) {
        const data = await statsRes.json();
        setDbStats(data.stats);
      }
    } catch (error) {
      console.error('Error fetching status:', error);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchStatus();

    // Poll for updates every 3 seconds
    const interval = setInterval(fetchStatus, 3000);
    return () => clearInterval(interval);
  }, [fetchStatus]);

  const handleAction = async (action: string, options: any = {}) => {
    setActionLoading(true);
    addLog(`Action: ${action}`);

    try {
      const res = await fetch('/api/seeder', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, ...options }),
      });

      const data = await res.json();

      if (data.success) {
        addLog(`✓ ${action}: ${data.message || 'Success'}`);
        if (data.totalRows) {
          addLog(`  Total rows: ${data.totalRows}, Unique NINs: ${data.uniqueNINs || 'N/A'}`);
        }
      } else {
        addLog(`✗ ${action}: ${data.error}`);
      }

      fetchStatus();
    } catch (error: any) {
      addLog(`✗ Error: ${error.message}`);
    } finally {
      setActionLoading(false);
    }
  };

  const handleTestNin = async () => {
    if (!testNin) return;

    setActionLoading(true);
    addLog(`Testing NIN: ${testNin}`);

    try {
      const res = await fetch('/api/validate-nin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ nin: testNin }),
      });

      const data = await res.json();
      setTestResult(data);

      if (data.success) {
        addLog(`✓ NIN Valid: ${data.data?.firstName} ${data.data?.lastName}`);
      } else {
        addLog(`✗ NIN Invalid: ${data.error}`);
      }
    } catch (error: any) {
      addLog(`✗ Error: ${error.message}`);
    } finally {
      setActionLoading(false);
    }
  };

  if (loading) {
    return (
      <Layout>
        <div className="flex flex-col items-center justify-center h-64 gap-4">
          <div className="w-12 h-12 border-4 border-stone-500 border-t-transparent rounded-full animate-spin"></div>
          <div className="text-xl text-gray-500">Loading Dashboard...</div>
        </div>
      </Layout>
    );
  }

  const progressPercent = status?.stats && status.csvRowCount > 0
    ? ((status.stats.totalProcessed / status.csvRowCount) * 100).toFixed(1)
    : 0;

  return (
    <Layout>
      <div className="space-y-6">
        {/* Database Stats */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="bg-white rounded-lg border-2 shadow p-6 border-stone-500">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-gray-500 uppercase tracking-wider">Total Farmers</p>
                <p className="text-3xl font-bold text-gray-900 mt-1">{dbStats?.farmers?.toLocaleString() || 0}</p>
              </div>
              <div className="p-3 bg-blue-50 rounded-full">
                <svg className="w-6 h-6 text-stone-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z" />
                </svg>
              </div>
            </div>
          </div>
          <div className="bg-white rounded-lg shadow p-6 border-2 border-stone-500">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-gray-500 uppercase tracking-wider">Total Farms</p>
                <p className="text-3xl font-bold text-gray-900 mt-1">{dbStats?.farms?.toLocaleString() || 0}</p>
              </div>
              <div className="p-3 bg-emerald-50 rounded-full">
                <svg className="w-6 h-6 text-emerald-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3.055 11H5a2 2 0 012 2v1a2 2 0 002 2 2 2 0 012 2v2.945M8 3.935V5.5A2.5 2.5 0 0010.5 8h.5a2 2 0 012 2 2 2 0 104 0 2 2 0 012-2h1.064M15 20.488V18a2 2 0 012-2h3.064" />
                </svg>
              </div>
            </div>
          </div>
          <div className="bg-white rounded-lg shadow p-6 border-2 border-stone-500">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-gray-500 uppercase tracking-wider">Total Clusters</p>
                <p className="text-3xl font-bold text-gray-900 mt-1">{dbStats?.clusters?.toLocaleString() || 0}</p>
              </div>
              <div className="p-3 bg-purple-50 rounded-full">
                <svg className="w-6 h-6 text-stone-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
                </svg>
              </div>
            </div>
          </div>
        </div>

        {/* Seeder Status */}
        <div className="bg-white rounded-lg shadow border border-gray-200">
          <div className="px-6 py-4 border-b border-gray-200 flex items-center justify-between">
            <h2 className="text-lg font-semibold text-gray-900 flex items-center gap-2">
              <svg className="w-5 h-5 text-stone-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
              </svg>
              Seeder Progress
            </h2>
            <div className="flex items-center gap-3">
              {status?.csvLoaded && (
                <span className="text-sm text-gray-500">
                  CSV: <span className="text-stone-600 font-medium">{status.csvRowCount.toLocaleString()}</span> rows
                </span>
              )}
              <span
                className={`px-3 py-1 rounded-full text-xs font-semibold flex items-center gap-2 ${
                  status?.isRunning
                    ? 'bg-emerald-100 text-green-800'
                    : 'bg-gray-100 text-gray-600'
                }`}
              >
                <span className={`w-2 h-2 rounded-full ${status?.isRunning ? 'bg-stone-500 animate-pulse' : 'bg-gray-400'}`}></span>
                {status?.isRunning ? 'Running' : 'Idle'}
              </span>
            </div>
          </div>

          <div className="p-6">
            {status?.stats ? (
              <div className="space-y-6">
                {/* Progress Bar */}
                <div>
                  <div className="flex justify-between text-sm mb-2">
                    <span className="text-gray-500">Progress</span>
                    <span className="text-emerald-600 font-semibold">{progressPercent}%</span>
                  </div>
                  <div className="w-full bg-gray-200 rounded-full h-3 overflow-hidden">
                    <div
                      className="bg-emerald-500 h-3 rounded-full transition-all duration-500 ease-out"
                      style={{ width: `${progressPercent}%` }}
                    />
                  </div>
                </div>

                {/* Stats Grid */}
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                  <div className="bg-gray-50 rounded-lg p-4 border border-gray-200">
                    <p className="text-xs text-gray-500 uppercase tracking-wider mb-1">Processed</p>
                    <p className="text-2xl font-bold text-gray-900">{status.stats.totalProcessed.toLocaleString()}</p>
                  </div>
                  <div className="bg-emerald-50 rounded-lg p-4 border border-emerald-100">
                    <p className="text-xs text-emerald-600 uppercase tracking-wider mb-1">Seeded</p>
                    <p className="text-2xl font-bold text-emerald-700">{status.stats.seeded.toLocaleString()}</p>
                  </div>
                  <div className="bg-blue-50 rounded-lg p-4 border border-blue-100">
                    <p className="text-xs text-blue-600 uppercase tracking-wider mb-1">Validated</p>
                    <p className="text-2xl font-bold text-blue-700">{status.stats.validated.toLocaleString()}</p>
                  </div>
                  <div className="bg-amber-50 rounded-lg p-4 border border-amber-100">
                    <p className="text-xs text-amber-600 uppercase tracking-wider mb-1">Duplicates</p>
                    <p className="text-2xl font-bold text-amber-700">{status.stats.skippedDuplicate.toLocaleString()}</p>
                  </div>
                  <div className="bg-red-50 rounded-lg p-4 border border-red-100">
                    <p className="text-xs text-red-600 uppercase tracking-wider mb-1">Failed</p>
                    <p className="text-2xl font-bold text-red-700">{status.stats.validationFailed.toLocaleString()}</p>
                  </div>
                  <div className="bg-orange-50 rounded-lg p-4 border border-orange-100">
                    <p className="text-xs text-orange-600 uppercase tracking-wider mb-1">No Cluster</p>
                    <p className="text-2xl font-bold text-orange-700">{status.stats.skippedNoCluster.toLocaleString()}</p>
                  </div>
                  <div className="bg-rose-50 rounded-lg p-4 border border-rose-100">
                    <p className="text-xs text-rose-600 uppercase tracking-wider mb-1">Errors</p>
                    <p className="text-2xl font-bold text-rose-700">{status.stats.errors.toLocaleString()}</p>
                  </div>
                  <div className="bg-gray-50 rounded-lg p-4 border border-gray-200">
                    <p className="text-xs text-gray-500 uppercase tracking-wider mb-1">Batch</p>
                    <p className="text-2xl font-bold text-gray-900">{status.stats.currentBatch}/{status.stats.totalBatches}</p>
                  </div>
                </div>
              </div>
            ) : (
              <div className="text-center py-8 text-gray-500">
                <svg className="w-12 h-12 mx-auto mb-3 text-gray-300" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 17v-2m3 2v-4m3 4v-6m2 10H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                </svg>
                <p>Load a CSV file to begin</p>
              </div>
            )}
          </div>
        </div>

        {/* Controls */}
        <div className="bg-white rounded-lg shadow border border-gray-200">
          <div className="px-6 py-4 border-b border-gray-200">
            <h2 className="text-lg font-semibold text-gray-900 flex items-center gap-2">
              <svg className="w-5 h-5 text-blue-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" />
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
              </svg>
              Controls
            </h2>
          </div>

          <div className="p-6">
            {/* CSV Path */}
            <div className="mb-6">
              <label className="block text-sm font-medium text-gray-700 mb-2">
                CSV File Path
              </label>
              <div className="flex gap-3">
                <input
                  type="text"
                  value={csvPath}
                  onChange={(e) => setCsvPath(e.target.value)}
                  className="flex-1 px-4 py-2 border border-gray-300 rounded-lg text-gray-900 placeholder-gray-400 focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all"
                  placeholder="../farmers NIN.csv"
                />
                <button
                  onClick={() => handleAction('load', { csvPath })}
                  disabled={actionLoading || status?.isRunning}
                  className="px-4 py-2 bg-gray-800 hover:bg-gray-700 text-white rounded-lg font-medium transition-all disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
                >
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12" />
                  </svg>
                  Load
                </button>
              </div>
            </div>

            {/* Action Buttons */}
            <div className="flex flex-wrap gap-3">
              <button
                onClick={() => handleAction('start', { resume: false })}
                disabled={actionLoading || status?.isRunning || !status?.csvLoaded}
                className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg font-medium transition-all disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
              >
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M14.752 11.168l-3.197-2.132A1 1 0 0010 9.87v4.263a1 1 0 001.555.832l3.197-2.132a1 1 0 000-1.664z" />
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
                Start Fresh
              </button>
              <button
                onClick={() => handleAction('start', { resume: true })}
                disabled={actionLoading || status?.isRunning || !status?.csvLoaded}
                className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-medium transition-all disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
              >
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
                </svg>
                Resume
              </button>
              <button
                onClick={() => handleAction('stop')}
                disabled={actionLoading || !status?.isRunning}
                className="px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white rounded-lg font-medium transition-all disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
              >
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 9v6m4-6v6m7-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
                Pause
              </button>
              <button
                onClick={() => handleAction('clear')}
                disabled={actionLoading || status?.isRunning}
                className="px-4 py-2 bg-red-600 hover:bg-red-700 text-white rounded-lg font-medium transition-all disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
              >
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                </svg>
                Clear
              </button>
            </div>
          </div>
        </div>

        {/* Test NIN Validation */}
        <div className="bg-white rounded-lg shadow border border-gray-200">
          <div className="px-6 py-4 border-b border-gray-200">
            <h2 className="text-lg font-semibold text-gray-900 flex items-center gap-2">
              <svg className="w-5 h-5 text-purple-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
              </svg>
              Test NIN Validation
            </h2>
          </div>
          <div className="p-6">
            <div className="flex gap-3 mb-4">
              <input
                type="text"
                value={testNin}
                onChange={(e) => setTestNin(e.target.value.replace(/\D/g, '').slice(0, 11))}
                className="flex-1 px-4 py-2 border border-gray-300 rounded-lg text-gray-900 placeholder-gray-400 focus:ring-2 focus:ring-purple-500 focus:border-transparent transition-all font-mono text-lg tracking-wider"
                placeholder="Enter 11-digit NIN"
                maxLength={11}
              />
              <button
                onClick={handleTestNin}
                disabled={actionLoading || !testNin || testNin.length !== 11}
                className="px-4 py-2 bg-purple-600 hover:bg-purple-700 text-white rounded-lg font-medium transition-all disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
              >
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                </svg>
                Validate
              </button>
            </div>

            {testResult && (
              <div className={`p-4 rounded-lg ${testResult.success ? 'bg-emerald-50 border border-emerald-200' : 'bg-red-50 border border-red-200'}`}>
                <h3 className={`font-semibold flex items-center gap-2 ${testResult.success ? 'text-emerald-700' : 'text-red-700'}`}>
                  {testResult.success ? (
                    <>
                      <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                      </svg>
                      Valid NIN
                    </>
                  ) : (
                    <>
                      <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 14l2-2m0 0l2-2m-2 2l-2-2m2 2l2 2m7-2a9 9 0 11-18 0 9 9 0 0118 0z" />
                      </svg>
                      Invalid NIN
                    </>
                  )}
                </h3>
                {testResult.success ? (
                  <div className="mt-3 grid grid-cols-2 gap-2 text-sm">
                    <p className="text-gray-500">Name: <span className="text-gray-900 font-medium">{testResult.data?.firstName} {testResult.data?.middleName} {testResult.data?.lastName}</span></p>
                    <p className="text-gray-500">Gender: <span className="text-gray-900 font-medium">{testResult.data?.gender || 'N/A'}</span></p>
                    <p className="text-gray-500">DOB: <span className="text-gray-900 font-medium">{testResult.data?.dateOfBirth || 'N/A'}</span></p>
                    <p className="text-gray-500">State: <span className="text-gray-900 font-medium">{testResult.data?.state || 'N/A'}</span></p>
                    <p className="text-gray-500">LGA: <span className="text-gray-900 font-medium">{testResult.data?.lga || 'N/A'}</span></p>
                  </div>
                ) : (
                  <p className="mt-2 text-sm text-red-600">{testResult.error}</p>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Activity Log */}
        <div className="bg-white rounded-lg shadow border border-gray-200">
          <div className="px-6 py-4 border-b border-gray-200 flex items-center justify-between">
            <h2 className="text-lg font-semibold text-gray-900 flex items-center gap-2">
              <svg className="w-5 h-5 text-gray-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
              </svg>
              Activity Log
            </h2>
            <button
              onClick={() => setLogs([])}
              className="text-sm text-gray-500 hover:text-gray-700 transition-colors"
            >
              Clear Log
            </button>
          </div>
          <div className="bg-gray-900 rounded-b-lg p-4 h-64 overflow-y-auto font-mono text-sm">
            {logs.length === 0 ? (
              <p className="text-gray-500">Waiting for activity...</p>
            ) : (
              logs.map((log, i) => (
                <div
                  key={i}
                  className={`mb-1 ${
                    log.includes('✓') ? 'text-emerald-400' : 
                    log.includes('✗') ? 'text-red-400' : 
                    'text-blue-300'
                  }`}
                >
                  {log}
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </Layout>
  );
}