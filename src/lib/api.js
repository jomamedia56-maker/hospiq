
import { supabase } from "./supabase";

const API_URL = (
  import.meta.env.VITE_API_URL || ""
).replace(/\/+$/, "");

const REQUEST_TIMEOUT = 30000;

export class ApiError extends Error {
  constructor(message, status = 0, data = null) {
    super(message);

    this.name = "ApiError";
    this.status = status;
    this.data = data;
    this.code = data?.code || null;
  }
}

async function getAccessToken() {
  if (!supabase) {
    throw new ApiError(
      "Authentication is not configured."
    );
  }

  const { data, error } = await supabase.auth.getSession();

  if (error) {
    throw new ApiError(
      "Unable to retrieve your authentication session."
    );
  }

  const token = data.session?.access_token;

  if (!token) {
    throw new ApiError(
      "Your session has expired. Please sign in again.",
      401
    );
  }

  return token;
}

async function parseResponse(response) {
  const contentType =
    response.headers.get("content-type") || "";

  if (response.status === 204) {
    return null;
  }

  if (contentType.includes("application/json")) {
    try {
      return await response.json();
    } catch {
      return null;
    }
  }

  try {
    return await response.text();
  } catch {
    return null;
  }
}

function getErrorMessage(result, status) {
  if (typeof result === "object" && result !== null) {
    return (
      result.error ||
      result.message ||
      `Request failed (${status}).`
    );
  }

  if (typeof result === "string" && result.trim()) {
    return result;
  }

  return `Request failed (${status}).`;
}

export async function apiRequest(
  endpoint,
  {
    method = "GET",
    body,
    headers = {},
    timeout = REQUEST_TIMEOUT
  } = {}
) {
  if (!API_URL) {
    throw new ApiError(
      "HOSPIQ API URL has not been configured."
    );
  }

  if (
    typeof endpoint !== "string" ||
    !endpoint.startsWith("/") ||
    endpoint.startsWith("//")
  ) {
    throw new ApiError(
      "Invalid HOSPIQ API endpoint."
    );
  }

  const token = await getAccessToken();

  const controller = new AbortController();

  const timeoutId = setTimeout(() => {
    controller.abort();
  }, timeout);

  try {
    const response = await fetch(
      `${API_URL}${endpoint}`,
      {
        method,
        headers: {
          ...headers,
          Authorization: `Bearer ${token}`,
          ...(body !== undefined
            ? { "Content-Type": "application/json" }
            : {})
        },
        ...(body !== undefined
          ? { body: JSON.stringify(body) }
          : {}),
        signal: controller.signal
      }
    );

    const result = await parseResponse(response);

    if (!response.ok) {
      throw new ApiError(
        getErrorMessage(result, response.status),
        response.status,
        result
      );
    }

    return result;
  } catch (err) {
    if (err instanceof ApiError) {
      throw err;
    }

    if (err.name === "AbortError") {
      throw new ApiError(
        "The request timed out. Please try again."
      );
    }

    throw new ApiError(
      "Unable to connect to HOSPIQ. Check your internet connection and try again."
    );
  } finally {
    clearTimeout(timeoutId);
  }
}

export async function getMyWorkspace() {
  return apiRequest("/api/me");
}

export async function checkApiHealth() {
  if (!API_URL) {
    throw new ApiError(
      "HOSPIQ API URL has not been configured."
    );
  }

  try {
    const response = await fetch(
      `${API_URL}/api/health`,
      {
        method: "GET",
        headers: {
          Accept: "application/json"
        },
        signal: AbortSignal.timeout(REQUEST_TIMEOUT)
      }
    );

    const result = await parseResponse(response);

    if (!response.ok) {
      throw new ApiError(
        getErrorMessage(result, response.status),
        response.status,
        result
      );
    }

    return result;
  } catch (err) {
    if (err instanceof ApiError) {
      throw err;
    }

    throw new ApiError(
      "HOSPIQ backend health check failed."
    );
  }
}
