import { Platform } from "react-native";
import Constants from "expo-constants";
import * as SecureStore from "expo-secure-store";
// fetch de expo/fetch reconnait les instances File d'expo-file-system dans
// un FormData - le fetch global de React Native ne les gere pas (erreur
// "Unsupported FormDataPart implementation").
import { fetch as expoFetch } from "expo/fetch";

const ACCESS_KEY = "muti_access_token";
const REFRESH_KEY = "muti_refresh_token";
const EXPIRES_KEY = "muti_access_expires_at";

// Sur le web, le site est servi par le meme serveur que l'API : on appelle
// donc la meme origine (aucun CORS a gerer). Sur iOS/Android, on vise l'URL
// du serveur deploye.
export const API_BASE_URL =
  Platform.OS === "web"
    ? ""
    : (Constants.expoConfig?.extra?.apiBaseUrl as string | undefined) ??
      "https://www.muti-pay.com";

// SecureStore n'existe pas sur le web : on y utilise localStorage.
const isWeb = Platform.OS === "web";

async function storeGet(key: string): Promise<string | null> {
  if (isWeb) return window.localStorage.getItem(key);
  return SecureStore.getItemAsync(key);
}
async function storeSet(key: string, value: string): Promise<void> {
  if (isWeb) window.localStorage.setItem(key, value);
  else await SecureStore.setItemAsync(key, value);
}
async function storeDelete(key: string): Promise<void> {
  if (isWeb) window.localStorage.removeItem(key);
  else await SecureStore.deleteItemAsync(key);
}

export interface Session {
  accessToken: string;
  refreshToken: string;
  accessTokenExpiresAt: number;
}

export async function saveSession(session: Session): Promise<void> {
  await storeSet(ACCESS_KEY, session.accessToken);
  await storeSet(REFRESH_KEY, session.refreshToken);
  await storeSet(EXPIRES_KEY, String(session.accessTokenExpiresAt));
}

export async function clearSession(): Promise<void> {
  await storeDelete(ACCESS_KEY);
  await storeDelete(REFRESH_KEY);
  await storeDelete(EXPIRES_KEY);
}

export async function hasSession(): Promise<boolean> {
  return (await storeGet(REFRESH_KEY)) !== null;
}

export async function getRefreshToken(): Promise<string | null> {
  return storeGet(REFRESH_KEY);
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

// ------------------------------------------------- Rafraichissement de session

// Un seul rafraichissement a la fois : le jeton de rafraichissement est a
// usage unique cote serveur, deux appels simultanes feraient echouer le second.
let refreshing: Promise<boolean> | null = null;

async function refreshSession(): Promise<boolean> {
  if (!refreshing) {
    refreshing = (async () => {
      const refreshToken = await getRefreshToken();
      if (!refreshToken) return false;
      try {
        const res = await fetch(`${API_BASE_URL}/api/auth/refresh`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ refreshToken }),
        });
        if (!res.ok) {
          // Jeton refuse (expire, revoque) : la session est terminee. Une simple
          // panne reseau, elle, ne deconnecte pas.
          if (res.status === 401) await clearSession();
          return false;
        }
        await saveSession((await res.json()) as Session);
        return true;
      } catch {
        return false;
      } finally {
        refreshing = null;
      }
    })();
  }
  return refreshing;
}

// Renouvelle le jeton d'acces un peu avant son expiration.
async function ensureFreshAccessToken(): Promise<void> {
  const expiresAt = Number(await storeGet(EXPIRES_KEY));
  if (expiresAt && expiresAt - Date.now() < 60_000) await refreshSession();
}

async function authHeaders(extra?: Record<string, string>): Promise<Record<string, string>> {
  await ensureFreshAccessToken();
  const token = await storeGet(ACCESS_KEY);
  return { ...(extra ?? {}), ...(token ? { Authorization: `Bearer ${token}` } : {}) };
}

// Envoie la requete ; en cas de 401, tente un rafraichissement puis rejoue une fois.
async function authedFetch(path: string, init: () => Promise<RequestInit>, retry = true): Promise<Response> {
  const res = await fetch(`${API_BASE_URL}${path}`, await init());
  if (res.status === 401 && retry && (await refreshSession())) return authedFetch(path, init, false);
  return res;
}

export async function apiGet<T>(path: string): Promise<T> {
  const res = await authedFetch(path, async () => ({ headers: await authHeaders() }));
  if (!res.ok) throw new ApiError(res.status, await parseErrorBody(res));
  return res.json() as Promise<T>;
}

export async function apiPost<T>(path: string, body?: unknown): Promise<T> {
  const res = await authedFetch(path, async () => ({
    method: "POST",
    headers: await authHeaders({ "Content-Type": "application/json" }),
    body: body !== undefined ? JSON.stringify(body) : undefined,
  }));
  if (!res.ok) throw new ApiError(res.status, await parseErrorBody(res));
  return res.status === 204 ? (undefined as T) : (res.json() as Promise<T>);
}

// Requetes sans session (connexion, inscription, mot de passe oublie...).
export async function publicPost<T>(path: string, body?: unknown): Promise<T> {
  const res = await fetch(`${API_BASE_URL}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  if (!res.ok) throw new ApiError(res.status, await parseErrorBody(res));
  return res.status === 204 ? (undefined as T) : (res.json() as Promise<T>);
}

export async function apiUpload<T>(path: string, formData: FormData): Promise<T> {
  const res = await expoFetch(`${API_BASE_URL}${path}`, {
    method: "POST",
    headers: await authHeaders(),
    body: formData as unknown as BodyInit,
  });
  if (!res.ok) throw new ApiError(res.status, await parseErrorBody(res));
  return res.json() as Promise<T>;
}
