import { EventEmitter } from 'node:events';

export interface PaymentStreamPayload {
  order: unknown;
  payment: unknown;
}

const emitter = new EventEmitter();
emitter.setMaxListeners(200);

export function emitPaymentUpdate(transactionRef: string, payload: PaymentStreamPayload): void {
  if (!transactionRef) return;
  emitter.emit(`tx:${transactionRef}`, payload);
}

export function subscribePaymentUpdate(
  transactionRef: string,
  listener: (payload: PaymentStreamPayload) => void
): () => void {
  const channel = `tx:${transactionRef}`;
  emitter.on(channel, listener);
  return () => {
    emitter.off(channel, listener);
  };
}
