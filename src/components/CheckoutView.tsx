import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  CheckCircle2,
  ChevronRight,
  CreditCard,
  Lock,
  ShieldCheck,
  Smartphone,
  Wallet,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { formatKES, formatUSD, getBookById, usdToKes } from '../data/books';
import { useStore } from '../context/StoreContext';
import type { OrderRecord, PaymentMethod } from '../types/bookstore';
import {
  getAvailablePaymentMethods,
  getDefaultPaymentMethod,
} from '../utils/geolocation';
import { BookImage } from './BookImage';

interface CheckoutViewProps {
  onBack: () => void;
  onOpenCart: () => void;
  onOrderComplete: (order: OrderRecord) => void;
}

type CheckoutStep = 'contact' | 'payment';

const STEPS: { id: CheckoutStep; label: string }[] = [
  { id: 'contact', label: 'Contact' },
  { id: 'payment', label: 'Payment' },
];

function normalizeMpesaPhone(raw: string, countryCode: string): { digits: string; displayPrefix: string } | null {
  const digits = raw.replace(/\D/g, '');
  if (countryCode === 'KE') {
    if (/^0[17]\d{8}$/.test(digits)) {
      return { digits: `254${digits.slice(1)}`, displayPrefix: '+254' };
    }
    if (/^254[17]\d{8}$/.test(digits)) {
      return { digits, displayPrefix: '+254' };
    }
    return null;
  }
  // East African / regional M-Pesa corridors (7 to 14 digits)
  if (digits.length >= 9 && digits.length <= 14) {
    return { digits, displayPrefix: `+${digits.slice(0, 3)}` };
  }
  return null;
}

export function CheckoutView({ onBack, onOpenCart, onOrderComplete }: CheckoutViewProps) {
  const {
    user,
    cart,
    signInWithGoogle,
    authLoading,
    placeOrder,
    visitorLocation,
  } = useStore();

  const enrichedItems = cart
    .map((item) => {
      const book = getBookById(item.bookId);
      if (!book) return null;
      return { item, book, edition: book.editions[item.format] };
    })
    .filter((x): x is NonNullable<typeof x> => x !== null);

  const subtotal =
    Math.round(enrichedItems.reduce((sum, e) => sum + e.edition.price, 0) * 100) / 100;
  const total = subtotal;
  const totalKes = enrichedItems.reduce(
    (sum, e) => sum + (e.edition.kesPrice || usdToKes(e.edition.price)),
    0
  );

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

  const availableMethods = useMemo(
    () => getAvailablePaymentMethods(visitorLocation),
    [visitorLocation]
  );
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>(() =>
    getDefaultPaymentMethod(visitorLocation)
  );
  const prevCountryRef = useRef<string>(visitorLocation.countryCode);

  useEffect(() => {
    if (prevCountryRef.current !== visitorLocation.countryCode) {
      prevCountryRef.current = visitorLocation.countryCode;
      setPaymentMethod(getDefaultPaymentMethod(visitorLocation));
      setError(null);
    } else if (!availableMethods.includes(paymentMethod)) {
      setPaymentMethod(getDefaultPaymentMethod(visitorLocation));
    }
  }, [visitorLocation, availableMethods, paymentMethod]);

  const [mpesaPhone, setMpesaPhone] = useState('');
  const [stkPromptStatus, setStkPromptStatus] = useState<string | null>(null);

  const [cardNumber, setCardNumber] = useState('');
  const [cardExpiry, setCardExpiry] = useState('');
  const [cardCvc, setCardCvc] = useState('');
  const [paypalEmail, setPaypalEmail] = useState(user?.email || '');

  useEffect(() => {
    if (user?.email && !paypalEmail) {
      setPaypalEmail(user.email);
    }
  }, [user?.email, paypalEmail]);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const currentStepIndex = Math.max(
    0,
    STEPS.findIndex((s) => s.id === currentStep)
  );
  const activeStep = STEPS[currentStepIndex] || STEPS[0];

  const formatCardInput = (raw: string) => {
    const digits = raw.replace(/\D/g, '').slice(0, 16);
    return digits.replace(/(\d{4})(?=\d)/g, '$1 ');
  };

  const formatExpiryInput = (raw: string) => {
    const digits = raw.replace(/\D/g, '').slice(0, 4);
    if (digits.length <= 2) return digits;
    return `${digits.slice(0, 2)}/${digits.slice(2)}`;
  };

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

  const handleNextStep = () => {
    setError(null);
    if (activeStep.id === 'contact') {
      if (!validateContact()) return;
      setCurrentStep('payment');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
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

    let last4 = '';

    if (paymentMethod === 'mpesa') {
      const normalized = normalizeMpesaPhone(mpesaPhone, visitorLocation.countryCode);
      if (!normalized) {
        setError(
          visitorLocation.countryCode === 'KE'
            ? 'Please enter a valid Kenyan M-Pesa number (e.g. 0712 345 678 or +254 712 345 678).'
            : `Please enter a valid M-Pesa mobile number (${visitorLocation.dialPrefix} ...).`
        );
        return;
      }
      last4 = normalized.digits.slice(-4);
    } else if (paymentMethod === 'card') {
      const digits = cardNumber.replace(/\D/g, '');
      if (digits.length < 13 || digits.length > 16) {
        setError('Please enter a valid 13–16 digit international card number.');
        return;
      }
      if (!/^\d{2}\/\d{2}$/.test(cardExpiry)) {
        setError('Please enter card expiration in MM/YY format.');
        return;
      }
      if (cardCvc.replace(/\D/g, '').length < 3) {
        setError('Please enter a valid 3 or 4 digit security code.');
        return;
      }
      last4 = digits.slice(-4);
    } else if (paymentMethod === 'paypal') {
      const cleanedPaypal = paypalEmail.trim();
      if (!cleanedPaypal.includes('@') || cleanedPaypal.length < 5) {
        setError('Please enter a valid PayPal account email.');
        return;
      }
      last4 = 'PPAL';
    } else if (paymentMethod === 'express_wallet') {
      last4 = 'GPAY';
    }

    const activeName = (customerName || user.displayName || '').trim();
    const activeEmail = (customerEmail || user.email || '').trim();

    setSubmitting(true);
    try {
      if (paymentMethod === 'mpesa') {
        setStkPromptStatus(
          `Sending M-Pesa STK Push for ${formatKES(totalKes)} (${formatUSD(total)}) to ${visitorLocation.dialPrefix} ••••${last4}...`
        );
        await new Promise((resolve) => window.setTimeout(resolve, 950));
      }

      const order = await placeOrder({
        customerName: activeName,
        customerEmail: activeEmail,
        paymentMethod,
        paymentLast4: last4,
        countryCode: visitorLocation.countryCode,
      });
      onOrderComplete(order);
    } catch (err) {
      let readable = err instanceof Error ? err.message : 'Payment processing failed.';
      try {
        const parsed = JSON.parse(readable);
        if (parsed && typeof parsed.error === 'string') {
          readable = parsed.error;
        }
      } catch {
        // Keep readable string
      }
      setError(readable);
    } finally {
      setStkPromptStatus(null);
      setSubmitting(false);
    }
  };

  if (enrichedItems.length === 0) {
    return (
      <div className="w-full px-4 sm:px-6 lg:px-10 py-16">
        <div className="max-w-lg mx-auto text-center space-y-4">
          <h1 className="font-serif text-3xl font-semibold text-[#1D1D1F]">
            Bag is empty
          </h1>
          <p className="text-sm text-[#515154]">
            Add an EPUB or PDF edition before checking out.
          </p>
          <button
            type="button"
            onClick={onBack}
            className="px-6 py-3 liquid-cta-red text-sm font-medium rounded-xl cursor-pointer"
          >
            Browse Catalog
          </button>
        </div>
      </div>
    );
  }

  const paymentMethodMeta: Record<
    PaymentMethod,
    { label: string; icon: typeof Smartphone; iconColor: string }
  > = {
    mpesa: { label: 'M-Pesa', icon: Smartphone, iconColor: 'text-[#16A34A]' },
    card: { label: 'International Card', icon: CreditCard, iconColor: 'text-[#D1000D]' },
    paypal: { label: 'PayPal', icon: Wallet, iconColor: 'text-[#0070BA]' },
    express_wallet: { label: 'Express Pay', icon: ShieldCheck, iconColor: 'text-[#D1000D]' },
  };

  return (
    <div className="w-full px-4 sm:px-6 lg:px-10 py-8 md:py-12 space-y-10">
      {/* Unboxed Header & Process Breadcrumbs */}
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

          <h1 className="font-serif text-3xl font-semibold text-[#1D1D1F]">
            Checkout
          </h1>
        </div>

        {user && (
          <nav aria-label="Checkout progress" className="flex flex-wrap items-center gap-2">
            {STEPS.map((step, idx) => {
              const isCompleted = idx < currentStepIndex;
              const isActive = idx === currentStepIndex;
              const canClick = idx < currentStepIndex;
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
                          ? 'font-medium text-[#1D1D1F] hover:text-[#D1000D] cursor-pointer'
                          : 'font-normal text-[#86868B] cursor-default'
                    }`}
                  >
                    {isCompleted && (
                      <Check className="w-3.5 h-3.5 text-[#D1000D] shrink-0" strokeWidth={2.25} />
                    )}
                    <span>{step.label}</span>
                    {isActive && (
                      <motion.span
                        layoutId="checkout-step-underline"
                        className="absolute left-0 right-0 -bottom-0.5 h-0.5 bg-[#E4000F]"
                        transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                      />
                    )}
                  </button>
                </div>
              );
            })}
          </nav>
        )}
      </div>

      {!user ? (
        <div className="max-w-md py-4 space-y-4">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="w-5 h-5 text-[#D1000D]" />
            <h2 className="font-serif text-xl font-semibold text-[#1D1D1F]">
              Sign in to continue
            </h2>
          </div>
          <p className="text-sm text-[#515154]">
            Save your receipt and unlock instant EPUB and PDF downloads in My Library.
          </p>
          <button
            type="button"
            disabled={authLoading}
            onClick={signInWithGoogle}
            className="w-full py-3.5 px-5 liquid-cta-red text-sm font-medium rounded-xl disabled:opacity-60 cursor-pointer"
          >
            {authLoading ? 'Connecting...' : 'Continue with Google'}
          </button>
        </div>
      ) : (
        <form
          onSubmit={handleSubmit}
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
                  <h2 className="font-serif text-xl font-semibold text-[#1D1D1F]">
                    Contact
                  </h2>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label
                        htmlFor="checkout-name"
                        className="block text-xs font-medium text-[#515154] mb-1.5"
                      >
                        Name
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
                        Email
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

                  <p className="text-xs text-[#515154] inline-flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-[#D1000D] shrink-0" />
                    <span>Instant online download — EPUB &amp; PDF files unlock immediately after payment.</span>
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
                      onClick={handleNextStep}
                      className="px-6 py-3 liquid-cta-red text-sm font-medium rounded-xl cursor-pointer"
                    >
                      Continue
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
                  <h2 className="font-serif text-xl font-semibold text-[#1D1D1F]">
                    Payment
                  </h2>

                  {/* Geolocation-Adapted Payment Method Tabs */}
                  <div
                    role="tablist"
                    aria-label="Payment method"
                    className="flex flex-wrap items-center gap-6 border-b border-black/[0.08]"
                  >
                    {availableMethods.map((id) => {
                      const meta = paymentMethodMeta[id];
                      const Icon = meta.icon;
                      const active = paymentMethod === id;
                      return (
                        <button
                          key={id}
                          role="tab"
                          aria-selected={active}
                          type="button"
                          onClick={() => {
                            setPaymentMethod(id);
                            setError(null);
                          }}
                          className={`relative pb-3 inline-flex items-center gap-2 text-sm transition-colors cursor-pointer whitespace-nowrap ${
                            active
                              ? 'font-semibold text-[#1D1D1F]'
                              : 'font-medium text-[#6E6E73] hover:text-[#1D1D1F]'
                          }`}
                        >
                          <Icon className={`w-4 h-4 ${meta.iconColor} shrink-0`} />
                          <span>{meta.label}</span>
                          {active && (
                            <motion.span
                              layoutId="payment-method-underline"
                              className="absolute left-0 right-0 -bottom-px h-0.5 bg-[#E4000F]"
                              transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                            />
                          )}
                        </button>
                      );
                    })}
                  </div>

                  <AnimatePresence mode="wait" initial={false}>
                    {paymentMethod === 'mpesa' && (
                      <motion.div
                        key="pay-mpesa"
                        initial={{ opacity: 0, y: 6 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -6 }}
                        transition={{ duration: 0.16 }}
                        className="space-y-3"
                      >
                        <div>
                          <label
                            htmlFor="mpesa-phone"
                            className="block text-xs font-medium text-[#515154] mb-1.5"
                          >
                            M-Pesa Number ({visitorLocation.countryName})
                          </label>
                          <input
                            id="mpesa-phone"
                            type="tel"
                            inputMode="tel"
                            required
                            value={mpesaPhone}
                            onChange={(e) => setMpesaPhone(e.target.value)}
                            placeholder={
                              visitorLocation.countryCode === 'KE'
                                ? '0712 345 678'
                                : `${visitorLocation.dialPrefix} 712 345 678`
                            }
                            className="w-full px-3.5 py-2.5 liquid-glass-input rounded-xl text-sm font-mono tabular-nums"
                          />
                          <p className="text-xs text-[#6E6E73] mt-1.5 tabular-nums">
                            STK prompt for {formatKES(totalKes)} ({formatUSD(total)}) sent to your phone.
                          </p>
                        </div>

                        {stkPromptStatus && (
                          <div
                            role="status"
                            className="py-2 text-xs font-medium text-[#166534] flex items-center gap-2"
                          >
                            <Smartphone className="w-4 h-4 text-[#16A34A] shrink-0" />
                            <span>{stkPromptStatus}</span>
                          </div>
                        )}
                      </motion.div>
                    )}

                    {paymentMethod === 'card' && (
                      <motion.div
                        key="pay-card"
                        initial={{ opacity: 0, y: 6 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -6 }}
                        transition={{ duration: 0.16 }}
                        className="space-y-4"
                      >
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                          <div className="sm:col-span-2">
                            <label
                              htmlFor="card-number"
                              className="block text-xs font-medium text-[#515154] mb-1.5"
                            >
                              Card Number (Visa · Mastercard · Amex)
                            </label>
                            <input
                              id="card-number"
                              type="text"
                              inputMode="numeric"
                              required
                              value={cardNumber}
                              onChange={(e) => setCardNumber(formatCardInput(e.target.value))}
                              placeholder="4242 4242 4242 4242"
                              className="w-full px-3.5 py-2.5 liquid-glass-input rounded-xl text-sm font-mono tabular-nums"
                            />
                          </div>
                          <div>
                            <label
                              htmlFor="card-expiry"
                              className="block text-xs font-medium text-[#515154] mb-1.5"
                            >
                              MM/YY
                            </label>
                            <input
                              id="card-expiry"
                              type="text"
                              inputMode="numeric"
                              required
                              value={cardExpiry}
                              onChange={(e) => setCardExpiry(formatExpiryInput(e.target.value))}
                              placeholder="09/29"
                              className="w-full px-3.5 py-2.5 liquid-glass-input rounded-xl text-sm font-mono tabular-nums"
                            />
                          </div>
                          <div>
                            <label
                              htmlFor="card-cvc"
                              className="block text-xs font-medium text-[#515154] mb-1.5"
                            >
                              CVC
                            </label>
                            <input
                              id="card-cvc"
                              type="password"
                              inputMode="numeric"
                              required
                              maxLength={4}
                              value={cardCvc}
                              onChange={(e) =>
                                setCardCvc(e.target.value.replace(/\D/g, '').slice(0, 4))
                              }
                              placeholder="123"
                              className="w-full px-3.5 py-2.5 liquid-glass-input rounded-xl text-sm font-mono tabular-nums"
                            />
                          </div>
                        </div>
                        <p className="text-xs text-[#6E6E73] tabular-nums">
                          Processed globally in USD ({formatUSD(total)}) for {visitorLocation.countryName}.
                        </p>
                      </motion.div>
                    )}

                    {paymentMethod === 'paypal' && (
                      <motion.div
                        key="pay-paypal"
                        initial={{ opacity: 0, y: 6 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -6 }}
                        transition={{ duration: 0.16 }}
                        className="space-y-2"
                      >
                        <label
                          htmlFor="paypal-email"
                          className="block text-xs font-medium text-[#515154]"
                        >
                          PayPal Account Email
                        </label>
                        <input
                          id="paypal-email"
                          type="email"
                          required
                          value={paypalEmail}
                          onChange={(e) => setPaypalEmail(e.target.value)}
                          placeholder="reader@domain.com"
                          className="w-full px-3.5 py-2.5 liquid-glass-input rounded-xl text-sm"
                        />
                        <p className="text-xs text-[#6E6E73] tabular-nums">
                          Authorize {formatUSD(total)} internationally with PayPal.
                        </p>
                      </motion.div>
                    )}

                    {paymentMethod === 'express_wallet' && (
                      <motion.p
                        key="pay-express"
                        initial={{ opacity: 0, y: 6 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -6 }}
                        transition={{ duration: 0.16 }}
                        className="text-sm text-[#515154] tabular-nums"
                      >
                        Pay {formatUSD(total)} instantly using Apple Pay / Google Pay linked to {user.email}.
                      </motion.p>
                    )}
                  </AnimatePresence>

                  <div className="pt-2">
                    <button
                      type="button"
                      onClick={() => {
                        setError(null);
                        setCurrentStep('contact');
                      }}
                      className="text-sm font-medium text-[#515154] hover:text-[#1D1D1F] cursor-pointer"
                    >
                      Back
                    </button>
                  </div>
                </motion.section>
              )}
            </AnimatePresence>

            {error && (
              <div
                role="alert"
                className="py-2.5 text-sm font-medium text-[#D1000D]"
              >
                {error}
              </div>
            )}
          </div>

          {/* Borderless Sticky Order Summary */}
          <aside className="lg:col-span-5 lg:sticky lg:top-24 pt-6 lg:pt-0 border-t lg:border-t-0 lg:border-l border-black/[0.08] lg:pl-10 space-y-5">
            <h2 className="font-serif text-lg font-semibold text-[#1D1D1F]">
              Summary
            </h2>

            <div className="divide-y divide-black/[0.06]">
              {enrichedItems.map(({ item, book, edition }) => (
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
                      {edition.label} · {edition.fileSize}
                    </p>
                  </div>
                  <span className="text-sm font-medium text-[#1D1D1F] tabular-nums">
                    {formatUSD(edition.price)}
                  </span>
                </div>
              ))}
            </div>

            <div className="pt-3 border-t border-black/[0.08] space-y-2 text-sm">
              <div className="flex justify-between text-[#515154]">
                <span>Subtotal</span>
                <span className="tabular-nums">{formatUSD(subtotal)}</span>
              </div>
              <div className="flex justify-between text-[#515154]">
                <span>Delivery</span>
                <span>Instant Online Access</span>
              </div>
              {paymentMethod === 'mpesa' && (
                <div className="flex justify-between text-[#515154]">
                  <span>M-Pesa Settlement</span>
                  <span className="tabular-nums">{formatKES(totalKes)}</span>
                </div>
              )}
              <div className="flex justify-between pt-2.5 border-t border-black/[0.08] text-base font-semibold text-[#1D1D1F]">
                <span>Total (USD)</span>
                <span className="tabular-nums">{formatUSD(total)}</span>
              </div>
            </div>

            {activeStep.id === 'payment' ? (
              <button
                type="submit"
                disabled={submitting}
                className="w-full py-3.5 px-5 liquid-cta-red text-sm font-medium rounded-xl disabled:opacity-60 cursor-pointer flex items-center justify-center gap-2 tabular-nums"
              >
                <Lock className="w-4 h-4" />
                <span>
                  {submitting
                    ? 'Processing...'
                    : paymentMethod === 'mpesa'
                      ? `Pay ${formatUSD(total)} (${formatKES(totalKes)})`
                      : `Pay ${formatUSD(total)}`}
                </span>
              </button>
            ) : (
              <button
                type="button"
                onClick={handleNextStep}
                className="w-full py-3.5 px-5 liquid-cta-red text-sm font-medium rounded-xl cursor-pointer"
              >
                Continue
              </button>
            )}
          </aside>
        </form>
      )}
    </div>
  );
}
