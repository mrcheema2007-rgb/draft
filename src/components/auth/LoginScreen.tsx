/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import {
  Zap,
  User,
  Lock,
  Eye,
  EyeOff,
  LogIn,
  ShieldCheck,
  AlertCircle,
  Loader2,
  UserPlus,
  KeyRound
} from 'lucide-react';
import { AppUser } from '../../types';
import { apiUrl } from '../../utils/api';

interface Props {
  shopName: string;
  needsSetup: boolean;
  onLoginSuccess: (user: AppUser, token: string) => void;
  onSetupComplete: () => void;
}

export const LoginScreen: React.FC<Props> = ({
  shopName,
  needsSetup,
  onLoginSuccess,
  onSetupComplete
}) => {
  const [fullName, setFullName] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const cleanUsername = username.trim();
    if (needsSetup && fullName.trim().length < 2) {
      setError('Please enter the Administrator Full Name (at least 2 characters).');
      return;
    }
    if (!cleanUsername) {
      setError('Please enter your username.');
      return;
    }
    if (!password) {
      setError('Please enter your password.');
      return;
    }

    setIsSubmitting(true);
    try {
      const endpoint = apiUrl(needsSetup ? '/api/auth/setup-admin' : '/api/auth/login');
      const payload = needsSetup
        ? { fullName: fullName.trim(), username: cleanUsername, password }
        : { username: cleanUsername, password };

      const res = await fetch(endpoint, {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest'
        },
        body: JSON.stringify(payload)
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success || !data.user || !data.token) {
        setError(data.message || 'Unable to sign in. Please check your username and password.');
        return;
      }

      if (needsSetup) {
        onSetupComplete();
      }
      onLoginSuccess(data.user, data.token);
    } catch {
      setError('Network error. Unable to connect to the store server.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDemoLogin = async () => {
    setError(null);
    setUsername('muneeb');
    setPassword('123456');
    if (needsSetup) {
      setFullName('Muneeb');
    }

    setIsSubmitting(true);
    try {
      const endpoint = apiUrl(needsSetup ? '/api/auth/setup-admin' : '/api/auth/login');
      const payload = needsSetup
        ? { fullName: 'Muneeb', username: 'muneeb', password: '123456' }
        : { username: 'muneeb', password: '123456' };

      const res = await fetch(endpoint, {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest'
        },
        body: JSON.stringify(payload)
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success || !data.user || !data.token) {
        setError(data.message || 'Unable to sign in with demo account.');
        return;
      }

      if (needsSetup) {
        onSetupComplete();
      }
      onLoginSuccess(data.user, data.token);
    } catch {
      setError('Network error. Unable to connect to the store server.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-100 flex flex-col justify-center items-center p-4 text-slate-900">
      <div className="w-full max-w-md bg-white rounded-3xl shadow-xl border border-slate-200 overflow-hidden">
        {/* Store Header Banner */}
        <div className="bg-slate-900 text-white px-6 py-7 text-center relative overflow-hidden border-b border-slate-800">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-gradient-to-tr from-amber-600 to-amber-400 text-slate-950 flex items-center justify-center shadow-lg mb-3">
            <Zap className="w-8 h-8 fill-current" />
          </div>
          <h1 className="text-xl font-extrabold tracking-tight text-white">
            {shopName || 'Al Haseeb Electric Store'}
          </h1>
          <p className="text-xs text-slate-300 mt-1">
            {needsSetup
              ? 'First-Time Store Administrator Setup'
              : 'Sign in with your store account'}
          </p>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {needsSetup && (
            <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs flex items-start gap-2.5">
              <ShieldCheck className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <div>
                <p className="font-bold">Create Store Admin Account</p>
                <p className="text-[11px] text-amber-800 mt-0.5 leading-relaxed">
                  Set up the primary Admin username and password once. After setup, you can add Staff accounts from User Management.
                </p>
              </div>
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-start gap-2"
            >
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <span className="font-medium leading-relaxed">{error}</span>
            </div>
          )}

          {needsSetup && (
            <div>
              <label
                htmlFor="setup-fullname"
                className="block text-xs font-bold text-slate-700 mb-1.5"
              >
                Full Name
              </label>
              <div className="relative">
                <UserPlus className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  id="setup-fullname"
                  type="text"
                  autoComplete="name"
                  value={fullName}
                  onChange={(e) => {
                    setFullName(e.target.value);
                    if (error) setError(null);
                  }}
                  placeholder="e.g., Muhammad Rizwan Cheema"
                  disabled={isSubmitting}
                  className="w-full min-h-[44px] pl-10 pr-3.5 py-2.5 rounded-xl border border-slate-300 bg-slate-50 focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-amber-500 text-sm text-slate-900"
                />
              </div>
            </div>
          )}

          <div>
            <label
              htmlFor="login-username"
              className="block text-xs font-bold text-slate-700 mb-1.5"
            >
              Username
            </label>
            <div className="relative">
              <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                id="login-username"
                type="text"
                autoComplete="username"
                autoCapitalize="none"
                autoCorrect="off"
                value={username}
                onChange={(e) => {
                  setUsername(e.target.value);
                  if (error) setError(null);
                }}
                placeholder="Enter username"
                disabled={isSubmitting}
                className="w-full min-h-[44px] pl-10 pr-3.5 py-2.5 rounded-xl border border-slate-300 bg-slate-50 focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-amber-500 text-sm text-slate-900"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="login-password"
              className="block text-xs font-bold text-slate-700 mb-1.5"
            >
              Password
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                id="login-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete={needsSetup ? 'new-password' : 'current-password'}
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  if (error) setError(null);
                }}
                placeholder={needsSetup ? 'Create password (min 6 chars)' : 'Enter password'}
                disabled={isSubmitting}
                className="w-full min-h-[44px] pl-10 pr-12 py-2.5 rounded-xl border border-slate-300 bg-slate-50 focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-amber-500 text-sm text-slate-900"
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-2 top-1/2 -translate-y-1/2 p-2 text-slate-500 hover:text-slate-800 rounded-lg"
                aria-label={showPassword ? 'Hide Password' : 'Show Password'}
                title={showPassword ? 'Hide Password' : 'Show Password'}
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full min-h-[46px] mt-2 flex items-center justify-center gap-2 py-3 px-4 bg-amber-500 hover:bg-amber-400 active:scale-[0.99] text-slate-950 font-bold rounded-xl text-sm shadow-md transition-all disabled:opacity-60 disabled:pointer-events-none"
          >
            {isSubmitting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>{needsSetup ? 'Creating Admin...' : 'Signing In...'}</span>
              </>
            ) : (
              <>
                <LogIn className="w-4 h-4" />
                <span>{needsSetup ? 'Create Admin & Login' : 'Login'}</span>
              </>
            )}
          </button>

          <div className="pt-2 border-t border-slate-200">
            <button
              type="button"
              onClick={handleDemoLogin}
              disabled={isSubmitting}
              className="w-full min-h-[42px] flex items-center justify-center gap-2 py-2.5 px-4 bg-slate-100 hover:bg-slate-200 active:bg-slate-300 text-slate-800 font-semibold rounded-xl text-xs border border-slate-300 transition-all disabled:opacity-60 disabled:pointer-events-none"
            >
              <KeyRound className="w-4 h-4 text-amber-600 shrink-0" />
              <span>Demo Admin Login (muneeb / 123456)</span>
            </button>
          </div>
        </form>

        <div className="px-6 py-3.5 bg-slate-50 border-t border-slate-200 text-center text-[11px] text-slate-500">
          Authorized store personnel only · Secure session protection
        </div>
      </div>
    </div>
  );
};
