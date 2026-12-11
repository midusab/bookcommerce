import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ChevronRight, FileText, Headphones, Lock, Scale, ShieldCheck } from 'lucide-react';
import { convertKesWithRates, formatCurrency, formatKES, getBookById } from '../../data/books';
import { useStore } from '../../context/StoreContext';
import type {
  CurrencyCode,
  CurrencyQuoteDto,
  ServerOrderDto,
  ServerPaymentDto,
} from '../../types/bookstore';
import { launchFlutterwaveInline, loadFlutterwaveInlineScript } from '../../utils/flutterwave';
import { getDefaultPaymentMethod } from '../../utils/geolocation';
import {
  getAudioSubscriptionPlan,
  PDF_EXPORT_FEE_KES,
  type AudioPlanId,
} from '../../utils/pricingEngine';
import {
  validateCustomerName,
  validateEmail,
  validateKenyanPhone,
} from '../../utils/validation';
import { LegalPolicyModal } from '../LegalPolicyModal';
import { CheckoutError, type CheckoutErrorState } from './CheckoutError';
import { CheckoutSuccess } from './CheckoutSuccess';
import { CurrencySelector } from './CurrencySelector';
import { FlutterwaveCheckout } from './FlutterwaveCheckout';
import { MpesaCheckout } from './MpesaCheckout';
import { OrderSummary } from './OrderSummary';
import { PaymentMethodSelector, type ActiveCheckoutMethod } from './PaymentMethodSelector';
import { PaymentStatus, type PaymentLiveStage } from './PaymentStatus';

interface CheckoutPageProps {
  onBack: () => void;
  onOpenCart: () => void;
  onOrderComplete: () => void;
  onUpgradePdfExport?: (bookId: string) => void;
  onSubscribeAudioPass?: (planId: AudioPlanId) => void;
}

function maskPhoneNumber(normalized254: string): string {
  if (normalized254.length < 6) return normalized254;
  return `+${normalized254.slice(0, 3)} ••• ••${normalized254.slice(-2)}`;
}

function sanitizePaymentErrorMessage(raw: string | undefined, fallback: string): string {
  if (!raw) return fallback;
  if (/MPESA_|FLW_|Daraja|Settings\s*->|HTTP\s*\d{3}|ECONN|JSON|SQL|stack|token|secret|credentials/i.test(raw)) {
    return fallback;
  }
  return raw;
}

export function CheckoutPage({
  onBack,
  onOpenCart,
  onOrderComplete,
  onUpgradePdfExport,
  onSubscribeAudioPass,
}: CheckoutPageProps) {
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
    fxRates,
    roundingStep,
    gatewayConfig,
    createCheckoutQuote,
    initiateMpesaCheckout,
    initiateFlutterwaveCheckout,
    verifyFlutterwaveCheckout,
    pollPaymentStatus,
    clearCartAfterOrder,
    refreshServerOrders,
    formatBookAmount,
    getAlgorithmicPriceForBook,
    policyAccepted,
    policyAcceptedAt,
    acceptLegalPolicy,
    pdfExportUpgradeBookId,
    setPdfExportUpgradeBookId,
    audioSubscriptionPlanId,
    setAudioSubscriptionPlanId,
    showToast,
  } = useStore();

  const [includePdfExport, setIncludePdfExport] = useState(false);
  const [legalModalOpen, setLegalModalOpen] = useState(false);
  const [acceptingPolicy, setAcceptingPolicy] = useState(false);
  const isAudioSubMode = Boolean(audioSubscriptionPlanId);
  const activeAudioPlan = audioSubscriptionPlanId
    ? getAudioSubscriptionPlan(audioSubscriptionPlanId)
    : undefined;
  const isPdfUpgradeMode = Boolean(pdfExportUpgradeBookId) && !isAudioSubMode;
  const upgradeBook = pdfExportUpgradeBookId ? getBookById(pdfExportUpgradeBookId) : undefined;
  const isSpecialCheckout = isAudioSubMode || isPdfUpgradeMode;

  // Customer info (minimal digital fields: full name & receipt email)
  const [customerName, setCustomerName] = useState(user?.displayName || '');
  const [customerEmail, setCustomerEmail] = useState(user?.email || '');
  const [fieldErrors, setFieldErrors] = useState<{
    name?: string;
    email?: string;
    phone?: string;
  }>({});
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

  // Payment method selection (country-aware default)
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

  // Backend-locked quote state
  const [lockedQuote, setLockedQuote] = useState<CurrencyQuoteDto | null>(null);
  const [quoteLoading, setQuoteLoading] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());

  // Payment & lifecycle state
  const [mpesaPhone, setMpesaPhone] = useState('');
  const [processingMode, setProcessingMode] = useState<'idle' | 'processing' | 'awaiting_mpesa'>(
    'idle'
  );
  const [paymentStage, setPaymentStage] = useState<PaymentLiveStage>('initiating');
  const [processingDetail, setProcessingDetail] = useState<string | null>(null);
  const [activeTxRef, setActiveTxRef] = useState<string | null>(null);
  const [activeOrderNumber, setActiveOrderNumber] = useState<string | undefined>(undefined);
  const [maskedMpesaPhone, setMaskedMpesaPhone] = useState<string | undefined>(undefined);
  const [checkingTxStatus, setCheckingTxStatus] = useState(false);
  const [checkoutError, setCheckoutError] = useState<CheckoutErrorState | null>(null);
  const [completedReceipt, setCompletedReceipt] = useState<{
    order: ServerOrderDto;
    payment: ServerPaymentDto | null;
  } | null>(null);

  const submissionLockRef = useRef(false);
  const pollTimerRef = useRef<number | null>(null);
  const pollStartedAtRef = useRef<number>(0);

  const paymentInFlight = processingMode !== 'idle';

  // Live 1s clock for locked quote countdown
  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  // Preload Flutterwave script in background so Card checkout opens with zero delay
  useEffect(() => {
    if (gatewayConfig?.flutterwaveConfigured) {
      void loadFlutterwaveInlineScript().catch(() => {});
    }
  }, [gatewayConfig?.flutterwaveConfigured]);

  // Cleanup M-Pesa polling on unmount
  useEffect(() => {
    return () => {
      if (pollTimerRef.current !== null) {
        window.clearInterval(pollTimerRef.current);
        pollTimerRef.current = null;
      }
    };
  }, []);

  const quoteRemainingMs = lockedQuote ? Math.max(0, lockedQuote.expiresAtMs - nowMs) : 0;
  const isQuoteExpired = Boolean(lockedQuote && quoteRemainingMs <= 0);

  const pricingMultiplier = visitorLocation.pricingMultiplier || 1;

  const baseCartKes = useMemo(
    () =>
      cart.reduce((sum, item) => {
        const book = getBookById(item.bookId);
        if (!book) return sum;
        const pricing = getAlgorithmicPriceForBook(book, item.format);
        const itemKes = pricing.finalKesPrice + (includePdfExport ? PDF_EXPORT_FEE_KES : 0);
        return sum + Math.max(1, Math.round(itemKes * pricingMultiplier));
      }, 0),
    [cart, getAlgorithmicPriceForBook, includePdfExport, pricingMultiplier]
  );

  // Preview estimates for CurrencySelector options only (authoritative checkout total comes exclusively from lockedQuote)
  const currencyPreviewAmounts = useMemo(() => {
    const map: Partial<Record<CurrencyCode, number>> = {};
    for (const code of merchantCurrencies) {
      if (isAudioSubMode && activeAudioPlan) {
        const regionalKes = Math.max(1, Math.round(activeAudioPlan.kesPrice * pricingMultiplier));
        map[code] =
          code === 'KES'
            ? regionalKes
            : convertKesWithRates(regionalKes, code, fxRates, roundingStep);
        continue;
      }
      if (isPdfUpgradeMode) {
        const regionalKes = Math.max(1, Math.round(PDF_EXPORT_FEE_KES * pricingMultiplier));
        map[code] =
          code === 'KES'
            ? regionalKes
            : convertKesWithRates(regionalKes, code, fxRates, roundingStep);
        continue;
      }
      if (code === 'KES') {
        map.KES = baseCartKes;
      } else {
        const sum = cart.reduce((acc, item) => {
          const book = getBookById(item.bookId);
          if (!book) return acc;
          const pricing = getAlgorithmicPriceForBook(book, item.format);
          const itemKes = pricing.finalKesPrice + (includePdfExport ? PDF_EXPORT_FEE_KES : 0);
          const regionalKes = Math.max(1, Math.round(itemKes * pricingMultiplier));
          return acc + convertKesWithRates(regionalKes, code, fxRates, roundingStep);
        }, 0);
        map[code] = Math.round(sum * 100) / 100;
      }
    }
    return map;
  }, [
    cart,
    baseCartKes,
    merchantCurrencies,
    fxRates,
    roundingStep,
    getAlgorithmicPriceForBook,
    includePdfExport,
    pricingMultiplier,
    isAudioSubMode,
    activeAudioPlan,
    isPdfUpgradeMode,
  ]);

  const cartFingerprint = useMemo(
    () =>
      cart
        .map((c) => `${c.bookId}:${c.format}`)
        .sort()
        .join('|'),
    [cart]
  );

  const lockQuote = useCallback(
    async (
      currencyOverride?: CurrencyCode,
      includeExportOverride?: boolean
    ): Promise<CurrencyQuoteDto | null> => {
      if (!user || (!isSpecialCheckout && cart.length === 0)) return null;
      setQuoteLoading(true);
      try {
        const quote = await createCheckoutQuote(currencyOverride, {
          includePdfExport: includeExportOverride ?? includePdfExport,
          pdfExportUpgradeBookId,
          audioSubscriptionPlanId,
        });
        setLockedQuote(quote);
        return quote;
      } catch (err) {
        setCheckoutError({
          kind: 'network',
          title: 'Unable to fetch payment quote',
          message:
            err instanceof Error
              ? err.message
              : 'Could not reach the pricing server. Please check your connection and try again.',
        });
        return null;
      } finally {
        setQuoteLoading(false);
      }
    },
    [
      user,
      isSpecialCheckout,
      cart.length,
      createCheckoutQuote,
      includePdfExport,
      pdfExportUpgradeBookId,
      audioSubscriptionPlanId,
    ]
  );

  // Automatically lock an authoritative backend quote on checkout entry & cart updates
  useEffect(() => {
    if (!user || (!isSpecialCheckout && cart.length === 0) || paymentInFlight || completedReceipt)
      return;
    const effectiveCurrency: CurrencyCode =
      paymentMethod === 'mpesa' ? 'KES' : selectedCurrency;
    if (paymentMethod === 'mpesa' && selectedCurrency !== 'KES') {
      setSelectedCurrency('KES');
    }
    void lockQuote(effectiveCurrency, includePdfExport);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    user?.uid,
    cartFingerprint,
    includePdfExport,
    pdfExportUpgradeBookId,
    audioSubscriptionPlanId,
    visitorLocation.countryCode,
  ]);

  // Real-time M-Pesa status stream (SSE) + lightweight fallback poll
  useEffect(() => {
    if (processingMode !== 'awaiting_mpesa' || !activeTxRef) return;

    let active = true;
    let eventSource: EventSource | null = null;
    pollStartedAtRef.current = Date.now();

    const stopAll = () => {
      active = false;
      if (eventSource) {
        eventSource.close();
        eventSource = null;
      }
      if (pollTimerRef.current !== null) {
        window.clearInterval(pollTimerRef.current);
        pollTimerRef.current = null;
      }
    };

    const handleStatusPayload = (result: {
      order?: { status?: string; orderNumber?: string; accessCode?: string | null } | null;
      payment?: { statusReason?: string | null } | null;
    }) => {
      if (!active) return;
      const orderStatus = result.order?.status;

      if (orderStatus === 'PAID' && result.order) {
        stopAll();
        submissionLockRef.current = false;
        setProcessingMode('idle');
        setProcessingDetail(null);
        setActiveTxRef(null);
        setCheckoutError(null);
        if (!isSpecialCheckout) {
          void clearCartAfterOrder();
        }
        setPdfExportUpgradeBookId(null);
        setAudioSubscriptionPlanId(null);
        void refreshServerOrders();
        setCompletedReceipt({
          order: result.order as NonNullable<typeof completedReceipt>['order'],
          payment: (result.payment || null) as NonNullable<typeof completedReceipt>['payment'],
        });
        window.scrollTo({ top: 0, behavior: 'smooth' });
        showToast(
          `Payment successful! ${result.order.orderNumber || ''} confirmed — ready to read in MeLibrary.`
        );
        return;
      }

      if (orderStatus === 'CANCELLED') {
        stopAll();
        submissionLockRef.current = false;
        setProcessingMode('idle');
        setProcessingDetail(null);
        setActiveTxRef(null);
        showToast('M-Pesa payment was cancelled.');
        setCheckoutError({
          kind: 'cancelled',
          title: 'Payment cancelled',
          message:
            'You cancelled the M-Pesa prompt on your phone. No order was saved — you can try again anytime.',
        });
        return;
      }

      if (orderStatus === 'FAILED') {
        stopAll();
        submissionLockRef.current = false;
        setProcessingMode('idle');
        setProcessingDetail(null);
        setActiveTxRef(null);
        setCheckoutError({
          kind: 'failed',
          title: 'M-Pesa payment was not completed',
          message:
            result.payment?.statusReason ||
            'The transaction could not be completed. Confirm your M-Pesa PIN and balance, then try again.',
        });
      }
    };

    const poll = async () => {
      if (!active) return;
      try {
        const result = await pollPaymentStatus(activeTxRef);
        handleStatusPayload(result);
        if (active && Date.now() - pollStartedAtRef.current > 120_000) {
          stopAll();
          submissionLockRef.current = false;
          setProcessingMode('idle');
          setProcessingDetail(null);
          setCheckoutError({
            kind: 'network',
            title: 'Confirmation taking longer than usual',
            message:
              'If you already entered your M-Pesa PIN on your handset, check your transaction status before starting another payment.',
            txRef: activeTxRef,
          });
        }
      } catch {
        // Keep waiting through brief transient network hiccups
      }
    };

    // Open real-time SSE stream immediately
    void (async () => {
      if (!user || typeof EventSource === 'undefined') return;
      try {
        const idToken = await user.getIdToken();
        if (!active) return;
        eventSource = new EventSource(
          `/api/payments/${encodeURIComponent(activeTxRef)}/stream?token=${encodeURIComponent(idToken)}`
        );
        eventSource.onmessage = (event) => {
          try {
            const parsed = JSON.parse(event.data);
            handleStatusPayload(parsed);
          } catch {
            // Ignore malformed heartbeat/event
          }
        };
      } catch {
        // Fallback poll handles updates if SSE cannot connect
      }
    })();

    const firstPollTimer = window.setTimeout(() => {
      void poll();
    }, 1500);
    pollTimerRef.current = window.setInterval(() => {
      void poll();
    }, 2000);

    return () => {
      window.clearTimeout(firstPollTimer);
      stopAll();
    };
  }, [
    processingMode,
    activeTxRef,
    user,
    pollPaymentStatus,
    clearCartAfterOrder,
    refreshServerOrders,
    isSpecialCheckout,
    setPdfExportUpgradeBookId,
    setAudioSubscriptionPlanId,
    showToast,
  ]);

  const handleManualCheckStatus = async (txRefToCheck: string) => {
    setCheckingTxStatus(true);
    try {
      const res = await pollPaymentStatus(txRefToCheck);
      if (res.order?.status === 'PAID') {
        submissionLockRef.current = false;
        setProcessingMode('idle');
        setProcessingDetail(null);
        setActiveTxRef(null);
        setCheckoutError(null);
        if (!isSpecialCheckout) {
          void clearCartAfterOrder();
        }
        setPdfExportUpgradeBookId(null);
        setAudioSubscriptionPlanId(null);
        void refreshServerOrders();
        setCompletedReceipt({ order: res.order, payment: res.payment });
        window.scrollTo({ top: 0, behavior: 'smooth' });
        showToast(`Payment confirmed for ${res.order.orderNumber}`);
        return;
      }
      if (res.order?.status === 'CANCELLED') {
        submissionLockRef.current = false;
        setProcessingMode('idle');
        setProcessingDetail(null);
        setActiveTxRef(null);
        setCheckoutError({
          kind: 'cancelled',
          title: 'Payment cancelled',
          message: 'This payment was cancelled. No charge was completed.',
        });
        return;
      }
      if (res.order?.status === 'FAILED') {
        submissionLockRef.current = false;
        setProcessingMode('idle');
        setProcessingDetail(null);
        setActiveTxRef(null);
        setCheckoutError({
          kind: 'failed',
          title: 'Payment declined',
          message: res.payment?.statusReason || 'The provider could not complete this payment.',
        });
        return;
      }

      setCheckoutError({
        kind: 'network',
        title: 'Still awaiting provider confirmation',
        message:
          'We have not received final confirmation yet. Wait a few seconds and check status again, or check My Library.',
        txRef: txRefToCheck,
      });
    } catch (err) {
      setCheckoutError({
        kind: 'network',
        title: 'Network interruption while verifying',
        message:
          err instanceof Error
            ? err.message
            : 'Unable to reach the verification server. Please check your connection and try again.',
        txRef: txRefToCheck,
      });
    } finally {
      setCheckingTxStatus(false);
    }
  };

  const handleCurrencyChange = async (nextCurrency: CurrencyCode) => {
    if (paymentInFlight || submissionLockRef.current) return;
    setCheckoutError(null);
    setSelectedCurrency(nextCurrency);
    if (nextCurrency !== 'KES' && paymentMethod === 'mpesa') {
      setPaymentMethod('flutterwave_card');
    }
    await lockQuote(nextCurrency);
  };

  const handlePaymentMethodChange = async (method: ActiveCheckoutMethod) => {
    if (paymentInFlight || submissionLockRef.current) return;
    setCheckoutError(null);
    setPaymentMethod(method);
    if (method === 'mpesa' && (selectedCurrency !== 'KES' || lockedQuote?.paymentCurrency !== 'KES')) {
      setSelectedCurrency('KES');
      await lockQuote('KES');
    }
  };

  const validateCustomerFields = (): { name: string; email: string } | null => {
    const nameCheck = validateCustomerName(customerName || user?.displayName || '');
    const emailCheck = validateEmail(customerEmail || user?.email || '');
    if (!nameCheck.valid || !emailCheck.valid) {
      setFieldErrors((prev) => ({
        ...prev,
        name: nameCheck.error || undefined,
        email: emailCheck.error || undefined,
      }));
      setCheckoutError({
        kind: 'failed',
        title: !nameCheck.valid ? 'Full name required' : 'Valid receipt email required',
        message:
          nameCheck.error ||
          emailCheck.error ||
          'Please check your customer information before continuing.',
      });
      return null;
    }
    setFieldErrors((prev) => ({ ...prev, name: undefined, email: undefined }));
    return { name: nameCheck.value, email: emailCheck.value };
  };

  const handleExpiredQuoteFlow = async (
    targetCurrency: CurrencyCode,
    previousAmount?: number
  ) => {
    const refreshed = await lockQuote(targetCurrency);
    if (!refreshed) return;
    setCheckoutError({
      kind: 'expired_quote',
      title: 'Exchange-rate quote refreshed',
      message:
        'Your 15-minute checkout quote expired before payment began. Please review and confirm the updated amount below before paying.',
      previousAmount,
      updatedAmount: refreshed.convertedAmount,
      currency: refreshed.paymentCurrency,
    });
  };

  const handleInitiatePayment = async () => {
    if (submissionLockRef.current || paymentInFlight) return;
    setCheckoutError(null);

    if (!user) {
      setCheckoutError({
        kind: 'failed',
        title: 'Sign in required',
        message: 'Please sign in with Google to lock your price quote and complete checkout.',
      });
      return;
    }

    // Prevent opening a second parallel session if an unconfirmed txRef exists from a network drop
    if (activeTxRef) {
      setCheckoutError({
        kind: 'network',
        title: 'Previous payment check required',
        message:
          'You have a recent payment attempt waiting for verification. Check its transaction status first to avoid duplicate charges.',
        txRef: activeTxRef,
      });
      return;
    }

    const contact = validateCustomerFields();
    if (!contact) return;

    if (!policyAccepted) {
      setCheckoutError({
        kind: 'failed',
        title: 'Legal & Reading Policy acceptance required',
        message:
          'Please review and accept the MeLibrary Legal Policy & Digital Reading License below before paying.',
      });
      setLegalModalOpen(true);
      return;
    }

    const targetCurrency: CurrencyCode = paymentMethod === 'mpesa' ? 'KES' : selectedCurrency;
    const activeQuote = lockedQuote;

    if (
      !activeQuote ||
      activeQuote.paymentCurrency !== targetCurrency ||
      activeQuote.expiresAtMs <= Date.now()
    ) {
      await handleExpiredQuoteFlow(targetCurrency, activeQuote?.convertedAmount);
      return;
    }

    if (paymentMethod === 'mpesa') {
      const phoneCheck = validateKenyanPhone(mpesaPhone);
      if (!phoneCheck.valid || !phoneCheck.value) {
        setFieldErrors((prev) => ({
          ...prev,
          phone: phoneCheck.error || 'Please enter a valid Safaricom M-Pesa phone number.',
        }));
        setCheckoutError({
          kind: 'failed',
          title: 'Invalid Kenyan phone number',
          message:
            phoneCheck.error ||
            'Please enter a valid Safaricom M-Pesa phone number (e.g. +254 712 345 678 or 0712 345 678).',
        });
        return;
      }
      setFieldErrors((prev) => ({ ...prev, phone: undefined }));
      const normalized = phoneCheck.value;

      submissionLockRef.current = true;
      setPaymentStage('initiating');
      setProcessingMode('processing');
      setProcessingDetail(`Sending Safaricom STK Push for ${formatKES(activeQuote.baseAmountKes)}...`);
      setMaskedMpesaPhone(maskPhoneNumber(normalized));

      try {
        const res = await initiateMpesaCheckout({
          quoteId: activeQuote.id,
          customerName: contact.name,
          customerEmail: contact.email,
          phoneNumber: normalized,
          countryCode: visitorLocation.countryCode,
          policyAccepted: true,
        });
        setActiveOrderNumber(res.order.orderNumber);
        setActiveTxRef(res.payment.transactionRef);
        setProcessingDetail(res.stkPrompt.customerMessage);
        setPaymentStage('awaiting_pin');
        setProcessingMode('awaiting_mpesa');
      } catch (err) {
        submissionLockRef.current = false;
        setProcessingMode('idle');
        setProcessingDetail(null);

        const code = (err as Error & { code?: string })?.code;
        if (code === 'QUOTE_EXPIRED') {
          await handleExpiredQuoteFlow('KES', activeQuote.convertedAmount);
          return;
        }
        const isNetworkFailure = err instanceof TypeError;
        setCheckoutError({
          kind: isNetworkFailure ? 'network' : 'failed',
          title: isNetworkFailure ? 'Connection interrupted' : 'Unable to send M-Pesa prompt',
          message: sanitizePaymentErrorMessage(
            err instanceof Error ? err.message : undefined,
            'M-Pesa is temporarily unavailable. Please try again shortly or pay with card.'
          ),
        });
      }
      return;
    }

    // International Card via Flutterwave Inline v3
    submissionLockRef.current = true;
    setPaymentStage('initiating');
    setProcessingMode('processing');
    setProcessingDetail('Preparing secure card checkout...');

    let initiatedTxRef: string | null = null;
    try {
      const init = await initiateFlutterwaveCheckout({
        quoteId: activeQuote.id,
        customerName: contact.name,
        customerEmail: contact.email,
        countryCode: visitorLocation.countryCode,
        policyAccepted: true,
      });

      initiatedTxRef = init.payment.transactionRef;
      setActiveOrderNumber(init.order.orderNumber);
      setActiveTxRef(initiatedTxRef);
      setPaymentStage('authorizing_card');
      setProcessingDetail('Complete your card details in the secure Flutterwave window...');

      const modalResult = await launchFlutterwaveInline(init.flutterwaveConfig);

      if (modalResult.status === 'cancelled' || !modalResult.transactionId) {
        submissionLockRef.current = false;
        setProcessingMode('idle');
        setProcessingDetail(null);
        setActiveTxRef(null);
        setCheckoutError({
          kind: 'cancelled',
          title: 'Card checkout cancelled',
          message:
            'You closed the payment window before completing your card payment. Your bag and details are still saved.',
        });
        return;
      }

      setPaymentStage('verifying');
      setProcessingDetail('Verifying payment with Flutterwave...');
      const verification = await verifyFlutterwaveCheckout({
        transactionId: modalResult.transactionId,
        txRef: modalResult.txRef || initiatedTxRef,
      });

      if (verification.verified && verification.order?.status === 'PAID') {
        submissionLockRef.current = false;
        setProcessingMode('idle');
        setProcessingDetail(null);
        setActiveTxRef(null);
        setCheckoutError(null);
        setCompletedReceipt({
          order: verification.order,
          payment: verification.payment ?? null,
        });
        showToast(`Payment verified for ${verification.order.orderNumber}`);
        return;
      }

      submissionLockRef.current = false;
      setProcessingMode('idle');
      setProcessingDetail(null);
      setActiveTxRef(null);
      setCheckoutError({
        kind: 'failed',
        title: 'Card payment not verified',
        message:
          verification.error ||
          'Flutterwave did not confirm this transaction. Please review your card details or try again.',
      });
    } catch (err) {
      submissionLockRef.current = false;
      setProcessingMode('idle');
      setProcessingDetail(null);

      const code = (err as Error & { code?: string })?.code;
      if (code === 'QUOTE_EXPIRED') {
        setActiveTxRef(null);
        await handleExpiredQuoteFlow(targetCurrency, activeQuote.convertedAmount);
        return;
      }

      const isNetworkOrPostInit = Boolean(initiatedTxRef) || err instanceof TypeError;
      if (!isNetworkOrPostInit) {
        setActiveTxRef(null);
      }
      setCheckoutError({
        kind: isNetworkOrPostInit ? 'network' : 'failed',
        title: isNetworkOrPostInit ? 'Verification interrupted' : 'Card checkout failed',
        message:
          err instanceof Error
            ? err.message
            : 'Unable to complete Flutterwave checkout right now.',
        txRef: initiatedTxRef,
      });
    }
  };

  // Empty cart fallback (only when there is no completed receipt, audio pass, or PDF upgrade to display)
  if (!completedReceipt && !isSpecialCheckout && cart.length === 0) {
    return (
      <div className="w-full px-4 sm:px-6 lg:px-10 py-16">
        <div className="max-w-md mx-auto text-center space-y-4">
          <h1 className="font-serif text-2xl sm:text-3xl font-semibold text-[#1D1D1F]">
            Your reading bag is empty
          </h1>
          <p className="text-sm text-[#515154]">
            Choose a PDF or EPUB edition from the catalog to proceed with checkout.
          </p>
          <button
            type="button"
            onClick={onBack}
            className="min-h-[44px] px-6 py-2.5 liquid-cta-blue text-sm font-medium rounded-xl cursor-pointer"
          >
            Browse catalog
          </button>
        </div>
      </div>
    );
  }

  const displayCurrency: CurrencyCode =
    paymentMethod === 'mpesa' ? 'KES' : lockedQuote?.paymentCurrency || selectedCurrency;
  const activeQuoteMatches = Boolean(
    lockedQuote && lockedQuote.paymentCurrency === displayCurrency
  );
  const mobileBarAmount =
    activeQuoteMatches && lockedQuote
      ? paymentMethod === 'mpesa'
        ? formatKES(lockedQuote.baseAmountKes)
        : formatCurrency(lockedQuote.convertedAmount, displayCurrency)
      : displayCurrency;

  const hasValidDetails =
    Boolean(user) &&
    customerName.trim().length >= 2 &&
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(customerEmail.trim());
  // 4 live stages: 1 Details -> 2 Payment -> 3 Verifying -> 4 Complete (Success)
  const currentCheckoutStep = completedReceipt
    ? 4
    : paymentInFlight
      ? 3
      : hasValidDetails
        ? 2
        : 1;

  const verifyingStepLabel = completedReceipt
    ? 'Verified'
    : processingMode === 'awaiting_mpesa'
      ? 'Confirm PIN'
      : paymentInFlight
        ? paymentStage === 'authorizing_card'
          ? 'Authorizing'
          : paymentStage === 'verifying'
            ? 'Verifying'
            : paymentMethod === 'mpesa'
              ? 'Sending Prompt'
              : 'Connecting'
        : 'Verify';

  return (
    <div className="w-full px-4 sm:px-6 lg:px-10 py-8 md:py-12 pb-28 lg:pb-14">
      <div className="max-w-6xl mx-auto space-y-8">
        {/* Minimal Brand & Live Process Breadcrumb Header */}
        <header className="pb-5 border-b border-black/[0.08] flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div className="space-y-1.5">
            <nav aria-label="Breadcrumb" className="flex items-center flex-wrap gap-1.5 text-xs text-[#6E6E73]">
              <button
                type="button"
                disabled={paymentInFlight}
                onClick={onBack}
                className="hover:text-[#1D1D1F] transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
              >
                Catalog
              </button>
              <ChevronRight className="w-3.5 h-3.5 text-[#86868B]" aria-hidden="true" />
              <button
                type="button"
                disabled={paymentInFlight || Boolean(completedReceipt)}
                onClick={onOpenCart}
                className="hover:text-[#1D1D1F] transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
              >
                Bag
              </button>
              <ChevronRight className="w-3.5 h-3.5 text-[#86868B]" aria-hidden="true" />
              <span
                className={
                  currentCheckoutStep === 1
                    ? 'text-[#1873CC] font-semibold'
                    : 'text-[#15803D] font-medium'
                }
              >
                Details
              </span>
              <ChevronRight className="w-3.5 h-3.5 text-[#86868B]" aria-hidden="true" />
              <span
                className={
                  currentCheckoutStep === 2
                    ? 'text-[#1873CC] font-semibold'
                    : currentCheckoutStep > 2
                      ? 'text-[#15803D] font-medium'
                      : 'text-[#86868B]'
                }
              >
                Payment
              </span>
              <ChevronRight className="w-3.5 h-3.5 text-[#86868B]" aria-hidden="true" />
              <span
                className={
                  currentCheckoutStep === 3
                    ? 'text-[#1873CC] font-semibold'
                    : currentCheckoutStep > 3
                      ? 'text-[#15803D] font-medium'
                      : 'text-[#86868B]'
                }
              >
                {verifyingStepLabel}
              </span>
              <ChevronRight className="w-3.5 h-3.5 text-[#86868B]" aria-hidden="true" />
              <span
                aria-current={completedReceipt ? 'page' : undefined}
                className={completedReceipt ? 'text-[#15803D] font-semibold' : 'text-[#86868B]'}
              >
                {completedReceipt ? 'Payment Successful' : 'Success'}
              </span>
            </nav>

            <h1 className="font-serif text-2xl sm:text-3xl font-semibold text-[#1D1D1F]">
              {completedReceipt
                ? 'Order Confirmed'
                : paymentInFlight
                  ? 'Completing Your Payment'
                  : 'MeLibrary Checkout'}
            </h1>
          </div>

          <p className="inline-flex items-center gap-1.5 text-xs text-[#6E6E73]">
            <Lock className="w-3.5 h-3.5 text-[#1873CC] shrink-0" aria-hidden="true" />
            <span>Encrypted payment processing · Instant digital delivery</span>
          </p>
        </header>

        {/* Live 4-Step Payment Process Breadcrumb Stepper (visible through success) */}
        {(() => {
          const steps = [
            { num: 1, label: 'Details' },
            { num: 2, label: 'Payment' },
            { num: 3, label: verifyingStepLabel },
            { num: 4, label: completedReceipt ? 'Access Ready' : 'Success' },
          ];
          return (
            <nav aria-label="Checkout progress" className="flex items-center gap-1.5 sm:gap-3 overflow-x-auto no-scrollbar pb-1">
              {steps.map((s, idx) => {
                const done = currentCheckoutStep > s.num || completedReceipt !== null;
                const active = currentCheckoutStep === s.num && !done;
                const canClick =
                  Boolean(user) &&
                  (s.num === 1
                    ? !paymentInFlight && !completedReceipt
                    : s.num === 2
                      ? !paymentInFlight && !completedReceipt
                      : s.num === 3
                        ? Boolean(activeTxRef) && !completedReceipt
                        : Boolean(completedReceipt));

                const handleStepClick = () => {
                  if (!user) return;
                  if (s.num === 1) {
                    if (paymentInFlight || completedReceipt) return;
                    const el = document.getElementById('checkout-full-name');
                    el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                    el?.focus();
                    return;
                  }
                  if (s.num === 2) {
                    if (paymentInFlight || completedReceipt) return;
                    if (!hasValidDetails) {
                      validateCustomerFields();
                      document.getElementById('checkout-full-name')?.focus();
                      return;
                    }
                    const target =
                      document.getElementById('mpesa-phone-input') ||
                      document.getElementById('checkout-payment-section');
                    target?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                    if (target instanceof HTMLInputElement) {
                      target.focus();
                    }
                    return;
                  }
                  if (s.num === 3 && activeTxRef && !completedReceipt) {
                    void handleManualCheckStatus(activeTxRef);
                    return;
                  }
                  if (s.num === 4 && completedReceipt) {
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }
                };

                return (
                  <div
                    key={s.num}
                    className={`flex items-center gap-1.5 sm:gap-3 min-w-0 ${
                      idx < steps.length - 1 ? 'flex-1' : 'shrink-0'
                    }`}
                  >
                    <button
                      type="button"
                      disabled={!canClick}
                      onClick={handleStepClick}
                      aria-current={active ? 'step' : undefined}
                      className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-medium whitespace-nowrap transition-all ${
                        canClick ? 'cursor-pointer hover:opacity-85' : 'cursor-default'
                      } ${
                        done
                          ? 'bg-[#E8F8EE] text-[#15803D] border border-[#16A34A]/30'
                          : active
                            ? 'bg-[#EAF4FF] text-[#1873CC] border border-[#1E90FF]/35 font-semibold shadow-xs'
                            : 'bg-[#F5F5F7] text-[#6E6E73] border border-black/[0.06]'
                      }`}
                    >
                      <span
                        className={`w-5 h-5 rounded-full text-[11px] font-semibold inline-flex items-center justify-center tabular-nums ${
                          done
                            ? 'bg-[#15803D] text-white'
                            : active
                              ? 'bg-[#1873CC] text-white'
                              : 'bg-white text-[#6E6E73]'
                        }`}
                      >
                        {done ? '✓' : s.num}
                      </span>
                      <span>{s.label}</span>
                      {active && paymentInFlight && s.num === 3 && (
                        <span className="w-1.5 h-1.5 rounded-full bg-[#1E90FF] animate-ping" aria-hidden="true" />
                      )}
                    </button>
                    {idx < steps.length - 1 && (
                      <div
                        aria-hidden="true"
                        className={`h-[2px] flex-1 min-w-[16px] rounded-full transition-colors ${
                          done ? 'bg-[#16A34A]/50' : active ? 'bg-[#1E90FF]/35' : 'bg-black/[0.08]'
                        }`}
                      />
                    )}
                  </div>
                );
              })}
            </nav>
          );
        })()}

        {completedReceipt ? (
          <CheckoutSuccess
            order={completedReceipt.order}
            payment={completedReceipt.payment}
            onViewLibrary={onOrderComplete}
            onContinueBrowsing={onBack}
            onUpgradePdfExport={(bookId) => {
              setCompletedReceipt(null);
              onUpgradePdfExport?.(bookId);
            }}
            onSubscribeAudioPass={(planId) => {
              setCompletedReceipt(null);
              onSubscribeAudioPass?.(planId);
            }}
          />
        ) : !user ? (
          <section className="max-w-lg py-6 space-y-4">
            <div className="flex items-center gap-2.5">
              <ShieldCheck className="w-5 h-5 text-[#1873CC]" aria-hidden="true" />
              <h2 className="font-serif text-xl font-semibold text-[#1D1D1F]">
                Sign in to lock your quote and pay
              </h2>
            </div>
            <p className="text-sm text-[#515154] leading-relaxed">
              Sign in with Google so MeLibrary can attach your verified receipt and unlock
              permanent EPUB and PDF downloads in your library.
            </p>
            <button
              type="button"
              disabled={authLoading}
              onClick={signInWithGoogle}
              className="min-h-[48px] w-full sm:w-auto px-6 py-3 liquid-cta-blue text-sm font-semibold rounded-xl disabled:opacity-60 cursor-pointer"
            >
              {authLoading ? 'Connecting...' : 'Continue with Google'}
            </button>
          </section>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start">
            {/* RIGHT ON DESKTOP / TOP COLLAPSIBLE ON MOBILE */}
            <div className="lg:col-span-5 lg:order-2">
              <OrderSummary
                cart={cart}
                lockedQuote={lockedQuote}
                displayCurrency={displayCurrency}
                quoteLoading={quoteLoading}
                quoteRemainingMs={quoteRemainingMs}
                isQuoteExpired={isQuoteExpired}
                paymentInFlight={paymentInFlight}
                audioPlan={activeAudioPlan}
                pdfUpgradeBookId={isPdfUpgradeMode ? pdfExportUpgradeBookId : null}
                onRefreshQuote={() => void lockQuote(displayCurrency)}
                onEditBag={onOpenCart}
              />
            </div>

            {/* LEFT SECTION: CUSTOMER, CURRENCY, PAYMENT METHOD, ACTIVE INTERFACE */}
            <div className="lg:col-span-7 lg:order-1 space-y-7">
              {/* States E / F / G / H Banner */}
              {checkoutError && (
                <CheckoutError
                  error={checkoutError}
                  checkingStatus={checkingTxStatus}
                  refreshingQuote={quoteLoading}
                  onRetry={() => {
                    setCheckoutError(null);
                    setActiveTxRef(null);
                  }}
                  onCheckTransactionStatus={(txRef) => void handleManualCheckStatus(txRef)}
                  onConfirmUpdatedQuote={() => {
                    setCheckoutError(null);
                  }}
                  onDismiss={() => setCheckoutError(null)}
                />
              )}

              {/* States B & C: Processing / Awaiting M-Pesa PIN */}
              {paymentInFlight ? (
                <PaymentStatus
                  mode={processingMode === 'awaiting_mpesa' ? 'awaiting_mpesa' : 'processing'}
                  paymentMethod={paymentMethod}
                  stage={paymentStage}
                  orderNumber={activeOrderNumber}
                  txRef={activeTxRef}
                  maskedPhone={maskedMpesaPhone}
                  amount={
                    lockedQuote
                      ? paymentMethod === 'mpesa'
                        ? lockedQuote.baseAmountKes
                        : lockedQuote.convertedAmount
                      : baseCartKes
                  }
                  currency={displayCurrency}
                  statusDetail={processingDetail}
                  checkingStatus={checkingTxStatus}
                  onCheckStatus={
                    activeTxRef ? () => void handleManualCheckStatus(activeTxRef) : undefined
                  }
                />
              ) : (
                <form
                  noValidate
                  onSubmit={(e) => {
                    e.preventDefault();
                    void handleInitiatePayment();
                  }}
                  className="space-y-7"
                >
                  {/* 1. Customer Information (Minimal Digital Intake) */}
                  <section aria-labelledby="checkout-customer-heading" className="space-y-3.5">
                    <h2
                      id="checkout-customer-heading"
                      className="font-serif text-lg font-semibold text-[#1D1D1F]"
                    >
                      Customer information
                    </h2>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label
                          htmlFor="checkout-full-name"
                          className="block text-xs font-medium text-[#515154] mb-1.5"
                        >
                          Full name
                        </label>
                        <input
                          id="checkout-full-name"
                          type="text"
                          autoComplete="name"
                          required
                          maxLength={120}
                          value={customerName}
                          onChange={(e) => {
                            setCustomerName(e.target.value);
                            if (fieldErrors.name) {
                              const check = validateCustomerName(e.target.value);
                              setFieldErrors((prev) => ({ ...prev, name: check.error || undefined }));
                            }
                          }}
                          onBlur={() => {
                            const check = validateCustomerName(customerName);
                            setFieldErrors((prev) => ({ ...prev, name: check.error || undefined }));
                          }}
                          aria-invalid={Boolean(fieldErrors.name)}
                          aria-describedby={fieldErrors.name ? 'checkout-name-error' : undefined}
                          className={`w-full min-h-[44px] px-3.5 py-2.5 liquid-glass-input rounded-xl text-sm ${
                            fieldErrors.name ? '!border-[#DC2626]' : ''
                          }`}
                        />
                        {fieldErrors.name && (
                          <p id="checkout-name-error" role="alert" className="text-xs text-[#DC2626] mt-1">
                            {fieldErrors.name}
                          </p>
                        )}
                      </div>

                      <div>
                        <label
                          htmlFor="checkout-receipt-email"
                          className="block text-xs font-medium text-[#515154] mb-1.5"
                        >
                          Receipt email
                        </label>
                        <input
                          id="checkout-receipt-email"
                          type="email"
                          inputMode="email"
                          autoComplete="email"
                          required
                          maxLength={254}
                          value={customerEmail}
                          onChange={(e) => {
                            setCustomerEmail(e.target.value);
                            if (fieldErrors.email) {
                              const check = validateEmail(e.target.value);
                              setFieldErrors((prev) => ({ ...prev, email: check.error || undefined }));
                            }
                          }}
                          onBlur={() => {
                            const check = validateEmail(customerEmail);
                            setFieldErrors((prev) => ({ ...prev, email: check.error || undefined }));
                          }}
                          aria-invalid={Boolean(fieldErrors.email)}
                          aria-describedby={fieldErrors.email ? 'checkout-email-error' : undefined}
                          className={`w-full min-h-[44px] px-3.5 py-2.5 liquid-glass-input rounded-xl text-sm ${
                            fieldErrors.email ? '!border-[#DC2626]' : ''
                          }`}
                        />
                        {fieldErrors.email && (
                          <p id="checkout-email-error" role="alert" className="text-xs text-[#DC2626] mt-1">
                            {fieldErrors.email}
                          </p>
                        )}
                      </div>
                    </div>
                  </section>

                  {/* 2. Searchable Currency Selector */}
                  <section aria-label="Currency selection" className="pt-5 border-t border-black/[0.08]">
                    <CurrencySelector
                      selectedCurrency={displayCurrency}
                      merchantCurrencies={merchantCurrencies}
                      detectedCountryName={visitorLocation.countryName}
                      fallbackNotice={lockedQuote?.fallbackNotice || currencyFallbackNotice}
                      lockedQuoteAmount={lockedQuote?.convertedAmount ?? null}
                      lockedQuoteCurrency={lockedQuote?.paymentCurrency ?? null}
                      previewAmounts={currencyPreviewAmounts}
                      disabled={quoteLoading || paymentInFlight}
                      onSelectCurrency={(code) => void handleCurrencyChange(code)}
                    />
                  </section>

                  {/* 3. Country-Aware Payment Method Selector */}
                  <section aria-label="Payment method selection" className="pt-5 border-t border-black/[0.08]">
                    <PaymentMethodSelector
                      countryCode={visitorLocation.countryCode}
                      mpesaRegionSupported={visitorLocation.mpesaSupported}
                      selectedCurrency={displayCurrency}
                      paymentMethod={paymentMethod}
                      disabled={quoteLoading || paymentInFlight}
                      onSelectMethod={(m) => void handlePaymentMethodChange(m)}
                    />
                  </section>

                  {/* 3B. Reading License & Paid External PDF Export Add-On */}
                  <section
                    aria-label="Reading license and PDF export option"
                    className="pt-5 border-t border-black/[0.08] space-y-3"
                  >
                    {isAudioSubMode && activeAudioPlan ? (
                      <div className="rounded-2xl border border-[#1873CC]/25 bg-[#F2F8FF] p-4 flex items-start justify-between gap-3">
                        <div className="flex items-start gap-3">
                          <Headphones className="w-5 h-5 text-[#1873CC] shrink-0 mt-0.5" />
                          <div className="space-y-1">
                            <p className="text-sm font-semibold text-[#1D1D1F]">
                              Audio Plan — {activeAudioPlan.name} ({activeAudioPlan.durationDays} days)
                            </p>
                            <p className="text-xs text-[#515154]">
                              Listen to any book in your library hands-free. Extra days are added automatically if you already have an active plan.
                            </p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => setAudioSubscriptionPlanId(null)}
                          className="text-xs font-medium text-[#6E6E73] hover:text-[#1D1D1F] cursor-pointer shrink-0"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : isPdfUpgradeMode ? (
                      <div className="rounded-2xl border border-[#1873CC]/25 bg-[#F2F8FF] p-4 flex items-start justify-between gap-3">
                        <div className="flex items-start gap-3">
                          <FileText className="w-5 h-5 text-[#1873CC] shrink-0 mt-0.5" />
                          <div className="space-y-1">
                            <p className="text-sm font-semibold text-[#1D1D1F]">
                              External PDF Export License Upgrade
                            </p>
                            <p className="text-xs text-[#515154]">
                              Unlock external PDF download for{' '}
                              <strong>{upgradeBook?.title || 'your library book'}</strong> (+
                              {formatBookAmount(PDF_EXPORT_FEE_KES)}).
                            </p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => setPdfExportUpgradeBookId(null)}
                          className="text-xs font-medium text-[#6E6E73] hover:text-[#1D1D1F] cursor-pointer shrink-0"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <div className="rounded-2xl border border-black/[0.08] bg-[#F5F5F7] p-4 space-y-2.5">
                        <label className="flex items-start gap-3 cursor-pointer select-none">
                          <input
                            type="checkbox"
                            disabled={quoteLoading || paymentInFlight}
                            checked={includePdfExport}
                            onChange={(e) => setIncludePdfExport(e.target.checked)}
                            className="mt-1 w-4 h-4 accent-[#1873CC] rounded cursor-pointer shrink-0"
                          />
                          <div className="space-y-0.5 text-xs sm:text-sm">
                            <span className="font-semibold text-[#1D1D1F] block">
                              Add External PDF Export License (+{formatBookAmount(PDF_EXPORT_FEE_KES)} / book)
                            </span>
                            <span className="text-xs text-[#515154] block">
                              Standard purchase unlocks full reading inside MeLibrary.
                              Check this option only if you also want to export offline PDF files externally.
                            </span>
                          </div>
                        </label>
                      </div>
                    )}

                    {/* Mandatory Legal Policy Acceptance */}
                    <div
                      className={`rounded-2xl border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                        policyAccepted
                          ? 'bg-[#E8F8EE]/60 border-[#16A34A]/30'
                          : 'bg-white border-black/[0.12]'
                      }`}
                    >
                      <label className="flex items-start gap-3 cursor-pointer select-none">
                        <input
                          type="checkbox"
                          checked={policyAccepted}
                          onChange={(e) => {
                            if (e.target.checked) {
                              setAcceptingPolicy(true);
                              void acceptLegalPolicy().finally(() => setAcceptingPolicy(false));
                            }
                          }}
                          disabled={acceptingPolicy || policyAccepted}
                          className="mt-1 w-4 h-4 accent-[#15803D] rounded cursor-pointer shrink-0"
                        />
                        <span className="text-xs text-[#1D1D1F] leading-relaxed">
                          I agree to the{' '}
                          <strong>MeLibrary Legal Policy &amp; Digital Reading License</strong>{' '}
                          (in-web reading terms, paid PDF export rules, algorithmic pricing, and privacy notice).
                        </span>
                      </label>
                      <button
                        type="button"
                        onClick={() => setLegalModalOpen(true)}
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1873CC] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <Scale className="w-3.5 h-3.5" />
                        <span>Read Policy</span>
                      </button>
                    </div>
                  </section>

                  {/* 4. Instant Payment Interface (no lazy-load delay) */}
                  <section id="checkout-payment-section" aria-label="Payment details">
                    {paymentMethod === 'mpesa' ? (
                      <MpesaCheckout
                        phoneNumber={mpesaPhone}
                        amountKes={activeQuoteMatches ? lockedQuote?.baseAmountKes ?? null : null}
                        gatewayConfig={gatewayConfig}
                        quoteLoading={quoteLoading}
                        isQuoteExpired={isQuoteExpired}
                        disabled={paymentInFlight}
                        phoneError={fieldErrors.phone}
                        onPhoneChange={(val) => {
                          setMpesaPhone(val);
                          if (fieldErrors.phone) {
                            const check = validateKenyanPhone(val);
                            setFieldErrors((prev) => ({ ...prev, phone: check.error || undefined }));
                          }
                        }}
                        onPhoneBlur={() => {
                          if (mpesaPhone.trim()) {
                            const check = validateKenyanPhone(mpesaPhone);
                            setFieldErrors((prev) => ({ ...prev, phone: check.error || undefined }));
                          }
                        }}
                        onSubmit={() => void handleInitiatePayment()}
                      />
                    ) : (
                      <FlutterwaveCheckout
                        currency={displayCurrency}
                        amount={activeQuoteMatches ? lockedQuote?.convertedAmount ?? null : null}
                        gatewayConfig={gatewayConfig}
                        quoteLoading={quoteLoading}
                        isQuoteExpired={isQuoteExpired}
                        disabled={paymentInFlight}
                        onSubmit={() => void handleInitiatePayment()}
                      />
                    )}
                  </section>

                  {/* 5. Discreet Trust & Policy Footer */}
                  <footer className="pt-5 border-t border-black/[0.08] space-y-1.5 text-xs text-[#6E6E73]">
                    <p>
                      Payments are encrypted and verified directly with Safaricom M-Pesa Daraja and
                      Flutterwave before digital downloads are unlocked.
                    </p>
                    <p>
                      Digital delivery: instant EPUB &amp; PDF access in My Library. Refunds apply to
                      unretrieved files or duplicate charges — contact{' '}
                      <a
                        href="mailto:support@melibrary.com"
                        className="text-[#1873CC] hover:underline"
                      >
                        support@melibrary.com
                      </a>
                      .
                    </p>
                  </footer>
                </form>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Mobile Sticky Bottom Payment Bar (<= 15% viewport height) */}
      {user && !paymentInFlight && !completedReceipt && (
        <div className="lg:hidden fixed inset-x-0 bottom-0 z-30 bg-white/95 backdrop-blur-md border-t border-black/[0.08] px-4 py-3 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[11px] text-[#6E6E73] truncate">
              {paymentMethod === 'mpesa' ? 'M-Pesa · KES' : `Card · ${displayCurrency}`}
            </p>
            <p className="text-base font-semibold text-[#1D1D1F] tabular-nums truncate">
              {mobileBarAmount}
            </p>
          </div>

          <button
            type="button"
            disabled={quoteLoading || !activeQuoteMatches}
            onClick={() => {
              if (isQuoteExpired) {
                void lockQuote(displayCurrency);
              } else {
                void handleInitiatePayment();
              }
            }}
            className="min-h-[44px] px-5 py-2.5 liquid-cta-blue text-sm font-semibold rounded-xl whitespace-nowrap shrink-0 disabled:opacity-55 cursor-pointer"
          >
            {isQuoteExpired ? 'Refresh quote' : 'Pay securely'}
          </button>
        </div>
      )}

      <LegalPolicyModal
        open={legalModalOpen}
        alreadyAccepted={policyAccepted}
        acceptedAt={policyAcceptedAt}
        accepting={acceptingPolicy}
        onAccept={async () => {
          setAcceptingPolicy(true);
          try {
            await acceptLegalPolicy();
            setLegalModalOpen(false);
          } finally {
            setAcceptingPolicy(false);
          }
        }}
        onClose={() => setLegalModalOpen(false)}
      />
    </div>
  );
}
