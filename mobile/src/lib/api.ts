import Constants from "expo-constants";
import { Platform } from "react-native";
import * as SecureStore from "expo-secure-store";

/**
 * Base URL of the DocuCheck API.
 *
 * Priority:
 *  1. A value the user saved in the app (Settings screen).
 *  2. EXPO_PUBLIC_API_URL from the environment / .env file.
 *  3. The value baked into app.json "extra.apiUrl".
 *  4. In Expo Go, the dev machine's host (so a phone on the same Wi-Fi reaches
 *     the laptop automatically).
 *  5. A sensible default for the current platform.
 */
const DEFAULT_ANDROID_EMULATOR = "http://10.0.2.2:4000";
const API_PORT = 4000;

let cachedBaseUrl: string | null = null;

function devHostFromExpo(): string | null {
  const hostUri =
    Constants.expoConfig?.hostUri ||
    (Constants as unknown as { expoGoConfig?: { debuggerHost?: string } })
      .expoGoConfig?.debuggerHost ||
    null;
  if (!hostUri) return null;
  const host = hostUri.split(":")[0];
  if (!host) return null;
  return `http://${host}:${API_PORT}`;
}

export function defaultBaseUrl(): string {
  const fromEnv = process.env.EXPO_PUBLIC_API_URL;
  if (fromEnv) return fromEnv.replace(/\/$/, "");
  const extra = (Constants.expoConfig?.extra as Record<string, unknown> | undefined)
    ?.apiUrl;
  if (typeof extra === "string" && extra) return extra.replace(/\/$/, "");
  // Android emulators reach the host machine through 10.0.2.2.
  if (Platform.OS === "android" && !Constants.isDevice) {
    return DEFAULT_ANDROID_EMULATOR;
  }
  // Expo Go on a physical device: use the same host that serves the bundle.
  const devHost = devHostFromExpo();
  if (devHost) return devHost;
  return `http://localhost:${API_PORT}`;
}

const BASE_URL_KEY = "docucheck_api_base_url";
const TOKEN_KEY = "docucheck_session_token";

export async function getBaseUrl(): Promise<string> {
  if (cachedBaseUrl) return cachedBaseUrl;
  const stored = await SecureStore.getItemAsync(BASE_URL_KEY);
  cachedBaseUrl = stored || defaultBaseUrl();
  return cachedBaseUrl;
}

export async function setBaseUrl(url: string): Promise<void> {
  const clean = url.trim().replace(/\/$/, "");
  await SecureStore.setItemAsync(BASE_URL_KEY, clean);
  cachedBaseUrl = clean;
}

export async function getToken(): Promise<string | null> {
  return SecureStore.getItemAsync(TOKEN_KEY);
}

export async function setToken(token: string | null): Promise<void> {
  if (token) await SecureStore.setItemAsync(TOKEN_KEY, token);
  else await SecureStore.deleteItemAsync(TOKEN_KEY);
}

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

type Options = RequestInit & { skipAuthRedirect?: boolean };

export async function api<T = any>(
  path: string,
  options: Options = {},
): Promise<T> {
  const base = await getBaseUrl();
  const token = await getToken();
  const headers: Record<string, string> = {
    Accept: "application/json",
    ...((options.headers as Record<string, string>) || {}),
  };
  if (token) headers.Authorization = `Bearer ${token}`;

  let body = options.body;
  if (body && !(body instanceof FormData) && typeof body === "string") {
    headers["Content-Type"] = "application/json";
  }

  let res: Response;
  try {
    res = await fetch(`${base}${path}`, { ...options, headers });
  } catch {
    throw new ApiError(
      `Cannot reach the DocuCheck server at ${base}. Check the server address in Settings.`,
      0,
    );
  }

  const text = await res.text();
  let data: any = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = { error: text };
  }
  if (!res.ok) {
    throw new ApiError(data?.error || `Request failed (${res.status})`, res.status);
  }
  return data as T;
}

export function fileFromUri(
  uri: string,
  name: string,
  type: string,
): FormData {
  const form = new FormData();
  form.append("file", {
    uri,
    name,
    type,
  } as unknown as Blob);
  return form;
}
