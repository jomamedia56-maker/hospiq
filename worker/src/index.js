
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
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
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

function isValidUuid(value) {
  return typeof value === "string" && UUID_REGEX.test(value);
}

function getSuperAdminIds(env) {
  return (env.HOSPIQ_SUPER_ADMIN_USER_IDS || "")
    .split(",")
    .map(value => value.trim())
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
// REGISTRATION
// =====================================================

async function registerHotel(request, env, cors) {
  let body;

  try {
    body = await request.json();
  } catch {
    return json({
      error: "Invalid request data."
    }, 400, cors);
  }

  const fullName = cleanText(body.full_name, 100);
  const hotelName = cleanText(body.hotel_name, 150);
  const email = cleanText(body.email, 254).toLowerCase();
  const phone = cleanText(body.phone, 30);
  const address = cleanText(body.address, 200);
  const city = cleanText(body.city, 100);
  const state = cleanText(body.state, 100);
  const country = cleanText(body.country, 100);

  const password = typeof body.password === "string"
    ? body.password
    : "";

  if (
    !fullName || !hotelName || !email || !phone ||
    !address || !city || !state || !country || !password
  ) {
    return json({
      error: "Please complete all required registration fields."
    }, 400, cors);
  }

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return json({
      error: "Enter a valid email address."
    }, 400, cors);
  }

  if (password.length < 12) {
    return json({
      error: "Your password must contain at least 12 characters."
    }, 400, cors);
  }

  if (body.authority_confirmed !== true) {
    return json({
      error: "Please confirm that you are authorised to register this hotel."
    }, 400, cors);
  }

  const signupUrl = new URL(
    `${getSupabaseUrl(env)}/auth/v1/signup`
  );

  if (env.APP_URL) {
    signupUrl.searchParams.set(
      "redirect_to",
      `${env.APP_URL.replace(/\/$/, "")}/auth/callback`
    );
  }

  const signupResponse = await fetch(signupUrl.toString(), {
    method: "POST",
    headers: {
      apikey: env.SUPABASE_ANON_KEY,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      email,
      password,
      data: {
        full_name: fullName,
        hotel_name: hotelName,
        phone,
        address,
        city,
        state,
        country,
        authority_confirmed: true
      }
    })
  });

  const result = await signupResponse.json().catch(() => ({}));

  if (!signupResponse.ok) {
    return json({
      error: result.msg || result.message ||
        "Registration could not be completed. Check your details and try again."
    }, 400, cors);
  }

  return json({
    success: true,
    message: "Registration submitted. Please check your email to verify your account.",
    email: result.user?.email || email,
    verification_required: true
  }, 202, cors);
}

// =====================================================
// SUBMIT LICENCE PAYMENT
// =====================================================

async function submitLicensePayment(request, env, cors) {
  const auth = await requireUser(request, env, cors);
  if (auth.error) return auth.error;

  let body;

  try {
    body = await request.json();
  } catch {
    return json({
      error: "Invalid payment submission."
    }, 400, cors);
  }

  const hotelId = cleanText(body.hotel_id, 50);
  const bankReference = cleanText(
    body.bank_transfer_reference,
    120
  );
  const senderName = cleanText(body.sender_name, 120);

  if (!hotelId || !bankReference || !senderName) {
    return json({
      error: "Hotel, transfer reference and sender name are required."
    }, 400, cors);
  }

  if (!isValidUuid(hotelId)) {
    return json({
      error: "Invalid hotel workspace."
    }, 400, cors);
  }

  const membershipQuery = new URLSearchParams({
    hotel_id: `eq.${hotelId}`,
    user_id: `eq.${auth.user.id}`,
    status: "eq.active",
    role: "eq.owner",
    select: "id"
  });

  const memberships = await supabaseAdminRequest(
    env,
    `hotel_memberships?${membershipQuery}`
  );

  if (!Array.isArray(memberships) || !memberships.length) {
    return json({
      error: "Only the active hotel owner can submit a licence payment."
    }, 403, cors);
  }

  const hotelQuery = new URLSearchParams({
    id: `eq.${hotelId}`,
    select: "id,hotel_name,license_status"
  });

  const hotels = await supabaseAdminRequest(
    env,
    `hotels?${hotelQuery}`
  );

  const hotel = hotels?.[0];

  if (!hotel) {
    return json({
      error: "Hotel workspace not found."
    }, 404, cors);
  }

  if (hotel.license_status === "active") {
    return json({
      error: "This hotel already has an active licence."
    }, 409, cors);
  }

  const allowedPaymentStatuses = [
    "pending",
    "trialing",
    "expired"
  ];

  if (!allowedPaymentStatuses.includes(hotel.license_status)) {
    return json({
      error: "This hotel is not currently eligible for licence payment."
    }, 409, cors);
  }

  const existingQuery = new URLSearchParams({
    hotel_id: `eq.${hotelId}`,
    status: "eq.pending",
    select: "id,payment_reference,transfer_reference"
  });

  const existing = await supabaseAdminRequest(
    env,
    `hotel_license_payments?${existingQuery}`
  );

  if (Array.isArray(existing) && existing.length) {
    return json({
      error: "A payment submission is already awaiting verification.",
      payment: existing[0]
    }, 409, cors);
  }

  let payments;

  try {
    payments = await supabaseAdminRequest(
      env,
      "hotel_license_payments",
      {
        method: "POST",
        prefer: "return=representation",
        body: {
          hotel_id: hotelId,
          transfer_reference: bankReference,
          sender_name: senderName,
          submitted_by: auth.user.id,
          amount_ngn: LICENSE_FEE,
          currency: "NGN",
          gateway: "manual_bank_transfer",
          status: "pending"
        }
      }
    );
  } catch (error) {
    if (
      error instanceof SupabaseError &&
      error.code === "23505"
    ) {
      return json({
        error: "This transfer reference has already been submitted, or another payment is awaiting verification for this hotel."
      }, 409, cors);
    }

    throw error;
  }

  const payment = payments?.[0];

  if (!payment) {
    return json({
      error: "Payment submission could not be saved."
    }, 500, cors);
  }

  const message = [
    "Hello JOMA'S MEDIA, I have made my HOSPIQ licence payment.",
    "",
    `Hotel: ${hotel.hotel_name}`,
    `Payment reference: ${payment.payment_reference}`,
    `Bank transfer reference: ${payment.transfer_reference}`,
    "Amount: NGN 100,000",
    "",
    "Please verify my payment and activate my HOSPIQ licence."
  ].join("\n");

  const whatsappUrl =
    `https://wa.me/${SUPPORT_WHATSAPP}?text=${encodeURIComponent(message)}`;

  return json({
    success: true,
    message: "Payment submission received. Your licence is awaiting verification.",
    payment: {
      id: payment.id,
      payment_reference: payment.payment_reference,
      transfer_reference: payment.transfer_reference,
      amount_ngn: payment.amount_ngn,
      currency: payment.currency,
      status: payment.status
    },
    whatsapp_url: whatsappUrl,
    payment_account: {
      bank: PAYMENT_BANK,
      account_number: PAYMENT_ACCOUNT_NUMBER,
      account_name: PAYMENT_ACCOUNT_NAME
    }
  }, 201, cors);
}

// =====================================================
// GET LICENCE PAYMENT STATUS
// =====================================================

async function getLicensePaymentStatus(request, env, cors) {
  const auth = await requireUser(request, env, cors);
  if (auth.error) return auth.error;

  const url = new URL(request.url);
  const hotelId = cleanText(
    url.searchParams.get("hotel_id"),
    50
  );

  if (!isValidUuid(hotelId)) {
    return json({
      error: "A valid hotel workspace is required."
    }, 400, cors);
  }

  const membershipQuery = new URLSearchParams({
    hotel_id: `eq.${hotelId}`,
    user_id: `eq.${auth.user.id}`,
    status: "eq.active",
    role: "eq.owner",
    select: "id"
  });

  const memberships = await supabaseAdminRequest(
    env,
    `hotel_memberships?${membershipQuery}`
  );

  if (!Array.isArray(memberships) || !memberships.length) {
    return json({
      error: "Only the active hotel owner can view licence payment details."
    }, 403, cors);
  }

  const paymentQuery = new URLSearchParams({
    hotel_id: `eq.${hotelId}`,
    select: "id,hotel_id,payment_reference,transfer_reference,sender_name,amount_ngn,currency,status,created_at,verified_at",
    order: "created_at.desc",
    limit: "1"
  });

  const payments = await supabaseAdminRequest(
    env,
    `hotel_license_payments?${paymentQuery}`
  );

  const payment = payments?.[0] || null;

  if (!payment) {
    return json({
      success: true,
      payment: null,
      whatsapp_url: null,
      message: "No licence payment has been submitted for this hotel."
    }, 200, cors);
  }

  let whatsappUrl = null;

  if (payment.status === "pending") {
    const hotelQuery = new URLSearchParams({
      id: `eq.${hotelId}`,
      select: "hotel_name"
    });

    const hotels = await supabaseAdminRequest(
      env,
      `hotels?${hotelQuery}`
    );

    const hotelName = hotels?.[0]?.hotel_name || "HOSPIQ Hotel";

    const message = [
      "Hello JOMA'S MEDIA, I am following up on my HOSPIQ licence payment.",
      "",
      `Hotel: ${hotelName}`,
      `Payment reference: ${payment.payment_reference}`,
      `Bank transfer reference: ${payment.transfer_reference}`,
      "Amount: NGN 100,000",
      "",
      "Please verify my payment and activate my HOSPIQ licence."
    ].join("\n");

    whatsappUrl =
      `https://wa.me/${SUPPORT_WHATSAPP}?text=${encodeURIComponent(message)}`;
  }

  return json({
    success: true,
    payment,
    whatsapp_url: whatsappUrl,
    customer_message:
      payment.status === "rejected"
        ? "Your payment submission was not approved. Please contact JOMA'S MEDIA before submitting another payment."
        : payment.status === "successful"
          ? "Your payment has been verified."
          : "Your payment is awaiting verification."
  }, 200, cors);
}

// =====================================================
// SUPER ADMIN: VIEW PENDING PAYMENTS
// =====================================================

async function listPendingPayments(request, env, cors) {
  const auth = await requireSuperAdmin(request, env, cors);
  if (auth.error) return auth.error;

  const query = new URLSearchParams({
    status: "eq.pending",
    select: "id,hotel_id,payment_reference,transfer_reference,sender_name,submitted_by,amount_ngn,currency,status,created_at",
    order: "created_at.asc",
    limit: "200"
  });

  const payments = await supabaseAdminRequest(
    env,
    `hotel_license_payments?${query}`
  );

  const hotelIds = [
    ...new Set((payments || []).map(payment => payment.hotel_id))
  ];

  let hotels = [];

  if (hotelIds.length) {
    const hotelQuery = new URLSearchParams({
      id: `in.(${hotelIds.join(",")})`,
      select: "id,hotel_name"
    });

    hotels = await supabaseAdminRequest(
      env,
      `hotels?${hotelQuery}`
    );
  }

  const results = (payments || []).map(payment => ({
    ...payment,
    hotel_name:
      hotels.find(hotel => hotel.id === payment.hotel_id)?.hotel_name ||
      "Unknown hotel"
  }));

  return json({
    success: true,
    count: results.length,
    payments: results
  }, 200, cors);
}

// =====================================================
// SUPER ADMIN: VERIFY PAYMENT
// =====================================================

async function verifyLicensePayment(request, env, cors) {
  const auth = await requireSuperAdmin(request, env, cors);
  if (auth.error) return auth.error;

  let body;

  try {
    body = await request.json();
  } catch {
    return json({
      error: "Invalid verification request."
    }, 400, cors);
  }

  const paymentId = cleanText(body.payment_id, 50);

  if (!isValidUuid(paymentId)) {
    return json({
      error: "Invalid payment ID."
    }, 400, cors);
  }

  if (body.bank_credit_confirmed !== true) {
    return json({
      error: "Confirm that the actual bank credit has been independently checked before activation."
    }, 400, cors);
  }

  const query = new URLSearchParams({
    id: `eq.${paymentId}`,
    status: "eq.pending",
    select: "id,hotel_id,payment_reference,transfer_reference,amount_ngn,currency,gateway"
  });

  const pending = await supabaseAdminRequest(
    env,
    `hotel_license_payments?${query}`
  );

  const payment = pending?.[0];

  if (!payment) {
    return json({
      error: "Pending payment not found. It may already have been processed."
    }, 404, cors);
  }

  if (
    payment.amount_ngn !== LICENSE_FEE ||
    payment.currency !== "NGN" ||
    payment.gateway !== "manual_bank_transfer"
  ) {
    return json({
      error: "This payment record does not meet HOSPIQ licence payment requirements. Do not activate it."
    }, 409, cors);
  }

  const updated = await supabaseAdminRequest(
    env,
    `hotel_license_payments?id=eq.${paymentId}&status=eq.pending`,
    {
      method: "PATCH",
      prefer: "return=representation",
      body: {
        status: "successful",
        verified_by: auth.user.id,
        verified_at: new Date().toISOString(),
        verification_notes:
          cleanText(body.verification_notes, 500) ||
          "Actual bank credit independently confirmed by JOMA'S MEDIA."
      }
    }
  );

  if (!updated?.length) {
    return json({
      error: "Payment was not updated. It may already have been processed. Refresh the payment list."
    }, 409, cors);
  }

  return json({
    success: true,
    message: "Payment verified. The hotel licence has been activated.",
    payment: {
      id: updated[0].id,
      payment_reference: updated[0].payment_reference,
      status: updated[0].status,
      verified_at: updated[0].verified_at
    }
  }, 200, cors);
}

// =====================================================
// SUPER ADMIN: REJECT PAYMENT
// =====================================================

async function rejectLicensePayment(request, env, cors) {
  const auth = await requireSuperAdmin(request, env, cors);
  if (auth.error) return auth.error;

  let body;

  try {
    body = await request.json();
  } catch {
    return json({
      error: "Invalid rejection request."
    }, 400, cors);
  }

  const paymentId = cleanText(body.payment_id, 50);
  const reason = cleanText(body.reason, 500);

  if (!isValidUuid(paymentId) || !reason) {
    return json({
      error: "A valid payment ID and rejection reason are required."
    }, 400, cors);
  }

  const updated = await supabaseAdminRequest(
    env,
    `hotel_license_payments?id=eq.${paymentId}&status=eq.pending`,
    {
      method: "PATCH",
      prefer: "return=representation",
      body: {
        status: "rejected",
        verified_by: auth.user.id,
        verified_at: new Date().toISOString(),
        verification_notes: reason
      }
    }
  );

  if (!updated?.length) {
    return json({
      error: "Pending payment not found or already processed."
    }, 409, cors);
  }

  return json({
    success: true,
    message: "Payment submission rejected.",
    payment: {
      id: updated[0].id,
      payment_reference: updated[0].payment_reference,
      status: updated[0].status,
      verified_at: updated[0].verified_at
    }
  }, 200, cors);
}

// =====================================================
// HOSPIQ API ROUTER AND FRONTEND
// =====================================================

export default {
  async fetch(request, env) {
    const cors = getCorsHeaders(request, env);

    if (!cors) {
      return json({
        error: "Origin not allowed. Check the API CORS configuration."
      }, 403);
    }

    if (request.method === "OPTIONS") {
      return new Response(null, {
        status: 204,
        headers: cors
      });
    }

    const url = new URL(request.url);
    const pathname = url.pathname.replace(/\/+$/, "") || "/";
    const method = request.method.toUpperCase();

    try {
      // HEALTH CHECK
      if (pathname === "/api/health" && method === "GET") {
        const required = missingEnvironment(env, [
          "SUPABASE_URL",
          "SUPABASE_ANON_KEY",
          "SUPABASE_SERVICE_ROLE_KEY"
        ]);

        return json({
          success: required.length === 0,
          service: "HOSPIQ API",
          status: required.length === 0
            ? "configured"
            : "configuration_required"
        }, required.length === 0 ? 200 : 503, cors);
      }

      // REGISTRATION
      if (pathname === "/api/register") {
        if (method !== "POST") {
          return json({
            error: "Registration endpoint requires POST.",
            received_path: pathname,
            received_method: method
          }, 405, cors);
        }

        const missing = missingEnvironment(env, [
          "SUPABASE_URL",
          "SUPABASE_ANON_KEY"
        ]);

        if (missing.length) {
          return json({
            error: "Registration service is not configured."
          }, 503, cors);
        }

        return await registerHotel(request, env, cors);
      }

      // USER WORKSPACE
      if (pathname === "/api/me" && method === "GET") {
        const missing = missingEnvironment(env, [
          "SUPABASE_URL",
          "SUPABASE_ANON_KEY",
          "SUPABASE_SERVICE_ROLE_KEY"
        ]);

        if (missing.length) {
          return json({
            error: "Workspace service is not configured."
          }, 503, cors);
        }

        const user = await authenticate(request, env);

        if (!user) {
          return json({
            error: "Authentication required. Please sign in with a verified email address.",
            diagnostic: "AUTHENTICATION_FAILED"
          }, 401, cors);
        }

        try {
          const workspaces = await getUserWorkspaces(user, env);

          return json({
            success: true,
            user: {
              id: user.id,
              email: user.email
            },
            workspace_count: workspaces.length,
            workspaces,
            hotel: workspaces.length === 1
              ? workspaces[0].hotel
              : null,
            membership: workspaces.length === 1
              ? {
                  id: workspaces[0].membership_id,
                  role: workspaces[0].role,
                  status: workspaces[0].membership_status
                }
              : null,
            license: workspaces.length === 1
              ? workspaces[0].license
              : null
          }, 200, cors);

        } catch (error) {
          console.error("Workspace diagnostic:", {
            name: error?.name || "Error",
            status: error?.status || null,
            code: error?.code || null
          });

          return json({
            error: "Unable to load hotel workspace.",
            diagnostic: {
              name: error?.name || "Error",
              status: error?.status || null,
              code: error?.code || null
            }
          }, 500, cors);
        }
      }

      // LICENCE PAYMENT CONFIGURATION
      const isPaymentRoute =
        pathname.startsWith("/api/license-payment/") ||
        pathname.startsWith("/api/admin/license-payments");

      if (isPaymentRoute) {
        const missing = missingEnvironment(env, [
          "SUPABASE_URL",
          "SUPABASE_ANON_KEY",
          "SUPABASE_SERVICE_ROLE_KEY"
        ]);

        if (missing.length) {
          return json({
            error: "Licence payment service is not configured."
          }, 503, cors);
        }
      }

      // SUPER ADMIN CONFIGURATION
      if (
        pathname.startsWith("/api/admin/license-payments") &&
        !isSuperAdminConfigured(env)
      ) {
        return json({
          error: "Super Admin access is not configured."
        }, 503, cors);
      }

      // SUBMIT LICENCE PAYMENT
      if (
        pathname === "/api/license-payment/submit" &&
        method === "POST"
      ) {
        return await submitLicensePayment(request, env, cors);
      }

      // LICENCE PAYMENT STATUS
      if (
        pathname === "/api/license-payment/status" &&
        method === "GET"
      ) {
        return await getLicensePaymentStatus(request, env, cors);
      }

      // SUPER ADMIN: LIST PAYMENTS
      if (
        pathname === "/api/admin/license-payments" &&
        method === "GET"
      ) {
        return await listPendingPayments(request, env, cors);
      }

      // SUPER ADMIN: VERIFY PAYMENT
      if (
        pathname === "/api/admin/license-payments/verify" &&
        method === "POST"
      ) {
        return await verifyLicensePayment(request, env, cors);
      }

      // SUPER ADMIN: REJECT PAYMENT
      if (
        pathname === "/api/admin/license-payments/reject" &&
        method === "POST"
      ) {
        return await rejectLicensePayment(request, env, cors);
      }

      // UNKNOWN API ENDPOINT
      if (pathname.startsWith("/api/")) {
        return json({
          error: "API endpoint not found.",
          received_path: pathname,
          received_method: method
        }, 404, cors);
      }

      // REACT FRONTEND / SPA FALLBACK
      if (method === "GET" || method === "HEAD") {
        if (!env.ASSETS) {
          return json({
            error: "Frontend assets are not configured."
          }, 503, cors);
        }

        const assetResponse = await env.ASSETS.fetch(request);

        if (assetResponse.status !== 404) {
          return assetResponse;
        }

        const accept = request.headers.get("Accept") || "";

        if (accept.includes("text/html")) {
          const indexUrl = new URL("/index.html", url);

          const indexRequest = new Request(indexUrl.toString(), {
            method,
            headers: request.headers
          });

          return await env.ASSETS.fetch(indexRequest);
        }

        return assetResponse;
      }

      return json({
        error: "Not found.",
        received_path: pathname,
        received_method: method
      }, 404, cors);

    } catch (error) {
      console.error("HOSPIQ API error:", {
        name: error?.name || "Error",
        message: error?.message || "Unknown error",
        status: error?.status || null,
        code: error?.code || null
      });

      return json({
        error: "An unexpected backend error occurred. Please try again."
      }, 500, cors);
    }
  }
};
