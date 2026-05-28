'use client';

import { useEffect, useRef, useState } from 'react';

const NOTIFICATION_TYPES = [
  { key: 'email', label: 'Email Notifications', description: 'Receive updates via email' },
  { key: 'sms', label: 'SMS Notifications', description: 'Receive updates via text message' },
  { key: 'push', label: 'Platform Push', description: 'In-app push notifications' },
];

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000/api';

export default function NotificationModal({ isOpen, onClose, userId, initialPrefs = {} }) {
  const [prefs, setPrefs] = useState({
    email: initialPrefs.email ?? true,
    sms: initialPrefs.sms ?? false,
    push: initialPrefs.push ?? true,
  });
  const [status, setStatus] = useState('idle'); // idle | saving | success | error
  const [errorMsg, setErrorMsg] = useState('');
  const firstFocusRef = useRef(null);
  const modalRef = useRef(null);

  // Focus first element on open
  useEffect(() => {
    if (isOpen) {
      setTimeout(() => firstFocusRef.current?.focus(), 50);
    }
  }, [isOpen]);

  // Trap focus inside modal
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') { onClose(); return; }
      if (e.key !== 'Tab') return;
      const focusable = modalRef.current?.querySelectorAll(
        'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
      );
      if (!focusable?.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (e.shiftKey ? document.activeElement === first : document.activeElement === last) {
        e.preventDefault();
        (e.shiftKey ? last : first).focus();
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  // Prevent body scroll
  useEffect(() => {
    document.body.style.overflow = isOpen ? 'hidden' : '';
    return () => { document.body.style.overflow = ''; };
  }, [isOpen]);

  const toggle = (key) => setPrefs((p) => ({ ...p, [key]: !p[key] }));

  const handleSave = async () => {
    setStatus('saving');
    setErrorMsg('');
    try {
      const res = await fetch(`${API_URL}/users/${userId}/notification-preferences`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(prefs),
      });
      if (!res.ok) throw new Error('Failed to save preferences');
      setStatus('success');
      setTimeout(() => { setStatus('idle'); onClose(); }, 1200);
    } catch (err) {
      setErrorMsg(err.message || 'Something went wrong');
      setStatus('error');
    }
  };

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="notif-modal-title"
    >
      {/* Backdrop */}
      <div
        className="absolute inset-0 bg-black/70 backdrop-blur-sm transition-opacity"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Panel — slides in from right on mobile, centered on desktop */}
      <div
        ref={modalRef}
        className="relative w-full max-w-md bg-gray-900/95 border border-gray-800 rounded-2xl
                   shadow-2xl p-6 space-y-5 animate-[slideUp_0.2s_ease-out]"
      >
        {/* Header */}
        <div className="flex items-center justify-between">
          <h2 id="notif-modal-title" className="text-lg font-semibold text-white">
            Notification Preferences
          </h2>
          <button
            ref={firstFocusRef}
            onClick={onClose}
            className="text-gray-500 hover:text-white transition-colors p-1 rounded-lg
                       hover:bg-gray-800 focus:outline-none focus-visible:ring-2
                       focus-visible:ring-indigo-500 focus-visible:ring-offset-2
                       focus-visible:ring-offset-gray-900"
            aria-label="Close notification preferences"
            type="button"
          >
            ✕
          </button>
        </div>

        {/* Preferences list */}
        <fieldset>
          <legend className="sr-only">Notification channels</legend>
          <div className="space-y-3">
            {NOTIFICATION_TYPES.map(({ key, label, description }) => (
              <label
                key={key}
                className="flex items-center justify-between p-4 bg-slate-800/50 border
                           border-slate-700 rounded-xl cursor-pointer hover:border-indigo-500/50
                           transition-colors group"
              >
                <div>
                  <p className="text-sm font-medium text-white">{label}</p>
                  <p className="text-xs text-gray-400 mt-0.5">{description}</p>
                </div>
                <div className="relative ml-4 flex-shrink-0">
                  <input
                    type="checkbox"
                    checked={prefs[key]}
                    onChange={() => toggle(key)}
                    className="sr-only"
                    aria-label={label}
                  />
                  {/* Toggle track */}
                  <div
                    className={`w-11 h-6 rounded-full transition-colors ${
                      prefs[key] ? 'bg-indigo-600' : 'bg-gray-700'
                    }`}
                  />
                  {/* Toggle thumb */}
                  <div
                    className={`absolute top-0.5 left-0.5 w-5 h-5 bg-white rounded-full shadow
                                transition-transform ${prefs[key] ? 'translate-x-5' : 'translate-x-0'}`}
                  />
                </div>
              </label>
            ))}
          </div>
        </fieldset>

        {/* Error alert */}
        {status === 'error' && (
          <div
            role="alert"
            className="bg-red-500/10 border border-red-500/50 text-red-400 text-sm p-3 rounded-xl"
          >
            {errorMsg}
          </div>
        )}

        {/* Save button */}
        <button
          onClick={handleSave}
          disabled={status === 'saving' || status === 'success'}
          className="w-full py-3 rounded-xl font-medium text-sm transition-all focus:outline-none
                     focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2
                     focus-visible:ring-offset-gray-900 disabled:opacity-60
                     bg-indigo-600 hover:bg-indigo-700 text-white"
          aria-live="polite"
        >
          {status === 'saving' && (
            <span className="inline-flex items-center gap-2">
              <svg className="animate-spin h-4 w-4" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z" />
              </svg>
              Saving…
            </span>
          )}
          {status === 'success' && (
            <span className="inline-flex items-center gap-2">
              <svg className="h-4 w-4 text-green-400" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
                <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
              </svg>
              Saved!
            </span>
          )}
          {(status === 'idle' || status === 'error') && 'Save Preferences'}
        </button>

        {/* Screen reader live region */}
        <div aria-live="assertive" aria-atomic="true" className="sr-only">
          {status === 'success' && 'Notification preferences saved successfully.'}
          {status === 'error' && `Error: ${errorMsg}`}
        </div>
      </div>
    </div>
  );
}
