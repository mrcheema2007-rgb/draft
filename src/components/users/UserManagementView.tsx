/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useCallback } from 'react';
import {
  Users,
  UserPlus,
  Shield,
  UserCheck,
  UserX,
  Pencil,
  KeyRound,
  Trash2,
  CheckCircle2,
  XCircle,
  Eye,
  EyeOff,
  X,
  Loader2,
  AlertCircle,
  RefreshCw
} from 'lucide-react';
import { AppUser, UserPermissions } from '../../types';

interface Props {
  currentUser: AppUser;
  authFetch: (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;
  showToast: (msg: string) => void;
}

const PERMISSION_LABELS: { key: keyof UserPermissions; label: string; desc: string }[] = [
  { key: 'viewDashboard', label: 'Dashboard Summary', desc: 'View daily revenue and store overview' },
  { key: 'viewBills', label: 'Bills & Sales History', desc: 'View invoices and receipt summaries' },
  { key: 'viewStock', label: 'Current Inventory & Stock', desc: 'View stock quantities and prices' },
  { key: 'viewKhata', label: 'Parties & Khata Ledger', desc: 'View supplier payables and customer dues' },
  { key: 'viewLowStock', label: 'Low Stock Alerts', desc: 'View items below reorder threshold' },
  { key: 'canSyncData', label: 'MS Access Data Sync', desc: 'Trigger database sync checks' }
];

export const UserManagementView: React.FC<Props> = ({
  currentUser,
  authFetch,
  showToast
}) => {
  const [users, setUsers] = useState<AppUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Add User Modal State (Strictly 3 fields: Full Name, Username, Password)
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [addFullName, setAddFullName] = useState('');
  const [addUsername, setAddUsername] = useState('');
  const [addPassword, setAddPassword] = useState('');
  const [addRole, setAddRole] = useState<'staff' | 'admin'>('staff');
  const [showAddPassword, setShowAddPassword] = useState(false);
  const [isCreating, setIsCreating] = useState(false);
  const [addError, setAddError] = useState<string | null>(null);
  const [usernameCheck, setUsernameCheck] = useState<{
    checking: boolean;
    available: boolean | null;
    message: string;
  }>({ checking: false, available: null, message: '' });

  // Edit User Modal State
  const [editingUser, setEditingUser] = useState<AppUser | null>(null);
  const [editFullName, setEditFullName] = useState('');
  const [editRole, setEditRole] = useState<'staff' | 'admin'>('staff');
  const [editPermissions, setEditPermissions] = useState<UserPermissions>({
    viewDashboard: true,
    viewBills: true,
    viewStock: true,
    viewKhata: false,
    viewLowStock: true,
    canSyncData: false
  });
  const [isSavingEdit, setIsSavingEdit] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);

  // Reset Password Modal State
  const [resetUser, setResetUser] = useState<AppUser | null>(null);
  const [resetPassword, setResetPassword] = useState('');
  const [showResetPassword, setShowResetPassword] = useState(false);
  const [isResetting, setIsResetting] = useState(false);
  const [resetError, setResetError] = useState<string | null>(null);

  // Delete Confirmation Modal State
  const [deletingUser, setDeletingUser] = useState<AppUser | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const loadUsers = useCallback(async () => {
    try {
      setLoading(true);
      setErrorMsg(null);
      const res = await authFetch('/api/users');
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        setErrorMsg(data.message || 'Failed to load users.');
        return;
      }
      setUsers(data.users || []);
    } catch {
      setErrorMsg('Unable to reach server to load users.');
    } finally {
      setLoading(false);
    }
  }, [authFetch]);

  useEffect(() => {
    loadUsers();
  }, [loadUsers]);

  // Live username availability check when creating a user
  useEffect(() => {
    if (!isAddOpen) return;
    const trimmed = addUsername.trim().toLowerCase();
    if (!trimmed) {
      setUsernameCheck({ checking: false, available: null, message: '' });
      return;
    }

    const timer = setTimeout(async () => {
      setUsernameCheck({ checking: true, available: null, message: 'Checking availability...' });
      try {
        const res = await authFetch(`/api/users/check-username?username=${encodeURIComponent(trimmed)}`);
        const data = await res.json().catch(() => ({}));
        if (data.success) {
          setUsernameCheck({
            checking: false,
            available: Boolean(data.available),
            message: data.message || ''
          });
        } else {
          setUsernameCheck({ checking: false, available: null, message: '' });
        }
      } catch {
        setUsernameCheck({ checking: false, available: null, message: '' });
      }
    }, 280);

    return () => clearTimeout(timer);
  }, [addUsername, isAddOpen, authFetch]);

  const openAddModal = () => {
    setAddFullName('');
    setAddUsername('');
    setAddPassword('');
    setAddRole('staff');
    setShowAddPassword(false);
    setAddError(null);
    setUsernameCheck({ checking: false, available: null, message: '' });
    setIsAddOpen(true);
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setAddError(null);

    const trimmedName = addFullName.trim();
    const trimmedUser = addUsername.trim().toLowerCase();

    if (trimmedName.length < 2) {
      setAddError('Full Name must be at least 2 characters.');
      return;
    }
    if (!/^[a-z0-9._-]{3,30}$/.test(trimmedUser)) {
      setAddError('Username must be 3-30 characters (letters, numbers, dot, underscore, or hyphen).');
      return;
    }
    if (usernameCheck.available === false) {
      setAddError(usernameCheck.message || 'Please choose an available username.');
      return;
    }
    if (addPassword.length < 6) {
      setAddError('Password must be at least 6 characters long.');
      return;
    }

    setIsCreating(true);
    try {
      const res = await authFetch('/api/users', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fullName: trimmedName,
          username: trimmedUser,
          password: addPassword,
          role: addRole
        })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        setAddError(data.message || 'Could not create user.');
        return;
      }

      setIsAddOpen(false);
      const msg = data.message || `User "${trimmedName}" created successfully.`;
      setSuccessMsg(msg);
      showToast(msg);
      await loadUsers();
    } catch {
      setAddError('Network error while creating user.');
    } finally {
      setIsCreating(false);
    }
  };

  const openEditModal = (u: AppUser) => {
    setEditingUser(u);
    setEditFullName(u.fullName);
    setEditRole(u.role);
    setEditPermissions({ ...u.permissions });
    setEditError(null);
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingUser) return;
    setEditError(null);

    const trimmedName = editFullName.trim();
    if (trimmedName.length < 2) {
      setEditError('Full Name must be at least 2 characters.');
      return;
    }

    setIsSavingEdit(true);
    try {
      const res = await authFetch(`/api/users/${editingUser.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fullName: trimmedName,
          role: editRole,
          permissions: editRole === 'staff' ? editPermissions : undefined
        })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        setEditError(data.message || 'Failed to update user.');
        return;
      }

      setEditingUser(null);
      showToast(data.message || 'User updated.');
      await loadUsers();
    } catch {
      setEditError('Network error while updating user.');
    } finally {
      setIsSavingEdit(false);
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetUser) return;
    setResetError(null);

    if (resetPassword.length < 6) {
      setResetError('New password must be at least 6 characters.');
      return;
    }

    setIsResetting(true);
    try {
      const res = await authFetch(`/api/users/${resetUser.id}/password`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: resetPassword })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        setResetError(data.message || 'Failed to reset password.');
        return;
      }

      setResetUser(null);
      setResetPassword('');
      showToast(data.message || 'Password reset successfully.');
    } catch {
      setResetError('Network error while resetting password.');
    } finally {
      setIsResetting(false);
    }
  };

  const handleToggleStatus = async (u: AppUser) => {
    try {
      const res = await authFetch(`/api/users/${u.id}/status`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isActive: !u.isActive })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        showToast(data.message || 'Could not update status.');
        return;
      }
      showToast(data.message || 'Status updated.');
      await loadUsers();
    } catch {
      showToast('Network error updating user status.');
    }
  };

  const handleConfirmDelete = async () => {
    if (!deletingUser) return;
    setIsDeleting(true);
    try {
      const res = await authFetch(`/api/users/${deletingUser.id}`, {
        method: 'DELETE'
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        showToast(data.message || 'Could not delete user.');
        return;
      }
      setDeletingUser(null);
      showToast(data.message || 'User deleted.');
      await loadUsers();
    } catch {
      showToast('Network error deleting user.');
    } finally {
      setIsDeleting(false);
    }
  };

  const activeCount = users.filter((u) => u.isActive).length;

  return (
    <div className="space-y-4 pb-24 lg:pb-6 animate-in fade-in duration-200">
      {/* Header Card */}
      <div className="bg-slate-900 text-white rounded-3xl p-4.5 shadow-lg border border-slate-800">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-amber-500 text-slate-950 flex items-center justify-center shrink-0">
              <Users className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h1 className="text-base font-extrabold text-white truncate">
                User Management
              </h1>
              <p className="text-xs text-slate-300">
                {users.length} {users.length === 1 ? 'account' : 'accounts'} · {activeCount} Active
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={openAddModal}
            className="min-h-[44px] px-3.5 py-2 bg-amber-500 hover:bg-amber-400 active:scale-95 text-slate-950 font-bold rounded-xl text-xs flex items-center gap-1.5 shadow-md transition-all shrink-0"
          >
            <UserPlus className="w-4 h-4" />
            <span>+ Add User</span>
          </button>
        </div>
      </div>

      {/* Feedback Banners */}
      {successMsg && (
        <div className="p-3 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span className="font-semibold">{successMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => setSuccessMsg(null)}
            className="p-1 text-emerald-700 hover:bg-emerald-100 rounded-lg"
            aria-label="Dismiss message"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {errorMsg && (
        <div className="p-3 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            <span className="font-semibold">{errorMsg}</span>
          </div>
          <button
            type="button"
            onClick={loadUsers}
            className="px-2.5 py-1 bg-rose-100 hover:bg-rose-200 rounded-lg font-bold text-rose-900"
          >
            Retry
          </button>
        </div>
      )}

      {/* User List */}
      {loading ? (
        <div className="py-16 text-center space-y-2 bg-white rounded-2xl border border-slate-200">
          <RefreshCw className="w-6 h-6 animate-spin mx-auto text-amber-500" />
          <p className="text-xs text-slate-500 font-medium">Loading store accounts...</p>
        </div>
      ) : users.length === 0 ? (
        <div className="py-12 px-4 text-center bg-white rounded-2xl border border-slate-200 space-y-2">
          <Users className="w-8 h-8 text-slate-300 mx-auto" />
          <p className="text-sm font-bold text-slate-700">No user accounts found</p>
          <p className="text-xs text-slate-500">Tap "+ Add User" to create a Staff or Admin login.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {users.map((u) => {
            const isSelf = u.id === currentUser.id;
            const isAdmin = u.role === 'admin';

            return (
              <div
                key={u.id}
                className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs space-y-3"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h2 className="text-sm font-bold text-slate-900 truncate">
                        {u.fullName}
                      </h2>
                      {isSelf && (
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-slate-100 text-slate-700 border border-slate-200">
                          You
                        </span>
                      )}
                    </div>
                    <p className="text-xs font-mono text-slate-500 mt-0.5">
                      @{u.username}
                    </p>
                  </div>

                  {/* Role & Status Indicators (explicit text + icon) */}
                  <div className="flex flex-col items-end gap-1.5 shrink-0">
                    <span
                      className={`inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-md border ${
                        isAdmin
                          ? 'bg-amber-50 text-amber-900 border-amber-200'
                          : 'bg-slate-100 text-slate-700 border-slate-200'
                      }`}
                    >
                      <Shield className="w-3 h-3" />
                      <span>{isAdmin ? 'Admin' : 'Staff'}</span>
                    </span>

                    <span
                      className={`inline-flex items-center gap-1 text-[11px] font-semibold ${
                        u.isActive ? 'text-emerald-700' : 'text-rose-700'
                      }`}
                    >
                      {u.isActive ? (
                        <>
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                          <span>Active</span>
                        </>
                      ) : (
                        <>
                          <XCircle className="w-3.5 h-3.5 text-rose-600" />
                          <span>Inactive</span>
                        </>
                      )}
                    </span>
                  </div>
                </div>

                {/* Staff Permission Summary */}
                {!isAdmin && (
                  <div className="pt-2 border-t border-slate-100 text-[11px] text-slate-600">
                    <span className="font-semibold text-slate-700">Access: </span>
                    {PERMISSION_LABELS.filter((p) => u.permissions?.[p.key])
                      .map((p) => p.label.split(' ')[0])
                      .join(', ') || 'None'}
                  </div>
                )}

                {/* Actions Bar */}
                <div className="pt-2 border-t border-slate-100 grid grid-cols-2 sm:grid-cols-4 gap-2">
                  <button
                    type="button"
                    onClick={() => openEditModal(u)}
                    className="min-h-[40px] px-2.5 py-1.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-800 text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors"
                  >
                    <Pencil className="w-3.5 h-3.5 text-slate-600" />
                    <span>Edit</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setResetUser(u);
                      setResetPassword('');
                      setShowResetPassword(false);
                      setResetError(null);
                    }}
                    className="min-h-[40px] px-2.5 py-1.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-800 text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors"
                  >
                    <KeyRound className="w-3.5 h-3.5 text-amber-600" />
                    <span>Reset Pass</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleToggleStatus(u)}
                    disabled={isSelf}
                    className={`min-h-[40px] px-2.5 py-1.5 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors disabled:opacity-40 disabled:pointer-events-none ${
                      u.isActive
                        ? 'border-amber-200 bg-amber-50 hover:bg-amber-100 text-amber-900'
                        : 'border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-800'
                    }`}
                  >
                    {u.isActive ? (
                      <>
                        <UserX className="w-3.5 h-3.5" />
                        <span>Deactivate</span>
                      </>
                    ) : (
                      <>
                        <UserCheck className="w-3.5 h-3.5" />
                        <span>Activate</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => setDeletingUser(u)}
                    disabled={isSelf}
                    title={isSelf ? 'You cannot delete your own account' : 'Delete User'}
                    className="min-h-[40px] px-2.5 py-1.5 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors disabled:opacity-40 disabled:pointer-events-none"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Delete</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Modal 1: Add User (ONLY 3 fields: Full Name, Username, Password + Create User button) */}
      {isAddOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
          <div className="w-full max-w-md bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden">
            <div className="px-5 py-4 bg-slate-900 text-white flex items-center justify-between border-b border-slate-800">
              <div className="flex items-center gap-2.5">
                <UserPlus className="w-5 h-5 text-amber-400" />
                <h2 className="text-sm font-bold">Add New User</h2>
              </div>
              <button
                type="button"
                onClick={() => setIsAddOpen(false)}
                className="p-1.5 text-slate-400 hover:text-white rounded-lg"
                aria-label="Close"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateUser} className="p-5 space-y-4">
              {addError && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                  <span>{addError}</span>
                </div>
              )}

              <div>
                <label className="block text-xs font-bold text-slate-800 mb-1">
                  Full Name
                </label>
                <input
                  type="text"
                  value={addFullName}
                  onChange={(e) => setAddFullName(e.target.value)}
                  placeholder="Enter full name"
                  required
                  className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-slate-300 bg-slate-50 focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-amber-500 text-sm text-slate-900"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-800 mb-1">
                  Username
                </label>
                <input
                  type="text"
                  autoCapitalize="none"
                  autoCorrect="off"
                  value={addUsername}
                  onChange={(e) => setAddUsername(e.target.value)}
                  placeholder="e.g., bilal.sales"
                  required
                  className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-slate-300 bg-slate-50 focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-amber-500 text-sm text-slate-900"
                />
                {usernameCheck.message && (
                  <p
                    className={`mt-1 text-[11px] font-medium ${
                      usernameCheck.checking
                        ? 'text-slate-500'
                        : usernameCheck.available
                        ? 'text-emerald-700'
                        : 'text-rose-600'
                    }`}
                  >
                    {usernameCheck.message}
                  </p>
                )}
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-800 mb-1">Account Role</label>
                <select
                  value={addRole}
                  onChange={(e) => setAddRole(e.target.value as 'staff' | 'admin')}
                  className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-slate-300 bg-slate-50 text-sm text-slate-900 focus:outline-hidden focus:ring-2 focus:ring-amber-500"
                >
                  <option value="staff">Staff — limited permissions</option>
                  <option value="admin">Admin — full access and user management</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-800 mb-1">
                  Password
                </label>
                <div className="relative">
                  <input
                    type={showAddPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    value={addPassword}
                    onChange={(e) => setAddPassword(e.target.value)}
                    placeholder="Minimum 6 characters"
                    required
                    className="w-full min-h-[44px] pl-3.5 pr-11 py-2.5 rounded-xl border border-slate-300 bg-slate-50 focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-amber-500 text-sm text-slate-900"
                  />
                  <button
                    type="button"
                    onClick={() => setShowAddPassword(!showAddPassword)}
                    className="absolute right-2 top-1/2 -translate-y-1/2 p-2 text-slate-500 hover:text-slate-800"
                    aria-label={showAddPassword ? 'Hide Password' : 'Show Password'}
                  >
                    {showAddPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={isCreating || usernameCheck.available === false}
                className="w-full min-h-[46px] flex items-center justify-center gap-2 py-3 px-4 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold rounded-xl text-sm shadow-sm transition-all disabled:opacity-60 disabled:pointer-events-none"
              >
                {isCreating ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Creating User...</span>
                  </>
                ) : (
                  <span>Create User</span>
                )}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Modal 2: Edit User & Staff Permissions */}
      {editingUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 overflow-y-auto">
          <div className="w-full max-w-md bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden my-auto">
            <div className="px-5 py-4 bg-slate-900 text-white flex items-center justify-between border-b border-slate-800">
              <div className="flex items-center gap-2">
                <Pencil className="w-4 h-4 text-amber-400" />
                <h2 className="text-sm font-bold">Edit User · @{editingUser.username}</h2>
              </div>
              <button
                type="button"
                onClick={() => setEditingUser(null)}
                className="p-1.5 text-slate-400 hover:text-white rounded-lg"
                aria-label="Close"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveEdit} className="p-5 space-y-4">
              {editError && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs">
                  {editError}
                </div>
              )}

              <div>
                <label className="block text-xs font-bold text-slate-800 mb-1">
                  Full Name
                </label>
                <input
                  type="text"
                  value={editFullName}
                  onChange={(e) => setEditFullName(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-slate-300 bg-slate-50 focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-amber-500 text-sm text-slate-900"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-800 mb-1">Account Role</label>
                <select
                  value={editRole}
                  onChange={(e) => setEditRole(e.target.value as 'staff' | 'admin')}
                  className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-slate-300 bg-slate-50 text-sm text-slate-900"
                >
                  <option value="staff">Staff</option>
                  <option value="admin">Administrator</option>
                </select>
              </div>

              {editRole === 'staff' && (
                <div className="space-y-2">
                  <div className="text-xs font-bold text-slate-800">
                    Staff Feature Permissions
                  </div>
                  <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                    {PERMISSION_LABELS.map((perm) => (
                      <label
                        key={perm.key}
                        className="flex items-start gap-3 p-2.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 cursor-pointer"
                      >
                        <input
                          type="checkbox"
                          checked={Boolean(editPermissions[perm.key])}
                          onChange={(e) =>
                            setEditPermissions((prev) => ({
                              ...prev,
                              [perm.key]: e.target.checked
                            }))
                          }
                          className="mt-0.5 w-4 h-4 accent-amber-500 rounded"
                        />
                        <div className="text-xs">
                          <div className="font-bold text-slate-800">{perm.label}</div>
                          <div className="text-[11px] text-slate-500">{perm.desc}</div>
                        </div>
                      </label>
                    ))}
                  </div>
                </div>
              )}

              <div className="flex items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setEditingUser(null)}
                  className="w-1/2 min-h-[44px] py-2.5 px-4 bg-slate-100 hover:bg-slate-200 text-slate-800 font-semibold rounded-xl text-xs"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSavingEdit}
                  className="w-1/2 min-h-[44px] py-2.5 px-4 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold rounded-xl text-xs flex items-center justify-center gap-1.5"
                >
                  {isSavingEdit ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
                  <span>Save Changes</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal 3: Reset Password */}
      {resetUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
          <div className="w-full max-w-sm bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden">
            <div className="px-5 py-4 bg-slate-900 text-white flex items-center justify-between border-b border-slate-800">
              <div className="flex items-center gap-2">
                <KeyRound className="w-4 h-4 text-amber-400" />
                <h2 className="text-sm font-bold">Reset Password</h2>
              </div>
              <button
                type="button"
                onClick={() => setResetUser(null)}
                className="p-1.5 text-slate-400 hover:text-white rounded-lg"
                aria-label="Close"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleResetPassword} className="p-5 space-y-4">
              <p className="text-xs text-slate-600">
                Set a new password for <strong className="text-slate-900">{resetUser.fullName}</strong> (@{resetUser.username}).
              </p>

              {resetError && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs">
                  {resetError}
                </div>
              )}

              <div className="relative">
                <input
                  type={showResetPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  value={resetPassword}
                  onChange={(e) => setResetPassword(e.target.value)}
                  placeholder="New password (min 6 chars)"
                  className="w-full min-h-[44px] pl-3.5 pr-11 py-2.5 rounded-xl border border-slate-300 bg-slate-50 focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-amber-500 text-sm text-slate-900"
                />
                <button
                  type="button"
                  onClick={() => setShowResetPassword(!showResetPassword)}
                  className="absolute right-2 top-1/2 -translate-y-1/2 p-2 text-slate-500 hover:text-slate-800"
                  aria-label={showResetPassword ? 'Hide Password' : 'Show Password'}
                >
                  {showResetPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setResetUser(null)}
                  className="w-1/2 min-h-[44px] py-2.5 px-4 bg-slate-100 hover:bg-slate-200 text-slate-800 font-semibold rounded-xl text-xs"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isResetting}
                  className="w-1/2 min-h-[44px] py-2.5 px-4 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold rounded-xl text-xs"
                >
                  {isResetting ? 'Updating...' : 'Update Password'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal 4: Delete Confirmation */}
      {deletingUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
          <div className="w-full max-w-sm bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden p-5 space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-rose-100 text-rose-700 flex items-center justify-center shrink-0">
                <Trash2 className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-sm font-bold text-slate-900">Delete User Account?</h2>
                <p className="text-xs text-slate-600 mt-1">
                  This will permanently remove <strong>{deletingUser.fullName}</strong> (@{deletingUser.username}) from the store system.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setDeletingUser(null)}
                disabled={isDeleting}
                className="w-1/2 min-h-[44px] py-2.5 px-4 bg-slate-100 hover:bg-slate-200 text-slate-800 font-semibold rounded-xl text-xs"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                disabled={isDeleting}
                className="w-1/2 min-h-[44px] py-2.5 px-4 bg-rose-600 hover:bg-rose-700 text-white font-bold rounded-xl text-xs"
              >
                {isDeleting ? 'Deleting...' : 'Delete User'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
