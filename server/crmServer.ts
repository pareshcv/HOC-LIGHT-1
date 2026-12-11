Warning: truncated output (original token count: 247298)
Total output lines: 18091

import { accountingHistoryMonth, hasInquiryPiInMonth, hasOrderPiInMonth } from '../src/utils/accountingHistoryMonth';
import { encodeVisitThumbnail } from './operationalThumbnail';
import { classifyFactoryOrderTab } from '../src/utils/crmOrderStatusUtils';
import { hasTaxableGeneratedPi } from '../src/utils/proformaInvoiceCalculator';
import { STAGE_PHOTO_ERROR } from '../src/utils/stagePhotoDimensions';
import { isValidStagePhotoUpload } from './stagePhotoUpload';
import { activeSessions, AuthSession, cacheActiveSession, configureLegacySessions, notifyAccountPermissionsChanged, persistSession, findSession, listSessions, revokeSession, revokeMatchingSessions, SessionStoreUnavailable } from './sessionStore';
export { activeSessions } from './sessionStore';
export type { AuthSession } from './sessionStore';
import { orderAuditContext, resolveOrderAuditIdentity } from './orderAuditContext';
import { auditDateTime, auditDepartment } from '../src/utils/orderAuditUtils';
import { getYearMonth, isItemInSelectedMonth } from '../src/utils/pipelineDateUtils';
import { getOrderPartyDisplayName } from '../src/utils/orderNotificationUtils';
import {
  isAccountingBillingHistory, isAccountingBillingPending, isAccountingDispatch,
  isAccountingDispatchWithBill, isAccountingDispatchWithBillInMonth, isAccountingDispatchWithoutBill,
  isAccountingFinishedStockChangePending, isAccountingOrderPiPending,
  isAccountingOrderPiRevision, isAccountingStockJournalPending
} from '../src/utils/accountingOrderQueuePredicates';
import { calculateSplitBillingProgress, compareFinalInvoiceToPi, compareBillingPaymentAmounts, getBillingPaymentAmounts, getPiBillingPaymentExpectation } from '../src/utils/billingReconciliation';
import { hasDuplicateInquiryRecord } from '../src/utils/inquiryDuplicateUtils';
import { deleteFromR2ByKey, isR2Url } from './r2Storage';
import { resolveHostingerPersistentUploadsDir } from './uploadStorageUtils';
import { isOrderCancelled, isProductionLineManufacturedItem, parseFinishedStockChangeQuantity } from '../src/utils/universalOrderItemUtils';
import { isProductionLineOrder, normalizeOrderStage } from '../src/utils/orderQueuePredicates';
import { verifiedStockJvItems } from '../src/utils/stockJvUtils';
import { summarizeMountingPcbAutomaticUsage, summarizeMountingPcbJobWork, summarizeMountingPcbSmdStock } from '../src/utils/mountingPcbUtils';
import { appendInstructionHistory } from '../src/utils/instructionHistoryUtils';
import { buildOrderEditReviewRows, describeOrderEditDiff, getOrderEditReviewRecipients, type OrderEditReviewRow } from '../src/utils/orderEditReview';
import { getInquiryPiHistory } from '../src/utils/inquiryPiHistory';
import { formatUniversalItemLine, editedOrderItemLine } from '../src/utils/universalOrderItemUtils';
import { createCrmReportPdf, sumCrmReportRevenue, type CrmReportSections } from './crmReportPdf';
import { listCrmRecords, type CrmSqlCollection } from './crmSqlRepo';
import { canAccessSalesRecord, salesScopeIds, publicCustomer, sessionDisplayName } from './crmScope';
import { createCrmEnquiryDraftMiddleware, getCrmEnquiryDraftDatabase, interceptCrmEnquirySnapshotSave } from './crmEnquiryHandlers';
import { handleCrmActivitySqlRoute } from './crmActivityHandlers';
import { handleCrmPipelineSqlRoute } from './crmPipelineHandlers';
import { indianDateKey, isValidFollowupDate } from '../src/utils/followupUtils';
import { getApprovedPi, getApprovedPiPaymentBreakdown, approvedPiReference } from '../src/utils/accountingProvenance';
import { Router, Request, Response } from 'express';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import webpush from 'web-push';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';

import { 
  Customer, 
  SalesRepresentative, 
  OrderRecord, 
  AuditLogRecord, 
  OtpLogRecord, 
  CrmStats, 
  EnquiryRecord,
  RepPerformanceStats,
  MemberRole,
  MemberUser,
  PIRevision,
  DeliveryPart,
  FactoryPhoto,
  OrderRequestRecord,
  MaterialRequest,
  StockGeneralItem,
  QCRecord,
  OrderApprovalRequest,
  OrderAuditTrailItem,
  StockJvRecord,
  HoldRecord,
  ProductCompatibilityRule,
  ModelCctRule,
  ModelDriverRule,
  WattageCctRule,
  CctDriverRule,
  VoltageDriverRule,
  ComprehensiveCompatibilityLogic
} from '../src/types';
import { syncDocToFirestore, deleteDocFromFirestore } from './firestoreSync';
import { 
  getDashboardAlertAcknowledgementSettingKey,
  persistDashboardAlertAcknowledgementsInSql,
  deleteEnquiryFromMySQL,
  deleteOrderFromMySQL,
  isMySQLConfigured,
  searchOrderItemSuggestions,
  saveOrderItemSuggestions,
  listOrderItemSuggestions,
  replaceOrderItemSuggestions,
  deleteOrderItemSuggestionRows,
  cloneOrderItemSuggestionVariants,
  updateOrderItemSuggestionRows,
  listOrderItemSuggestionColumns,
  replaceOrderItemSuggestionColumns,
  listOrderItemSuggestionCategories,
  addOrderItemSuggestionCategory,
  deleteOrderItemSuggestionCategory,
  resolveOrderItemSuggestionType,
  clearAllOrderItemSuggestions,
  logAdminAuditAction,
  loadOrderListWindow,
  loadScopedCrmRecords,
  loadOrdersForCustomer,
  loadOrdersForSalesScope,
  loadOrdersFromRelational,
  loadMonthlyOrderSummaryRows,
  loadNotificationsForUser,
  isSnapshotDomainCutoverEnabled,
  loadNotificationPageForUser,
  loadCancellationNotificationCandidates,
  loadRecentAuditLogsForRetention,
  loadRecentAuditLogPage,
  loadNotificationForUserInSql,
  updateNotificationsReadStateInSql,
  startOrderListColumnBackfill,
  isOrderListBackfillReady,
  claimOrderWriteIdempotency,
  allocateEnterpriseOrderSequence,
  getNextEnterpriseOrderSequence,
  completeOrderWriteIdempotency,
  isCrmSqlCutoverEnabled,
  isOrdersSqlCutoverEnabled,
  isOrdersSqlCutoverRequested,
  loadOrderByIdFromRelational,
  loadOrderSideEffectRecordsFromMySQL,
  mergeSqlRowsOverSnapshot,
  evaluateConversionGateState,
  withCrmTransaction,
  persistOrdersWithinTransaction,
  markRelationalSnapshotCommitted
} from './mysqlAdapter';
import {
  isEditableOrderSuggestionCategory,
  normalizeOrderSuggestionType,
  ORDER_SUGGESTION_CATEGORIES
} from './orderItemSuggestionUtils';
import { normalizeOrderUnit } from '../src/utils/orderItemUnits';
import { addDeletedRecordIds, filterDeletedRecords, addDeletedCustomerIds } from './customerDeletionUtils';
import { buildDirectOrderRecoveryDraft, DIRECT_ORDER_RECOVERY_TEMPLATES } from './directOrderRecovery';
import { INVALID_LOGIN_MESSAGE } from '../src/utils/authMessages';
import { sanitizeCustomerOrderNestedFinancials } from './customerOrderSanitizer';
import {
  hashPassword,
  verifyPassword,
  needsRehash,
  encryptPasswordForReveal,
  decryptPasswordForReveal,
  normalizeMobileDigits,
  resolveLinkedRecords,
  getAuthoritativeRecord,
  applyCredentialUpdate,
  getRevealedPassword,
  authenticateCredential
} from './credentialService';
export {
  hashPassword,
  verifyPassword,
  encryptPasswordForReveal,
  decryptPasswordForReveal,
  applyCredentialUpdate,
  getRevealedPassword,
  authenticateCredential
};

export interface AppNotificationRecord {
  id: string;
  eventKey?: string;
  eventType?: 'ORDER_MODIFIED' | 'ORDER_CANCELLATION_REQUESTED' | 'ORDER_CANCELLED';
  eventId?: string;
  alertId?: string;
  recipientId?: string;
  recipientRole?: MemberRole | 'CUSTOMER' | 'ALL';
  title: string;
  message: string;
  type: 'order' | 'pi' | 'factory' | 'billing' | 'modification' | 'cancellation' | 'system';
  masterOrderId?: string;
  orderId?: string;
  requestId?: string;
  enquiryId?: string;
  whatsappUrl?: string;
  read: boolean;
  readBy?: string[];
  acknowledgedBy?: string[];
  acknowledged?: boolean;
  requiresAcknowledgement?: boolean;
  updatedBy?: string;
  updatedByRole?: string;
  colorVariant?: 'cancellation' | 'admin-edit' | 'rep-edit' | 'standard';
  details?: string[];
  customerShopName?: string;
  customerName?: string;
  createdAt: string;
  targetDepartment?: string;
  targetStage?: string;
  targetDivision?: string;
  changeRows?: OrderEditReviewRow[];
}

export interface ExtendedDatabase {
  products: any[];
  categories: any[];
  settings: any;
  accountingBankDetails?: {
    accountHolder: string;
    bankName: string;
    accountNumber: string;
    ifsc: string;
    bankAddress: string;
    branch: string;
    qrCodeUrl: string;
    updatedAt?: string;
    updatedBy?: string;
  };
  enquiries: EnquiryRecord[];
  admin: {
    email: string;
    passwordHash: string;
    mobile?: string;
    resetOtp?: {
      code: string;
      expiresAt: number;
    };
  };
  customers: Customer[];
  salesReps: SalesRepresentative[];
  orders: OrderRecord[];
  otpLogs: OtpLogRecord[];
  auditLogs: AuditLogRecord[];
  members: MemberUser[];
  orderRequests: OrderRequestRecord[];
  notifications: AppNotificationRecord[];
  materialRequests: MaterialRequest[];
  stockGeneral: StockGeneralItem[];
  stockJvRecords?: StockJvRecord[];
  mountingPcbItems?: { id: string; name: string; finishedItems: { id: string; name: string; smdMappings?: { smdItemId: string; quantity: number }[] }[] }[];
  mountingPcbSmdItems?: { id: string; name: string; active?: boolean; createdAt?: string }[];
  mountingPcbTransactions?: { id: string; type: 'BARE_RECEIPT' | 'FINISHED_RECEIPT'; bareItemId: string; finishedItemId?: string; quantity: number; date: string; notes?: string; createdAt: string; createdById: string; createdByName: string; createdByRole: string }[];
  mountingPcbParties?: { id: string; name: string; personName?: string; phone?: string; memberId?: string; address?: string; photoUrl?: string; passwordHash?: string; encryptedPassword?: string; active: boolean; createdAt: string }[];
  mountingPcbJobWorkTransactions?: { id: string; voucherId: string; voucherNo: string; partyId: string; type: 'BARE_ISSUE' | 'FINISHED_RETURN' | 'BARE_RETURN' | 'SMD_ISSUE' | 'SMD_RETURN' | 'SMD_CONSUMED'; bareItemId: string; finishedItemId?: string; smdItemId?: string; quantity: number; date: string; notes?: string; createdAt: string; createdById: string; createdByName: string; createdByRole: string; updatedAt?: string; updatedById?: string; updatedByName?: string; updatedByRole?: string; deletedAt?: string; deletedById?: string; deletedByName?: string; deletedByRole?: string }[];
  mountingPcbReturnSubmissions?: any[];
  mountingPcbPayables?: any[];
  mountingPcbPayments?: any[];
  mountingPcbStockJournals?: any[];
  approvalRequests?: OrderApprovalRequest[];
  orderCounters?: Record<string, number>;
  inquiryCounters?: Record<string, number>;
  compatibilityRules?: ProductCompatibilityRule[];
  deletedRecordIds?: string[];
  deletedCustomerIds?: string[];
  deletedMemberIds?: string[];
  pushSubscriptions?: any[];
  deletedSalesRepIds?: string[];
  deletedOrderIds?: string[];
  comprehensiveLogic?: ComprehensiveCompatibilityLogic;
  adminGlobalAccessLock?: {
    startedAt: number;
    until: number;
  };
  crmCalls?: any[];
  crmVisits?: any[];
  crmContacts?: any[];
  crmProspects?: any[];
  crmOpportunities?: any[];
  crmFollowUps?: any[];
  crmTargets?: any[];
}

// Seed default active sales representatives if none exist


// Default Enterprise Member Accounts (Supporting automatic role detection from Member ID)


// Default Test Customer Accounts for verification & testing (4 accounts per Sales Representative)
// Username and Password are kept IDENTICAL for effortless testing


export function generateOtp(length = 6): string {
  return Math.floor(100000 + Math.random() * 900000).toString().substring(0, length);
}

export function getIndianDateTime(now = new Date()): { dateStr: string; timeStr: string } {
  // Indian Standard Time (IST, UTC+5:30) in 12-hour format with AM/PM
  const dateStr = now.toLocaleDateString('en-GB', { timeZone: 'Asia/Kolkata' });
  const timeStr = now.toLocaleTimeString('en-IN', {
    timeZone: 'Asia/Kolkata',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true
  });
  return { dateStr, timeStr };
}

export async function generateEnterpriseOrderId(db: ExtendedDatabase, now = new Date()): Promise<string> {
  // Format: OD{HHmm}{DD}{MM}{YY}_{001} (Asia/Kolkata timezone)
  const formatter = new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    year: '2-digit',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false
  });
  const parts = formatter.formatToParts(now);
  const partMap: Record<string, string> = {};
  parts.forEach(p => { partMap[p.type] = p.value; });

  const hh = (partMap.hour || '12').padStart(2, '0');
  const min = (partMap.minute || '00').padStart(2, '0');
  const dd = (partMap.day || '01').padStart(2, '0');
  const mm = (partMap.month || '01').padStart(2, '0');
  const yy = (partMap.year || '26').padStart(2, '0');

  // Keep the historical year counter, but reconcile it with both the loaded
  // orders and the SQL allocator on every create. The SQL upsert serializes
  // allocations across simultaneous requests and separate Node processes.
  const fullYearFormatter = new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric'
  });
  const currentYear = fullYearFormatter.format(now);
  if (!db.orderCounters) db.orderCounters = {};

  let maxExistingSeq = 0;
  for (const order of db.orders || []) {
    const match = String(order?.id || order?.masterOrderId || '').match(/_(\d+)$/);
    if (!match) continue;
    const value = Number(match[1]);
    if (Number.isSafeInteger(value) && value > maxExistingSeq) maxExistingSeq = value;
  }

  const storedCounter = Number(db.orderCounters[currentYear]);
  const lastAllocatedSeq = Number.isSafeInteger(storedCounter) && storedCounter > 0 ? storedCounter : 0;
  const minimumSequence = Math.max(maxExistingSeq, lastAllocatedSeq);
  const allocatedSequence = isOrdersSqlCutoverEnabled()
    ? await getNextEnterpriseOrderSequence()
    : await allocateEnterpriseOrderSequence(minimumSequence);
  if (allocatedSequence === null && isOrdersSqlCutoverEnabled()) {
    throw new Error('The SQL order ID allocator is unavailable; order creation was stopped to prevent a duplicate ID.');
  }
  const nextSeq = allocatedSequence ?? minimumSequence + 1;
  if (!Number.isSafeInteger(nextSeq) || nextSeq <= 0) throw new Error('Order ID sequence is exhausted.');
  db.orderCounters[currentYear] = nextSeq;
  return `OD${hh}${min}${dd}${mm}${yy}_${String(nextSeq).padStart(3, '0')}`;
}

export function generateEnterpriseInquiryId(db: ExtendedDatabase, now = new Date()): string {
  // Format: INQ{HHmm}{DD}{MM}{YY}_{001} (Asia/Kolkata timezone)
  const formatter = new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    year: '2-digit',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false
  });
  const parts = formatter.formatToParts(now);
  const partMap: Record<string, string> = {};
  parts.forEach(p => { partMap[p.type] = p.value; });

  const hh = (partMap.hour || '12').padStart(2, '0');
  const min = (partMap.minute || '00').padStart(2, '0');
  const dd = (partMap.day || '01').padStart(2, '0');
  const mm = (partMap.month || '01').padStart(2, '0');
  const yy = (partMap.year || '26').padStart(2, '0');

  const fullYearFormatter = new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric'
  });
  const currentYear = fullYearFormatter.format(now);

  if (!db.inquiryCounters) {
    db.inquiryCounters = {};
  }

  if (typeof db.inquiryCounters[currentYear] !== 'number') {
    let maxSeq = 0;
    (db.enquiries || []).forEach(e => {
      if (e.id) {
        const match = e.id.match(/_(\d+)$/);
        if (match) {
          const seqNum = parseInt(match[1], 10);
          if (!isNaN(seqNum) && seqNum > maxSeq) maxSeq = seqNum;
        }
      }
    });
    db.inquiryCounters[currentYear] = maxSeq;
  }

  db.inquiryCounters[currentYear] += 1;
  const seq = String(db.inquiryCounters[currentYear]).padStart(3, '0');
  return `EN${hh}${min}${dd}${mm}${yy}_${seq}`;
}

export function logAudit(
  db: ExtendedDatabase,
  user: string,
  role: string,
  action: string,
  details: string,
  ip = '127.0.0.1'
) {
  if (!db.auditLogs) db.auditLogs = [];
  const now = new Date();
  const { dateStr, timeStr } = getIndianDateTime(now);
  const newLog: AuditLogRecord = {
    id: `audit-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    date: dateStr,
    time: timeStr,
    timestamp: now.toISOString(),
    user,
    userName: user,
    role,
    action,
    details,
    ip,
    ipAddress: ip
  };
  db.auditLogs.unshift(newLog);
  // Keep the most recent 1,000 activities
  if (db.auditLogs.length > 1000) {
    db.auditLogs = db.auditLogs.slice(0, 1000);
  }
}

export function appendWorkflowInstruction(
  target: any,
  instruction: unknown,
  stage: string,
  stageLabel: string,
  actorName: string,
  actorRole: string,
  sourceType: 'ENQUIRY' | 'ORDER' = 'ORDER',
  sourceId?: string
) {
  const identity = orderAuditContext.getStore();
  return appendInstructionHistory(target, {
    sourceType,
    sourceId: sourceId || target.masterOrderId || target.id,
    stage,
    stageLabel,
    instruction: String(instruction || ''),
    createdBy: identity?.actorName || actorName || 'System',
    createdRole: identity?.actorRole || actorRole || 'SYSTEM',
    createdAt: new Date().toISOString()
  });
}

export function appendOrderAudit(
  order: OrderRecord,
  stage: string,
  title: string,
  description: string,
  actorName: string,
  actorRole: string,
  metadata?: Record<string, any>
): OrderAuditTrailItem {
  if (!order.orderAuditTrail) order.orderAuditTrail = [];
  const now = new Date();
  const identity = orderAuditContext.getStore();
  const stamp = auditDateTime(now);
  const auditItem: OrderAuditTrailItem = {
    id: `ev-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    stage,
    title,
    description,
    timestamp: now.toISOString(),
    ...stamp,
    actorName: identity?.actorName || actorName || 'System',
    actorRole: identity?.actorRole || actorRole || 'SYSTEM',
    actorId: identity?.actorId,
    actorDepartment: identity?.actorDepartment || auditDepartment(actorRole || 'SYSTEM'),
    metadata
  };
  order.orderAuditTrail.push(auditItem);
  return auditItem;
}

export function applyOrderEditsAndAudit(
  order: OrderRecord,
  updates: {
    customerShopName?: string;
    items?: any[];
  },
  editorName: string,
  editorRole: string
) {
  // 1. Party Name Correction - specific order only
  if (updates.customerShopName !== undefined) {
    const newShopName = updates.customerShopName ? String(updates.customerShopName).trim() : '';
    const oldShopName = (order.customerShopName || order.shopName || '').trim();
    if (newShopName && newShopName !== oldShopName) {
      order.customerShopName = newShopName;
      appendOrderAudit(
        order,
        'PARTY_NAME_UPDATED',
        'Party Name Corrected',
        `Party / Customer Shop Name updated from "${oldShopName || 'N/A'}" to "${newShopName}"`,
        editorName,
        editorRole,
        { previousPartyName: oldShopName, newPartyName: newShopName }
      );
    }
  }

  // 2. Items & Quoted Reference Price Updates
  if (Array.isArray(updates.items)) {
    const oldItems = [...(order.items || [])];
    const newMappedItems = updates.items.map((it: any, idx: number) => {
      // Find existing item by immutable item ID FIRST, then by model & spec match, then fallback to index
      const existingItem = (it.id && oldItems.find((old: any) => old.id && String(old.id) === String(it.id))) ||
        (!it.id && oldItems.find((old: any) =>
          old.modelNumber && it.modelNumber &&
          String(old.modelNumber).trim().toUpperCase() === String(it.modelNumber).trim().toUpperCase() &&
          (old.description || '') === (it.description || '') &&
          (old.wattage || '') === (it.wattage || '')
        )) ||
        (oldItems[idx] && (!oldItems[idx].id || !it.id) ? oldItems[idx] : undefined);

      const stableId = it.id || (existingItem && existingItem.id) || `item_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;

      let finalQuotedPrice = it.quotedPrice;
      if (finalQuotedPrice === undefined && existingItem) {
        finalQuotedPrice = existingItem.quotedPrice;
      } else if (finalQuotedPrice !== undefined && finalQuotedPrice !== null && finalQuotedPrice !== '') {
        const num = Number(finalQuotedPrice);
        finalQuotedPrice = (!isNaN(num) && isFinite(num) && num >= 0) ? num : undefined;
      } else if (finalQuotedPrice === '' || finalQuotedPrice === null) {
        finalQuotedPrice = undefined;
      }

      // Retain stock/QC facts when a form posts only editable specification fields.
      const operational: Record<string, any> = {};
      for (const key of ['readyStockQty', 'issuedQuantity', 'actualIssuedQty', 'producedQuantity', 'qcPassedQuantity', 'actualQuantity', 'materialRequestedQty', 'toManufactureQty']) {
        if (existingItem && existingItem[key] !== undefined) operational[key] = existingItem[key];
      }
      return {
        ...existingItem,
        ...it,
        ...operational,
        id: stableId,
        orderLine: editedOrderItemLine(existingItem, it),
        quotedPrice: finalQuotedPrice,
        isRejected: Boolean(it.isRejected || it.status === 'rejected'),
        status: (it.isRejected || it.status === 'rejected') ? 'rejected' : 'active'
      };
    });

    // Check for price changes to record in audit trail
    newMappedItems.forEach((newItem: any, idx: number) => {
      const existingItem = oldItems.find((old: any) => old.id && String(old.id) === String(newItem.id));
      const oldPrice = existingItem && existingItem.quotedPrice !== undefined && existingItem.quotedPrice !== null ? Number(existingItem.quotedPrice) : undefined;
      const newPrice = newItem.quotedPrice !== undefined && newItem.quotedPrice !== null ? Number(newItem.quotedPrice) : undefined;

      if (oldPrice !== newPrice) {
        const itemModel = newItem.modelNumber || newItem.productName || newItem.name || `Item #${idx + 1}`;
        const prevText = oldPrice !== undefined ? `₹${oldPrice.toLocaleString('en-IN')}` : 'Not set';
        const nextText = newPrice !== undefined ? `₹${newPrice.toLocaleString('en-IN')}` : 'Cleared';
        appendOrderAudit(
          order,
          'PRICE_UPDATED',
          'Quoted Reference Price Updated',
          `Quoted unit price for ${itemModel} updated from ${prevText} to ${nextText}`,
          editorName,
          editorRole,
          {
            itemId: newItem.id,
            modelNumber: itemModel,
            previousPrice: oldPrice,
            newPrice: newPrice
          }
        );
      }
    });

    // A submitted order edit may reject a line, but it may never erase a line
    // that was already placed. Keep omitted legacy rows intact; the editor's
    // explicit rejected/status fields remain the only way to reject a line.
    const submittedIds = new Set(newMappedItems.map((item: any) => String(item.id || '')));
    const omittedExistingItems = oldItems.filter((item: any, index: number) => {
      if (item.id) return !submittedIds.has(String(item.id));
      return index >= updates.items!.length;
    });
    order.items = [...newMappedItems, ...omittedExistingItems];
  }
}

export function normalizeRole(role: unknown): string {
  const raw = String(role || '').trim().toUpperCase().replace(/[\s-]+/g, '_');
  if (raw === 'SALES_REP' || raw === 'SALES_REPRESENTATIVE') return 'SALES_REPRESENTATIVE';
  if (raw === 'SALES_HEAD' || raw === 'HEAD_OF_SALES') return 'SALES_HEAD';
  if (raw === 'CUSTOMER') return 'CUSTOMER';
  if (raw === 'ADMIN' || raw === 'MAIN_ADMIN' || raw === 'SUPER_ADMIN') return 'MAIN_ADMIN';
  if (raw === 'FACTORY_MANAGER' || raw === 'FACTORY_HEAD') return 'FACTORY_MANAGER';
  if (raw === 'PRODUCTION_TEAM' || raw === 'PRODUCTION_SUPERVISOR') return 'PRODUCTION_TEAM';
  if (raw === 'STORE_KEEPER_WAREHOUSE' || raw === 'STORE_KEEPER' || raw === 'STORE_IN_CHARGE') return 'STORE_KEEPER_WAREHOUSE';
  if (raw === 'ACCOUNTING' || raw === 'ACCOUNTS') return 'ACCOUNTING';
  return raw;
}

export function checkSalesRepOrderEditPermission(
  req: Request,
  db: ExtendedDatabase,
  order: OrderRecord,
  isPreFactory: boolean
): { allowed: boolean; error?: string } {
  const user = (req as any).user;
  if (!user) return { allowed: false, error: 'Authentication required. Please log in.' };

  const role = normalizeRole(user.role);

  if (role === 'MAIN_ADMIN') {
    return { allowed: true };
  }

  if (role === 'SALES_REPRESENTATIVE' || role === 'SALES_HEAD') {
    // Check order ownership
    const repId = String(user.userId || user.id || '').replace('member-', '');
    const userMobile = user.mobile ? String(user.mobile).replace(/[^0-9]/g, '').slice(-10) : '';
    const userName = (user.name || '').toLowerCase();

    const orderRepId = order.salesRepId ? String(order.salesRepId).replace('member-', '') : '';
    const orderAssignedRepId = (order as any).assignedSalesRepId ? String((order as any).assignedSalesRepId).replace('member-', '') : '';
    const orderRepName = (order.salesRepName || '').toLowerCase();

    const isOwner = !orderRepId || (
      (repId && (orderRepId === repId || orderAssignedRepId === repId)) ||
      (userName && orderRepName && (orderRepName.includes(userName) || userName.includes(orderRepName)))
    );

    if (!isOwner && role !== 'SALES_HEAD') {
      return {
        allowed: false,
        error: "Unauthorized: You can only edit your own assigned orders, not other representatives' orders."
      };
    }

    // For running orders (post factory routing/acceptance), require Admin-granted canEditOrders permission
    if (!isPreFactory) {
      const rep = db.salesReps?.find((r: any) => r.id === repId || (r.mobile && String(r.mobile).slice(-10) === userMobile));
      const member = db.members?.find((m: any) => m.id === user.userId || m.memberId === user.userId);
      const canEdit = Boolean(user.canEditOrders ?? member?.canEditOrders ?? rep?.canEditOrders ?? false);

      if (!canEdit) {
        return {
          allowed: false,
          error: "Permission Denied: Sales Representatives require Admin-granted 'canEditOrders' permission to edit running orders."
        };
      }
    }
  }

  return { allowed: true };
}

export function normalizeMobile(phone: string): string {
  if (!phone) return '';
  return phone.replace(/[^0-9]/g, '').slice(-10);
}

/** Match the duplicated legacy sales-rep/member records through stable IDs first,
 * then employee ID, normalized mobile, or email for older records. */
function findMemberForSalesRep(db: any, rep: any): any | undefined {
  const repId = String(rep?.id || '');
  const repEmployeeId = String(rep?.employeeId || '').trim().toLowerCase();
  const repMobile = normalizeMobile(String(rep?.mobile || ''));
  return (db.members || []).find((member: any) => ['SALES_REPRESENTATIVE', 'SALES_HEAD'].includes(member.role) && (
    member.id === repId || member.id === `member-${repId}` ||
    (repEmployeeId && String(member.memberId || '').trim().toLowerCase() === repEmployeeId) ||
    (repMobile && repMobile.length === 10 && normalizeMobile(String(member.mobile || '')) === repMobile)
  ));
}

function findSalesRepForMember(db: any, member: any): any | undefined {
  const memberId = String(member?.id || '');
  const employeeId = String(member?.memberId || '').trim().toLowerCase();
  const mobile = normalizeMobile(String(member?.mobile || ''));
  return (db.salesReps || []).find((rep: any) => (
    rep.id === memberId || rep.id === memberId.replace(/^member-/, '') ||
    (employeeId && String(rep.employeeId || '').trim().toLowerCase() === employeeId) ||
    (mobile && mobile.length === 10 && normalizeMobile(String(rep.mobile || '')) === mobile)
  ));
}
function resolveMemberForAuthenticatedUser(db: any, user: any): any | undefined {
  const ids = new Set([user?.userId, user?.id].map(value => String(value || '').trim()).filter(Boolean));
  const cleanIds = new Set([...ids].map(value => value.replace(/^member-/, '')));
  const identifiers = new Set([user?.identifier, user?.memberId].map(value => String(value || '').trim().toLowerCase()).filter(Boolean));
  const mobile = normalizeMobile(String(user?.mobile || ''));
  return (db.members || []).find((candidate: any) =>
    ids.has(String(candidate.id || '')) ||
    cleanIds.has(String(candidate.id || '').replace(/^member-/, '')) ||
    (identifiers.size > 0 && identifiers.has(String(candidate.memberId || '').trim().toLowerCase())) ||
    (mobile.length === 10 && normalizeMobile(String(candidate.mobile || '')) === mobile)
  );
}

function resolveSalesRepForAuthenticatedUser(db: any, user: any): any | undefined {
  const ids = new Set([user?.userId, user?.id].map(value => String(value || '').trim()).filter(Boolean));
  const cleanIds = new Set([...ids].map(value => value.replace(/^member-/, '')));
  const identifiers = new Set([user?.identifier, user?.memberId].map(value => String(value || '').trim().toLowerCase()).filter(Boolean));
  const mobile = normalizeMobile(String(user?.mobile || ''));
  return (db.salesReps || []).find((candidate: any) =>
    ids.has(String(candidate.id || '')) ||
    cleanIds.has(String(candidate.id || '').replace(/^member-/, '')) ||
    (identifiers.size > 0 && [candidate.employeeId, candidate.id].some((value: any) => identifiers.has(String(value || '').trim().toLowerCase()))) ||
    (mobile.length === 10 && normalizeMobile(String(candidate.mobile || '')) === mobile)
  );
}

function hasOrderHistoryTimelinePermission(db: any, user: any): boolean {
  const role = String(user?.role || '').toUpperCase();
  if (role === 'MAIN_ADMIN' || role === 'ADMIN') return true;
  const member = resolveMemberForAuthenticatedUser(db, user);
  const rep = resolveSalesRepForAuthenticatedUser(db, user);
  if (typeof member?.canViewOrderHistoryTimeline === 'boolean') return member.canViewOrderHistoryTimeline;
  return (rep || (member ? findSalesRepForMember(db, member) : undefined))?.canViewOrderHistoryTimeline === true;
}

function hasOrderAccountingDataPermission(db: any, user: any): boolean {
  const role = String(user?.role || '').toUpperCase();
  if (['MAIN_ADMIN', 'ADMIN', 'ACCOUNTING'].includes(role)) return true;
  const member = resolveMemberForAuthenticatedUser(db, user);
  const rep = resolveSalesRepForAuthenticatedUser(db, user);
  if (typeof member?.canViewAccountingData === 'boolean') return member.canViewAccountingData;
  return (rep || (member ? findSalesRepForMember(db, member) : undefined))?.canViewAccountingData === true;
}

function hasCustomFactoryOrderPermission(db: any, user: any): boolean {
  const role = String(user?.role || '').toUpperCase();
  if (['MAIN_ADMIN', 'ADMIN'].includes(role)) return true;
  const member = resolveMemberForAuthenticatedUser(db, user);
  const rep = resolveSalesRepForAuthenticatedUser(db, user);
  if (typeof member?.canPlaceCustomOrder === 'boolean') return member.canPlaceCustomOrder;
  return (rep || (member ? findSalesRepForMember(db, member) : undefined))?.canPlaceCustomOrder === true;
}

function hasDirectFactoryOrderPermission(db: any, user: any): boolean {
  const role = String(user?.role || '').toUpperCase();
  if (['MAIN_ADMIN', 'ADMIN'].includes(role)) return true;
  if (!['SALES_REPRESENTATIVE', 'SALES_HEAD'].includes(role)) return false;
  const member = resolveMemberForAuthenticatedUser(db, user);
  const rep = resolveSalesRepForAuthenticatedUser(db, user);
  if (typeof member?.canPlaceDirectFactoryOrder === 'boolean') return member.canPlaceDirectFactoryOrder;
  return (rep || (member ? findSalesRepForMember(db, member) : undefined))?.canPlaceDirectFactoryOrder === true;
}

function redactOrderTimelineData<T>(value: T, allowTimeline: boolean): T {
  if (allowTimeline || value === null || value === undefined) return value;
  if (Array.isArray(value)) return value.map(item => redactOrderTimelineData(item, false)) as T;
  if (typeof value !== 'object') return value;
  const result: Record<string, unknown> = {};
  for (const [key, entry] of Object.entries(value as Record<string, unknown>)) {
    if (key.toLowerCase() !== 'instructionhistory' && /(?:timeline|history|auditlog)/i.test(key)) continue;
    result[key] = redactOrderTimelineData(entry, false);
  }
  return result as T;
}

function selectDefaultOrderListPage(rows: any[]): any[] {
  const sorted = [...(rows || [])].sort((a, b) =>
    new Date(b.createdAt || b.updatedAt || 0).getTime() - new Date(a.createdAt || a.updatedAt || 0).getTime() ||
    String(b.id).localeCompare(String(a.id))
  );
  const active: any[] = [];
  const terminal: any[] = [];
  for (const order of sorted) {
    const status = String(order?.orderStatus || order?.status || '').toLowerCase();
    if (isOrderCancelled(order) || ['completed', 'rejected', 'cancelled'].includes(status) || order?.factoryStage === 'completed') terminal.push(order);
    else active.push(order);
  }
  return [...active, ...terminal.slice(0, 50)];
}

function orderListCursor(order: any): string {
  const value = order?.createdAt || order?.updatedAt || 0;
  const time = new Date(value).getTime();
  return Buffer.from(JSON.stringify({ at: Number.isFinite(time) ? time : 0, id: String(order?.id || '') }), 'utf8').toString('base64url');
}

function decodeOrderListCursor(value: unknown): { at: number; id: string } | null {
  if (typeof value !== 'string' || !value || /^\d+$/.test(value)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(value, 'base64url').toString('utf8'));
    const at = Number(parsed?.at);
    return Number.isFinite(at) && typeof parsed?.id === 'string' ? { at, id: parsed.id } : null;
  } catch {
    return null;
  }
}

function isAfterOrderListCursor(order: any, cursor: { at: number; id: string }): boolean {
  const time = new Date(order?.createdAt || order?.updatedAt || 0).getTime();
  const normalizedTime = Number.isFinite(time) ? time : 0;
  return normalizedTime < cursor.at || (normalizedTime === cursor.at && String(order?.id || '').localeCompare(cursor.id) < 0);
}

export function projectOrderListSummary<T>(value: T, preserveInstructionHistory = false, includeLatestPiReview = false): T {
  if (Array.isArray(value)) return value.map(item => projectOrderListSummary(item, preserveInstructionHistory, includeLatestPiReview)) as T;
  if (!value || typeof value !== 'object') return value;
  const result: Record<string, unknown> = {};
  for (const [key, entry] of Object.entries(value as Record<string, unknown>)) {
    const normalized = key.toLowerCase();
    if (normalized === 'data_json' || normalized === 'datajson') continue;
    if (normalized === 'pirevisions' && includeLatestPiReview && Array.isArray(entry)) {
      // Sales verification and Accounting billing need the latest submitted PI and latest approved PI,
      // without returning the full revision chain in every dashboard list response.
      const revisions = entry as any[];
      const latest = revisions[revisions.length - 1];
      const latestApproved = [...revisions].reverse().find(revision => revision?.verified === true && revision?.isCurrentApproved === true);
      const relevant = [latestApproved, latest].filter((revision, index, rows) =>
        revision && rows.findIndex(candidate => candidate?.id === revision.id) === index);
      result[key] = relevant.map(revision => projectOrderListSummary(revision, false, false));
      continue;
    }
    if (/(?:timeline|history|auditlog|audittrail|instructionhistory|pirevisions|sourceinquiry|stagephotos|factoryphotos|photoarrays)/i.test(key) &&
        !(preserveInstructionHistory && normalized === 'instructionhistory')) continue;
    if (/(?:photos|photo|images|image)/i.test(key) && Array.isArray(entry)) continue;
    if (/(?:photos|photo|images|image)/i.test(key) && typeof entry === 'string' && (entry.length > 4096 || entry.startsWith('data:image/'))) continue;
    result[key] = projectOrderListSummary(entry, preserveInstructionHistory, includeLatestPiReview);
  }
  const source = value as Record<string, unknown>;
  if (Array.isArray(source.piRevisions)) {
    result.hasPiRevisions = source.piRevisions.length > 0;
    result.piRevisionCount = source.piRevisions.length;
  }
  if ('orderStatus' in source || 'factoryStage' in source || 'customerId' in source || 'masterOrderId' in source || 'orderSource' in source) {
    result.version = Number(source.version) || 1;
  }
  return result as T;
}

function assertAndBumpOrderVersion(order: any, expectedVersion: unknown): { matched: boolean; invalid: boolean; currentVersion: number } {
  const currentVersion = Number(order?.version) || 1;
  if (expectedVersion !== undefined && expectedVersion !== null) {
    const parsedExpectedVersion = Number(expectedVersion);
    if (!Number.isInteger(parsedExpectedVersion) || parsedExpectedVersion < 1) {
      return { matched: false, invalid: true, currentVersion };
    }
    if (parsedExpectedVersion !== currentVersion) {
      return { matched: false, invalid: false, currentVersion };
    }
  }
  order.version = currentVersion + 1;
  return { matched: true, invalid: false, currentVersion };
}


async function loadOrderForWorkflowMutation(
  db: any,
  id: string,
  includeStockSideEffects = false
): Promise<{ order: any | null; unavailable: boolean }> {
  if (!isOrdersSqlCutoverRequested()) {
    return { order: (db.orders || []).find((entry: any) => entry.id === id || entry.masterOrderId === id) || null, unavailable: false };
  }
  if (!isOrdersSqlCutoverEnabled()) return { order: null, unavailable: true };
  const result = await loadOrderByIdFromRelational(id);
  if (!result.available) return { order: null, unavailable: true };
  if (!result.order) return { order: null, unavailable: false };
  if (!Array.isArray(db.orders)) db.orders = [];
  const existingIndex = db.orders.findIndex((entry: any) => entry.id === result.order.id);
  if (existingIndex >= 0) db.orders[existingIndex] = result.order;
  else db.orders.push(result.order);
  if (includeStockSideEffects) {
    const [sqlStockGeneral, sqlStockJvRecords] = await Promise.all([
      loadOrderSideEffectRecordsFromMySQL('stockGeneral'),
      loadOrderSideEffectRecordsFromMySQL('stockJvRecords')
    ]);
    if (!sqlStockGeneral || !sqlStockJvRecords) return { order: null, unavailable: true };
    db.stockGeneral = mergeSqlRowsOverSnapshot(sqlStockGeneral, db.stockGeneral || []);
    db.stockJvRecords = mergeSqlRowsOverSnapshot(sqlStockJvRecords, db.stockJvRecords || []);
  }
  return { order: result.order, unavailable: false };
}

function checkAndBumpOrderVersionRequest(req: Request, res: Response, db: any, order: any): boolean {
  const result = assertAndBumpOrderVersion(order, req.body?.version ?? req.body?.expectedVersion);
  if (result.invalid) {
    res.status(400).json({ error: 'A valid order version is required.' });
    return false;
  }
  if (!result.matched) {
    const user = (req as any).user;
    const role = String(user?.role || '').toUpperCase();
    res.status(409).json({ error: 'Order was updated by another user. Please refresh.', code: 'ORDER_VERSION_CONFLICT', currentVersion: result.currentVersion, refreshPath: `/api/orders/${encodeURIComponent(String(order?.id || order?.masterOrderId || ''))}`, order: presentStaffOrder(db, user, order, role) });
    return false;
  }
  return true;
}

function buildStagePhotoPreview(order: any): Array<{ url: string; thumbnailUrl?: string; stageKey: 'MATERIAL' | 'PACKING' | 'PARCEL' | 'BILTY' | 'QC' }> {
  const photos = new Map<string, { url: string; thumbnailUrl?: string; stageKey: 'MATERIAL' | 'PACKING' | 'PARCEL' | 'BILTY' | 'QC' }>();
  const add = (rawUrl: unknown, stageKey: 'MATERIAL' | 'PACKING' | 'PARCEL' | 'BILTY' | 'QC', rawThumbnail?: unknown) => {
    if (typeof rawUrl !== 'string') return;
    const url = rawUrl.trim();
    if (!url || url.length > 4096 || url.startsWith('data:image/')) return;
    const thumbnailUrl = typeof rawThumbnail === 'string' && rawThumbnail.length <= 4096 && !rawThumbnail.startsWith('data:image/')
      ? rawThumbnail.trim() || undefined
      : undefined;
    const existing = photos.get(url);
    if (existing) {
      if (!existing.thumbnailUrl && thumbnailUrl) existing.thumbnailUrl = thumbnailUrl;
      return;
    }
    photos.set(url, { url, thumbnailUrl, stageKey });
  };

  (Array.isArray(order?.materialIssuedPhotos) ? order.materialIssuedPhotos : []).forEach((url: unknown, index: number) =>
    add(url, 'MATERIAL', order?.materialIssuedPhotoThumbnailUrls?.[index] || order?.materialPhotoThumbnailUrls?.[index]));
  (Array.isArray(order?.materialPhotoUrls) ? order.materialPhotoUrls : []).forEach((url: unknown, index: number) =>
    add(url, 'MATERIAL', order?.materialPhotoThumbnailUrls?.[index]));
  if (order?.materialIssuedPhoto) add(order.materialIssuedPhoto, 'MATERIAL', order?.materialIssuedPhotoThumbnailUrl);
  (Array.isArray(order?.qcPhotoUrls) ? order.qcPhotoUrls : []).forEach((url: unknown, index: number) =>
    add(url, 'QC', order?.qcPhotoThumbnailUrls?.[index]));
  if (order?.qcPhotoUrl) add(order.qcPhotoUrl, 'QC', order?.qcPhotoThumbnailUrl);

  (Array.isArray(order?.packingPhotoUrls) ? order.packingPhotoUrls : []).forEach((url: unknown, index: number) =>
    add(url, 'PACKING', order?.packingPhotoThumbnailUrls?.[index]));
  if (order?.packingPhotoUrl) add(order.packingPhotoUrl, 'PACKING', order?.packingPhotoThumbnailUrl);

  (Array.isArray(order?.parcelPhotoUrls) ? order.parcelPhotoUrls : []).forEach((url: unknown, index: number) =>
    add(url, 'PARCEL', order?.parcelPhotoThumbnailUrls?.[index]));
  if (order?.parcelPhotoUrl) add(order.parcelPhotoUrl, 'PARCEL', order?.parcelPhotoThumbnailUrl);
  if (order?.parcelLabelPhoto) add(order.parcelLabelPhoto, 'PARCEL');

  if (order?.biltyPhotoUrl) add(order.biltyPhotoUrl, 'BILTY');
  if (order?.biltyPhoto) add(order.biltyPhoto, 'BILTY');

  for (const photo of Array.isArray(order?.factoryPhotos) ? order.factoryPhotos : []) {
    const stage = String(photo?.stage || '').toUpperCase();
    if (!photo?.photoUrl || stage.includes('SUPERSEDED')) continue;
    if (stage.includes('PACK') || stage.includes('SKD_HOUSING')) add(photo.photoUrl, 'PACKING', photo.thumbnailUrl || photo.thumbUrl);
    else if (stage.includes('PARCEL') || stage.includes('FINAL_PARCEL')) add(photo.photoUrl, 'PARCEL', photo.thumbnailUrl || photo.thumbUrl);
    else if (stage.includes('BILTY') || stage.includes('LR')) add(photo.photoUrl, 'BILTY', photo.thumbnailUrl || photo.thumbUrl);
    else if (stage.includes('MAT') || stage.includes('RAW')) add(photo.photoUrl, 'MATERIAL', photo.thumbnailUrl || photo.thumbUrl);
    else if (stage.includes('QC')) add(photo.photoUrl, 'QC', photo.thumbnailUrl || photo.thumbUrl);
  }
  return [...photos.values()];
}

function presentStaffOrder(db: any, user: any, order: any, authRole: string, allowQuotedPrice = true): any {
  const permission = hasOrderAccountingDataPermission(db, user);
  const role = String(user?.role || '').toUpperCase();
  const withAccounting = ['MAIN_ADMIN', 'ADMIN'].includes(role)
    ? order
    : sanitizeCustomerOrderNestedFinancials(order, {
        includeAccountingData: permission,
        includeQuotedPrice: allowQuotedPrice &&
          (['SALES_HEAD', 'SALES_REPRESENTATIVE', 'ACCOUNTING'].includes(authRole)),
        includeInstructionHistory: ['ACCOUNTING', 'FACTORY_MANAGER', 'PRODUCTION_TEAM', 'STORE_KEEPER_WAREHOUSE'].includes(authRole)
      });
  const visible = redactOrderTimelineData(withAccounting, hasOrderHistoryTimelinePermission(db, user));
  if (!permission && ['SALES_HEAD', 'SALES_REPRESENTATIVE'].includes(authRole) &&
      canAccessSalesRecord(db, user, order, ['salesRepId', 'assignedSalesRepId'])) {
    const piForApproval = (revision: any) => {
      if (!revision) return undefined;
      const { id, revisionNumber, piFileUrl, piFileName, verified, isCurrentApproved, accountingMessage, paymentBreakdown } = revision;
      const { paymentMode, bankAmount, cashAmount, totalAmount, bankPercent, billingComparableTotal } = paymentBreakdown || {};
      let snapshot = revision.snapshot;
      if (typeof snapshot === 'string') {
        try { snapshot = JSON.parse(snapshot); } catch { snapshot = {}; }
      }
      const oldBankAmount = paymentBreakdown?.oldBankAmount ?? snapshot?.oldBankAmount;
      const oldCashAmount = paymentBreakdown?.oldCashAmount ?? snapshot?.oldCashAmount;
      return { id, revisionNumber, piFileUrl, piFileName, verified, isCurrentApproved, accountingMessage,
        paymentBreakdown: paymentBreakdown ? { paymentMode, bankAmount, cashAmount, totalAmount, bankPercent, billingComparableTotal, oldBankAmount, oldCashAmount } : undefined };
    };
    const revisions = Array.isArray(order.piRevisions) ? order.piRevisions : [];
    const approved = piForApproval(order.currentApprovedPi);
    const latest = piForApproval(revisions.at(-1));
    return { ...visible, currentApprovedPi: approved, piRevisions: [approved, latest].filter((revision, index, rows) =>
      revision && rows.findIndex(candidate => candidate?.id === revision.id) === index) };
  }
  // Give Accounting the non-sensitive flags needed to classify queues without
  // exposing invoice values or invoice identifiers.
  if (authRole === 'ACCOUNTING' && !permission) {
    const revisions = Array.isArray(order?.piRevisions) ? order.piRevisions : [];
    const finishedChange = order?.finishedStockChangeRequest && typeof order.finishedStockChangeRequest === 'object'
      ? sanitizeCustomerOrderNestedFinancials(order.finishedStockChangeRequest)
      : undefined;
    return {
      ...visible,
      // Queue classification metadata is operational, not financial. The
      // customer-facing sanitizer removes revision/history payloads and the
      // finished-stock request object, so re-expose only the safe fields the
      // Accounting queues need to render the same rows as Admin.
      hasPiRevisions: Boolean(revisions.length),
      piRevisionCount: Math.max(Number(order?.piRevisionCount) || 0, revisions.length),
      piRequired: Boolean(order?.piRequired),
      piStatus: String(order?.piStatus || ''),
      finishedStockChangeRequest: finishedChange,
      accountingQueue: {
        billingStatus: String(order?.billingStatus || ''),
        hasInvoiceNumber: Boolean(String(order?.invoiceNumber || '').trim())
      },
      version: Number(order?.version) || 1
    };
  }
  return { ...visible, version: Number(order?.version) || 1 };
}


function syncSalesRepNameReferences(db: any, rep: any): void {
  const repId = String(rep?.id || '');
  const linkedMember = findMemberForSalesRep(db, rep);
  const repIds = new Set([
    repId,
    repId ? `member-${repId}` : '',
    repId.replace(/^member-/, ''),
    linkedMember?.id,
    linkedMember?.memberId,
    rep?.employeeId
  ].map(value => String(value || '').trim()).filter(Boolean));
  const repMobiles = new Set([
    normalizeMobile(String(rep?.mobile || '')),
    normalizeMobile(String(linkedMember?.mobile || ''))
  ].filter(value => value.length === 10));
  const belongsToRep = (value: unknown) => {
    const reference = String(value || '').trim();
    return repIds.has(reference) ||
      repIds.has(reference.replace(/^member-/, '')) ||
      repMobiles.has(normalizeMobile(reference));
  };

  for (const order of db.orders || []) {
    if (belongsToRep(order.salesRepId)) order.salesRepName = rep.name;
  }
  for (const enquiry of db.enquiries || []) {
    if (belongsToRep(enquiry.salesRepId)) enquiry.salesRepName = rep.name;
  }
  for (const customer of db.customers || []) {
    if (belongsToRep(customer.assignedSalesRepId)) customer.assignedSalesRepName = rep.name;
  }
}

function syncSalesRepFullReferences(db: any, rep: any, oldMobile?: string): void {
  if (!rep) return;
  const cleanMobile = normalizeMobile(String(rep.mobile || ''));
  if (!cleanMobile || cleanMobile.length !== 10) return;

  const cleanWhatsApp = cleanMobile.startsWith('91') ? cleanMobile : `91${cleanMobile}`;
  rep.mobile = cleanMobile;
  rep.employeeId = cleanMobile;
  rep.whatsappNumber = cleanWhatsApp;

  const linkedMember = findMemberForSalesRep(db, rep);
  if (linkedMember) {
    linkedMember.mobile = cleanMobile;
    linkedMember.memberId = cleanMobile;
  }

  const oldCleanMobile = oldMobile ? normalizeMobile(String(oldMobile)) : '';

  // Synchronize ALL customers assigned to this Sales Representative
  for (const customer of db.customers || []) {
    const isAssignedByRepId =
      customer.assignedSalesRepId === rep.id ||
      customer.assignedSalesRepId === `member-${rep.id}` ||
      (linkedMember && (customer.assignedSalesRepId === linkedMember.id || customer.assignedSalesRepId === linkedMember.memberId));

    const isAssignedByOldMobile =
      oldCleanMobile && oldCleanMobile.length === 10 && (
        normalizeMobile(String(customer.referenceId || '')) === oldCleanMobile ||
        normalizeMobile(String(customer.assignedSalesRepMobile || '')) === oldCleanMobile
      );

    if (isAssignedByRepId || isAssignedByOldMobile) {
      customer.assignedSalesRepId = rep.id;
      customer.assignedSalesRepName = rep.name;
      customer.assignedSalesRepMobile = cleanMobile;
      customer.assignedSalesRepWhatsApp = cleanWhatsApp;
      customer.referenceId = cleanMobile;
    }
  }

  syncSalesRepNameReferences(db, rep);
}

export function ensureCrmDataInitialized(db: any): ExtendedDatabase {
  if (!db.customers) db.customers = [];
  if (!Array.isArray(db.deletedCustomerIds)) db.deletedCustomerIds = [];
  if (!Array.isArray(db.deletedMemberIds)) db.deletedMemberIds = [];
  if (!Array.isArray(db.deletedSalesRepIds)) db.deletedSalesRepIds = [];

  const deletedMemberIds = new Set(db.deletedMemberIds.map((id: unknown) => String(id ?? '').trim()).filter(Boolean));
  const deletedSalesRepIds = new Set(db.deletedSalesRepIds.map((id: unknown) => String(id ?? '').trim()).filter(Boolean));

  // Keep durable account tombstones authoritative over defaults and stale snapshots.
  // Defaults are seeded only after deleted IDs are filtered, so a deliberately
  // removed starter account cannot silently return on a later request or deploy.
  db.salesReps = filterDeletedRecords(Array.isArray(db.salesReps) ? db.salesReps : [], deletedSalesRepIds);
  db.members = filterDeletedRecords(Array.isArray(db.members) ? db.members : [], deletedMemberIds);
  const configuredAdminUsername = String(process.env.INITIAL_ADMIN_USERNAME || '').trim();
  const configuredAdminPassword = String(process.env.INITIAL_ADMIN_PASSWORD || '');
  const hasConfiguredMainAdmin = db.members.some((member: any) => member.role === 'MAIN_ADMIN' || member.memberId === 'admin');
  if (!hasConfiguredMainAdmin && !db.adminBootstrapCompleted && configuredAdminUsername && configuredAdminPassword.length >= 16) {
    const adminEmail = String(process.env.INITIAL_ADMIN_EMAIL || '').trim().toLowerCase();
    const adminMobile = normalizeMobileDigits(String(process.env.INITIAL_ADMIN_MOBILE || ''));
    const passwordHash = hashPassword(configuredAdminPassword);
    const createdAt = new Date().toISOString();
    db.members.push({
      id: 'member-admin-1',
      memberId: configuredAdminUsername,
      name: String(process.env.INITIAL_ADMIN_NAME || 'Administrator').trim(),
      role: 'MAIN_ADMIN',
      mobile: adminMobile,
      email: adminEmail,
      status: 'active',
      passwordHash,
      passwordVersion: 1,
      createdAt
    });
    db.admin = { username: configuredAdminUsername, email: adminEmail, mobile: adminMobile, passwordHash, passwordVersion: 1 } as any;
    db.adminBootstrapCompleted = true;
  }
  if (!db.orders) db.orders = [];
  // Do not normalize legacy order lines here. This initializer runs during many
  // unrelated API writes; adding fallback IDs to every order mutates old orders
  // without bumping their versions and can make unrelated saves fail the SQL
  // optimistic-version guard. Persistence derives stable line IDs when needed.
  if (!db.otpLogs) db.otpLogs = [];
  if (!db.auditLogs) db.auditLogs = [];
  if (!db.orderRequests) db.orderRequests = [];
  if (!db.notifications) db.notifications = [];
  if (!db.materialRequests) db.materialRequests = [];
  if (!db.stockGeneral) db.stockGeneral = [];
  if (!db.stockJvRecords) db.stockJvRecords = [];
  if (!db.approvalRequests) db.approvalRequests = [];
  if (!db.crmCalls) db.crmCalls = [];
  if (!db.crmVisits) db.crmVisits = [];
  if (!db.crmProspects) db.crmProspects = [];
  if (!db.crmOpportunities) db.crmOpportunities = [];
  if (!db.crmFollowUps) db.crmFollowUps = [];
  if (!db.crmTargets) db.crmTargets = [];
  if (!db.orderCounters) db.orderCounters = {};
  if (!db.compatibilityRules) db.compatibilityRules = [];
  if (!db.comprehensiveLogic) {
    db.comprehensiveLogic = {
      modelCctRules: [],
      modelDriverRules: [],
      wattageCctRules: [],
      cctDriverRules: [],
      voltageDriverRules: []
    };
  }
  // Existing saved four-rule settings have no fifth collection yet.
  if (!Array.isArray(db.comprehensiveLogic.voltageDriverRules)) {
    db.comprehensiveLogic.voltageDriverRules = [];
  }

  // Security Hardening: Canonicalize credentials on startup without restoring stale defaults
  const canonicalizeCredential = (obj: any) => {
    if (!obj) return;
    if (obj.plainPassword || obj.password) {
      const raw = String(obj.plainPassword || obj.password).trim();
      if (raw) {
        if (!obj.encryptedPassword) {
          obj.encryptedPassword = encryptPasswordForReveal(raw);
        }
        if (!obj.passwordHash || needsRehash(obj.passwordHash)) {
          obj.passwordHash = hashPassword(raw);
        }
      }
      delete obj.plainPassword;
      delete obj.password;
    }
    if (!obj.passwordVersion) {
      obj.passwordVersion = 1;
    }
  };

  const mainAdminMember = (db.members || []).find((m: any) => m.role === 'MAIN_ADMIN' || m.memberId === 'admin');
  
if (mainAdminMember) canonicalizeCredential(mainAdminMember);

  if (!db.admin) {
    if (mainAdminMember && mainAdminMember.passwordHash) {
      db.admin = {
        email: mainAdminMember.email || '',
        mobile: mainAdminMember.mobile || '',
        passwordHash: mainAdminMember.passwordHash,
        encryptedPassword: mainAdminMember.encryptedPassword,
        passwordVersion: mainAdminMember.passwordVersion || 1,
        passwordUpdatedAt: mainAdminMember.passwordUpdatedAt
      };
    } else {
      db.admin = undefined;
    }
  } else {
    canonicalizeCredential(db.admin);
  }

  // Ensure Main Admin in db.members and db.admin stay synchronized with the HIGHEST version
  if (mainAdminMember && db.admin) {
    const adminVer = Number(db.admin.passwordVersion) || 0;
    const memberVer = Number(mainAdminMember.passwordVersion) || 0;
    const adminTime = db.admin.passwordUpdatedAt ? new Date(db.admin.passwordUpdatedAt).getTime() : 0;
    const memberTime = mainAdminMember.passwordUpdatedAt ? new Date(mainAdminMember.passwordUpdatedAt).getTime() : 0;

    if (adminVer > memberVer || (adminVer === memberVer && adminTime > memberTime)) {
      mainAdminMember.passwordHash = db.admin.passwordHash;
      mainAdminMember.encryptedPassword = db.admin.encryptedPassword;
      mainAdminMember.passwordVersion = adminVer;
      mainAdminMember.passwordUpdatedAt = db.admin.passwordUpdatedAt;
    } else if (memberVer > adminVer || (memberVer === adminVer && memberTime > adminTime)) {
      db.admin.passwordHash = mainAdminMember.passwordHash;
      db.admin.encryptedPassword = mainAdminMember.encryptedPassword;
      db.admin.passwordVersion = memberVer;
      db.admin.passwordUpdatedAt = mainAdminMember.passwordUpdatedAt;
    }
    if (mainAdminMember.memberId) {
      (db.admin as any).username = mainAdminMember.memberId;
      (db.admin as any).memberId = mainAdminMember.memberId;
    }
  }

  (db.members || []).forEach((m: any) => {
    canonicalizeCredential(m);
    if (m.role !== 'MAIN_ADMIN') {
      const mobDigits = normalizeMobileDigits(m.mobile);
      if (mobDigits.length === 10) {
        m.memberId = mobDigits;
        m.mobile = mobDigits;
      }
    }
  });
  (db.salesReps || []).forEach((r: any) => {
    canonicalizeCredential(r);
    const mobDigits = normalizeMobileDigits(r.mobile);
    if (mobDigits.length === 10) {
      r.employeeId = mobDigits;
      r.mobile = mobDigits;
    }
    const linkedM = findMemberForSalesRep(db, r);
    if (linkedM) {
      canonicalizeCredential(linkedM);
      if (mobDigits.length === 10) {
        linkedM.memberId = mobDigits;
        linkedM.mobile = mobDigits;
      }
      const rVer = Number(r.passwordVersion) || 0;
      const mVer = Number(linkedM.passwordVersion) || 0;
      const rTime = r.passwordUpdatedAt ? new Date(r.passwordUpdatedAt).getTime() : 0;
      const mTime = linkedM.passwordUpdatedAt ? new Date(linkedM.passwordUpdatedAt).getTime() : 0;
      if (rVer > mVer || (rVer === mVer && rTime > mTime)) {
        linkedM.passwordHash = r.passwordHash;
        linkedM.encryptedPassword = r.encryptedPassword;
        linkedM.passwordVersion = rVer;
        linkedM.passwordUpdatedAt = r.passwordUpdatedAt;
      } else if (mVer > rVer || (mVer === rVer && mTime > rTime)) {
        r.passwordHash = linkedM.passwordHash;
        r.encryptedPassword = linkedM.encryptedPassword;
        r.passwordVersion = mVer;
        r.passwordUpdatedAt = linkedM.passwordUpdatedAt;
      }
    }
    if (r.monthlyInquiryTarget === undefined) r.monthlyInquiryTarget = 50;
    if (r.monthlyVisitTarget === undefined) r.monthlyVisitTarget = 0;
    if (r.monthlyOrderTarget === undefined) r.monthlyOrderTarget = 20;
    if (r.monthlyAmountTarget === undefined) r.monthlyAmountTarget = 500000;
  });
  
  (db.customers || []).forEach((c: any) => canonicalizeCredential(c));



  // Orders start empty at 0
  if (!db.orders) db.orders = [];

  // Ensure 100% Order ID consistency: masterOrderId always matches order.id across all departments
  db.orders.forEach((o: any, idx: number) => {
    if (!o.masterOrderId || o.masterOrderId.startsWith('ORD-2026-')) {
      o.masterOrderId = o.id;
    }
    if (!o.orderType) o.orderType = 'FINISHED';
    if (o.piRequired === undefined) o.piRequired = false;
    if (!o.piStatus) o.piStatus = 'PI_NOT_REQUIRED';
    if (!o.billingStatus) {
      o.billingStatus = (o.factoryStage === 'qc_inspection' || o.factoryStage === 'dispatch' || o.factoryStage === 'completed') 
        ? 'BILLING_PENDING' 
        : 'NOT_TRIGGERED';
    }
    if (!o.deliveryParts) o.deliveryParts = [];
    if (!o.factoryPhotos) o.factoryPhotos = [];
    if (!o.piRevisions) o.piRevisions = [];
    if (!o.modificationRequests) o.modificationRequests = [];
    if (!o.auditTrail) o.auditTrail = [];
    if (!o.dueDate) o.dueDate = new Date(Date.now() + 3 * 86400000).toISOString();
    if (!o.priorityStatus) o.priorityStatus = 'NORMAL';
    if (!o.materialStatus) o.materialStatus = 'PENDING';

    if (Array.isArray(o.items)) {
      o.items.forEach((it: any, itIdx: number) => {
        if (!it.id) it.id = `item-${o.id}-${itIdx + 1}`;
        if (it.checked === undefined) it.checked = true;
        const isRej = Boolean(it.isRejected || it.status === 'rejected' || it.rejected);
        it.isRejected = isRej;
        it.status = isRej ? 'rejected' : (it.status || 'active');
        const qNum = parseInt(String(it.quantity).replace(/[^0-9]/g, '')) || 50;
        if (it.orderedQuantity === undefined) it.orderedQuantity = qNum;
        if (it.acceptedQuantity === undefined) it.acceptedQuantity = isRej ? 0 : qNum;
        if (it.balanceQuantity === undefined) it.balanceQuantity = 0;
        if (it.producedQuantity === undefined) it.producedQuantity = isRej ? 0 : (o.orderStatus === 'completed' || o.orderStatus === 'dispatched' ? qNum : 0);
        if (it.qcPassedQuantity === undefined) it.qcPassedQuantity = isRej ? 0 : (o.orderStatus === 'completed' || o.orderStatus === 'dispatched' ? qNum : 0);
        if (it.packedQuantity === undefined) it.packedQuantity = isRej ? 0 : (o.orderStatus === 'completed' || o.orderStatus === 'dispatched' ? qNum : 0);
        if (it.dispatchedQuantity === undefined) it.dispatchedQuantity = isRej ? 0 : (o.orderStatus === 'completed' || o.orderStatus === 'dispatched' ? qNum : 0);
        if (it.billedQuantity === undefined) it.billedQuantity = isRej ? 0 : (o.billingStatus === 'BILLING_COMPLETED' ? qNum : 0);
      });

      const activeItems = o.items.filter((it: any) => !it.isRejected && it.status !== 'rejected');
      const activeTotalQty = activeItems.reduce((sum: number, it: any) => sum + (Number(it.quantity) || 0), 0);
      o.totalOrderedQty = activeTotalQty;
      o.totalQuantity = `${activeTotalQty} Units`;
      if (o.totalDeliverableQty === undefined || o.totalDeliverableQty > activeTotalQty) {
        o.totalDeliverableQty = activeTotalQty;
      }
      if (o.acceptedQuantity && o.acceptedQuantity > activeTotalQty) {
        o.acceptedQuantity = activeTotalQty;
      }
    }
  });

  if (!db.stockJvRecords) db.stockJvRecords = [];

  return db as ExtendedDatabase;
}




// ==========================================
// SESSION REGISTRY & SERVER-SIDE AUTHENTICATION
// ==========================================
export async function revokeStaffSessions() {
  await revokeMatchingSessions(session => String(session.role).toUpperCase() !== 'CUSTOMER');
}

export async function revokeSessionsForUser(userId: string) {
  if (!userId) return;
  const normalize = (id: unknown) => String(id || '').trim().toLowerCase().replace(/^member-/, '');
  const cleanId = normalize(userId);
  await revokeMatchingSessions(session => normalize(session.userId) === cleanId || normalize(session.identifier) === cleanId);
}

export async function revokeSessionsForRole(roles: string[]) {
  const roleSet = new Set(roles.map(r => r.toUpperCase()));
  await revokeMatchingSessions(session => roleSet.has(String(session.role || '').toUpperCase()));
}

export async function revokeAllSessionsForAccount(db: any, target: {
  role?: string;
  id?: string;
  memberId?: string;
  mobile?: string;
  email?: string;
}) {
  const linked = resolveLinkedRecords(db, target);
  const idsToRevoke = new Set<string>();

  if (target.id) idsToRevoke.add(String(target.id));
  if (target.memberId) idsToRevoke.add(String(target.memberId));
  if (target.mobile) idsToRevoke.add(String(target.mobile));
  if (target.email) idsToRevoke.add(String(target.email));

  if (linked.adminRecord) {
    idsToRevoke.add('admin');
    idsToRevoke.add('member-admin-1');
    await revokeSessionsForRole(['MAIN_ADMIN', 'ADMIN', 'SUPER_ADMIN']);
  }
  if (linked.memberRecord) {
    if (linked.memberRecord.id) idsToRevoke.add(String(linked.memberRecord.id));
    if (linked.memberRecord.memberId) idsToRevoke.add(String(linked.memberRecord.memberId));
    if (linked.memberRecord.mobile) idsToRevoke.add(String(linked.memberRecord.mobile));
    if (linked.memberRecord.email) idsToRevoke.add(String(linked.memberRecord.email));
  }
  if (linked.salesRepRecord) {
    if (linked.salesRepRecord.id) idsToRevoke.add(String(linked.salesRepRecord.id));
    if (linked.salesRepRecord.employeeId) idsToRevoke.add(String(linked.salesRepRecord.employeeId));
    if (linked.salesRepRecord.mobile) idsToRevoke.add(String(linked.salesRepRecord.mobile));
    if (linked.salesRepRecord.email) idsToRevoke.add(String(linked.salesRepRecord.email));
  }
  if (linked.customerRecord) {
    if (linked.customerRecord.id) idsToRevoke.add(String(linked.customerRecord.id));
    if (linked.customerRecord.username) idsToRevoke.add(String(linked.customerRecord.username));
    if (linked.customerRecord.mobile) idsToRevoke.add(String(linked.customerRecord.mobile));
    if (linked.customerRecord.email) idsToRevoke.add(String(linked.customerRecord.email));
  }

  for (const id of idsToRevoke) {
    await revokeSessionsForUser(id);
  }
}

export function updatePasswordForUserAndLinkedAccounts(db: any, newPasswordOrHash: string, mobile?: string, email?: string, userId?: string, username?: string) {
  return applyCredentialUpdate(db, {
    id: userId,
    memberId: username,
    mobile,
    email,
    newPassword: newPasswordOrHash
  });
}

export function globalAccessLockDurationMs(hours: number): number | null {
  if (!Number.isFinite(hours) || hours < 0.1 || hours > 100) return null;
  return Math.round(hours * 60 * 60 * 1000);
}

export function isGlobalAccessLockActive(db: any, now = Date.now()): boolean {
  const until = Number(db?.adminGlobalAccessLock?.until || 0);
  return Number.isFinite(until) && until > now;
}

export function clearExpiredGlobalAccessLock(db: any, now = Date.now()): boolean {
  if (!db?.adminGlobalAccessLock || isGlobalAccessLockActive(db, now)) return false;
  // A global lock is temporary; permanent account status is preserved so staff
  // access resumes automatically when the timer expires.
  delete db.adminGlobalAccessLock;
  return true;
}

function getLegacySessionFilePath(): string | null {
  const explicitDir = process.env.HOC_DATA_DIR || process.env.DATA_DIR;
  if (explicitDir) {
    const file = path.join(path.resolve(explicitDir), 'sessions.json');
    return fs.existsSync(file) ? file : null;
  }

  const cwd = process.cwd();
  const candidates = new Set<string>();
  let current = cwd;
  for (let i = 0; i < 7; i++) {
    for (const folder of ['data', 'persistent_data', 'sessions']) candidates.add(path.join(current, folder, 'sessions.json'));
    const parent = path.dirname(current);
    if (parent === current) break;
    current = parent;
  }
  for (const folder of ['/var/hoc_data', '/home/hoc_data', '/data', '/tmp/hoc_data']) candidates.add(path.join(folder, 'sessions.json'));

  const existing = Array.from(candidates).filter(file => {
    try { return fs.statSync(file).isFile(); } catch { return false; }
  });
  existing.sort((a, b) => fs.statSync(b).mtimeMs - fs.statSync(a).mtimeMs);
  return existing[0] || null;
}

export let globalGetDatabase: (() => any) | null = null;
let globalGetDatabaseReadOnly: (() => any) | null = null;
let globalSaveDatabase: ((db: any) => void | Promise<unknown>) | null = null;

// Compatibility export for callers; MySQL is written explicitly and awaited.
export function saveSessionsToDisk() {}

export function loadPersistedSessions(): AuthSession[] {
  // A surviving session file is newer than the legacy snapshot. Do not union
  // the snapshot into it: that can revive tokens removed by explicit logout.
  const sessionFile = getLegacySessionFilePath();
  if (sessionFile) {
    const list = JSON.parse(fs.readFileSync(sessionFile, 'utf8'));
    if (!Array.isArray(list)) throw new Error('Invalid legacy session file');
    return list;
  }
  return [];
}
configureLegacySessions(loadPersistedSessions);

export function generateSecureToken(prefix = 'token'): string {
  return `${prefix}-${crypto.randomBytes(16).toString('hex')}-${Date.now()}`;
}

export async function registerSession(
  token: string,
  userId: string,
  role: string,
  name: string,
  identifier: string,
  ipAddress?: string,
  userAgent?: string,
  deviceId?: string,
  expiresAt?: number | null
): Promise<AuthSession> {
  const session: AuthSession = {
    token,
    userId,
    role,
    name,
    identifier,
    createdAt: Date.now(),
    lastSeenAt: Date.now(),
    expiresAt: expiresAt ?? null,
    ipAddress,
    userAgent,
    deviceId: deviceId || undefined
  };
  return persistSession(session);
}

/**
 * Fold legacy PCB job-work member rows into canonical mounting PCB party records.
 */
function migrateLegacyPcbJobWorkMembers(db: any): boolean {
  if (!Array.isArray(db?.members)) return false;
  if (!Array.isArray(db.mountingPcbParties)) db.mountingPcbParties = [];
  const isPartyMember = (m: any) => String(m?.role || '').trim().toUpperCase() === 'PCB_JOB_WORK_PARTY';
  const legacy = db.members.filter(isPartyMember);
  if (!legacy.length) return false;
  const digits = (value: unknown) => String(value || '').replace(/\D/g, '').slice(-10);
  for (const member of legacy) {
    const mobile = digits(member.mobile || member.memberId);
    const existing = db.mountingPcbParties.find((p: any) =>
      (mobile && digits(p.phone || p.mobile || p.memberId) === mobile) ||
      p.id === member.id || (member.memberId && p.memberId === member.memberId)
    );
    if (existing) {
      existing.name = existing.name || member.partyName || member.name || '';
      existing.personName = existing.personName || member.personName || member.contactName || '';
      existing.phone = existing.phone || mobile;
      existing.memberId = existing.memberId || mobile || String(member.memberId || '');
      existing.address = existing.address || member.address || '';
      existing.photoUrl = existing.photoUrl || member.photoUrl || member.avatarUrl || '';
      // Legacy authentication checked db.members before mountingPcbParties,
      // so its valid credential is the one users could actually sign in with.
      if (member.passwordHash) existing.passwordHash = member.passwordHash;
      if (member.encryptedPassword) existing.encryptedPassword = member.encryptedPassword;
      if (member.passwordVersion !== undefined) existing.passwordVersion = member.passwordVersion;
      if (member.passwordUpdatedAt) existing.passwordUpdatedAt = member.passwordUpdatedAt;
      if (member.status === 'inactive') existing.active = false;
      if (!existing.createdAt) existing.createdAt = member.createdAt || new Date().toISOString();
      continue;
    }
    db.mountingPcbParties.push({
      id: member.id || `mparty-migrated-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
      name: String(member.partyName || member.name || '').trim(),
      personName: String(member.personName || member.contactName || '').trim(),
      phone: mobile, memberId: mobile || String(member.memberId || '').trim(),
      address: String(member.address || '').trim(),
      photoUrl: String(member.photoUrl || member.avatarUrl || '').trim(),
      passwordHash: member.passwordHash, encryptedPassword: member.encryptedPassword,
      passwordVersion: member.passwordVersion, passwordUpdatedAt: member.passwordUpdatedAt,
      active: member.status !== 'inactive', createdAt: member.createdAt || new Date().toISOString()
    });
  }
  db.members = db.members.filter((member: any) => !isPartyMember(member));
  return true;
}

export function sanitizeUser<T extends Record<string, any>>(user: T): any {
  if (!user) return user;
  const { passwordHash, plainPassword, resetOtp, ...safe } = user;
  return safe;
}

export async function authenticateToken(req: Request, res: Response, next: () => void) {
  try {
  const authHeader = req.headers.authorization;
  const token = authHeader && authHeader.startsWith('Bearer ') 
    ? authHeader.substring(7) 
    : ((req.headers['x-auth-token'] as string || req.query.token as string) || (req.baseUrl?.includes('uploads') ? String(req.headers.cookie || '').match(/(?:^|;\s*)hoc_media_token=([^;]+)/)?.[1] : undefined));

  if ((req.path === '/reports/pdf' || req.path === '/crm/reports/pdf') && req.query.token) return res.status(400).json({ error: 'Use the Authorization header for report downloads.' });

  const credentialLoginRoute = req.method === 'POST' && [
    '/auth/member-login',
    '/auth/customer/login',
    '/auth/rep/login'
  ].includes(req.path);
  const isCustomerVerificationRoute = req.method === 'POST' && req.path === '/auth/customer/verify-account';
  const isLogoutRoute = req.method === 'POST' && req.path.endsWith('/logout');
  const isEnquiryConversionRoute = req.method === 'POST' && /^\/crm\/enquiries\/[^/]+\/convert-to-order\/?$/.test(String(req.path || ''));
  const isCrmEnquiryRoute = isCrmSqlCutoverEnabled() && /^\/crm\/(?:enquiries|inquiries|inquiry-pis)(?:\/|$)/.test(String(req.path || '')) && !isEnquiryConversionRoute;
  const requiresLockCheck = credentialLoginRoute || isCustomerVerificationRoute || req.path === '/auth/validate-session' || Boolean(token);
  const getDb = isEnquiryConversionRoute
    ? (globalGetDatabaseReadOnly || globalGetDatabase)
    : globalGetDatabase;
  const currentDb = requiresLockCheck && getDb ? getDb() : null;
  if (currentDb && !isEnquiryConversionRoute && migrateLegacyPcbJobWorkMembers(currentDb) && globalSaveDatabase && !isCrmEnquiryRoute) await globalSaveDatabase(currentDb);
  if (currentDb && !isEnquiryConversionRoute && clearExpiredGlobalAccessLock(currentDb) && globalSaveDatabase && !isCrmEnquiryRoute) {
    await globalSaveDatabase(currentDb);
  }
  const loginLocked = isGlobalAccessLockActive(currentDb);
  const customerEntryRoute = req.path === '/auth/customer/login' || isCustomerVerificationRoute;
  // Unified login resolves the account role in its handler; customers must bypass the staff lock.
  if (credentialLoginRoute && req.path !== '/auth/rep/login') return next();
  if (loginLocked && credentialLoginRoute && !customerEntryRoute) {
    return res.status(401).json({ error: INVALID_LOGIN_MESSAGE });
  }

  let userPayload: any = token && (req as any).user?.token === token ? (req as any).user : token ? await findSession(token) : null;
  // Resolve identity first; a staff token cannot bypass the lock using a customer query role.
  const sessionIsCustomer = String(userPayload?.role || '').toUpperCase() === 'CUSTOMER';
  const sessionIsPcbJobWorkParty = String(userPayload?.role || '').toUpperCase() === 'PCB_JOB_WORK_PARTY';
  const customerHeartbeat = req.path === '/auth/validate-session' && !token &&
    String(req.query.role || '').toUpperCase() === 'CUSTOMER';
  if (loginLocked && !customerEntryRoute && !sessionIsCustomer && !customerHeartbeat && !isLogoutRoute) {
    // The lock is an explicit sign-out action. Return INVALID_SESSION so the
    // browser clears its local auth state instead of treating the lock as a
    // retryable outage while leaving the dashboard open.
    if (req.path === '/auth/validate-session' || token) {
      return res.status(401).json({
        error: 'INVALID_SESSION',
        valid: false,
        reason: 'global_access_lock',
        deactivated: true
      });
    }
  }

  if (token && !userPayload && !credentialLoginRoute && !isCustomerVerificationRoute && !req.path.endsWith('/logout')) {
    return res.status(401).json({ error: 'INVALID_SESSION', valid: false, reason: 'invalid_session' });
  }

  if (userPayload) {
    const getDb = isEnquiryConversionRoute
      ? (globalGetDatabaseReadOnly || globalGetDatabase)
      : globalGetDatabase;
    const db = getDb ? (isEnquiryConversionRoute ? getDb() : ensureCrmDataInitialized(getDb())) : null;
    
    if (db) {
      const userId = userPayload.userId;
      const role = userPayload.role;

      if (role !== 'MAIN_ADMIN' && userId !== 'member-admin-1' && userId !== 'admin') {
        const member = db.members?.find((m: any) => m.id === userId || m.memberId === userId || (m.mobile && m.mobile === userId) || m.id === `member-${userId}`);
        const cleanRepId = String(userId).replace('member-', '');
        const salesRep = db.salesReps?.find((r: any) => r.id === cleanRepId || r.id === userId || r.mobile === userId);
        const customer = db.customers?.find((c: any) => c.id === userId || c.username === userId || c.mobile === userId);
        const party = sessionIsPcbJobWorkParty
          ? ((db as any).mountingPcbParties || []).find((record: any) => record.id === userId || (userPayload?.identifier && normalizeMobileDigits(record.phone || record.mobile || record.memberId) === normalizeMobileDigits(userPayload.identifier)))
          : null;
        if (party && userPayload.userId !== party.id) { userPayload.userId = party.id; cacheActiveSession(token, userPayload); }

        if (!sessionIsCustomer && member && ['SALES_REPRESENTATIVE', 'SALES_HEAD'].includes(member.role)) {
          userPayload.role = member.role;
          userPayload.name = member.name;
          userPayload.identifier = member.memberId;
          cacheActiveSession(token, userPayload);
        }

        const isMemberInactive = member && member.status === 'inactive';
        const isRepInactive = salesRep && salesRep.status === 'inactive';
        const isCustInactive = customer && customer.status === 'inactive';
        const isPcbJobWorkPartyInactive = party && party.active === false;

        const isInvalidAccount = sessionIsCustomer
          ? (!customer || isCustInactive)
          : sessionIsPcbJobWorkParty
            ? (!party || isPcbJobWorkPartyInactive)
            : ((!member && !salesRep) || isMemberInactive || isRepInactive);

        if (isInvalidAccount) {
          if (token) await revokeSession(token);
          return res.status(401).json({ 
            error: 'INVALID_SESSION', 
            message: 'Invalid Session or Account Deactivated',
            deactivated: true
          });
        }
      }
    }

    (req as any).user = userPayload;
    res.setHeader('X-Session-Valid', '1');
    return next();
  }

  (req as any).user = null;
  next();
  } catch {
    res.setHeader('X-Session-Store-Unavailable', '1');
    return res.status(503).json({ error: 'SESSION_STORE_UNAVAILABLE', retryable: true, message: 'Reconnecting to sign-in storage. Please retry.' });
  }
}

export function requireRoles(...roles: string[]) {
  return (req: Request, res: Response, next: () => void) => {
    const user = (req as any).user;
    if (!user) {
      return res.status(401).json({ error: 'Authentication required. Please log in.' });
    }
    const normalizeRole = (value: unknown) => String(value || '').trim().toUpperCase().replace(/[\s-]+/g, '_');
    const actualRole = normalizeRole(user.role);
    if (actualRole === 'MAIN_ADMIN' || actualRole === 'ADMIN') {
      return next();
    }
    if (!roles.some(role => normalizeRole(role) === actualRole)) {
      return res.status(403).json({ error: `Forbidden: Access restricted to ${roles.join(', ')}.` });
    }
    next();
  };
}

export function createCrmRouter(
  getDatabase: () => ExtendedDatabase,
  saveDatabase: (db: ExtendedDatabase) => Promise<boolean> | void,
  onSqlCommit?: (
    db: ExtendedDatabase,
    domains: string[],
    changes?: { order: any; enquiry: any; auditLogs: any[]; notifications: any[] }
  ) => void,
  getDatabaseReadOnly?: () => ExtendedDatabase,
  ordersReadAdapter?: {
    loadAllOrders: () => Promise<any[] | null>;
    loadMonthlySummary?: typeof loadMonthlyOrderSummaryRows;
  }
): Router {
  const pendingOrderEditReviewEventIds = new Set<string>();

  const hasDashboardAlertAcknowledgement = (settings: any, eventId: unknown, userId: unknown): boolean => {
    const normalizedEventId = String(eventId || '').trim();
    const normalizedUserId = String(userId || '').trim();
    if (!normalizedEventId || !normalizedUserId) return false;
    const settingKey = getDashboardAlertAcknowledgementSettingKey(normalizedEventId, normalizedUserId);
    if (Object.prototype.hasOwnProperty.call(settings || {}, settingKey)) return true;
    const recipients = settings?.dashboardAlertAcknowledgements?.[normalizedEventId];
    return Boolean(recipients && typeof recipients === 'object' && !Array.isArray(recipients) &&
      Object.prototype.hasOwnProperty.call(recipients, normalizedUserId));
  };

  const hasAcknowledgedAlertNotification = (db: any, alert: any, userId: string): boolean => {
    const eventIds = new Set([alert?.id, alert?.eventId, alert?.alertId].map(value => String(value || '').trim()).filter(Boolean));
    if (!eventIds.size) return false;
    return (db?.notifications || []).some((notification: any) => {
      const notificationEventId = getNotificationAlertEventId(notification);
      const eventMatches = eventIds.has(notificationEventId) ||
        [notification?.id, notification?.alertId].some(value => eventIds.has(String(value || '').trim()));
      const assignedToUser = String(notification?.recipientId || '') === userId ||
        (Array.isArray(notification?.acknowledgedBy) && notification.acknowledgedBy.map(String).includes(userId));
      const acknowledged = notification?.acknowledged === true ||
        (Array.isArray(notification?.acknowledgedBy) && notification.acknowledgedBy.map(String).includes(userId));
      return eventMatches && assignedToUser && acknowledged;
    });
  };

  const getNotificationAlertEventId = (notification: any): string => {
    const explicit = String(notification?.eventId || notification?.alertId || '').trim();
    if (explicit) return explicit;
    const keyMatch = String(notification?.eventKey || '').match(/^order-(?:edit|alert):([^:]+):/);
    return String(keyMatch?.[1] || '').trim();
  };
  const sourceGetDatabase = getDatabase;
  const sourceSaveDatabase = saveDatabase;
  getDatabase = () => getCrmEnquiryDraftDatabase() || sourceGetDatabase();
  saveDatabase = (database: ExtendedDatabase) => interceptCrmEnquirySnapshotSave(database)
    ? Promise.resolve(true)
    : sourceSaveDatabase(database);
  globalGetDatabase = getDatabase;
  globalGetDatabaseReadOnly = getDatabaseReadOnly || getDatabase;
  globalSaveDatabase = saveDatabase;
  const readOnlyDatabase = getDatabaseReadOnly || getDatabase;
  // Do not initialize and save application defaults while the server is being
  // constructed. Hostinger's MySQL snapshot must be loaded before any boot-time
  // write is allowed, otherwise defaults can replace the persisted snapshot.

  const router = Router();
  const enforceWorkflowTransition = (
    req: Request,
    res: Response,
    db: ExtendedDatabase,
    order: any,
    allowedStages: string[],
    allowedRoles: string[],
    assignmentField = 'responsibleMemberId'
  ): boolean => {
    const actor: any = (req as any).user;
    const role = String(actor?.role || '').trim().toUpperCase().replace(/[\s-]+/g, '_');
    if (actor && role && !['MAIN_ADMIN', 'ADMIN'].includes(role) && !allowedRoles.includes(role) && role !== 'FACTORY_MANAGER') {
      res.status(403).json({ error: 'You are not allowed to perform this workflow step.' });
      return false;
    }
    if ([order?.cancellationStatus, order?.approvalPendingStatus].some(status =>
      ['PENDING', 'PENDING_CANCELLATION'].includes(String(status || '').trim().toUpperCase())
    )) {
      res.status(409).json({ error: 'Order is paused while its cancellation request awaits Admin review.', code: 'ORDER_CANCELLATION_REVIEW_PENDING' });
      return false;
    }
    const currentStage = String(order?.factoryStage || '').trim().toLowerCase();
    const enforceSequence = Boolean(order?.orderEntrySource || order?.workflowGuardVersion === 1);
    if (enforceSequence && currentStage && !allowedStages.includes(currentStage)) {
      res.status(409).json({
        error: `Order is at "${currentStage}" and cannot perform this workflow step.`,
        code: 'ORDER_WORKFLOW_STAGE_CONFLICT',
        currentStage,
        expectedStages: allowedStages
      });
      return false;
    }
    if (actor && !['MAIN_ADMIN', 'ADMIN', 'FACTORY_MANAGER'].includes(role)) {
      const assignedId = String(order?.[assignmentField] || '').replace(/^member-/, '');
      const actorMember = resolveMemberForAuthenticatedUser(db, actor);
      const actorId = String(actorMember?.id || actor.userId || actor.id || '').replace(/^member-/, '');
      if (assignedId && assignedId !== actorId) {
        res.status(403).json({ error: 'This order is assigned to another staff member.' });
        return false;
      }
    }
    return true;
  };
  // Recovered orders use the same guarded, versioned workflow as every other order.
  // Sales can restore missing line details while authorized staff continue normal processing.
  const loadScopedSalesOrders = async (db: ExtendedDatabase, actor: any, selectedRepId?: string): Promise<any[]> => {
    const role = String(actor?.role || '').trim().toUpperCase().replace(/[\s-]+/g, '_');
    if (['MAIN_ADMIN', 'ADMIN', 'SUPER_ADMIN'].includes(role)) return db.orders || [];

    const isSalesHead = role === 'SALES_HEAD';
    const reps = (db.salesReps || []).filter((rep: any) =>
      isSalesHead
        ? canAccessSalesRecord(db, actor, { userId: rep.id })
        : String(rep.id).replace(/^member-/, '') === String(selectedRepId || actor?.userId || '').replace(/^member-/, '') ||
          Boolean(actor?.identifier && [rep.id, rep.employeeId, rep.mobile].some(value => String(value || '') === String(actor.identifier)))
    );
    const ids = isSalesHead
      ? salesScopeIds(db, actor)
      : salesScopeIds(db, {
          ...actor,
          role: 'SALES_REPRESENTATIVE',
          userId: selectedRepId || reps[0]?.id || actor?.userId
        });
    reps.forEach((rep: any) => {
      ids.add(String(rep.id));
      ids.add(`member-${String(rep.id).replace(/^member-/, '')}`);
    });
    const repMobiles = reps.map((rep: any) => {
      const member = findMemberForSalesRep(db, rep);
      return normalizeMobile(String(member?.mobile || rep.mobile || ''));
    }).filter(Boolean);
    const customers = (db.customers || []).filter((customer: any) => {
      if (isSalesHead) return canAccessSalesRecord(db, actor, customer, ['assignedSalesRepId']);
      return ids.has(String(customer.assignedSalesRepId || '')) ||
        Boolean(repMobiles.length && repMobiles.includes(normalizeMobile(String(customer.referenceId || ''))));
    });
    const customerIds = customers.map((customer: any) => String(customer.id || '').trim()).filter(Boolean);
    const sqlRows = await loadOrdersForSalesScope({
      salesRepIds: Array.from(ids),
      customerIds,
      referenceMobiles: repMobiles
    });
    if (sqlRows) return sqlRows;

    const customerIdSet = new Set(customerIds);
    if (isSalesHead) {
      return (db.orders || []).filter((order: any) =>
        canAccessSalesRecord(db, actor, order, ['salesRepId']) ||
        (customerIdSet.has(String(order.customerId || '')) &&
          reps.some((rep: any) => String(order.salesRepId || '') === String(rep.id)))
      );
    }
    return (db.orders || []).filter((order: any) =>
      ids.has(String(order.salesRepId || '')) ||
      Boolean(repMobiles.length && repMobiles.includes(normalizeMobile(String(order.referenceId || '')))) ||
      customerIdSet.has(String(order.customerId || ''))
    );
  };



function appendInquiryTimelineEvent(enquiry: EnquiryRecord, stage: string, title: string, description: string, actorName?: string, actorRole?: string, metadata?: Record<string, unknown>, timestamp = new Date().toISOString()) {
  if (!Array.isArray(enquiry.timelineEvents)) enquiry.timelineEvents = [];
  enquiry.timelineEvents.push({
    id: `inq-event-${enquiry.id}-${Date.now()}-${enquiry.timelineEvents.length + 1}`,
    stage,
    title,
    description,
    timestamp,
    actorName,
    actorRole,
    metadata
  });
}

  const wrapRoute = (handler: any) => (req: Request, res: Response, next: any) => {
    try { Promise.resolve(handler(req, res, next)).catch(next); } catch (error) { next(error); }
  };
  const enquirySqlCutover = createCrmEnquiryDraftMiddleware({ getDatabase: sourceGetDatabase, onCommit: onSqlCommit });
  for (const method of ['get', 'post', 'put', 'patch', 'delete'] as const) {
    const original = (router[method] as any).bind(router);
    (router as any)[method] = (route: string, ...handlers: any[]) => {
      const wrappedHandlers = handlers.map(wrapRoute);
      const isEnquiryRoute = /^\/crm\/(?:enquiries(?:\/|$)|inquiries\/[^/]+\/pi(?:\/|$)|inquiry-pis(?:\/|$))/.test(String(route || ''));
      if (!isEnquiryRoute) return original(route, ...wrappedHandlers);
      return original(route, (req: Request, res: Response, next: any) => {
        const runHandlers = (index = 0): void => {
          if (index >= wrappedHandlers.length) { next(); return; }
          wrappedHandlers[index](req, res, () => runHandlers(index + 1));
        };
        if (!isCrmSqlCutoverEnabled()) return runHandlers();
        return enquirySqlCutover(req, res, () => runHandlers());
      });
    };
  }
  router.use(authenticateToken);
  router.use((req: Request, res: Response, next: () => void) => {
    const user = (req as any).user;
    if (String(user?.role || '').toUpperCase() !== 'PCB_JOB_WORK_PARTY') return next();
    const isAllowedRead = req.method === 'GET' && req.path === '/mounting-pcb/party-dashboard';
    const isAllowedReturnSubmit = req.method === 'POST' && req.path === '/mounting-pcb/party-return-submissions';
    const isAllowedReturnResubmit = req.method === 'PUT' && /^\/mounting-pcb\/party-return-submissions\/[^/]+$/.test(req.path);
    const isAllowedAuth = (req.method === 'GET' && req.path === '/auth/validate-session') ||
      (req.method === 'POST' && req.path === '/auth/logout');
    const isSelfPasswordUpdate = req.method === 'POST' && req.path === '/mounting-pcb/party/change-password';
    if (isAllowedRead || isAllowedReturnSubmit || isAllowedReturnResubmit || isAllowedAuth || isSelfPasswordUpdate) return next();
    return res.status(403).json({ error: 'PCB job-work party accounts can access only their own PCB job-work portal.' });
  });
  router.use((req: Request, _res: Response, next: () => void) => {
    const isConversionRequest = req.method === 'POST' && /^\/crm\/enquiries\/[^/]+\/convert-to-order\/?$/.test(String(req.path || ''));
    const identityDb = isConversionRequest ? readOnlyDatabase() : getDatabase();
    const identity = resolveOrderAuditIdentity(identityDb, (req as any).user);
    if (!identity) return next();
    (req as any).user = { ...(req as any).user, name: identity.actorName };
    return orderAuditContext.run(identity, next);
  });

  // Per-attempt idempotency for order writes. Requests without a key remain
  // backward compatible; updated clients send Idempotency-Key on each attempt.
  const ORDER_WRITE_IDEMPOTENCY_TTL_MS = 24 * 60 * 60 * 1000;
  const ORDER_WRITE_IDEMPOTENCY_MAX_RECORDS = 1000;
  const ORDER_WRITE_IDEMPOTENCY_MAX_REPLAY_BYTES = 32_000;
  const orderWriteIdempotencyMemory = new Map<string, any>();
  const orderWriteIdempotencyMiddleware = (req: Request, res: Response, next: any) => {
    if (!['POST', 'PUT', 'PATCH', 'DELETE'].includes(String(req.method).toUpperCase())) return next();
    const requestKey = String(req.get('Idempotency-Key') || req.body?.idempotencyKey || '').trim();
    if (!requestKey) return next();
    if (requestKey.length > 255) return res.status(400).json({ error: 'Idempotency-Key must be 255 characters or fewer.' });

    const user: any = (req as any).user || {};
    const actorId = String(user.userId || user.id || user.memberId || user.identifier || user.mobile || 'unknown').trim();
    const operationScope = crypto.createHash('sha256').update(`${actorId}:${req.method.toUpperCase()}:${req.path}`).digest('hex');
    const requestBody = req.body && typeof req.body === 'object' && !Array.isArray(req.body) ? { ...req.body } : req.body;
    if (requestBody && typeof requestBody === 'object') delete (requestBody as any).idempotencyKey;
    const requestHash = crypto.createHash('sha256')
      .update(JSON.stringify({ actorId, method: req.method.toUpperCase(), path: req.path, body: requestBody }))
      .digest('hex');
    const fallbackKey = `${operationScope}\u0000${requestKey}`;

    const persistFallback = async (record: any) => {
      const db = getDatabase() as any;
      const records = Array.isArray(db.orderWriteIdempotency) ? db.orderWriteIdempotency : (db.orderWriteIdempotency = []);
      const index = records.findIndex((entry: any) => entry.requestKey === requestKey && entry.operationScope === operationScope);
      if (index >= 0) records[index] = record;
      else records.push(record);
      orderWriteIdempotencyMemory.set(fallbackKey, record);
      const saveResult = await globalSaveDatabase?.(db);
      if (saveResult === false) throw new Error('Fallback idempotency record was not saved.');
    };

    const fallbackClaim = async () => {
      const db = getDatabase() as any;
      const now = Date.now();
      const records = Array.isArray(db.orderWriteIdempotency) ? db.orderWriteIdempotency : (db.orderWriteIdempotency = []);
      for (const [mapKey, record] of orderWriteIdempotencyMemory) {
        if (now - Number(record.updatedAtMs || record.createdAtMs || 0) >= ORDER_WRITE_IDEMPOTENCY_TTL_MS) orderWriteIdempotencyMemory.delete(mapKey);
      }
      for (let index = records.length - 1; index >= 0; index--) {
        const record = records[index];
        const createdAtMs = Number(record.createdAtMs || Date.parse(record.createdAt || '')) || 0;
        if (now - createdAtMs >= ORDER_WRITE_IDEMPOTENCY_TTL_MS) records.splice(index, 1);
      }
      let record = orderWriteIdempotencyMemory.get(fallbackKey) ||
        records.find((entry: any) => entry.requestKey === requestKey && entry.operationScope === operationScope);
      if (record) {
        orderWriteIdempotencyMemory.set(fallbackKey, record);
        if (record.requestHash !== requestHash) return { kind: 'key_conflict' as const };
        if (record.responseJson) {
          try { return { kind: 'replay' as const, status: Number(record.responseStatus) || 200, response: JSON.parse(record.responseJson) }; }
          catch { return { kind: 'in_flight' as const }; }
        }
        return { kind: 'in_flight' as const };
      }
      if (records.length >= ORDER_WRITE_IDEMPOTENCY_MAX_RECORDS) throw new Error('Order idempotency fallback is at capacity.');
      record = {
        requestKey, operationScope, requestHash, responseStatus: null, responseJson: null,
        createdAt: new Date(now).toISOString(), createdAtMs: now, updatedAtMs: now
      };
      records.push(record);
      orderWriteIdempotencyMemory.set(fallbackKey, record);
      const saveResult = await globalSaveDatabase?.(db);
      if (saveResult === false) throw new Error('Fallback idempotency claim was not saved.');
      return { kind: 'claimed' as const };
    };

    void (async () => {
      const sqlClaim = await claimOrderWriteIdempotency(requestKey, operationScope, requestHash);
      const claim = sqlClaim || await fallbackClaim();
      if (claim.kind === 'key_conflict') {
        return res.status(409).json({ error: 'This Idempotency-Key was already used for a different order request. Start a new attempt.' });
      }
      if (claim.kind === 'in_flight') {
        res.setHeader('Retry-After', '1');
        return res.status(425).json({ error: 'This order request is still processing. Retry the same attempt with the same Idempotency-Key.', retryable: true });
      }
      if (claim.kind === 'replay') {
        res.setHeader('Idempotency-Replayed', 'true');
        return res.status(claim.status).json(claim.response);
      }

      const originalJson = res.json.bind(res);
      let responseFinalized = false;
      (res as any).json = (responseBody: any) => {
        if (responseFinalized) return originalJson(responseBody);
        responseFinalized = true;
        const responseStatus = Number(res.statusCode) || 200;
        let storedResponse = responseBody;
        let storedStatus = responseStatus;
        try {
          const encoded = JSON.stringify(responseBody);
          if (encoded && encoded.length > ORDER_WRITE_IDEMPOTENCY_MAX_REPLAY_BYTES) {
            storedStatus = 409;
            storedResponse = { error: 'Order attempt completed; its response exceeded the replay storage limit. Refresh the order before continuing.', replayOutcomeUnavailable: true };
          }
        } catch {
          storedStatus = 409;
          storedResponse = { error: 'Order attempt completed; its response could not be replayed. Refresh the order before continuing.', replayOutcomeUnavailable: true };
        }
        const completion = sqlClaim
          ? completeOrderWriteIdempotency(requestKey, operationScope, requestHash, storedStatus, storedResponse)
          : (async () => {
              const record = orderWriteIdempotencyMemory.get(fallbackKey);
              if (!record) throw new Error('Fallback idempotency claim disappeared before completion.');
              record.responseStatus = storedStatus;
              record.responseJson = JSON.stringify(storedResponse);
              record.updatedAtMs = Date.now();
              await persistFallback(record);
            })();
        void completion.then(() => originalJson(responseBody)).catch(error => {
          console.error('[Order Idempotency] Could not persist completed response:', error);
          if (!res.headersSent) {
            res.status(503);
            return originalJson({ success: false, error: 'ORDER_IDEMPOTENCY_PERSISTENCE_FAILED', message: 'The order request may have completed. Refresh before retrying.', retryable: true });
          }
          return originalJson(responseBody);
        });
        return res;
      };
      next();
    })().catch(error => {
      console.error('[Order Idempotency] Request claim failed:', error);
      if (!res.headersSent) return res.status(503).json({ error: 'ORDER_IDEMPOTENCY_UNAVAILABLE', message: 'The order request was not started because retry protection is unavailable.', retryable: true });
    });
  };
  router.use(['/orders', '/admin/orders'], orderWriteIdempotencyMiddleware);
  router.get('/accounting/bank-details', requireRoles('ACCOUNTING', 'SALES_REPRESENTATIVE', 'SALES_HEAD', 'ADMIN', 'MAIN_ADMIN'), (req: Request, res: Response) => {
    const db = ensureCrmDataInitialized(getDatabase());
    return res.json({ bankDetails: db.accountingBankDetails || null });
  });

  router.put('/accounting/bank-details', requireRoles('ACCOUNTING'), (req: Request, res: Response) => {
    const db = ensureCrmDataInitialized(getDatabase());
    const input = req.body?.bankDetails || {};
    const fields = ['accountHolder', 'bankName', 'accountNumber', 'ifsc', 'bankAddress', 'branch', 'qrCodeUrl'] as const;
    const bankDetails: any = {};
    for (const field of fields) {
      const value = String(input[field] ?? '').trim();
      if (value.length > 500) {
        return res.status(400).json({ error: `${field} must be 500 characters or fewer.` });
      }
      bankDetails[field] = value;
    }

    if (!bankDetails.accountHolder || !bankDetails.bankName || !bankDetails.accountNumber || !bankDetails.ifsc || !bankDetails.branch || !bankDetails.bankAddress || !bankDetails.qrCodeUrl) {
      return res.status(400).json({ error: 'Complete all bank fields and upload the bank QR code before saving.' });
    }
    if (bankDetails.qrCodeUrl && !((bankDetails.qrCodeUrl.startsWith('/') && !bankDetails.qrCodeUrl.startsWith('//')) || /^https:\/\//i.test(bankDetails.qrCodeUrl))) {
      return res.status(400).json({ error: 'QR code must be an uploaded same-site or HTTPS image.' });
    }

    const user = (req as any).user || {};
    db.accountingBankDetails = {
      ...bankDetails,
      updatedAt: new Date().toISOString(),
      updatedBy: String(user.name || user.userId || 'Accounting').slice(0, 120),
    };
    saveDatabase(db);
    return res.json({ success: true, bankDetails: db.accountingBankDetails });
  });


  const vapidPublicKey = process.env.VAPID_PUBLIC_KEY || 'BEl62iUYgUivxIkv69yViEuiBIa-Ib9-SkvMeAtA3LFgDzkrxZJjSgSnfckjBJuBkr3qBUYIHBQFLXYPE5NjhYo';
  const vapidPrivateKey = process.env.VAPID_PRIVATE_KEY || 'A2m9s873h4b983hbf9837fb938f7b9837fb9387fb93';
  try {
    webpush.setVapidDetails('mailto:support@hoclighting.com', vapidPublicKey, vapidPrivateKey);
  } catch {
    // Ignore
  }

  const addUserNotification = (db: ExtendedDatabase, recipientId: string, recipientRole: any, title: string, message: string, options: Partial<AppNotificationRecord> = {}) => {
    if (!db.notifications) db.notifications = [];
    const eventKey = String(options.eventKey || '').trim();
    if (eventKey) {
      const existing = db.notifications.find((notification: any) => notification.eventKey === eventKey);
      if (existing) return existing;
    }
    const notification: AppNotificationRecord = {
      id: `notif-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
      recipientId,
      recipientRole,
      title,
      message,
      type: options.type || 'order',
      read: false,
      readBy: [],
      acknowledgedBy: [],
      createdAt: new Date().toISOString(),
      ...options
    };
    db.notifications.unshift(notification);
    db.notifications = db.notifications.slice(0, 5000);

    if (!notification.requiresAcknowledgement && db.pushSubscriptions && Array.isArray(db.pushSubscriptions)) {
      const targetRole = String(recipientRole || '').toUpperCase();
      const targetUserId = String(recipientId || '');
      const matchingSubs = db.pushSubscriptions.filter((sub: any) => {
        if (targetUserId && String(sub.userId) !== targetUserId) return false;
        if (targetRole && targetRole !== 'ALL' && String(sub.role || '').toUpperCase() !== targetRole) return false;
        return true;
      });
      matchingSubs.forEach(async (sub: any) => {
        try {
          const dashboardRoutes: Record<string, string> = {
            CUSTOMER: 'customer-dashboard', SALES_REPRESENTATIVE: 'rep-dashboard', SALES_REP: 'rep-dashboard',
            SALES_HEAD: 'sales-head-dashboard', ACCOUNTING: 'accounting-dashboard', PRODUCTION_TEAM: 'production-manager',
            STORE_KEEPER_WAREHOUSE: 'store-keeper', FACTORY_MANAGER: 'factory-manager', MAIN_ADMIN: 'admin', ADMIN: 'admin', SUPER_ADMIN: 'admin'
          };
          const roleKey = String(recipientRole || '').toUpperCase();
          const titleText = String(title || '').toLowerCase();
          const kind = String(options.type || 'order').toLowerCase();
          let category = 'other';
          if (roleKey === 'ACCOUNTING') {
            if (kind === 'pi' && options.enquiryId) category = 'inquiry_pi';
            else if (kind === 'pi' && options.masterOrderId) category = 'order_pi';
            else if (/stock\s*(journal|jv)|journal pending/.test(titleText)) category = 'stock_jv';
            else if (kind === 'billing' || /billing/.test(titleText)) category = 'billing';
          } else if (roleKey === 'CUSTOMER' || roleKey.startsWith('SALES_REP')) category = options.enquiryId ? 'inquiries' : 'orders';
          else if (roleKey === 'PRODUCTION_TEAM') category = (/qc|quality/.test(String(options.targetStage || '').toLowerCase()) || /qc|quality/.test(titleText)) ? 'production_qc' : (/material\s*(request|issue|issued)|stock check|ready stock/.test(titleText) || ['material_requested', 'material_issued'].includes(String(options.targetStage || '').toLowerCase()) ? 'production_material' : 'production_orders');
          else if (roleKey === 'STORE_KEEPER_WAREHOUSE') category = /issued|issue/.test(titleText) ? 'store_issued' : 'store_orders';
          else if (roleKey === 'FACTORY_MANAGER') category = /dispatch|delivery/.test(titleText) || ['dispatch', 'completed'].includes(String(options.targetStage || '').toLowerCase()) ? 'dispatch' : String(options.targetDivision || '').toLowerCase().includes('production') ? 'production_orders' : (kind === 'factory' ? 'factory_running' : 'factory_orders');
          const query = new URLSearchParams({ category });
          if (options.masterOrderId) query.set('orderId', String(options.masterOrderId));
          if (options.enquiryId) query.set('enquiryId', String(options.enquiryId));
          if (options.targetDepartment) query.set('targetDepartment', String(options.targetDepartment));
          if (options.targetStage) query.set('targetStage', String(options.targetStage));
          if (options.targetDivision) query.set('targetDivision', String(options.targetDivision));
          const metadata = { ...options, id: notification.id, title, message, type: kind, role: roleKey };
          await webpush.sendNotification(sub.subscription, JSON.stringify({
            title: title || 'HOC Lighting Notification',
            body: message || 'New update available',
            url: `/#notification/${dashboardRoutes[roleKey] || 'admin'}?${query.toString()}`,
            metadata,
            id: metadata.id
          }));
        } catch (err: any) {
          if (err?.statusCode === 404 || err?.statusCode === 410) {
            db.pushSubscriptions = db.pushSubscriptions.filter((s: any) => s.subscription?.endpoint !== sub.subscription.endpoint);
          }
        }
      });
    }
  };
  const addBlockingAlertNotifications = (db: ExtendedDatabase, alert: any, recipients: Array<{ id: string; role: string }>) => {
    const eventId = String(alert.eventId || alert.id || '');
    if (!eventId) return;
    for (const recipient of recipients) {
      const isAccounting = String(recipient.role || '').toUpperCase() === 'ACCOUNTING';
      const details = Array.isArray(alert.details) ? alert.details.filter((line: unknown) => isAccounting || !/quoted price|unit price|selling price|price\s*:/i.test(String(line))) : [];
      const changeRows = Array.isArray(alert.changeRows) ? alert.changeRows.map((row: any) => ({
        ...row,
        oldLine: row.oldLine && !isAccounting ? Object.fromEntries(Object.entries(row.oldLine).filter(([key]) => key !== 'price')) : row.oldLine,
        newLine: row.newLine && !isAccounting ? Object.fromEntries(Object.entries(row.newLine).filter(([key]) => key !== 'price')) : row.newLine
      })) : [];
      addUserNotification(db, String(recipient.id), recipient.role,
        String(alert.title || `Order review required · #${alert.orderId || alert.masterOrderId || ''}`),
        alert.eventType === 'ORDER_MODIFIED'
          ? `Edited by ${alert.updatedBy || 'Unknown'} (${alert.updatedByRole || recipient.role}). Review the changed order rows.`
          : String(alert.message || ''), {
          eventKey: `order-alert:${eventId}:${recipient.id}`,
          eventType: alert.eventType,
          eventId,
          alertId: String(alert.id || eventId),
          orderId: String(alert.orderId || alert.masterOrderId || ''),
          type: alert.eventType === 'ORDER_MODIFIED' ? 'modification' : 'cancellation',
          masterOrderId: String(alert.masterOrderId || alert.orderId || ''),
          customerShopName: alert.customerShopName,
          customerName: alert.customerName,
          details,
          changeRows,
          colorVariant: alert.colorVariant,
          requiresAcknowledgement: true,
          updatedBy: alert.updatedBy,
          updatedByRole: alert.updatedByRole,
          targetDepartment: alert.targetDepartment,
          targetStage: alert.targetStage,
          targetDivision: alert.targetDivision,
          read: false,
          readBy: [],
          acknowledgedBy: [],
          createdAt: String(alert.createdAt || new Date().toISOString())
        });
    }
  };
  const queueOrderForAccountingBilling = (db: ExtendedDatabase, order: any, reason: string) => {
    if (!order) return;
    const status = String(order.orderStatus || '').toLowerCase();
    if (status === 'cancelled' || order.isCancelled || order.billingStatus === 'BILLING_COMPLETED' || order.invoiceNumber) return;
    if (!db.notifications) db.notifications = [];

    const wasPending = order.billingStatus === 'BILLING_PENDING';
    order.billingStatus = 'BILLING_PENDING';
    if (wasPending) return;

    const orderId = String(order.masterOrderId || order.id);
    const customerLabel = order.customerShopName || order.customerName || 'Customer';
    const message = `Order #${orderId} for ${customerLabel} ${reason}. Billing is pending.`;
    for (const member of (db.members || []).filter((m: any) =>
      m.status !== 'inactive' && String(m.role || '').toUpperCase() === 'ACCOUNTING'
    )) {
      const alreadyNotified = db.notifications.some((notification: any) =>
        String(notification.recipientId) === String(member.id) &&
        String(notification.masterOrderId || '') === orderId &&
        notification.title === 'Billing and QC pending'
      );
      if (!alreadyNotified) {
        addUserNotification(db, String(member.id), member.role, 'Billing and QC pending', message, {
          type: 'billing', masterOrderId: orderId,
          customerShopName: order.customerShopName, customerName: order.customerName
        });
      }
    }
  };

  // Option B: consistent informational source metadata. Does not move the
  // order between PI / Factory stages or replace existing role notifications.
  const recordOrderEntryContext = (
    db: ExtendedDatabase, order: OrderRecord,
    source: 'INQUIRY_CONVERSION' | 'DIRECT_FACTORY' | 'WON',
    notifyOwner: boolean
  ) => {
    order.orderEntrySource = source;
    order.orderEntryAt = new Date().toISOString();
    const id = order.masterOrderId || order.id;
    const partyName = getOrderPartyDisplayName(order);
    const auditMessage = `Order #${id} entered via ${source.replace(/_/g, ' ')}; PI ${order.piRequired ? 'required' : 'not required'}; Customer ${order.customerShopName || order.customerName}; Assigned Rep ${order.salesRepName || 'unassigned'}. Existing factory routing policy remains unchanged.`;
    appendOrderAudit(order, 'ORDER_ENTRY_CONTEXT', 'Order Entry Source Recorded', auditMessage, 'System', 'MAIN_ADMIN',
      { entrySource: source, piRequired: Boolean(order.piRequired), factoryStage: order.factoryStage });
    // The original WON path already notifies its owner, Admin and Factory.
    // Avoid a second notice for the same logical WON decision.
    if (!notifyOwner) return;
    const recipients = new Map<string, string>([['member-admin-1', 'MAIN_ADMIN']]);
    if (order.salesRepId) recipients.set(String(order.salesRepId), 'SALES_REPRESENTATIVE');
    for (const member of (db.members || []).filter((m: any) => m.status !== 'inactive' && m.role === 'SALES_HEAD')) {
      recipients.set(String(member.id), 'SALES_HEAD');
    }
    for (const [userId, role] of recipients) {
      addUserNotification(db, userId, role, '📦 New Order Received!', `Order #${id} · ${partyName}`,
        { type: 'order', masterOrderId: id, customerShopName: order.customerShopName, customerName: order.customerName });
    }
  };

  const notifyFactoryPiApproved = (db: ExtendedDatabase, order: OrderRecord) => {
    const id = order.masterOrderId || order.id;
    const revision = String(order.currentApprovedPi?.id || order.piRevisions?.length || 'legacy');
    const message = `Order #${id}: Final PI approved (revision ${revision}). Factory routing and stage rules are unchanged.`;
    for (const member of (db.members || []).filter((m: any) => m.status !== 'inactive' && m.role === 'FACTORY_MANAGER')) {
      const alreadySent = (db.notifications || []).some((n: any) =>
        n.recipientId === member.id && n.title === 'Final PI approved (informational)' && n.message === message);
      if (!alreadySent) addUserNotification(db, String(member.id), member.role, 'Final PI approved (informational)',
        message, { type: 'pi', masterOrderId: id });
    }
  };
  // F13 Option B: flag a potentially stale commercial PI without changing
  // approval or customer-sharing semantics.
  const recommendPiReviewAfterChange = (db: ExtendedDatabase, order: OrderRecord, editor: string, beforeItems: string) => {
    if (beforeItems === JSON.stringify(order.items || [])) return;
    if (!(order.piFileUrl || (order.piRevisions || []).length > 0)) return;
    order.piReviewRecommendedAt = new Date().toISOString();
    order.piReviewReason = 'Order items were changed after a PI was prepared. Confirm that the current PI still matches the order.';
    const id = order.masterOrderId || order.id;
    appendOrderAudit(order, 'PI_REVIEW_RECOMMENDED', 'PI Review Recommended (Non-Blocking)',
      `Order #${id} items changed by ${editor}; review existing PI. PI approval and customer visibility were not changed.`,
      editor, 'MAIN_ADMIN');
    const recipients = new Map<string, string>();
    if (order.salesRepId) recipients.set(String(order.salesRepId), 'SALES_REPRESENTATIVE');
    for (const member of (db.members || []).filter((m: any) => m.status !== 'inactive' && m.role === 'ACCOUNTING')) {
      recipients.set(String(member.id), 'ACCOUNTING');
    }
    for (const [userId, role] of recipients) addUserNotification(db, userId, role,
      'PI review recommended after order edit', `Order #${id}: items changed by ${editor}; please check existing PI. This is an advisory, not an automatic rejection.`,
      { type: 'pi', masterOrderId: id });
  };
  const createAccountingOrderRevisionSnapshot = (order: any): string => JSON.stringify({
    items: order.items || [],
    orderStatus: order.orderStatus,
    factoryStage: order.factoryStage,
    cancellationStatus: order.cancellationStatus,
    rejectionStatus: order.rejectionStatus,
    customerId: order.customerId,
    customerName: order.customerName,
    customerShopName: order.customerShopName,
    customerMobile: order.customerMobile,
    customerCity: order.customerCity || order.city,
    customerAddress: order.customerAddress,
    factoryDivision: order.factoryDivision,
    totalDeliverableQty: order.totalDeliverableQty,
    totalOrderedQty: order.totalOrderedQty,
    acceptedQuantity: order.acceptedQuantity,
    toManufactureQty: order.toManufactureQty,
    deliveryTimeline: order.deliveryTimeline,
    emergencyProduction: order.emergencyProduction,
    factoryInstructions: order.factoryInstructions,
    shareInstructions: order.shareInstructions,
    piInstructions: order.piInstructions,
    notes: order.notes,
    orderType: order.orderType,
    piRequired: order.piRequired
  });

  // Return completed accounting work to its review queues after a material order change.
  // Original invoices and vouchers remain audit records, but are marked as needing review.
  const reopenAccountingReviewAfterOrderEdit = (
    db: ExtendedDatabase, order: OrderRecord, editor: string, previousOrderSnapshot: string,
    notifyAccounting = true
  ): boolean => {
    if (previousOrderSnapshot === createAccountingOrderRevisionSnapshot(order)) return false;
    const now = new Date().toISOString();
    const orderId = order.masterOrderId || order.id;
    const orderIdMatches = (record: any) => String(record.orderId || '') === String(order.id) ||
      String(record.masterOrderId || '') === String(orderId);
    const latestPostedJournal: any = (db.stockJvRecords || []).find((record: any) =>
      orderIdMatches(record) &&
      record.recordType !== 'FINISHED_STOCK_CHANGE' && record.recordType !== 'PCB_MOUNTING_USAGE' &&
      record.postedBy !== 'Store Keeper Pending' &&
      !['REVERSED', 'CANCELLED'].includes(String(record.status || '').toUpperCase())
    );
    const wasBillingComplete = order.billingStatus === 'BILLING_COMPLETED' || Boolean(String(order.invoiceNumber || '').trim());
    const wasStockJournalPosted = String(order.stockJournalStatus || '').toUpperCase() === 'POSTED' || Boolean(latestPostedJournal);
    if (!wasBillingComplete && !wasStockJournalPosted) return false;

    const noticeParts: string[] = [];
    if (wasBillingComplete) {
      const invoiceNumber = String(order.invoiceNumber || '').trim();
      const invoiceAmount = order.invoiceAmount ?? order.finalInvoiceAmount ?? order.billedAmount ?? order.totalAmount;
      if (!Array.isArray(order.billingHistory)) order.billingHistory = [];
      const priorInvoice: any = order.billingHistory.find((entry: any) =>
        String(entry.invoiceNumber || '').trim() === invoiceNumber &&
        Number(entry.invoiceAmount || 0) === Number(invoiceAmount || 0)
      );
      if (priorInvoice) {
        priorInvoice.orderRevisionReviewRequired = true;
        priorInvoice.orderRevisionReviewAt = now;
        priorInvoice.orderRevisionReviewBy = editor;
      } else if (invoiceNumber) {
        order.billingHistory.push({
          invoiceNumber,
          invoiceAmount,
          invoicePdfUrl: order.invoicePdfUrl,
          approvedPiReference: approvedPiReference(order),
          recordedAt: order.invoiceDate || now,
          actorId: undefined,
          orderRevisionReviewRequired: true,
          orderRevisionReviewAt: now,
          orderRevisionReviewBy: editor
        } as any);
      }
      order.billingStatus = 'BILLING_PENDING';
      (order as any).billingReviewRequired = true;
      (order as any).billingReviewRequiredAt = now;
      (order as any).billingReviewRequiredBy = editor;
      (order as any).billingReviewPreviousInvoiceNumber = invoiceNumber || undefined;
      (order as any).billingReviewPreviousAmount = Number(invoiceAmount) || undefined;
      (order as any).billingReviewReason = `Order changed by ${editor}; compare the updated order and invoice before completing billing.`;
      noticeParts.push(`Billing returned to pending from invoice #${invoiceNumber || 'not recorded'}`);
    }

    if (wasStockJournalPosted) {
      const voucherNumber = String(latestPostedJournal?.jvNumber || latestPostedJournal?.voucherNumber || order.lastJvNumber || 'Not recorded');
      const voucherDate = String(latestPostedJournal?.formattedDate || latestPostedJournal?.date || latestPostedJournal?.timestamp || (order as any).lastJvDate || 'Date not recorded');
      if (latestPostedJournal) {
        latestPostedJournal.orderRevisionReviewRequired = true;
        latestPostedJournal.orderRevisionReviewAt = now;
        latestPostedJournal.orderRevisionReviewBy = editor;
        latestPostedJournal.orderRevisionReviewReason = `Order changed by ${editor}; review voucher ${voucherNumber} dated ${voucherDate}.`;
        latestPostedJournal.status = 'REVERSAL_PENDING';
      }
      order.stockJournalStatus = 'PENDING';
      (order as any).stockJournalReviewRequired = true;
      (order as any).stockJournalReviewRequiredAt = now;
      (order as any).stockJournalReviewRequiredBy = editor;
      (order as any).stockJournalReviewVoucherNumber = voucherNumber;
      (order as any).stockJournalReviewVoucherDate = voucherDate;
      (order as any).stockJournalReviewReason = `Order changed by ${editor}; review voucher ${voucherNumber} dated ${voucherDate} and post the corrected journal.`;
      noticeParts.push(`Stock Journal returned to pending: voucher ${voucherNumber}, dated ${voucherDate}`);
    }

    const notice = `Order #${orderId} was changed by ${editor}. ${noticeParts.join('; ')}. Change the order and check the bill and voucher before processing.`;
    (order as any).accountingReviewNotice = notice;
    (order as any).accountingReviewRequiredAt = now;
    (order as any).accountingReviewRequiredBy = editor;
    appendOrderAudit(order, 'ACCOUNTING_REVIEW_REOPENED', 'Accounting Review Reopened After Order Edit',
      notice, editor, 'ACCOUNTING', { changedAt: now, reasons: noticeParts });
    if (notifyAccounting) {
      for (const member of (db.members || []).filter((candidate: any) =>
        candidate.status !== 'inactive' && String(candidate.role || '').toUpperCase() === 'ACCOUNTING')) {
        addUserNotification(db, String(member.id), member.role, 'Order returned to Accounting review', notice, {
          type: 'billing', masterOrderId: orderId,
          customerShopName: order.customerShopName, customerName: order.customerName
        });
      }
    }
    return true;
  };

  // Customer-request cancellation uses the same department/owner delivery
  // contract as the operational approval path, without notifying every user.
  const notifyCustomerRequestCancellation = (
    db: ExtendedDatabase, order: OrderRecord, previousStage: string,
    previousDivision: string, reason: string, adminNotes: string
  ) => {
    const stage = previousStage.toLowerCase();
    const division = previousDivision.toUpperCase();
    const activeRoles = new Set<string>();
    if (division === 'RAW_MATERIAL' ||
        ['material_skd', 'material_requested', 'material_request', 'material_pending', 'awaiting_store_issue', 'store_issue'].includes(stage) ||
        ['PENDING', 'REQUESTED', 'PARTIAL_ISSUED'].includes(String(order.materialStatus || '').toUpperCase())) activeRoles.add('STORE_KEEPER_WAREHOUSE');
    if (division === 'PRODUCTION_LINE' ||
        ['in_production', 'production', 'qc', 'qc_inspection', 'packing', 'packed', 'parcel_packed', 'dispatch'].includes(stage)) activeRoles.add('PRODUCTION_TEAM');
    if (String(order.stockJournalStatus || '').toUpperCase() === 'PENDING' ||
        String(order.billingStatus || '').toUpperCase() === 'BILLING_PENDING' ||
        (Boolean(order.piRequired) && ['PI_PENDING', 'PI_CREATED', 'PI_VERIFICATION_PENDING', 'PI_REVISION_REQUIRED'].includes(String(order.piStatus || '').toUpperCase())) ||
        ['billing', 'stock_journal', 'stock_general'].includes(stage)) activeRoles.add('ACCOUNTING');
    if (['new_order', 'order_confirmed'].includes(stage)) activeRoles.add('FACTORY_MANAGER');

    const roleNames: Record<string, string> = {
      FACTORY_MANAGER: 'Factory Operations',
      PRODUCTION_TEAM: 'Production Line',
      STORE_KEEPER_WAREHOUSE: 'Store / Raw Material',
      ACCOUNTING: 'Accounting (PI / Stock Journal / Billing)'
    };
    const users = new Map<string, string>();
    for (const member of db.members || []) {
      if (member.status !== 'inactive' && activeRoles.has(String(member.role || '').toUpperCase()) && member.id !== 'member-admin-1') {
        users.set(String(member.id), member.role);
      }
    }
    if (order.salesRepId) users.set(String(order.salesRepId), 'SALES_REPRESENTATIVE');
    if (users.size === 0) return;

    const id = order.masterOrderId || order.id;
    const customer = order.customerShopName || order.customerName || 'Customer';
    const details = [
      `Customer: ${customer}${order.customerName ? ` · ${order.customerName}` : ''}`,
      `Order items: ${(order.items || []).map((item: any) => `${item.productName || item.modelNumber || item.itemName || 'Item'} · ${item.quantity || 0} ${item.unit || 'pcs'}`).join('; ') || 'No item details recorded'}`,
      `Active departments at cancellation: ${Array.from(activeRoles).map(role => roleNames[role] || role).join(', ')}`,
      `Reason: ${reason || 'Cancellation approved by Admin'}`,
      `Admin note: ${adminNotes || 'Approved'}`,
      'This order is terminal. Do not produce, issue material, bill, dispatch, edit, or forward it.'
    ];
    if (!db.settings) db.settings = {} as any;
    if (!Array.isArray(db.settings.dashboardAlerts)) db.settings.dashboardAlerts = [];
    db.settings.dashboardAlerts.unshift({
      id: `alert-cancel-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
      eventId: `cancel-${crypto.randomUUID()}`,
      eventType: 'ORDER_CANCELLED',
      orderId: id, masterOrderId: id,
      customerShopName: customer, customerName: order.customerName || '',
      message: `Order #${id} for ${customer} was cancelled by Admin.`,
      details, division: 'BOTH',
      targetDepartment: Array.from(activeRoles).map(role => roleNames[role] || role).join(', '),
      activeDepartments: Array.from(activeRoles),
      targetStage: stage, targetDivision: division,
      recipientIds: Array.from(users.keys()),
      colorVariant: 'cancellation',
      createdAt: new Date().toISOString(), acknowledgedBy: []
    });
    for (const [recipientId, recipientRole] of users) {
      addUserNotification(db, recipientId, recipientRole, `Order cancelled · #${id}`, details.join('\n'), {
        type: 'cancellation', masterOrderId: id, customerShopName: customer,
        customerName: order.customerName || '', details,
        requiresAcknowledgement: false, colorVariant: 'cancellation',
        targetStage: stage, targetDivision: division
      });
    }
  };

  // Terminal-state check shared by order routes and alternate accounting/store URLs.
  const isTerminalCancelledOrder = (order: any): boolean => {
    if (!order) return false;
    const cancelled = (value: unknown) => ['cancelled', 'canceled', 'cancel', 'cancelled_order', 'canceled_order'].includes(String(value || '').trim().toLowerCase().replace(/[\s-]+/g, '_'));
    return cancelled(order.orderStatus) || cancelled(order.factoryStage) ||
      ['APPROVED', 'CANCELLED', 'CANCELED'].includes(String(order.cancellationStatus || '').trim().toUpperCase()) ||
      ['CANCELLED', 'CANCELED', 'CANCELLATION_APPROVED'].includes(String(order.approvalPendingStatus || '').trim().toUpperCase()) ||
      order.isCancelled === true || order.cancelled === true || order.canceled === true;
  };

  // Approved cancellations are terminal across every workflow mutation route.
  // Keep this guard ahead of individual order endpoints so stale UI actions or
  // older clients cannot advance a cancelled order after refresh.
  router.use('/orders/:id', (req: Request, res: Response, next: () => void) => {
    if (['GET', 'HEAD', 'OPTIONS'].includes(req.method.toUpperCase())) return next();
    // Admin-only archive/restore are metadata operations, not production actions.
    if (['/archive', '/restore'].some(suffix => req.path.endsWith(suffix)) &&
        ['MAIN_ADMIN', 'ADMIN'].includes(String((req as any).user?.role || '').toUpperCase())) return next();
    const requesterRole = String((req as any).user?.role || '').trim().toUpperCase();
    // Admin deletion is the one permitted mutation on a cancelled order. The
    // DELETE route below performs its own admin authorization and persists the
    // tombstone so MySQL hydration cannot resurrect the record.
    if (req.method.toUpperCase() === 'DELETE' && ['MAIN_ADMIN', 'ADMIN'].includes(requesterRole)) return next();
    const orderId = String(req.params.id || '');
    const db = ensureCrmDataInitialized(getDatabase());
    const order = (db.orders || []).find(o => o.id === orderId || o.masterOrderId === orderId);
    if (isTerminalCancelledOrder(order)) {
      return res.status(409).json({ error: 'This order is cancelled and cannot be processed further.' });
    }
    return next();
  });

  // Helper to extract client IP
  const getClientIp = (req: Request) => {
    const xForwarded = req.headers['x-forwarded-for'];
    if (typeof xForwarded === 'string') {
      return xForwarded.split(',')[0].trim();
    }
    return req.socket.remoteAddress || '127.0.0.1';
  };

  const deviceIdForSession = (req: Request) => {
    const deviceId = String(req.headers['x-hoc-device-id'] || '').trim();
    return /^[A-Za-z0-9_-]{8,120}$/.test(deviceId) ? deviceId : undefined;
  };

  const suggestionRoles: (MemberRole | 'customer' | 'admin')[] = [
    'SALES_REPRESENTATIVE', 'SALES_HEAD', 'FACTORY_MANAGER',
    'STORE_KEEPER_WAREHOUSE', 'PRODUCTION_TEAM', 'ACCOUNTING', 'customer'
  ];

  router.get('/crm/admin/order-item-suggestion-columns', requireRoles('MAIN_ADMIN', 'ADMIN'), async (_req: Request, res: Response) => {
    try { return res.json({ columns: await listOrderItemSuggestionColumns() }); }
    catch (error: any) { console.error('[Admin suggestion columns] Load failed:', error?.message || error); return res.status(503).json({ error: 'Suggestion columns are temporarily unavailable.' }); }
  });

  router.put('/crm/admin/order-item-suggestion-columns', requireRoles('MAIN_ADMIN', 'ADMIN'), async (req: Request, res: Response) => {
    try {
      const columns = await replaceOrderItemSuggestionColumns(Array.isArray(req.body?.columns) ? req.body.columns : []);
      return res.json({ success: true, columns });
    } catch (error: any) {
      const message = String(error?.message || '');
      if (/custom columns|needs a name|valid/i.test(message)) return res.status(400).json({ error: message });
      console.error('[Admin suggestion columns] Save failed:', error?.message || error);
      return res.status(503).json({ error: 'Suggestion columns could not be saved.' });
    }
  });

  router.get('/crm/admin/order-item-suggestion-types', requireRoles('MAIN_ADMIN', 'ADMIN'), async (_req: Request, res: Response) => {
    try { return res.json({ supplyTypes: await listOrderItemSuggestionCategories() }); }
    catch (error: any) { return res.status(500).json({ error: error?.message || 'Could not load supply types.' }); }
  });

  router.post('/crm/admin/order-item-suggestion-types', requireRoles('MAIN_ADMIN', 'ADMIN'), async (req: Request, res: Response) => {
    try { return res.json({ supplyTypes: await addOrderItemSuggestionCategory(req.body?.supplyType) }); }
    catch (error: any) { return res.status(400).json({ error: error?.message || 'Could not add supply type.' }); }
  });

  router.delete('/crm/admin/order-item-suggestion-types', requireRoles('MAIN_ADMIN', 'ADMIN'), async (req: Request, res: Response) => {
    try { return res.json({ supplyTypes: await deleteOrderItemSuggestionCategory(req.body?.supplyType) }); }
    catch (error: any) { return res.status(400).json({ error: error?.message || 'Could not delete supply type.' }); }
  });

  router.get('/crm/admin/order-item-suggestions', requireRoles('MAIN_ADMIN', 'ADMIN'), async (req: Request, res: Response) => {
    const supplyType = await resolveOrderItemSuggestionType(req.query.supplyType);
    if (!supplyType || supplyType === 'SKD') {
      return res.status(400).json({ error: `Choose a valid supply type (${ORDER_SUGGESTION_CATEGORIES.join(', ')}).` });
    }
    try {
      const suggestions = await listOrderItemSuggestions(supplyType);
      return res.json({ suggestions });
    } catch (error: any) {
      console.error('[Admin order item suggestions] Load failed:', error?.message || error);
      return res.status(503).json({ error: 'Suggestion list is temporarily unavailable.' });
    }
  });

  router.put('/crm/admin/order-item-suggestions', requireRoles('MAIN_ADMIN', 'ADMIN'), async (req: Request, res: Response) => {
    const supplyType = await resolveOrderItemSuggestionType(req.body?.supplyType);
    if (!supplyType || supplyType === 'SKD') {
      return res.status(400).json({ error: `Choose a valid supply type (${ORDER_SUGGESTION_CATEGORIES.join(', ')}).` });
    }
    if (!Array.isArray(req.body?.items) || req.body.items.length > 10000) {
      return res.status(400).json({ error: 'Upload a list containing at most 10,000 suggestions.' });
    }
    const user = (req as any).user || {};
    const items = req.body.items.map((item: any) => ({
      id: item?.id === undefined || item?.id === null || String(item.id).trim() === '' ? undefined : String(item.id).trim(),
      value: String(item?.value ?? '').normalize('NFKC').trim().replace(/\s+/g, ' '),
      taxPercentage: item?.taxPercentage,
      unit: item?.unit,
      parentHousingId: item?.parentHousingId,
      customFields: item?.customFields
    }));
    try {
      const result = await replaceOrderItemSuggestions(
        supplyType,
        items,
        String(user.name || user.identifier || user.userId || 'Admin')
      );
      await logAdminAuditAction(
        String(user.name || user.identifier || user.userId || 'Admin'),
        'REPLACE_ORDER_ITEM_SUGGESTIONS',
        'ORDER_ITEM_SUGGESTION_LIST',
        supplyType,
        result
      );
      return res.json({ success: true, ...result });
    } catch (error: any) {
      const message = String(error?.message || '');
      const validationError = /must be|duplicate|appears more than once|does not belong|at most|invalid|only Finish|valid suggestion division/i.test(message);
      if (validationError) return res.status(400).json({ error: message });
      console.error('[Admin order item suggestions] Replace failed:', error?.message || error);
      return res.status(503).json({ error: 'Suggestion list could not be updated. Please try again.' });
    }
  });

  router.put('/crm/admin/order-item-suggestions/rows', requireRoles('MAIN_ADMIN', 'ADMIN'), async (req: Request, res: Response) => {
    const user = (req as any).user || {};
    const actor = String(user.name || user.identifier || user.userId || 'Admin');
    try {
      const result = await updateOrderItemSuggestionRows(
        Array.isArray(req.body?.items) ? req.body.items : [],
        actor
      );
      await logAdminAuditAction(actor, 'UPDATE_ORDER_ITEM_SUGGESTION_ROWS', 'ORDER_ITEM_SUGGESTION_LIST', 'BULK_EDIT', result);
      return res.json({ success: true, ...result });
    } catch (error: any) {
      const message = String(error?.message || '');
      if (/between 1 and|whole numbers|configured supply types|2–255|Tax percentage|unique|duplicate|no longer exists|reload|blank|already belong|Parent Housing|not supported/i.test(message)) {
        return res.status(400).json({ error: message });
      }
      console.error('[Admin order item suggestions] Row update failed:', error?.message || error);
      return res.status(503).json({ error: 'Suggestion rows could not be updated. Reload and try again.' });
    }
  });

  router.delete('/crm/admin/order-item-suggestions/selected', requireRoles('MAIN_ADMIN', 'ADMIN'), async (req: Request, res: Response) => {
    const user = (req as any).user || {};
    const actor = String(user.name || user.identifier || user.userId || 'Admin');
    try {
      const result = await deleteOrderItemSuggestionRows(req.body?.ids);
      await logAdminAuditAction(actor, 'DELETE_ORDER_ITEM_SUGGESTIONS', 'ORDER_ITEM_SUGGESTION_LIST', 'SELECTED_ROWS', result);
      return res.json({ success: true, ...result });
    } catch (error: any) {
      const message = String(error?.message || '');
      if (/select between|unique whole numbers|no longer exist|list changed/i.test(message)) return res.status(400).json({ error: message });
      console.error('[Admin order item suggestions] Selected delete failed:', error?.message || error);
      return res.status(503).json({ error: 'Selected suggestions could not be deleted. Please reload and try again.' });
    }
  });

  router.post('/crm/admin/order-item-suggestions/clone', requireRoles('MAIN_ADMIN', 'ADMIN'), async (req: Request, res: Response) => {
    const user = (req as any).user || {};
    const actor = String(user.name || user.identifier || user.userId || 'Admin');
    try {
      const result = await cloneOrderItemSuggestionVariants(req.body?.ids, req.body?.sourceModel, req.body?.targetModel, actor);
      await logAdminAuditAction(actor, 'CLONE_ORDER_ITEM_SUGGESTIONS', 'ORDER_ITEM_SUGGESTION_LIST', String(req.body?.targetModel || '').slice(0, 255), result);
      return res.json({ success: true, ...result });
    } catch (error: any) {
      const message = String(error?.message || '');
      if (/select between|unique whole numbers|different new model|model numbers|begin with|invalid supply type|2–255 characters/i.test(message)) return res.status(400).json({ error: message });
      console.error('[Admin order item suggestions] Variant copy failed:', error?.message || error);
      return res.status(503).json({ error: 'Selected variants could not be copied. Please reload and try again.' });
    }
  });

  router.delete('/crm/admin/order-item-suggestions', requireRoles('MAIN_ADMIN', 'ADMIN'), async (req: Request, res: Response) => {
    const user = (req as any).user || {};
    const actor = String(user.name || user.identifier || user.userId || 'Admin');
    try {
      const result = await clearAllOrderItemSuggestions();
      await logAdminAuditAction(
        actor,
        'CLEAR_ALL_ORDER_ITEM_SUGGESTIONS',
        'ORDER_ITEM_SUGGESTION_LIST',
        'ALL_DIVISIONS',
        result
      );
      return res.json({ success: true, ...result });
    } catch (error: any) {
      console.error('[Admin order item suggestions] Clear all failed:', error?.message || error);
      return res.status(503).json({ error: 'Suggestion lists could not be cleared. Please try again.' });
    }
  });

  router.get('/crm/order-item-suggestion-types', requireRoles(...suggestionRoles), async (_req: Request, res: Response) => {
    try { return res.json({ supplyTypes: await listOrderItemSuggestionCategories() }); }
    catch (error: any) { return res.status(500).json({ error: error?.message || 'Could not load supply types.' }); }
  });

  // Shared, supply-type-specific autocomplete for custom order line descriptions.
  router.get('/crm/order-item-suggestions', requireRoles(...suggestionRoles), async (req: Request, res: Response) => {
    const supplyType = await resolveOrderItemSuggestionType(req.query.supplyType);
    const query = String(req.query.q || '').trim();
    if (!supplyType) return res.status(400).json({ error: 'Choose a valid supply type.' });
    if (query.length < 2) return res.json({ suggestions: [] });
    try {
      const suggestions = await searchOrderItemSuggestions(supplyType, query);
      return res.json({ suggestions });
    } catch (error: any) {
      console.error('[Order item suggestions] Search failed:', error?.message || error);
      return res.status(503).json({ error: 'Suggestions are temporarily unavailable.' });
    }
  });

  router.post('/crm/order-item-suggestions', requireRoles(...suggestionRoles), async (req: Request, res: Response) => {
    const rawEntries = Array.isArray(req.body?.items)
      ? req.body.items.slice(0, 50)
      : [{ supplyType: req.body?.supplyType, value: req.body?.value, taxPercentage: req.body?.taxPercentage, unit: req.body?.unit }];
    const source = req.body?.source === 'order' ? 'order' : 'manual';
    const items = await Promise.all(rawEntries.map(async (item: any) => ({
      supplyType: await resolveOrderItemSuggestionType(item?.supplyType),
      value: String(item?.value ?? '').trim(),
      taxPercentage: item?.taxPercentage,
      unit: item?.unit === undefined ? undefined : normalizeOrderUnit(item?.unit, '')
    })));
    if (items.some((item: any) => !item.supplyType || item.value.length > 255 || (source === 'manual' && (![5, 18].includes(Number(item.taxPercentage)) || !item.unit)))) {
      return res.status(400).json({ error: 'Each suggestion needs a valid supply type and must be 255 characters or fewer.' });
    }
    const user = (req as any).user || {};
    try {
      const result = await saveOrderItemSuggestions(items, source, String(user.name || user.identifier || user.userId || ''));
      return res.json({ success: true, ...result });
    } catch (error: any) {
      console.error('[Order item suggestions] Save failed:', error?.message || error);
      return res.status(503).json({ error: 'Suggestion could not be saved. Please try again.' });
    }
  });

  // ==========================================
  // 1. SALES REPRESENTATIVES & REFERENCE ID
  // ==========================================

  // Public: Validate Reference ID (Sales Rep mobile number)
  router.get('/sales-reps/validate-ref/:refId', (req: Request, res: Response) => {
    const db = ensureCrmDataInitialized(getDatabase());
    const rawRef = req.params.refId || '';
    const cleanRef = normalizeMobile(rawRef);

    if (!cleanRef || cleanRef.length < 10) {
      return res.status(400).json({ 
        valid: false, 
        error: 'Reference ID must be a valid 10-digit Sales Representative mobile number.' 
      });
    }

    const rep = db.salesReps.find(r =>
      r.status === 'active' && normalizeMobile(r.mobile) === cleanRef
    );

    if (!rep) {
      return res.status(404).json({ 
        valid: false, 
        error: 'No active Sales Representative found with this Reference ID (Mobile). Please verify with your seller.' 
      });
    }

    return res.json({
      valid: true,
      rep: {
        id: rep.id,
        name: rep.name,
        employeeId: rep.employeeId,
        mobile: rep.mobile,
        whatsappNumber: rep.whatsappNumber,
        city: rep.city
      }
    });
  });

  // Get active sales reps (public list for reference directory / validation)
  router.get('/sales-reps', (req: Request, res: Response) => {
    const db = ensureCrmDataInitialized(getDatabase());
    const includeInactive = req.query.all === 'true' || req.query.forAdmin === 'true';
    const forAdmin = req.query.forAdmin === 'true';
    const reps = includeInactive 
      ? db.salesReps 
      : db.salesReps.filter(r => r.status === 'active');
    
    const authUser = (req as any).user;
    const authRole = String(authUser?.role || '').toUpperCase();
    const isAdmin = authRole === 'MAIN_ADMIN' || authRole === 'ADMIN';

    // Return sanitized reps (excluding password hashes, exclude plainPassword for public/unauthenticated callers)
    const sanitized = reps.map(r => {
      const member = findMemberForSalesRep(db, r);
      const repIdentifiers = new Set([
        r.id,
        `member-${r.id}`,
        r.employeeId,
        member?.id,
        member?.memberId
      ].map(value => String(value || '').trim().toLowerCase().replace(/^member-/, '')).filter(Boolean));
      const repMobile = normalizeMobile(String(member?.mobile || r.mobile || ''));
      const assignedCustomerCount = forAdmin && isAdmin
        ? (db.customers || []).filter((customer: any) => {
            const assignedId = String(customer.assignedSalesRepId || '').trim().toLowerCase().replace(/^member-/, '');
            const assignmentMobiles = [
              customer.assignedSalesRepId,
              customer.assignedSalesRepMobile,
              customer.referenceId
            ].map((value: unknown) => normalizeMobile(String(value || '')));
            return repIdentifiers.has(assignedId) || Boolean(repMobile && assignmentMobiles.includes(repMobile));
          }).length
        : undefined;
      return ({
        id: r.id,
        salesHeadId: r.salesHeadId,
        name: member?.name || r.name,
        employeeId: member?.memberId || r.employeeId,
        mobile: member?.mobile || r.mobile,
        whatsappNumber: r.whatsappNumber,
        email: member?.email || r.email,
        city: r.city,
        status: member?.status || r.status,
        monthlyTarget: member?.monthlyTarget ?? r.monthlyTarget ?? 30,
        monthlyInquiryTarget: member?.monthlyInquiryTarget ?? r.monthlyInquiryTarget ?? 50,
        monthlyOrderTarget: member?.monthlyOrderTarget ?? r.monthlyOrderTarget ?? 20,
        monthlyAmountTarget: member?.monthlyAmountTarget ?? r.monthlyAmountTarget ?? 500000,
        ...(forAdmin && isAdmin ? { assignedCustomerCount } : {}),
        role: member?.role === 'SALES_HEAD' ? 'SALES_HEAD' : 'SALES_REPRESENTATIVE',
        canPlaceCustomOrder: member?.canPlaceCustomOrder ?? r.canPlaceCustomOrder ?? true,
        canPlaceDirectFactoryOrder: member?.canPlaceDirectFactoryOrder ?? r.canPlaceDirectFactoryOrder ?? false,
        canViewAccountingData: member?.canViewAccountingData ?? r.canViewAccountingData ?? false,
        createdAt: r.createdAt,
      });
    });
    return res.json(sanitized);
  });

  // Dedicated Server-Authorized Password Reveal for Sales Representative (MAIN_ADMIN / ADMIN Only)
  router.get('/sales-reps/:id/reveal-password', requireRoles('MAIN_ADMIN', 'ADMIN'), (req: Request, res: Response) => {
    const db = ensureCrmDataInitialized(getDatabase());
    const { id } = req.params;
    const authUser = (req as any).user;

    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');

    const result = getRevealedPassword(db, { id, role: 'SALES_REPRESENTATIVE' });

    logAudit(
      db,
      authUser?.name || 'Administrator',
      'super_admin',
      'SECURITY_AUDIT',
      `Admin revealed password for sales representative ${id} (Available: ${result.isAvailable})`,
      getClientIp(req)
    );
    saveDatabase(db);

    return res.json({
      success: true,
      isAvailable: result.isAvailable,
      password: result.password,
      message: result.message,
      version: result.version,
      updatedAt: result.updatedAt
    });
  });

  // Admin: Create Sales Representative
  router.post('/sales-reps', requireRoles('MAIN_ADMIN', 'ADMIN'), (req: Request, res: Response) => {
    const db = ensureCrmDataInitialized(getDatabase());
    const { 
      name, 
      employeeId, 
      mobile, 
      whatsappNumber, 
      email, 
      city, 
      status, 
      password, 
      monthlyTarget,
      monthlyVisitTarget,
      monthlyInquiryTarget,
      monthlyOrderTarget,
      monthlyAmountTarget,
      photoUrl,
      avatarUrl,
      canPlaceDirectFactoryOrder,
      canPlaceCustomOrder,
      canEditOrders
    } = req.body;

    if (!name || !employeeId || !mobile || !whatsappNumber || !email) {
      return res.status(400).json({ error: 'Name, Employee ID, Mobile, WhatsApp and Email are mandatory.' });
    }

    const cleanMobile = normalizeMobile(mobile);
    const existingMobile = db.salesReps.find(r => normalizeMobile(r.mobile) === cleanMobile);
    if (existingMobile) {
      return res.status(400).json({ error: 'A Sales Representative with this Mobile Number (Reference ID) already exists.' });
    }

    const cleanEmpId = String(employeeId).trim().toUpperCase();
    const existingEmp = db.salesReps.find(r => r.employeeId.toUpperCase() === cleanEmpId);
    if (existingEmp) {
      return res.status(400).json({ error: 'A Sales Representative with this Employee ID already exists.' });
    }

    const cleanWhatsApp = String(whatsappNumber).replace(/[^0-9]/g, '');
    const finalWhatsApp = cleanWhatsApp.startsWith('91') ? cleanWhatsApp : `91${cleanWhatsApp}`;

    const rawPassword = String(password || '').trim() || generateOtp(8);
    const newHash = hashPassword(rawPassword);
    const encryptedPass = encryptPasswordForReveal(rawPassword);
    const nowIso = new Date().toISOString();

    const newRep: any = {
      id: `rep-${Date.now()}`,
      name: String(name).trim(),
      employeeId: cleanEmpId,
      mobile: cleanMobile,
      whatsappNumber: finalWhatsApp,
      email: String(email).trim().toLowerCase(),
      city: String(city || 'Surat').trim(),
      status: status === 'inactive' ? 'inactive' : 'active',
      passwordHash: newHash,
      encryptedPassword: encryptedPass,
      passwordVersion: 1,
      passwordUpdatedAt: nowIso,
      monthlyTarget: Number(monthlyTarget) || 30,
      monthlyVisitTarget: Number(monthlyVisitTarget) || 0,
      monthlyInquiryTarget: Number(monthlyInquiryTarget) || 50,
      monthlyOrderTarget: Number(monthlyOrderTarget) || 20,
      monthlyAmountTarget: Number(monthlyAmountTarget) || 500000,
      photoUrl: photoUrl ? String(photoUrl).trim() : undefined,
      avatarUrl: avatarUrl ? String(avatarUrl).trim() : undefined,
      canPlaceDirectFactoryOrder: Boolean(canPlaceDirectFactoryOrder),
      canPlaceCustomOrder: Boolean(canPlaceCustomOrder),
      canEditOrders: Boolean(canEditOrders),
      createdAt: nowIso
    };

    db.salesReps.push(newRep);

    // Sync to db.members too!
    if (!db.members) db.members = [];
    const newMember: any = {
      id: `member-${newRep.id}`,
      memberId: cleanMobile,
      name: newRep.name,
      role: 'SALES_REPRESENTATIVE',
      mobile: cleanMobile,
      email: newRep.email,
      department: 'Sales & Business Development',
      status: newRep.status,
      passwordHash: newHash,
      encryptedPassword: encryptedPass,
      passwordVersion: 1,
      passwordUpdatedAt: nowIso,
      photoUrl: newRep.photoUrl,
      avatarUrl: newRep.avatarUrl,
      canPlaceDirectFactoryOrder: newRep.canPlaceDirectFactoryOrder,
      canPlaceCustomOrder: newRep.canPlaceCustomOrder,
      canEditOrders: newRep.canEditOrders,
      createdAt: nowIso,
      monthlyTarget: newRep.monthlyTarget,
      monthlyVisitTarget: newRep.monthlyVisitTarget,
      monthlyInquiryTarget: newRep.monthlyInquiryTarget,
      monthlyOrderTarget: newRep.monthlyOrderTarget,
      monthlyAmountTarget: newRep.monthlyAmountTarget
    };
    db.members.push(newMember);

    logAudit(db, 'Admin', 'super_admin', 'ADMIN_ACTION', `Created Sales Representative: ${newRep.name} (${newRep.employeeId}) with Reference ID ${newRep.mobile}`, getClientIp(req));
    saveDatabase(db);

    const { passwordHash: _, plainPassword: __, ...safeRep } = newRep;
    return res.status(201).json({ success: true, rep: safeRep });
  });

  // Admin: Update Sales Representative
  router.put('/sales-reps/:id', requireRoles('MAIN_ADMIN', 'ADMIN'), async (req: Request, res: Response) => {
    const db = ensureCrmDataInitialized(getDatabase());
    const { id } = req.params;
    const index = db.salesReps.findIndex(r => r.id === id);

    if (index === -1) {
      return res.status(404).json({ error: 'Sales Representative not found.' });
    }

    const rep = db.salesReps[index];
    const linkedMember = findMemberForSalesRep(db, rep);
    const { 
      name, 
      employeeId, 
      mobile, 
      whatsappNumber, 
      email, 
      city, 
      status, 
      password, 
      monthlyTarget,
      monthlyVisitTarget,
      monthlyInquiryTarget,
      monthlyOrderTarget,
      monthlyAmountTarget,
      canPlaceDirectFactoryOrder,
      canPlaceCustomOrder,
      canEditOrders
    } = req.body;

    let oldMobile = rep.mobile;
    if (mobile) {
      const cleanMobile = normalizeMobile(mobile);
      if (cleanMobile.length !== 10) {
        return res.status(400).json({ error: 'Sales Representative mobile must be a valid 10-digit number.' });
      }
      const duplicate = db.salesReps.find(r => r.id !== id && normalizeMobile(r.mobile) === cleanMobile);
      if (duplicate) {
        return res.status(400).json({ error: 'Mobile number is already used by another Sales Representative.' });
      }
      rep.mobile = cleanMobile;
      rep.employeeId = cleanMobile;
      await revokeAllSessionsForAccount(db, { id: rep.id, role: 'SALES_REPRESENTATIVE', mobile: cleanMobile });
    }

    if (name) rep.name = String(name).trim();
    if (whatsappNumber) {
      const clean = String(whatsappNumber).replace(/[^0-9]/g, '');
      rep.whatsappNumber = clean.startsWith('91') ? clean : `91${clean}`;
    }
    if (email) rep.email = String(email).trim().toLowerCase();
    if (city) rep.city = String(city).trim();
    if (status) rep.status = status;
    if (monthlyTarget !== undefined) rep.monthlyTarget = Number(monthlyTarget);
    if (monthlyVisitTarget !== undefined) rep.monthlyVisitTarget = Number(monthlyVisitTarget);
    if (monthlyInquiryTarget !== undefined) rep.monthlyInquiryTarget = Number(monthlyInquiryTarget);
    if (monthlyOrderTarget !== undefined) rep.monthlyOrderTarget = Number(monthlyOrderTarget);
    if (monthlyAmountTarget !== undefined) rep.monthlyAmountTarget = Number(monthlyAmountTarget);
    if (req.body.photoUrl !== undefined) rep.photoUrl = req.body.photoUrl ? String(req.body.photoUrl).trim() : undefined;
    if (req.body.avatarUrl !== undefined) rep.avatarUrl = req.body.avatarUrl ? String(req.body.avatarUrl).trim() : undefined;
    if (canPlaceDirectFactoryOrder !== undefined) rep.canPlaceDirectFactoryOrder = Boolean(canPlaceDirectFactoryOrder);
    if (canPlaceCustomOrder !== undefined) rep.canPlaceCustomOrder = Boolean(canPlaceCustomOrder);
    if (canEditOrders !== undefined) rep.canEditOrders = Boolean(canEditOrders);
    if (password && String(password).trim()) {
      const cleanPass = String(password).trim();
      applyCredentialUpdate(db, {
        id: rep.id,
        role: 'SALES_REPRESENTATIVE',
        memberId: rep.employeeId,
        mobile: rep.mobile,
        email: rep.email,
        newPassword: cleanPass
      });
      await revokeAllSessionsForAccount(db, {
        id: rep.id,
        role: 'SALES_REPRESENTATIVE',
        memberId: rep.employeeId,
        mobile: rep.mobile,
        email: rep.email
      });
    }

    db.salesReps[index] = rep;

    // Sync to db.members too!
    const member = linkedMember;
    if (member) {
      if (name) member.name = rep.name;
      if (mobile) {
        member.mobile = rep.mobile;
        member.memberId = rep.mobile;
      }
      if (email) member.email = rep.email;
      if (status) member.status = rep.status;
      if (rep.photoUrl !== undefined) member.photoUrl = rep.photoUrl;
      if (rep.avatarUrl !== undefined) member.avatarUrl = rep.avatarUrl;
      if (rep.canPlaceDirectFactoryOrder !== undefined) member.canPlaceDirectFactoryOrder = rep.canPlaceDirectFactoryOrder;
      if (rep.canPlaceCustomOrder !== undefined) member.canPlaceCustomOrder = rep.canPlaceCustomOrder;
      if (rep.canEditOrders !== undefined) member.canEditOrders = rep.canEditOrders;
      // Sync target fields
      const anyMember = member as any;
      anyMember.monthlyTarget = rep.monthlyTarget;
      anyMember.monthlyVisitTarget = rep.monthlyVisitTarget;
      anyMember.monthlyInquiryTarget = rep.monthlyInquiryTarget;
      anyMember.monthlyOrderTarget = rep.monthlyOrderTarget;
      anyMember.monthlyAmountTarget = rep.monthlyAmountTarget;
    }

    // Comprehensive auto-sync across all assigned customers, orders, and references
    syncSalesRepFullReferences(db, rep, oldMobile);

    // If deactivated, invalidate all active sessions for this rep immediately across all devices
    if (rep.status === 'inactive') {
      await revokeAllSessionsForAccount(db, {
        id: rep.id,
        role: 'SALES_REPRESENTATIVE',
        memberId: rep.employeeId,
        mobile: rep.mobile
      });
    }

    logAudit(db, 'Admin', 'super_admin', 'ADMIN_ACTION', `Updated Sales Representative: ${rep.name} (${rep.employeeId})`, getClientIp(req));
    saveDatabase(db);

    return res.json({ success: true, rep });
  });

  // Admin: Reset / Update Sales Rep Password
  router.put('/sales-reps/:id/password', requireRoles('MAIN_ADMIN', 'ADMIN'), async (req: Request, res: Response) => {
    const db = ensureCrmDataInitialized(getDatabase());
    const { id } = req.params;
    const { newPassword } = req.body;

    if (!newPassword || String(newPassword).trim().length < 4) {
      return res.status(400).json({ error: 'Password must be at least 4 characters.' });
    }

    const rep = db.salesReps.find(r => r.id === id);
    if (!rep) {
      return res.status(404).json({ error: 'Sales Representative not found.' });
    }

    const trimmedPass = String(newPassword).trim();
    applyCredentialUpdate(db, {
      id: rep.id,
      role: 'SALES_REPRESENTATIVE',
      memberId: rep.employeeId,
      mobile: rep.mobile,
      email: rep.email,
      newPassword: trimmedPass
    });
    await revokeAllSessionsForAccount(db, {
      id: rep.id,
      role: 'SALES_REPRESENTATIVE',
      memberId: rep.employeeId,
      mobile: rep.mobile,
      email: rep.email
    });
    
    logAudit(db, 'Admin', 'super_admin', 'ADMIN_ACTION', `Admin reset password for Sales Representative: ${rep.name} (${rep.employeeId})`, getClientIp(req));
    saveDatabase(db);

    return res.json({ success: true, message: `Password for ${rep.name} updated successfully.` });
  });

  // Admin: Delete Sales Representative
  router.delete('/sales-reps/:id', requireRoles('MAIN_ADMIN', 'ADMIN'), async (req: Request, res: Response) => {
    const db = ensureCrmDataInitialized(getDatabase());
    const { id } = req.params;
    const target = db.salesReps.find(r => r.id === id);

    if (!target) {
      return res.status(404).json({ error: 'Sales Representative not found.' });
    }

    // Keep customer history intact: assigned reps are deactivated, and their
    // linked staff login is deactivated with them.
    const assignedCustomers = db.customers.filter(c => c.assignedSalesRepId === id);
    const linkedMember = findMemberForSalesRep(db, target);
    if (assignedCustomers.length > 0) {
      target.status = 'inactive';
      if (linkedMember) linkedMember.status = 'inactive';
      await revokeMatchingSessions(session => Boolean(session.userId === id || session.userId === linkedMember?.id || session.identifier === target.mobile));
      logAudit(db, 'Admin', 'super_admin', 'ADMIN_ACTION', `Deactivated Sales Representative: ${target.name} (${assignedCustomers.length} customers assigned)`, getClientIp(req));
      saveDatabase(db);
      return res.json({ 
        success: true, 
        message: `Sales Representative has ${assignedCustomers.length} assigned customers, so status was set to inactive to preserve customer history.` 
      });
    }

    db.salesReps = db.salesReps.filter(r => r.id !== id);
    db.deletedSalesRepIds = addDeletedRecordIds(db.deletedSalesRepIds, [target.id]);
    if (linkedMember) {
      db.members = db.members.filter((member: any) => member.id !== linkedMember.id);
      db.deletedMemberIds = addDeletedRecordIds(db.deletedMemberIds, [linkedMember.id]);
    }
    await revokeMatchingSessions(session => Boolean(session.userId === id || session.userId === linkedMember?.id || session.identifier === target.mobile));
    logAudit(db, 'Admin', 'super_admin', 'ADMIN_ACTION', `Deleted Sales Representative: ${target.name}`, getClientIp(req));
    saveDatabase(db);

    return res.json({ success: true, message: 'Sales Representative removed successfully.' });
  });

  // ==========================================
  // 2. OTP SYSTEM (SMS / WhatsApp / Email)
  // ==========================================

  router.post('/otp/send', (req: Request, res: Response) => {
    const db = ensureCrmDataInitialized(getDatabase());
    const { identifier, type = 'registration', channel = 'whatsapp' } = req.body;

    if (!identifier) {
      return res.status(400).json({ error: 'Mobile number or email identifier is required.' });
    }

    const cleanDigits = String(identifier).replace(/[^0-9]/g, '');
    const isMobile = cleanDigits.length >= 10;
    const otpCode = generateOtp(6);
    const expiresAt = Date.now() + 10 * 60 * 1000; // 10 minutes

    const otpEntry: OtpLogRecord = {
      id: `otp-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      identifier: String(identifier).trim(),
      type,
      code: otpCode,
      channel: channel as any,
      expiresAt,
      verified: false,
      createdAt: new Date().toISOString()
    };

    db.otpLogs.unshift(otpEntry);
    if (db.otpLogs.length > 1000) db.otpLogs = db.otpLogs.slice(0, 1000);
    saveDatabase(db);

    const masked = isMobile && cleanDigits.length >= 10
      ? `+91 ${cleanDigits.slice(-10, -5)}••••${cleanDigits.slice(-2)}`
      : identifier;

    let targetPhone = cleanDigits.startsWith('91') ? cleanDigits : `91${cleanDigits.slice(-10)}`;
    const msg = encodeURIComponent(
      `🔐 *LACTO ENTERPRISE & HOC LIGHTING*\n` +
      `----------------------------------------\n` +
      `Your 6-Digit Verification OTP is: *${otpCode}*\n\n` +
      `Purpose: ${type.toUpperCase().replace('_', ' ')}\n` +
      `⏱️ Valid for 10 minutes.\n` +
      `⚠️ Please do not share this OTP with anyone.`
    );
    const whatsappUrl = `https://wa.me/${targetPhone}?text=${msg}`;

    return res.json({
      success: true,
      maskedIdentifier: masked,
      channel,
      whatsappUrl,
      expiresInMinutes: 10,
      message: `OTP sent successfully via ${channel.toUpperCase()} to ${masked}.`
    });
  });

  router.post('/otp/verify', (req: Request, res: Response) => {
    const db = ensureCrmDataInitialized(getDatabase());
    const { identifier, code, type } = req.body;

    if (!identifier || !code) {
      return res.status(400).json({ error: 'Identifier and OTP code are required.' });
    }

    const cleanInputCode = String(code).trim();
    const cleanId = String(identifier).trim();
    const cleanDigits = cleanId.replace(/[^0-9]/g, '').slice(-10);

    const activeOtp = db.otpLogs.find(o =>
      !o.verified && 
      Date.now() <= o.expiresAt && 
      (o.identifier === cleanId || (cleanDigits && o.identifier.includes(cleanDigits))) &&
      (!type || o.type === type) &&
      o.code === cleanInputCode
    );

    if (!activeOtp) {
      return res.status(400).json({ error: 'Invalid or expired OTP code. Please verify the code or request a new one.' });
    }

    activeOtp.verified = true;
    saveDatabase(db);

    return res.json({ success: true, message: 'OTP verified successfully.' });
  });

  // ==========================================
  // 3. CUSTOMER REGISTRATION WITH REFERENCE ID
  // ==========================================

  router.post('/auth/customer/register', (req: Request, res: Response) => {
    const db = ensureCrmDataInitialized(getDatabase());
    const {
      fullName,
      shopName,
      mobile,
      email,
      address,
      area,
      city,
      state,
      pincode,
      gstNumber,
      businessType,
      username,
      password,
      confirmPassword,
      referenceId
    } = req.body;

    // 1. Mandatory Fields Validation
    if (!fullName || !shopName || !mobile || !email || !address || !area || !city || !state || !pincode || !username || !password || !referenceId) {
      return res.status(400).json({ error: 'All mandatory customer fields, including Shop Name, Complete Address, Username, Password, and Reference ID are required.' });
    }

    if (password !== confirmPassword) {
      return res.status(400).json({ error: 'Password and Confirm Password do not match.' });
    }

    if (password.length < 6) {
      return res.status(400).json({ error: 'Password must be at least 6 characters long.' });
    }

    // 2. Validate Reference ID against Sales Representatives
    const cleanRef = normalizeMobile(referenceId);
    const assignedRep = db.salesReps.find(r => r.status === 'active' && normalizeMobile(r.mobile) === cleanRef);

    if (!assignedRep) {
      return res.status(400).json({ 
        error: 'Invalid Reference ID! A customer account CANNOT be created without a valid active Sales Representative mobile number. Please check with your seller.' 
      });
    }

    const cleanMobile = normalizeMobile(mobile);
    const cleanEmail = String(email).trim().toLowerCase();
    const cleanUsername = String(username).trim().toLowerCase();

    // 3. Uniqueness Check
    if (db.customers.some(c => normalizeMobile(c.mobile) === cleanMobile)) {
      return res.status(400).json({ error: 'An account with this Mobile Number already exists. Please log in or use Forgot Password.' });
    }
    if (db.customers.some(c => c.email.toLowerCase() === cleanEmail)) {
      return res.status(400).json({ error: 'An account with this Email Address already exists.' });
    }
    if (db.customers.some(c => c.username.toLowerCase() === cleanUsername)) {
      return res.status(400).json({ error: 'This Username is already taken. Please choose another username.' });
    }

    // 4. Create Customer Record (Pending OTP verification)
    const newCustomer: Customer = {
      id: `cust-${Date.now()}`,
      fullName: String(fullName).trim(),
      shopName: String(shopName).trim(),
      mobile: cleanMobile,
      email: cleanEmail,
      address: String(address).trim(),
      area: String(area).trim(),
      city: String(city).trim(),
      state: String(state).trim(),
      pincode: String(pincode).trim(),
      gstNumber: gstNumber ? String(gstNumber).trim().toUpperCase() : undefined,
      businessType: businessType ? String(businessType).trim() : 'B2B Retailer / Dealer',
      username: cleanUsername,
      passwordHash: hashPassword(password),
      referenceId: assignedRep.mobile,
      assignedSalesRepId: assignedRep.id,
      assignedSalesRepName: assignedRep.name,
      assignedSalesRepMobile: assignedRep.mobile,
      assignedSalesRepWhatsApp: assignedRep.whatsappNumber,
      isVerified: false, // Must verify OTP to activate!
      status: 'active',
      photoUrl: req.body.photoUrl ? String(req.body.photoUrl).trim() : undefined,
      shopLogoUrl: req.body.shopLogoUrl ? String(req.body.shopLogoUrl).trim() : (req.body.photoUrl ? String(req.body.photoUrl).trim() : undefined),
      avatarUrl: req.body.avatarUrl ? String(req.body.avatarUrl).trim() : undefined,
      createdAt: new Date().toISOString()
    };

    db.customers.push(newCustomer);

    // 5. Generate Registration OTP
    const otpCode = generateOtp(6);
    const otpEntry: OtpLogRecord = {
      id: `otp-${Date.now()}`,
      identifier: cleanMobile,
      type: 'registration',
      code: otpCode,
      channel: 'whatsapp',
      expiresAt: Date.now() + 10 * 60 * 1000,
      verified: false,
      createdAt: new Date().toISOString()
    };
    db.otpLogs.unshift(otpEntry);

    logAudit(db, newCustomer.username, 'customer', 'CUSTOMER_REGISTRATION', `Customer registered: ${newCustomer.fullName} (${newCustomer.shopName}) linked to Sales Rep ${assignedRep.name} [Ref: ${assignedRep.mobile}]`, getClientIp(req));
    saveDatabase(db);

    const waMsg = encodeURIComponent(
      `🔐 *LACTO ENTERPRISE ACCOUNT ACTIVATION*\n` +
      `----------------------------------------\n` +
      `Hello ${newCustomer.fullName} (${newCustomer.shopName}),\n` +
      `Your 6-Digit Activation OTP is: *${otpCode}*\n\n` +
      `Assigned Seller: ${assignedRep.name} (${assignedRep.mobile})\n` +
      `⏱️ Valid for 10 minutes.`
    );
    const whatsappUrl = `https://wa.me/91${cleanMobile}?text=${waMsg}`;

    return res.status(201).json({
      success: true,
      customerId: newCustomer.id,
      mobile: cleanMobile,
      whatsappUrl,
      assignedRep: {
        id: assignedRep.id,
        name: assignedRep.name,
        mobile: assignedRep.mobile,
        whatsappNumber: assignedRep.whatsappNumber
      },
      message: 'Registration submitted! Please verify OTP sent to your mobile number to activate your account.'
    });
  });

  // Verify OTP and Activate Customer Account
  router.post('/auth/customer/verify-account', async (req: Request, res: Response) => {
    const db = ensureCrmDataInitialized(getDatabase());
    const { identifier, otp } = req.body;

    if (!identifier || !otp) {
      return res.status(400).json({ error: 'Mobile / Email and OTP code are required.' });
    }

    const cleanInputCode = String(otp).trim();
    const cleanDigits = String(identifier).replace(/[^0-9]/g, '').slice(-10);

    const customer = db.customers.find(c =>
      c.mobile === cleanDigits || c.email.toLowerCase() === String(identifier).toLowerCase().trim()
    );

    if (!customer) {
      return res.status(404).json({ error: 'Customer account not found.' });
    }

    const validOtp = db.otpLogs.find(o =>
      !o.verified && 
      Date.now() <= o.expiresAt && 
      (o.identifier === customer.mobile || o.identifier === customer.email) &&
      o.code === cleanInputCode
    );

    if (!validOtp) {
      return res.status(400).json({ error: 'Invalid or expired OTP. Please check the code.' });
    }

    if (customer.status === 'inactive') {
      return res.status(401).json({ error: INVALID_LOGIN_MESSAGE });
    }
    validOtp.verified = true;
    customer.isVerified = true;
    customer.lastLogin = new Date().toISOString();

    const token = generateSecureToken(`cust_${customer.id}`);
    await registerSession(token, customer.id, 'customer', customer.fullName || customer.shopName, customer.mobile, getClientIp(req), String(req.headers['user-agent'] || 'Web Browser'), deviceIdForSession(req));
    logAudit(db, customer.username, 'customer', 'LOGIN', `Customer activated and logged in: ${customer.fullName} (${customer.shopName})`, getClientIp(req));
    saveDatabase(db);

    const cookieFlags = process.env.NODE_ENV === 'production' ? 'Path=/; HttpOnly; SameSite=Lax; Secure' : 'Path=/; HttpOnly; SameSite=Lax';
    res.setHeader('Set-Cookie', `hoc_media_token=${token}; ${cookieFlags}`);

    const safeCustomer = publicCustomer(customer);
    return res.json({
      success: true,
      token,
      customer: safeCustomer,
      message: 'Account verified and activated successfully! Welcome to Lacto Enterprise & HOC Lighting.'
    });
  });

  // ==========================================
  // 4. CUSTOMER LOGIN (Username, Email, or Mobile)
  // ==========================================

  router.post('/auth/customer/login', async (req: Request, res: Response) => {
    const db = ensureCrmDataInitialized(getDatabase());
    const { 
identifier, password } = req.body;

    if (!identifier || !password) {
      return res.status(401).json({ error: INVALID_LOGIN_MESSAGE });
    }

    const authResult = authenticateCredential(db, identifier, password);
    if (!authResult.success || !authResult.user || authResult.role !== 'CUSTOMER') {
      return res.status(401).json({ error: INVALID_LOGIN_MESSAGE });
    }

    const customer = db.customers.find(c => c.id === authResult.user!.id) || authResult.user;
    if (customer.status === 'inactive') {
      return res.status(401).json({ error: INVALID_LOGIN_MESSAGE });
    }

    if (!customer.isVerified) {
      const otpCode = generateOtp(6);
      db.otpLogs.unshift({
        id: `otp-${Date.now()}`,
        identifier: customer.mobile,
        type: 'registration',
        code: otpCode,
        channel: 'whatsapp',
        expiresAt: Date.now() + 10 * 60 * 1000,
        verified: false,
        createdAt: new Date().toISOString()
      });
      saveDatabase(db);

      return res.status(403).json({
        error: 'Account not yet verified with OTP.',
        needsVerification: true,
        customerId: customer.id,
        mobile: customer.mobile
      });
    }

    customer.lastLogin = new Date().toISOString();
    const token = generateSecureToken(`cust_${customer.id}`);
    await registerSession(token, customer.id, 'customer', customer.fullName || customer.shopName, customer.mobile, getClientIp(req), String(req.headers['user-agent'] || 'Web Browser'), deviceIdForSession(req));
    logAudit(db, customer.username, 'customer', 'LOGIN', `Customer Login: ${customer.fullName} (${customer.shopName})`, getClientIp(req));
    saveDatabase(db);

    const cookieFlags = process.env.NODE_ENV === 'production' ? 'Path=/; HttpOnly; SameSite=Lax; Secure' : 'Path=/; HttpOnly; SameSite=Lax';
    res.setHeader('Set-Cookie', `hoc_media_token=${token}; ${cookieFlags}`);

    const assignedRep = db.salesReps.find(r =>
      r.id === customer.assignedSalesRepId || 
      normalizeMobile(r.mobile) === normalizeMobile(customer.referenceId)
    );

    const safeCustomer = publicCustomer(customer as any);
    const safeAssignedRep = assignedRep ? {
      id: assignedRep.id,
      name: assignedRep.name,
      employeeId: assignedRep.employeeId,
      mobile: assignedRep.mobile,
      whatsappNumber: assignedRep.whatsappNumber,
      status: assignedRep.status
    } : null;

    return res.json({
      success: true,
      token,
      customer: safeCustomer,
      assignedRep: safeAssignedRep,
      assignedSalesRep: safeAssignedRep
    });
  });

  // Customer Contact Sales Rep to retrieve password (Secure Forgot Password flow)
  router.post('/auth/customer/rep-contact', (req: Request, res: Response) => {
    const db = ensureCrmDataInitialized(getDatabase());
    const { identifier } = req.body;

    if (!identifier) {
      return res.status(400).json({ error: 'Please enter your registered mobile number or shop ID.' });
    }

    const cleanInput = String(identifier).trim();
    const cleanDigits = cleanInput.replace(/[^0-9]/g, '').slice(-10);

    const customer = db.customers.find(c => {
      const matchUsername = c.username.toLowerCase() === cleanInput.toLowerCase();
      const matchEmail = c.email.toLowerCase() === cleanInput.toLowerCase();
      const matchId = c.id.toLowerCase() === cleanInput.toLowerCase();
      const matchMobile = cleanDigits.length === 10 && c.mobile === cleanDigits;
      return matchUsername || matchEmail || matchMobile || matchId;
    });

    if (!customer) {
      return res.status(404).json({ 
        error: 'No registered customer found with this mobile number. Please check your number or contact Lacto Enterprise admin desk.' 
      });
    }

    const assignedRep = db.salesReps.find(r => r.id === customer.assignedSalesRepId) ||
      db.salesReps.find(r => normalizeMobile(r.mobile) === normalizeMobile(customer.referenceId)) ||
      db.salesReps[0];

    const waText = encodeURIComponent(
      `Hello ${assignedRep.name},\n\n` +
      `I am contacting you on behalf of ${customer.shopName} (${customer.fullName}). My registered B2B mobile number is ${customer.mobile}.\n\n` +
      `I forgot my login password for Lacto Enterprise & HOC Lighting portal. Please provide my login credentials.`
    );
    const whatsappUrl = `https://wa.me/91${assignedRep.whatsappNumber.replace(/[^0-9]/g, '').slice(-10)}?text=${waText}`;

    return res.json({
      success: true,
      shopName: customer.shopName,
      customerName: customer.fullName,
      mobile: customer.mobile,
      salesRep: {
        name: assignedRep.name,
        employeeId: assignedRep.employeeId,
        mobile: assignedRep.mobile,
        whatsappNumber: assignedRep.whatsappNumber
      },
      whatsappUrl,
      message: `Your authorized sales representative is ${assignedRep.name} (${assignedRep.mobile}). Please contact them for password assistance.`
    });
  });

  // Customer In-Dashboard Change Password (Old Password -> New Password -> Confirm)
  router.post('/auth/customer/change-password', async (req: Request, res: Response) => {
    const db = ensureCrmDataInitialized(getDatabase());
    const { customerId, oldPassword, newPassword } = req.body;

    if (!customerId || !oldPassword || !newPassword) {
      return res.status(400).json({ error: 'Customer ID, Old Password and New Password are required.' });
    }

    if (String(newPassword).trim().length < 4) {
      return res.status(400).json({ error: 'New password must be at least 4 characters long.' });
    }

    const linked = resolveLinkedRecords(db, { id: customerId, role: 'CUSTOMER' });
    const authRec = getAuthoritativeRecord(linked);

    if (!authRec || !authRec.passwordHash || !verifyPassword(String(oldPassword).trim(), authRec.passwordHash)) {
      return res.status(400).json({ error: 'Current password does not match.' });
    }

    const finalNewPass = String(newPassword).trim();
    applyCredentialUpdate(db, { id: customerId, role: 'CUSTOMER', newPassword: finalNewPass });
    logAudit(db, authRec.username || 'Customer', 'customer', 'PASSWORD_CHANGE', `Customer changed password: ${authRec.fullName || customerId}`, getClientIp(req));
    await revokeAllSessionsForAccount(db, { id: customerId, role: 'CUSTOMER' });
    saveDatabase(db);

    const cookieFlags = process.env.NODE_ENV === 'production' ? 'Path=/; Expires=Thu, 01 Jan 1970 00:00:00 GMT; HttpOnly; SameSite=Lax; Secure' : 'Path=/; Expires=Thu, 01 Jan 1970 00:00:00 GMT; HttpOnly; SameSite=Lax';
    res.setHeader('Set-Cookie', `hoc_media_token=; ${cookieFlags}`);

    return res.json({
      success: true,
      message: 'Password changed successfully!'
    });
  });

  // Sales Representative In-Dashboard Change Password (Old Password -> New Password -> Confirm)
  router.post('/auth/sales-rep/change-password', async (req: Request, res: Response) => {
    const db = ensureCrmDataInitialized(getDatabase());
    const { repId, oldPassword, newPassword } = req.body;

    if (!repId || !oldPassword || !newPassword) {
      return res.status(400).json({ error: 'Representative ID, Old Password and New Password are required.' });
    }

    if (String(newPassword).trim().length < 4) {
      return res.status(400).json({ error: 'New password must be at least 4 characters long.' });
    }

    const cleanRepId = String(repId).trim().replace(/^member-/, '');
    const linked = resolveLinkedRecords(db, { id: cleanRepId, role: 'SALES_REPRESENTATIVE' });
    const authRec = getAuthoritativeRecord(linked);

    if (!authRec || !authRec.passwordHash || !verifyPassword(String(oldPassword).trim(), authRec.passwordHash)) {
      return res.status(400).json({ error: 'Current password does not match.' });
    }

    const finalNewPass = String(newPassword).trim();
    applyCredentialUpdate(db, { id: cleanRepId, role: 'SALES_REPRESENTATIVE', newPassword: finalNewPass });
    logAudit(db, authRec.name || 'Sales Rep', 'sales_rep', 'PASSWORD_CHANGE', `Sales Rep changed own password: ${authRec.name} (${authRec.employeeId || cleanRepId})`, getClientIp(req));
    await revokeAllSessionsForAccount(db, { id: cleanRepId, role: 'SALES_REPRESENTATIVE' });
    saveDatabase(db);

    const cookieFlags = process.env.NODE_ENV === 'production' ? 'Path=/; Expires=Thu, 01 Jan 1970 00:00:00 GMT; HttpOnly; SameSite=Lax; Secure' : 'Path=/; Expires=Thu, 01 Jan 1970 00:00:00 GMT; HttpOnly; SameSite=Lax';
    res.setHeader('Set-Cookie', `hoc_media_token=; ${cookieFlags}`);

    return res.json({
      success: true,
      message: 'Password changed successfully!'
    });
  });

  // Universal Staff Member / Admin / User In-Dashboard Change Password Endpoint
  router.post('/auth/member/change-password', async (req: Request, res: Response) => {
    const db = ensureCrmDataInitialized(getDatabase());
    const { memberId, oldPassword, newPassword } = req.body;

    if (!oldPassword || !newPassword) {
      return res.status(400).json({ error: 'Old Password and New Password are required.' });
    }

    if (String(newPassword).trim().length < 4) {
      return res.status(400).json({ error: 'New password must be at least 4 characters long.' });
    }

    const cleanMemberId = String(memberId || '').trim();
    const linked = resolveLinkedRecords(db, {
      id: cleanMemberId,
      memberId: cleanMemberId,
      mobile: cleanMemberId,
      email: cleanMemberId
    });
    const authRec = getAuthoritativeRecord(linked);

    if (!authRec || !authRec.passwordHash || !verifyPassword(String(oldPassword).trim(), authRec.passwordHash)) {
      return res.status(400).json({ error: 'Old password is wrong.' });
    }

    const finalNewPass = String(newPassword).trim();
    applyCredentialUpdate(db, {
      id: authRec.id,
      role: authRec.role,
      memberId: authRec.memberId || cleanMemberId,
      mobile: authRec.mobile,
      email: authRec.email,
      newPassword: finalNewPass
    });

    logAudit(db, authRec.name || 'Staff Member', 'admin', 'PASSWORD_CHANGE', `Account password changed in database: ${authRec.name || cleanMemberId}`, getClientIp(req));
    await revokeAllSessionsForAccount(db, {
      id: authRec.id,
      role: authRec.role,
      memberId: authRec.memberId,
      mobile: authRec.mobile,
      email: authRec.email
    });
    saveDatabase(db);

    const cookieFlags = process.env.NODE_ENV === 'production' ? 'Path=/; Expires=Thu, 01 Jan 1970 00:00:00 GMT; HttpOnly; SameSite=Lax; Secure' : 'Path=/; Expires=Thu, 01 Jan 1970 00:00:00 GMT; HttpOnly; SameSite=Lax';
    res.setHeader('Set-Cookie', `hoc_media_token=; ${cookieFlags}`);

    return res.json({
      success: true,
      message: 'Password changed successfully in database!'
    });
  });

  // Admin Settings Profile / Password Update
  router.put('/auth/profile', async (req: Request, res: Response) => {
    const db = ensureCrmDataInitialized(getDatabase());
    const { currentPassword, newPassword, email } = req.body;

    if (!currentPassword || !newPassword) {
      return res.status(400).json({ success: false, error: 'Current password and new password are required.' });
    }

    if (String(newPassword).trim().length < 6) {
      return res.status(400).json({ success: false, error: 'New password must be at least 6 characters long.' });
    }

    const linked = resolveLinkedRecords(db, { role: 'MAIN_ADMIN', email });
    const authRec = getAuthoritativeRecord(linked) || db.admin;

    if (!authRec || !authRec.passwordHash || !verifyPassword(String(currentPassword).trim(), authRec.passwordHash)) {
      return res.status(400).json({ success: false, error: 'Current password does not match.' });
    }

    const finalNewPass = String(newPassword).trim();
    applyCredentialUpdate(db, { role: 'MAIN_ADMIN', newPassword: finalNewPass });
    await revokeAllSessionsForAccount(db, { role: 'MAIN_ADMIN' });
    logAudit(db, 'Super Admin', 'super_admin', 'PASSWORD_CHANGE', 'Admin updated password via Admin Settings', getClientIp(req));
    saveDatabase(db);

    const cookieFlags = process.env.NODE_ENV === 'production' ? 'Path=/; Expires=Thu, 01 Jan 1970 00:00:00 GMT; HttpOnly; SameSite=Lax; Secure' : 'Path=/; Expires=Thu, 01 Jan 1970 00:00:00 GMT; HttpOnly; SameSite=Lax';
    res.setHeader('Set-Cookie', `hoc_media_token=; ${cookieFlags}`);

    return res.json({
      success: true,
      message: 'Password successfully updated!'
    });
  });

  // ==========================================
  // 5. FORGOT PASSWORD & FORGOT USERNAME
  // ==========================================

  router.post('/auth/customer/forgot-password-request', (req: Request, res: Response) => {
    const db = ensureCrmDataInitialized(getDatabase());
    const { identifier } = req.body;

    if (!identifier) {
      return res.status(400).json({ error: 'Please enter your registered mobile number or email.' });
    }

    const cleanInput = String(identifier).trim();
    const cleanDigits = cleanInput.replace(/[^0-9]/g, '').slice(-10);

    const customer = db.customers.find(c =>
      c.email.toLowerCase() === cleanInput.toLowerCase() ||
      (cleanDigits.length === 10 && c.mobile === cleanDigits) ||
      c.username.toLowerCase() === cleanInput.toLowerCase()
    );

    if (!customer) {
      return res.status(404).json({ error: 'No account registered with this email, mobile number, or username.' });
    }

    const otpCode = generateOtp(6);
    db.otpLogs.unshift({
      id: `otp-${Date.now()}`,
      identifier: customer.mobile,
      type: 'forgot_password',
      code: otpCode,
      channel: 'whatsapp',
      expiresAt: Date.now() + 10 * 60 * 1000,
      verified: false,
      createdAt: new Date().toISOString()
    });
    saveDatabase(db);

    const waMsg = encodeURIComponent(
      `🔐 *LACTO ENTERPRISE PASSWORD RESET*\n` +
      `----------------------------------------\n` +
      `Hello ${customer.fullName},\n` +
      `Your 6-Digit Password Reset OTP is: *${otpCode}*\n\n` +
      `⏱️ Valid for 10 minutes.\n` +
      `⚠️ Never share this code with anyone.`
    );
    const whatsappUrl = `https://wa.me/91${customer.mobile}?text=${waMsg}`;
    const maskedMobile = `+91 ${customer.mobile.slice(0, 5)}••••${customer.mobile.slice(-2)}`;

    return res.json({
      success: true,
      maskedMobile,
      identifier: customer.mobile,
      whatsappUrl,
      message: `Reset OTP sent to registered mobile ${maskedMobile}.`
    });
  });

  router.post('/auth/customer/forgot-password-reset', async (req: Request, res: Response) => {
    const db = ensureCrmDataInitialized(getDatabase());
    const { identifier, otp, newPassword } = req.body;

    if (!identifier || !otp || !newPassword) {
      return res.status(400).json({ error: 'Mobile / Email, OTP and New Password are required.' });
    }

    if (newPassword.length < 6) {
      return res.status(400).json({ error: 'New password must be at least 6 characters long.' });
    }

    const cleanInput = String(identifier).trim();
    const cleanDigits = cleanInput.replace(/[^0-9]/g, '').slice(-10);
    const cleanOtp = String(otp).trim();

    const customer = db.customers.find(c =>
      c.mobile === cleanDigits || c.email.toLowerCase() === cleanInput.toLowerCase()
    );

    if (!customer) {
      return res.status(404).json({ error: 'Customer account not found.' });
    }

    const validOtp = db.otpLogs.find(o =>
      !o.verified && 
      Date.now() <= o.expiresAt && 
      (o.identifier === customer.mobile || o.identifier === customer.email) &&
      o.type === 'forgot_password' &&
      o.code === cleanOtp
    );

    if (!validOtp) {
      return res.status(400).json({ error: 'Invalid or expired OTP code.' });
    }

    validOtp.verified = true;
    const finalNewPass = String(newPassword).trim();
    applyCredentialUpdate(db, {
      id: customer.id,
      role: 'CUSTOMER',
      memberId: customer.username,
      mobile: customer.mobile,
      email: customer.email,
      newPassword: finalNewPass
    });
    await revokeAllSessionsForAccount(db, {
      id: customer.id,
      role: 'CUSTOMER',
      memberId: customer.username,
      mobile: customer.mobile,
      email: customer.email
    });
    logAudit(db, customer.username, 'customer', 'PASSWORD_CHANGE', `Customer password reset successfully: ${customer.fullName}`, getClientIp(req));
    saveDatabase(db);

    const cookieFlags = process.env.NODE_ENV === 'production' ? 'Path=/; Expires=Thu, 01 Jan 1970 00:00:00 GMT; HttpOnly; SameSite=Lax; Secure' : 'Path=/; Expires=Thu, 01 Jan 1970 00:00:00 GMT; HttpOnly; SameSite=Lax';
    res.setHeader('Set-Cookie', `hoc_media_token=; ${cookieFlags}`);

    return res.json({ success: true, message: 'Password reset successfully! You can now log in with your new password.' });
  });

  router.post('/auth/customer/forgot-username-request', (req: Request, res: Response) => {
    const db = ensureCrmDataInitialized(getDatabase());
    const { identifier } = req.body;

    if (!identifier) {
      return res.status(400).json({ error: 'Please enter your registered mobile number or email.' });
    }

    const cleanInput = String(identifier).trim();
    const cleanDigits = cleanInput.replace(/[^0-9]/g, '').slice(-10);

    const customer = db.customers.find(c =>
      c.email.toLowerCase() === cleanInput.toLowerCase() ||
      (cleanDigits.length === 10 && c.mobile === cleanDigits)
    );

    if (!customer) {
      return res.status(404).json({ error: 'No account registered with this mobile number or email address.' });
    }

    const otpCode = generateOtp(6);
    db.otpLogs.unshift({
      id: `otp-${Date.now()}`,
      identifier: customer.mobile,
      type: 'forgot_username',
      code: otpCode,
      channel: 'whatsapp',
      expiresAt: Date.now() + 10 * 60 * 1000,
      verified: false,
      createdAt: new Date().toISOString()
    });
    saveDatabase(db);

    const waMsg = encodeURIComponent(
      `🔐 *LACTO ENTERPRISE USERNAME RECOVERY*\n` +
      `----------------------------------------\n` +
      `Hello ${customer.fullName},\n` +
      `Your 6-Digit Username Recovery OTP is: *${otpCode}*\n\n` +
      `⏱️ Valid for 10 minutes.`
    );
    const whatsappUrl = `https://wa.me/91${customer.mobile}?text=${waMsg}`;
    const maskedMobile = `+91 ${customer.mobile.slice(0, 5)}••••${customer.mobile.slice(-2)}`;

    return res.json({
      success: true,
      maskedMobile,
      identifier: customer.mobile,
      whatsappUrl,
      message: `Recovery OTP sent to registered mobile ${maskedMobile}.`
    });
  });

  router.post('/auth/customer/forgot-username-verify', (req: Request, res: Response) => {
    const db = ensureCrmDataInitialized(getDatabase());
    const { identifier, otp } = req.body;

    if (!identifier || !otp) {
      return res.status(400).json({ error: 'Mobile / Email and OTP code are required.' });
    }

    const cleanInput = String(identifier).trim();
    const cleanDigits = cleanInput.replace(/[^0-9]/g, '').slice(-10);
    const cleanOtp = String(otp).trim();

    const customer = db.customers.find(c =>
      c.mobile === cleanDigits || c.email.toLowerCase() === cleanInput.toLowerCase()
    );

    if (!customer) {
      return res.status(404).json({ error: 'Customer account not found.' });
    }

    const validOtp = db.otpLogs.find(o =>
      !o.verified && 
      Date.now() <= o.expiresAt && 
      (o.identifier === customer.mobile || o.identifier === customer.email) &&
      o.type === 'forgot_username' &&
      o.code === cleanOtp
    );

    if (!validOtp) {
      return res.status(400).json({ error: 'Invalid or expired OTP code.' });
    }

    validOtp.verified = true;
    saveDatabase(db);

    return res.json({
      success: true,
      username: customer.username,
      fullName: customer.fullName,
      shopName: customer.shopName,
      message: `Your registered Username is: ${customer.username}`
    });
  });

  // ==========================================
  // 6. SALES REPRESENTATIVE LOGIN & DASHBOARD
  // ==========================================

  router.post('/auth/rep/login', async (req: Request, res: Response) => {
    const db = ensureCrmDataInitialized(getDatabase());
    const { identifier, password } = req.body;

    if (!identifier || !password) {
      return res.status(401).json({ error: INVALID_LOGIN_MESSAGE });
    }

    if (isGlobalAccessLockActive(db)) {
      return res.status(401).json({ error: INVALID_LOGIN_MESSAGE });
    }

    const authResult = authenticateCredential(db, identifier, password);
    if (!authResult.success || !authResult.user) {
      return res.status(401).json({ error: INVALID_LOGIN_MESSAGE });
    }

    if (authResult.error === 'ACCOUNT_INACTIVE') {
      return res.status(401).json({ error: INVALID_LOGIN_MESSAGE });
    }

    if (authResult.role !== 'SALES_REPRESENTATIVE' && authResult.role !== 'SALES_HEAD') {
      return res.status(401).json({ error: INVALID_LOGIN_MESSAGE });
    }

    const user = authResult.user;
    const token = generateSecureToken(`rep_${user.id}`);
    await registerSession(token, user.id, authResult.role, user.name, user.employeeId || user.memberId || user.id, getClientIp(req), String(req.headers['user-agent'] || 'Web Browser'), deviceIdForSession(req));
    logAudit(db, user.name, 'sales_rep', 'LOGIN', `Sales Representative Login: ${user.name} (${user.employeeId || user.id})`, getClientIp(req));
    saveDatabase(db);

    const cookieFlags = process.env.NODE_ENV === 'production' ? 'Path=/; HttpOnly; SameSite=Lax; Secure' : 'Path=/; HttpOnly; SameSite=Lax';
    res.setHeader('Set-Cookie', `hoc_media_token=${token}; ${cookieFlags}`);

    return res.json({
      success: true,
      token,
      rep: user
    });
  });

  // ==========================================
  // UNIFIED MEMBER LOGIN (Role detected automatically)
  // Supported roles: MAIN_ADMIN, SALES_REPRESENTATIVE, SALES_HEAD, FACTORY_MANAGER,
  // STORE_KEEPER_WAREHOUSE, PRODUCTION_TEAM, ACCOUNTING, CUSTOMER
  // ==========================================
  router.post('/auth/member-login', async (req: Request, res: Response) => {
    const db = ensureCrmDataInitialized(getDatabase());
    const { identifier, password } = req.body;

    if (!identifier || !password) {
      return res.status(401).json({ error: INVALID_LOGIN_MESSAGE });
    }

    const authResult = authenticateCredential(db, identifier, password);
    if (!authResult.success || !authResult.user) {
      return res.status(401).json({ error: INVALID_LOGIN_MESSAGE });
    }

    if (authResult.error === 'ACCOUNT_INACTIVE') {
      return res.status(401).json({ 
        error: 'INVALID_SESSION', 
        message: 'Invalid Session or Account Deactivated',
        deactivated: true
      });
    }

    const role = authResult.role || 'MAIN_ADMIN';
    if (isGlobalAccessLockActive(db) && role !== 'CUSTOMER') {
      return res.status(401).json({ error: INVALID_LOGIN_MESSAGE });
    }

    const user = authResult.user;
    const token = generateSecureToken(role === 'MAIN_ADMIN' ? 'admin' : role === 'CUSTOMER' ? `cust_${user.id}` : `member_${user.id}`);
    await registerSession(token, user.id, role, user.name, user.memberId || user.employeeId || user.username || user.id, getClientIp(req), String(req.headers['user-agent'] || 'Web Browser'), deviceIdForSession(req));

    const auditRole = role === 'MAIN_ADMIN' ? 'super_admin' : (role === 'CUSTOMER' ? 'customer' : (role === 'SALES_REPRESENTATIVE' || role === 'SALES_HEAD' ? 'sales_rep' : 'admin'));
    logAudit(db, user.name, auditRole as any, 'LOGIN', `Member Login: ${user.name} (${role})`, getClientIp(req));
    saveDatabase(db);

    const cookieFlags = process.env.NODE_ENV === 'production' ? 'Path=/; HttpOnly; SameSite=Lax; Secure' : 'Path=/; HttpOnly; SameSite=Lax';
    res.setHeader('Set-Cookie', `hoc_media_token=${token}; ${cookieFlags}`);

    if (role === 'CUSTOMER') {
      const assignedRep = db.salesReps.find(r => r.id === user.assignedSalesRepId) ||
        db.salesReps.find(r => normalizeMobile(r.mobile) === normalizeMobile(user.referenceId)) ||
        null;
      return res.json({
        success: true,
        token,
        role: 'CUSTOMER',
        customer: user,
        assignedRep: assignedRep ? {
          id: assignedRep.id,
          name: assignedRep.name,
          employeeId: assignedRep.employeeId,
          mobile: assignedRep.mobile,
          whatsappNumber: assignedRep.whatsappNumber
        } : null,
        member: {
          id: user.id,
          memberId: user.id,
          name: user.fullName || user.shopName,
          role: 'CUSTOMER',
          mobile: user.mobile,
          email: user.email,
          status: user.status
        }
      });
    }

    if (role === 'SALES_REPRESENTATIVE' || role === 'SALES_HEAD') {
      const rep = db.salesReps.find(r => r.id === user.id || r.id === String(user.id).replace(/^member-/, ''));
      return res.json({
        success: true,
        token,
        role,
        member: user,
        rep: rep || user
      });
    }

    return res.json({
      success: true,
      token,
      role,
      member: user
    });
  });

  // Direct Admin / Generic Login alias (used by CatalogueContext)
  router.post('/auth/login', async (req: Request, res: Response) => {
    const db = ensureCrmDataInitialized(getDatabase());
    const { identifier, email, password } = req.body;
    const loginId = String(identifier || email || '').trim();

    if (!loginId || !password) {
      return res.status(401).json({ error: INVALID_LOGIN_MESSAGE });
    }

    const authResult = authenticateCredential(db, loginId, password);
    if (!authResult.success || !authResult.user) {
      return res.status(401).json({ error: INVALID_LOGIN_MESSAGE });
    }

    const role = authResult.role || 'MAIN_ADMIN';
    const user = authResult.user;
    const token = generateSecureToken(role === 'MAIN_ADMIN' ? 'admin' : `token_${user.id}`);
    await registerSession(token, user.id, role, user.name, user.memberId || user.id, getClientIp(req), String(req.headers['user-agent'] || 'Web Browser'), deviceIdForSession(req));
    saveDatabase(db);

    const cookieFlags = process.env.NODE_ENV === 'production' ? 'Path=/; HttpOnly; SameSite=Lax; Secure' : 'Path=/; HttpOnly; SameSite=Lax';
    res.setHeader('Set-Cookie', `hoc_media_token=${token}; ${cookieFlags}`);

    return res.json({
      success: true,
      token,
      user,
      role
    });
  });

  // Revoke session and clear media cookie on logout
  router.post('/auth/logout', async (req: Request, res: Response) => {
    const authHeader = req.headers.authorization;
    const token = (authHeader && authHeader.startsWith('Bearer ') ? authHeader.substring(7) : null) ||
      (req.headers['x-auth-token'] as string) ||
      (req.query.token as string);

    if (token) await revokeSession(token);
    res.setHeader('Set-Cookie', 'hoc_media_token=; Path=/; Expires=Thu, 01 Jan 1970 00:00:00 GMT; HttpOnly; SameSite=Lax');
    return res.json({ success: true, message: 'Logged out successfully.' });
  });

  router.post('/auth/customer/logout', async (req: Request, res: Response) => {
    const authHeader = req.headers.authorization;
    const token = (authHeader && authHeader.startsWith('Bearer ') ? authHeader.substring(7) : null) ||
      (req.headers['x-auth-token'] as string) ||
      (req.query.token as string);

    if (token) await revokeSession(token);
    res.setHeader('Set-Cookie', 'hoc_media_token=; Path=/; Expires=Thu, 01 Jan 1970 00:00:00 GMT; HttpOnly; SameSite=Lax');
    return res.json({ success: true, message: 'Customer logged out successfully.' });
  });

  // Get Authenticated Staff / Rep Permissions Profile
  router.get('/staff/me', authenticateToken, (req: Request, res: Response) => {
    const db = ensureCrmDataInitialized(getDatabase());
    const authUser = (req as any).user;
    if (!authUser) return res.status(401).json({ error: 'Unauthorized' });

    const member = resolveMemberForAuthenticatedUser(db, authUser);
    const rep = resolveSalesRepForAuthenticatedUser(db, authUser);
    const isAdm = ['MAIN_ADMIN', 'ADMIN'].includes(String(authUser.role || '').toUpperCase());
    const canCustom = member?.canPlaceCustomOrder ?? rep?.canPlaceCustomOrder ?? isAdm;
    const canDirect = hasDirectFactoryOrderPermission(db, authUser);

    return res.json({
      success: true,
      id: member?.id || rep?.id || String(authUser.userId || authUser.id || ''),
      name: member?.name || rep?.name || authUser.name,
      role: member?.role || rep?.role || authUser.role,
      canPlaceCustomOrder: Boolean(canCustom),
      canPlaceDirectFactoryOrder: Boolean(canDirect),
      canViewOrderHistoryTimeline: hasOrderHistoryTimelinePermission(db, authUser),
      canViewAccountingData: hasOrderAccountingDataPermission(db, authUser),
      canEditOrders: Boolean(member?.canEditOrders ?? rep?.canEditOrders ?? false)
    });
  });

  // Session Integrity / Account Deletion Heartbeat Check
  router.get('/auth/validate-session', async (req: Request, res: Response) => {
    const db = ensureCrmDataInitialized(getDatabase());
    const session = (req as any).user as AuthSession | null;
    if (!session) return res.status(401).json({ valid: false, error: 'INVALID_SESSION', reason: 'invalid_session' });
    const id = session.userId;
    const normalizedRole = String(session.role).toUpperCase();
    if (normalizedRole === 'MAIN_ADMIN' || normalizedRole === 'ADMIN') {
      const adminMember = (db.members || []).find(m => m.role === 'MAIN_ADMIN' || m.id === 'admin' || m.id === 'member-admin-1');
      if ((db.admin as any)?.status === 'inactive' || adminMember?.status === 'inactive') {
        await revokeSession(session.token);
        return res.json({ valid: false, reason: 'member_deactivated' });
      }
      return res.json({ valid: true, admin: { id, name: session.name, role: session.role } });
    }
    const role = normalizedRole === 'CUSTOMER' ? 'customer' :
      ['SALES_REPRESENTATIVE', 'SALES_HEAD'].includes(normalizedRole) ? 'sales_rep' : 'member';
    const sessionRole = (req as any).user?.role || role;
    if (isGlobalAccessLockActive(db) && String(sessionRole || '').toUpperCase() !== 'CUSTOMER') {
      return res.json({ valid: false, reason: 'global_access_lock' });
    }

    if (!id || typeof id !== 'string') {
      return res.status(400).json({ valid: false, reason: 'missing_id' });
    }

    if (role === 'customer') {
      const customer = db.customers.find(c => c.id === id);
      if (!customer || customer.status === 'inactive') {
        return res.json({ valid: false, reason: 'customer_deleted_or_inactive' });
      }
      const assignedRep = db.salesReps.find(r =>
        r.id === customer.assignedSalesRepId || 
        normalizeMobile(r.mobile) === normalizeMobile(customer.referenceId)
      );
      const assignedMember = assignedRep ? findMemberForSalesRep(db, assignedRep) : undefined;
      const isRepInactive = Boolean(assignedRep && (assignedMember?.status || assignedRep.status) === 'inactive');

      return res.json({ 
        valid: true, 
        customer: { 
          id: customer.id, 
          fullName: customer.fullName, 
          shopName: customer.shopName, 
          status: customer.status,
          assignedSalesRepId: customer.assignedSalesRepId,
          referenceId: customer.referenceId
        },
        assignedRep: assignedRep ? {
          id: assignedRep.id,
          name: assignedMember?.name || assignedRep.name,
          employeeId: assignedMember?.memberId || assignedRep.employeeId,
          mobile: assignedMember?.mobile || assignedRep.mobile,
          whatsappNumber: assignedRep.whatsappNumber,
          status: assignedMember?.status || assignedRep.status
        } : null,
        isRepInactive
      });
    }

    if (role === 'sales_rep') {
      const cleanDigits = normalizeMobile(id);
      const rep = db.salesReps.find(r =>
        r.id === id || 
        r.id === id.replace('member-', '') ||
        (r.employeeId && r.employeeId.toUpperCase() === id.toUpperCase()) || 
        (cleanDigits.length === 10 && normalizeMobile(r.mobile) === cleanDigits) ||
        ((r as any).username && (r as any…147298 tokens truncated…uthUser.userId;
      list = list.filter(c => c.assignedSalesRepId === repId || (repMobile && normalizeMobile(c.referenceId) === repMobile));
    } else if (salesRepId) {
      list = list.filter(c => c.assignedSalesRepId === salesRepId);
    }

    if (status) {
      list = list.filter(c => c.status === status);
    }

    if (search) {
      const q = String(search).toLowerCase().trim();
      list = list.filter(c =>
        c.fullName.toLowerCase().includes(q) ||
        c.shopName.toLowerCase().includes(q) ||
        c.mobile.includes(q) ||
        c.city.toLowerCase().includes(q) ||
        c.username.toLowerCase().includes(q) ||
        (c.gstNumber && c.gstNumber.toLowerCase().includes(q)) ||
        c.referenceId.includes(q)
      );
    }
    const totalMatches = list.length;
    const rawCursor = Number(req.query.cursor || 0);
    const offset = Number.isFinite(rawCursor) && rawCursor > 0 ? Math.floor(rawCursor) : 0;
    const limit = req.query.limit !== undefined ? Math.max(1, Math.min(50, Number(req.query.limit) || 50)) : null;
    const selected = limit === null ? list : list.slice(offset, offset + limit);
    const sanitized = selected.map((customer: any) => publicCustomer(customer));
    if (limit !== null) {
      const hasMore = offset + limit < totalMatches;
      return res.json({ records: sanitized, totalMatches, hasMore, nextCursor: hasMore ? String(offset + limit) : null });
    }
    return res.json(sanitized);
  });
  // Customer updates profile (or Sales Rep / Admin updates customer)
  router.put('/customers/:id', async (req: Request, res: Response) => {
    const db = ensureCrmDataInitialized(getDatabase());
    const { id } = req.params;
    const customer = db.customers.find(c => c.id === id);

    if (!customer) {
      return res.status(404).json({ error: 'Customer not found.' });
    }

    const { 
      fullName, 
      shopName, 
      mobile, 
      address, 
      area, 
      city, 
      state, 
      pincode, 
      gstNumber, 
      businessType, 
      email, 
      status,
      editorName,
      editorRole 
    } = req.body;

    // The customer login ID is the 10-digit mobile number. Validate it before
    // changing any fields so an invalid or duplicate ID cannot partially save.
    let cleanMobile: string | undefined;
    if (mobile !== undefined) {
      cleanMobile = normalizeMobile(mobile);
      if (cleanMobile.length !== 10) {
        return res.status(400).json({ error: 'Please enter a valid 10-digit mobile/login ID.' });
      }
      const duplicate = db.customers.find(c => c.id !== customer.id && normalizeMobile(c.mobile) === cleanMobile);
      if (duplicate) {
        return res.status(409).json({ error: `Mobile/login ID ${cleanMobile} is already used by ${duplicate.shopName} (${duplicate.fullName}).` });
      }
    }

    if (fullName !== undefined) customer.fullName = String(fullName).trim();
    if (shopName) {
      customer.shopName = String(shopName).trim();
      if (Array.isArray((customer as any).deliveryAddresses)) {
        (customer as any).deliveryAddresses = (customer as any).deliveryAddresses.map((entry: any) => entry?.useMainShopName
          ? { ...entry, shopName: customer.shopName }
          : entry);
      }
    }
    if (cleanMobile !== undefined) {
      customer.mobile = cleanMobile;
      customer.username = cleanMobile;
    }
    if (address !== undefined) customer.address = String(address).trim();
    if (area !== undefined) customer.area = String(area).trim();
    if (city !== undefined) customer.city = String(city).trim();
    if (state !== undefined) customer.state = String(state).trim();
    if (pincode !== undefined) customer.pincode = String(pincode).trim();
    if (gstNumber !== undefined) customer.gstNumber = String(gstNumber).trim().toUpperCase();
    if (businessType !== undefined) customer.businessType = String(businessType).trim();
    if (email !== undefined) customer.email = String(email).trim().toLowerCase();
    if (req.body.photoUrl !== undefined) customer.photoUrl = req.body.photoUrl ? String(req.body.photoUrl).trim() : undefined;
    if (req.body.shopLogoUrl !== undefined) customer.shopLogoUrl = req.body.shopLogoUrl ? String(req.body.shopLogoUrl).trim() : undefined;
    if (req.body.avatarUrl !== undefined) customer.avatarUrl = req.body.avatarUrl ? String(req.body.avatarUrl).trim() : undefined;
    if (status && (status === 'active' || status === 'inactive')) {
      customer.status = status;
    }

    const { password } = req.body;
    if (password !== undefined && String(password).trim().length > 0) {
      const finalPass = String(password).trim();
      customer.passwordHash = hashPassword(finalPass);
      customer.plainPassword = finalPass;
    }

    const actor = editorName || customer.fullName;
    const actorRole = (editorRole === 'sales_rep' ? 'sales_rep' : (editorRole === 'super_admin' ? 'super_admin' : 'customer')) as any;
    logAudit(db, actor, actorRole, 'ADMIN_ACTION', `Customer ${customer.fullName} (${customer.shopName}) details updated [Status: ${customer.status}]`, getClientIp(req));
    await saveDatabase(db);

    const safe = publicCustomer(customer);
    return res.json({ success: true, customer: safe });
  });

  // Admin: Reassign Customer to a Different Sales Representative
  router.put(['/customers/:id/reassign', '/customers/:id/reassign-rep'], (req: Request, res: Response) => {
    const db = ensureCrmDataInitialized(getDatabase());
    const actor = (req as any).user;
    if (!actor || !['MAIN_ADMIN', 'admin', 'SALES_HEAD'].includes(actor.role)) {
      return res.status(403).json({ error: 'Only Main Admins and Sales Heads can reassign customer ownership.' });
    }
    if (actor.role === 'SALES_HEAD') {
      const actorRepId = String(actor.userId || '').replace(/^member-/, '');
      const actorMember = (db.members || []).find((m: any) =>
        m.role === 'SALES_HEAD' && (m.id === actor.userId || m.id === `member-${actorRepId}` || m.memberId === actor.identifier)
      );
      if (!actorMember) return res.status(403).json({ error: 'Active Sales Head access could not be verified.' });
    }
    const { id } = req.params;
    const { newSalesRepId } = req.body;

    const customer = db.customers.find(c => c.id === id);
    if (!customer) {
      return res.status(404).json({ error: 'Customer not found.' });
    }

    const newRep = db.salesReps.find(r => r.id === newSalesRepId);
    if (!newRep) {
      return res.status(404).json({ error: 'Target Sales Representative not found.' });
    }

    const oldRepName = customer.assignedSalesRepName;
    customer.assignedSalesRepId = newRep.id;
    customer.assignedSalesRepName = newRep.name;
    customer.assignedSalesRepMobile = newRep.mobile;
    customer.assignedSalesRepWhatsApp = newRep.whatsappNumber;
    customer.referenceId = newRep.mobile;

    // Move only active follow-up work with the customer; keep completed/rejected inquiry
    // and historical order ownership intact for reporting and audit history.
    const activeInquiryStages = new Set(['pending', 'contacted', 'pricing_shared', 'followup_1', 'followup_2', 'followup_3']);
    let reroutedInquiryCount = 0;
    for (const inquiry of db.enquiries || []) {
      if (inquiry.customerId !== customer.id || !activeInquiryStages.has(String(inquiry.status || '').toLowerCase())) continue;
      inquiry.salesRepId = newRep.id;
      inquiry.salesRepName = newRep.name;
      inquiry.referenceId = newRep.mobile;
      reroutedInquiryCount++;
    }

    logAudit(db, actor.name || 'Administrator', actor.role === 'MAIN_ADMIN' || actor.role === 'admin' ? 'super_admin' : 'admin', 'ADMIN_ACTION', `Reassigned customer ${customer.fullName} (${customer.shopName}) from ${oldRepName} to ${newRep.name} [Ref: ${newRep.mobile}; Active follow-ups moved: ${reroutedInquiryCount}]`, getClientIp(req));
    saveDatabase(db);

    const safe = publicCustomer(customer);
    return res.json({ 
      success: true, 
      customer: safe, 
      message: `Customer ${customer.shopName} and ${reroutedInquiryCount} active follow-up(s) successfully reassigned to ${newRep.name} (${newRep.mobile}).`
    });
  });

  // Toggle Customer Active/Inactive Status (By Sales Rep or Admin)
  router.put('/customers/:id/status', async (req: Request, res: Response) => {
    const db = ensureCrmDataInitialized(getDatabase());
    const { id } = req.params;
    const { status, editorName, editorRole } = req.body;

    const customer = db.customers.find(c => c.id === id);
    if (!customer) {
      return res.status(404).json({ error: 'Customer not found.' });
    }

    customer.status = status === 'inactive' ? 'inactive' : 'active';

    if (customer.status === 'inactive') {
      await revokeMatchingSessions(session => Boolean(session.userId === customer.id || session.identifier === customer.mobile));
    }

    const actor = editorName || 'Admin';
    const actorRole = (editorRole === 'sales_rep' ? 'sales_rep' : 'super_admin') as any;
    logAudit(db, actor, actorRole, 'ADMIN_ACTION', `Customer ${customer.fullName} (${customer.shopName}) marked ${customer.status}`, getClientIp(req));
    saveDatabase(db);

    const safe = publicCustomer(customer);
    return res.json({ success: true, customer: safe });
  });

  // Admin: Delete All Test Customer Accounts (When commanded: Delete test IDs)
  router.delete('/customers/test-accounts', requireRoles('MAIN_ADMIN', 'ADMIN'), (req: Request, res: Response) => {
    const db = ensureCrmDataInitialized(getDatabase());
    const initialCount = db.customers.length;
    
    // Find all test accounts
    const testCustIds = new Set(
      db.customers
        .filter(c => c.isTestAccount || c.id.startsWith('test_') || c.username.startsWith('test_') || (c.fullName && c.fullName.includes('(Test')))
        .map(c => c.id)
    );

    db.customers = db.customers.filter(c => !testCustIds.has(c.id));
    db.deletedCustomerIds = addDeletedCustomerIds(db.deletedCustomerIds, testCustIds);
    (db as any)._testAccountsExplicitlyDeleted = true;
    const deletedCount = initialCount - db.customers.length;

    // Keep inquiry and order history even when test customer accounts are removed.

    logAudit(db, 'Admin', 'super_admin', 'ADMIN_ACTION', `Deleted ${deletedCount} test customer accounts upon user command.`, getClientIp(req));
    saveDatabase(db);

    return res.json({
      success: true,
      deletedCount,
      remainingCustomers: db.customers.length,
      message: `Successfully deleted ${deletedCount} test customer accounts.`
    });
  });

  // Admin: Delete Single Customer Account
  router.delete('/customers/:id', requireRoles('MAIN_ADMIN', 'ADMIN'), async (req: Request, res: Response) => {
    const db = ensureCrmDataInitialized(getDatabase());
    const { id } = req.params;
    const target = db.customers.find(c => c.id === id);

    if (!target) {
      return res.status(404).json({ error: 'Customer not found.' });
    }

    db.customers = db.customers.filter(c => c.id !== id);
    db.deletedCustomerIds = addDeletedCustomerIds(db.deletedCustomerIds, [id]);
    logAudit(db, 'Admin', 'super_admin', 'ADMIN_ACTION', `Deleted customer: ${target.fullName} (${target.shopName}) [ID: ${target.id}]`, getClientIp(req));
    if (await saveDatabase(db) === false) return res.status(503).json({ error: 'Could not confirm deletion. Refresh the customer list before retrying.' });
    await revokeMatchingSessions(session => normalizeRole(session.role) === 'CUSTOMER' && Boolean(session.userId === id || session.identifier === target.mobile));

    return res.json({ success: true, message: `Customer ${target.shopName} removed successfully.` });
  });

  // Export Customer Data as CSV
  router.get('/customers/export', requireRoles('MAIN_ADMIN', 'ADMIN', 'SALES_HEAD'), (req: Request, res: Response) => {
    const db = ensureCrmDataInitialized(getDatabase());
    const headers = [
      'Customer ID', 'Full Name', 'Shop Name', 'Mobile', 'Email',
      'Address', 'Area', 'City', 'State', 'Pincode', 'GST Number',
      'Business Type', 'Username', 'Reference ID', 'Assigned Sales Rep',
      'Status', 'Verified', 'Registered Date'
    ];

    const rows = db.customers.map(c => [
      `"${c.id}"`,
      `"${c.fullName.replace(/"/g, '""')}"`,
      `"${c.shopName.replace(/"/g, '""')}"`,
      `"${c.mobile}"`,
      `"${c.email}"`,
      `"${c.address.replace(/"/g, '""')}"`,
      `"${c.area.replace(/"/g, '""')}"`,
      `"${c.city}"`,
      `"${c.state}"`,
      `"${c.pincode}"`,
      `"${c.gstNumber || ''}"`,
      `"${c.businessType || ''}"`,
      `"${c.username}"`,
      `"${c.referenceId}"`,
      `"${c.assignedSalesRepName.replace(/"/g, '""')}"`,
      `"${c.status}"`,
      `"${c.isVerified ? 'YES' : 'NO'}"`,
      `"${c.createdAt}"`
    ]);

    const csvContent = [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', `attachment; filename="customers_export_${Date.now()}.csv"`);
    return res.send(csvContent);
  });

  // Export Inquiry Data as CSV
  router.get('/crm/enquiries/export', requireRoles('MAIN_ADMIN', 'ADMIN', 'SALES_HEAD'), (req: Request, res: Response) => {
    const db = ensureCrmDataInitialized(getDatabase());
    const headers = [
      'Inquiry ID', 'Date', 'Time', 'Customer Name', 'Shop Name', 'Customer Mobile',
      'City', 'Model Number', 'Product Name', 'Variant', 'Assigned Sales Rep',
      'Reference ID', 'Source', 'Status'
    ];

    const rows = (db.enquiries || []).map(e => [
      `"${e.id}"`,
      `"${e.date || ''}"`,
      `"${e.time || ''}"`,
      `"${(e.customerName || '').replace(/"/g, '""')}"`,
      `"${(e.customerShopName || '').replace(/"/g, '""')}"`,
      `"${e.customerMobile || e.customerPhone || ''}"`,
      `"${e.city || ''}"`,
      `"${e.modelNumber || e.productModel || ''}"`,
      `"${(e.productName || '').replace(/"/g, '""')}"`,
      `"${(e.selectedVariant || '').replace(/"/g, '""')}"`,
      `"${(e.salesRepName || '').replace(/"/g, '""')}"`,
      `"${e.referenceId || ''}"`,
      `"${e.source || ''}"`,
      `"${e.status || 'pending'}"`
    ]);

    const csvContent = [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', `attachment; filename="inquiries_export_${Date.now()}.csv"`);
    return res.send(csvContent);
  });

  // The SQL cutover middleware serves this detail route when enabled. Keep the
  // legacy router's not-found behavior when the cutover is disabled.
  router.get('/crm/enquiries/:id', (_req: Request, _res: Response, next: any) => next());

  // ==========================================
  // 10. CRM ANALYTICS & DASHBOARD METRICS
  // ==========================================

  router.get('/crm/stats', (req: Request, res: Response) => {
    const db = ensureCrmDataInitialized(getDatabase());

    const totalCustomers = db.customers.length;
    const activeCustomers = db.customers.filter(c => c.status === 'active' && c.isVerified).length;
    const totalSalesReps = db.salesReps.length;
    const totalInquiries = (db.enquiries || []).length;
    const totalOrders = (db.orders || []).length;
    const totalConverted = (db.enquiries || []).filter(e => e.status === 'converted').length;
    const overallConversionRate = totalInquiries > 0 
      ? Math.round((totalConverted / totalInquiries) * 100) 
      : 0;

    const repPerformance: RepPerformanceStats[] = db.salesReps.map(rep => {
      const repMobile = normalizeMobile(rep.mobile);
      const repCusts = db.customers.filter(c =>
        c.assignedSalesRepId === rep.id || normalizeMobile(c.referenceId) === repMobile
      );
      const repEnqs = (db.enquiries || []).filter(e =>
        e.salesRepId === rep.id || 
        (e.referenceId && normalizeMobile(e.referenceId) === repMobile) ||
        repCusts.some(c => c.id === e.customerId)
      );
      const repOrds = (db.orders || []).filter(o =>
        o.salesRepId === rep.id || 
        (o.referenceId && normalizeMobile(o.referenceId) === repMobile) ||
        repCusts.some(c => c.id === o.customerId)
      );

      const convertedCount = repEnqs.filter(e => e.status === 'converted').length;
      const conversionRate = repEnqs.length > 0 ? Math.round((convertedCount / repEnqs.length) * 100) : 0;
      const target = rep.monthlyTarget || 30;
      const targetAchievementRate = target > 0 ? Math.round((repOrds.length / target) * 100) : 0;

      return {
        repId: rep.id,
        repName: rep.name,
        employeeId: rep.employeeId,
        mobile: rep.mobile,
        city: rep.city,
        status: rep.status,
        customerCount: repCusts.length,
        inquiryCount: repEnqs.length,
        orderCount: repOrds.length,
        convertedCount,
        conversionRate,
        monthlyTarget: target,
        targetAchievementRate
      };
    });

    const stats: CrmStats = {
      totalCustomers,
      activeCustomers,
      totalSalesReps,
      totalInquiries,
      totalOrders,
      totalConverted,
      overallConversionRate,
      repPerformance
    };

    return res.json(stats);
  });

  // ==========================================
  // 11. AUDIT LOGS
  // ==========================================

  router.get(['/audit-logs', '/crm/audit-logs'], requireRoles('MAIN_ADMIN', 'ADMIN'), async (req: Request, res: Response) => {
    const query = String(req.query.q || '').trim().toLowerCase();
    const actionType = String(req.query.actionType || 'ALL').toUpperCase();
    const repId = String(req.query.salesRepId || '').trim().toLowerCase();
    const limit = Math.max(1, Math.min(50, Number(req.query.limit) || 50));
    const rawCursor = Number(req.query.cursor || 0);
    const offset = Number.isFinite(rawCursor) && rawCursor > 0 ? Math.floor(rawCursor) : 0;

    // The common, unsearched admin history view can page directly in MySQL.
    // Complex search and representative filters retain the existing compatibility path below.
    if (!query && !repId) {
      const sqlPage = await loadRecentAuditLogPage({ limit, offset, actionType });
      if (sqlPage) {
        const hasMore = offset + sqlPage.records.length < sqlPage.totalMatches;
        return res.json({ records: sqlPage.records, totalMatches: sqlPage.totalMatches, hasMore, nextCursor: hasMore ? String(offset + sqlPage.records.length) : null });
      }
    }

    const db = ensureCrmDataInitialized(getDatabase());
    const retentionCutoff = Date.now() - (72 * 60 * 60 * 1000);
    const sqlLogs = await loadRecentAuditLogsForRetention();
    let logs = [...(sqlLogs || db.auditLogs || [])].filter((log: any) => {
      const raw = log?.createdAt ?? log?.created_at ?? log?.timestamp ?? log?.date;
      if (raw == null || raw === '') return false;
      const time = Date.parse(String(raw));
      return Number.isFinite(time) && time >= retentionCutoff;
    });
    if (actionType !== 'ALL') {
      logs = logs.filter((log: any) => {
        const action = String(log.action || '').toUpperCase();
        if (actionType === 'NEW_ORDER') return /NEW|CREATE|SUBMIT/.test(action);
        if (actionType === 'EDIT_ORDER') return /EDIT|UPDATE/.test(action);
        return action === actionType;
      });
    }
    if (repId) {
      const rep = (db.salesReps || []).find((entry: any) => [entry.id, entry.employeeId, entry.mobile].some((value: any) => String(value || '').toLowerCase() === repId));
      const repTokens = rep ? [rep.id, rep.employeeId, rep.mobile, rep.name].map((value: any) => String(value || '').toLowerCase()).filter(Boolean) : [repId];
      logs = logs.filter((log: any) => repTokens.some(token => String(log.actorId || log.salesRepId || '').toLowerCase() === token || String(log.userName || log.user || '').toLowerCase().includes(token)));
    }
    if (query) {
      const matchingOrderIds = new Set((db.orders || []).filter((order: any) => {
        const orderText = [
          order.id,
          order.masterOrderId,
          order.orderNumber,
          order.shopName,
          order.customerShopName,
          order.customerName,
          order.clientName,
          ...(order.items || []).flatMap((item: any) => [
            item.modelNumber,
            item.modelName,
            item.model,
            item.sku,
            item.productName,
            item.description,
            item.itemType
          ])
        ].map((value: any) => String(value || '').toLowerCase()).join(' ');
        return orderText.includes(query);
      }).flatMap((order: any) => [order.id, order.masterOrderId, order.orderNumber]
        .map((value: any) => String(value || '').trim())
        .filter(Boolean)));
      logs = logs.filter((log: any) => {
        const logText = [
          log.user, log.userName, log.role, log.action, log.details,
          log.ip, log.ipAddress, log.orderId, log.orderNumber,
          log.masterOrderId, log.itemModel, log.modelNumber,
          log.entity, log.entityId, log.target, log.targetId
        ].map((value: any) => String(value || '')).join(' ').toLowerCase();
        if (logText.includes(query)) return true;
        const detailText = String(log.details || '').toLowerCase();
        const linkedOrderId = String(log.entityId || log.targetId || log.orderId || log.masterOrderId || '').toLowerCase();
        return Array.from(matchingOrderIds).some(orderId => {
          const normalizedOrderId = orderId.toLowerCase();
          return detailText.includes(normalizedOrderId) || linkedOrderId === normalizedOrderId;
        });
      });
    }
    const records = logs.slice(offset, offset + limit);
    const hasMore = offset + limit < logs.length;
    return res.json({ records, totalMatches: logs.length, hasMore, nextCursor: hasMore ? String(offset + limit) : null });
  });

  // ==========================================
  // 12. ADMIN SECURITY: MANDATORY OTP PASSWORD RESET
  // ==========================================

  router.post(['/auth/admin/request-otp', '/auth/request-otp'], (req: Request, res: Response) => {
    const db = ensureCrmDataInitialized(getDatabase());
    const { identifier } = req.body;

    const adminMember = (db.members || []).find((member: any) =>
      member.role === 'MAIN_ADMIN' || String(member.memberId || '').toLowerCase() === 'admin'
    );
    const registeredMobile = String(db.settings?.adminMobile || db.admin?.mobile || adminMember?.mobile || '').trim();
    const cleanMobile = registeredMobile.replace(/[^0-9]/g, '');
    const cleanEmail = String(db.admin?.email || adminMember?.email || '').trim().toLowerCase();
    if (!db.admin || !cleanMobile || !cleanEmail || !identifier) {
      return res.status(409).json({ error: 'Administrator recovery details are not available in the database.' });
    }

    // Verify identifier matches the administrator record in the database.
    const inputStr = String(identifier).trim().toLowerCase();
    const inputDigits = inputStr.replace(/[^0-9]/g, '').slice(-10);
    const isMatch =
      inputStr === cleanEmail ||
      (inputDigits.length === 10 && cleanMobile.endsWith(inputDigits));
    if (!isMatch) {
      return res.status(404).json({ error: 'Identifier does not match the registered administrator account.' });
    }

    const otpCode = generateOtp(6);
    db.admin.resetOtp = {
      code: otpCode,
      expiresAt: Date.now() + 10 * 60 * 1000
    };

    db.otpLogs.unshift({
      id: `otp-${Date.now()}`,
      identifier: registeredMobile,
      type: 'admin_reset',
      code: otpCode,
      channel: 'whatsapp',
      expiresAt: Date.now() + 10 * 60 * 1000,
      verified: false,
      createdAt: new Date().toISOString()
    });

    logAudit(db, 'Super Admin', 'super_admin', 'ADMIN_ACTION', 'Admin requested security password reset OTP', getClientIp(req));
    saveDatabase(db);

    const waMsg = encodeURIComponent(
      `🔐 *HOC LIGHTING & LACTO ENTERPRISE - ADMIN SECURITY OTP*\n` +
      `----------------------------------------\n` +
      `Your 6-Digit Admin Verification OTP is: *${otpCode}*\n\n` +
      `⏱️ Valid for 10 minutes.\n` +
      `⚠️ MANDATORY SECURITY: Admin password cannot be altered without this OTP.`
    );
    const targetDigits = cleanMobile.startsWith('91') ? cleanMobile : `91${cleanMobile.slice(-10)}`;
    const whatsappUrl = `https://wa.me/${targetDigits}?text=${waMsg}`;
    const maskedMobile = `+91 ${registeredMobile.slice(0, 5)}••••${registeredMobile.slice(-2)}`;

    return res.json({
      success: true,
      maskedMobile,
      targetMobile: targetDigits,
      whatsappUrl,
      message: `Security OTP generated and dispatched to registered Administrator phone ${maskedMobile}.`
    });
  });

  router.post(['/auth/admin/verify-otp-reset', '/auth/verify-otp-reset'], async (req: Request, res: Response) => {
    const db = ensureCrmDataInitialized(getDatabase());
    const { otp, newPassword } = req.body;

    if (!db.admin?.resetOtp || !db.admin.resetOtp.code) {
      return res.status(400).json({ error: 'No active OTP verification session found. Please request an OTP first.' });
    }

    if (Date.now() > db.admin.resetOtp.expiresAt) {
      return res.status(400).json({ error: 'OTP code has expired. Please request a fresh OTP.' });
    }

    if (db.admin.resetOtp.code.trim() !== String(otp).trim()) {
      return res.status(400).json({ error: 'Invalid OTP code. Please enter the correct 6-digit code.' });
    }

    if (!newPassword || newPassword.length < 6) {
      return res.status(400).json({ error: 'New password must be at least 6 characters long.' });
    }

    // Invalidate OTP immediately to prevent reuse (single-use token)
    delete db.admin.resetOtp;

    const finalNewPass = String(newPassword).trim();
    applyCredentialUpdate(db, { role: 'MAIN_ADMIN', newPassword: finalNewPass });
    await revokeAllSessionsForAccount(db, { role: 'MAIN_ADMIN' });
    logAudit(db, 'Super Admin', 'super_admin', 'PASSWORD_CHANGE', 'Admin successfully changed password via verified OTP', getClientIp(req));
    saveDatabase(db);

    const cookieFlags = process.env.NODE_ENV === 'production' ? 'Path=/; Expires=Thu, 01 Jan 1970 00:00:00 GMT; HttpOnly; SameSite=Lax; Secure' : 'Path=/; Expires=Thu, 01 Jan 1970 00:00:00 GMT; HttpOnly; SameSite=Lax';
    res.setHeader('Set-Cookie', `hoc_media_token=; ${cookieFlags}`);

    return res.json({
      success: true,
      message: 'Administrator password reset successfully verified and updated!'
    });
  });

  
  // ==========================================
  // ENTERPRISE MEMBER MANAGEMENT (MAIN ADMIN ONLY)
  // ==========================================
  
  // Update Member Details
  router.put('/members/:id', requireRoles('MAIN_ADMIN'), async (req: Request, res: Response) => {
    const db = ensureCrmDataInitialized(getDatabase());
    const { id } = req.params;
    const { 
      memberId, name, role, mobile, email, department, 
      currentPassword, newPassword, password,
      monthlyTarget, monthlyVisitTarget, monthlyInquiryTarget, monthlyOrderTarget, monthlyAmountTarget,
      canPlaceDirectFactoryOrder, canPlaceCustomOrder, canViewOrderHistoryTimeline, canViewAccountingData, canEditOrders
    } = req.body;

    const party = (((db as any).mountingPcbParties || []) as any[]).find(record => record.id === id || normalizeMobileDigits(record.memberId || record.phone) === normalizeMobileDigits(id));
    if (party) {
      const partyName = String(req.body?.partyName || req.body?.name || '').trim();
      const rawPhone = String(req.body?.mobile || '').trim();
      const newMobile = normalizeMobileDigits(rawPhone);
      const newPassword = String(req.body?.newPassword || req.body?.password || '').trim();
      if (!partyName) return res.status(400).json({ error: 'Party name is required.' });
      if (rawPhone.replace(/\D/g, '').length !== 10 || newMobile.length !== 10) return res.status(400).json({ error: 'Enter a valid 10-digit mobile number. It is also the login ID.' });
      if ((db as any).mountingPcbParties.some((other: any) => other.id !== party.id && String(other.name || '').trim().toLowerCase() === partyName.toLowerCase())) return res.status(409).json({ error: 'A PCB job-work party with this name already exists.' });
      const duplicateMobile = (db.members || []).some((m: any) => String(m.role).toUpperCase() !== 'PCB_JOB_WORK_PARTY' && normalizeMobileDigits(m.mobile || m.memberId) === newMobile) ||
        (db.salesReps || []).some((r: any) => normalizeMobileDigits(r.mobile) === newMobile) ||
        (db.customers || []).some((c: any) => normalizeMobileDigits(c.mobile) === newMobile) ||
        (db as any).mountingPcbParties.some((other: any) => other.id !== party.id && normalizeMobileDigits(other.phone || other.mobile || other.memberId) === newMobile);
      if (duplicateMobile) return res.status(409).json({ error: 'This mobile number is already used by another login account.' });
      if (newPassword && (newPassword.length < 6 || newPassword.length > 100)) return res.status(400).json({ error: 'Password must be between 6 and 100 characters.' });
      party.name = partyName; party.personName = String(req.body?.personName || '').trim();
      party.phone = newMobile; party.memberId = newMobile;
      party.address = String(req.body?.address || '').trim(); party.photoUrl = String(req.body?.photoUrl || '').trim();
      if (newPassword) {
        party.passwordHash = hashPassword(newPassword); party.encryptedPassword = encryptPasswordForReveal(newPassword);
        party.passwordVersion = Number(party.passwordVersion || 0) + 1; party.passwordUpdatedAt = new Date().toISOString();
      }
      await revokeMatchingSessions(session => String(session.role || '').toUpperCase() === 'PCB_JOB_WORK_PARTY' && (session.userId === party.id || normalizeMobileDigits(session.identifier) === newMobile));
      logAudit(db, 'Super Admin', 'super_admin', 'ADMIN_ACTION', `Updated PCB job-work party: ${party.name} (${newMobile})`, getClientIp(req));
      saveDatabase(db);
      return res.json({ success: true, member: mountingPcbPartyAdminMember(party) });
    }
    const member = (db.members || []).find(m => m.id === id || m.memberId === id || (m.role === 'MAIN_ADMIN' && id === 'admin'));
    if (!member) {
     
 return res.status(404).json({ error: 'Member not found.' });
    }

    // Resolve the linked rep before mutable login identifiers such as member ID or mobile change.
    const originalRole = member.role;
    const originalMemberId = String(member.memberId || '').trim();
    const originalMemberMobile = String(member.mobile || '').trim();
    const linkedSalesRep = findSalesRepForMember(db, member);
    const accountingPermissionChanged = canViewAccountingData !== undefined
      && Boolean(member.canViewAccountingData) !== Boolean(canViewAccountingData);

    const isMainAdmin = member.role === 'MAIN_ADMIN' || member.memberId === 'admin' || member.id === 'member-admin-1';
    const targetPass = newPassword || password;

    // Check if updating credentials (username or password)
    const isUpdatingCredentials = Boolean(targetPass) || (memberId && String(memberId).trim() !== member.memberId);

    // For Main Admin, enforce or check current password verification if provided or if changing credentials
    if (isMainAdmin && (currentPassword || isUpdatingCredentials)) {
      if (!currentPassword) {
        return res.status(400).json({ error: 'Current password is required to update Main Admin username or password.' });
      }
      const linked = resolveLinkedRecords(db, { role: 'MAIN_ADMIN' });
      const authRec = getAuthoritativeRecord(linked) || db.admin || member;
      if (!authRec || !authRec.passwordHash || !verifyPassword(String(currentPassword).trim(), authRec.passwordHash)) {
        return res.status(400).json({ error: 'Incorrect current password. Verification failed.' });
      }
    }

    // Handle Member ID (Username) Update
    if (memberId && String(memberId).trim()) {
      const cleanMemberId = String(memberId).trim();
      if (cleanMemberId.toLowerCase() !== member.memberId.toLowerCase()) {
        const duplicate = (db.members || []).some(m => m.id !== member.id && m.memberId.toLowerCase() === cleanMemberId.toLowerCase());
        const mobileConflict = (db.members || []).some(m => m.id !== member.id && normalizeMobileDigits(m.mobile) === normalizeMobileDigits(cleanMemberId));
        if (duplicate || mobileConflict) {
          return res.status(400).json({ error: 'A member with this Member ID / Login ID already exists.' });
        }
        member.memberId = cleanMemberId;
        if (isMainAdmin) {
          if (!db.admin) db.admin = {} as any;
          (db.admin as any).username = cleanMemberId;
          (db.admin as any).memberId = cleanMemberId;
          await revokeAllSessionsForAccount(db, { role: 'MAIN_ADMIN' });
        }
      }
    }

    // Handle Password Update
    if (targetPass && String(targetPass).trim()) {
      const cleanPass = String(targetPass).trim();
      if (cleanPass.length < 4) {
        return res.status(400).json({ error: 'New password must be at least 4 characters.' });
      }
      applyCredentialUpdate(db, {
        id: member.id,
        role: member.role,
        memberId: member.memberId,
        mobile: member.mobile,
        email: member.email,
        newPassword: cleanPass
      });
      await revokeAllSessionsForAccount(db, {
        id: member.id,
        role: member.role,
        memberId: member.memberId,
        mobile: member.mobile,
        email: member.email
      });
    }

    if (name) member.name = String(name).trim();
    if (role) member.role = role as MemberRole;
    if (mobile) {
      const cleanMobile = String(mobile).replace(/[^0-9]/g, '').slice(-10);
      if (!isMainAdmin && cleanMobile.length !== 10) {
        return res.status(400).json({ error: 'Please enter a valid 10-digit mobile number.' });
      }
      const partyMobileConflict = member.role !== 'MAIN_ADMIN' && (((db as any).mountingPcbParties || []) as any[]).some(party => normalizeMobileDigits(party.phone || party.mobile || party.memberId) === cleanMobile);
      const dup = partyMobileConflict || (db.members || []).some(m => m.id !== member.id && normalizeMobileDigits(m.mobile) === cleanMobile);
      if (dup) {
        return res.status(400).json({ error: 'Another member is already registered with this mobile number.' });
      }
      member.mobile = cleanMobile;
      if (isMainAdmin) {
        if (!db.admin) db.admin = {} as any;
        db.admin.mobile = cleanMobile;
      } else {
        member.memberId = cleanMobile;
      }
    }
    if (email !== undefined) {
      member.email = email ? String(email).trim().toLowerCase() : undefined;
      if (isMainAdmin && email) {
        if (!db.admin) db.admin = {} as any;
        db.admin.email = String(email).trim().toLowerCase();
      }
    }
    if (department !== undefined) member.department = department ? String(department).trim() : undefined;
    if (req.body.photoUrl !== undefined) member.photoUrl = req.body.photoUrl ? String(req.body.photoUrl).trim() : undefined;
    if (req.body.avatarUrl !== undefined) member.avatarUrl = req.body.avatarUrl ? String(req.body.avatarUrl).trim() : undefined;
    if (canPlaceDirectFactoryOrder !== undefined) member.canPlaceDirectFactoryOrder = Boolean(canPlaceDirectFactoryOrder);
    if (canPlaceCustomOrder !== undefined) member.canPlaceCustomOrder = Boolean(canPlaceCustomOrder);
    if (canViewOrderHistoryTimeline !== undefined) member.canViewOrderHistoryTimeline = Boolean(canViewOrderHistoryTimeline);
    if (canViewAccountingData !== undefined) member.canViewAccountingData = Boolean(canViewAccountingData);
    if (canEditOrders !== undefined) member.canEditOrders = Boolean(canEditOrders);
    if (monthlyTarget !== undefined) {
      (member as any).monthlyTarget = Number(monthlyTarget) || 0;
    }
    if (monthlyVisitTarget !== undefined) {
      (member as any).monthlyVisitTarget = Number(monthlyVisitTarget) || 0;
    }
    if (monthlyInquiryTarget !== undefined) {
      (member as any).monthlyInquiryTarget = Number(monthlyInquiryTarget) || 0;
    }
    if (monthlyOrderTarget !== undefined) {
      (member as any).monthlyOrderTarget = Number(monthlyOrderTarget) || 0;
    }
    if (monthlyAmountTarget !== undefined) {
      (member as any).monthlyAmountTarget = Number(monthlyAmountTarget) || 0;
    }

    // Keep the canonical member profile and its linked Sales Rep record synchronized.
    if (linkedSalesRep && (['SALES_REPRESENTATIVE', 'SALES_HEAD'].includes(originalRole) || ['SALES_REPRESENTATIVE', 'SALES_HEAD'].includes(member.role))) {
      const rep = linkedSalesRep;
      rep.role = member.role;
      rep.name = member.name;
      rep.employeeId = member.memberId;
      if (mobile) rep.mobile = normalizeMobile(String(member.mobile || ''));
      if (email !== undefined) rep.email = member.email || '';
      rep.status = member.status || rep.status;
      syncSalesRepFullReferences(db, rep, originalMemberMobile);
      if (req.body.photoUrl !== undefined) rep.photoUrl = member.photoUrl;
      if (req.body.avatarUrl !== undefined) rep.avatarUrl = member.avatarUrl;
      if (canPlaceDirectFactoryOrder !== undefined) rep.canPlaceDirectFactoryOrder = member.canPlaceDirectFactoryOrder;
      if (canPlaceCustomOrder !== undefined) rep.canPlaceCustomOrder = member.canPlaceCustomOrder;
      if (canViewOrderHistoryTimeline !== undefined) rep.canViewOrderHistoryTimeline = member.canViewOrderHistoryTimeline;
      if (canViewAccountingData !== undefined) rep.canViewAccountingData = member.canViewAccountingData;
      if (canEditOrders !== undefined) rep.canEditOrders = member.canEditOrders;
      if (monthlyTarget !== undefined) rep.monthlyTarget = Number(monthlyTarget);
      if (monthlyVisitTarget !== undefined) rep.monthlyVisitTarget = Number(monthlyVisitTarget);
      if (monthlyInquiryTarget !== undefined) rep.monthlyInquiryTarget = Number(monthlyInquiryTarget);
      if (monthlyOrderTarget !== undefined) rep.monthlyOrderTarget = Number(monthlyOrderTarget);
      if (monthlyAmountTarget !== undefined) rep.monthlyAmountTarget = Number(monthlyAmountTarget);
    }

    const loginIdentityChanged =
      normalizeMobileDigits(originalMemberMobile) !== normalizeMobileDigits(member.mobile) ||
      originalMemberId.toLowerCase() !== String(member.memberId || '').trim().toLowerCase() ||
      String(originalRole || '').toUpperCase() !== String(member.role || '').toUpperCase();
    if (loginIdentityChanged && !String(targetPass || '').trim() && !isMainAdmin) {
      await revokeAllSessionsForAccount(db, {
        id: member.id,
        role: originalRole,
        memberId: originalMemberId,
        mobile: originalMemberMobile,
        email: member.email
      });
    }

    logAudit(db, 'Super Admin', 'super_admin', 'ADMIN_ACTION', `Updated member details: ${member.name} (${member.memberId})`, getClientIp(req));
    const saveCompleted = await saveDatabase(db);
    if (saveCompleted !== false && accountingPermissionChanged) {
      notifyAccountPermissionsChanged([
        member.id, member.memberId, member.mobile, originalMemberId, originalMemberMobile,
        linkedSalesRep?.id, linkedSalesRep?.employeeId, linkedSalesRep?.mobile, linkedSalesRep?.email
      ]);
    }

    return res.json({ success: true, member: sanitizeUser(member) });
  });

  // Admin Reset Member Password with Direct WhatsApp Credential Link
  router.post('/members/:id/reset-password', requireRoles('MAIN_ADMIN'), async (req: Request, res: Response) => {
    const db = ensureCrmDataInitialized(getDatabase());
    const { id } = req.params;
    const { newPassword } = req.body;

    if (!newPassword || String(newPassword).trim().length < 4) {
      return res.status(400).json({ error: 'Password must be at least 4 characters.' });
    }

    const party = (((db as any).mountingPcbParties || []) as any[]).find(record => record.id === id || normalizeMobileDigits(record.memberId || record.phone) === normalizeMobileDigits(id));
    if (party) {
      const trimmedPass = String(newPassword).trim();
      if (trimmedPass.length < 6 || trimmedPass.length > 100) return res.status(400).json({ error: 'Password must be between 6 and 100 characters.' });
      party.passwordHash = hashPassword(trimmedPass); party.encryptedPassword = encryptPasswordForReveal(trimmedPass);
      party.passwordVersion = Number(party.passwordVersion || 0) + 1; party.passwordUpdatedAt = new Date().toISOString();
      await revokeMatchingSessions(session => String(session.role || '').toUpperCase() === 'PCB_JOB_WORK_PARTY' && (session.userId === party.id || normalizeMobileDigits(session.identifier) === normalizeMobileDigits(party.phone)));
      logAudit(db, 'Super Admin', 'super_admin', 'PASSWORD_CHANGE', `Admin reset password for PCB job-work party: ${party.name} (${party.memberId})`, getClientIp(req));
      saveDatabase(db);
      const cleanMobile = normalizeMobileDigits(party.phone);
      const targetMobile = cleanMobile.startsWith('91') ? cleanMobile : `91${cleanMobile.slice(-10)}`;
      const waText = `*Lacto Enterprise • HOC Lighting*\n*Job-work Party Access Reset*\n\n🏢 *Party:* ${party.name}\n🆔 *Login ID:* ${party.memberId}\n🔑 *New Password:* ${trimmedPass}\n\n🔗 *Login Portal:* https://hoclight.in/#auth`;
      return res.json({ success: true, message: `Password for ${party.name} updated successfully.`, member: mountingPcbPartyAdminMember(party), waShareUrl: `https://wa.me/${targetMobile}?text=${encodeURIComponent(waText)}` });
    }

    const member = (db.members || []).find(m => m.id === id || m.memberId === id);
    if (!member) {
      return res.status(404).json({ error: 'Member not found.' });
    }

    const trimmedPass = String(newPassword).trim();
    applyCredentialUpdate(db, {
      id: member.id,
      role: member.role,
      memberId: member.memberId,
      mobile: member.mobile,
      email: member.email,
      newPassword: trimmedPass
    });
    await revokeAllSessionsForAccount(db, {
      id: member.id,
      role: member.role,
      memberId: member.memberId,
      mobile: member.mobile,
      email: member.email
    });

    logAudit(db, 'Super Admin', 'super_admin', 'PASSWORD_CHANGE', `Admin reset password for member: ${member.name} (${member.memberId})`, getClientIp(req));
    saveDatabase(db);

    // Format one-time WhatsApp message link for credentials dispatch
    const cleanMobile = (member.mobile || '').replace(/[^0-9]/g, '');
    const targetMobile = cleanMobile.startsWith('91') ? cleanMobile : `91${cleanMobile.slice(-10)}`;
    const waText = `*Lacto Enterprise • HOC Lighting*\n*Staff Member Access Reset*\n\n👤 *Name:* ${member.name}\n🆔 *Member ID:* ${member.memberId}\n🔑 *New Password:* ${trimmedPass}\n🏢 *Role:* ${member.role}\n\n🔗 *Login Portal:* https://hoclight.in/#auth`;
    const waShareUrl = `https://wa.me/${targetMobile}?text=${encodeURIComponent(waText)}`;

    return res.json({
      success: true,
      message: `Password for ${member.name} updated successfully.`,
      member: sanitizeUser(member),
      waShareUrl
    });
  });

  // Delete Member Endpoint
  router.delete('/members/:id', requireRoles('MAIN_ADMIN'), async (req: Request, res: Response) => {
    const db = ensureCrmDataInitialized(getDatabase());
    const { id } = req.params;

    const partyIndex = (((db as any).mountingPcbParties || []) as any[]).findIndex(record => record.id === id || normalizeMobileDigits(record.memberId || record.phone) === normalizeMobileDigits(id));
    if (partyIndex !== -1) {
      const party = (db as any).mountingPcbParties[partyIndex];
      const hasLedger = (((db as any).mountingPcbJobWorkTransactions || []) as any[]).some(tx => tx.partyId === party.id);
      if (hasLedger) return res.status(409).json({ error: 'This party has PCB job-work history and cannot be deleted. Deactivate the account instead.' });
      (db as any).mountingPcbParties.splice(partyIndex, 1);
      await revokeMatchingSessions(session => String(session.role || '').toUpperCase() === 'PCB_JOB_WORK_PARTY' && (session.userId === party.id || normalizeMobileDigits(session.identifier) === normalizeMobileDigits(party.phone)));
      logAudit(db, 'Super Admin', 'super_admin', 'ADMIN_ACTION', `Deleted PCB job-work party: ${party.name} (${party.memberId})`, getClientIp(req));
      saveDatabase(db);
      return res.json({ success: true, message: `PCB job-work party ${party.name} deleted successfully.` });
    }
    const idx = (db.members || []).findIndex(m => m.id === id || m.memberId === id);
    if (idx === -1) {
      return res.status(404).json({ error: 'Member not found.' });
    }

    const member = db.members[idx];
    if (member.role === 'MAIN_ADMIN' || member.memberId === 'admin' || member.id === 'member-admin-1') {
      return res.status(403).json({ error: 'Primary Master Admin account cannot be deleted.' });
    }

    const deletedMember = db.members.splice(idx, 1)[0];
    const linkedRep = findSalesRepForMember(db, deletedMember);
    db.deletedMemberIds = addDeletedRecordIds(db.deletedMemberIds, [deletedMember.id]);
    if (linkedRep) {
      db.salesReps = (db.salesReps || []).filter((rep: any) => rep.id !== linkedRep.id);
      db.deletedSalesRepIds = addDeletedRecordIds(db.deletedSalesRepIds, [linkedRep.id]);
    }

    await revokeMatchingSessions(session => Boolean(session.userId === deletedMember.id || session.userId === deletedMember.memberId || (linkedRep && session.userId === linkedRep.id)));

    logAudit(db, 'Super Admin', 'super_admin', 'ADMIN_ACTION', `Deleted member: ${deletedMember.name} (${deletedMember.memberId})`, getClientIp(req));
    saveDatabase(db);

    return res.json({ success: true, message: `Member ${deletedMember.name} (${deletedMember.memberId}) deleted successfully.` });
  });

  // ==========================================
  // FACTORY & SALES WORKFLOW: UNIVERSAL HOLD, RESUME & ADMIN APPROVAL GATE
  // ==========================================
  router.post('/orders/:id/hold', (req: Request, res: Response) => {
    const db = ensureCrmDataInitialized(getDatabase());
    const { id } = req.params;
    const { reason, heldBy, heldByRole } = req.body;

    if (!reason || !String(reason).trim()) {
      return res.status(400).json({ error: 'Hold reason is mandatory.' });
    }

    const order = (db.orders || []).find(o => o.id === id || o.masterOrderId === id);
    if (!order) {
      return res.status(404).json({ error: 'Master Order not found.' });
    }

    if (!checkAndBumpOrderVersionRequest(req, res, db, order)) return;
    const operatorName = orderAuditContext.getStore()?.actorName || heldBy || 'Team Member';
    const operatorRole = orderAuditContext.getStore()?.actorRole || heldByRole || 'OPERATIONS';
    const cleanReason = String(reason).trim();

    order.isHold = true;
    order.holdStatus = 'ON_HOLD';
    order.holdReason = cleanReason;
    order.holdBy = operatorName;
    order.holdAt = new Date().toISOString();

    const holdEntry: HoldRecord = {
      id: `hold-${Date.now()}`,
      heldAt: order.holdAt,
      heldBy: operatorName,
      heldByRole: operatorRole,
      reason: cleanReason,
      stageAtHold: order.factoryStage || order.orderStatus
    };

    if (!order.holdHistory) order.holdHistory = [];
    order.holdHistory.push(holdEntry);

    appendOrderAudit(
      order,
      'ORDER_ON_HOLD',
      'Order Placed On Hold (Suspended)',
      `Order placed on hold by ${operatorName} (${operatorRole}). Stage: ${holdEntry.stageAtHold}. Reason: "${cleanReason}"`,
      operatorName,
      operatorRole,
      { reason: cleanReason, stageAtHold: holdEntry.stageAtHold }
    );

    logAudit(db, operatorName, 'factory_manager', 'ADMIN_ACTION', `Order ${order.id} placed ON HOLD: ${cleanReason}`, getClientIp(req));
    saveDatabase(db);

    return res.json({ success: true, order, message: 'Order successfully placed on hold.' });
  });

  router.post('/orders/:id/resume', (req: Request, res: Response) => {
    const db = ensureCrmDataInitialized(getDatabase());
    const { id } = req.params;
    const { resumedBy, resumedByRole, resumeNotes } = req.body;

    const order = (db.orders || []).find(o => o.id === id || o.masterOrderId === id);
    if (!order) {
      return res.status(404).json({ error: 'Master Order not found.' });
    }

    if (!checkAndBumpOrderVersionRequest(req, res, db, order)) return;
    const operatorName = orderAuditContext.getStore()?.actorName || resumedBy || 'Team Member';
    const operatorRole = orderAuditContext.getStore()?.actorRole || resumedByRole || 'OPERATIONS';
    const oldReason = order.holdReason;

    order.isHold = false;
    order.holdStatus = 'RESUMED';
    order.holdReason = undefined;
    order.holdBy = undefined;
    order.holdAt = undefined;

    if (order.holdHistory && order.holdHistory.length > 0) {
      const latestHold = order.holdHistory[order.holdHistory.length - 1];
      latestHold.resumedAt = new Date().toISOString();
      latestHold.resumedBy = operatorName;
      latestHold.resumedByRole = operatorRole;
      latestHold.resumeNotes = resumeNotes || 'Hold resolved and operations resumed';
    }

    appendOrderAudit(
      order,
      'ORDER_RESUMED',
      'Order Resumed from Hold',
      `Order resumed by ${operatorName} (${operatorRole}). Resumption Notes: "${resumeNotes || 'Operations resumed'}". Prior reason: "${oldReason || 'N/A'}"`,
      operatorName,
      operatorRole,
      { resumeNotes, previousReason: oldReason }
    );

    logAudit(db, operatorName, 'factory_manager', 'ADMIN_ACTION', `Order ${order.id} RESUMED from hold`, getClientIp(req));
    saveDatabase(db);

    return res.json({ success: true, order, message: 'Order successfully resumed from hold.' });
  });

  // Request Admin Approval (Partial Acceptance, Rejection, or Cancellation)
  router.post('/orders/:id/request-approval', async (req: Request, res: Response) => {
    const db = ensureCrmDataInitialized(getDatabase());
    const { id } = req.params;
    const { type, requestedQuantity, totalQuantity, division, reason, requestedBy, requestedByRole } = req.body;

    if (!type || !reason || !String(reason).trim()) {
      return res.status(400).json({ error: 'Approval type and mandatory reason are required.' });
    }

    const order = (db.orders || []).find(o => o.id === id || o.masterOrderId === id);
    if (!order) {
      return res.status(404).json({ error: 'Master Order not found.' });
    }

    const approvalRequestSnapshot = {
      order: structuredClone(order), approvalRequests: structuredClone(db.approvalRequests || []),
      orderRequests: structuredClone(db.orderRequests || []), notifications: structuredClone(db.notifications || []),
      dashboardAlerts: structuredClone(db.settings?.dashboardAlerts || []), auditLogs: structuredClone(db.auditLogs || [])
    };
    const reqType = type as 'PARTIAL_ACCEPT' | 'REJECT' | 'CANCEL';
    const cancellationCleanup = reqType === 'CANCEL' ? deduplicatePendingCancellationRequests(db, order) : false;
    const approvalRequestCleanup = deduplicatePendingApprovalRequests(db, order, reqType);
    const orderKey = order.masterOrderId || order.id;
    const existingPendingApproval = [
      ...(order.pendingApproval ? [order.pendingApproval] : []),
      ...(order.approvalHistory || []),
      ...(db.approvalRequests || []),
      ...(reqType === 'CANCEL' ? (order.modificationRequests || []).filter((request: any) => isCancellationType(request.requestType)) : []),
      ...(reqType === 'CANCEL' ? (db.orderRequests || []).filter((request: any) => isCancellationType(request.requestType)) : [])
    ].find((request: any) =>
      request?.status === 'PENDING' &&
      (reqType === 'CANCEL'
        ? (isCancellationType(request.type || request.requestType) &&
          (String(request.orderId || '') === String(order.id) || String(request.masterOrderId || '') === String(orderKey)))
        : String(request.type || '').toUpperCase() === reqType &&
          (String(request.orderId || '') === String(order.id) || String(request.masterOrderId || '') === String(orderKey)))
    );
    if (existingPendingApproval) {
      if (approvalRequestCleanup || cancellationCleanup) saveDatabase(db);
      return res.status(409).json({
        success: false,
        error: 'Request already submitted. Please wait for Admin approval.',
        approvalRequest: existingPendingApproval
      });
    }

    const statusMap: Record<string, 'PENDING_PARTIAL' | 'PENDING_REJECTION' | 'PENDING_CANCELLATION'> = {
      'PARTIAL_ACCEPT': 'PENDING_PARTIAL',
      'REJECT': 'PENDING_REJECTION',
      'CANCEL': 'PENDING_CANCELLATION'
    };

    if (!checkAndBumpOrderVersionRequest(req, res, db, order)) return;
    const approvalReq: OrderApprovalRequest = {
      id: `appr-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      orderId: order.id,
      masterOrderId: order.masterOrderId || order.id,
      type: reqType,
      requestedBy: orderAuditContext.getStore()?.actorName || requestedBy || 'Department Operator',
      requestedByRole: orderAuditContext.getStore()?.actorRole || requestedByRole || 'OPERATIONS',
      requestedAt: new Date().toISOString(),
      requestedQuantity: requestedQuantity ? Number(requestedQuantity) : undefined,
      totalQuantity: totalQuantity ? Number(totalQuantity) : undefined,
      division,
      reason: String(reason).trim(),
      status: 'PENDING'
    };

    order.approvalPendingStatus = statusMap[reqType];
    if (reqType === 'CANCEL') {
      order.cancellationStatus = 'PENDING';
      order.cancellationReason = approvalReq.reason;
      createCancellationReviewAlert(db, order, approvalReq);
    }
    order.pendingApproval = approvalReq;
    if (!order.approvalHistory) order.approvalHistory = [];
    order.approvalHistory.push(approvalReq);

    if (!db.approvalRequests) db.approvalRequests = [];
    db.approvalRequests.unshift(approvalReq);

    const titleMap: Record<string, string> = {
      'PARTIAL_ACCEPT': 'Admin Approval Requested: Partial Acceptance',
      'REJECT': 'Admin Approval Requested: Order Rejection',
      'CANCEL': 'Admin Approval Requested: Order Cancellation'
    };

    appendOrderAudit(
      order,
      'ADMIN_APPROVAL_REQUESTED',
      titleMap[reqType] || 'Admin Approval Requested',
      `${approvalReq.requestedBy} (${approvalReq.requestedByRole}) requested ${reqType.replace('_', ' ')}. Reason: "${approvalReq.reason}". Awaiting Main Admin review.`,
      approvalReq.requestedBy,
      approvalReq.requestedByRole,
      { type: reqType, reason: approvalReq.reason, requestedQuantity, totalQuantity }
    );

    // Notify Main Admin
    if (!db.notifications) db.notifications = [];
    db.notifications.unshift({
      id: `notif-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      recipientRole: 'MAIN_ADMIN',
      title: `Admin Approval Required: ${reqType.replace('_', ' ')}`,
      message: `Order #${order.masterOrderId || order.id} (${order.customerShopName || order.customerName}): "${approvalReq.reason}"`,
      type: 'order',
      masterOrderId: order.masterOrderId || order.id,
      read: false,
      createdAt: new Date().toISOString()
    });

    logAudit(db, approvalReq.requestedBy, 'admin', 'REQUEST_CREATED', `Created ${reqType} approval request for Order #${order.masterOrderId || order.id}`, getClientIp(req));
    let approvalRequestPersisted: boolean | void;
    try { approvalRequestPersisted = await saveDatabase(db); } catch { approvalRequestPersisted = false; }
    if (approvalRequestPersisted === false) {
      Object.assign(order, approvalRequestSnapshot.order);
      db.approvalRequests = approvalRequestSnapshot.approvalRequests;
      db.orderRequests = approvalRequestSnapshot.orderRequests;
      db.notifications = approvalRequestSnapshot.notifications;
      if (!db.settings) db.settings = {};
      db.settings.dashboardAlerts = approvalRequestSnapshot.dashboardAlerts;
      db.auditLogs = approvalRequestSnapshot.auditLogs;
      return res.status(503).json({ error: 'PERSISTENCE_FAILED', message: 'The approval request was not confirmed in storage. Refresh before retrying.' });
    }

    return res.json({
      success: true,
      approvalRequest: approvalReq,
      order,
      message: `Request for ${reqType.replace('_', ' ')} submitted for Main Admin approval.`
    });
  });

  // Main Admin Decision on Pending Approval Request
  router.post('/orders/:id/admin-approval-decision', requireRoles('MAIN_ADMIN', 'ADMIN'), async (req: Request, res: Response) => {
    const db = ensureCrmDataInitialized(getDatabase());
    const { id } = req.params;
    const { decision, adminNotes } = req.body;
    const adminActor = (req as any).user || {};

    const order = (db.orders || []).find(o => o.id === id || o.masterOrderId === id);
    if (!order) {
      return res.status(404).json({ error: 'Master Order not found.' });
    }

    if (!order.pendingApproval && (!order.approvalHistory || order.approvalHistory.length === 0)) {
      return res.status(400).json({ error: 'No pending approval request found on this order.' });
    }

    if (!['APPROVE', 'REJECT', 'DECLINE'].includes(String(decision))) return res.status(400).json({ error: 'Decision must be APPROVE or REJECT.' });
    const currentReq = order.pendingApproval || [...(order.approvalHistory || [])].reverse().find(request => request.status === 'PENDING');
    if (!currentReq || currentReq.status !== 'PENDING') {
      return res.status(409).json({ error: 'No pending approval request remains for this order.' });
    }
    const approvalCommitSnapshot = {
      order: structuredClone(order),
      approvalRequests: structuredClone(db.approvalRequests || []),
      materialRequests: structuredClone(db.materialRequests || []),
      notifications: structuredClone(db.notifications || []),
      dashboardAlerts: structuredClone(db.settings?.dashboardAlerts || []),
      auditLogs: structuredClone(db.auditLogs || [])
    };
    if (!checkAndBumpOrderVersionRequest(req, res, db, order)) return;
    // Keep the active workflow position before cancellation makes the order terminal.
    const activeStageBeforeDecision = String(order.factoryStage || '').toLowerCase();
    const activeDivisionBeforeDecision = String(order.factoryDivision || '').toUpperCase();
    const isApprove = decision === 'APPROVE';
    const reviewer = String(adminActor.name || adminActor.identifier || 'Main Admin');
    const notes = adminNotes || (isApprove ? 'Approved by Main Admin' : 'Declined by Main Admin');

    currentReq.status = isApprove ? 'APPROVED' : 'DECLINED';
    currentReq.adminDecisionBy = reviewer;
    currentReq.adminDecisionAt = new Date().toISOString();
    currentReq.adminNotes = notes;

    // pendingApproval and approvalHistory are separate serialized objects. Update both so
    // the Admin queue cannot resurrect a stale PENDING copy after refresh.
    for (const historicalRequest of order.approvalHistory || []) {
      if (historicalRequest.id === currentReq.id) {
        historicalRequest.status = currentReq.status;
        historicalRequest.adminDecisionBy = reviewer;
        historicalRequest.adminDecisionAt = currentReq.adminDecisionAt;
        historicalRequest.adminNotes = notes;
      }
    }

    // Update in global db.approvalRequests
    if (!db.approvalRequests) db.approvalRequests = [];
    {
      const match = db.approvalRequests.find(r => r.id === currentReq.id);
      if (match) {
        match.status = currentReq.status;
        match.adminDecisionBy = reviewer;
        match.adminDecisionAt = currentReq.adminDecisionAt;
        match.adminNotes = notes;
      } else db.approvalRequests.unshift({ ...currentReq });
    }

    order.approvalPendingStatus = 'NONE';
    order.pendingApproval = undefined;

    if (isApprove) {
      if (currentReq.type === 'PARTIAL_ACCEPT') {
        const accQty = currentReq.requestedQuantity || 0;
        const totalQty = currentReq.totalQuantity || 100;
        order.factoryAcceptanceStatus = 'PARTIAL_ACCEPTED';
        order.acceptedQuantity = accQty;
        order.balanceQuantity = Math.max(0, totalQty - accQty);
        order.factoryDivision = currentReq.division || 'RAW_MATERIAL';
        order.factoryStage = order.factoryDivision === 'RAW_MATERIAL' ? 'material_skd' : 'material_requested';
        if (!order.materialStatus) order.materialStatus = 'REQUESTED';

        // Create material request for Store Keeper
        if (!db.materialRequests) db.materialRequests = [];
        db.materialRequests.unshift({
          id: `mat-req-${Date.now()}`,
          masterOrderId: order.masterOrderId || order.id,
          productModel: order.items?.[0]?.modelNumber || 'Custom Model',
          materialType: order.factoryDivision === 'RAW_MATERIAL' ? 'SKD' : 'RAW_MATERIAL',
          requiredMaterial: (order.items || []).map(i => `${i.productName} (${i.modelNumber}): Qty ${i.quantity}`).join('; '),
          requestedQuantity: accQty,
          availableQuantity: accQty,
          issuedQuantity: 0,
          balanceQuantity: accQty,
          status: 'PENDING',
          requesterId: reviewer,
          requesterName: reviewer,
          createdAt: new Date().toISOString()
        });

        appendOrderAudit(
          order,
          'ADMIN_APPROVED_PARTIAL',
          'Main Admin Approved Partial Acceptance ✓',
          `Main Admin ${reviewer} APPROVED partial acceptance (${accQty}/${totalQty} units). Order routed to ${order.factoryDivision}. Notes: "${notes}"`,
          reviewer,
          'MAIN_ADMIN',
          { acceptedQuantity: accQty, totalQuantity: totalQty, notes }
        );
      } else if (currentReq.type === 'REJECT' || currentReq.type === 'CANCEL') {
        order.factoryAcceptanceStatus = 'REJECTED';
        order.orderStatus = 'cancelled';
        order.factoryStage = 'cancelled';
        order.cancellationStatus = 'APPROVED';
        order.cancellationReason = currentReq.reason;
        (db.materialRequests || []).filter((r: any) => r.masterOrderId === (order.masterOrderId || order.id) && r.status !== 'ISSUED' && r.status !== 'COMPLETED').forEach((r: any) => { r.status = 'CANCELLED'; });
        appendOrderAudit(
          order,
          'ADMIN_APPROVED_CANCELLATION',
          'Main Admin Approved Order Cancellation ✗',
          `Main Admin ${reviewer} APPROVED order cancellation. Reason: "${currentReq.reason}". Admin Remarks: "${notes}"`,
          reviewer,
          'MAIN_ADMIN',
          { reason: currentReq.reason, notes }
        );
        const now = new Date().toISOString();
        const currentStage = activeStageBeforeDecision;
        const currentDivision = activeDivisionBeforeDecision;
        // Only notify the actual order owner and departments that had this order in
        // an active queue. Never broadcast cancellation notices to all staff, Admin, or customers.
        const activeRoles = new Set<string>();
        const storeWorkActive = currentDivision === 'RAW_MATERIAL' ||
          ['material_skd', 'material_requested', 'material_request', 'material_pending', 'awaiting_store_issue', 'store_issue'].includes(currentStage) ||
          ['PENDING', 'REQUESTED', 'PARTIAL_ISSUED'].includes(String(order.materialStatus || '').toUpperCase());
        const productionWorkActive = currentDivision === 'PRODUCTION_LINE' ||
          ['in_production', 'production', 'qc', 'qc_inspection', 'packing', 'packed', 'parcel_packed', 'dispatch'].includes(currentStage);
        const accountingWorkActive = String(order.stockJournalStatus || '').toUpperCase() === 'PENDING' ||
          String(order.billingStatus || '').toUpperCase() === 'BILLING_PENDING' ||
          (Boolean(order.piRequired) && ['PI_PENDING', 'PI_CREATED', 'PI_VERIFICATION_PENDING', 'PI_REVISION_REQUIRED'].includes(String(order.piStatus || '').toUpperCase())) ||
          ['billing', 'stock_journal', 'stock_general'].includes(currentStage);
        if (storeWorkActive) activeRoles.add('STORE_KEEPER_WAREHOUSE');
        if (productionWorkActive) activeRoles.add('PRODUCTION_TEAM');
        if (accountingWorkActive) activeRoles.add('ACCOUNTING');
        activeRoles.add('FACTORY_MANAGER');
        activeRoles.add('FACTORY_HEAD');
        const activeDepartmentNames: Record<string, string> = {
          FACTORY_MANAGER: 'Factory Operations',
          FACTORY_HEAD: 'Factory Operations',
          PRODUCTION_TEAM: 'Production Line',
          STORE_KEEPER_WAREHOUSE: 'Store / Raw Material',
          ACCOUNTING: 'Accounting (PI / Stock Journal / Billing)'
        };
        const affectedMembers = (db.members || []).filter((member: any) =>
          member.status !== 'inactive' && activeRoles.has(String(member.role || '').toUpperCase()) &&
          String(member.id) !== 'member-admin-1'
        );
        const targetUsers = new Map<string, string>();
        for (const member of affectedMembers) targetUsers.set(String(member.id), String(member.role));
        for (const member of (db.members || []).filter((entry: any) =>
          entry.status !== 'inactive' && String(entry.role || '').toUpperCase() === 'SALES_HEAD'
        )) targetUsers.set(String(member.id), String(member.role));
        if (order.salesRepId) targetUsers.set(String(order.salesRepId), 'SALES_REPRESENTATIVE');
        const orderNumber = order.masterOrderId || order.id;
        const customerLabel = order.customerShopName || order.customerName || 'Customer';
        const cancellationDetails = [
          `Customer: ${customerLabel}${order.customerName ? ` · ${order.customerName}` : ''}`,
          `Order items: ${(order.items || []).map((item: any) => `${item.productName || item.modelNumber || item.itemName || 'Item'}${item.modelNumber && item.productName !== item.modelNumber ? ` (${item.modelNumber})` : ''} · ${item.quantity || 0} ${item.unit || 'pcs'}${item.supplyType ? ` · ${item.supplyType}` : ''}`).join('; ') || 'No item details recorded'}`,
          `Active departments at cancellation: ${Array.from(activeRoles).filter(role => activeDepartmentNames[role]).map(role => activeDepartmentNames[role]).join(', ')}`,
          `Cancellation requested by: ${currentReq.requestedBy || currentReq.requestedByRole || 'Staff'}`,
          `Reason: ${currentReq.reason || order.cancellationReason || 'Cancellation approved by Admin'}`,
          `Admin approved by: ${reviewer}`,
          `Admin note: ${notes}`,
          'This order is terminal. Do not produce, issue material, bill, dispatch, edit, or forward it.'
        ];
        if (!db.settings) db.settings = {};
        if (!Array.isArray(db.settings.dashboardAlerts)) db.settings.dashboardAlerts = [];
        const cancelAlertId = crypto.randomUUID();
        const cancellationAlert = {
          id: cancelAlertId,
          eventId: cancelAlertId,
          eventType: 'ORDER_CANCELLED',
          title: `Order #${orderNumber} cancelled · Review required`,
          orderId: orderNumber,
          masterOrderId: orderNumber,
          customerShopName: customerLabel,
          customerName: order.customerName || '',
          updatedBy: reviewer,
          message: `Order #${orderNumber} for ${customerLabel} was cancelled by Admin.`,
          details: cancellationDetails,
          division: 'BOTH',
          targetDepartment: Array.from(activeRoles).filter(role => activeDepartmentNames[role]).map(role => activeDepartmentNames[role]).join(', '),
          activeDepartments: Array.from(activeRoles),
          targetStage: currentStage,
          targetDivision: currentDivision,
          recipientIds: Array.from(targetUsers.keys()),
          colorVariant: 'cancellation',
          createdAt: now,
          updatedByRole: 'MAIN_ADMIN',
          acknowledgedBy: [],
          requiresAcknowledgement: true
        };
        db.settings.dashboardAlerts.unshift(cancellationAlert);
        addBlockingAlertNotifications(db as ExtendedDatabase, cancellationAlert,
          Array.from(targetUsers, ([recipientId, recipientRole]) => ({ id: recipientId, role: recipientRole })));
      }
    } else {
      order.cancellationStatus = 'REJECTED';
      order.approvalPendingStatus = 'NONE';
      order.pendingApproval = undefined;
      appendOrderAudit(
        order,
        'ADMIN_DECLINED_REQUEST',
        `Main Admin Declined ${currentReq.type.replace('_', ' ')}`,
        `Main Admin ${reviewer} DECLINED the ${currentReq.type.replace('_', ' ')} request. Order returned to active status. Admin Remarks: "${notes}"`,
        reviewer,
        'MAIN_ADMIN',
        { type: currentReq.type, notes }
      );
    }

    logAudit(db, reviewer, 'admin', isApprove ? 'REQUEST_APPROVED' : 'REQUEST_REJECTED', 
      `Main Admin ${decision} request ${currentReq.id} for Order #${order.masterOrderId || order.id}`, 
      getClientIp(req)
    );
    let decisionPersisted: boolean | void;
    try { decisionPersisted = await saveDatabase(db); } catch { decisionPersisted = false; }
    if (decisionPersisted === false) {
      Object.assign(order, approvalCommitSnapshot.order);
      db.approvalRequests = approvalCommitSnapshot.approvalRequests;
      db.materialRequests = approvalCommitSnapshot.materialRequests;
      db.notifications = approvalCommitSnapshot.notifications;
      if (!db.settings) db.settings = {};
      db.settings.dashboardAlerts = approvalCommitSnapshot.dashboardAlerts;
      db.auditLogs = approvalCommitSnapshot.auditLogs;
      return res.status(503).json({ error: 'PERSISTENCE_FAILED', message: 'The Admin decision was not confirmed in storage. Refresh before retrying.' });
    }

    return res.json({
      success: true,
      decision,
      order,
      message: `Admin decision recorded: ${decision}.`
    });
  });

  // Get All Approval Requests for Admin Approval Center
  router.get('/admin/approval-requests', (req: Request, res: Response) => {
    const db = ensureCrmDataInitialized(getDatabase());
    let repaired = false;
    for (const order of db.orders || []) {
      if (deduplicatePendingCancellationRequests(db, order)) repaired = true;
      if (deduplicatePendingApprovalRequests(db, order)) repaired = true;
    }
    if (repaired) saveDatabase(db);
    const requests = db.approvalRequests || [];
    return res.json(requests);
  });

  // ==========================================
  // MATERIAL / SKD REQUISITION & STORE KEEPER BOARD
  // ==========================================
  router.get('/material-requests', (req: Request, res: Response) => {
    const db = ensureCrmDataInitialized(getDatabase());
    const { masterOrderId, status } = req.query;

    let reqs = [...(db.materialRequests || [])];
    if (masterOrderId) {
      reqs = reqs.filter(r => r.masterOrderId === masterOrderId);
    }
    if (status) {
      reqs = reqs.filter(r => r.status === status);
    }
    return res.json(reqs);
  });

  router.post('/orders/:id/material-request', (req: Request, res: Response) => {
    const db = ensureCrmDataInitialized(getDatabase());
    const { id } = req.params;
    const { productModel, materialType, requiredMaterial, requestedQuantity, requesterId, requesterName } = req.body;

    const order = (db.orders || []).find(o => o.id === id || o.masterOrderId === id);
    if (!order) {
      return res.status(404).json({ error: 'Master Order not found.' });
    }

    if (!requiredMaterial || !requestedQuantity) {
      return res.status(400).json({ error: 'Required material and quantity are mandatory.' });
    }
    if (!checkAndBumpOrderVersionRequest(req, res, db, order)) return;

    const qNum = Number(requestedQuantity) || 1;
    const newReq: MaterialRequest = {
      id: `mat-req-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      masterOrderId: order.masterOrderId || order.id,
      productModel: productModel || order.items[0]?.modelNumber || 'General',
      materialType: (materialType as any) || 'SKD',
      requiredMaterial: String(requiredMaterial).trim(),
      requestedQuantity: qNum,
      availableQuantity: qNum,
      issuedQuantity: 0,
      balanceQuantity: qNum,
      status: 'PENDING',
      requesterId: requesterId || 'factory_mgr',
      requesterName: requesterName || 'Factory Manager',
      createdAt: new Date().toISOString()
    };

    if (!db.materialRequests) db.materialRequests = [];
    db.materialRequests.unshift(newReq);

    order.materialStatus = 'REQUESTED';

    // Notify Store Keeper
    if (!db.notifications) db.notifications = [];
    db.notifications.unshift({
      id: `notif-${Date.now()}`,
      recipientRole: 'STORE_KEEPER_WAREHOUSE',
      title: 'New Material / SKD Requisition',
      message: `Requisition for ${newReq.requestedQuantity} ${newReq.requiredMaterial} on Order #${order.masterOrderId || order.id}`,
      type: 'factory',
      masterOrderId: order.masterOrderId || order.id,
      read: false,
      createdAt: new Date().toISOString()
    });

    logAudit(db, newReq.requesterName, 'factory_manager', 'ADMIN_ACTION', `Created material requisition for Order ${order.id}: ${newReq.requiredMaterial} (${newReq.requestedQuantity})`, getClientIp(req));
    saveDatabase(db);

    return res.status(201).json({ success: true, materialRequest: newReq });
  });

  router.post('/material-requests/:reqId/issue', (req: Request, res: Response) => {
    const db = ensureCrmDataInitialized(getDatabase());
    const { reqId } = req.params;
    const { issuedQuantity, shortageNotes, issuedBy } = req.body;

    const reqItem = (db.materialRequests || []).find(r => r.id === reqId);
    if (!reqItem) {
      return res.status(404).json({ error: 'Material request record not found.' });
    }
    const parentOrder = (db.orders || []).find(o => o.masterOrderId === reqItem.masterOrderId || o.id === reqItem.masterOrderId);
    if (isTerminalCancelledOrder(parentOrder) || String(reqItem.status).toUpperCase() === 'CANCELLED') {
      return res.status(409).json({ error: 'Cancelled orders cannot issue materials.' });
    }
    const issueQty = Number(issuedQuantity) || 0;
    if (!Number.isFinite(issueQty) || issueQty <= 0) return res.status(400).json({ error: 'Enter a valid positive issue quantity.' });
    if (parentOrder && !checkAndBumpOrderVersionRequest(req, res, db, parentOrder)) return;
    reqItem.issuedQuantity += issueQty;
    reqItem.balanceQuantity = Math.max(0, reqItem.requestedQuantity - reqItem.issuedQuantity);
    reqItem.issuedBy = issuedBy || 'Store Keeper';
    reqItem.issuedAt = new Date().toISOString();
    if (shortageNotes) reqItem.shortageNotes = String(shortageNotes).trim();

    if (reqItem.balanceQuantity === 0) {
      reqItem.status = 'ISSUED';
    } else {
      reqItem.status = shortageNotes ? 'SHORTAGE' : 'PARTIALLY_ISSUED';
    }

    // Update parent order materialStatus
    const order = (db.orders || []).find(o => o.masterOrderId === reqItem.masterOrderId || o.id === reqItem.masterOrderId);
    if (order) {
      order.materialStatus = reqItem.status === 'ISSUED' ? 'ISSUED' : 'PARTIALLY_ISSUED';
      // Automatically advance to in_production if previously material_requested
      if (reqItem.status === 'ISSUED' && order.factoryStage === 'material_requested') {
        order.factoryStage = 'in_production';
      }
    }

    // Automatically update Stock General / Material Consumption ledger
    if (!db.stockGeneral) db.stockGeneral = [];
    const existingStock = db.stockGeneral.find(s => s.masterOrderId === reqItem.masterOrderId && s.materialName === reqItem.requiredMaterial);
    if (existingStock) {
      existingStock.issuedQuantity += issueQty;
      existingStock.consumedQuantity += issueQty;
      existingStock.balanceQuantity = Math.max(0, existingStock.requiredQuantity - existingStock.issuedQuantity);
      existingStock.updatedAt = new Date().toISOString();
    } else {
      db.stockGeneral.unshift({
        id: `stock-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        masterOrderId: reqItem.masterOrderId,
        materialName: reqItem.requiredMaterial,
        materialType: reqItem.materialType,
        requiredQuantity: reqItem.requestedQuantity,
        issuedQuantity: issueQty,
        consumedQuantity: issueQty,
        balanceQuantity: Math.max(0, reqItem.requestedQuantity - issueQty),
        updatedAt: new Date().toISOString()
      });
    }

    // Notify Production
    if (!db.notifications) db.notifications = [];
    db.notifications.unshift({
      id: `notif-${Date.now()}`,
      recipientRole: 'PRODUCTION_TEAM',
      title: 'Material Issued / Production Ready',
      message: `${issueQty} ${reqItem.requiredMaterial} issued for Order #${reqItem.masterOrderId}.`,
      type: 'factory',
      masterOrderId: reqItem.masterOrderId,
      read: false,
      createdAt: new Date().toISOString()
    });

    logAudit(db, reqItem.issuedBy || 'Store Keeper', 'store_keeper', 'ADMIN_ACTION', `Store issued ${issueQty} of ${reqItem.requiredMaterial} for Order #${reqItem.masterOrderId}`, getClientIp(req));
    saveDatabase(db);

    return res.json({ success: true, materialRequest: reqItem, order });
  });

  // Stock General / Material Consumption Board
  router.get('/stock-general', async (req: Request, res: Response) => {
    // F14: a signed-in customer must not view staff financial/audit queues.
    // Staff response shape and customer-owned /orders projections stay unchanged.
    if (String((req as any).user?.role || '').toUpperCase() === 'CUSTOMER') {
      return res.status(403).json({ error: 'Staff operational data is not available to customer accounts.' });
    }
    const db = ensureCrmDataInitialized(getDatabase());
    const { masterOrderId } = req.query;

    let items = [...(db.stockGeneral || [])];
    if (isOrdersSqlCutoverRequested()) {
      if (!isOrdersSqlCutoverEnabled()) return res.status(503).json({ error: 'Orders SQL is requested but its schema and snapshot readiness checks are not complete.' });
      const sqlItems = await loadOrderSideEffectRecordsFromMySQL('stockGeneral');
      if (!sqlItems) return res.status(503).json({ error: 'Stock General SQL read failed; refusing to serve a stale snapshot fallback.' });
      items = mergeSqlRowsOverSnapshot(sqlItems, items);
    }
    if (masterOrderId) {
      items = items.filter(s => s.masterOrderId === masterOrderId);
    }
    return res.json(items);
  });


  // ==========================================
  // MASTER ORDER TRACKING VIEW (ADMIN & ACCOUNTING)
  // ==========================================


  // Dedicated upload for PI and Invoices (PDF/Image)
  router.post('/upload/pi-document', (req: Request, res: Response) => {
    const { fileData, fileName } = req.body;
    if (!fileData) {
      return res.status(400).json({ error: 'No document data provided.' });
    }
    return res.json({
      success: true,
      fileUrl: fileData,
      fileName: fileName || 'Proforma_Invoice.pdf'
    });
  });

  router.post('/upload/invoice-pdf', (req: Request, res: Response) => {
    const { pdfData, invoiceNumber } = req.body;
    if (!pdfData) {
      return res.status(400).json({ error: 'No PDF data provided.' });
    }
    return res.json({
      success: true,
      pdfUrl: pdfData,
      invoiceNumber: invoiceNumber || 'INV-001'
    });
  });

  // Admin-only cancellation keeps the placed order and its financial/workflow history.
  router.post('/admin/orders/:id/cancel', requireRoles('MAIN_ADMIN', 'ADMIN'), async (req: Request, res: Response) => {
    const db = ensureCrmDataInitialized(getDatabase());
    const order = (db.orders || []).find(item => item.id === req.params.id || item.masterOrderId === req.params.id);
    if (!order) return res.status(404).json({ error: 'Order not found.' });
    if (isTerminalCancelledOrder(order)) return res.json({ success: true, order, unchanged: true });

    const reason = String(req.body?.reason || '').trim();
    if (!reason) return res.status(400).json({ error: 'A cancellation reason is required.' });
    const cancellationCommitSnapshot = {
      order: structuredClone(order), materialRequests: structuredClone(db.materialRequests || []),
      notifications: structuredClone(db.notifications || []), dashboardAlerts: structuredClone(db.settings?.dashboardAlerts || []),
      auditLogs: structuredClone(db.auditLogs || [])
    };
    if (!checkAndBumpOrderVersionRequest(req, res, db, order)) return;
    const previousStage = String(order.factoryStage || '');
    const previousDivision = String(order.factoryDivision || '');
    const actor = (req as any).user || {};
    const actorName = String(actor.name || actor.identifier || 'Main Admin');
    order.orderStatus = 'cancelled';
    order.factoryStage = 'cancelled';
    order.cancellationStatus = 'APPROVED';
    order.cancellationReason = reason;
    order.isCancelled = true;
    order.cancelledAt = new Date().toISOString();
    for (const request of (db.materialRequests || []).filter((entry: any) =>
      (entry.masterOrderId === (order.masterOrderId || order.id)) && !['ISSUED', 'COMPLETED'].includes(String(entry.status || '').toUpperCase()))) {
      request.status = 'CANCELLED';
    }
    notifyCustomerRequestCancellation(db, order, previousStage, previousDivision, reason, 'Cancelled by Main Admin');
    appendOrderAudit(order, 'ORDER_CANCELLED', 'Order Cancelled by Admin',
      `Main Admin ${actorName} cancelled this order. Reason: ${reason}. The order record and history were retained.`,
      actorName, 'MAIN_ADMIN', { reason, previousStage, previousDivision });
    logAudit(db, actorName, 'super_admin', 'ORDER_CANCELLED',
      `Cancelled Order #${order.masterOrderId || order.id}; record retained. Reason: ${reason}`, getClientIp(req));
    if (!db.settings) db.settings = {};
    if (!Array.isArray(db.settings.dashboardAlerts)) db.settings.dashboardAlerts = [];
    const cancellationDivision = previousDivision || 'PRODUCTION_LINE';
    const cancellationTargetRoles = cancellationDivision === 'RAW_MATERIAL'
      ? ['STORE_KEEPER_WAREHOUSE', 'FACTORY_MANAGER', 'FACTORY_HEAD', 'SALES_HEAD']
      : ['PRODUCTION_TEAM', 'FACTORY_MANAGER', 'FACTORY_HEAD', 'SALES_HEAD'];
    if (getOrderEditReviewRecipients(db.members || [], order, order).some(recipient => String(recipient.role || '').toUpperCase() === 'ACCOUNTING')) {
      cancellationTargetRoles.push('ACCOUNTING');
    }
    const cancellationEventId = crypto.randomUUID();
    const cancellationAlertId = crypto.randomUUID();
    const cancellationTargetDepartment = cancellationDivision === 'RAW_MATERIAL'
      ? 'Store / Raw Material'
      : 'Production Line';
    const cancellationDetails = [
      `Customer: ${order.customerShopName || order.customerName || 'Customer'}`,
      `Order items: ${(order.items || []).map((item: any) => `${item.productName || item.modelNumber || item.itemName || 'Item'} · ${item.quantity || 0} ${item.unit || 'pcs'}`).join('; ') || 'No item details recorded'}`,
      `Cancellation approved by: ${actorName} (Admin)`,
      `Active stage before cancellation: ${previousStage || 'unknown'} · ${cancellationTargetDepartment}`,
      `Cancellation reason: ${reason}`,
      'This order is terminal. Do not produce, issue material, bill, dispatch, edit, or forward it.'
    ];
    const cancellationAlert = {
      id: cancellationAlertId,
      eventId: cancellationEventId,
      eventType: 'ORDER_CANCELLED',
      title: `Order #${order.masterOrderId || order.id} cancelled · Review required`,
      orderId: order.masterOrderId || order.id,
      masterOrderId: order.masterOrderId || order.id,
      customerShopName: order.customerShopName || order.customerName || 'Customer',
      customerName: order.customerName || '',
      message: `Order #${order.masterOrderId || order.id} was cancelled by ${actorName}.`,
      details: cancellationDetails,
      division: cancellationDivision,
      targetDivision: cancellationDivision,
      targetDepartment: cancellationTargetDepartment,
      targetStage: previousStage || 'running',
      updatedBy: actorName,
      colorVariant: 'cancellation',
      updatedByRole: 'MAIN_ADMIN',
      recipientIds: Array.from(new Set([
        ...(db.members || [])
          .filter((member: any) => member.status !== 'inactive' && cancellationTargetRoles.includes(String(member.role || '').toUpperCase()))
          .map((member: any) => String(member.id)),
        ...(order.salesRepId && (
          (db.members || []).some((member: any) => String(member.id) === String(order.salesRepId) && member.status !== 'inactive') ||
          (db.salesReps || []).some((rep: any) => String(rep.id) === String(order.salesRepId) && rep.status !== 'inactive')
        ) ? [String(order.salesRepId)] : [])
      ])),
      createdAt: new Date().toISOString(),
      acknowledgedBy: [],
      requiresAcknowledgement: true
    };
    db.settings.dashboardAlerts.unshift(cancellationAlert);
    const cancellationRecipients = Array.from(new Set(cancellationAlert.recipientIds)).map((recipientId: any) => {
      const member = (db.members || []).find((item: any) => String(item.id) === String(recipientId));
      const salesRep = (db.salesReps || []).find((item: any) => String(item.id) === String(recipientId));
      return { id: String(recipientId), role: String(member?.role || (salesRep ? 'SALES_REPRESENTATIVE' : '')) };
    }).filter(recipient => recipient.role);
    addBlockingAlertNotifications(db as ExtendedDatabase, cancellationAlert, cancellationRecipients);
    let cancellationPersisted: boolean | void;
    try { cancellationPersisted = await saveDatabase(db); } catch { cancellationPersisted = false; }
    if (cancellationPersisted === false) {
      Object.assign(order, cancellationCommitSnapshot.order);
      db.materialRequests = cancellationCommitSnapshot.materialRequests;
      db.notifications = cancellationCommitSnapshot.notifications;
      if (!db.settings) db.settings = {};
      db.settings.dashboardAlerts = cancellationCommitSnapshot.dashboardAlerts;
      db.auditLogs = cancellationCommitSnapshot.auditLogs;
      return res.status(503).json({ error: 'PERSISTENCE_FAILED', message: 'The cancellation was not confirmed in storage. Refresh before retrying.' });
    }
    return res.json({ success: true, order, message: 'Order cancelled. Its history remains available.' });
  });

  // Admin / Sales Rep / Sales Head: Item-by-item Modification of running orders & triggering fullscreen blocking alerts
  router.put('/admin/orders/:id/modify-items', requireRoles('MAIN_ADMIN', 'ADMIN', 'SALES_HEAD', 'SALES_REPRESENTATIVE'), async (req: Request, res: Response) => {
    const db = ensureCrmDataInitialized(getDatabase());
    const { id } = req.params;
    const {
      items, customerId, customerShopName, updatedBy,
      shareInstructions, factoryInstructions, notes, piInstructions,
      customerName, customerMobile, customerCity, customerAddress, salesRepId,
      deliveryTimeline, emergencyProduction, piRequired, needChangeInPi, generatePiHere
    } = req.body;

    const order = (db.orders || []).find(o => o.id === id || o.masterOrderId === id);
    if (!order) {
      return res.status(404).json({ error: 'Order not found.' });
    }

    // Strict ownership & canEditOrders permission enforcement for Sales Representatives
    const permCheck = checkSalesRepOrderEditPermission(req, db, order, false);
    if (!permCheck.allowed) {
      return res.status(403).json({ error: permCheck.error || 'Permission denied.' });
    }

    const isCancelledValue = (value: unknown) => ['cancelled', 'canceled', 'cancel', 'cancelled_order', 'canceled_order']
      .includes(String(value || '').trim().toLowerCase().replace(/[\s-]+/g, '_'));
    const cancelled = isCancelledValue(order.orderStatus) || isCancelledValue(order.factoryStage) ||
      ['APPROVED', 'CANCELLED', 'CANCELED'].includes(String(order.cancellationStatus || '').trim().toUpperCase());
    if (cancelled) return res.status(409).json({ error: 'This order is cancelled and cannot be modified.' });

    const actorRole = String((req as any).user?.role || '').toUpperCase();
    const isAdminEditor = actorRole === 'MAIN_ADMIN' || actorRole === 'ADMIN';
    if (salesRepId !== undefined && !isAdminEditor) {
      return res.status(403).json({ error: 'Only Admin can reassign an order to a sales representative.' });
    }
    // Completed and dispatched records remain editable by Admin for corrections.
    const lockedStages = ['packing', 'packed', 'parcel_packed', 'dispatch', 'completed'];
    if (!isAdminEditor && (lockedStages.includes(order.factoryStage || '') || order.orderStatus === 'dispatched' || order.orderStatus === 'completed')) {
      return res.status(400).json({ error: 'This order is locked for non-admin edits after packing or dispatch.' });
    }

    const isRepEdit = ['SALES_REPRESENTATIVE', 'SALES_REP', 'SALES_HEAD'].includes(actorRole);
    const editorName = String((req as any).user?.name || (req as any).user?.identifier || (req as any).user?.userId || (isRepEdit ? 'Sales Representative' : 'Administrator'));
    const editorRole = actorRole;

    const selectedCustomer = customerId
      ? (db.customers || []).find(customer => String(customer.id) === String(customerId))
      : undefined;
    if (customerId && !selectedCustomer) return res.status(400).json({ error: 'Selected customer was not found.' });
    const selectedRep = salesRepId !== undefined ? (db.salesReps || []).find((rep: any) => String(rep.id) === String(salesRepId)) : undefined;
    if (salesRepId && !selectedRep) return res.status(400).json({ error: 'Selected sales representative was not found.' });
    const beforeOrderSnapshot = JSON.parse(JSON.stringify(order));
    const beforeNotifications = Array.isArray(db.notifications) ? [...db.notifications] : undefined;
    const beforeAuditLogs = Array.isArray(db.auditLogs) ? [...db.auditLogs] : undefined;
    const beforeDashboardAlerts = Array.isArray(db.settings?.dashboardAlerts) ? [...db.settings.dashboardAlerts] : undefined;
    const orderNumberForRollback = order.masterOrderId || order.id;
    const relatedJournalSnapshots = (db.stockJvRecords || [])
      .filter((record: any) => String(record.orderId || '') === String(order.id) || String(record.masterOrderId || '') === String(orderNumberForRollback))
      .map((record: any) => ({ record, snapshot: JSON.parse(JSON.stringify(record)) }));
    const rollbackEdit = () => {
      for (const key of Object.keys(order)) delete (order as any)[key];
      Object.assign(order, beforeOrderSnapshot);
      if (beforeNotifications) db.notifications = beforeNotifications; else delete (db as any).notifications;
      if (beforeAuditLogs) db.auditLogs = beforeAuditLogs; else delete (db as any).auditLogs;
      if (!db.settings) db.settings = {};
      if (beforeDashboardAlerts) db.settings.dashboardAlerts = beforeDashboardAlerts;
      else delete db.settings.dashboardAlerts;
      for (const { record, snapshot } of relatedJournalSnapshots) {
        for (const key of Object.keys(record)) delete record[key];
        Object.assign(record, snapshot);
      }
    };

    if (!checkAndBumpOrderVersionRequest(req, res, db, order)) return;
    const selectedShopName = selectedCustomer ? String(selectedCustomer.shopName || selectedCustomer.fullName || '').trim() : customerShopName;
    const previousItemSnapshot = JSON.stringify(order.items || []);
    const previousOrderRevisionSnapshot = createAccountingOrderRevisionSnapshot(order);
    applyOrderEditsAndAudit(order, { customerShopName: selectedShopName, items }, editorName, editorRole);
    if (salesRepId !== undefined) {
      order.salesRepId = selectedRep?.id || '';
      order.salesRepName = selectedRep?.name || '';
      order.salesRepMobile = selectedRep?.mobile || '';
    }

    if (selectedCustomer) {
      order.customerId = selectedCustomer.id;
      order.customerName = selectedCustomer.fullName || selectedCustomer.shopName || order.customerName;
      order.customerShopName = selectedShopName || order.customerShopName;
      order.shopName = selectedShopName || order.shopName;
      order.customerMobile = selectedCustomer.mobile || order.customerMobile;
      order.customerCity = selectedCustomer.city || order.customerCity;
      order.city = selectedCustomer.city || order.city;
      order.customerAddress = selectedCustomer.address || order.customerAddress;
    }

    // Keep the edit form's operational fields on the same order record as its
    // item edits; only allow the known editable fields from this endpoint.
    if (!selectedCustomer) {
      if (customerName !== undefined) order.customerName = String(customerName || '');
      if (customerShopName !== undefined) {
        order.customerShopName = String(customerShopName || '');
        order.shopName = String(customerShopName || '');
      }
      if (customerMobile !== undefined) order.customerMobile = String(customerMobile || '');
      if (customerCity !== undefined) {
        order.customerCity = String(customerCity || '');
        order.city = String(customerCity || '');
      }
      if (customerAddress !== undefined) order.customerAddress = String(customerAddress || '');
    }
    if (shareInstructions !== undefined) order.shareInstructions = String(shareInstructions || '');
    if (factoryInstructions !== undefined) order.factoryInstructions = String(factoryInstructions || '');
    if (notes !== undefined) order.notes = String(notes || '');
    if (piInstructions !== undefined) order.piInstructions = String(piInstructions || '');
    if (deliveryTimeline !== undefined) {
      const days = Number(deliveryTimeline);
      if (Number.isFinite(days) && days > 0) order.deliveryTimeline = Math.min(365, Math.round(days));
    }
    if (emergencyProduction !== undefined) order.emergencyProduction = Boolean(emergencyProduction);
    if (piRequired !== undefined) order.piRequired = Boolean(piRequired);

    if (Array.isArray(items)) {
      // Recalculate quantities based on active (non-rejected) items
      const activeItems = (order.items || []).filter((it: any) => !it.isRejected && it.status !== 'rejected' && !it.rejected);
      const totalQty = activeItems.reduce((acc: number, it: any) => acc + (Number(it.quantity) || 0), 0);
      order.totalQuantity = `${totalQty} Units`;
      order.totalOrderedQty = totalQty;
      order.totalDeliverableQty = totalQty;
      order.acceptedQuantity = totalQty;
      order.toManufactureQty = Math.max(0, totalQty - (Number(order.readyStockQty) || 0));
    }

    if (isRepEdit) {
      order.isModifiedBySalesRep = true;
      order.isModifiedByAdmin = false;
    } else {
      order.isModifiedByAdmin = true;
      order.isModifiedBySalesRep = false;
    }
    order.modifiedAt = new Date().toISOString();

    // Keep the existing department context for audit history. The blocking review
    // event itself is stored per order change and addressed to assigned recipients.
    const division = String(order.factoryDivision || 'PRODUCTION_LINE').toUpperCase();
    const targetDepartmentName = division === 'RAW_MATERIAL' ? 'Storehouse / Storekeeper' : 'Production Line';

    const actorLabel = isRepEdit ? `Sales Representative ${editorName}` : `Admin ${editorName}`;
    if (!generatePiHere) recommendPiReviewAfterChange(db, order, editorName, previousItemSnapshot);
    if (needChangeInPi && !generatePiHere) {
      markPiRevisionPendingFromEdit(db, order, editorName, editorRole);
    }
    reopenAccountingReviewAfterOrderEdit(db, order, editorName, previousOrderRevisionSnapshot, false);
    const eventId = crypto.randomUUID();
    const changeDetails = describeOrderEditDiff(beforeOrderSnapshot, order);
    appendOrderAudit(
      order,
      'ORDER_MODIFIED',
      isRepEdit ? 'Order Items Modified by Sales Representative' : 'Order Items Modified by Admin',
      `${actorLabel} modified order items. Notification sent to ${targetDepartmentName}.`,
      editorName,
      actorRole,
      { eventId, changes: changeDetails, itemsCount: order.items.length, totalQuantity: order.totalQuantity }
    );

    const reviewRecipients = getOrderEditReviewRecipients(db.members || [], beforeOrderSnapshot, order);
    if (reviewRecipients.length > 0) {
      if (!db.settings) db.settings = {};
      if (!Array.isArray(db.settings.dashboardAlerts)) db.settings.dashboardAlerts = [];
      const editedAt = new Date().toISOString();
      pendingOrderEditReviewEventIds.add(eventId);
      db.settings.dashboardAlerts.unshift({
        id: eventId,
        eventId,
        eventType: 'ORDER_MODIFIED',
        title: `Order #${order.masterOrderId || order.id} changed · Review required`,
        orderId: order.masterOrderId || order.id,
        masterOrderId: order.masterOrderId || order.id,
        customerShopName: order.customerShopName || order.customerName || 'Customer',
        customerName: order.customerName || '',
        message: `Order #${order.masterOrderId || order.id} was edited by ${editorName}. Review every listed change before continuing.`,
        division,
        targetDepartment: targetDepartmentName,
        targetStage: String(order.factoryStage || 'running'),
        targetDivision: division,
        updatedBy: editorName,
        updatedByRole: actorRole,
        createdAt: editedAt,
        details: [
          `Editor: ${editorName} (${actorRole})`,
          `Edited at: ${new Date(editedAt).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })} (Asia/Kolkata)`,
          ...(changeDetails.length ? changeDetails : ['No business fields changed.'])
        ],
        changeRows: buildOrderEditReviewRows(beforeOrderSnapshot, order, true),
        colorVariant: isRepEdit ? 'rep-edit' : 'admin-edit',
        recipientIds: reviewRecipients.map(recipient => recipient.id),
        recipientDetails: reviewRecipients,
        acknowledgedBy: [],
        requiresAcknowledgement: true
      });
      // Preserve the existing per-user notification history. The
      // Notification Center owns the single blocking dialog/siren for this event.
      // These rows are committed with the order; browser delivery follows commit
      // through the same database-revision SSE and replayable alert endpoint.
      for (const recipient of reviewRecipients) {
        if (!Array.isArray(db.notifications)) db.notifications = [];
        db.notifications.unshift({
          id: `notif-order-edit-${eventId}-${recipient.id}`,
          recipientId: recipient.id,
          recipientRole: recipient.role as AppNotificationRecord['recipientRole'],
          eventType: 'ORDER_MODIFIED',
          eventId,
          alertId: eventId,
          orderId: order.masterOrderId || order.id,
          title: `Order #${order.masterOrderId || order.id} changed · Review required`,
          message: `Edited by ${editorName} (${actorRole}). Review the changed order rows.`,
            type: 'modification', masterOrderId: order.masterOrderId || order.id,
            customerShopName: order.customerShopName || order.customerName || 'Customer',
            customerName: order.customerName || '',
            eventKey: `order-edit:${eventId}:${recipient.id}`,
            details: changeDetails.filter((line: string) => String(recipient.role).toUpperCase() === 'ACCOUNTING' || !/quoted price|unit price|selling price|price\s*:/i.test(line)),
            changeRows: buildOrderEditReviewRows(beforeOrderSnapshot, order, String(recipient.role).toUpperCase() === 'ACCOUNTING'),
            colorVariant: isRepEdit ? 'rep-edit' : 'admin-edit',
            requiresAcknowledgement: true,
            updatedBy: editorName,
            updatedByRole: actorRole,
            read: false, readBy: [], acknowledgedBy: [], createdAt: editedAt
        });
      }
      db.notifications = db.notifications.slice(0, 5000);
      db.settings.dashboardAlerts = db.settings.dashboardAlerts.slice(0, 5000);
    }

    logAudit(db, editorName, isRepEdit ? 'sales_rep' : 'admin', 'ADMIN_ACTION', `${actorLabel} edited order ${id}; review event ${eventId} targets ${reviewRecipients.length} operational user(s).`, getClientIp(req));
    let persisted: boolean | void;
    try {
      persisted = await saveDatabase(db);
      if (persisted === false) {
        rollbackEdit();
        return res.status(503).json({ error: 'PERSISTENCE_FAILED', message: 'Order edit was not confirmed in storage. Refresh before retrying.' });
      }
    } catch (saveError) {
      rollbackEdit();
      console.error('[Order Edit] Order edit could not be committed:', saveError);
      return res.status(503).json({ error: 'PERSISTENCE_FAILED', message: 'Order edit was not confirmed in storage. Refresh before retrying.' });
    } finally {
      if (reviewRecipients.length > 0) pendingOrderEditReviewEventIds.delete(eventId);
    }

    return res.json({ success: true, order, targetDepartmentName, reviewEventId: eventId, reviewRecipientIds: reviewRecipients.map(recipient => recipient.id) });
  });

  // Get active alerts for a given department / role (Admin NEVER receives these alerts)
  router.get('/admin/alerts', (req: Request, res: Response) => {
    try {
      const db = ensureCrmDataInitialized(getDatabase());
      const authUser = (req as any).user;
      if (!authUser?.userId) return res.status(401).json({ error: 'Authentication required.' });
      const role = String(authUser.role || '').toUpperCase();
      const userId = String(authUser.userId);

      const alerts = db.settings?.dashboardAlerts || [];
      
      const activeAlerts = alerts.filter((alert: any) => {
        if (!alert || !['ORDER_CANCELLED', 'ORDER_CANCELLATION_REQUESTED', 'ORDER_MODIFIED'].includes(String(alert.eventType || ''))) return false;
        if (alert.eventType === 'ORDER_MODIFIED' && pendingOrderEditReviewEventIds.has(String(alert.eventId || alert.id))) return false;
        if (alert.eventType === 'ORDER_CANCELLED' && ['MAIN_ADMIN', 'ADMIN', 'SUPER_ADMIN', 'CUSTOMER'].includes(role)) return false;
        const alreadyAcked = (Array.isArray(alert.acknowledgedBy) && alert.acknowledgedBy.map(String).includes(userId)) ||
          hasDashboardAlertAcknowledgement(db.settings, alert.eventId || alert.id, userId) ||
          hasDashboardAlertAcknowledgement(db.settings, alert.id, userId) ||
          hasAcknowledgedAlertNotification(db, alert, userId);
        if (alreadyAcked) return false;

        if (Array.isArray(alert.recipientIds)) return alert.recipientIds.includes(userId);
        if (['MAIN_ADMIN', 'ADMIN', 'SUPER_ADMIN', 'FACTORY_HEAD'].includes(role)) return false;
        if (role === 'PRODUCTION_TEAM' && (alert.division === 'PRODUCTION_LINE' || alert.division === 'BOTH')) return true;
        if (role === 'STORE_KEEPER_WAREHOUSE' && (alert.division === 'RAW_MATERIAL' || alert.division === 'BOTH')) return true;
        if (role === 'ACCOUNTING' && (alert.division === 'ACCOUNTING' || alert.division === 'BOTH')) return true;
        if (role === 'FACTORY_MANAGER') return true; // Factory Manager oversees running factory

        return false;
      });

      const recipientAlerts = activeAlerts.map((alert: any) => {
        const order = (db.orders || []).find((candidate: any) =>
          String(candidate?.id || '') === String(alert.orderId || alert.masterOrderId || '') ||
          String(candidate?.masterOrderId || '') === String(alert.orderId || alert.masterOrderId || '')
        );
        const history: any[] = Array.isArray(order?.orderAuditTrail) ? order.orderAuditTrail : [];
        const matchingHistory = history.find((entry: any) =>
          String(entry?.metadata?.eventId || entry?.eventId || '') === String(alert.eventId || alert.id)
        );
        const known = (value: unknown) => {
          const normalized = String(value || '').trim();
          return normalized && !/^(?:unknown|n\/?a)$/i.test(normalized) ? normalized : '';
        };
        const enriched = {
          ...alert,
          customerShopName: alert.customerShopName || order?.customerShopName || order?.shopName || '',
          updatedBy: known(alert.updatedBy) || matchingHistory?.actorName || matchingHistory?.userName || matchingHistory?.user,
          updatedByRole: known(alert.updatedByRole) || matchingHistory?.actorRole || matchingHistory?.actorDepartment || matchingHistory?.role,
          changeRows: Array.isArray(alert.changeRows) ? alert.changeRows : matchingHistory?.metadata?.changeRows
        };
        const editorDetails = Array.isArray(alert.details) ? alert.details.find((line: unknown) => /^(?:editor|edited by)\s*:/i.test(String(line || '').trim())) : undefined;
        const editorMatch = String(editorDetails || '').match(/^(?:editor|edited by)\s*:\s*(.*?)(?:\s*\(([^()]*)\))?\s*$/i);
        if (!enriched.updatedBy && editorMatch?.[1]) enriched.updatedBy = editorMatch[1].trim();
        if (!enriched.updatedByRole && editorMatch?.[2]) enriched.updatedByRole = editorMatch[2].trim();
        if (role === 'ACCOUNTING') return enriched;
        const changeRows = Array.isArray(enriched.changeRows) ? enriched.changeRows.map((row: any) => ({
          ...row,
          oldLine: row.oldLine ? Object.fromEntries(Object.entries(row.oldLine).filter(([key]) => key !== 'price')) : null,
          newLine: row.newLine ? Object.fromEntries(Object.entries(row.newLine).filter(([key]) => key !== 'price')) : null
        })) : alert.changeRows;
        const details = Array.isArray(enriched.details)
          ? enriched.details.filter((line: unknown) => !/quoted price|unit price|selling price|price\s*:/i.test(String(line)))
          : enriched.details;
        return { ...enriched, changeRows, details };
      });
      return res.json(recipientAlerts);
    } catch (error: any) {
 
     console.error('[API Error] /admin/alerts failed:', error);
      return res.status(500).json({ error: 'Failed to retrieve active alerts', details: error.message });
    }
  });

  // Acknowledge an alert
  router.post('/admin/alerts/:id/acknowledge', async (req: Request, res: Response) => {
    try {
      const db = ensureCrmDataInitialized(getDatabase());
      const { id } = req.params;
      const userId = String((req as any).user?.userId || '');
      if (!userId) return res.status(401).json({ error: 'Authentication required.' });

      if (!db.settings) db.settings = {};
      if (!db.settings.dashboardAlerts) {
        db.settings.dashboardAlerts = [];
      }

      const role = String((req as any).user?.role || '').toUpperCase();
      const alert = db.settings.dashboardAlerts.find((candidate: any) => candidate &&
        [candidate.id, candidate.eventId, candidate.alertId].some(value => String(value || '') === String(id)));
      const eventId = String(alert?.eventId || alert?.id || id);
      const notification = (db.notifications || []).find((item: any) =>
        String(item.recipientId || '') === userId &&
        [item.id, item.alertId, item.eventId].some(value => String(value || '') === String(id) || String(value || '') === eventId) &&
        ['ORDER_MODIFIED', 'ORDER_CANCELLED', 'ORDER_CANCELLATION_REQUESTED'].includes(String(item.eventType || ''))
      ) || (db.notifications || []).find((item: any) =>
        String(item.recipientId || '') === userId &&
        (item.eventKey === `order-edit:${eventId}:${userId}` || item.eventKey === `order-alert:${eventId}:${userId}`)
      );
      if (!alert && !notification) return res.status(404).json({ error: 'Alert not found for this account.', message: 'This review alert is no longer available. Refresh the dashboard and try again.' });
      if (alert && Array.isArray(alert.recipientIds) && !alert.recipientIds.map(String).includes(userId)) {
        return res.status(403).json({ error: 'This alert is not assigned to your account.' });
      }
      if (alert && ['ORDER_CANCELLED', 'ORDER_CANCELLATION_REQUESTED'].includes(String(alert.eventType || '')) && ['MAIN_ADMIN', 'ADMIN', 'SUPER_ADMIN', 'CUSTOMER'].includes(role) && !Array.isArray(alert.recipientIds)) {
        return res.status(403).json({ error: 'This cancellation notice is not assigned to your dashboard.' });
      }
      if (notification && notification.requiresAcknowledgement === false) {
        return res.status(409).json({ error: 'ACKNOWLEDGEMENT_NOT_REQUIRED', message: 'This notification does not require a blocking review.' });
      }
      const alreadyAcknowledged = Boolean(
        hasDashboardAlertAcknowledgement(db.settings, eventId, userId) ||
        hasDashboardAlertAcknowledgement(db.settings, alert?.id, userId) ||
        (alert && Array.isArray(alert.acknowledgedBy) && alert.acknowledgedBy.map(String).includes(userId)) ||
        (notification && (notification.acknowledged === true ||
          (Array.isArray(notification.acknowledgedBy) && notification.acknowledgedBy.map(String).includes(userId)))) ||
        hasAcknowledgedAlertNotification(db, { id: id, eventId, alertId: alert?.id }, userId)
      );
      if (alreadyAcknowledged) {
        return res.json({ success: true, alreadyAcknowledged: true, alert: {
          id: alert?.id || notification?.alertId || eventId,
          eventType: alert?.eventType || notification?.eventType,
          eventId,
          orderId: alert?.orderId || alert?.masterOrderId || notification?.orderId || notification?.masterOrderId,
          updatedBy: alert?.updatedBy || notification?.updatedBy,
          updatedByRole: alert?.updatedByRole || notification?.updatedByRole,
          createdAt: alert?.createdAt || notification?.createdAt,
          targetDepartment: alert?.targetDepartment || notification?.targetDepartment,
          targetStage: alert?.targetStage || notification?.targetStage,
          targetDivision: alert?.targetDivision || notification?.targetDivision
        } });
      }
      const originalAcknowledgedBy = alert && Array.isArray(alert.acknowledgedBy) ? [...alert.acknowledgedBy] : null;
      if (alert) {
        if (!Array.isArray(alert.acknowledgedBy)) alert.acknowledgedBy = [];
        if (!alert.acknowledgedBy.map(String).includes(userId)) alert.acknowledgedBy.push(userId);
      }
      const originalNotificationState = notification ? {
          read: notification.read,
          acknowledged: notification.acknowledged,
          readBy: Array.isArray(notification.readBy) ? [...notification.readBy] : null,
          acknowledgedBy: Array.isArray(notification.acknowledgedBy) ? [...notification.acknowledgedBy] : null
        } : null;
      if (notification) {
        if (!Array.isArray(notification.readBy)) notification.readBy = [];
        if (!notification.readBy.map(String).includes(userId)) notification.readBy.push(userId);
        if (!Array.isArray(notification.acknowledgedBy)) notification.acknowledgedBy = [];
        if (!notification.acknowledgedBy.map(String).includes(userId)) notification.acknowledgedBy.push(userId);
        notification.acknowledged = true;
        notification.read = true;
      }
      const previousDashboardAlertAcknowledgements = db.settings.dashboardAlertAcknowledgements;
      const nextDashboardAlertAcknowledgements = {
        ...(previousDashboardAlertAcknowledgements && typeof previousDashboardAlertAcknowledgements === 'object' && !Array.isArray(previousDashboardAlertAcknowledgements)
          ? previousDashboardAlertAcknowledgements
          : {})
      };
      const acknowledgedAt = new Date().toISOString();
      const acknowledgementEventIds = Array.from(new Set([eventId, alert?.id, id].map(value => String(value || '').trim()).filter(Boolean)));
      const previousSqlAcknowledgementMarkers = new Map<string, any>();
      for (const ledgerEventId of acknowledgementEventIds) {
        const previousRecipients = nextDashboardAlertAcknowledgements[ledgerEventId];
        nextDashboardAlertAcknowledgements[ledgerEventId] = {
          ...(previousRecipients && typeof previousRecipients === 'object' && !Array.isArray(previousRecipients) ? previousRecipients : {}),
          [userId]: acknowledgedAt
        };
        const settingKey = getDashboardAlertAcknowledgementSettingKey(ledgerEventId, userId);
        previousSqlAcknowledgementMarkers.set(settingKey, db.settings[settingKey]);
        db.settings[settingKey] = { eventId: ledgerEventId, userId, acknowledgedAt };
      }
      db.settings.dashboardAlertAcknowledgements = nextDashboardAlertAcknowledgements;

      const restoreAcknowledgement = () => {
        for (const [settingKey, previousMarker] of previousSqlAcknowledgementMarkers) {
          if (previousMarker === undefined) delete db.settings[settingKey];
          else db.settings[settingKey] = previousMarker;
        }
        if (previousDashboardAlertAcknowledgements === undefined) delete db.settings.dashboardAlertAcknowledgements;
        else db.settings.dashboardAlertAcknowledgements = previousDashboardAlertAcknowledgements;
        if (alert) {
          if (originalAcknowledgedBy) alert.acknowledgedBy = originalAcknowledgedBy;
          else delete alert.acknowledgedBy;
        }
        if (notification && originalNotificationState) {
          notification.read = originalNotificationState.read;
          notification.acknowledged = originalNotificationState.acknowledged;
          if (originalNotificationState.readBy) notification.readBy = originalNotificationState.readBy;
          else delete notification.readBy;
          if (originalNotificationState.acknowledgedBy) notification.acknowledgedBy = originalNotificationState.acknowledgedBy;
          else delete notification.acknowledgedBy;
        }
      };
      let durableAcknowledgement: boolean | null = null;
      try {
        durableAcknowledgement = await persistDashboardAlertAcknowledgementsInSql(
          acknowledgementEventIds,
          userId,
          acknowledgedAt
        );
        if (durableAcknowledgement === false) {
          restoreAcknowledgement();
          return res.status(503).json({ error: 'PERSISTENCE_FAILED', message: 'Could not save the alert acknowledgement to the durable server store. Please retry.' });
        }
      } catch (error) {
        restoreAcknowledgement();
        throw error;
      }

      let persisted: boolean | void;
      try {
        persisted = await saveDatabase(db);
      } catch (error) {
        if (durableAcknowledgement !== true) {
          restoreAcknowledgement();
          throw error;
        }
        console.warn('[Alerts] Snapshot save failed after durable acknowledgement succeeded:', error);
      }
      if (persisted === false && durableAcknowledgement !== true) {
        restoreAcknowledgement();
        return res.status(503).json({ error: 'PERSISTENCE_FAILED', message: 'Could not save the alert acknowledgement. Please retry.' });
      }
      return res.json({ success: true, alert: {
        id: alert?.id || notification?.alertId || eventId,
        eventType: alert?.eventType || notification?.eventType,
        eventId,
        orderId: alert?.orderId || alert?.masterOrderId || notification?.orderId || notification?.masterOrderId,
        updatedBy: alert?.updatedBy || notification?.updatedBy,
        updatedByRole: alert?.updatedByRole || notification?.updatedByRole,
        createdAt: alert?.createdAt || notification?.createdAt,
        targetDepartment: alert?.targetDepartment || notification?.targetDepartment,
        targetStage: alert?.targetStage || notification?.targetStage,
        targetDivision: alert?.targetDivision || notification?.targetDivision
      } });
    } catch (error: any) {
      console.error('[API Error] /admin/alerts acknowledge failed:', error);
      return res.status(500).json({ error: 'Failed to acknowledge alert', details: error.message });
    }
  });

  // ==========================================
  // 12. ADMIN HISTORY CLEANER (30/60/90/120/180/365 DAYS RETENTION PURGE)
  // ==========================================

  // Preview date-eligible orders and related cleanup categories.
  router.get('/admin/history-cleaner/preview', requireRoles('MAIN_ADMIN', 'ADMIN'), (req: Request, res: Response) => {
    try {
      const db = ensureCrmDataInitialized(getDatabase());
      const days = Math.max(1, parseInt(String(req.query.days || '30'), 10) || 30);
      const protectActive = req.query.protectActive !== 'false';
      const cutoffTime = Date.now() - days * 24 * 60 * 60 * 1000;
      const cutoffDate = new Date(cutoffTime).toISOString().slice(0, 10);
      const eligibleOrders = (db.orders || []).filter((order: any) => {
        const createdAt = new Date(order?.createdAt || order?.date || 0).getTime();
        if (!createdAt || createdAt > cutoffTime) return false;
        if (!protectActive) return true;
        const status = String(order.orderStatus || order.status || '').toLowerCase();
        const stage = String(order.factoryStage || '').toLowerCase();
        return ['completed', 'dispatched', 'cancelled', 'rejected'].includes(status) ||
          ['completed', 'cancelled'].includes(stage);
      });
      const eligibleInquiries = (db.enquiries || []).filter((item: any) => {
        const createdAt = new Date(item?.createdAt || item?.date || 0).getTime();
        if (!createdAt || createdAt > cutoffTime) return false;
        if (!protectActive) return true;
        return ['converted', 'closed', 'rejected', 'completed'].includes(String(item.status || '').toLowerCase());
      });
      const countOld = (rows: any[], dateKey: string) => rows.filter(row => {
        const time = row?.[dateKey] ? new Date(row[dateKey]).getTime() : 0;
        return Boolean(time && time < cutoffTime);
      }).length;
      const auditLogs = countOld(db.auditLogs || [], 'timestamp');
      const notifications = countOld(db.settings?.dashboardAlerts || [], 'createdAt');
      const orderDataKb = eligibleOrders.reduce((sum: number, order: any) =>
        sum + Buffer.byteLength(JSON.stringify(order), 'utf8') / 1024, 0);
      return res.json({
        days, cutoffDate,
        counts: { orders: eligibleOrders.length, inquiries: eligibleInquiries.length, auditLogs, notifications,
          total: eligibleOrders.length + eligibleInquiries.length + auditLogs + notifications },
        estimatedStorageKb: Math.round(orderDataKb + auditLogs * 0.8 + notifications * 0.5),
        estimatedStorageByCategoryKb: {
          orders: Math.round(orderDataKb), auditLogs: Math.round(auditLogs * 0.8),
          notifications: Math.round(notifications * 0.5)
        }
      });
    } catch (error: any) {
      console.error('[API Error] /admin/history-cleaner/preview failed:', error);
      return res.status(500).json({ error: 'Failed to generate history cleaner preview', details: error.message });
    }
  });

  // Permanently purge selected, date-eligible orders and their order-owned data/media.
  // Ordinary order endpoints remain protected from deletion.
  router.post('/admin/history-cleaner/execute', requireRoles('MAIN_ADMIN', 'ADMIN'), async (req: Request, res: Response) => {
    try {
      const db = ensureCrmDataInitialized(getDatabase());
      const days = Number.parseInt(String(req.body?.days ?? 30), 10);
      if (!Number.isFinite(days) || days < 1 || days > 3650) {
        return res.status(400).json({ error: 'Choose a valid cleanup period from 1 to 3650 days.' });
      }
      const categories = Array.isArray(req.body?.categories) ? req.body.categories : ['orders'];
      const allowed = new Set(['orders', 'auditLogs', 'notifications']);
      if (categories.some((category: unknown) => !allowed.has(String(category)))) {
        return res.status(400).json({ error: 'Unsupported history cleaner category.' });
      }
      const protectActive = req.body?.protectActive !== false;
      const adminName = String(req.body?.adminName || (req as any).user?.name || 'Administrator').slice(0, 120);
      const cutoffTime = Date.now() - days * 24 * 60 * 60 * 1000;
      const cutoffDate = new Date(cutoffTime).toISOString().slice(0, 10);
      const isEligibleOrder = (order: any) => {
        const createdAt = new Date(order?.createdAt || order?.date || 0).getTime();
        if (!createdAt || createdAt > cutoffTime) return false;
        if (!protectActive) return true;
        const status = String(order.orderStatus || order.status || '').toLowerCase();
        const stage = String(order.factoryStage || '').toLowerCase();
        return ['completed', 'dispatched', 'cancelled', 'rejected'].includes(status) ||
          ['completed', 'cancelled'].includes(stage);
      };
      const selected = categories.includes('orders') ? (db.orders || []).filter(isEligibleOrder) : [];
      const selectedIds = new Set(selected.map((order: any) => String(order.id)));
      const remaining = (db.orders || []).filter((order: any) => !selectedIds.has(String(order.id)));
      const orderMedia = (order: any): string[] => [
        order.deliveryProofUrl, order.packingPhotoUrl, ...(order.packingPhotoUrls || []),
        order.parcelPhotoUrl, ...(order.parcelPhotoUrls || []), order.biltyPhotoUrl, order.biltyPhoto,
        order.parcelLabelPhoto, order.materialIssuedPhoto, ...(order.materialIssuedPhotos || []),
        ...(order.materialPhotoUrls || []), order.invoicePdfUrl, order.piFileUrl, order.inquiryPiFileUrl,
        order.currentApprovedPi?.piFileUrl, order.customerVisiblePi?.piFileUrl,
        ...(order.piRevisions || []).map((row: any) => row?.piFileUrl),
        ...(order.billingHistory || []).map((row: any) => row?.invoicePdfUrl),
        ...(order.deliveryParts || []).map((row: any) => row?.invoicePdfUrl),
        ...(order.factoryPhotos || []).flatMap((row: any) => [row?.photoUrl, row?.thumbnailUrl, row?.thumbUrl])
      ].filter((value: unknown): value is string => typeof value === 'string' && Boolean(value.trim()));
      const retainedMedia = new Set(remaining.flatMap((order: any) => orderMedia(order).map(url => url.trim())));
      for (const product of db.products || []) {
        if (product?.mainImage) retainedMedia.add(String(product.mainImage).trim());
        if (Array.isArray(product?.images)) product.images.forEach((url: unknown) => {
          if (typeof url === 'string') retainedMedia.add(url.trim());
        });
      }
      const roots = Array.from(new Set([
        process.env.UPLOAD_STORAGE_PATH, process.env.HOC_DATA_DIR, process.env.DATA_DIR,
        process.env.HOC_DATA_DIR ? path.join(process.env.HOC_DATA_DIR, 'uploads') : undefined,
        process.env.DATA_DIR ? path.join(process.env.DATA_DIR, 'uploads') : undefined,
        resolveHostingerPersistentUploadsDir(process.cwd()),
        path.join(process.cwd(), 'uploads'), path.join(process.cwd(), 'data', 'uploads'),
        path.join(process.cwd(), 'public', 'uploads')
      ].filter(Boolean).map((value: any) => path.resolve(String(value)))));
      const mediaFailures = new Set<string>();
      for (const url of new Set(selected.flatMap((order: any) => orderMedia(order)))) {
        if (retainedMedia.has(url.trim()) || url.startsWith('data:')) continue;
        if (isR2Url(url)) {
          if (!(await deleteFromR2ByKey(url))) mediaFailures.add(url.trim());
          continue;
        }
        let pathname = url;
        try { if (/^https?:\/\//i.test(url)) pathname = new URL(url).pathname; } catch {}
        try { pathname = decodeURIComponent(pathname); } catch {}
        const match = pathname.replace(/\\/g, '/').match(/^\/?(?:data\/)?uploads\/(.+)$/i);
        if (!match) continue;
        const relative = match[1];
        if (relative.split('/').some((part: string) => !part || part === '.' || part === '..')) {
          mediaFailures.add(url.trim()); continue;
        }
        let failed = false;
        for (const root of roots) {
          const filePath = path.resolve(root, relative);
          if (!filePath.startsWith(root + path.sep) || !fs.existsSync(filePath)) continue;
          try { if (fs.statSync(filePath).isFile()) fs.unlinkSync(filePath); } catch { failed = true; }
        }
        if (failed) mediaFailures.add(url.trim());
      }
      const failedIds = new Set<string>();
      for (const order of selected as any[]) {
        if (orderMedia(order).some(url => mediaFailures.has(url.trim()))) failedIds.add(String(order.id));
      }
      const purged = (selected as any[]).filter(order => !failedIds.has(String(order.id)));
      const purgedIds = new Set(purged.map(order => String(order.id)));
      const purgedMasters = new Set(purged.map(order => String(order.masterOrderId || order.id)));
      const retainedMastersAfterPurge = new Set((db.orders || [])
        .filter((order: any) => !purgedIds.has(String(order.id)))
        .map((order: any) => String(order.masterOrderId || order.id)));
      const linkedPurgeIds = new Set([...purgedIds, ...Array.from(purgedMasters).filter(id => !retainedMastersAfterPurge.has(id))]);
      const deleted = { orders: purged.length, inquiries: 0, auditLogs: 0, notifications: 0 };
      const mysqlFailures: string[] = [];
      let linkedAuditRemoved = 0;
      let linkedNotificationsRemoved = 0;

      if (purged.length) {
        db.orders = (db.orders || []).filter((order: any) => !purgedIds.has(String(order.id)));
        if (!Array.isArray(db.deletedOrderIds)) db.deletedOrderIds = [];
        for (const id of purgedIds) if (!db.deletedOrderIds.includes(id)) db.deletedOrderIds.push(id);
        const removeLinked = (rows: any[] | undefined) => Array.isArray(rows)
          ? rows.filter((row: any) => ![row?.orderId, row?.masterOrderId, row?.linkedOrderId, row?.parentOrderId]
            .some((value: any) => value && linkedPurgeIds.has(String(value))))
          : rows;
        for (const key of ['orderRequests', 'materialRequests', 'stockGeneral', 'stockJvRecords',
          'approvalRequests', 'crmCalls', 'crmVisits', 'crmProspects',
          'crmOpportunities', 'crmFollowUps'] as const) {
          (db as any)[key] = removeLinked((db as any)[key]);
        }
        if (Array.isArray(db.notifications)) {
          const before = db.notifications.length;
          db.notifications = removeLinked(db.notifications);
          linkedNotificationsRemoved += before - db.notifications.length;
        }
        if (Array.isArray(db.settings?.dashboardAlerts)) {
          const before = db.settings.dashboardAlerts.length;
          db.settings.dashboardAlerts = db.settings.dashboardAlerts.filter((row: any) =>
            ![row?.orderId, row?.masterOrderId, row?.linkedOrderId]
              .some((value: any) => value && linkedPurgeIds.has(String(value))));
          linkedNotificationsRemoved += before - db.settings.dashboardAlerts.length;
        }
        if (Array.isArray(db.auditLogs)) {
          const before = db.auditLogs.length;
          db.auditLogs = db.auditLogs.filter((row: any) =>
            ![row?.orderId, row?.masterOrderId, row?.linkedOrderId]
              .some((value: any) => value && linkedPurgeIds.has(String(value))));
          linkedAuditRemoved = before - db.auditLogs.length;
        }
        if (isMySQLConfigured()) {
          for (const id of purgedIds) {
            try {
              if (!(await deleteOrderFromMySQL(id))) mysqlFailures.push(id);
            } catch (error: any) {
              mysqlFailures.push(id);
              console.error('[History Cleaner] MySQL order purge failed:', id, error?.message || error);
            }
          }
        }
      }
      deleted.auditLogs += linkedAuditRemoved;
      deleted.notifications += linkedNotificationsRemoved;
      if (categories.includes('auditLogs') && Array.isArray(db.auditLogs)) {
        const before = db.auditLogs.length;
        db.auditLogs = db.auditLogs.filter((row: any) => {
          const time = row?.timestamp ? new Date(row.timestamp).getTime() : 0;
          return !time || time >= cutoffTime;
        });
        deleted.auditLogs += before - db.auditLogs.length;
      }
      if (categories.includes('notifications') && Array.isArray(db.notifications)) {
        const before = db.notifications.length;
        db.notifications = db.notifications.filter((row: any) => {
          const time = row?.createdAt ? new Date(row.createdAt).getTime() : 0;
          return !time || time >= cutoffTime;
        });
        deleted.notifications += before - db.notifications.length;
      }
      if (categories.includes('notifications') && Array.isArray(db.settings?.dashboardAlerts)) {
        const before = db.settings.dashboardAlerts.length;
        db.settings.dashboardAlerts = db.settings.dashboardAlerts.filter((row: any) => {
          const time = row?.createdAt ? new Date(row.createdAt).getTime() : 0;
          return !time || time >= cutoffTime;
        });
        deleted.notifications += before - db.settings.dashboardAlerts.length;
      }
      const retained = {
        orders: (db.orders || []).length,
        inquiries: (db.enquiries || []).length,
        ordersSkippedBecauseMediaDeleteFailed: failedIds.size,
        mysqlOrderDeletionFailures: mysqlFailures.length
      };
      logAudit(db, adminName, 'admin', 'ADMIN_ACTION',
        `History Cleaner permanently purged ${deleted.orders} eligible orders and order-owned data/photos. ${failedIds.size} order(s) retained because media deletion failed. Cutoff: ${cutoffDate}. Purged ${deleted.auditLogs} audit logs and ${deleted.notifications} alerts. Inquiries were retained.`,
        getClientIp(req));
      saveDatabase(db);
      for (const id of purgedIds) {
        try { await deleteDocFromFirestore('orders', id); }
        catch (error: any) { console.warn('[History Cleaner] Firestore order removal failed:', id, error?.message || error); }
      }
      return res.json({
        success: true, days, cutoffDate: cutoffDate,
        deleted, retained, failedMediaCleanup: mediaFailures.size,
        failedOrderIds: Array.from(failedIds), mysqlFailureOrderIds: mysqlFailures,
        timestamp: new Date().toISOString()
      });
    } catch (error: any) {
      console.error('[API Error] /admin/history-cleaner/execute failed:', error);
      return res.status(500).json({ error: 'Failed to execute history cleaner', details: error.message });
    }
  });

  // ==========================================
  // 13. UNIVERSAL ORDER SEARCH (ALL STAFF ROLES)
  // ==========================================




  // ==========================================
  // COMPLETE SALES CRM MASTER ENDPOINTS
  // ==========================================

  // Sales links must be authorized before writing register records.
  router.use(['/crm/calls', '/crm/visits', '/crm/prospects', '/crm/opportunities', '/crm/followups'], (req: Request, res: Response, next: () => void) => {
    if (req.method === 'GET') return next();
    const actor = (req as any).user;
    if (!actor?.userId) return res.status(401).json({ error: 'Authenticated staff identity required.' });
    const db = ensureCrmDataInitialized(getDatabase());
    if (req.body?.customerId) {
      const customer = db.customers.find(c => c.id === req.body.customerId);
      const contact = (db.crmContacts || []).find((row: any) => row.id === req.body.customerId);
      const linked = customer
        ? canAccessSalesRecord(db, actor, customer, ['assignedSalesRepId'])
        : contact && canAccessSalesRecord(db, actor, contact, ['userId']);
      if (!linked) return res.status(403).json({ error: 'Customer is outside your sales scope.' });
    }
    if (req.body?.linkedOrderId) {
      const order = db.orders.find(o => o.id === req.body.linkedOrderId || o.masterOrderId === req.body.linkedOrderId);
      if (!order || !canAccessSalesRecord(db, actor, order, ['salesRepId'])) return res.status(403).json({ error: 'Order is outside your sales scope.' });
    }
    for (const key of ['nextFollowUpDate', 'followUpDate']) if (req.body?.[key] && !isValidFollowupDate(req.body[key])) return res.status(400).json({ error: 'Invalid follow-up date.' });
    return next();
  });

  const normalizeCrmDigits = (value: unknown) => String(value || '').replace(/\D/g, '');
  const normalizeCrmName = (value: unknown) => String(value || '').trim().toLocaleLowerCase('en-IN').replace(/\s+/g, ' ');
  const upsertCrmContact = (db: ExtendedDatabase, user: any, details: any) => {
    const contacts = db.crmContacts || (db.crmContacts = []);
    const shopName = String(details.shopName || '').trim();
    const mobileNumber = String(details.mobileNumber || '').trim();
    const phoneDigits = normalizeCrmDigits(mobileNumber);
    const userId = String(user.userId || user.id || '');
    const matching = contacts.find((row: any) => {
      if (!canAccessSalesRecord(db, user, row, ['userId'])) return false;
      const samePhone = phoneDigits && normalizeCrmDigits(row.mobileNumber) === phoneDigits && normalizeCrmName(row.shopName) === normalizeCrmName(shopName);
      const sameShopAndLocation = normalizeCrmName(row.shopName) === normalizeCrmName(shopName) &&
        normalizeCrmName(row.city) === normalizeCrmName(details.city) &&
        normalizeCrmName(row.state) === normalizeCrmName(details.state);
      return Boolean(samePhone || sameShopAndLocation);
    });
    const now = new Date().toISOString();
    const values = {
      shopName,
      contactPerson: String(details.contactPerson || '').trim(),
      mobileNumber,
      city: String(details.city || '').trim(),
      state: String(details.state || '').trim(),
      area: String(details.area || '').trim(),
      userId,
      userName: user.name || user.identifier || 'Sales Rep',
      updatedAt: now
    };
    if (matching) {
      Object.assign(matching, Object.fromEntries(Object.entries(values).filter(([, value]) => value !== '')));
      return matching;
    }
    const contact = { id: `crm-contact-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`, ...values, createdAt: now };
    contacts.unshift(contact);
    return contact;
  };
  const updateLinkedCrmContact = (db: ExtendedDatabase, user: any, id: string, details: any) => {
    const contact = (db.crmContacts || []).find((row: any) => row.id === id);
    if (!contact || !canAccessSalesRecord(db, user, contact, ['userId'])) return null;
    Object.assign(contact, {
      shopName: String(details.shopName || contact.shopName || '').trim(),
      contactPerson: String(details.contactPerson || contact.contactPerson || '').trim(),
      mobileNumber: String(details.mobileNumber || contact.mobileNumber || '').trim(),
      city: String(details.city || contact.city || '').trim(),
      state: String(details.state || contact.state || '').trim(),
      area: String(details.area || contact.area || '').trim(),
      updatedAt: new Date().toISOString()
    });
    return contact;
  };

  router.get('/crm/contacts', requireRoles('SALES_REPRESENTATIVE', 'SALES_HEAD', 'MAIN_ADMIN', 'ADMIN'), async (req: Request, res: Response) => {
    if (isCrmSqlCutoverEnabled()) return handleCrmPipelineSqlRoute('crmContacts', req, res, { getDatabase: sourceGetDatabase, onCommit: onSqlCommit });
    const db = ensureCrmDataInitialized(getDatabase());
    const actor = (req as any).user || {};
    const role = String(actor.role || '').toUpperCase();
    let rows = db.crmContacts || [];
    if (role === 'SALES_REPRESENTATIVE' || role === 'SALES_HEAD') {
      const scopedRows = await loadScopedCrmRecords('crmContacts', Array.from(salesScopeIds(db, actor)));
      if (scopedRows) rows = scopedRows;
    }
    const contacts = rows.filter((row: any) => canAccessSalesRecord(db, actor, row, ['userId', 'assignedSalesRepId']));
    return res.json({ contacts: contacts.map((row: any) => publicCustomer(row)) });
  });

  router.get('/crm/customer-360', requireRoles('SALES_REPRESENTATIVE', 'SALES_HEAD'), async (req: Request, res: Response) => {
    const db = ensureCrmDataInitialized(getDatabase());
    const actor = (req as any).user || {};
    const ownerIds = Array.from(salesScopeIds(db, actor));
    const [scopedCalls, scopedVisits, scopedOpportunities, scopedFollowUps] = await Promise.all([
      loadScopedCrmRecords('crmCalls', ownerIds),
      loadScopedCrmRecords('crmVisits', ownerIds),
      loadScopedCrmRecords('crmOpportunities', ownerIds),
      loadScopedCrmRecords('crmFollowUps', ownerIds)
    ]);
    const crmCalls = scopedCalls ?? db.crmCalls ?? [];
    const crmVisits = scopedVisits ?? db.crmVisits ?? [];
    const crmOpportunities = scopedOpportunities ?? db.crmOpportunities ?? [];
    const crmFollowUps = scopedFollowUps ?? db.crmFollowUps ?? [];
    const customers = (db.customers || []).filter(c => canAccessSalesRecord(db, actor, c, ['assignedSalesRepId']));
    const scopedOrders = await loadScopedSalesOrders(db, actor);
    return res.json({ customers: customers.map(c => {
      const owned = (rows: any[], keys: string[]) => rows.filter(r => r.customerId === c.id && canAccessSalesRecord(db, actor, r, keys));
      return { customer: publicCustomer(c), orders: owned(scopedOrders, ['salesRepId']), enquiries: owned(db.enquiries || [], ['salesRepId']), calls: owned(crmCalls, ['userId']), visits: owned(crmVisits, ['userId']), opportunities: owned(crmOpportunities, ['userId']), followups: owned(crmFollowUps, ['userId']) };
    }) });
  });

  // Only administrators may establish team membership; no implicit global team.
  router.put('/crm/team-assignment', requireRoles('MAIN_ADMIN', 'ADMIN'), (req: Request, res: Response) => {
    const db = ensureCrmDataInitialized(getDatabase());
    const { repId, salesHeadId } = req.body || {};
    const rep = db.salesReps.find(r => r.id === repId);
    const head = db.members.find(m => m.id === salesHeadId && m.role === 'SALES_HEAD' && m.status !== 'inactive');
    if (!rep || (salesHeadId && !head)) return res.status(400).json({ error: 'Valid representative and active Sales Head required.' });
    rep.salesHeadId = salesHeadId || undefined;
    logAudit(db, (req as any).user?.name || 'Admin', 'MAIN_ADMIN', 'ADMIN_ACTION', `Sales team assignment updated for ${rep.id}: ${salesHeadId || 'unassigned'}`, getClientIp(req));
    saveDatabase(db);
    return res.json({ success: true, rep: publicCustomer(rep) });
  });

  // Calling Register
  router.get('/crm/calls', requireRoles('SALES_REPRESENTATIVE', 'SALES_HEAD', 'MAIN_ADMIN', 'ADMIN'), async (req: Request, res: Response) => {
    if (isCrmSqlCutoverEnabled()) return handleCrmActivitySqlRoute('crmCalls', req, res, { getDatabase: sourceGetDatabase, onCommit: onSqlCommit });
    const db = ensureCrmDataInitialized(getDatabase());
    const user = (req as any).user || {};
    const role = String(user.role || '').toUpperCase();
    let calls = db.crmCalls || [];
    if (role === 'SALES_REPRESENTATIVE' || role === 'SALES_HEAD') {
      const scopedCalls = await loadScopedCrmRecords('crmCalls', Array.from(salesScopeIds(db, user)));
      if (scopedCalls) calls = scopedCalls;
    }
    const findLinkedContact = (call: any) => {
      const id = String(call.customerId || '');
      const shopKey = String(call.shopName || '').trim().toLowerCase();
      const customer: any = (db.customers || []).find((row: any) => String(row.id) === id)
        || (shopKey ? (db.customers || []).find((row: any) => String(row.shopName || '').trim().toLowerCase() === shopKey) : undefined);
      const contact = (db.crmContacts || []).find((row: any) => String(row.id) === id)
        || (shopKey ? (db.crmContacts || []).find((row: any) => String(row.shopName || '').trim().toLowerCase() === shopKey) : undefined);
      return { customer, contact };
    };
    const contactMobile = (value: any): string => {
      if (typeof value === 'string' || typeof value === 'number') {
        const digits = String(value).replace(/\D/g, '');
        return digits.length >= 10 && digits.length <= 13 ? digits : '';
      }
      if (!value || typeof value !== 'object') return '';
      return contactMobile(value.mobileNumber || value.mobile || value.phone || value.phoneNumber || value.number || value.contactNumber || '');
    };
    const withContactDetails = (call: any) => {
      const { customer, contact } = findLinkedContact(call);
      const mobileNumber = String(call.mobileNumber || call.customerMobile || call.mobile || '').trim()
        || String(contact?.mobileNumber || contact?.mobile || contact?.phone || '').trim()
        || String(customer?.mobile || customer?.mobileNumber || customer?.customerMobile || '').trim()
        || contactMobile(customer?.contactPerson)
        || contactMobile(contact?.contactPerson)
        || contactMobile(customer?.contactPersonMobileNumber || customer?.contactPersonPhone || customer?.contactMobileNumber);
      const contactPerson = String(call.contactPerson || '').trim()
        || String(customer?.contactPerson?.name || customer?.contactPerson?.fullName || contact?.contactPerson?.name || '').trim()
        || String(contact?.contactPerson || customer?.contactPersonName || '').trim();
      return { ...call, mobileNumber, contactPerson };
    };
    let legacyMobileMigrated = false;
    const visibleCalls = calls.filter((c: any) => canAccessSalesRecord(db, user, c)).map((call: any) => {
      const resolved = withContactDetails(call);
      if (!String(call.mobileNumber || '').trim() && resolved.mobileNumber) {
        call.mobileNumber = resolved.mobileNumber;
        legacyMobileMigrated = true;
      }
      if (!String(call.contactPerson || '').trim() && resolved.contactPerson) call.contactPerson = resolved.contactPerson;
      return resolved;
    });
    // Older enquiries used the contact-person field to store the phone number.
    (db.enquiries || []).forEach((inquiry: any) => {
      if (String(inquiry.phone || inquiry.customerMobile || inquiry.mobileNumber || '').trim()) return;
      const legacyPhone = contactMobile(inquiry.contactPerson || inquiry.contact || inquiry.contactDetails);
      if (legacyPhone) {
        inquiry.phone = legacyPhone;
        inquiry.customerMobile = legacyPhone;
        legacyMobileMigrated = true;
      }
    });
    if (legacyMobileMigrated) {
      // Persist the one-time migration after the read response so the register stays responsive.
      setTimeout(() => { try { saveDatabase(db); } catch (error) { console.error('[CRM mobile migration] Save failed:', error); } }, 0).unref?.();
    }
    return res.json({ calls: visibleCalls });
  });

  router.post('/crm/calls', requireRoles('SALES_REPRESENTATIVE', 'SALES_HEAD', 'MAIN_ADMIN', 'ADMIN'), (req: Request, res: Response) => {
    if (isCrmSqlCutoverEnabled()) return handleCrmActivitySqlRoute('crmCalls', req, res, { getDatabase: sourceGetDatabase, onCommit: onSqlCommit });
    const db = ensureCrmDataInitialized(getDatabase());
    const user = (req as any).user || {};
    const { customerId, shopName, contactPerson, mobileNumber, city, state, purpose, outcome, notes, productInterest, nextFollowUpDate, linkedEnquiryId, linkedOrderId } = req.body;
    if (!shopName || !purpose) {
      return res.status(400).json({ error: 'Shop name and purpose are required.' });
    }
    const linkedContact = customerId ? updateLinkedCrmContact(db, user, customerId, { shopName, mobileNumber, city, state }) : upsertCrmContact(db, user, { shopName, mobileNumber, city, state });
    const resolvedCustomerId = customerId || linkedContact?.id || '';
    const newCall = {
      id: `call-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
      customerId: resolvedCustomerId,
      shopName,
      contactPerson: contactPerson || '',
      mobileNumber: mobileNumber || '',
      city: city || '',
      state: state || '',
      purpose,
      outcome: outcome || 'Connected',
      notes: notes || '',
      productInterest: productInterest || '',
      userId: String(user.userId || user.id || ''),
      userName: user.name || user.identifier || 'Sales Rep',
      userRole: user.role || 'SALES_REPRESENTATIVE',
      timestamp: new Date().toISOString(),
      nextFollowUpDate: nextFollowUpDate || '',
      linkedEnquiryId: linkedEnquiryId || '',
      linkedOrderId: linkedOrderId || ''
    };
    db.crmCalls.unshift(newCall);
    if (nextFollowUpDate) db.crmFollowUps.unshift({
      id: `fup-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`, title: 'Call follow-up',
      customerId: resolvedCustomerId, shopName, dueDate: nextFollowUpDate, status: 'Pending', type: 'call',
      sourceActivityId: newCall.id, userId: newCall.userId, userName: newCall.userName, createdAt: new Date().toISOString()
    });
    saveDatabase(db);
    return res.json({ success: true, call: newCall });
  });


  router.put('/crm/calls/:id', requireRoles('SALES_REPRESENTATIVE', 'SALES_HEAD', 'MAIN_ADMIN', 'ADMIN'), (req: Request, res: Response) => {
    if (isCrmSqlCutoverEnabled()) return handleCrmActivitySqlRoute('crmCalls', req, res, { getDatabase: sourceGetDatabase, onCommit: onSqlCommit });
    const db = ensureCrmDataInitialized(getDatabase());
    const user = (req as any).user || {};
    const call = (db.crmCalls || []).find((row: any) => row.id === req.params.id);
    if (!call) return res.status(404).json({ error: 'Call record not found.' });
    if (!canAccessSalesRecord(db, user, call, ['userId'])) return res.status(403).json({ error: 'Call is outside your sales scope.' });
    const { customerId, shopName, contactPerson, mobileNumber, city, state, purpose, outcome, notes, productInterest, nextFollowUpDate } = req.body || {};
    if (!shopName || !purpose) return res.status(400).json({ error: 'Shop name and purpose are required.' });
    if (customerId) {
      const customer = db.customers.find((row: any) => row.id === customerId);
      const contact = (db.crmContacts || []).find((row: any) => row.id === customerId);
      if (customer ? !canAccessSalesRecord(db, user, customer, ['assignedSalesRepId']) : !contact || !canAccessSalesRecord(db, user, contact, ['userId'])) return res.status(403).json({ error: 'Customer is outside your sales scope.' });
    }
    if (nextFollowUpDate && !isValidFollowupDate(nextFollowUpDate)) return res.status(400).json({ error: 'Invalid follow-up date.' });
    const linkedContact = customerId ? updateLinkedCrmContact(db, user, customerId, { shopName, mobileNumber, city, state }) : upsertCrmContact(db, user, { shopName, mobileNumber, city, state });
    Object.assign(call, { customerId: customerId || linkedContact?.id || '', shopName, contactPerson: contactPerson || '', mobileNumber: mobileNumber || '', city: city || '', state: state || '', purpose, outcome: outcome || 'Connected', notes: notes || '', productInterest: productInterest || '', nextFollowUpDate: nextFollowUpDate || '' });
    saveDatabase(db);
    return res.json({ success: true, call });
  });

  router.delete('/crm/calls/:id', requireRoles('SALES_REPRESENTATIVE', 'SALES_HEAD', 'MAIN_ADMIN', 'ADMIN'), (req: Request, res: Response) => {
    if (isCrmSqlCutoverEnabled()) return handleCrmActivitySqlRoute('crmCalls', req, res, { getDatabase: sourceGetDatabase, onCommit: onSqlCommit });
    const db = ensureCrmDataInitialized(getDatabase());
    const user = (req as any).user || {};
    const index = (db.crmCalls || []).findIndex((row: any) => row.id === req.params.id);
    if (index < 0) return res.status(404).json({ error: 'Call record not found.' });
    if (!canAccessSalesRecord(db, user, db.crmCalls[index], ['userId'])) return res.status(403).json({ error: 'Call is outside your sales scope.' });
    db.crmCalls.splice(index, 1);
    (db.crmFollowUps || []).forEach((row: any) => { if (row.sourceActivityId === req.params.id && row.status === 'Pending') row.status = 'Cancelled'; });
    saveDatabase(db);
    return res.json({ success: true });
  });

  // Shop Visit Register
  router.get('/crm/visits', requireRoles('SALES_REPRESENTATIVE', 'SALES_HEAD', 'MAIN_ADMIN', 'ADMIN'), async (req: Request, res: Response) => {
    if (isCrmSqlCutoverEnabled()) return handleCrmActivitySqlRoute('crmVisits', req, res, { getDatabase: sourceGetDatabase, onCommit: onSqlCommit });
    const db = ensureCrmDataInitialized(getDatabase());
    const user = (req as any).user || {};
    const role = String(user.role || '').toUpperCase();
    let visits = db.crmVisits || [];
    if (role === 'SALES_REPRESENTATIVE' || role === 'SALES_HEAD') {
      const scopedVisits = await loadScopedCrmRecords('crmVisits', Array.from(salesScopeIds(db, user)));
      if (scopedVisits) visits = scopedVisits;
    }
    return res.json({ visits: visits.filter((v: any) => canAccessSalesRecord(db, user, v)) });
  });

  router.post('/crm/visits', requireRoles('SALES_REPRESENTATIVE', 'SALES_HEAD', 'MAIN_ADMIN', 'ADMIN'), async (req: Request, res: Response) => {
    if (isCrmSqlCutoverEnabled()) return handleCrmActivitySqlRoute('crmVisits', req, res, { getDatabase: sourceGetDatabase, onCommit: onSqlCommit });
    const db = ensureCrmDataInitialized(getDatabase());
    const user = (req as any).user || {};
    const { customerId, shopName, contactPerson, mobileNumber, city, state, area, nearbyLocation, purpose, response, interestStatus, orderStatus, nextVisitRequired, conversationQuality, notes, photoUrl, productInterest, followUpDate, gpsLocation } = req.body;
    if (!shopName || !area) {
      return res.status(400).json({ error: 'Shop name and area are required.' });
    }
    if (!photoUrl || !gpsLocation || !Number.isFinite(Number(gpsLocation.latitude)) || !Number.isFinite(Number(gpsLocation.longitude)) || !gpsLocation.capturedAt) return res.status(400).json({ error: 'A live GPS-stamped shop photo is required.' });
    if (!isValidStagePhotoUpload(photoUrl)) return res.status(422).json({ error: STAGE_PHOTO_ERROR });
    const linkedContact = customerId ? updateLinkedCrmContact(db, user, customerId, { shopName, contactPerson, mobileNumber, city, state, area }) : upsertCrmContact(db, user, { shopName, contactPerson, mobileNumber, city, state, area });
    const resolvedCustomerId = customerId || linkedContact?.id || '';
    const newVisit = {
      id: `visit-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
      customerId: resolvedCustomerId,
      shopName,
      contactPerson: contactPerson || '',
      mobileNumber: mobileNumber || '',
      city: city || '',
      state: state || '',
      area,
      nearbyLocation: String(nearbyLocation || '').trim().slice(0, 120),
      purpose: purpose || 'Shop Visit',
      response: response || 'Positive',
      interestStatus: interestStatus || '',
      orderStatus: orderStatus || '',
      nextVisitRequired: nextVisitRequired || '',
      conversationQuality: conversationQuality || '',
      notes: notes || '',
      photoUrl: photoUrl || '',
      photoThumbnailDataUrl: await encodeVisitThumbnail(photoUrl),
      productInterest: productInterest || '',
      followUpDate: followUpDate || '',
      gpsLocation: gpsLocation || null,
      userId: String(user.userId || user.id || ''),
      userName: user.name || user.identifier || 'Sales Rep',
      userRole: user.role || 'SALES_REPRESENTATIVE',
      timestamp: new Date().toISOString()
    };
    db.crmVisits.unshift(newVisit);
    if (followUpDate) db.crmFollowUps.unshift({
      id: `fup-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`, title: 'Visit follow-up',
      customerId: resolvedCustomerId, shopName, dueDate: followUpDate, status: 'Pending', type: 'visit',
      sourceActivityId: newVisit.id, userId: newVisit.userId, userName: newVisit.userName, createdAt: new Date().toISOString()
    });
    saveDatabase(db);
    return res.json({ success: true, visit: newVisit });
  });

  router.put('/crm/visits/:id', requireRoles('SALES_REPRESENTATIVE', 'SALES_HEAD', 'MAIN_ADMIN', 'ADMIN'), async (req: Request, res: Response) => {
    if (isCrmSqlCutoverEnabled()) return handleCrmActivitySqlRoute('crmVisits', req, res, { getDatabase: sourceGetDatabase, onCommit: onSqlCommit });
    const db = ensureCrmDataInitialized(getDatabase());
    const user = (req as any).user || {};
    const visit = (db.crmVisits || []).find((row: any) => row.id === req.params.id);
    if (!visit) return res.status(404).json({ error: 'Shop visit not found.' });
    if (!canAccessSalesRecord(db, user, visit, ['userId'])) return res.status(403).json({ error: 'Shop visit is outside your sales scope.' });
    const { customerId, shopName, contactPerson, mobileNumber, city, state, area, nearbyLocation, purpose, response, interestStatus, orderStatus, nextVisitRequired, conversationQuality, notes, photoUrl, productInterest, followUpDate, gpsLocation } = req.body || {};
    if (!shopName || !area) return res.status(400).json({ error: 'Shop name and area are required.' });
    if (customerId) {
      const customer = db.customers.find((row: any) => row.id === customerId);
      const contact = (db.crmContacts || []).find((row: any) => row.id === customerId);
      if (customer ? !canAccessSalesRecord(db, user, customer, ['assignedSalesRepId']) : !contact || !canAccessSalesRecord(db, user, contact, ['userId'])) return res.status(403).json({ error: 'Customer is outside your sales scope.' });
    }
    if (followUpDate && !isValidFollowupDate(followUpDate)) return res.status(400).json({ error: 'Invalid follow-up date.' });
    if (photoUrl && photoUrl !== visit.photoUrl && !isValidStagePhotoUpload(photoUrl)) {
      return res.status(422).json({ error: STAGE_PHOTO_ERROR });
    }
    const linkedContact = customerId ? updateLinkedCrmContact(db, user, customerId, { shopName, contactPerson, mobileNumber, city, state, area }) : upsertCrmContact(db, user, { shopName, contactPerson, mobileNumber, city, state, area });
    Object.assign(visit, { customerId: customerId || linkedContact?.id || '', shopName, contactPerson: contactPerson || '', mobileNumber: mobileNumber || '', city: city || '', state: state || '', area, nearbyLocation: String(nearbyLocation || '').trim().slice(0, 120), purpose: purpose || 'Shop Visit',  response: response || 'Positive', interestStatus: interestStatus || '', orderStatus: orderStatus || '', nextVisitRequired: nextVisitRequired || '', conversationQuality: conversationQuality || '', notes: notes || '', ...(photoUrl && photoUrl !== visit.photoUrl ? { photoUrl, photoThumbnailDataUrl: await encodeVisitThumbnail(photoUrl) } : {}), productInterest: productInterest || '', followUpDate: followUpDate || '', ...(gpsLocation ? { gpsLocation } : {}) });
    saveDatabase(db);
    return res.json({ success: true, visit });
  });

  router.delete('/crm/visits/:id', requireRoles('SALES_REPRESENTATIVE', 'SALES_HEAD', 'MAIN_ADMIN', 'ADMIN'), (req: Request, res: Response) => {
    if (isCrmSqlCutoverEnabled()) return handleCrmActivitySqlRoute('crmVisits', req, res, { getDatabase: sourceGetDatabase, onCommit: onSqlCommit });
    const db = ensureCrmDataInitialized(getDatabase());
    const user = (req as any).user || {};
    const index = (db.crmVisits || []).findIndex((row: any) => row.id === req.params.id);
    if (index < 0) return res.status(404).json({ error: 'Shop visit not found.' });
    if (!canAccessSalesRecord(db, user, db.crmVisits[index], ['userId'])) return res.status(403).json({ error: 'Shop visit is outside your sales scope.' });
    db.crmVisits.splice(index, 1);
    (db.crmFollowUps || []).forEach((row: any) => { if (row.sourceActivityId === req.params.id && row.status === 'Pending') row.status = 'Cancelled'; });
    saveDatabase(db);
    return res.json({ success: true });
  });


  // Prospect Management
  router.get('/crm/prospects', requireRoles('SALES_REPRESENTATIVE', 'SALES_HEAD', 'MAIN_ADMIN', 'ADMIN'), async (req: Request, res: Response) => {
    if (isCrmSqlCutoverEnabled()) return handleCrmPipelineSqlRoute('crmProspects', req, res, { getDatabase: sourceGetDatabase, onCommit: onSqlCommit });
    const db = ensureCrmDataInitialized(getDatabase());
    const user = (req as any).user || {};
    const role = String(user.role || '').toUpperCase();
    let prospects = db.crmProspects || [];
    if (role === 'SALES_REPRESENTATIVE' || role === 'SALES_HEAD') {
      const scopedRows = await loadScopedCrmRecords('crmProspects', Array.from(salesScopeIds(db, user)));
      if (scopedRows) prospects = scopedRows;
    }
    prospects = prospects.filter((p: any) => canAccessSalesRecord(db, user, p));
    return res.json({ prospects });
  });

  router.post('/crm/prospects', requireRoles('SALES_REPRESENTATIVE', 'SALES_HEAD', 'MAIN_ADMIN', 'ADMIN'), (req: Request, res: Response) => {
    if (isCrmSqlCutoverEnabled()) return handleCrmPipelineSqlRoute('crmProspects', req, res, { getDatabase: sourceGetDatabase, onCommit: onSqlCommit });
    const db = ensureCrmDataInitialized(getDatabase());
    const user = (req as any).user || {};
    const { fullName, shopName, mobile, area, city, businessType, notes, priority } = req.body;
    if (!shopName || !mobile) {
      return res.status(400).json({ error: 'Shop name and mobile number are required.' });
    }
    const newProspect = {
      id: `pros-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
      fullName: fullName || '',
      shopName,
      mobile,
      area: area || '',
      city: city || '',
      businessType: businessType || '',
      notes: notes || '',
      priority: priority || 'Warm',
      stage: 'Prospect',
      userId: String(user.userId || user.id || ''),
      userName: user.name || user.identifier || 'Sales Rep',
      createdAt: new Date().toISOString()
    };
    db.crmProspects.unshift(newProspect);
    saveDatabase(db);
    return res.json({ success: true, prospect: newProspect });
  });

  router.post('/crm/prospects/:id/convert', requireRoles('SALES_REPRESENTATIVE', 'SALES_HEAD', 'MAIN_ADMIN', 'ADMIN'), (req: Request, res: Response) => {
    if (isCrmSqlCutoverEnabled()) return handleCrmPipelineSqlRoute('crmProspects', req, res, { getDatabase: sourceGetDatabase, onCommit: onSqlCommit });
    const db = ensureCrmDataInitialized(getDatabase());
    const prospectId = req.params.id;
    const prospect = (db.crmProspects || []).find((p: any) => p.id === prospectId);
    if (!prospect) {
      return res.status(404).json({ error: 'Prospect not found.' });
    }
    if (!canAccessSalesRecord(db, (req as any).user, prospect)) return res.status(403).json({ error: 'Record is outside your sales scope.' });
    if (prospect.convertedCustomerId) return res.status(409).json({ error: 'Prospect is already converted.', customerId: prospect.convertedCustomerId });
    const customerId = `cust-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;
    const newCustomer: Customer = {
      id: customerId,
      fullName: prospect.fullName || prospect.shopName,
      shopName: prospect.shopName,
      mobile: prospect.mobile,
      email: '',
      address: '',
      area: prospect.area,
      city: prospect.city || '',
      state: '',
      pincode: '',
      businessType: prospect.businessType || '',
      username: normalizeMobile(prospect.mobile),
      passwordHash: '',
      referenceId: prospect.userId,
      assignedSalesRepId: prospect.userId,
      assignedSalesRepName: prospect.userName,
      assignedSalesRepMobile: '',
      assignedSalesRepWhatsApp: '',
      isVerified: false,
      status: 'pending',
      createdAt: new Date().toISOString()
    };
    db.customers.push(newCustomer);
    prospect.stage = 'Converted';
    prospect.convertedCustomerId = customerId;
    saveDatabase(db);
    return res.json({ success: true, customer: publicCustomer(newCustomer) });
  });

  // Opportunity Pipeline
  router.get('/crm/opportunities', requireRoles('SALES_REPRESENTATIVE', 'SALES_HEAD', 'MAIN_ADMIN', 'ADMIN'), async (req: Request, res: Response) => {
    if (isCrmSqlCutoverEnabled()) return handleCrmPipelineSqlRoute('crmOpportunities', req, res, { getDatabase: sourceGetDatabase, onCommit: onSqlCommit });
    const db = ensureCrmDataInitialized(getDatabase());
    const user = (req as any).user || {};
    const role = String(user.role || '').toUpperCase();
    let opps = db.crmOpportunities || [];
    if (role === 'SALES_REPRESENTATIVE' || role === 'SALES_HEAD') {
      const scopedRows = await loadScopedCrmRecords('crmOpportunities', Array.from(salesScopeIds(db, user)));
      if (scopedRows) opps = scopedRows;
    }
    opps = opps.filter((o: any) => canAccessSalesRecord(db, user, o));
    return res.json({ opportunities: opps });
  });

  router.post('/crm/opportunities', requireRoles('SALES_REPRESENTATIVE', 'SALES_HEAD', 'MAIN_ADMIN', 'ADMIN'), (req: Request, res: Response) => {
    if (isCrmSqlCutoverEnabled()) return handleCrmPipelineSqlRoute('crmOpportunities', req, res, { getDatabase: sourceGetDatabase, onCommit: onSqlCommit });
    const db = ensureCrmDataInitialized(getDatabase());
    const user = (req as any).user || {};
    const { customerId, shopName, stage, priority, estimatedValue, lostReason } = req.body;
    if (!shopName) {
      return res.status(400).json({ error: 'Shop name is required for an opportunity.' });
    }
    const newOpp = {
      id: `opp-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
      customerId: customerId || '',
      shopName,
      stage: stage || 'New',
      priority: priority || 'Warm',
      estimatedValue: Number(estimatedValue) || 0,
      lostReason: lostReason || '',
      userId: String(user.userId || user.id || ''),
      userName: user.name || user.identifier || 'Sales Rep',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };
    db.crmOpportunities.unshift(newOpp);
    saveDatabase(db);
    return res.json({ success: true, opportunity: newOpp });
  });

  router.put('/crm/opportunities/:id', requireRoles('SALES_REPRESENTATIVE', 'SALES_HEAD', 'MAIN_ADMIN', 'ADMIN'), (req: Request, res: Response) => {
    if (isCrmSqlCutoverEnabled()) return handleCrmPipelineSqlRoute('crmOpportunities', req, res, { getDatabase: sourceGetDatabase, onCommit: onSqlCommit });
    const db = ensureCrmDataInitialized(getDatabase());
    const oppId = req.params.id;
    const opp = (db.crmOpportunities || []).find((o: any) => o.id === oppId);
    if (!opp) {
      return res.status(404).json({ error: 'Opportunity not found.' });
    }
    if (!canAccessSalesRecord(db, (req as any).user, opp)) return res.status(403).json({ error: 'Record is outside your sales scope.' });
    const { stage, priority, estimatedValue, lostReason } = req.body;
    if (stage) opp.stage = stage;
    if (priority) opp.priority = priority;
    if (estimatedValue !== undefined) opp.estimatedValue = Number(estimatedValue);
    if (lostReason !== undefined) opp.lostReason = lostReason;
    opp.updatedAt = new Date().toISOString();
    saveDatabase(db);
    return res.json({ success: true, opportunity: opp });
  });

  // Follow-up Center
  router.get('/crm/followups', requireRoles('SALES_REPRESENTATIVE', 'SALES_HEAD', 'MAIN_ADMIN', 'ADMIN'), async (req: Request, res: Response) => {
    if (isCrmSqlCutoverEnabled()) return handleCrmActivitySqlRoute('crmFollowUps', req, res, { getDatabase: sourceGetDatabase, onCommit: onSqlCommit });
    const db = ensureCrmDataInitialized(getDatabase());
    const user = (req as any).user || {};
    const role = String(user.role || '').toUpperCase();
    let followups = db.crmFollowUps || [];
    if (role === 'SALES_REPRESENTATIVE' || role === 'SALES_HEAD') {
      const scopedRows = await loadScopedCrmRecords('crmFollowUps', Array.from(salesScopeIds(db, user)));
      if (scopedRows) followups = scopedRows;
    }
    followups = followups.filter((f: any) => canAccessSalesRecord(db, user, f));
    return res.json({ followups });
  });

  router.post('/crm/followups', requireRoles('SALES_REPRESENTATIVE', 'SALES_HEAD', 'MAIN_ADMIN', 'ADMIN'), (req: Request, res: Response) => {
    if (isCrmSqlCutoverEnabled()) return handleCrmActivitySqlRoute('crmFollowUps', req, res, { getDatabase: sourceGetDatabase, onCommit: onSqlCommit });
    const db = ensureCrmDataInitialized(getDatabase());
    const user = (req as any).user || {};
    const { title, description, customerId, shopName, dueDate, type } = req.body;
    if (!shopName || !dueDate) {
      return res.status(400).json({ error: 'Shop name and due date are required.' });
    }
    if (!isValidFollowupDate(dueDate)) return res.status(400).json({ error: 'Invalid due date.' });
    const newFollowup = {
      id: `fup-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
      title: title || 'Follow-up',
      description: description || '',
      customerId: customerId || '',
      shopName,
      dueDate,
      status: 'Pending',
      type: type || 'call',
      userId: String(user.userId || user.id || ''),
      userName: user.name || user.identifier || 'Sales Rep',
      createdAt: new Date().toISOString()
    };
    db.crmFollowUps.unshift(newFollowup);
    saveDatabase(db);
    return res.json({ success: true, followup: newFollowup });
  });

  router.put('/crm/followups/:id/status', requireRoles('SALES_REPRESENTATIVE', 'SALES_HEAD', 'MAIN_ADMIN', 'ADMIN'), (req: Request, res: Response) => {
    if (isCrmSqlCutoverEnabled()) return handleCrmActivitySqlRoute('crmFollowUps', req, res, { getDatabase: sourceGetDatabase, onCommit: onSqlCommit });
    const db = ensureCrmDataInitialized(getDatabase());
    const fupId = req.params.id;
    const fup = (db.crmFollowUps || []).find((f: any) => f.id === fupId);
    if (!fup) {
      return res.status(404).json({ error: 'Follow-up not found.' });
    }
    // Never authorize a mutation from a client-supplied user ID.
    const actor = (req as any).user || {};
    const actorRole = String(actor.role || '').toUpperCase();
    const actorId = String(actor.userId || actor.id || '');
    const isAdmin = actorRole === 'MAIN_ADMIN' || actorRole === 'ADMIN';
    if (!canAccessSalesRecord(db, actor, fup)) {
      return res.status(403).json({ error: 'Not authorized to update this follow-up.' });
    }
    const { status, rescheduleDate } = req.body || {};
    // Reject malformed values instead of persisting arbitrary status/date data.
    if (status !== undefined && (typeof status !== 'string' || !['PENDING', 'COMPLETED', 'CANCELLED', 'RESCHEDULED', 'DONE'].includes(status.trim().toUpperCase()))) {
      return res.status(400).json({ error: 'Invalid follow-up status.' });
    }
    if (rescheduleDate !== undefined && !isValidFollowupDate(rescheduleDate)) {
      return res.status(400).json({ error: 'Invalid reschedule date.' });
    }
    if (status === undefined && rescheduleDate === undefined) return res.status(400).json({ error: 'Status or reschedule date is required.' });
    if (String(status || '').toUpperCase() === 'RESCHEDULED' && !rescheduleDate) return res.status(400).json({ error: 'Reschedule date is required.' });
    const previousStatus = fup.status;
    const previousDueDate = fup.dueDate;
    const statuses: Record<string, string> = { PENDING: 'Pending', COMPLETED: 'Completed', DONE: 'Completed', CANCELLED: 'Cancelled', RESCHEDULED: 'Rescheduled' };
    if (status !== undefined) fup.status = statuses[status.trim().toUpperCase()];
    if (rescheduleDate !== undefined) fup.dueDate = rescheduleDate;
    if (previousStatus !== fup.status || previousDueDate !== fup.dueDate) {
      if (!Array.isArray(fup.history)) fup.history = [];
      fup.history.push({ previousStatus, status: fup.status, previousDueDate, dueDate: fup.dueDate, actorId, actorName: actor.name, timestamp: new Date().toISOString() });
    }
    saveDatabase(db);
    return res.json({ success: true, followup: fup });
  });

  // Inactive Customer Recovery
  router.get('/crm/inactive-customers', requireRoles('SALES_REPRESENTATIVE', 'SALES_HEAD', 'MAIN_ADMIN', 'ADMIN'), async (req: Request, res: Response) => {
    const db = ensureCrmDataInitialized(getDatabase());
    const days = parseInt(String(req.query.days || '60'), 10) || 60;
    const cutoffTime = Date.now() - (days * 24 * 60 * 60 * 1000);
    const actor = (req as any).user;
    const customers = (db.customers || []).filter(c => canAccessSalesRecord(db, actor, c, ['assignedSalesRepId']));
    const role = String(actor?.role || '').toUpperCase();
    const orders = ['SALES_REPRESENTATIVE', 'SALES_HEAD'].includes(role)
      ? await loadScopedSalesOrders(db, actor)
      : (db.orders || []);

    const inactive = customers.filter((cust: any) => {
      const custOrders = orders.filter((o: any) => o.customerId === cust.id);
      if (custOrders.length === 0) {
        const createdTime = cust.createdAt ? new Date(cust.createdAt).getTime() : 0;
        return createdTime < cutoffTime;
      }
      const lastOrderTime = Math.max(...custOrders.map((o: any) => new Date(o.createdAt || o.orderDate || 0).getTime()));
      return lastOrderTime < cutoffTime;
    });

    return res.json({ days, count: inactive.length, customers: inactive.map(publicCustomer) });
  });

  // Month options are derived from dates in the same records shown by each month filter.
  router.get('/crm/month-options', requireRoles('SALES_REPRESENTATIVE', 'SALES_HEAD', 'MAIN_ADMIN', 'ADMIN'), async (req: Request, res: Response) => {
    const db = ensureCrmDataInitialized(getDatabase());
    const user = (req as any).user || {};
    const scope = String(req.query.scope || 'crm');
    const requestedRepId = String(req.query.repId || 'all');
    const currentMonth = indianDateKey().slice(0, 7);
    const repScope = requestedRepId === 'all' ? null : salesScopeIds(db, { userId: requestedRepId, role: 'SALES_REPRESENTATIVE' });
    const inRequestedScope = (row: any, keys: string[]) => canAccessSalesRecord(db, user, row, keys)
      && (!repScope || keys.some(key => repScope.has(String(row?.[key] || ''))));
    const actorScopeIds = Array.from(salesScopeIds(db, user));
    const targetScopeIds = repScope
      ? actorScopeIds.filter(id => repScope.has(id))
      : actorScopeIds;
    const [scopedCalls, scopedVisits, scopedFollowUps, scopedOpportunities] = await Promise.all([
      loadScopedCrmRecords('crmCalls', targetScopeIds),
      loadScopedCrmRecords('crmVisits', targetScopeIds),
      loadScopedCrmRecords('crmFollowUps', targetScopeIds),
      loadScopedCrmRecords('crmOpportunities', targetScopeIds)
    ]);
    const callRows = scopedCalls ?? db.crmCalls ?? [];
    const visitRows = scopedVisits ?? db.crmVisits ?? [];
    const followUpRows = scopedFollowUps ?? db.crmFollowUps ?? [];
    const opportunityRows = scopedOpportunities ?? db.crmOpportunities ?? [];
    const orderRows = ['SALES_REPRESENTATIVE', 'SALES_HEAD'].includes(String(user.role || '').toUpperCase())
      ? await loadScopedSalesOrders(db, user, requestedRepId === 'all' ? undefined : requestedRepId)
      : (db.orders || []);
    const monthKeys = new Set<string>();
    const addRows = (rows: any[], keys: string[], dateFields: string[]) => {
      for (const row of rows || []) {
        if (!inRequestedScope(row, keys)) continue;
        for (const field of dateFields) {
          const value = row?.[field];
          if (!value) continue;
          const month = indianDateKey(value).slice(0, 7);
          if (/^\d{4}-(?:0[1-9]|1[0-2])$/.test(month) && month <= currentMonth) {
            monthKeys.add(month);
            break;
          }
        }
      }
    };
    const dashboardScope = scope === 'sales-dashboard';
    addRows(callRows, ['userId'], ['timestamp', 'createdAt', 'date']);
    addRows(visitRows, ['userId'], ['timestamp', 'createdAt', 'date']);
    if (!dashboardScope) {
      addRows(followUpRows, ['userId', 'assignedSalesRepId'], ['timestamp', 'createdAt', 'dueDate']);
      addRows(opportunityRows, ['userId'], ['createdAt', 'timestamp', 'date']);
      addRows(db.customers || [], ['assignedSalesRepId', 'salesRepId'], ['createdAt', 'dateCreated']);
    }
    addRows(db.enquiries || [], ['salesRepId', 'assignedSalesRepId'], ['createdAt', 'date', 'timestamp']);
    addRows(orderRows || [], ['salesRepId', 'assignedSalesRepId'], ['completedAt', 'completionDate', 'dispatchedAt', 'updatedAt', 'date', 'createdAt', 'orderDate']);
    if (!dashboardScope) {
      const permittedRepIds = new Set((db.salesReps || [])
        .filter((rep: any) => canAccessSalesRecord(db, user, { userId: rep.id }) && (!repScope || repScope.has(String(rep.id))))
        .map((rep: any) => String(rep.id)));
      for (const target of (db.crmTargets || [])) {
        const month = String(target.month || '');
        if (permittedRepIds.has(String(target.repId)) && /^\d{4}-(?:0[1-9]|1[0-2])$/.test(month) && month <= currentMonth) monthKeys.add(month);
      }
    }
    monthKeys.add(currentMonth);
    return res.json({ months: [...monthKeys].sort().reverse(), currentMonth });
  });

  // Analytics & Targets
  router.get('/crm/analytics', requireRoles('SALES_REPRESENTATIVE', 'SALES_HEAD', 'MAIN_ADMIN', 'ADMIN'), async (req: Request, res: Response) => {
    const db = ensureCrmDataInitialized(getDatabase());
    const user = (req as any).user || {};
    const role = String(user.role || '').toUpperCase();
    const isRep = role === 'SALES_REPRESENTATIVE';
    const targetUserId = String(req.query.repId || 'all');

    const calls = (db.crmCalls || []).filter((c: any) => canAccessSalesRecord(db, user, c, ['userId']) && (targetUserId === 'all' || c.userId === targetUserId));
    const visits = (db.crmVisits || []).filter((v: any) => canAccessSalesRecord(db, user, v, ['userId']) && (targetUserId === 'all' || v.userId === targetUserId));
    const opps = (db.crmOpportunities || []).filter((o: any) => canAccessSalesRecord(db, user, o, ['userId']) && (targetUserId === 'all' || o.userId === targetUserId));
    const orderSource = ['SALES_REPRESENTATIVE', 'SALES_HEAD'].includes(role) ? await loadScopedSalesOrders(db, user) : (db.orders || []);
    const orders = orderSource.filter((o: any) => canAccessSalesRecord(db, user, o, ['salesRepId']) && (targetUserId === 'all' || o.salesRepId === targetUserId));

    const month = String(req.query.month || indianDateKey().slice(0, 7));
    if (!/^\d{4}-(?:0[1-9]|1[0-2])$/.test(month)) return res.status(400).json({ error: 'Use YYYY-MM for analytics month.' });
    const inMonth = (row: any) => indianDateKey(row.timestamp || row.createdAt || row.date || '').startsWith(month);
    const monthlyCalls = calls.filter(inMonth);
    const monthlyVisits = visits.filter(inMonth);
    const monthlyOrders = orders.filter((o: any) => ['completed', 'dispatched'].includes(String(o.orderStatus || o.status || o.factoryStage || '').toLowerCase())
      ? indianDateKey(o.completedAt || o.completionDate || o.dispatchedAt || o.updatedAt || o.date || '').startsWith(month)
      : inMonth(o));
    const monthTargets = (rep: any) => {
      const history = [...(db.crmTargets || [])].filter((t: any) => t.repId === rep.id && t.month <= month).sort((a: any, b: any) => String(a.month).localeCompare(String(b.month)));
      const createdMonth = rep.createdAt ? indianDateKey(rep.createdAt).slice(0, 7) : '';
      if (createdMonth && month < createdMonth && !history.length) return { calls: 0, visits: 0, inquiries: 0, orders: 0, revenue: 0 };
      const exact = history.filter((t: any) => t.month === month).at(-1);
      const inherited = history.at(-1);
      const values = exact?.targets || inherited?.targets;
      return {
        calls: Number(values?.calls ?? exact?.monthlyTarget ?? inherited?.monthlyTarget ?? rep.monthlyTarget ?? 0),
        visits: Number(values?.visits ?? inherited?.monthlyVisitTarget ?? rep.monthlyVisitTarget ?? 0),
        inquiries: Number(values?.inquiries ?? rep.monthlyInquiryTarget ?? 0),
        orders: Number(values?.orders ?? rep.monthlyOrderTarget ?? 0),
        revenue: Number(values?.revenue ?? rep.monthlyAmountTarget ?? 0)
      };
    };
    const monthlyTargets = (db.salesReps || []).filter(r => canAccessSalesRecord(db, user, { userId: r.id }) && (targetUserId === 'all' || String(r.id) === targetUserId)).map(r => {
      const scopedCalls = monthlyCalls.filter((x: any) => String(x.userId) === String(r.id));
      const scopedVisits = monthlyVisits.filter((x: any) => String(x.userId) === String(r.id));
      const scopedInquiries = (db.enquiries || []).filter((x: any) => String(x.salesRepId) === String(r.id) && indianDateKey(x.createdAt || x.date || '').startsWith(month));
      const scopedOrders = monthlyOrders.filter((x: any) => String(x.salesRepId) === String(r.id));
      const completed = scopedOrders.filter((x: any) => ['completed', 'dispatched'].includes(String(x.orderStatus || x.status || x.factoryStage || '').toLowerCase()));
      const targets = monthTargets(r);
      const calculated = { calls: scopedCalls.length, visits: scopedVisits.length, inquiries: scopedInquiries.length, orders: completed.length, revenue: completed.reduce((sum: number, x: any) => sum + Number(x.totalAmount || x.grandTotal || x.amount || 0), 0) };
      const achievementSnapshots = (db as any).crmAchievementSnapshots || [];
      const snapshot = achievementSnapshots.find((t: any) => t.repId === r.id && t.month === month)?.achievement;
      const achieved = snapshot || calculated;
      // Analytics is a read endpoint: do not create/persist historical snapshots here.
      // Existing snapshots remain authoritative; missing snapshots use the calculated source data.
      return { id: r.id, name: r.name, month, monthlyTarget: targets.calls, targets, achieved, pending: { calls: Math.max(0, targets.calls - achieved.calls), visits: Math.max(0, targets.visits - achieved.visits), inquiries: Math.max(0, targets.inquiries - achieved.inquiries), orders: Math.max(0, targets.orders - achieved.orders), revenue: Math.max(0, targets.revenue - achieved.revenue) } };
    });
    return res.json({
      month,
      monthly: { calls: monthlyCalls.length, visits: monthlyVisits.length, orders: monthlyOrders.length, bookedRevenue: monthlyOrders.reduce((sum: number, o: any) => sum + Number(o.totalAmount || o.grandTotal || o.amount || 0), 0) },
      targets: monthlyTargets,
      totalCalls: calls.length,
      connectedCalls: calls.filter((c: any) => String(c.outcome || '').startsWith('Connected')).length,
      totalVisits: visits.length,
      productiveVisits: visits.filter((v: any) => ['Positive', 'Order Placed', 'Sample Given'].includes(v.response)).length,
      totalOpportunities: opps.length,
      wonOpportunities: opps.filter((o: any) => o.stage === 'Enquiry/Order' || o.stage === 'Won').length,
      bookedRevenue: orders.reduce((sum: number, o: any) => sum + Number(o.totalAmount || o.grandTotal || 0), 0)
    });
  });

  router.get('/crm/targets', requireRoles('SALES_REPRESENTATIVE', 'SALES_HEAD', 'MAIN_ADMIN', 'ADMIN'), (req: Request, res: Response) => {
    if (isCrmSqlCutoverEnabled()) return handleCrmPipelineSqlRoute('crmTargets', req, res, { getDatabase: sourceGetDatabase, onCommit: onSqlCommit });
    const db = ensureCrmDataInitialized(getDatabase());
    return res.json({ targets: db.salesReps.filter(r => canAccessSalesRecord(db, (req as any).user, { userId: r.id })).map(r => ({ id: r.id, name: r.name, monthlyTarget: r.monthlyTarget ?? 30 })) });
  });

  router.put('/crm/targets', requireRoles('MAIN_ADMIN', 'ADMIN', 'SALES_HEAD'), (req: Request, res: Response) => {
    if (isCrmSqlCutoverEnabled()) return handleCrmPipelineSqlRoute('crmTargets', req, res, { getDatabase: sourceGetDatabase, onCommit: onSqlCommit });
    const db = ensureCrmDataInitialized(getDatabase());
    const { repId, monthlyTarget } = req.body;
    const rep = (db.salesReps || []).find((r: any) => r.id === repId);
    if (!rep) {
      return res.status(404).json({ error: 'Sales Representative not found.' });
    }
    if (!canAccessSalesRecord(db, (req as any).user, { userId: rep.id })) return res.status(403).json({ error: 'Target is outside your sales scope.' });
    const month = String(req.body.month || indianDateKey().slice(0, 7));
    if (!/^\d{4}-(?:0[1-9]|1[0-2])$/.test(month)) return res.status(400).json({ error: 'Use YYYY-MM for target month.' });
    const supplied = req.body.targets && typeof req.body.targets === 'object' ? req.body.targets : { calls: monthlyTarget };
    const targets = { calls: Number(supplied.calls ?? monthlyTarget), visits: Number(supplied.visits ?? rep.monthlyVisitTarget ?? 0), inquiries: Number(supplied.inquiries ?? rep.monthlyInquiryTarget ?? 0), orders: Number(supplied.orders ?? rep.monthlyOrderTarget ?? 0), revenue: Number(supplied.revenue ?? rep.monthlyAmountTarget ?? 0) };
    if (Object.values(targets).some(value => !Number.isFinite(value) || value < 0)) return res.status(400).json({ error: 'All five monthly targets must be valid non-negative numbers.' });
    if (!db.crmTargets) db.crmTargets = [];
    db.crmTargets.push({ id: `target-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`, repId: rep.id, month, targets, monthlyTarget: targets.calls, previousTarget: rep.monthlyTarget, actorId: (req as any).user.userId, updatedAt: new Date().toISOString() });
    if (month === indianDateKey().slice(0, 7)) { rep.monthlyTarget = targets.calls; rep.monthlyVisitTarget = targets.visits; rep.monthlyInquiryTarget = targets.inquiries; rep.monthlyOrderTarget = targets.orders; rep.monthlyAmountTarget = targets.revenue; }
    saveDatabase(db);
    return res.json({ success: true, rep: publicCustomer(rep) });
  });

  const reportMonthKey = (row: any, fields: string[]) => {
    for (const field of fields) { const value = row?.[field]; if (value) { const key = indianDateKey(value); if (key) return key.slice(0, 7); } }
    return '';
  };
  const isReportOrderComplete = (order: any) => ['completed', 'dispatched'].includes(String(order?.orderStatus || order?.status || order?.factoryStage || '').toLowerCase());

  // Month-scoped report payload shared by the overview, PDF and workbook exports.
  router.get(['/reports/data', '/crm/reports/data'], requireRoles('SALES_REPRESENTATIVE', 'SALES_HEAD', 'MAIN_ADMIN', 'ADMIN'), async (req: Request, res: Response) => {
    const db = ensureCrmDataInitialized(getDatabase());
    const user = (req as any).user || {};
    const role = String(user.role || '').toUpperCase();
    const month = String(req.query.month || indianDateKey().slice(0, 7));
    if (!/^\d{4}-(?:0[1-9]|1[0-2])$/.test(month)) return res.status(400).json({ error: 'Use YYYY-MM for report month.' });
    const requestedRepId = String(req.query.repId || (role === 'SALES_REPRESENTATIVE' ? user.userId : 'all'));
    const ownRep = role === 'SALES_REPRESENTATIVE' ? (db.salesReps || []).find((rep: any) => canAccessSalesRecord(db, user, { userId: rep.id })) : null;
    if (role === 'SALES_REPRESENTATIVE' && requestedRepId !== 'all' && !salesScopeIds(db, { userId: ownRep?.id || user.userId, role }).has(requestedRepId)) return res.status(403).json({ error: 'Sales representatives can only view their own report.' });
    const repId = role === 'SALES_REPRESENTATIVE' ? String(ownRep?.id || user.userId) : requestedRepId;
    const targetRepIds = repId === 'all' ? null : salesScopeIds(db, { userId: repId, role: 'SALES_REPRESENTATIVE' });
    const inScope = (row: any, keys: string[]) => canAccessSalesRecord(db, user, row, keys) && (!targetRepIds || keys.some(key => targetRepIds.has(String(row?.[key] || ''))));
    const inMonth = (row: any, fields: string[]) => reportMonthKey(row, fields) === month;
    const calls = (db.crmCalls || []).filter((x: any) => inScope(x, ['userId']) && inMonth(x, ['timestamp', 'createdAt', 'date']));
    const visitPartyKey = (x: any) => String(x.customerId || x.mobileNumber || x.shopName || x.id).trim().toLowerCase();
    const visitSequence = new Map<string, number>();
    const visits = (db.crmVisits || []).filter((x: any) => inScope(x, ['userId'])).sort((a: any,b: any)=>String(a.timestamp||a.createdAt||a.date||'').localeCompare(String(b.timestamp||b.createdAt||b.date||''))).map((x: any) => { const key=visitPartyKey(x), reportSequence=(visitSequence.get(key)||0)+1; visitSequence.set(key,reportSequence); return { ...x, reportSequence }; }).filter((x: any) => inMonth(x, ['timestamp', 'createdAt', 'date']));
    const allFollowups = (db.crmFollowUps || []).filter((x: any) => inScope(x, ['userId', 'assignedSalesRepId'])).sort((a: any,b: any)=>String(a.timestamp||a.createdAt||a.dueDate||'').localeCompare(String(b.timestamp||b.createdAt||b.dueDate||'')));
    const followupSequence = new Map<string, number>();
    const followups = allFollowups.map((x: any) => { const key=visitPartyKey(x), reportSequence=(followupSequence.get(key)||0)+1; followupSequence.set(key,reportSequence); return { ...x, reportSequence }; }).filter((x: any) => inMonth(x, ['timestamp', 'createdAt', 'dueDate']));
    const inquiries = (db.enquiries || []).filter((x: any) => inScope(x, ['salesRepId', 'assignedSalesRepId']) && inMonth(x, ['createdAt', 'date', 'timestamp']));
    const orderSource = ['SALES_REPRESENTATIVE', 'SALES_HEAD'].includes(role) ? await loadScopedSalesOrders(db, user) : (db.orders || []);
    const orders = orderSource.filter((x: any) => inScope(x, ['salesRepId', 'assignedSalesRepId']));
    const completedOrders = orders.filter((x: any) => isReportOrderComplete(x) && inMonth(x, ['completedAt', 'completionDate', 'dispatchedAt', 'updatedAt', 'date']));
    const pendingInquiries = (db.enquiries || []).filter((x: any) => inScope(x, ['salesRepId', 'assignedSalesRepId']) && !['converted', 'closed', 'rejected', 'completed'].includes(String(x.status || x.stage || '').toLowerCase()));
    const pendingOrders = orders.filter((x: any) => !isReportOrderComplete(x) && !['cancelled', 'rejected'].includes(String(x.orderStatus || x.status || '').toLowerCase()));
    const customers = (db.customers || []).filter((x: any) => inScope(x, ['assignedSalesRepId', 'salesRepId']));
    const newParties = customers.filter((x: any) => inMonth(x, ['createdAt', 'dateCreated']));
    const touchedCustomerIds = new Set([...calls, ...visits, ...followups, ...inquiries, ...completedOrders].map((row: any) => String(row.customerId || '')).filter(Boolean));
    const oldParties = customers.filter((x: any) => !inMonth(x, ['createdAt', 'dateCreated']) && touchedCustomerIds.has(String(x.id)));
    const followupsWithPartyType = followups.map((row: any) => {
      const customer = row.customerId ? customers.find((candidate: any) => String(candidate.id) === String(row.customerId)) : undefined;
      const partyType = customer ? (inMonth(customer, ['createdAt', 'dateCreated']) ? 'New Party' : 'Existing Party') : 'Party record unavailable';
      return { ...row, partyType };
    });
    const scrub = (rows: any[]) => rows.map(publicCustomer);
    const representative = (db.salesReps || []).find((x: any) => x.id === repId);
    return res.json({ month, repId, representative: representative ? { id: representative.id, name: representative.name, employeeId: representative.employeeId } : null,
      partySummary: { newParties: scrub(newParties), existingParties: scrub(oldParties) },
      calls: scrub(calls), visits: scrub(visits), followups: scrub(followupsWithPartyType), inquiries: scrub(inquiries), completedOrders: scrub(completedOrders), pendingInquiries: scrub(pendingInquiries), pendingOrders: scrub(pendingOrders) });
  });

  // PDF Report Export
  router.get(['/reports/pdf', '/crm/reports/pdf'], requireRoles('SALES_REPRESENTATIVE', 'SALES_HEAD', 'MAIN_ADMIN', 'ADMIN'), async (req: Request, res: Response) => {
    try {
      const db = ensureCrmDataInitialized(getDatabase());
      const reportType = String(req.query.type || 'summary');
      const repId = String(req.query.repId || '');
      const month = String(req.query.month || indianDateKey().slice(0, 7));
      if (!/^\d{4}-(?:0[1-9]|1[0-2])$/.test(month)) return res.status(400).json({ error: 'Use YYYY-MM for report month.' });
      const user = (req as any).user || {};
      const targetRepId = repId || 'all';
      const targetRepIds = targetRepId === 'all' ? null : salesScopeIds(db, { userId: targetRepId, role: 'SALES_REPRESENTATIVE' });
      const belongsToTargetRep = (row: any, keys: string[]) => !targetRepIds || keys.some(key => targetRepIds.has(String(row?.[key] || '')));

      if (!['summary', 'detailed', 'full'].includes(reportType)) return res.status(400).json({ error: 'Unknown report type.' });
      const matchesMonth = (row: any, keys: string[]) => keys.some(key => row?.[key] && indianDateKey(row[key]).startsWith(month));
      const loadReportRecords = async (collection: CrmSqlCollection, legacy: any[]): Promise<any[]> => {
        if (!isCrmSqlCutoverEnabled()) return legacy;
        const records: any[] = [];
        let cursor: string | null = null;
        do {
          const page = await listCrmRecords({ collection, actor: user, scopeDatabase: db, limit: 100, cursor, slim: false });
          records.push(...page.records);
          if (!page.hasMore) return records;
          if (!page.nextCursor || page.nextCursor === cursor) throw new Error('CRM report pagination did not advance.');
          cursor = page.nextCursor;
        } while (cursor);
        return records;
      };
      const [callRows, visitRows, inquiryRows, followUpRows, orderRows] = await Promise.all([
        loadReportRecords('crmCalls', db.crmCalls || []),
        loadReportRecords('crmVisits', db.crmVisits || []),
        loadReportRecords('enquiries', db.enquiries || []),
        reportType === 'summary' ? [] : loadReportRecords('crmFollowUps', db.crmFollowUps || []),
        isOrdersSqlCutoverRequested() ? (ordersReadAdapter?.loadAllOrders || loadOrdersFromRelational)() : db.orders || []
      ]);
      if (!orderRows) return res.status(503).json({ error: 'Orders are temporarily unavailable. Please retry the report.' });
      const scoped = (rows: any[], keys: string[]) =>
        rows.filter(row => canAccessSalesRecord(db, user, row, keys) && belongsToTargetRep(row, keys));
      const activityDates = ['timestamp', 'createdAt', 'date'];
      const scopedCalls = scoped(callRows, ['userId']);
      const calls = scopedCalls.filter(row => matchesMonth(row, activityDates));
      const visits = scoped(visitRows, ['userId']).filter(row => matchesMonth(row, activityDates));
      const enquiries = scoped(inquiryRows, ['salesRepId', 'assignedSalesRepId']).filter(row => matchesMonth(row, ['createdAt', 'date', 'timestamp']));
      const orders = scoped(orderRows, ['salesRepId', 'assignedSalesRepId']).filter(row => !row.archivedAt);
      const orderDate = (row: any) => String(row.createdAt || row.orderDate || row.date || row.createdDate || '');
      const party = (row: any) => String(row.customerShopName || row.shopName || row.partyName || row.companyName || '');
      const statusLabel = (value: unknown) => String(value || '').trim().replace(/[_-]+/g, ' ').replace(/(^|\s)\p{L}/gu, letter => letter.toUpperCase());
      const monthlyOrders = orders.filter(order => {
        const placed = orderDate(order);
        const placedMonth = placed && indianDateKey(placed).slice(0, 7);
        return (placedMonth || getYearMonth(order)) === month;
      }).map(order => {
        const legacyStatus = String(order.status || '').trim().toLowerCase();
        const cancelled = isOrderCancelled(order) || ['cancelled', 'canceled'].includes(legacyStatus);
        const bucket = classifyFactoryOrderTab(order);
        const excluded = cancelled || bucket === 'cancelled_rejected';
        const completed = !excluded && (bucket === 'completed' || isReportOrderComplete(order));
        const billed = [order.finalInvoiceAmount, order.invoiceAmount, order.billedAmount]
          .map(Number).find(value => Number.isFinite(value) && value > 0) || 0;
        const orderValue = Number(order.totalAmount || order.grandTotal || order.amount) || 0;
        const revenue = billed || (completed && Number.isFinite(orderValue) ? orderValue : 0);
        return {
          date: orderDate(order),
          party: party(order),
          status: cancelled ? 'Cancelled' : excluded ? 'Rejected' : completed ? 'Completed'
            : statusLabel(order.orderStatus || order.factoryStage || order.status) || 'Pending',
          amount: excluded ? 0 : Math.round(revenue * 100) / 100
        };
      });
      const achievedOrderCount = monthlyOrders.filter(order => order.status === 'Completed').length;
      const achievedRevenue = sumCrmReportRevenue(monthlyOrders);
      let combinedOrderTarget = 0;
      let combinedRevenueTarget = 0;

      const monthLabel = new Date(`${month}-01T00:00:00Z`).toLocaleDateString('en-US', { month: 'short', year: '2-digit', timeZone: 'UTC' }).toUpperCase();
      const targetReps = (db.salesReps || []).filter((r: any) => canAccessSalesRecord(db, user, { userId: r.id }) && belongsToTargetRep({ userId: r.id }, ['userId']));
      const targetLines = targetReps.flatMap((rep: any) => {
        const repIds = salesScopeIds(db, { userId: rep.id, role: 'SALES_REPRESENTATIVE' });
        const belongsToRep = (row: any, keys: string[]) => keys.some(key => repIds.has(String(row?.[key] || '')));
        const history = [...(db.crmTargets || [])].filter((t: any) => t.repId === rep.id && t.month <= month).sort((a: any,b: any)=>String(a.month).localeCompare(String(b.month)));
        const saved = history.filter((t: any)=>t.month===month).at(-1) || history.at(-1);
        const achievementSnapshot = ((db as any).crmAchievementSnapshots || []).find((t: any)=>t.repId===rep.id && t.month===month)?.achievement;
        const t = saved?.targets || {};
        const calculatedAchievement = {
          calls: calls.filter((x: any)=>belongsToRep(x,['userId'])).length,
          visits: visits.filter((x: any)=>belongsToRep(x,['userId'])).length,
          inquiries: enquiries.filter((x: any)=>belongsToRep(x,['salesRepId'])).length
        };
        const achieved = achievementSnapshot || calculatedAchievement;
        const targets = { calls:Number(t.calls??saved?.monthlyTarget??rep.monthlyTarget??0), visits:Number(t.visits??saved?.monthlyVisitTarget??rep.monthlyVisitTarget??0), inquiries:Number(t.inquiries??rep.monthlyInquiryTarget??0), orders:Number(t.orders??rep.monthlyOrderTarget??0), revenue:Number(t.revenue??rep.monthlyAmountTarget??0) };
        combinedOrderTarget += targets.orders || 0;
        combinedRevenueTarget += targets.revenue || 0;
        return (['calls','visits','inquiries'] as const).filter(key=>Number(targets[key]||0)>0).map(key=>`TARGET|${rep.name}|${key}|${achieved[key]}|${targets[key]}`);
      });
      const reportName = targetReps.length === 1 ? targetReps[0].name : 'Sales Team';
      if (combinedOrderTarget > 0) targetLines.push(`TARGET|${reportName}|orders|${achievedOrderCount}|${combinedOrderTarget}`);
      if (combinedRevenueTarget > 0) targetLines.push(`TARGET|${reportName}|revenue|${achievedRevenue}|${combinedRevenueTarget}`);
      const summaryLines = [
        `Representative: ${reportName}`,
        `Report Month: ${monthLabel}`,
        ...targetLines,
        ...(combinedRevenueTarget > 0 ? [] : [`REVENUE: Rs. ${achievedRevenue.toLocaleString('en-IN')}`])
      ];
      const activityDate = (row: any) => String(row.timestamp || row.createdAt || row.date || '');
      const followUpsByActivity = new Map<string, any[]>();
      for (const followUp of scoped(followUpRows, ['userId', 'assignedSalesRepId'])) {
        const source = String(followUp.sourceActivityId || '');
        if (!source || ['cancelled', 'canceled'].includes(String(followUp.status || '').toLowerCase())) continue;
        const list = followUpsByActivity.get(source) || [];
        list.push(followUp);
        followUpsByActivity.set(source, list);
      }
      const finishedFollowUps = (activity: any) => (followUpsByActivity.get(String(activity.id)) || [])
        .filter(row => ['completed', 'done'].includes(String(row.status || '').toLowerCase())).length;
      const callFollowUpSequence = new Map<any, number>();
      const callsByParty = new Map<string, number>();
      for (const call of [...scopedCalls].sort((left, right) => activityDate(left).localeCompare(activityDate(right)))) {
        if (!/follow[\s-]*up/i.test(String(call.purpose || ''))) continue;
        const key = `${call.userId || ''}:${call.customerId || party(call).trim().toLowerCase() || call.id}`;
        const count = (callsByParty.get(key) || 0) + 1;
        callsByParty.set(key, count);
        callFollowUpSequence.set(call, count);
      }
      const convertedInquiryIds = new Set(orders.map(order => String(order.inquiryId || '')).filter(Boolean));
      const followUpCount = (count: number) => `${count} ${count === 1 ? 'time' : 'times'}`;
      const sections: CrmReportSections = {
        calls: calls.map(call => {
          const count = Math.max(callFollowUpSequence.get(call) || 0, finishedFollowUps(call));
          const scheduled = call.nextFollowUpDate || followUpsByActivity.get(String(call.id))?.length;
          return { date: activityDate(call), party: party(call), outcome: String(call.outcome || call.interestStatus || ''), followUp: count ? followUpCount(count) : scheduled ? 'Scheduled' : '0 times' };
        }),
        visits: [...visits].sort((left, right) => activityDate(left).localeCompare(activityDate(right)) || String(left.id || '').localeCompare(String(right.id || ''))).map(visit => ({
          photoUrl: typeof visit.photoUrl === 'string' ? visit.photoUrl : undefined,
          date: activityDate(visit), party: party(visit), purpose: String(visit.purpose || ''),
          outcome: [...new Set([visit.response, visit.interestStatus].filter(Boolean))].join(' / '),
          followUp: finishedFollowUps(visit) ? 'Completed' : visit.followUpDate || followUpsByActivity.get(String(visit.id))?.length ? 'Scheduled' : statusLabel(visit.nextVisitRequired) || 'No'
        })),
        inquiries: enquiries.map(inquiry => ({
          date: String(inquiry.createdAt || inquiry.date || inquiry.timestamp || ''), party: party(inquiry),
          interest: String(inquiry.interestStatus || inquiry.interestLevel || inquiry.interest || ''),
          status: inquiry.wonOrderId || convertedInquiryIds.has(String(inquiry.id))
            ? 'Converted' : statusLabel(inquiry.status || inquiry.stage) || 'Open',
          reason: [...new Set([inquiry.rejectionReason, inquiry.inquiryPiRejectionReason, inquiry.rejectionNotes].filter(Boolean))].join(' - ')
        })),
        orders: monthlyOrders
      };
      const pdfBytes = await createCrmReportPdf(summaryLines, sections, reportType !== 'summary', {
        primary: typeof req.query.primary === 'string' ? req.query.primary : undefined,
        accent: typeof req.query.accent === 'string' ? req.query.accent : undefined,
        surface: typeof req.query.surface === 'string' ? req.query.surface : undefined,
        surface2: typeof req.query.surface2 === 'string' ? req.query.surface2 : undefined,
        surface3: typeof req.query.surface3 === 'string' ? req.query.surface3 : undefined,
        card: typeof req.query.card === 'string' ? req.query.card : undefined,
        text: typeof req.query.text === 'string' ? req.query.text : undefined
      });
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `attachment; filename=HOC_Sales_CRM_Report_${reportType}.pdf`);
      return res.send(Buffer.from(pdfBytes));
    } catch (error: any) {
      console.error('[PDF Report Error]:', error);
      return res.status(500).json({ error: 'Failed to generate PDF report', details: error.message });
    }
  });

  router.use((error: any, _req: Request, res: Response, next: any) => {
    if (res.headersSent) return next(error);
    if (error instanceof SessionStoreUnavailable) {
      res.setHeader('X-Session-Store-Unavailable', '1');
    return res.status(503).json({ error: 'SESSION_STORE_UNAVAILABLE', retryable: true, message: 'Reconnecting to sign-in storage. Please retry.' });
    }
    return next(error);
  });
  return router;
}

