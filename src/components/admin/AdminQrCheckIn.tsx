import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import jsQR from 'jsqr';
import {
  AlertCircle,
  IndianRupee,
  Camera,
  CameraOff,
  CheckCircle2,
  Clock,
  Coffee,
  Gamepad2,
  Minus,
  Play,
  Plus,
  QrCode,
  RefreshCw,
  Search,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Upload,
  UserCheck,
} from 'lucide-react';
import {
  AdminQrCheckInResult,
  AdminQrLookupResult,
  Booking,
} from '../../../shared/types';
import { adminApi } from '../../services/api';
import { formatDateIN } from '../../utils/financeExport';
import { ANY_GAME_FLEX_NOTE, getDisplayGameTitle, isAnyGameBooking } from '../../../shared/gameChoice';

interface AdminQrCheckInProps {
  bookings: Booking[];
  onRefreshAll: () => void;
  initialQrPass?: string | null;
  initialQrCode?: string | null;
  initialQrToken?: string | null;
  onConsumeDeepLink?: () => void;
}

function getTodayIST(): string {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Kolkata',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date());
  } catch {
    return new Date().toISOString().split('T')[0];
  }
}

function getNowMinutesIST(): number {
  try {
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Kolkata',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).formatToParts(new Date());
    const h = Number(parts.find((p) => p.type === 'hour')?.value || 0);
    const m = Number(parts.find((p) => p.type === 'minute')?.value || 0);
    return h * 60 + m;
  } catch {
    const d = new Date();
    return d.getHours() * 60 + d.getMinutes();
  }
}

function isLateArrivalIST(booking: Booking, nowMinsIST: number): boolean {
  if (booking.status !== 'Confirmed') return false;
  const [hStr, mStr] = (booking.startTime || '').split(':');
  const h = Number(hStr);
  const m = Number(mStr);
  if (Number.isNaN(h) || Number.isNaN(m)) return false;
  return nowMinsIST > h * 60 + m + 10;
}

export const AdminQrCheckIn: React.FC<AdminQrCheckInProps> = ({
  bookings,
  onRefreshAll,
  initialQrPass,
  initialQrCode,
  initialQrToken,
  onConsumeDeepLink,
}) => {
  const [mode, setMode] = useState<'camera' | 'manual'>('camera');
  const [manualQuery, setManualQuery] = useState('');
  const [activeToken, setActiveToken] = useState<string | undefined>(undefined);
  const [checkInMethod, setCheckInMethod] = useState<'qr' | 'manual'>('manual');

  const [isLookingUp, setIsLookingUp] = useState(false);
  const [lookupError, setLookupError] = useState<string | null>(null);
  const [lookupResult, setLookupResult] = useState<AdminQrLookupResult | null>(null);

  // Camera scanner state
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [imageScanError, setImageScanError] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Settlement & check-in state (auto-filled when lookupResult changes)
  const [extraSnackQtys, setExtraSnackQtys] = useState<Record<string, number>>({});
  const [showAddSnacks, setShowAddSnacks] = useState(false);
  const [collectPayment, setCollectPayment] = useState(true);
  const [paymentMethod, setPaymentMethod] = useState<'upi' | 'cash'>('upi');
  const [paymentAmountInput, setPaymentAmountInput] = useState<string>('0');
  const [paymentAmountTouched, setPaymentAmountTouched] = useState(false);
  const [referenceNumber, setReferenceNumber] = useState('');
  const [deskNotes, setDeskNotes] = useState('');
  const [startSessionNow, setStartSessionNow] = useState(false);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [completedResult, setCompletedResult] = useState<AdminQrCheckInResult | null>(null);

  const stopCamera = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => {
        try {
          track.stop();
        } catch {
          // Ignore track cleanup errors
        }
      });
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraActive(false);
  }, []);

  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, [stopCamera]);

  const performLookup = useCallback(
    async (
      params: { pass?: string; query?: string; code?: string; qrToken?: string },
      source: 'qr' | 'manual'
    ) => {
      setIsLookingUp(true);
      setLookupError(null);
      setSubmitError(null);
      setCompletedResult(null);
      try {
        const res = await adminApi.lookupBookingForCheckIn(params);
        setLookupResult(res);
        setCheckInMethod(source === 'qr' && res.qrVerified ? 'qr' : source);
        setActiveToken(
          params.pass || params.qrToken || (res.qrVerified ? res.booking.qrToken : undefined)
        );
        setExtraSnackQtys({});
        setShowAddSnacks(false);
        setPaymentAmountTouched(false);
        setCollectPayment(!res.qrExpired && res.remainingBalance > 0);
        setPaymentAmountInput(String(res.remainingBalance));
        setReferenceNumber('');
        setDeskNotes('');
        setStartSessionNow(res.booking.status === 'Playing');
      } catch (err: any) {
        setLookupResult(null);
        setLookupError(err?.message || 'Booking not found or QR pass is invalid.');
      } finally {
        setIsLookingUp(false);
      }
    },
    []
  );

  // Auto-lookup when arriving via deep-link (#admin/checkin?pass=... or ?code=...&token=...)
  useEffect(() => {
    if (!initialQrPass && !initialQrCode) return;
    if (initialQrPass) {
      performLookup({ pass: initialQrPass }, 'qr');
    } else if (initialQrCode) {
      setManualQuery(initialQrCode);
      performLookup(
        { code: initialQrCode, qrToken: initialQrToken || undefined },
        initialQrToken ? 'qr' : 'manual'
      );
    }
    onConsumeDeepLink?.();
  }, [initialQrPass, initialQrCode, initialQrToken, onConsumeDeepLink, performLookup]);

  const startCamera = useCallback(async () => {
    setCameraError(null);
    setImageScanError(null);
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setCameraError(
        'Camera access is unavailable in this browser. Upload a voucher image or use Manual Lookup.'
      );
      return;
    }

    try {
      stopCamera();
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: 'environment' },
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
        audio: false,
      });
      streamRef.current = stream;
      setCameraActive(true);

      const video = videoRef.current;
      if (video) {
        video.srcObject = stream;
        await video.play();
      }

      const scanFrame = () => {
        const vid = videoRef.current;
        const canvas = canvasRef.current;
        if (!vid || !canvas || !streamRef.current) return;

        if (vid.readyState === vid.HAVE_ENOUGH_DATA && vid.videoWidth > 0 && vid.videoHeight > 0) {
          canvas.width = vid.videoWidth;
          canvas.height = vid.videoHeight;
          const ctx = canvas.getContext('2d', { willReadFrequently: true });
          if (ctx) {
            ctx.drawImage(vid, 0, 0, canvas.width, canvas.height);
            const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
            const decoded = jsQR(imgData.data, imgData.width, imgData.height, {
              inversionAttempts: 'dontInvert',
            });
            if (decoded && decoded.data) {
              stopCamera();
              performLookup({ query: decoded.data }, 'qr');
              return;
            }
          }
        }
        rafRef.current = requestAnimationFrame(scanFrame);
      };

      rafRef.current = requestAnimationFrame(scanFrame);
    } catch (err: any) {
      stopCamera();
      setCameraError(
        err?.name === 'NotAllowedError'
          ? 'Camera permission was blocked. Allow camera access or upload the booking PNG voucher.'
          : 'Unable to open camera on this device. You can upload a voucher image or use Manual Lookup.'
      );
    }
  }, [performLookup, stopCamera]);

  const handleUploadVoucherImage = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setImageScanError(null);
    setLookupError(null);

    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        const maxDim = 1600;
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (!ctx) throw new Error('Canvas unavailable');
        ctx.drawImage(img, 0, 0, width, height);
        const imgData = ctx.getImageData(0, 0, width, height);
        const decoded = jsQR(imgData.data, width, height, {
          inversionAttempts: 'attemptBoth',
        });
        if (!decoded?.data) {
          setImageScanError(
            'Could not detect a QR code in that image. Try a clearer booking voucher PNG or enter the Booking ID manually.'
          );
          return;
        }
        stopCamera();
        performLookup({ query: decoded.data }, 'qr');
      } catch {
        setImageScanError('Failed to read the uploaded image. Please try again.');
      } finally {
        URL.revokeObjectURL(objectUrl);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      setImageScanError('Unsupported image file. Please select a PNG or JPG voucher.');
    };
    img.src = objectUrl;
  };

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = manualQuery.trim();
    if (!trimmed) return;
    stopCamera();
    if (
      trimmed.includes('checkin') ||
      trimmed.includes('pass=') ||
      trimmed.includes('token=') ||
      trimmed.startsWith('{') ||
      /^[A-Za-z0-9_-]{16,}\.[A-Za-z0-9_-]{20,}$/.test(trimmed)
    ) {
      performLookup({ query: trimmed }, 'qr');
    } else {
      performLookup({ query: trimmed }, 'manual');
    }
  };

  // Compute live auto-filled totals including any extra counter snacks added by staff
  const extraSnacksList = useMemo(() => {
    if (!lookupResult) return [];
    return lookupResult.availableSnacks
      .filter((s) => (extraSnackQtys[s.id] || 0) > 0)
      .map((s) => ({
        snack: s,
        quantity: extraSnackQtys[s.id],
        subtotal: s.price * extraSnackQtys[s.id],
      }));
  }, [lookupResult, extraSnackQtys]);

  const extraSnacksSubtotal = useMemo(
    () => extraSnacksList.reduce((sum, item) => sum + item.subtotal, 0),
    [extraSnacksList]
  );

  const liveGamingTotal = lookupResult?.gamingTotal ?? 0;
  const liveSnacksTotal = (lookupResult?.snacksTotal ?? 0) + extraSnacksSubtotal;
  const liveGrandTotal = liveGamingTotal + liveSnacksTotal;
  const liveAmountPaid = lookupResult?.amountPaid ?? 0;
  const liveRemainingBalance = Math.max(0, liveGrandTotal - liveAmountPaid);

  // Keep payment input auto-filled as extra counter snacks are added (unless staff manually edited it)
  useEffect(() => {
    if (!lookupResult) return;
    if (!paymentAmountTouched) {
      setPaymentAmountInput(String(liveRemainingBalance));
      if (liveRemainingBalance > 0 && extraSnacksSubtotal > 0) {
        setCollectPayment(true);
      }
    }
  }, [lookupResult, liveRemainingBalance, extraSnacksSubtotal, paymentAmountTouched]);

  const updateExtraSnackQty = (snackId: string, delta: number, maxStock: number) => {
    setExtraSnackQtys((prev) => {
      const next = Math.max(0, Math.min(maxStock, (prev[snackId] || 0) + delta));
      if (next === 0) {
        const copy = { ...prev };
        delete copy[snackId];
        return copy;
      }
      return { ...prev, [snackId]: next };
    });
  };

  const handleCompleteCheckIn = async () => {
    if (!lookupResult) return;
    setIsSubmitting(true);
    setSubmitError(null);
    try {
      const parsedAmount = Math.max(0, Number(paymentAmountInput) || 0);
      const shouldCollect = collectPayment && parsedAmount > 0;

      const result = await adminApi.completeQrCheckIn({
        bookingIdOrCode: lookupResult.booking.id,
        qrToken: activeToken,
        checkInMethod,
        extraSnacks: extraSnacksList.map((item) => ({
          id: item.snack.id,
          quantity: item.quantity,
        })),
        collectPayment: shouldCollect,
        paymentAmount: shouldCollect ? parsedAmount : 0,
        paymentMethod,
        referenceNumber: referenceNumber.trim() || undefined,
        notes: deskNotes.trim() || undefined,
        startSessionNow,
      });

      setCompletedResult(result);
      onRefreshAll();

      // Re-fetch updated lookup state so the card reflects synced Paid / Checked-In totals
      const refreshed = await adminApi
        .lookupBookingForCheckIn({
          code: result.booking.bookingCode,
          qrToken: activeToken,
        })
        .catch(() => null);
      if (refreshed) {
        setLookupResult(refreshed);
        setExtraSnackQtys({});
        setShowAddSnacks(false);
        setPaymentAmountTouched(false);
        setCollectPayment(refreshed.remainingBalance > 0);
        setPaymentAmountInput(String(refreshed.remainingBalance));
      }
    } catch (err: any) {
      setSubmitError(err?.message || 'Check-in failed. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const [arrivalsFilter, setArrivalsFilter] = useState<'waiting' | 'arrived' | 'playing' | 'all'>('waiting');
  const [arrivalsSearch, setArrivalsSearch] = useState('');
  const [quickActionId, setQuickActionId] = useState<string | null>(null);
  const [quickActionMessage, setQuickActionMessage] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const todayStr = getTodayIST();
  const nowMinsIST = getNowMinutesIST();

  const todayArrivalsAll = useMemo(() => {
    return bookings
      .filter(
        (b) =>
          b.date === todayStr &&
          ['Pending', 'Confirmed', 'Customer Arrived', 'Playing'].includes(b.status)
      )
      .sort((a, b) => a.startTime.localeCompare(b.startTime));
  }, [bookings, todayStr]);

  const arrivalsCounts = useMemo(() => {
    return {
      waiting: todayArrivalsAll.filter((b) => b.status === 'Pending' || b.status === 'Confirmed').length,
      arrived: todayArrivalsAll.filter((b) => b.status === 'Customer Arrived').length,
      playing: todayArrivalsAll.filter((b) => b.status === 'Playing').length,
      all: todayArrivalsAll.length,
    };
  }, [todayArrivalsAll]);

  const filteredArrivals = useMemo(() => {
    const q = arrivalsSearch.trim().toLowerCase();
    return todayArrivalsAll.filter((b) => {
      if (arrivalsFilter === 'waiting' && b.status !== 'Pending' && b.status !== 'Confirmed') {
        return false;
      }
      if (arrivalsFilter === 'arrived' && b.status !== 'Customer Arrived') {
        return false;
      }
      if (arrivalsFilter === 'playing' && b.status !== 'Playing') {
        return false;
      }
      if (q) {
        const match =
          b.customerName.toLowerCase().includes(q) ||
          b.customerPhone.includes(q) ||
          b.bookingCode.toLowerCase().includes(q) ||
          (b.stationName || '').toLowerCase().includes(q);
        if (!match) return false;
      }
      return true;
    });
  }, [todayArrivalsAll, arrivalsFilter, arrivalsSearch]);

  const handleQuickMarkArrived = async (booking: Booking) => {
    setQuickActionId(booking.id);
    setQuickActionMessage(null);
    try {
      await adminApi.checkInBooking(booking.id);
      setQuickActionMessage({
        type: 'success',
        text: `${booking.customerName} (${booking.bookingCode}) marked as Arrived.`,
      });
      onRefreshAll();
    } catch (err: any) {
      setQuickActionMessage({
        type: 'error',
        text: err?.message || 'Failed to mark customer arrived.',
      });
    } finally {
      setQuickActionId(null);
    }
  };

  const handleQuickStartSession = async (booking: Booking) => {
    setQuickActionId(booking.id);
    setQuickActionMessage(null);
    try {
      await adminApi.startSession(booking.id);
      setQuickActionMessage({
        type: 'success',
        text: `Live session started for ${booking.customerName} on ${booking.stationName}.`,
      });
      onRefreshAll();
    } catch (err: any) {
      setQuickActionMessage({
        type: 'error',
        text: err?.message || 'Failed to start session.',
      });
    } finally {
      setQuickActionId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-xl sm:text-2xl font-bold text-[#0F172A] tracking-tight">
            QR Check-In &amp; Today&apos;s Arrivals
          </h1>
          <p className="mt-0.5 text-sm text-slate-600">
            Scan a customer&apos;s QR voucher, look up any booking, or check in today&apos;s arriving guests directly from one desk screen.
          </p>
        </div>

        <button
          type="button"
          onClick={onRefreshAll}
          className="inline-flex h-9 items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 text-[13px] font-medium text-slate-700 transition-colors hover:bg-slate-50 hover:text-[#0F172A] self-start sm:self-auto cursor-pointer"
        >
          <RefreshCw className="h-4 w-4" />
          <span>Refresh Live Data</span>
        </button>
      </div>

      {/* Main 2-Column Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* LEFT COLUMN: Scanner & Manual Lookup */}
        <div className="lg:col-span-5 space-y-5">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
            {/* Mode Switcher */}
            <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-slate-100 p-1">
              <button
                type="button"
                onClick={() => setMode('camera')}
                className={`flex items-center justify-center gap-2 rounded-lg py-2 text-[13px] font-semibold transition-colors cursor-pointer ${
                  mode === 'camera'
                    ? 'bg-white text-[#0F172A] shadow-xs'
                    : 'text-slate-600 hover:text-[#0F172A]'
                }`}
              >
                <QrCode className="h-4 w-4" />
                <span>QR Scanner</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  stopCamera();
                  setMode('manual');
                }}
                className={`flex items-center justify-center gap-2 rounded-lg py-2 text-[13px] font-semibold transition-colors cursor-pointer ${
                  mode === 'manual'
                    ? 'bg-white text-[#0F172A] shadow-xs'
                    : 'text-slate-600 hover:text-[#0F172A]'
                }`}
              >
                <Search className="h-4 w-4" />
                <span>Manual Lookup</span>
              </button>
            </div>

            {mode === 'camera' ? (
              <div className="space-y-3.5">
                {/* Camera Preview Frame */}
                <div className="relative aspect-[4/3] w-full overflow-hidden rounded-xl border border-slate-200 bg-slate-950 flex items-center justify-center">
                  <video
                    ref={videoRef}
                    playsInline
                    muted
                    className={`h-full w-full object-cover ${cameraActive ? 'block' : 'hidden'}`}
                  />
                  <canvas ref={canvasRef} className="hidden" />

                  {cameraActive ? (
                    <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                      <div className="h-48 w-48 rounded-2xl border-2 border-[#FACC15] shadow-[0_0_0_9999px_rgba(15,23,42,0.45)]" />
                      <span className="absolute bottom-3 rounded-full bg-slate-950/80 px-3 py-1 text-xs font-medium text-[#FACC15]">
                        Align booking QR code inside frame
                      </span>
                    </div>
                  ) : (
                    <div className="p-6 text-center space-y-2">
                      <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-[#FACC15]/15 text-[#FACC15]">
                        <QrCode className="h-6 w-6" />
                      </div>
                      <p className="text-sm font-semibold text-white">
                        Browser Camera Ready
                      </p>
                      <p className="text-xs text-slate-400 max-w-xs mx-auto">
                        Start the camera to scan a customer&apos;s PDF or PNG voucher, or upload a saved voucher image below.
                      </p>
                    </div>
                  )}
                </div>

                {cameraError && (
                  <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900 flex items-start gap-2">
                    <AlertCircle className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
                    <span>{cameraError}</span>
                  </div>
                )}

                {imageScanError && (
                  <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800 flex items-start gap-2">
                    <AlertCircle className="h-4 w-4 text-rose-600 shrink-0 mt-0.5" />
                    <span>{imageScanError}</span>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {cameraActive ? (
                    <button
                      type="button"
                      onClick={stopCamera}
                      className="flex h-10 items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 text-[13px] font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                    >
                      <CameraOff className="h-4 w-4" />
                      <span>Stop Camera</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={startCamera}
                      className="flex h-10 items-center justify-center gap-2 rounded-lg bg-[#FACC15] hover:bg-[#EAB308] px-3.5 text-[13px] font-semibold text-[#0F172A] shadow-xs transition-colors cursor-pointer"
                    >
                      <Camera className="h-4 w-4" />
                      <span>Start QR Camera</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="flex h-10 items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 px-3.5 text-[13px] font-semibold text-[#0F172A] transition-colors cursor-pointer"
                  >
                    <Upload className="h-4 w-4 text-slate-600" />
                    <span>Upload Voucher QR</span>
                  </button>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    onChange={handleUploadVoucherImage}
                    className="hidden"
                  />
                </div>
              </div>
            ) : (
              <form onSubmit={handleManualSubmit} className="space-y-3">
                <div>
                  <label
                    htmlFor="manual-checkin-input"
                    className="block text-xs font-semibold text-slate-700 mb-1.5"
                  >
                    Booking ID, 10-Digit Mobile, or QR Link
                  </label>
                  <div className="relative">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      id="manual-checkin-input"
                      type="text"
                      value={manualQuery}
                      onChange={(e) => setManualQuery(e.target.value)}
                      placeholder="e.g. TNS-20261213-101 or 9876543210"
                      className="h-10 w-full rounded-lg border border-slate-300 bg-white pl-9 pr-3 text-sm text-[#0F172A] placeholder:text-slate-400 focus:border-[#EAB308] focus:outline-none focus:ring-2 focus:ring-[#FACC15]/25"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={isLookingUp || !manualQuery.trim()}
                  className="flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-[#FACC15] hover:bg-[#EAB308] px-4 text-[13px] font-semibold text-[#0F172A] shadow-xs disabled:opacity-50 transition-colors cursor-pointer"
                >
                  <Search className="h-4 w-4" />
                  <span>{isLookingUp ? 'Searching...' : 'Find & Auto-Fill Booking'}</span>
                </button>
              </form>
            )}

            {lookupError && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs font-medium text-rose-800 flex items-start gap-2">
                <AlertCircle className="h-4 w-4 text-rose-600 shrink-0 mt-0.5" />
                <span>{lookupError}</span>
              </div>
            )}
          </div>

          {/* Embedded Today's Arrivals List (Unified Desk Queue) */}
          <div className="rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden">
            <div className="border-b border-slate-100 bg-slate-50/70 px-4 py-3 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-800">
                  Today&apos;s Arrivals ({todayArrivalsAll.length})
                </span>
                <span className="font-mono text-[11px] text-slate-500">{todayStr}</span>
              </div>

              {/* Filter Tabs */}
              <div className="grid grid-cols-4 gap-1 rounded-lg bg-slate-200/70 p-0.5 text-[11px] font-semibold">
                {([
                  { id: 'waiting', label: 'Waiting', count: arrivalsCounts.waiting },
                  { id: 'arrived', label: 'Arrived', count: arrivalsCounts.arrived },
                  { id: 'playing', label: 'Playing', count: arrivalsCounts.playing },
                  { id: 'all', label: 'All', count: arrivalsCounts.all },
                ] as const).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setArrivalsFilter(tab.id)}
                    className={`rounded-md py-1.5 px-1 text-center transition-colors cursor-pointer ${
                      arrivalsFilter === tab.id
                        ? 'bg-white text-[#0F172A] shadow-2xs'
                        : 'text-slate-600 hover:text-[#0F172A]'
                    }`}
                  >
                    {tab.label} ({tab.count})
                  </button>
                ))}
              </div>

              {/* Quick Search inside Today's Arrivals */}
              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={arrivalsSearch}
                  onChange={(e) => setArrivalsSearch(e.target.value)}
                  placeholder="Filter arrivals by name, phone, or code..."
                  className="h-8 w-full rounded-lg border border-slate-200 bg-white pl-8 pr-3 text-xs text-[#0F172A] placeholder:text-slate-400 focus:border-[#EAB308] focus:outline-none focus:ring-2 focus:ring-[#FACC15]/25"
                />
              </div>

              {quickActionMessage && (
                <div
                  className={`rounded-lg border px-2.5 py-2 text-xs font-medium flex items-center gap-1.5 ${
                    quickActionMessage.type === 'success'
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                      : 'border-rose-200 bg-rose-50 text-rose-800'
                  }`}
                >
                  {quickActionMessage.type === 'success' ? (
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                  ) : (
                    <AlertCircle className="h-3.5 w-3.5 shrink-0 text-rose-600" />
                  )}
                  <span className="truncate">{quickActionMessage.text}</span>
                </div>
              )}
            </div>

            {filteredArrivals.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500">
                {arrivalsSearch.trim()
                  ? `No arrivals match "${arrivalsSearch.trim()}".`
                  : arrivalsFilter === 'waiting'
                  ? 'No waiting arrivals remaining for today.'
                  : `No ${arrivalsFilter} bookings for today.`}
              </div>
            ) : (
              <div className="divide-y divide-slate-100 max-h-[440px] overflow-y-auto">
                {filteredArrivals.map((b) => {
                  const isLoaded = lookupResult?.booking.id === b.id;
                  const late = isLateArrivalIST(b, nowMinsIST);
                  const remainingDue = Math.max(
                    0,
                    (b.pricing?.grandTotal || 0) - (b.amountPaid || 0)
                  );
                  const isBusy = quickActionId === b.id;

                  return (
                    <div
                      key={b.id}
                      className={`px-4 py-3 transition-colors space-y-2 ${
                        isLoaded ? 'bg-[#FEF9C3]/65' : 'hover:bg-slate-50/80'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            stopCamera();
                            setManualQuery(b.bookingCode);
                            performLookup({ code: b.bookingCode }, 'manual');
                          }}
                          className="min-w-0 flex-1 text-left cursor-pointer"
                        >
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-semibold text-sm text-[#0F172A] truncate">
                              {b.customerName}
                            </span>
                            <span className="font-mono text-[11px] text-slate-500 shrink-0">
                              {b.bookingCode}
                            </span>
                            {late && (
                              <span className="rounded bg-rose-100 px-1.5 py-0.5 text-[10px] font-bold uppercase text-rose-700">
                                Late
                              </span>
                            )}
                          </div>
                          <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
                            <span className="font-mono font-semibold text-slate-700">
                              {b.displayTimeRange || b.startTime}
                            </span>
                            <span>•</span>
                            <span className="truncate">{b.stationName || b.experienceName}</span>
                            {b.pricing?.snacksTotal > 0 && (
                              <>
                                <span>•</span>
                                <span className="text-amber-700 font-medium">+Snacks</span>
                              </>
                            )}
                          </div>
                        </button>

                        <div className="text-right shrink-0">
                          <span className="block font-mono text-xs font-bold text-[#0F172A]">
                            ₹{b.pricing?.grandTotal ?? 0}
                          </span>
                          <span
                            className={`text-[10px] font-semibold uppercase ${
                              remainingDue === 0 ? 'text-emerald-700' : 'text-amber-700'
                            }`}
                          >
                            {remainingDue === 0 ? 'Paid' : `Due ₹${remainingDue}`}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-2 pt-0.5">
                        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-600">
                          <Clock className="h-3 w-3 text-slate-400" />
                          <span>{b.status}</span>
                        </span>

                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              stopCamera();
                              setManualQuery(b.bookingCode);
                              performLookup({ code: b.bookingCode }, 'manual');
                            }}
                            className="h-7 rounded-md border border-slate-300 bg-white px-2.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                          >
                            {isLoaded ? 'Loaded' : 'Open Desk'}
                          </button>

                          {b.status === 'Confirmed' && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleQuickMarkArrived(b)}
                              className="inline-flex h-7 items-center gap-1 rounded-md bg-slate-900 px-2.5 text-[11px] font-semibold text-white hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
                            >
                              <UserCheck className="h-3 w-3" />
                              <span>{isBusy ? '...' : 'Arrived'}</span>
                            </button>
                          )}

                          {b.status === 'Customer Arrived' && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleQuickStartSession(b)}
                              className="inline-flex h-7 items-center gap-1 rounded-md bg-[#FACC15] px-2.5 text-[11px] font-bold text-[#0F172A] hover:bg-[#EAB308] disabled:opacity-50 cursor-pointer"
                            >
                              <Play className="h-3 w-3" />
                              <span>{isBusy ? '...' : 'Start'}</span>
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* RIGHT COLUMN: Auto-Filled Settlement & Revenue Sync */}
        <div className="lg:col-span-7 space-y-4">
          {/* Completion Success Banner */}
          {completedResult && (
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 shadow-xs space-y-2">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-2.5">
                  <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0 mt-0.5" />
                  <div>
                    <h3 className="font-display text-sm font-bold text-emerald-950">
                      Check-In Approved & All Dashboards Synced
                    </h3>
                    <p className="text-xs text-emerald-800 mt-0.5">
                      <strong>{completedResult.booking.customerName}</strong> ({completedResult.booking.bookingCode}) marked as{' '}
                      <strong>{completedResult.booking.status}</strong>.
                      {completedResult.snacksAddedCount > 0 &&
                        ` Added ${completedResult.snacksAddedCount} counter snack item(s) and updated inventory stock.`}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setCompletedResult(null)}
                  className="text-xs font-semibold text-emerald-700 hover:text-emerald-950 cursor-pointer"
                >
                  Dismiss
                </button>
              </div>

              {completedResult.rewardsAutoAwarded && (completedResult.creditsEarned ?? 0) > 0 && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-[#FEF9C3] border border-[#FACC15]/70 px-3 py-2 text-xs text-[#0F172A]">
                  <span className="font-semibold">
                    Rewards auto-synced: +{completedResult.creditsEarned} Nitro Credits added to customer wallet
                  </span>
                  <span className="font-mono font-bold tabular-nums">
                    New Balance: {completedResult.newCreditBalance ?? 0} pts
                  </span>
                </div>
              )}

              {completedResult.payment && (
                <div className="grid grid-cols-3 gap-2 pt-2 border-t border-emerald-200/80 text-xs">
                  <div className="rounded-lg bg-white/80 px-3 py-2">
                    <span className="text-slate-500 block">Gaming Synced</span>
                    <span className="font-mono font-bold text-[#0F172A]">
                      ₹{completedResult.payment.gamingAmount ?? 0}
                    </span>
                  </div>
                  <div className="rounded-lg bg-white/80 px-3 py-2">
                    <span className="text-slate-500 block">Snacks Synced</span>
                    <span className="font-mono font-bold text-[#0F172A]">
                      ₹{completedResult.payment.snacksAmount ?? 0}
                    </span>
                  </div>
                  <div className="rounded-lg bg-white/80 px-3 py-2">
                    <span className="text-slate-500 block">
                      Collected ({completedResult.payment.paymentMethod.toUpperCase()})
                    </span>
                    <span className="font-mono font-bold text-emerald-700">
                      ₹{completedResult.payment.amount}
                    </span>
                  </div>
                </div>
              )}
            </div>
          )}

          {!lookupResult ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center space-y-3">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#FEF9C3] text-amber-800">
                <UserCheck className="h-7 w-7" />
              </div>
              <h2 className="font-display text-lg font-bold text-[#0F172A]">
                Ready for Customer Check-In
              </h2>
              <p className="text-sm text-slate-600 max-w-md mx-auto">
                Scan a unique QR voucher, upload a voucher PNG, or select a booking from today&apos;s queue. Gaming fee, snacks amount, and payment split will auto-fill here.
              </p>
            </div>
          ) : (
            <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-xs space-y-5">
              {/* Top Booking Header & Verification Badge */}
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 border-b border-slate-100 pb-4">
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    {lookupResult.qrExpired ? (
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-100 border border-rose-300 px-2.5 py-0.5 text-xs font-bold text-rose-800">
                        <AlertCircle className="h-3.5 w-3.5 text-rose-600" />
                        QR Pass Expired — Rejected
                      </span>
                    ) : lookupResult.qrVerified ? (
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-xs font-semibold text-emerald-800">
                        <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
                        Verified Server QR Pass
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 border border-slate-200 px-2.5 py-0.5 text-xs font-semibold text-slate-700">
                        <UserCheck className="h-3.5 w-3.5 text-slate-500" />
                        Manual Desk Lookup
                      </span>
                    )}

                    <span className="rounded-full bg-[#FEF9C3] border border-[#FACC15]/60 px-2.5 py-0.5 text-xs font-semibold text-[#0F172A]">
                      {lookupResult.booking.status}
                    </span>

                    <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700 capitalize">
                      Payment: {lookupResult.booking.paymentStatus}
                    </span>
                  </div>

                  <h2 className="mt-2 font-display text-xl font-bold text-[#0F172A]">
                    {lookupResult.booking.customerName}
                  </h2>
                  <p className="text-xs text-slate-500 font-mono">
                    {lookupResult.booking.bookingCode} • +91 {lookupResult.booking.customerPhone} •{' '}
                    {lookupResult.customerCredits} Nitro Credits
                  </p>
                </div>

                <div className="rounded-xl bg-slate-50 border border-slate-200 px-3.5 py-2 text-left sm:text-right shrink-0">
                  <span className="text-[11px] font-medium text-slate-500 block">
                    Scheduled Slot
                  </span>
                  <span className="font-mono text-sm font-bold text-[#0F172A] block">
                    {formatDateIN(lookupResult.booking.date)}
                  </span>
                  <span className="text-xs font-semibold text-amber-800">
                    {lookupResult.booking.displayTimeRange}
                  </span>
                </div>
              </div>

              {(lookupResult.qrExpired || lookupResult.qrRejectionReason) && (
                <div className="rounded-xl border border-rose-300 bg-rose-50 p-4 text-rose-900 space-y-1">
                  <div className="flex items-center gap-2 text-sm font-bold text-rose-900">
                    <AlertCircle className="h-4 w-4 text-rose-600 shrink-0" />
                    <span>
                      {lookupResult.qrExpired
                        ? 'QR Pass Expired — Strictly Rejected (No Override)'
                        : 'Booking Cannot Be Checked In'}
                    </span>
                  </div>
                  <p className="text-xs text-rose-800 leading-relaxed">
                    {lookupResult.qrRejectionReason ||
                      'This booking slot has ended and its QR code has expired. Ask the customer to book a fresh slot.'}
                  </p>
                </div>
              )}

              {!lookupResult.qrExpired && lookupResult.alreadyCheckedIn && (
                <div className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900 flex items-center gap-2">
                  <Clock className="h-4 w-4 text-amber-600 shrink-0" />
                  <span>
                    Already checked in ({lookupResult.booking.status}). You can still add extra counter snacks or collect any remaining balance below.
                  </span>
                </div>
              )}

              {/* Session Metadata Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-3">
                  <span className="text-slate-500 block">Experience</span>
                  <span className="font-semibold text-[#0F172A] mt-0.5 block">
                    {lookupResult.booking.experienceName}
                  </span>
                </div>
                <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-3">
                  <span className="text-slate-500 block">Game</span>
                  <span className="font-semibold text-[#0F172A] mt-0.5 block truncate">
                    {getDisplayGameTitle(lookupResult.booking.gameName)}
                  </span>
                  {isAnyGameBooking(lookupResult.booking.gameName) && (
                    <span className="text-[10px] text-slate-500 block mt-0.5 leading-tight">{ANY_GAME_FLEX_NOTE}</span>
                  )}
                </div>
                <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-3">
                  <span className="text-slate-500 block">Station</span>
                  <span className="font-semibold text-[#0F172A] mt-0.5 block">
                    {lookupResult.booking.stationName}
                  </span>
                </div>
                <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-3">
                  <span className="text-slate-500 block">Players & Time</span>
                  <span className="font-semibold text-[#0F172A] mt-0.5 block">
                    {lookupResult.booking.playersCount}P • {lookupResult.booking.durationLabel}
                  </span>
                </div>
              </div>

              {/* Auto-Filled Revenue Routing Breakdown */}
              <div className="rounded-2xl border border-slate-200 bg-[#F8F9FB] p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
                    <Sparkles className="h-3.5 w-3.5 text-amber-600" />
                    Auto-Filled Revenue Allocation
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowAddSnacks((prev) => !prev)}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-[#0F172A] hover:bg-slate-50 cursor-pointer"
                  >
                    <Coffee className="h-3.5 w-3.5 text-amber-600" />
                    <span>{showAddSnacks ? 'Hide Snack Picker' : 'Add Counter Snacks'}</span>
                  </button>
                </div>

                {/* Gaming Row */}
                <div className="flex items-center justify-between rounded-xl bg-white border border-slate-200/80 px-3.5 py-2.5 text-sm">
                  <div className="flex items-center gap-2">
                    <Gamepad2 className="h-4 w-4 text-amber-600" />
                    <div>
                      <span className="font-semibold text-[#0F172A] block leading-tight">
                        Gaming Session Revenue
                      </span>
                      <span className="text-[11px] text-slate-500">
                        Syncs to Main Dashboard, P&amp;L &amp; Gaming Revenue
                      </span>
                    </div>
                  </div>
                  <span className="font-mono font-bold text-[#0F172A] tabular-nums">
                    ₹{liveGamingTotal}
                  </span>
                </div>

                {/* Snacks Row */}
                <div className="rounded-xl bg-white border border-slate-200/80 px-3.5 py-2.5 space-y-2">
                  <div className="flex items-center justify-between text-sm">
                    <div className="flex items-center gap-2">
                      <Coffee className="h-4 w-4 text-amber-600" />
                      <div>
                        <span className="font-semibold text-[#0F172A] block leading-tight">
                          Snacks &amp; Beverages Revenue
                        </span>
                        <span className="text-[11px] text-slate-500">
                          Syncs to Snacks Section, P&amp;L &amp; Inventory Stock
                        </span>
                      </div>
                    </div>
                    <span className="font-mono font-bold text-[#0F172A] tabular-nums">
                      ₹{liveSnacksTotal}
                    </span>
                  </div>

                  {/* Existing Pre-Booked Snacks */}
                  {lookupResult.booking.snacks && lookupResult.booking.snacks.length > 0 && (
                    <div className="border-t border-slate-100 pt-2 space-y-1 text-xs text-slate-600">
                      {lookupResult.booking.snacks.map((item) => (
                        <div key={item.id} className="flex justify-between">
                          <span>
                            {item.quantity} × {item.name}{' '}
                            <span className="text-[10px] text-slate-400">(Pre-booked)</span>
                          </span>
                          <span className="font-mono text-slate-800">
                            ₹{item.price * item.quantity}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Newly Added Counter Snacks */}
                  {extraSnacksList.length > 0 && (
                    <div className="border-t border-amber-100 pt-2 space-y-1 text-xs text-amber-900">
                      {extraSnacksList.map((entry) => (
                        <div key={entry.snack.id} className="flex justify-between font-medium">
                          <span>
                            + {entry.quantity} × {entry.snack.name}{' '}
                            <span className="text-[10px] text-amber-700">(Counter Add-On)</span>
                          </span>
                          <span className="font-mono">₹{entry.subtotal}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Expandable Counter Snack Picker */}
                {showAddSnacks && (
                  <div className="rounded-xl border border-amber-200 bg-white p-3 space-y-2">
                    <span className="text-xs font-bold text-[#0F172A] block">
                      Add Extra Snacks at Desk (auto-deducts stock &amp; routes to Snack Revenue)
                    </span>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-52 overflow-y-auto pr-1">
                      {lookupResult.availableSnacks.map((snack) => {
                        const qty = extraSnackQtys[snack.id] || 0;
                        const maxStock = Math.max(0, snack.currentStock);
                        return (
                          <div
                            key={snack.id}
                            className={`flex items-center justify-between gap-2 rounded-lg border px-2.5 py-2 text-xs ${
                              qty > 0
                                ? 'border-[#FACC15] bg-[#FEF9C3]/40'
                                : 'border-slate-200 bg-slate-50/50'
                            }`}
                          >
                            <div className="min-w-0">
                              <span className="font-semibold text-[#0F172A] block truncate">
                                {snack.name}
                              </span>
                              <span className="font-mono text-[11px] text-slate-500">
                                ₹{snack.price} • Stock: {maxStock}
                              </span>
                            </div>
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                disabled={qty === 0}
                                onClick={() => updateExtraSnackQty(snack.id, -1, maxStock)}
                                className="flex h-6 w-6 items-center justify-center rounded border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
                              >
                                <Minus className="h-3 w-3" />
                              </button>
                              <span className="w-5 text-center font-mono font-bold text-[#0F172A]">
                                {qty}
                              </span>
                              <button
                                type="button"
                                disabled={qty >= maxStock}
                                onClick={() => updateExtraSnackQty(snack.id, 1, maxStock)}
                                className="flex h-6 w-6 items-center justify-center rounded bg-[#FACC15] text-[#0F172A] hover:bg-[#EAB308] disabled:opacity-40 cursor-pointer"
                              >
                                <Plus className="h-3 w-3" />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Grand Total / Paid / Balance Due Summary */}
                <div className="grid grid-cols-3 gap-2.5 pt-1 text-xs">
                  <div className="rounded-xl bg-white border border-slate-200 px-3 py-2.5">
                    <span className="text-slate-500 block">Grand Total</span>
                    <span className="font-mono text-base font-bold text-[#0F172A] tabular-nums">
                      ₹{liveGrandTotal}
                    </span>
                  </div>
                  <div className="rounded-xl bg-white border border-slate-200 px-3 py-2.5">
                    <span className="text-slate-500 block">Already Paid</span>
                    <span className="font-mono text-base font-bold text-emerald-700 tabular-nums">
                      ₹{liveAmountPaid}
                    </span>
                  </div>
                  <div className="rounded-xl bg-[#FEF9C3]/70 border border-[#FACC15]/70 px-3 py-2.5">
                    <span className="text-amber-900 font-medium block">Balance Due</span>
                    <span className="font-mono text-base font-bold text-[#0F172A] tabular-nums">
                      ₹{liveRemainingBalance}
                    </span>
                  </div>
                </div>
              </div>

              {/* Payment Collection Controls (Hidden when QR is expired/rejected) */}
              {!lookupResult.qrExpired && !lookupResult.qrRejectionReason && (
                <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3.5">
                  <div className="flex items-center justify-between gap-3">
                    <label className="flex items-center gap-2.5 text-sm font-semibold text-[#0F172A] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={collectPayment}
                        onChange={(e) => setCollectPayment(e.target.checked)}
                        className="h-4 w-4 rounded border-slate-300 accent-[#EAB308]"
                      />
                      <span>Collect Payment Now &amp; Record Revenue</span>
                    </label>
                    <span className="text-xs text-slate-500">
                      {collectPayment ? 'Auto-syncs P&L & Closing' : 'Collect Later'}
                    </span>
                  </div>

                  {collectPayment && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Payment Method
                        </label>
                        <div className="grid grid-cols-2 gap-2">
                          <button
                            type="button"
                            onClick={() => setPaymentMethod('upi')}
                            className={`flex h-10 items-center justify-center gap-1.5 rounded-lg border text-xs font-bold transition-colors cursor-pointer ${
                              paymentMethod === 'upi'
                                ? 'border-[#EAB308] bg-[#FEF9C3] text-[#0F172A]'
                                : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                            }`}
                          >
                            <Smartphone className="h-4 w-4" />
                            <span>UPI</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setPaymentMethod('cash')}
                            className={`flex h-10 items-center justify-center gap-1.5 rounded-lg border text-xs font-bold transition-colors cursor-pointer ${
                              paymentMethod === 'cash'
                                ? 'border-[#EAB308] bg-[#FEF9C3] text-[#0F172A]'
                                : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                            }`}
                          >
                            <IndianRupee className="h-4 w-4" />
                            <span>Cash</span>
                          </button>
                        </div>
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Amount Received (₹)
                        </label>
                        <input
                          type="number"
                          min={0}
                          step={1}
                          value={paymentAmountInput}
                          onChange={(e) => {
                            setPaymentAmountTouched(true);
                            setPaymentAmountInput(e.target.value);
                          }}
                          className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 font-mono text-sm font-bold text-[#0F172A] focus:border-[#EAB308] focus:outline-none focus:ring-2 focus:ring-[#FACC15]/25"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-medium text-slate-600 mb-1">
                          UPI Ref / Receipt # (Optional)
                        </label>
                        <input
                          type="text"
                          value={referenceNumber}
                          onChange={(e) => setReferenceNumber(e.target.value)}
                          placeholder="e.g. UPI-432198"
                          className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs text-[#0F172A] focus:border-[#EAB308] focus:bg-white focus:outline-none"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-medium text-slate-600 mb-1">
                          Desk Note (Optional)
                        </label>
                        <input
                          type="text"
                          value={deskNotes}
                          onChange={(e) => setDeskNotes(e.target.value)}
                          placeholder="Controller or station note..."
                          className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs text-[#0F172A] focus:border-[#EAB308] focus:bg-white focus:outline-none"
                        />
                      </div>
                    </div>
                  )}

                  <label className="flex items-center gap-2.5 border-t border-slate-100 pt-3 text-xs font-semibold text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={startSessionNow}
                      onChange={(e) => setStartSessionNow(e.target.checked)}
                      className="h-4 w-4 rounded border-slate-300 accent-[#EAB308]"
                    />
                    <Play className="h-3.5 w-3.5 text-amber-600" />
                    <span>Start gaming session immediately (marks station Occupied &amp; Playing)</span>
                  </label>
                </div>
              )}

              {submitError && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs font-medium text-rose-800 flex items-start gap-2">
                  <AlertCircle className="h-4 w-4 text-rose-600 shrink-0 mt-0.5" />
                  <span>{submitError}</span>
                </div>
              )}

              {/* Primary Approval CTA */}
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-end gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setLookupResult(null);
                    setCompletedResult(null);
                    setManualQuery('');
                    setLookupError(null);
                    setSubmitError(null);
                  }}
                  className="h-11 rounded-xl border border-slate-300 bg-white px-4 text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Clear
                </button>
                {!lookupResult.qrExpired && !lookupResult.qrRejectionReason && (
                  <button
                    type="button"
                    disabled={isSubmitting}
                    onClick={handleCompleteCheckIn}
                    className="flex h-11 flex-1 sm:flex-initial items-center justify-center gap-2 rounded-xl bg-[#FACC15] hover:bg-[#EAB308] px-6 text-sm font-bold text-[#0F172A] shadow-sm transition-colors disabled:opacity-50 cursor-pointer"
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    <span>
                      {isSubmitting
                        ? 'Approving & Syncing...'
                        : collectPayment && Number(paymentAmountInput) > 0
                        ? `Approve Check-In & Collect ₹${Number(paymentAmountInput)}`
                        : 'Approve Check-In & Sync'}
                    </span>
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
