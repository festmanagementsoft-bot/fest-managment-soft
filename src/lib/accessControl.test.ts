import test from "node:test";
import assert from "node:assert/strict";
import {
  canManageAdminsAndRequests,
  canModifyOrDeleteAdmin,
  canSwitchActiveFestival,
  isGoogleSignInUser,
  isPrimarySuperAdminEmail,
  isPrimarySuperAdminUser,
  isProtectedPrimaryAdminTarget,
  PRIMARY_SUPER_ADMIN_EMAIL,
} from "./accessControl";

const primaryUser = {
  uid: "uid-primary",
  email: PRIMARY_SUPER_ADMIN_EMAIL,
  emailVerified: true,
  providerData: [{ providerId: "google.com" }],
};

const secondarySuperAdminUser = {
  uid: "uid-secondary",
  email: "committee-super@gmail.com",
  emailVerified: true,
  providerData: [{ providerId: "google.com" }],
};

const bootstrapSecondaryUser = {
  uid: "uid-institution",
  email: "hidayathussibiyanmadarasayenmo@gmail.com",
  emailVerified: true,
  providerData: [{ providerId: "google.com" }],
};

const passwordProviderUser = {
  uid: "uid-password",
  email: PRIMARY_SUPER_ADMIN_EMAIL,
  emailVerified: true,
  providerData: [{ providerId: "password" }],
};

const unverifiedGoogleUser = {
  uid: "uid-unverified",
  email: PRIMARY_SUPER_ADMIN_EMAIL,
  emailVerified: false,
  providerData: [{ providerId: "google.com" }],
};

test("isGoogleSignInUser enforces verified Google accounts strictly", () => {
  assert.equal(isGoogleSignInUser(primaryUser), true);
  assert.equal(isGoogleSignInUser(secondarySuperAdminUser), true);
  assert.equal(isGoogleSignInUser(passwordProviderUser), false);
  assert.equal(isGoogleSignInUser(unverifiedGoogleUser), false);
  assert.equal(isGoogleSignInUser(null), false);
});

test("isPrimarySuperAdminUser identifies ONLY festmanagementsoft@gmail.com with verified Google login", () => {
  assert.equal(isPrimarySuperAdminEmail("FESTMANAGEMENTSOFT@GMAIL.COM "), true);
  assert.equal(isPrimarySuperAdminUser(primaryUser), true);
  assert.equal(isPrimarySuperAdminUser(secondarySuperAdminUser), false);
  assert.equal(isPrimarySuperAdminUser(bootstrapSecondaryUser), false);
  assert.equal(isPrimarySuperAdminUser(passwordProviderUser), false);
  assert.equal(isPrimarySuperAdminUser(unverifiedGoogleUser), false);
});

test("Only Primary Super Admin can see/change festival switcher or add/delete admins", () => {
  assert.equal(canSwitchActiveFestival(primaryUser), true);
  assert.equal(canSwitchActiveFestival(secondarySuperAdminUser), false);
  assert.equal(canSwitchActiveFestival(bootstrapSecondaryUser), false);

  assert.equal(canManageAdminsAndRequests(primaryUser), true);
  assert.equal(canManageAdminsAndRequests(secondarySuperAdminUser), false);
  assert.equal(canManageAdminsAndRequests(bootstrapSecondaryUser), false);
});

test("No new super admin or self-action can ever delete or demote Primary Super Admin", () => {
  const primaryRecord = {
    id: "uid-primary",
    uid: "uid-primary",
    email: PRIMARY_SUPER_ADMIN_EMAIL,
    role: "super_admin",
  };
  const regularAdminRecord = {
    id: "uid-helper",
    uid: "uid-helper",
    email: "helper@gmail.com",
    role: "admin",
  };

  assert.equal(isProtectedPrimaryAdminTarget(primaryRecord), true);
  assert.equal(isProtectedPrimaryAdminTarget(regularAdminRecord), false);

  // Secondary super admin cannot modify or delete either primary or regular admins
  assert.equal(canModifyOrDeleteAdmin(secondarySuperAdminUser, primaryRecord), false);
  assert.equal(canModifyOrDeleteAdmin(secondarySuperAdminUser, regularAdminRecord), false);

  // Primary super admin CAN manage regular/secondary admins, NEVER themselves/primary
  assert.equal(canModifyOrDeleteAdmin(primaryUser, regularAdminRecord), true);
  assert.equal(canModifyOrDeleteAdmin(primaryUser, primaryRecord), false);
});
