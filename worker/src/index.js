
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

function requireEnvironment(env) {
  const required = [
    "SUPABASE_URL",
    "SUPABASE_ANON_KEY",
    "SUPABASE_SERVICE_ROLE_KEY"
  ];

  return required.filter(key => !env[key]);
}

async function authenticate(request, env) {
  const authorization = request.headers.get("Authorization");

  if (!authorization?.startsWith("Bearer ")) {
    return null;
  }

  const token = authorization.slice(7);

  if (!token) return null;

  const response = await fetch(
    `${env.SUPABASE_URL.replace(/\/$/, "")}/auth/v1/user`,
    {
      headers: {
        "apikey": env.SUPABASE_ANON_KEY,
        "Authorization": `Bearer ${token}`
      }
    }
  );

  if (!response.ok) return null;

  const user = await response.json();

  if (!user?.id || !user?.email) return null;

  return user;
}

async function supabaseAdminRequest(env, path) {
  const response = await fetch(
    `${env.SUPABASE_URL.replace(/\/$/, "")}/rest/v1/${path}`,
    {
      headers: {
        "apikey": env.SUPABASE_SERVICE_ROLE_KEY,
        "Authorization": `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}`,
        "Content-Type": "application/json"
      }
    }
  );

  if (!response.ok) {
    throw new Error("Database request failed.");
  }

  return response.json();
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

  if (!memberships.length) return [];

  const hotelIds = memberships.map(item => item.hotel_id);

  const hotelQuery = new URLSearchParams({
    id: `in.(${hotelIds.join(",")})`,
    select: "id,hotel_name,license_status,trial_ends_at,license_amount_ngn"
  });

  const hotels = await supabaseAdminRequest(
    env,
    `hotels?${hotelQuery}`
  );

  return memberships.map(membership => ({
    membership_id: membership.id,
    role: membership.role,
    hotel: hotels.find(
      hotel => hotel.id === membership.hotel_id
    ) || null
  }));
}

export default {
  async fetch(request, env) {
    const cors = getCorsHeaders(request, env);

    if (!cors) {
      return json({ error: "Origin not allowed." }, 403);
    }

    if (request.method === "OPTIONS") {
      return new Response(null, {
        status: 204,
        headers: cors
      });
    }

    const missing = requireEnvironment(env);

    if (missing.length) {
      return json({
        error: "Backend configuration is incomplete."
      }, 503, cors);
    }

    const url = new URL(request.url);
    const path = url.pathname;

    try {
      if (path === "/api/health" && request.method === "GET") {
        return json({
          success: true,
          service: "HOSPIQ API",
          status: "operational"
        }, 200, cors);
      }

      if (path === "/api/me" && request.method === "GET") {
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
          workspaces
        }, 200, cors);
      }

      return json({
        error: "API endpoint not found."
      }, 404, cors);

    } catch (error) {
      return json({
        error: "An unexpected backend error occurred."
      }, 500, cors);
    }
  }
};
