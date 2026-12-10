import React, { useState, useEffect, useRef } from 'react';
import {
  Camera,
  Check,
  CheckCircle2,
  Copy,
  CreditCard,
  Hash,
  HelpCircle,
  Landmark,
  Lock,
  Mail,
  QrCode,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Sparkles,
  User,
  X,
} from 'lucide-react';
import type { PaymentMethod, PaymentPlanId, PaymentStatusInfo, PaymentSubmission } from '../types';
import { QrScannerModal } from './QrScannerModal';
import { safeParseJson } from '../utils/safeJson';
import { apiUrl } from '../utils/api';

interface TokenTopUpModalProps {
  isOpen: boolean;
  onClose: () => void;
  onPaymentCompleted: (payment: PaymentStatusInfo) => void;
  onOpenAdminLogin: () => void;
  adminToken?: string | null;
}

const PLANS: Array<{
  id: PaymentPlanId;
  title: string;
  price: string;
  badge?: string;
  tokens: number;
  tokensLabel: string;
  validity: string;
  features: string[];
}> = [
  {
    id: 'monthly',
    title: 'Monthly Plan',
    price: '₹199',
    badge: 'Popular',
    tokens: 800,
    tokensLabel: '800 Tokens / Month',
    validity: '1 Month Validity (1 महीना)',
    features: ['₹199 में 800 टोकन', '1 Month Validity (1 महीना)', 'Full AI Voice Assistant & Smart Home'],
  },
  {
    id: 'yearly',
    title: '2 Months Plan',
    price: '₹1,499',
    badge: 'Best Value',
    tokens: 2000,
    tokensLabel: '2,000 Tokens / 2 Months',
    validity: '2 Months Validity (2 महीने)',
    features: ['₹1,499 में 2,000 टोकन', '2 Months Validity (2 महीने)', 'Priority Gemini Audio Engine'],
  },
  {
    id: 'lifetime',
    title: 'Annual Plan',
    price: '₹3,000',
    badge: 'Mega Saver',
    tokens: 8000,
    tokensLabel: '8,000 Tokens / Year',
    validity: '1 Year Validity (1 साल)',
    features: ['₹3,000 में 8,000 टोकन', '1 Year Validity (1 साल / 365 दिन)', 'Unlimited Assistant Access & Memory'],
  },
  {
    id: 'permanent',
    title: 'Permanent Pass',
    price: '₹6,000',
    badge: 'VIP Permanent',
    tokens: 999999,
    tokensLabel: 'Unlimited Tokens / Lifetime',
    validity: 'Permanent Lifetime Validity (हमेशा के लिए)',
    features: ['₹6,000 में परमानेंट पास', 'Permanent Lifetime Validity (हमेशा)', 'Full AI Code Generator & PC Control'],
  },
];

export const TokenTopUpModal: React.FC<TokenTopUpModalProps> = ({
  isOpen,
  onClose,
  onPaymentCompleted,
  onOpenAdminLogin,
  adminToken,
}) => {
  const [planId, setPlanId] = useState<PaymentPlanId>('monthly');
  const [method, setMethod] = useState<PaymentMethod>('upi');
  const [payerName, setPayerName] = useState('');
  const [payerEmail, setPayerEmail] = useState('');
  const [utrNumber, setUtrNumber] = useState('');
  const [cardOrBankRef, setCardOrBankRef] = useState('');
  const [copiedUpi, setCopiedUpi] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showScanner, setShowScanner] = useState(false);
  const [showUtrGuide, setShowUtrGuide] = useState(false);

  // Verification Pending State
  const [activeSubmission, setActiveSubmission] = useState<PaymentSubmission | null>(null);
  const [pollingStatus, setPollingStatus] = useState<string | null>(null);
  const [manualChecking, setManualChecking] = useState(false);

  const pollIntervalRef = useRef<number | null>(null);

  const selectedPlan = PLANS.find((p) => p.id === planId) ?? PLANS[0];

  const handleCopyUpi = async () => {
    try {
      await navigator.clipboard.writeText('8930847747@yapl');
      setCopiedUpi(true);
      setTimeout(() => setCopiedUpi(false), 2000);
    } catch {
      // Ignore
    }
  };

  // Submit real payment UTR for verification
  const handleSubmitUtr = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const cleanUtr = (method === 'upi' ? utrNumber : cardOrBankRef).trim().replace(/\s+/g, '');
    const cleanEmail = payerEmail.trim().toLowerCase();
    const cleanName = payerName.trim();

    if (!cleanEmail || !cleanEmail.includes('@')) {
      setError('कृपया एक वैध ईमेल पता दर्ज करें। इस ईमेल से ही आपका लॉगिन खुलेगा।');
      return;
    }

    if (!cleanUtr || cleanUtr.length < 6) {
      setError('कृपया अपने Google Pay / PhonePe / Paytm ऐप से 12 अंकों का सही UTR नंबर दर्ज करें।');
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch(apiUrl('/api/payment/submit-utr'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          utr: cleanUtr,
          payerName: cleanName || 'Customer',
          payerEmail: cleanEmail,
          planId,
        }),
      });

      const data = await safeParseJson<{
        ok?: boolean;
        status?: 'pending' | 'approved' | 'rejected';
        submission?: PaymentSubmission;
        error?: string;
        message?: string;
      }>(res);

      if (!res.ok || !data.ok) {
        throw new Error(data.error || 'भुगतान सत्यापन दर्ज नहीं हो सका।');
      }

      if (data.status === 'approved') {
        const approvedInfo: PaymentStatusInfo = {
          completed: true,
          planId,
          amountLabel: `${selectedPlan.price} (${selectedPlan.tokensLabel})`,
          method,
          receiptId: `CHK-${cleanUtr.slice(-6)}`,
          paidAt: new Date().toISOString(),
          payerEmail: cleanEmail,
          tokens: selectedPlan.tokens,
          tokensLabel: selectedPlan.tokensLabel,
          validity: selectedPlan.validity,
        };
        onPaymentCompleted(approvedInfo);
        return;
      }

      if (data.submission) {
        setActiveSubmission(data.submission);
      } else {
        setActiveSubmission({
          id: `SUB-${Date.now()}`,
          utr: cleanUtr,
          payerName: cleanName || 'Customer',
          payerEmail: cleanEmail,
          planId,
          amountLabel: selectedPlan.price,
          method,
          status: 'pending',
          createdAt: new Date().toISOString(),
        });
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'सबमिशन विफल। कृपया पुनः प्रयास करें।');
    } finally {
      setSubmitting(false);
    }
  };

  // Poll verification status while in pending state
  const checkStatusOnce = async (isManual = false) => {
    if (!activeSubmission) return;
    if (isManual) setManualChecking(true);
    try {
      const res = await fetch(
        apiUrl(
          `/api/payment/check-status?utr=${encodeURIComponent(activeSubmission.utr)}&email=${encodeURIComponent(activeSubmission.payerEmail)}`
        )
      );
      if (!res.ok) return;
      const data = await safeParseJson<{
        ok?: boolean;
        status?: 'pending' | 'approved' | 'rejected' | 'none';
        approved?: boolean;
        rejectionReason?: string;
        submission?: PaymentSubmission;
      }>(res);

      if (data.approved || data.status === 'approved') {
        setPollingStatus('approved');
        const approvedInfo: PaymentStatusInfo = {
          completed: true,
          planId: activeSubmission.planId,
          amountLabel: activeSubmission.amountLabel,
          method: 'upi',
          receiptId: `CHK-${activeSubmission.utr.slice(-6)}`,
          paidAt: new Date().toISOString(),
          payerEmail: activeSubmission.payerEmail,
        };
        // Brief victory pause before proceeding
        setTimeout(() => {
          onPaymentCompleted(approvedInfo);
        }, 1200);
      } else if (data.status === 'rejected') {
        setPollingStatus('rejected');
        setError(data.rejectionReason || 'भुगतान अस्वीकृत हो गया। कृपया सही UTR नंबर दोबारा डालें।');
        setActiveSubmission(null);
      }
    } catch {
      // Ignore poll connection error
    } finally {
      if (isManual) setManualChecking(false);
    }
  };

  useEffect(() => {
    if (!activeSubmission || activeSubmission.status === 'approved') return;

    // Poll every 3.5 seconds
    pollIntervalRef.current = window.setInterval(() => {
      void checkStatusOnce(false);
    }, 3500);

    return () => {
      if (pollIntervalRef.current) {
        clearInterval(pollIntervalRef.current);
        pollIntervalRef.current = null;
      }
    };
  }, [activeSubmission]);

  if (!isOpen) {
    return null;
  }

  return (
    <div className="fixed inset-0 z-[80] overflow-y-auto bg-black/70 backdrop-blur-sm">
      <div className="min-h-full bg-[#030812] text-slate-100 flex items-center justify-center p-3 sm:p-5">
      <div className="w-full max-w-xl hud-panel rounded-3xl p-5 sm:p-7 border border-cyan-500/25 shadow-[0_0_50px_rgba(6,182,212,0.12)] space-y-5 relative">
        {/* Progress Header */}
        <div className="flex items-center justify-between gap-3 border-b border-cyan-500/15 pb-4">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-2xl bg-cyan-500/15 border border-cyan-400/35 flex items-center justify-center text-cyan-300 shrink-0">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <h1 className="font-display text-lg font-bold tracking-wider text-cyan-200">
                CHIKKI AI · TOKEN TOP-UP (टोकन रिचार्ज)
              </h1>
              <p className="text-xs text-slate-400">
                ⚡ अपना प्लान चुनें · UPI QR से भुगतान करें · 12 अंकों का UTR दर्ज करें
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span className="px-2.5 py-1 rounded-lg bg-cyan-500/15 text-cyan-300 border border-cyan-400/35 text-[11px] font-semibold">
              Token Store
            </span>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close token store"
              className="p-2 rounded-xl bg-slate-900 border border-slate-800 text-slate-400 hover:text-white transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Real Payment Notice */}
        <div className="rounded-2xl bg-cyan-500/10 border border-cyan-400/25 px-3.5 py-2.5 flex items-center gap-2.5 text-xs text-cyan-200">
          <ShieldCheck className="w-4 h-4 text-cyan-400 shrink-0" />
          <span>
            <strong>टोकन स्टोर:</strong> अपनी ज़रूरत का प्लान चुनें और UPI QR से भुगतान करके 12 अंकों का UTR दर्ज करें। एडमिन द्वारा भुगतान सत्यापित होते ही टोकन आपके खाते में जुड़ जाएंगे। हर 48 घंटे में <strong>200 फ्री टोकन</strong> अपने आप रीसेट होते हैं।
          </span>
        </div>

        {/* VIEW 1: WAITING / VERIFYING STATE */}
        {activeSubmission ? (
          <div className="rounded-3xl bg-gradient-to-b from-slate-900 via-slate-950 to-slate-950 border border-cyan-500/40 p-6 text-center space-y-5 shadow-[0_0_35px_rgba(6,182,212,0.18)]">
            <div className="relative w-20 h-20 mx-auto flex items-center justify-center">
              <div className="absolute inset-0 rounded-full bg-cyan-500/20 animate-ping opacity-60" />
              <div className="relative w-16 h-16 rounded-full bg-cyan-500/20 border-2 border-cyan-400 flex items-center justify-center text-cyan-300 shadow-[0_0_20px_rgba(34,211,238,0.4)]">
                {pollingStatus === 'approved' ? (
                  <CheckCircle2 className="w-9 h-9 text-emerald-400 animate-bounce" />
                ) : (
                  <RefreshCw className="w-8 h-8 animate-spin text-cyan-300" />
                )}
              </div>
            </div>

            <div className="space-y-2">
              <h3 className="text-base font-bold text-cyan-100">
                {pollingStatus === 'approved'
                  ? '🎉 भुगतान सत्यापित हो गया!'
                  : '⌛ बैंक खाते में राशि की पुष्टि की जा रही है...'}
              </h3>
              <p className="text-xs text-slate-300 leading-relaxed max-w-md mx-auto">
                {pollingStatus === 'approved' ? (
                  <span className="text-emerald-300 font-semibold">
                    एडमिन द्वारा पुष्टि पूरी हो गई है। लॉगिन स्क्रीन खोली जा रही है...
                  </span>
                ) : (
                  <>
                    आपका UTR नंबर <strong className="text-cyan-300 font-mono font-bold bg-slate-900 px-2 py-0.5 rounded border border-cyan-500/30">{activeSubmission.utr}</strong> दर्ज कर लिया गया है।
                    <br />
                    जैसे ही एडमिन (<span className="text-amber-300 font-mono">pikik6426@gmail.com</span>) के बैंक खाते में राशि की पुष्टि होगी, यह स्क्रीन अपने आप अनलॉक हो जाएगी।
                  </>
                )}
              </p>
            </div>

            {/* Submission Details Card */}
            <div className="p-3 rounded-2xl bg-slate-900/80 border border-slate-800 text-xs text-left grid grid-cols-2 gap-2">
              <div>
                <span className="text-slate-500 block text-[11px]">Email for Login:</span>
                <span className="font-semibold text-slate-200 truncate block">{activeSubmission.payerEmail}</span>
              </div>
              <div>
                <span className="text-slate-500 block text-[11px]">Plan Selected:</span>
                <span className="font-semibold text-cyan-300 block">{activeSubmission.amountLabel}</span>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row items-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => checkStatusOnce(true)}
                disabled={manualChecking}
                className="w-full sm:flex-1 py-2.5 px-4 rounded-xl bg-cyan-400 hover:bg-cyan-300 text-slate-950 font-bold text-xs flex items-center justify-center gap-1.5 transition-colors disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${manualChecking ? 'animate-spin' : ''}`} />
                <span>{manualChecking ? 'Checking Bank Status...' : 'Check Status Now (स्थिति जांचें)'}</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveSubmission(null)}
                className="w-full sm:w-auto py-2.5 px-4 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-medium transition-colors"
              >
                Edit Details / Re-enter UTR
              </button>
            </div>
          </div>
        ) : (
          /* VIEW 2: NORMAL REAL PAYMENT ENTRY FORM */
          <>
            {/* Plans Selection */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {PLANS.map((plan) => {
                const active = plan.id === planId;
                return (
                  <button
                    key={plan.id}
                    type="button"
                    onClick={() => setPlanId(plan.id)}
                    className={`text-left rounded-2xl p-3.5 border transition-all ${
                      active
                        ? 'bg-cyan-500/15 border-cyan-400/60 shadow-[0_0_20px_rgba(34,211,238,0.12)]'
                        : 'bg-slate-900/70 border-slate-800 hover:border-cyan-500/30'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-xs font-semibold text-slate-200">{plan.title}</span>
                      {plan.badge && (
                        <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 font-semibold border border-emerald-500/30">
                          {plan.badge}
                        </span>
                      )}
                    </div>
                    <div className="flex items-baseline gap-1.5 mt-1">
                      <div className="text-xl font-black text-cyan-100">{plan.price}</div>
                      <div className="text-[11px] text-slate-400 font-medium">· {plan.validity}</div>
                    </div>
                    <div className="mt-1 px-2 py-0.5 rounded-lg bg-cyan-500/10 border border-cyan-400/25 text-[11px] font-bold text-cyan-300 inline-block">
                      ⚡ {plan.tokensLabel}
                    </div>
                    <ul className="mt-2.5 space-y-1">
                      {plan.features.map((feat) => (
                        <li key={feat} className="text-[11px] text-slate-300 flex items-center gap-1.5">
                          <CheckCircle2 className="w-3 h-3 text-cyan-400 shrink-0" />
                          <span>{feat}</span>
                        </li>
                      ))}
                    </ul>
                  </button>
                );
              })}
            </div>

            {/* Official QR Code Payment Box */}
            <div className="rounded-2xl bg-gradient-to-b from-slate-900/90 via-slate-900/60 to-slate-950 border border-cyan-500/30 p-4 flex flex-col items-center text-center space-y-3 shadow-[0_0_30px_rgba(6,182,212,0.12)]">
              <div className="flex flex-col sm:flex-row items-center justify-between w-full gap-2">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-cyan-200">
                  <QrCode className="w-4 h-4 text-cyan-400" />
                  <span>Official Bank Payment QR Code</span>
                </div>
                <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                  {selectedPlan.price} · {selectedPlan.tokensLabel} ({selectedPlan.validity})
                </span>
              </div>

              {/* The User-uploaded Official Amazon Pay QR code image */}
              <div className="relative p-2.5 rounded-2xl bg-white border-2 border-cyan-400/60 shadow-[0_0_20px_rgba(34,211,238,0.25)] flex flex-col items-center justify-center">
                <img
                  src="/assets/aistudio/Screenshot_2026_1203_171145_0323ffa7.png"
                  alt="UPI QR Code - 8930847747@yapl"
                  className="w-44 h-44 sm:w-52 sm:h-52 object-contain rounded-xl"
                />
              </div>

              <div className="space-y-1.5 w-full">
                <p className="text-xs text-slate-300 font-medium">
                  Google Pay, PhonePe, Paytm, Amazon Pay से स्कैन करें
                </p>
                <div className="flex items-center justify-center gap-2">
                  <div className="text-xs font-mono font-bold text-cyan-300 bg-slate-950 px-3 py-1.5 rounded-xl border border-cyan-500/30">
                    UPI ID: 8930847747@yapl
                  </div>
                  <button
                    type="button"
                    onClick={handleCopyUpi}
                    className="text-xs px-2.5 py-1.5 rounded-xl bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-400/40 text-cyan-200 flex items-center gap-1 transition-colors"
                    title="Copy UPI ID"
                  >
                    {copiedUpi ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-400" />
                        <span className="text-emerald-300">Copied!</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>Copy</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>

            {/* REAL UTR SUBMISSION FORM */}
            <form onSubmit={handleSubmitUtr} className="space-y-4">
              <div className="space-y-3">
                {/* 12-digit UTR Input */}
                <label className="block space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-cyan-200 flex items-center gap-1">
                      <Hash className="w-3.5 h-3.5 text-cyan-400" />
                      <span>12-Digit UPI UTR / Reference Number (अनिवार्य)</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowUtrGuide(!showUtrGuide)}
                      className="text-[11px] text-cyan-400 hover:text-cyan-300 flex items-center gap-0.5"
                    >
                      <HelpCircle className="w-3 h-3" />
                      <span>UTR कहाँ मिलेगा?</span>
                    </button>
                  </div>
                  <input
                    type="text"
                    required
                    maxLength={20}
                    value={utrNumber}
                    onChange={(e) => setUtrNumber(e.target.value)}
                    placeholder="e.g. 434912847192 (12 अंकों का नंबर)"
                    className="w-full h-11 px-3.5 rounded-xl bg-slate-900/90 border border-cyan-500/35 text-sm text-cyan-100 font-mono tracking-wider focus:outline-none focus:border-cyan-400 placeholder:text-slate-500"
                  />
                </label>

                {showUtrGuide && (
                  <div className="p-3 rounded-xl bg-slate-900 border border-cyan-500/20 text-xs text-slate-300 space-y-1">
                    <p className="font-semibold text-cyan-300">UTR / UPI Ref No. क्या होता है?</p>
                    <p className="text-[11px] text-slate-400 leading-relaxed">
                      जब आप PhonePe, Google Pay या Paytm से भुगतान भेजते हैं, तो रसीद/सफलता स्क्रीन पर 12 अंकों का <strong>UPI Ref No.</strong> या <strong>UTR</strong> (उदा: 4349XXXXXXXX) लिखा होता है। वही नंबर यहाँ दर्ज करें।
                    </p>
                  </div>
                )}

                {/* Name & Login Email */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="block space-y-1.5">
                    <span className="text-xs text-slate-300 flex items-center gap-1">
                      <User className="w-3.5 h-3.5 text-slate-400" />
                      <span>Your Name</span>
                    </span>
                    <input
                      type="text"
                      required
                      value={payerName}
                      onChange={(e) => setPayerName(e.target.value)}
                      placeholder="आपका नाम"
                      className="w-full h-11 px-3.5 rounded-xl bg-slate-900/90 border border-cyan-500/25 text-sm text-slate-100 focus:outline-none focus:border-cyan-400"
                    />
                  </label>

                  <label className="block space-y-1.5">
                    <span className="text-xs text-slate-300 flex items-center gap-1">
                      <Mail className="w-3.5 h-3.5 text-slate-400" />
                      <span>Login Email Address</span>
                    </span>
                    <input
                      type="email"
                      required
                      value={payerEmail}
                      onChange={(e) => setPayerEmail(e.target.value)}
                      placeholder="you@gmail.com"
                      className="w-full h-11 px-3.5 rounded-xl bg-slate-900/90 border border-cyan-500/25 text-sm text-slate-100 focus:outline-none focus:border-cyan-400"
                    />
                  </label>
                </div>
              </div>

              {error && (
                <div className="px-3.5 py-2.5 rounded-xl bg-rose-500/15 border border-rose-400/35 text-xs text-rose-200">
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full h-12 rounded-2xl bg-cyan-400 hover:bg-cyan-300 text-slate-950 font-semibold text-sm flex items-center justify-center gap-2 transition-colors disabled:opacity-50 shadow-[0_0_20px_rgba(34,211,238,0.25)]"
              >
                <Lock className="w-4 h-4" />
                <span>
                  {submitting
                    ? 'Submitting for Verification...'
                    : `Submit UTR for Verification (${selectedPlan.price} · ${selectedPlan.tokensLabel})`}
                </span>
              </button>

              <div className="flex items-center justify-between text-[11px] text-slate-400 pt-2 border-t border-slate-800/80">
                <span className="flex items-center gap-1 text-emerald-400 font-medium">
                  <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                  <span>Real bank verification locks unauthorized access</span>
                </span>
                <button
                  type="button"
                  onClick={onOpenAdminLogin}
                  className="px-2 py-0.5 rounded text-[10px] text-slate-600 hover:text-amber-400 transition-colors bg-transparent border-0 cursor-pointer"
                  title="Admin Secret Portal"
                >
                  ·
                </button>
              </div>
            </form>
          </>
        )}
      </div>

      {showScanner && (
        <QrScannerModal
          onScanSuccess={(code) => {
            setUtrNumber(code);
            setShowScanner(false);
          }}
          onClose={() => setShowScanner(false)}
        />
      )}
      </div>
    </div>
  );
};
