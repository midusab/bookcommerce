import { useState } from 'react';
import { Check, FileText, Lock, Scale, ShieldCheck, X } from 'lucide-react';
import { CURRENT_POLICY_VERSION, MAX_BOOK_PRICE_KES, MIN_BOOK_PRICE_KES, PDF_EXPORT_FEE_KES } from '../utils/pricingEngine';

interface LegalPolicyModalProps {
  open: boolean;
  alreadyAccepted?: boolean;
  acceptedAt?: string | null;
  accepting?: boolean;
  onAccept: () => Promise<void> | void;
  onClose: () => void;
}

export function LegalPolicyModal({
  open,
  alreadyAccepted = false,
  acceptedAt = null,
  accepting = false,
  onAccept,
  onClose,
}: LegalPolicyModalProps) {
  const [checked, setChecked] = useState(alreadyAccepted);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="legal-policy-title"
    >
      <div
        className="fixed inset-0 bg-black/45 backdrop-blur-xs"
        onClick={onClose}
        aria-hidden="true"
      />

      <div className="relative z-10 w-full max-w-2xl max-h-[88vh] bg-white border border-black/10 rounded-2xl shadow-[0_28px_64px_-16px_rgba(15,23,42,0.3)] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 border-b border-black/[0.08] flex items-center justify-between gap-4 bg-[#FAFAFC]">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-[#EAF4FF] border border-[#1E90FF]/20 flex items-center justify-center text-[#1873CC] shrink-0">
              <Scale className="w-5 h-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h2
                id="legal-policy-title"
                className="font-serif text-lg sm:text-xl font-semibold text-[#1D1D1F] truncate"
              >
                MeLibrary Legal Policy &amp; Digital Reading License
              </h2>
              <p className="text-xs text-[#6E6E73]">
                Policy Version <span className="font-mono">{CURRENT_POLICY_VERSION}</span>
                {acceptedAt
                  ? ` · Accepted ${new Date(acceptedAt).toLocaleDateString()}`
                  : ' · Required before checkout & web reading'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close legal policy"
            className="w-9 h-9 rounded-xl bg-[#F5F5F7] hover:bg-[#EBEBEF] inline-flex items-center justify-center text-[#1D1D1F] shrink-0 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Legal Text */}
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5 text-sm text-[#3A3A3C] leading-relaxed">
          <section className="space-y-1.5">
            <h3 className="font-serif text-base font-semibold text-[#1D1D1F] flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-[#1873CC] shrink-0" />
              <span>1. In-Web Reading Library License</span>
            </h3>
            <p>
              Standard purchases on MeLibrary grant you a personal, non-exclusive, non-transferable
              license to read purchased editions exclusively inside the{' '}
              <strong>MeLibrary Web Reader</strong>. Standard reading purchases do{' '}
              <strong>not</strong> include external file downloads. You agree not to copy, scrape,
              screen-record for redistribution, resell, or share your account access with third
              parties.
            </p>
          </section>

          <section className="space-y-1.5">
            <h3 className="font-serif text-base font-semibold text-[#1D1D1F] flex items-center gap-2">
              <FileText className="w-4 h-4 text-[#1873CC] shrink-0" />
              <span>2. Paid External PDF Export Add-On</span>
            </h3>
            <p>
              Readers who wish to export an offline PDF copy outside the MeLibrary Web Reader must
              purchase the separate <strong>External PDF Export License</strong> (base add-on fee of{' '}
              <strong>KES {PDF_EXPORT_FEE_KES}</strong> per book, adjusted by automatic regional
              pricing). Exported PDFs are licensed and watermarked to your account email and remain
              strictly for personal, non-commercial use.
            </p>
          </section>

          <section className="space-y-1.5">
            <h3 className="font-serif text-base font-semibold text-[#1D1D1F]">
              3. Pricing Band &amp; Algorithmic Discounts
            </h3>
            <p>
              Base digital reading prices are set in multiples of 5 between{' '}
              <strong>KES {MIN_BOOK_PRICE_KES}</strong> and <strong>KES {MAX_BOOK_PRICE_KES}</strong>
              . MeLibrary applies transparent algorithmic discounts (up to 30% off) derived from
              reading behavior—such as browsing clicks, category interest, wishlist saves, bundle
              size, and verified purchase loyalty—combined with automatic worldwide geolocation
              pricing. Quoted totals are locked for 15 minutes prior to payment.
            </p>
          </section>

          <section className="space-y-1.5">
            <h3 className="font-serif text-base font-semibold text-[#1D1D1F] flex items-center gap-2">
              <Lock className="w-4 h-4 text-[#1873CC] shrink-0" />
              <span>4. Payments, Copyright &amp; Refund Policy</span>
            </h3>
            <p>
              All payments are verified server-side via Safaricom M-Pesa Daraja or Flutterwave
              before entitlements activate. All works remain the intellectual property of their
              respective authors and publishers. Refunds are issued for verified duplicate charges
              or unaccessed editions reported within 7 days to{' '}
              <a
                href="mailto:support@melibrary.com"
                className="text-[#1873CC] font-medium hover:underline"
              >
                support@melibrary.com
              </a>
              .
            </p>
          </section>

          <section className="space-y-1.5">
            <h3 className="font-serif text-base font-semibold text-[#1D1D1F]">
              5. Privacy, Geolocation &amp; Behavioral Signals
            </h3>
            <p>
              To personalize behavioral discounts, detect regional currency automatically, and
              safeguard digital licenses, MeLibrary processes your IP geolocation, click/reading
              interactions, and Google account identity. Acceptance of this policy is logged with
              a timestamp and policy version for audit compliance.
            </p>
          </section>
        </div>

        {/* Footer Acceptance Controls */}
        <div className="px-6 py-4 border-t border-black/[0.08] bg-[#FAFAFC] space-y-3">
          <label className="flex items-start gap-3 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={checked}
              onChange={(e) => setChecked(e.target.checked)}
              className="mt-1 w-4 h-4 accent-[#1873CC] rounded cursor-pointer shrink-0"
            />
            <span className="text-xs sm:text-sm text-[#1D1D1F]">
              I have read and agree to the{' '}
              <strong>MeLibrary Legal Policy, In-Web Reading License, PDF Export Terms</strong>, and{' '}
              <strong>Privacy &amp; Algorithmic Pricing Notice</strong>.
            </span>
          </label>

          <div className="flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl bg-[#F5F5F7] hover:bg-[#EBEBEF] border border-black/10 text-xs sm:text-sm font-medium text-[#1D1D1F] cursor-pointer"
            >
              Close
            </button>
            <button
              type="button"
              disabled={!checked || accepting}
              onClick={() => void onAccept()}
              className="px-5 py-2.5 rounded-xl liquid-cta-blue text-xs sm:text-sm font-semibold inline-flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
            >
              <Check className="w-4 h-4 shrink-0" />
              <span>
                {accepting
                  ? 'Recording acceptance...'
                  : alreadyAccepted
                    ? 'Policy Accepted'
                    : 'Accept & Continue'}
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
