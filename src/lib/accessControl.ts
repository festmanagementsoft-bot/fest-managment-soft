export const PRIMARY_SUPER_ADMIN_EMAIL = "festmanagementsoft@gmail.com";

export interface AuthUserLike {
  uid?: string | null;
  email?: string | null;
  emailVerified?: boolean | null;
  providerData?: Array<{ providerId?: string | null } | null> | null;
  providerId?: string | null;
}

export interface AdminRecordLike {
  id?: string | null;
  uid?: string | null;
  email?: string | null;
  role?: string | null;
}

export function normalizeEmail(email: string | null | undefined): string {
  return String(email || "").trim().toLowerCase();
}

export function isPrimarySuperAdminEmail(
  email: string | null | undefined,
): boolean {
  return normalizeEmail(email) === PRIMARY_SUPER_ADMIN_EMAIL;
}

export function isGoogleSignInUser(
  user: AuthUserLike | null | undefined,
): boolean {
  if (!user || user.emailVerified !== true) return false;
  if (!normalizeEmail(user.email)) return false;

  const hasGoogleProviderData = Array.isArray(user.providerData)
    ? user.providerData.some((item) => item?.providerId === "google.com")
    : false;

  if (hasGoogleProviderData) return true;
  return user.providerId === "google.com";
}

export function isPrimarySuperAdminUser(
  user: AuthUserLike | null | undefined,
): boolean {
  return isGoogleSignInUser(user) && isPrimarySuperAdminEmail(user?.email);
}

export function canSwitchActiveFestival(
  user: AuthUserLike | null | undefined,
): boolean {
  return isPrimarySuperAdminUser(user);
}

export function canManageAdminsAndRequests(
  user: AuthUserLike | null | undefined,
): boolean {
  return isPrimarySuperAdminUser(user);
}

export function isProtectedPrimaryAdminTarget(
  target: AdminRecordLike | string | null | undefined,
): boolean {
  const email = typeof target === "string" ? target : target?.email;
  return isPrimarySuperAdminEmail(email);
}

export function canModifyOrDeleteAdmin(
  actor: AuthUserLike | null | undefined,
  target: AdminRecordLike | null | undefined,
): boolean {
  if (!canManageAdminsAndRequests(actor)) return false;
  if (!target) return false;
  if (isProtectedPrimaryAdminTarget(target)) return false;
  const targetUid = String(target.uid || target.id || "").trim();
  const actorUid = String(actor?.uid || "").trim();
  if (!targetUid || targetUid === actorUid) return false;
  return true;
}
