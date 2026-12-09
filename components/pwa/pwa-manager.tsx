'use client';

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';

/**
 * Installable-app (PWA) support: registers /sw.js, offers "Update now" when a new version is
 * deployed, offers "Install" on phones, and shows an offline notice.
 *
 * How updates are found: every build gets its own NEXT_PUBLIC_BUILD_ID (next.config). The open
 * page asks /api/app-version which build the server runs; when it differs, the new service
 * worker is downloaded and the update card appears. It never reloads on its own: a reload would
 * cut off Quran audio that is playing. "Later" hides the card for that version until the next
 * deploy, and a reload that did not bring the new build is not retried (no reload loops).
 *
 * Self-contained on purpose (no UI library, own scoped CSS), so it looks the same on every page.
 */

const BUILD_ID = process.env.NEXT_PUBLIC_BUILD_ID ?? 'dev';
/** Service workers fight `next dev` hot reload; set NEXT_PUBLIC_PWA_DEV=1 to try them there. */
const ENABLED = process.env.NODE_ENV === 'production' || process.env.NEXT_PUBLIC_PWA_DEV === '1';
const VERSION_URL = '/api/app-version';
const POLL_MS = 10 * 60 * 1000;
const SNOOZE_KEY = 'pwa.install.snoozed';
const SNOOZE_MS = 14 * 24 * 60 * 60 * 1000;
/** Version the person chose "Later" for: not offered again until a newer one appears. */
const DISMISSED_KEY = 'pwa.update.dismissed';
/** Version we last reloaded to get. If we are still on old code after that, do not ask again. */
const ATTEMPT_KEY = 'pwa.update.attempted';
const swUrl = (id: string) => `/sw.js?v=${encodeURIComponent(id)}`;

type InstallEvent = Event & { prompt(): Promise<void>; userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }> };

const TEXT = {
  en: {
    updateTitle: 'New version available',
    updateBody: 'Update to get the latest fixes and features. Save anything you are typing first.',
    later: 'Later',
    update: 'Update now',
    updating: 'Updating…',
    install: 'Install',
    installTitle: (name: string) => `Install ${name}`,
    installBody: 'Opens full screen, loads faster.',
    iosSteps: ["Tap Share in Safari's toolbar", 'Choose “Add to Home Screen”, then Add'],
    notNow: 'Not now',
    offline: 'You are offline',
  },
  bn: {
    updateTitle: 'নতুন ভার্সন এসেছে',
    updateBody: 'সর্বশেষ সংশোধন ও ফিচার পেতে আপডেট করুন। কিছু লিখে থাকলে আগে সেভ করে নিন।',
    later: 'পরে',
    update: 'এখনই আপডেট',
    updating: 'আপডেট হচ্ছে…',
    install: 'ইনস্টল',
    installTitle: (name: string) => `${name} ইনস্টল করুন`,
    installBody: 'ফুল স্ক্রিনে খুলবে, দ্রুত লোড হবে।',
    iosSteps: ['Safari-র নিচের Share বাটনে চাপুন', '“Add to Home Screen” বেছে নিয়ে Add চাপুন'],
    notNow: 'এখন না',
    offline: 'আপনি অফলাইনে আছেন',
  },
};

export function PwaManager({ appName, themeColor, themeText = '#fff' }: { appName: string; themeColor: string; /** Text on themeColor buttons. */ themeText?: string }) {
  const online = useSyncExternalStore(subscribeOnline, () => navigator.onLine, () => true);
  const standalone = useSyncExternalStore(subscribeStandalone, readStandalone, () => false);
  const ios = useSyncExternalStore(noop, readIsIos, () => false);
  const lang = useSyncExternalStore(noop, () => (document.documentElement.lang.startsWith('bn') ? 'bn' : 'en'), () => 'en' as const);
  const t = TEXT[lang];

  const [updateReady, setUpdateReady] = useState(false);
  const [updateLater, setUpdateLater] = useState(false);
  const [updating, setUpdating] = useState(false);
  const [installEvent, setInstallEvent] = useState<InstallEvent | null>(null);
  const [installReady, setInstallReady] = useState(false);
  const [installClosed, setInstallClosed] = useState(false);
  const [iosSteps, setIosSteps] = useState(false);
  const reg = useRef<ServiceWorkerRegistration | null>(null);
  const applying = useRef(false);
  /** Build id the server reports, once a check has found one newer than ours. */
  const target = useRef<string | null>(null);

  const applyUpdate = useCallback(() => {
    applying.current = true;
    if (target.current) store(sessionStorage, ATTEMPT_KEY, target.current);
    setUpdating(true);
    const waiting = reg.current?.waiting;
    if (!waiting) return window.location.reload();
    waiting.postMessage({ type: 'SKIP_WAITING' });
    // controllerchange reloads; this covers a worker that never takes over.
    window.setTimeout(() => window.location.reload(), 4000);
  }, []);

  /** New version ready: ask, unless the person already said "Later" to it or we already tried it. */
  const announce = useCallback(() => {
    const id = target.current;
    if (id && (read(localStorage, DISMISSED_KEY) === id || read(sessionStorage, ATTEMPT_KEY) === id)) return;
    setUpdateReady(true);
  }, []);

  const dismissUpdate = useCallback(() => {
    if (target.current) store(localStorage, DISMISSED_KEY, target.current);
    setUpdateLater(true);
  }, []);

  // Register the service worker and follow its updates.
  useEffect(() => {
    if (!('serviceWorker' in navigator)) return;
    if (!ENABLED) {
      // Development: remove a worker left over from a production build so hot reload works.
      void navigator.serviceWorker.getRegistrations().then((rs) => rs.forEach((r) => void r.unregister()));
      return;
    }
    const onControllerChange = () => {
      if (applying.current) return window.location.reload();
      // Another tab switched to a newer worker: only this page's code is old if the builds differ.
      const id = versionOf(navigator.serviceWorker.controller);
      if (id && id !== BUILD_ID) {
        target.current = id;
        announce();
      }
    };
    navigator.serviceWorker.addEventListener('controllerchange', onControllerChange);

    /** A worker finished installing and waits for the old one to step aside. */
    const onWaiting = (sw: ServiceWorker) => {
      if (!navigator.serviceWorker.controller) return;
      const id = versionOf(sw);
      if (id === BUILD_ID) {
        // This page already runs that build (loaded fresh from the network after a deploy); only
        // the worker was behind. Switch it quietly: no prompt, no reload.
        sw.postMessage({ type: 'SKIP_WAITING' });
      } else {
        if (id) target.current = id;
        announce();
      }
    };

    let cancelled = false;
    navigator.serviceWorker
      .register(swUrl(BUILD_ID), { scope: '/', updateViaCache: 'none' })
      .then((r) => {
        if (cancelled) return;
        reg.current = r;
        if (r.waiting) onWaiting(r.waiting);
        r.addEventListener('updatefound', () => {
          const next = r.installing;
          next?.addEventListener('statechange', () => {
            if (next.state === 'installed') onWaiting(next);
          });
        });
      })
      .catch((err) => console.warn('[pwa] service worker registration failed', err));

    return () => {
      cancelled = true;
      navigator.serviceWorker.removeEventListener('controllerchange', onControllerChange);
    };
  }, [announce]);

  // Ask the server for a newer build while the page is open and visible.
  useEffect(() => {
    if (!ENABLED) return;
    const check = async () => {
      if (!navigator.onLine || document.visibilityState !== 'visible') return;
      try {
        const res = await fetch(VERSION_URL, { cache: 'no-store' });
        if (!res.ok) return;
        const { buildId } = (await res.json()) as { buildId?: string };
        if (!buildId || buildId === BUILD_ID) return;
        target.current = buildId;
        if (reg.current) {
          // Pointing the registration at the new URL downloads the new worker ("updatefound").
          await navigator.serviceWorker.register(swUrl(buildId), { scope: '/', updateViaCache: 'none' });
          if (reg.current.waiting && versionOf(reg.current.waiting) === buildId) announce();
        } else announce();
      } catch {
        /* offline or server restarting: try again later */
      }
    };
    const first = window.setTimeout(check, 3000);
    const timer = window.setInterval(check, POLL_MS);
    document.addEventListener('visibilitychange', check);
    window.addEventListener('online', check);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', check);
      window.removeEventListener('online', check);
    };
  }, [announce]);

  // Install prompt (Chrome/Edge/Samsung). iOS has none: we show the manual steps instead.
  useEffect(() => {
    const onPrompt = (e: Event) => {
      e.preventDefault();
      setInstallEvent(e as InstallEvent);
    };
    const onInstalled = () => setInstallEvent(null);
    window.addEventListener('beforeinstallprompt', onPrompt);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onPrompt);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  const canInstall = !standalone && (Boolean(installEvent) || ios);
  useEffect(() => {
    if (!canInstall) return;
    try {
      if (Date.now() - Number(localStorage.getItem(SNOOZE_KEY) ?? 0) < SNOOZE_MS) return;
    } catch {
      /* storage blocked */
    }
    const timer = window.setTimeout(() => setInstallReady(true), 6000);
    return () => window.clearTimeout(timer);
  }, [canInstall]);

  const snoozeInstall = () => {
    try {
      localStorage.setItem(SNOOZE_KEY, String(Date.now()));
    } catch {
      /* storage blocked */
    }
    setInstallClosed(true);
  };

  const install = async () => {
    if (!installEvent) return setIosSteps(true);
    await installEvent.prompt();
    const { outcome } = await installEvent.userChoice;
    setInstallEvent(null);
    if (outcome === 'accepted') setInstallClosed(true);
  };

  const showUpdate = updateReady && !updateLater;
  const showInstall = canInstall && installReady && !installClosed && !showUpdate;
  const accent = { backgroundColor: themeColor, borderColor: themeColor, color: themeText };

  return (
    <>
      <style>{CSS}</style>
      {!online && (
        <div className="pwa-offline" role="status">
          <WifiOffIcon />
          {t.offline}
        </div>
      )}

      {showUpdate && (
        <div className="pwa-card pwa-card--update" role="alertdialog" aria-labelledby="pwa-update-title" aria-describedby="pwa-update-body">
          <div className="pwa-row">
            <span className="pwa-badge" style={{ color: themeColor }}>
              <SparkIcon />
            </span>
            <div className="pwa-text">
              <p id="pwa-update-title" className="pwa-title">
                {t.updateTitle}
              </p>
              <p id="pwa-update-body" className="pwa-body">
                {t.updateBody}
              </p>
            </div>
          </div>
          <div className="pwa-actions">
            <button type="button" className="pwa-btn" onClick={dismissUpdate} disabled={updating}>
              {t.later}
            </button>
            <button type="button" className="pwa-btn pwa-btn--primary" style={accent} onClick={applyUpdate} disabled={updating}>
              {updating ? t.updating : t.update}
            </button>
          </div>
        </div>
      )}

      {showInstall && (
        <div className="pwa-card pwa-card--install" role="region" aria-label={t.installTitle(appName)}>
          <div className="pwa-row pwa-row--center">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/icons/icon-192.png" alt="" width={44} height={44} className="pwa-icon" />
            <div className="pwa-text">
              <p className="pwa-title">{t.installTitle(appName)}</p>
              <p className="pwa-body">{t.installBody}</p>
            </div>
            <button type="button" className="pwa-btn pwa-btn--primary pwa-btn--fit" style={accent} onClick={() => void install()}>
              {t.install}
            </button>
            <button type="button" className="pwa-close" aria-label={t.notNow} title={t.notNow} onClick={snoozeInstall}>
              <CloseIcon />
            </button>
          </div>
          {iosSteps && (
            <ol className="pwa-steps">
              {t.iosSteps.map((step, i) => (
                <li key={step}>
                  <span className="pwa-step-n" style={{ color: themeColor }}>
                    {i + 1}
                  </span>
                  {step}
                </li>
              ))}
            </ol>
          )}
        </div>
      )}
    </>
  );
}

/** Build id a worker was registered for (the ?v= of its script URL). */
function versionOf(sw: ServiceWorker | null | undefined): string | null {
  if (!sw) return null;
  try {
    return new URL(sw.scriptURL).searchParams.get('v');
  } catch {
    return null;
  }
}

function read(storage: Storage, key: string): string | null {
  try {
    return storage.getItem(key);
  } catch {
    return null; // storage blocked
  }
}

function store(storage: Storage, key: string, value: string) {
  try {
    storage.setItem(key, value);
  } catch {
    /* storage blocked */
  }
}

function subscribeOnline(cb: () => void) {
  window.addEventListener('online', cb);
  window.addEventListener('offline', cb);
  return () => {
    window.removeEventListener('online', cb);
    window.removeEventListener('offline', cb);
  };
}
function subscribeStandalone(cb: () => void) {
  const mq = window.matchMedia('(display-mode: standalone)');
  mq.addEventListener('change', cb);
  return () => mq.removeEventListener('change', cb);
}
function readStandalone() {
  return window.matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
}
function noop() {
  return () => {};
}
function readIsIos() {
  return /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
}

const svg = { width: 18, height: 18, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true } as const;
const SparkIcon = () => (
  <svg {...svg}>
    <path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z" />
    <path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z" />
  </svg>
);
const CloseIcon = () => (
  <svg {...svg}>
    <path d="M18 6 6 18M6 6l12 12" />
  </svg>
);
const WifiOffIcon = () => (
  <svg {...svg} width={15} height={15}>
    <path d="M2 2l20 20M8.5 16.5a5 5 0 0 1 7 0M5 12.9a10 10 0 0 1 5.2-2.8M19 12.9a10 10 0 0 0-2.3-1.6M2 8.8a15 15 0 0 1 4.2-2.6M22 8.8A15 15 0 0 0 10.7 5M12 20h.01" />
  </svg>
);

/* Scoped styles: independent of the site's CSS framework and theme. */
const CSS = `
.pwa-card{position:fixed;z-index:2147483000;left:12px;right:12px;bottom:calc(12px + env(safe-area-inset-bottom));
  box-sizing:border-box;padding:14px;border:1px solid rgba(15,23,42,.12);border-radius:14px;background:#fff;color:#0f172a;
  box-shadow:0 18px 40px -12px rgba(15,23,42,.35);font:14px/1.4 system-ui,-apple-system,"Segoe UI",Roboto,"Noto Sans Bengali",sans-serif;
  animation:pwa-in .22s cubic-bezier(.2,.8,.2,1)}
.pwa-card *{box-sizing:border-box}
@media (min-width:640px){.pwa-card{left:auto;right:20px;bottom:20px;width:360px}}
@media (min-width:768px){.pwa-card--install{display:none}}
.pwa-row{display:flex;gap:12px;align-items:flex-start}
.pwa-row--center{align-items:center}
.pwa-text{min-width:0;flex:1}
.pwa-title{margin:0;font-weight:600;font-size:14px}
.pwa-body{margin:2px 0 0;font-size:13px;color:#64748b}
.pwa-badge{display:flex;flex-shrink:0;align-items:center;justify-content:center;width:36px;height:36px;border-radius:10px;background:#f1f5f9}
.pwa-icon{width:44px;height:44px;flex-shrink:0;border-radius:10px}
.pwa-actions{display:flex;gap:8px;margin-top:12px}
.pwa-btn{flex:1;height:40px;padding:0 14px;border:1px solid #e2e8f0;border-radius:9px;background:#fff;color:#0f172a;
  font:inherit;font-weight:600;cursor:pointer;white-space:nowrap}
.pwa-btn:hover{background:#f8fafc}
.pwa-btn:disabled{opacity:.6;cursor:default}
.pwa-btn:focus-visible,.pwa-close:focus-visible{outline:2px solid #2563eb;outline-offset:2px}
.pwa-btn--primary{color:#fff}
.pwa-btn--primary:hover{filter:brightness(.92)}
.pwa-btn--fit{flex:none}
.pwa-close{display:flex;flex-shrink:0;align-items:center;justify-content:center;width:36px;height:36px;margin-right:-6px;
  border:0;border-radius:8px;background:transparent;color:#64748b;cursor:pointer}
.pwa-close:hover{background:#f1f5f9;color:#0f172a}
.pwa-steps{margin:12px 0 0;padding:0;list-style:none;display:grid;gap:8px}
.pwa-steps li{display:flex;gap:10px;align-items:center;padding:9px 10px;border:1px solid #e2e8f0;border-radius:9px;font-size:13px}
.pwa-step-n{font-weight:700}
.pwa-offline{position:fixed;z-index:2147483000;left:50%;top:calc(10px + env(safe-area-inset-top));transform:translateX(-50%);
  display:flex;gap:6px;align-items:center;padding:6px 12px;border-radius:999px;background:#0f172a;color:#fff;
  font:600 12px/1.2 system-ui,-apple-system,"Segoe UI",Roboto,"Noto Sans Bengali",sans-serif;box-shadow:0 8px 24px -8px rgba(15,23,42,.5);white-space:nowrap}
@keyframes pwa-in{from{opacity:0;transform:translateY(12px)}to{opacity:1;transform:none}}
@media (prefers-reduced-motion:reduce){.pwa-card{animation:none}}
@media print{.pwa-card,.pwa-offline{display:none}}
`;
