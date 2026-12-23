import React, { useState, useEffect } from 'react';
import {
  Plus,
  Edit,
  Key,
  Shield,
  UserCheck,
  UserX,
  AlertCircle,
  CheckCircle2,
  User as UserIcon,
  Lock,
  Search,
  Filter,
  RefreshCw,
  X,
  AlertTriangle,
  Sliders,
  Check,
  Clock,
  Settings,
  Eye,
  EyeOff
} from 'lucide-react';
import { User, PermissionRole, AdminPermission, SecuritySettings } from '../../../shared/types';
import { adminApi } from '../../services/api';
import { formatDateTimeIN } from '../../utils/financeExport';

interface AdminUsersProps {
  currentUser: User;
  onRefreshCurrentUser: () => void;
}

const PERMISSION_GROUPS: { name: string; permissions: { id: AdminPermission; label: string }[] }[] = [
  {
    name: 'Dashboard & Business',
    permissions: [
      { id: 'VIEW_DASHBOARD', label: 'View Operations Dashboard' },
      { id: 'VIEW_BUSINESS_DASHBOARD', label: 'View Business Analytics' },
      { id: 'VIEW_REVENUE', label: 'View Revenue Totals' },
      { id: 'VIEW_PNL', label: 'View Profit & Loss Ledger' },
      { id: 'VIEW_REPORTS', label: 'Access Reports Center' },
      { id: 'EXPORT_REPORTS', label: 'Export Reports (CSV/Excel/PDF)' }
    ]
  },
  {
    name: 'Bookings & Reservations',
    permissions: [
      { id: 'VIEW_BOOKINGS', label: 'View All Bookings' },
      { id: 'CREATE_BOOKING', label: 'Create Reservations' },
      { id: 'EDIT_BOOKING', label: 'Edit Booking Details' },
      { id: 'CANCEL_BOOKING', label: 'Cancel Reservations' },
      { id: 'RESCHEDULE_BOOKING', label: 'Reschedule Bookings' },
      { id: 'CONFIRM_BOOKING', label: 'Confirm Bookings' },
      { id: 'ACCEPT_BOOKING', label: 'Accept Online Bookings' },
      { id: 'REJECT_BOOKING', label: 'Reject Online Bookings' },
      { id: 'CREATE_WALKIN', label: 'Create Walk-In Bookings' }
    ]
  },
  {
    name: 'Floor Operations & Timers',
    permissions: [
      { id: 'VIEW_OPERATIONS', label: 'View Live Floor Stations' },
      { id: 'CHECKIN_CUSTOMER', label: 'Check-In Arrived Customers' },
      { id: 'CHECK_IN', label: 'Check-In Booking' },
      { id: 'START_SESSION', label: 'Start Live Playing Session' },
      { id: 'END_SESSION', label: 'End / Complete Session' },
      { id: 'EXTEND_SESSION', label: 'Extend Active Session' },
      { id: 'ASSIGN_STATION', label: 'Assign Hardware Station' },
      { id: 'REASSIGN_STATION', label: 'Reassign Hardware Station' },
      { id: 'MANAGE_MAINTENANCE', label: 'Manage Maintenance Tickets' },
      { id: 'MANAGE_BLOCKED_TIME', label: 'Block / Unblock Time Slots' },
      { id: 'MANAGE_WAITLIST', label: 'Manage Walk-In Waitlist' }
    ]
  },
  {
    name: 'Billing, Payments & Expenses',
    permissions: [
      { id: 'VIEW_PAYMENTS', label: 'View Payment Transactions' },
      { id: 'RECORD_PAYMENT', label: 'Record Cash / UPI Payments' },
      { id: 'EDIT_PAYMENT', label: 'Edit Payment Reference' },
      { id: 'REFUND_PAYMENT', label: 'Process Customer Refunds' },
      { id: 'MANAGE_PAYMENTS', label: 'Manage All Payments' },
      { id: 'VIEW_EXPENSES', label: 'View Store Expenses' },
      { id: 'CREATE_EXPENSE', label: 'Record Store Expense' },
      { id: 'EDIT_EXPENSE', label: 'Edit Store Expense' },
      { id: 'VOID_EXPENSE', label: 'Void Store Expense' },
      { id: 'VIEW_DAILY_CLOSING', label: 'View Daily Closing' },
      { id: 'CREATE_DAILY_CLOSING', label: 'Execute Daily Closing' },
      { id: 'REOPEN_DAILY_CLOSING', label: 'Reopen Closed Business Day' }
    ]
  },
  {
    name: 'Inventory & Café Snacks',
    permissions: [
      { id: 'VIEW_INVENTORY', label: 'View Snacks Inventory' },
      { id: 'MANAGE_INVENTORY', label: 'Manage Stock Levels' },
      { id: 'ADD_PRODUCT', label: 'Add New Snack Product' },
      { id: 'EDIT_PRODUCT', label: 'Edit Snack Product' },
      { id: 'DEACTIVATE_PRODUCT', label: 'Deactivate Snack Product' },
      { id: 'ADJUST_STOCK', label: 'Perform Stock Adjustments' },
      { id: 'MANAGE_SNACKS', label: 'Full Snacks Management' }
    ]
  },
  {
    name: 'Catalog, Customers & Settings',
    permissions: [
      { id: 'VIEW_CUSTOMERS', label: 'View Customer Directory' },
      { id: 'VIEW_CUSTOMER_HISTORY', label: 'View Customer Visit History' },
      { id: 'VIEW_CUSTOMER_ANALYTICS', label: 'View Customer Spending Metrics' },
      { id: 'VIEW_GAMES', label: 'View Games Catalog' },
      { id: 'MANAGE_GAMES', label: 'Manage Games Catalog' },
      { id: 'VIEW_EXPERIENCES', label: 'View Experiences' },
      { id: 'MANAGE_EXPERIENCES', label: 'Manage Experiences' },
      { id: 'VIEW_EQUIPMENT', label: 'View Hardware Stations' },
      { id: 'MANAGE_EQUIPMENT', label: 'Manage Hardware Stations' },
      { id: 'VIEW_PRICING', label: 'View Pricing Tiers' },
      { id: 'MANAGE_PRICING', label: 'Manage Pricing Tiers' }
    ]
  },
  {
    name: 'User Security & Administration',
    permissions: [
      { id: 'VIEW_USERS', label: 'View Users & Permissions' },
      { id: 'CREATE_USER', label: 'Create New Staff User' },
      { id: 'EDIT_USER', label: 'Edit Staff Account Details' },
      { id: 'DEACTIVATE_USER', label: 'Deactivate / Reactivate User' },
      { id: 'MANAGE_ROLES', label: 'Configure Role Permissions' },
      { id: 'MANAGE_PERMISSIONS', label: 'Assign Custom Permissions' },
      { id: 'MANAGE_USERS', label: 'Full Users Administration' },
      { id: 'VIEW_STAFF_ANALYTICS', label: 'View Staff Performance' },
      { id: 'VIEW_AUDIT_LOG', label: 'Inspect Security Audit Log' },
      { id: 'MANAGE_SECURITY_SETTINGS', label: 'Manage Security Policies' },
      { id: 'MANAGE_SETTINGS', label: 'Manage Store Configuration' }
    ]
  }
];

const ALL_PERMISSION_IDS: AdminPermission[] = PERMISSION_GROUPS.flatMap((g) =>
  g.permissions.map((p) => p.id)
);

const PERMISSION_LABEL_MAP: Record<string, string> = Object.fromEntries(
  PERMISSION_GROUPS.flatMap((g) => g.permissions.map((p) => [p.id, p.label]))
);

const getRoleRank = (roleId?: string): number => {
  const id = (roleId || '').toLowerCase();
  if (id === 'role_super_admin' || id.includes('super_admin')) return 100;
  if (id === 'role_admin' || id === 'admin') return 80;
  if (id.includes('manager')) return 60;
  if (
    id.includes('operations') ||
    id.includes('finance') ||
    id.includes('staff') ||
    id.includes('desk') ||
    id.includes('inventory')
  ) {
    return 40;
  }
  if (id.includes('viewer') || id.includes('readonly')) return 20;
  return 35;
};

const getRoleSummary = (role?: PermissionRole): { canDo: string; cannotDo: string } => {
  if (!role) return { canDo: 'Basic access as configured.', cannotDo: 'Cannot manage higher-level accounts.' };
  const id = role.id.toLowerCase();
  if (id === 'role_super_admin') {
    return {
      canDo: 'Full unrestricted control across bookings, finances, catalog, staff accounts, and security policies.',
      cannotDo: 'Protected system owner role.'
    };
  }
  if (id === 'role_admin') {
    return {
      canDo: 'Manage daily operations, catalog, offers, reports, payments, and lower-rank staff accounts.',
      cannotDo: 'Cannot modify or deactivate Super Admin accounts.'
    };
  }
  if (id.includes('manager')) {
    return {
      canDo: 'Oversee bookings, live floor, check-ins, waitlist, and operational reports.',
      cannotDo: 'Cannot alter Admin or Super Admin roles or system security policies.'
    };
  }
  if (id.includes('finance')) {
    return {
      canDo: 'Review payments, record refunds/income, track expenses, and export financial reports.',
      cannotDo: 'Cannot manage user roles, hardware status, or site security.'
    };
  }
  if (id.includes('operations') || id.includes('staff') || id.includes('desk')) {
    return {
      canDo: 'Handle QR check-ins, live floor stations, bookings, calendar, and waitlist updates.',
      cannotDo: 'Cannot change user roles, security policies, or catalog pricing.'
    };
  }
  if (id.includes('inventory')) {
    return {
      canDo: 'Track snacks & beverages stock levels, record restocks, and audit stock movements.',
      cannotDo: 'Cannot manage staff accounts, refunds, or security policies.'
    };
  }
  if (id.includes('viewer') || id.includes('readonly')) {
    return {
      canDo: 'View-only visibility across permitted dashboards and schedules.',
      cannotDo: 'Cannot create, edit, cancel, or delete records.'
    };
  }
  return {
    canDo: `Grants ${role.permissions.length} assigned permission${role.permissions.length === 1 ? '' : 's'}.`,
    cannotDo: 'Cannot modify users or roles at equal or higher rank.'
  };
};

export const AdminUsers: React.FC<AdminUsersProps> = ({ currentUser, onRefreshCurrentUser }) => {
  const [users, setUsers] = useState<User[]>([]);
  const [roles, setRoles] = useState<PermissionRole[]>([]);
  const [securitySettings, setSecuritySettings] = useState<SecuritySettings | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'users' | 'roles_matrix' | 'security_settings'>('users');
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Search & Filter
  const [searchQuery, setSearchQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive'>('all');

  // Add / Edit User Modal
  const [isUserModalOpen, setIsUserModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<User | null>(null);
  const [username, setUsername] = useState('');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [selectedRoleId, setSelectedRoleId] = useState('role_operations');
  const [password, setPassword] = useState('');
  const [customOverrides, setCustomOverrides] = useState<AdminPermission[]>([]);

  // Password Reset Modal
  const [resetModalUser, setResetModalUser] = useState<User | null>(null);
  const [newPassword, setNewPassword] = useState('');

  // Deactivate Confirmation Modal
  const [deactivateModalUser, setDeactivateModalUser] = useState<User | null>(null);

  // Role Edit Modal
  const [editingRole, setEditingRole] = useState<PermissionRole | null>(null);
  const [rolePermissions, setRolePermissions] = useState<AdminPermission[]>([]);

  // Security Settings Form state
  const [inactivityTimeout, setInactivityTimeout] = useState(5);
  const [maxFailedAttempts, setMaxFailedAttempts] = useState(5);
  const [lockoutDuration, setLockoutDuration] = useState(15);
  const [passMinLength, setPassMinLength] = useState(8);

  // Global modal backdrop lock
  const isAnyModalOpen = isUserModalOpen || Boolean(resetModalUser) || Boolean(deactivateModalUser) || Boolean(editingRole);

  useEffect(() => {
    if (isAnyModalOpen) {
      document.body.classList.add('modal-open');
    } else {
      document.body.classList.remove('modal-open');
    }
    return () => {
      document.body.classList.remove('modal-open');
    };
  }, [isAnyModalOpen]);

  const loadData = async () => {
    try {
      setIsLoading(true);
      const [uData, rData, sData] = await Promise.all([
        adminApi.getUsers(),
        adminApi.getRoles(),
        adminApi.getSecuritySettings()
      ]);
      setUsers(uData);
      setRoles(rData);
      if (sData) {
        setSecuritySettings(sData);
        setInactivityTimeout(sData.inactivityTimeoutMinutes || 5);
        setMaxFailedAttempts(sData.maxFailedLoginAttempts || 5);
        setLockoutDuration(sData.lockoutDurationMinutes || 15);
        setPassMinLength(sData.passwordMinLength || 8);
      }
    } catch (err: any) {
      setFeedback({ type: 'error', text: err.message || 'Failed to load user and security data' });
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const isActorSuperAdmin = currentUser.roleId === 'role_super_admin';
  const actorRank = getRoleRank(currentUser.roleId);
  const canManageTargetUser = (target: User) =>
    isActorSuperAdmin || (target.id !== currentUser.id && getRoleRank(target.roleId) < actorRank);
  const canConfigureRole = (role: PermissionRole) =>
    role.id !== 'role_super_admin' && (isActorSuperAdmin || getRoleRank(role.id) < actorRank);
  const assignableRoles = roles.filter(
    (r) => isActorSuperAdmin || getRoleRank(r.id) < actorRank || (editingUser && r.id === editingUser.roleId)
  );
  const selectedRole = roles.find((r) => r.id === selectedRoleId);
  const inheritedPerms = selectedRole
    ? selectedRole.id === 'role_super_admin'
      ? ALL_PERMISSION_IDS
      : selectedRole.permissions
    : [];
  const additionalOverrides = customOverrides.filter((p) => !inheritedPerms.includes(p));
  const effectivePermissions = Array.from(new Set([...inheritedPerms, ...customOverrides]));

  const openAdd = () => {
    setEditingUser(null);
    setUsername('');
    setFullName('');
    setEmail('');
    setPhone('');
    const defaultRole = assignableRoles.find((r) => r.id === 'role_operations') || assignableRoles[0];
    setSelectedRoleId(defaultRole?.id || 'role_operations');
    setPassword('');
    setCustomOverrides([]);
    setIsUserModalOpen(true);
  };

  const openEdit = (u: User) => {
    if (!canManageTargetUser(u)) return;
    setEditingUser(u);
    setUsername(u.username || '');
    setFullName(u.fullName || u.name || '');
    setEmail(u.email || '');
    setPhone(u.phone || '');
    setSelectedRoleId(u.roleId || 'role_operations');
    setPassword('');
    setCustomOverrides(u.customPermissionsOverride || []);
    setIsUserModalOpen(true);
  };

  const handleUserSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (editingUser) {
        await adminApi.updateUser(editingUser.id, {
          name: fullName,
          fullName,
          email,
          phone,
          roleId: selectedRoleId,
          customPermissionsOverride: customOverrides
        });
        setFeedback({ type: 'success', text: `User "${fullName}" updated successfully.` });
      } else {
        const minLen = securitySettings?.passwordMinLength || 8;
        if (!password || password.length < minLen) {
          setFeedback({ type: 'error', text: `Password must be at least ${minLen} characters long.` });
          return;
        }
        await adminApi.createUser({
          username,
          name: fullName,
          fullName,
          email,
          phone,
          roleId: selectedRoleId,
          passwordPlain: password,
          permissions: customOverrides
        });
        setFeedback({ type: 'success', text: `Staff user "${fullName}" created successfully.` });
      }
      setIsUserModalOpen(false);
      loadData();
      onRefreshCurrentUser();
    } catch (err: any) {
      setFeedback({ type: 'error', text: err.message || 'Failed to save user' });
    }
  };

  const handleToggleActive = async (u: User) => {
    try {
      await adminApi.toggleUser(u.id, !u.isActive);
      const name = u.fullName || u.name || u.username;
      setFeedback({ type: 'success', text: `User "${name}" is now ${!u.isActive ? 'Active' : 'Deactivated'}.` });
      setDeactivateModalUser(null);
      loadData();
      onRefreshCurrentUser();
    } catch (err: any) {
      setFeedback({ type: 'error', text: err.message || 'Failed to toggle user status' });
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetModalUser) return;
    const minLen = securitySettings?.passwordMinLength || 8;
    if (!newPassword || newPassword.length < minLen) {
      setFeedback({ type: 'error', text: `Password must be at least ${minLen} characters long.` });
      return;
    }

    try {
      await adminApi.resetPassword(resetModalUser.id, newPassword);
      setFeedback({ type: 'success', text: `Password reset successfully for ${resetModalUser.name}.` });
      setResetModalUser(null);
      setNewPassword('');
    } catch (err: any) {
      setFeedback({ type: 'error', text: err.message || 'Failed to reset password' });
    }
  };

  const handleSaveRolePermissions = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingRole) return;
    try {
      await adminApi.updateRolePermissions(editingRole.id, rolePermissions);
      setFeedback({ type: 'success', text: `Role "${editingRole.name}" permissions updated.` });
      setEditingRole(null);
      loadData();
      onRefreshCurrentUser();
    } catch (err: any) {
      setFeedback({ type: 'error', text: err.message || 'Failed to update role permissions' });
    }
  };

  const handleSaveSecuritySettings = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await adminApi.updateSecuritySettings({
        inactivityTimeoutMinutes: inactivityTimeout,
        maxFailedLoginAttempts: maxFailedAttempts,
        lockoutDurationMinutes: lockoutDuration,
        passwordMinLength: passMinLength
      });
      setFeedback({ type: 'success', text: 'Security policies updated successfully.' });
      loadData();
    } catch (err: any) {
      setFeedback({ type: 'error', text: err.message || 'Failed to update security settings' });
    }
  };

  // Filtered users
  const filteredUsers = users.filter((u) => {
    const q = searchQuery.toLowerCase().trim();
    const matchSearch =
      !q ||
      (u.name && u.name.toLowerCase().includes(q)) ||
      (u.fullName && u.fullName.toLowerCase().includes(q)) ||
      (u.username && u.username.toLowerCase().includes(q)) ||
      (u.email && u.email.toLowerCase().includes(q)) ||
      (u.phone && u.phone.includes(q));

    const matchRole = roleFilter === 'all' || u.roleId === roleFilter || u.role === roleFilter;
    const matchStatus =
      statusFilter === 'all' ||
      (statusFilter === 'active' && u.isActive) ||
      (statusFilter === 'inactive' && !u.isActive);

    return matchSearch && matchRole && matchStatus;
  });

  return (
    <div className="space-y-6">
      {/* Top Banner */}
      <div className="bg-white rounded-2xl p-5 sm:p-6 border border-slate-200 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <Shield className="w-6 h-6 text-[#b45309]" />
            <h1 className="text-xl sm:text-2xl font-semibold text-slate-900 tracking-tight font-display uppercase">
              Users, Roles & Security Access
            </h1>
            <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-[#f4f4f5] text-[#171717] border border-neutral-900/[0.10]">
              Role Matrix
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Production-grade Role-Based Access Control (RBAC), individual permission overrides, password policies, and security protections.
          </p>
        </div>

        <button
          onClick={openAdd}
          className="px-4 py-2.5 bg-[#FACC15] hover:bg-[#EAB308] text-[#0F172A] font-bold text-xs rounded-xl shadow-xs transition-colors flex items-center gap-1.5 font-display cursor-pointer self-start md:self-auto"
        >
          <Plus className="w-4 h-4" />
          <span>ADD NEW STAFF USER</span>
        </button>
      </div>

      {feedback && (
        <div className={`p-4 rounded-xl border text-xs font-semibold flex items-center justify-between shadow-xs ${
          feedback.type === 'success'
            ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
            : 'bg-rose-50 text-rose-800 border-rose-200'
        }`}>
          <span>{feedback.text}</span>
          <button onClick={() => setFeedback(null)} className="text-slate-500 hover:text-slate-800 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Navigation Sub-Tabs */}
      <div className="flex items-center gap-2 border-b border-slate-200 pb-2 overflow-x-auto">
        <button
          onClick={() => setActiveTab('users')}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
            activeTab === 'users'
              ? 'bg-[#FACC15] text-[#0F172A] shadow-xs font-semibold'
              : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100 bg-white border border-slate-200'
          }`}
        >
          Users Directory ({users.length})
        </button>
        <button
          onClick={() => setActiveTab('roles_matrix')}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
            activeTab === 'roles_matrix'
              ? 'bg-[#FACC15] text-[#0F172A] shadow-xs font-semibold'
              : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100 bg-white border border-slate-200'
          }`}
        >
          Role Permission Matrix (8 Roles)
        </button>
        <button
          onClick={() => setActiveTab('security_settings')}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
            activeTab === 'security_settings'
              ? 'bg-[#FACC15] text-[#0F172A] shadow-xs font-semibold'
              : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100 bg-white border border-slate-200'
          }`}
        >
          Security Policies & Timeout
        </button>
      </div>

      {/* TAB 1: USERS DIRECTORY */}
      {activeTab === 'users' && (
        <div className="space-y-4">
          {/* Search & Filters */}
          <div className="bg-white border border-slate-200 p-4 rounded-2xl shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search staff by name, username, mobile, email..."
                className="w-full pl-10 pr-4 py-2 text-xs bg-slate-50 border border-slate-200 text-slate-900 rounded-xl outline-none focus:ring-1 focus:ring-neutral-900/15"
              />
            </div>

            <div className="flex items-center gap-2">
              <select
                value={roleFilter}
                onChange={(e) => setRoleFilter(e.target.value)}
                className="bg-slate-50 border border-slate-200 text-slate-700 text-xs px-3 py-2 rounded-xl outline-none cursor-pointer"
              >
                <option value="all">All Roles</option>
                {roles.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))}
              </select>

              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as any)}
                className="bg-slate-50 border border-slate-200 text-slate-700 text-xs px-3 py-2 rounded-xl outline-none cursor-pointer"
              >
                <option value="all">All Statuses</option>
                <option value="active">Active Only</option>
                <option value="inactive">Deactivated Only</option>
              </select>

              <button
                onClick={loadData}
                className="p-2 bg-slate-100 hover:bg-slate-200 text-slate-600 rounded-xl border border-slate-200 cursor-pointer"
                title="Refresh user records"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin text-[#b45309]' : ''}`} />
              </button>
            </div>
          </div>

          {/* Users Table */}
          <div className="bg-white border border-slate-200 rounded-2xl shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs text-slate-700">
                <thead className="bg-slate-50 uppercase text-[10px] font-bold text-slate-500 border-b border-slate-200">
                  <tr>
                    <th className="py-3 px-4 font-display">Staff User</th>
                    <th className="py-3 px-4 font-display">Role / Clearance</th>
                    <th className="py-3 px-4 font-display">Contact</th>
                    <th className="py-3 px-4 font-display">Status</th>
                    <th className="py-3 px-4 font-display">Last Login</th>
                    <th className="py-3 px-4 text-right font-display">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-sans">
                  {filteredUsers.map((u) => {
                    const isSuper = u.roleId === 'role_super_admin';
                    const roleTitle = roles.find((r) => r.id === u.roleId)?.name || u.role || 'Staff';

                    return (
                      <tr key={u.id} className="hover:bg-slate-50 transition-colors">
                        <td className="py-3.5 px-4">
                          <div className="flex items-center gap-2.5">
                            <div className={`w-8 h-8 rounded-xl flex items-center justify-center font-bold text-xs ${
                              isSuper ? 'bg-amber-100 text-amber-800' : 'bg-[#f4f4f5] text-[#171717]'
                            }`}>
                              {(u.fullName || u.name || u.username).charAt(0).toUpperCase()}
                            </div>
                            <div>
                              <span className="font-bold text-slate-900 block">{u.fullName || u.name}</span>
                              <span className="text-[11px] text-slate-400 font-mono">@{u.username}</span>
                            </div>
                          </div>
                        </td>

                        <td className="py-3.5 px-4">
                          <div className="flex items-center gap-1.5">
                            <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full uppercase tracking-wider font-display ${
                              isSuper
                                ? 'bg-amber-50 text-amber-800 border border-amber-200'
                                : 'bg-[#f4f4f5] text-[#171717] border border-neutral-900/[0.10]'
                            }`}>
                              {roleTitle}
                            </span>
                            {u.customPermissionsOverride && u.customPermissionsOverride.length > 0 && (
                              <span className="text-[9px] bg-slate-100 text-slate-600 px-1.5 py-0.5 rounded border border-slate-200" title="Custom individual overrides granted">
                                +{u.customPermissionsOverride.length}
                              </span>
                            )}
                          </div>
                        </td>

                        <td className="py-3.5 px-4 font-mono text-[11px]">
                          <div>{u.phone}</div>
                          <div className="text-slate-400">{u.email}</div>
                        </td>

                        <td className="py-3.5 px-4">
                          <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full uppercase ${
                            u.isActive ? 'bg-emerald-50 text-emerald-800 border border-emerald-200' : 'bg-rose-50 text-rose-800 border border-rose-200'
                          }`}>
                            {u.isActive ? 'Active' : 'Deactivated'}
                          </span>
                        </td>

                        <td className="py-3.5 px-4 text-slate-500 text-[11px]">
                          {u.lastLoginAt ? formatDateTimeIN(u.lastLoginAt) : 'Never'}
                        </td>

                        <td className="py-3.5 px-4 text-right">
                          {canManageTargetUser(u) ? (
                            <div className="flex items-center justify-end gap-1">
                              <button
                                type="button"
                                onClick={() => openEdit(u)}
                                className="p-1.5 text-slate-500 hover:text-[#171717] hover:bg-[#f4f4f5] rounded-lg transition-colors cursor-pointer"
                                title="Edit user details & permissions"
                              >
                                <Edit className="w-4 h-4" />
                              </button>

                              <button
                                type="button"
                                onClick={() => {
                                  setResetModalUser(u);
                                  setNewPassword('');
                                }}
                                className="p-1.5 text-slate-500 hover:text-amber-600 hover:bg-amber-50 rounded-lg transition-colors cursor-pointer"
                                title="Reset user password"
                              >
                                <Key className="w-4 h-4" />
                              </button>

                              <button
                                type="button"
                                onClick={() => setDeactivateModalUser(u)}
                                className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                                  u.isActive
                                    ? 'text-slate-500 hover:text-rose-600 hover:bg-rose-50'
                                    : 'text-slate-500 hover:text-emerald-600 hover:bg-emerald-50'
                                }`}
                                title={u.isActive ? 'Deactivate user' : 'Reactivate user'}
                              >
                                {u.isActive ? <UserX className="w-4 h-4" /> : <UserCheck className="w-4 h-4" />}
                              </button>
                            </div>
                          ) : (
                            <span
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-100 text-slate-500 text-[11px] font-medium"
                              title="Higher or equal rank accounts cannot be modified by your role"
                            >
                              <Lock className="w-3 h-3" /> Protected
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                  {filteredUsers.length === 0 && (
                    <tr>
                      <td colSpan={6} className="py-8 text-center text-slate-400">
                        No users found matching query.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: ROLE PERMISSION MATRIX (Requirement 6) */}
      {activeTab === 'roles_matrix' && (
        <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-xs space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-200 pb-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900 uppercase font-display">
                Configurable Role Permission Matrix
              </h2>
              <p className="text-xs text-slate-500">
                Review and configure granted permissions for each of the 8 standard roles in the system.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            {roles.map((r) => {
              const isSuper = r.id === 'role_super_admin';
              const allowed = canConfigureRole(r);
              const summary = getRoleSummary(r);
              return (
                <div key={r.id} className="p-4 bg-slate-50 rounded-xl border border-slate-200 flex flex-col justify-between gap-3">
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-slate-900 text-sm font-display">{r.name}</span>
                      {isSuper ? (
                        <span className="text-[10px] bg-amber-100 text-amber-800 font-bold px-1.5 py-0.5 rounded font-mono">
                          ALL (*)
                        </span>
                      ) : (
                        <span className="text-[10px] text-slate-500 font-mono tabular-nums">
                          {r.permissions.length} perms
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-slate-700 leading-relaxed">
                      <span className="font-semibold text-emerald-700">Can do:</span> {summary.canDo}
                    </p>
                    <p className="text-[11px] text-slate-500 leading-relaxed">
                      <span className="font-semibold text-slate-700">Cannot do:</span> {summary.cannotDo}
                    </p>
                  </div>

                  {allowed ? (
                    <button
                      type="button"
                      onClick={() => {
                        setEditingRole(r);
                        setRolePermissions([...r.permissions]);
                      }}
                      className="mt-1 px-3 py-1.5 bg-white text-[#171717] hover:bg-[#f4f4f5] border border-neutral-900/[0.10] rounded-lg text-xs font-bold transition-colors cursor-pointer w-full text-center font-display"
                    >
                      Configure Permissions
                    </button>
                  ) : (
                    <div className="mt-1 px-3 py-1.5 bg-amber-50 text-amber-800 border border-amber-200 rounded-lg text-[11px] font-semibold text-center flex items-center justify-center gap-1">
                      <Lock className="w-3 h-3" />
                      {isSuper ? 'System Protected Role' : 'Higher / Equal Rank Locked'}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 3: SECURITY POLICIES & TIMEOUT (Requirement 24) */}
      {activeTab === 'security_settings' && (
        <form onSubmit={handleSaveSecuritySettings} className="bg-white border border-slate-200 rounded-2xl p-6 shadow-xs space-y-6 max-w-2xl">
          <div className="border-b border-slate-200 pb-3">
            <h2 className="text-base font-semibold text-slate-900 uppercase font-display">
              System Security & Inactivity Policies
            </h2>
            <p className="text-xs text-slate-500">
              Configure session auto-logout timeout, failed login lockout threshold, and password complexity.
            </p>
          </div>

          <div className="space-y-4">
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-700 font-display">
                Inactivity Auto-Logout Duration (Minutes)
              </label>
              <input
                type="number"
                min={1}
                max={60}
                value={inactivityTimeout}
                onChange={(e) => setInactivityTimeout(parseInt(e.target.value) || 5)}
                className="w-full bg-slate-50 border border-slate-200 text-slate-900 text-xs px-3.5 py-2 rounded-xl focus:ring-1 focus:ring-neutral-900/15 outline-none"
                required
              />
              <span className="text-[11px] text-slate-400">Default requirement: 5 minutes. User receives warning 60 seconds prior to expiration.</span>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-700 font-display">
                Max Failed Login Attempts Before Temporary Lockout
              </label>
              <input
                type="number"
                min={3}
                max={10}
                value={maxFailedAttempts}
                onChange={(e) => setMaxFailedAttempts(parseInt(e.target.value) || 5)}
                className="w-full bg-slate-50 border border-slate-200 text-slate-900 text-xs px-3.5 py-2 rounded-xl focus:ring-1 focus:ring-neutral-900/15 outline-none"
                required
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-700 font-display">
                Lockout Duration (Minutes)
              </label>
              <input
                type="number"
                min={5}
                max={60}
                value={lockoutDuration}
                onChange={(e) => setLockoutDuration(parseInt(e.target.value) || 15)}
                className="w-full bg-slate-50 border border-slate-200 text-slate-900 text-xs px-3.5 py-2 rounded-xl focus:ring-1 focus:ring-neutral-900/15 outline-none"
                required
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-700 font-display">
                Minimum Password Length
              </label>
              <input
                type="number"
                min={6}
                max={32}
                value={passMinLength}
                onChange={(e) => setPassMinLength(parseInt(e.target.value) || 8)}
                className="w-full bg-slate-50 border border-slate-200 text-slate-900 text-xs px-3.5 py-2 rounded-xl focus:ring-1 focus:ring-neutral-900/15 outline-none"
                required
              />
            </div>
          </div>

          <div className="flex justify-end pt-2">
            <button
              type="submit"
              className="px-6 py-2.5 bg-[#FACC15] hover:bg-[#EAB308] text-[#0F172A] font-bold text-xs rounded-xl shadow-xs transition-colors font-display cursor-pointer"
            >
              SAVE SECURITY POLICIES
            </button>
          </div>
        </form>
      )}

      {/* MODAL 1: ADD / EDIT USER MODAL (Global Backdrop Lock) */}
      {isUserModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-md overflow-y-auto">
          <div className="bg-white border border-slate-200 rounded-2xl p-6 max-w-2xl w-full shadow-2xl space-y-4 my-8 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-sm font-semibold text-slate-900 uppercase font-display">
                {editingUser ? `Edit User: ${editingUser.name}` : 'Add New Staff User'}
              </h3>
              <button onClick={() => setIsUserModalOpen(false)} className="text-slate-400 hover:text-slate-700 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleUserSubmit} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-700">Full Name</label>
                  <input
                    type="text"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 text-slate-900 text-xs px-3 py-2 rounded-xl focus:ring-1 focus:ring-neutral-900/15 outline-none"
                    placeholder="e.g. Ramesh Patil"
                    required
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-700">Username</label>
                  <input
                    type="text"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    disabled={Boolean(editingUser)}
                    className="w-full bg-slate-50 border border-slate-200 text-slate-900 text-xs px-3 py-2 rounded-xl focus:ring-1 focus:ring-neutral-900/15 outline-none disabled:opacity-60"
                    placeholder="e.g. ramesh"
                    required
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-700">Email Address</label>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 text-slate-900 text-xs px-3 py-2 rounded-xl focus:ring-1 focus:ring-neutral-900/15 outline-none"
                    placeholder="e.g. ramesh@thenitrostation.com"
                    required
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-700">Mobile Number</label>
                  <input
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 text-slate-900 text-xs px-3 py-2 rounded-xl focus:ring-1 focus:ring-neutral-900/15 outline-none"
                    placeholder="10-digit mobile"
                    required
                  />
                </div>

                <div className="space-y-1.5 sm:col-span-2">
                  <label className="text-xs font-semibold text-slate-700">Assigned Role</label>
                  <select
                    value={selectedRoleId}
                    onChange={(e) => setSelectedRoleId(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 text-slate-900 text-xs px-3 py-2 rounded-xl focus:ring-1 focus:ring-neutral-900/15 outline-none cursor-pointer"
                  >
                    {assignableRoles.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.name} — {r.permissions.length} role perms
                      </option>
                    ))}
                  </select>
                  {selectedRole && (
                    <div className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-[11px] space-y-0.5">
                      <p className="text-slate-700">
                        <span className="font-semibold text-emerald-700">Can do:</span> {getRoleSummary(selectedRole).canDo}
                      </p>
                      <p className="text-slate-500">
                        <span className="font-semibold text-slate-700">Cannot do:</span> {getRoleSummary(selectedRole).cannotDo}
                      </p>
                    </div>
                  )}
                </div>

                {!editingUser && (
                  <div className="space-y-1 sm:col-span-2">
                    <label className="text-xs font-semibold text-slate-700">Initial Password</label>
                    <input
                      type="password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="w-full bg-slate-50 border border-slate-200 text-slate-900 text-xs px-3 py-2 rounded-xl focus:ring-1 focus:ring-neutral-900/15 outline-none"
                      placeholder={`Min ${securitySettings?.passwordMinLength || 8} characters`}
                      required
                    />
                  </div>
                )}
              </div>

              {/* Inherited vs Additional vs Effective Permissions Preview */}
              <div className="border border-slate-200 rounded-xl p-4 bg-slate-50/50 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="text-xs font-bold text-slate-800 font-display block">
                      Individual Permission Overrides
                    </span>
                    <p className="text-[11px] text-slate-500">
                      Inherited: {inheritedPerms.length} | Additional: {additionalOverrides.length} | Effective Total: {effectivePermissions.length}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        const addable = ALL_PERMISSION_IDS.filter((id) => !inheritedPerms.includes(id));
                        setCustomOverrides(Array.from(new Set([...customOverrides, ...addable])));
                      }}
                      className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 hover:bg-slate-100 text-[11px] font-semibold text-slate-700 cursor-pointer"
                    >
                      Select All
                    </button>
                    <button
                      type="button"
                      onClick={() => setCustomOverrides([])}
                      className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 hover:bg-slate-100 text-[11px] font-semibold text-slate-700 cursor-pointer"
                    >
                      Clear All
                    </button>
                  </div>
                </div>

                {/* Read-only Inherited Chips */}
                <div className="space-y-1">
                  <span className="text-[11px] font-semibold text-slate-600 block">
                    Inherited from {selectedRole?.name || 'Role'} ({inheritedPerms.length})
                  </span>
                  {inheritedPerms.length === 0 ? (
                    <p className="text-[11px] text-slate-400">No default permissions inherited.</p>
                  ) : (
                    <div className="flex flex-wrap gap-1 max-h-20 overflow-y-auto">
                      {inheritedPerms.map((id) => (
                        <span
                          key={id}
                          className="px-2 py-0.5 rounded bg-slate-200/70 text-slate-700 text-[10px] font-medium"
                        >
                          {PERMISSION_LABEL_MAP[id] || id}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                {/* Additional Permission Checkboxes */}
                <div className="space-y-2 max-h-56 overflow-y-auto pt-1 border-t border-slate-200">
                  {PERMISSION_GROUPS.map((grp) => {
                    const addableIds = grp.permissions
                      .map((p) => p.id)
                      .filter((id) => !inheritedPerms.includes(id));
                    return (
                      <div key={grp.name} className="space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] font-semibold text-slate-600">{grp.name}</span>
                          {addableIds.length > 0 && (
                            <div className="flex items-center gap-2 text-[10px] font-semibold">
                              <button
                                type="button"
                                onClick={() =>
                                  setCustomOverrides(Array.from(new Set([...customOverrides, ...addableIds])))
                                }
                                className="text-slate-600 hover:text-slate-900 cursor-pointer"
                              >
                                Select all
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setCustomOverrides(customOverrides.filter((id) => !addableIds.includes(id)))
                                }
                                className="text-slate-500 hover:text-rose-600 cursor-pointer"
                              >
                                Clear
                              </button>
                            </div>
                          )}
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                          {grp.permissions.map((p) => {
                            const isInherited = inheritedPerms.includes(p.id);
                            const isChecked = isInherited || customOverrides.includes(p.id);
                            return (
                              <label
                                key={p.id}
                                className={`flex items-center gap-2 p-1.5 border rounded-lg text-xs ${
                                  isInherited
                                    ? 'bg-slate-100 border-slate-200 text-slate-500 cursor-not-allowed'
                                    : 'bg-white border-slate-200 cursor-pointer hover:bg-slate-50'
                                }`}
                              >
                                <input
                                  type="checkbox"
                                  checked={isChecked}
                                  disabled={isInherited}
                                  onChange={(e) => {
                                    if (isInherited) return;
                                    if (e.target.checked) {
                                      setCustomOverrides([...customOverrides, p.id]);
                                    } else {
                                      setCustomOverrides(customOverrides.filter((x) => x !== p.id));
                                    }
                                  }}
                                  className="rounded text-[#b45309] focus:ring-neutral-900/15"
                                />
                                <span className="text-[11px] flex-1">{p.label}</span>
                                {isInherited && (
                                  <span className="text-[9px] font-semibold text-slate-500">Role</span>
                                )}
                              </label>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Live Effective Permissions Summary */}
                <div className="bg-white border border-slate-200 rounded-lg px-3 py-2 text-[11px] text-slate-600">
                  <span className="font-semibold text-slate-900">
                    Effective access preview ({effectivePermissions.length} total):
                  </span>{' '}
                  {effectivePermissions.length === 0
                    ? 'No permissions granted.'
                    : `${effectivePermissions.slice(0, 6).map((id) => PERMISSION_LABEL_MAP[id] || id).join(', ')}${effectivePermissions.length > 6 ? `, +${effectivePermissions.length - 6} more` : ''}`}
                </div>
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsUserModalOpen(false)}
                  className="px-4 py-2 bg-slate-100 text-slate-700 hover:bg-slate-200 rounded-xl text-xs font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-[#FACC15] hover:bg-[#EAB308] text-[#0F172A] font-bold text-xs rounded-xl shadow-xs transition-colors font-display cursor-pointer"
                >
                  {editingUser ? 'SAVE CHANGES' : 'CREATE USER'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 2: PASSWORD RESET MODAL (Requirement 10) */}
      {resetModalUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-md">
          <div className="bg-white border border-slate-200 rounded-2xl p-6 max-w-md w-full shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-sm font-semibold text-slate-900 uppercase font-display flex items-center gap-2">
                <Key className="w-5 h-5 text-amber-600" />
                Reset Password: {resetModalUser.name}
              </h3>
              <button onClick={() => setResetModalUser(null)} className="text-slate-400 hover:text-slate-700 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-slate-600">
              Set a new secure password for <span className="font-bold">@{resetModalUser.username}</span>. Existing password cannot be viewed.
            </p>

            <form onSubmit={handleResetPassword} className="space-y-4">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-700">New Password</label>
                <input
                  type="text"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 text-slate-900 text-xs px-3 py-2 rounded-xl focus:ring-1 focus:ring-amber-500 outline-none font-mono"
                  placeholder={`Min ${securitySettings?.passwordMinLength || 8} chars`}
                  required
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setResetModalUser(null)}
                  className="px-4 py-2 bg-slate-100 text-slate-700 hover:bg-slate-200 rounded-xl text-xs font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs rounded-xl shadow-xs transition-colors font-display cursor-pointer"
                >
                  CONFIRM RESET
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 3: DEACTIVATE CONFIRMATION MODAL (Requirements 8 & 17) */}
      {deactivateModalUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-md">
          <div className="bg-white border border-slate-200 rounded-2xl p-6 max-w-md w-full shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-sm font-semibold text-slate-900 uppercase font-display flex items-center gap-2">
                <AlertTriangle className="w-5 h-5 text-rose-600" />
                {deactivateModalUser.isActive ? 'Deactivate User Account' : 'Reactivate User Account'}
              </h3>
              <button onClick={() => setDeactivateModalUser(null)} className="text-slate-400 hover:text-slate-700 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-slate-600">
              {deactivateModalUser.isActive ? (
                <>
                  Are you sure you want to deactivate <span className="font-bold text-slate-900">{deactivateModalUser.name}</span>?
                  Deactivating this user will terminate their active sessions and block new logins. All historical bookings, payments, and audit logs will remain intact.
                </>
              ) : (
                <>
                  Are you sure you want to reactivate <span className="font-bold text-slate-900">{deactivateModalUser.name}</span>?
                  This user will regain access according to their assigned role and permissions.
                </>
              )}
            </p>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setDeactivateModalUser(null)}
                className="px-4 py-2 bg-slate-100 text-slate-700 hover:bg-slate-200 rounded-xl text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => handleToggleActive(deactivateModalUser)}
                className={`px-4 py-2 font-bold text-xs rounded-xl shadow-xs transition-colors font-display cursor-pointer text-white ${
                  deactivateModalUser.isActive ? 'bg-rose-600 hover:bg-rose-700' : 'bg-emerald-600 hover:bg-emerald-700'
                }`}
              >
                {deactivateModalUser.isActive ? 'CONFIRM DEACTIVATE' : 'CONFIRM REACTIVATE'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 4: ROLE PERMISSION CONFIGURATION MODAL */}
      {editingRole && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-md overflow-y-auto">
          <div className="bg-white border border-slate-200 rounded-2xl p-6 max-w-2xl w-full shadow-2xl space-y-4 my-8 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-sm font-semibold text-slate-900 uppercase font-display">
                Configure Role: {editingRole.name}
              </h3>
              <button onClick={() => setEditingRole(null)} className="text-slate-400 hover:text-slate-700 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs text-slate-500">
                Customize permissions inherited by staff assigned <span className="font-bold">{editingRole.name}</span> ({rolePermissions.length} selected).
              </p>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setRolePermissions([...ALL_PERMISSION_IDS])}
                  className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-[11px] font-semibold text-slate-700 cursor-pointer"
                >
                  Select All
                </button>
                <button
                  type="button"
                  onClick={() => setRolePermissions([])}
                  className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-[11px] font-semibold text-slate-700 cursor-pointer"
                >
                  Clear All
                </button>
              </div>
            </div>

            <form onSubmit={handleSaveRolePermissions} className="space-y-4">
              <div className="space-y-4 max-h-[60vh] overflow-y-auto pr-1">
                {PERMISSION_GROUPS.map((grp) => {
                  const groupIds = grp.permissions.map((p) => p.id);
                  return (
                    <div key={grp.name} className="border border-slate-200 rounded-xl p-3 bg-slate-50/50 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-semibold text-slate-600">{grp.name}</span>
                        <div className="flex items-center gap-2 text-[10px] font-semibold">
                          <button
                            type="button"
                            onClick={() =>
                              setRolePermissions(Array.from(new Set([...rolePermissions, ...groupIds])))
                            }
                            className="text-slate-600 hover:text-slate-900 cursor-pointer"
                          >
                            Select all
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setRolePermissions(rolePermissions.filter((id) => !groupIds.includes(id)))
                            }
                            className="text-slate-500 hover:text-rose-600 cursor-pointer"
                          >
                            Clear
                          </button>
                        </div>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                        {grp.permissions.map((p) => {
                          const isChecked = rolePermissions.includes(p.id);
                          return (
                            <label key={p.id} className="flex items-center gap-2 p-1.5 bg-white border border-slate-200 rounded-lg text-xs cursor-pointer hover:bg-slate-50">
                              <input
                                type="checkbox"
                                checked={isChecked}
                                onChange={(e) => {
                                  if (e.target.checked) {
                                    setRolePermissions([...rolePermissions, p.id]);
                                  } else {
                                    setRolePermissions(rolePermissions.filter((x) => x !== p.id));
                                  }
                                }}
                                className="rounded text-[#b45309] focus:ring-neutral-900/15"
                              />
                              <span className="text-slate-800 text-[11px]">{p.label}</span>
                            </label>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setEditingRole(null)}
                  className="px-4 py-2 bg-slate-100 text-slate-700 hover:bg-slate-200 rounded-xl text-xs font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-[#FACC15] hover:bg-[#EAB308] text-[#0F172A] font-bold text-xs rounded-xl shadow-xs transition-colors font-display cursor-pointer"
                >
                  SAVE ROLE PERMISSIONS
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
