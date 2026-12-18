import React, { useState } from 'react';
import {
  AlertCircle,
  Eye,
  EyeOff,
  Lock,
  LogIn,
  Moon,
  Sun,
  User,
} from 'lucide-react';
import { BUSINESS_INFO } from '../constants';
import { useTheme } from '../context/ThemeContext';
import {
  ALLOWED_USERS,
  loginUser,
  type AuthSession,
} from '../utils/auth';

interface LoginPageProps {
  onLoginSuccess: (session: AuthSession) => void;
}

export const LoginPage: React.FC<LoginPageProps> = ({ onLoginSuccess }) => {
  const { theme, toggleTheme } = useTheme();
  const [username, setUsername] = useState<string>('');
  const [password, setPassword] = useState<string>('');
  const [showPassword, setShowPassword] = useState<boolean>(false);
  const [error, setError] = useState<string>('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const res = loginUser(username, password);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    setError('');
    onLoginSuccess(res.session);
  };

  return (
    <div className="relative flex min-h-screen items-center justify-center bg-[#F4F5F7] p-4 text-[#111827] transition-colors dark:bg-[#0D0E11] dark:text-[#F9FAFB]">
      {/* Theme Toggle */}
      <button
        type="button"
        onClick={toggleTheme}
        title={theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
        aria-label="Toggle color theme"
        className="fixed right-4 top-4 inline-flex h-9 w-9 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-600 shadow-sm transition hover:bg-slate-100 hover:text-slate-900 dark:border-white/10 dark:bg-[#17181C] dark:text-amber-300 dark:hover:bg-white/10"
      >
        {theme === 'dark' ? (
          <Sun className="h-4 w-4" />
        ) : (
          <Moon className="h-4 w-4" />
        )}
      </button>

      <div className="bento-card w-full max-w-md p-6 sm:p-8">
        {/* Brand Header */}
        <div className="flex flex-col items-center text-center">
          <img
            src="/logo.png"
            alt={BUSINESS_INFO.name}
            className="h-12 w-auto object-contain"
          />
          <h1 className="mt-3 text-xl font-extrabold tracking-tight text-slate-900 dark:text-[#F9FAFB]">
            {BUSINESS_INFO.name}
          </h1>
          <p className="mt-1 text-xs font-medium text-slate-500 dark:text-[#9CA3AF]">
            POS &amp; CRM Staff Sign In
          </p>
        </div>

        {/* Quick Staff Pills */}
        <div className="mt-6">
          <p className="mb-2 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-[#9CA3AF]">
            Quick Select Staff
          </p>
          <div className="grid grid-cols-4 gap-1.5">
            {ALLOWED_USERS.map((staff) => {
              const selected =
                username.trim().toLowerCase() === staff.toLowerCase();
              return (
                <button
                  key={staff}
                  type="button"
                  onClick={() => {
                    setUsername(staff);
                    setError('');
                  }}
                  className={`rounded-lg border px-2 py-1.5 text-xs font-bold transition ${
                    selected
                      ? 'border-[#16A34A] bg-[#ECFDF5] text-[#15803D] dark:border-emerald-400/40 dark:bg-emerald-500/20 dark:text-[#86EFAC]'
                      : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-white/10 dark:bg-[#0D0E11] dark:text-[#9CA3AF] dark:hover:text-white'
                  }`}
                >
                  {staff}
                </button>
              );
            })}
          </div>
        </div>

        {/* Login Form */}
        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div>
            <label
              htmlFor="rdc-login-username"
              className="mb-1.5 block text-xs font-bold text-slate-700 dark:text-[#F9FAFB]"
            >
              Username
            </label>
            <div className="relative">
              <User className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                id="rdc-login-username"
                type="text"
                autoComplete="username"
                autoFocus
                value={username}
                onChange={(e) => {
                  setUsername(e.target.value);
                  if (error) setError('');
                }}
                placeholder="Enter staff name"
                className="pos-input h-10 w-full border border-slate-200 bg-slate-50 pl-9 pr-3 text-sm font-semibold dark:border-white/10 dark:bg-[#0D0E11]"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="rdc-login-password"
              className="mb-1.5 block text-xs font-bold text-slate-700 dark:text-[#F9FAFB]"
            >
              Password
            </label>
            <div className="relative">
              <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                id="rdc-login-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  if (error) setError('');
                }}
                placeholder="Enter PIN / password"
                className="pos-input h-10 w-full border border-slate-200 bg-slate-50 pl-9 pr-10 text-sm font-semibold dark:border-white/10 dark:bg-[#0D0E11]"
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-slate-400 hover:text-slate-700 dark:hover:text-white"
              >
                {showPassword ? (
                  <EyeOff className="h-4 w-4" />
                ) : (
                  <Eye className="h-4 w-4" />
                )}
              </button>
            </div>
          </div>

          {error && (
            <div
              role="alert"
              className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700 dark:border-rose-400/30 dark:bg-rose-500/15 dark:text-[#FCA5A5]"
            >
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <button
            type="submit"
            className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-[#16A34A] px-4 text-sm font-bold text-white shadow-sm transition hover:bg-[#15803D]"
          >
            <LogIn className="h-4 w-4" />
            Sign In
          </button>
        </form>

        <p className="mt-4 text-center text-[11px] text-slate-500 dark:text-[#9CA3AF]">
          Session stays signed in for 7 days on this device.
        </p>
      </div>
    </div>
  );
};

