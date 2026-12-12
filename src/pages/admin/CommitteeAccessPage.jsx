import { useCallback, useEffect, useState } from "react";
import {
  CheckCircle2,
  Crown,
  Inbox,
  Lock,
  Plus,
  ShieldCheck,
  Trash2,
  XCircle,
} from "lucide-react";
import { LiquidGlassPanel } from "../../components/LiquidGlass.jsx";
import {
  approveAdminRequest,
  deleteAdmin,
  deleteAdminRequest,
  listAdmins,
  rejectAdminRequest,
  saveAdmin,
  subscribeAdminRequests,
  updateAdminRole,
} from "../../lib/festivalService.js";
import { PRIMARY_ADMIN_EMAIL } from "../../lib/firebase.js";
import { useAuth } from "../../lib/authContext.jsx";

const EMPTY_ADMIN = {
  uid: "",
  email: "",
  displayName: "",
  role: "admin",
};

function formatRequestTime(ts) {
  if (!ts?.toDate) return "Just now";
  try {
    return ts.toDate().toLocaleString([], {
      dateStyle: "medium",
      timeStyle: "short",
    });
  } catch {
    return "Recently";
  }
}

export default function CommitteeAccessPage() {
  const { user, isSuperAdmin } = useAuth();
  const [admins, setAdmins] = useState([]);
  const [requests, setRequests] = useState([]);
  const [form, setForm] = useState(EMPTY_ADMIN);
  const [busyUid, setBusyUid] = useState("");
  const [statusMsg, setStatusMsg] = useState("");
  const [errorMsg, setErrorMsg] = useState("");

  const loadAdmins = useCallback(async () => {
    if (!isSuperAdmin) return;
    try {
      const rows = await listAdmins();
      setAdmins(rows);
    } catch (err) {
      setErrorMsg(err?.message || "Failed to load administrators.");
    }
  }, [isSuperAdmin]);

  useEffect(() => {
    if (!isSuperAdmin) return undefined;
    loadAdmins();
    return subscribeAdminRequests(setRequests, 50);
  }, [isSuperAdmin, loadAdmins]);

  if (!isSuperAdmin) {
    return (
      <LiquidGlassPanel className="rounded-3xl p-8 max-w-xl mx-auto text-center space-y-3">
        <div className="mx-auto inline-flex h-12 w-12 items-center justify-center rounded-2xl liquid-glass-input text-[var(--color-sky-700)]">
          <Lock className="h-5 w-5" />
        </div>
        <h2 className="font-display text-2xl font-bold text-[var(--color-sky-950)]">
          Super Admin Restricted
        </h2>
        <p className="text-sm text-[var(--color-ink-soft)] leading-relaxed">
          Your Admin account has full access to manage teams, students,
          programs, schedules, marks, results, finance, and institution settings.
          Only Super Admins can review access requests, add admins, or remove
          administrators.
        </p>
      </LiquidGlassPanel>
    );
  }

  const handleSubmit = async (e) => {
    e.preventDefault();
    setStatusMsg("");
    setErrorMsg("");
    try {
      await saveAdmin(form);
      setForm(EMPTY_ADMIN);
      setStatusMsg(
        `${form.role === "super_admin" ? "Super Admin" : "Admin"} added successfully.`,
      );
      await loadAdmins();
    } catch (err) {
      setErrorMsg(err?.message || "Could not add administrator.");
    }
  };

  const handleApprove = async (req, role) => {
    setBusyUid(req.id);
    setStatusMsg("");
    setErrorMsg("");
    try {
      await approveAdminRequest(req, role);
      setStatusMsg(
        role === "super_admin"
          ? `${req.email} approved and promoted to Super Admin.`
          : `${req.email} approved as Admin (full festival access, cannot manage Super Admins).`,
      );
      await loadAdmins();
    } catch (err) {
      setErrorMsg(err?.message || "Failed to approve request.");
    } finally {
      setBusyUid("");
    }
  };

  const handleReject = async (req) => {
    setBusyUid(req.id);
    setStatusMsg("");
    setErrorMsg("");
    try {
      await rejectAdminRequest(req);
      setStatusMsg(`Declined admin request from ${req.email}.`);
    } catch (err) {
      setErrorMsg(err?.message || "Failed to reject request.");
    } finally {
      setBusyUid("");
    }
  };

  const handleDeleteRequest = async (req) => {
    setBusyUid(req.id);
    setStatusMsg("");
    setErrorMsg("");
    try {
      await deleteAdminRequest(req.id);
      setStatusMsg(`Removed request message from ${req.email}.`);
    } catch (err) {
      setErrorMsg(err?.message || "Failed to remove request message.");
    } finally {
      setBusyUid("");
    }
  };

  const handleToggleRole = async (adm) => {
    const nextRole = adm.role === "super_admin" ? "admin" : "super_admin";
    setBusyUid(adm.id);
    setStatusMsg("");
    setErrorMsg("");
    try {
      await updateAdminRole(adm.id, nextRole, adm.displayName || "");
      setStatusMsg(
        nextRole === "super_admin"
          ? `${adm.email} promoted to Super Admin.`
          : `${adm.email} set to standard Admin.`,
      );
      await loadAdmins();
    } catch (err) {
      setErrorMsg(err?.message || "Could not update administrator role.");
    } finally {
      setBusyUid("");
    }
  };

  const pendingCount = requests.filter((r) => r.status === "pending").length;

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-2xl font-bold text-[var(--color-sky-950)]">
          Super Admin Access &amp; Requests
        </h2>
        <p className="text-xs text-[var(--color-ink-soft)] mt-1">
          Review incoming Google account requests, approve Admins or promote
          them to Super Admin. Primary Super Admin:{" "}
          <span className="font-mono">{PRIMARY_ADMIN_EMAIL}</span>
        </p>
      </div>

      {statusMsg && (
        <div className="rounded-xl border border-sky-400/50 bg-sky-100/80 dark:bg-sky-900/35 px-4 py-2.5 text-xs font-semibold text-[var(--color-sky-950)]">
          {statusMsg}
        </div>
      )}

      {errorMsg && (
        <div
          role="alert"
          className="rounded-xl border border-[var(--color-rose-500)]/40 bg-[var(--color-rose-100)] px-4 py-2.5 text-xs font-semibold text-[var(--color-rose-700)]"
        >
          {errorMsg}
        </div>
      )}

      {/* INCOMING ACCESS REQUEST MESSAGES */}
      <LiquidGlassPanel as="section" className="rounded-3xl overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--color-line)] px-5 py-4">
          <div className="flex items-center gap-2">
            <Inbox className="h-4 w-4 text-[var(--color-sky-700)]" />
            <h3 className="text-sm font-bold">
              Admin Access Requests ({requests.length})
            </h3>
          </div>
          {pendingCount > 0 && (
            <span className="font-mono text-xs font-semibold text-amber-600 dark:text-amber-300 tabular-nums">
              {pendingCount} Pending Review
            </span>
          )}
        </div>

        {requests.length === 0 ? (
          <div className="p-6 text-center text-xs text-[var(--color-ink-soft)]">
            No incoming admin access requests yet. Requests submitted via{" "}
            <span className="font-mono">/authorized-by-me/pages/admin</span>{" "}
            appear here immediately.
          </div>
        ) : (
          <div className="divide-y divide-[var(--color-line)]">
            {requests.map((req) => {
              const isBusy = busyUid === req.id;
              const isPending = req.status === "pending";
              const isApproved = req.status === "approved";
              const isPromotedSuper = req.assignedRole === "super_admin";

              return (
                <div
                  key={req.id}
                  className="p-5 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between"
                >
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="font-semibold text-sm text-[var(--color-sky-950)]">
                        {req.displayName || "Google User"}
                      </span>
                      <span aria-hidden="true" className="opacity-40">
                        ·
                      </span>
                      <span className="font-mono text-[var(--color-sky-700)]">
                        {req.email}
                      </span>
                      <span aria-hidden="true" className="opacity-40">
                        ·
                      </span>
                      <span className="text-[11px] text-[var(--color-ink-soft)]">
                        {formatRequestTime(req.updatedAt || req.createdAt)}
                      </span>
                    </div>

                    <p className="text-xs leading-relaxed text-[var(--color-ink)]">
                      {req.message || "Requesting admin console access."}
                    </p>

                    <div className="flex flex-wrap items-center gap-2 text-[11px] text-[var(--color-ink-soft)]">
                      <span className="font-mono">UID: {req.uid || req.id}</span>
                      <span aria-hidden="true">·</span>
                      <span
                        className={`font-semibold ${
                          isPending
                            ? "text-amber-600 dark:text-amber-300"
                            : isApproved
                              ? "text-[var(--color-sky-700)]"
                              : "text-[var(--color-rose-700)]"
                        }`}
                      >
                        {isPending
                          ? "Pending"
                          : isApproved
                            ? isPromotedSuper
                              ? "Approved · Super Admin"
                              : "Approved · Admin"
                            : "Rejected"}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {(!isApproved || isPromotedSuper) && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleApprove(req, "admin")}
                        className="inline-flex items-center gap-1.5 rounded-xl liquid-glass-pill-active px-3.5 py-2 text-xs font-semibold hover:brightness-105 disabled:opacity-60 whitespace-nowrap"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        <span>Accept as Admin</span>
                      </button>
                    )}

                    {!isPromotedSuper && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleApprove(req, "super_admin")}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-amber-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-amber-700 dark:bg-amber-400 dark:text-slate-950 dark:hover:bg-amber-300 disabled:opacity-60 whitespace-nowrap"
                      >
                        <Crown className="h-3.5 w-3.5" />
                        <span>Make Super Admin</span>
                      </button>
                    )}

                    {req.status !== "rejected" && !isApproved && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleReject(req)}
                        className="inline-flex items-center gap-1.5 rounded-xl liquid-glass-input px-3.5 py-2 text-xs font-semibold text-[var(--color-rose-700)] hover:border-[var(--color-rose-500)] disabled:opacity-60 whitespace-nowrap"
                      >
                        <XCircle className="h-3.5 w-3.5" />
                        <span>Reject</span>
                      </button>
                    )}

                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleDeleteRequest(req)}
                      aria-label={`Delete request from ${req.email}`}
                      className="rounded-lg p-2 text-[var(--color-rose-700)] hover:bg-[var(--color-rose-100)] disabled:opacity-60"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </LiquidGlassPanel>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <LiquidGlassPanel
          as="form"
          onSubmit={handleSubmit}
          className="lg:col-span-4 rounded-3xl p-5 space-y-3.5 self-start"
        >
          <h3 className="text-sm font-bold flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-[var(--color-sky-700)]" />
            <span>Add Administrator Manually</span>
          </h3>

          <div>
            <label className="block text-xs font-semibold text-[var(--color-ink-soft)]">
              Firebase User UID
            </label>
            <input
              required
              value={form.uid}
              onChange={(e) => setForm({ ...form, uid: e.target.value })}
              placeholder="Firebase Auth UID"
              className="mt-1 w-full rounded-xl liquid-glass-input px-3 py-2 text-xs font-mono"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[var(--color-ink-soft)]">
              Google Email
            </label>
            <input
              type="email"
              required
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              placeholder="admin@gmail.com"
              className="mt-1 w-full rounded-xl liquid-glass-input px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[var(--color-ink-soft)]">
              Display Name
            </label>
            <input
              value={form.displayName}
              onChange={(e) =>
                setForm({ ...form, displayName: e.target.value })
              }
              placeholder="Principal / Convener"
              className="mt-1 w-full rounded-xl liquid-glass-input px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[var(--color-ink-soft)]">
              Permission Level
            </label>
            <select
              value={form.role}
              onChange={(e) => setForm({ ...form, role: e.target.value })}
              className="mt-1 w-full rounded-xl liquid-glass-input px-3 py-2 text-xs font-semibold"
            >
              <option value="admin">
                Admin (All festival controls, cannot manage admins)
              </option>
              <option value="super_admin">
                Super Admin (Full access + manage admins &amp; requests)
              </option>
            </select>
          </div>

          <button
            type="submit"
            className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl liquid-glass-pill-active px-4 py-2.5 text-xs font-semibold hover:brightness-105 whitespace-nowrap"
          >
            <Plus className="h-4 w-4" />
            <span>Grant Access</span>
          </button>
        </LiquidGlassPanel>

        <LiquidGlassPanel className="lg:col-span-8 rounded-3xl overflow-hidden self-start">
          <div className="border-b border-[var(--color-line)] px-5 py-3.5">
            <h3 className="text-sm font-bold">
              Authorized Administrators ({admins.length + 1})
            </h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[var(--color-line)] text-xs text-[var(--color-ink-soft)]">
                <tr>
                  <th className="px-4 py-2.5">Account</th>
                  <th className="px-4 py-2.5">UID</th>
                  <th className="px-4 py-2.5">Role</th>
                  <th className="px-4 py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--color-line)]">
                <tr>
                  <td className="px-4 py-3">
                    <p className="font-semibold">Primary Super Admin</p>
                    <p className="font-mono text-xs text-[var(--color-ink-soft)]">
                      {PRIMARY_ADMIN_EMAIL}
                    </p>
                  </td>
                  <td className="px-4 py-3 font-mono text-xs text-[var(--color-ink-soft)]">
                    Built-in Owner
                  </td>
                  <td className="px-4 py-3 text-xs font-semibold text-amber-600 dark:text-amber-300">
                    Super Admin
                  </td>
                  <td className="px-4 py-3 text-right text-xs text-[var(--color-ink-soft)]">
                    Protected
                  </td>
                </tr>

                {admins.map((adm) => {
                  const isPrimaryEmail =
                    (adm.email || "").toLowerCase() === PRIMARY_ADMIN_EMAIL;
                  const isSelf = adm.id === user?.uid;
                  const isSuper = adm.role === "super_admin";
                  const isBusy = busyUid === adm.id;

                  return (
                    <tr key={adm.id}>
                      <td className="px-4 py-3">
                        <p className="font-medium">
                          {adm.displayName || (isSuper ? "Super Admin" : "Admin")}
                        </p>
                        <p className="font-mono text-xs text-[var(--color-ink-soft)]">
                          {adm.email}
                        </p>
                      </td>
                      <td className="px-4 py-3 font-mono text-xs text-[var(--color-ink-soft)]">
                        {adm.uid || adm.id}
                      </td>
                      <td className="px-4 py-3 text-xs font-semibold">
                        <span
                          className={
                            isSuper
                              ? "text-amber-600 dark:text-amber-300"
                              : "text-[var(--color-sky-700)]"
                          }
                        >
                          {isSuper ? "Super Admin" : "Admin"}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        {!isSelf && !isPrimaryEmail ? (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleToggleRole(adm)}
                              className="inline-flex items-center gap-1 rounded-xl liquid-glass-input px-2.5 py-1 text-[11px] font-semibold text-[var(--color-sky-700)] hover:border-[var(--color-sky-700)] whitespace-nowrap"
                            >
                              <Crown className="h-3 w-3" />
                              <span>
                                {isSuper ? "Set Admin" : "Make Super Admin"}
                              </span>
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={async () => {
                                setBusyUid(adm.id);
                                setStatusMsg("");
                                setErrorMsg("");
                                try {
                                  await deleteAdmin(adm.id);
                                  setStatusMsg(`Removed administrator ${adm.email}.`);
                                  await loadAdmins();
                                } catch (err) {
                                  setErrorMsg(
                                    err?.message ||
                                      "Could not revoke administrator access.",
                                  );
                                } finally {
                                  setBusyUid("");
                                }
                              }}
                              aria-label={`Revoke ${adm.email}`}
                              className="rounded-lg p-1.5 text-[var(--color-rose-700)] hover:bg-[var(--color-rose-100)] disabled:opacity-60"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        ) : (
                          <span className="text-xs text-[var(--color-ink-soft)]">
                            {isPrimaryEmail ? "Protected" : "Current"}
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </LiquidGlassPanel>
      </div>
    </div>
  );
}
