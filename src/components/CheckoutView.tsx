import { useState } from 'react';
import {
  Check,
  CheckCircle2,
  ChevronRight,
  CreditCard,
  Lock,
  Package,
  ShieldCheck,
  Smartphone,
  Truck,
} from 'lucide-react';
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
      setError(err instanceof Error ? err.message : 'Payment processing failed.');
    } finally {
      setStkPromptStatus(null);
      setSubmitting(false);
    }
  };

  if (enrichedItems.length === 0) {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-16 text-center space-y-4">
        <h1 className="font-serif text-3xl font-semibold text-[#141413]">
          Your shopping bag is empty
        </h1>
        <p className="text-sm text-[#575550]">
          Add an edition from our catalog before proceeding to checkout.
        </p>
        <button
          type="button"
          onClick={onBack}
          className="px-6 py-3 bg-[#E4000F] text-white text-sm font-medium rounded-md hover:bg-[#BE000C] cursor-pointer"
        >
          Return to Catalog
        </button>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 md:py-12">
      {/* Top Breadcrumb Bar */}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-xs sm:text-sm">
          <button
            type="button"
            onClick={onBack}
            className="text-[#575550] hover:text-[#141413] transition-colors cursor-pointer"
          >
            Catalog
          </button>
          <ChevronRight className="w-3.5 h-3.5 text-[#9C9990]" />
          <button
            type="button"
            onClick={onOpenCart}
            className="text-[#575550] hover:text-[#141413] transition-colors cursor-pointer"
          >
            Shopping Bag
          </button>
          <ChevronRight className="w-3.5 h-3.5 text-[#9C9990]" />
          <span className="font-medium text-[#141413]">Checkout</span>
          {user && (
            <>
              <ChevronRight className="w-3.5 h-3.5 text-[#9C9990]" />
              <span className="font-medium text-[#D1000D]">{activeStep.label}</span>
            </>
          )}
        </nav>

        <div className="flex items-center gap-2 text-xs text-[#575550]">
          <Lock className="w-3.5 h-3.5 text-[#D1000D]" />
          <span>Encrypted 256-bit Checkout</span>
        </div>
      </div>

      <h1 className="font-serif text-3xl font-semibold text-[#141413] mb-6">
        Secure Checkout
      </h1>

      {/* Interactive Checkout Step Breadcrumb */}
      {user && (
        <nav
          aria-label="Checkout steps"
          className="mb-8 flex flex-wrap items-center gap-2 pb-4 border-b border-[#E4E2DC]"
        >
          <button
            type="button"
            onClick={onOpenCart}
            className="inline-flex items-center gap-1.5 text-xs sm:text-sm text-[#575550] hover:text-[#141413] cursor-pointer whitespace-nowrap"
          >
            <Check className="w-3.5 h-3.5 text-[#D1000D]" />
            <span>Bag</span>
          </button>

          {steps.map((step, idx) => {
            const isCompleted = idx < currentStepIndex;
            const isActive = idx === currentStepIndex;
            const canClick = idx <= currentStepIndex;
            return (
              <div key={step.id} className="inline-flex items-center gap-2">
                <ChevronRight className="w-4 h-4 text-[#9C9990]" />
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
                  className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-md text-xs sm:text-sm font-medium transition-colors whitespace-nowrap ${
                    isActive
                      ? 'bg-[#E4000F] text-white cursor-default'
                      : isCompleted
                        ? 'text-[#141413] hover:bg-[#ECEAE4] cursor-pointer'
                        : 'text-[#8C8982] cursor-not-allowed'
                  }`}
                >
                  {isCompleted ? (
                    <Check className="w-3.5 h-3.5 text-[#D1000D]" />
                  ) : (
                    <span className="tabular-nums text-[11px] opacity-80">{idx + 1}.</span>
                  )}
                  <span>{step.label}</span>
                </button>
              </div>
            );
          })}
        </nav>
      )}

      {!user ? (
        <div className="max-w-xl bg-white border border-[#E4E2DC] rounded-lg p-8 space-y-5">
          <div className="flex items-center gap-3">
            <ShieldCheck className="w-6 h-6 text-[#D1000D]" />
            <h2 className="font-serif text-xl font-semibold text-[#141413]">
              Sign in for Protected Checkout &amp; Tracking
            </h2>
          </div>
          <p className="text-sm text-[#575550] leading-relaxed">
            Sign in quickly with Google to bind your order receipt, live courier tracking, and
            instant DRM-free e-book downloads to your personal library. Your current bag items will
            transfer automatically.
          </p>
          <button
            type="button"
            disabled={authLoading}
            onClick={signInWithGoogle}
            className="w-full py-3.5 px-5 bg-[#E4000F] text-white text-sm font-medium rounded-md hover:bg-[#BE000C] disabled:opacity-60 transition-colors cursor-pointer"
          >
            {authLoading ? 'Connecting...' : 'Continue with Google'}
          </button>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
          {/* Left Active Step Panel */}
          <div className="lg:col-span-7 space-y-6">
            {activeStep.id === 'contact' && (
              <section className="bg-white border border-[#E4E2DC] rounded-lg p-6 space-y-5">
                <h2 className="font-serif text-xl font-semibold text-[#141413]">
                  1. Reader Contact
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label
                      htmlFor="checkout-name"
                      className="block text-xs font-medium text-[#575550] mb-1.5"
                    >
                      Full Name
                    </label>
                    <input
                      id="checkout-name"
                      type="text"
                      required
                      value={customerName || user.displayName || ''}
                      onChange={(e) => setCustomerName(e.target.value)}
                      className="w-full px-3.5 py-2.5 bg-[#F9F9F7] border border-[#DCD9D0] rounded-md text-sm text-[#141413] focus:outline-none focus:border-[#E4000F]"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="checkout-email"
                      className="block text-xs font-medium text-[#575550] mb-1.5"
                    >
                      Receipt Email
                    </label>
                    <input
                      id="checkout-email"
                      type="email"
                      required
                      value={customerEmail || user.email || ''}
                      onChange={(e) => setCustomerEmail(e.target.value)}
                      className="w-full px-3.5 py-2.5 bg-[#F9F9F7] border border-[#DCD9D0] rounded-md text-sm text-[#141413] focus:outline-none focus:border-[#E4000F]"
                    />
                  </div>
                </div>

                {!hasPhysicalItems && (
                  <div className="p-4 bg-[#F1F0EC] rounded-md flex items-start gap-3">
                    <CheckCircle2 className="w-5 h-5 text-[#D1000D] shrink-0 mt-0.5" />
                    <div className="text-xs text-[#3D3C38]">
                      <p className="font-semibold text-[#141413]">Instant Digital Fulfillment</p>
                      <p className="mt-0.5">
                        Your bag contains DRM-free E-Book editions only. No shipping address is
                        required.
                      </p>
                    </div>
                  </div>
                )}

                <div className="flex items-center justify-between pt-2">
                  <button
                    type="button"
                    onClick={onOpenCart}
                    className="text-sm font-medium text-[#575550] hover:text-[#141413] cursor-pointer"
                  >
                    Edit Bag
                  </button>
                  <button
                    type="button"
                    onClick={handleNextStep}
                    className="px-6 py-3 bg-[#E4000F] text-white text-sm font-medium rounded-md hover:bg-[#BE000C] transition-colors cursor-pointer"
                  >
                    {hasPhysicalItems ? 'Continue to Shipping' : 'Continue to Payment'}
                  </button>
                </div>
              </section>
            )}

            {activeStep.id === 'shipping' && hasPhysicalItems && (
              <section className="bg-white border border-[#E4E2DC] rounded-lg p-6 space-y-5">
                <h2 className="font-serif text-xl font-semibold text-[#141413]">
                  2. Shipping Destination &amp; Courier
                </h2>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="sm:col-span-2">
                    <label
                      htmlFor="checkout-street"
                      className="block text-xs font-medium text-[#575550] mb-1.5"
                    >
                      Street Address
                    </label>
                    <input
                      id="checkout-street"
                      type="text"
                      required
                      value={street}
                      onChange={(e) => setStreet(e.target.value)}
                      placeholder="Kimathi Street, Suite 4B"
                      className="w-full px-3.5 py-2.5 bg-[#F9F9F7] border border-[#DCD9D0] rounded-md text-sm text-[#141413] focus:outline-none focus:border-[#E4000F]"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="checkout-city"
                      className="block text-xs font-medium text-[#575550] mb-1.5"
                    >
                      City / Town
                    </label>
                    <input
                      id="checkout-city"
                      type="text"
                      required
                      value={city}
                      onChange={(e) => setCity(e.target.value)}
                      placeholder="Nairobi"
                      className="w-full px-3.5 py-2.5 bg-[#F9F9F7] border border-[#DCD9D0] rounded-md text-sm text-[#141413] focus:outline-none focus:border-[#E4000F]"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="checkout-postal"
                      className="block text-xs font-medium text-[#575550] mb-1.5"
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
                      className="w-full px-3.5 py-2.5 bg-[#F9F9F7] border border-[#DCD9D0] rounded-md text-sm text-[#141413] focus:outline-none focus:border-[#E4000F]"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="checkout-country"
                      className="block text-xs font-medium text-[#575550] mb-1.5"
                    >
                      Country
                    </label>
                    <input
                      id="checkout-country"
                      type="text"
                      required
                      value={country}
                      onChange={(e) => setCountry(e.target.value)}
                      className="w-full px-3.5 py-2.5 bg-[#F9F9F7] border border-[#DCD9D0] rounded-md text-sm text-[#141413] focus:outline-none focus:border-[#E4000F]"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="checkout-phone"
                      className="block text-xs font-medium text-[#575550] mb-1.5"
                    >
                      Delivery Phone (Optional)
                    </label>
                    <input
                      id="checkout-phone"
                      type="tel"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="+254 712 345 678"
                      className="w-full px-3.5 py-2.5 bg-[#F9F9F7] border border-[#DCD9D0] rounded-md text-sm text-[#141413] focus:outline-none focus:border-[#E4000F]"
                    />
                  </div>
                </div>

                <div className="pt-2 space-y-2.5">
                  <span className="block text-xs font-medium text-[#575550]">
                    Select Courier Service
                  </span>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <button
                      type="button"
                      onClick={() => setDeliveryMethod('standard')}
                      className={`p-4 text-left rounded-lg border transition-colors cursor-pointer ${
                        deliveryMethod === 'standard'
                          ? 'border-[#E4000F] bg-[#FDECEC]/50 ring-1 ring-[#E4000F]'
                          : 'border-[#E4E2DC] hover:bg-[#F9F9F7]'
                      }`}
                    >
                      <div className="flex items-center justify-between mb-1">
                        <span className="text-sm font-semibold text-[#141413]">
                          Standard Archival Post
                        </span>
                        <span className="text-sm font-semibold tabular-nums">
                          {subtotal >= FREE_SHIPPING_THRESHOLD_KES
                            ? 'Free'
                            : formatKES(STANDARD_SHIPPING_KES)}
                        </span>
                      </div>
                      <p className="text-xs text-[#6B6964]">Tracked 2–4 business days</p>
                    </button>

                    <button
                      type="button"
                      onClick={() => setDeliveryMethod('express')}
                      className={`p-4 text-left rounded-lg border transition-colors cursor-pointer ${
                        deliveryMethod === 'express'
                          ? 'border-[#E4000F] bg-[#FDECEC]/50 ring-1 ring-[#E4000F]'
                          : 'border-[#E4E2DC] hover:bg-[#F9F9F7]'
                      }`}
                    >
                      <div className="flex items-center justify-between mb-1">
                        <span className="text-sm font-semibold text-[#141413]">
                          Express Courier Dispatch
                        </span>
                        <span className="text-sm font-semibold tabular-nums">
                          {formatKES(EXPRESS_SHIPPING_KES)}
                        </span>
                      </div>
                      <p className="text-xs text-[#6B6964]">Same-day Nairobi / next-day national</p>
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
                    className="text-sm font-medium text-[#575550] hover:text-[#141413] cursor-pointer"
                  >
                    Back to Contact
                  </button>
                  <button
                    type="button"
                    onClick={handleNextStep}
                    className="px-6 py-3 bg-[#E4000F] text-white text-sm font-medium rounded-md hover:bg-[#BE000C] transition-colors cursor-pointer"
                  >
                    Continue to Payment
                  </button>
                </div>
              </section>
            )}

            {activeStep.id === 'payment' && (
              <section className="bg-white border border-[#E4E2DC] rounded-lg p-6 space-y-5">
                <div className="flex items-center justify-between">
                  <h2 className="font-serif text-xl font-semibold text-[#141413]">
                    {hasPhysicalItems ? '3. Payment Gateway' : '2. Payment Gateway'}
                  </h2>
                  <span className="text-xs text-[#6B6964]">PCI-DSS Tokenized</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      setPaymentMethod('mpesa');
                      setError(null);
                    }}
                    className={`p-3.5 rounded-lg border text-left flex items-center justify-between gap-2.5 cursor-pointer ${
                      paymentMethod === 'mpesa'
                        ? 'border-[#E4000F] bg-[#FDECEC]/50 ring-1 ring-[#E4000F]'
                        : 'border-[#E4E2DC] hover:bg-[#F9F9F7]'
                    }`}
                  >
                    <span className="inline-flex items-center gap-2.5">
                      <Smartphone className="w-4 h-4 text-[#16A34A]" />
                      <span className="text-sm font-medium text-[#141413]">M-Pesa</span>
                    </span>
                    <span className="text-[11px] font-medium text-[#15803D]">STK Push</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setPaymentMethod('card');
                      setError(null);
                    }}
                    className={`p-3.5 rounded-lg border text-left flex items-center gap-2.5 cursor-pointer ${
                      paymentMethod === 'card'
                        ? 'border-[#E4000F] bg-[#FDECEC]/50 ring-1 ring-[#E4000F]'
                        : 'border-[#E4E2DC] hover:bg-[#F9F9F7]'
                    }`}
                  >
                    <CreditCard className="w-4 h-4 text-[#D1000D]" />
                    <span className="text-sm font-medium text-[#141413]">Card</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setPaymentMethod('express_wallet');
                      setError(null);
                    }}
                    className={`p-3.5 rounded-lg border text-left flex items-center gap-2.5 cursor-pointer ${
                      paymentMethod === 'express_wallet'
                        ? 'border-[#E4000F] bg-[#FDECEC]/50 ring-1 ring-[#E4000F]'
                        : 'border-[#E4E2DC] hover:bg-[#F9F9F7]'
                    }`}
                  >
                    <ShieldCheck className="w-4 h-4 text-[#D1000D]" />
                    <span className="text-sm font-medium text-[#141413]">Express Pay</span>
                  </button>

                  {hasPhysicalItems && (
                    <button
                      type="button"
                      onClick={() => {
                        setPaymentMethod('cod');
                        setError(null);
                      }}
                      className={`p-3.5 rounded-lg border text-left flex items-center gap-2.5 cursor-pointer ${
                        paymentMethod === 'cod'
                          ? 'border-[#E4000F] bg-[#FDECEC]/50 ring-1 ring-[#E4000F]'
                          : 'border-[#E4E2DC] hover:bg-[#F9F9F7]'
                      }`}
                    >
                      <Truck className="w-4 h-4 text-[#D1000D]" />
                      <span className="text-sm font-medium text-[#141413]">Cash on Delivery</span>
                    </button>
                  )}
                </div>

                {paymentMethod === 'mpesa' && (
                  <div className="p-4 bg-[#F1F0EC] rounded-md space-y-3.5 text-sm text-[#3D3C38]">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="font-semibold text-[#141413]">
                          Lipa na M-Pesa (Instant STK Push)
                        </p>
                        <p className="text-xs text-[#575550] mt-0.5">
                          Paybill Merchant: <span className="font-mono text-[#141413]">Alder &amp; Folio Press</span> · Amount:{' '}
                          <span className="font-semibold text-[#141413] tabular-nums">
                            {formatKES(total)}
                          </span>
                        </p>
                      </div>
                    </div>

                    <div>
                      <label
                        htmlFor="mpesa-phone"
                        className="block text-xs font-medium text-[#575550] mb-1.5"
                      >
                        Safaricom M-Pesa Mobile Number
                      </label>
                      <input
                        id="mpesa-phone"
                        type="tel"
                        inputMode="tel"
                        required
                        value={mpesaPhone}
                        onChange={(e) => setMpesaPhone(e.target.value)}
                        placeholder="0712 345 678 or +254 712 345 678"
                        className="w-full px-3.5 py-2.5 bg-white border border-[#DCD9D0] rounded-md text-sm font-mono tabular-nums text-[#141413] focus:outline-none focus:border-[#E4000F]"
                      />
                      <p className="text-[11px] text-[#6B6964] mt-1.5">
                        An M-Pesa PIN prompt will appear on your phone to authorize{' '}
                        <span className="tabular-nums font-medium">{formatKES(total)}</span>.
                      </p>
                    </div>

                    {stkPromptStatus && (
                      <div
                        role="status"
                        className="p-3 bg-white border border-[#16A34A]/40 rounded-md text-xs font-medium text-[#141413] flex items-center gap-2"
                      >
                        <Smartphone className="w-4 h-4 text-[#16A34A] shrink-0" />
                        <span>{stkPromptStatus}</span>
                      </div>
                    )}
                  </div>
                )}

                {paymentMethod === 'card' && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
                    <div className="sm:col-span-2">
                      <label
                        htmlFor="card-number"
                        className="block text-xs font-medium text-[#575550] mb-1.5"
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
                        className="w-full px-3.5 py-2.5 bg-[#F9F9F7] border border-[#DCD9D0] rounded-md text-sm font-mono tabular-nums text-[#141413] focus:outline-none focus:border-[#E4000F]"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="card-expiry"
                        className="block text-xs font-medium text-[#575550] mb-1.5"
                      >
                        Expiration (MM/YY)
                      </label>
                      <input
                        id="card-expiry"
                        type="text"
                        inputMode="numeric"
                        required
                        value={cardExpiry}
                        onChange={(e) => setCardExpiry(formatExpiryInput(e.target.value))}
                        placeholder="09/29"
                        className="w-full px-3.5 py-2.5 bg-[#F9F9F7] border border-[#DCD9D0] rounded-md text-sm font-mono tabular-nums text-[#141413] focus:outline-none focus:border-[#E4000F]"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="card-cvc"
                        className="block text-xs font-medium text-[#575550] mb-1.5"
                      >
                        Security Code (CVC)
                      </label>
                      <input
                        id="card-cvc"
                        type="password"
                        inputMode="numeric"
                        required
                        maxLength={4}
                        value={cardCvc}
                        onChange={(e) => setCardCvc(e.target.value.replace(/\D/g, '').slice(0, 4))}
                        placeholder="123"
                        className="w-full px-3.5 py-2.5 bg-[#F9F9F7] border border-[#DCD9D0] rounded-md text-sm font-mono tabular-nums text-[#141413] focus:outline-none focus:border-[#E4000F]"
                      />
                    </div>
                  </div>
                )}

                {paymentMethod === 'express_wallet' && (
                  <div className="p-4 bg-[#F1F0EC] rounded-md text-sm text-[#3D3C38]">
                    Authorized via your verified Google account ({user.email}). Confirm below to
                    complete payment instantaneously.
                  </div>
                )}

                {paymentMethod === 'cod' && (
                  <div className="p-4 bg-[#F1F0EC] rounded-md text-sm text-[#3D3C38] space-y-3">
                    <div>
                      <p className="font-medium text-[#141413] tabular-nums">
                        Cash on Delivery Total: {formatKES(total)}
                      </p>
                      <p className="text-xs text-[#575550] mt-0.5">
                        Please ensure your phone number is reachable for courier handoff verification.
                      </p>
                    </div>
                    <div>
                      <label
                        htmlFor="cod-phone"
                        className="block text-xs font-medium text-[#575550] mb-1.5"
                      >
                        Courier Verification Phone
                      </label>
                      <input
                        id="cod-phone"
                        type="tel"
                        required
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder="+254 712 345 678"
                        className="w-full px-3.5 py-2.5 bg-white border border-[#DCD9D0] rounded-md text-sm text-[#141413] focus:outline-none focus:border-[#E4000F]"
                      />
                    </div>
                  </div>
                )}

                <div className="pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      setError(null);
                      setCurrentStep(hasPhysicalItems ? 'shipping' : 'contact');
                    }}
                    className="text-sm font-medium text-[#575550] hover:text-[#141413] cursor-pointer"
                  >
                    {hasPhysicalItems ? 'Back to Shipping' : 'Back to Contact'}
                  </button>
                </div>
              </section>
            )}

            {error && (
              <div
                role="alert"
                className="p-4 bg-[#FEF2F2] border border-[#FECACA] rounded-md text-sm text-[#991B1B]"
              >
                {error}
              </div>
            )}
          </div>

          {/* Right Sticky Order Summary */}
          <aside className="lg:col-span-5 lg:sticky lg:top-24 bg-white border border-[#E4E2DC] rounded-lg p-6 space-y-6">
            <h2 className="font-serif text-xl font-semibold text-[#141413]">
              Order Summary
            </h2>

            <div className="divide-y divide-[#ECEAE4]">
              {enrichedItems.map(({ item, book, edition }) => (
                <div key={item.id} className="py-3.5 flex items-center gap-3.5">
                  <div className="w-12 aspect-[3/4] bg-[#F1F0EC] border border-[#E4E2DC] rounded overflow-hidden shrink-0">
                    <BookImage
                      src={book.coverImage}
                      alt={book.title}
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="font-serif text-sm font-semibold text-[#141413] truncate">
                      {book.title}
                    </p>
                    <p className="text-xs text-[#6B6964] tabular-nums">
                      {edition.label} × {item.quantity}
                    </p>
                  </div>
                  <span className="text-sm font-medium text-[#141413] tabular-nums">
                    {formatKES(edition.price * item.quantity)}
                  </span>
                </div>
              ))}
            </div>

            <div className="pt-4 border-t border-[#E4E2DC] space-y-2.5 text-sm">
              <div className="flex justify-between text-[#575550]">
                <span>Subtotal</span>
                <span className="tabular-nums">{formatKES(subtotal)}</span>
              </div>
              <div className="flex justify-between text-[#575550]">
                <span>Shipping</span>
                <span className="tabular-nums">
                  {shippingCost === 0 ? 'Complimentary' : formatKES(shippingCost)}
                </span>
              </div>
              <div className="flex justify-between pt-3 border-t border-[#ECEAE4] text-base font-semibold text-[#141413]">
                <span>Total</span>
                <span className="tabular-nums">{formatKES(total)}</span>
              </div>
            </div>

            {activeStep.id === 'payment' ? (
              <button
                type="submit"
                disabled={submitting}
                className="w-full py-3.5 px-5 bg-[#E4000F] text-white text-sm font-medium rounded-md hover:bg-[#BE000C] disabled:opacity-60 transition-colors cursor-pointer flex items-center justify-center gap-2 tabular-nums"
              >
                <Lock className="w-4 h-4" />
                <span>
                  {submitting
                    ? paymentMethod === 'mpesa'
                      ? 'Confirming M-Pesa STK Push...'
                      : 'Confirming Order...'
                    : paymentMethod === 'mpesa'
                      ? `Pay with M-Pesa — ${formatKES(total)}`
                      : paymentMethod === 'cod'
                        ? `Confirm COD Order — ${formatKES(total)}`
                        : `Pay & Place Order — ${formatKES(total)}`}
                </span>
              </button>
            ) : (
              <button
                type="button"
                onClick={handleNextStep}
                className="w-full py-3.5 px-5 bg-[#E4000F] text-white text-sm font-medium rounded-md hover:bg-[#BE000C] transition-colors cursor-pointer"
              >
                {activeStep.id === 'contact'
                  ? hasPhysicalItems
                    ? 'Continue to Shipping'
                    : 'Continue to Payment'
                  : 'Continue to Payment'}
              </button>
            )}

            <div className="flex items-center justify-center gap-2 text-xs text-[#6B6964]">
              <Package className="w-3.5 h-3.5" />
              <span>Tracked courier dispatch &amp; 30-day archival return guarantee</span>
            </div>
          </aside>
        </form>
      )}
    </div>
  );
}
