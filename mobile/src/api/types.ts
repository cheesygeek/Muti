// Miroir des formes retournees par l'API mobile (src/routes/mobileApi.ts cote serveur).

export interface User {
  id: number;
  email: string | null;
  email_verified_at: string | null;
  first_name: string | null;
  last_name: string | null;
  phone_number: string;
  name: string | null;
  role: "borrower" | "lender" | null;
  kyc_status: "pending" | "submitted" | "verified" | "rejected";
  created_at: string;
}

export type LoanStatus = "requested" | "active" | "repaid" | "late" | "cancelled";

export interface Loan {
  id: number;
  borrower_id: number;
  amount: number;
  tenor_days: number;
  status: LoanStatus;
  requested_at: string;
  funded_at: string | null;
  due_at: string | null;
  repaid_at: string | null;
  interest_amount: number | null;
  late_fee_applied: number | null;
  amount_due?: number;
}

export interface LoanWindowStatus {
  open: boolean;
  openDay: number;
  closeDay: number;
}

export interface AuthResponse {
  accessToken: string;
  refreshToken: string;
  accessTokenExpiresAt: number;
  user: User;
}

export interface LenderRequest {
  id: number;
  amount: number;
  tenor_days: number;
  requested_at: string;
  lender_return: number;
}

export interface LenderFunding {
  id: number;
  loan_id: number;
  amount: number;
  status: LoanStatus;
  funded_at: string;
  due_at: string | null;
  repaid_at: string | null;
  expected_return: number;
}

// Paiement Wave en cours. checkout_url : page Wave a ouvrir pour payer (entrants ouverts).
export interface Payment {
  id: number;
  kind: "funding" | "disbursement" | "repayment" | "lender_payout";
  direction: "in" | "out";
  loan_id: number;
  amount: number;
  status: "pending" | "succeeded" | "failed" | "expired" | "refunded";
  checkout_url: string | null;
  error: string | null;
}

export interface PaymentStart {
  payment: Payment;
  mode: "live" | "mock";
}
