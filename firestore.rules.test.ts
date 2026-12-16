// Reference security rules test suite verifying Dirty Dozen payloads
// Intended for Firebase Rules Unit Testing / Emulator verification.

export const DIRTY_DOZEN_CASES = [
  { id: 1, name: "Unauthenticated Settings Tamper", path: "/settings/institution", op: "update", expected: "PERMISSION_DENIED" },
  { id: 2, name: "Email Spoof Without Verification", path: "/teams/t1", op: "create", expected: "PERMISSION_DENIED" },
  { id: 3, name: "Self-Promotion to Admin", path: "/admins/attacker_uid", op: "create", expected: "PERMISSION_DENIED" },
  { id: 4, name: "Standard Admin Modifying Admins", path: "/admins/other_uid", op: "delete", expected: "PERMISSION_DENIED" },
  { id: 5, name: "Primary Super Admin Deletion Attempt", path: "/admins/primary_uid", op: "delete", expected: "PERMISSION_DENIED" },
  { id: 6, name: "Admin Request Self-Approval", path: "/adminRequests/requester_uid", op: "create", expected: "PERMISSION_DENIED" },
  { id: 7, name: "Shadow Field Injection", path: "/teams/t1", op: "create", expected: "PERMISSION_DENIED" },
  { id: 8, name: "Unpublished Result Scraping", path: "/results", op: "list", expected: "PERMISSION_DENIED" },
  { id: 9, name: "Student PII Leak", path: "/students", op: "list", expected: "PERMISSION_DENIED" },
  { id: 10, name: "Finance Ledger Unauthorized Read", path: "/financeRecords", op: "list", expected: "PERMISSION_DENIED" },
  { id: 11, name: "ID Poisoning", path: "/teams/invalid!!id", op: "create", expected: "PERMISSION_DENIED" },
  { id: 12, name: "Immutable Timestamp Backdating", path: "/financeRecords/f1", op: "create", expected: "PERMISSION_DENIED" },
  { id: 13, name: "Unauthenticated Logo Injection", path: "/logos/l1", op: "create", expected: "PERMISSION_DENIED" },
  { id: 14, name: "SVG Script Vector in Logo", path: "/logos/l1", op: "update", expected: "PERMISSION_DENIED" },
];
