import React, { useState, useEffect } from 'react';
import { Customer, SalesRepresentative, EnquiryRecord, OrderRecord, AuditLogRecord, CrmStats } from '../../types';
import { 
  Users, 
  Briefcase, 
  MessageSquare, 
  ShoppingBag, 
  TrendingUp, 
  Target, 
  Plus, 
  Edit, 
  Trash2, 
  CheckCircle2, 
  XCircle, 
  Search, 
  FileDown, 
  RefreshCw, 
  ShieldCheck, 
  ArrowRight,
  Filter,
  Phone,
  Mail,
  MapPin,
  Store,
  Clock,
  UserCheck,
  AlertTriangle,
  X,
  Award,
  Bell,
  BellRing,
  ExternalLink,
  Wrench
} from 'lucide-react';
import { EnquiryReminderModal } from '../EnquiryReminderModal';
import { sortByOldestFirst, getItemTimestamp } from '../../utils/pipelineDateUtils';
import { FollowupReminderBanner } from '../dashboard/FollowupReminderBanner';
import { PhotoUploadInput } from '../common/PhotoUploadInput';
import { UserAvatar } from '../common/UserAvatar';

export const CrmManagementTab: React.FC = () => {
  const [stats, setStats] = useState<CrmStats | null>(null);
  const [salesReps, setSalesReps] = useState<SalesRepresentative[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [inquiries, setInquiries] = useState<EnquiryRecord[]>([]);
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogRecord[]>([]);
  const [loading, setLoading] = useState(false);

  // Active Sub-tab
  const [subTab, setSubTab] = useState<'reps' | 'customers' | 'inquiries' | 'orders' | 'audit'>('reps');

  // Follow-up Alarm & Reminder Modal State
  const [reminderInquiry, setReminderInquiry] = useState<EnquiryRecord | null>(null);
  const [isReminderModalOpen, setIsReminderModalOpen] = useState(false);

  const todayStr = React.useMemo(() => {
    const now = new Date();
    const yyyy = now.getFullYear();
    const mm = String(now.getMonth() + 1).padStart(2, '0');
    const dd = String(now.getDate()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd}`;
  }, []);

  const handleSaveReminder = async (inquiryId: string, reminderDate: string, reminderDescription: string) => {
    try {
      const res = await fetch(`/api/crm/enquiries/${inquiryId}/reminder`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reminderDate, reminderDescription })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setInquiries(prev => prev.map(inq => inq.id === inquiryId ? { ...inq, ...data.enquiry } : inq));
      } else {
        alert(data.error || 'Failed to set reminder');
      }
    } catch {
      alert('Network error saving reminder');
    }
  };

  const handleCompleteReminder = async (inquiryId: string) => {
    try {
      const res = await fetch(`/api/crm/enquiries/${inquiryId}/complete-reminder`, {
        method: 'POST'
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setInquiries(prev => prev.map(inq => inq.id === inquiryId ? { ...inq, ...data.enquiry } : inq));
      } else {
        alert(data.error || 'Failed to complete reminder');
      }
    } catch {
      alert('Network error completing reminder');
    }
  };

  const handleClearReminder = async (inquiryId: string) => {
    try {
      const res = await fetch(`/api/crm/enquiries/${inquiryId}/reminder`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reminderDate: null, reminderDescription: null })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setInquiries(prev => prev.map(inq => inq.id === inquiryId ? { ...inq, reminderDate: undefined, reminderDescription: undefined, reminderStatus: undefined } : inq));
      }
    } catch {
      alert('Network error clearing reminder');
    }
  };

  const handleAdvanceInquiryStage = async (inquiryId: string, nextStage: string) => {
    try {
      const res = await fetch(`/api/crm/enquiries/${inquiryId}/status`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: nextStage })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setInquiries(prev => prev.map(inq => inq.id === inquiryId ? { ...inq, ...data.enquiry } : inq));
      }
    } catch {
      alert('Network error advancing status');
    }
  };

  const isOrderLocked = (ord: OrderRecord) => {
    const stage = ord.factoryStage || '';
    const status = ord.orderStatus || '';
    const lockedStages = ['packing', 'packed', 'parcel_packed', 'dispatch', 'completed'];
    return lockedStages.includes(stage) || status === 'dispatched' || status === 'completed';
  };

  const handleDeleteOrder = async (orderId: string) => {
    if (!confirm(`Are you sure you want to delete order #${orderId}? This action cannot be undone.`)) return;
    try {
      const res = await fetch(`/api/orders/${orderId}`, {
        method: 'DELETE'
      });
      if (res.ok) {
        setOrders(prev => prev.filter(o => o.id !== orderId));
      } else {
        const data = await res.json();
        alert(data.error || 'Failed to delete order.');
      }
    } catch {
      alert('Network error deleting order.');
    }
  };

  const handleDeleteInquiry = async (inquiryId: string) => {
    if (!confirm(`Are you sure you want to delete inquiry #${inquiryId}? This action cannot be undone.`)) return;
    try {
      const res = await fetch(`/api/crm/enquiries/${inquiryId}`, {
        method: 'DELETE'
      });
      if (res.ok) {
        setInquiries(prev => prev.filter(inq => inq.id !== inquiryId));
      } else {
        const data = await res.json();
        alert(data.error || 'Failed to delete inquiry.');
      }
    } catch {
      alert('Network error deleting inquiry.');
    }
  };

  // Admin Item-wise Editing State
  const [modifyingOrder, setModifyingOrder] = useState<OrderRecord | null>(null);
  const [modifiedItems, setModifiedItems] = useState<any[]>([]);
  const [isModifyingSaving, setIsModifyingSaving] = useState(false);

  const handleStartEditOrderItems = (order: OrderRecord) => {
    setModifyingOrder(order);
    setModifiedItems(
      (order.items || []).map(i => ({
        id: i.id || `item-${Date.now()}-${Math.random()}`,
        productName: i.productName || '',
        modelNumber: i.modelNumber || '',
        variant: i.variant || '',
        quantity: Number(i.quantity) || 1,
        unit: i.unit || 'Pcs',
        status: i.status || 'active',
        isRejected: Boolean(i.isRejected || i.status === 'rejected')
      }))
    );
  };

  const handleAddModifiedItemRow = () => {
    setModifiedItems(prev => [
      ...prev,
      {
        id: `item-${Date.now()}-${Math.random()}`,
        productName: 'Custom Luminaire Spec',
        modelNumber: 'HOC-CUSTOM',
        variant: '4000K Neutral White',
        quantity: 50,
        unit: 'Pcs',
        status: 'active',
        isRejected: false
      }
    ]);
  };

  const handleRemoveModifiedItemRow = (index: number) => {
    setModifiedItems(prev => prev.filter((_, idx) => idx !== index));
  };

  const handleUpdateModifiedItemField = (index: number, field: string, value: any) => {
    setModifiedItems(prev => {
      const copy = [...prev];
      copy[index] = { ...copy[index], [field]: value };
      return copy;
    });
  };

  const handleSaveModifiedItems = async () => {
    if (!modifyingOrder) return;
    const activeItems = modifiedItems.filter(i => !i.isRejected && i.status !== 'rejected');
    if (activeItems.length === 0) {
      alert('At least one active non-rejected item is required in the order.');
      return;
    }

    setIsModifyingSaving(true);
    try {
      const res = await fetch(`/api/admin/orders/${modifyingOrder.id}/modify-items`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          items: modifiedItems,
          updatedBy: 'Admin (Master Editor)'
        })
      });

      const data = await res.json();
      if (!res.ok) {
        alert(data.error || 'Failed to modify order items.');
      } else {
        alert('Order items modified successfully! Fullpage notification triggered on department dashboard.');
        setModifyingOrder(null);
        loadAllCrmData();
      }
    } catch {
      alert('Network error saving modified order items.');
    } finally {
      setIsModifyingSaving(false);
    }
  };

  // Order Filters, Sorting & Search State
  const [orderSearchQuery, setOrderSearchQuery] = useState('');
  const [orderRepFilter, setOrderRepFilter] = useState('ALL');
  const [orderCustomerFilter, setOrderCustomerFilter] = useState('ALL');
  const [orderStatusFilter, setOrderStatusFilter] = useState('ALL');
  const [orderSortBy, setOrderSortBy] = useState<'oldest' | 'newest' | 'customer_asc' | 'rep_asc' | 'qty_desc'>('oldest');

  // Extract unique customer/party list from orders
  const uniqueOrderCustomers = React.useMemo(() => {
    const custMap = new Map<string, { name: string; count: number }>();
    orders.forEach(o => {
      const name = o.customerShopName || o.shopName || o.customerName;
      if (name) {
        const existing = custMap.get(name);
        if (existing) {
          existing.count += 1;
        } else {
          custMap.set(name, { name, count: 1 });
        }
      }
    });
    return Array.from(custMap.values()).sort((a, b) => a.name.localeCompare(b.name));
  }, [orders]);

  // Extract unique sales rep list from orders
  const uniqueOrderReps = React.useMemo(() => {
    const repMap = new Map<string, { name: string; count: number }>();
    orders.forEach(o => {
      if (o.salesRepName) {
        const existing = repMap.get(o.salesRepName);
        if (existing) {
          existing.count += 1;
        } else {
          repMap.set(o.salesRepName, { name: o.salesRepName, count: 1 });
        }
      }
    });
    return Array.from(repMap.values()).sort((a, b) => a.name.localeCompare(b.name));
  }, [orders]);

  // Compute Filtered and Sorted Orders List
  const filteredOrders = React.useMemo(() => {
    return orders.filter(ord => {
      // 1. Search Query Filter (Order ID, Inquiry ID, Customer Shop, Customer Name, Mobile, Rep Name)
      if (orderSearchQuery.trim()) {
        const q = orderSearchQuery.toLowerCase().trim();
        const masterId = (ord.masterOrderId || ord.id || '').toLowerCase();
        const inqId = (ord.inquiryId || '').toLowerCase();
        const shop = (ord.customerShopName || ord.shopName || '').toLowerCase();
        const custName = (ord.customerName || '').toLowerCase();
        const mobile = (ord.customerMobile || '').toLowerCase();
        const rep = (ord.salesRepName || '').toLowerCase();

        const matchesQuery = 
          masterId.includes(q) ||
          inqId.includes(q) ||
          shop.includes(q) ||
          custName.includes(q) ||
          mobile.includes(q) ||
          rep.includes(q);

        if (!matchesQuery) return false;
      }

      // 2. Sales Representative Filter
      if (orderRepFilter !== 'ALL') {
        if (ord.salesRepName !== orderRepFilter && ord.salesRepId !== orderRepFilter) {
          return false;
        }
      }

      // 3. Customer / Party Filter
      if (orderCustomerFilter !== 'ALL') {
        const custName = ord.customerShopName || ord.shopName || ord.customerName;
        if (custName !== orderCustomerFilter) return false;
      }

      // 4. Status / Stage Filter
      if (orderStatusFilter !== 'ALL') {
        if (orderStatusFilter === 'HOLD') {
          if (!ord.isHold && ord.orderStatus !== 'HOLD' && ord.holdStatus !== 'ON_HOLD') return false;
        } else if (orderStatusFilter === 'BILLING_PENDING') {
          if (ord.billingStatus !== 'BILLING_PENDING') return false;
        } else if (orderStatusFilter === 'BILLING_COMPLETED') {
          if (ord.billingStatus !== 'BILLING_COMPLETED') return false;
        } else {
          const statusMatch = ord.orderStatus === orderStatusFilter;
          const stageMatch = ord.factoryStage === orderStatusFilter;
          if (!statusMatch && !stageMatch) return false;
        }
      }

      return true;
    }).sort((a, b) => {
      if (orderSortBy === 'oldest') {
        return sortByOldestFirst(a, b);
      }
      if (orderSortBy === 'newest') {
        return getItemTimestamp(b) - getItemTimestamp(a);
      }
      if (orderSortBy === 'customer_asc') {
        const nameA = (a.customerShopName || a.shopName || '').toLowerCase();
        const nameB = (b.customerShopName || b.shopName || '').toLowerCase();
        return nameA.localeCompare(nameB);
      }
      if (orderSortBy === 'rep_asc') {
        const repA = (a.salesRepName || '').toLowerCase();
        const repB = (b.salesRepName || '').toLowerCase();
        return repA.localeCompare(repB);
      }
      if (orderSortBy === 'qty_desc') {
        const qtyA = a.totalOrderedQty || parseInt(String(a.totalQuantity), 10) || 0;
        const qtyB = b.totalOrderedQty || parseInt(String(b.totalQuantity), 10) || 0;
        return qtyB - qtyA;
      }
      // Default: oldest (FIFO)
      return sortByOldestFirst(a, b);
    });
  }, [orders, orderSearchQuery, orderRepFilter, orderCustomerFilter, orderStatusFilter, orderSortBy]);

  const hasActiveOrderFilters = orderSearchQuery.trim() !== '' || orderRepFilter !== 'ALL' || orderCustomerFilter !== 'ALL' || orderStatusFilter !== 'ALL' || orderSortBy !== 'oldest';

  const resetOrderFilters = () => {
    setOrderSearchQuery('');
    setOrderRepFilter('ALL');
    setOrderCustomerFilter('ALL');
    setOrderStatusFilter('ALL');
    setOrderSortBy('newest');
  };

  // Rep Modal States
  const [isRepModalOpen, setIsRepModalOpen] = useState(false);
  const [editingRep, setEditingRep] = useState<SalesRepresentative | null>(null);
  const [repForm, setRepForm] = useState({
    name: '',
    employeeId: '',
    mobile: '',
    whatsappNumber: '',
    email: '',
    city: 'Surat',
    monthlyTarget: 30,
    monthlyInquiryTarget: 50,
    monthlyOrderTarget: 20,
    monthlyAmountTarget: 500000,
    password: '',
    status: 'active' as 'active' | 'inactive',
    photoUrl: ''
  });

  // Customer Filters & Reassign Modal
  const [customerSearch, setCustomerSearch] = useState('');
  const [selectedRepFilter, setSelectedRepFilter] = useState('all');
  const [reassignModalCustomer, setReassignModalCustomer] = useState<Customer | null>(null);
  const [targetRepId, setTargetRepId] = useState('');
  const [selectedRepPerformance, setSelectedRepPerformance] = useState<SalesRepresentative | null>(null);

  useEffect(() => {
    loadAllCrmData();
  }, []);

  const loadAllCrmData = async () => {
    setLoading(true);
    try {
      const safeJson = async (res: Response) => {
        if (!res.ok) return null;
        const contentType = res.headers.get('content-type');
        if (contentType && contentType.includes('application/json')) {
          try {
            return await res.json();
          } catch (err) {
            console.error('Failed to parse JSON for:', res.url, err);
            return null;
          }
        }
        return null;
      };

      const [statsRes, repsRes, custRes, inqRes, ordRes, auditRes] = await Promise.all([
        fetch('/api/crm/stats').catch(() => null),
        fetch('/api/sales-reps?all=true').catch(() => null),
        fetch('/api/customers').catch(() => null),
        fetch('/api/crm/enquiries').catch(() => null),
        fetch('/api/orders').catch(() => null),
        fetch('/api/crm/audit-logs').catch(() => null)
      ]);

      if (statsRes) {
        const data = await safeJson(statsRes);
        if (data) setStats(data);
      }
      if (repsRes) {
        const data = await safeJson(repsRes);
        if (data) setSalesReps(data);
      }
      if (custRes) {
        const data = await safeJson(custRes);
        if (data) setCustomers(data);
      }
      if (inqRes) {
        const data = await safeJson(inqRes);
        if (data) setInquiries(data);
      }
      if (ordRes) {
        const data = await safeJson(ordRes);
        if (data) setOrders(data);
      }
      if (auditRes) {
        const data = await safeJson(auditRes);
        if (data) setAuditLogs(data);
      }
    } catch (e) {
      console.error('Failed to load CRM data:', e);
    } finally {
      setLoading(false);
    }
  };

  const handleOpenAddRep = () => {
    setEditingRep(null);
    setRepForm({
      name: '',
      employeeId: `HOC-SR-${100 + salesReps.length + 1}`,
      mobile: '',
      whatsappNumber: '',
      email: '',
      city: 'Surat',
      monthlyTarget: 30,
      monthlyInquiryTarget: 50,
      monthlyOrderTarget: 20,
      monthlyAmountTarget: 500000,
      password: 'rep123',
      status: 'active',
      photoUrl: ''
    });
    setIsRepModalOpen(true);
  };

  const handleOpenEditRep = (rep: SalesRepresentative) => {
    setEditingRep(rep);
    setRepForm({
      name: rep.name,
      employeeId: rep.employeeId,
      mobile: rep.mobile,
      whatsappNumber: rep.whatsappNumber,
      email: rep.email,
      city: rep.city,
      monthlyTarget: rep.monthlyTarget || 30,
      monthlyInquiryTarget: rep.monthlyInquiryTarget || 50,
      monthlyOrderTarget: rep.monthlyOrderTarget || 20,
      monthlyAmountTarget: rep.monthlyAmountTarget || 500000,
      password: '',
      status: rep.status,
      photoUrl: rep.photoUrl || rep.avatarUrl || ''
    });
    setIsRepModalOpen(true);
  };

  const handleSaveRep = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!repForm.name || !repForm.mobile) {
      alert('Representative Name and Mobile (Reference ID) are required.');
      return;
    }

    try {
      const url = editingRep ? `/api/sales-reps/${editingRep.id}` : '/api/sales-reps';
      const method = editingRep ? 'PUT' : 'POST';

      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(repForm)
      });

      const data = await res.json();
      if (!res.ok) {
        alert(data.error || 'Failed to save sales representative');
      } else {
        setIsRepModalOpen(false);
        loadAllCrmData();
      }
    } catch (e) {
      alert('Network error saving sales representative');
    }
  };

  const handleDeleteRep = async (id: string) => {
    if (!confirm('Are you sure you want to deactivate or remove this Sales Representative?')) return;
    try {
      const res = await fetch(`/api/sales-reps/${id}`, { method: 'DELETE' });
      if (res.ok) {
        loadAllCrmData();
      } else {
        const d = await res.json();
        alert(d.error || 'Could not delete representative');
      }
    } catch (e) {
      alert('Error deleting representative');
    }
  };

  const handleReassignCustomer = async () => {
    if (!reassignModalCustomer || !targetRepId) return;
    try {
      const res = await fetch(`/api/customers/${reassignModalCustomer.id}/reassign-rep`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ newSalesRepId: targetRepId })
      });
      if (res.ok) {
        setReassignModalCustomer(null);
        loadAllCrmData();
      } else {
        const d = await res.json();
        alert(d.error || 'Failed to reassign customer');
      }
    } catch (e) {
      alert('Error reassigning customer');
    }
  };

  const handleToggleCustomerStatus = async (cust: Customer) => {
    const newStatus = cust.status === 'inactive' ? 'active' : 'inactive';
    try {
      const res = await fetch(`/api/customers/${cust.id}/status`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          status: newStatus,
          editorName: 'Super Admin',
          editorRole: 'super_admin'
        })
      });
      if (res.ok) {
        setCustomers(prev => prev.map(c => c.id === cust.id ? { ...c, status: newStatus } : c));
      } else {
        const d = await res.json();
        alert(d.error || 'Failed to update customer status');
      }
    } catch {
      alert('Network error while updating customer status');
    }
  };

  const handleDeleteCustomer = async (id: string, shopName: string) => {
    if (!window.confirm(`Are you sure you want to permanently delete customer "${shopName}"? Active sessions on their devices will also be logged out immediately.`)) {
      return;
    }
    try {
      const res = await fetch(`/api/customers/${id}`, {
        method: 'DELETE'
      });
      if (res.ok) {
        setCustomers(prev => prev.filter(c => c.id !== id));
      } else {
        const d = await res.json();
        alert(d.error || 'Failed to delete customer');
      }
    } catch {
      alert('Network error while deleting customer');
    }
  };

  const exportCustomersCsv = () => {
    const headers = ['ID', 'Shop Name', 'Full Name', 'Mobile', 'Email', 'City', 'Area', 'Address', 'Pincode', 'GST', 'Business Type', 'Reference ID', 'Assigned Sales Rep', 'Status', 'Registered Date'];
    const rows = customers.map(c => [
      c.id,
      `"${c.shopName.replace(/"/g, '""')}"`,
      `"${c.fullName.replace(/"/g, '""')}"`,
      `"${c.mobile}"`,
      `"${c.email}"`,
      `"${c.city}"`,
      `"${c.area}"`,
      `"${c.address.replace(/"/g, '""')}"`,
      `"${c.pincode}"`,
      `"${c.gstNumber || ''}"`,
      `"${c.businessType || ''}"`,
      `"${c.referenceId}"`,
      `"${c.assignedSalesRepName}"`,
      c.status,
      c.createdAt?.slice(0, 10)
    ]);
    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map(e => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `hoc_customers_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const exportInquiriesCsv = () => {
    const headers = ['ID', 'Customer Shop', 'Customer Name', 'Mobile', 'Product Model', 'Product Name', 'Quantity', 'Assigned Sales Rep', 'Reference ID', 'Status', 'Date', 'Time'];
    const rows = inquiries.map(i => [
      i.id,
      `"${(i.shopName || '').replace(/"/g, '""')}"`,
      `"${(i.name || i.customerName || '').replace(/"/g, '""')}"`,
      `"${i.phone || i.customerMobile || ''}"`,
      `"${i.modelNumber || i.productModel || ''}"`,
      `"${(i.productName || '').replace(/"/g, '""')}"`,
      `"${i.quantity || ''}"`,
      `"${i.salesRepName || ''}"`,
      `"${i.referenceId || ''}"`,
      i.status || 'pending',
      i.date || '',
      i.time || ''
    ]);
    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map(e => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `hoc_inquiries_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Filtered Customers
  const filteredCustomers = customers.filter(c => {
    const matchesSearch = 
      c.fullName.toLowerCase().includes(customerSearch.toLowerCase()) ||
      c.shopName.toLowerCase().includes(customerSearch.toLowerCase()) ||
      c.mobile.includes(customerSearch) ||
      c.city.toLowerCase().includes(customerSearch.toLowerCase());
    const matchesRep = selectedRepFilter === 'all' || c.assignedSalesRepId === selectedRepFilter;
    return matchesSearch && matchesRep;
  });

  return (
    <div className="space-y-6 w-full max-w-full overflow-x-hidden" id="crm-management-page">

      {/* Top Banner & KPI Metrics */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900 flex items-center gap-2">
            <Briefcase className="w-5 h-5 text-amber-600 shrink-0" />
            <span>CRM & Sales Reference Management</span>
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Manage sales representatives, reference ID verification, customer accounts, and automated inquiry routing.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={loadAllCrmData}
            className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-lg flex items-center gap-1 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Sync CRM</span>
          </button>

          <button
            onClick={handleOpenAddRep}
            className="px-3.5 py-1.5 bg-amber-500 hover:bg-amber-600 text-slate-950 text-xs font-bold rounded-lg shadow-sm flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Add Sales Rep</span>
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        <div className="p-4 bg-white rounded-xl border border-slate-200 shadow-sm">
          <span className="text-[11px] font-semibold text-slate-500">Total Customers</span>
          <p className="text-2xl font-bold text-slate-900 mt-1">{stats?.totalCustomers || customers.length}</p>
          <span className="text-[10px] text-emerald-600 font-semibold">{stats?.activeCustomers || customers.filter(c => c.status === 'active').length} Verified Active</span>
        </div>

        <div className="p-4 bg-white rounded-xl border border-slate-200 shadow-sm">
          <span className="text-[11px] font-semibold text-slate-500">Sales Representatives</span>
          <p className="text-2xl font-bold text-slate-900 mt-1">{salesReps.length}</p>
          <span className="text-[10px] text-indigo-600 font-semibold">{salesReps.filter(r => r.status === 'active').length} Active Territories</span>
        </div>

        <div className="p-4 bg-white rounded-xl border border-slate-200 shadow-sm">
          <span className="text-[11px] font-semibold text-slate-500">Total Inquiries</span>
          <p className="text-2xl font-bold text-slate-900 mt-1">{stats?.totalInquiries || inquiries.length}</p>
          <span className="text-[10px] text-amber-600 font-semibold">{inquiries.filter(i => i.status === 'pending').length} Pending Follow-up</span>
        </div>

        <div className="p-4 bg-white rounded-xl border border-slate-200 shadow-sm">
          <span className="text-[11px] font-semibold text-slate-500">Conversion Rate</span>
          <p className="text-2xl font-bold text-slate-900 mt-1">{stats?.overallConversionRate || 0}%</p>
          <span className="text-[10px] text-emerald-600 font-semibold">{stats?.totalConvertedInquiries || 0} Closed Inquiries</span>
        </div>

        <div className="p-4 bg-white rounded-xl border border-slate-200 shadow-sm col-span-2 sm:col-span-1">
          <span className="text-[11px] font-semibold text-slate-500">Customer Orders</span>
          <p className="text-2xl font-bold text-slate-900 mt-1">{stats?.totalOrders || orders.length}</p>
          <span className="text-[10px] text-purple-600 font-semibold">Direct Commercial Quotes</span>
        </div>
      </div>

      {/* Sub-Tabs Navigation (Internally Horizontally Scrollable on Mobile) */}
      <div className="w-full max-w-full bg-white rounded-xl border border-slate-200 shadow-2xs overflow-hidden">
        {/* Mobile Swipe Notice Bar */}
        <div className="sm:hidden px-3.5 py-1.5 bg-gradient-to-r from-amber-50 to-amber-100/60 border-b border-amber-200/60 flex items-center justify-between text-[11px] text-amber-900 font-medium">
          <span>Scroll horizontally to view all management tabs</span>
          <span className="font-bold text-[10px] bg-amber-300/80 px-1.5 py-0.5 rounded text-slate-950">
            5 Tabs
          </span>
        </div>

        <div className="flex items-center space-x-1.5 overflow-x-auto scrollbar-thin p-1.5 text-xs sm:text-sm font-semibold">
          <button
            onClick={() => setSubTab('reps')}
            className={`py-2 px-3 rounded-lg flex items-center gap-1.5 shrink-0 whitespace-nowrap transition-colors cursor-pointer ${
              subTab === 'reps'
                ? 'bg-amber-500 text-slate-950 font-bold shadow-xs'
                : 'text-slate-600 hover:text-slate-950 hover:bg-slate-100'
            }`}
          >
            <Briefcase className="w-4 h-4 shrink-0" />
            <span>Sales Representatives ({salesReps.length})</span>
          </button>

          <button
            onClick={() => setSubTab('customers')}
            className={`py-2 px-3 rounded-lg flex items-center gap-1.5 shrink-0 whitespace-nowrap transition-colors cursor-pointer ${
              subTab === 'customers'
                ? 'bg-amber-500 text-slate-950 font-bold shadow-xs'
                : 'text-slate-600 hover:text-slate-950 hover:bg-slate-100'
            }`}
          >
            <Users className="w-4 h-4 shrink-0" />
            <span>Customer Accounts ({customers.length})</span>
          </button>

          <button
            onClick={() => setSubTab('inquiries')}
            className={`py-2 px-3 rounded-lg flex items-center gap-1.5 shrink-0 whitespace-nowrap transition-colors cursor-pointer ${
              subTab === 'inquiries'
                ? 'bg-amber-500 text-slate-950 font-bold shadow-xs'
                : 'text-slate-600 hover:text-slate-950 hover:bg-slate-100'
            }`}
          >
            <MessageSquare className="w-4 h-4 shrink-0" />
            <span>Inquiries Routing ({inquiries.length})</span>
          </button>

          <button
            onClick={() => setSubTab('orders')}
            className={`py-2 px-3 rounded-lg flex items-center gap-1.5 shrink-0 whitespace-nowrap transition-colors cursor-pointer ${
              subTab === 'orders'
                ? 'bg-amber-500 text-slate-950 font-bold shadow-xs'
                : 'text-slate-600 hover:text-slate-950 hover:bg-slate-100'
            }`}
          >
            <ShoppingBag className="w-4 h-4 shrink-0" />
            <span>Orders ({orders.length})</span>
          </button>

          <button
            onClick={() => setSubTab('audit')}
            className={`py-2 px-3 rounded-lg flex items-center gap-1.5 shrink-0 whitespace-nowrap transition-colors cursor-pointer ${
              subTab === 'audit'
                ? 'bg-amber-500 text-slate-950 font-bold shadow-xs'
                : 'text-slate-600 hover:text-slate-950 hover:bg-slate-100'
            }`}
          >
            <ShieldCheck className="w-4 h-4 shrink-0" />
            <span>Audit Logs ({auditLogs.length})</span>
          </button>
        </div>
      </div>

      {/* 1. SALES REPRESENTATIVES MODULE */}
      {subTab === 'reps' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <p className="text-xs text-slate-500">
              Each Sales Representative possesses a unique 10-digit mobile Reference ID required by prospective customers during registration.
            </p>
            <button
              onClick={handleOpenAddRep}
              className="px-3 py-1.5 bg-amber-500 hover:bg-amber-600 text-slate-950 text-xs font-bold rounded-lg shadow-sm flex items-center gap-1 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Create New Representative</span>
            </button>
          </div>

          <div className="overflow-x-auto scrollbar-thin bg-white rounded-xl border border-slate-200 shadow-sm">
            <table className="w-full text-left text-xs min-w-[780px]">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                <tr>
                  <th className="p-3">Representative</th>
                  <th className="p-3">Employee ID</th>
                  <th className="p-3">Reference ID (Mobile)</th>
                  <th className="p-3">City / Territory</th>
                  <th className="p-3">Assigned Customers</th>
                  <th className="p-3">Inquiries & Converted</th>
                  <th className="p-3">Inquiry Target</th>
                  <th className="p-3">Order Target</th>
                  <th className="p-3">Revenue Target</th>
                  <th className="p-3">Status</th>
                  <th className="p-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {salesReps.map((rep) => {
                  const repCusts = customers.filter(c => c.assignedSalesRepId === rep.id).length;
                  const repInqs = inquiries.filter(i => i.salesRepId === rep.id);
                  const converted = repInqs.filter(i => i.status === 'converted').length;
                  const repOrdersList = orders.filter(o => o.salesRepId === rep.id || (o as any).assignedSalesRepId === rep.id || (rep.mobile && o.customerMobile === rep.mobile));
                  
                  const repBilledRevenue = repOrdersList.reduce((sum, ord) => {
                    let amt = 0;
                    if (ord.invoiceAmount && typeof ord.invoiceAmount === 'number' && ord.invoiceAmount > 0) {
                      amt = ord.invoiceAmount;
                    } else if ((ord as any).finalInvoiceAmount && typeof (ord as any).finalInvoiceAmount === 'number' && (ord as any).finalInvoiceAmount > 0) {
                      amt = (ord as any).finalInvoiceAmount;
                    } else if ((ord as any).billedAmount && typeof (ord as any).billedAmount === 'number' && (ord as any).billedAmount > 0) {
                      amt = (ord as any).billedAmount;
                    } else if (Array.isArray(ord.deliveryParts) && ord.deliveryParts.length > 0) {
                      const partsTotal = ord.deliveryParts.reduce((pSum: number, part: any) => pSum + (Number(part.invoiceAmount) || 0), 0);
                      if (partsTotal > 0) amt = partsTotal;
                    }
                    // Unbilled orders contribute strictly 0 to revenue
                    return sum + amt;
                  }, 0);

                  const inquiryTgt = rep.monthlyInquiryTarget || 50;
                  const orderTgt = rep.monthlyOrderTarget || 20;
                  const amountTgt = rep.monthlyAmountTarget || 500000;

                  return (
                    <tr key={rep.id} className="hover:bg-slate-50/60 transition-colors">
                      <td className="p-3">
                        <div className="flex items-center gap-3">
                          <UserAvatar
                            src={rep.photoUrl || rep.avatarUrl}
                            name={rep.name}
                            size="md"
                            status={rep.status}
                            className="shrink-0"
                          />
                          <div>
                            <div className="font-bold text-slate-900">{rep.name}</div>
                            <div className="text-[11px] text-slate-400">{rep.email}</div>
                            <div className="text-[10px] text-amber-600 font-bold mt-0.5">🔑 Pass: {rep.plainPassword || 'rep123'}</div>
                          </div>
                        </div>
                      </td>
                      <td className="p-3 font-mono font-semibold text-slate-700">
                        {rep.employeeId}
                      </td>
                      <td className="p-3">
                        <span className="font-mono font-bold text-amber-900 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded">
                          +91 {rep.mobile}
                        </span>
                      </td>
                      <td className="p-3 font-medium text-slate-700">
                        {rep.city}
                      </td>
                      <td className="p-3 font-bold text-indigo-700">
                        {repCusts} Customers
                      </td>
                      <td className="p-3">
                        <span className="font-semibold text-slate-900">{repInqs.length}</span> Inquiries
                        <span className="text-emerald-600 font-bold ml-1">({converted} Won)</span>
                      </td>
                      <td className="p-3">
                        <div className="font-semibold text-slate-800">
                          🔍 {repInqs.length} / <span className="text-slate-500">{inquiryTgt}</span>
                        </div>
                        <div className="text-[10px] text-slate-400">Inquiry Target</div>
                      </td>
                      <td className="p-3">
                        <div className="font-semibold text-slate-800">
                          📦 {repOrdersList.length} / <span className="text-slate-500">{orderTgt}</span>
                        </div>
                        <div className="text-[10px] text-slate-400">Order Target</div>
                      </td>
                      <td className="p-3">
                        <div className="font-bold text-indigo-700 font-mono">
                          ₹{repBilledRevenue.toLocaleString()}
                        </div>
                        <div className="text-[10px] text-slate-500 font-mono">
                          Tgt: ₹{amountTgt.toLocaleString()}
                        </div>
                      </td>
                      <td className="p-3">
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                          rep.status === 'active' ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-600'
                        }`}>
                          {rep.status}
                        </span>
                      </td>
                      <td className="p-3 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            onClick={() => setSelectedRepPerformance(rep)}
                            className="px-2 py-1 bg-amber-50 hover:bg-amber-100 border border-amber-300 text-amber-900 rounded-lg text-xs font-bold transition-colors flex items-center gap-1 cursor-pointer"
                            title="View Sales Rep Funnel & Rejection Breakdown"
                          >
                            <TrendingUp className="w-3.5 h-3.5 text-amber-600" />
                            <span>Funnel & Rejections</span>
                          </button>
                          <button
                            onClick={() => handleOpenEditRep(rep)}
                            className="p-1.5 hover:bg-slate-100 text-slate-600 rounded-lg transition-colors cursor-pointer"
                            title="Edit Representative"
                          >
                            <Edit className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => handleDeleteRep(rep.id)}
                            className="p-1.5 hover:bg-red-50 text-red-600 rounded-lg transition-colors cursor-pointer"
                            title="Deactivate / Delete"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 2. CUSTOMER ACCOUNTS MODULE */}
      {subTab === 'customers' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              {/* Search */}
              <div className="relative w-64">
                <Search className="absolute left-3 top-2.5 w-4 h-4 text-slate-400" />
                <input
                  type="text"
                  placeholder="Search customer, shop, mobile..."
                  value={customerSearch}
                  onChange={(e) => setCustomerSearch(e.target.value)}
                  className="w-full pl-9 pr-3 py-1.5 text-xs border border-slate-300 rounded-lg outline-none"
                />
              </div>

              {/* Rep Filter */}
              <select
                value={selectedRepFilter}
                onChange={(e) => setSelectedRepFilter(e.target.value)}
                className="text-xs px-3 py-1.5 border border-slate-300 rounded-lg bg-white outline-none font-medium"
              >
                <option value="all">All Sales Representatives</option>
                {salesReps.map(r => (
                  <option key={r.id} value={r.id}>
                    Rep: {r.name} ({r.city})
                  </option>
                ))}
              </select>
            </div>

            <button
              onClick={exportCustomersCsv}
              className="px-3 py-1.5 bg-slate-900 hover:bg-slate-800 text-amber-400 text-xs font-bold rounded-lg shadow-sm flex items-center gap-1.5"
            >
              <FileDown className="w-3.5 h-3.5" />
              <span>Export Customers (CSV)</span>
            </button>
          </div>

          <div className="overflow-x-auto scrollbar-thin bg-white rounded-xl border border-slate-200 shadow-sm">
            <table className="w-full text-left text-xs min-w-[780px]">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                <tr>
                  <th className="p-3">Shop / Customer</th>
                  <th className="p-3">Contact</th>
                  <th className="p-3">Location</th>
                  <th className="p-3">Assigned Sales Rep</th>
                  <th className="p-3">Reference ID</th>
                  <th className="p-3">Status</th>
                  <th className="p-3 text-right">Reassign / Manage</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredCustomers.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="p-6 text-center text-slate-400">
                      No customer accounts found matching criteria.
                    </td>
                  </tr>
                ) : (
                  filteredCustomers.map((cust) => (
                    <tr key={cust.id} className="hover:bg-slate-50/60 transition-colors">
                      <td className="p-3">
                        <div className="flex items-center gap-2.5">
                          <UserAvatar
                            src={cust.photoUrl || cust.shopLogoUrl}
                            name={cust.shopName}
                            size="md"
                            status={cust.status}
                            className="shrink-0"
                          />
                          <div>
                            <div className="font-bold text-slate-900">{cust.shopName}</div>
                            <div className="text-[11px] text-slate-500">{cust.fullName}</div>
                          </div>
                        </div>
                      </td>
                      <td className="p-3">
                        <div className="font-mono text-slate-800">+91 {cust.mobile}</div>
                        <div className="text-[11px] text-slate-400">{cust.email}</div>
                      </td>
                      <td className="p-3">
                        <div className="text-slate-800">{cust.city}, {cust.state}</div>
                        <div className="text-[11px] text-slate-400">{cust.area} - {cust.pincode}</div>
                      </td>
                      <td className="p-3">
                        <span className="font-semibold text-slate-900 bg-slate-100 px-2 py-0.5 rounded">
                          {cust.assignedSalesRepName}
                        </span>
                      </td>
                      <td className="p-3 font-mono text-amber-900 font-bold">
                        {cust.referenceId}
                      </td>
                      <td className="p-3">
                        <button
                          type="button"
                          onClick={() => handleToggleCustomerStatus(cust)}
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase transition-all cursor-pointer inline-flex items-center gap-1 border ${
                            cust.status === 'active' 
                              ? 'bg-emerald-100 hover:bg-emerald-200 text-emerald-800 border-emerald-300' 
                              : 'bg-rose-100 hover:bg-rose-200 text-rose-800 border-rose-300'
                          }`}
                          title={`Click to mark ${cust.status === 'active' ? 'Inactive' : 'Active'}`}
                        >
                          <span className={`w-1.5 h-1.5 rounded-full ${cust.status === 'active' ? 'bg-emerald-600' : 'bg-rose-600'}`} />
                          <span>{cust.status}</span>
                        </button>
                      </td>
                      <td className="p-3 text-right">
                        <div className="inline-flex items-center gap-1.5 justify-end">
                          <button
                            type="button"
                            onClick={() => {
                              setReassignModalCustomer(cust);
                              setTargetRepId(cust.assignedSalesRepId);
                            }}
                            className="px-2 py-1 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-300 font-semibold rounded text-[11px] inline-flex items-center gap-1 cursor-pointer transition-colors"
                            title="Reassign to another Sales Representative"
                          >
                            <UserCheck className="w-3 h-3 text-amber-600" />
                            <span>Reassign</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => handleDeleteCustomer(cust.id, cust.shopName)}
                            className="p-1 bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200 rounded text-[11px] inline-flex items-center cursor-pointer transition-colors"
                            title="Delete Customer Account"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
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
      )}

      {/* 3. INQUIRIES ROUTING MODULE */}
      {subTab === 'inquiries' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <p className="text-xs text-slate-500">
              Live audit of every WhatsApp and quotation inquiry, showing automatic routing to assigned seller.
            </p>
            <button
              onClick={exportInquiriesCsv}
              className="px-3 py-1.5 bg-slate-900 hover:bg-slate-800 text-amber-400 text-xs font-bold rounded-lg shadow-sm flex items-center gap-1.5"
            >
              <FileDown className="w-3.5 h-3.5" />
              <span>Export Inquiries (CSV)</span>
            </button>
          </div>

          {/* Follow-up Reminder Banner (Office Hours Alert 10:00 - 19:00) */}
          <FollowupReminderBanner
            inquiries={inquiries}
            onOpenReminderModal={(inq) => {
              setReminderInquiry(inq);
              setIsReminderModalOpen(true);
            }}
            onAdvanceStage={handleAdvanceInquiryStage}
            onCompleteReminder={handleCompleteReminder}
          />

          <div className="overflow-x-auto scrollbar-thin bg-white rounded-xl border border-slate-200 shadow-sm">
            <table className="w-full text-left text-xs min-w-[780px]">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                <tr>
                  <th className="p-3">Date / Time</th>
                  <th className="p-3">Customer Shop</th>
                  <th className="p-3">Product Model</th>
                  <th className="p-3">Quantity</th>
                  <th className="p-3">Routed To Sales Rep</th>
                  <th className="p-3">Reference ID</th>
                  <th className="p-3">Status</th>
                  <th className="p-3">Follow-up Alarm</th>
                  <th className="p-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {inquiries.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="p-6 text-center text-slate-400">
                      No inquiries recorded yet.
                    </td>
                  </tr>
                ) : (
                  inquiries.slice().sort(sortByOldestFirst).map((inq) => (
                    <tr key={inq.id} className="hover:bg-slate-50/60 transition-colors">
                      <td className="p-3 font-mono text-[11px] text-slate-500">
                        {inq.date || inq.createdAt?.slice(0, 10)} {inq.time}
                      </td>
                      <td className="p-3">
                        <div className="font-bold text-slate-900">{inq.shopName || inq.name}</div>
                        <div className="text-[11px] text-slate-400">+91 {inq.phone || inq.customerMobile}</div>
                      </td>
                      <td className="p-3">
                        {(() => {
                          const isCustom = Boolean(
                            inq.modelNumber === 'Finish' || 
                            inq.modelNumber === 'SKD' || 
                            inq.productModel === 'Finish' || 
                            inq.productModel === 'SKD' || 
                            inq.productModel?.startsWith('CUSTOM-') || 
                            inq.modelNumber?.startsWith('CUSTOM-') ||
                            (inq.inquiryItems && inq.inquiryItems.some(i => i.isCustom))
                          );
                          const firstType = (inq.inquiryItems?.[0]?.itemType) || (inq.modelNumber === 'SKD' ? 'SKD' : 'Finish');

                          if (isCustom) {
                            return (
                              <div>
                                <span className={`px-1.5 py-0.5 rounded text-[10px] font-black uppercase tracking-wider mr-1.5 ${
                                  firstType === 'SKD' ? 'bg-blue-100 text-blue-800 border border-blue-200' : 'bg-amber-100 text-amber-900 border border-amber-300'
                                }`}>
                                  {firstType}
                                </span>
                                <span className="font-semibold text-slate-800 text-xs">
                                  {inq.inquiryItems?.[0]?.productName || inq.productName?.replace(/^(?:Finish|SKD)\s*/i, '') || 'Custom Factory Order'}
                                  {inq.inquiryItems && inq.inquiryItems.length > 1 && ` (+${inq.inquiryItems.length - 1} more)`}
                                </span>
                              </div>
                            );
                          }

                          return (
                            <>
                              <div className="font-semibold text-slate-800">
                                Model {inq.modelNumber || inq.productModel}
                              </div>
                              <div className="text-[11px] text-slate-500">{inq.productName}</div>
                            </>
                          );
                        })()}
                      </td>
                      <td className="p-3 font-bold text-slate-700">
                        {inq.quantity || '1 Project'}
                      </td>
                      <td className="p-3">
                        <span className="font-semibold text-indigo-700 bg-indigo-50 border border-indigo-200 px-2 py-0.5 rounded">
                          {inq.salesRepName}
                        </span>
                      </td>
                      <td className="p-3 font-mono text-amber-900 font-bold">
                        {inq.referenceId}
                      </td>
                      <td className="p-3">
                        <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                          inq.status === 'converted'
                            ? 'bg-emerald-100 text-emerald-800'
                            : inq.status === 'contacted'
                            ? 'bg-blue-100 text-blue-800'
                            : 'bg-amber-100 text-amber-800'
                        }`}>
                          {inq.status || 'pending'}
                        </span>
                      </td>
                      <td className="p-3">
                        {['pricing_shared', 'followup_1', 'followup_2', 'followup_3'].includes(inq.status || '') ? (
                          <button
                            type="button"
                            onClick={() => {
                              setReminderInquiry(inq);
                              setIsReminderModalOpen(true);
                            }}
                            className={`inline-flex items-center gap-1.5 px-2 py-1 text-[11px] font-bold rounded-lg border shadow-2xs transition-all cursor-pointer ${
                              inq.reminderDate && inq.reminderStatus !== 'completed'
                                ? inq.reminderDate <= todayStr
                                  ? 'bg-rose-600 hover:bg-rose-700 text-white border-rose-700 animate-pulse'
                                  : 'bg-amber-100 hover:bg-amber-200 text-amber-950 border-amber-300'
                                : inq.reminderStatus === 'completed'
                                ? 'bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border-emerald-300'
                                : 'bg-slate-50 hover:bg-amber-50 text-slate-600 hover:text-amber-900 border-slate-200'
                            }`}
                            title={inq.reminderDescription ? `Note: ${inq.reminderDescription}` : 'Set Follow-up Alarm'}
                          >
                            <Bell className={`w-3.5 h-3.5 ${
                              inq.reminderDate && inq.reminderStatus !== 'completed' && inq.reminderDate <= todayStr
                                ? 'text-white'
                                : 'text-amber-600'
                            }`} />
                            <span>
                              {inq.reminderDate && inq.reminderStatus !== 'completed'
                                ? inq.reminderDate <= todayStr
                                  ? `Due: ${inq.reminderDate.slice(5)}`
                                  : `Alarm: ${inq.reminderDate.slice(5)}`
                                : inq.reminderStatus === 'completed'
                                ? `Done (${inq.reminderDate?.slice(5)})`
                                : 'Set Alarm'}
                            </span>
                          </button>
                        ) : (
                          <span className="text-slate-300 text-xs">—</span>
                        )}
                      </td>
                      <td className="p-3 text-right">
                        <button
                          type="button"
                          onClick={() => handleDeleteInquiry(inq.id)}
                          className="p-1 bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200 rounded text-[11px] inline-flex items-center cursor-pointer transition-colors"
                          title="Delete Inquiry"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 4. ORDERS MODULE */}
      {subTab === 'orders' && (
        <div className="space-y-3">
          {/* Single-Row Search, Filter & Sort Control Bar */}
          <div className="bg-white p-2.5 sm:p-3 rounded-2xl border border-slate-200 shadow-2xs space-y-2">
            <div className="flex items-center gap-2 overflow-x-auto scrollbar-thin pb-1 sm:pb-0 w-full">
              {/* 1. Search Box (Order ID, Customer Name, Rep Name) */}
              <div className="relative flex-1 min-w-[180px] sm:min-w-[220px] shrink-0 sm:shrink">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={orderSearchQuery}
                  onChange={(e) => setOrderSearchQuery(e.target.value)}
                  placeholder="Search Order ID, Customer, Rep..."
                  className="w-full pl-8 pr-7 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-[11px] font-semibold outline-none focus:border-amber-500 focus:bg-white transition-all"
                />
                {orderSearchQuery && (
                  <button
                    type="button"
                    onClick={() => setOrderSearchQuery('')}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-0.5 rounded-full"
                  >
                    <X className="w-3 h-3" />
                  </button>
                )}
              </div>

              {/* 2. Sales Representative Filter */}
              <div className="flex items-center gap-1 bg-slate-50 border border-slate-200 rounded-xl px-2 py-1.5 text-[11px] font-semibold shrink-0">
                <Briefcase className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                <span className="text-slate-500 hidden xl:inline">Rep:</span>
                <select
                  value={orderRepFilter}
                  onChange={(e) => setOrderRepFilter(e.target.value)}
                  className="bg-transparent text-slate-900 font-bold outline-none cursor-pointer max-w-[125px] truncate text-[11px]"
                >
                  <option value="ALL">All Reps ({salesReps.length})</option>
                  {uniqueOrderReps.map(r => (
                    <option key={r.name} value={r.name}>
                      {r.name} ({r.count})
                    </option>
                  ))}
                </select>
              </div>

              {/* 3. Customer / Party Name Filter */}
              <div className="flex items-center gap-1 bg-slate-50 border border-slate-200 rounded-xl px-2 py-1.5 text-[11px] font-semibold shrink-0">
                <Users className="w-3.5 h-3.5 text-blue-500 shrink-0" />
                <span className="text-slate-500 hidden xl:inline">Party:</span>
                <select
                  value={orderCustomerFilter}
                  onChange={(e) => setOrderCustomerFilter(e.target.value)}
                  className="bg-transparent text-slate-900 font-bold outline-none cursor-pointer max-w-[135px] truncate text-[11px]"
                >
                  <option value="ALL">All Parties</option>
                  {uniqueOrderCustomers.map(c => (
                    <option key={c.name} value={c.name}>
                      {c.name} ({c.count})
                    </option>
                  ))}
                </select>
              </div>

              {/* 4. Status / Stage Filter */}
              <div className="flex items-center gap-1 bg-slate-50 border border-slate-200 rounded-xl px-2 py-1.5 text-[11px] font-semibold shrink-0">
                <Filter className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                <span className="text-slate-500 hidden xl:inline">Status:</span>
                <select
                  value={orderStatusFilter}
                  onChange={(e) => setOrderStatusFilter(e.target.value)}
                  className="bg-transparent text-slate-900 font-bold outline-none cursor-pointer max-w-[120px] text-[11px]"
                >
                  <option value="ALL">All Statuses</option>
                  <option value="pending">Pending</option>
                  <option value="confirmed">Confirmed</option>
                  <option value="in_production">In Production</option>
                  <option value="packing">Packing / Packed</option>
                  <option value="dispatched">Dispatched</option>
                  <option value="completed">Completed</option>
                  <option value="HOLD">On Hold ⏸️</option>
                  <option value="BILLING_PENDING">Billing Pending 💳</option>
                  <option value="BILLING_COMPLETED">Billing Cleared ✅</option>
                </select>
              </div>

              {/* 5. Sort By Dropdown */}
              <div className="flex items-center gap-1 bg-slate-50 border border-slate-200 rounded-xl px-2 py-1.5 text-[11px] font-semibold shrink-0">
                <span className="text-slate-500 hidden xl:inline">Sort:</span>
                <select
                  value={orderSortBy}
                  onChange={(e) => setOrderSortBy(e.target.value as any)}
                  className="bg-transparent text-slate-900 font-bold outline-none cursor-pointer max-w-[130px] text-[11px]"
                >
                  <option value="newest">Newest First</option>
                  <option value="oldest">Oldest First</option>
                  <option value="customer_asc">Party (A-Z)</option>
                  <option value="rep_asc">Rep (A-Z)</option>
                  <option value="qty_desc">Highest Qty</option>
                </select>
              </div>

              {/* 6. Reserved Clear Filters Slot (Single-row alignment) */}
              <div className="shrink-0 min-w-[68px]">
                {hasActiveOrderFilters ? (
                  <button
                    type="button"
                    onClick={resetOrderFilters}
                    className="w-full px-2 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 font-bold text-[11px] rounded-xl flex items-center justify-center gap-1 transition-all cursor-pointer"
                    title="Reset all filters"
                  >
                    <X className="w-3 h-3" />
                    <span>Clear</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled
                    className="w-full px-2 py-1.5 bg-slate-100 text-slate-300 border border-slate-200/60 font-semibold text-[11px] rounded-xl flex items-center justify-center gap-1 opacity-50 cursor-not-allowed"
                    title="No active filters"
                  >
                    <X className="w-3 h-3" />
                    <span>Clear</span>
                  </button>
                )}
              </div>
            </div>

            {/* Filter Summary Strip */}
            <div className="flex items-center justify-between text-[11px] text-slate-500 pt-1.5 border-t border-slate-100 flex-wrap gap-2">
              <div className="flex items-center gap-2 flex-wrap font-semibold">
                <span className="font-bold text-slate-900">
                  Showing {filteredOrders.length} of {orders.length} Total Orders
                </span>
                {orderRepFilter !== 'ALL' && (
                  <span className="bg-amber-100 text-amber-900 px-2 py-0.5 rounded font-bold text-[10px]">
                    Rep: {orderRepFilter}
                  </span>
                )}
                {orderCustomerFilter !== 'ALL' && (
                  <span className="bg-blue-100 text-blue-900 px-2 py-0.5 rounded font-bold text-[10px]">
                    Party: {orderCustomerFilter}
                  </span>
                )}
                {orderStatusFilter !== 'ALL' && (
                  <span className="bg-emerald-100 text-emerald-900 px-2 py-0.5 rounded font-bold text-[10px]">
                    Status: {orderStatusFilter}
                  </span>
                )}
              </div>

              <div className="font-mono text-[11px] font-bold text-slate-700">
                Filtered Total Quantity:{' '}
                <span className="text-amber-600 font-black">
                  {filteredOrders.reduce((sum, o) => sum + (o.totalOrderedQty || parseInt(String(o.totalQuantity), 10) || 0), 0)} Units
                </span>
              </div>
            </div>
          </div>

          <div className="overflow-x-auto scrollbar-thin bg-white rounded-xl border border-slate-200 shadow-xs">
            <table className="w-full text-left text-xs min-w-[780px]">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                <tr>
                  <th className="p-3">Order ID</th>
                  <th className="p-3">Date</th>
                  <th className="p-3">Customer Shop</th>
                  <th className="p-3">Items Summary</th>
                  <th className="p-3">Total Qty</th>
                  <th className="p-3">Assigned Sales Rep</th>
                  <th className="p-3">Status</th>
                  <th className="p-3 text-right">Actions / Rights</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredOrders.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="p-8 text-center text-slate-400 font-semibold">
                      {hasActiveOrderFilters
                        ? 'No commercial orders match your search and filter criteria.'
                        : 'No commercial orders submitted yet.'}
                    </td>
                  </tr>
                ) : (
                  filteredOrders.map((ord) => (
                    <tr key={ord.id} className="hover:bg-slate-50/60 transition-colors">
                      <td className="p-3 font-mono font-bold text-slate-900">
                        <a
                          href={`#order-detail/${ord.id}`}
                          onClick={(e) => {
                            e.preventDefault();
                            window.location.hash = `order-detail/${ord.id}`;
                          }}
                          className="text-blue-600 hover:text-blue-800 hover:underline flex items-center gap-1 cursor-pointer"
                          title="Open full timeline, audit history and details"
                        >
                          <span>#{ord.masterOrderId || ord.id}</span>
                          <ExternalLink className="w-3 h-3 text-blue-500 shrink-0" />
                        </a>
                      </td>
                      <td className="p-3 text-[11px] text-slate-500">
                        {ord.date} {ord.time}
                      </td>
                      <td className="p-3">
                        <div className="font-bold text-slate-900">{ord.shopName}</div>
                        <div className="text-[11px] text-slate-500">{ord.customerName} (+91 {ord.customerMobile})</div>
                      </td>
                      <td className="p-3 max-w-xs">
                        <div className="truncate text-slate-700">
                          {ord.items.map(i => {
                            const isCust = Boolean(i.isCustom || i.itemType || i.modelNumber === 'Finish' || i.modelNumber === 'SKD');
                            if (isCust) {
                              const t = i.itemType || (i.modelNumber === 'SKD' ? 'SKD' : 'Finish');
                              const d = (i.productName || i.description || 'Custom Item').replace(/^(?:Finish|SKD)\s*/i, '');
                              return `[${t}] ${d} (${i.quantity} ${i.unit || 'Pcs'})`;
                            }
                            return `Model ${i.modelNumber} (${i.quantity} ${i.unit || 'Pcs'})`;
                          }).join(', ')}
                        </div>
                      </td>
                      <td className="p-3 font-bold text-slate-900">
                        {ord.totalQuantity}
                      </td>
                      <td className="p-3 font-semibold text-slate-800">
                        {ord.salesRepName}
                      </td>
                      <td className="p-3">
                        <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                          ord.orderStatus === 'completed'
                            ? 'bg-emerald-100 text-emerald-800'
                            : ord.orderStatus === 'dispatched'
                            ? 'bg-indigo-100 text-indigo-800'
                            : ord.orderStatus === 'confirmed'
                            ? 'bg-blue-100 text-blue-800'
                            : 'bg-amber-100 text-amber-800'
                        }`}>
                          {ord.orderStatus}
                        </span>
                      </td>
                      <td className="p-3 text-right">
                        {isOrderLocked(ord) ? (
                          <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-slate-100 text-slate-500 border border-slate-200 uppercase" title="Locked in Packing or Dispatch stage">
                            Locked (Packing/Dispatch)
                          </span>
                        ) : (
                          <div className="flex items-center justify-end gap-1.5 flex-wrap sm:flex-nowrap">
                            <button
                              type="button"
                              onClick={() => handleStartEditOrderItems(ord)}
                              className="px-2 py-1 bg-amber-500 hover:bg-amber-600 text-slate-950 border border-amber-600 rounded text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer transition-colors shadow-2xs"
                              title="Admin: Modify individual item models and quantities"
                            >
                              <Wrench className="w-3 h-3" />
                              <span>Modify Items</span>
                            </button>
                            <a
                              href={`#order-detail/${ord.id}`}
                              onClick={(e) => {
                                e.preventDefault();
                                window.location.hash = `order-detail/${ord.id}`;
                              }}
                              className="px-2 py-1 bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 rounded text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                              title="Edit / View Details & Timeline"
                            >
                              <Edit className="w-3 h-3" />
                              <span>Timeline</span>
                            </a>
                            <button
                              type="button"
                              onClick={() => handleDeleteOrder(ord.id)}
                              className="p-1 bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200 rounded text-[11px] inline-flex items-center cursor-pointer transition-colors"
                              title="Delete Order"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 5. AUDIT LOGS MODULE */}
      {subTab === 'audit' && (
        <div className="space-y-4">
          <p className="text-xs text-slate-500">
            Immutable security and activity trail tracking logins, customer registrations, seller assignments, and password reset actions.
          </p>

          <div className="overflow-x-auto scrollbar-thin bg-white rounded-xl border border-slate-200 shadow-sm">
            <table className="w-full text-left text-xs min-w-[780px]">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                <tr>
                  <th className="p-3">Timestamp</th>
                  <th className="p-3">Role</th>
                  <th className="p-3">User</th>
                  <th className="p-3">Action</th>
                  <th className="p-3">Details</th>
                  <th className="p-3">IP Address</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {auditLogs.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="p-6 text-center text-slate-400">
                      No audit events recorded yet.
                    </td>
                  </tr>
                ) : (
                  auditLogs.slice(0, 100).map((log) => (
                    <tr key={log.id} className="hover:bg-slate-50/60 font-mono text-[11px]">
                      <td className="p-3 text-slate-500 whitespace-nowrap">
                        {log.timestamp}
                      </td>
                      <td className="p-3">
                        <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                          log.role === 'admin'
                            ? 'bg-purple-100 text-purple-800'
                            : log.role === 'sales_rep'
                            ? 'bg-blue-100 text-blue-800'
                            : 'bg-slate-100 text-slate-700'
                        }`}>
                          {log.role}
                        </span>
                      </td>
                      <td className="p-3 font-semibold text-slate-800">
                        {log.userName}
                      </td>
                      <td className="p-3 font-bold text-slate-900">
                        {log.action}
                      </td>
                      <td className="p-3 text-slate-600 max-w-sm truncate" title={log.details}>
                        {log.details}
                      </td>
                      <td className="p-3 text-slate-400">
                        {log.ipAddress || '127.0.0.1'}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* SALES REPRESENTATIVE MODAL (CREATE / EDIT) */}
      {isRepModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-sm p-4">
          <div className="w-full max-w-xl bg-white rounded-3xl shadow-2xl border border-slate-200 overflow-hidden animate-in fade-in zoom-in-95 duration-150 flex flex-col max-h-[92vh]">
            {/* Modal Header */}
            <div className="bg-slate-950 text-white p-5 flex items-center justify-between border-b border-slate-800 shrink-0">
              <div className="flex items-center gap-2">
                <Briefcase className="w-5 h-5 text-amber-400" />
                <div>
                  <h3 className="font-bold text-sm text-white">
                    {editingRep ? 'Edit Sales Representative' : 'Add New Sales Representative'}
                  </h3>
                  <p className="text-[10px] text-amber-400 mt-0.5">
                    Configure staff identity, reference directory and target quotas.
                  </p>
                </div>
              </div>
              <button
                onClick={() => setIsRepModalOpen(false)}
                className="p-1.5 text-slate-400 hover:text-white transition-colors cursor-pointer text-sm"
              >
                ✕
              </button>
            </div>

            {/* Modal Body */}
            <form onSubmit={handleSaveRep} className="p-6 space-y-5 overflow-y-auto flex-1 text-xs">
              {/* SECTION 1: Personal & Territory Info */}
              <div className="space-y-3">
                <span className="text-[10px] font-black uppercase text-slate-400 tracking-wider block">
                  1. Profile Identity & Territory
                </span>

                {/* Sales Rep Photo Upload */}
                <PhotoUploadInput
                  label="Representative Photo (સેલ્સ રિપ્રેઝન્ટેટિવ ફોટો)"
                  subLabel="Upload profile photo (Optional)"
                  value={repForm.photoUrl}
                  onChange={(url) => setRepForm({ ...repForm, photoUrl: url })}
                />
                
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">
                    Representative Full Name *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Paresh V. (Head of Sales)"
                    value={repForm.name}
                    onChange={(e) => setRepForm({ ...repForm, name: e.target.value })}
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-amber-500/30 focus:border-amber-500 transition-all"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="font-semibold text-slate-700 block mb-1">
                      Employee ID *
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. HOC-SR-104"
                      value={repForm.employeeId}
                      onChange={(e) => setRepForm({ ...repForm, employeeId: e.target.value })}
                      className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 text-xs text-slate-800 font-mono focus:outline-none focus:ring-2 focus:ring-amber-500/30 focus:border-amber-500 transition-all"
                    />
                  </div>

                  <div>
                    <label className="font-semibold text-slate-700 block mb-1">
                      Reference ID (10-Digit Mobile) *
                    </label>
                    <input
                      type="tel"
                      required
                      maxLength={10}
                      placeholder="e.g. 9727477761"
                      value={repForm.mobile}
                      onChange={(e) => setRepForm({ ...repForm, mobile: e.target.value.replace(/[^0-9]/g, '') })}
                      className="w-full px-3.5 py-2.5 bg-amber-50/40 border border-amber-200 rounded-xl text-xs text-amber-900 font-mono font-bold focus:outline-none focus:ring-2 focus:ring-amber-500/30 focus:border-amber-500 transition-all"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="sm:col-span-2">
                    <label className="font-semibold text-slate-700 block mb-1">
                      Email Address
                    </label>
                    <input
                      type="email"
                      placeholder="rep@hoclighting.com"
                      value={repForm.email}
                      onChange={(e) => setRepForm({ ...repForm, email: e.target.value })}
                      className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-amber-500/30 focus:border-amber-500 transition-all"
                    />
                  </div>

                  <div>
                    <label className="font-semibold text-slate-700 block mb-1">
                      City / Territory
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. Surat"
                      value={repForm.city}
                      onChange={(e) => setRepForm({ ...repForm, city: e.target.value })}
                      className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-amber-500/30 focus:border-amber-500 transition-all"
                    />
                  </div>
                </div>

                <div>
                  <label className="font-semibold text-slate-700 block mb-1">
                    WhatsApp Routing Number (Optional)
                  </label>
                  <input
                    type="tel"
                    placeholder="Default uses Mobile (Leave blank if same)"
                    value={repForm.whatsappNumber}
                    onChange={(e) => setRepForm({ ...repForm, whatsappNumber: e.target.value })}
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-amber-500/30 focus:border-amber-500 transition-all"
                  />
                </div>
              </div>

              {/* SECTION 2: Monthly Performance Targets */}
              <div className="space-y-3 bg-slate-50 p-4 rounded-2xl border border-slate-200">
                <span className="text-[10px] font-black uppercase text-indigo-500 tracking-wider block">
                  2. Monthly Target Quotas Setup
                </span>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="font-semibold text-slate-700 block mb-1">
                      Inquiries Target *
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={repForm.monthlyInquiryTarget}
                      onChange={(e) => setRepForm({ ...repForm, monthlyInquiryTarget: Number(e.target.value) })}
                      className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-xs text-slate-800 font-bold focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all"
                    />
                  </div>

                  <div>
                    <label className="font-semibold text-slate-700 block mb-1">
                      Orders Target *
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={repForm.monthlyOrderTarget}
                      onChange={(e) => setRepForm({ ...repForm, monthlyOrderTarget: Number(e.target.value) })}
                      className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-xs text-slate-800 font-bold focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all"
                    />
                  </div>

                  <div>
                    <label className="font-semibold text-slate-700 block mb-1">
                      Amount Target (₹) *
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={repForm.monthlyAmountTarget}
                      onChange={(e) => setRepForm({ ...repForm, monthlyAmountTarget: Number(e.target.value) })}
                      className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-xs text-slate-800 font-mono font-bold focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all"
                    />
                  </div>
                </div>
              </div>

              {/* SECTION 3: Security & Login Configuration */}
              <div className="space-y-3">
                <span className="text-[10px] font-black uppercase text-slate-400 tracking-wider block">
                  3. Security & Portal Access
                </span>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="font-semibold text-slate-700 block mb-1">
                      {editingRep ? 'Change Password (Blank to keep)' : 'Initial Password *'}
                    </label>
                    <input
                      type="password"
                      placeholder={editingRep ? 'Keep current' : 'e.g. rep123'}
                      value={repForm.password}
                      onChange={(e) => setRepForm({ ...repForm, password: e.target.value })}
                      className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-amber-500/30 focus:border-amber-500 transition-all"
                    />
                  </div>

                  <div>
                    <label className="font-semibold text-slate-700 block mb-1">
                      Account Status
                    </label>
                    <select
                      value={repForm.status}
                      onChange={(e) => setRepForm({ ...repForm, status: e.target.value as any })}
                      className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-amber-500/30 focus:border-amber-500 transition-all cursor-pointer select"
                    >
                      <option value="active">Active (Can accept Clients)</option>
                      <option value="inactive">Inactive / Deactivated</option>
                    </select>
                  </div>
                </div>
              </div>

              {/* Footer Actions */}
              <div className="flex justify-end gap-2 pt-4 border-t border-slate-100 shrink-0">
                <button
                  type="button"
                  onClick={() => setIsRepModalOpen(false)}
                  className="px-5 py-2.5 border border-slate-200 text-slate-700 rounded-xl font-bold hover:bg-slate-50 cursor-pointer transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-6 py-2.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-black rounded-xl cursor-pointer transition-all shadow-md shadow-amber-500/10 flex items-center gap-1.5"
                >
                  <span>{editingRep ? 'Save Changes' : 'Create Representative'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* REASSIGN CUSTOMER MODAL */}
      {reassignModalCustomer && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-sm p-4">
          <div className="w-full max-w-md bg-white rounded-2xl shadow-2xl border border-slate-200 p-6 space-y-4">
            <h3 className="font-bold text-slate-900 text-base flex items-center gap-2">
              <UserCheck className="w-5 h-5 text-amber-600" />
              <span>Reassign Customer to Sales Rep</span>
            </h3>

            <p className="text-xs text-slate-600">
              Customer: <strong>{reassignModalCustomer.shopName}</strong> ({reassignModalCustomer.fullName})<br />
              Current Representative: <strong>{reassignModalCustomer.assignedSalesRepName}</strong> (Ref ID: {reassignModalCustomer.referenceId})
            </p>

            <div>
              <label className="font-semibold text-slate-700 block mb-1 text-xs">
                Select New Sales Representative:
              </label>
              <select
                value={targetRepId}
                onChange={(e) => setTargetRepId(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg outline-none text-xs font-semibold bg-white"
              >
                {salesReps.map(r => (
                  <option key={r.id} value={r.id}>
                    {r.name} ({r.city}) - Ref ID: {r.mobile}
                  </option>
                ))}
              </select>
            </div>

            <p className="text-[11px] text-amber-800 bg-amber-50 p-2.5 rounded-lg border border-amber-200">
              ⚡ All future customer inquiries and quotation requests will immediately route to the new representative's WhatsApp and dashboard.
            </p>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setReassignModalCustomer(null)}
                className="px-3.5 py-1.5 border border-slate-300 rounded-lg text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleReassignCustomer}
                className="px-4 py-1.5 bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold rounded-lg text-xs shadow"
              >
                Confirm Reassignment
              </button>
            </div>
          </div>
        </div>
      )}

      {/* SALES REPRESENTATIVE PERFORMANCE & REJECTION REPORT MODAL */}
      {selectedRepPerformance && (() => {
        const rep = selectedRepPerformance;
        const repCusts = customers.filter(c => c.assignedSalesRepId === rep.id);
        const repInqs = inquiries.filter(i => i.salesRepId === rep.id || (i.referenceId && i.referenceId.includes(rep.mobile)));
        const repOrds = orders.filter(o => o.salesRepId === rep.id || (o.referenceId && o.referenceId.includes(rep.mobile)));
        
        const contactedCount = repInqs.filter(i => i.status === 'contacted').length;
        const pricingCount = repInqs.filter(i => i.status === 'pricing_shared').length;
        const f1Count = repInqs.filter(i => i.status === 'followup_1').length;
        const f2Count = repInqs.filter(i => i.status === 'followup_2').length;
        const f3Count = repInqs.filter(i => i.status === 'followup_3').length;
        const totalFollowups = f1Count + f2Count + f3Count;
        const convertedCount = repInqs.filter(i => i.status === 'converted').length;
        const rejectedInqs = repInqs.filter(i => i.status === 'rejected');
        const rejectedCount = rejectedInqs.length;
        const pendingCount = repInqs.filter(i => i.status === 'pending' || !i.status).length;
        const target = rep.monthlyTarget || 30;
        const conversionRate = repInqs.length > 0 ? Math.round((convertedCount / repInqs.length) * 100) : 0;
        const progress = Math.min(100, Math.round((convertedCount / target) * 100));

        // Group rejections by reason
        const rejectionReasonCounts: { [reason: string]: number } = {};
        rejectedInqs.forEach(inq => {
          const r = inq.rejectionReason || 'Reason Not Specified';
          rejectionReasonCounts[r] = (rejectionReasonCounts[r] || 0) + 1;
        });

        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-sm p-4 overflow-y-auto">
            <div className="w-full max-w-3xl bg-white rounded-2xl shadow-2xl border border-slate-200 p-6 space-y-5 my-8">
              {/* Modal Header */}
              <div className="flex items-center justify-between pb-3 border-b border-slate-200">
                <div className="flex items-center gap-3">
                  <UserAvatar
                    src={rep.photoUrl || rep.avatarUrl}
                    name={rep.name}
                    size="lg"
                    status={rep.status}
                    className="shrink-0"
                  />
                  <div>
                    <h3 className="font-bold text-slate-900 text-lg flex items-center gap-2">
                      <span>{rep.name}</span>
                      <span className="text-xs font-mono font-bold bg-slate-100 text-slate-700 px-2 py-0.5 rounded">
                        {rep.employeeId}
                      </span>
                    </h3>
                    <p className="text-xs text-slate-500">
                      Territory: {rep.city} • Mobile: +91 {rep.mobile} • WhatsApp: +91 {rep.whatsappNumber}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setSelectedRepPerformance(null)}
                  className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-100 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* KPI Strip */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="bg-slate-50 p-3 rounded-xl border border-slate-200 text-center">
                  <span className="text-[11px] font-semibold text-slate-500 block">Total Inquiries</span>
                  <span className="text-2xl font-bold text-slate-900">{repInqs.length}</span>
                  <span className="text-[10px] text-amber-700 font-semibold block">{pendingCount} Pending</span>
                </div>

                <div className="bg-slate-50 p-3 rounded-xl border border-slate-200 text-center">
                  <span className="text-[11px] font-semibold text-slate-500 block">Follow-ups Done</span>
                  <span className="text-2xl font-bold text-purple-700">{totalFollowups}</span>
                  <span className="text-[10px] text-purple-600 font-semibold block">Across Stages 1-3</span>
                </div>

                <div className="bg-slate-50 p-3 rounded-xl border border-slate-200 text-center">
                  <span className="text-[11px] font-semibold text-slate-500 block">Conversions (Won)</span>
                  <span className="text-2xl font-bold text-emerald-600">{convertedCount}</span>
                  <span className="text-[10px] text-emerald-700 font-bold block">{conversionRate}% Conversion Rate</span>
                </div>

                <div className="bg-slate-50 p-3 rounded-xl border border-slate-200 text-center">
                  <span className="text-[11px] font-semibold text-slate-500 block">Rejections (Lost)</span>
                  <span className="text-2xl font-bold text-red-600">{rejectedCount}</span>
                  <span className="text-[10px] text-red-700 font-semibold block">With Stated Reasons</span>
                </div>
              </div>

              {/* CRM Pipeline Funnel */}
              <div className="space-y-2">
                <h4 className="text-xs font-bold text-slate-900 uppercase tracking-wider flex items-center gap-1.5">
                  <TrendingUp className="w-4 h-4 text-amber-600" />
                  <span>8-Stage Pipeline Breakdown</span>
                </h4>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                  <div className="p-2.5 rounded-lg border border-amber-200 bg-amber-50">
                    <span className="text-amber-800 font-bold block">1. New Inquiries: {pendingCount}</span>
                    <span className="text-[10px] text-amber-600">Pending initial response</span>
                  </div>
                  <div className="p-2.5 rounded-lg border border-blue-200 bg-blue-50">
                    <span className="text-blue-800 font-bold block">2. Contacted: {contactedCount}</span>
                    <span className="text-[10px] text-blue-600">First call / message completed</span>
                  </div>
                  <div className="p-2.5 rounded-lg border border-indigo-200 bg-indigo-50">
                    <span className="text-indigo-800 font-bold block">3. Pricing Shared: {pricingCount}</span>
                    <span className="text-[10px] text-indigo-600">Quotation / rates given</span>
                  </div>
                  <div className="p-2.5 rounded-lg border border-purple-200 bg-purple-50">
                    <span className="text-purple-800 font-bold block">4-6. Follow-ups: {totalFollowups}</span>
                    <span className="text-[10px] text-purple-600">F1: {f1Count} • F2: {f2Count} • F3: {f3Count}</span>
                  </div>
                </div>
              </div>

              {/* Rejections Reason Analysis */}
              <div className="space-y-2 pt-2 border-t border-slate-200">
                <h4 className="text-xs font-bold text-red-800 uppercase tracking-wider flex items-center gap-1.5">
                  <AlertTriangle className="w-4 h-4 text-red-600" />
                  <span>Rejection Reasons Breakdown</span>
                </h4>

                {rejectedCount === 0 ? (
                  <p className="text-xs text-slate-500 italic bg-slate-50 p-3 rounded-lg border border-slate-200">
                    No rejections recorded for this representative.
                  </p>
                ) : (
                  <div className="space-y-2">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {Object.entries(rejectionReasonCounts).map(([reason, count]) => (
                        <div key={reason} className="p-2.5 bg-red-50/70 border border-red-200 rounded-lg flex items-center justify-between text-xs">
                          <span className="font-semibold text-red-900">{reason}</span>
                          <span className="px-2 py-0.5 rounded-full font-bold bg-red-200 text-red-900 text-[11px]">
                            {count}
                          </span>
                        </div>
                      ))}
                    </div>

                    <div className="mt-3">
                      <span className="text-[11px] font-bold text-slate-600 block mb-1">
                        Recent Rejected Leads & Notes:
                      </span>
                      <div className="max-h-36 overflow-y-auto divide-y divide-slate-100 bg-slate-50 rounded-lg border border-slate-200 p-2">
                        {rejectedInqs.map(inq => (
                          <div key={inq.id} className="py-1.5 text-xs text-slate-700">
                            <div className="font-bold text-slate-900">
                              {inq.shopName || inq.customerShopName || inq.name} (Model: {inq.modelNumber || inq.productModel})
                            </div>
                            <div className="text-red-700 text-[11px]">
                              Reason: {inq.rejectionReason}
                              {inq.rejectionNotes && ` • Notes: "${inq.rejectionNotes}"`}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Monthly Target Progress */}
              <div className="space-y-1.5 pt-2 border-t border-slate-200">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-slate-700">Monthly Target Achievement:</span>
                  <span className="font-bold text-amber-700">{convertedCount} / {target} ({progress}%)</span>
                </div>
                <div className="w-full bg-slate-100 h-2 rounded-full overflow-hidden">
                  <div className="bg-amber-500 h-2 rounded-full transition-all" style={{ width: `${progress}%` }} />
                </div>
              </div>

              {/* Close Button */}
              <div className="flex justify-end pt-2">
                <button
                  type="button"
                  onClick={() => setSelectedRepPerformance(null)}
                  className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs rounded-xl cursor-pointer"
                >
                  Close Report
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Follow-up Alarm & Reminder Modal */}
      <EnquiryReminderModal
        isOpen={isReminderModalOpen}
        onClose={() => {
          setIsReminderModalOpen(false);
          setReminderInquiry(null);
        }}
        inquiry={reminderInquiry}
        onSaveReminder={handleSaveReminder}
        onCompleteReminder={handleCompleteReminder}
        onClearReminder={handleClearReminder}
      />

      {/* Admin: Edit Order Items Modal popup */}
      {modifyingOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-slate-950/70 backdrop-blur-xs">
          <div className="bg-white w-full max-w-4xl rounded-2xl sm:rounded-3xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[90vh]">
            <div className="bg-slate-900 text-white p-4 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2">
                <Briefcase className="w-5 h-5 text-amber-400" />
                <h3 className="font-bold text-sm sm:text-base">Admin: Modify Order Items & Trigger Alert</h3>
              </div>
              <button onClick={() => setModifyingOrder(null)} className="text-slate-400 hover:text-white p-1">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 sm:p-6 overflow-y-auto space-y-4 flex-1">
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl text-xs flex flex-wrap justify-between gap-2">
                <div>
                  <span className="text-slate-500 block">Order ID</span>
                  <strong className="text-slate-900 font-mono text-sm">#{modifyingOrder.masterOrderId || modifyingOrder.id}</strong>
                </div>
                <div>
                  <span className="text-slate-500 block">Customer / Shop</span>
                  <strong className="text-slate-900 text-sm">{modifyingOrder.shopName || modifyingOrder.customerShopName}</strong>
                </div>
                <div>
                  <span className="text-slate-500 block">City</span>
                  <strong className="text-slate-900 text-sm">{modifyingOrder.customerCity || modifyingOrder.city || 'Surat'}</strong>
                </div>
                <div>
                  <span className="text-slate-500 block">Running Department / Division</span>
                  <strong className="text-amber-700 bg-amber-50 px-2 py-0.5 rounded text-[10px] uppercase font-black tracking-wide border border-amber-200">
                    {modifyingOrder.factoryDivision || 'NOT ROUTED YET'}
                  </strong>
                </div>
              </div>

              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="font-extrabold text-xs text-slate-800 uppercase tracking-wide">Order Line Items Specifications</h4>
                  <button
                    type="button"
                    onClick={handleAddModifiedItemRow}
                    className="px-2.5 py-1.5 bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100 rounded-xl text-[11px] font-bold flex items-center gap-1 cursor-pointer transition-colors"
                  >
                    <span>+ Add New Row</span>
                  </button>
                </div>

                <div className="border border-slate-200 rounded-xl overflow-hidden text-xs">
                  <div className="bg-slate-50 p-2.5 border-b border-slate-200 grid grid-cols-12 gap-2 text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                    <div className="col-span-1 text-center font-bold">#</div>
                    <div className="col-span-2 font-bold">Model Number</div>
                    <div className="col-span-3 font-bold">Product Name</div>
                    <div className="col-span-3 font-bold">Variant / Specs</div>
                    <div className="col-span-1.5 text-center font-bold">Quantity</div>
                    <div className="col-span-1 font-bold">Unit</div>
                    <div className="col-span-0.5 text-right font-bold">Del</div>
                  </div>

                  <div className="divide-y divide-slate-100 max-h-64 overflow-y-auto">
                    {modifiedItems.map((item, idx) => (
                      <div key={item.id || idx} className="p-2.5 grid grid-cols-12 gap-2 items-center hover:bg-slate-50/50">
                        <div className="col-span-1 text-center">
                          <span className="w-5 h-5 rounded-md bg-slate-900 text-amber-400 font-mono font-bold text-[11px] inline-flex items-center justify-center">
                            {idx + 1}
                          </span>
                        </div>
                        <div className="col-span-2">
                          <input
                            type="text"
                            value={item.modelNumber}
                            onChange={(e) => handleUpdateModifiedItemField(idx, 'modelNumber', e.target.value)}
                            placeholder="e.g. HOC-204"
                            className="w-full px-2 py-1 bg-white border border-slate-300 rounded font-mono font-bold text-xs"
                          />
                        </div>
                        <div className="col-span-3">
                          <input
                            type="text"
                            value={item.productName}
                            onChange={(e) => handleUpdateModifiedItemField(idx, 'productName', e.target.value)}
                            placeholder="e.g. 7W Slim Round"
                            className="w-full px-2 py-1 bg-white border border-slate-300 rounded text-xs"
                          />
                        </div>
                        <div className="col-span-3">
                          <input
                            type="text"
                            value={item.variant}
                            onChange={(e) => handleUpdateModifiedItemField(idx, 'variant', e.target.value)}
                            placeholder="e.g. 4000K Neutral White"
                            className="w-full px-2 py-1 bg-white border border-slate-300 rounded text-xs font-semibold"
                          />
                        </div>
                        <div className="col-span-1.5">
                          <input
                            type="number"
                            min="1"
                            value={item.quantity}
                            onChange={(e) => handleUpdateModifiedItemField(idx, 'quantity', parseInt(e.target.value) || 1)}
                            className="w-full text-center px-1 py-1 bg-white border border-slate-300 rounded text-xs font-mono font-bold"
                          />
                        </div>
                        <div className="col-span-1">
                          <select
                            value={item.unit || 'Pcs'}
                            onChange={(e) => handleUpdateModifiedItemField(idx, 'unit', e.target.value)}
                            className="w-full px-1 py-1 bg-white border border-slate-300 rounded text-[11px] font-semibold cursor-pointer"
                          >
                            <option value="Pcs">Pcs</option>
                            <option value="Mtrs">Mtrs</option>
                            <option value="Sets">Sets</option>
                            <option value="Kits">Kits</option>
                            <option value="Boxes">Boxes</option>
                            <option value="Rolls">Rolls</option>
                          </select>
                        </div>
                        <div className="col-span-0.5 text-right">
                          <button
                            type="button"
                            onClick={() => handleRemoveModifiedItemRow(idx)}
                            className="p-1 hover:bg-rose-50 text-rose-600 rounded transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4 mx-auto" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-xs space-y-1 text-amber-900 font-semibold">
                <p className="flex items-center gap-1.5 font-bold">
                  <AlertTriangle className="w-4 h-4 text-amber-600" />
                  <span>Important: Live Department Notification</span>
                </p>
                <p className="text-[11px] font-medium text-slate-700">
                  Submitting these modifications will update the order immediately. A fullscreen blocking alert will overlay on the running department's dashboard. Work cannot continue until they accept and review the new item quantities.
                </p>
              </div>
            </div>

            <div className="bg-slate-50 p-4 border-t border-slate-200 flex justify-end gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setModifyingOrder(null)}
                disabled={isModifyingSaving}
                className="px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-200 rounded-xl cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSaveModifiedItems}
                disabled={isModifyingSaving}
                className="px-5 py-2 bg-slate-900 hover:bg-slate-800 text-amber-400 font-bold text-xs rounded-xl shadow-md flex items-center gap-1.5 cursor-pointer transition-all"
              >
                {isModifyingSaving ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    <span>Saving...</span>
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Save Specifications & Trigger Notification</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
