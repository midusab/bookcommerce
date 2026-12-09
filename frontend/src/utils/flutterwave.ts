import type { FlutterwaveInlineConfig } from '../types/bookstore';

export interface FlutterwaveModalResult {
  status: 'successful' | 'completed' | 'cancelled' | 'failed';
  transactionId?: string;
  txRef?: string;
}

interface FlutterwaveCheckoutCallbackPayload {
  status?: string;
  transaction_id?: number | string;
  tx_ref?: string;
}

declare global {
  interface Window {
    FlutterwaveCheckout?: (
      options: FlutterwaveInlineConfig & {
        callback: (data: FlutterwaveCheckoutCallbackPayload) => void;
        onclose: (incomplete?: boolean) => void;
      }
    ) => { close?: () => void };
  }
}

const FLW_SCRIPT_SRC = 'https://checkout.flutterwave.com/v3.js';
let scriptPromise: Promise<void> | null = null;

export function loadFlutterwaveInlineScript(): Promise<void> {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('Browser window unavailable.'));
  }
  if (typeof window.FlutterwaveCheckout === 'function') {
    return Promise.resolve();
  }
  if (scriptPromise) {
    return scriptPromise;
  }

  scriptPromise = new Promise<void>((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(
      `script[src="${FLW_SCRIPT_SRC}"]`
    );
    if (existing) {
      existing.addEventListener('load', () => resolve(), { once: true });
      existing.addEventListener(
        'error',
        () => reject(new Error('Failed to load Flutterwave Inline SDK.')),
        { once: true }
      );
      return;
    }

    const script = document.createElement('script');
    script.src = FLW_SCRIPT_SRC;
    script.async = true;
    script.onload = () => {
      if (typeof window.FlutterwaveCheckout === 'function') {
        resolve();
      } else {
        scriptPromise = null;
        reject(new Error('Flutterwave Inline SDK initialized without checkout handler.'));
      }
    };
    script.onerror = () => {
      scriptPromise = null;
      reject(new Error('Unable to load Flutterwave Inline checkout script.'));
    };
    document.head.appendChild(script);
  });

  return scriptPromise;
}

export async function launchFlutterwaveInline(
  config: FlutterwaveInlineConfig
): Promise<FlutterwaveModalResult> {
  await loadFlutterwaveInlineScript();

  if (typeof window.FlutterwaveCheckout !== 'function') {
    throw new Error('Flutterwave Inline checkout is unavailable right now.');
  }

  return new Promise<FlutterwaveModalResult>((resolve) => {
    let settled = false;
    const finish = (result: FlutterwaveModalResult) => {
      if (settled) return;
      settled = true;
      resolve(result);
    };

    const modal = window.FlutterwaveCheckout!({
      ...config,
      callback: (data) => {
        const rawStatus = String(data?.status || '').toLowerCase();
        const txId = data?.transaction_id ? String(data.transaction_id) : undefined;
        const txRef = data?.tx_ref ? String(data.tx_ref) : config.tx_ref;
        try {
          modal?.close?.();
        } catch {
          // Ignore modal close errors
        }
        if ((rawStatus === 'successful' || rawStatus === 'completed') && txId) {
          finish({
            status: rawStatus === 'completed' ? 'completed' : 'successful',
            transactionId: txId,
            txRef,
          });
        } else {
          finish({
            status: rawStatus === 'cancelled' ? 'cancelled' : 'failed',
            transactionId: txId,
            txRef,
          });
        }
      },
      onclose: () => {
        finish({ status: 'cancelled', txRef: config.tx_ref });
      },
    });
  });
}
