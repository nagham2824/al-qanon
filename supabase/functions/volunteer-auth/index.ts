import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";
import { finalizeVolunteerClaim, isAuthCreationConflict, validNewPassword } from "./claim-helpers.js";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const publishableKeys = JSON.parse(Deno.env.get("SUPABASE_PUBLISHABLE_KEYS") ?? "{}");
const secretKeys = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") ?? "{}");
const ANON = publishableKeys.default ?? Deno.env.get("SUPABASE_ANON_KEY")!;
const SECRET = secretKeys.default ?? Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const ADMIN_ID = "04a0788a-6043-4383-875e-8edd68c9adf3";
const ORIGINS = new Set(["https://aq-law.nl", "https://www.aq-law.nl", "https://nagham2824.github.io"]);

const cors = (origin: string | null) => ({
  "Access-Control-Allow-Origin": origin && ORIGINS.has(origin) ? origin : "https://aq-law.nl",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Vary": "Origin",
});
const json = (data: unknown, status = 200, origin: string | null = null) =>
  new Response(JSON.stringify(data), { status, headers: { ...cors(origin), "Content-Type": "application/json" } });
const admin = createClient(SUPABASE_URL, SECRET, { auth: { autoRefreshToken: false, persistSession: false } });
const publicAuth = () => createClient(SUPABASE_URL, ANON, { auth: { autoRefreshToken: false, persistSession: false } });

async function sha256(value: string) {
  const bytes = new TextEncoder().encode(value.trim().toUpperCase());
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, "0")).join("");
}
function randomCode() {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = crypto.getRandomValues(new Uint8Array(10));
  return "AQ-" + Array.from(bytes, b => alphabet[b % alphabet.length]).join("");
}
function randomTemporaryPassword() {
  const groups = ["ABCDEFGHJKLMNPQRSTUVWXYZ", "abcdefghijkmnopqrstuvwxyz", "23456789", "!@#$%*+-_"];
  const all = groups.join("");
  const bytes = crypto.getRandomValues(new Uint8Array(24));
  const chars = groups.map((group, i) => group[bytes[i] % group.length]);
  for (let i = groups.length; i < bytes.length; i++) chars.push(all[bytes[i] % all.length]);
  for (let i = chars.length - 1; i > 0; i--) {
    const j = bytes[i % bytes.length] % (i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join("");
}
function internalEmail(id: string) {
  return "vol-" + id.replaceAll("-", "") + "@members.aq-law.invalid";
}
async function identify(token: string) {
  if (!token) return null;
  const client = createClient(SUPABASE_URL, ANON, {
    auth: { autoRefreshToken: false, persistSession: false },
    global: { headers: { Authorization: "Bearer " + token } },
  });
  const { data, error } = await client.auth.getUser(token);
  return error ? null : data.user;
}
// A rich article is data, never raw HTML. Reject unsupported nodes and unsafe links
// server-side as well as in the editor. Legacy text continues to be stored as text.
function validRichContent(value: string): boolean {
  const prefix="AQ-RICH-V1\n";
  if(!value.startsWith(prefix))return true;
  const tags=new Set(["p","div","h2","h3","strong","em","u","ul","ol","li","blockquote","a","br","img"]);
  const safeUrl=(v:unknown,img=false)=>{if(typeof v!=="string"||!/^https:\/\//i.test(v))return false;try{const u=new URL(v);return u.protocol==="https:"&&!u.username&&!u.password&&(!img||(u.hostname==="aq-law.nl"&&!u.port))}catch{return false}};
  const walk=(nodes:unknown,depth=0):boolean=>Array.isArray(nodes)&&depth<=16&&nodes.every(n=>{
    if(typeof n==="string")return true;
    if(!n||typeof n!=="object"||!tags.has(n.t))return false;
    if(n.t==="br")return Object.keys(n).every(k=>k==="t");
    if(n.t==="img")return safeUrl(n.src,true)&&typeof n.alt==="string"&&!!n.alt.trim()&&n.alt.length<=200&&Object.keys(n).every(k=>["t","src","alt"].includes(k));
    return (n.t!=="a"||safeUrl(n.href))&&Object.keys(n).every(k=>["t","c",...(n.t==="a"?["href"]:[])].includes(k))&&walk(n.c,depth+1);
  });
  try {return value.length<=30000&&walk(JSON.parse(value.slice(prefix.length)))}catch{return false}
}
async function volunteerFor(userId: string) {
  const { data, error } = await admin.from("volunteers").select("*").eq("auth_user_id", userId).maybeSingle();
  if (error) throw error;
  return data;
}

async function consumeAuthAttempt(bucketKey: string, maxAttempts: number) {
  const { data, error } = await admin.rpc("consume_volunteer_auth_attempt", {
    p_bucket_key: bucketKey,
    p_max_attempts: maxAttempts,
    p_window_seconds: 900,
  });
  if (error) throw error;
  return data === true;
}

async function clearAuthAttempts(bucketKeys: string[]) {
  const { error } = await admin.rpc("clear_volunteer_auth_attempts", {
    p_bucket_keys: bucketKeys,
  });
  if (error) console.error("Could not clear volunteer auth rate-limit counters:", error);
}
Deno.serve(async (req: Request) => {
  const origin = req.headers.get("origin");
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors(origin) });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405, origin);
  try {
    const body = await req.json();
    const action = String(body.action ?? "");
    const authorization = req.headers.get("Authorization") ?? "";
    const token = authorization.startsWith("Bearer ") ? authorization.slice(7) : "";

    if (action === "claim" || action === "login") {
      const code = String(body.code ?? "").trim().toUpperCase();
      const password = String(body.password ?? "");
      if (!/^AQ-[A-HJ-NP-Z2-9]{10}$/.test(code)) {
        return json({ error: "رمز العضوية غير صالح." }, 400, origin);
      }
      if (password.length < 12 || password.length > 128) {
        return json({ error: "يجب أن تكون كلمة السر بين 12 و128 حرفاً." }, 400, origin);
      }
      if (action === "claim" && !validNewPassword(password)) {
        return json({ error: "عند تفعيل العضوية، يجب أن تتضمن كلمة السر حرفاً كبيراً وحرفاً صغيراً ورقماً ورمزاً." }, 400, origin);
      }
      const clientIp = req.headers.get("cf-connecting-ip") ?? "";
      if (!clientIp || clientIp.length > 64) {
        return json({ error: "تعذر التحقق من مصدر الاتصال. حاول مرة أخرى." }, 503, origin);
      }

      const hash = await sha256(code);
      const ipBucket = "volunteer-auth:ip:" + await sha256(clientIp);
      const codeBucket = "volunteer-auth:code:" + hash;

      if (!await consumeAuthAttempt(ipBucket, 20) || !await consumeAuthAttempt(codeBucket, 5)) {
        return json({ error: "محاولات كثيرة خلال وقت قصير. انتظر 15 دقيقة ثم حاول مجدداً." }, 429, origin);
      }

      const { data: volunteer, error } = await admin.from("volunteers").select("*").eq("member_code_hash", hash).maybeSingle();
      if (error) throw error;
      if (!volunteer || volunteer.status !== "active" && !(action === "claim" && volunteer.status === "invited")) {
        return json({ error: "تعذر التحقق من بيانات العضوية أو أن العضوية غير مفعّلة." }, 401, origin);
      }

      let authUserId = volunteer.auth_user_id;
      if (action === "claim") {
        if (authUserId || volunteer.status !== "invited") return json({ error: "تم تفعيل هذه العضوية مسبقاً. استخدم تسجيل الدخول." }, 409, origin);
        const { data: created, error: createError } = await admin.auth.admin.createUser({
          email: internalEmail(volunteer.id), password, email_confirm: true,
          user_metadata: { account_type: "volunteer" },
        });
        if (createError) {
          if (!isAuthCreationConflict(createError)) {
            return json({ error: "تعذر إنشاء الحساب. تحقق من كلمة السر وحاول مجدداً." }, 400, origin);
          }

          // A previous claim may have created the Auth identity but failed before linking it.
          // Recover only when the claimant proves ownership with that identity's password.
          const { data: previousSession, error: previousSignInError } = await publicAuth().auth.signInWithPassword({
            email: internalEmail(volunteer.id), password,
          });
          if (previousSignInError || !previousSession.session || !previousSession.user) {
            return json({ error: "توجد محاولة تفعيل سابقة لهذا الرمز. استخدم كلمة السر التي اخترتها سابقاً أو تواصل مع الإدارة." }, 409, origin);
          }

          authUserId = previousSession.user.id;
          const { data: recovered, error: recoveryError } = await admin.from("volunteers").update({
            auth_user_id: authUserId, status: "active", claimed_at: new Date().toISOString(), activated_at: new Date().toISOString(),
          }).eq("id", volunteer.id).is("auth_user_id", null).select("id").maybeSingle();
          if (recoveryError) throw recoveryError;

          if (!recovered) {
            const { data: current, error: currentError } = await admin.from("volunteers")
              .select("auth_user_id,status").eq("id", volunteer.id).maybeSingle();
            if (currentError) throw currentError;
            if (current?.status !== "active" || current.auth_user_id !== authUserId) {
              return json({ error: "تمت معالجة تفعيل هذه العضوية من طلب آخر. حدّثي الصفحة وحاولي تسجيل الدخول." }, 409, origin);
            }
          }
        } else {
          authUserId = created.user.id;
          const claimResult = await finalizeVolunteerClaim({
            volunteerId: volunteer.id,
            authUserId,
            updateVolunteer: async (volunteerId, userId) => {
              const { data, error } = await admin.from("volunteers").update({
                auth_user_id: userId, status: "active", claimed_at: new Date().toISOString(), activated_at: new Date().toISOString(),
              }).eq("id", volunteerId).is("auth_user_id", null).select("id").maybeSingle();
              return { data, error };
            },
            deleteAuthUser: async (userId) => {
              const { error } = await admin.auth.admin.deleteUser(userId);
              return { error };
            },
          });
          if (!claimResult.ok) {
            if (claimResult.cleanupError) console.error("Could not clean up unclaimed volunteer auth user:", claimResult.cleanupError);
            if (claimResult.updateError) throw claimResult.updateError;
            return json({ error: "تم تفعيل هذه العضوية من طلب آخر. استخدم تسجيل الدخول، أو تواصل مع الإدارة إذا تعذر ذلك." }, 409, origin);
          }
        }
        const claimResult = await finalizeVolunteerClaim({
          volunteerId: volunteer.id,
          authUserId,
          updateVolunteer: async (volunteerId, userId) => {
            const { data, error } = await admin.from("volunteers").update({
              auth_user_id: userId, status: "active", claimed_at: new Date().toISOString(), activated_at: new Date().toISOString(),
            }).eq("id", volunteerId).is("auth_user_id", null).select("id").maybeSingle();
            return { data, error };
          },
          deleteAuthUser: async (userId) => {
            const { error } = await admin.auth.admin.deleteUser(userId);
            return { error };
          },
        });
        if (!claimResult.ok) {
          if (claimResult.cleanupError) console.error("Could not clean up unclaimed volunteer auth user:", claimResult.cleanupError);
          if (claimResult.updateError) throw claimResult.updateError;
          return json({ error: "تم تفعيل هذه العضوية من طلب آخر. استخدم تسجيل الدخول، أو تواصل مع الإدارة إذا تعذر ذلك." }, 409, origin);
        }
      }

      const { data: signed, error: signError } = await publicAuth().auth.signInWithPassword({
        email: internalEmail(volunteer.id), password,
      });
      if (signError || !signed.session) {
        if (action === "claim" && authUserId) {
          await admin.from("volunteers").update({ auth_user_id: null, status: "invited", claimed_at: null, activated_at: null }).eq("id", volunteer.id);
          await admin.auth.admin.deleteUser(authUserId);
        }
        return json({ error: "تعذر تسجيل الدخول. تأكد من رقم العضوية وكلمة السر." }, 401, origin);
      }
      const now = new Date();
      const expires = new Date(now.getTime() + 24 * 60 * 60 * 1000);
      await admin.from("volunteers").update({
        last_login_at: now.toISOString(), session_started_at: now.toISOString(), session_expires_at: expires.toISOString(),
      }).eq("id", volunteer.id);
      await clearAuthAttempts([ipBucket, codeBucket]);
      return json({ session: signed.session, expiresAt: expires.toISOString(), displayName: volunteer.display_name, mustChangePassword: signed.user?.app_metadata?.must_change_password === true }, 200, origin);
    }

    if (action === "get_profile" || action === "update_profile") {
      const user = await identify(token);
      if (!user) return json({ error: "انتهت الجلسة. سجّل الدخول مجدداً." }, 401, origin);
      const volunteer = await volunteerFor(user.id);
      if (!volunteer || volunteer.status !== "active") return json({ error: "غير مصرح" }, 403, origin);
      if (volunteer.session_expires_at && new Date(volunteer.session_expires_at).getTime() <= Date.now()) {
        return json({ error: "انتهت الجلسة. سجّل الدخول مجدداً." }, 401, origin);
      }
      const langs = ["ar", "nl", "en", "tr"];
      // Existing identity and author attribution stay in their legacy fields. The
      // additive migration backfills versions once; changing preferences never moves text.
      const localizedProfile = (row: Record<string, unknown>, language: string) => {
        if (!(`profile_name_${language}` in row)) throw Error("Localized profiles migration required.");
        return {
          display_name: row[`profile_name_${language}`] ?? "",
          bio: row[`profile_bio_${language}`] ?? "",
          preferred_language: row.preferred_language ?? "ar",
          avatar_path: row.avatar_path ?? null,
          profile_language: language,
        };
      };
      // Older clients can still read and update the legacy profile. The updated client
      // always supplies an explicit profileLanguage; it never overwrites other versions.
      const language = body.profileLanguage === undefined ? null : String(body.profileLanguage);
      if (language !== null && !langs.includes(language)) return json({error:"Invalid profile language."},400,origin);
      if (action === "get_profile") {
        return json({ profile: language ? localizedProfile(volunteer, language) : {
          display_name: volunteer.display_name ?? "", bio: volunteer.bio ?? "",
          preferred_language: volunteer.preferred_language ?? "ar", avatar_path: volunteer.avatar_path ?? null,
        } }, 200, origin);
      }
      if (typeof body.displayName !== "string" || typeof body.bio !== "string") return json({error:"Invalid profile fields."},400,origin);
      const displayName = body.displayName.trim();
      const bio = body.bio.trim();
      const preferredLanguage = String(body.preferredLanguage ?? volunteer.preferred_language ?? "ar");
      const avatarPath = body.avatarPath === undefined ? volunteer.avatar_path : String(body.avatarPath);
      if ((!language && !displayName) || displayName.length > 100 || bio.length > 1000 || !langs.includes(preferredLanguage)) {
        return json({ error: "تحقق من الاسم والنبذة واللغة." }, 400, origin);
      }
      if (avatarPath && !new RegExp("^" + user.id.replaceAll("-", "\\-") + "/avatar\\.(png|jpg|webp)$").test(avatarPath)) {
        return json({ error: "مسار الصورة غير صالح." }, 400, origin);
      }
      const localizedFields = language ? { [`profile_name_${language}`]: displayName, [`profile_bio_${language}`]: bio } : {display_name:displayName,bio};
      const { data, error } = await admin.from("volunteers").update({
        ...localizedFields, preferred_language: preferredLanguage, avatar_path: avatarPath,
        profile_updated_at: new Date().toISOString(),
      }).eq("auth_user_id", user.id).eq("status","active").select("*").single();
      if (error) throw error;
      return json({ profile: language ? localizedProfile(data,language) : {
        display_name:data.display_name,bio:data.bio,preferred_language:data.preferred_language,avatar_path:data.avatar_path,
      } }, 200, origin);
    }

    if (action === "create_volunteer" || action === "set_volunteer_status" || action === "list_volunteers" || action === "reset_volunteer_password" || action === "reset_volunteer_code" || action === "delete_volunteer") {
      const user = await identify(token);
      if (!user || user.id !== ADMIN_ID) return json({ error: "غير مصرح" }, 403, origin);

      if (action === "create_volunteer") {
        const name = String(body.displayName ?? "").trim().slice(0, 100);
        if (!name) return json({ error: "أدخل اسم المتطوع." }, 400, origin);
        const code = randomCode();
        const { data, error } = await admin.from("volunteers").insert({
          member_code_hash: await sha256(code),
          member_code_hint: code.slice(-4),
          display_name: name,
          profile_name_ar: name.length <= 100 ? name : "",
          status: "invited",
          created_by: ADMIN_ID,
        }).select("id,display_name,status,created_at,member_code_hint").single();
        if (error) throw error;
        return json({ volunteer: data, memberCode: code }, 201, origin);
      }

      if (action === "set_volunteer_status") {
        const id = String(body.volunteerId ?? "");
        const status = String(body.status ?? "");
        if (!/^[0-9a-f-]{36}$/i.test(id) || !["active", "suspended"].includes(status)) return json({ error: "بيانات غير صالحة." }, 400, origin);
        const { data, error } = await admin.from("volunteers").update({ status }).eq("id", id).select("id,display_name,status,member_code_hint").single();
        if (error) throw error;
        return json({ volunteer: data }, 200, origin);
      }

      if (action === "reset_volunteer_code") {
        const id = String(body.volunteerId ?? "");
        if (!/^[0-9a-f-]{36}$/i.test(id)) return json({ error: "بيانات غير صالحة." }, 400, origin);
        const { data: volunteer, error: volunteerError } = await admin.from("volunteers")
          .select("id,display_name,status").eq("id", id).maybeSingle();
        if (volunteerError) throw volunteerError;
        if (!volunteer || volunteer.status !== "active") {
          return json({ error: "لا يمكن إصدار رمز جديد لهذه العضوية. تأكدي من أنها فعّالة." }, 400, origin);
        }
        const memberCode = randomCode();
        const { error: updateError } = await admin.from("volunteers").update({
          member_code_hash: await sha256(memberCode),
          member_code_hint: memberCode.slice(-4),
        }).eq("id", id);
        if (updateError) throw updateError;
        return json({ memberCode, volunteerName: volunteer.display_name }, 200, origin);
      }

      if (action === "delete_volunteer") {
        const id = String(body.volunteerId ?? "");
        if (!/^[0-9a-f-]{36}$/i.test(id)) return json({ error: "بيانات غير صالحة." }, 400, origin);
        const { data: volunteer, error: volunteerError } = await admin.from("volunteers")
          .select("id,display_name,status,auth_user_id").eq("id", id).maybeSingle();
        if (volunteerError) throw volunteerError;
        if (!volunteer) return json({ error: "العضوية غير موجودة." }, 404, origin);
        const { error: suspendError } = await admin.from("volunteers")
          .update({ status: "suspended" }).eq("id", id);
        if (suspendError) throw suspendError;
        if (volunteer.auth_user_id) {
          const { error: authDeleteError } = await admin.auth.admin.deleteUser(volunteer.auth_user_id);
          if (authDeleteError) return json({ error: "تم إيقاف العضوية، لكن تعذر حذف حساب الدخول. حاول الحذف مرة أخرى." }, 502, origin);
        }
        const { error: rowDeleteError } = await admin.from("volunteers").delete().eq("id", id);
        if (rowDeleteError) {
          console.error("Volunteer auth user deleted; membership row deletion failed:", rowDeleteError);
          return json({ error: "تم إبطال حساب الدخول، لكن تعذر حذف سجل العضوية. أعد المحاولة أو راجع الدعم." }, 502, origin);
        }
        return json({ success: true, deletedVolunteerName: volunteer.display_name }, 200, origin);
      }

      if (action === "reset_volunteer_password") {
        const id = String(body.volunteerId ?? "");
        if (!/^[0-9a-f-]{36}$/i.test(id)) return json({ error: "بيانات غير صالحة." }, 400, origin);
        const { data: volunteer, error: volunteerError } = await admin.from("volunteers")
          .select("id,display_name,status,auth_user_id").eq("id", id).maybeSingle();
        if (volunteerError) throw volunteerError;
        if (!volunteer || volunteer.status !== "active" || !volunteer.auth_user_id) {
          return json({ error: "لا يمكن إعادة تعيين كلمة مرور هذه العضوية." }, 400, origin);
        }
        const { data: authRecord, error: authError } = await admin.auth.admin.getUserById(volunteer.auth_user_id);
        if (authError || !authRecord?.user) throw authError ?? new Error("Volunteer auth user not found");
        const temporaryPassword = randomTemporaryPassword();
        const appMetadata = authRecord.user.app_metadata ?? {};
        const { error: updateError } = await admin.auth.admin.updateUserById(volunteer.auth_user_id, {
          password: temporaryPassword,
          app_metadata: { ...appMetadata, must_change_password: true },
        });
        if (updateError) throw updateError;
        return json({ temporaryPassword, volunteerName: volunteer.display_name }, 200, origin);
      }

      const { data, error } = await admin.from("volunteers")
        .select("id,display_name,status,created_at,activated_at,last_login_at,member_code_hint")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return json({ volunteers: data }, 200, origin);
    }

    if (action === "change_volunteer_password") {
      const user = await identify(token);
      if (!user) return json({ error: "انتهت جلسة الدخول. سجّل الدخول مجدداً." }, 401, origin);
      const volunteer = await volunteerFor(user.id);
      if (!volunteer || volunteer.status !== "active") return json({ error: "العضوية غير نشطة." }, 403, origin);
      if (user.app_metadata?.must_change_password !== true) return json({ error: "لا يوجد تغيير كلمة مرور مطلوب لهذا الحساب." }, 403, origin);
      const password = String(body.password ?? "");
      if (!validNewPassword(password)) return json({ error: "يجب أن تتضمن كلمة المرور 12 حرفاً على الأقل، وحرفاً كبيراً وصغيراً ورقماً ورمزاً." }, 400, origin);
      const { data: authRecord, error: authError } = await admin.auth.admin.getUserById(user.id);
      if (authError || !authRecord?.user || authRecord.user.app_metadata?.must_change_password !== true) return json({ error: "تعذر التحقق من طلب تغيير كلمة المرور." }, 403, origin);
      const appMetadata = authRecord.user.app_metadata ?? {};
      const { error: updateError } = await admin.auth.admin.updateUserById(user.id, {
        password,
        app_metadata: { ...appMetadata, must_change_password: false },
      });
      if (updateError) throw updateError;
      return json({ success: true }, 200, origin);
    }

    if (action === "resolve_article_removal") {
      const user = await identify(token);
      if (!user || user.id !== ADMIN_ID) return json({error:"Not authorized."},403,origin);
      const articleId = body.article_id;
      if (!Number.isSafeInteger(articleId) || articleId <= 0 || typeof body.approve !== "boolean") return json({error:"Invalid request."},400,origin);
      const {data,error} = await admin.rpc("aq_resolve_article_removal", {p_id:articleId,p_approve:body.approve});
      if (error) throw error;
      if (data !== true) return json({error:"Request no longer available."},409,origin);
      return json({success:true},200,origin);
    }

    if (["submit_article","resubmit_article","list_articles","withdraw_article","request_article_removal"].includes(action)) {
      const user = await identify(token);
      if (!user) return json({ error: "انتهت جلسة الدخول. سجّل الدخول مجدداً." }, 401, origin);
      if (user.app_metadata?.must_change_password === true) return json({ error: "يجب تغيير كلمة المرور المؤقتة قبل الوصول إلى المقالات." }, 403, origin);
      const volunteer = await volunteerFor(user.id);
      if (!volunteer || volunteer.status !== "active" || !volunteer.session_expires_at || new Date(volunteer.session_expires_at).getTime() < Date.now()) {
        return json({ error: "انتهت الجلسة أو أن العضوية موقوفة. سجّل الدخول مجدداً." }, 401, origin);
      }
      if (action === "list_articles") {
        const status = body.status ?? "all";
        const page = body.page ?? 0;
        if (!["all","published","rejected","pending_review","withdrawn"].includes(status) ||
            !Number.isSafeInteger(page) || page < 0 || page > Math.floor(Number.MAX_SAFE_INTEGER / 25) - 1) {
          return json({ error: "Invalid article filter or page." }, 400, origin);
        }
        const pageSize = 25;
        const offset = page * pageSize;
        let query = admin.from("articles")
          .select("id,title,subtitle,content,category,language,status,rejection_reason,source_url,source_urls,legal_area,legal_branch,legal_subject,updated_at,author_credentials")
          .eq("volunteer_id", volunteer.id)
          .order("id", { ascending: false })
          .range(offset, offset + pageSize);
        if (status !== "all") query = query.eq("status", status);
        const { data, error } = await query;
        if (error) throw error;
        const rows = data.slice(0,pageSize);
        let requests: {article_id:number,status:string}[] = [];
        if (rows.length) {
          const {data:result,error:requestError} = await admin.from("article_removal_requests").select("article_id,status").in("article_id",rows.map(row=>row.id));
          if(requestError) throw requestError;
          requests = result || [];
        }
        return json({ articles: rows.map(row=>({...row,removal_request:requests.find(request=>String(request.article_id)===String(row.id))?.status||null})), hasMore: data.length > pageSize }, 200, origin);
      }

      if (action === "withdraw_article" || action === "request_article_removal") {
        const articleId = body.article_id;
        if (!Number.isSafeInteger(articleId) || articleId <= 0) return json({error:"Invalid article."},400,origin);
        if(action === "withdraw_article") {
          const {data,error} = await admin.from("articles").update({status:"withdrawn",rejection_reason:null,updated_at:new Date().toISOString()})
            .eq("id",articleId).eq("volunteer_id",volunteer.id).eq("status","pending_review").select("id").maybeSingle();
          if(error) throw error;
          if(!data) return json({error:"Article no longer available for withdrawal."},409,origin);
        } else {
          const {data,error} = await admin.rpc("aq_request_article_removal",{p_id:articleId,p_owner:volunteer.id});
          if(error) throw error;
          if(data !== true) return json({error:"Article not available for a removal request."},409,origin);
        }
        return json({success:true},200,origin);
      }

      const title = String(body.title ?? "").trim();
      const content = String(body.content ?? "");
      const subtitle = String(body.subtitle ?? "");
      // Explicitly supplied public author line; no private profile fields are copied.
      if (body.author_credentials != null && typeof body.author_credentials !== "string") return json({error:"Invalid author credentials."},400,origin);
      const credentials = typeof body.author_credentials === "string" ? body.author_credentials.trim().replace(/\s+/g," ") : null;
      if (credentials && credentials.length > 180) return json({error:"Author credentials exceed 180 characters."},400,origin);

      const sourceUrls = body.source_urls ?? [];
      const validUrl = (v: unknown) => { if(typeof v !== "string" || v.length > 1000) return false; try {return new URL(v).protocol === "https:";} catch {return false;} };
      if(!Array.isArray(sourceUrls) || sourceUrls.length>12 || sourceUrls.some(v=>!validUrl(v))) return json({error:"Invalid source links."},400,origin);
      const taxonomyValue = (v: unknown) => v == null || v === "all" ? null : typeof v === "string" && /^[a-z0-9-]{1,80}$/.test(v) ? v : undefined;
      const legal_area = taxonomyValue(body.legal_area), legal_branch=taxonomyValue(body.legal_branch), legal_subject=taxonomyValue(body.legal_subject);
      if(legal_area === undefined || legal_branch === undefined || legal_subject === undefined || (legal_area && !["public-law","private-law","undocumented"].includes(legal_area))) return json({error:"Invalid legal classification."},400,origin);
      const category = String(body.category ?? "general");
      const language = String(body.language ?? "ar");
      const sourceUrl = String(body.source_url ?? "").trim();
      const allowedCategories = ["public-law","private-law","student","refugee","resident","general","undocumented"];
      if (!title || title.length > 180 || !content.trim() || content.length > 30000 || !validRichContent(content) || subtitle.length > 180 || (sourceUrl && !validUrl(sourceUrl)) || !allowedCategories.includes(category) || !["ar","nl","tr","en"].includes(language) || sourceUrl.length > 1000) {
        return json({ error: "راجع بيانات المقال؛ هناك حقل ناقص أو يتجاوز الحد المسموح." }, 400, origin);
      }
      const fields = { title, subtitle, content, category, language, ...(Object.hasOwn(body,"author_credentials")?{author_credentials:credentials||null}:{}), source_url: sourceUrl || null,
        source_urls: sourceUrls, legal_area, legal_branch, legal_subject, author_name: volunteer.display_name,
        status: "pending_review", rejection_reason:null, updated_at: new Date().toISOString() };
      if (action === "resubmit_article") {
        const articleId = Number(body.article_id);
        if (!Number.isSafeInteger(articleId) || articleId <= 0) return json({error:"Invalid article."},400,origin);
        // Ownership and rejected/withdrawn state must match at the moment of write; published articles are never edited.
        const {data,error} = await admin.from("articles").update(fields)
          .eq("id",articleId).eq("volunteer_id",volunteer.id).in("status",["rejected","withdrawn"])
          .select("id,title,status,created_at").maybeSingle();
        if(error) throw error;
        if(!data) return json({error:"Article unavailable for resubmission."},409,origin);
        return json({article:data},200,origin);
      }
      const { data, error } = await admin.from("articles").insert({...fields, volunteer_id: volunteer.id})
        .select("id,title,status,created_at").single();
      if (error) throw error;
      return json({ article: data }, 201, origin);
    }

    return json({ error: "إجراء غير معروف." }, 400, origin);
  } catch (error) {
    console.error("volunteer-auth error", error);
    return json({ error: "حدث خطأ غير متوقع. حاول مرة أخرى." }, 500, origin);
  }
});
