
const json = (data, status = 200, headers = {}) =>
  new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
      ...headers
    }
  });

function getCorsHeaders(request, env) {
  const origin = request.headers.get("Origin");

  const allowedOrigins = (env.ALLOWED_ORIGINS || "")
    .split(",")
    .map(value => value.trim())
    .filter(Boolean);

  if (origin && !allowedOrigins.includes(origin)) return null;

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
  return env.SUPABASE_URL.replace(/\/$/, "");
}

async function authenticate(request, env) {
  const authorization = request.headers.get("Authorization");

  if (!authorization?.startsWith("Bearer ")) return null;

  const token = authorization.slice(7);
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
  return user?.id && user?.email ? user : null;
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
    console.error("Supabase request failed:", response.status, responseText);
    throw new Error("Database operation failed.");
  }

  if (!responseText) return null;

  return JSON.parse(responseText);
}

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
    license_amount_ngn: Number(hotel.license_amount_ngn || 100000),
    operational_access: trialValid || activeLicense,
    payment_required: !activeLicense && !trialValid
  };
}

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

  if (!Array.isArray(memberships) || !memberships.length) return [];

  const hotelIds = memberships.map(item => item.hotel_id);

  const hotelQuery = new URLSearchParams({
    id: `in.(${hotelIds.join(",")})`,
    select: "id,hotel_name,license_status,trial_started_at,trial_ends_at,license_amount_ngn"
  });

  const hotels = await supabaseAdminRequest(env, `hotels?${hotelQuery}`);

  if (!Array.isArray(hotels)) {
    throw new Error("Invalid hotel response.");
  }

  return memberships
    .map(membership => {
      const hotel = hotels.find(item => item.id === membership.hotel_id);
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

function cleanText(value, maxLength = 150) {
  if (typeof value !== "string") return "";
  return value.trim().slice(0, maxLength);
}

function isSuperAdmin(user, env) {
  const allowedIds = (env.HOSPIQ_SUPER_ADMIN_USER_IDS || "")
    .split(",")
    .map(value => value.trim())
    .filter(Boolean);

  return allowedIds.includes(user.id);
}

async function requireUser(request, env, cors) {
  const user = await authenticate(request, env);

  if (!user) {
    return {
      error: json({ error: "Authentication required." }, 401, cors)
    };
  }

  return { user };
}

async function registerHotel(request, env, cors) {
  let body;

  try {
    body = await request.json();
  } catch {
    return json({ error: "Invalid request data." }, 400, cors);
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
    return json({ error: "Enter a valid email address." }, 400, cors);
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

  const signupUrl = new URL(`${getSupabaseUrl(env)}/auth/v1/signup`);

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
    return json({ error: "Invalid payment submission." }, 400, cors);
  }

  const hotelId = cleanText(body.hotel_id, 50);
  const bankReference = cleanText(body.bank_transfer_reference, 120);
  const senderName = cleanText(body.sender_name, 120);

  if (!hotelId || !bankReference || !senderName) {
    return json({
      error: "Hotel, transfer reference and sender name are required."
    }, 400, cors);
  }

  if (!/^[0-9a-f-]{36}$/i.test(hotelId)) {
    return json({ error: "Invalid hotel workspace." }, 400, cors);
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

  const hotels = await supabaseAdminRequest(env, `hotels?${hotelQuery}`);
  const hotel = hotels?.[0];

  if (!hotel) {
    return json({ error: "Hotel workspace not found." }, 404, cors);
  }

  if (hotel.license_status === "active") {
    return json({
      error: "This hotel already has an active licence."
    }, 409, cors);
  }

  const existingQuery = new URLSearchParams({
    hotel_id: `eq.${hotelId}`,
    payment_status: "eq.pending",
    select: "id,payment_reference,bank_transfer_reference"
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
          bank_transfer_reference: bankReference,
          sender_name: senderName,
          submitted_by: auth.user.id,
          amount_ngn: 100000,
          currency: "NGN",
          payment_gateway: "manual_bank_transfer",
          payment_status: "pending"
        }
      }
    );
  } catch {
    return json({
      error: "This transfer reference may already have been submitted. Please check your details or contact support."
    }, 409, cors);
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
    `Bank transfer reference: ${payment.bank_transfer_reference}`,
    "Amount: NGN 100,000",
    "",
    "Please verify my payment and activate my HOSPIQ subscription."
  ].join("\n");

  const whatsappUrl =
    `https://wa.me/2349112825112?text=${encodeURIComponent(message)}`;

  return json({
    success: true,
    message: "Payment submission received. Your licence is awaiting verification.",
    payment: {
      id: payment.id,
      payment_reference: payment.payment_reference,
      bank_transfer_reference: payment.bank_transfer_reference,
      amount_ngn: payment.amount_ngn,
      payment_status: payment.payment_status
    },
    whatsapp_url: whatsappUrl,
    payment_account: {
      bank: "OPay",
      account_number: "6100337072",
      account_name: "JOMAS MEDIA"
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
  const hotelId = cleanText(url.searchParams.get("hotel_id"), 50);

  if (!/^[0-9a-f-]{36}$/i.test(hotelId)) {
    return json({ error: "A valid hotel workspace is required." }, 400, cors);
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
    select: "id,hotel_id,payment_reference,bank_transfer_reference,sender_name,amount_ngn,currency,payment_status,created_at,verified_at,verification_notes",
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

  if (payment.payment_status === "pending") {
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
      `Bank transfer reference: ${payment.bank_transfer_reference}`,
      "Amount: NGN 100,000",
      "",
      "Please verify my payment and activate my HOSPIQ licence."
    ].join("\n");

    whatsappUrl =
      `https://wa.me/2349112825112?text=${encodeURIComponent(message)}`;
  }

  return json({
    success: true,
    payment,
    whatsapp_url: whatsappUrl
  }, 200, cors);
}

// =====================================================
// SUPER ADMIN: VIEW PENDING PAYMENTS
// =====================================================

async function listPendingPayments(request, env, cors) {
  const auth = await requireUser(request, env, cors);
  if (auth.error) return auth.error;

  if (!isSuperAdmin(auth.user, env)) {
    return json({ error: "Super Admin access required." }, 403, cors);
  }

  const query = new URLSearchParams({
    payment_status: "eq.pending",
    select: "id,hotel_id,payment_reference,bank_transfer_reference,sender_name,submitted_by,amount_ngn,currency,payment_status,created_at",
    order: "created_at.asc"
  });

  const payments = await supabaseAdminRequest(
    env,
    `hotel_license_payments?${query}`
  );

  const hotelIds = [...new Set((payments || []).map(p => p.hotel_id))];

  let hotels = [];

  if (hotelIds.length) {
    const hotelQuery = new URLSearchParams({
      id: `in.(${hotelIds.join(",")})`,
      select: "id,hotel_name"
    });

    hotels = await supabaseAdminRequest(env, `hotels?${hotelQuery}`);
  }

  const results = (payments || []).map(payment => ({
    ...payment,
    hotel_name: hotels.find(h => h.id === payment.hotel_id)?.hotel_name || "Unknown hotel"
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
  const auth = await requireUser(request, env, cors);
  if (auth.error) return auth.error;

  if (!isSuperAdmin(auth.user, env)) {
    return json({ error: "Super Admin access required." }, 403, cors);
  }

  let body;

  try {
    body = await request.json();
  } catch {
    return json({ error: "Invalid verification request." }, 400, cors);
  }

  const paymentId = cleanText(body.payment_id, 50);

  if (!/^[0-9a-f-]{36}$/i.test(paymentId)) {
    return json({ error: "Invalid payment ID." }, 400, cors);
  }

  if (body.bank_credit_confirmed !== true) {
    return json({
      error: "Confirm that the actual bank credit has been independently checked before activation."
    }, 400, cors);
  }

  const query = new URLSearchParams({
    id: `eq.${paymentId}`,
    payment_status: "eq.pending",
    select: "id,hotel_id,payment_reference,bank_transfer_reference"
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

  const updated = await supabaseAdminRequest(
    env,
    `hotel_license_payments?id=eq.${paymentId}&payment_status=eq.pending`,
    {
      method: "PATCH",
      prefer: "return=representation",
      body: {
        payment_status: "successful",
        verified_by: auth.user.id,
        verified_at: new Date().toISOString(),
        verification_notes: cleanText(body.verification_notes, 500) ||
          "Actual bank credit independently confirmed by JOMA'S MEDIA."
      }
    }
  );

  if (!updated?.length) {
    return json({
      error: "Payment was not updated. Refresh the payment list."
    }, 409, cors);
  }

  return json({
    success: true,
    message: "Payment verified. The hotel licence has been activated.",
    payment: updated[0]
  }, 200, cors);
}

// =====================================================
// SUPER ADMIN: REJECT PAYMENT
// =====================================================

async function rejectLicensePayment(request, env, cors) {
  const auth = await requireUser(request, env, cors);
  if (auth.error) return auth.error;

  if (!isSuperAdmin(auth.user, env)) {
    return json({ error: "Super Admin access required." }, 403, cors);
  }

  let body;

  try {
    body = await request.json();
  } catch {
    return json({ error: "Invalid rejection request." }, 400, cors);
  }

  const paymentId = cleanText(body.payment_id, 50);
  const reason = cleanText(body.reason, 500);

  if (!/^[0-9a-f-]{36}$/i.test(paymentId) || !reason) {
    return json({
      error: "A valid payment ID and rejection reason are required."
    }, 400, cors);
  }

  const updated = await supabaseAdminRequest(
    env,
    `hotel_license_payments?id=eq.${paymentId}&payment_status=eq.pending`,
    {
      method: "PATCH",
      prefer: "return=representation",
      body: {
        payment_status: "rejected",
        verified_by: auth.user.id,
        verified_at: new Date().toISOString(),
        verification_notes: reason
      }
    }
  );

  if (!updated?.length) {
    return json({
      error: "Pending payment not found or already processed."
    }, 404, cors);
  }

  return json({
    success: true,
    message: "Payment submission rejected.",
    payment: updated[0]
  }, 200, cors);
}

// =====================================================
// HOSPIQ API ROUTER
// =====================================================

export default {
  async fetch(request, env) {
    const cors = getCorsHeaders(request, env);

    if (!cors) {
      return json({ error: "Origin not allowed." }, 403);
    }

    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: cors });
    }

    const url = new URL(request.url);

    try {
      if (
        url.pathname === "/api/health" &&
        request.method === "GET"
      ) {
        return json({
          success: true,
          service: "HOSPIQ API",
          status: "operational"
        }, 200, cors);
      }

      if (
        url.pathname === "/api/register" &&
        request.method === "POST"
      ) {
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

      if (
        url.pathname === "/api/me" &&
        request.method === "GET"
      ) {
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
          return json({ error: "Authentication required." }, 401, cors);
        }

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
      }

      const paymentEnvironment = missingEnvironment(env, [
        "SUPABASE_URL",
        "SUPABASE_ANON_KEY",
        "SUPABASE_SERVICE_ROLE_KEY"
      ]);

      if (
        url.pathname.startsWith("/api/license-payment/") ||
        url.pathname.startsWith("/api/admin/license-payments")
      ) {
        if (paymentEnvironment.length) {
          return json({
            error: "Licence payment service is not configured."
          }, 503, cors);
        }
      }

      if (
        url.pathname === "/api/license-payment/submit" &&
        request.method === "POST"
      ) {
        return await submitLicensePayment(request, env, cors);
      }

      if (
        url.pathname === "/api/license-payment/status" &&
        request.method === "GET"
      ) {
        return await getLicensePaymentStatus(request, env, cors);
      }

      if (
        url.pathname === "/api/admin/license-payments" &&
        request.method === "GET"
      ) {
        return await listPendingPayments(request, env, cors);
      }

      if (
        url.pathname === "/api/admin/license-payments/verify" &&
        request.method === "POST"
      ) {
        return await verifyLicensePayment(request, env, cors);
      }

      if (
        url.pathname === "/api/admin/license-payments/reject" &&
        request.method === "POST"
      ) {
        return await rejectLicensePayment(request, env, cors);
      }

      return json({ error: "API endpoint not found." }, 404, cors);

    } catch (error) {
      console.error("HOSPIQ API error:", error);

      return json({
        error: "An unexpected backend error occurred."
      }, 500, cors);
    }
  }
};
