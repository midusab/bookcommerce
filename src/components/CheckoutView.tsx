import { useEffect, useRef, useState } from 'react';
import {
  Check,
  CheckCircle2,
  ChevronRight,
  CreditCard,
  Lock,
  ShieldCheck,
  Smartphone,
  Truck,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import {
  EXPRESS_SHIPPING_KES,
  formatKES,
  FREE_SHIPPING_THRESHOLD_KES,
  getBookById,
  STANDARD_SHIPPING_KES,
} from '../data/books';
import { useStore } from '../context/StoreContext';
import type { DeliveryMethod, OrderRecord, PaymentMethod } from '../types/bookstore';
import { BookImage } from './BookImage';

interface CheckoutViewProps {
  onBack: () => void;
  onOpenCart: () => void;
  onOrderComplete: (order: OrderRecord) => void;
}

type CheckoutStep = 'contact' | 'shipping' | 'payment';

function normalizeKenyanPhone(raw: string): string | null {
  const digits = raw.replace(/\D/g, '');
  if (/^0[17]\d{8}$/.test(digits)) {
    return `254${digits.slice(1)}`;
  }
  if (/^254[17]\d{8}$/.test(digits)) {
    return digits;
  }
  return null;
}

export function CheckoutView({ onBack, onOpenCart, onOrderComplete }: CheckoutViewProps) {
  const { user, cart, signInWithGoogle, authLoading, placeOrder } = useStore();

  const enrichedItems = cart
    .map((item) => {
      const book = getBookById(item.bookId);
      if (!book) return null;
      return { item, book, edition: book.editions[item.format] };
    })
    .filter((x): x is NonNullable<typeof x> => x !== null);

  const hasPhysicalItems = enrichedItems.some((e) => e.item.format !== 'ebook');
  const subtotal = enrichedItems.reduce(
    (sum, e) => sum + e.edition.price * e.item.quantity,
    0
  );

  const steps: { id: CheckoutStep; label: string }[] = hasPhysicalItems
    ? [
        { id: 'contact', label: 'Contact' },
        { id: 'shipping', label: 'Shipping' },
        { id: 'payment', label: 'Payment' },
      ]
    : [
        { id: 'contact', label: 'Contact' },
        { id: 'payment', label: 'Payment' },
      ];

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
  const [street, setStreet] = useState('');
  const [city, setCity] = useState('');
  const [postalCode, setPostalCode] = useState('');
  const [country, setCountry] = useState('Kenya');
  const [phone, setPhone] = useState('');

  const [deliveryMethod, setDeliveryMethod] = useState<DeliveryMethod>(
    hasPhysicalItems ? 'standard' : 'digital'
  );
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('mpesa');
  const [mpesaPhone, setMpesaPhone] = useState('');
  const [stkPromptStatus, setStkPromptStatus] = useState<string | null>(null);

  const [cardNumber, setCardNumber] = useState('');
  const [cardExpiry, setCardExpiry] = useState('');
  const [cardCvc, setCardCvc] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const currentStepIndex = Math.max(
    0,
    steps.findIndex((s) => s.id === currentStep)
  );
  const activeStep = steps[currentStepIndex] || steps[0];

  const shippingCost = !hasPhysicalItems
    ? 0
    : deliveryMethod === 'express'
      ? EXPRESS_SHIPPING_KES
      : subtotal >= FREE_SHIPPING_THRESHOLD_KES
        ? 0
        : STANDARD_SHIPPING_KES;
  const total = subtotal + shippingCost;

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
      setError('Please enter your full name for the order.');
      return false;
    }
    if (!activeEmail.includes('@')) {
      setError('Please enter a valid receipt email address.');
      return false;
    }
    return true;
  };

  const validateShipping = (): boolean => {
    if (!hasPhysicalItems) return true;
    if (!street.trim() || !city.trim() || !postalCode.trim() || !country.trim()) {
      setError('Please complete your full shipping address for physical book delivery.');
      return false;
    }
    return true;
  };

  const handleNextStep = () => {
    setError(null);
    if (activeStep.id === 'contact') {
      if (!validateContact()) return;
      setCurrentStep(hasPhysicalItems ? 'shipping' : 'payment');
      return;
    }
    if (activeStep.id === 'shipping') {
      if (!validateShipping()) return;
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
    if (!validateShipping()) {
      setCurrentStep('shipping');
      return;
    }

    if (hasPhysicalItems && paymentMethod === 'cod' && !phone.trim()) {
      setError('Please provide a contact phone number for Cash on Delivery verification.');
      return;
    }

    let last4 = '';
    let resolvedPhone = phone.trim();

    if (paymentMethod === 'mpesa') {
      const normalized = normalizeKenyanPhone(mpesaPhone);
      if (!normalized) {
        setError('Please enter a valid Kenyan M-Pesa number (e.g. 0712 345 678 or +254 712 345 678).');
        return;
      }
      last4 = normalized.slice(-4);
      if (!resolvedPhone) {
        resolvedPhone = `+${normalized}`;
      }
    } else if (paymentMethod === 'card') {
      const digits = cardNumber.replace(/\D/g, '');
      if (digits.length < 13 || digits.length > 16) {
        setError('Please enter a valid 13–16 digit card number.');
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
    } else if (paymentMethod === 'express_wallet') {
      last4 = 'GPAY';
    }

    const activeName = (customerName || user.displayName || '').trim();
    const activeEmail = (customerEmail || user.email || '').trim();

    setSubmitting(true);
    try {
      if (paymentMethod === 'mpesa') {
        setStkPromptStatus(
          `Sending M-Pesa STK Push for ${formatKES(total)} to +254 ••••${last4}...`
        );
        await new Promise((resolve) => window.setTimeout(resolve, 950));
      }

      const order = await placeOrder({
        customerName: activeName,
        customerEmail: activeEmail,
        shippingAddress: hasPhysicalItems
          ? { street, city, postalCode, country, phone: resolvedPhone }
          : {
              street: 'Digital Vault Delivery',
              city: 'Nairobi',
              postalCode: '00100',
              country: 'Kenya',
            },
        paymentMethod,
        paymentLast4: last4,
        deliveryMethod: hasPhysicalItems ? deliveryMethod : 'digital',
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
            Add a book before checking out.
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
            {steps.map((step, idx) => {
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
            Save your receipt, tracking, and digital downloads.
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

                  {!hasPhysicalItems && (
                    <p className="text-xs text-[#515154] inline-flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 text-[#D1000D] shrink-0" />
                      <span>Instant digital delivery — no address needed.</span>
                    </p>
                  )}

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

              {activeStep.id === 'shipping' && hasPhysicalItems && (
                <motion.section
                  key="step-shipping"
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={{ duration: 0.2 }}
                  className="space-y-6"
                >
                  <h2 className="font-serif text-xl font-semibold text-[#1D1D1F]">
                    Shipping
                  </h2>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="sm:col-span-2">
                      <label
                        htmlFor="checkout-street"
                        className="block text-xs font-medium text-[#515154] mb-1.5"
                      >
                        Street
                      </label>
                      <input
                        id="checkout-street"
                        type="text"
                        required
                        value={street}
                        onChange={(e) => setStreet(e.target.value)}
                        placeholder="Kimathi Street, Suite 4B"
                        className="w-full px-3.5 py-2.5 liquid-glass-input rounded-xl text-sm"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="checkout-city"
                        className="block text-xs font-medium text-[#515154] mb-1.5"
                      >
                        City
                      </label>
                      <input
                        id="checkout-city"
                        type="text"
                        required
                        value={city}
                        onChange={(e) => setCity(e.target.value)}
                        placeholder="Nairobi"
                        className="w-full px-3.5 py-2.5 liquid-glass-input rounded-xl text-sm"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="checkout-postal"
                        className="block text-xs font-medium text-[#515154] mb-1.5"
                      >
                        Postal Code
                      </label>
                      <input
                        id="checkout-postal"
                        type="text"
                        required
                        value={postalCode}
                        onChange={(e) => setPostalCode(e.target.value)}
                        placeholder="00100"
                        className="w-full px-3.5 py-2.5 liquid-glass-input rounded-xl text-sm"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="checkout-country"
                        className="block text-xs font-medium text-[#515154] mb-1.5"
                      >
                        Country
                      </label>
                      <input
                        id="checkout-country"
                        type="text"
                        required
                        value={country}
                        onChange={(e) => setCountry(e.target.value)}
                        className="w-full px-3.5 py-2.5 liquid-glass-input rounded-xl text-sm"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="checkout-phone"
                        className="block text-xs font-medium text-[#515154] mb-1.5"
                      >
                        Phone (Optional)
                      </label>
                      <input
                        id="checkout-phone"
                        type="tel"
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder="+254 712 345 678"
                        className="w-full px-3.5 py-2.5 liquid-glass-input rounded-xl text-sm"
                      />
                    </div>
                  </div>

                  {/* Flat borderless delivery selector */}
                  <div className="pt-2 space-y-2">
                    <span className="block text-xs font-medium text-[#515154]">
                      Delivery
                    </span>
                    <div className="divide-y divide-black/[0.08] border-y border-black/[0.08]">
                      <button
                        type="button"
                        onClick={() => setDeliveryMethod('standard')}
                        className="w-full py-3.5 flex items-center justify-between text-left cursor-pointer group"
                      >
                        <div className="flex items-center gap-3">
                          <span
                            className={`w-4 h-4 rounded-full border flex items-center justify-center transition-colors ${
                              deliveryMethod === 'standard'
                                ? 'border-[#E4000F]'
                                : 'border-black/25 group-hover:border-black/50'
                            }`}
                          >
                            {deliveryMethod === 'standard' && (
                              <span className="w-2 h-2 rounded-full bg-[#E4000F]" />
                            )}
                          </span>
                          <div>
                            <p className="text-sm font-medium text-[#1D1D1F]">Standard</p>
                            <p className="text-xs text-[#6E6E73]">2–4 days</p>
                          </div>
                        </div>
                        <span className="text-sm font-semibold text-[#1D1D1F] tabular-nums">
                          {subtotal >= FREE_SHIPPING_THRESHOLD_KES
                            ? 'Free'
                            : formatKES(STANDARD_SHIPPING_KES)}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setDeliveryMethod('express')}
                        className="w-full py-3.5 flex items-center justify-between text-left cursor-pointer group"
                      >
                        <div className="flex items-center gap-3">
                          <span
                            className={`w-4 h-4 rounded-full border flex items-center justify-center transition-colors ${
                              deliveryMethod === 'express'
                                ? 'border-[#E4000F]'
                                : 'border-black/25 group-hover:border-black/50'
                            }`}
                          >
                            {deliveryMethod === 'express' && (
                              <span className="w-2 h-2 rounded-full bg-[#E4000F]" />
                            )}
                          </span>
                          <div>
                            <p className="text-sm font-medium text-[#1D1D1F]">Express</p>
                            <p className="text-xs text-[#6E6E73]">Same-day / next-day</p>
                          </div>
                        </div>
                        <span className="text-sm font-semibold text-[#1D1D1F] tabular-nums">
                          {formatKES(EXPRESS_SHIPPING_KES)}
                        </span>
                      </button>
                    </div>
                  </div>

                  <div className="flex items-center justify-between pt-2">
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

                  {/* Flat underline payment method tabs */}
                  <div
                    role="tablist"
                    aria-label="Payment method"
                    className="flex flex-wrap items-center gap-6 border-b border-black/[0.08]"
                  >
                    {(
                      [
                        { id: 'mpesa', label: 'M-Pesa', icon: Smartphone, iconColor: 'text-[#16A34A]' },
                        { id: 'card', label: 'Card', icon: CreditCard, iconColor: 'text-[#D1000D]' },
                        {
                          id: 'express_wallet',
                          label: 'Express',
                          icon: ShieldCheck,
                          iconColor: 'text-[#D1000D]',
                        },
                        ...(hasPhysicalItems
                          ? [
                              {
                                id: 'cod' as PaymentMethod,
                                label: 'On Delivery',
                                icon: Truck,
                                iconColor: 'text-[#D1000D]',
                              },
                            ]
                          : []),
                      ] as const
                    ).map(({ id, label, icon: Icon, iconColor }) => {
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
                          <Icon className={`w-4 h-4 ${iconColor} shrink-0`} />
                          <span>{label}</span>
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
                            M-Pesa Number
                          </label>
                          <input
                            id="mpesa-phone"
                            type="tel"
                            inputMode="tel"
                            required
                            value={mpesaPhone}
                            onChange={(e) => setMpesaPhone(e.target.value)}
                            placeholder="0712 345 678"
                            className="w-full px-3.5 py-2.5 liquid-glass-input rounded-xl text-sm font-mono tabular-nums"
                          />
                          <p className="text-xs text-[#6E6E73] mt-1.5 tabular-nums">
                            STK prompt for {formatKES(total)} sent to your phone.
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
                        className="grid grid-cols-1 sm:grid-cols-2 gap-4"
                      >
                        <div className="sm:col-span-2">
                          <label
                            htmlFor="card-number"
                            className="block text-xs font-medium text-[#515154] mb-1.5"
                          >
                            Card Number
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
                      </motion.div>
                    )}

                    {paymentMethod === 'express_wallet' && (
                      <motion.p
                        key="pay-express"
                        initial={{ opacity: 0, y: 6 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -6 }}
                        transition={{ duration: 0.16 }}
                        className="text-sm text-[#515154]"
                      >
                        Pay instantly using {user.email}.
                      </motion.p>
                    )}

                    {paymentMethod === 'cod' && (
                      <motion.div
                        key="pay-cod"
                        initial={{ opacity: 0, y: 6 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -6 }}
                        transition={{ duration: 0.16 }}
                        className="space-y-2"
                      >
                        <label
                          htmlFor="cod-phone"
                          className="block text-xs font-medium text-[#515154]"
                        >
                          Phone for courier ({formatKES(total)} on delivery)
                        </label>
                        <input
                          id="cod-phone"
                          type="tel"
                          required
                          value={phone}
                          onChange={(e) => setPhone(e.target.value)}
                          placeholder="+254 712 345 678"
                          className="w-full px-3.5 py-2.5 liquid-glass-input rounded-xl text-sm"
                        />
                      </motion.div>
                    )}
                  </AnimatePresence>

                  <div className="pt-2">
                    <button
                      type="button"
                      onClick={() => {
                        setError(null);
                        setCurrentStep(hasPhysicalItems ? 'shipping' : 'contact');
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
                      {edition.label} × {item.quantity}
                    </p>
                  </div>
                  <span className="text-sm font-medium text-[#1D1D1F] tabular-nums">
                    {formatKES(edition.price * item.quantity)}
                  </span>
                </div>
              ))}
            </div>

            <div className="pt-3 border-t border-black/[0.08] space-y-2 text-sm">
              <div className="flex justify-between text-[#515154]">
                <span>Subtotal</span>
                <span className="tabular-nums">{formatKES(subtotal)}</span>
              </div>
              <div className="flex justify-between text-[#515154]">
                <span>Shipping</span>
                <span className="tabular-nums">
                  {shippingCost === 0 ? 'Free' : formatKES(shippingCost)}
                </span>
              </div>
              <div className="flex justify-between pt-2.5 border-t border-black/[0.08] text-base font-semibold text-[#1D1D1F]">
                <span>Total</span>
                <span className="tabular-nums">{formatKES(total)}</span>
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
                    : `Pay ${formatKES(total)}`}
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
