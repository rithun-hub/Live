import React, { useState, useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { LogIn, UserPlus, Clock, ArrowLeft, KeyRound, RefreshCw } from 'lucide-react';
import { LiveLogo } from '../components/brand/LiveLogo';
import { useAuth } from '../contexts/AuthContext';
import { useTheme } from '../contexts/ThemeContext';

export const AuthPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const initialMode = searchParams.get('mode') === 'register' ? 'register' : 'login';
  const redirect = searchParams.get('redirect') || '/';

  const [mode, setMode] = useState<'login' | 'register' | 'forgot'>(initialMode);
  const { login, register, forgotPassword, resetPassword } = useAuth();
  const { effectiveTheme, istHour } = useTheme();
  const navigate = useNavigate();

  // Login fields
  const [emailOrUsername, setEmailOrUsername] = useState('');
  const [password, setPassword] = useState('');

  // Register fields
  const [regEmail, setRegEmail] = useState('');
  const [regUsername, setRegUsername] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [displayName, setDisplayName] = useState('');

  // Forgot Password fields
  const [forgotStep, setForgotStep] = useState<'request' | 'reset'>('request');
  const [resetEmail, setResetEmail] = useState('');
  const [resetOtp, setResetOtp] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [devResetOtp, setDevResetOtp] = useState<string | undefined>(undefined);
  const [resendCooldown, setResendCooldown] = useState(0);

  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = setInterval(() => {
      setResendCooldown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [resendCooldown]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    setError(null);
    setSuccessMessage(null);

    try {
      await login({ emailOrUsername, password });
      navigate(redirect);
    } catch (err: any) {
      setError(err.message || 'Login failed. Please verify credentials.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMessage(null);

    if (regPassword !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setIsLoading(true);

    try {
      const normalizedEmail = regEmail.trim().toLowerCase();
      await register({
        email: normalizedEmail,
        username: regUsername.trim(),
        password: regPassword,
        displayName: (displayName || regUsername).trim(),
      });

      setEmailOrUsername(normalizedEmail);
      setPassword('');
      setRegPassword('');
      setConfirmPassword('');
      setMode('login');
      setSuccessMessage('Account created successfully. Please sign in with your password.');
    } catch (err: any) {
      setError(err.message || 'Registration failed.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleRequestReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    setError(null);
    setSuccessMessage(null);

    try {
      const res = await forgotPassword(resetEmail.trim());
      setForgotStep('reset');
      setResendCooldown(60);
      setDevResetOtp(res.devOtp);
      setSuccessMessage(res.message || 'If an active account exists, a 6-digit recovery code has been sent.');
    } catch (err: any) {
      setError(err.message || 'Failed to initiate password recovery.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleConfirmReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    setError(null);
    setSuccessMessage(null);

    try {
      await resetPassword({
        email: resetEmail.trim(),
        otp: resetOtp.trim(),
        newPassword,
      });

      setEmailOrUsername(resetEmail.trim().toLowerCase());
      setPassword('');
      setResetOtp('');
      setNewPassword('');
      setDevResetOtp(undefined);
      setForgotStep('request');
      setMode('login');
      setSuccessMessage('Password reset successfully. Sign in with your new password.');
    } catch (err: any) {
      setError(err.message || 'Failed to reset password. Check your code and try again.');
    } finally {
      setIsLoading(false);
    }
  };

  const openForgotMode = () => {
    setMode('forgot');
    setForgotStep('request');
    setError(null);
    setSuccessMessage(null);
    setResetOtp('');
    setNewPassword('');
    setDevResetOtp(undefined);
    if (emailOrUsername.includes('@')) {
      setResetEmail(emailOrUsername);
    }
  };

  return (
    <div className="min-h-[80vh] flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-white dark:bg-[#15171a] rounded-3xl border border-zinc-200 dark:border-[#22252a] shadow-xl p-6 sm:p-8 space-y-6">
        {/* Brand Header */}
        <div className="text-center space-y-2">
          <div className="inline-block">
            <LiveLogo size="lg" />
          </div>
          <p className="text-xs text-zinc-500">
            {mode === 'login' && 'Sign in to access your broadcasts, meetings, and downloads'}
            {mode === 'register' && 'Create your LIVE account for ultra-low latency streams'}
            {mode === 'forgot' && 'Recover access to your LIVE account'}
          </p>
        </div>

        {/* IST Login Theme Badge */}
        <div className="p-2.5 rounded-xl bg-zinc-50 dark:bg-[#111316] border border-zinc-200 dark:border-[#26292e] flex items-center justify-between text-[11px] text-zinc-500">
          <div className="flex items-center gap-1.5">
            <Clock size={13} className="text-[#e04f38]" />
            <span>IST Login Theme:</span>
            <strong className="text-zinc-800 dark:text-zinc-200 font-mono">
              {istHour}:00 ({effectiveTheme.toUpperCase()})
            </strong>
          </div>
          <span className="text-[10px] text-zinc-400">5am–12pm Light / Other Dark</span>
        </div>

        {/* Mode Toggle Switch (Sign In / Register) */}
        {mode !== 'forgot' && (
          <div className="grid grid-cols-2 p-1 bg-zinc-100 dark:bg-[#1c1f24] rounded-xl text-xs font-semibold">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError(null);
                setSuccessMessage(null);
              }}
              className={`py-2 rounded-lg transition-colors flex items-center justify-center gap-1.5 ${mode === 'login'
                  ? 'bg-white dark:bg-[#26292f] text-zinc-900 dark:text-zinc-100 shadow-sm'
                  : 'text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200'
                }`}
            >
              <LogIn size={14} />
              <span>Sign In</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setMode('register');
                setError(null);
                setSuccessMessage(null);
              }}
              className={`py-2 rounded-lg transition-colors flex items-center justify-center gap-1.5 ${mode === 'register'
                  ? 'bg-white dark:bg-[#26292f] text-zinc-900 dark:text-zinc-100 shadow-sm'
                  : 'text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200'
                }`}
            >
              <UserPlus size={14} />
              <span>Register</span>
            </button>
          </div>
        )}

        {error && (
          <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/20 text-red-500 text-xs">
            {error}
          </div>
        )}

        {successMessage && (
          <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-500 text-xs">
            {successMessage}
          </div>
        )}

        {/* Login Form */}
        {mode === 'login' && (
          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                Email or Username
              </label>
              <input
                type="text"
                required
                value={emailOrUsername}
                onChange={(e) => setEmailOrUsername(e.target.value)}
                placeholder="you@example.com or username"
                className="w-full p-2.5 rounded-xl text-xs bg-zinc-50 dark:bg-[#111316] border border-zinc-200 dark:border-[#26292e] text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-[#e04f38]"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                  Password
                </label>
                <button
                  type="button"
                  onClick={openForgotMode}
                  className="text-[11px] font-medium text-[#e04f38] hover:underline"
                >
                  Forgot password?
                </button>
              </div>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••••••"
                className="w-full p-2.5 rounded-xl text-xs bg-zinc-50 dark:bg-[#111316] border border-zinc-200 dark:border-[#26292e] text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-[#e04f38]"
              />
            </div>

            <button
              type="submit"
              disabled={isLoading}
              className="w-full py-2.5 rounded-xl font-bold text-xs text-white bg-[#e04f38] hover:bg-[#cc422d] disabled:opacity-50 transition-colors shadow-md"
            >
              {isLoading ? 'Signing In...' : 'Sign In to LIVE'}
            </button>
          </form>
        )}

        {/* Registration Form */}
        {mode === 'register' && (
          <form onSubmit={handleRegister} className="space-y-3">
            <div>
              <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                Email Address
              </label>
              <input
                type="email"
                required
                value={regEmail}
                onChange={(e) => setRegEmail(e.target.value)}
                placeholder="name@example.com"
                className="w-full p-2.5 rounded-xl text-xs bg-zinc-50 dark:bg-[#111316] border border-zinc-200 dark:border-[#26292e] text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-[#e04f38]"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                  Username
                </label>
                <input
                  type="text"
                  required
                  value={regUsername}
                  onChange={(e) => setRegUsername(e.target.value)}
                  placeholder="johndoe"
                  className="w-full p-2.5 rounded-xl text-xs bg-zinc-50 dark:bg-[#111316] border border-zinc-200 dark:border-[#26292e] text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-[#e04f38]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                  Full Name
                </label>
                <input
                  type="text"
                  required
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="John Doe"
                  className="w-full p-2.5 rounded-xl text-xs bg-zinc-50 dark:bg-[#111316] border border-zinc-200 dark:border-[#26292e] text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-[#e04f38]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                Password (8+ chars, 1 uppercase, 1 lowercase, 1 number)
              </label>
              <input
                type="password"
                required
                value={regPassword}
                onChange={(e) => setRegPassword(e.target.value)}
                placeholder="••••••••••••"
                className="w-full p-2.5 rounded-xl text-xs bg-zinc-50 dark:bg-[#111316] border border-zinc-200 dark:border-[#26292e] text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-[#e04f38]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                Confirm Password
              </label>
              <input
                type="password"
                required
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="••••••••••••"
                className="w-full p-2.5 rounded-xl text-xs bg-zinc-50 dark:bg-[#111316] border border-zinc-200 dark:border-[#26292e] text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-[#e04f38]"
              />
            </div>

            <button
              type="submit"
              disabled={isLoading}
              className="w-full py-2.5 rounded-xl font-bold text-xs text-white bg-[#e04f38] hover:bg-[#cc422d] disabled:opacity-50 transition-colors shadow-md mt-2"
            >
              {isLoading ? 'Creating Account...' : 'Create Account'}
            </button>
          </form>
        )}

        {/* Forgot Password Flow */}
        {mode === 'forgot' && (
          <div className="space-y-4">
            {forgotStep === 'request' ? (
              <form onSubmit={handleRequestReset} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                    Registered Email Address
                  </label>
                  <input
                    type="email"
                    required
                    value={resetEmail}
                    onChange={(e) => setResetEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full p-2.5 rounded-xl text-xs bg-zinc-50 dark:bg-[#111316] border border-zinc-200 dark:border-[#26292e] text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-[#e04f38]"
                  />
                </div>

                <button
                  type="submit"
                  disabled={isLoading}
                  className="w-full py-2.5 rounded-xl font-bold text-xs text-white bg-[#e04f38] hover:bg-[#cc422d] disabled:opacity-50 transition-colors shadow-md"
                >
                  {isLoading ? 'Sending Recovery Code...' : 'Send Recovery Code'}
                </button>
              </form>
            ) : (
              <form onSubmit={handleConfirmReset} className="space-y-3">
                {devResetOtp && (
                  <div className="p-2 rounded-lg bg-zinc-100 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 text-xs flex items-center justify-between">
                    <span className="text-zinc-500 font-mono">
                      Dev Code: <strong className="text-[#e04f38]">{devResetOtp}</strong>
                    </span>
                    <button
                      type="button"
                      onClick={() => setResetOtp(devResetOtp)}
                      className="text-[#e04f38] hover:underline font-semibold flex items-center gap-1"
                    >
                      <KeyRound size={12} /> Auto-Fill
                    </button>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                    6-Digit Recovery Code
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    required
                    value={resetOtp}
                    onChange={(e) => setResetOtp(e.target.value.replace(/\D/g, ''))}
                    placeholder="000000"
                    className="w-full p-2.5 rounded-xl text-xs font-mono tracking-widest bg-zinc-50 dark:bg-[#111316] border border-zinc-200 dark:border-[#26292e] text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-[#e04f38]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                    New Password (8+ chars, 1 uppercase, 1 lowercase, 1 number)
                  </label>
                  <input
                    type="password"
                    required
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="••••••••••••"
                    className="w-full p-2.5 rounded-xl text-xs bg-zinc-50 dark:bg-[#111316] border border-zinc-200 dark:border-[#26292e] text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-[#e04f38]"
                  />
                </div>

                <button
                  type="submit"
                  disabled={isLoading}
                  className="w-full py-2.5 rounded-xl font-bold text-xs text-white bg-[#e04f38] hover:bg-[#cc422d] disabled:opacity-50 transition-colors shadow-md"
                >
                  {isLoading ? 'Resetting Password...' : 'Reset Password'}
                </button>

                <div className="flex items-center justify-between text-xs text-zinc-400 pt-1">
                  <span>Need another code?</span>
                  <button
                    type="button"
                    disabled={resendCooldown > 0 || isLoading}
                    onClick={handleRequestReset}
                    className="text-[#e04f38] hover:underline font-semibold disabled:text-zinc-500 disabled:no-underline flex items-center gap-1"
                  >
                    <RefreshCw size={12} />
                    <span>{resendCooldown > 0 ? `Resend in ${resendCooldown}s` : 'Resend Code'}</span>
                  </button>
                </div>
              </form>
            )}

            <button
              type="button"
              onClick={() => {
                setMode('login');
                setForgotStep('request');
                setError(null);
                setSuccessMessage(null);
              }}
              className="w-full py-2 rounded-xl text-xs font-semibold text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200 flex items-center justify-center gap-1.5 transition-colors"
            >
              <ArrowLeft size={14} />
              <span>Back to Sign In</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
