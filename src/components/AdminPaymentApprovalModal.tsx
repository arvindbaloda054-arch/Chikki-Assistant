import React, { useState, useEffect } from 'react';
import {
  ShieldCheck,
  CheckCircle2,
  XCircle,
  RefreshCw,
  Search,
  UserCheck,
  Clock,
  X,
  CreditCard,
  Mail,
  User,
  Hash,
} from 'lucide-react';
import type { PaymentSubmission } from '../types';
import { safeParseJson } from '../utils/safeJson';
import { apiUrl, ADMIN_EMAIL } from '../utils/api';

interface AdminPaymentApprovalModalProps {
  isOpen: boolean;
  onClose: () => void;
  adminToken?: string | null;
  adminEmail?: string | null;
}

export const AdminPaymentApprovalModal: React.FC<AdminPaymentApprovalModalProps> = ({
  isOpen,
  onClose,
  adminToken,
  adminEmail,
}) => {
  const [submissions, setSubmissions] = useState<PaymentSubmission[]>([]);
  const [loading, setLoading] = useState(false);
  const [actionLoadingId, setActionLoadingId] = useState<string | null>(null);
  const [filter, setFilter] = useState<'all' | 'pending' | 'approved'>('pending');
  const [directEmail, setDirectEmail] = useState('');
  const [directUtr, setDirectUtr] = useState('');
  const [directSubmitting, setDirectSubmitting] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const fetchSubmissions = async () => {
    setLoading(true);
    setError(null);
    try {
      const headers: Record<string, string> = {};
      if (adminToken) {
        headers.Authorization = `Bearer ${adminToken}`;
      }
      const res = await fetch(apiUrl('/api/admin/payment-submissions'), { headers });
      if (!res.ok) {
        if (res.status === 403) {
          throw new Error(`Unauthorized: केवल रजिस्टर्ड एडमिन (${ADMIN_EMAIL}) ही भुगतान अप्रूव कर सकते हैं।`);
        }
        throw new Error('Failed to load payment submissions.');
      }
      const data = await safeParseJson<{ ok?: boolean; submissions?: PaymentSubmission[] }>(res);
      if (data.submissions) {
        setSubmissions(data.submissions);
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Error loading payment requests.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      void fetchSubmissions();
    }
  }, [isOpen]);

  const handleAction = async (submissionId: string, action: 'approve' | 'reject') => {
    setActionLoadingId(submissionId);
    setMessage(null);
    setError(null);
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (adminToken) {
        headers.Authorization = `Bearer ${adminToken}`;
      }
      const res = await fetch(apiUrl('/api/admin/verify-payment'), {
        method: 'POST',
        headers,
        body: JSON.stringify({ submissionId, action }),
      });
      const data = await safeParseJson<{ ok?: boolean; message?: string; error?: string }>(res);
      if (!res.ok || !data.ok) {
        throw new Error(data.error || 'Failed to update payment status.');
      }
      setMessage(action === 'approve' ? '✅ भुगतान स्वीकृत! यूज़र का लॉगिन अनलॉक हो गया।' : '❌ भुगतान अस्वीकृत कर दिया गया।');
      await fetchSubmissions();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Action failed.');
    } finally {
      setActionLoadingId(null);
    }
  };

  const handleDirectApprove = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!directEmail.trim() && !directUtr.trim()) return;
    setDirectSubmitting(true);
    setMessage(null);
    setError(null);
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (adminToken) {
        headers.Authorization = `Bearer ${adminToken}`;
      }
      const res = await fetch(apiUrl('/api/admin/direct-approve'), {
        method: 'POST',
        headers,
        body: JSON.stringify({ email: directEmail.trim(), utr: directUtr.trim() }),
      });
      const data = await safeParseJson<{ ok?: boolean; message?: string; error?: string }>(res);
      if (!res.ok || !data.ok) {
        throw new Error(data.error || 'Direct approval failed.');
      }
      setMessage(`✅ ${directEmail || directUtr} के लिए एक्सेस तुरंत अनलॉक कर दिया गया!`);
      setDirectEmail('');
      setDirectUtr('');
      await fetchSubmissions();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to approve directly.');
    } finally {
      setDirectSubmitting(false);
    }
  };

  if (!isOpen) return null;

  const filtered = submissions.filter((s) => {
    if (filter === 'pending') return s.status === 'pending';
    if (filter === 'approved') return s.status === 'approved';
    return true;
  });

  return (
    <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex items-center justify-center p-3 sm:p-5">
      <div className="w-full max-w-2xl max-h-[92vh] hud-panel rounded-3xl border border-amber-500/35 shadow-[0_0_60px_rgba(245,158,11,0.2)] flex flex-col overflow-hidden bg-slate-950">
        {/* Header */}
        <div className="shrink-0 p-4 sm:p-5 border-b border-amber-500/20 flex items-center justify-between gap-3 bg-gradient-to-r from-amber-950/40 via-slate-900 to-slate-950">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-2xl bg-amber-500/20 border border-amber-400/40 flex items-center justify-center text-amber-300">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-display text-base sm:text-lg font-bold text-amber-200">
                ADMIN PAYMENT APPROVALS (सत्यापन केंद्र)
              </h2>
              <p className="text-xs text-slate-400">
                Official Account: <span className="text-amber-300 font-mono">{ADMIN_EMAIL}</span> · UPI: <span className="text-cyan-300 font-mono">8930847747@yapl</span>
              </p>
              {adminEmail && (
                <p className="text-xs text-slate-400">
                  Connected Admin: <span className="text-emerald-300 font-mono">{adminEmail}</span>
                </p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={fetchSubmissions}
              disabled={loading}
              className="p-2 rounded-xl bg-slate-900 border border-amber-500/25 text-amber-300 hover:text-amber-100 transition-colors"
              title="Refresh submissions"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-xl bg-slate-900 border border-slate-800 text-slate-400 hover:text-white transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Notices & Banners */}
        {message && (
          <div className="shrink-0 mx-4 mt-3 px-3.5 py-2 rounded-xl bg-emerald-500/15 border border-emerald-400/35 text-xs text-emerald-200">
            {message}
          </div>
        )}
        {error && (
          <div className="shrink-0 mx-4 mt-3 px-3.5 py-2 rounded-xl bg-rose-500/15 border border-rose-400/35 text-xs text-rose-200">
            {error}
          </div>
        )}

        {/* Quick Direct Instant Approval Box */}
        <div className="shrink-0 p-4 border-b border-slate-800 bg-slate-900/60">
          <form onSubmit={handleDirectApprove} className="space-y-2">
            <div className="flex items-center justify-between text-xs text-slate-300 font-semibold">
              <div className="flex items-center gap-1.5 text-amber-300">
                <UserCheck className="w-3.5 h-3.5" />
                <span>Quick Direct Approve (तत्काल सीधा अप्रूव करें)</span>
              </div>
              <span className="text-[11px] text-slate-400">बैंक में SMS/नोटिफिकेशन देखकर ईमेल या UTR डालें</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
              <div className="sm:col-span-6">
                <input
                  type="email"
                  value={directEmail}
                  onChange={(e) => setDirectEmail(e.target.value)}
                  placeholder="यूज़र की ईमेल (e.g. user@gmail.com)"
                  className="w-full h-10 px-3 rounded-xl bg-slate-950 border border-amber-500/25 text-xs text-slate-100 focus:outline-none focus:border-amber-400"
                />
              </div>
              <div className="sm:col-span-4">
                <input
                  type="text"
                  value={directUtr}
                  onChange={(e) => setDirectUtr(e.target.value)}
                  placeholder="12-digit UTR नंबर"
                  className="w-full h-10 px-3 rounded-xl bg-slate-950 border border-amber-500/25 text-xs text-slate-100 focus:outline-none focus:border-amber-400 font-mono"
                />
              </div>
              <div className="sm:col-span-2">
                <button
                  type="submit"
                  disabled={directSubmitting || (!directEmail && !directUtr)}
                  className="w-full h-10 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-xs flex items-center justify-center transition-colors disabled:opacity-50"
                >
                  {directSubmitting ? '...' : 'Approve'}
                </button>
              </div>
            </div>
          </form>
        </div>

        {/* Filter Tabs */}
        <div className="shrink-0 px-4 pt-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1 bg-slate-900 p-1 rounded-xl border border-slate-800 text-xs">
            <button
              type="button"
              onClick={() => setFilter('pending')}
              className={`px-3 py-1 rounded-lg font-medium transition-colors ${
                filter === 'pending'
                  ? 'bg-amber-500/25 text-amber-200 border border-amber-400/40'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Pending ({submissions.filter((s) => s.status === 'pending').length})
            </button>
            <button
              type="button"
              onClick={() => setFilter('approved')}
              className={`px-3 py-1 rounded-lg font-medium transition-colors ${
                filter === 'approved'
                  ? 'bg-emerald-500/25 text-emerald-200 border border-emerald-400/40'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Approved ({submissions.filter((s) => s.status === 'approved').length})
            </button>
            <button
              type="button"
              onClick={() => setFilter('all')}
              className={`px-3 py-1 rounded-lg font-medium transition-colors ${
                filter === 'all'
                  ? 'bg-cyan-500/25 text-cyan-200 border border-cyan-400/40'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              All ({submissions.length})
            </button>
          </div>

          <span className="text-[11px] text-slate-400 hidden sm:inline">
            बैंक में राशि (₹199 / ₹1,499 / ₹3,000) क्रेडिट चेक करके "Approve" दबाएं
          </span>
        </div>

        {/* List of Submissions */}
        <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-3">
          {loading && submissions.length === 0 ? (
            <div className="text-center py-12 text-slate-400 text-xs flex flex-col items-center gap-2">
              <RefreshCw className="w-5 h-5 animate-spin text-amber-400" />
              <span>लोड हो रहा है...</span>
            </div>
          ) : filtered.length === 0 ? (
            <div className="text-center py-12 text-slate-400 text-xs space-y-1">
              <Clock className="w-8 h-8 text-slate-600 mx-auto mb-2" />
              <div className="font-semibold text-slate-300">कोई अनुरोध उपलब्ध नहीं है</div>
              <p className="text-[11px] text-slate-500">
                जब यूज़र QR कोड स्कैन करके पेमेंट भेजेगा और अपना UTR डालेगा, तो वह यहाँ दिखेगा।
              </p>
            </div>
          ) : (
            filtered.map((sub) => {
              const isActionLoading = actionLoadingId === sub.id;
              const isPending = sub.status === 'pending';
              const isApproved = sub.status === 'approved';

              return (
                <div
                  key={sub.id}
                  className={`rounded-2xl p-3.5 border transition-all ${
                    isPending
                      ? 'bg-amber-950/20 border-amber-500/40 shadow-[0_0_15px_rgba(245,158,11,0.08)]'
                      : isApproved
                        ? 'bg-emerald-950/20 border-emerald-500/30'
                        : 'bg-slate-900/60 border-slate-800'
                  }`}
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-slate-100 flex items-center gap-1">
                          <User className="w-3.5 h-3.5 text-cyan-400" />
                          {sub.payerName}
                        </span>
                        <span
                          className={`text-[10px] px-2 py-0.5 rounded-full font-bold uppercase tracking-wider ${
                            isPending
                              ? 'bg-amber-500/20 text-amber-300 border border-amber-400/40 animate-pulse'
                              : isApproved
                                ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/40'
                                : 'bg-rose-500/20 text-rose-300 border border-rose-400/40'
                          }`}
                        >
                          {sub.status}
                        </span>
                        <span className="text-[11px] font-bold text-amber-300 bg-amber-500/10 px-2 py-0.5 rounded-md">
                          {sub.amountLabel}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-300">
                        <span className="flex items-center gap-1 font-mono text-cyan-300 bg-slate-950 px-2 py-0.5 rounded border border-cyan-500/20">
                          <Hash className="w-3 h-3 text-cyan-400" />
                          UTR: <strong>{sub.utr}</strong>
                        </span>
                        <span className="flex items-center gap-1 text-slate-300">
                          <Mail className="w-3 h-3 text-slate-400" />
                          {sub.payerEmail}
                        </span>
                        <span className="text-[10px] text-slate-500">
                          {new Date(sub.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} · {new Date(sub.createdAt).toLocaleDateString()}
                        </span>
                      </div>
                    </div>

                    {/* Action Buttons */}
                    <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                      {isPending ? (
                        <>
                          <button
                            type="button"
                            disabled={isActionLoading}
                            onClick={() => handleAction(sub.id, 'approve')}
                            className="px-3 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs flex items-center gap-1 transition-colors disabled:opacity-50 shadow-[0_0_12px_rgba(16,185,129,0.3)]"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Approve (खाते में आ गया)</span>
                          </button>
                          <button
                            type="button"
                            disabled={isActionLoading}
                            onClick={() => handleAction(sub.id, 'reject')}
                            className="px-2.5 py-1.5 rounded-xl bg-rose-500/20 hover:bg-rose-500/30 text-rose-300 border border-rose-400/30 text-xs font-medium flex items-center gap-1 transition-colors disabled:opacity-50"
                          >
                            <XCircle className="w-3.5 h-3.5" />
                            <span>Reject</span>
                          </button>
                        </>
                      ) : isApproved ? (
                        <div className="text-xs text-emerald-300 font-semibold flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-500/10 border border-emerald-500/25">
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                          <span>Approved</span>
                        </div>
                      ) : (
                        <button
                          type="button"
                          disabled={isActionLoading}
                          onClick={() => handleAction(sub.id, 'approve')}
                          className="px-3 py-1 rounded-lg bg-cyan-500/20 hover:bg-cyan-500/30 text-cyan-200 text-xs font-medium"
                        >
                          Re-Approve
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Footer */}
        <div className="shrink-0 p-3.5 border-t border-slate-800 bg-slate-950 flex items-center justify-between text-xs text-slate-400">
          <span>
            जैसे ही आप <strong>Approve</strong> करेंगे, यूज़र की स्क्रीन पर लॉगिन अपने आप खुल जाएगा।
          </span>
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
