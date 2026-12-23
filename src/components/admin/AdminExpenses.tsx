import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Plus,
  Search,
  Download,
  FileSpreadsheet,
  FileText,
  XCircle,
  Eye,
  Pencil,
  Upload,
  CalendarClock,
  CheckCircle2,
  PauseCircle,
  PlayCircle,
  Tags,
  Paperclip,
  X,
  AlertTriangle,
  Trash2,
  Ban,
  RotateCcw,
  Check
} from 'lucide-react';
import { adminApi } from '../../services/api';
import { useRealtimeAvailability } from '../../services/realtime';
import { HoldToConfirmButton } from '../ui/hold-to-confirm-button';
import {
  ExpenseRecord,
  ExpenseDashboardSummary,
  ExpenseCategoriesResponse,
  ExpenseCategoryItem,
  FinanceDatePreset,
  RecurringExpenseMonthView
} from '../../../shared/types';
import {
  formatINR,
  formatDateIN,
  formatTime12hIN,
  formatDateTimeIN,
  getTodayIST,
  getCurrentTimeIST24,
  resolveFinanceDatePreset,
  exportToCSV,
  exportToExcel,
  exportToPDF
} from '../../utils/financeExport';
import { useLockBodyScroll } from '../../utils/adminScrollLock';
import { FinanceDateRangeBar } from './FinanceDateRangeBar';

interface AdminExpensesProps {
  currentUserName?: string;
  userPermissions?: string[];
  onRefreshGlobal?: () => void;
}

const DEFAULT_FALLBACK_CATEGORIES = [
  'Electricity Bill',
  'Internet Bill',
  'Shop Rent',
  'Snacks Purchase',
  'Beverages Purchase',
  'Food & Inventory',
  'Gaming Equipment Repair',
  'Controller Repair',
  'VR Equipment Maintenance',
  'Racing Simulator Maintenance',
  'Cleaning Expenses',
  'Staff Salary',
  'Marketing & Advertising',
  'Transportation',
  'Stationery',
  'Software & Subscription',
  'Miscellaneous Expenses'
];

export const AdminExpenses: React.FC<AdminExpensesProps> = ({
  currentUserName,
  onRefreshGlobal
}) => {
  const initialRange = resolveFinanceDatePreset('this_month');
  const [activeTab, setActiveTab] = useState<'daily' | 'recurring' | 'categories'>('daily');

  // Date range & filters
  const [preset, setPreset] = useState<FinanceDatePreset>('this_month');
  const [startDate, setStartDate] = useState(initialRange.startDate);
  const [endDate, setEndDate] = useState(initialRange.endDate);
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [paymentFilter, setPaymentFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [showVoided, setShowVoided] = useState(true);

  // Data
  const [expenses, setExpenses] = useState<ExpenseRecord[]>([]);
  const [summary, setSummary] = useState<ExpenseDashboardSummary | null>(null);
  const [categories, setCategories] = useState<ExpenseCategoriesResponse>({
    defaultCategories: DEFAULT_FALLBACK_CATEGORIES,
    customCategories: [],
    disabledCategories: [],
    activeCategories: DEFAULT_FALLBACK_CATEGORIES,
    allCategories: DEFAULT_FALLBACK_CATEGORIES,
    items: DEFAULT_FALLBACK_CATEGORIES.map((name) => ({
      name,
      isDefault: true,
      isDisabled: false,
      usageCount: 0
    }))
  });

  // Recurring bills state
  const [recurringMonth, setRecurringMonth] = useState(getTodayIST().slice(0, 7));
  const [recurringList, setRecurringList] = useState<RecurringExpenseMonthView[]>([]);

  // UI state
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [modalError, setModalError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Add / Edit Expense modal
  const [showExpenseModal, setShowExpenseModal] = useState(false);
  const [editingExpense, setEditingExpense] = useState<ExpenseRecord | null>(null);
  const [formTitle, setFormTitle] = useState('');
  const [formCategory, setFormCategory] = useState('Electricity Bill');
  const [formAmount, setFormAmount] = useState('');
  const [formPaymentMethod, setFormPaymentMethod] = useState<'Cash' | 'UPI' | 'Bank Transfer' | 'Other'>('UPI');
  const [formPaymentStatus, setFormPaymentStatus] = useState<'paid' | 'pending' | 'unpaid'>('paid');
  const [formDate, setFormDate] = useState(getTodayIST());
  const [formTime, setFormTime] = useState(getCurrentTimeIST24());
  const [formVendor, setFormVendor] = useState('');
  const [formInvoiceNumber, setFormInvoiceNumber] = useState('');
  const [formReference, setFormReference] = useState('');
  const [formDescription, setFormDescription] = useState('');
  const [formNotes, setFormNotes] = useState('');
  const [formInvoiceUrl, setFormInvoiceUrl] = useState('');
  const [formEditReason, setFormEditReason] = useState('');
  const [uploadingInvoice, setUploadingInvoice] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // View Expense details modal
  const [viewingExpense, setViewingExpense] = useState<ExpenseRecord | null>(null);

  // Void Expense modal
  const [voidTarget, setVoidTarget] = useState<ExpenseRecord | null>(null);
  const [voidReason, setVoidReason] = useState('');

  // Recurring modal (create / edit / delete)
  const [showRecurringModal, setShowRecurringModal] = useState(false);
  const [editingRecurring, setEditingRecurring] = useState<RecurringExpenseMonthView | null>(null);
  const [recTitle, setRecTitle] = useState('');
  const [recCategory, setRecCategory] = useState('Electricity Bill');
  const [recExpectedAmount, setRecExpectedAmount] = useState('');
  const [recVendor, setRecVendor] = useState('');
  const [recDueDay, setRecDueDay] = useState('5');
  const [recMethod, setRecMethod] = useState<'Cash' | 'UPI' | 'Bank Transfer' | 'Other'>('UPI');
  const [recReminderDays, setRecReminderDays] = useState('5');
  const [recNotes, setRecNotes] = useState('');
  const [recEditReason, setRecEditReason] = useState('');
  const [deleteRecurringTarget, setDeleteRecurringTarget] = useState<RecurringExpenseMonthView | null>(null);

  // Confirm Recurring Payment modal
  const [confirmPayTarget, setConfirmPayTarget] = useState<RecurringExpenseMonthView | null>(null);
  const [payActualAmount, setPayActualAmount] = useState('');
  const [payDate, setPayDate] = useState(getTodayIST());
  const [payTime, setPayTime] = useState(getCurrentTimeIST24());
  const [payMethod, setPayMethod] = useState<'Cash' | 'UPI' | 'Bank Transfer' | 'Other'>('UPI');
  const [payRef, setPayRef] = useState('');
  const [payInvoiceNo, setPayInvoiceNo] = useState('');
  const [payInvoiceUrl, setPayInvoiceUrl] = useState('');
  const [payNotes, setPayNotes] = useState('');

  // Expense Category management state
  const [newCategoryName, setNewCategoryName] = useState('');
  const [categorySearch, setCategorySearch] = useState('');
  const [categoryStatusFilter, setCategoryStatusFilter] = useState<'all' | 'active' | 'disabled'>('all');
  const [editingCategoryName, setEditingCategoryName] = useState<string | null>(null);
  const [editCategoryValue, setEditCategoryValue] = useState('');
  const [deleteCategoryTarget, setDeleteCategoryTarget] = useState<ExpenseCategoryItem | null>(null);
  const [reassignCategoryTo, setReassignCategoryTo] = useState('');
  const [categoryBusyName, setCategoryBusyName] = useState<string | null>(null);
  const [inlineCatMode, setInlineCatMode] = useState<null | 'add' | 'edit'>(null);
  const [inlineCatTarget, setInlineCatTarget] = useState<'expense' | 'recurring' | null>(null);
  const [inlineCatInput, setInlineCatInput] = useState('');
  const [inlineCatBusy, setInlineCatBusy] = useState(false);

  const anyModalOpen = Boolean(
    showExpenseModal ||
      viewingExpense ||
      voidTarget ||
      showRecurringModal ||
      confirmPayTarget ||
      deleteRecurringTarget ||
      deleteCategoryTarget
  );

  useLockBodyScroll(anyModalOpen);

  useEffect(() => {
    if (!anyModalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !submitting) {
        if (deleteCategoryTarget) {
          setDeleteCategoryTarget(null);
          setModalError(null);
          return;
        }
        if (inlineCatMode) {
          setInlineCatMode(null);
          setInlineCatTarget(null);
          setInlineCatInput('');
          return;
        }
        setShowExpenseModal(false);
        setViewingExpense(null);
        setVoidTarget(null);
        setShowRecurringModal(false);
        setConfirmPayTarget(null);
        setDeleteRecurringTarget(null);
        setModalError(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [anyModalOpen, submitting, deleteCategoryTarget, inlineCatMode]);

  const showToast = (msg: string) => {
    setSuccessMsg(msg);
    setTimeout(() => setSuccessMsg((prev) => (prev === msg ? null : prev)), 4000);
  };

  const normalizeCategoriesResponse = (catData: any): ExpenseCategoriesResponse => {
    const defaultCats = Array.isArray(catData?.defaultCategories) ? catData.defaultCategories : DEFAULT_FALLBACK_CATEGORIES;
    const customCats = Array.isArray(catData?.customCategories) ? catData.customCategories : [];
    const allCats = Array.isArray(catData?.allCategories) ? catData.allCategories : [...defaultCats, ...customCats];
    const disabledCats = Array.isArray(catData?.disabledCategories) ? catData.disabledCategories : [];
    const disabledSet = new Set(disabledCats.map((c: string) => c.toLowerCase()));
    const activeCats = Array.isArray(catData?.activeCategories)
      ? catData.activeCategories
      : allCats.filter((c: string) => !disabledSet.has(c.toLowerCase()));
    const items: ExpenseCategoryItem[] = Array.isArray(catData?.items)
      ? catData.items
      : allCats.map((name: string) => ({
          name,
          isDefault: defaultCats.some((d: string) => d.toLowerCase() === name.toLowerCase()),
          isDisabled: disabledSet.has(name.toLowerCase()),
          usageCount: 0
        }));
    return {
      defaultCategories: defaultCats,
      customCategories: customCats,
      disabledCategories: disabledCats,
      activeCategories: activeCats,
      allCategories: allCats,
      items
    };
  };

  const fetchAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [expData, dashData, catData, recData] = await Promise.all([
        adminApi.getExpenses({
          preset,
          fromDate: preset === 'custom' ? startDate : undefined,
          toDate: preset === 'custom' ? endDate : undefined,
          category: categoryFilter,
          paymentMethod: paymentFilter,
          paymentStatus: statusFilter,
          search: searchQuery || undefined,
          includeVoided: showVoided
        }),
        adminApi.getExpenseDashboard(
          preset,
          preset === 'custom' ? startDate : undefined,
          preset === 'custom' ? endDate : undefined
        ),
        adminApi.getExpenseCategories(),
        adminApi.getRecurringExpenses(recurringMonth)
      ]);
      setExpenses(Array.isArray(expData) ? expData : []);
      setSummary(dashData || null);
      if (catData?.allCategories) setCategories(normalizeCategoriesResponse(catData));
      setRecurringList(Array.isArray(recData) ? recData : []);
    } catch (err: any) {
      setError(err.message || 'Failed to load expense records');
    } finally {
      setLoading(false);
    }
  }, [preset, startDate, endDate, categoryFilter, paymentFilter, statusFilter, searchQuery, showVoided, recurringMonth]);

  useEffect(() => {
    fetchAll();
  }, [fetchAll]);

  useRealtimeAvailability((event) => {
    if (event.type === 'EXPENSE_UPDATED') {
      fetchAll();
    }
  });

  const activeCategoryChoices = useMemo(() => {
    return categories.activeCategories.length > 0 ? categories.activeCategories : categories.allCategories;
  }, [categories]);

  const expenseModalCategoryOptions = useMemo(() => {
    const base = [...activeCategoryChoices];
    if (formCategory && !base.some((c) => c.toLowerCase() === formCategory.toLowerCase())) {
      base.unshift(formCategory);
    }
    return base;
  }, [activeCategoryChoices, formCategory]);

  const recurringModalCategoryOptions = useMemo(() => {
    const base = [...activeCategoryChoices];
    if (recCategory && !base.some((c) => c.toLowerCase() === recCategory.toLowerCase())) {
      base.unshift(recCategory);
    }
    return base;
  }, [activeCategoryChoices, recCategory]);

  const openCreateModal = () => {
    setEditingExpense(null);
    setFormTitle('');
    setFormCategory(activeCategoryChoices[0] || 'Electricity Bill');
    setFormAmount('');
    setFormPaymentMethod('UPI');
    setFormPaymentStatus('paid');
    setFormDate(getTodayIST());
    setFormTime(getCurrentTimeIST24());
    setFormVendor('');
    setFormInvoiceNumber('');
    setFormReference('');
    setFormDescription('');
    setFormNotes('');
    setFormInvoiceUrl('');
    setFormEditReason('');
    setError(null);
    setModalError(null);
    setInlineCatMode(null);
    setInlineCatTarget(null);
    setInlineCatInput('');
    setShowExpenseModal(true);
  };

  const openEditModal = (exp: ExpenseRecord) => {
    setEditingExpense(exp);
    setFormTitle(exp.title || exp.description);
    setFormCategory(exp.category);
    setFormAmount(String(exp.amount));
    setFormPaymentMethod(exp.paymentMethod);
    setFormPaymentStatus(exp.paymentStatus || 'paid');
    setFormDate(exp.date);
    setFormTime(exp.time || '12:00');
    setFormVendor(exp.vendorName || '');
    setFormInvoiceNumber(exp.invoiceNumber || '');
    setFormReference(exp.referenceNumber || '');
    setFormDescription(exp.description);
    setFormNotes(exp.notes || '');
    setFormInvoiceUrl(exp.invoiceUrl || '');
    setFormEditReason('');
    setError(null);
    setModalError(null);
    setInlineCatMode(null);
    setInlineCatTarget(null);
    setInlineCatInput('');
    setShowExpenseModal(true);
  };

  const handleInvoiceFileSelect = async (
    file: File | undefined,
    onDone: (url: string) => void
  ) => {
    if (!file) return;
    setUploadingInvoice(true);
    setModalError(null);
    try {
      const res = await adminApi.uploadExpenseInvoice(file);
      onDone(res.url);
      showToast('Invoice / receipt uploaded securely.');
    } catch (err: any) {
      setModalError(err.message || 'Invoice upload failed');
    } finally {
      setUploadingInvoice(false);
    }
  };

  const handleSubmitExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    const numericAmount = parseFloat(formAmount);
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      setModalError('Enter a valid expense amount greater than ₹0.');
      return;
    }
    if (!formTitle.trim()) {
      setModalError('Expense title is required.');
      return;
    }
    if (editingExpense && !formEditReason.trim()) {
      setModalError('Please enter a modification reason for the financial audit log.');
      return;
    }

    setSubmitting(true);
    setModalError(null);
    try {
      if (editingExpense) {
        await adminApi.updateExpense(editingExpense.id, {
          title: formTitle.trim(),
          category: formCategory,
          amount: numericAmount,
          paymentMethod: formPaymentMethod,
          paymentStatus: formPaymentStatus,
          date: formDate,
          time: formTime,
          vendorName: formVendor.trim(),
          invoiceNumber: formInvoiceNumber.trim(),
          referenceNumber: formReference.trim(),
          description: formDescription.trim() || formTitle.trim(),
          notes: formNotes.trim(),
          invoiceUrl: formInvoiceUrl.trim(),
          reason: formEditReason.trim()
        });
        showToast('Expense updated and logged to Financial Audit History.');
      } else {
        await adminApi.createExpense({
          title: formTitle.trim(),
          category: formCategory,
          amount: numericAmount,
          paymentMethod: formPaymentMethod,
          paymentStatus: formPaymentStatus,
          date: formDate,
          time: formTime,
          vendorName: formVendor.trim() || undefined,
          invoiceNumber: formInvoiceNumber.trim() || undefined,
          referenceNumber: formReference.trim() || undefined,
          description: formDescription.trim() || formTitle.trim(),
          notes: formNotes.trim() || undefined,
          invoiceUrl: formInvoiceUrl.trim() || undefined
        });
        showToast('Expense recorded successfully.');
      }
      setShowExpenseModal(false);
      await fetchAll();
      onRefreshGlobal?.();
    } catch (err: any) {
      setModalError(err.message || 'Failed to save expense');
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmVoid = async () => {
    if (!voidTarget || !voidReason.trim()) return;
    setSubmitting(true);
    setModalError(null);
    try {
      await adminApi.voidExpense(voidTarget.id, voidReason.trim());
      setVoidTarget(null);
      setVoidReason('');
      showToast('Expense voided (reversal recorded in Audit History).');
      await fetchAll();
      onRefreshGlobal?.();
    } catch (err: any) {
      setModalError(err.message || 'Failed to void expense');
    } finally {
      setSubmitting(false);
    }
  };

  const openCreateRecurring = () => {
    setEditingRecurring(null);
    setRecTitle('');
    const preferredCat = activeCategoryChoices.find((c) => c.toLowerCase() === 'shop rent') || activeCategoryChoices[0] || 'Shop Rent';
    setRecCategory(preferredCat);
    setRecExpectedAmount('');
    setRecVendor('');
    setRecDueDay('5');
    setRecMethod('Bank Transfer');
    setRecReminderDays('5');
    setRecNotes('');
    setRecEditReason('');
    setModalError(null);
    setError(null);
    setInlineCatMode(null);
    setInlineCatTarget(null);
    setInlineCatInput('');
    setShowRecurringModal(true);
  };

  const openEditRecurring = (item: RecurringExpenseMonthView) => {
    setEditingRecurring(item);
    setRecTitle(item.title);
    setRecCategory(item.category);
    setRecExpectedAmount(String(item.expectedAmount));
    setRecVendor(item.vendorName);
    setRecDueDay(String(item.dueDayOfMonth));
    setRecMethod(item.paymentMethod);
    setRecReminderDays(String(item.reminderDaysBefore ?? 5));
    setRecNotes(item.notes || '');
    setRecEditReason('');
    setModalError(null);
    setError(null);
    setInlineCatMode(null);
    setInlineCatTarget(null);
    setInlineCatInput('');
    setShowRecurringModal(true);
  };

  const handleSubmitRecurring = async (e: React.FormEvent) => {
    e.preventDefault();
    const amt = parseFloat(recExpectedAmount);
    if (!recTitle.trim()) {
      setModalError('Enter a bill title (e.g. Shop Rent or Electricity Bill).');
      return;
    }
    if (!Number.isFinite(amt) || amt <= 0) {
      setModalError('Enter a valid expected amount greater than ₹0.');
      return;
    }
    const parsedDueDay = parseInt(recDueDay, 10);
    if (!Number.isFinite(parsedDueDay) || parsedDueDay < 1 || parsedDueDay > 31) {
      setModalError('Due day of month must be between 1 and 31.');
      return;
    }
    const parsedReminder = recReminderDays.trim() === '' ? 5 : parseInt(recReminderDays, 10);
    if (!Number.isFinite(parsedReminder) || parsedReminder < 0 || parsedReminder > 20) {
      setModalError('Reminder days before due must be between 0 and 20.');
      return;
    }

    setSubmitting(true);
    setModalError(null);
    try {
      if (editingRecurring) {
        await adminApi.updateRecurringExpense(editingRecurring.id, {
          title: recTitle.trim(),
          category: recCategory,
          expectedAmount: amt,
          vendorName: recVendor.trim() || 'General Vendor',
          dueDayOfMonth: parsedDueDay,
          paymentMethod: recMethod,
          reminderDaysBefore: parsedReminder,
          notes: recNotes.trim(),
          reason: recEditReason.trim() || 'Updated recurring bill schedule'
        });
        showToast('Recurring bill schedule updated.');
      } else {
        await adminApi.createRecurringExpense({
          title: recTitle.trim(),
          category: recCategory,
          expectedAmount: amt,
          vendorName: recVendor.trim() || 'General Vendor',
          dueDayOfMonth: parsedDueDay,
          paymentMethod: recMethod,
          reminderDaysBefore: parsedReminder,
          notes: recNotes.trim() || undefined
        });
        setActiveTab('recurring');
        showToast('Recurring monthly bill added (never auto-marked paid).');
      }
      setShowRecurringModal(false);
      await fetchAll();
      onRefreshGlobal?.();
    } catch (err: any) {
      setModalError(err.message || 'Failed to save recurring bill');
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmDeleteRecurring = async () => {
    if (!deleteRecurringTarget) return;
    setSubmitting(true);
    setModalError(null);
    try {
      await adminApi.deleteRecurringExpense(deleteRecurringTarget.id, 'Removed recurring bill schedule');
      setDeleteRecurringTarget(null);
      showToast('Recurring bill schedule removed. Past paid ledger records remain intact.');
      await fetchAll();
      onRefreshGlobal?.();
    } catch (err: any) {
      setModalError(err.message || 'Failed to delete recurring bill');
    } finally {
      setSubmitting(false);
    }
  };

  const openConfirmPayment = (item: RecurringExpenseMonthView) => {
    setConfirmPayTarget(item);
    setPayActualAmount(String(item.expectedAmount));
    setPayDate(getTodayIST());
    setPayTime(getCurrentTimeIST24());
    setPayMethod(item.paymentMethod);
    setPayRef('');
    setPayInvoiceNo('');
    setPayInvoiceUrl('');
    setPayNotes(item.notes || '');
    setModalError(null);
    setError(null);
  };

  const handleConfirmRecurringPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!confirmPayTarget) return;
    const amt = parseFloat(payActualAmount);
    if (!Number.isFinite(amt) || amt <= 0) {
      setModalError('Enter the actual amount paid.');
      return;
    }
    setSubmitting(true);
    setModalError(null);
    try {
      await adminApi.confirmRecurringExpensePayment(confirmPayTarget.id, {
        month: recurringMonth,
        actualAmount: amt,
        paymentDate: payDate,
        paymentTime: payTime,
        paymentMethod: payMethod,
        referenceNumber: payRef.trim() || undefined,
        invoiceNumber: payInvoiceNo.trim() || undefined,
        invoiceUrl: payInvoiceUrl.trim() || undefined,
        notes: payNotes.trim() || undefined
      });
      setConfirmPayTarget(null);
      showToast('Monthly bill payment confirmed and posted to Expense Ledger.');
      await fetchAll();
      onRefreshGlobal?.();
    } catch (err: any) {
      setModalError(err.message || 'Failed to confirm payment');
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleRecurring = async (item: RecurringExpenseMonthView) => {
    try {
      await adminApi.toggleRecurringExpense(item.id, !item.isActive);
      showToast(item.isActive ? 'Recurring bill paused.' : 'Recurring bill resumed.');
      await fetchAll();
    } catch (err: any) {
      setError(err.message || 'Failed to toggle recurring bill');
    }
  };

  const handleAddCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCategoryName.trim()) return;
    setSubmitting(true);
    setError(null);
    try {
      const updated = await adminApi.addExpenseCategory(newCategoryName.trim());
      setCategories(normalizeCategoriesResponse(updated));
      setNewCategoryName('');
      showToast('Expense category created.');
    } catch (err: any) {
      setError(err.message || 'Failed to add category');
    } finally {
      setSubmitting(false);
    }
  };

  const startEditCategory = (item: ExpenseCategoryItem) => {
    setEditingCategoryName(item.name);
    setEditCategoryValue(item.name);
    setError(null);
  };

  const handleSaveCategoryEdit = async (oldName: string) => {
    const cleanNew = editCategoryValue.trim();
    if (!cleanNew || cleanNew.length < 2) {
      setError('Category name must be at least 2 characters.');
      return;
    }
    if (cleanNew === oldName) {
      setEditingCategoryName(null);
      return;
    }
    setCategoryBusyName(oldName);
    setError(null);
    try {
      const updated = await adminApi.updateExpenseCategory(oldName, cleanNew);
      setCategories(normalizeCategoriesResponse(updated));
      setEditingCategoryName(null);
      showToast(`Category renamed to "${cleanNew}".`);
      await fetchAll();
    } catch (err: any) {
      setError(err.message || 'Failed to rename category');
    } finally {
      setCategoryBusyName(null);
    }
  };

  const handleToggleCategoryDisabled = async (item: ExpenseCategoryItem) => {
    setCategoryBusyName(item.name);
    setError(null);
    try {
      const updated = await adminApi.toggleExpenseCategory(item.name, !item.isDisabled);
      setCategories(normalizeCategoriesResponse(updated));
      showToast(
        !item.isDisabled
          ? `"${item.name}" disabled (hidden from new expenses; past records kept).`
          : `"${item.name}" re-enabled for new expenses.`
      );
    } catch (err: any) {
      setError(err.message || 'Failed to update category status');
    } finally {
      setCategoryBusyName(null);
    }
  };

  const openDeleteCategoryModal = (item: ExpenseCategoryItem) => {
    setDeleteCategoryTarget(item);
    setModalError(null);
    const otherActive = categories.items.filter(
      (c) => !c.isDisabled && c.name.toLowerCase() !== item.name.toLowerCase()
    );
    const fallback =
      otherActive.find((c) => c.name.toLowerCase() === 'miscellaneous expenses')?.name ||
      otherActive[0]?.name ||
      categories.items.find((c) => c.name.toLowerCase() !== item.name.toLowerCase())?.name ||
      '';
    setReassignCategoryTo(fallback);
  };

  const handleConfirmDeleteCategory = async () => {
    if (!deleteCategoryTarget) return;
    const deletedName = deleteCategoryTarget.name;
    const deletedLower = deletedName.toLowerCase();
    const replacementName = deleteCategoryTarget.usageCount > 0 ? reassignCategoryTo : undefined;
    setSubmitting(true);
    setModalError(null);
    try {
      const updated = await adminApi.deleteExpenseCategory(deletedName, replacementName);
      const normalized = normalizeCategoriesResponse(updated);
      setCategories(normalized);
      setDeleteCategoryTarget(null);
      const fallbackActive =
        replacementName ||
        normalized.activeCategories[0] ||
        normalized.allCategories[0] ||
        '';
      if (formCategory.toLowerCase() === deletedLower && fallbackActive) {
        setFormCategory(fallbackActive);
      }
      if (recCategory.toLowerCase() === deletedLower && fallbackActive) {
        setRecCategory(fallbackActive);
      }
      if (categoryFilter.toLowerCase() === deletedLower) {
        setCategoryFilter('all');
      }
      showToast(`Expense category "${deletedName}" deleted.`);
      await fetchAll();
    } catch (err: any) {
      setModalError(err.message || 'Failed to delete category');
    } finally {
      setSubmitting(false);
    }
  };

  const openInlineCategoryAdd = (target: 'expense' | 'recurring') => {
    setModalError(null);
    setInlineCatTarget(target);
    setInlineCatMode('add');
    setInlineCatInput('');
  };

  const openInlineCategoryEdit = (target: 'expense' | 'recurring', currentName: string) => {
    if (!currentName) return;
    setModalError(null);
    setInlineCatTarget(target);
    setInlineCatMode('edit');
    setInlineCatInput(currentName);
  };

  const closeInlineCategory = () => {
    setInlineCatMode(null);
    setInlineCatTarget(null);
    setInlineCatInput('');
  };

  const handleInlineCategorySave = async (
    target: 'expense' | 'recurring',
    currentName: string,
    setSelected: (name: string) => void
  ) => {
    const clean = inlineCatInput.trim();
    if (clean.length < 2 || clean.length > 60) {
      setModalError('Category name must be between 2 and 60 characters.');
      return;
    }
    setInlineCatBusy(true);
    setModalError(null);
    try {
      if (inlineCatMode === 'add') {
        const updated = await adminApi.addExpenseCategory(clean);
        const normalized = normalizeCategoriesResponse(updated);
        setCategories(normalized);
        const matched =
          normalized.allCategories.find((c) => c.toLowerCase() === clean.toLowerCase()) || clean;
        setSelected(matched);
        closeInlineCategory();
        showToast(`Category "${matched}" added and selected.`);
      } else if (inlineCatMode === 'edit' && inlineCatTarget === target) {
        if (clean === currentName) {
          closeInlineCategory();
          return;
        }
        const updated = await adminApi.updateExpenseCategory(currentName, clean);
        const normalized = normalizeCategoriesResponse(updated);
        setCategories(normalized);
        setSelected(clean);
        if (target === 'expense' && recCategory.toLowerCase() === currentName.toLowerCase()) {
          setRecCategory(clean);
        } else if (target === 'recurring' && formCategory.toLowerCase() === currentName.toLowerCase()) {
          setFormCategory(clean);
        }
        if (categoryFilter.toLowerCase() === currentName.toLowerCase()) {
          setCategoryFilter(clean);
        }
        closeInlineCategory();
        showToast(`Category renamed to "${clean}".`);
        await fetchAll();
      }
    } catch (err: any) {
      setModalError(err.message || 'Failed to save category');
    } finally {
      setInlineCatBusy(false);
    }
  };

  const openInlineCategoryDelete = (currentName: string) => {
    if (!currentName) return;
    const found = categories.items.find(
      (c) => c.name.toLowerCase() === currentName.toLowerCase()
    );
    const targetItem: ExpenseCategoryItem = found || {
      name: currentName,
      isDefault: false,
      isDisabled: false,
      usageCount: 0,
    };
    closeInlineCategory();
    openDeleteCategoryModal(targetItem);
  };

  const renderInlineCategoryField = (
    target: 'expense' | 'recurring',
    selectedValue: string,
    setSelectedValue: (val: string) => void,
    options: string[]
  ) => {
    const isActiveHere = inlineCatTarget === target && inlineCatMode !== null;
    const canDeleteCurrent = Boolean(selectedValue) && categories.items.length > 1;
    return (
      <div>
        <div className="flex items-center justify-between gap-2 mb-1">
          <label className="block text-xs font-semibold text-slate-700">Category *</label>
          <div className="inline-flex items-center gap-1">
            <button
              type="button"
              disabled={inlineCatBusy || submitting}
              onClick={() => openInlineCategoryAdd(target)}
              title="Add new category"
              className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[11px] font-semibold text-emerald-700 hover:bg-emerald-50 disabled:opacity-40 cursor-pointer"
            >
              <Plus className="w-3 h-3" />
              Add
            </button>
            <button
              type="button"
              disabled={inlineCatBusy || submitting || !selectedValue}
              onClick={() => openInlineCategoryEdit(target, selectedValue)}
              title="Edit selected category"
              className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[11px] font-semibold text-slate-600 hover:bg-slate-100 hover:text-slate-900 disabled:opacity-40 cursor-pointer"
            >
              <Pencil className="w-3 h-3" />
              Edit
            </button>
            <button
              type="button"
              disabled={inlineCatBusy || submitting || !canDeleteCurrent}
              onClick={() => openInlineCategoryDelete(selectedValue)}
              title="Delete selected category"
              className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[11px] font-semibold text-red-600 hover:bg-red-50 disabled:opacity-40 cursor-pointer"
            >
              <Trash2 className="w-3 h-3" />
              Delete
            </button>
          </div>
        </div>
        <select
          value={selectedValue}
          onChange={(e) => {
            setSelectedValue(e.target.value);
            if (inlineCatTarget === target && inlineCatMode === 'edit') {
              setInlineCatInput(e.target.value);
            }
          }}
          className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 bg-white focus:outline-none focus:border-slate-400"
        >
          {options.map((c) => {
            const isDis = categories.disabledCategories.some((d) => d.toLowerCase() === c.toLowerCase());
            return (
              <option key={c} value={c}>
                {isDis ? `${c} (Disabled)` : c}
              </option>
            );
          })}
        </select>

        {isActiveHere && (
          <div className="mt-2 p-2.5 rounded-lg border border-slate-200 bg-slate-50 space-y-2">
            <div className="text-[11px] font-semibold text-slate-700">
              {inlineCatMode === 'add' ? 'New category name' : `Rename "${selectedValue}"`}
            </div>
            <div className="flex items-center gap-1.5">
              <input
                type="text"
                value={inlineCatInput}
                onChange={(e) => setInlineCatInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleInlineCategorySave(target, selectedValue, setSelectedValue);
                  } else if (e.key === 'Escape') {
                    e.preventDefault();
                    closeInlineCategory();
                  }
                }}
                maxLength={60}
                autoFocus
                placeholder={inlineCatMode === 'add' ? 'e.g. Controller Batteries' : 'Updated category name'}
                className="flex-1 min-w-0 px-2.5 py-1.5 text-xs rounded-md border border-slate-300 bg-white text-slate-900 focus:outline-none focus:border-slate-500"
              />
              <button
                type="button"
                disabled={inlineCatBusy || inlineCatInput.trim().length < 2}
                onClick={() => handleInlineCategorySave(target, selectedValue, setSelectedValue)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 disabled:opacity-50 shrink-0 cursor-pointer"
              >
                <Check className="w-3.5 h-3.5" />
                {inlineCatBusy ? '...' : 'Save'}
              </button>
              <button
                type="button"
                disabled={inlineCatBusy}
                onClick={closeInlineCategory}
                className="px-2 py-1.5 rounded-md border border-slate-200 bg-white text-xs text-slate-600 hover:bg-slate-100 shrink-0 cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </div>
        )}
      </div>
    );
  };

  const filteredCategoryItems = useMemo(() => {
    const q = categorySearch.trim().toLowerCase();
    return categories.items.filter((item) => {
      if (categoryStatusFilter === 'active' && item.isDisabled) return false;
      if (categoryStatusFilter === 'disabled' && !item.isDisabled) return false;
      if (q && !item.name.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [categories.items, categorySearch, categoryStatusFilter]);

  const activeExpenses = useMemo(() => expenses.filter((e) => e.status === 'active'), [expenses]);
  const filteredTotal = useMemo(() => activeExpenses.reduce((s, e) => s + e.amount, 0), [activeExpenses]);

  const handleExport = (format: 'csv' | 'excel' | 'pdf') => {
    const meta = {
      title: 'Expense Register & Ledger Report',
      subtitle: 'The Nitro Station – Gaming Adda (Active & Voided Audit View)',
      dateRangeLabel: `${formatDateIN(startDate)} to ${formatDateIN(endDate)}`,
      generatedBy: currentUserName || 'Administrator',
      summaryKPIs: [
        { label: 'Filtered Active Total', value: formatINR(filteredTotal) },
        { label: 'Paid Bills', value: formatINR(summary?.paidBillsTotal || 0) },
        { label: 'Pending / Unpaid Bills', value: formatINR((summary?.pendingBillsTotal || 0) + (summary?.unpaidBillsTotal || 0)) },
        { label: 'Cash / UPI / Bank', value: `${formatINR(summary?.cashTotal || 0)} / ${formatINR(summary?.upiTotal || 0)} / ${formatINR(summary?.bankTotal || 0)}` }
      ]
    };
    const columns = [
      { key: 'expenseCode', label: 'Expense ID', format: (v: any, r: ExpenseRecord) => v || r.id.slice(-8).toUpperCase() },
      { key: 'date', label: 'Date', format: (v: string) => formatDateIN(v) },
      { key: 'time', label: 'Time', format: (v: string) => formatTime12hIN(v) },
      { key: 'title', label: 'Title', format: (v: string, r: ExpenseRecord) => v || r.description },
      { key: 'category', label: 'Category' },
      { key: 'vendorName', label: 'Vendor', format: (v: string) => v || '-' },
      { key: 'amount', label: 'Amount (₹)', format: (v: number) => formatINR(v) },
      { key: 'paymentMethod', label: 'Method' },
      { key: 'paymentStatus', label: 'Bill Status', format: (v: string) => (v || 'paid').toUpperCase() },
      { key: 'invoiceNumber', label: 'Invoice #', format: (v: string) => v || '-' },
      { key: 'referenceNumber', label: 'Txn Ref', format: (v: string) => v || '-' },
      { key: 'addedBy', label: 'Created By' },
      { key: 'status', label: 'Record Status', format: (v: string) => v.toUpperCase() }
    ];
    if (format === 'csv') exportToCSV('nitro_expenses_report', meta, columns, expenses);
    else if (format === 'excel') exportToExcel('nitro_expenses_report', meta, columns, expenses);
    else exportToPDF(meta, columns, expenses);
  };

  const recurringTotals = useMemo(() => {
    const active = recurringList.filter((r) => r.isActive);
    const estimated = active.reduce((s, r) => s + r.expectedAmount, 0);
    const paid = active.reduce((s, r) => s + (r.actualPaidAmount || 0), 0);
    const overdueCount = active.filter((r) => r.monthStatus === 'overdue').length;
    const dueSoonCount = active.filter((r) => r.monthStatus === 'due_soon').length;
    return { estimated, paid, overdueCount, dueSoonCount };
  }, [recurringList]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900 tracking-tight">Expense Management</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Track daily operating expenses, invoices, monthly recurring bills, and payment splits with immutable audit controls.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Add Expense
          </button>
          <button
            type="button"
            onClick={() => handleExport('pdf')}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <FileText className="w-3.5 h-3.5" />
            PDF
          </button>
          <button
            type="button"
            onClick={() => handleExport('excel')}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 bg-white text-slate-700 text-xs font-semibold hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            Excel
          </button>
          <button
            type="button"
            onClick={() => handleExport('csv')}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 bg-white text-slate-700 text-xs font-semibold hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            CSV
          </button>
        </div>
      </div>

      {/* Feedback banners */}
      {successMsg && (
        <div className="px-4 py-3 rounded-xl border border-emerald-200 bg-emerald-50 text-sm text-emerald-800 font-medium">
          {successMsg}
        </div>
      )}
      {error && (
        <div className="px-4 py-3 rounded-xl border border-red-200 bg-red-50 text-sm text-red-700 flex items-center justify-between gap-2">
          <span>{error}</span>
          <button type="button" onClick={() => setError(null)} className="text-red-500 hover:text-red-700 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Expense Dashboard Summary Strip (Today / Week / Month / Year) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">Today&apos;s Expenses</div>
          <div className="mt-1.5 font-mono tabular-nums text-xl font-bold text-slate-900">
            {formatINR(summary?.todayTotal || 0)}
          </div>
          <div className="mt-1 text-xs text-slate-500">IST ({formatDateIN(getTodayIST())})</div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">This Week</div>
          <div className="mt-1.5 font-mono tabular-nums text-xl font-bold text-slate-900">
            {formatINR(summary?.thisWeekTotal || 0)}
          </div>
          <div className="mt-1 text-xs text-slate-500">Rolling 7 days</div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">This Month</div>
          <div className="mt-1.5 font-mono tabular-nums text-xl font-bold text-slate-900">
            {formatINR(summary?.thisMonthTotal || 0)}
          </div>
          <div className="mt-1 text-xs text-slate-500">Calendar month to date</div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">This Year</div>
          <div className="mt-1.5 font-mono tabular-nums text-xl font-bold text-slate-900">
            {formatINR(summary?.thisYearTotal || 0)}
          </div>
          <div className="mt-1 text-xs text-slate-500">Active YTD total</div>
        </div>
      </div>

      {/* Sub-navigation Tabs */}
      <div className="flex items-center gap-1 border-b border-slate-200 overflow-x-auto no-scrollbar">
        <button
          type="button"
          onClick={() => setActiveTab('daily')}
          className={`px-4 py-2.5 text-sm font-semibold border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            activeTab === 'daily'
              ? 'border-slate-900 text-slate-900'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          Daily Expenses ({activeExpenses.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('recurring')}
          className={`inline-flex items-center gap-1.5 px-4 py-2.5 text-sm font-semibold border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            activeTab === 'recurring'
              ? 'border-slate-900 text-slate-900'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <CalendarClock className="w-4 h-4" />
          Monthly &amp; Recurring Bills ({recurringList.length})
          {recurringTotals.overdueCount > 0 && (
            <span className="ml-1 text-xs font-mono font-bold text-red-600">
              · {recurringTotals.overdueCount} overdue
            </span>
          )}
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('categories')}
          className={`inline-flex items-center gap-1.5 px-4 py-2.5 text-sm font-semibold border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            activeTab === 'categories'
              ? 'border-slate-900 text-slate-900'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <Tags className="w-4 h-4" />
          Categories ({categories.allCategories.length})
        </button>
      </div>

      {/* TAB 1: DAILY EXPENSES */}
      {activeTab === 'daily' && (
        <div className="space-y-4">
          <FinanceDateRangeBar
            preset={preset}
            startDate={startDate}
            endDate={endDate}
            onChange={(next) => {
              setPreset(next.preset);
              setStartDate(next.startDate);
              setEndDate(next.endDate);
            }}
            onRefresh={fetchAll}
            loading={loading}
          />

          {/* Period Bill Status & Payment Mode Summary */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <div className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-3">
                Bill Settlement Status (Selected Period)
              </div>
              <div className="grid grid-cols-3 gap-3 text-sm">
                <div>
                  <div className="text-xs text-slate-500">Paid ({summary?.paidBillsCount || 0})</div>
                  <div className="font-mono tabular-nums font-bold text-emerald-700 mt-0.5">
                    {formatINR(summary?.paidBillsTotal || 0)}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-slate-500">Pending ({summary?.pendingBillsCount || 0})</div>
                  <div className="font-mono tabular-nums font-bold text-amber-700 mt-0.5">
                    {formatINR(summary?.pendingBillsTotal || 0)}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-slate-500">Unpaid ({summary?.unpaidBillsCount || 0})</div>
                  <div className="font-mono tabular-nums font-bold text-red-700 mt-0.5">
                    {formatINR(summary?.unpaidBillsTotal || 0)}
                  </div>
                </div>
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <div className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-3">
                Payment Mode Split (Selected Period)
              </div>
              <div className="grid grid-cols-3 gap-3 text-sm">
                <div>
                  <div className="text-xs text-slate-500">Cash</div>
                  <div className="font-mono tabular-nums font-bold text-slate-900 mt-0.5">
                    {formatINR(summary?.cashTotal || 0)}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-slate-500">UPI</div>
                  <div className="font-mono tabular-nums font-bold text-slate-900 mt-0.5">
                    {formatINR(summary?.upiTotal || 0)}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-slate-500">Bank / Other</div>
                  <div className="font-mono tabular-nums font-bold text-slate-900 mt-0.5">
                    {formatINR((summary?.bankTotal || 0) + (summary?.otherTotal || 0))}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Search & Filter Toolbar */}
          <div className="bg-white border border-slate-200 rounded-xl p-3 flex flex-col lg:flex-row gap-2.5 items-stretch lg:items-center">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search by title, ID, vendor, invoice #, ref, or description..."
                className="w-full pl-9 pr-3 py-2 text-xs rounded-lg border border-slate-200 focus:outline-none focus:border-slate-400"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex items-center gap-1">
                <select
                  value={categoryFilter}
                  onChange={(e) => setCategoryFilter(e.target.value)}
                  className="px-2.5 py-2 text-xs rounded-lg border border-slate-200 bg-white text-slate-700 focus:outline-none"
                >
                  <option value="all">All Categories</option>
                  {categories.allCategories.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => setActiveTab('categories')}
                  title="Add, edit, or delete expense categories"
                  className="inline-flex items-center gap-1 px-2.5 py-2 text-xs font-semibold rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Tags className="w-3.5 h-3.5" />
                  <span>Manage</span>
                </button>
              </div>

              <select
                value={paymentFilter}
                onChange={(e) => setPaymentFilter(e.target.value)}
                className="px-2.5 py-2 text-xs rounded-lg border border-slate-200 bg-white text-slate-700 focus:outline-none"
              >
                <option value="all">All Methods</option>
                <option value="Cash">Cash</option>
                <option value="UPI">UPI</option>
                <option value="Bank Transfer">Bank Transfer</option>
                <option value="Other">Other</option>
              </select>

              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="px-2.5 py-2 text-xs rounded-lg border border-slate-200 bg-white text-slate-700 focus:outline-none"
              >
                <option value="all">All Bill Status</option>
                <option value="paid">Paid</option>
                <option value="pending">Pending</option>
                <option value="unpaid">Unpaid</option>
              </select>

              <label className="inline-flex items-center gap-1.5 text-xs text-slate-600 px-2 py-1.5 cursor-pointer select-none whitespace-nowrap">
                <input
                  type="checkbox"
                  checked={showVoided}
                  onChange={(e) => setShowVoided(e.target.checked)}
                  className="rounded border-slate-300"
                />
                Show voided
              </label>
            </div>
          </div>

          {/* Expenses Table */}
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    <th className="px-4 py-3">Date &amp; Time</th>
                    <th className="px-4 py-3">Expense / Vendor</th>
                    <th className="px-4 py-3">Category</th>
                    <th className="px-4 py-3 text-right">Amount</th>
                    <th className="px-4 py-3">Payment</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Recorded By</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {loading && expenses.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="px-4 py-10 text-center text-slate-400">
                        Loading expense ledger...
                      </td>
                    </tr>
                  ) : expenses.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="px-4 py-12 text-center">
                        <p className="text-sm font-medium text-slate-600">No expenses found for this period.</p>
                        <button
                          type="button"
                          onClick={openCreateModal}
                          className="mt-2 text-xs font-semibold text-slate-900 underline cursor-pointer"
                        >
                          Record your first expense
                        </button>
                      </td>
                    </tr>
                  ) : (
                    expenses.map((exp) => {
                      const isVoided = exp.status === 'voided';
                      const billStatus = exp.paymentStatus || 'paid';
                      return (
                        <tr
                          key={exp.id}
                          className={`hover:bg-slate-50/70 transition-colors ${isVoided ? 'opacity-55 bg-slate-50/40' : ''}`}
                        >
                          <td className="px-4 py-3 whitespace-nowrap">
                            <div className="font-mono tabular-nums text-xs font-semibold text-slate-900">
                              {formatDateIN(exp.date)}
                            </div>
                            <div className="font-mono text-[11px] text-slate-500">
                              {formatTime12hIN(exp.time || exp.createdAt)}
                            </div>
                          </td>
                          <td className="px-4 py-3 max-w-[260px]">
                            <div className={`font-semibold text-slate-900 truncate ${isVoided ? 'line-through' : ''}`}>
                              {exp.title || exp.description}
                            </div>
                            <div className="text-xs text-slate-500 flex items-center gap-2 mt-0.5 truncate">
                              <span className="font-mono text-[11px] text-slate-400">
                                {exp.expenseCode || exp.id.slice(-8).toUpperCase()}
                              </span>
                              {exp.vendorName && <span>· {exp.vendorName}</span>}
                              {exp.invoiceUrl && (
                                <a
                                  href={exp.invoiceUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-0.5 text-sky-700 hover:underline shrink-0"
                                  title="View uploaded invoice"
                                >
                                  <Paperclip className="w-3 h-3" />
                                  Bill
                                </a>
                              )}
                            </div>
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap text-xs font-medium text-slate-700">
                            {exp.category}
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap text-right">
                            <span
                              className={`font-mono tabular-nums font-bold ${
                                isVoided ? 'line-through text-slate-400' : 'text-slate-900'
                              }`}
                            >
                              {formatINR(exp.amount)}
                            </span>
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap">
                            <div className="text-xs font-medium text-slate-700">{exp.paymentMethod}</div>
                            {(exp.referenceNumber || exp.invoiceNumber) && (
                              <div className="font-mono text-[11px] text-slate-400 truncate max-w-[130px]">
                                {exp.invoiceNumber ? `Inv: ${exp.invoiceNumber}` : exp.referenceNumber}
                              </div>
                            )}
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap">
                            {isVoided ? (
                              <span className="text-xs font-semibold text-red-600">Voided</span>
                            ) : billStatus === 'paid' ? (
                              <span className="text-xs font-semibold text-emerald-700">Paid</span>
                            ) : billStatus === 'pending' ? (
                              <span className="text-xs font-semibold text-amber-700">Pending</span>
                            ) : (
                              <span className="text-xs font-semibold text-red-700">Unpaid</span>
                            )}
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap">
                            <div className="text-xs font-medium text-slate-700">{exp.addedBy}</div>
                            {exp.updatedBy && exp.updatedBy !== exp.addedBy && (
                              <div className="text-[11px] text-slate-400">Ed: {exp.updatedBy}</div>
                            )}
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap text-right">
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => setViewingExpense(exp)}
                                title="View full details"
                                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
                              >
                                <Eye className="w-4 h-4" />
                              </button>
                              {!isVoided && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => openEditModal(exp)}
                                    title="Edit expense (requires audit reason)"
                                    className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
                                  >
                                    <Pencil className="w-4 h-4" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setVoidTarget(exp);
                                      setVoidReason('');
                                    }}
                                    title="Authorized void / reversal"
                                    className="p-1.5 rounded-lg text-slate-500 hover:bg-red-50 hover:text-red-600 cursor-pointer"
                                  >
                                    <XCircle className="w-4 h-4" />
                                  </button>
                                </>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {expenses.length > 0 && (
              <div className="px-4 py-3 border-t border-slate-200 bg-slate-50/70 flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="text-slate-600">
                  Showing <strong>{expenses.length}</strong> records ({activeExpenses.length} active)
                </span>
                <span className="font-mono tabular-nums font-bold text-slate-900">
                  Active Total: {formatINR(filteredTotal)}
                </span>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: MONTHLY & RECURRING BILLS */}
      {activeTab === 'recurring' && (
        <div className="space-y-4">
          <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="flex items-center gap-3 flex-wrap">
              <label className="text-xs font-semibold text-slate-600 flex items-center gap-2">
                <span>Billing Month</span>
                <input
                  type="month"
                  value={recurringMonth}
                  onChange={(e) => setRecurringMonth(e.target.value)}
                  className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-mono text-slate-900"
                />
              </label>
              <div className="text-xs text-slate-500">
                Estimated: <strong className="font-mono text-slate-900">{formatINR(recurringTotals.estimated)}</strong> · Paid:{' '}
                <strong className="font-mono text-emerald-700">{formatINR(recurringTotals.paid)}</strong>
              </div>
            </div>

            <button
              type="button"
              onClick={openCreateRecurring}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Recurring Bill
            </button>
          </div>

          <div className="px-4 py-2.5 rounded-xl border border-amber-200 bg-amber-50/70 text-xs text-amber-900 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
            <span>
              Recurring bills are <strong>never automatically marked as paid</strong>. Click <strong>Confirm Payment</strong> once paid to post the actual amount and variance into your Expense Ledger.
            </span>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    <th className="px-4 py-3">Bill &amp; Vendor</th>
                    <th className="px-4 py-3">Category</th>
                    <th className="px-4 py-3">Due Date</th>
                    <th className="px-4 py-3 text-right">Estimated</th>
                    <th className="px-4 py-3 text-right">Actual Paid</th>
                    <th className="px-4 py-3 text-right">Variance</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {recurringList.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="px-4 py-12 text-center text-slate-500 text-sm">
                        No recurring monthly bills configured yet (e.g., Shop Rent, Electricity, Broadband, Staff Salaries).
                      </td>
                    </tr>
                  ) : (
                    recurringList.map((item) => (
                      <tr key={item.id} className={!item.isActive ? 'opacity-55 bg-slate-50/50' : 'hover:bg-slate-50/60'}>
                        <td className="px-4 py-3">
                          <div className="font-semibold text-slate-900">{item.title}</div>
                          <div className="text-xs text-slate-500">
                            {item.vendorName} · {item.paymentMethod}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-700 whitespace-nowrap">{item.category}</td>
                        <td className="px-4 py-3 font-mono tabular-nums text-xs text-slate-700 whitespace-nowrap">
                          {formatDateIN(item.dueDate)}
                        </td>
                        <td className="px-4 py-3 font-mono tabular-nums text-right font-semibold text-slate-900 whitespace-nowrap">
                          {formatINR(item.expectedAmount)}
                        </td>
                        <td className="px-4 py-3 font-mono tabular-nums text-right font-semibold text-emerald-700 whitespace-nowrap">
                          {item.actualPaidAmount !== null ? formatINR(item.actualPaidAmount) : '—'}
                        </td>
                        <td className="px-4 py-3 font-mono tabular-nums text-right text-xs whitespace-nowrap">
                          {item.variance !== null ? (
                            <span className={item.variance > 0 ? 'text-red-600 font-semibold' : item.variance < 0 ? 'text-emerald-700 font-semibold' : 'text-slate-500'}>
                              {item.variance > 0 ? '+' : ''}
                              {formatINR(item.variance)}
                            </span>
                          ) : (
                            '—'
                          )}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap text-xs font-semibold">
                          {!item.isActive ? (
                            <span className="text-slate-400">Paused</span>
                          ) : item.monthStatus === 'paid' ? (
                            <span className="text-emerald-700">Paid ({formatDateIN(item.linkedExpenseDate)})</span>
                          ) : item.monthStatus === 'overdue' ? (
                            <span className="text-red-600">Overdue</span>
                          ) : item.monthStatus === 'due_soon' ? (
                            <span className="text-amber-700">Due Soon</span>
                          ) : (
                            <span className="text-slate-600">Upcoming</span>
                          )}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap text-right">
                          <div className="inline-flex items-center gap-1.5">
                            {item.isActive && item.monthStatus !== 'paid' && (
                              <button
                                type="button"
                                onClick={() => openConfirmPayment(item)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                Confirm Payment
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => openEditRecurring(item)}
                              title="Edit recurring schedule"
                              className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
                            >
                              <Pencil className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleToggleRecurring(item)}
                              title={item.isActive ? 'Pause schedule' : 'Resume schedule'}
                              className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
                            >
                              {item.isActive ? <PauseCircle className="w-4 h-4" /> : <PlayCircle className="w-4 h-4" />}
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setModalError(null);
                                setDeleteRecurringTarget(item);
                              }}
                              title="Delete recurring schedule"
                              className="p-1.5 rounded-lg text-slate-400 hover:bg-red-50 hover:text-red-600 cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: CATEGORIES (ADD, EDIT, DISABLE, DELETE) */}
      {activeTab === 'categories' && (
        <div className="space-y-4">
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div>
                <h2 className="text-sm font-bold text-slate-900">
                  Manage Expense Categories ({categories.items.length})
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Add, rename, disable, or delete categories. Disabled categories stay hidden from new entries while keeping past reports intact.
                </p>
              </div>
              <div className="flex items-center gap-2 text-xs">
                <span className="px-2.5 py-1 rounded-md bg-emerald-50 text-emerald-800 border border-emerald-200 font-semibold tabular-nums">
                  Active: {categories.activeCategories.length}
                </span>
                <span className="px-2.5 py-1 rounded-md bg-slate-100 text-slate-600 border border-slate-200 font-semibold tabular-nums">
                  Disabled: {categories.disabledCategories.length}
                </span>
              </div>
            </div>

            <form onSubmit={handleAddCategory} className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={newCategoryName}
                onChange={(e) => setNewCategoryName(e.target.value)}
                placeholder="Add new category (e.g. Tournament Prizes, CCTV Maintenance, Ventilation Servicing)..."
                maxLength={60}
                className="flex-1 px-3 py-2 text-sm rounded-lg border border-slate-200 focus:outline-none focus:border-slate-400"
              />
              <button
                type="submit"
                disabled={submitting || newCategoryName.trim().length < 2}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Add Category
              </button>
            </form>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-2 border-t border-slate-100">
              <div className="relative flex-1 max-w-sm">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={categorySearch}
                  onChange={(e) => setCategorySearch(e.target.value)}
                  placeholder="Search categories..."
                  className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg border border-slate-200 bg-slate-50/70 focus:bg-white focus:outline-none focus:border-slate-400"
                />
              </div>

              <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 self-start">
                {(['all', 'active', 'disabled'] as const).map((statusOpt) => (
                  <button
                    key={statusOpt}
                    type="button"
                    onClick={() => setCategoryStatusFilter(statusOpt)}
                    className={`px-3 py-1 rounded-md text-xs font-semibold capitalize transition-colors cursor-pointer ${
                      categoryStatusFilter === statusOpt
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    {statusOpt}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/80 text-[11px] font-semibold text-slate-500">
                    <th className="px-4 py-3">Category Name</th>
                    <th className="px-4 py-3">Type</th>
                    <th className="px-4 py-3 text-right">Records</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {filteredCategoryItems.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-4 py-10 text-center text-xs text-slate-500">
                        No expense categories match your filter.
                      </td>
                    </tr>
                  ) : (
                    filteredCategoryItems.map((cat) => {
                      const isEditing = editingCategoryName === cat.name;
                      const isBusy = categoryBusyName === cat.name;
                      return (
                        <tr
                          key={cat.name}
                          className={cat.isDisabled ? 'bg-slate-50/70 text-slate-500' : 'hover:bg-slate-50/60'}
                        >
                          <td className="px-4 py-3">
                            {isEditing ? (
                              <div className="flex items-center gap-2 max-w-md">
                                <input
                                  type="text"
                                  value={editCategoryValue}
                                  onChange={(e) => setEditCategoryValue(e.target.value)}
                                  maxLength={60}
                                  autoFocus
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter') {
                                      e.preventDefault();
                                      handleSaveCategoryEdit(cat.name);
                                    } else if (e.key === 'Escape') {
                                      setEditingCategoryName(null);
                                    }
                                  }}
                                  className="flex-1 px-2.5 py-1 text-xs rounded-md border border-slate-300 text-slate-900 bg-white focus:outline-none focus:border-slate-500"
                                />
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => handleSaveCategoryEdit(cat.name)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 cursor-pointer"
                                >
                                  <Check className="w-3.5 h-3.5" />
                                  Save
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setEditingCategoryName(null)}
                                  className="px-2 py-1 rounded-md border border-slate-200 text-xs text-slate-600 hover:bg-slate-100 cursor-pointer"
                                >
                                  Cancel
                                </button>
                              </div>
                            ) : (
                              <span
                                className={`font-medium ${
                                  cat.isDisabled ? 'line-through text-slate-400' : 'text-slate-900'
                                }`}
                              >
                                {cat.name}
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap">
                            <span
                              className={`inline-flex px-2 py-0.5 rounded text-[11px] font-medium ${
                                cat.isDefault
                                  ? 'bg-slate-100 text-slate-600'
                                  : 'bg-sky-50 text-sky-700 border border-sky-200'
                              }`}
                            >
                              {cat.isDefault ? 'Standard' : 'Custom'}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-right font-mono tabular-nums text-xs text-slate-600 whitespace-nowrap">
                            {cat.usageCount}
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap">
                            {cat.isDisabled ? (
                              <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500">
                                Disabled
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                                Active
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap text-right">
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                disabled={isBusy || isEditing}
                                onClick={() => startEditCategory(cat)}
                                title="Edit category name"
                                className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-xs font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900 disabled:opacity-40 cursor-pointer"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                                <span>Edit</span>
                              </button>
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => handleToggleCategoryDisabled(cat)}
                                title={cat.isDisabled ? 'Re-enable category' : 'Disable category'}
                                className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-xs font-medium disabled:opacity-40 cursor-pointer ${
                                  cat.isDisabled
                                    ? 'text-emerald-700 hover:bg-emerald-50'
                                    : 'text-amber-700 hover:bg-amber-50'
                                }`}
                              >
                                {cat.isDisabled ? (
                                  <>
                                    <RotateCcw className="w-3.5 h-3.5" />
                                    <span>Enable</span>
                                  </>
                                ) : (
                                  <>
                                    <Ban className="w-3.5 h-3.5" />
                                    <span>Disable</span>
                                  </>
                                )}
                              </button>
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => openDeleteCategoryModal(cat)}
                                title="Delete category"
                                className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-xs font-medium text-red-600 hover:bg-red-50 disabled:opacity-40 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                                <span>Delete</span>
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: ADD / EDIT EXPENSE */}
      {showExpenseModal && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => !submitting && setShowExpenseModal(false)}
          className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-[1px] flex items-center justify-center p-4 overflow-y-auto"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-2xl border border-slate-200 w-full max-w-2xl max-h-[92vh] overflow-y-auto shadow-xl"
          >
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between sticky top-0 bg-white z-10">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  {editingExpense ? `Edit Expense (${editingExpense.expenseCode || editingExpense.id.slice(-8)})` : 'Record Daily Expense'}
                </h3>
                <p className="text-xs text-slate-500">All amounts in INR (₹). Dates &amp; times stored in Asia/Kolkata.</p>
              </div>
              <button type="button" onClick={() => setShowExpenseModal(false)} className="text-slate-400 hover:text-slate-700 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmitExpense} className="p-5 space-y-4">
              {modalError && (
                <div className="px-3.5 py-2.5 rounded-lg border border-red-200 bg-red-50 text-xs text-red-700 flex items-center justify-between gap-2">
                  <span>{modalError}</span>
                  <button type="button" onClick={() => setModalError(null)} className="text-red-500 hover:text-red-700 cursor-pointer">
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Expense Title *</label>
                  <input
                    type="text"
                    required
                    value={formTitle}
                    onChange={(e) => setFormTitle(e.target.value)}
                    placeholder="e.g. Internet Bill — December"
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 focus:outline-none focus:border-slate-400"
                  />
                </div>
                {renderInlineCategoryField('expense', formCategory, setFormCategory, expenseModalCategoryOptions)}

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Amount (₹) *</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    required
                    value={formAmount}
                    onChange={(e) => setFormAmount(e.target.value)}
                    placeholder="2500"
                    className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-slate-200 focus:outline-none focus:border-slate-400"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Vendor / Shop Name</label>
                  <input
                    type="text"
                    value={formVendor}
                    onChange={(e) => setFormVendor(e.target.value)}
                    placeholder="e.g. Airtel Broadband / Local Supplier"
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 focus:outline-none focus:border-slate-400"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Payment Method *</label>
                  <select
                    value={formPaymentMethod}
                    onChange={(e) => setFormPaymentMethod(e.target.value as any)}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 bg-white focus:outline-none focus:border-slate-400"
                  >
                    <option value="Cash">Cash</option>
                    <option value="UPI">UPI</option>
                    <option value="Bank Transfer">Bank Transfer</option>
                    <option value="Other">Other</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Bill Settlement Status *</label>
                  <select
                    value={formPaymentStatus}
                    onChange={(e) => setFormPaymentStatus(e.target.value as any)}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 bg-white focus:outline-none focus:border-slate-400"
                  >
                    <option value="paid">Paid</option>
                    <option value="pending">Pending</option>
                    <option value="unpaid">Unpaid</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Expense Date *</label>
                  <input
                    type="date"
                    required
                    value={formDate}
                    onChange={(e) => setFormDate(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-slate-200 focus:outline-none focus:border-slate-400"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Expense Time (IST)</label>
                  <input
                    type="time"
                    value={formTime}
                    onChange={(e) => setFormTime(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-slate-200 focus:outline-none focus:border-slate-400"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Invoice Number</label>
                  <input
                    type="text"
                    value={formInvoiceNumber}
                    onChange={(e) => setFormInvoiceNumber(e.target.value)}
                    placeholder="INV-2026-0041"
                    className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-slate-200 focus:outline-none focus:border-slate-400"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Transaction / UTR Reference</label>
                  <input
                    type="text"
                    value={formReference}
                    onChange={(e) => setFormReference(e.target.value)}
                    placeholder="UPI Ref / Bank UTR"
                    className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-slate-200 focus:outline-none focus:border-slate-400"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Description</label>
                <input
                  type="text"
                  value={formDescription}
                  onChange={(e) => setFormDescription(e.target.value)}
                  placeholder="Detailed line item description"
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 focus:outline-none focus:border-slate-400"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Notes</label>
                <textarea
                  rows={2}
                  value={formNotes}
                  onChange={(e) => setFormNotes(e.target.value)}
                  placeholder="Optional internal accounting remarks"
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 focus:outline-none focus:border-slate-400"
                />
              </div>

              {/* Secure Invoice / Receipt Upload */}
              <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/70 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-700">Invoice / Receipt Upload (PDF, PNG, JPG, WEBP · Max 5 MB)</span>
                  {formInvoiceUrl && (
                    <a
                      href={formInvoiceUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-xs font-semibold text-sky-700 hover:underline"
                    >
                      Preview Uploaded File
                    </a>
                  )}
                </div>
                <label className="inline-flex items-center gap-2 px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer">
                  <Upload className="w-3.5 h-3.5" />
                  {uploadingInvoice ? 'Uploading securely...' : formInvoiceUrl ? 'Replace Receipt' : 'Upload Receipt'}
                  <input
                    type="file"
                    accept=".pdf,.png,.jpg,.jpeg,.webp"
                    className="hidden"
                    disabled={uploadingInvoice}
                    onChange={(e) => handleInvoiceFileSelect(e.target.files?.[0], setFormInvoiceUrl)}
                  />
                </label>
              </div>

              {editingExpense && (
                <div className="p-3.5 rounded-xl border border-amber-200 bg-amber-50/70">
                  <label className="block text-xs font-bold text-amber-900 mb-1">
                    Reason for Modification (Required for Audit Trail) *
                  </label>
                  <input
                    type="text"
                    required
                    value={formEditReason}
                    onChange={(e) => setFormEditReason(e.target.value)}
                    placeholder="e.g. Updated bill amount after verifying vendor receipt"
                    className="w-full px-3 py-2 text-sm rounded-lg border border-amber-300 bg-white focus:outline-none"
                  />
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowExpenseModal(false)}
                  className="px-4 py-2 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting || uploadingInvoice}
                  className="px-4 py-2 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
                >
                  {submitting ? 'Saving...' : editingExpense ? 'Save Changes' : 'Record Expense'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: VIEW EXPENSE DETAILS */}
      {viewingExpense && (
        <div className="fixed inset-0 z-50 bg-slate-950/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 w-full max-w-lg overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-slate-900">{viewingExpense.title || viewingExpense.description}</h3>
                <div className="font-mono text-xs text-slate-500 mt-0.5">
                  {viewingExpense.expenseCode || viewingExpense.id}
                </div>
              </div>
              <button type="button" onClick={() => setViewingExpense(null)} className="text-slate-400 hover:text-slate-700 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-5 space-y-3 text-sm">
              <div className="flex items-center justify-between py-2 border-b border-slate-100">
                <span className="text-slate-500">Amount</span>
                <span className="font-mono tabular-nums text-lg font-bold text-slate-900">
                  {formatINR(viewingExpense.amount)}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-3 text-xs">
                <div>
                  <div className="text-slate-400">Category</div>
                  <div className="font-semibold text-slate-800 mt-0.5">{viewingExpense.category}</div>
                </div>
                <div>
                  <div className="text-slate-400">Payment Method &amp; Status</div>
                  <div className="font-semibold text-slate-800 mt-0.5">
                    {viewingExpense.paymentMethod} · {(viewingExpense.paymentStatus || 'paid').toUpperCase()}
                  </div>
                </div>
                <div>
                  <div className="text-slate-400">Expense Date &amp; Time</div>
                  <div className="font-mono text-slate-800 mt-0.5">
                    {formatDateIN(viewingExpense.date)} · {formatTime12hIN(viewingExpense.time || viewingExpense.createdAt)}
                  </div>
                </div>
                <div>
                  <div className="text-slate-400">Vendor / Shop</div>
                  <div className="font-semibold text-slate-800 mt-0.5">{viewingExpense.vendorName || '—'}</div>
                </div>
                <div>
                  <div className="text-slate-400">Invoice Number</div>
                  <div className="font-mono text-slate-800 mt-0.5">{viewingExpense.invoiceNumber || '—'}</div>
                </div>
                <div>
                  <div className="text-slate-400">Transaction Reference</div>
                  <div className="font-mono text-slate-800 mt-0.5">{viewingExpense.referenceNumber || '—'}</div>
                </div>
                <div>
                  <div className="text-slate-400">Created By</div>
                  <div className="font-semibold text-slate-800 mt-0.5">{viewingExpense.addedBy}</div>
                </div>
                <div>
                  <div className="text-slate-400">Last Updated</div>
                  <div className="font-mono text-slate-800 mt-0.5">
                    {viewingExpense.updatedBy ? `${viewingExpense.updatedBy} · ` : ''}
                    {formatDateTimeIN(viewingExpense.updatedAt)}
                  </div>
                </div>
              </div>
              {viewingExpense.description && (
                <div className="pt-2 border-t border-slate-100 text-xs">
                  <div className="text-slate-400">Description</div>
                  <div className="text-slate-700 mt-0.5">{viewingExpense.description}</div>
                </div>
              )}
              {viewingExpense.notes && (
                <div className="text-xs">
                  <div className="text-slate-400">Notes</div>
                  <div className="text-slate-700 mt-0.5">{viewingExpense.notes}</div>
                </div>
              )}
              {viewingExpense.invoiceUrl && (
                <div className="pt-2 border-t border-slate-100">
                  <a
                    href={viewingExpense.invoiceUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-sky-700 hover:underline"
                  >
                    <Paperclip className="w-3.5 h-3.5" />
                    Open Attached Invoice / Receipt
                  </a>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* MODAL: AUTHORIZED VOID EXPENSE */}
      {voidTarget && (
        <div className="fixed inset-0 z-50 bg-slate-950/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 w-full max-w-md p-5 space-y-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-base font-bold text-red-700">Authorize Expense Reversal / Void</h3>
                <p className="text-xs text-slate-500 mt-1">
                  Financial records are never permanently deleted. Voiding reverses {formatINR(voidTarget.amount)} ({voidTarget.title || voidTarget.description}) and logs a full audit trail.
                </p>
              </div>
              <button type="button" onClick={() => setVoidTarget(null)} className="text-slate-400 hover:text-slate-700 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Reversal Reason *</label>
              <textarea
                rows={3}
                value={voidReason}
                onChange={(e) => setVoidReason(e.target.value)}
                placeholder="Explain why this expense is being reversed..."
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 focus:outline-none focus:border-red-400"
              />
            </div>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setVoidTarget(null)}
                className="px-4 py-2 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={submitting || !voidReason.trim()}
                onClick={handleConfirmVoid}
                className="px-4 py-2 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
              >
                {submitting ? 'Voiding...' : 'Confirm Reversal'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: ADD / EDIT RECURRING BILL */}
      {showRecurringModal && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => !submitting && setShowRecurringModal(false)}
          className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-[1px] flex items-center justify-center p-4 overflow-y-auto"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-2xl border border-slate-200 w-full max-w-lg max-h-[90vh] flex flex-col overflow-hidden shadow-xl"
          >
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between shrink-0 bg-white">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  {editingRecurring ? 'Edit Recurring Monthly Bill' : 'Add Monthly Recurring Bill'}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Schedules monthly due alerts; payments are posted only when you confirm them.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowRecurringModal(false)}
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSubmitRecurring} className="p-5 space-y-4 overflow-y-auto">
              {modalError && (
                <div className="px-3.5 py-2.5 rounded-lg border border-red-200 bg-red-50 text-xs text-red-700 flex items-center justify-between gap-2">
                  <span>{modalError}</span>
                  <button type="button" onClick={() => setModalError(null)} className="text-red-500 hover:text-red-700 cursor-pointer">
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Bill Title *</label>
                  <input
                    type="text"
                    required
                    value={recTitle}
                    onChange={(e) => setRecTitle(e.target.value)}
                    placeholder="e.g. Shop Rent, Electricity Bill, Fiber Internet"
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 focus:outline-none focus:border-slate-400"
                  />
                </div>
                {renderInlineCategoryField('recurring', recCategory, setRecCategory, recurringModalCategoryOptions)}
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Expected Amount (₹) *</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    required
                    value={recExpectedAmount}
                    onChange={(e) => setRecExpectedAmount(e.target.value)}
                    placeholder="15000"
                    className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-slate-200 focus:outline-none focus:border-slate-400"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Vendor / Payee</label>
                  <input
                    type="text"
                    value={recVendor}
                    onChange={(e) => setRecVendor(e.target.value)}
                    placeholder="e.g. Landlord / HESCOM / ISP"
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 focus:outline-none focus:border-slate-400"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Due Day of Month (1–31)</label>
                  <input
                    type="number"
                    min="1"
                    max="31"
                    required
                    value={recDueDay}
                    onChange={(e) => setRecDueDay(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-slate-200 focus:outline-none focus:border-slate-400"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Default Payment Method</label>
                  <select
                    value={recMethod}
                    onChange={(e) => setRecMethod(e.target.value as any)}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 bg-white focus:outline-none focus:border-slate-400"
                  >
                    <option value="UPI">UPI</option>
                    <option value="Bank Transfer">Bank Transfer</option>
                    <option value="Cash">Cash</option>
                    <option value="Other">Other</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Reminder Days Before Due</label>
                  <input
                    type="number"
                    min="0"
                    max="20"
                    value={recReminderDays}
                    onChange={(e) => setRecReminderDays(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-slate-200 focus:outline-none focus:border-slate-400"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Notes</label>
                <input
                  type="text"
                  value={recNotes}
                  onChange={(e) => setRecNotes(e.target.value)}
                  placeholder="Optional account number or billing note"
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 focus:outline-none focus:border-slate-400"
                />
              </div>
              {editingRecurring && (
                <div>
                  <label className="block text-xs font-semibold text-amber-900 mb-1">Reason for Schedule Edit (Optional)</label>
                  <input
                    type="text"
                    value={recEditReason}
                    onChange={(e) => setRecEditReason(e.target.value)}
                    placeholder="e.g. Revised rent agreement"
                    className="w-full px-3 py-2 text-sm rounded-lg border border-amber-300 focus:outline-none focus:border-amber-500"
                  />
                </div>
              )}
              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowRecurringModal(false)}
                  className="px-4 py-2 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
                >
                  {submitting ? 'Saving...' : editingRecurring ? 'Update Bill' : 'Create Bill'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: DELETE RECURRING BILL CONFIRMATION */}
      {deleteRecurringTarget && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => !submitting && setDeleteRecurringTarget(null)}
          className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-[1px] flex items-center justify-center p-4 overflow-y-auto"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-2xl border border-slate-200 w-full max-w-md p-5 space-y-4 shadow-xl"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-slate-900">Delete Recurring Bill</h3>
                <p className="text-xs text-slate-500 mt-1">
                  Remove <strong>{deleteRecurringTarget.title}</strong> ({formatINR(deleteRecurringTarget.expectedAmount)}/mo) from monthly recurring reminders? Any past paid expenses already in your ledger will stay untouched.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDeleteRecurringTarget(null)}
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            {modalError && (
              <div className="px-3 py-2 rounded-lg border border-red-200 bg-red-50 text-xs text-red-700">
                {modalError}
              </div>
            )}
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setDeleteRecurringTarget(null)}
                className="px-4 py-2 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <HoldToConfirmButton
                size="sm"
                variant="danger"
                durationMs={1150}
                isSubmitting={submitting}
                submittingLabel="Deleting…"
                label="Hold to delete"
                holdingLabel="Keep holding…"
                earlyReleaseLabel="Hold longer"
                icon={<Trash2 className="h-3 w-3" aria-hidden="true" />}
                onConfirm={handleConfirmDeleteRecurring}
                className="shrink-0 whitespace-nowrap"
              />
            </div>
          </div>
        </div>
      )}

      {/* MODAL: DELETE EXPENSE CATEGORY */}
      {deleteCategoryTarget && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => !submitting && setDeleteCategoryTarget(null)}
          className="fixed inset-0 z-[60] bg-slate-950/50 backdrop-blur-[1px] flex items-center justify-center p-4 overflow-y-auto"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-2xl border border-slate-200 w-full max-w-md p-5 space-y-4 shadow-xl"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-slate-900">Delete Expense Category</h3>
                <p className="text-xs text-slate-500 mt-1">
                  Category: <strong className="text-slate-900">{deleteCategoryTarget.name}</strong>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDeleteCategoryTarget(null)}
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {modalError && (
              <div className="px-3 py-2 rounded-lg border border-red-200 bg-red-50 text-xs text-red-700">
                {modalError}
              </div>
            )}

            {deleteCategoryTarget.usageCount > 0 ? (
              <div className="space-y-3">
                <div className="p-3 rounded-xl border border-amber-200 bg-amber-50 text-xs text-amber-900">
                  <strong>{deleteCategoryTarget.usageCount}</strong> existing expense or recurring bill record(s) use this category. Select a replacement category to move them safely before deleting, or disable this category instead.
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Reassign Existing Records To *
                  </label>
                  <select
                    value={reassignCategoryTo}
                    onChange={(e) => setReassignCategoryTo(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 bg-white"
                  >
                    {categories.items
                      .filter((c) => c.name.toLowerCase() !== deleteCategoryTarget.name.toLowerCase())
                      .map((c) => (
                        <option key={c.name} value={c.name}>
                          {c.name} {c.isDisabled ? '(Disabled)' : ''}
                        </option>
                      ))}
                  </select>
                </div>
              </div>
            ) : (
              <p className="text-xs text-slate-600">
                No active expenses or recurring bills currently use this category. Deleting it will remove it cleanly from your category list.
              </p>
            )}

            <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-slate-100">
              {!deleteCategoryTarget.isDisabled && (
                <button
                  type="button"
                  disabled={submitting}
                  onClick={async () => {
                    const target = deleteCategoryTarget;
                    setDeleteCategoryTarget(null);
                    await handleToggleCategoryDisabled(target);
                  }}
                  className="px-3.5 py-2 rounded-lg border border-amber-300 bg-amber-50 text-amber-900 text-xs font-semibold hover:bg-amber-100 cursor-pointer"
                >
                  Disable Instead
                </button>
              )}
              <button
                type="button"
                onClick={() => setDeleteCategoryTarget(null)}
                className="px-4 py-2 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <HoldToConfirmButton
                size="sm"
                variant="danger"
                durationMs={1150}
                disabled={deleteCategoryTarget.usageCount > 0 && !reassignCategoryTo}
                isSubmitting={submitting}
                submittingLabel="Deleting…"
                label="Hold to delete"
                holdingLabel="Keep holding…"
                earlyReleaseLabel="Hold longer"
                icon={<Trash2 className="h-3 w-3" aria-hidden="true" />}
                onConfirm={handleConfirmDeleteCategory}
                className="shrink-0 whitespace-nowrap"
              />
            </div>
          </div>
        </div>
      )}

      {/* MODAL: EXPLICIT CONFIRM RECURRING PAYMENT */}
      {confirmPayTarget && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => !submitting && setConfirmPayTarget(null)}
          className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-[1px] flex items-center justify-center p-4 overflow-y-auto"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-2xl border border-slate-200 w-full max-w-lg max-h-[90vh] flex flex-col overflow-hidden shadow-xl"
          >
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between shrink-0 bg-white">
              <div>
                <h3 className="text-base font-bold text-slate-900">Confirm Monthly Bill Payment</h3>
                <p className="text-xs text-slate-500">
                  {confirmPayTarget.title} · Billing Month {recurringMonth} · Estimated {formatINR(confirmPayTarget.expectedAmount)}
                </p>
              </div>
              <button type="button" onClick={() => setConfirmPayTarget(null)} className="text-slate-400 hover:text-slate-700 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleConfirmRecurringPayment} className="p-5 space-y-4 overflow-y-auto">
              {modalError && (
                <div className="px-3.5 py-2.5 rounded-lg border border-red-200 bg-red-50 text-xs text-red-700 flex items-center justify-between gap-2">
                  <span>{modalError}</span>
                  <button type="button" onClick={() => setModalError(null)} className="text-red-500 hover:text-red-700 cursor-pointer">
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Actual Amount Paid (₹) *</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    required
                    value={payActualAmount}
                    onChange={(e) => setPayActualAmount(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-slate-200"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Payment Method *</label>
                  <select
                    value={payMethod}
                    onChange={(e) => setPayMethod(e.target.value as any)}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 bg-white"
                  >
                    <option value="UPI">UPI</option>
                    <option value="Bank Transfer">Bank Transfer</option>
                    <option value="Cash">Cash</option>
                    <option value="Other">Other</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Payment Date *</label>
                  <input
                    type="date"
                    required
                    value={payDate}
                    onChange={(e) => setPayDate(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-slate-200"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Payment Time (IST)</label>
                  <input
                    type="time"
                    value={payTime}
                    onChange={(e) => setPayTime(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-slate-200"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Invoice Number</label>
                  <input
                    type="text"
                    value={payInvoiceNo}
                    onChange={(e) => setPayInvoiceNo(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-slate-200"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Transaction Ref / UTR</label>
                  <input
                    type="text"
                    value={payRef}
                    onChange={(e) => setPayRef(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-slate-200"
                  />
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 p-3 rounded-xl border border-slate-200 bg-slate-50/70">
                <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                  <Upload className="w-3.5 h-3.5" />
                  {uploadingInvoice ? 'Uploading...' : payInvoiceUrl ? 'Replace Receipt' : 'Attach Paid Receipt (PDF/Image)'}
                  <input
                    type="file"
                    accept=".pdf,.png,.jpg,.jpeg,.webp"
                    className="hidden"
                    disabled={uploadingInvoice}
                    onChange={(e) => handleInvoiceFileSelect(e.target.files?.[0], setPayInvoiceUrl)}
                  />
                </label>
                {payInvoiceUrl && (
                  <a href={payInvoiceUrl} target="_blank" rel="noopener noreferrer" className="text-xs font-semibold text-sky-700 hover:underline">
                    View File
                  </a>
                )}
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setConfirmPayTarget(null)}
                  className="px-4 py-2 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting || uploadingInvoice}
                  className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
                >
                  {submitting ? 'Confirming...' : 'Confirm & Record Expense'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
