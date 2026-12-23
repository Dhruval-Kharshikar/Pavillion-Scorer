export type SubscriptionPlan = 'free' | 'pro' | 'admin';
export type BillingCycle = 'monthly' | 'yearly';
export type SubscriptionStatus = 'active' | 'inactive' | 'canceled' | 'expired';

export interface UserSubscription {
  plan: SubscriptionPlan;
  status: SubscriptionStatus;
  billingCycle?: BillingCycle;
  validUntilMs?: number;
  subscribedAtMs?: number;
  orderId?: string;
  paymentId?: string;
  proof?: string;
}

export interface PricingPlanConfig {
  id: 'pro';
  name: string;
  tagline: string;
  priceMonthlyINR: number;
  priceYearlyINR: number;
  features: string[];
}

export const PRO_PLAN_CONFIG: PricingPlanConfig = {
  id: 'pro',
  name: 'Pavilion Pro',
  tagline: 'AI Live Commentary & AI MVP Analysis for serious cricket scorers and clubs.',
  priceMonthlyINR: 149,
  priceYearlyINR: 1199,
  features: [
    'AI Live Commentary in 24 languages (English, Hinglish + 22 Indian regional languages)',
    'AI Match MVP Spotlight with in-depth player impact verdicts',
    'Automatic delivery-by-delivery commentary generation',
    'Unlimited scoring, scorecards, partnerships & spectator sharing',
    'Priority generation queue & 1,500 deliveries/month fair-use quota',
  ],
};
