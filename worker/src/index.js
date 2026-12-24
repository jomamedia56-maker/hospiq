const json = (data, status = 200, headers = {}) =>
  new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
      ...headers
    }
  });

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const LICENSE_FEE = 100000;
const PAYMENT_BANK = "OPay";
const PAYMENT_ACCOUNT_NUMBER = "6100337072";
const PAYMENT_ACCOUNT_NAME = "JOMAS MEDIA";
const SUPPORT_WHATSAPP = "2349112825112";

const ROOM_STATUSES = [
  "available",
  "reserved",
  "occupied",
  "checkout_pending",
  "cleaning",
  "maintenance",
  "deactivated"
];

const RECEPTIONIST_ROOM_STATUSES = [
  "available",
  "reserved",
  "occupied",
  "checkout_pending",
  "cleaning",
  "maintenance"
];

class SupabaseError extends Error {
  constructor(message, status, code) {
    super(message);
    this.name = "SupabaseError";
    this.status = status;
    this.code = code;
  }
}

function getCorsHeaders(request, env) {
  const origin = request.headers.get("Origin");

  const allowedOrigins = (env.ALLOWED_ORIGINS || "")
    .split(",")
    .map(value => value.trim())
    .filter(Boolean);

  if (origin && !allowedOrigins.includes(origin)) {
    return null;
  }

  return {
    ...(origin ? { "Access-Control-Allow-Origin": origin } : {}),
    "Access-Control-Allow-Methods": "GET, POST, PATCH, DELETE, OPTIONS",
    "Access-Control-Allow-Headers": "Authorization, Content-Type",
    "Vary": "Origin"
  };
}

function missingEnvironment(env, keys) {
  return keys.filter(key => !env[key]);
}

function getSupabaseUrl(env) {
  if (!env.SUPABASE_URL) {
    throw new Error("Supabase URL is not configured.");
  }

  return env.SUPABASE_URL.replace(/\/$/, "");
}

function cleanText(value, maxLength = 150) {
  if (typeof value !== "string") return "";
  return value.trim().slice(0, maxLength);
}

function nullableText(value, maxLength = 500) {
  if (value === null || value === undefined || value === "") {
    return null;
  }

  if (typeof value !== "string") return undefined;

  return value.trim().slice(0, maxLength) || null;
}

function isValidUuid(value) {
  return typeof value === "string" && UUID_REGEX.test(value);
}

function getSuperAdminIds(env) {
  return (env.HOSPIQ_SUPER_ADMIN_USER_IDS || "")
    .split(",")
    .map(value => value.trim())
    .filter(isValidUuid);
}
    .filter(isValidUuid);
}

function isSuperAdminConfigured(env) {
  return getSuperAdminIds(env).length > 0;
}

function isSuperAdmin(user, env) {
  return getSuperAdminIds(env).includes(user.id);
}

async function authenticate(request, env) {
  const authorization = request.headers.get("Authorization");

  if (!authorization?.startsWith("Bearer ")) return null;

  const token = authorization.slice(7).trim();
  if (!token) return null;

  const response = await fetch(
    `${getSupabaseUrl(env)}/auth/v1/user`,
    {
      headers: {
        apikey: env.SUPABASE_ANON_KEY,
        Authorization: `Bearer ${token}`
      }
    }
  );

  if (!response.ok) return null;

  const user = await response.json();

  if (!user?.id || !user?.email || !user?.email_confirmed_at) {
    return null;
  }

  return user;
}

async function supabaseAdminRequest(env, path, options = {}) {
  const response = await fetch(
    `${getSupabaseUrl(env)}/rest/v1/${path}`,
    {
      method: options.method || "GET",
      headers: {
        apikey: env.SUPABASE_SERVICE_ROLE_KEY,
        Authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}`,
        "Content-Type": "application/json",
        ...(options.prefer ? { Prefer: options.prefer } : {})
      },
      ...(options.body !== undefined
        ? { body: JSON.stringify(options.body) }
        : {})
    }
  );

  const responseText = await response.text();

  if (!response.ok) {
    let details = {};

    try {
      details = JSON.parse(responseText);
    } catch {
      // Do not expose raw database responses.
    }

    console.error("Supabase request failed:", {
      status: response.status,
      code: details.code || null,
      message: details.message || null
    });

    throw new SupabaseError(
      "Database operation failed.",
      response.status,
      details.code || null
    );
  }

  if (!responseText) return null;

  try {
    return JSON.parse(responseText);
  } catch {
    throw new Error("Invalid database response.");
  }
}

async function requireUser(request, env, cors) {
  const user = await authenticate(request, env);

  if (!user) {
    return {
      error: json({
        error: "Authentication required. Please sign in with a verified email address."
      }, 401, cors)
    };
  }

  return { user };
}

async function requireSuperAdmin(request, env, cors) {
  if (!isSuperAdminConfigured(env)) {
    return {
      error: json({
        error: "Super Admin access is not configured."
      }, 503, cors)
    };
  }

  const auth = await requireUser(request, env, cors);

  if (auth.error) return auth;

  if (!isSuperAdmin(auth.user, env)) {
    return {
      error: json({
        error: "Super Admin access required."
      }, 403, cors)
    };
  }

  return auth;
}
// =====================================================
// LICENCE STATE
// =====================================================

function getLicenseState(hotel) {
  const now = Date.now();

  const trialEnd = hotel.trial_ends_at
    ? new Date(hotel.trial_ends_at).getTime()
    : null;

  const trialValid =
    hotel.license_status === "trialing" &&
    Number.isFinite(trialEnd) &&
    trialEnd > now;

  const activeLicense = hotel.license_status === "active";

  const trialExpired =
    hotel.license_status === "trialing" &&
    Number.isFinite(trialEnd) &&
    trialEnd <= now;

  const remainingDays = trialValid
    ? Math.ceil((trialEnd - now) / 86400000)
    : 0;

  let status = hotel.license_status;

  if (trialExpired) status = "expired";

  return {
    status,
    original_status: hotel.license_status,
    trial_started_at: hotel.trial_started_at || null,
    trial_ends_at: hotel.trial_ends_at || null,
    trial_days_remaining: remainingDays,
    trial_expired: trialExpired,
    license_amount_ngn: Number(
      hotel.license_amount_ngn || LICENSE_FEE
    ),
    operational_access: trialValid || activeLicense,
    payment_required: !activeLicense && !trialValid
  };
}

// =====================================================
// USER WORKSPACES
// =====================================================

async function getUserWorkspaces(user, env) {
  const membershipQuery = new URLSearchParams({
    user_id: `eq.${user.id}`,
    status: "eq.active",
    select: "id,hotel_id,role,status"
  });

  const memberships = await supabaseAdminRequest(
    env,
    `hotel_memberships?${membershipQuery}`
  );

  if (!Array.isArray(memberships) || !memberships.length) {
    return [];
  }

  const hotelIds = memberships.map(item => item.hotel_id);

  const hotelQuery = new URLSearchParams({
    id: `in.(${hotelIds.join(",")})`,
    select: "id,hotel_name,license_status,trial_started_at,trial_ends_at,license_amount_ngn"
  });

  const hotels = await supabaseAdminRequest(
    env,
    `hotels?${hotelQuery}`
  );

  if (!Array.isArray(hotels)) {
    throw new Error("Invalid hotel response.");
  }

  return memberships
    .map(membership => {
      const hotel = hotels.find(
        item => item.id === membership.hotel_id
      );

      if (!hotel) return null;

      const license = getLicenseState(hotel);

      return {
        membership_id: membership.id,
        role: membership.role,
        membership_status: membership.status,
        hotel: {
          id: hotel.id,
          hotel_name: hotel.hotel_name,
          license_status: license.status,
          trial_started_at: license.trial_started_at,
          trial_ends_at: license.trial_ends_at,
          trial_days_remaining: license.trial_days_remaining,
          trial_expired: license.trial_expired,
          license_amount_ngn: license.license_amount_ngn,
          operational_access: license.operational_access,
          payment_required: license.payment_required
        },
        license
      };
    })
    .filter(Boolean);
}

// =====================================================
// HOTEL ACCESS AND PERMISSIONS
// =====================================================

async function getHotelAccess(user, hotelId, env) {
  if (!isValidUuid(hotelId)) {
    return {
      error: "A valid hotel workspace is required.",
      status: 400
    };
  }

  const membershipQuery = new URLSearchParams({
    hotel_id: `eq.${hotelId}`,
    user_id: `eq.${user.id}`,
    status: "eq.active",
    select: "id,hotel_id,user_id,role,status"
  });

  const memberships = await supabaseAdminRequest(
    env,
    `hotel_memberships?${membershipQuery}`
  );

  const membership = memberships?.[0];

  if (!membership) {
    return {
      error: "You do not have active access to this hotel workspace.",
      status: 403
    };
  }

  if (!["owner", "manager", "receptionist"].includes(membership.role)) {
    return {
      error: "Your hotel role is not authorised.",
      status: 403
    };
  }

  const hotelQuery = new URLSearchParams({
    id: `eq.${hotelId}`,
    select: "id,hotel_name,license_status,trial_started_at,trial_ends_at,license_amount_ngn"
  });

  const hotels = await supabaseAdminRequest(
    env,
    `hotels?${hotelQuery}`
  );

  const hotel = hotels?.[0];

  if (!hotel) {
    return {
      error: "Hotel workspace not found.",
      status: 404
    };
  }
    return {
    membership,
    hotel,
    license: getLicenseState(hotel)
  };
}

function requireManagementRole(access) {
  return ["owner", "manager"].includes(access.membership.role);
}

function requireOperationalAccess(access) {
  return access.license.operational_access;
}

function checkManagementPermission(access) {
  if (!requireManagementRole(access)) {
    return {
      error: "Only the hotel owner or manager can perform this action.",
      status: 403
    };
  }

  if (!requireOperationalAccess(access)) {
    return {
      error: "Your hotel licence or free trial has expired. Renew your licence to make changes.",
      status: 403
    };
  }

  return null;
}

function checkRoomPermission(access, body, isCreate = false) {
  const role = access.membership.role;

  if (role === "receptionist") {
    if (isCreate) {
      return {
        error: "Receptionists cannot create rooms.",
        status: 403
      };
    }

    const keys = Object.keys(body || {});

    if (keys.length !== 1 || keys[0] !== "status") {
      return {
        error: "Receptionists can only update room status.",
        status: 403
      };
    }

    if (!RECEPTIONIST_ROOM_STATUSES.includes(body.status)) {
      return {
        error: "Receptionists cannot deactivate rooms or use that status.",
        status: 403
      };
    }

    if (!requireOperationalAccess(access)) {
      return {
        error: "Your hotel licence or free trial has expired. Renew your licence to make changes.",
        status: 403
      };
    }

    return null;
  }

  return checkManagementPermission(access);
}

// =====================================================
// ROOM CATEGORIES
// =====================================================

async function listRoomCategories(request, env, cors, user) {
  const url = new URL(request.url);
  const hotelId = url.searchParams.get("hotel_id");

  const access = await getHotelAccess(user, hotelId, env);

  if (access.error) {
    return json({ error: access.error }, access.status, cors);
  }

  const query = new URLSearchParams({
    hotel_id: `eq.${hotelId}`,
    select: "id,hotel_id,name,description,default_price,created_at,updated_at",
    order: "name.asc"
  });

  const categories = await supabaseAdminRequest(
    env,
    `room_categories?${query}`
  );

      return json({
    success: true,
    categories: categories || []
  }, 200, cors);
}
