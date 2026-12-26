import { useState } from 'react';
import { STITCH_IMAGES } from '../data/seedData';
import { useClaimFlow } from '../context/ClaimFlowContext';
import { Icon } from '../components/Icon';
import { ResilientImage } from '../components/ResilientImage';

export function LoginPage() {
  const { navigate, signInWithGoogle, pushToast } = useClaimFlow();
  const [mode, setMode] = useState<'email' | 'empId'>('email');
  const [email, setEmail] = useState('kavitha.reddy@arogyamitra.in');
  const [empId, setEmpId] = useState('AM-HYD-0012');
  const [password, setPassword] = useState('ClaimFlow@2026');
  const [remember, setRemember] = useState(true);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    pushToast(
      'info',
      `Opening console for ${mode === 'email' ? email : empId}. Use Google Sign-In to sync to Firestore.`,
    );
    navigate('dashboard');
  };

  return (
    <div className="min-h-screen bg-light-background dark:bg-dark-background text-light-on-background dark:text-dark-on-background font-body grid grid-cols-1 lg:grid-cols-12">
      {/* Left Split: Healthcare Brand & Illustration */}
      <aside className="hidden lg:flex lg:col-span-6 bg-light-primary text-light-on-primary p-gutter-xl flex-col justify-between">
        <button
          type="button"
          onClick={() => navigate('landing')}
          className="flex items-center gap-3 text-left self-start"
        >
          <div className="w-10 h-10 rounded-md bg-light-surface text-light-primary flex items-center justify-center shadow-sm">
            <Icon name="health_and_safety" className="text-[24px]" />
          </div>
          <div>
            <div className="font-headline text-title-lg">ClaimFlow</div>
            <div className="font-body text-body-sm opacity-90">
              Arogya Mitra TPA Services Pvt Ltd
            </div>
          </div>
        </button>

        <div className="max-w-lg my-auto flex flex-col gap-gutter-lg">
          <div className="rounded-lg overflow-hidden bg-light-surface p-gutter-sm shadow-lg">
            <ResilientImage
              src={STITCH_IMAGES.authPortal}
              alt="Medical officer reviewing digital cashless claim authorisation"
              className="w-full h-64 object-cover rounded-md"
              fallbackTitle="Medical Officer Authorisation Portal"
            />
          </div>
          <div>
            <h1 className="font-headline text-headline-lg text-balance">
              Precision Cashless Claims Processing
            </h1>
            <p className="mt-2 font-body text-body-md opacity-90">
              Role-based workspace for Desk Executives, Medical Officers, Senior Medical Officers,
              Accounts, and Insurer Viewers across all regional branches.
            </p>
          </div>
          <div className="flex items-center gap-gutter-md font-body text-body-sm opacity-90">
            <span className="inline-flex items-center gap-1.5">
              <Icon name="lock" className="text-[16px]" /> JWT Encrypted Session
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Icon name="verified" className="text-[16px]" /> Branch Audit Trail
            </span>
          </div>
        </div>

        <div className="font-body text-body-sm text-light-on-primary">
          Hyderabad Cashless Hub • 150+ Concurrent Users
        </div>
      </aside>

      {/* Right Split: Login Card */}
      <main className="lg:col-span-6 flex items-center justify-center p-gutter-md sm:p-gutter-xl">
        <div className="w-full max-w-md rounded-lg bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant p-gutter-lg sm:p-gutter-xl shadow-sm flex flex-col gap-gutter-lg">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">
                Sign In to ClaimFlow
              </h2>
              <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant mt-1">
                Access your TPA branch &amp; insurer workspace
              </p>
            </div>
            <button
              type="button"
              onClick={() => navigate('landing')}
              className="inline-flex items-center gap-1 font-label text-label-sm text-light-primary dark:text-dark-primary hover:underline"
            >
              <Icon name="arrow_back" className="text-[16px]" /> Home
            </button>
          </div>

          {/* Login Mode Toggle: Email vs Employee ID */}
          <div
            className="grid grid-cols-2 gap-1 p-1 rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant"
            role="tablist"
          >
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'email'}
              onClick={() => setMode('email')}
              className={`py-2 px-3 rounded-sm font-label text-label-lg transition-colors ${
                mode === 'email'
                  ? 'bg-light-surface dark:bg-dark-surface text-light-primary dark:text-dark-primary shadow-sm'
                  : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface'
              }`}
            >
              Corporate Email
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'empId'}
              onClick={() => setMode('empId')}
              className={`py-2 px-3 rounded-sm font-label text-label-lg transition-colors ${
                mode === 'empId'
                  ? 'bg-light-surface dark:bg-dark-surface text-light-primary dark:text-dark-primary shadow-sm'
                  : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface'
              }`}
            >
              Employee ID
            </button>
          </div>

          <form onSubmit={handleSubmit} className="flex flex-col gap-gutter-md">
            {mode === 'email' ? (
              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface">
                  Corporate Email
                </span>
                <div className="relative flex items-center">
                  <Icon
                    name="mail"
                    className="absolute left-3 text-light-on-surface-variant dark:text-dark-on-surface-variant text-[20px]"
                  />
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@arogyamitra.in"
                    className="w-full rounded-md border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface-container-low pl-10 pr-3.5 py-2.5 font-body text-body-md text-light-on-surface dark:text-dark-on-surface focus:border-light-primary focus:ring-2 focus:ring-light-primary-container outline-none"
                  />
                </div>
              </label>
            ) : (
              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface">
                  Employee ID
                </span>
                <div className="relative flex items-center">
                  <Icon
                    name="badge"
                    className="absolute left-3 text-light-on-surface-variant dark:text-dark-on-surface-variant text-[20px]"
                  />
                  <input
                    type="text"
                    value={empId}
                    onChange={(e) => setEmpId(e.target.value)}
                    placeholder="AM-HYD-XXXX"
                    className="w-full rounded-md border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface-container-low pl-10 pr-3.5 py-2.5 font-mono text-mono-md text-light-on-surface dark:text-dark-on-surface focus:border-light-primary focus:ring-2 focus:ring-light-primary-container outline-none"
                  />
                </div>
              </label>
            )}

            <label className="flex flex-col gap-1.5">
              <span className="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface">
                Password
              </span>
              <div className="relative flex items-center">
                <Icon
                  name="lock"
                  className="absolute left-3 text-light-on-surface-variant dark:text-dark-on-surface-variant text-[20px]"
                />
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  autoComplete="current-password"
                  className="w-full rounded-md border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface-container-low pl-10 pr-3.5 py-2.5 font-body text-body-md text-light-on-surface dark:text-dark-on-surface focus:border-light-primary focus:ring-2 focus:ring-light-primary-container outline-none"
                />
              </div>
            </label>

            <div className="flex items-center justify-between">
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={remember}
                  onChange={(e) => setRemember(e.target.checked)}
                  className="rounded-sm border-light-outline-variant text-light-primary focus:ring-light-primary"
                />
                <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Remember this device
                </span>
              </label>
              <button
                type="button"
                onClick={() => navigate('forgot-password')}
                className="font-label text-label-sm text-light-primary dark:text-dark-primary hover:underline"
              >
                Forgot Password?
              </button>
            </div>

            <button
              type="submit"
              className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-md bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary hover:bg-light-secondary transition-colors shadow-sm"
            >
              <Icon name="login" className="text-[18px]" />
              <span className="font-label text-label-lg">Sign In Securely</span>
            </button>
          </form>

          <div className="relative flex items-center py-1">
            <div className="flex-grow border-t border-light-outline-variant dark:border-dark-outline-variant" />
            <span className="px-3 font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Or continue with SSO
            </span>
            <div className="flex-grow border-t border-light-outline-variant dark:border-dark-outline-variant" />
          </div>

          <button
            type="button"
            onClick={() => void signInWithGoogle()}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-md border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface-container-low hover:bg-light-surface-container dark:hover:bg-dark-surface-container-high font-label text-label-lg text-light-on-surface dark:text-dark-on-surface transition-colors"
          >
            <Icon name="account_circle" className="text-[18px] text-light-primary dark:text-dark-primary" />
            Sign in with Google (Cloud Sync)
          </button>

          <div className="grid grid-cols-2 gap-gutter-sm">
            <button
              type="button"
              onClick={() => void signInWithGoogle()}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-md border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface-container-low hover:bg-light-surface-container font-label text-label-lg text-light-on-surface dark:text-dark-on-surface transition-colors"
            >
              <Icon name="domain" className="text-[18px] text-light-primary dark:text-dark-primary" />
              Microsoft SSO
            </button>
            <button
              type="button"
              onClick={() => void signInWithGoogle()}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-md border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface-container-low hover:bg-light-surface-container font-label text-label-lg text-light-on-surface dark:text-dark-on-surface transition-colors"
            >
              <Icon name="shield_person" className="text-[18px] text-light-primary dark:text-dark-primary" />
              Okta SAML
            </button>
          </div>

          <p className="text-center font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
            New TPA staff or insurer viewer?{' '}
            <button
              type="button"
              onClick={() => navigate('register')}
              className="font-label text-light-primary dark:text-dark-primary hover:underline"
            >
              Register Account
            </button>
          </p>
        </div>
      </main>
    </div>
  );
}
