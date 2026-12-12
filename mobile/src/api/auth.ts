import { ApiError, apiPost, clearSession, getRefreshToken, publicPost, saveSession } from "./client";
import type { AuthResponse, User } from "./types";

export const MIN_PASSWORD_LENGTH = 12;

// Ecran d'arrivee selon l'etat du compte : documents d'identite d'abord, puis
// l'espace emprunteur ou preteur.
export function homeRouteFor(user: User): "/kyc" | "/lender" | "/home" {
  if (user.kyc_status !== "verified") return "/kyc";
  return user.role === "lender" ? "/lender" : "/home";
}

export interface RegisterInput {
  email: string;
  password: string;
  firstName: string;
  lastName: string;
  phone: string;
  role: "borrower" | "lender";
}

export async function register(input: RegisterInput): Promise<User> {
  const res = await publicPost<AuthResponse>("/api/auth/register", input);
  await saveSession(res);
  return res.user;
}

export async function login(email: string, password: string): Promise<User> {
  const res = await publicPost<AuthResponse>("/api/auth/login", { email, password });
  await saveSession(res);
  return res.user;
}

export async function logout(): Promise<void> {
  const refreshToken = await getRefreshToken();
  try {
    if (refreshToken) await publicPost("/api/auth/logout", { refreshToken });
  } catch {
    // hors ligne : on se deconnecte quand meme localement
  }
  await clearSession();
}

export const forgotPassword = (email: string) => publicPost<void>("/api/auth/forgot-password", { email });

export const resetPassword = (token: string, newPassword: string) =>
  publicPost<void>("/api/auth/reset-password", { token, newPassword });

export async function verifyEmail(token: string): Promise<User> {
  return (await publicPost<{ user: User }>("/api/auth/verify-email", { token })).user;
}

export const resendVerification = () => apiPost<void>("/api/auth/resend-verification");

export async function changePassword(currentPassword: string, newPassword: string): Promise<void> {
  const res = await apiPost<AuthResponse>("/api/auth/change-password", { currentPassword, newPassword });
  await saveSession(res); // les autres appareils sont deconnectes, celui-ci garde une session neuve
}

export function errorMessage(err: unknown, fallback: string): string {
  return err instanceof ApiError || err instanceof Error ? err.message : fallback;
}
