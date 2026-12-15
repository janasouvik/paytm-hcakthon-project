export const PAYMENT_CHANNELS = [
  'UPI',
  'QR',
  'DEBIT_CARD',
  'CREDIT_CARD',
  'WALLET',
  'POS',
] as const;

export type PaymentChannel = (typeof PAYMENT_CHANNELS)[number];

export const CHANNEL_META: Record<
  PaymentChannel,
  { displayName: string; defaultAssumedMdrPercent: number; settlementDays: number; color: string }
> = {
  UPI: {
    displayName: 'UPI Intent & Collect',
    defaultAssumedMdrPercent: 0.15,
    settlementDays: 1,
    color: '#00BAF2',
  },
  QR: {
    displayName: 'Paytm / Dynamic QR',
    defaultAssumedMdrPercent: 0.10,
    settlementDays: 1,
    color: '#102A43',
  },
  DEBIT_CARD: {
    displayName: 'Debit Cards',
    defaultAssumedMdrPercent: 0.85,
    settlementDays: 2,
    color: '#2B6CB0',
  },
  CREDIT_CARD: {
    displayName: 'Credit Cards',
    defaultAssumedMdrPercent: 1.95,
    settlementDays: 2,
    color: '#D94B4B',
  },
  WALLET: {
    displayName: 'Digital Wallets',
    defaultAssumedMdrPercent: 1.20,
    settlementDays: 1,
    color: '#D99024',
  },
  POS: {
    displayName: 'POS Terminal',
    defaultAssumedMdrPercent: 1.45,
    settlementDays: 2,
    color: '#16845B',
  },
};

export const MDR_ASSUMPTION_DISCLAIMER =
  'MDR percentages displayed are configurable prototype assumptions for analytical modeling and do not represent official Paytm commercial pricing.';

export const TRANSACTION_STATUSES = ['SUCCESS', 'FAILED', 'REFUNDED'] as const;
export type TransactionStatus = (typeof TRANSACTION_STATUSES)[number];
