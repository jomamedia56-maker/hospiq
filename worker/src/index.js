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

const LICENSE_FEE_USD = 100;
const LEGACY_LICENSE_FEE_NGN = 100000;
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
    "Access-Control-Allow-Methods": "GET, POST, PUT, PATCH, DELETE, OPTIONS",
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
      hotel.license_amount_ngn || LEGACY_LICENSE_FEE_NGN
    ),
    license_amount_usd: LICENSE_FEE_USD,
    license_currency: "USD",
    operational_access: trialValid || activeLicense,
    payment_required: !activeLicense && !trialValid
  };
}


// =====================================================
// HOSPIQ TRANSACTIONAL EMAILS (RESEND)
// =====================================================

function escapeEmailHtml(value) {
  return String(value ?? "").replace(/[&<>\"']/g, char => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '\"': "&quot;", "'": "&#39;"
  })[char]);
}

function hospiqEmailLayout({ name, preheader, heading, message, details = "" }) {
  const safeName = escapeEmailHtml(name || "there");
  return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
  <body style="margin:0;background:#f3f6fb;font-family:Arial,Helvetica,sans-serif;color:#17243a">
    <div style="display:none;max-height:0;overflow:hidden;opacity:0">${escapeEmailHtml(preheader || heading)}</div>
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#f3f6fb;padding:32px 12px"><tr><td align="center">
      <table role="presentation" width="600" cellspacing="0" cellpadding="0" style="max-width:600px;width:100%;background:#fff;border-radius:18px;overflow:hidden">
        <tr><td style="background:#071426;padding:28px 36px;border-bottom:4px solid #FFD524"><div style="font-size:27px;font-weight:800;letter-spacing:1px;color:#fff">HOSPIQ<span style="color:#FFD524">.</span></div><div style="font-size:12px;color:#c8d4e8;margin-top:7px">EVERY STAY. EVERY DETAIL. UNDER CONTROL.</div></td></tr>
        <tr><td style="padding:38px 36px 30px"><div style="font-size:13px;font-weight:700;letter-spacing:1px;color:#003BFF;text-transform:uppercase">HOSPIQ WORKSPACE UPDATE</div>
          <h1 style="font-size:25px;line-height:1.3;color:#071426;margin:14px 0 18px">${escapeEmailHtml(heading)}</h1>
          <p style="font-size:15px;line-height:1.8;margin:0 0 14px">Hello ${safeName},</p>
          <div style="font-size:15px;line-height:1.8;color:#46546a">${message}</div>
          ${details ? `<div style="margin-top:22px;padding:18px 20px;background:#f3f6fb;border-left:4px solid #FFD524;border-radius:8px;font-size:14px;line-height:1.8;color:#25344b">${details}</div>` : ""}
          <p style="font-size:13px;line-height:1.7;color:#718096;margin:28px 0 0">If you need assistance, contact the HOSPIQ support team on WhatsApp: +234 911 282 5112.</p>
        </td></tr>
        <tr><td style="background:#071426;padding:22px 36px;text-align:center;color:#d4deed;font-size:12px;line-height:1.9">
          <strong style="color:#fff">Powered by JOMA'S MEDIA</strong><br>Developed by JOMA'S MEDIA<br><span style="color:#91a2bc">© ${new Date().getUTCFullYear()} HOSPIQ. All rights reserved.</span>
        </td></tr>
      </table>
    </td></tr></table>
  </body></html>`;
}

async function sendHospiqEmail(env, { to, name, subject, heading, message, details, preheader }) {
  if (!env.RESEND_API_KEY || !env.RESEND_FROM_EMAIL || !to) {
    console.warn("HOSPIQ email skipped: configure RESEND_API_KEY and RESEND_FROM_EMAIL.");
    return { sent: false, skipped: true };
  }

  try {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${env.RESEND_API_KEY}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        from: env.RESEND_FROM_EMAIL,
        to: [to],
        subject,
        html: hospiqEmailLayout({ name, preheader, heading, message, details })
      })
    });
    if (!response.ok) {
      const error = await response.text();
      console.error("Resend delivery failed:", response.status, error.slice(0, 500));
      return { sent: false };
    }
    const result = await response.json().catch(() => ({}));
    return { sent: true, id: result.id || null };
  } catch (error) {
    console.error("HOSPIQ email request failed:", error?.message || "Unknown error");
    return { sent: false };
  }
}

async function getHotelOwnerContact(env, hotelId) {
  try {
    const query = new URLSearchParams({
      hotel_id: `eq.${hotelId}`, role: "eq.owner", status: "eq.active", select: "user_id", limit: "1"
    });
    const memberships = await supabaseAdminRequest(env, `hotel_memberships?${query}`);
    const ownerId = memberships?.[0]?.user_id;
    if (!ownerId) return null;
    const response = await fetch(`${getSupabaseUrl(env)}/auth/v1/admin/users/${ownerId}`, {
      headers: { apikey: env.SUPABASE_SERVICE_ROLE_KEY, Authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}` }
    });
    if (!response.ok) return null;
    const payload = await response.json();
    const owner = payload.user || payload;
    return { email: owner.email || "", name: owner.user_metadata?.full_name || owner.raw_user_meta_data?.full_name || "Hotel Owner" };
  } catch (error) {
    console.error("Unable to retrieve hotel owner email:", error?.message || "Unknown error");
    return null;
  }
}

async function getHotelRoleContacts(env, hotelId, role) {
  try {
    const query = new URLSearchParams({
      hotel_id: `eq.${hotelId}`,
      role: `eq.${role}`,
      status: "eq.active",
      select: "user_id",
      order: "created_at.asc"
    });
    const memberships = await supabaseAdminRequest(env, `hotel_memberships?${query}`);
    const contacts = [];

    for (const membership of Array.isArray(memberships) ? memberships : []) {
      if (!membership.user_id) continue;
      const response = await fetch(
        `${getSupabaseUrl(env)}/auth/v1/admin/users/${membership.user_id}`,
        {
          headers: {
            apikey: env.SUPABASE_SERVICE_ROLE_KEY,
            Authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}`
          }
        }
      );
      if (!response.ok) continue;
      const payload = await response.json();
      const account = payload.user || payload;
      if (!account.email) continue;
      contacts.push({
        userId: membership.user_id,
        email: account.email,
        name: account.user_metadata?.full_name ||
          account.raw_user_meta_data?.full_name ||
          (role === "manager" ? "Hotel Manager" : "Hotel Owner")
      });
    }
    return contacts;
  } catch (error) {
    console.error(`Unable to retrieve hotel ${role} contacts:`, error?.message || "Unknown error");
    return [];
  }
}

async function emailHotelOwner(env, hotelId, email) {
  const owner = await getHotelOwnerContact(env, hotelId);
  if (!owner?.email) return { sent: false, skipped: true };
  return sendHospiqEmail(env, { ...email, to: owner.email, name: owner.name });
}

async function emailHotelOwnerAndManagers(env, hotelId, email) {
  const owner = await getHotelOwnerContact(env, hotelId);
  const managers = await getHotelRoleContacts(env, hotelId, "manager");
  const recipients = [owner, ...managers].filter(contact => contact?.email);
  const unique = new Map();
  for (const contact of recipients) {
    const key = contact.email.trim().toLowerCase();
    if (key && !unique.has(key)) unique.set(key, contact);
  }

  const results = [];
  for (const contact of unique.values()) {
    results.push(await sendHospiqEmail(env, {
      ...email,
      to: contact.email,
      name: contact.name
    }));
  }
  return {
    sent: results.some(result => result.sent),
    sentCount: results.filter(result => result.sent).length,
    skipped: results.length === 0
  };
}

// =====================================================
// EMAIL AUTOMATION: DEDUPLICATED TRIAL NOTIFICATIONS
// Requires migration 018_hospiq_email_automation.sql.
// =====================================================

async function sendHotelEmailOnce(env, hotelId, eventKey, email) {
  if (!isValidUuid(hotelId) || !eventKey || eventKey.length > 80) {
    return { sent: false, skipped: true };
  }

  let event;
  try {
    event = await supabaseAdminRequest(env, "hotel_email_events", {
      method: "POST",
      prefer: "return=representation",
      body: {
        hotel_id: hotelId,
        event_key: eventKey,
        delivery_status: "sending"
      }
    });
  } catch (error) {
    if (error instanceof SupabaseError && error.code === "23505") {
      return { sent: false, duplicate: true };
    }
    throw error;
  }

  const eventId = event?.[0]?.id;
  if (!eventId) return { sent: false, skipped: true };

  const delivery = await emailHotelOwner(env, hotelId, email);
  if (!delivery.sent) {
    try {
      await supabaseAdminRequest(
        env,
        `hotel_email_events?id=eq.${eventId}`,
        { method: "DELETE" }
      );
    } catch (cleanupError) {
      console.error("Unable to release failed email event:", cleanupError?.message || "Unknown error");
    }
    return delivery;
  }

  await supabaseAdminRequest(
    env,
    `hotel_email_events?id=eq.${eventId}`,
    {
      method: "PATCH",
      prefer: "return=minimal",
      body: {
        delivery_status: "sent",
        provider_message_id: delivery.id || null,
        sent_at: new Date().toISOString()
      }
    }
  );

  return delivery;
}

function formatEmailDate(value) {
  const date = new Date(value);
  return Number.isFinite(date.getTime())
    ? date.toLocaleString("en-NG", { dateStyle: "medium", timeStyle: "short", timeZone: "Africa/Lagos" })
    : "Not available";
}

async function runHospiqEmailAutomation(env) {
  if (!env.RESEND_API_KEY || !env.RESEND_FROM_EMAIL) {
    console.warn("HOSPIQ email automation skipped: Resend environment variables are missing.");
    return { processed: 0, sent: 0, skipped: true };
  }

  const now = Date.now();
  const nowIso = new Date(now).toISOString();
  const staleBefore = new Date(now - 30 * 60 * 1000).toISOString();

  // Release abandoned reservations from a previous interrupted delivery attempt.
  try {
    await supabaseAdminRequest(
      env,
      `hotel_email_events?delivery_status=eq.sending&created_at=lt.${encodeURIComponent(staleBefore)}`,
      { method: "DELETE" }
    );
  } catch (error) {
    console.error("Email event cleanup failed:", error?.message || "Unknown error");
  }

  const query = new URLSearchParams({
    license_status: "eq.trialing",
    select: "id,hotel_name,license_status,trial_started_at,trial_ends_at,license_amount_ngn",
    trial_ends_at: "not.is.null",
    order: "trial_ends_at.asc",
    limit: "1000"
  });
  const hotels = await supabaseAdminRequest(env, `hotels?${query}`);
  let processed = 0;
  let sent = 0;

  for (const hotel of Array.isArray(hotels) ? hotels : []) {
    const start = hotel.trial_started_at ? new Date(hotel.trial_started_at).getTime() : NaN;
    const end = hotel.trial_ends_at ? new Date(hotel.trial_ends_at).getTime() : NaN;
    if (!Number.isFinite(end)) continue;

    const hotelName = escapeEmailHtml(hotel.hotel_name || "your hotel");
    const amount = Number(hotel.license_amount_ngn || LEGACY_LICENSE_FEE_NGN).toLocaleString("en-NG");
    const appUrl = (env.APP_URL || "https://hospiq.jomamedia.com.ng").replace(/\/$/, "");
    const paymentLink = `${appUrl}/dashboard`;

    const deliver = async (key, email) => {
      processed += 1;
      const result = await sendHotelEmailOnce(env, hotel.id, key, email);
      if (result.sent) sent += 1;
    };

    // Trial-start email: sent by the first scheduled run within 24 hours of start.
    if (Number.isFinite(start) && now >= start && now - start <= 24 * 60 * 60 * 1000) {
      await deliver(`trial_started:${start}`, {
        subject: `Your 7-Day HOSPIQ Trial Has Started | ${hotel.hotel_name}`,
        preheader: "Your hotel workspace is ready for its seven-day trial.",
        heading: "Your 7-day free trial has started",
        message: `Your <strong>${hotelName}</strong> workspace is now on the HOSPIQ free trial. You can use the operational features during the trial period. We recommend setting up your rooms, team and hotel details early.`,
        details: `<strong>Trial started:</strong> ${escapeEmailHtml(formatEmailDate(hotel.trial_started_at))}<br><strong>Trial ends:</strong> ${escapeEmailHtml(formatEmailDate(hotel.trial_ends_at))}<br><strong>After the trial:</strong> One-time activation fee of $100 USD per hotel workspace. No recurring subscription fee. <br><strong>Workspace:</strong> ${hotelName}`
      });
    }

    const remaining = end - now;
    if (remaining > 0 && remaining <= 3 * 86400000 && remaining > 2 * 86400000) {
      await deliver(`trial_3day:${end}`, {
        subject: `HOSPIQ Trial Reminder | 3 Days Remaining`,
        preheader: "Your HOSPIQ free trial ends in about three days.",
        heading: "Your free trial ends in 3 days",
        message: `This is a friendly reminder that the free trial for <strong>${hotelName}</strong> is approaching its end. Your workspace remains fully operational during the trial.`,
        details: `<strong>Trial ends:</strong> ${escapeEmailHtml(formatEmailDate(hotel.trial_ends_at))}<br><strong>One-time activation fee:</strong> $100 USD<br><strong>Next step:</strong> Open your workspace to review the licence payment instructions. <a href="${escapeEmailHtml(paymentLink)}" style="color:#003BFF;font-weight:700">Open HOSPIQ</a>`
      });
    }

    if (remaining > 0 && remaining <= 86400000) {
      await deliver(`trial_1day:${end}`, {
        subject: `Action Required: HOSPIQ Trial Ends Tomorrow`,
        preheader: "Your HOSPIQ free trial is nearing its end.",
        heading: "Your free trial ends tomorrow",
        message: `The free trial for <strong>${hotelName}</strong> is scheduled to end within the next 24 hours. To avoid interruption to daily hotel operations, please arrange the one-time workspace activation payment.`,
        details: `<strong>Trial ends:</strong> ${escapeEmailHtml(formatEmailDate(hotel.trial_ends_at))}<br><strong>Activation fee:</strong> $100 USD<br><strong>Payment:</strong> Continue to secure Flutterwave checkout from your HOSPIQ workspace. Payment is verified automatically before activation. <a href="${escapeEmailHtml(paymentLink)}" style="color:#003BFF;font-weight:700">Open HOSPIQ</a>`
      });
    }

    if (remaining <= 0) {
      await deliver(`trial_expired:${end}`, {
        subject: `HOSPIQ Trial Ended | Licence Activation Required`,
        preheader: "Your HOSPIQ trial has ended. Your records remain available.",
        heading: "Your free trial has ended",
        message: `The 7-day free trial for <strong>${hotelName}</strong> has ended. Operational actions are now restricted until the hotel workspace licence is activated. Your existing records remain available in read-only mode; they have not been deleted.`,
        details: `<strong>Trial ended:</strong> ${escapeEmailHtml(formatEmailDate(hotel.trial_ends_at))}<br><strong>One-time activation fee:</strong> $100 USD<br><strong>Payment:</strong> Open your HOSPIQ workspace and continue to secure Flutterwave checkout. Your existing records remain available in read-only mode. <a href="${escapeEmailHtml(paymentLink)}" style="color:#003BFF;font-weight:700">Open HOSPIQ to activate your licence</a>`
      });
    }
  }

  console.log("HOSPIQ email automation completed:", { processed, sent, at: nowIso });
  return { processed, sent, skipped: false };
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
          license_amount_usd: license.license_amount_usd,
          license_currency: license.license_currency,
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
// OWNER WELCOME EMAIL
// Sent once when an owner first opens their workspace after login.
// Uses hotel_email_events for deduplication (migration 018).
// =====================================================

async function sendWelcomeEmailForUser(user, env) {
  const workspaces = await getUserWorkspaces(user, env);
  const ownedWorkspaces = workspaces.filter(item =>
    item.role === "owner" && item.hotel?.id
  );

  if (!ownedWorkspaces.length) {
    return { sent: 0, skipped: true, reason: "No owner workspace found." };
  }

  const appUrl = (env.APP_URL || "https://hospiq.name.ng").replace(/\/$/, "");
  let sent = 0;
  let duplicates = 0;
  let skipped = 0;

  for (const workspace of ownedWorkspaces) {
    const hotel = workspace.hotel;
    const hotelName = escapeEmailHtml(hotel.hotel_name || "your hotel");

    const result = await sendHotelEmailOnce(env, hotel.id, "welcome_v1", {
      subject: `Welcome to HOSPIQ | ${hotel.hotel_name || "Your Hotel"} Workspace`,
      preheader: "Your HOSPIQ workspace is ready. Here is how to get started.",
      heading: "Welcome to HOSPIQ",
      message: `
        <p>Congratulations on setting up <strong>${hotelName}</strong> on HOSPIQ. Your hotel workspace brings essential front-desk and day-to-day hotel operations together in one place.</p>
        <p>Use this quick guide to get your workspace ready:</p>
        <h2 style="font-size:17px;color:#071426;margin:22px 0 8px">What you can manage with HOSPIQ</h2>
        <ul style="padding-left:22px;margin:8px 0 18px">
          <li style="margin-bottom:9px"><strong>Rooms and room categories:</strong> Create room categories, add rooms, set rates and monitor room status.</li>
          <li style="margin-bottom:9px"><strong>Bookings and front desk:</strong> Register bookings, manage guest arrivals and departures, and follow booking status.</li>
          <li style="margin-bottom:9px"><strong>Guest records:</strong> Keep guest information organised and accessible to authorised team members.</li>
          <li style="margin-bottom:9px"><strong>Payments:</strong> Record and review payments associated with hotel bookings.</li>
          <li style="margin-bottom:9px"><strong>Staff management:</strong> Invite team members and assign the appropriate manager or receptionist access.</li>
          <li style="margin-bottom:9px"><strong>Reports:</strong> Review available operational and financial summaries to understand hotel activity.</li>
        </ul>
        <h2 style="font-size:17px;color:#071426;margin:22px 0 8px">Your recommended setup checklist</h2>
        <ol style="padding-left:22px;margin:8px 0 18px">
          <li style="margin-bottom:8px">Confirm your hotel profile and workspace details.</li>
          <li style="margin-bottom:8px">Create your room categories and enter your rooms.</li>
          <li style="margin-bottom:8px">Review room rates and room availability.</li>
          <li style="margin-bottom:8px">Invite your managers and front-desk receptionists.</li>
          <li style="margin-bottom:8px">Show your team how to record bookings, guest check-ins, check-outs and payments.</li>
        </ol>
        <p>As the hotel owner, you remain in control of workspace management and staff access. Give each team member only the access needed for their role.</p>
        <p style="margin-top:22px"><a href="${escapeEmailHtml(appUrl)}/dashboard" style="display:inline-block;background:#003BFF;color:#ffffff;text-decoration:none;font-weight:700;padding:13px 22px;border-radius:7px">Open Your HOSPIQ Workspace</a></p>
      `,
      details: `<strong>Your workspace:</strong> ${hotelName}<br><strong>Free trial:</strong> 7 days from successful registration and email verification.<br><strong>After the trial:</strong> One-time activation fee of $100 USD per hotel workspace. There is no recurring subscription fee under the current licence plan.<br><strong>Access:</strong> If the trial expires before activation, existing records remain available in read-only mode while operational actions are restricted.`
    });

    if (result.sent) sent += 1;
    else if (result.duplicate) duplicates += 1;
    else skipped += 1;
  }

  return { sent, duplicates, skipped, workspace_count: ownedWorkspaces.length };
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

    const keys = Object.keys(body || {}).filter(key => key !== "hotel_id");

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

async function createRoomCategory(request, env, cors, user) {
  const body = await readJsonBody(request);

  if (!body) {
    return json({ error: "Invalid category data." }, 400, cors);
  }

  const hotelId = cleanText(body.hotel_id, 50);
  const access = await getHotelAccess(user, hotelId, env);

  if (access.error) {
    return json({ error: access.error }, access.status, cors);
  }

  const permissionError = checkManagementPermission(access);

  if (permissionError) {
    return json(permissionError, permissionError.status, cors);
  }

  const name = cleanText(body.name, 100);
  const description = nullableText(body.description, 500);
  const price = parsePrice(body.default_price ?? 0);

  if (name.length < 2 || name.length > 100) {
    return json({
      error: "Category name must contain between 2 and 100 characters."
    }, 400, cors);
  }

  if (description === undefined) {
    return json({ error: "Invalid category description." }, 400, cors);
  }

  if (!price.valid) {
    return json({
      error: "Category price must be a valid non-negative amount."
    }, 400, cors);
  }

  const duplicateQuery = new URLSearchParams({
    hotel_id: `eq.${hotelId}`,
    name: `eq.${name}`,
    select: "id",
    limit: "1"
  });

  const duplicates = await supabaseAdminRequest(
    env,
    `room_categories?${duplicateQuery}`
  );

  if (duplicates?.length) {
    return json({
      error: "A room category with this name already exists."
    }, 409, cors);
  }

  const created = await supabaseAdminRequest(
    env,
    "room_categories",
    {
      method: "POST",
      prefer: "return=representation",
      body: {
        hotel_id: hotelId,
        name,
        description,
        default_price: price.value
      }
    }
  );

  return json({
    success: true,
    message: "Room category created successfully.",
    category: created?.[0] || null
  }, 201, cors);
}

async function updateRoomCategory(request, env, cors, user, categoryId) {
  if (!isValidUuid(categoryId)) {
    return json({ error: "Invalid category ID." }, 400, cors);
  }

  const body = await readJsonBody(request);

  if (!body) {
    return json({ error: "Invalid category data." }, 400, cors);
  }

  const hotelId = cleanText(body.hotel_id, 50);
  const access = await getHotelAccess(user, hotelId, env);

  if (access.error) {
    return json({ error: access.error }, access.status, cors);
  }

  const permissionError = checkManagementPermission(access);

  if (permissionError) {
    return json(permissionError, permissionError.status, cors);
  }

  const existingQuery = new URLSearchParams({
    id: `eq.${categoryId}`,
    hotel_id: `eq.${hotelId}`,
    select: "id"
  });

  const existing = await supabaseAdminRequest(
    env,
    `room_categories?${existingQuery}`
  );

  if (!existing?.length) {
    return json({ error: "Room category not found." }, 404, cors);
  }

  const updates = {};

  if (Object.prototype.hasOwnProperty.call(body, "name")) {
    const name = cleanText(body.name, 100);

    if (name.length < 2) {
      return json({
        error: "Category name must contain at least 2 characters."
      }, 400, cors);
    }

    const duplicateQuery = new URLSearchParams({
      hotel_id: `eq.${hotelId}`,
      name: `eq.${name}`,
      id: `neq.${categoryId}`,
      select: "id",
      limit: "1"
    });

    const duplicates = await supabaseAdminRequest(
      env,
      `room_categories?${duplicateQuery}`
    );

    if (duplicates?.length) {
      return json({
        error: "Another category already uses this name."
      }, 409, cors);
    }

    updates.name = name;
  }

  if (Object.prototype.hasOwnProperty.call(body, "description")) {
    const description = nullableText(body.description, 500);

    if (description === undefined) {
      return json({ error: "Invalid category description." }, 400, cors);
    }

    updates.description = description;
  }

  if (Object.prototype.hasOwnProperty.call(body, "default_price")) {
    const price = parsePrice(body.default_price);

    if (!price.valid) {
      return json({ error: "Invalid category price." }, 400, cors);
    }

    updates.default_price = price.value;
  }

  if (!Object.keys(updates).length) {
    return json({ error: "No valid category changes were supplied." }, 400, cors);
  }

  const updated = await supabaseAdminRequest(
    env,
    `room_categories?id=eq.${categoryId}&hotel_id=eq.${hotelId}`,
    {
      method: "PATCH",
      prefer: "return=representation",
      body: updates
    }
  );

  return json({
    success: true,
    message: "Room category updated successfully.",
    category: updated?.[0] || null
  }, 200, cors);
}

async function deleteRoomCategory(request, env, cors, user, categoryId) {
  if (!isValidUuid(categoryId)) {
    return json({ error: "Invalid category ID." }, 400, cors);
  }

  const url = new URL(request.url);
  const hotelId = url.searchParams.get("hotel_id");

  const access = await getHotelAccess(user, hotelId, env);

  if (access.error) {
    return json({ error: access.error }, access.status, cors);
  }

  const permissionError = checkManagementPermission(access);

  if (permissionError) {
    return json(permissionError, permissionError.status, cors);
  }

  const roomQuery = new URLSearchParams({
    hotel_id: `eq.${hotelId}`,
    category_id: `eq.${categoryId}`,
    select: "id",
    limit: "1"
  });

  const rooms = await supabaseAdminRequest(
    env,
    `rooms?${roomQuery}`
  );

  if (rooms?.length) {
    return json({
      error: "This category still has rooms assigned to it. Move or delete those rooms before deleting the category."
    }, 409, cors);
  }

  await supabaseAdminRequest(
    env,
    `room_categories?id=eq.${categoryId}&hotel_id=eq.${hotelId}`,
    { method: "DELETE" }
  );

  return json({
    success: true,
    message: "Room category deleted successfully."
  }, 200, cors);
}

// =====================================================
// ROOMS
// =====================================================

async function listRooms(request, env, cors, user) {
  const url = new URL(request.url);
  const hotelId = url.searchParams.get("hotel_id");

  const access = await getHotelAccess(user, hotelId, env);

  if (access.error) {
    return json({ error: access.error }, access.status, cors);
  }

  const query = new URLSearchParams({
    hotel_id: `eq.${hotelId}`,
    select: "id,hotel_id,category_id,room_number,floor,price_override,status,notes,created_at,updated_at",
    order: "room_number.asc"
  });

  const rooms = await supabaseAdminRequest(
    env,
    `rooms?${query}`
  );

  const categoryQuery = new URLSearchParams({
    hotel_id: `eq.${hotelId}`,
    select: "id,name,default_price"
  });

  const categories = await supabaseAdminRequest(
    env,
    `room_categories?${categoryQuery}`
  );

  const results = (rooms || []).map(room => {
    const category = (categories || []).find(
      item => item.id === room.category_id
    );

    return {
      ...room,
      category: category || null,
      effective_price: room.price_override !== null
        ? Number(room.price_override)
        : Number(category?.default_price || 0)
    };
  });

  return json({
    success: true,
    rooms: results,
    count: results.length
  }, 200, cors);
}

async function createRoom(request, env, cors, user) {
  const body = await readJsonBody(request);

  if (!body) {
    return json({ error: "Invalid room data." }, 400, cors);
  }

  const hotelId = cleanText(body.hotel_id, 50);
  const access = await getHotelAccess(user, hotelId, env);

  if (access.error) {
    return json({ error: access.error }, access.status, cors);
  }

  const permissionError = checkRoomPermission(access, body, true);

  if (permissionError) {
    return json(permissionError, permissionError.status, cors);
  }

  const roomNumber = cleanText(body.room_number, 30);
  const categoryId = cleanText(body.category_id, 50);
  const floor = nullableText(body.floor, 50);
  const notes = nullableText(body.notes, 1000);
  const price = body.price_override === undefined
    ? { valid: true, value: null }
    : parsePrice(body.price_override, true);

  const status = body.status || "available";

  if (!roomNumber || roomNumber.length > 30) {
    return json({
      error: "Room number must contain between 1 and 30 characters."
    }, 400, cors);
  }

  if (!isValidUuid(categoryId)) {
    return json({ error: "Select a valid room category." }, 400, cors);
  }

  if (!price.valid) {
    return json({
      error: "Room price override must be a valid non-negative amount."
    }, 400, cors);
  }

  if (!ROOM_STATUSES.includes(status)) {
    return json({ error: "Invalid room status." }, 400, cors);
  }

  if (
    floor === undefined ||
    notes === undefined
  ) {
    return json({ error: "Invalid floor or room notes." }, 400, cors);
  }

  const categoryQuery = new URLSearchParams({
    id: `eq.${categoryId}`,
    hotel_id: `eq.${hotelId}`,
    select: "id",
    limit: "1"
  });

  const categories = await supabaseAdminRequest(
    env,
    `room_categories?${categoryQuery}`
  );

  if (!categories?.length) {
    return json({
      error: "The selected category does not belong to this hotel."
    }, 400, cors);
  }

  const duplicateQuery = new URLSearchParams({
    hotel_id: `eq.${hotelId}`,
    room_number: `eq.${roomNumber}`,
    select: "id",
    limit: "1"
  });

  const duplicates = await supabaseAdminRequest(
    env,
    `rooms?${duplicateQuery}`
  );

  if (duplicates?.length) {
    return json({
      error: "This room number is already in use in this hotel."
    }, 409, cors);
  }

  const created = await supabaseAdminRequest(
    env,
    "rooms",
    {
      method: "POST",
      prefer: "return=representation",
      body: {
        hotel_id: hotelId,
        category_id: categoryId,
        room_number: roomNumber,
        floor,
        price_override: price.value,
        status,
        notes
      }
    }
  );

  return json({
    success: true,
    message: "Room created successfully.",
    room: created?.[0] || null
  }, 201, cors);
}

async function updateRoom(request, env, cors, user, roomId) {
  if (!isValidUuid(roomId)) {
    return json({ error: "Invalid room ID." }, 400, cors);
  }

  const body = await readJsonBody(request);

  if (!body) {
    return json({ error: "Invalid room data." }, 400, cors);
  }

  const hotelId = cleanText(body.hotel_id, 50);
  const access = await getHotelAccess(user, hotelId, env);

  if (access.error) {
    return json({ error: access.error }, access.status, cors);
  }

  const permissionError = checkRoomPermission(access, body);

  if (permissionError) {
    return json(permissionError, permissionError.status, cors);
  }

  const existingQuery = new URLSearchParams({
    id: `eq.${roomId}`,
    hotel_id: `eq.${hotelId}`,
    select: "id,status"
  });

  const existingRooms = await supabaseAdminRequest(
    env,
    `rooms?${existingQuery}`
  );

  const existing = existingRooms?.[0];

  if (!existing) {
    return json({ error: "Room not found." }, 404, cors);
  }

  const updates = {};

  if (Object.prototype.hasOwnProperty.call(body, "room_number")) {
    const roomNumber = cleanText(body.room_number, 30);

    if (!roomNumber) {
      return json({ error: "Room number is required." }, 400, cors);
    }

    const duplicateQuery = new URLSearchParams({
      hotel_id: `eq.${hotelId}`,
      room_number: `eq.${roomNumber}`,
      id: `neq.${roomId}`,
      select: "id",
      limit: "1"
    });

    const duplicates = await supabaseAdminRequest(
      env,
      `rooms?${duplicateQuery}`
    );

    if (duplicates?.length) {
      return json({
        error: "Another room already uses this room number."
      }, 409, cors);
    }

    updates.room_number = roomNumber;
  }

  if (Object.prototype.hasOwnProperty.call(body, "category_id")) {
    const categoryId = cleanText(body.category_id, 50);

    if (!isValidUuid(categoryId)) {
      return json({ error: "Invalid room category." }, 400, cors);
    }

    const categoryQuery = new URLSearchParams({
      id: `eq.${categoryId}`,
      hotel_id: `eq.${hotelId}`,
      select: "id",
      limit: "1"
    });

    const categories = await supabaseAdminRequest(
      env,
      `room_categories?${categoryQuery}`
    );

    if (!categories?.length) {
      return json({
        error: "The selected category does not belong to this hotel."
      }, 400, cors);
    }

    updates.category_id = categoryId;
  }

  if (Object.prototype.hasOwnProperty.call(body, "floor")) {
    const floor = nullableText(body.floor, 50);

    if (floor === undefined) {
      return json({ error: "Invalid floor." }, 400, cors);
    }

    updates.floor = floor;
  }

  if (Object.prototype.hasOwnProperty.call(body, "notes")) {
    const notes = nullableText(body.notes, 1000);

    if (notes === undefined) {
      return json({ error: "Invalid room notes." }, 400, cors);
    }

    updates.notes = notes;
  }

  if (Object.prototype.hasOwnProperty.call(body, "price_override")) {
    const price = parsePrice(body.price_override, true);

    if (!price.valid) {
      return json({ error: "Invalid room price override." }, 400, cors);
    }

    updates.price_override = price.value;
  }

  if (Object.prototype.hasOwnProperty.call(body, "status")) {
    if (!ROOM_STATUSES.includes(body.status)) {
      return json({ error: "Invalid room status." }, 400, cors);
    }

    if (
      access.membership.role === "receptionist" &&
      !RECEPTIONIST_ROOM_STATUSES.includes(body.status)
    ) {
      return json({
        error: "Receptionists cannot deactivate rooms."
      }, 403, cors);
    }

    updates.status = body.status;
  }

  if (!Object.keys(updates).length) {
    return json({ error: "No valid room changes were supplied." }, 400, cors);
  }

  const updated = await supabaseAdminRequest(
    env,
    `rooms?id=eq.${roomId}&hotel_id=eq.${hotelId}`,
    {
      method: "PATCH",
      prefer: "return=representation",
      body: updates
    }
  );

  return json({
    success: true,
    message: "Room updated successfully.",
    room: updated?.[0] || null
  }, 200, cors);
}

async function deleteRoom(request, env, cors, user, roomId) {
  if (!isValidUuid(roomId)) {
    return json({ error: "Invalid room ID." }, 400, cors);
  }

  const url = new URL(request.url);
  const hotelId = url.searchParams.get("hotel_id");

  const access = await getHotelAccess(user, hotelId, env);

  if (access.error) {
    return json({ error: access.error }, access.status, cors);
  }

  const permissionError = checkManagementPermission(access);

  if (permissionError) {
    return json(permissionError, permissionError.status, cors);
  }

  const roomQuery = new URLSearchParams({
    id: `eq.${roomId}`,
    hotel_id: `eq.${hotelId}`,
    select: "id"
  });

  const rooms = await supabaseAdminRequest(
    env,
    `rooms?${roomQuery}`
  );

  if (!rooms?.length) {
    return json({ error: "Room not found." }, 404, cors);
  }

  const bookingQuery = new URLSearchParams({
    hotel_id: `eq.${hotelId}`,
    room_id: `eq.${roomId}`,
    status: "in.(reserved,checked_in)",
    select: "id",
    limit: "1"
  });

  const bookings = await supabaseAdminRequest(
    env,
    `bookings?${bookingQuery}`
  );

  if (bookings?.length) {
    return json({
      error: "This room cannot be deleted while it has an active booking."
    }, 409, cors);
  }

  await supabaseAdminRequest(
    env,
    `rooms?id=eq.${roomId}&hotel_id=eq.${hotelId}`,
    { method: "DELETE" }
  );

  return json({
    success: true,
    message: "Room deleted successfully."
  }, 200, cors);
}

// =====================================================
// STAFF MANAGEMENT
// =====================================================

async function supabaseUserRpc(request, env, functionName, args = {}) {
  const authorization = request.headers.get("Authorization");

  const response = await fetch(
    `${getSupabaseUrl(env)}/rest/v1/rpc/${functionName}`,
    {
      method: "POST",
      headers: {
        apikey: env.SUPABASE_ANON_KEY,
        Authorization: authorization || "",
        "Content-Type": "application/json"
      },
      body: JSON.stringify(args)
    }
  );

  const responseText = await response.text();

  if (!response.ok) {
    let details = {};

    try {
      details = JSON.parse(responseText);
    } catch {
      // Keep database details private.
    }

    throw new SupabaseError(
      details.message || "Staff database operation failed.",
      response.status,
      details.code || null
    );
  }

  if (!responseText) return null;

  try {
    return JSON.parse(responseText);
  } catch {
    throw new Error("Invalid staff database response.");
  }
}

async function listHotelStaff(request, env, cors, user) {
  const url = new URL(request.url);
  const hotelId = cleanText(url.searchParams.get("hotel_id"), 50);

  const access = await getHotelAccess(user, hotelId, env);

  if (access.error) {
    return json({ error: access.error }, access.status, cors);
  }

  if (!requireManagementRole(access)) {
    return json({
      error: "Only the hotel owner or manager can view staff records."
    }, 403, cors);
  }

  const staff = await supabaseUserRpc(
    request,
    env,
    "get_hotel_staff",
    { p_hotel_id: hotelId }
  );

  return json({
    success: true,
    staff: Array.isArray(staff) ? staff : []
  }, 200, cors);
}

async function inviteHotelStaff(request, env, cors, user) {
  const body = await readJsonBody(request);

  if (!body) {
    return json({ error: "Invalid employee information." }, 400, cors);
  }

  const hotelId = cleanText(body.hotel_id, 50);
  const fullName = cleanText(body.full_name, 100);
  const email = cleanText(body.email, 254).toLowerCase();
  const phone = cleanText(body.phone, 30);
  const department = cleanText(body.department, 80);
  const jobTitle = cleanText(body.job_title, 100);
  const role = cleanText(body.role, 30).toLowerCase();

  const access = await getHotelAccess(user, hotelId, env);

  if (access.error) {
    return json({ error: access.error }, access.status, cors);
  }

  const permissionError = checkManagementPermission(access);

  if (permissionError) {
    return json(permissionError, permissionError.status, cors);
  }

  if (fullName.length < 2 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return json({
      error: "Enter a valid employee name and email address."
    }, 400, cors);
  }

  if (phone.length < 7 || department.length < 2 || jobTitle.length < 2) {
    return json({
      error: "Phone, department and job title are required."
    }, 400, cors);
  }

  if (!["manager", "receptionist"].includes(role)) {
    return json({ error: "Select a valid staff access role." }, 400, cors);
  }

  if (access.membership.role === "manager" && role !== "receptionist") {
    return json({
      error: "Managers can only invite receptionists."
    }, 403, cors);
  }

  const redirectBase = (env.APP_URL || "https://hospiq.name.ng")
    .replace(/\/$/, "");
  const redirectUrl = `${redirectBase}/auth/callback?type=invite`;
  const inviteUrl = new URL(`${getSupabaseUrl(env)}/auth/v1/invite`);
  inviteUrl.searchParams.set("redirect_to", redirectUrl);

  const inviteResponse = await fetch(inviteUrl.toString(), {
    method: "POST",
    headers: {
      apikey: env.SUPABASE_SERVICE_ROLE_KEY,
      Authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      email,
      data: { full_name: fullName },
      redirect_to: redirectUrl
    })
  });

  const inviteResult = await inviteResponse.json().catch(() => ({}));

  const invitedUserId = inviteResult.id || inviteResult.user?.id;

  if (!inviteResponse.ok || !invitedUserId) {
    const message = String(
      inviteResult.msg || inviteResult.message || inviteResult.error_description || ""
    ).toLowerCase();

    if (
      inviteResponse.status === 422 ||
      message.includes("already") ||
      message.includes("registered")
    ) {
      return json({
        error: "This email address is already registered. Use another email address."
      }, 409, cors);
    }

    console.error("Staff invitation failed:", {
      status: inviteResponse.status,
      message: inviteResult.message || inviteResult.msg || null
    });

    return json({
      error: "The employee invitation could not be sent. Check Supabase email/SMTP configuration and try again."
    }, 502, cors);
  }

  let membershipId = null;
  let failedStage = "membership_creation";

  try {
    const rpcResult = await supabaseUserRpc(
      request,
      env,
      "add_hotel_staff",
      {
        p_hotel_id: hotelId,
        p_user_id: invitedUserId,
        p_role: role
      }
    );

    membershipId = typeof rpcResult === "string"
      ? rpcResult
      : Array.isArray(rpcResult)
        ? rpcResult[0]
        : rpcResult;

    if (membershipId && typeof membershipId === "object") {
      membershipId =
        membershipId.add_hotel_staff ||
        membershipId.id ||
        Object.values(membershipId)[0];
    }

    if (!isValidUuid(membershipId)) {
      throw new Error("Staff membership was not created.");
    }

    failedStage = "staff_details_save";

    // Upsert makes this step safe to retry if a details row already exists.
    await supabaseAdminRequest(
      env,
      "hotel_staff_details?on_conflict=membership_id",
      {
        method: "POST",
        prefer: "resolution=merge-duplicates,return=minimal",
        body: {
          membership_id: membershipId,
          hotel_id: hotelId,
          phone,
          department,
          job_title: jobTitle
        }
      }
    );
  } catch (error) {
    // Do not delete the invited Auth user here. The membership RPC may already
    // have committed, and deleting the user can leave broken/partial records.
    console.error("Staff invitation setup failed:", {
      stage: failedStage,
      name: error?.name || "Error",
      status: error?.status || null,
      code: error?.code || null
    });

    return json({
      error: failedStage === "staff_details_save"
        ? "The employee account and hotel membership were created, but the staff profile could not be saved. The account has been kept safely; contact support to complete the profile."
        : "The employee invitation was sent, but hotel membership creation failed. The account has been kept safely; contact support to complete the setup.",
      diagnostic: {
        stage: failedStage,
        status: Number.isInteger(error?.status) ? error.status : null,
        code: typeof error?.code === "string" ? error.code : null
      }
    }, 500, cors);
  }

  await sendHospiqEmail(env, {
    to: email,
    name: fullName,
    subject: `Welcome to ${access.hotel.hotel_name} on HOSPIQ`,
    preheader: "Your hotel workspace account has been prepared.",
    heading: "Your HOSPIQ team access is ready",
    message: `Your account has been added to <strong>${escapeEmailHtml(access.hotel.hotel_name)}</strong> as a <strong>${escapeEmailHtml(role)}</strong>. A separate secure invitation email has been sent to help you complete your account setup.`,
    details: `<strong>Workspace:</strong> ${escapeEmailHtml(access.hotel.hotel_name)}<br><strong>Role:</strong> ${escapeEmailHtml(role)}<br><strong>Department:</strong> ${escapeEmailHtml(department)}<br><strong>Job title:</strong> ${escapeEmailHtml(jobTitle)}`
  });

  return json({
    success: true,
    message: "Employee invitation sent successfully.",
    staff: {
      membership_id: membershipId,
      staff_user_id: invitedUserId,
      staff_name: fullName,
      staff_email: email,
      staff_role: role,
      staff_status: "active",
      staff_phone: phone,
      staff_department: department,
      staff_job_title: jobTitle,
      invitation_accepted: false
    }
  }, 201, cors);
}

async function updateHotelStaff(request, env, cors, user, membershipId) {
  if (!isValidUuid(membershipId)) {
    return json({ error: "Invalid staff membership ID." }, 400, cors);
  }

  const body = await readJsonBody(request);

  if (!body) {
    return json({ error: "Invalid staff update." }, 400, cors);
  }

  const hotelId = cleanText(body.hotel_id, 50);
  const role = cleanText(body.role, 30).toLowerCase();
  const status = cleanText(body.status, 30).toLowerCase();

  if (!isValidUuid(hotelId)) {
    return json({ error: "A valid hotel workspace is required." }, 400, cors);
  }

  if (!["manager", "receptionist"].includes(role)) {
    return json({ error: "Invalid staff role." }, 400, cors);
  }

  if (!["active", "suspended", "revoked"].includes(status)) {
    return json({ error: "Invalid staff status." }, 400, cors);
  }

  const access = await getHotelAccess(user, hotelId, env);

  if (access.error) {
    return json({ error: access.error }, access.status, cors);
  }

  const permissionError = checkManagementPermission(access);

  if (permissionError) {
    return json(permissionError, permissionError.status, cors);
  }

  if (access.membership.role === "manager" && role !== "receptionist") {
    return json({
      error: "Managers can only assign the receptionist role."
    }, 403, cors);
  }

  await supabaseUserRpc(
    request,
    env,
    "update_hotel_staff",
    {
      p_hotel_id: hotelId,
      p_membership_id: membershipId,
      p_new_role: role,
      p_new_status: status
    }
  );

  return json({
    success: true,
    message: "Staff record updated successfully."
  }, 200, cors);
}

async function revokeHotelStaff(request, env, cors, user, membershipId) {
  if (!isValidUuid(membershipId)) {
    return json({ error: "Invalid staff membership ID." }, 400, cors);
  }

  const body = await readJsonBody(request);

  if (!body) {
    return json({ error: "Invalid staff removal request." }, 400, cors);
  }

  const hotelId = cleanText(body.hotel_id, 50);
  const reason = cleanText(body.reason, 500);

  if (!isValidUuid(hotelId) || reason.length < 5) {
    return json({
      error: "A valid hotel workspace and a reason of at least 5 characters are required."
    }, 400, cors);
  }

  const access = await getHotelAccess(user, hotelId, env);

  if (access.error) {
    return json({ error: access.error }, access.status, cors);
  }

  const permissionError = checkManagementPermission(access);

  if (permissionError) {
    return json(permissionError, permissionError.status, cors);
  }

  await supabaseUserRpc(
    request,
    env,
    "revoke_hotel_staff",
    {
      p_hotel_id: hotelId,
      p_membership_id: membershipId,
      p_reason: reason
    }
  );

  return json({
    success: true,
    message: "Staff access revoked successfully."
  }, 200, cors);
}

// =====================================================
// REGISTRATION
// =====================================================

async function registerHotel(request, env, cors) {
  const body = await readJsonBody(request);

  if (!body) {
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
// FLUTTERWAVE STANDARD LICENCE CHECKOUT (USD 100)
// The amount and currency are fixed server-side. A browser
// redirect is never trusted; verification is performed by
// this Worker against Flutterwave before licence activation.
// Requires migration 019_flutterwave_usd_licensing.sql.
// =====================================================

function safeEqual(a, b) {
  if (typeof a !== "string" || typeof b !== "string" || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

async function flutterwaveVerifyTransaction(env, transactionId) {
  const response = await fetch(
    `https://api.flutterwave.com/v3/transactions/${encodeURIComponent(transactionId)}/verify`,
    { headers: { Authorization: `Bearer ${env.FLW_SECRET_KEY}`, Accept: "application/json" } }
  );
  const payload = await response.json().catch(() => ({}));
  if (!response.ok || payload.status !== "success" || !payload.data) {
    throw new Error("Flutterwave transaction verification failed.");
  }
  return payload.data;
}

async function applyVerifiedFlutterwavePayment(env, transactionId, txRef) {
  if (!/^\d+$/.test(String(transactionId || "")) || !txRef || txRef.length > 120) {
    return { ok: false, reason: "invalid_reference" };
  }

  const verified = await flutterwaveVerifyTransaction(env, transactionId);
  const verifiedRef = String(verified.tx_ref || "");
  const verifiedCurrency = String(verified.currency || "").toUpperCase();
  const verifiedAmount = Number(verified.amount);
  const providerStatus = String(verified.status || "").toLowerCase();

  if (providerStatus !== "successful" || verifiedRef !== txRef ||
      verifiedCurrency !== "USD" || verifiedAmount !== LICENSE_FEE_USD) {
    return { ok: false, reason: "payment_mismatch" };
  }

  const query = new URLSearchParams({
    transaction_reference: `eq.${txRef}`,
    gateway: "eq.flutterwave",
    select: "id,hotel_id,payment_reference,status,amount_usd,currency,gateway"
  });
  const rows = await supabaseAdminRequest(env, `hotel_license_payments?${query}`);
  const payment = rows?.[0];
  if (!payment) return { ok: false, reason: "payment_not_found" };

  if (payment.status === "successful") return { ok: true, already_processed: true, payment };
  if (payment.status !== "pending" || Number(payment.amount_usd) !== LICENSE_FEE_USD || payment.currency !== "USD") {
    return { ok: false, reason: "payment_not_pending" };
  }

  const updated = await supabaseAdminRequest(
    env,
    `hotel_license_payments?id=eq.${payment.id}&status=eq.pending`,
    {
      method: "PATCH",
      prefer: "return=representation",
      body: {
        status: "successful",
        verified_at: new Date().toISOString(),
        verified_by: null,
        transaction_id: String(verified.id || transactionId),
        gateway_response: verified,
        verification_notes: "Flutterwave transaction independently verified by HOSPIQ server."
      }
    }
  );

  if (!updated?.length) {
    const latest = await supabaseAdminRequest(env, `hotel_license_payments?id=eq.${payment.id}&select=id,status`);
    if (latest?.[0]?.status === "successful") return { ok: true, already_processed: true, payment: latest[0] };
    return { ok: false, reason: "payment_update_failed" };
  }

  const hotelRows = await supabaseAdminRequest(
    env,
    `hotels?id=eq.${payment.hotel_id}&select=id,hotel_name,license_status`
  );
  const hotelName = hotelRows?.[0]?.hotel_name || "your hotel";
  await emailHotelOwner(env, payment.hotel_id, {
    subject: "HOSPIQ Licence Activated | Payment Confirmed",
    preheader: "Your USD 100 HOSPIQ workspace licence is active.",
    heading: "Your HOSPIQ licence is now active",
    message: `Flutterwave has confirmed your payment for <strong>${escapeEmailHtml(hotelName)}</strong>. Your one-time workspace licence is now active and operational access is enabled.`,
    details: `<strong>Payment reference:</strong> ${escapeEmailHtml(txRef)}<br><strong>Amount:</strong> $100 USD<br><strong>Gateway:</strong> Flutterwave<br><strong>Licence status:</strong> Active`
  });

  return { ok: true, payment: updated[0] };
}

async function createLicenseCheckout(request, env, cors) {
  if (!env.FLW_SECRET_KEY || !env.HOSPIQ_PUBLIC_URL) {
    return json({ error: "Secure checkout is not configured. Contact HOSPIQ support." }, 503, cors);
  }
  const auth = await requireUser(request, env, cors);
  if (auth.error) return auth.error;
  const body = await readJsonBody(request);
  const hotelId = cleanText(body?.hotel_id, 50);
  if (!isValidUuid(hotelId)) return json({ error: "A valid hotel workspace is required." }, 400, cors);

  const membershipQuery = new URLSearchParams({
    hotel_id: `eq.${hotelId}`, user_id: `eq.${auth.user.id}`,
    status: "eq.active", role: "eq.owner", select: "id"
  });
  const memberships = await supabaseAdminRequest(env, `hotel_memberships?${membershipQuery}`);
  if (!memberships?.length) return json({ error: "Only the active hotel owner can pay for this licence." }, 403, cors);

  const hotelRows = await supabaseAdminRequest(
    env,
    `hotels?id=eq.${hotelId}&select=id,hotel_name,license_status`
  );
  const hotel = hotelRows?.[0];
  if (!hotel) return json({ error: "Hotel workspace not found." }, 404, cors);
  if (hotel.license_status === "active") return json({ error: "This hotel already has an active licence." }, 409, cors);
  if (!["pending", "trialing", "expired"].includes(hotel.license_status)) {
    return json({ error: "This hotel is not eligible for licence payment." }, 409, cors);
  }

  // Keep the original one-pending-payment-per-hotel rule across both gateways.
  // A legacy manual-transfer record must be resolved by an administrator first.
  const pendingQuery = new URLSearchParams({
    hotel_id: `eq.${hotelId}`, status: "eq.pending",
    select: "id,payment_reference,transaction_reference,checkout_url,gateway,created_at",
    order: "created_at.desc", limit: "1"
  });
  let pending = (await supabaseAdminRequest(env, `hotel_license_payments?${pendingQuery}`))?.[0];
  if (pending?.gateway === "flutterwave" && pending.checkout_url) {
    pending = await reconcileFlutterwavePayment(env, pending);
    if (pending.status === "successful") {
      return json({ error: "This hotel licence has already been paid and activated." }, 409, cors);
    }
    if (pending.status === "pending") {
      return json({ success: true, checkout_url: pending.checkout_url, tx_ref: pending.transaction_reference || pending.payment_reference }, 200, cors);
    }
    if (pending.status === "failed") pending = null;
  }
  if (pending?.gateway === "manual_bank_transfer") {
    return json({ error: "A previous manual bank-transfer submission is still pending review. Contact HOSPIQ support to resolve it before starting a new checkout." }, 409, cors);
  }
  if (pending) return json({ error: "A licence payment is already pending. Refresh the payment status or contact HOSPIQ support." }, 409, cors);

  const owner = await getHotelOwnerContact(env, hotelId);
  const customerEmail = auth.user.email || owner?.email;
  if (!customerEmail) return json({ error: "A verified owner email is required for checkout." }, 400, cors);
  const txRef = `HOSPIQ-${hotelId.slice(0, 8)}-${crypto.randomUUID()}`;
  const appUrl = (env.HOSPIQ_PUBLIC_URL || env.APP_URL).replace(/\/$/, "");
  const redirectUrl = `${appUrl}/subscription`;

  const fwResponse = await fetch("https://api.flutterwave.com/v3/payments", {
    method: "POST",
    headers: { Authorization: `Bearer ${env.FLW_SECRET_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      tx_ref: txRef,
      amount: LICENSE_FEE_USD,
      currency: "USD",
      redirect_url: redirectUrl,
      customer: {
        email: customerEmail,
        name: owner?.name || auth.user.user_metadata?.full_name || "HOSPIQ Hotel Owner"
      },
      configurations: {
        session_duration: 10,
        max_retry_attempt: 2
      },
      customizations: {
        title: "HOSPIQ Workspace Licence",
        description: `One-time licence activation for ${hotel.hotel_name}`,
        logo: `${appUrl}/favicon.png`
      },
      meta: { hotel_id: hotelId, product: "HOSPIQ_WORKSPACE_LICENSE" }
    })
  });
  const fwPayload = await fwResponse.json().catch(() => ({}));
  const checkoutUrl = fwPayload?.data?.link;
  if (!fwResponse.ok || fwPayload.status !== "success" || !checkoutUrl || !/^https:\/\//i.test(checkoutUrl)) {
    console.error("Flutterwave checkout creation failed:", fwResponse.status, fwPayload?.message || "Unknown response");
    return json({ error: "Flutterwave could not start checkout. Please try again shortly." }, 502, cors);
  }

  try {
    await supabaseAdminRequest(env, "hotel_license_payments", {
      method: "POST", prefer: "return=representation",
      body: {
        hotel_id: hotelId,
        payment_reference: txRef,
        transaction_reference: txRef,
        submitted_by: auth.user.id,
        amount_usd: LICENSE_FEE_USD,
        amount_ngn: null,
        currency: "USD",
        gateway: "flutterwave",
        checkout_url: checkoutUrl,
        status: "pending"
      }
    });
  } catch (error) {
    console.error("Unable to save Flutterwave checkout record:", error?.message || "Unknown error");
    return json({ error: "Checkout was created but could not be attached to your workspace. Please contact HOSPIQ support before paying." }, 500, cors);
  }

  return json({ success: true, checkout_url: checkoutUrl, tx_ref: txRef, amount: LICENSE_FEE_USD, currency: "USD" }, 201, cors);
}


// Reconcile a hosted checkout against Flutterwave before showing it as pending.
// A missing browser redirect is not proof of failure; only a gateway failure,
// cancellation, or an expired 10-minute checkout session is marked failed.
async function reconcileFlutterwavePayment(env, payment) {
  if (!payment || payment.gateway !== "flutterwave" || payment.status !== "pending") {
    return payment;
  }
  if (!env.FLW_SECRET_KEY || !payment.transaction_reference) return payment;

  const verifyUrl = new URL("https://api.flutterwave.com/v3/transactions/verify_by_reference");
  verifyUrl.searchParams.set("tx_ref", payment.transaction_reference);

  let gatewayPayload;
  let response;
  try {
    response = await fetch(verifyUrl.toString(), {
      method: "GET",
      headers: {
        Authorization: `Bearer ${env.FLW_SECRET_KEY}`,
        "Content-Type": "application/json",
        Accept: "application/json"
      }
    });
    gatewayPayload = await response.json().catch(() => ({}));
  } catch (error) {
    console.warn("Flutterwave payment reconciliation unavailable:", error?.message || "Network error");
    return payment;
  }

  if (!response.ok || gatewayPayload?.status !== "success" || !gatewayPayload?.data) {
    // Do not convert provider/API errors into payment failures.
    return payment;
  }

  const transaction = gatewayPayload.data;
  const exactReference = transaction.tx_ref === payment.transaction_reference;
  const exactAmount = Number(transaction.amount) === Number(payment.amount_usd || 100);
  const exactCurrency = String(transaction.currency || "").toUpperCase() === "USD";

  if (transaction.status === "successful" && exactReference && exactAmount && exactCurrency) {
    const applied = await applyVerifiedFlutterwavePayment(
      env,
      String(transaction.id),
      payment.transaction_reference
    );
    if (applied.ok) {
      const refreshed = await supabaseAdminRequest(
        env,
        `hotel_license_payments?id=eq.${payment.id}&select=id,hotel_id,payment_reference,transaction_reference,transaction_id,amount_usd,currency,gateway,status,created_at,verified_at`
      );
      return refreshed?.[0] || { ...payment, status: "successful" };
    }
    return payment;
  }

  const gatewayStatus = String(transaction.status || "").toLowerCase();
  const isGatewayFailure = ["failed", "cancelled", "canceled", "expired"].includes(gatewayStatus);
  const checkoutStarted = new Date(payment.created_at || 0).getTime();
  const sessionExpired = Number.isFinite(checkoutStarted) &&
    checkoutStarted > 0 &&
    Date.now() - checkoutStarted >= 12 * 60 * 1000 &&
    gatewayStatus === "pending";

  if (isGatewayFailure || sessionExpired) {
    const note = isGatewayFailure
      ? `Flutterwave reported checkout status: ${gatewayStatus}.`
      : "Flutterwave checkout session expired without a successful payment.";
    const updated = await supabaseAdminRequest(
      env,
      `hotel_license_payments?id=eq.${payment.id}&status=eq.pending`,
      {
        method: "PATCH",
        prefer: "return=representation",
        body: {
          status: "failed",
          gateway_response: transaction,
          verification_notes: note
        }
      }
    );
    return updated?.[0] || { ...payment, status: "failed" };
  }

  return payment;
}

async function verifyLicenseCheckoutReturn(request, env, cors) {
  const auth = await requireUser(request, env, cors);
  if (auth.error) return auth.error;
  const body = await readJsonBody(request);
  const txRef = cleanText(body?.tx_ref, 120);
  if (!txRef) return json({ error: "Flutterwave payment reference is missing." }, 400, cors);

  const paymentQuery = new URLSearchParams({
    transaction_reference: `eq.${txRef}`,
    gateway: "eq.flutterwave",
    select: "id,hotel_id,payment_reference,transaction_reference,transaction_id,amount_usd,currency,gateway,status,created_at,verified_at,submitted_by",
    limit: "1"
  });
  const payments = await supabaseAdminRequest(env, `hotel_license_payments?${paymentQuery}`);
  const payment = payments?.[0];
  if (!payment) return json({ error: "Payment reference was not found." }, 404, cors);

  const ownerQuery = new URLSearchParams({
    hotel_id: `eq.${payment.hotel_id}`, user_id: `eq.${auth.user.id}`,
    role: "eq.owner", status: "eq.active", select: "id"
  });
  const owners = await supabaseAdminRequest(env, `hotel_memberships?${ownerQuery}`);
  if (!owners?.length) return json({ error: "Only the hotel owner can verify this checkout." }, 403, cors);

  const reconciled = await reconcileFlutterwavePayment(env, payment);
  return json({
    success: reconciled.status === "successful",
    status: reconciled.status,
    payment: reconciled,
    message: reconciled.status === "successful"
      ? "Payment verified and HOSPIQ licence activated."
      : reconciled.status === "failed"
        ? "The checkout was not completed. You can start a new secure checkout."
        : "Flutterwave has not yet returned a final payment result. HOSPIQ will keep checking."
  }, reconciled.status === "pending" ? 202 : 200, cors);
}

async function flutterwaveWebhook(request, env, cors) {
  if (!env.FLW_SECRET_KEY || !env.FLW_SECRET_HASH) {
    return json({ error: "Flutterwave webhook is not configured." }, 503, cors);
  }
  const signature = request.headers.get("verif-hash") || "";
  if (!safeEqual(signature, env.FLW_SECRET_HASH)) {
    return json({ error: "Invalid webhook signature." }, 401, cors);
  }
  const event = await request.json().catch(() => null);
  const data = event?.data || {};
  const transactionId = String(data.id || "");
  const txRef = String(data.tx_ref || "");
  if (!transactionId || !txRef) return json({ received: true, ignored: true }, 200, cors);

  try {
    const result = await applyVerifiedFlutterwavePayment(env, transactionId, txRef);
    if (!result.ok && result.reason !== "payment_not_found") {
      console.warn("Flutterwave webhook not applied:", result.reason);
    }
    return json({ received: true, processed: Boolean(result.ok) }, 200, cors);
  } catch (error) {
    console.error("Flutterwave webhook verification error:", error?.message || "Unknown error");
    return json({ error: "Webhook verification temporarily failed." }, 500, cors);
  }
}

async function getLicensePaymentStatus(request, env, cors) {
  const auth = await requireUser(request, env, cors);
  if (auth.error) return auth.error;
  const url = new URL(request.url);
  const hotelId = cleanText(url.searchParams.get("hotel_id"), 50);
  if (!isValidUuid(hotelId)) return json({ error: "A valid hotel workspace is required." }, 400, cors);

  const ownerQuery = new URLSearchParams({
    hotel_id: `eq.${hotelId}`, user_id: `eq.${auth.user.id}`,
    role: "eq.owner", status: "eq.active", select: "id"
  });
  const owners = await supabaseAdminRequest(env, `hotel_memberships?${ownerQuery}`);
  if (!owners?.length) return json({ error: "Only the active hotel owner can view licence payment details." }, 403, cors);

  const query = new URLSearchParams({
    hotel_id: `eq.${hotelId}`, gateway: "eq.flutterwave",
    select: "id,hotel_id,payment_reference,transaction_reference,transaction_id,amount_usd,currency,gateway,status,created_at,verified_at",
    order: "created_at.desc", limit: "1"
  });
  const payments = await supabaseAdminRequest(env, `hotel_license_payments?${query}`);
  let payment = payments?.[0] || null;

  if (payment?.status === "pending") {
    payment = await reconcileFlutterwavePayment(env, payment);
  }

  return json({
    success: true,
    payment,
    customer_message: !payment
      ? "No checkout has been started for this hotel."
      : payment.status === "successful"
        ? "Your payment has been verified and your HOSPIQ licence is active."
        : payment.status === "failed"
          ? "Your previous checkout was not completed. Start a new secure checkout to activate your licence."
          : "Your payment is awaiting secure confirmation from Flutterwave."
  }, 200, cors);
}

// Old manual-transfer submission is intentionally disabled.
async function submitLicensePayment(request, env, cors) {
  return json({ error: "Manual bank-transfer licence payments are no longer accepted. Use secure Flutterwave checkout." }, 410, cors);
}

// SUPER ADMIN: CLEAR CONFIRMED ABANDONED FLUTTERWAVE CHECKOUTS
async function clearAbandonedFlutterwavePayments(request, env, cors) {
  const auth = await requireSuperAdmin(request, env, cors);
  if (auth.error) return auth.error;
  const body = await readJsonBody(request);
  const ids = Array.isArray(body?.payment_ids) ? [...new Set(body.payment_ids)] : [];
  if (body?.confirm_no_payment !== true || ids.length < 1 || ids.length > 10 || ids.some(id => !isValidUuid(id))) {
    return json({ error: "Confirm no payment was made and provide 1–10 valid payment IDs." }, 400, cors);
  }

  const results = [];
  for (const id of ids) {
    const rows = await supabaseAdminRequest(env, `hotel_license_payments?id=eq.${id}&select=id,hotel_id,payment_reference,transaction_reference,amount_usd,currency,gateway,status`);
    const payment = rows?.[0];
    if (!payment || payment.gateway !== "flutterwave" || payment.status !== "pending") {
      results.push({ payment_id: id, status: payment?.status || "not_found", changed: false });
      continue;
    }

    // A successful gateway result always wins over an administrative cleanup request.
    if (env.FLW_SECRET_KEY && payment.transaction_reference) {
      const verifyUrl = new URL("https://api.flutterwave.com/v3/transactions/verify_by_reference");
      verifyUrl.searchParams.set("tx_ref", payment.transaction_reference);
      const response = await fetch(verifyUrl.toString(), { headers: { Authorization: `Bearer ${env.FLW_SECRET_KEY}`, Accept: "application/json" } });
      const payload = await response.json().catch(() => ({}));
      if (response.ok && payload?.status === "success" && payload?.data) {
        const tx = payload.data;
        if (tx.status === "successful" && tx.tx_ref === payment.transaction_reference && Number(tx.amount) === Number(payment.amount_usd) && String(tx.currency).toUpperCase() === "USD") {
          const applied = await applyVerifiedFlutterwavePayment(env, String(tx.id), payment.transaction_reference);
          results.push({ payment_id: id, status: applied.ok ? "successful" : "pending", changed: Boolean(applied.ok), message: "Gateway reports successful payment; it was not cancelled." });
          continue;
        }
      }
    }

    const updated = await supabaseAdminRequest(env, `hotel_license_payments?id=eq.${id}&status=eq.pending&gateway=eq.flutterwave`, {
      method: "PATCH", prefer: "return=representation",
      body: { status: "failed", verified_by: auth.user.id, verified_at: new Date().toISOString(), verification_notes: "Marked failed by authorised Super Admin after gateway check and customer confirmation that no payment was made; abandoned checkout cleared for retry." }
    });
    const changed = Boolean(updated?.length);
    if (changed) await writePlatformAudit(env, auth.user.id, "flutterwave_abandoned_checkout_cleared", "hotel_license_payment", id, "Confirmed unpaid abandoned Flutterwave checkout marked failed.", payment, updated[0]);
    results.push({ payment_id: id, status: changed ? "failed" : "pending", changed });
  }
  return json({ success: results.every(item => item.changed || item.status !== "pending"), results }, 200, cors);
}

// =====================================================
// SUPER ADMIN PLATFORM CONTROL APIs
// =====================================================
async function writePlatformAudit(env, actorId, action, targetType, targetId, summary, beforeData = null, afterData = null) {
  await supabaseAdminRequest(env, "platform_admin_audit_logs", { method: "POST", prefer: "return=minimal", body: { actor_id: actorId, action, target_type: targetType, target_id: targetId || null, summary, before_data: beforeData, after_data: afterData } });
}
async function adminOverview(request, env, cors) {
  const auth = await requireSuperAdmin(request, env, cors); if (auth.error) return auth.error;
  const [hotels, members, payments, controls] = await Promise.all([
    supabaseAdminRequest(env, "hotels?select=id,license_status"),
    supabaseAdminRequest(env, "hotel_memberships?select=id,status"),
    supabaseAdminRequest(env, "hotel_license_payments?select=id,status,amount_usd,currency"),
    supabaseAdminRequest(env, "hotel_platform_controls?select=hotel_id,account_status")
  ]);
  const successful = (payments || []).filter(p => p.status === "successful");
  return json({ success: true, stats: {
    total_hotels: (hotels || []).length,
    active_licences: (hotels || []).filter(h => h.license_status === "active" || h.license_status === "trialing").length,
    total_members: (members || []).filter(m => m.status === "active").length,
    restricted_hotels: (controls || []).filter(c => c.account_status === "restricted" || c.account_status === "suspended").length,
    pending_payments: (payments || []).filter(p => p.status === "pending").length,
    verified_revenue_usd: successful.reduce((sum, p) => sum + (p.currency === "USD" ? Number(p.amount_usd || 0) : 0), 0)
  } }, 200, cors);
}
async function adminHotels(request, env, cors) {
  const auth = await requireSuperAdmin(request, env, cors); if (auth.error) return auth.error;
  const [hotels, controls] = await Promise.all([
    supabaseAdminRequest(env, "hotels?select=id,hotel_name,email,phone,address,city,state,country,license_status,trial_started_at,trial_ends_at,created_at&order=created_at.desc&limit=500"),
    supabaseAdminRequest(env, "hotel_platform_controls?select=hotel_id,account_status,reason,changed_at")
  ]);
  return json({ success: true, hotels: (hotels || []).map(h => ({ ...h, ...(controls || []).find(c => c.hotel_id === h.id) && { account_status: controls.find(c => c.hotel_id === h.id).account_status, control_reason: controls.find(c => c.hotel_id === h.id).reason } })) }, 200, cors);
}
async function adminSettings(request, env, cors) {
  const auth = await requireSuperAdmin(request, env, cors); if (auth.error) return auth.error;
  if (request.method === "GET") {
    const settings = await supabaseAdminRequest(env, "platform_settings?select=setting_key,setting_value,description,updated_at&order=setting_key.asc");
    return json({ success: true, settings: settings || [] }, 200, cors);
  }
  const body = await readJsonBody(request);
  const allowed = ["registration", "platform", "support", "branding", "licensing"];
  if (!body || !allowed.includes(body.setting_key) || !body.setting_value || typeof body.setting_value !== "object" || Array.isArray(body.setting_value)) return json({ error: "Invalid platform setting." }, 400, cors);
  const currentRows = await supabaseAdminRequest(env, `platform_settings?setting_key=eq.${encodeURIComponent(body.setting_key)}&select=setting_value`);
  const before = currentRows?.[0]?.setting_value || null;
  const saved = await supabaseAdminRequest(env, `platform_settings?setting_key=eq.${encodeURIComponent(body.setting_key)}`, { method: "PATCH", prefer: "return=representation", body: { setting_value: body.setting_value, updated_by: auth.user.id, updated_at: new Date().toISOString() } });
  if (!saved?.length) return json({ error: "Setting was not found or could not be saved." }, 404, cors);
  await writePlatformAudit(env, auth.user.id, "platform_setting_updated", "platform_setting", body.setting_key, `Updated platform setting: ${body.setting_key}`, before, body.setting_value);
  return json({ success: true, setting: saved[0] }, 200, cors);
}
async function adminContent(request, env, cors) {
  const auth = await requireSuperAdmin(request, env, cors); if (auth.error) return auth.error;
  if (request.method === "GET") {
    const rows = await supabaseAdminRequest(env, "platform_content?page_slug=eq.home&select=page_slug,content,is_published,updated_at&limit=1");
    const row = rows?.[0];
    return json({ success: true, content: row?.content || {}, is_published: row?.is_published === true }, 200, cors);
  }
  if (request.method === "PUT") {
    const body = await readJsonBody(request);
    if (!body || body.page_slug !== "home" || !body.content || typeof body.content !== "object" || Array.isArray(body.content)) return json({ error: "A valid homepage content object is required." }, 400, cors);
    const existing = await supabaseAdminRequest(env, "platform_content?page_slug=eq.home&select=id,content,is_published&limit=1");
    const payload = { page_slug: "home", content: body.content, is_published: body.is_published === true, updated_by: auth.user.id, updated_at: new Date().toISOString() };
    const saved = existing?.length
      ? await supabaseAdminRequest(env, `platform_content?id=eq.${existing[0].id}`, { method: "PATCH", prefer: "return=representation", body: payload })
      : await supabaseAdminRequest(env, "platform_content", { method: "POST", prefer: "return=representation", body: payload });
    await writePlatformAudit(env, auth.user.id, "homepage_content_updated", "platform_content", "home", "Updated HOSPIQ homepage content.", existing?.[0] || null, payload);
    return json({ success: true, content: saved?.[0] || payload, is_published: payload.is_published }, 200, cors);
  }
  return json({ error: "Method not allowed." }, 405, cors);
}
async function adminEmailTemplates(request, env, cors) {
  const auth = await requireSuperAdmin(request, env, cors); if (auth.error) return auth.error;
  if (request.method === "GET") {
    const templates = await supabaseAdminRequest(env, "platform_email_templates?select=*&order=template_key.asc&limit=200");
    return json({ success: true, templates: templates || [] }, 200, cors);
  }
  if (request.method === "PUT") {
    const body = await readJsonBody(request);
    const key = cleanText(body?.template_key || body?.key, 100);
    if (!key) return json({ error: "A template_key is required." }, 400, cors);
    const existing = await supabaseAdminRequest(env, `platform_email_templates?template_key=eq.${encodeURIComponent(key)}&select=id&limit=1`);
    const payload = { ...body, template_key: key, updated_by: auth.user.id, updated_at: new Date().toISOString() };
    delete payload.id;
    const saved = existing?.length
      ? await supabaseAdminRequest(env, `platform_email_templates?id=eq.${existing[0].id}`, { method: "PATCH", prefer: "return=representation", body: payload })
      : await supabaseAdminRequest(env, "platform_email_templates", { method: "POST", prefer: "return=representation", body: payload });
    await writePlatformAudit(env, auth.user.id, "email_template_updated", "platform_email_template", key, `Updated email template ${key}.`);
    return json({ success: true, template: saved?.[0] || payload }, 200, cors);
  }
  return json({ error: "Method not allowed." }, 405, cors);
}
async function adminAnnouncements(request, env, cors) {
  const auth = await requireSuperAdmin(request, env, cors); if (auth.error) return auth.error;
  if (request.method === "GET") {
    const announcements = await supabaseAdminRequest(env, "platform_announcements?select=*&order=created_at.desc&limit=200");
    return json({ success: true, announcements: announcements || [] }, 200, cors);
  }
  if (request.method === "POST") {
    const body = await readJsonBody(request);
    const title = cleanText(body?.title, 180); const message = cleanText(body?.message, 5000);
    const audience = body?.audience || "all"; const status = body?.status || "draft";
    if (!title || !message || !["all", "owners", "staff"].includes(audience) || !["draft", "published"].includes(status)) return json({ error: "Provide a title, message, valid audience and status." }, 400, cors);
    const payload = { title, message, audience, status, created_by: auth.user.id, created_at: new Date().toISOString() };
    const saved = await supabaseAdminRequest(env, "platform_announcements", { method: "POST", prefer: "return=representation", body: payload });
    await writePlatformAudit(env, auth.user.id, "announcement_created", "platform_announcement", saved?.[0]?.id || null, `Created announcement: ${title}.`);
    return json({ success: true, announcement: saved?.[0] || payload }, 201, cors);
  }
  return json({ error: "Method not allowed." }, 405, cors);
}
async function adminAudit(request, env, cors) {
  const auth = await requireSuperAdmin(request, env, cors); if (auth.error) return auth.error;
  const logs = await supabaseAdminRequest(env, "platform_admin_audit_logs?select=*&order=created_at.desc&limit=300");
  return json({ success: true, logs: logs || [] }, 200, cors);
}

async function adminHotelControl(request, env, cors) {
  const auth = await requireSuperAdmin(request, env, cors); if (auth.error) return auth.error;
  const body = await readJsonBody(request); const id = cleanText(body?.hotel_id, 50); const status = body?.account_status; const reason = cleanText(body?.reason, 500);
  if (!isValidUuid(id) || !["active", "restricted", "suspended"].includes(status) || !reason) return json({ error: "A valid hotel, access status and reason are required." }, 400, cors);
  const exists = await supabaseAdminRequest(env, `hotels?id=eq.${id}&select=id,hotel_name`); if (!exists?.length) return json({ error: "Hotel workspace not found." }, 404, cors);
  const previousRows = await supabaseAdminRequest(env, `hotel_platform_controls?hotel_id=eq.${id}&select=account_status,reason`);
  const before = previousRows?.[0] || null;
  const payload = { hotel_id: id, account_status: status, reason, internal_note: reason, changed_by: auth.user.id, changed_at: new Date().toISOString() };
  const result = await supabaseAdminRequest(env, `hotel_platform_controls?hotel_id=eq.${id}`, { method: previousRows?.length ? "PATCH" : "POST", prefer: "return=representation", body: payload });
  await writePlatformAudit(env, auth.user.id, `hotel_${status}`, "hotel", id, `${exists[0].hotel_name}: platform access set to ${status}. Reason: ${reason}`, before, payload);
  return json({ success: true, control: result?.[0] || payload }, 200, cors);
}

// =====================================================
// SUPER ADMIN: VIEW PENDING PAYMENTS
// =====================================================

async function listPendingPayments(request, env, cors) {
  const auth = await requireSuperAdmin(request, env, cors);
  if (auth.error) return auth.error;

  const query = new URLSearchParams({
    status: "eq.pending",
    select: "id,hotel_id,payment_reference,transfer_reference,sender_name,submitted_by,amount_ngn,amount_usd,currency,gateway,status,created_at",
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

  const body = await readJsonBody(request);

  if (!body) {
    return json({ error: "Invalid verification request." }, 400, cors);
  }

  const paymentId = cleanText(body.payment_id, 50);

  if (!isValidUuid(paymentId)) {
    return json({ error: "Invalid payment ID." }, 400, cors);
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
    Number(payment.amount_ngn) !== LEGACY_LICENSE_FEE_NGN ||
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

  const verifiedHotelRows = await supabaseAdminRequest(
    env, `hotels?id=eq.${payment.hotel_id}&select=id,hotel_name,license_status`
  );
  const verifiedHotelName = verifiedHotelRows?.[0]?.hotel_name || "your hotel";
  await emailHotelOwner(env, payment.hotel_id, {
    subject: "HOSPIQ Licence Activated | Payment Verified",
    preheader: "Your HOSPIQ licence is now active.",
    heading: "Your HOSPIQ licence is active",
    message: `JOMA'S MEDIA has independently verified your licence payment. Your <strong>${escapeEmailHtml(verifiedHotelName)}</strong> workspace licence is now active, and operational access is enabled.`,
    details: `<strong>Payment reference:</strong> ${escapeEmailHtml(updated[0].payment_reference)}<br><strong>Amount verified:</strong> ₦100,000<br><strong>Verified at:</strong> ${escapeEmailHtml(updated[0].verified_at || new Date().toISOString())}<br><strong>Licence status:</strong> Active`
  });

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

  const body = await readJsonBody(request);

  if (!body) {
    return json({ error: "Invalid rejection request." }, 400, cors);
  }

  const paymentId = cleanText(body.payment_id, 50);
  const reason = cleanText(body.reason, 500);

  if (!isValidUuid(paymentId) || !reason) {
    return json({
      error: "A valid payment ID and rejection reason are required."
    }, 400, cors);
  }

  const paymentRows = await supabaseAdminRequest(
    env, `hotel_license_payments?id=eq.${paymentId}&status=eq.pending&select=id,hotel_id,payment_reference,transfer_reference,amount_ngn,currency,gateway`
  );
  const rejectedPayment = paymentRows?.[0];
  if (!rejectedPayment) {
    return json({ error: "Pending payment not found or already processed." }, 409, cors);
  }
  if (rejectedPayment.gateway !== "manual_bank_transfer" || rejectedPayment.currency !== "NGN") {
    return json({ error: "Flutterwave checkouts cannot be rejected through the manual-transfer review action. Use the secure abandoned-checkout cleanup after gateway verification." }, 409, cors);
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

  await emailHotelOwner(env, rejectedPayment.hotel_id, {
    subject: "HOSPIQ Licence Payment Update | Action Required",
    preheader: "There is an update to your licence payment submission.",
    heading: "Your payment submission needs attention",
    message: "We could not approve the submitted licence payment. Please review the reason below and contact JOMA'S MEDIA if you need clarification. Your licence has not been activated.",
    details: `<strong>Payment reference:</strong> ${escapeEmailHtml(rejectedPayment.payment_reference)}<br><strong>Transfer reference:</strong> ${escapeEmailHtml(rejectedPayment.transfer_reference)}<br><strong>Amount:</strong> ₦100,000<br><strong>Reason:</strong> ${escapeEmailHtml(reason)}`
  });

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
// SHARED REQUEST AND VALIDATION HELPERS
// =====================================================

async function readJsonBody(request) {
  try {
    const body = await request.json();
    return body && typeof body === "object" && !Array.isArray(body)
      ? body
      : null;
  } catch {
    return null;
  }
}

function parsePrice(value, allowNull = false) {
  if ((value === null || value === undefined) && allowNull) {
    return { valid: true, value: null };
  }

  if (typeof value !== "number" && typeof value !== "string") {
    return { valid: false, value: null };
  }

  if (typeof value === "string" && value.trim() === "") {
    return { valid: false, value: null };
  }

  const amount = Number(value);

  if (!Number.isFinite(amount) || amount < 0 || amount > 9999999999.99) {
    return { valid: false, value: null };
  }

  return {
    valid: true,
    value: Math.round((amount + Number.EPSILON) * 100) / 100
  };
}

function parseQuantity(value, allowZero = false) {
  if (typeof value !== "number" && typeof value !== "string") {
    return { valid: false, value: null };
  }

  if (typeof value === "string" && value.trim() === "") {
    return { valid: false, value: null };
  }

  const quantity = Number(value);

  if (
    !Number.isFinite(quantity) ||
    quantity < (allowZero ? 0 : Number.EPSILON) ||
    quantity > 999999999999 ||
    Math.round(quantity * 1000) !== quantity * 1000
  ) {
    return { valid: false, value: null };
  }

  return { valid: true, value: quantity };
}

function isPlainObject(value) {
  return Boolean(value) &&
    typeof value === "object" &&
    !Array.isArray(value);
}

function getHotelId(request, body = null) {
  const url = new URL(request.url);
  return cleanText(
    body?.hotel_id || url.searchParams.get("hotel_id") || "",
    50
  );
}

async function getModuleAccess(request, env, cors, user, body = null) {
  const hotelId = getHotelId(request, body);

  if (!isValidUuid(hotelId)) {
    return {
      error: json({ error: "A valid hotel workspace is required." }, 400, cors)
    };
  }

  const access = await getHotelAccess(user, hotelId, env);

  if (access.error) {
    return {
      error: json({ error: access.error }, access.status, cors)
    };
  }

  return { hotelId, access };
}

function requireModuleManager(access, cors, requireOperational = true) {
  if (!requireManagementRole(access)) {
    return json({
      error: "Only the hotel owner or manager can perform this action."
    }, 403, cors);
  }

  if (requireOperational && !requireOperationalAccess(access)) {
    return json({
      error: "Your hotel licence or free trial has expired. Renew your licence to make changes."
    }, 403, cors);
  }

  return null;
}

function requireRestaurantOrderAccess(access, cors) {
  if (!["owner", "manager", "receptionist"].includes(access?.membership?.role)) {
    return json({
      error: "Your hotel role is not authorised to manage restaurant orders."
    }, 403, cors);
  }

  if (!requireOperationalAccess(access)) {
    return json({
      error: "Your hotel licence or free trial has expired. Renew your licence to make changes."
    }, 403, cors);
  }

  return null;
}

function validTextField(value, min, max) {
  return typeof value === "string" &&
    value.trim().length >= min &&
    value.trim().length <= max;
}

async function getRows(env, table, hotelId, options = {}) {
  const query = new URLSearchParams({
    hotel_id: `eq.${hotelId}`,
    select: options.select || "*",
    ...(options.order ? { order: options.order } : {}),
    ...(options.limit ? { limit: String(options.limit) } : {}),
    ...(options.extra || {})
  });

  return await supabaseAdminRequest(env, `${table}?${query}`);
}

async function getHotelRecord(env, table, id, hotelId, select = "*") {
  const query = new URLSearchParams({
    id: `eq.${id}`,
    hotel_id: `eq.${hotelId}`,
    select,
    limit: "1"
  });

  const rows = await supabaseAdminRequest(env, `${table}?${query}`);
  return rows?.[0] || null;
}

async function insertHotelRecord(env, table, record) {
  const rows = await supabaseAdminRequest(env, table, {
    method: "POST",
    prefer: "return=representation",
    body: record
  });

  return rows?.[0] || null;
}

async function patchHotelRecord(env, table, id, hotelId, updates) {
  const query = new URLSearchParams({
    id: `eq.${id}`,
    hotel_id: `eq.${hotelId}`
  });

  const rows = await supabaseAdminRequest(env, `${table}?${query}`, {
    method: "PATCH",
    prefer: "return=representation",
    body: updates
  });

  return rows?.[0] || null;
}

async function deleteHotelRecord(env, table, id, hotelId) {
  const query = new URLSearchParams({
    id: `eq.${id}`,
    hotel_id: `eq.${hotelId}`
  });

  await supabaseAdminRequest(env, `${table}?${query}`, {
    method: "DELETE"
  });
}

async function moduleRouteAuth(request, env, cors) {
  const missing = missingEnvironment(env, [
    "SUPABASE_URL",
    "SUPABASE_ANON_KEY",
    "SUPABASE_SERVICE_ROLE_KEY"
  ]);

  if (missing.length) {
    return {
      error: json({ error: "HOSPIQ operational services are not configured." }, 503, cors)
    };
  }

  const auth = await requireUser(request, env, cors);
  if (auth.error) return { error: auth.error };

  return { user: auth.user };
}

// =====================================================
// GUESTS
// =====================================================

async function listGuests(request, env, cors, user) {
  const result = await getModuleAccess(request, env, cors, user);
  if (result.error) return result.error;

  const guests = await getRows(env, "guests", result.hotelId, {
    select: "id,hotel_id,full_name,phone,email,address,identification_type,identification_number,notes,created_at,updated_at",
    order: "created_at.desc",
    limit: 500
  });

  return json({ success: true, guests: guests || [] }, 200, cors);
}

async function createGuest(request, env, cors, user) {
  const body = await readJsonBody(request);
  if (!body) return json({ error: "Invalid guest information." }, 400, cors);

  const result = await getModuleAccess(request, env, cors, user, body);
  if (result.error) return result.error;

  if (!requireOperationalAccess(result.access)) {
    return json({
      error: "Your hotel licence or free trial has expired. Renew your licence to create guests."
    }, 403, cors);
  }

  const fullName = cleanText(body.full_name, 150);
  const phone = nullableText(body.phone, 40);
  const email = nullableText(body.email, 254);
  const address = nullableText(body.address, 500);
  const identificationType = nullableText(body.identification_type, 60);
  const identificationNumber = nullableText(body.identification_number, 120);
  const notes = nullableText(body.notes, 2000);

  if (!validTextField(fullName, 2, 150)) {
    return json({ error: "Guest name must contain between 2 and 150 characters." }, 400, cors);
  }

  if ([phone, email, address, identificationType, identificationNumber, notes].includes(undefined)) {
    return json({ error: "One or more guest fields are invalid." }, 400, cors);
  }

  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return json({ error: "Enter a valid guest email address." }, 400, cors);
  }

  const guestId = await supabaseUserRpc(request, env, "create_hotel_guest", {
    p_hotel_id: result.hotelId,
    p_full_name: fullName,
    p_phone: phone,
    p_email: email,
    p_address: address,
    p_identification_type: identificationType,
    p_identification_number: identificationNumber,
    p_notes: notes
  });

  const id = typeof guestId === "string" ? guestId : guestId?.create_hotel_guest;
  const guest = isValidUuid(id)
    ? await getHotelRecord(env, "guests", id, result.hotelId)
    : null;

  return json({
    success: true,
    message: "Guest registered successfully.",
    guest
  }, 201, cors);
}

// =====================================================
// BOOKINGS AND CHECK-IN / CHECK-OUT
// =====================================================

async function listBookings(request, env, cors, user) {
  const result = await getModuleAccess(request, env, cors, user);
  if (result.error) return result.error;

  const bookings = await getRows(env, "bookings", result.hotelId, {
    select: "id,hotel_id,room_id,guest_id,booking_reference,check_in,expected_check_out,actual_check_out,number_of_guests,nightly_rate,total_amount,discount_amount,status,special_requests,created_by,created_at,updated_at",
    order: "created_at.desc",
    limit: 500
  });

  const [rooms, guests, payments] = await Promise.all([
    getRows(env, "rooms", result.hotelId, {
      select: "id,room_number,category_id,status",
      limit: 1000
    }),
    getRows(env, "guests", result.hotelId, {
      select: "id,full_name,phone,email",
      limit: 1000
    }),
    getRows(env, "payments", result.hotelId, {
      select: "id,booking_id,transaction_reference,amount,payment_method,verification_status,payment_status,created_at",
      order: "created_at.desc",
      limit: 1000
    })
  ]);

  const enriched = (bookings || []).map(booking => {
    const room = (rooms || []).find(item => item.id === booking.room_id) || null;
    const guest = (guests || []).find(item => item.id === booking.guest_id) || null;
    const bookingPayments = (payments || []).filter(item => item.booking_id === booking.id);
    const paid = bookingPayments
      .filter(item =>
        item.payment_status === "recorded" &&
        ["verified", "not_required"].includes(item.verification_status)
      )
      .reduce((sum, item) => sum + Number(item.amount || 0), 0);

    return {
      ...booking,
      room,
      guest,
      payments: bookingPayments,
      paid_amount: Math.round(paid * 100) / 100,
      outstanding_balance: Math.max(
        0,
        Math.round((Number(booking.total_amount || 0) -
          Number(booking.discount_amount || 0) - paid) * 100) / 100
      )
    };
  });

  return json({
    success: true,
    bookings: enriched,
    count: enriched.length
  }, 200, cors);
}

async function createBooking(request, env, cors, user) {
  const body = await readJsonBody(request);
  if (!body) return json({ error: "Invalid booking information." }, 400, cors);

  const result = await getModuleAccess(request, env, cors, user, body);
  if (result.error) return result.error;

  if (!requireOperationalAccess(result.access)) {
    return json({
      error: "Your hotel licence or free trial has expired. Renew your licence to create bookings."
    }, 403, cors);
  }

  const roomId = cleanText(body.room_id, 50);
  const guestId = cleanText(body.guest_id, 50);
  const checkIn = cleanText(body.check_in, 60);
  const checkOut = cleanText(body.expected_check_out, 60);
  const guests = Number(body.number_of_guests);
  const rate = parsePrice(body.nightly_rate);
  const discount = parsePrice(body.discount_amount ?? 0);
  const specialRequests = nullableText(body.special_requests, 2000);

  if (
    !isValidUuid(roomId) ||
    !isValidUuid(guestId) ||
    !checkIn ||
    !checkOut ||
    !Number.isInteger(guests) ||
    guests < 1 ||
    guests > 100 ||
    !rate.valid ||
    !discount.valid ||
    specialRequests === undefined
  ) {
    return json({ error: "Complete all booking fields with valid information." }, 400, cors);
  }

  const checkInDate = new Date(checkIn);
  const checkOutDate = new Date(checkOut);

  if (
    !Number.isFinite(checkInDate.getTime()) ||
    !Number.isFinite(checkOutDate.getTime()) ||
    checkOutDate <= checkInDate
  ) {
    return json({ error: "The check-out date must be after the check-in date." }, 400, cors);
  }

  const bookingId = await supabaseUserRpc(request, env, "create_hotel_booking", {
    p_hotel_id: result.hotelId,
    p_room_id: roomId,
    p_guest_id: guestId,
    p_check_in: checkInDate.toISOString(),
    p_expected_check_out: checkOutDate.toISOString(),
    p_number_of_guests: guests,
    p_nightly_rate: rate.value,
    p_discount_amount: discount.value,
    p_special_requests: specialRequests
  });

  const id = typeof bookingId === "string"
    ? bookingId
    : bookingId?.create_hotel_booking;

  const booking = isValidUuid(id)
    ? await getHotelRecord(env, "bookings", id, result.hotelId)
    : null;

  await emailHotelOwner(env, result.hotelId, {
    subject: "New Guest Booking Created | HOSPIQ",
    preheader: "A new booking has been added to your hotel workspace.",
    heading: "A new booking has been created",
    message: "A new guest booking has been recorded in your HOSPIQ workspace.",
    details: `<strong>Booking ID:</strong> ${escapeEmailHtml(id || "Created")}<br><strong>Check-in:</strong> ${escapeEmailHtml(checkInDate.toLocaleString("en-NG"))}<br><strong>Expected check-out:</strong> ${escapeEmailHtml(checkOutDate.toLocaleString("en-NG"))}<br><strong>Guests:</strong> ${guests}<br><strong>Nightly rate:</strong> ₦${rate.value.toLocaleString("en-NG")}`
  });

  return json({
    success: true,
    message: "Booking created successfully.",
    booking
  }, 201, cors);
}

async function bookingTransition(request, env, cors, user, bookingId, action) {
  if (!isValidUuid(bookingId)) {
    return json({ error: "Invalid booking ID." }, 400, cors);
  }

  const body = await readJsonBody(request);
  if (!body) return json({ error: "Invalid booking request." }, 400, cors);

  const result = await getModuleAccess(request, env, cors, user, body);
  if (result.error) return result.error;

  if (!requireOperationalAccess(result.access)) {
    return json({
      error: "Your hotel licence or free trial has expired. Renew your licence to continue."
    }, 403, cors);
  }

  const functionName = action === "check-in"
    ? "check_in_hotel_booking"
    : "check_out_hotel_booking";

  await supabaseUserRpc(request, env, functionName, {
    p_hotel_id: result.hotelId,
    p_booking_id: bookingId
  });

  const booking = await getHotelRecord(env, "bookings", bookingId, result.hotelId);

  await emailHotelOwnerAndManagers(env, result.hotelId, {
    subject: action === "check-in" ? "Guest Checked In | HOSPIQ" : "Guest Checked Out | HOSPIQ",
    preheader: action === "check-in" ? "A guest has checked into your hotel." : "A guest has checked out of your hotel.",
    heading: action === "check-in" ? "Guest check-in completed" : "Guest check-out completed",
    message: action === "check-in"
      ? "A guest check-in has been completed in your HOSPIQ workspace."
      : "A guest check-out has been completed in your HOSPIQ workspace.",
    details: `<strong>Booking ID:</strong> ${escapeEmailHtml(bookingId)}<br><strong>Guest:</strong> ${escapeEmailHtml(booking?.guest_name || booking?.guest?.full_name || "See booking record")}<br><strong>Room:</strong> ${escapeEmailHtml(booking?.room_number || booking?.room?.room_number || "See booking record")}<br><strong>Action:</strong> ${action === "check-in" ? "Checked in" : "Checked out"}`
  });

  return json({
    success: true,
    message: action === "check-in"
      ? "Guest checked in successfully."
      : "Guest checked out successfully.",
    booking
  }, 200, cors);
}

// =====================================================
// BOOKING PAYMENTS AND FINANCIAL APPROVALS
// =====================================================

async function listBookingPayments(request, env, cors, user) {
  const result = await getModuleAccess(request, env, cors, user);
  if (result.error) return result.error;

  const payments = await getRows(env, "payments", result.hotelId, {
    select: "id,hotel_id,booking_id,transaction_reference,amount,payment_method,verification_status,payment_status,recorded_by,verified_by,verified_at,payment_notes,created_at",
    order: "created_at.desc",
    limit: 1000
  });

  return json({ success: true, payments: payments || [] }, 200, cors);
}

async function recordBookingPayment(request, env, cors, user) {
  const body = await readJsonBody(request);
  if (!body) return json({ error: "Invalid payment information." }, 400, cors);

  const result = await getModuleAccess(request, env, cors, user, body);
  if (result.error) return result.error;

  if (!requireOperationalAccess(result.access)) {
    return json({ error: "Your hotel licence or free trial has expired." }, 403, cors);
  }

  const bookingId = cleanText(body.booking_id, 50);
  const reference = cleanText(body.transaction_reference, 150);
  const amount = parsePrice(body.amount);
  const method = cleanText(body.payment_method, 30).toLowerCase();
  const notes = nullableText(body.payment_notes, 1000);

  if (
    !isValidUuid(bookingId) ||
    !reference ||
    !amount.valid ||
    amount.value <= 0 ||
    !["cash", "bank_transfer", "pos", "online"].includes(method) ||
    notes === undefined
  ) {
    return json({ error: "Enter a valid reference, amount and payment method." }, 400, cors);
  }

  const paymentId = await supabaseUserRpc(request, env, "record_hotel_payment", {
    p_hotel_id: result.hotelId,
    p_booking_id: bookingId,
    p_transaction_reference: reference,
    p_amount: amount.value,
    p_payment_method: method,
    p_payment_notes: notes
  });

  const id = typeof paymentId === "string"
    ? paymentId
    : paymentId?.record_hotel_payment;

  const payment = isValidUuid(id)
    ? await getHotelRecord(env, "payments", id, result.hotelId)
    : null;

  await emailHotelOwner(env, result.hotelId, {
    subject: "Hotel Payment Recorded | HOSPIQ",
    preheader: "A payment entry has been recorded in your hotel workspace.",
    heading: "A guest payment has been recorded",
    message: "A payment entry has been recorded in your HOSPIQ workspace. Bank transfers and online payments remain pending verification until verified by an authorised manager.",
    details: `<strong>Payment reference:</strong> ${escapeEmailHtml(reference)}<br><strong>Amount:</strong> ₦${amount.value.toLocaleString("en-NG")}<br><strong>Method:</strong> ${escapeEmailHtml(method.replaceAll("_", " "))}<br><strong>Status:</strong> ${escapeEmailHtml(payment?.verification_status || payment?.payment_status || "Recorded")}`
  });

  return json({
    success: true,
    message: "Payment recorded. Bank transfers and online payments remain pending verification.",
    payment
  }, 201, cors);
}

async function verifyBookingPayment(request, env, cors, user, paymentId) {
  if (!isValidUuid(paymentId)) {
    return json({ error: "Invalid payment ID." }, 400, cors);
  }

  const body = await readJsonBody(request);
  if (!body) return json({ error: "Invalid payment verification request." }, 400, cors);

  const result = await getModuleAccess(request, env, cors, user, body);
  if (result.error) return result.error;

  const permissionError = requireModuleManager(result.access, cors);
  if (permissionError) return permissionError;

  const reference = nullableText(body.verification_reference, 150);
  if (reference === undefined) {
    return json({ error: "Invalid verification reference." }, 400, cors);
  }

  await supabaseUserRpc(request, env, "verify_hotel_payment", {
    p_hotel_id: result.hotelId,
    p_payment_id: paymentId,
    p_verification_reference: reference
  });

  const payment = await getHotelRecord(env, "payments", paymentId, result.hotelId);

  await emailHotelOwner(env, result.hotelId, {
    subject: "Guest Payment Verified | HOSPIQ",
    preheader: "A guest payment has been verified.",
    heading: "A guest payment is verified",
    message: "An authorised manager has successfully verified a guest payment in your HOSPIQ workspace.",
    details: `<strong>Payment ID:</strong> ${escapeEmailHtml(paymentId)}<br><strong>Amount:</strong> ₦${Number(payment?.amount || 0).toLocaleString("en-NG")}<br><strong>Reference:</strong> ${escapeEmailHtml(payment?.transaction_reference || "Not provided")}<br><strong>Status:</strong> Verified`
  });

  return json({
    success: true,
    message: "Payment verified successfully.",
    payment
  }, 200, cors);
}

async function listFinancialRequests(request, env, cors, user) {
  const result = await getModuleAccess(request, env, cors, user);
  if (result.error) return result.error;

  const permissionError = requireModuleManager(result.access, cors, false);
  if (permissionError) return permissionError;

  const rows = await getRows(env, "financial_action_requests", result.hotelId, {
    select: "*",
    order: "created_at.desc",
    limit: 500
  });

  return json({ success: true, requests: rows || [] }, 200, cors);
}

async function createFinancialRequest(request, env, cors, user) {
  const body = await readJsonBody(request);
  if (!body) return json({ error: "Invalid financial request." }, 400, cors);

  const result = await getModuleAccess(request, env, cors, user, body);
  if (result.error) return result.error;

  if (!requireOperationalAccess(result.access)) {
    return json({ error: "Your hotel licence or free trial has expired." }, 403, cors);
  }

  const bookingId = cleanText(body.booking_id, 50);
  const paymentId = body.payment_id ? cleanText(body.payment_id, 50) : null;
  const requestType = cleanText(body.request_type, 40);
  const amount = parsePrice(body.requested_amount);
  const reason = cleanText(body.reason, 1000);

  if (
    !isValidUuid(bookingId) ||
    (paymentId && !isValidUuid(paymentId)) ||
    !["refund", "reversal", "payment_correction", "discount", "unpaid_checkout"].includes(requestType) ||
    !amount.valid ||
    amount.value <= 0 ||
    !validTextField(reason, 5, 1000)
  ) {
    return json({ error: "Complete the financial request with valid details." }, 400, cors);
  }

  const requestId = await supabaseUserRpc(request, env, "request_financial_action", {
    p_hotel_id: result.hotelId,
    p_booking_id: bookingId,
    p_request_type: requestType,
    p_requested_amount: amount.value,
    p_reason: reason,
    p_payment_id: paymentId
  });

  return json({
    success: true,
    message: "Financial action request submitted for management review.",
    request_id: typeof requestId === "string" ? requestId : requestId?.request_financial_action
  }, 201, cors);
}

async function reviewFinancialRequest(request, env, cors, user, requestId) {
  if (!isValidUuid(requestId)) {
    return json({ error: "Invalid financial request ID." }, 400, cors);
  }

  const body = await readJsonBody(request);
  if (!body) return json({ error: "Invalid review information." }, 400, cors);

  const result = await getModuleAccess(request, env, cors, user, body);
  if (result.error) return result.error;

  const permissionError = requireModuleManager(result.access, cors);
  if (permissionError) return permissionError;

  const decision = cleanText(body.decision, 20).toLowerCase();
  const notes = nullableText(body.review_notes, 1000);

  if (!["approved", "rejected"].includes(decision) || notes === undefined) {
    return json({ error: "Choose approve or reject and provide valid notes." }, 400, cors);
  }

  await supabaseUserRpc(request, env, "review_financial_action", {
    p_hotel_id: result.hotelId,
    p_request_id: requestId,
    p_decision: decision,
    p_review_notes: notes
  });

  return json({ success: true, message: `Financial request ${decision}.` }, 200, cors);
}

async function completeFinancialRequest(request, env, cors, user, requestId) {
  if (!isValidUuid(requestId)) {
    return json({ error: "Invalid financial request ID." }, 400, cors);
  }

  const body = await readJsonBody(request);
  if (!body) return json({ error: "Invalid completion information." }, 400, cors);

  const result = await getModuleAccess(request, env, cors, user, body);
  if (result.error) return result.error;

  const permissionError = requireModuleManager(result.access, cors);
  if (permissionError) return permissionError;

  const reference = cleanText(body.completion_reference, 150);
  const method = nullableText(body.settlement_method, 40);

  if (!reference || method === undefined) {
    return json({ error: "A completion reference is required." }, 400, cors);
  }

  await supabaseUserRpc(request, env, "complete_financial_action", {
    p_hotel_id: result.hotelId,
    p_request_id: requestId,
    p_completion_reference: reference,
    p_settlement_method: method
  });

  return json({ success: true, message: "Financial action marked as completed." }, 200, cors);
}

// =====================================================
// INVENTORY
// =====================================================

async function listInventory(request, env, cors, user) {
  const result = await getModuleAccess(request, env, cors, user);
  if (result.error) return result.error;

  const permissionError = requireModuleManager(result.access, cors, false);
  if (permissionError) return permissionError;

  const [items, movements] = await Promise.all([
    getRows(env, "inventory_items", result.hotelId, {
      select: "*",
      order: "item_name.asc",
      limit: 1000
    }),
    getRows(env, "inventory_movements", result.hotelId, {
      select: "*",
      order: "created_at.desc",
      limit: 500
    })
  ]);

  return json({
    success: true,
    items: items || [],
    movements: movements || []
  }, 200, cors);
}

async function createInventoryItem(request, env, cors, user) {
  const body = await readJsonBody(request);
  if (!body) return json({ error: "Invalid inventory item." }, 400, cors);

  const result = await getModuleAccess(request, env, cors, user, body);
  if (result.error) return result.error;

  const permissionError = requireModuleManager(result.access, cors);
  if (permissionError) return permissionError;

  const itemName = cleanText(body.item_name, 150);
  const category = cleanText(body.category || "General", 80);
  const unit = cleanText(body.unit || "Units", 40);
  const quantity = parseQuantity(body.quantity ?? 0, true);
  const minimum = parseQuantity(body.minimum_quantity ?? 0, true);
  const cost = parsePrice(body.unit_cost ?? 0);
  const supplier = nullableText(body.supplier, 150);
  const description = nullableText(body.description, 1000);

  if (
    !validTextField(itemName, 2, 150) ||
    !category ||
    !unit ||
    !quantity.valid ||
    !minimum.valid ||
    !cost.valid ||
    supplier === undefined ||
    description === undefined
  ) {
    return json({ error: "Complete the inventory item fields with valid values." }, 400, cors);
  }

  const item = await insertHotelRecord(env, "inventory_items", {
    hotel_id: result.hotelId,
    item_name: itemName,
    category,
    unit,
    quantity: quantity.value,
    minimum_quantity: minimum.value,
    unit_cost: cost.value,
    supplier,
    description,
    created_by: user.id
  });

  return json({ success: true, message: "Inventory item created.", item }, 201, cors);
}

async function updateInventoryItem(request, env, cors, user, itemId) {
  if (!isValidUuid(itemId)) return json({ error: "Invalid inventory item ID." }, 400, cors);

  const body = await readJsonBody(request);
  if (!body) return json({ error: "Invalid inventory update." }, 400, cors);

  const result = await getModuleAccess(request, env, cors, user, body);
  if (result.error) return result.error;

  const permissionError = requireModuleManager(result.access, cors);
  if (permissionError) return permissionError;

  const existing = await getHotelRecord(env, "inventory_items", itemId, result.hotelId);
  if (!existing) return json({ error: "Inventory item not found." }, 404, cors);

  const updates = {};

  if ("item_name" in body) {
    const value = cleanText(body.item_name, 150);
    if (!validTextField(value, 2, 150)) return json({ error: "Invalid item name." }, 400, cors);
    updates.item_name = value;
  }
  if ("category" in body) {
    const value = cleanText(body.category, 80);
    if (!value) return json({ error: "Invalid category." }, 400, cors);
    updates.category = value;
  }
  if ("unit" in body) {
    const value = cleanText(body.unit, 40);
    if (!value) return json({ error: "Invalid unit." }, 400, cors);
    updates.unit = value;
  }
  if ("minimum_quantity" in body) {
    const value = parseQuantity(body.minimum_quantity, true);
    if (!value.valid) return json({ error: "Invalid minimum quantity." }, 400, cors);
    updates.minimum_quantity = value.value;
  }
  if ("unit_cost" in body) {
    const value = parsePrice(body.unit_cost);
    if (!value.valid) return json({ error: "Invalid unit cost." }, 400, cors);
    updates.unit_cost = value.value;
  }
  if ("supplier" in body) {
    const value = nullableText(body.supplier, 150);
    if (value === undefined) return json({ error: "Invalid supplier." }, 400, cors);
    updates.supplier = value;
  }
  if ("description" in body) {
    const value = nullableText(body.description, 1000);
    if (value === undefined) return json({ error: "Invalid description." }, 400, cors);
    updates.description = value;
  }

  if (!Object.keys(updates).length) {
    return json({ error: "No valid inventory changes supplied." }, 400, cors);
  }

  const item = await patchHotelRecord(env, "inventory_items", itemId, result.hotelId, updates);
  return json({ success: true, message: "Inventory item updated.", item }, 200, cors);
}

async function deleteInventoryItem(request, env, cors, user, itemId) {
  if (!isValidUuid(itemId)) return json({ error: "Invalid inventory item ID." }, 400, cors);

  const result = await getModuleAccess(request, env, cors, user);
  if (result.error) return result.error;

  const permissionError = requireModuleManager(result.access, cors);
  if (permissionError) return permissionError;

  const existing = await getHotelRecord(env, "inventory_items", itemId, result.hotelId, "id");
  if (!existing) return json({ error: "Inventory item not found." }, 404, cors);

  await deleteHotelRecord(env, "inventory_items", itemId, result.hotelId);
  return json({ success: true, message: "Inventory item deleted." }, 200, cors);
}

async function recordInventoryMovement(request, env, cors, user, itemId) {
  if (!isValidUuid(itemId)) {
    return json({ error: "Invalid inventory item ID." }, 400, cors);
  }

  const body = await readJsonBody(request);
  if (!body) return json({ error: "Invalid stock movement." }, 400, cors);

  const result = await getModuleAccess(request, env, cors, user, body);
  if (result.error) return result.error;

  const permissionError = requireModuleManager(result.access, cors);
  if (permissionError) return permissionError;

  const item = await getHotelRecord(
    env, "inventory_items", itemId, result.hotelId
  );
  if (!item) {
    return json({ error: "Inventory item not found." }, 404, cors);
  }

  const movementType = cleanText(body.movement_type, 20).toLowerCase();
  const quantity = parseQuantity(body.quantity, false);
  const reason = cleanText(body.reason || "", 500);

  if (!["in", "out", "adjustment"].includes(movementType)) {
    return json({ error: "Invalid stock movement type." }, 400, cors);
  }
  if (!quantity.valid || quantity.value <= 0) {
    return json({ error: "Enter a valid quantity greater than zero." }, 400, cors);
  }
  if (reason.length < 2) {
    return json({ error: "Please provide a reason for this movement." }, 400, cors);
  }

  const movementResult = await supabaseAdminRequest(
    env,
    "rpc/record_inventory_movement",
    {
      method: "POST",
      body: {
        p_hotel_id: result.hotelId,
        p_item_id: itemId,
        p_movement_type: movementType,
        p_quantity: quantity.value,
        p_reason: reason,
        p_user_id: user.id
      }
    }
  );

  return json({
    success: true,
    message: "Stock movement recorded successfully.",
    result: movementResult
  }, 200, cors);
}

// =====================================================
// MAINTENANCE
// =====================================================

async function listMaintenanceTasks(request, env, cors, user) {
  const result = await getModuleAccess(request, env, cors, user);
  if (result.error) return result.error;

  const tasks = await getRows(env, "maintenance_tasks", result.hotelId, {
    select: "*",
    order: "created_at.desc",
    limit: 1000
  });

  return json({ success: true, tasks: tasks || [] }, 200, cors);
}

async function createMaintenanceTask(request, env, cors, user) {
  const body = await readJsonBody(request);
  if (!body) return json({ error: "Invalid maintenance task." }, 400, cors);

  const result = await getModuleAccess(request, env, cors, user, body);
  if (result.error) return result.error;

  const isReceptionist = result.access.membership.role === "receptionist";
  if (isReceptionist) {
    const allowedFields = new Set([
      "hotel_id", "title", "location", "category", "priority", "description"
    ]);
    if (Object.keys(body).some(key => !allowedFields.has(key))) {
      return json({
        error: "Receptionists can only report a maintenance issue. Managers handle assignments and due dates."
      }, 403, cors);
    }
    if (!requireOperationalAccess(result.access)) {
      return json({
        error: "Your hotel licence or free trial has expired. Renew your licence to submit maintenance reports."
      }, 403, cors);
    }
  } else {
    const permissionError = requireModuleManager(result.access, cors);
    if (permissionError) return permissionError;
  }

  const title = cleanText(body.title, 180);
  const location = nullableText(body.location, 150);
  const category = cleanText(body.category || "General", 80);
  const priority = cleanText(body.priority || "Medium", 20);
  const technician = isReceptionist ? null : nullableText(body.technician, 120);
  const dueDate = isReceptionist
    ? null
    : (body.due_date === null || body.due_date === ""
      ? null
      : cleanText(body.due_date, 10));
  const description = nullableText(body.description, 2000);

  if (
    !validTextField(title, 3, 180) ||
    location === undefined ||
    !category ||
    !["Low", "Medium", "High", "Urgent"].includes(priority) ||
    technician === undefined ||
    description === undefined ||
    (dueDate && !/^\d{4}-\d{2}-\d{2}$/.test(dueDate))
  ) {
    return json({ error: "Complete the maintenance task with valid details." }, 400, cors);
  }

  const task = await insertHotelRecord(env, "maintenance_tasks", {
    hotel_id: result.hotelId,
    title,
    location,
    category,
    priority,
    status: "Pending",
    technician,
    due_date: dueDate,
    description,
    created_by: user.id
  });

  return json({ success: true, message: "Maintenance task created.", task }, 201, cors);
}

async function updateMaintenanceTask(request, env, cors, user, taskId) {
  if (!isValidUuid(taskId)) return json({ error: "Invalid maintenance task ID." }, 400, cors);

  const body = await readJsonBody(request);
  if (!body) return json({ error: "Invalid maintenance update." }, 400, cors);

  const result = await getModuleAccess(request, env, cors, user, body);
  if (result.error) return result.error;

  const permissionError = requireModuleManager(result.access, cors);
  if (permissionError) return permissionError;

  const existing = await getHotelRecord(env, "maintenance_tasks", taskId, result.hotelId);
  if (!existing) return json({ error: "Maintenance task not found." }, 404, cors);

  const updates = {};

  if ("title" in body) {
    const value = cleanText(body.title, 180);
    if (!validTextField(value, 3, 180)) return json({ error: "Invalid task title." }, 400, cors);
    updates.title = value;
  }
  if ("location" in body) {
    const value = nullableText(body.location, 150);
    if (value === undefined) return json({ error: "Invalid task location." }, 400, cors);
    updates.location = value;
  }
  if ("category" in body) {
    const value = cleanText(body.category, 80);
    if (!value) return json({ error: "Invalid task category." }, 400, cors);
    updates.category = value;
  }
  if ("priority" in body) {
    if (!["Low", "Medium", "High", "Urgent"].includes(body.priority)) {
      return json({ error: "Invalid task priority." }, 400, cors);
    }
    updates.priority = body.priority;
  }
  if ("status" in body) {
    if (!["Pending", "In Progress", "Completed", "Cancelled"].includes(body.status)) {
      return json({ error: "Invalid task status." }, 400, cors);
    }
    updates.status = body.status;
    updates.completed_at = body.status === "Completed" ? new Date().toISOString() : null;
  }
  if ("technician" in body) {
    const value = nullableText(body.technician, 120);
    if (value === undefined) return json({ error: "Invalid technician." }, 400, cors);
    updates.technician = value;
  }
  if ("due_date" in body) {
    const value = body.due_date === null || body.due_date === ""
      ? null
      : cleanText(body.due_date, 10);
    if (value && !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
      return json({ error: "Invalid due date." }, 400, cors);
    }
    updates.due_date = value;
  }
  if ("description" in body) {
    const value = nullableText(body.description, 2000);
    if (value === undefined) return json({ error: "Invalid task description." }, 400, cors);
    updates.description = value;
  }

  if (!Object.keys(updates).length) {
    return json({ error: "No valid maintenance changes supplied." }, 400, cors);
  }

  const task = await patchHotelRecord(env, "maintenance_tasks", taskId, result.hotelId, updates);
  return json({ success: true, message: "Maintenance task updated.", task }, 200, cors);
}

async function deleteMaintenanceTask(request, env, cors, user, taskId) {
  if (!isValidUuid(taskId)) return json({ error: "Invalid maintenance task ID." }, 400, cors);

  const result = await getModuleAccess(request, env, cors, user);
  if (result.error) return result.error;

  const permissionError = requireModuleManager(result.access, cors);
  if (permissionError) return permissionError;

  const existing = await getHotelRecord(env, "maintenance_tasks", taskId, result.hotelId, "id");
  if (!existing) return json({ error: "Maintenance task not found." }, 404, cors);

  await deleteHotelRecord(env, "maintenance_tasks", taskId, result.hotelId);
  return json({ success: true, message: "Maintenance task deleted." }, 200, cors);
}

// =====================================================
// EXPENSES MANAGEMENT
// =====================================================

const EXPENSE_CATEGORIES = [
  "Utilities",
  "Staff Salaries",
  "Food & Beverages",
  "Cleaning & Laundry",
  "Maintenance",
  "Repairs",
  "Transportation",
  "Marketing",
  "Supplies",
  "Internet & Communication",
  "Security",
  "Other"
];

const EXPENSE_PAYMENT_METHODS = [
  "Cash",
  "Bank Transfer",
  "POS",
  "Card",
  "Other"
];

function isValidDateOnly(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

async function listExpenses(request, env, cors, user) {
  const result = await getModuleAccess(request, env, cors, user);
  if (result.error) return result.error;

  // Financial records are restricted to owners and managers. Read-only access
  // remains available after trial expiry so historical records are preserved.
  const permissionError = requireModuleManager(result.access, cors, false);
  if (permissionError) return permissionError;

  const expenses = await getRows(env, "hotel_expenses", result.hotelId, {
    select: "id,hotel_id,title,category,description,amount,payment_method,expense_date,created_by,created_at,updated_at",
    order: "expense_date.desc,created_at.desc",
    limit: 2000
  });

  return json({
    success: true,
    expenses: expenses || [],
    count: (expenses || []).length
  }, 200, cors);
}

async function createExpense(request, env, cors, user) {
  const body = await readJsonBody(request);
  if (!body) return json({ error: "Invalid expense information." }, 400, cors);

  const result = await getModuleAccess(request, env, cors, user, body);
  if (result.error) return result.error;

  const permissionError = requireModuleManager(result.access, cors);
  if (permissionError) return permissionError;

  const title = cleanText(body.title || body.expense_name || body.name || body.description, 180);
  const category = cleanText(body.category, 80);
  const description = nullableText(body.description, 1000);
  const amount = parsePrice(body.amount);
  const paymentMethod = cleanText(body.payment_method, 40);
  const expenseDate = cleanText(body.expense_date || body.date, 10);

  if (
    !validTextField(title, 2, 180) ||
    !EXPENSE_CATEGORIES.includes(category) ||
    description === undefined ||
    !amount.valid || amount.value <= 0 ||
    !EXPENSE_PAYMENT_METHODS.includes(paymentMethod) ||
    !isValidDateOnly(expenseDate)
  ) {
    return json({
      error: "Enter a valid expense title, category, amount, payment method and date."
    }, 400, cors);
  }

  const expense = await insertHotelRecord(env, "hotel_expenses", {
    hotel_id: result.hotelId,
    title,
    category,
    description,
    amount: amount.value,
    payment_method: paymentMethod,
    expense_date: expenseDate,
    created_by: user.id
  });

  return json({
    success: true,
    message: "Expense recorded successfully.",
    expense
  }, 201, cors);
}

async function deleteExpense(request, env, cors, user, expenseId) {
  if (!isValidUuid(expenseId)) {
    return json({ error: "Invalid expense ID." }, 400, cors);
  }

  const body = await readJsonBody(request);
  if (!body) return json({ error: "Invalid expense deletion request." }, 400, cors);

  const result = await getModuleAccess(request, env, cors, user, body);
  if (result.error) return result.error;

  const permissionError = requireModuleManager(result.access, cors);
  if (permissionError) return permissionError;

  const existing = await getHotelRecord(
    env, "hotel_expenses", expenseId, result.hotelId, "id"
  );

  if (!existing) {
    return json({ error: "Expense record not found." }, 404, cors);
  }

  await deleteHotelRecord(env, "hotel_expenses", expenseId, result.hotelId);

  return json({
    success: true,
    message: "Expense record deleted successfully."
  }, 200, cors);
}

// =====================================================
// RESTAURANT MENU AND ORDERS
// =====================================================

async function listRestaurant(request, env, cors, user) {
  const result = await getModuleAccess(request, env, cors, user);
  if (result.error) return result.error;

  const [menu, orders, orderItems] = await Promise.all([
    getRows(env, "restaurant_menu_items", result.hotelId, {
      select: "*",
      order: "category.asc,name.asc",
      limit: 1000
    }),
    getRows(env, "restaurant_orders", result.hotelId, {
      select: "*",
      order: "created_at.desc",
      limit: 500
    }),
    getRows(env, "restaurant_order_items", result.hotelId, {
      select: "*",
      limit: 2000
    })
  ]);

  const enrichedOrders = (orders || []).map(order => ({
    ...order,
    items: (orderItems || []).filter(item => item.order_id === order.id)
  }));

  return json({
    success: true,
    menu: menu || [],
    orders: enrichedOrders
  }, 200, cors);
}

async function createMenuItem(request, env, cors, user) {
  const body = await readJsonBody(request);
  if (!body) return json({ error: "Invalid menu item." }, 400, cors);

  const result = await getModuleAccess(request, env, cors, user, body);
  if (result.error) return result.error;

  const permissionError = requireModuleManager(result.access, cors);
  if (permissionError) return permissionError;

  const name = cleanText(body.name, 150);
  const category = cleanText(body.category || "General", 80);
  const description = nullableText(body.description, 1000);
  const price = parsePrice(body.price);

  if (
    !validTextField(name, 2, 150) ||
    !category ||
    description === undefined ||
    !price.valid
  ) {
    return json({ error: "Complete the menu item fields with valid values." }, 400, cors);
  }

  const item = await insertHotelRecord(env, "restaurant_menu_items", {
    hotel_id: result.hotelId,
    name,
    category,
    description,
    price: price.value,
    is_available: body.is_available !== false
  });

  return json({ success: true, message: "Menu item created.", item }, 201, cors);
}

async function updateMenuItem(request, env, cors, user, itemId) {
  if (!isValidUuid(itemId)) return json({ error: "Invalid menu item ID." }, 400, cors);

  const body = await readJsonBody(request);
  if (!body) return json({ error: "Invalid menu item update." }, 400, cors);

  const result = await getModuleAccess(request, env, cors, user, body);
  if (result.error) return result.error;

  const permissionError = requireModuleManager(result.access, cors);
  if (permissionError) return permissionError;

  const existing = await getHotelRecord(env, "restaurant_menu_items", itemId, result.hotelId);
  if (!existing) return json({ error: "Menu item not found." }, 404, cors);

  const updates = {};

  if ("name" in body) {
    const value = cleanText(body.name, 150);
    if (!validTextField(value, 2, 150)) return json({ error: "Invalid menu item name." }, 400, cors);
    updates.name = value;
  }
  if ("category" in body) {
    const value = cleanText(body.category, 80);
    if (!value) return json({ error: "Invalid menu category." }, 400, cors);
    updates.category = value;
  }
  if ("description" in body) {
    const value = nullableText(body.description, 1000);
    if (value === undefined) return json({ error: "Invalid menu description." }, 400, cors);
    updates.description = value;
  }
  if ("price" in body) {
    const value = parsePrice(body.price);
    if (!value.valid) return json({ error: "Invalid menu price." }, 400, cors);
    updates.price = value.value;
  }
  if ("is_available" in body) {
    if (typeof body.is_available !== "boolean") {
      return json({ error: "Availability must be true or false." }, 400, cors);
    }
    updates.is_available = body.is_available;
  }

  if (!Object.keys(updates).length) {
    return json({ error: "No valid menu item changes supplied." }, 400, cors);
  }

  const item = await patchHotelRecord(env, "restaurant_menu_items", itemId, result.hotelId, updates);
  return json({ success: true, message: "Menu item updated.", item }, 200, cors);
}

async function updateRestaurantOrder(request, env, cors, user, orderId) {
  if (!isValidUuid(orderId)) return json({ error: "Invalid restaurant order ID." }, 400, cors);

  const body = await readJsonBody(request);
  if (!body) return json({ error: "Invalid restaurant order update." }, 400, cors);

  const result = await getModuleAccess(request, env, cors, user, body);
  if (result.error) return result.error;

  const permissionError = requireRestaurantOrderAccess(result.access, cors);
  if (permissionError) return permissionError;

  if (
    result.access.membership.role === "receptionist" &&
    Object.keys(body).some(key => !["hotel_id", "status", "payment_status", "payment_method"].includes(key))
  ) {
    return json({
      error: "Receptionists can only update restaurant order status and record received payments."
    }, 403, cors);
  }

  const existing = await getHotelRecord(env, "restaurant_orders", orderId, result.hotelId);
  if (!existing) return json({ error: "Restaurant order not found." }, 404, cors);

  const updates = {};

  if ("status" in body) {
    if (!["Pending", "Preparing", "Ready", "Served", "Cancelled"].includes(body.status)) {
      return json({ error: "Invalid restaurant order status." }, 400, cors);
    }
    updates.status = body.status;
  }

  if ("payment_status" in body) {
    if (!["Unpaid", "Paid"].includes(body.payment_status)) {
      return json({ error: "Invalid order payment status." }, 400, cors);
    }
    if (body.payment_status === "Paid") {
      const method = cleanText(body.payment_method, 30);
      if (!["Cash", "POS", "Bank Transfer", "Room Charge"].includes(method)) {
        return json({ error: "Select a valid restaurant payment method." }, 400, cors);
      }
      updates.payment_method = method;
    }
    updates.payment_status = body.payment_status;
  }

  if ("notes" in body) {
    const value = nullableText(body.notes, 1000);
    if (value === undefined) return json({ error: "Invalid order notes." }, 400, cors);
    updates.notes = value;
  }

  if (!Object.keys(updates).length) {
    return json({ error: "No valid restaurant order changes supplied." }, 400, cors);
  }

  const order = await patchHotelRecord(env, "restaurant_orders", orderId, result.hotelId, updates);
  return json({ success: true, message: "Restaurant order updated.", order }, 200, cors);
}

async function createRestaurantOrder(request, env, cors, user) {
  const body = await readJsonBody(request);
  if (!body) return json({ error: "Invalid restaurant order." }, 400, cors);

  const result = await getModuleAccess(request, env, cors, user, body);
  if (result.error) return result.error;

  const permissionError = requireRestaurantOrderAccess(result.access, cors);
  if (permissionError) return permissionError;

  const guestName = cleanText(body.guest_name, 150);
  const roomNumber = nullableText(body.room_number, 40);
  const notes = nullableText(body.notes, 1000);

  if (
    !validTextField(guestName, 2, 150) ||
    roomNumber === undefined ||
    notes === undefined ||
    !Array.isArray(body.items) ||
    body.items.length < 1 ||
    body.items.length > 50
  ) {
    return json({
      error: "Enter a guest name and at least one valid order item."
    }, 400, cors);
  }

  const items = [];

  for (const entry of body.items) {
    const menuItemId = cleanText(entry?.menu_item_id, 50);
    const quantity = Number(entry?.quantity);

    if (
      !isValidUuid(menuItemId) ||
      !Number.isInteger(quantity) ||
      quantity < 1 ||
      quantity > 100
    ) {
      return json({
        error: "One or more restaurant order items are invalid."
      }, 400, cors);
    }

    items.push({
      menu_item_id: menuItemId,
      quantity
    });
  }

  const created = await supabaseAdminRequest(
    env,
    "rpc/create_restaurant_order",
    {
      method: "POST",
      body: {
        p_hotel_id: result.hotelId,
        p_guest_name: guestName,
        p_room_number: roomNumber,
        p_notes: notes,
        p_items: items,
        p_user_id: user.id
      }
    }
  );

  return json({
    success: true,
    message: "Restaurant order created.",
    order: created
  }, 201, cors);
}

// =====================================================
// HOTEL SETTINGS
// =====================================================

async function getHotelSettings(request, env, cors, user) {
  const result = await getModuleAccess(request, env, cors, user);
  if (result.error) return result.error;

  const permissionError = requireModuleManager(result.access, cors, false);
  if (permissionError) return permissionError;

  const query = new URLSearchParams({
    hotel_id: `eq.${result.hotelId}`,
    select: "*",
    limit: "1"
  });

  const rows = await supabaseAdminRequest(env, `hotel_settings?${query}`);

  return json({
    success: true,
    settings: rows?.[0] || {
      hotel_id: result.hotelId,
      profile: {},
      preferences: {
        checkIn: "14:00",
        checkOut: "12:00",
        currency: "NGN",
        timezone: "Africa/Lagos",
        dateFormat: "DD/MM/YYYY",
        language: "English"
      },
      notification_preferences: {
        booking: true,
        payments: true,
        housekeeping: true,
        staff: false,
        system: true,
        marketing: false
      },
      security_preferences: {
        loginAlerts: true,
        sessionReminder: true
      }
    }
  }, 200, cors);
}

async function updateHotelSettings(request, env, cors, user) {
  const body = await readJsonBody(request);
  if (!body) return json({ error: "Invalid hotel settings." }, 400, cors);

  const result = await getModuleAccess(request, env, cors, user, body);
  if (result.error) return result.error;

  const permissionError = requireModuleManager(result.access, cors);
  if (permissionError) return permissionError;

  const allowed = [
    "profile",
    "preferences",
    "notification_preferences",
    "security_preferences"
  ];

  const updates = {};
  for (const key of allowed) {
    if (key in body) {
      if (!isPlainObject(body[key])) {
        return json({ error: `Invalid ${key.replaceAll("_", " ")}.` }, 400, cors);
      }
      updates[key] = body[key];
    }
  }

  if (!Object.keys(updates).length) {
    return json({ error: "No valid settings were supplied." }, 400, cors);
  }

  updates.hotel_id = result.hotelId;
  updates.updated_by = user.id;

  const saved = await supabaseAdminRequest(
    env,
    "hotel_settings?on_conflict=hotel_id",
    {
      method: "POST",
      prefer: "resolution=merge-duplicates,return=representation",
      body: updates
    }
  );

  return json({
    success: true,
    message: "Hotel settings saved.",
    settings: saved?.[0] || null
  }, 200, cors);
}

// =====================================================
// NOTIFICATIONS
// =====================================================

async function listNotifications(request, env, cors, user) {
  const result = await getModuleAccess(request, env, cors, user);
  if (result.error) return result.error;

  const query = new URLSearchParams({
    hotel_id: `eq.${result.hotelId}`,
    or: `(recipient_user_id.is.null,recipient_user_id.eq.${user.id})`,
    select: "*",
    order: "created_at.desc",
    limit: "200"
  });

  const rows = await supabaseAdminRequest(env, `hotel_notifications?${query}`);

  return json({
    success: true,
    notifications: rows || [],
    unread_count: (rows || []).filter(item => !item.is_read).length
  }, 200, cors);
}

async function markNotificationRead(request, env, cors, user, notificationId) {
  if (!isValidUuid(notificationId)) {
    return json({ error: "Invalid notification ID." }, 400, cors);
  }

  const result = await getModuleAccess(request, env, cors, user);
  if (result.error) return result.error;

  const query = new URLSearchParams({
    id: `eq.${notificationId}`,
    hotel_id: `eq.${result.hotelId}`,
    or: `(recipient_user_id.is.null,recipient_user_id.eq.${user.id})`
  });

  const rows = await supabaseAdminRequest(env, `hotel_notifications?${query}`, {
    method: "PATCH",
    prefer: "return=representation",
    body: { is_read: true }
  });

  if (!rows?.length) return json({ error: "Notification not found." }, 404, cors);

  return json({ success: true, notification: rows[0] }, 200, cors);
}

async function createNotification(request, env, cors, user) {
  const body = await readJsonBody(request);
  if (!body) return json({ error: "Invalid notification." }, 400, cors);

  const result = await getModuleAccess(request, env, cors, user, body);
  if (result.error) return result.error;

  const permissionError = requireModuleManager(result.access, cors);
  if (permissionError) return permissionError;

  const title = cleanText(body.title, 180);
  const message = cleanText(body.message, 2000);
  const type = cleanText(body.notification_type || "system", 60);
  const recipient = body.recipient_user_id
    ? cleanText(body.recipient_user_id, 50)
    : null;

  if (
    !validTextField(title, 2, 180) ||
    !validTextField(message, 1, 2000) ||
    (recipient && !isValidUuid(recipient))
  ) {
    return json({ error: "Enter a valid notification title, message and recipient." }, 400, cors);
  }

  const notification = await insertHotelRecord(env, "hotel_notifications", {
    hotel_id: result.hotelId,
    recipient_user_id: recipient,
    notification_type: type,
    title,
    message,
    is_read: false
  });

  return json({ success: true, notification }, 201, cors);
}

// =====================================================
// CUSTOM HOTEL ROLES
// =====================================================

async function listCustomRoles(request, env, cors, user) {
  const result = await getModuleAccess(request, env, cors, user);
  if (result.error) return result.error;

  if (!requireManagementRole(result.access)) {
    return json({ error: "Only owners and managers can view custom roles." }, 403, cors);
  }

  const roles = await getRows(env, "hotel_custom_roles", result.hotelId, {
    select: "*",
    order: "role_name.asc",
    limit: 200
  });

  return json({ success: true, roles: roles || [] }, 200, cors);
}

async function createCustomRole(request, env, cors, user) {
  const body = await readJsonBody(request);
  if (!body) return json({ error: "Invalid custom role." }, 400, cors);

  const result = await getModuleAccess(request, env, cors, user, body);
  if (result.error) return result.error;

  const permissionError = requireModuleManager(result.access, cors);
  if (permissionError) return permissionError;

  const roleName = cleanText(body.role_name, 80);
  const description = nullableText(body.description, 500);
  const permissions = body.permissions;

  if (
    !validTextField(roleName, 2, 80) ||
    description === undefined ||
    !Array.isArray(permissions) ||
    permissions.length > 100 ||
    permissions.some(value => typeof value !== "string" || value.length > 100)
  ) {
    return json({ error: "Enter a valid role name, description and permissions list." }, 400, cors);
  }

  const role = await insertHotelRecord(env, "hotel_custom_roles", {
    hotel_id: result.hotelId,
    role_name: roleName,
    description,
    permissions,
    is_system: false,
    created_by: user.id
  });

  return json({ success: true, message: "Custom role created.", role }, 201, cors);
}

// =====================================================
// REPORTS AND ANALYTICS
// =====================================================

async function getHotelReports(request, env, cors, user) {
  const result = await getModuleAccess(request, env, cors, user);
  if (result.error) return result.error;

  // Reports contain financial information. Keep them owner/manager-only,
  // while preserving read-only access when a hotel's trial has expired.
  const permissionError = requireModuleManager(result.access, cors, false);
  if (permissionError) return permissionError;

  const [bookings, payments, rooms, guests, inventory, maintenance, orders, expenses] =
    await Promise.all([
      getRows(env, "bookings", result.hotelId, { select: "id,status,total_amount,discount_amount,check_in,expected_check_out,created_at", order: "created_at.desc", limit: 5000 }),
      getRows(env, "payments", result.hotelId, { select: "id,amount,verification_status,payment_status,created_at", order: "created_at.desc", limit: 5000 }),
      getRows(env, "rooms", result.hotelId, { select: "id,status", limit: 2000 }),
      getRows(env, "guests", result.hotelId, { select: "id,created_at", order: "created_at.desc", limit: 5000 }),
      getRows(env, "inventory_items", result.hotelId, { select: "id,quantity,minimum_quantity,unit_cost", limit: 2000 }),
      getRows(env, "maintenance_tasks", result.hotelId, { select: "id,status,priority", limit: 2000 }),
      getRows(env, "restaurant_orders", result.hotelId, { select: "id,status,payment_status,subtotal,created_at", order: "created_at.desc", limit: 5000 }),
      getRows(env, "hotel_expenses", result.hotelId, { select: "id,title,category,description,amount,payment_method,expense_date,created_at", order: "expense_date.desc,created_at.desc", limit: 5000 })
    ]);

  const validBookings = bookings || [];
  const validPayments = payments || [];
  const validRooms = rooms || [];
  const validGuests = guests || [];
  const validInventory = inventory || [];
  const validMaintenance = maintenance || [];
  const validOrders = orders || [];
  const validExpenses = expenses || [];

  const verifiedRevenue = validPayments
    .filter(item =>
      item.payment_status === "recorded" &&
      ["verified", "not_required"].includes(item.verification_status)
    )
    .reduce((sum, item) => sum + Number(item.amount || 0), 0);

  const totalExpenses = validExpenses.reduce(
    (sum, item) => sum + Number(item.amount || 0),
    0
  );

  const expenseBreakdown = Object.values(validExpenses.reduce((groups, item) => {
    const category = item.category || "Other";
    if (!groups[category]) groups[category] = { category, amount: 0, count: 0 };
    groups[category].amount += Number(item.amount || 0);
    groups[category].count += 1;
    return groups;
  }, {})).map(item => ({
    ...item,
    amount: Math.round(item.amount * 100) / 100
  })).sort((a, b) => b.amount - a.amount);

  const inventoryValue = validInventory.reduce(
    (sum, item) => sum + Number(item.quantity || 0) * Number(item.unit_cost || 0),
    0
  );

  return json({
    success: true,
    generated_at: new Date().toISOString(),
    summary: {
      total_bookings: validBookings.length,
      active_bookings: validBookings.filter(item => ["reserved", "checked_in"].includes(item.status)).length,
      checked_in: validBookings.filter(item => item.status === "checked_in").length,
      checked_out: validBookings.filter(item => item.status === "checked_out").length,
      cancelled_bookings: validBookings.filter(item => item.status === "cancelled").length,
      total_guests: validGuests.length,
      total_rooms: validRooms.length,
      occupied_rooms: validRooms.filter(item => item.status === "occupied").length,
      available_rooms: validRooms.filter(item => item.status === "available").length,
      verified_payment_revenue: Math.round(verifiedRevenue * 100) / 100,
      total_expenses: Math.round(totalExpenses * 100) / 100,
      net_operating_income: Math.round((verifiedRevenue - totalExpenses) * 100) / 100,
      expense_count: validExpenses.length,
      pending_payment_count: validPayments.filter(item => item.verification_status === "pending").length,
      inventory_items: validInventory.length,
      inventory_value: Math.round(inventoryValue * 100) / 100,
      low_stock_items: validInventory.filter(item => Number(item.quantity) <= Number(item.minimum_quantity)).length,
      open_maintenance_tasks: validMaintenance.filter(item => ["Pending", "In Progress"].includes(item.status)).length,
      restaurant_orders: validOrders.length,
      unpaid_restaurant_orders: validOrders.filter(item => item.payment_status === "Unpaid").length
    },
    bookings: validBookings,
    payments: validPayments,
    expenses: validExpenses,
    expense_breakdown: expenseBreakdown,
    room_status: validRooms,
    maintenance: validMaintenance,
    restaurant_orders: validOrders
  }, 200, cors);
}

// =====================================================
// API ROUTER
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

      // GUESTS
      if (pathname === "/api/guests" || pathname.startsWith("/api/guests/")) {
        const auth = await moduleRouteAuth(request, env, cors);
        if (auth.error) return auth.error;

        if (pathname === "/api/guests") {
          if (method === "GET") return await listGuests(request, env, cors, auth.user);
          if (method === "POST") return await createGuest(request, env, cors, auth.user);
          return json({ error: "Method not allowed for guests." }, 405, cors);
        }

        return json({ error: "Guest endpoint not found." }, 404, cors);
      }

      // BOOKINGS AND CHECK-IN / CHECK-OUT
      if (pathname === "/api/bookings" || pathname.startsWith("/api/bookings/")) {
        const auth = await moduleRouteAuth(request, env, cors);
        if (auth.error) return auth.error;

        if (pathname === "/api/bookings") {
          if (method === "GET") return await listBookings(request, env, cors, auth.user);
          if (method === "POST") return await createBooking(request, env, cors, auth.user);
          return json({ error: "Method not allowed for bookings." }, 405, cors);
        }

        const transitionMatch = pathname.match(
          /^\/api\/bookings\/([0-9a-f-]+)\/(check-in|check-out)$/i
        );

        if (transitionMatch && method === "POST") {
          return await bookingTransition(
            request, env, cors, auth.user, transitionMatch[1],
            transitionMatch[2].toLowerCase()
          );
        }

        return json({ error: "Booking endpoint not found." }, 404, cors);
      }

      // BOOKING PAYMENTS
      if (pathname === "/api/payments" || pathname.startsWith("/api/payments/")) {
        const auth = await moduleRouteAuth(request, env, cors);
        if (auth.error) return auth.error;

        if (pathname === "/api/payments") {
          if (method === "GET") return await listBookingPayments(request, env, cors, auth.user);
          if (method === "POST") return await recordBookingPayment(request, env, cors, auth.user);
          return json({ error: "Method not allowed for payments." }, 405, cors);
        }

        const verifyMatch = pathname.match(
          /^\/api\/payments\/([0-9a-f-]+)\/verify$/i
        );

        if (verifyMatch && method === "POST") {
          return await verifyBookingPayment(
            request, env, cors, auth.user, verifyMatch[1]
          );
        }

        return json({ error: "Payment endpoint not found." }, 404, cors);
      }

      // FINANCIAL ACTION APPROVALS
      if (
        pathname === "/api/financial-requests" ||
        pathname.startsWith("/api/financial-requests/")
      ) {
        const auth = await moduleRouteAuth(request, env, cors);
        if (auth.error) return auth.error;

        if (pathname === "/api/financial-requests") {
          if (method === "GET") return await listFinancialRequests(request, env, cors, auth.user);
          if (method === "POST") return await createFinancialRequest(request, env, cors, auth.user);
          return json({ error: "Method not allowed for financial requests." }, 405, cors);
        }

        const reviewMatch = pathname.match(
          /^\/api\/financial-requests\/([0-9a-f-]+)\/review$/i
        );
        if (reviewMatch && method === "POST") {
          return await reviewFinancialRequest(
            request, env, cors, auth.user, reviewMatch[1]
          );
        }

        const completeMatch = pathname.match(
          /^\/api\/financial-requests\/([0-9a-f-]+)\/complete$/i
        );
        if (completeMatch && method === "POST") {
          return await completeFinancialRequest(
            request, env, cors, auth.user, completeMatch[1]
          );
        }

        return json({ error: "Financial request endpoint not found." }, 404, cors);
      }

      // INVENTORY
      if (pathname === "/api/inventory" || pathname.startsWith("/api/inventory/")) {
        const auth = await moduleRouteAuth(request, env, cors);
        if (auth.error) return auth.error;

        if (pathname === "/api/inventory") {
          if (method === "GET") return await listInventory(request, env, cors, auth.user);
          if (method === "POST") return await createInventoryItem(request, env, cors, auth.user);
          return json({ error: "Method not allowed for inventory." }, 405, cors);
        }

        const movementMatch = pathname.match(
          /^\/api\/inventory\/([0-9a-f-]+)\/movements$/i
        );
        if (movementMatch && method === "POST") {
          return await recordInventoryMovement(
            request, env, cors, auth.user, movementMatch[1]
          );
        }

        const itemMatch = pathname.match(/^\/api\/inventory\/([0-9a-f-]+)$/i);
        if (itemMatch) {
          if (method === "PATCH") {
            return await updateInventoryItem(
              request, env, cors, auth.user, itemMatch[1]
            );
          }
          if (method === "DELETE") {
            return await deleteInventoryItem(
              request, env, cors, auth.user, itemMatch[1]
            );
          }
        }

        return json({ error: "Inventory endpoint not found." }, 404, cors);
      }

      // MAINTENANCE
      if (pathname === "/api/maintenance" || pathname.startsWith("/api/maintenance/")) {
        const auth = await moduleRouteAuth(request, env, cors);
        if (auth.error) return auth.error;

        if (pathname === "/api/maintenance") {
          if (method === "GET") return await listMaintenanceTasks(request, env, cors, auth.user);
          if (method === "POST") return await createMaintenanceTask(request, env, cors, auth.user);
          return json({ error: "Method not allowed for maintenance." }, 405, cors);
        }

        const taskMatch = pathname.match(/^\/api\/maintenance\/([0-9a-f-]+)$/i);
        if (taskMatch) {
          if (method === "PATCH") {
            return await updateMaintenanceTask(
              request, env, cors, auth.user, taskMatch[1]
            );
          }
          if (method === "DELETE") {
            return await deleteMaintenanceTask(
              request, env, cors, auth.user, taskMatch[1]
            );
          }
        }

        return json({ error: "Maintenance endpoint not found." }, 404, cors);
      }

      // EXPENSES MANAGEMENT
      if (pathname === "/api/expenses" || pathname.startsWith("/api/expenses/")) {
        const auth = await moduleRouteAuth(request, env, cors);
        if (auth.error) return auth.error;

        if (pathname === "/api/expenses") {
          if (method === "GET") return await listExpenses(request, env, cors, auth.user);
          if (method === "POST") return await createExpense(request, env, cors, auth.user);
          return json({ error: "Method not allowed for expenses." }, 405, cors);
        }

        const expenseMatch = pathname.match(/^\/api\/expenses\/([0-9a-f-]+)$/i);
        if (expenseMatch && method === "DELETE") {
          return await deleteExpense(
            request, env, cors, auth.user, expenseMatch[1]
          );
        }

        return json({ error: "Expense endpoint not found." }, 404, cors);
      }

      // RESTAURANT MENU AND ORDER MANAGEMENT
      if (pathname === "/api/restaurant" || pathname.startsWith("/api/restaurant/")) {
        const auth = await moduleRouteAuth(request, env, cors);
        if (auth.error) return auth.error;

        if (pathname === "/api/restaurant") {
          if (method === "GET") return await listRestaurant(request, env, cors, auth.user);
          return json({ error: "Method not allowed for restaurant." }, 405, cors);
        }

        if (pathname === "/api/restaurant/menu" && method === "POST") {
          return await createMenuItem(request, env, cors, auth.user);
        }

        const menuMatch = pathname.match(/^\/api\/restaurant\/menu\/([0-9a-f-]+)$/i);
        if (menuMatch && method === "PATCH") {
          return await updateMenuItem(
            request, env, cors, auth.user, menuMatch[1]
          );
        }

        if (
          pathname === "/api/restaurant/orders" &&
          method === "POST"
        ) {
          return await createRestaurantOrder(
            request, env, cors, auth.user
          );
        }

        const orderMatch = pathname.match(/^\/api\/restaurant\/orders\/([0-9a-f-]+)$/i);
        if (orderMatch && method === "PATCH") {
          return await updateRestaurantOrder(
            request, env, cors, auth.user, orderMatch[1]
          );
        }

        return json({ error: "Restaurant endpoint not found." }, 404, cors);
      }

      // HOTEL SETTINGS
      if (pathname === "/api/settings") {
        const auth = await moduleRouteAuth(request, env, cors);
        if (auth.error) return auth.error;

        if (method === "GET") return await getHotelSettings(request, env, cors, auth.user);
        if (method === "PATCH" || method === "POST") {
          return await updateHotelSettings(request, env, cors, auth.user);
        }

        return json({ error: "Method not allowed for hotel settings." }, 405, cors);
      }

      // NOTIFICATIONS
      if (pathname === "/api/notifications" || pathname.startsWith("/api/notifications/")) {
        const auth = await moduleRouteAuth(request, env, cors);
        if (auth.error) return auth.error;

        if (pathname === "/api/notifications") {
          if (method === "GET") return await listNotifications(request, env, cors, auth.user);
          if (method === "POST") return await createNotification(request, env, cors, auth.user);
          return json({ error: "Method not allowed for notifications." }, 405, cors);
        }

        const notificationMatch = pathname.match(
          /^\/api\/notifications\/([0-9a-f-]+)\/read$/i
        );
        if (notificationMatch && method === "PATCH") {
          return await markNotificationRead(
            request, env, cors, auth.user, notificationMatch[1]
          );
        }

        return json({ error: "Notification endpoint not found." }, 404, cors);
      }

      // CUSTOM HOTEL ROLES
      if (pathname === "/api/custom-roles") {
        const auth = await moduleRouteAuth(request, env, cors);
        if (auth.error) return auth.error;

        if (method === "GET") return await listCustomRoles(request, env, cors, auth.user);
        if (method === "POST") return await createCustomRole(request, env, cors, auth.user);
        return json({ error: "Method not allowed for custom roles." }, 405, cors);
      }

      // REPORTS AND ANALYTICS
      if (pathname === "/api/reports" && method === "GET") {
        const auth = await moduleRouteAuth(request, env, cors);
        if (auth.error) return auth.error;
        return await getHotelReports(request, env, cors, auth.user);
      }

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
            error: "Registration endpoint requires POST."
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

      // OWNER WELCOME EMAIL (call after a successful first login)
      if (pathname === "/api/welcome-email" && method === "POST") {
        const missing = missingEnvironment(env, [
          "SUPABASE_URL",
          "SUPABASE_ANON_KEY",
          "SUPABASE_SERVICE_ROLE_KEY"
        ]);

        if (missing.length) {
          return json({ error: "Welcome email service is not configured." }, 503, cors);
        }

        const auth = await requireUser(request, env, cors);
        if (auth.error) return auth.error;

        if (!env.RESEND_API_KEY || !env.RESEND_FROM_EMAIL) {
          return json({
            success: false,
            sent: 0,
            message: "Email delivery is not configured."
          }, 200, cors);
        }

        const result = await sendWelcomeEmailForUser(auth.user, env);
        return json({
          success: true,
          message: result.sent
            ? "Welcome email sent."
            : "No new welcome email was sent.",
          ...result
        }, 200, cors);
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

      // STAFF MANAGEMENT
      const isStaffRoute =
        pathname === "/api/staff" ||
        pathname.startsWith("/api/staff/");

      if (isStaffRoute) {
        const missing = missingEnvironment(env, [
          "SUPABASE_URL",
          "SUPABASE_ANON_KEY",
          "SUPABASE_SERVICE_ROLE_KEY"
        ]);

        if (missing.length) {
          return json({
            error: "Staff service is not configured."
          }, 503, cors);
        }

        const auth = await requireUser(request, env, cors);

        if (auth.error) return auth.error;

        if (pathname === "/api/staff") {
          if (method === "GET") {
            return await listHotelStaff(request, env, cors, auth.user);
          }

          if (method === "POST") {
            return await inviteHotelStaff(request, env, cors, auth.user);
          }

          return json({
            error: "Method not allowed for staff."
          }, 405, cors);
        }

        const staffMatch = pathname.match(
          /^\/api\/staff\/([0-9a-f-]+)$/i
        );

        if (staffMatch) {
          const membershipId = staffMatch[1];

          if (method === "PATCH") {
            return await updateHotelStaff(
              request, env, cors, auth.user, membershipId
            );
          }

          if (method === "DELETE") {
            return await revokeHotelStaff(
              request, env, cors, auth.user, membershipId
            );
          }
        }

        return json({
          error: "Staff endpoint not found."
        }, 404, cors);
      }

      // ROOMS AND CATEGORIES: AUTHENTICATION
      const isRoomRoute =
        pathname === "/api/rooms" ||
        pathname.startsWith("/api/rooms/") ||
        pathname === "/api/room-categories" ||
        pathname.startsWith("/api/room-categories/");

      if (isRoomRoute) {
        const missing = missingEnvironment(env, [
          "SUPABASE_URL",
          "SUPABASE_ANON_KEY",
          "SUPABASE_SERVICE_ROLE_KEY"
        ]);

        if (missing.length) {
          return json({
            error: "Rooms service is not configured."
          }, 503, cors);
        }

        const auth = await requireUser(request, env, cors);

        if (auth.error) return auth.error;

        const user = auth.user;

        // ROOM CATEGORIES
        if (pathname === "/api/room-categories") {
          if (method === "GET") {
            return await listRoomCategories(request, env, cors, user);
          }

          if (method === "POST") {
            return await createRoomCategory(request, env, cors, user);
          }

          return json({
            error: "Method not allowed for room categories."
          }, 405, cors);
        }

        const categoryMatch = pathname.match(
          /^\/api\/room-categories\/([0-9a-f-]+)$/i
        );

        if (categoryMatch) {
          const categoryId = categoryMatch[1];

          if (method === "PATCH") {
            return await updateRoomCategory(
              request, env, cors, user, categoryId
            );
          }

          if (method === "DELETE") {
            return await deleteRoomCategory(
              request, env, cors, user, categoryId
            );
          }

          return json({
            error: "Method not allowed for this category."
          }, 405, cors);
        }

        // ROOMS
        if (pathname === "/api/rooms") {
          if (method === "GET") {
            return await listRooms(request, env, cors, user);
          }

          if (method === "POST") {
            return await createRoom(request, env, cors, user);
          }

          return json({
            error: "Method not allowed for rooms."
          }, 405, cors);
        }

        const roomMatch = pathname.match(
          /^\/api\/rooms\/([0-9a-f-]+)$/
        );

        if (roomMatch) {
          const roomId = roomMatch[1];

          if (method === "PATCH") {
            return await updateRoom(
              request, env, cors, user, roomId
            );
          }

          if (method === "DELETE") {
            return await deleteRoom(
              request, env, cors, user, roomId
            );
          }

          return json({
            error: "Method not allowed for this room."
          }, 405, cors);
        }

        return json({
          error: "Rooms endpoint not found."
        }, 404, cors);
      }

      // FLUTTERWAVE WEBHOOK: public endpoint authenticated by verif-hash
      if (pathname === "/api/webhooks/flutterwave" && method === "POST") {
        return await flutterwaveWebhook(request, env, cors);
      }

      // LICENCE PAYMENT CONFIGURATION
      const isPaymentRoute =
        pathname.startsWith("/api/license-payment/") ||
        pathname.startsWith("/api/license-checkout/") ||
        pathname.startsWith("/api/admin/license-payments") ||
        pathname === "/api/webhooks/flutterwave";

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

      // CREATE FLUTTERWAVE CHECKOUT
      if (pathname === "/api/license-checkout/create" && method === "POST") {
        return await createLicenseCheckout(request, env, cors);
      }

      // VERIFY FLUTTERWAVE RETURN (SERVER-TO-SERVER VERIFICATION)
      if (pathname === "/api/license-checkout/verify" && method === "POST") {
        if (!env.FLW_SECRET_KEY) return json({ error: "Flutterwave is not configured." }, 503, cors);
        return await verifyLicenseCheckoutReturn(request, env, cors);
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

      // SUPER ADMIN CMS, EMAIL, ANNOUNCEMENTS AND AUDIT APIs
      if (pathname === "/api/admin/content") return await adminContent(request, env, cors);
      if (pathname === "/api/admin/email-templates") return await adminEmailTemplates(request, env, cors);
      if (pathname === "/api/admin/announcements") return await adminAnnouncements(request, env, cors);
      if (pathname === "/api/admin/audit" && method === "GET") return await adminAudit(request, env, cors);

      // SUPER ADMIN PLATFORM CONTROL CENTRE
      if (pathname.startsWith("/api/admin/") && ["/api/admin/overview", "/api/admin/hotels", "/api/admin/settings", "/api/admin/hotels/control"].includes(pathname)) {
        const missing = missingEnvironment(env, ["SUPABASE_URL", "SUPABASE_ANON_KEY", "SUPABASE_SERVICE_ROLE_KEY"]);
        if (missing.length) return json({ error: "Super Admin service is not configured." }, 503, cors);
        if (pathname === "/api/admin/overview" && method === "GET") return await adminOverview(request, env, cors);
        if (pathname === "/api/admin/hotels" && method === "GET") return await adminHotels(request, env, cors);
        if (pathname === "/api/admin/settings" && ["GET", "PUT"].includes(method)) return await adminSettings(request, env, cors);
        if (pathname === "/api/admin/hotels/control" && method === "POST") return await adminHotelControl(request, env, cors);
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

      // SUPER ADMIN: CLEAR CONFIRMED ABANDONED FLUTTERWAVE CHECKOUTS
      if (pathname === "/api/admin/license-payments/clear-abandoned" && method === "POST") {
        return await clearAbandonedFlutterwavePayments(request, env, cors);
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

      if (error instanceof SupabaseError) {
        if (error.code === "23505") {
          return json({
            error: "A record with these details already exists."
          }, 409, cors);
        }

        if (error.code === "23503") {
          return json({
            error: "This record is linked to other hotel records and cannot be removed."
          }, 409, cors);
        }

        if (error.code === "23514") {
          return json({
            error: "The supplied information does not meet the database validation rules."
          }, 400, cors);
        }

        if (error.code === "P0001") {
          const safeMessage = /active booking/i.test(error.message || "")
            ? "This room cannot be changed because it has an active booking."
            : /authorized platform payment service/i.test(error.message || "")
              ? "The payment update was blocked by the database payment-security policy. Apply the latest HOSPIQ payment migration and retry."
              : "The database rejected this operation because a business rule was not met.";
          return json({ error: safeMessage }, 409, cors);
        }
      }

      return json({
        error: "An unexpected backend error occurred. Please try again."
      }, 500, cors);
    }
  },

  async scheduled(controller, env, ctx) {
    ctx.waitUntil(runHospiqEmailAutomation(env));
  }
};
