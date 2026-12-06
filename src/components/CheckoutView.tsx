import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  ChevronRight,
  Clock,
  CreditCard,
  Globe,
  Lock,
  RefreshCw,
  ShieldCheck,
  Smartphone,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { formatCurrency, formatKES, getBookById } from '../data/books';
import { useStore } from '../context/StoreContext';
import type { CurrencyCode, CurrencyQuoteDto, PaymentMethod } from '../types/bookstore';
import { launchFlutterwaveInline } from '../utils/flutterwave';
import { getDefaultPaymentMethod } from '../utils/geolocation';
import { BookImage } from './BookImage';

interface CheckoutViewProps {
  onBack: () => void;
  onOpenCart: () => void;
  onOrderComplete: () => void;
}

type CheckoutStep = 'contact' | 'payment';
type ActiveCheckoutMethod = Extract<PaymentMethod, 'mpesa' | 'flutterwave_card'>;

const STEPS: { id: CheckoutStep; label: string }[] = [
  { id: 'contact', label: 'Contact' },
  { id: 'payment', label: 'Payment' },
];

function normalizeKenyanPhoneClient(raw: string): string | null {
  const digits = raw.replace(/\D/g, '');
  if (/^0[17]\d{8}$/.test(digits)) {
    return `254${digits.slice(1)}`;
  }
  if (/^254[17]\d{8}$/.test(digits)) {
    return digits;
  }
  if (/^[17]\d{8}$/.test(digits)) {
    return `254${digits}`;
  }
  return null;
}

function formatCountdown(msRemaining: number): string {
  const totalSec = Math.max(0, Math.floor(msRemaining / 1000));
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function CheckoutView({ onBack, onOpenCart, onOrderComplete }: CheckoutViewProps) {
  const {
    user,
    cart,
    signInWithGoogle,
    authLoading,
    visitorLocation,
    selectedCurrency,
    setSelectedCurrency,
    merchantCurrencies,
    currencyFallbackNotice,
    gatewayConfig,
    convertKesToSelected,
    formatBookAmount,
    createCheckoutQuote,
    initiateMpesaCheckout,
    initiateFlutterwaveCheckout,
    verifyFlutterwaveCheckout,
    pollPaymentStatus,
    showToast,
  } = useStore();

  const enrichedItems = useMemo(
    () =>
      cart
        .map((item) => {
          const book = getBookById(item.bookId);
          if (!book) return null;
          return { item, book, edition: book.editions[item.format] };
        })
        .filter((x): x is NonNullable<typeof x> => x !== null),
    [cart]
  );

  const previewBaseKes = useMemo(
    () => enrichedItems.reduce((sum, e) => sum + e.edition.kesPrice, 0),
    [enrichedItems]
  );

  const previewConvertedTotal = useMemo(() => {
    if (selectedCurrency === 'KES') return previewBaseKes;
    return (
      Math.round(
        enrichedItems.reduce((sum, e) => sum + convertKesToSelected(e.edition.kesPrice), 0) * 100
      ) / 100
    );
  }, [enrichedItems, previewBaseKes, selectedCurrency, convertKesToSelected]);

  const [currentStep, setCurrentStep] = useState<CheckoutStep>('contact');
  const [customerName, setCustomerName] = useState(user?.displayName || '');
  const [customerEmail, setCustomerEmail] = useState(user?.email || '');
  const prefilledUidRef = useRef<string | null>(user?.uid || null);

  useEffect(() => {
    if (!user?.uid) {
      prefilledUidRef.current = null;
      return;
    }
    if (prefilledUidRef.current !== user.uid) {
      prefilledUidRef.current = user.uid;
      if (user.displayName) setCustomerName(user.displayName);
      if (user.email) setCustomerEmail(user.email);
    }
  }, [user]);

  const [paymentMethod, setPaymentMethod] = useState<ActiveCheckoutMethod>(() => {
    const def = getDefaultPaymentMethod(visitorLocation);
    return def === 'mpesa' ? 'mpesa' : 'flutterwave_card';
  });

  const prevCountryRef = useRef<string>(visitorLocation.countryCode);
  useEffect(() => {
    if (prevCountryRef.current !== visitorLocation.countryCode) {
      prevCountryRef.current = visitorLocation.countryCode;
      setPaymentMethod(visitorLocation.countryCode === 'KE' ? 'mpesa' : 'flutterwave_card');
    }
  }, [visitorLocation.countryCode]);

  const [lockedQuote, setLockedQuote] = useState<CurrencyQuoteDto | null>(null);
  const [quoteLoading, setQuoteLoading] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const [mpesaPhone, setMpesaPhone] = useState('');
  const [mpesaPollingTxRef, setMpesaPollingTxRef] = useState<string | null>(null);
  const [mpesaStatusText, setMpesaStatusText] = useState<string | null>(null);
  const [flwStatusText, setFlwStatusText] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const pollTimerRef = useRef<number | null>(null);
  const pollStartedAtRef = useRef<number>(0);

  const paymentInFlight = submitting || Boolean(mpesaPollingTxRef) || Boolean(flwStatusText);

  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    return () => {
      if (pollTimerRef.current !== null) {
        window.clearInterval(pollTimerRef.current);
      }
    };
  }, []);

  const quoteRemainingMs = lockedQuote ? Math.max(0, lockedQuote.expiresAtMs - nowMs) : 0;
  const isQuoteExpired = Boolean(lockedQuote && quoteRemainingMs <= 0);

  const lockQuote = useCallback(
    async (currencyOverride?: CurrencyCode): Promise<CurrencyQuoteDto | null> => {
      if (!user || enrichedItems.length === 0) return null;
      setQuoteLoading(true);
      setError(null);
      try {
        const quote = await createCheckoutQuote(currencyOverride);
        setLockedQuote(quote);
        return quote;
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unable to lock checkout quote.');
        return null;
      } finally {
        setQuoteLoading(false);
      }
    },
    [user, enrichedItems.length, createCheckoutQuote]
  );

  // Automatically invalidate quote if cart items change before payment
  const cartFingerprint = useMemo(
    () =>
      cart
        .map((c) => `${c.bookId}:${c.format}`)
        .sort()
        .join('|'),
    [cart]
  );

  useEffect(() => {
    if (currentStep === 'payment' && user && enrichedItems.length > 0 && !paymentInFlight) {
      void lockQuote(selectedCurrency);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cartFingerprint]);

  // M-Pesa Daraja status polling loop
  useEffect(() => {
    if (!mpesaPollingTxRef) return;

    pollStartedAtRef.current = Date.now();
    const poll = async () => {
      try {
        const result = await pollPaymentStatus(mpesaPollingTxRef);
        const orderStatus = result.order?.status;
        if (orderStatus === 'PAID') {
          if (pollTimerRef.current !== null) {
            window.clearInterval(pollTimerRef.current);
            pollTimerRef.current = null;
          }
          setMpesaPollingTxRef(null);
          setMpesaStatusText(null);
          setSubmitting(false);
          showToast(
            `M-Pesa payment confirmed for ${result.order?.orderNumber || 'your order'}`
          );
          onOrderComplete();
          return;
        }
        if (orderStatus === 'FAILED' || orderStatus === 'CANCELLED') {
          if (pollTimerRef.current !== null) {
            window.clearInterval(pollTimerRef.current);
            pollTimerRef.current = null;
          }
          setMpesaPollingTxRef(null);
          setMpesaStatusText(null);
          setSubmitting(false);
          setError(
            result.payment?.statusReason ||
              'M-Pesa transaction was cancelled or declined. You can try again.'
          );
          return;
        }
        if (Date.now() - pollStartedAtRef.current > 120_000) {
          if (pollTimerRef.current !== null) {
            window.clearInterval(pollTimerRef.current);
            pollTimerRef.current = null;
          }
          setMpesaPollingTxRef(null);
          setMpesaStatusText(null);
          setSubmitting(false);
          setError(
            'Still awaiting M-Pesa confirmation. Once confirmed on your phone, check My Library to download.'
          );
        }
      } catch {
        // Keep polling on transient network hiccups
      }
    };

    pollTimerRef.current = window.setInterval(() => {
      void poll();
    }, 2500);

    return () => {
      if (pollTimerRef.current !== null) {
        window.clearInterval(pollTimerRef.current);
        pollTimerRef.current = null;
      }
    };
  }, [mpesaPollingTxRef, pollPaymentStatus, onOrderComplete, showToast]);

  const currentStepIndex = Math.max(
    0,
    STEPS.findIndex((s) => s.id === currentStep)
  );
  const activeStep = STEPS[currentStepIndex] || STEPS[0];

  const validateContact = (): boolean => {
    const activeName = (customerName || user?.displayName || '').trim();
    const activeEmail = (customerEmail || user?.email || '').trim();
    if (activeName.length < 2) {
      setError('Please enter your full name for your digital receipt.');
      return false;
    }
    if (!activeEmail.includes('@')) {
      setError('Please enter a valid receipt email address.');
      return false;
    }
    return true;
  };

  const handleContinueToPayment = async () => {
    setError(null);
    if (!validateContact()) return;
    const targetCurrency: CurrencyCode =
      paymentMethod === 'mpesa' && selectedCurrency !== 'KES' ? 'KES' : selectedCurrency;
    if (targetCurrency !== selectedCurrency) {
      setSelectedCurrency(targetCurrency);
    }
    const quote = await lockQuote(targetCurrency);
    if (quote) {
      setCurrentStep('payment');
    }
  };

  const handleCurrencyChange = async (nextCurrency: CurrencyCode) => {
    if (paymentInFlight) return;
    setSelectedCurrency(nextCurrency);
    if (nextCurrency !== 'KES' && paymentMethod === 'mpesa') {
      setPaymentMethod('flutterwave_card');
    }
    if (currentStep === 'payment') {
      await lockQuote(nextCurrency);
    }
  };

  const handleSelectPaymentTab = async (method: ActiveCheckoutMethod) => {
    if (paymentInFlight) return;
    setError(null);
    setPaymentMethod(method);
    if (method === 'mpesa' && (selectedCurrency !== 'KES' || lockedQuote?.paymentCurrency !== 'KES')) {
      setSelectedCurrency('KES');
      if (currentStep === 'payment') {
        await lockQuote('KES');
      }
    }
  };

  const handleSubmitPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!user) {
      setError('Please sign in with Google before completing payment.');
      return;
    }
    if (!validateContact()) {
      setCurrentStep('contact');
      return;
    }

    let activeQuote = lockedQuote;
    if (!activeQuote || activeQuote.expiresAtMs <= Date.now()) {
      setError('Your 15-minute checkout quote expired. Refreshing quote now — review the updated price and confirm.');
      await lockQuote(paymentMethod === 'mpesa' ? 'KES' : selectedCurrency);
      return;
    }

    const activeName = (customerName || user.displayName || '').trim();
    const activeEmail = (customerEmail || user.email || '').trim();

    if (paymentMethod === 'mpesa') {
      if (activeQuote.paymentCurrency !== 'KES') {
        activeQuote = await lockQuote('KES');
        if (!activeQuote) return;
      }

      const normalized = normalizeKenyanPhoneClient(mpesaPhone);
      if (!normalized) {
        setError(
          'Please enter a valid Kenyan M-Pesa number (e.g. 0712 345 678 or 254712345678).'
        );
        return;
      }

      setSubmitting(true);
      setMpesaStatusText(
        `Sending Safaricom M-Pesa STK Push for ${formatKES(activeQuote.baseAmountKes)}...`
      );
      try {
        const res = await initiateMpesaCheckout({
          quoteId: activeQuote.id,
          customerName: activeName,
          customerEmail: activeEmail,
          phoneNumber: normalized,
          countryCode: visitorLocation.countryCode,
        });
        setMpesaStatusText(
          `${res.stkPrompt.customerMessage} (Order ${res.order.orderNumber})`
        );
        setMpesaPollingTxRef(res.payment.transactionRef);
      } catch (err) {
        setMpesaStatusText(null);
        setSubmitting(false);
        const msg = err instanceof Error ? err.message : 'Unable to send M-Pesa STK Push.';
        if ((err as Error & { code?: string })?.code === 'QUOTE_EXPIRED') {
          await lockQuote('KES');
        }
        setError(msg);
      }
      return;
    }

    // International debit / credit card via Flutterwave Inline v3
    setSubmitting(true);
    setFlwStatusText('Creating secure order reference...');
    try {
      const init = await initiateFlutterwaveCheckout({
        quoteId: activeQuote.id,
        customerName: activeName,
        customerEmail: activeEmail,
        countryCode: visitorLocation.countryCode,
      });

      setFlwStatusText('Opening Flutterwave secure card checkout...');
      const modalResult = await launchFlutterwaveInline(init.flutterwaveConfig);

      if (modalResult.status === 'cancelled' || !modalResult.transactionId) {
        setFlwStatusText(null);
        setSubmitting(false);
        setError('Card checkout was closed before payment completed. No charge was confirmed.');
        return;
      }

      setFlwStatusText('Verifying transaction with Flutterwave...');
      const verification = await verifyFlutterwaveCheckout({
        transactionId: modalResult.transactionId,
        txRef: modalResult.txRef || init.payment.transactionRef,
      });

      if (verification.verified && verification.order?.status === 'PAID') {
        setFlwStatusText(null);
        setSubmitting(false);
        showToast(
          `Payment verified for ${verification.order.orderNumber} — downloads unlocked`
        );
        onOrderComplete();
        return;
      }

      setFlwStatusText(null);
      setSubmitting(false);
      setError(
        verification.error ||
          'Transaction could not be verified with Flutterwave. Please check My Library or retry.'
      );
    } catch (err) {
      setFlwStatusText(null);
      setSubmitting(false);
      if ((err as Error & { code?: string })?.code === 'QUOTE_EXPIRED') {
        await lockQuote(selectedCurrency);
      }
      setError(err instanceof Error ? err.message : 'Flutterwave checkout failed.');
    }
  };

  if (enrichedItems.length === 0) {
    return (
      <div className="w-full px-4 sm:px-6 lg:px-10 py-16">
        <div className="max-w-lg mx-auto text-center space-y-4">
          <h1 className="font-serif text-3xl font-semibold text-[#1D1D1F]">Bag is empty</h1>
          <p className="text-sm text-[#515154]">
            Add an EPUB or PDF edition before checking out.
          </p>
          <button
            type="button"
            onClick={onBack}
            className="px-6 py-3 liquid-cta-blue text-sm font-medium rounded-xl cursor-pointer"
          >
            Browse Catalog
          </button>
        </div>
      </div>
    );
  }

  const displayCurrency: CurrencyCode = lockedQuote?.paymentCurrency || selectedCurrency;
  const displayTotal = lockedQuote ? lockedQuote.convertedAmount : previewConvertedTotal;
  const displayBaseKes = lockedQuote ? lockedQuote.baseAmountKes : previewBaseKes;
  const mpesaMissing = gatewayConfig && !gatewayConfig.mpesaConfigured;
  const flwMissing = gatewayConfig && !gatewayConfig.flutterwaveConfigured;

  return (
    <div className="w-full px-4 sm:px-6 lg:px-10 py-8 md:py-12 space-y-10">
      {/* Header & Progress */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-6 border-b border-black/[0.08]">
        <div className="space-y-1">
          <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-xs text-[#6E6E73]">
            <button
              type="button"
              onClick={onBack}
              className="hover:text-[#1D1D1F] transition-colors cursor-pointer"
            >
              Catalog
            </button>
            <ChevronRight className="w-3.5 h-3.5 text-[#86868B]" />
            <button
              type="button"
              onClick={onOpenCart}
              className="hover:text-[#1D1D1F] transition-colors cursor-pointer"
            >
              Bag
            </button>
            <ChevronRight className="w-3.5 h-3.5 text-[#86868B]" />
            <span className="text-[#1D1D1F] font-medium">Checkout</span>
          </nav>

          <h1 className="font-serif text-3xl font-semibold text-[#1D1D1F]">Checkout</h1>
        </div>

        {user && (
          <div className="flex flex-wrap items-center gap-5">
            {lockedQuote && (
              <div className="inline-flex items-center gap-2 text-xs text-[#515154] tabular-nums">
                <Clock
                  className={`w-3.5 h-3.5 ${
                    isQuoteExpired ? 'text-[#DC2626]' : 'text-[#1873CC]'
                  }`}
                />
                <span className={isQuoteExpired ? 'text-[#DC2626] font-semibold' : ''}>
                  {isQuoteExpired
                    ? 'Quote expired'
                    : `Rate locked · ${formatCountdown(quoteRemainingMs)}`}
                </span>
                <button
                  type="button"
                  disabled={quoteLoading || paymentInFlight}
                  onClick={() => void lockQuote(displayCurrency)}
                  className="text-[#1873CC] font-semibold hover:underline disabled:opacity-40 inline-flex items-center gap-1 cursor-pointer"
                >
                  <RefreshCw className={`w-3 h-3 ${quoteLoading ? 'animate-spin' : ''}`} />
                  <span>Refresh</span>
                </button>
              </div>
            )}

            <nav aria-label="Checkout progress" className="flex flex-wrap items-center gap-2">
              {STEPS.map((step, idx) => {
                const isCompleted = idx < currentStepIndex;
                const isActive = idx === currentStepIndex;
                const canClick = idx < currentStepIndex && !paymentInFlight;
                return (
                  <div key={step.id} className="inline-flex items-center gap-2">
                    {idx > 0 && (
                      <ChevronRight
                        className={`w-3.5 h-3.5 shrink-0 ${
                          idx <= currentStepIndex ? 'text-[#1D1D1F]' : 'text-[#C7C7CC]'
                        }`}
                      />
                    )}
                    <button
                      type="button"
                      disabled={!canClick}
                      onClick={() => {
                        if (canClick) {
                          setError(null);
                          setCurrentStep(step.id);
                        }
                      }}
                      aria-current={isActive ? 'step' : undefined}
                      className={`relative inline-flex items-center gap-1.5 py-1 text-sm transition-colors whitespace-nowrap ${
                        isActive
                          ? 'font-semibold text-[#1D1D1F] cursor-default'
                          : isCompleted
                            ? 'font-medium text-[#1D1D1F] hover:text-[#1873CC] cursor-pointer'
                            : 'font-normal text-[#86868B] cursor-default'
                      }`}
                    >
                      {isCompleted && (
                        <Check className="w-3.5 h-3.5 text-[#1873CC] shrink-0" strokeWidth={2.25} />
                      )}
                      <span>{step.label}</span>
                      {isActive && (
                        <motion.span
                          layoutId="checkout-step-underline"
                          className="absolute left-0 right-0 -bottom-0.5 h-0.5 bg-[#1E90FF]"
                          transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                        />
                      )}
                    </button>
                  </div>
                );
              })}
            </nav>
          </div>
        )}
      </div>

      {!user ? (
        <div className="max-w-md py-4 space-y-4">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="w-5 h-5 text-[#1873CC]" />
            <h2 className="font-serif text-xl font-semibold text-[#1D1D1F]">
              Sign in to continue
            </h2>
          </div>
          <p className="text-sm text-[#515154]">
            Save your verified receipt and unlock instant EPUB and PDF downloads in My Library.
          </p>
          <button
            type="button"
            disabled={authLoading}
            onClick={signInWithGoogle}
            className="w-full py-3.5 px-5 liquid-cta-blue text-sm font-medium rounded-xl disabled:opacity-60 cursor-pointer"
          >
            {authLoading ? 'Connecting...' : 'Continue with Google'}
          </button>
        </div>
      ) : (
        <form
          onSubmit={handleSubmitPayment}
          className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-start"
        >
          {/* Left Active Step */}
          <div className="lg:col-span-7 space-y-6">
            <AnimatePresence mode="wait" initial={false}>
              {activeStep.id === 'contact' && (
                <motion.section
                  key="step-contact"
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={{ duration: 0.2 }}
                  className="space-y-6"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <h2 className="font-serif text-xl font-semibold text-[#1D1D1F]">Contact</h2>
                    <span className="inline-flex items-center gap-1.5 text-xs text-[#6E6E73]">
                      <Globe className="w-3.5 h-3.5 text-[#1873CC]" />
                      <span>
                        Detected region: {visitorLocation.countryName} ({selectedCurrency})
                      </span>
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label
                        htmlFor="checkout-name"
                        className="block text-xs font-medium text-[#515154] mb-1.5"
                      >
                        Full Name
                      </label>
                      <input
                        id="checkout-name"
                        type="text"
                        required
                        value={customerName}
                        onChange={(e) => setCustomerName(e.target.value)}
                        className="w-full px-3.5 py-2.5 liquid-glass-input rounded-xl text-sm"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="checkout-email"
                        className="block text-xs font-medium text-[#515154] mb-1.5"
                      >
                        Receipt Email
                      </label>
                      <input
                        id="checkout-email"
                        type="email"
                        required
                        value={customerEmail}
                        onChange={(e) => setCustomerEmail(e.target.value)}
                        className="w-full px-3.5 py-2.5 liquid-glass-input rounded-xl text-sm"
                      />
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="checkout-currency-step1"
                      className="block text-xs font-medium text-[#515154] mb-1.5"
                    >
                      Payment Currency
                    </label>
                    <select
                      id="checkout-currency-step1"
                      value={selectedCurrency}
                      onChange={(e) => void handleCurrencyChange(e.target.value as CurrencyCode)}
                      className="w-full sm:w-64 px-3.5 py-2.5 liquid-glass-input rounded-xl text-sm font-medium cursor-pointer"
                    >
                      {merchantCurrencies.map((code) => (
                        <option key={code} value={code}>
                          {code === 'KES'
                            ? 'KES — Kenyan Shilling (M-Pesa / Card)'
                            : code === 'USD'
                              ? 'USD — US Dollar (International Card)'
                              : code === 'GBP'
                                ? 'GBP — British Pound (International Card)'
                                : 'EUR — Euro (International Card)'}
                        </option>
                      ))}
                    </select>
                    {currencyFallbackNotice && (
                      <p className="text-xs text-[#1873CC] mt-1.5 font-medium">
                        {currencyFallbackNotice}
                      </p>
                    )}
                  </div>

                  <p className="text-xs text-[#515154] inline-flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-[#1873CC] shrink-0" />
                    <span>
                      Instant online download — EPUB &amp; PDF files unlock after backend payment
                      verification.
                    </span>
                  </p>

                  <div className="flex items-center justify-between pt-2">
                    <button
                      type="button"
                      onClick={onOpenCart}
                      className="text-sm font-medium text-[#515154] hover:text-[#1D1D1F] cursor-pointer"
                    >
                      Edit Bag
                    </button>
                    <button
                      type="button"
                      disabled={quoteLoading}
                      onClick={() => void handleContinueToPayment()}
                      className="px-6 py-3 liquid-cta-blue text-sm font-medium rounded-xl disabled:opacity-60 cursor-pointer"
                    >
                      {quoteLoading ? 'Locking Quote...' : 'Continue to Payment'}
                    </button>
                  </div>
                </motion.section>
              )}

              {activeStep.id === 'payment' && (
                <motion.section
                  key="step-payment"
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={{ duration: 0.2 }}
                  className="space-y-6"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <h2 className="font-serif text-xl font-semibold text-[#1D1D1F]">Payment</h2>

                    <div className="flex items-center gap-2">
                      <label htmlFor="checkout-currency-step2" className="text-xs text-[#6E6E73]">
                        Currency:
                      </label>
                      <select
                        id="checkout-currency-step2"
                        disabled={paymentInFlight || quoteLoading}
                        value={displayCurrency}
                        onChange={(e) => void handleCurrencyChange(e.target.value as CurrencyCode)}
                        className="px-3 py-1.5 liquid-glass-input rounded-xl text-xs font-semibold cursor-pointer disabled:opacity-50"
                      >
                        {merchantCurrencies.map((code) => (
                          <option key={code} value={code}>
                            {code}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {(currencyFallbackNotice || lockedQuote?.fallbackNotice) && (
                    <div className="p-3 bg-[#EBF5FF] border border-[#1E90FF]/25 rounded-xl text-xs text-[#1873CC] font-medium">
                      {lockedQuote?.fallbackNotice || currencyFallbackNotice}
                    </div>
                  )}

                  {/* Payment Routing Tabs: Kenya M-Pesa Daraja vs Flutterwave Inline Card */}
                  <div
                    role="tablist"
                    aria-label="Payment method"
                    className="flex flex-wrap items-center gap-6 border-b border-black/[0.08]"
                  >
                    <button
                      role="tab"
                      aria-selected={paymentMethod === 'mpesa'}
                      disabled={paymentInFlight}
                      type="button"
                      onClick={() => void handleSelectPaymentTab('mpesa')}
                      className={`relative pb-3 inline-flex items-center gap-2 text-sm transition-colors cursor-pointer whitespace-nowrap disabled:opacity-60 ${
                        paymentMethod === 'mpesa'
                          ? 'font-semibold text-[#1D1D1F]'
                          : 'font-medium text-[#6E6E73] hover:text-[#1D1D1F]'
                      }`}
                    >
                      <Smartphone className="w-4 h-4 text-[#16A34A] shrink-0" />
                      <span>M-Pesa (Kenya)</span>
                      {paymentMethod === 'mpesa' && (
                        <motion.span
                          layoutId="payment-method-underline"
                          className="absolute left-0 right-0 -bottom-px h-0.5 bg-[#1E90FF]"
                          transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                        />
                      )}
                    </button>

                    <button
                      role="tab"
                      aria-selected={paymentMethod === 'flutterwave_card'}
                      disabled={paymentInFlight}
                      type="button"
                      onClick={() => void handleSelectPaymentTab('flutterwave_card')}
                      className={`relative pb-3 inline-flex items-center gap-2 text-sm transition-colors cursor-pointer whitespace-nowrap disabled:opacity-60 ${
                        paymentMethod === 'flutterwave_card'
                          ? 'font-semibold text-[#1D1D1F]'
                          : 'font-medium text-[#6E6E73] hover:text-[#1D1D1F]'
                      }`}
                    >
                      <CreditCard className="w-4 h-4 text-[#1873CC] shrink-0" />
                      <span>International Card (Flutterwave)</span>
                      {paymentMethod === 'flutterwave_card' && (
                        <motion.span
                          layoutId="payment-method-underline"
                          className="absolute left-0 right-0 -bottom-px h-0.5 bg-[#1E90FF]"
                          transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                        />
                      )}
                    </button>
                  </div>

                  <AnimatePresence mode="wait" initial={false}>
                    {paymentMethod === 'mpesa' && (
                      <motion.div
                        key="pay-mpesa"
                        initial={{ opacity: 0, y: 6 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -6 }}
                        transition={{ duration: 0.16 }}
                        className="space-y-4"
                      >
                        {mpesaMissing && (
                          <div className="p-3.5 bg-[#F5F5F7] border border-black/10 rounded-xl text-xs text-[#515154] flex items-start gap-2.5">
                            <AlertCircle className="w-4 h-4 text-[#1873CC] shrink-0 mt-0.5" />
                            <div>
                              <p className="font-semibold text-[#1D1D1F]">
                                Daraja API keys not configured yet
                              </p>
                              <p className="mt-0.5">
                                Missing environment keys:{' '}
                                <span className="font-mono">
                                  {gatewayConfig.missingMpesaConfig.join(', ')}
                                </span>
                                . Configure them in Settings to send live Safaricom STK pushes.
                              </p>
                            </div>
                          </div>
                        )}

                        <div>
                          <label
                            htmlFor="mpesa-phone"
                            className="block text-xs font-medium text-[#515154] mb-1.5"
                          >
                            Safaricom M-Pesa Phone Number
                          </label>
                          <input
                            id="mpesa-phone"
                            type="tel"
                            inputMode="tel"
                            required
                            disabled={paymentInFlight}
                            value={mpesaPhone}
                            onChange={(e) => setMpesaPhone(e.target.value)}
                            placeholder="0712 345 678"
                            className="w-full px-3.5 py-2.5 liquid-glass-input rounded-xl text-sm font-mono tabular-nums"
                          />
                          <p className="text-xs text-[#6E6E73] mt-1.5 tabular-nums">
                            Safaricom Daraja STK Push for {formatKES(displayBaseKes)} settles
                            directly in KES. Enter your M-Pesa PIN when prompted on your handset.
                          </p>
                        </div>

                        {mpesaStatusText && (
                          <div
                            role="status"
                            className="p-3.5 bg-[#EBF5FF] border border-[#1E90FF]/25 rounded-xl text-xs font-medium text-[#1873CC] flex items-center gap-2.5"
                          >
                            <Smartphone className="w-4 h-4 shrink-0 animate-pulse" />
                            <span>{mpesaStatusText}</span>
                          </div>
                        )}
                      </motion.div>
                    )}

                    {paymentMethod === 'flutterwave_card' && (
                      <motion.div
                        key="pay-flutterwave"
                        initial={{ opacity: 0, y: 6 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -6 }}
                        transition={{ duration: 0.16 }}
                        className="space-y-4"
                      >
                        {flwMissing && (
                          <div className="p-3.5 bg-[#F5F5F7] border border-black/10 rounded-xl text-xs text-[#515154] flex items-start gap-2.5">
                            <AlertCircle className="w-4 h-4 text-[#1873CC] shrink-0 mt-0.5" />
                            <div>
                              <p className="font-semibold text-[#1D1D1F]">
                                Flutterwave Inline keys not configured yet
                              </p>
                              <p className="mt-0.5">
                                Missing environment keys:{' '}
                                <span className="font-mono">
                                  {gatewayConfig.missingFlutterwaveConfig.join(', ')}
                                </span>
                                . Add your keys in Settings to accept live Visa &amp; Mastercard
                                payments.
                              </p>
                            </div>
                          </div>
                        )}

                        <div className="p-4 liquid-glass-subtle rounded-2xl space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-sm font-semibold text-[#1D1D1F] inline-flex items-center gap-2">
                              <CreditCard className="w-4 h-4 text-[#1873CC]" />
                              <span>Embedded Flutterwave Card Checkout</span>
                            </span>
                            <span className="text-xs font-mono text-[#6E6E73] tabular-nums">
                              {displayCurrency}
                            </span>
                          </div>
                          <p className="text-xs text-[#515154] leading-relaxed">
                            Pay securely with Visa, Mastercard, or Verve inside MeLibrary without
                            leaving the page. Charged in {displayCurrency} (
                            {formatCurrency(displayTotal, displayCurrency)}) and verified by our
                            backend before unlocking downloads.
                          </p>
                          <p className="text-[11px] text-[#6E6E73]">
                            {gatewayConfig?.settlementNote ||
                              'International proceeds settle into the Kenyan merchant account in KES per Flutterwave settlement settings.'}
                          </p>
                        </div>

                        {flwStatusText && (
                          <div
                            role="status"
                            className="p-3.5 bg-[#EBF5FF] border border-[#1E90FF]/25 rounded-xl text-xs font-medium text-[#1873CC] flex items-center gap-2.5"
                          >
                            <Lock className="w-4 h-4 shrink-0 animate-pulse" />
                            <span>{flwStatusText}</span>
                          </div>
                        )}
                      </motion.div>
                    )}
                  </AnimatePresence>

                  <div className="pt-2">
                    <button
                      type="button"
                      disabled={paymentInFlight}
                      onClick={() => {
                        setError(null);
                        setCurrentStep('contact');
                      }}
                      className="text-sm font-medium text-[#515154] hover:text-[#1D1D1F] disabled:opacity-40 cursor-pointer"
                    >
                      Back to Contact
                    </button>
                  </div>
                </motion.section>
              )}
            </AnimatePresence>

            {error && (
              <div
                role="alert"
                className="p-3.5 bg-[#FEF2F2] border border-[#FECACA] rounded-xl text-xs sm:text-sm font-medium text-[#991B1B]"
              >
                {error}
              </div>
            )}
          </div>

          {/* Sticky Order & Quote Summary */}
          <aside className="lg:col-span-5 lg:sticky lg:top-24 pt-6 lg:pt-0 border-t lg:border-t-0 lg:border-l border-black/[0.08] lg:pl-10 space-y-5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-serif text-lg font-semibold text-[#1D1D1F]">Order Summary</h2>
              {lockedQuote && (
                <span className="font-mono text-[11px] text-[#6E6E73] tabular-nums">
                  {lockedQuote.quoteRef}
                </span>
              )}
            </div>

            <div className="divide-y divide-black/[0.06]">
              {enrichedItems.map(({ item, book, edition }) => {
                const lockedLine = lockedQuote?.items.find(
                  (q) => q.bookId === book.id && q.format === item.format
                );
                return (
                  <div key={item.id} className="py-3 flex items-center gap-3">
                    <div className="w-11 aspect-[3/4] bg-[#F5F5F7] rounded-lg overflow-hidden shrink-0">
                      <BookImage
                        src={book.coverImage}
                        alt={book.title}
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="font-serif text-sm font-semibold text-[#1D1D1F] truncate">
                        {book.title}
                      </p>
                      <p className="text-xs text-[#6E6E73] tabular-nums">
                        {edition.label} · {edition.fileSize} · {formatKES(edition.kesPrice)}
                      </p>
                    </div>
                    <span className="text-sm font-medium text-[#1D1D1F] tabular-nums">
                      {lockedLine
                        ? formatCurrency(lockedLine.unitAmount, displayCurrency)
                        : formatBookAmount(edition.kesPrice)}
                    </span>
                  </div>
                );
              })}
            </div>

            <div className="pt-3 border-t border-black/[0.08] space-y-2 text-sm">
              <div className="flex justify-between text-[#515154]">
                <span>Canonical Catalog Total (KES)</span>
                <span className="tabular-nums font-medium">{formatKES(displayBaseKes)}</span>
              </div>
              {lockedQuote && displayCurrency !== 'KES' && (
                <div className="flex justify-between text-xs text-[#6E6E73]">
                  <span>Locked Exchange Rate</span>
                  <span className="font-mono tabular-nums">
                    1 KES = {lockedQuote.exchangeRate.toFixed(6)} {displayCurrency}
                  </span>
                </div>
              )}
              <div className="flex justify-between text-[#515154]">
                <span>Delivery</span>
                <span>Instant Verified Download</span>
              </div>
              <div className="flex justify-between pt-2.5 border-t border-black/[0.08] text-base font-semibold text-[#1D1D1F]">
                <span>Total ({displayCurrency})</span>
                <span className="tabular-nums">
                  {formatCurrency(displayTotal, displayCurrency)}
                </span>
              </div>
            </div>

            {activeStep.id === 'payment' ? (
              <button
                type="submit"
                disabled={paymentInFlight || quoteLoading || isQuoteExpired}
                className="w-full py-3.5 px-5 liquid-cta-blue text-sm font-medium rounded-xl disabled:opacity-60 cursor-pointer flex items-center justify-center gap-2 tabular-nums"
              >
                <Lock className="w-4 h-4" />
                <span>
                  {mpesaPollingTxRef
                    ? 'Awaiting M-Pesa PIN...'
                    : submitting
                      ? 'Processing...'
                      : isQuoteExpired
                        ? 'Quote Expired — Refresh Above'
                        : paymentMethod === 'mpesa'
                          ? `Send M-Pesa Prompt (${formatKES(displayBaseKes)})`
                          : `Pay ${formatCurrency(displayTotal, displayCurrency)} by Card`}
                </span>
              </button>
            ) : (
              <button
                type="button"
                disabled={quoteLoading}
                onClick={() => void handleContinueToPayment()}
                className="w-full py-3.5 px-5 liquid-cta-blue text-sm font-medium rounded-xl disabled:opacity-60 cursor-pointer"
              >
                {quoteLoading ? 'Locking Quote...' : 'Continue to Payment'}
              </button>
            )}
          </aside>
        </form>
      )}
    </div>
  );
}
