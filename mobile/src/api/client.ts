import { Platform } from "react-native";
import Constants from "expo-constants";
import * as SecureStore from "expo-secure-store";
// fetch de expo/fetch reconnait les instances File d'expo-file-system dans
// un FormData - le fetch global de React Native ne les gere pas (erreur
// "Unsupported FormDataPart implementation").
import { fetch as expoFetch } from "expo/fetch";

const TOKEN_KEY = "muti_token";

// Sur le web, le site est servi par le meme serveur que l'API : on appelle
// donc la meme origine (aucun CORS a gerer). Sur iOS/Android, on vise l'URL
// du serveur deploye.
export const API_BASE_URL =
  Platform.OS === "web"
    ? ""
    : (Constants.expoConfig?.extra?.apiBaseUrl as string | undefined) ??
      "https://soutraly-production.up.railway.app";

// SecureStore n'existe pas sur le web : on y utilise localStorage.
const isWeb = Platform.OS === "web";

export async function getToken(): Promise<string | null> {
  if (isWeb) return window.localStorage.getItem(TOKEN_KEY);
  return SecureStore.getItemAsync(TOKEN_KEY);
}

export async function setToken(token: string): Promise<void> {
  if (isWeb) {
    window.localStorage.setItem(TOKEN_KEY, token);
    return;
  }
  await SecureStore.setItemAsync(TOKEN_KEY, token);
}

export async function clearToken(): Promise<void> {
  if (isWeb) {
    window.localStorage.removeItem(TOKEN_KEY);
    return;
  }
  await SecureStore.deleteItemAsync(TOKEN_KEY);
}

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

async function parseErrorBody(res: { json: () => Promise<any>; status: number }): Promise<string> {
  try {
    const body = await res.json();
    return body?.error ?? `Erreur ${res.status}`;
  } catch {
    return `Erreur ${res.status}`;
  }
}

async function withAuthHeaders(extra?: HeadersInit): Promise<HeadersInit> {
  const token = await getToken();
  return {
    ...(extra ?? {}),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
}

export async function apiGet<T>(path: string): Promise<T> {
  const res = await fetch(`${API_BASE_URL}${path}`, { headers: await withAuthHeaders() });
  if (!res.ok) throw new ApiError(res.status, await parseErrorBody(res));
  return res.json() as Promise<T>;
}

export async function apiPost<T>(path: string, body?: unknown): Promise<T> {
  const res = await fetch(`${API_BASE_URL}${path}`, {
    method: "POST",
    headers: await withAuthHeaders({ "Content-Type": "application/json" }),
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  if (!res.ok) throw new ApiError(res.status, await parseErrorBody(res));
  return res.json() as Promise<T>;
}

export async function apiUpload<T>(path: string, formData: FormData): Promise<T> {
  const res = await expoFetch(`${API_BASE_URL}${path}`, {
    method: "POST",
    headers: (await withAuthHeaders()) as Record<string, string>,
    body: formData as unknown as BodyInit,
  });
  if (!res.ok) throw new ApiError(res.status, await parseErrorBody(res));
  return res.json() as Promise<T>;
}
