'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import Layout from '../components/Layout';

interface Job {
  id: string;
  fileName: string;
  fileUrl: string;
  fileSize: number;
  totalRows: number;
  uniqueNINs: number;
  status: string;
  lastProcessedRow: number;
  processedCount: number;
  validatedCount: number;
  failedCount: number;
  seededCount: number;
  duplicateCount: number;
  noClusterCount: number;
  errorCount: number;
  startedAt?: string;
  completedAt?: string;
  createdAt: string;
  errorMessage?: string;
}

interface DBStats {
  farmers: number;
  farms: number;
  clusters: number;
}

export default function Dashboard() {
  const [jobs, setJobs] = useState<Job[]>([]);
  const [dbStats, setDbStats] = useState<DBStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);
  const [isRunning, setIsRunning] = useState(false);
  const [currentJobId, setCurrentJobId] = useState<string | null>(null);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [logs, setLogs] = useState<string[]>([]);
  const fileInputRef = useRef<HTMLInputElement>(null);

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
        setJobs(data.jobs || []);
        setIsRunning(data.isRunning);
        setCurrentJobId(data.currentJobId);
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

  const handleFileUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    if (!file.name.endsWith('.csv')) {
      addLog('✗ Error: Only CSV files are allowed');
      return;
    }

    setActionLoading(true);
    setUploadProgress(0);
    addLog(`Uploading file: ${file.name}`);

    try {
      const formData = new FormData();
      formData.append('file', file);

      const res = await fetch('/api/upload', {
        method: 'POST',
        body: formData,
      });

      const data = await res.json();

      if (data.success) {
        addLog(`✓ File uploaded successfully`);
        addLog(`  Total rows: ${data.job.totalRows}, Unique NINs: ${data.job.uniqueNINs}`);
        fetchStatus();
      } else {
        addLog(`✗ Upload failed: ${data.error}`);
      }
    } catch (error: any) {
      addLog(`✗ Error: ${error.message}`);
    } finally {
      setActionLoading(false);
      setUploadProgress(0);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const handleAction = async (action: string, jobId?: string) => {
    setActionLoading(true);
    addLog(`Action: ${action}`);

    try {
      const res = await fetch('/api/seeder', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, jobId }),
      });

      const data = await res.json();

      if (data.success) {
        addLog(`✓ ${action}: ${data.message || 'Success'}`);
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

  if (loading) {
    return (
      <Layout>
        <div className="flex flex-col items-center justify-center h-64 gap-4">
          <div className="w-12 h-12 border-4 border-blue-500 border-t-transparent rounded-full animate-spin"></div>
          <div className="text-xl text-gray-500">Loading Dashboard...</div>
        </div>
      </Layout>
    );
  }

  return (
    <Layout>
      <div className="space-y-6">
        {/* Database Stats */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="bg-white rounded-lg shadow p-6 border-2 border-blue-500">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-gray-500 uppercase tracking-wider">Total Farmers</p>
                <p className="text-3xl font-bold text-gray-900 mt-1">{dbStats?.farmers?.toLocaleString() || 0}</p>
              </div>
              <div className="p-3 bg-blue-50 rounded-full">
                <svg className="w-6 h-6 text-blue-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z" />
                </svg>
              </div>
            </div>
          </div>
          <div className="bg-white rounded-lg shadow p-6 border-2 border-emerald-500">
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
          <div className="bg-white rounded-lg shadow p-6 border-2 border-purple-500">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-gray-500 uppercase tracking-wider">Total Clusters</p>
                <p className="text-3xl font-bold text-gray-900 mt-1">{dbStats?.clusters?.toLocaleString() || 0}</p>
              </div>
              <div className="p-3 bg-purple-50 rounded-full">
                <svg className="w-6 h-6 text-purple-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
                </svg>
              </div>
            </div>
          </div>
        </div>

        {/* File Upload Section */}
        <div className="bg-white rounded-lg shadow border border-gray-200">
          <div className="px-6 py-4 border-b border-gray-200">
            <h2 className="text-xl font-semibold text-gray-900">📁 Upload CSV File</h2>
            <p className="text-sm text-gray-500 mt-1">Upload a CSV file containing farmer NIN data to start seeding</p>
          </div>
          <div className="p-6">
            <div className="flex items-center gap-4">
              <input
                ref={fileInputRef}
                type="file"
                accept=".csv"
                onChange={handleFileUpload}
                disabled={actionLoading || isRunning}
                className="block w-full text-sm text-gray-500 file:mr-4 file:py-2 file:px-4 file:rounded-lg file:border-0 file:text-sm file:font-semibold file:bg-blue-50 file:text-blue-700 hover:file:bg-blue-100 disabled:opacity-50"
              />
              {uploadProgress > 0 && uploadProgress < 100 && (
                <div className="flex-1">
                  <div className="h-2 bg-gray-200 rounded-full overflow-hidden">
                    <div 
                      className="h-full bg-blue-500 transition-all duration-300"
                      style={{ width: `${uploadProgress}%` }}
                    />
                  </div>
                  <p className="text-xs text-gray-500 mt-1">{uploadProgress}%</p>
                </div>
              )}
            </div>
            <p className="text-xs text-gray-400 mt-2">
              Files are uploaded to AWS S3 for secure storage. Supported format: CSV
            </p>
          </div>
        </div>

        {/* Jobs List */}
        <div className="bg-white rounded-lg shadow border border-gray-200">
          <div className="px-6 py-4 border-b border-gray-200">
            <h2 className="text-xl font-semibold text-gray-900">📋 Seeding Jobs</h2>
            <p className="text-sm text-gray-500 mt-1">Manage and monitor your seeding jobs</p>
          </div>
          <div className="divide-y divide-gray-200">
            {jobs.length === 0 ? (
              <div className="p-8 text-center text-gray-500">
                <p>No jobs yet. Upload a CSV file to get started.</p>
              </div>
            ) : (
              jobs.map(job => {
                const progress = job.totalRows > 0 ? (job.lastProcessedRow / job.totalRows) * 100 : 0;
                const statusColor = {
                  pending: 'bg-gray-100 text-gray-800',
                  processing: 'bg-blue-100 text-blue-800',
                  completed: 'bg-emerald-100 text-emerald-800',
                  failed: 'bg-red-100 text-red-800',
                  paused: 'bg-yellow-100 text-yellow-800',
                }[job.status] || 'bg-gray-100 text-gray-800';

                return (
                  <div key={job.id} className="p-6">
                    <div className="flex items-start justify-between">
                      <div className="flex-1">
                        <div className="flex items-center gap-3 mb-2">
                          <h3 className="font-semibold text-gray-900">{job.fileName}</h3>
                          <span className={`px-2 py-1 rounded-full text-xs font-medium ${statusColor}`}>
                            {job.status}
                          </span>
                          {currentJobId === job.id && isRunning && (
                            <span className="flex items-center gap-1 text-xs text-blue-600">
                              <div className="w-2 h-2 bg-blue-600 rounded-full animate-pulse"></div>
                              Running
                            </span>
                          )}
                        </div>
                        
                        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-3 text-sm">
                          <div>
                            <span className="text-gray-500">Total Rows:</span>
                            <span className="ml-2 font-medium">{job.totalRows.toLocaleString()}</span>
                          </div>
                          <div>
                            <span className="text-gray-500">Unique NINs:</span>
                            <span className="ml-2 font-medium">{job.uniqueNINs.toLocaleString()}</span>
                          </div>
                          <div>
                            <span className="text-gray-500">Seeded:</span>
                            <span className="ml-2 font-medium text-emerald-600">{job.seededCount}</span>
                          </div>
                          <div>
                            <span className="text-gray-500">Errors:</span>
                            <span className="ml-2 font-medium text-red-600">{job.errorCount}</span>
                          </div>
                        </div>

                        {job.status === 'processing' || job.status === 'paused' ? (
                          <div className="mb-3">
                            <div className="flex justify-between items-center mb-1">
                              <span className="text-xs text-gray-500">Progress</span>
                              <span className="text-xs font-medium text-gray-700">{progress.toFixed(1)}%</span>
                            </div>
                            <div className="h-2 bg-gray-200 rounded-full overflow-hidden">
                              <div 
                                className="h-full bg-blue-500 transition-all duration-300"
                                style={{ width: `${progress}%` }}
                              />
                            </div>
                            <p className="text-xs text-gray-500 mt-1">
                              {job.lastProcessedRow.toLocaleString()} / {job.totalRows.toLocaleString()} rows processed
                            </p>
                          </div>
                        ) : null}

                        <div className="flex flex-wrap gap-2 mt-4">
                          {job.status === 'pending' && (
                            <button
                              onClick={() => handleAction('start', job.id)}
                              disabled={actionLoading || isRunning}
                              className="px-3 py-1.5 bg-blue-500 text-white text-sm rounded-lg hover:bg-blue-600 disabled:opacity-50 disabled:cursor-not-allowed"
                            >
                              ▶️ Start
                            </button>
                          )}
                          
                          {job.status === 'paused' && (
                            <button
                              onClick={() => handleAction('start', job.id)}
                              disabled={actionLoading || isRunning}
                              className="px-3 py-1.5 bg-blue-500 text-white text-sm rounded-lg hover:bg-blue-600 disabled:opacity-50 disabled:cursor-not-allowed"
                            >
                              ▶️ Resume
                            </button>
                          )}
                          
                          {job.status === 'processing' && currentJobId === job.id && (
                            <button
                              onClick={() => handleAction('pause', job.id)}
                              disabled={actionLoading}
                              className="px-3 py-1.5 bg-yellow-500 text-white text-sm rounded-lg hover:bg-yellow-600 disabled:opacity-50 disabled:cursor-not-allowed"
                            >
                              ⏸️ Pause
                            </button>
                          )}
                          
                          {(job.status === 'completed' || job.status === 'failed' || job.status === 'pending') && (
                            <button
                              onClick={() => handleAction('delete', job.id)}
                              disabled={actionLoading || (isRunning && currentJobId === job.id)}
                              className="px-3 py-1.5 bg-red-500 text-white text-sm rounded-lg hover:bg-red-600 disabled:opacity-50 disabled:cursor-not-allowed"
                            >
                              🗑️ Delete
                            </button>
                          )}
                        </div>

                        {job.errorMessage && (
                          <div className="mt-3 p-2 bg-red-50 border border-red-200 rounded text-xs text-red-700">
                            <strong>Error:</strong> {job.errorMessage}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Logs */}
        <div className="bg-white rounded-lg shadow border border-gray-200">
          <div className="px-6 py-4 border-b border-gray-200">
            <h2 className="text-xl font-semibold text-gray-900">📊 Activity Logs</h2>
          </div>
          <div className="p-4 bg-gray-900 rounded-b-lg">
            <div className="font-mono text-sm space-y-1 max-h-64 overflow-y-auto">
              {logs.length === 0 ? (
                <div className="text-gray-500">No logs yet...</div>
              ) : (
                logs.map((log, i) => (
                  <div key={i} className="text-gray-300">
                    {log}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>
    </Layout>
  );
}
