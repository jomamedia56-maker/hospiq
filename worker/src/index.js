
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
  return env.SUPABASE_URL.replace(/\/$/, "");
}

async function authenticate(request, env) {
  const authorization = request.headers.get("Authorization");

  if (!authorization?.startsWith("Bearer ")) {
    return null;
  }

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

async function supabaseAdminRequest(env, path) {
  const response = await fetch(
    `${getSupabaseUrl(env)}/rest/v1/${path}`,
    {
      headers: {
        apikey: env.SUPABASE_SERVICE_ROLE_KEY,
        Authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}`,
        "Content-Type": "application/json"
      }
    }
  );

  if (!response.ok) {
    throw new Error(
      `Supabase database request failed: ${response.status}`
    );
  }

  return response.json();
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

  const activeLicense =
    hotel.license_status === "active";

  const trialExpired =
    hotel.license_status === "trialing" &&
    Number.isFinite(trialEnd) &&
    trialEnd <= now;

  const remainingMilliseconds =
    trialValid ? trialEnd - now : 0;

  const remainingDays = trialValid
    ? Math.ceil(
        remainingMilliseconds / (1000 * 60 * 60 * 24)
      )
    : 0;

  let status = hotel.license_status;

  if (trialExpired) {
    status = "expired";
  }

  return {
    status,
    original_status: hotel.license_status,
    trial_started_at: hotel.trial_started_at || null,
    trial_ends_at: hotel.trial_ends_at || null,
    trial_days_remaining: remainingDays,
    trial_expired: trialExpired,
    license_amount_ngn: Number(
      hotel.license_amount_ngn || 100000
    ),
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

function cleanText(value, maxLength = 150) {
  if (typeof value !== "string") return "";
  return value.trim().slice(0, maxLength);
}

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
    !fullName ||
    !hotelName ||
    !email ||
    !phone ||
    !address ||
    !city ||
    !state ||
    !country ||
    !password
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

  const signupResponse = await fetch(
    signupUrl.toString(),
    {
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
    }
  );

  const result = await signupResponse.json().catch(() => ({}));

  if (!signupResponse.ok) {
    return json({
      error:
        result.msg ||
        result.message ||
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

export default {
  async fetch(request, env) {
    const cors = getCorsHeaders(request, env);

    if (!cors) {
      return json({
        error: "Origin not allowed."
      }, 403);
    }

    if (request.method === "OPTIONS") {
      return new Response(null, {
        status: 204,
        headers: cors
      });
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
          return json({
            error: "Authentication required."
          }, 401, cors);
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

          // Convenience fields for accounts with one workspace.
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

      return json({
        error: "API endpoint not found."
      }, 404, cors);

    } catch (error) {
      console.error("HOSPIQ API error:", error);

      return json({
        error: "An unexpected backend error occurred."
      }, 500, cors);
    }
  }
};
