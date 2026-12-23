
import { supabase } from "./supabase";

const API_URL = (
  import.meta.env.VITE_API_URL || ""
).replace(/\/+$/, "");

async function getAccessToken() {
  if (!supabase) {
    throw new Error("Authentication is not configured.");
  }

  const { data, error } = await supabase.auth.getSession();

  if (error) throw error;

  const token = data.session?.access_token;

  if (!token) {
    throw new Error("Your session has expired. Please sign in again.");
  }

  return token;
}

export async function apiRequest(
  endpoint,
  {
    method = "GET",
    body,
    headers = {}
  } = {}
) {
  if (!API_URL) {
    throw new Error("HOSPIQ API URL has not been configured.");
  }

  if (!endpoint.startsWith("/")) {
    throw new Error("API endpoint must start with /.");
  }

  const token = await getAccessToken();

  const response = await fetch(`${API_URL}${endpoint}`, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      ...(body !== undefined
        ? { "Content-Type": "application/json" }
        : {}),
      ...headers
    },
    ...(body !== undefined
      ? { body: JSON.stringify(body) }
      : {})
  });

  const contentType = response.headers.get("content-type") || "";

  let result;

  if (contentType.includes("application/json")) {
    result = await response.json();
  } else {
    result = await response.text();
  }

  if (!response.ok) {
    const message =
      typeof result === "object" && result !== null
        ? result.error || result.message
        : result;

    throw new Error(
      message || `Request failed (${response.status}).`
    );
  }

  return result;
}

export async function getMyWorkspace() {
  return apiRequest("/api/me");
}

export async function checkApiHealth() {
  if (!API_URL) {
    throw new Error("HOSPIQ API URL has not been configured.");
  }

  const response = await fetch(`${API_URL}/api/health`);

  if (!response.ok) {
    throw new Error("HOSPIQ backend is currently unavailable.");
  }

  return response.json();
}
