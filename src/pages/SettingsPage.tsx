import React, { useState } from 'react';
import {
  Check,
  Cloud,
  Copy,
  Database,
  HardDrive,
  Moon,
  Palette,
  RefreshCw,
  Sun,
  Trash2,
} from 'lucide-react';
import { SUPABASE_SETUP_SQL } from '../constants';
import { useTheme } from '../context/ThemeContext';
import { clearDemoData, type ConnectionStatus } from '../lib/dataService';
import {
  getSupabaseCredentials,
  saveLocalSupabaseCredentials,
} from '../lib/supabase';

interface SettingsPageProps {
  status: ConnectionStatus;
  onRefreshStatus: () => Promise<void>;
}

export const SettingsPage: React.FC<SettingsPageProps> = ({
  status,
  onRefreshStatus,
}) => {
  const { theme, setTheme } = useTheme();
  const creds = getSupabaseCredentials();
  const [urlInput, setUrlInput] = useState(
    creds.source === 'localStorage' ? creds.url : ''
  );
  const [keyInput, setKeyInput] = useState(
    creds.source === 'localStorage' ? creds.anonKey : ''
  );
  const [copiedSql, setCopiedSql] = useState(false);
  const [testing, setTesting] = useState(false);
  const [demoCleared, setDemoCleared] = useState(false);

  const handleCopySql = async () => {
    await navigator.clipboard.writeText(SUPABASE_SETUP_SQL);
    setCopiedSql(true);
    setTimeout(() => setCopiedSql(false), 2000);
  };

  const handleTest = async () => {
    setTesting(true);
    try {
      await onRefreshStatus();
    } finally {
      setTesting(false);
    }
  };

  const handleSaveLocalCreds = async (e: React.FormEvent) => {
    e.preventDefault();
    saveLocalSupabaseCredentials(urlInput, keyInput);
    await handleTest();
  };

  const handleClearLocalCreds = async () => {
    saveLocalSupabaseCredentials('', '');
    setUrlInput('');
    setKeyInput('');
    await handleTest();
  };

  const handleClearDemo = () => {
    clearDemoData();
    setDemoCleared(true);
    setTimeout(() => setDemoCleared(false), 2500);
  };

  return (
    <div className="mx-auto max-w-4xl space-y-5 px-3 py-5 sm:px-6">
      {/* Appearance / Theme Card */}
      <div className="bento-card p-5">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-blue-500/15 text-blue-500 dark:bg-blue-500/20 dark:text-sky-300">
              <Palette className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-[#F9FAFB]">
                Appearance / Theme
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-[#9CA3AF]">
                Switch between Obsidian Dark Mode and Crisp Light Mode. Print receipts always stay pure white &amp; black.
              </p>
            </div>
          </div>

          <div className="inline-flex items-center rounded-xl border border-slate-200 bg-slate-100 p-1 dark:border-white/10 dark:bg-[#0D0E11]">
            <button
              type="button"
              onClick={() => setTheme('dark')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-bold transition ${
                theme === 'dark'
                  ? 'bg-[#17181C] text-white shadow-sm ring-1 ring-white/10'
                  : 'text-slate-600 hover:text-slate-900 dark:text-[#9CA3AF] dark:hover:text-white'
              }`}
            >
              <Moon className="h-3.5 w-3.5 text-sky-400" />
              Dark Mode
            </button>
            <button
              type="button"
              onClick={() => setTheme('light')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-bold transition ${
                theme === 'light'
                  ? 'bg-white text-slate-900 shadow-sm ring-1 ring-slate-200'
                  : 'text-slate-600 hover:text-slate-900 dark:text-[#9CA3AF] dark:hover:text-white'
              }`}
            >
              <Sun className="h-3.5 w-3.5 text-amber-500" />
              Light Mode
            </button>
          </div>
        </div>

        {/* Live Mini Bento Theme Preview */}
        <div
          className={`mt-4 grid grid-cols-3 gap-2.5 rounded-xl border p-3 transition ${
            theme === 'dark'
              ? 'border-white/10 bg-[#0D0E11]'
              : 'border-slate-200 bg-[#F4F5F7]'
          }`}
        >
          <div className="rounded-lg bg-white p-2.5 shadow-xs">
            <span className="block text-[10px] font-semibold text-slate-500">
              Spotlight KPI
            </span>
            <span className="font-mono text-xs font-extrabold text-slate-900">
              ₹24,580.00
            </span>
          </div>
          <div
            className={`rounded-lg border p-2.5 ${
              theme === 'dark'
                ? 'border-white/10 bg-[#17181C] text-[#F9FAFB]'
                : 'border-slate-200 bg-white text-slate-900'
            }`}
          >
            <span className="block text-[10px] font-semibold text-[#86EFAC] dark:text-[#86EFAC]">
              Collected
            </span>
            <span className="font-mono text-xs font-extrabold">₹19,200.00</span>
          </div>
          <div
            className={`rounded-lg border p-2.5 ${
              theme === 'dark'
                ? 'border-white/10 bg-[#17181C] text-[#F9FAFB]'
                : 'border-slate-200 bg-white text-slate-900'
            }`}
          >
            <span className="block text-[10px] font-semibold text-amber-500">
              Pending
            </span>
            <span className="font-mono text-xs font-extrabold">₹5,380.00</span>
          </div>
        </div>
      </div>

      {/* Connection Status Card */}
      <div className="bento-card p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <div
              className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${
                status.connected
                  ? 'bg-emerald-100 text-emerald-700'
                  : 'bg-amber-100 text-amber-800'
              }`}
            >
              {status.connected ? (
                <Cloud className="h-6 w-6" />
              ) : (
                <HardDrive className="h-6 w-6" />
              )}
            </div>
            <div>
              <h2 className="text-base font-extrabold text-slate-900 dark:text-[#F9FAFB]">
                {status.connected
                  ? 'Supabase Live — Cloud Sync Active'
                  : status.mode === 'supabase'
                    ? 'Supabase Keys Found — Database Setup Needed'
                    : 'Running in Demo Mode (localStorage)'}
              </h2>
              <p className="mt-0.5 text-xs text-slate-600 dark:text-[#9CA3AF]">
                {status.connected
                  ? `Active credentials source: ${
                      status.source === 'env'
                        ? '.env (VITE_SUPABASE_URL & VITE_SUPABASE_ANON_KEY)'
                        : 'Browser localStorage'
                    }`
                  : status.mode === 'supabase'
                    ? `Credentials loaded from ${
                        status.source === 'env' ? '.env' : 'localStorage'
                      }, but the database query failed. Run the SQL snippet below in your Supabase SQL Editor to create tables and grant anon permissions.`
                    : 'Supabase env keys are not configured. All bills & customers are saved locally in this browser.'}
              </p>
              {status.error && (
                <p className="mt-1.5 rounded bg-rose-50 px-2.5 py-1 text-xs font-semibold text-rose-700 border border-rose-200">
                  Connection Error: {status.error}
                </p>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={handleTest}
            disabled={testing}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-bold text-slate-800 hover:bg-slate-50 disabled:opacity-50 dark:border-white/10 dark:bg-[#0D0E11] dark:text-[#F9FAFB] dark:hover:bg-white/5"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${testing ? 'animate-spin' : ''}`} />
            Test Connection
          </button>
        </div>
      </div>

      {/* Environment Variable Instructions + Quick Browser Override */}
      <div className="bento-card p-5">
        <div className="mb-3 flex items-center gap-2">
          <Database className="h-4 w-4 text-slate-700 dark:text-sky-300" />
          <h3 className="text-sm font-extrabold uppercase tracking-wide text-slate-900 dark:text-[#F9FAFB]">
            1. Configure Supabase Keys
          </h3>
        </div>
        <p className="text-xs leading-relaxed text-slate-600 dark:text-[#9CA3AF]">
          For production deployment, create a <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-slate-900 dark:bg-white/10 dark:text-[#F9FAFB]">.env</code> file in the project root with:
        </p>
        <pre className="mt-2 overflow-x-auto rounded-lg bg-slate-900 p-3 font-mono text-xs text-slate-100">
{`VITE_SUPABASE_URL=https://your-project-id.supabase.co
VITE_SUPABASE_ANON_KEY=your-anon-public-key`}
        </pre>

        {creds.source !== 'env' && (
          <form onSubmit={handleSaveLocalCreds} className="mt-4 space-y-3 border-t border-slate-100 pt-4">
            <p className="text-xs font-bold text-slate-700">
              Or connect immediately from this browser (saved in localStorage):
            </p>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <input
                type="url"
                value={urlInput}
                onChange={(e) => setUrlInput(e.target.value)}
                placeholder="https://xxxx.supabase.co"
                className="pos-input rounded-lg border border-slate-300 px-3 py-2 text-xs font-medium text-slate-900"
              />
              <input
                type="text"
                value={keyInput}
                onChange={(e) => setKeyInput(e.target.value)}
                placeholder="Supabase Anon Key"
                className="pos-input rounded-lg border border-slate-300 px-3 py-2 text-xs font-medium text-slate-900"
              />
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="submit"
                className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-bold text-white hover:bg-slate-800"
              >
                Save &amp; Connect
              </button>
              {creds.source === 'localStorage' && (
                <button
                  type="button"
                  onClick={handleClearLocalCreds}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
                >
                  Disconnect &amp; Use Demo Mode
                </button>
              )}
            </div>
          </form>
        )}
      </div>

      {/* Copyable SQL Setup Snippet */}
      <div className="bento-card p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-extrabold uppercase tracking-wide text-slate-900 dark:text-[#F9FAFB]">
              2. Supabase SQL Schema Setup
            </h3>
            <p className="text-xs text-slate-500 dark:text-[#9CA3AF]">
              Run this SQL in your Supabase Dashboard → SQL Editor to create{' '}
              <code>customers</code> and <code>bills</code> (starting at Bill No{' '}
              <code>000001</code>).
            </p>
          </div>
          <button
            type="button"
            onClick={handleCopySql}
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-bold text-white hover:bg-slate-800"
          >
            {copiedSql ? (
              <>
                <Check className="h-3.5 w-3.5 text-emerald-400" />
                Copied SQL!
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" />
                Copy SQL Snippet
              </>
            )}
          </button>
        </div>

        <pre className="max-h-80 overflow-auto rounded-lg bg-slate-900 p-4 font-mono text-xs leading-relaxed text-slate-100">
          {SUPABASE_SETUP_SQL}
        </pre>
      </div>

      {/* Demo Data Management */}
      <div className="bento-card p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-extrabold uppercase tracking-wide text-slate-900 dark:text-[#F9FAFB]">
              Local Demo Storage
            </h3>
            <p className="text-xs text-slate-500 dark:text-[#9CA3AF]">
              Clear all bills and customers stored locally in browser demo mode.
            </p>
          </div>
          <button
            type="button"
            onClick={handleClearDemo}
            className="inline-flex items-center gap-1.5 rounded-lg border border-rose-300 bg-rose-50 px-3.5 py-2 text-xs font-bold text-rose-800 hover:bg-rose-100"
          >
            <Trash2 className="h-3.5 w-3.5" />
            {demoCleared ? 'Demo Data Cleared!' : 'Clear Local Demo Data'}
          </button>
        </div>
      </div>
    </div>
  );
};

