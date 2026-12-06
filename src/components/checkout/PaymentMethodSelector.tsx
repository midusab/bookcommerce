import type { CurrencyCode } from '../../types/bookstore';

export type ActiveCheckoutMethod = 'mpesa' | 'flutterwave_card';

interface PaymentMethodSelectorProps {
  countryCode: string;
  mpesaRegionSupported: boolean;
  selectedCurrency: CurrencyCode;
  paymentMethod: ActiveCheckoutMethod;
  disabled?: boolean;
  onSelectMethod: (method: ActiveCheckoutMethod) => void;
}

function MpesaMark() {
  return (
    <span className="inline-flex items-center justify-center px-2 py-1 rounded-md bg-[#E8F8EE] border border-[#16A34A]/25 text-[11px] font-bold tracking-tight text-[#15803D] shrink-0">
      M-PESA
    </span>
  );
}

function CardNetworkMarks() {
  return (
    <span className="inline-flex items-center gap-1.5 shrink-0" aria-hidden="true">
      {/* Clean crisp Visa wordmark badge */}
      <span className="inline-flex items-center justify-center px-2 py-1 rounded-md bg-[#F5F5F7] border border-black/10 text-[10px] font-extrabold tracking-wider text-[#1A1F71]">
        VISA
      </span>
      {/* Clean crisp Mastercard interlocking circles mark */}
      <span className="inline-flex items-center justify-center px-1.5 py-1 rounded-md bg-[#F5F5F7] border border-black/10">
        <svg className="w-5 h-3.5" viewBox="0 0 24 16" fill="none">
          <circle cx="9" cy="8" r="6" fill="#EB001B" />
          <circle cx="15" cy="8" r="6" fill="#F79E1B" fillOpacity="0.9" />
        </svg>
      </span>
    </span>
  );
}

export function PaymentMethodSelector({
  countryCode,
  mpesaRegionSupported,
  selectedCurrency,
  paymentMethod,
  disabled = false,
  onSelectMethod,
}: PaymentMethodSelectorProps) {
  const isKenya = countryCode.toUpperCase() === 'KE';
  const showMpesaOption = isKenya || mpesaRegionSupported || selectedCurrency === 'KES';

  const methods: {
    id: ActiveCheckoutMethod;
    title: string;
    subtitle: string;
    mark: 'mpesa' | 'card';
  }[] = isKenya
    ? [
        {
          id: 'mpesa',
          title: 'Pay with M-Pesa',
          subtitle: 'Safaricom STK Push · Settles instantly in KES',
          mark: 'mpesa',
        },
        {
          id: 'flutterwave_card',
          title: 'Debit or Credit Card',
          subtitle: 'Visa & Mastercard · Processed by Flutterwave',
          mark: 'card',
        },
      ]
    : showMpesaOption
      ? [
          {
            id: 'flutterwave_card',
            title: 'Debit or Credit Card',
            subtitle: `Visa & Mastercard · Pay in ${selectedCurrency} via Flutterwave`,
            mark: 'card',
          },
          {
            id: 'mpesa',
            title: 'Pay with M-Pesa',
            subtitle: 'Safaricom STK Push · Settles in KES',
            mark: 'mpesa',
          },
        ]
      : [
          {
            id: 'flutterwave_card',
            title: 'Debit or Credit Card',
            subtitle: `Visa & Mastercard · Pay in ${selectedCurrency} via Flutterwave`,
            mark: 'card',
          },
        ];

  return (
    <fieldset disabled={disabled} className="space-y-2.5">
      <legend className="text-xs font-semibold text-[#1D1D1F]">Payment method</legend>

      <div
        role="radiogroup"
        aria-label="Choose payment method"
        className="space-y-2.5"
      >
        {methods.map((option) => {
          const isSelected = paymentMethod === option.id;
          return (
            <button
              key={option.id}
              type="button"
              role="radio"
              aria-checked={isSelected}
              disabled={disabled}
              onClick={() => onSelectMethod(option.id)}
              className={`w-full min-h-[56px] px-4 py-3.5 rounded-xl border text-left flex items-center justify-between gap-3 transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1E90FF] ${
                isSelected
                  ? 'bg-[#F8FBFF] border-[#1E90FF] ring-1 ring-[#1E90FF]/25'
                  : 'bg-white border-[#D2D2D7] hover:border-[#86868B]'
              }`}
            >
              <span className="flex items-center gap-3 min-w-0">
                <span
                  aria-hidden="true"
                  className={`w-4 h-4 rounded-full border flex items-center justify-center shrink-0 ${
                    isSelected
                      ? 'border-[#1E90FF] bg-[#1E90FF]'
                      : 'border-[#86868B] bg-white'
                  }`}
                >
                  {isSelected && <span className="w-1.5 h-1.5 rounded-full bg-white" />}
                </span>

                <span className="min-w-0">
                  <span className="block text-sm font-semibold text-[#1D1D1F]">
                    {option.title}
                  </span>
                  <span className="block text-xs text-[#6E6E73] mt-0.5">
                    {option.subtitle}
                  </span>
                </span>
              </span>

              {option.mark === 'mpesa' ? <MpesaMark /> : <CardNetworkMarks />}
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}
