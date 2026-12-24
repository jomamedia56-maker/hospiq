
import { supabase } from "./supabase";

const API_URL = (
  import.meta.env.VITE_API_URL ||
  window.location.origin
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
    throw new ApiError("Authentication is not configured.");
  }

  const { data, error } = await supabase.auth.getSession();

  if (error) {
    throw new ApiError("Unable to retrieve your authentication session.");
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
  const contentType = response.headers.get("content-type") || "";

  if (response.status === 204) return null;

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
  if (
    typeof endpoint !== "string" ||
    !endpoint.startsWith("/") ||
    endpoint.startsWith("//")
  ) {
    throw new ApiError("Invalid HOSPIQ API endpoint.");
  }

  const token = await getAccessToken();
  const controller = new AbortController();

  const timeoutId = setTimeout(() => {
    controller.abort();
  }, timeout);

  try {
    const response = await fetch(`${API_URL}${endpoint}`, {
      method,
      headers: {
        Accept: "application/json",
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
    });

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
    if (err instanceof ApiError) throw err;

    if (err.name === "AbortError") {
      throw new ApiError("The request timed out. Please try again.");
    }

    throw new ApiError(
      "Unable to connect to HOSPIQ. Check your internet connection and try again."
    );
  } finally {
    clearTimeout(timeoutId);
  }
}

// ==========================================
// WORKSPACE
// ==========================================

export async function getMyWorkspace() {
  return apiRequest("/api/me");
}

// ==========================================
// ROOMS
// ==========================================

export async function getRooms(hotelId) {
  if (!hotelId) throw new ApiError("Hotel ID is required.");

  return apiRequest(
    `/api/rooms?hotel_id=${encodeURIComponent(hotelId)}`
  );
}

export async function createRoom(roomData) {
  return apiRequest("/api/rooms", {
    method: "POST",
    body: roomData
  });
}

export async function updateRoom(roomId, roomData) {
  if (!roomId) throw new ApiError("Room ID is required.");

  return apiRequest(`/api/rooms/${encodeURIComponent(roomId)}`, {
    method: "PATCH",
    body: roomData
  });
}

export async function deleteRoom(roomId) {
  if (!roomId) throw new ApiError("Room ID is required.");

  return apiRequest(`/api/rooms/${encodeURIComponent(roomId)}`, {
    method: "DELETE"
  });
}

// ==========================================
// ROOM CATEGORIES
// ==========================================

export async function getRoomCategories(hotelId) {
  if (!hotelId) throw new ApiError("Hotel ID is required.");

  return apiRequest(
    `/api/room-categories?hotel_id=${encodeURIComponent(hotelId)}`
  );
}

export async function createRoomCategory(categoryData) {
  return apiRequest("/api/room-categories", {
    method: "POST",
    body: categoryData
  });
}

export async function updateRoomCategory(categoryId, categoryData) {
  if (!categoryId) {
    throw new ApiError("Room category ID is required.");
  }

  return apiRequest(
    `/api/room-categories/${encodeURIComponent(categoryId)}`,
    {
      method: "PATCH",
      body: categoryData
    }
  );
}

export async function deleteRoomCategory(categoryId) {
  if (!categoryId) {
    throw new ApiError("Room category ID is required.");
  }

  return apiRequest(
    `/api/room-categories/${encodeURIComponent(categoryId)}`,
    {
      method: "DELETE"
    }
  );
}

// ==========================================
// STAFF MANAGEMENT
// ==========================================

export async function getHotelStaff(hotelId) {
  if (!hotelId) throw new ApiError("Hotel ID is required.");

  return apiRequest(
    `/api/staff?hotel_id=${encodeURIComponent(hotelId)}`
  );
}

export async function inviteHotelStaff(staffData) {
  if (!staffData || typeof staffData !== "object") {
    throw new ApiError("Employee information is required.");
  }

  const {
    hotel_id,
    full_name,
    email,
    phone,
    department,
    job_title,
    role
  } = staffData;

  if (!hotel_id) throw new ApiError("Hotel ID is required.");
  if (!full_name?.trim()) {
    throw new ApiError("Employee full name is required.");
  }
  if (!email?.trim()) {
    throw new ApiError("Employee email address is required.");
  }
  if (!role) {
    throw new ApiError("Employee access role is required.");
  }

  return apiRequest("/api/staff", {
    method: "POST",
    body: {
      hotel_id,
      full_name: full_name.trim(),
      email: email.trim().toLowerCase(),
      phone: phone?.trim() || "",
      department: department?.trim() || "",
      job_title: job_title?.trim() || "",
      role
    }
  });
}

export async function updateHotelStaff(
  membershipId,
  staffData,
  hotelId
) {
  if (!membershipId) {
    throw new ApiError("Staff membership ID is required.");
  }

  if (!staffData || typeof staffData !== "object") {
    throw new ApiError("Staff update information is required.");
  }

  const resolvedHotelId = hotelId || staffData.hotel_id;

  if (!resolvedHotelId) {
    throw new ApiError("Hotel ID is required for staff updates.");
  }

  const { hotel_id: ignoredHotelId, ...updates } = staffData;

  return apiRequest(
    `/api/staff/${encodeURIComponent(membershipId)}`,
    {
      method: "PATCH",
      body: {
        ...updates,
        hotel_id: resolvedHotelId
      }
    }
  );
}

export async function revokeHotelStaff(
  membershipId,
  reason,
  hotelId
) {
  if (!membershipId) {
    throw new ApiError("Staff membership ID is required.");
  }

  if (!reason?.trim() || reason.trim().length < 5) {
    throw new ApiError(
      "Please provide a reason of at least 5 characters."
    );
  }

  if (!hotelId) {
    throw new ApiError("Hotel ID is required for staff revocation.");
  }

  return apiRequest(
    `/api/staff/${encodeURIComponent(membershipId)}`,
    {
      method: "DELETE",
      body: {
        hotel_id: hotelId,
        reason: reason.trim()
      }
    }
  );
}

// ==========================================
// API HEALTH
// ==========================================

export async function checkApiHealth() {
  try {
    const response = await fetch(`${API_URL}/api/health`, {
      method: "GET",
      headers: {
        Accept: "application/json"
      },
      signal: AbortSignal.timeout(REQUEST_TIMEOUT)
    });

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
    if (err instanceof ApiError) throw err;

    throw new ApiError("HOSPIQ backend health check failed.");
  }
}
