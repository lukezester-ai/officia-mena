declare module 'framer-motion' {
  import type { ComponentType, HTMLAttributes } from 'react';

  type MotionDivProps = HTMLAttributes<HTMLDivElement> & {
    initial?: unknown;
    animate?: unknown;
    transition?: unknown;
    whileHover?: unknown;
  };

  export const motion: { div: ComponentType<MotionDivProps> };
}

declare module 'stripe' {
  namespace Stripe {
    interface Event { id: string; type: string; data: { object: unknown } }
    interface Subscription {
      id: string;
      customer: string | { id: string };
      status: string;
      metadata: Record<string, string>;
      items: { data: Array<{ current_period_end?: number }> };
    }
    namespace Checkout {
      interface Session {
        subscription: string | Subscription | null;
        metadata: Record<string, string> | null;
        amount_total: number | null;
        currency: string | null;
        customer: string | { id: string } | null;
        customer_details: { email?: string | null } | null;
      }
    }
  }

  class Stripe {
    constructor(secretKey: string, options?: { apiVersion?: string; appInfo?: { name: string; version: string } });
    webhooks: { constructEvent(payload: string, signature: string, secret: string): Stripe.Event };
    subscriptions: { retrieve(id: string): Promise<Stripe.Subscription> };
    customers: { create(input: Record<string, unknown>): Promise<{ id: string }> };
    checkout: { sessions: { create(input: Record<string, unknown>): Promise<{ id: string; url?: string | null }> } };
    billingPortal: { sessions: { create(input: Record<string, unknown>): Promise<{ id: string; url?: string | null }> } };
  }

  export default Stripe;
}
