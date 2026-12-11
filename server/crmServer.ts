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
import { UNIVERSAL_WATTAGES } from '../src/constants/universalSpecs';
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
  WattageDriverRule,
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
      voltageDriverRules: [],
      wattageDriverRules: []
    };
  }
  // Existing saved four-rule settings have no fifth collection yet.
  if (!Array.isArray(db.comprehensiveLogic.voltageDriverRules)) {
    db.comprehensiveLogic.voltageDriverRules = [];
  }
  if (!Array.isArray(db.comprehensiveLogic.wattageDriverRules)) {
    db.comprehensiveLogic.wattageDriverRules = [];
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
        ((r as any).username && (r as any).username.toLowerCase() === id.toLowerCase()) ||
        (r.email && r.email.toLowerCase() === id.toLowerCase())
      );
      if (rep && rep.status !== 'inactive') {
        const linkedMember = findMemberForSalesRep(db, rep);
        return res.json({ 
          valid: true, 
          rep: { 
            id: rep.id, 
            name: linkedMember?.name || rep.name,
            employeeId: linkedMember?.memberId || rep.employeeId,
            mobile: linkedMember?.mobile || rep.mobile,
            email: linkedMember?.email || rep.email,
            city: rep.city,
            photoUrl: linkedMember?.photoUrl || rep.photoUrl,
            avatarUrl: linkedMember?.avatarUrl || rep.avatarUrl,
            status: linkedMember?.status || rep.status,
            canPlaceDirectFactoryOrder: linkedMember?.canPlaceDirectFactoryOrder ?? rep.canPlaceDirectFactoryOrder,
            canViewAccountingData: linkedMember?.canViewAccountingData ?? rep.canViewAccountingData,
            canPlaceCustomOrder: linkedMember?.canPlaceCustomOrder ?? rep.canPlaceCustomOrder,
            canViewOrderHistoryTimeline: linkedMember?.canViewOrderHistoryTimeline ?? rep.canViewOrderHistoryTimeline,
            canEditOrders: linkedMember?.canEditOrders ?? rep.canEditOrders,
            monthlyTarget: (linkedMember as any)?.monthlyTarget ?? rep.monthlyTarget ?? 30,
            monthlyInquiryTarget: (linkedMember as any)?.monthlyInquiryTarget ?? rep.monthlyInquiryTarget ?? 50,
            monthlyOrderTarget: (linkedMember as any)?.monthlyOrderTarget ?? rep.monthlyOrderTarget ?? 20,
            monthlyAmountTarget: (linkedMember as any)?.monthlyAmountTarget ?? rep.monthlyAmountTarget ?? 500000
          } 
        });
      }

      // Fallback check in db.members for SALES_REPRESENTATIVE
      const member = db.members.find(m =>
        (m.id === id || m.id === `member-${id}` || m.memberId === id || (cleanDigits.length === 10 && normalizeMobile(m.mobile) === cleanDigits)) && 
        m.role === 'SALES_REPRESENTATIVE' && 
        m.status !== 'inactive'
      );
      if (member) {
        return res.json({ 
          valid: true, 
          rep: { 
            id: member.id.replace('member-', ''), 
            name: member.name, 
            status: member.status 
          } 
        });
      }

      return res.json({ valid: false, reason: 'sales_rep_deleted_or_inactive' });
    }

    if (normalizedRole === 'PCB_JOB_WORK_PARTY') {
      const party = ((db as any).mountingPcbParties || []).find((record: any) => record.id === id);
      if (!party || party.active === false) return res.json({ valid: false, reason: 'party_deactivated' });
      const mobile = normalizeMobileDigits(party.memberId || party.phone);
      return res.json({
        valid: true,
        member: { id: party.id, memberId: mobile, name: party.name, role: 'PCB_JOB_WORK_PARTY', mobile, department: 'PCB Job-work Party', status: 'active' }
      });
    }

    // Member roles
    const cleanDigits = normalizeMobile(id);
    const member = db.members.find(m =>
      m.id === id || 
      m.memberId === id || 
      m.id === `member-${id}` || 
      m.id === id.replace('member-', '') ||
      (m.mobile && cleanDigits.length === 10 && normalizeMobile(m.mobile) === cleanDigits)
    );
    if (member) {
      if (member.status === 'inactive') {
        return res.json({ valid: false, reason: 'member_deactivated' });
      }
      const linkedRep = (member.role === 'SALES_REPRESENTATIVE' || member.role === 'SALES_HEAD')
        ? findSalesRepForMember(db, member)
        : undefined;
      return res.json({
        valid: true,
        member: {
          id: member.id,
          memberId: member.memberId,
          name: member.name,
          role: member.role,
          mobile: member.mobile,
          email: member.email,
          department: member.department,
          photoUrl: member.photoUrl,
          avatarUrl: member.avatarUrl,
          status: member.status,
          canPlaceDirectFactoryOrder: member.canPlaceDirectFactoryOrder,
          canViewAccountingData: member.canViewAccountingData,
          canPlaceCustomOrder: member.canPlaceCustomOrder,
          canViewOrderHistoryTimeline: member.canViewOrderHistoryTimeline,
          canEditOrders: member.canEditOrders,
          monthlyTarget: (member as any).monthlyTarget,
          monthlyInquiryTarget: (member as any).monthlyInquiryTarget,
          monthlyOrderTarget: (member as any).monthlyOrderTarget,
          monthlyAmountTarget: (member as any).monthlyAmountTarget
        },
        salesRep: linkedRep ? {
          id: linkedRep.id,
          name: member.name || linkedRep.name,
          employeeId: member.memberId || linkedRep.employeeId,
          mobile: member.mobile || linkedRep.mobile,
          email: member.email || linkedRep.email,
          city: linkedRep.city,
          photoUrl: member.photoUrl || linkedRep.photoUrl,
          avatarUrl: member.avatarUrl || linkedRep.avatarUrl,
          status: member.status || linkedRep.status,
          canPlaceDirectFactoryOrder: member.canPlaceDirectFactoryOrder ?? linkedRep.canPlaceDirectFactoryOrder,
          canViewAccountingData: member.canViewAccountingData ?? linkedRep.canViewAccountingData,
          canPlaceCustomOrder: member.canPlaceCustomOrder ?? linkedRep.canPlaceCustomOrder,
          canViewOrderHistoryTimeline: member.canViewOrderHistoryTimeline ?? linkedRep.canViewOrderHistoryTimeline,
          canEditOrders: member.canEditOrders ?? linkedRep.canEditOrders,
          monthlyTarget: (member as any).monthlyTarget ?? linkedRep.monthlyTarget ?? 30,
          monthlyInquiryTarget: (member as any).monthlyInquiryTarget ?? linkedRep.monthlyInquiryTarget ?? 50,
          monthlyOrderTarget: (member as any).monthlyOrderTarget ?? linkedRep.monthlyOrderTarget ?? 20,
          monthlyAmountTarget: (member as any).monthlyAmountTarget ?? linkedRep.monthlyAmountTarget ?? 500000
        } : null
      });
    }

    return res.json({ valid: false, reason: 'user_not_found' });
  });

  // Sales Head team overview. Restricted server-side to Sales Heads and Main Admins.
  router.get('/sales-head/dashboard', async (req: Request, res: Response) => {
    const db = ensureCrmDataInitialized(getDatabase());
    const actor = (req as any).user;
    const actorRepId = String(actor?.userId || '').replace(/^member-/, '');
    const actorMember = (db.members || []).find((m: any) =>
      m.id === actor?.userId || m.id === `member-${actorRepId}` || m.memberId === actor?.identifier
    );
    const normalizeRole = (value: unknown) => String(value || '').trim().toUpperCase().replace(/[\s-]+/g, '_');
    const isMainAdmin = ['MAIN_ADMIN', 'ADMIN'].includes(normalizeRole(actor?.role));
    if (!isMainAdmin && String(actorMember?.role || '').trim().toUpperCase().replace(/[\s-]+/g, '_') !== 'SALES_HEAD') {
      return res.status(403).json({ error: 'Sales Head access is required.' });
    }

    const customers = (db.customers || []).filter(c => canAccessSalesRecord(db, actor, c, ['assignedSalesRepId'])).map((customer: any) => publicCustomer(customer));
    const scopedRepRecords = (db.salesReps || []).filter((rep: any) => canAccessSalesRecord(db, actor, { userId: rep.id }));
    const scopedOrderRows = isMainAdmin ? (db.orders || []) : await loadScopedSalesOrders(db, actor);
    const reps = scopedRepRecords.map((rep: any) => {
      const member = findMemberForSalesRep(db, rep);
      const repId = String(rep.id);
      const repMobile = normalizeMobile(String(member?.mobile || rep.mobile || ''));
      const assignedCustomers = customers.filter((customer: any) =>
        customer.assignedSalesRepId === repId ||
        (repMobile && normalizeMobile(String(customer.referenceId || '')) === repMobile)
      );
      const customerIds = new Set(assignedCustomers.map((customer: any) => customer.id));
      const inquiries = (db.enquiries || []).filter((item: any) =>
        item.salesRepId === repId ||
        (repMobile && normalizeMobile(String(item.referenceId || '')) === repMobile) ||
        customerIds.has(item.customerId)
      );
      const orders = scopedOrderRows.filter((item: any) =>
        item.salesRepId === repId ||
        (repMobile && normalizeMobile(String(item.referenceId || '')) === repMobile) ||
        customerIds.has(item.customerId)
      );
      const inquiryStages = inquiries.reduce((counts: Record<string, number>, item: any) => {
        const stage = String(item.status || 'pending');
        counts[stage] = (counts[stage] || 0) + 1;
        return counts;
      }, {});
      return {
        id: rep.id,
        name: member?.name || rep.name,
        employeeId: member?.memberId || rep.employeeId,
        photoUrl: member?.photoUrl || rep.photoUrl,
        avatarUrl: member?.avatarUrl || rep.avatarUrl,
        whatsappNumber: member?.whatsappNumber || rep.whatsappNumber,
        mobile: member?.mobile || rep.mobile,
        email: member?.email || rep.email,
        city: rep.city,
        status: member?.status || rep.status,
        role: member?.role === 'SALES_HEAD' ? 'SALES_HEAD' : 'SALES_REPRESENTATIVE',
        monthlyTarget: member?.monthlyTarget ?? rep.monthlyTarget ?? 30,
        monthlyInquiryTarget: member?.monthlyInquiryTarget ?? rep.monthlyInquiryTarget ?? 50,
        monthlyOrderTarget: member?.monthlyOrderTarget ?? rep.monthlyOrderTarget ?? 20,
        monthlyAmountTarget: member?.monthlyAmountTarget ?? rep.monthlyAmountTarget ?? 500000,
        totalCustomers: assignedCustomers.length,
        totalInquiries: inquiries.length,
        totalOrders: orders.length,
        convertedInquiries: inquiries.filter((item: any) => item.status === 'converted').length,
        completedOrders: orders.filter((item: any) => !isOrderCancelled(item) && (item.orderStatus === 'completed' || item.factoryStage === 'completed')).length,
        runningOrders: orders.filter((item: any) => !isOrderCancelled(item) && item.orderStatus !== 'completed' && item.factoryStage !== 'completed').length,
        inquiryStages
      };
    });

    const scopedEnquiries = (db.enquiries || []).filter(e => canAccessSalesRecord(db, actor, e, ['salesRepId']));
    const scopedOrders = scopedOrderRows.filter(o => canAccessSalesRecord(db, actor, o, ['salesRepId']));
    const summary = {
        salesRepresentatives: reps.filter((rep: any) => rep.role === 'SALES_REPRESENTATIVE').length,
        totalCustomers: customers.length,
        totalInquiries: scopedEnquiries.length,
        totalOrders: scopedOrders.length,
        activeFollowUps: scopedEnquiries.filter((item: any) => ['pending', 'contacted', 'pricing_shared', 'followup_1', 'followup_2', 'followup_3'].includes(item.status)).length
      };
    const ownSalesRepId = (db.salesReps || []).find((rep: any) => {
      const member = findMemberForSalesRep(db, rep);
      return String(rep.id) === actorRepId || Boolean(actorMember && member?.id === actorMember.id);
    })?.id || actorRepId;

    // The team landing view only needs aggregates. Details are fetched when a
    // representative is opened, avoiding a large orders/customers payload on mobile.
    const view = String(req.query.view || '').trim().toLowerCase();
    if (view === 'summary') return res.json({ summary, salesReps: reps, ownSalesRepId });

    const requestedRepId = String(req.query.repId || '').trim();
    if (requestedRepId) {
      const rep = reps.find((item: any) => String(item.id) === requestedRepId);
      if (!rep) return res.status(404).json({ error: 'Sales representative is not available in this team.' });
      const repMobile = normalizeMobile(String(rep.mobile || ''));
      const customerIds = new Set(customers.filter((customer: any) =>
        customer.assignedSalesRepId === requestedRepId ||
        (repMobile && normalizeMobile(String(customer.referenceId || '')) === repMobile)
      ).map((customer: any) => customer.id));
      return res.json({
        summary,
        salesReps: reps,
        ownSalesRepId,
        customers: customers.filter((customer: any) => customerIds.has(customer.id)),
        inquiries: scopedEnquiries.filter((item: any) =>
          String(item.salesRepId || '') === requestedRepId ||
          (repMobile && normalizeMobile(String(item.referenceId || '')) === repMobile) ||
          customerIds.has(item.customerId)
        ),
        orders: scopedOrders.filter((item: any) =>
          String(item.salesRepId || item.assignedSalesRepId || '') === requestedRepId ||
          (repMobile && normalizeMobile(String(item.referenceId || '')) === repMobile) ||
          customerIds.has(item.customerId)
        )
      });
    }

    return res.json({ summary, salesReps: reps, ownSalesRepId, customers, inquiries: scopedEnquiries, orders: scopedOrders });
  });

  // Sales Rep Dashboard Data: View ONLY Assigned Customers, Inquiries, Orders
  router.get('/rep/:id/dashboard', async (req: Request, res: Response) => {
    const authUser = (req as any).user;
    if (!authUser) {
      return res.status(401).json({ error: 'Authentication required. Please log in.' });
    }

    const db = ensureCrmDataInitialized(getDatabase());
    const { id } = req.params;
    const role = normalizeRole(authUser.role);

    if (role === 'CUSTOMER') {
      return res.status(403).json({ error: 'Access restricted to Sales Representatives.' });
    }

    if (role === 'SALES_HEAD' && !canAccessSalesRecord(db, authUser, { userId: id })) return res.status(403).json({ error: 'Representative is outside your team.' });
    if (role === 'SALES_REPRESENTATIVE') {
      const repId = String(authUser.userId || authUser.id || '').replace(/^member-/, '');
      const cleanParamId = String(id).replace(/^member-/, '');
      if (repId !== cleanParamId && authUser.identifier !== id) {
        return res.status(403).json({ error: 'Unauthorized: You can only view your own dashboard.' });
      }
    }

    const rep = db.salesReps.find(r => r.id === id || r.id === id.replace(/^member-/, ''));

    if (!rep) {
      return res.status(404).json({ error: 'Sales Representative not found.' });
    }
    // Filter ONLY assigned customers
    const assignedCustomers = db.customers
      .filter(c => c.assignedSalesRepId === id || normalizeMobile(c.referenceId) === normalizeMobile(rep.mobile))
      .map((customer: any) => publicCustomer(customer));
    // Filter ONLY assigned inquiries
    const assignedInquiries = (db.enquiries || []).filter(e =>
      e.salesRepId === id || 
      (e.referenceId && normalizeMobile(e.referenceId) === normalizeMobile(rep.mobile)) ||
      assignedCustomers.some(c => c.id === e.customerId)
    );

    // Read only this representative's relational order scope after cutover.
    const scopedOrderRows = await loadScopedSalesOrders(db, {
      ...authUser,
      role: 'SALES_REPRESENTATIVE',
      userId: rep.id
    }, rep.id);
    const assignedOrders = scopedOrderRows.filter(o =>
      o.salesRepId === id ||
      o.salesRepId === rep.id ||
      (o.referenceId && normalizeMobile(o.referenceId) === normalizeMobile(rep.mobile)) ||
      assignedCustomers.some(c => c.id === o.customerId)
    );

    const convertedInquiries = assignedInquiries.filter(e => e.status === 'converted').length;
    const completedOrders = assignedOrders.filter(o => o.orderStatus === 'completed' || o.orderStatus === 'confirmed').length;
    const target = rep.monthlyTarget || 30;
    const achievementRate = target > 0 ? Math.round((completedOrders / target) * 100) : 0;
    const conversionRate = assignedInquiries.length > 0 
      ? Math.round((convertedInquiries / assignedInquiries.length) * 100) 
      : 0;

    return res.json({
      rep: {
        id: rep.id,
        name: rep.name,
        employeeId: rep.employeeId,
        mobile: rep.mobile,
        whatsappNumber: rep.whatsappNumber,
        email: rep.email,
        city: rep.city,
        monthlyTarget: target
      },
      stats: {
        totalCustomers: assignedCustomers.length,
        totalInquiries: assignedInquiries.length,
        convertedInquiries,
        conversionRate,
        totalOrders: assignedOrders.length,
        completedOrders,
        monthlyTarget: target,
        achievementRate
      },
      customers: assignedCustomers,
      inquiries: assignedInquiries,
      orders: assignedOrders
    });
  });

  // ==========================================
  // 7. INQUIRY & WHATSAPP ROUTING SYSTEM
  // ==========================================

  // Helper to safely extract integer quantity from any number or string (e.g. "80 pieces", "80 pcs", 80)
  const parseCleanQty = (raw: any, fallback = 10): number => {
    if (typeof raw === 'number' && !isNaN(raw) && raw > 0) return Math.round(raw);
    if (!raw) return fallback;
    const str = String(raw).trim();
    const match = str.match(/\d+/);
    if (match) {
      const val = parseInt(match[0], 10);
      return isNaN(val) || val <= 0 ? fallback : val;
    }
    return fallback;
  };

  // Helper to extract structured item rows from message or fallback
  const parseInquiryItemsFromMessage = (
    rawMsg?: string,
    fallbackModel?: string,
    fallbackProductName?: string,
    fallbackVariant?: string,
    fallbackQty?: number | string
  ): any[] => {
    const items: any[] = [];
    if (!rawMsg) {
      if (fallbackModel && fallbackModel !== 'GENERAL') {
        const isCustom = fallbackModel === 'Finish' || fallbackModel === 'SKD' || fallbackModel === 'Housing' || fallbackModel.toUpperCase().startsWith('CUSTOM-');
        const unitMatch = fallbackVariant?.match(/\b(\d+)\s*(Mtrs|Mtr|Meter|Meters|Kgs|Kg|Ft|Gms|Sets|Set|Kits|Kit|Boxes|Box|Rolls|Roll|Pcs|Pieces)\b/i);
        const textToCheck = [fallbackVariant, fallbackProductName, fallbackModel].filter(Boolean).join(' ');
        const resolvedSupply = /\b(?:Housing)\b/i.test(textToCheck) ? 'Housing' : (/\b(?:SKD)\b/i.test(textToCheck) ? 'SKD' : (fallbackModel === 'Housing' ? 'Housing' : (fallbackModel === 'SKD' ? 'SKD' : 'Finish')));
        return [{
          id: `item-${Date.now()}-1`,
          isCustom,
          supplyType: resolvedSupply,
          itemType: resolvedSupply,
          modelNumber: fallbackModel,
          productName: fallbackProductName || fallbackModel,
          variant: fallbackVariant || 'Standard',
          quantity: parseCleanQty(fallbackQty, 10),
          unit: unitMatch?.[2] || 'Pcs',
          status: 'active'
        }];
      }
      return [];
    }

    // Parse each line looking for numbered order lines (e.g. "1. Finish 17mm...", "2. SKD 205...", "1. Model 101...")
    const lines = rawMsg.split(/\r?\n/);
    lines.forEach((rawLine, idx) => {
      const line = rawLine.trim();
      if (!line || line.startsWith('*') || line.startsWith('http') || line.startsWith('📝') || line.startsWith('📍') || line.startsWith('🏬') || line.startsWith('🏢') || line.startsWith('📊') || line.startsWith('📋') || line.startsWith('---')) return;

      let rest = line;
      const numMatch = line.match(/^(\d+)\.\s*(.+)$/);
      if (numMatch) {
        rest = numMatch[2].trim();
      }
      if (!rest || rest.startsWith('*') || rest.startsWith('http') || rest.startsWith('📝') || rest.startsWith('📍') || rest.startsWith('🏬') || rest.startsWith('🏢')) return;

      let qty = 10;
      let unit = 'Pcs';
      let content = rest;

      const endMatch = rest.match(/(?:[·•|,-]\s*)?(\d+)\s*(Mtrs|Mtr|Meter|Meters|Kgs|Kg|Ft|Gms|Sets|Set|Kits|Kit|Boxes|Box|Rolls|Roll|Pcs|Pieces|Units|Unit|\u0AAA\u0AC0\u0AB8)?\s*$/i);
      if (endMatch) {
        qty = parseInt(endMatch[1], 10) || 10;
        if (endMatch[2]) {
          unit = endMatch[2].trim();
          if (unit === '\u0AAA\u0AC0\u0AB8') unit = 'Pcs';
        }
        content = rest.substring(0, endMatch.index).trim();
      }

      content = content.replace(/[\s·•|,-]+$/, '').trim();

      let itemType = 'Finish';
      if (/^(?:Complete\s+SKD|SKD)\b/i.test(content)) {
        itemType = 'SKD';
        content = content.replace(/^(?:Complete\s+SKD|SKD)\s*[·•|:-]?\s*/i, '').trim();
      } else if (/^Finish\b/i.test(content)) {
        itemType = 'Finish';
        content = content.replace(/^Finish\s*[·•|:-]?\s*/i, '').trim();
      } else if (/^Housing\b/i.test(content)) {
        itemType = 'Housing';
        content = content.replace(/^Housing\s*[·•|:-]?\s*/i, '').trim();
      } else if (/\b(?:Housing)\b/i.test(content)) {
        itemType = 'Housing';
      } else if (/\b(?:SKD)\b/i.test(content)) {
        itemType = 'SKD';
      }

      // Check for standard model number (e.g. "103 · 18W · Round..." or "Model 101 | ...")
      const modelMatch = content.match(/^(?:Model\s+)?([A-Za-z0-9_-]{1,8})\s*(?:[·•|]\s*(.*))?$/);
      const hasSpecsAfterModel = Boolean(modelMatch && modelMatch[2] && (
        /\b(\d+W|Round|Square|White|Black|6K|4K|3K|3IN1|Philips|LPF|HPF|Driver)\b/i.test(modelMatch[2])
      ));

      // Also check space-separated universal model format: e.g. "213 12W BK BK" or "103 18W BK"
      const spaceModelMatch = !hasSpecsAfterModel ? content.match(/^([A-Za-z0-9_-]{1,8})\s+(\d+W.*)$/) : null;

      if (modelMatch && hasSpecsAfterModel) {
        const cleanModel = modelMatch[1].replace(/^Model\s+/i, '').trim();
        const specDetails = modelMatch[2].trim();
        items.push({
          id: `item-${Date.now()}-${idx + 1}`,
          isCustom: false,
          supplyType: itemType,
          itemType,
          modelNumber: cleanModel,
          productName: `Model ${cleanModel}`,
          variant: `${itemType} · ${specDetails}`,
          quantity: qty,
          unit,
          status: 'active'
        });
      } else if (spaceModelMatch) {
        const cleanModel = spaceModelMatch[1].replace(/^Model\s+/i, '').trim();
        const specDetails = spaceModelMatch[2].trim();
        items.push({
          id: `item-${Date.now()}-${idx + 1}`,
          isCustom: false,
          supplyType: itemType,
          itemType,
          modelNumber: cleanModel,
          productName: `Model ${cleanModel}`,
          variant: `${itemType} ${cleanModel} ${specDetails}`,
          description: specDetails,
          quantity: qty,
          unit,
          status: 'active'
        });
      } else {
        items.push({
          id: `item-${Date.now()}-${idx + 1}`,
          isCustom: true,
          supplyType: itemType,
          itemType,
          modelNumber: itemType,
          productName: content,
          variant: content,
          description: content,
          quantity: qty,
          unit,
          status: 'active'
        });
      }
    });

    if (items.length > 0) return items;

    if (fallbackModel && fallbackModel !== 'GENERAL') {
      const isCustom = fallbackModel === 'Finish' || fallbackModel === 'SKD' || fallbackModel === 'Housing' || fallbackModel.toUpperCase().startsWith('CUSTOM-');
      const unitMatch = fallbackVariant?.match(/\b(\d+)\s*(Mtrs|Mtr|Meter|Meters|Kgs|Kg|Ft|Gms|Sets|Set|Kits|Kit|Boxes|Box|Rolls|Roll|Pcs|Pieces)\b/i);
      const resolvedSupply = fallbackModel === 'Housing' ? 'Housing' : (fallbackModel === 'SKD' ? 'SKD' : 'Finish');
      return [{
        id: `item-${Date.now()}-1`,
        isCustom,
        supplyType: isCustom ? resolvedSupply : undefined,
        itemType: isCustom ? resolvedSupply : undefined,
        modelNumber: fallbackModel,
        productName: fallbackProductName || fallbackModel,
        variant: fallbackVariant || 'Standard',
        quantity: parseCleanQty(fallbackQty, 10),
        unit: unitMatch?.[2] || 'Pcs',
        status: 'active'
      }];
    }

    return [];
  };

  // Helper to strip WhatsApp boilerplate text
  const sanitizeInquiryMessage = (msg?: string): string => {
    if (!msg) return '';
    return msg
      .replace(/Please share commercial B2B quotation and availability\.?/gi, '')
      .replace(/Thank you!?/gi, '')
      .trim();
  };

  // Customer or System Submits Product Inquiry / WhatsApp Inquiry
  router.post('/crm/enquiries', (req: Request, res: Response) => {
    const db = ensureCrmDataInitialized(getDatabase());
    const {
      customerId,
      productId,
      productModel,
      productName,
      selectedVariant,
      quantity,
      message,
      shareInstructions,
      orderInstructions,
      items,
      inquiryItems,
      inquiryPiRequired,
      inquiryPiInstructions,
      source = 'whatsapp_button'
    } = req.body;

    let customer = customerId ? db.customers.find(c => c.id === customerId) : null;
    let assignedRep: SalesRepresentative | undefined;

    if (customer) {
      if (customer.status === 'inactive') {
        return res.status(403).json({ error: 'Your customer account is currently inactive. Please contact administration.' });
      }
      assignedRep = db.salesReps.find(r =>
        r.id === customer!.assignedSalesRepId ||
        normalizeMobile(r.mobile) === normalizeMobile(customer!.referenceId)
      );

      if (assignedRep && assignedRep.status === 'inactive') {
        return res.status(403).json({ 
          error: `Ordering is temporarily paused because your assigned sales representative (${assignedRep.name}) is currently inactive. Please contact administration to reactivate ordering privileges.`,
          repInactive: true,
          repName: assignedRep.name
        });
      }
    }

    // Fallback to first active rep if no assigned rep found
    if (!assignedRep) {
      assignedRep = db.salesReps.find(r => r.status === 'active');
      if (!assignedRep) return res.status(409).json({ error: 'No active sales representative exists in the database.' });
    }

    const now = new Date();
    const { dateStr, timeStr } = getIndianDateTime(now);

    const resolvedInstructions = (orderInstructions || shareInstructions || '').trim();
    const hasInstructionsInMsg = message && (message.includes('*Order Instructions:*') || message.includes('📝 Instructions:'));
    const instructionNote = resolvedInstructions && !hasInstructionsInMsg ? `\n📝 Instructions: ${resolvedInstructions}` : '';
    const cleanMsg = sanitizeInquiryMessage(message);

    // Resolve structured item rows
    const resolvedItems = Array.isArray(items) && items.length > 0 
      ? items.map((it: any, idx: number) => ({
          ...it,
          id: it.id || `item-${Date.now()}-${idx + 1}`,
          quantity: parseCleanQty(it.quantity, 10),
          status: it.status || 'active'
        }))
      : (Array.isArray(inquiryItems) && inquiryItems.length > 0 
          ? inquiryItems.map((it: any, idx: number) => ({
              ...it,
              id: it.id || `item-${Date.now()}-${idx + 1}`,
              quantity: parseCleanQty(it.quantity, 10),
              status: it.status || 'active'
            }))
          : parseInquiryItemsFromMessage(cleanMsg, productModel, productName, selectedVariant, quantity));

    const totalQuantity = resolvedItems.length > 0 
      ? resolvedItems.filter((i: any) => i.status !== 'rejected').reduce((sum: number, it: any) => sum + parseCleanQty(it.quantity, 0), 0)
      : parseCleanQty(quantity, 10);

    const newEnquiry: EnquiryRecord = {
      id: generateEnterpriseInquiryId(db, now),
      date: dateStr,
      time: timeStr,
      createdAt: now.toISOString(),
      source,
      productId,
      productModel: productModel || 'GENERAL',
      modelNumber: productModel || 'GENERAL',
      productName: productName || 'Catalogue Inquiry',
      selectedVariant,
      quantity: totalQuantity,
      message: `${cleanMsg}${instructionNote}`,
      orderInstructions: resolvedInstructions || undefined,
      shareInstructions: resolvedInstructions || undefined,
      inquiryItems: resolvedItems,
      status: 'pending',

      // Inquiry-Stage Estimate PI Support
      inquiryPiRequired: Boolean(inquiryPiRequired),
      inquiryPiInstructions: inquiryPiInstructions ? String(inquiryPiInstructions).trim() : undefined,
      inquiryPiStatus: inquiryPiRequired ? 'PENDING' : undefined,

      // Enquiry Creator Identity
      createdByName: req.body.createdByName || req.body.creatorName || (req.body.salesRepName ? req.body.salesRepName : (customer?.fullName || req.body.customerName || 'Sales Desk')),
      createdByRole: req.body.createdByRole || req.body.creatorRole || 'SALES_REPRESENTATIVE',
      createdById: req.body.createdById || req.body.creatorId,
      visitorName: customer?.fullName || req.body.customerName || req.body.visitorName || 'B2B Client',

      // Automated Customer & Rep Linking
      customerId: customer?.id,
      customerName: customer?.fullName || req.body.customerName || req.body.visitorName || 'B2B Client',
      customerShopName: customer?.shopName || req.body.customerShopName || req.body.shopName || req.body.companyName || 'Direct B2B Buyer',
      customerMobile: customer?.mobile || req.body.customerMobile || '',
      customerPhone: customer?.mobile || req.body.customerPhone || '',
      customerEmail: customer?.email || req.body.customerEmail || '',
      city: customer?.city || req.body.city || '',

      // Assigned Sales Rep Routing
      salesRepId: assignedRep.id,
      salesRepName: assignedRep.name,
      salesRepMobile: assignedRep.mobile,
      salesRepWhatsApp: assignedRep.whatsappNumber,
      referenceId: assignedRep.mobile
    };
    appendWorkflowInstruction(newEnquiry, resolvedInstructions, 'INQUIRY', 'Inquiry / delivery instructions', newEnquiry.createdByName || assignedRep.name, newEnquiry.createdByRole || 'SALES_REPRESENTATIVE', 'ENQUIRY', newEnquiry.id);
    appendWorkflowInstruction(newEnquiry, newEnquiry.inquiryPiInstructions, 'INQUIRY_PI', 'Inquiry PI', newEnquiry.createdByName || assignedRep.name, newEnquiry.createdByRole || 'SALES_REPRESENTATIVE', 'ENQUIRY', newEnquiry.id);

    if (!db.enquiries) db.enquiries = [];
    appendInquiryTimelineEvent(newEnquiry, 'INQUIRY_CREATED', 'Inquiry created', 'Inquiry was submitted and routed for follow-up.', newEnquiry.createdByName || 'System', newEnquiry.createdByRole || 'SYSTEM', { source: newEnquiry.source });
    db.enquiries.unshift(newEnquiry);
    addUserNotification(db, assignedRep.id, 'SALES_REPRESENTATIVE', 'New customer inquiry', `New inquiry for ${newEnquiry.productModel || newEnquiry.productName || 'a lighting product'} from ${newEnquiry.customerShopName || newEnquiry.customerName}.`, { type: 'order', enquiryId: newEnquiry.id, customerShopName: newEnquiry.customerShopName, customerName: newEnquiry.customerName });

    // If product specified, increment view / enquiry counter
    if (productId) {
      const prod = db.products.find(p => p.id === productId);
      if (prod) prod.enquiriesCount = (prod.enquiriesCount || 0) + 1;
    }

    if (newEnquiry.inquiryPiRequired) {
      if (!db.notifications) db.notifications = [];
      for (const member of (db.members || []).filter((m: any) => m.status !== 'inactive' && m.role === 'ACCOUNTING')) addUserNotification(db, member.id, member.role, 'New estimate PI request', `Inquiry #${newEnquiry.id} from ${newEnquiry.customerShopName || newEnquiry.customerName} requires an estimate PI.`, { type: 'pi', enquiryId: newEnquiry.id });
      db.notifications.unshift({
        id: `notif-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        recipientRole: 'ACCOUNTING',
        title: 'New Estimate PI Request',
        message: `Inquiry from ${newEnquiry.customerShopName} (${newEnquiry.customerName}) requires an Estimate Proforma Invoice.`,
        type: 'pi',
        createdAt: now.toISOString(),
        read: false
      });
    }

    logAudit(db, customer ? customer.username : 'Visitor', customer ? 'customer' : 'system', 'INQUIRY_SUBMITTED', `Inquiry on ${newEnquiry.modelNumber} routed to Rep ${assignedRep.name} (${assignedRep.mobile})`, getClientIp(req));
    saveDatabase(db);

    // Build the dynamic WhatsApp message for assigned Sales Representative
    const waTextLines = [
      `🌟 *INQUIRY - HOC LIGHTING & LACTO ENTERPRISE*`,
      `----------------------------------------`,
      `🏬 *Customer Shop Name:* ${newEnquiry.customerShopName}`,
      `👤 *Contact Person:* ${newEnquiry.customerName}`,
      `📱 *Customer Mobile:* ${newEnquiry.customerMobile}`,
      customer?.city ? `📍 *Location / City:* ${customer.city}, ${customer.state}` : null,
      `🔖 *Reference ID (Sales Rep):* ${assignedRep.mobile} (${assignedRep.name})`,
      `📅 *Inquiry Date:* ${dateStr}`,
      `⏰ *Inquiry Time:* ${timeStr}`,
      `----------------------------------------`,
      newEnquiry.productModel ? `📦 *Product Model:* ${newEnquiry.productModel}` : null,
      newEnquiry.productName ? `💡 *Product Name:* ${newEnquiry.productName}` : null,
      selectedVariant ? `⚙️ *Specifications / Variant:* ${selectedVariant}` : null,
      quantity ? `🔢 *Required Quantity:* ${quantity}` : null,
      message ? `💬 *Customer Notes:* ${message}` : null,
      `----------------------------------------`,
      `Please share commercial B2B quotation and availability.`,
      `Thank you!`
    ].filter(Boolean).join('\n');

    const whatsappUrl = `https://wa.me/${assignedRep.whatsappNumber}?text=${encodeURIComponent(waTextLines)}`;

    return res.status(201).json({
      success: true,
      enquiry: newEnquiry,
      assignedRep: {
        id: assignedRep.id,
        name: assignedRep.name,
        mobile: assignedRep.mobile,
        whatsappNumber: assignedRep.whatsappNumber
      },
      whatsappUrl,
      message: `Inquiry successfully created and routed to ${assignedRep.name} (${assignedRep.mobile}).`
    });
  });

  // Get Inquiries (Filtered by Role: Admin gets all, Rep gets assigned, Customer gets own)
  router.get('/crm/enquiries', (req: Request, res: Response) => {
    const user = (req as any).user;
    if (!user) {
      return res.status(401).json({ error: 'Authentication required to access enquiries.' });
    }

    const db = ensureCrmDataInitialized(getDatabase());
    const { salesRepId, customerId } = req.query;

    let filtered = [...(db.enquiries || [])];
    const role = normalizeRole(user.role);

    // Restrict customer strictly to their own data
    if (role === 'CUSTOMER') {
      const allowedId = user.userId;
      filtered = filtered.filter(e => e.customerId === allowedId);
    }

    // Restrict sales rep strictly to their assigned inquiries
    if (role === 'SALES_REPRESENTATIVE') {
      const repId = user.userId;
      const rep = db.salesReps.find(r => r.id === repId || (user.identifier && (r.employeeId === user.identifier || r.mobile === user.identifier)));
      const repMobile = rep ? normalizeMobile(rep.mobile) : '';
      const cleanRepId = rep?.id || repId;
      filtered = filtered.filter(e =>
        e.salesRepId === cleanRepId || 
        (repMobile && e.referenceId && normalizeMobile(e.referenceId) === repMobile) ||
        (db.customers || []).some((c: any) => c.id === e.customerId && (c.assignedSalesRepId === cleanRepId || (repMobile && normalizeMobile(c.referenceId) === repMobile)))
      );
    }

    if (salesRepId) {
      const rep = db.salesReps.find(r => r.id === salesRepId);
      const repMobile = rep ? normalizeMobile(rep.mobile) : '';
      filtered = filtered.filter(e =>
        e.salesRepId === salesRepId || 
        (repMobile && e.referenceId && normalizeMobile(e.referenceId) === repMobile)
      );
    }

    if (customerId) {
      filtered = filtered.filter(e => e.customerId === customerId);
    }

    const statusFilter = String(req.query.status || 'ALL').trim().toLowerCase();
    if (statusFilter !== 'all') filtered = filtered.filter((entry: any) => String(entry.status || '').toLowerCase() === statusFilter);
    const monthFilter = String(req.query.month || 'ALL').trim();
    if (monthFilter && monthFilter.toUpperCase() !== 'ALL') {
      filtered = filtered.filter((entry: any) => {
        const timestamp = entry.createdAt || entry.createdDate || entry.date;
        if (!timestamp) return false;
        const date = new Date(timestamp);
        return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 7) === monthFilter;
      });
    }
    const query = String(req.query.q || '').trim().toLowerCase();
    if (query) {
      filtered = filtered.filter((entry: any) => {
        const haystack = [
          entry.id, entry.customerName, entry.customerShopName, entry.shopName, entry.companyName,
          entry.customerPhone, entry.customerMobile, entry.customerEmail, entry.referenceId,
          entry.salesRepName, entry.status, entry.message, entry.productName, entry.modelNumber,
          ...(entry.items || []).flatMap((item: any) => [item.modelNumber, item.description, item.productName])
        ].join(' ').toLowerCase();
        const digits = query.replace(/\D/g, '');
        const phone = String(entry.customerPhone || entry.customerMobile || '').replace(/\D/g, '');
        return haystack.includes(query) || (digits && phone.includes(digits));
      });
    }
    if (req.query.limit !== undefined || req.query.cursor !== undefined) {
      const statusCounts = (filtered as any[]).reduce((counts: Record<string, number>, entry: any) => {
        const status = String(entry.status || 'pending').trim().toLowerCase() || 'pending';
        counts[status] = (counts[status] || 0) + 1;
        return counts;
      }, {});
      const pageSize = Math.max(1, Math.min(50, Number(req.query.limit) || 50));
      const rawCursor = Number(req.query.cursor || 0);
      const offset = Number.isFinite(rawCursor) && rawCursor > 0 ? Math.floor(rawCursor) : 0;
      const page = filtered.slice(offset, offset + pageSize);
      const hasMore = offset + pageSize < filtered.length;
      return res.json({ records: page, totalMatches: filtered.length, statusCounts, hasMore, nextCursor: hasMore ? String(offset + pageSize) : null });
    }
    return res.json(filtered);
  });

  // Update Inquiry Status (Pending -> Contacted -> Pricing Shared -> Follow-up 1/2/3 -> Converted / Rejected)
    // ==========================================
  // INQUIRY REMINDER / ALARM SYSTEM (Pricing & Follow-ups)
  // ==========================================
  router.put('/crm/enquiries/:id/reminder', (req: Request, res: Response) => {
    const db = ensureCrmDataInitialized(getDatabase());
    const { id } = req.params;
    const { reminderDate, reminderDescription } = req.body;
    const item = (db.enquiries || []).find(e => e.id === id);
    if (!item) {
      return res.status(404).json({ error: 'Inquiry record not found.' });
    }
    item.reminderDate = reminderDate ? String(reminderDate).trim() : undefined;
    item.reminderDescription = reminderDescription ? String(reminderDescription).trim() : undefined;
    item.reminderCreatedAt = new Date().toISOString();
    item.reminderStatus = 'pending';
    saveDatabase(db);
    return res.json({ success: true, enquiry: item });
  });

  router.post('/crm/enquiries/:id/complete-reminder', (req: Request, res: Response) => {
    const db = ensureCrmDataInitialized(getDatabase());
    const { id } = req.params;
    const item = (db.enquiries || []).find(e => e.id === id);
    if (!item) {
      return res.status(404).json({ error: 'Inquiry record not found.' });
    }
    item.reminderStatus = 'completed';
    saveDatabase(db);
    return res.json({ success: true, enquiry: item });
  });

  // Legacy destructive endpoint is intentionally disabled: orders are permanent,
  // and inquiries may only be removed through duplicate-record review.
  router.post('/crm/clear-all-orders-enquiries', requireRoles('MAIN_ADMIN'), (_req: Request, res: Response) => {
    return res.status(409).json({ error: 'Bulk deletion is disabled. Cancel individual orders and remove only verified duplicate inquiries.' });
  });

  router.put('/crm/enquiries/:id/status', (req: Request, res: Response) => {
    const db = ensureCrmDataInitialized(getDatabase());
    const { id } = req.params;
    const { status, rejectionReason, rejectionNotes } = req.body;

    const item = (db.enquiries || []).find(e => e.id === id);
    if (!item) {
      return res.status(404).json({ error: 'Inquiry record not found.' });
    }

    const validStatuses = [
      'pending', 
      'contacted', 
      'pricing_shared', 
      'followup_1', 
      'followup_2', 
      'followup_3', 
      'converted', 
      'rejected'
    ];

    if (!validStatuses.includes(status)) {
      return res.status(400).json({ error: `Invalid status. Must be one of: ${validStatuses.join(', ')}` });
    }

    // Lockdown: Do not allow moving converted inquiries back
    if (item.status === 'converted' && status !== 'converted') {
      return res.status(400).json({ error: 'This inquiry has already been converted to an order and cannot be moved back to previous stages.' });
    }

    // Lockdown for Inquiry PI: If inquiry requires PI, maximum allowed stage is 'contacted' until PI is accepted by Sales Rep!
    const isPiVerified = item.inquiryPiStatus === 'VERIFIED' || item.inquiryPiStatus === 'ACCEPTED';
    if (item.inquiryPiRequired && !isPiVerified) {
      // Rejection is terminal and must remain available even when a pending
      // estimate PI prevents *progressing* to pricing/follow-up/won.
      if (status !== 'pending' && status !== 'contacted' && status !== 'rejected') {
        return res.status(400).json({
          error: 'This inquiry is awaiting Proforma Invoice (PI) verification by the Sales Representative. Only "contacted" stage is unlocked until PI is accepted.'
        });
      }
    }

    const previousStatus = item.status;
    item.status = status as any;
    if (previousStatus !== status) appendInquiryTimelineEvent(item, 'INQUIRY_STAGE_CHANGED', 'Inquiry stage updated', `Inquiry moved from ${previousStatus || 'unset'} to ${status}.`, (req as any).user?.name || 'Sales Representative', (req as any).user?.role || 'SALES_REPRESENTATIVE', { previousStatus, status });
    // Auto-complete previous follow-up round reminder when advancing stage
    if (item.reminderStatus === 'pending') {
      item.reminderStatus = 'completed';
    }
    if (status === 'rejected') {
      item.rejectionReason = rejectionReason || 'Price/Budget Issue';
      item.rejectionNotes = rejectionNotes || '';
    } else {
      item.rejectionReason = undefined;
      item.rejectionNotes = undefined;
    }

    if (status === 'followup_1') item.followupCount = 1;
    else if (status === 'followup_2') item.followupCount = 2;
    else if (status === 'followup_3') item.followupCount = 3;

    if (status.startsWith('followup_')) {
      item.lastFollowupDate = getIndianDateTime().dateStr;
    }

    logAudit(db, 'User', 'sales_rep', 'ADMIN_ACTION', `Updated inquiry ${id} status to ${status}${status === 'rejected' ? ` (Reason: ${item.rejectionReason})` : ''}`, getClientIp(req));
    saveDatabase(db);

    return res.json({ success: true, enquiry: item });
  });

  // Sales Representative Inquiry PI Decision: Accept or Reject
  router.post('/crm/enquiries/:id/pi-decision', (req: Request, res: Response) => {
    const db = ensureCrmDataInitialized(getDatabase());
    const { id } = req.params;
    const { decision, reason, repName = 'Sales Representative' } = req.body;

    const enquiry = (db.enquiries || []).find(e => e.id === id);
    if (!enquiry) {
      return res.status(404).json({ error: 'Inquiry record not found.' });
    }

    if (decision === 'ACCEPT' || decision === 'VERIFY') {
      enquiry.inquiryPiStatus = 'VERIFIED';
      const verifiedAt = new Date().toISOString();
      const piHistory = getInquiryPiHistory(enquiry);
      if (piHistory.length) { const latest = piHistory[piHistory.length - 1]; latest.status = 'VERIFIED'; latest.verifiedAt = verifiedAt; latest.verifiedBy = repName; enquiry.inquiryPiHistory = piHistory; }
      appendInquiryTimelineEvent(enquiry, 'INQUIRY_PI_VERIFIED', 'Inquiry Estimate PI verified', `Inquiry Estimate PI accepted by ${repName}.`, repName, 'SALES_REPRESENTATIVE');
      enquiry.inquiryPiVerifiedAt = new Date().toISOString();
      enquiry.inquiryPiVerifiedBy = repName;
      enquiry.inquiryPiRejectionReason = undefined;

      // Notify Accounting that PI was verified/accepted
      if (!db.notifications) db.notifications = [];
      db.notifications.unshift({
        id: `notif-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        recipientRole: 'ACCOUNTING',
        title: `Inquiry PI Accepted: #${enquiry.id}`,
        message: `Sales Rep ${repName} accepted the Inquiry PI for ${enquiry.customerShopName || enquiry.customerName}. Ahead stages unlocked.`,
        type: 'pi',
        enquiryId: enquiry.id,
        read: false,
        createdAt: new Date().toISOString()
      });

      logAudit(db, repName, 'sales_rep', 'PI_VERIFIED', `Sales Rep accepted Inquiry PI #${id}. Ahead stages unlocked.`, getClientIp(req));
      saveDatabase(db);

      return res.json({ success: true, enquiry, message: 'Inquiry PI accepted! Ahead stages unlocked.' });
    } else if (decision === 'REJECT') {
      const cleanReason = String(reason || '').trim() || 'Terms or pricing modification required';
      enquiry.inquiryPiStatus = 'REJECTED';
      const piHistory = getInquiryPiHistory(enquiry);
      if (piHistory.length) { const latest = piHistory[piHistory.length - 1]; latest.status = 'REJECTED'; latest.rejectedAt = enquiry.inquiryPiRejectedAt; latest.rejectedBy = repName; latest.rejectionReason = cleanReason; enquiry.inquiryPiHistory = piHistory; }
      appendInquiryTimelineEvent(enquiry, 'INQUIRY_PI_REJECTED', 'Inquiry Estimate PI returned for revision', cleanReason, repName, 'SALES_REPRESENTATIVE');
      enquiry.inquiryPiRejectionReason = cleanReason;
      enquiry.inquiryPiRejectedAt = new Date().toISOString();
      enquiry.inquiryPiRejectedBy = repName;

      // Notify Accounting that PI was rejected and needs revision
      if (!db.notifications) db.notifications = [];
      db.notifications.unshift({
        id: `notif-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        recipientRole: 'ACCOUNTING',
        title: `Inquiry PI Rejected: #${enquiry.id}`,
        message: `Sales Rep ${repName} rejected Inquiry PI for ${enquiry.customerShopName || enquiry.customerName}. Reason: "${cleanReason}". Returned to Inquiry PI Pending.`,
        type: 'pi',
        enquiryId: enquiry.id,
        read: false,
        createdAt: new Date().toISOString()
      });

      logAudit(db, repName, 'sales_rep', 'STAGE_UPDATE', `Sales Rep rejected Inquiry PI #${id}: ${cleanReason}. Returned to Accounting.`, getClientIp(req));
      appendWorkflowInstruction(enquiry, reason, 'INQUIRY_PI_DECISION', 'Inquiry PI decision', repName || 'Sales Representative', 'SALES_REPRESENTATIVE', 'ENQUIRY', enquiry.id);
    saveDatabase(db);

      return res.json({ success: true, enquiry, message: 'Inquiry PI rejected and sent back to Accounting.' });
    }

    return res.status(400).json({ error: 'Invalid decision. Must be ACCEPT or REJECT.' });
  });

  // Convert Inquiry to Factory Order with Spec Modifications, PI Decision & Instructions
  router.post('/crm/enquiries/:id/convert-to-order', async (req: Request, res: Response) => {
    const { id } = req.params;
    const body = req.body && typeof req.body === 'object' && !Array.isArray(req.body) ? req.body : {};
    const actor: any = (req as any).user || {};
    const actorRole = normalizeRole(actor.role);
    if (!id || id.length > 255) return res.status(400).json({ error: 'A valid inquiry ID is required.' });
    if (!['MAIN_ADMIN', 'SALES_HEAD', 'SALES_REPRESENTATIVE'].includes(actorRole)) {
      return res.status(403).json({ error: 'You are not allowed to convert this inquiry.' });
    }

    // These reads are used only for preflight authorization; gate evaluation happens before initialization or mutation.
    const preflightDb = readOnlyDatabase();
    const preflightEnquiry = (preflightDb.enquiries || []).find((entry: any) => String(entry?.id || '') === String(id));
    if (preflightEnquiry && actorRole !== 'MAIN_ADMIN' &&
        !canAccessSalesRecord(preflightDb, { ...actor, role: actorRole }, preflightEnquiry, ['salesRepId', 'assignedSalesRepId'])) {
      return res.status(403).json({ error: 'You are not allowed to convert this inquiry.' });
    }

    const conversionGateState = evaluateConversionGateState();
    if (conversionGateState === 'fail_closed_503') {
      return res.status(503).json({
        error: 'Atomic inquiry conversion is unavailable unless HOC_SQL_CUTOVER_CRM and HOC_SQL_CUTOVER_ORDERS are both enabled together.'
      });
    }

    const { items, makePi, piInstructions, factoryInstructions, shareInstructions, notes,
      readyStockQty = 0, toManufactureQty, convertedBy, convertedRole = 'sales_rep',
      deliveryTimeline, emergencyProduction } = body;

    const performConversion = async (db: ExtendedDatabase): Promise<any> => {
      const existingAuditIds = new Set((db.auditLogs || []).map((entry: any) => String(entry?.id || '')));
      const existingNotificationIds = new Set((db.notifications || []).map((entry: any) => String(entry?.id || '')));
      const enquiry = (db.enquiries || []).find(e => e.id === id);
      if (!enquiry) {
        return { status: 404, body: { error: 'Inquiry record not found.' }, changed: false };
      }
  
      // Lockdown: Prevent duplicate conversion (idempotent handling)
      if (enquiry.status === 'converted' && enquiry.wonOrderId) {
        const existingOrder = (db.orders || []).find(o => o.id === enquiry.wonOrderId);
        if (existingOrder) {
          return { status: 200, body: { success: true, order: existingOrder, message: `Inquiry already converted to Order #${enquiry.wonOrderId}.` }, changed: false };
        }
        return { status: 400, body: { error: `This inquiry has already been converted to Order #${enquiry.wonOrderId}. Duplicate orders cannot be created.` }, changed: false };
      }
  
      const now = new Date();
      const { dateStr, timeStr } = getIndianDateTime(now);
      const orderId = await generateEnterpriseOrderId(db, now);
  
      let orderItems = Array.isArray(items) && items.length > 0 ? items : (enquiry.inquiryItems || []);
      // Preserve ALL items including rejected items with isRejected: true flag and full supplyType retention
      orderItems = orderItems.map((it: any, idx: number) => {
        const origInqItem = Array.isArray(enquiry.inquiryItems) ? enquiry.inquiryItems[idx] : null;
        let supplyType = (it as any)?.supplyType || (it as any)?.supply_type || (it as any)?.supplyPrefix || 
          ((it as any)?.supplyMode === 'skd' ? 'SKD' : (it as any)?.supplyMode === 'housing' ? 'Housing' : undefined) ||
          (it as any)?.itemType || 
          (origInqItem as any)?.supplyType || (origInqItem as any)?.supply_type || (origInqItem as any)?.supplyPrefix ||
          ((origInqItem as any)?.supplyMode === 'skd' ? 'SKD' : (origInqItem as any)?.supplyMode === 'housing' ? 'Housing' : undefined) ||
          (origInqItem as any)?.itemType;
        if (!supplyType) {
          const textToCheck = [it.variant, it.description, it.productName, it.modelNumber, origInqItem?.variant, origInqItem?.description, enquiry.selectedVariant, enquiry.message].filter(Boolean).join(' ');
          if (/\b(?:Housing)\b/i.test(textToCheck)) {
            supplyType = 'Housing';
          } else if (/\b(?:SKD)\b/i.test(textToCheck)) {
            supplyType = 'SKD';
          } else {
            supplyType = 'Finish';
          }
        }
        const quotedPrice = it.quotedPrice !== undefined && String(it.quotedPrice).trim() !== ''
          ? String(it.quotedPrice).trim()
          : (origInqItem?.quotedPrice !== undefined && String(origInqItem.quotedPrice).trim() !== '' ? String(origInqItem.quotedPrice).trim() : undefined);
  
        return {
          ...it,
          supplyType: supplyType,
          itemType: supplyType,
          unit: it.unit || origInqItem?.unit || 'PCS',
          quotedPrice: quotedPrice,
          isRejected: Boolean(it.isRejected || it.status === 'rejected'),
          status: (it.isRejected || it.status === 'rejected') ? 'rejected' : 'active'
        };
      });
  
      if (orderItems.length === 0) {
        orderItems = [{
          productName: enquiry.productName || enquiry.productModel || 'Standard Factory Order Item',
          modelNumber: enquiry.modelNumber || 'HOC-STD-01',
          variant: enquiry.selectedVariant || 'Standard',
          quantity: typeof enquiry.quantity === 'number' ? enquiry.quantity : (parseInt(String(enquiry.quantity), 10) || 100),
          quotedPrice: (enquiry as any).quotedPrice ? String((enquiry as any).quotedPrice).trim() : undefined,
          isRejected: false,
          status: 'active'
        }];
      }
  
      // Active items only for manufacture calculations
      const activeItems = orderItems.filter((it: any) => !it.isRejected && it.status !== 'rejected');
      const totalQty = activeItems.reduce((acc: number, it: any) => acc + (Number(it.quantity) || 0), 0);
      const readyQty = Math.min(totalQty, Math.max(0, Number(readyStockQty) || 0));
      const prodQty = typeof toManufactureQty === 'number' ? Math.max(0, toManufactureQty) : Math.max(0, totalQty - readyQty);
  
      const assignedRep = (enquiry.salesRepId ? db.salesReps.find(r => r.id === enquiry.salesRepId) : null) || db.salesReps.find(r => r.status === 'active');
      if (!assignedRep) return { status: 409, body: { error: 'No active sales representative exists in the database.' }, changed: false };
  
      const isPiRequired = Boolean(makePi ?? req.body.piRequired);
      const timelineVal = deliveryTimeline !== undefined ? Number(deliveryTimeline) : 4;
      const isEmergency = Boolean(emergencyProduction);
      const orderDueDate = new Date(now.getTime() + timelineVal * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  
      const newOrder: OrderRecord = {
        id: orderId,
        masterOrderId: orderId,
        inquiryId: id,
        customerId: enquiry.customerId || `cust-${Date.now()}`,
        customerName: enquiry.customerName || enquiry.customerShopName || 'Direct Customer',
        customerShopName: enquiry.customerShopName || enquiry.companyName || enquiry.customerName || 'Direct Enterprise Client',
        customerMobile: enquiry.customerMobile || enquiry.customerPhone || enquiry.visitorPhone || '',
        customerCity: enquiry.city || '',
        salesRepId: assignedRep.id,
        salesRepName: assignedRep.name,
        salesRepMobile: assignedRep.mobile,
        referenceId: assignedRep.mobile,
        items: orderItems,
        totalQuantity: `${totalQty} Units`,
        totalOrderedQty: totalQty,
        totalDeliverableQty: totalQty,
        acceptedQuantity: totalQty,
        readyStockQty: readyQty,
        toManufactureQty: prodQty,
        orderStatus: 'pending',
        date: dateStr,
        time: timeStr,
        createdAt: now.toISOString(),
        piRequired: isPiRequired,
        piStatus: isPiRequired ? 'PI_PENDING' : 'PI_NOT_REQUIRED',
        piInstructions: isPiRequired ? (piInstructions ? String(piInstructions).trim() : '') : undefined,
        factoryInstructions: (() => {
          const cleanFact = factoryInstructions ? String(factoryInstructions).trim() : undefined;
          const cleanShare = shareInstructions ? String(shareInstructions).trim() : undefined;
          const cleanNote = notes ? String(notes).trim() : undefined;
          const isLineList = (str?: string) => str ? /^#1\s*(\[|\w+|-|\(|\d)/i.test(str.trim()) || (str.includes('#1 ') && str.includes('#2 ') && !str.includes('📝 Instructions:')) : false;
  
          if (cleanFact && !isLineList(cleanFact)) return cleanFact;
          if (cleanShare && !isLineList(cleanShare)) return cleanShare;
          if (cleanNote && !isLineList(cleanNote)) return cleanNote;
          if (enquiry.shareInstructions && !isLineList(enquiry.shareInstructions)) return String(enquiry.shareInstructions).trim();
          if (enquiry.orderInstructions && !isLineList(enquiry.orderInstructions)) return String(enquiry.orderInstructions).trim();
  
          if (enquiry.message) {
            const match = enquiry.message.match(/(?:\*Order Instructions:\*|📝 Instructions:)\s*([^\n|]+)/i);
            if (match && match[1] && match[1].trim() && !isLineList(match[1])) {
              return match[1].trim();
            }
          }
          return undefined;
        })(),
        shareInstructions: (() => {
          const cleanFact = factoryInstructions ? String(factoryInstructions).trim() : undefined;
          const cleanShare = shareInstructions ? String(shareInstructions).trim() : undefined;
          const cleanNote = notes ? String(notes).trim() : undefined;
          const isLineList = (str?: string) => str ? /^#1\s*(\[|\w+|-|\(|\d)/i.test(str.trim()) || (str.includes('#1 ') && str.includes('#2 ') && !str.includes('📝 Instructions:')) : false;
  
          if (cleanShare && !isLineList(cleanShare)) return cleanShare;
          if (cleanFact && !isLineList(cleanFact)) return cleanFact;
          if (cleanNote && !isLineList(cleanNote)) return cleanNote;
          if (enquiry.shareInstructions && !isLineList(enquiry.shareInstructions)) return String(enquiry.shareInstructions).trim();
          if (enquiry.orderInstructions && !isLineList(enquiry.orderInstructions)) return String(enquiry.orderInstructions).trim();
  
          if (enquiry.message) {
            const match = enquiry.message.match(/(?:\*Order Instructions:\*|📝 Instructions:)\s*([^\n|]+)/i);
            if (match && match[1] && match[1].trim() && !isLineList(match[1])) {
              return match[1].trim();
            }
          }
          return undefined;
        })(),
        notes: (() => {
          const cleanFact = factoryInstructions ? String(factoryInstructions).trim() : undefined;
          const cleanShare = shareInstructions ? String(shareInstructions).trim() : undefined;
          const cleanNote = notes ? String(notes).trim() : undefined;
          const isLineList = (str?: string) => str ? /^#1\s*(\[|\w+|-|\(|\d)/i.test(str.trim()) || (str.includes('#1 ') && str.includes('#2 ') && !str.includes('📝 Instructions:')) : false;
  
          if (cleanNote && !isLineList(cleanNote)) return cleanNote;
          if (cleanFact && !isLineList(cleanFact)) return cleanFact;
          if (cleanShare && !isLineList(cleanShare)) return cleanShare;
          if (enquiry.shareInstructions && !isLineList(enquiry.shareInstructions)) return String(enquiry.shareInstructions).trim();
          if (enquiry.orderInstructions && !isLineList(enquiry.orderInstructions)) return String(enquiry.orderInstructions).trim();
  
          if (enquiry.message) {
            const match = enquiry.message.match(/(?:\*Order Instructions:\*|📝 Instructions:)\s*([^\n|]+)/i);
            if (match && match[1] && match[1].trim() && !isLineList(match[1])) {
              return match[1].trim();
            }
          }
          return undefined;
        })(),
        factoryStage: isPiRequired ? 'new_order' : 'order_confirmed',
        billingStatus: 'NOT_TRIGGERED',
        approvalPendingStatus: 'NONE',
        deliveryTimeline: timelineVal,
        emergencyProduction: isEmergency,
        dueDate: orderDueDate,
        inquiryPiFileUrl: enquiry.inquiryPiFileUrl,
        inquiryPiFileName: enquiry.inquiryPiFileName,
        orderAuditTrail: [],
        stockJvRecords: [],
        holdHistory: []
      };
  
      // Prepend initial Inquiry audit record if present or create one
      appendOrderAudit(
        newOrder,
        'INQUIRY_SUBMITTED',
        'Original Inquiry Linked',
        `Inquiry ${id} received from ${enquiry.customerName || enquiry.customerShopName} (${enquiry.customerMobile || 'N/A'}). Note: ${enquiry.message || 'No additional message'}`,
        enquiry.customerName || 'Customer',
        'CUSTOMER'
      );
  
      appendOrderAudit(
        newOrder,
        'ORDER_PLACED',
        'Inquiry Converted to Factory Order',
        `Inquiry ${id} converted to Factory Order ${orderId} by ${convertedBy || assignedRep.name}. PI Decision: ${isPiRequired ? 'PI Required (Pending)' : 'Direct to Factory Floor'}. [Ready: ${readyQty}, Fresh: ${prodQty}, Total: ${totalQty}]`,
        convertedBy || assignedRep.name,
        convertedRole === 'admin' ? 'MAIN_ADMIN' : 'SALES_REPRESENTATIVE',
        { inquiryId: id, isPiRequired, piInstructions, factoryInstructions, readyQty, prodQty, totalQty }
      );
  
      if (!db.orders) db.orders = [];
      newOrder.instructionHistory = (enquiry.instructionHistory || []).map(entry => ({ ...entry, sourceId: enquiry.id, sourceType: 'ENQUIRY' as const }));
      appendWorkflowInstruction(newOrder, piInstructions || enquiry.inquiryPiInstructions, 'ORDER_PI', 'Order PI instructions', convertedBy || assignedRep.name, convertedRole === 'admin' ? 'MAIN_ADMIN' : 'SALES_REPRESENTATIVE');
      appendWorkflowInstruction(newOrder, newOrder.factoryInstructions, 'FACTORY_ROUTING', 'Factory / delivery instructions', convertedBy || assignedRep.name, convertedRole === 'admin' ? 'MAIN_ADMIN' : 'SALES_REPRESENTATIVE');
      // Snapshot the original inquiry context onto the order for its History view.
      newOrder.sourceInquiryItems = Array.isArray(enquiry.inquiryItems) ? JSON.parse(JSON.stringify(enquiry.inquiryItems)) : [];
      newOrder.sourceInquiryPiHistory = getInquiryPiHistory(enquiry);
      newOrder.sourceInquiryTimeline = Array.isArray(enquiry.timelineEvents) ? JSON.parse(JSON.stringify(enquiry.timelineEvents)) : [];
      db.orders.unshift(newOrder);
  
      // Update enquiry record and save linked order ID
      enquiry.status = 'converted';
      enquiry.wonOrderId = orderId;
      enquiry.convertedAt = now.toISOString();
      enquiry.convertedBy = convertedBy || assignedRep.name;
      enquiry.convertedOrderItems = orderItems;
      appendInquiryTimelineEvent(enquiry, 'INQUIRY_CONVERTED_TO_ORDER', 'Inquiry converted to order', `Inquiry #${id} converted to Order #${orderId}.`, enquiry.convertedBy, convertedRole, { orderId });
      newOrder.sourceInquiryTimeline = JSON.parse(JSON.stringify(enquiry.timelineEvents || []));
  
      logAudit(
        db,
        convertedBy || assignedRep.name,
        convertedRole === 'admin' ? 'super_admin' : 'sales_rep',
        'ORDER_PLACED',
        `Inquiry ${id} successfully converted to order ${orderId} (${newOrder.customerShopName})`,
        getClientIp(req)
      );
  
      // Notifications
      if (!db.notifications) db.notifications = [];
      if (isPiRequired) {
        db.notifications.unshift({
          id: `notif-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
          recipientRole: 'ACCOUNTING',
          title: `Proforma Invoice Required: ${orderId}`,
          message: `Commercial PI requested for ${newOrder.customerShopName} (${totalQty} units). Instructions: ${piInstructions || 'Standard Rates'}`,
          type: 'pi',
          masterOrderId: orderId,
          read: false,
          createdAt: now.toISOString()
        });
      } else {
        db.notifications.unshift({
          id: `notif-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
          recipientRole: 'FACTORY_MANAGER',
          title: `New Production Order: ${orderId}`,
          message: `Direct factory order for ${newOrder.customerShopName}. Fresh production needed: ${prodQty} pcs (Ready stock: ${readyQty} pcs).`,
          type: 'factory',
          masterOrderId: orderId,
          read: false,
          createdAt: now.toISOString()
        });
      }
  
      recordOrderEntryContext(db, newOrder, 'INQUIRY_CONVERSION', true);
      return {
        status: 200,
        body: { success: true, order: newOrder, enquiry },
        changed: true,
        order: newOrder,
        enquiry,
        auditLogs: (db.auditLogs || []).filter((entry: any) => !existingAuditIds.has(String(entry?.id || ''))),
        notifications: (db.notifications || []).filter((entry: any) => !existingNotificationIds.has(String(entry?.id || '')))
      };
    };

    if (conversionGateState === 'legacy') {
      const db = ensureCrmDataInitialized(preflightDb);
      let result: any;
      try {
        result = await performConversion(db);
      } catch (error) {
        console.error('[Order ID Allocation] Inquiry conversion stopped:', error);
        return res.status(503).json({ error: 'ORDER_ID_ALLOCATION_UNAVAILABLE', message: 'Order creation is temporarily unavailable. Please retry shortly.' });
      }
      if (result.changed) saveDatabase(db);
      return res.status(result.status).json(result.body);
    }

    const requestBody = { ...body };
    delete (requestBody as any).idempotencyKey;
    const actorId = String(actor.userId || actor.id || actor.memberId || actor.identifier || actor.mobile || 'unknown').trim();
    const requestHash = crypto.createHash('sha256')
      .update(JSON.stringify({ actorId, id, body: requestBody }))
      .digest('hex');
    const providedKey = String(req.get('Idempotency-Key') || body.idempotencyKey || '').trim();
    if (providedKey.length > 255) return res.status(400).json({ error: 'Idempotency-Key must be 255 characters or fewer.' });
    const requestKey = providedKey || `crm-${crypto.createHash('sha256').update(`${actorId}:${id}:${requestHash}`).digest('hex')}`;

    const fail = (status: number, response: any): never => {
      const error: any = new Error(String(response?.error || 'Inquiry conversion failed.'));
      error.httpStatus = status;
      error.httpBody = response;
      throw error;
    };

    let transactionResult: any;
    try {
      transactionResult = await withCrmTransaction(async (connection) => {
        const claim = await claimOrderWriteIdempotency(requestKey, 'crm_conversion', requestHash, { connection });
        if (!claim) fail(503, { error: 'SQL conversion idempotency storage is not ready.' });
        if (claim.kind === 'key_conflict') fail(409, { error: 'Idempotency-Key was already used for a different conversion request.' });
        if (claim.kind === 'in_flight') fail(409, { error: 'This conversion attempt is already in progress. Retry with the same Idempotency-Key.' });
        if (claim.kind === 'replay') return { response: claim.response, replay: true, changed: false };

        const [enquiryRows]: any = await connection.execute(
          'SELECT id, status, data_json FROM enquiries WHERE id = ? FOR UPDATE',
          [String(id)]
        );
        const storedEnquiry = Array.isArray(enquiryRows) ? enquiryRows[0] : null;
        if (!storedEnquiry) fail(404, { error: 'Inquiry record not found.' });

        let authoritativeEnquiry: any;
        try { authoritativeEnquiry = JSON.parse(String(storedEnquiry.data_json || '{}')); }
        catch { fail(503, { error: 'Stored inquiry data could not be read safely.' }); }
        authoritativeEnquiry = {
          ...authoritativeEnquiry,
          id: String(storedEnquiry.id),
          status: String(storedEnquiry.status || authoritativeEnquiry.status || 'new')
        };
        const currentVersion = Math.max(1, Number(authoritativeEnquiry.version) || 1);
        if (body.version !== undefined && body.version !== null && String(body.version).trim() !== '') {
          const requestedVersion = Number(body.version);
          if (!Number.isFinite(requestedVersion)) fail(400, { error: 'Inquiry version must be a valid number.' });
          if (requestedVersion !== currentVersion) {
            if (actorRole !== 'MAIN_ADMIN' &&
                !canAccessSalesRecord(preflightDb, { ...actor, role: actorRole }, authoritativeEnquiry, ['salesRepId', 'assignedSalesRepId'])) {
              fail(403, { error: 'You are not allowed to access this inquiry.' });
            }
            fail(409, { error: 'Inquiry was updated by another user. Refresh and retry.', currentRecord: authoritativeEnquiry });
          }
        }
        if (actorRole !== 'MAIN_ADMIN' &&
            !canAccessSalesRecord(preflightDb, { ...actor, role: actorRole }, authoritativeEnquiry, ['salesRepId', 'assignedSalesRepId'])) {
          fail(403, { error: 'You are not allowed to convert this inquiry.' });
        }

        const [entryRows]: any = await connection.execute(
          'SELECT entry_type, entry_position, data_json FROM enquiry_entries WHERE enquiry_id = ? ORDER BY entry_type, entry_position FOR UPDATE',
          [String(id)]
        );
        const inquiryItems: any[] = [];
        const convertedItems: any[] = [];
        for (const entry of Array.isArray(entryRows) ? entryRows : []) {
          let value: any;
          try { value = JSON.parse(String(entry.data_json || 'null')); } catch { continue; }
          if (String(entry.entry_type).toUpperCase() === 'INQUIRY') inquiryItems[Number(entry.entry_position) || 0] = value;
          if (String(entry.entry_type).toUpperCase() === 'CONVERTED_ORDER') convertedItems[Number(entry.entry_position) || 0] = value;
        }
        if (inquiryItems.length) authoritativeEnquiry.inquiryItems = inquiryItems;
        if (convertedItems.length) authoritativeEnquiry.convertedOrderItems = convertedItems;

        const workingDb = ensureCrmDataInitialized(JSON.parse(JSON.stringify(preflightDb)) as ExtendedDatabase);
        workingDb.enquiries = (workingDb.enquiries || []).filter((entry: any) => String(entry?.id || '') !== String(id));
        workingDb.enquiries.unshift(authoritativeEnquiry);

        if (authoritativeEnquiry.status === 'converted' && authoritativeEnquiry.wonOrderId) {
          const [orderRows]: any = await connection.execute(
            'SELECT data_json FROM orders WHERE id = ? LIMIT 1 FOR UPDATE',
            [String(authoritativeEnquiry.wonOrderId)]
          );
          const storedOrder = Array.isArray(orderRows) ? orderRows[0] : null;
          if (storedOrder) {
            let existingOrder: any;
            try { existingOrder = JSON.parse(String(storedOrder.data_json || '{}')); }
            catch { existingOrder = {}; }
            existingOrder.id = String(authoritativeEnquiry.wonOrderId);
            const [itemRows]: any = await connection.execute(
              'SELECT data_json FROM order_items WHERE order_id = ? ORDER BY id',
              [String(authoritativeEnquiry.wonOrderId)]
            );
            existingOrder.items = (Array.isArray(itemRows) ? itemRows : []).map((item: any) => {
              try { return JSON.parse(String(item.data_json || '{}')); } catch { return {}; }
            });
            workingDb.orders = (workingDb.orders || []).filter((order: any) => String(order?.id || '') !== existingOrder.id);
            workingDb.orders.unshift(existingOrder);
          }
        }

        const result = await performConversion(workingDb);
        if (result.status !== 200) fail(result.status, result.body);
        if (!result.changed) {
          await completeOrderWriteIdempotency(requestKey, 'crm_conversion', requestHash, 200, result.body, { connection });
          return { response: result.body, replay: false, changed: false };
        }

        result.enquiry.version = currentVersion + 1;
        const [existingOrderRows]: any = await connection.execute(
          'SELECT id FROM orders WHERE id = ? FOR UPDATE',
          [String(result.order.id)]
        );
        if (Array.isArray(existingOrderRows) && existingOrderRows.length) {
          fail(409, { error: 'Generated order ID already exists. Refresh and retry the conversion.' });
        }
        const relationalSnapshot = {
          orders: [result.order],
          enquiries: [result.enquiry],
          auditLogs: result.auditLogs,
          notifications: result.notifications
        };
        await persistOrdersWithinTransaction(relationalSnapshot, connection);
        await completeOrderWriteIdempotency(requestKey, 'crm_conversion', requestHash, 200, result.body, { connection });
        return { response: result.body, replay: false, changed: true, relationalSnapshot, result };
      });
    } catch (error: any) {
      const status = Number(error?.httpStatus) || 503;
      const response = error?.httpBody || { error: 'Atomic inquiry conversion failed; no conversion changes were committed.' };
      return res.status(status).json(response);
    }

    if (transactionResult.changed) {
      try {
        markRelationalSnapshotCommitted(transactionResult.relationalSnapshot);
        onSqlCommit?.(preflightDb, ['orders', 'enquiries', 'notifications'], {
          order: transactionResult.result.order,
          enquiry: transactionResult.result.enquiry,
          auditLogs: transactionResult.result.auditLogs,
          notifications: transactionResult.result.notifications
        });
      } catch (error) {
        console.error('[CRM SQL Cutover] Post-commit cache or revision update failed:', error);
      }
    }
    return res.status(200).json(transactionResult.response);
  });

  let directOrderRecoveryInProgress = false;
  // Recover only the six explicitly verified direct orders whose notifications exist but whose
  // order and item rows are absent from the SQL source of truth. Existing IDs are preserved.
  router.post('/admin/recover-missing-direct-factory-orders', requireRoles('MAIN_ADMIN', 'ADMIN'), async (req: Request, res: Response) => {
    if (directOrderRecoveryInProgress) {
      return res.status(409).json({ success: false, error: 'DIRECT_ORDER_RECOVERY_IN_PROGRESS', retryable: true });
    }
    if (!isOrdersSqlCutoverEnabled()) {
      return res.status(503).json({ success: false, error: 'ORDERS_SQL_CUTOVER_REQUIRED' });
    }
    directOrderRecoveryInProgress = true;
    const db = ensureCrmDataInitialized(getDatabase());
    const planned: OrderRecord[] = [];
    const skipped: Array<{ id: string; reason: string }> = [];

    try {
      for (const template of DIRECT_ORDER_RECOVERY_TEMPLATES) {
        const relational = await loadOrderByIdFromRelational(template.id);
        if (!relational?.available) throw new Error(`SQL lookup was unavailable for ${template.id}; no recovery records were changed.`);
        if (relational.order) {
          skipped.push({ id: template.id, reason: 'already-present-in-sql' });
          continue;
        }
        const memoryMatch = (db.orders || []).find((row: any) =>
          String(row?.id || row?.masterOrderId || '') === template.id
        );
        if (memoryMatch) {
          skipped.push({ id: template.id, reason: 'already-present-in-snapshot' });
          continue;
        }
        planned.push(buildDirectOrderRecoveryDraft(template.id, {
          notifications: db.notifications || [],
          salesReps: db.salesReps || [],
          customers: db.customers || []
        }));
      }
    } catch (error: any) {
      directOrderRecoveryInProgress = false;
      return res.status(409).json({
        success: false,
        error: 'DIRECT_ORDER_RECOVERY_PREFLIGHT_FAILED',
        message: String(error?.message || 'Required notification or order metadata is unavailable.')
      });
    }

    if (!planned.length) {
      directOrderRecoveryInProgress = false;
      return res.json({ success: true, created: [], skipped });
    }
    const recoveryOrderIds = new Set(planned.map(order => String(order.id)));
    const recoveryDb = { ...db, orders: [...planned, ...(db.orders || [])] };
    for (const order of planned) {
      appendOrderAudit(
        order,
        'DIRECT_ORDER_RECOVERED',
        'Missing direct factory order restored',
        order.recoveryIncomplete
          ? 'Restored from verified notification metadata as an incomplete placeholder; item details are required before stage processing.'
          : 'Restored from verified notification metadata and owner-provided item details.',
        'MAIN_ADMIN',
        'MAIN_ADMIN',
        { recovery: true, recoveryIncomplete: Boolean(order.recoveryIncomplete) }
      );
    }
    try {
      await withCrmTransaction(async connection => {
        await persistOrdersWithinTransaction(recoveryDb, connection, recoveryOrderIds);
      });
      db.orders = recoveryDb.orders;
      markRelationalSnapshotCommitted(recoveryDb, recoveryOrderIds);
      try {
        onSqlCommit?.(db, ['orders'], {
          order: planned[0],
          enquiry: null,
          auditLogs: [],
          notifications: []
        });
      } catch (error) {
        console.error('[Direct Order Recovery] Post-commit revision notification failed:', error);
      }
    } catch (error: any) {
      console.error('[Direct Order Recovery] Targeted SQL transaction failed:', error);
      directOrderRecoveryInProgress = false;
      return res.status(503).json({ success: false, error: 'PERSISTENCE_FAILED', retryable: true });
    }
    directOrderRecoveryInProgress = false;
    return res.status(201).json({
      success: true,
      created: planned.map(order => ({ id: order.id, recoveryIncomplete: Boolean(order.recoveryIncomplete) })),
      skipped
    });
  });

  // Direct Factory Order (Create Order Directly Without Prior Inquiry by Authorized Sales Rep or Admin)
  router.post('/crm/direct-factory-order', requireRoles('MAIN_ADMIN', 'ADMIN', 'SALES_REPRESENTATIVE', 'SALES_HEAD'), async (req: Request, res: Response) => {
    const db = ensureCrmDataInitialized(getDatabase());
    const authSession = (req as any).user as any;
    const authRole = String(authSession?.role || '').toUpperCase();
    if (!hasDirectFactoryOrderPermission(db, authSession)) {
      return res.status(403).json({ success: false, error: 'Unauthorized: Direct factory order placement permission is disabled for your account.' });
    }

    const clientSubmissionId = String(req.body?.clientSubmissionId || '').trim();
    const submissionOwnerId = String(
      authSession?.userId || authSession?.id || authSession?.identifier || authSession?.memberId ||
      authSession?.mobile || `anonymous:${getClientIp(req)}`
    ).trim().toLowerCase();
    const submissionKeyHash = clientSubmissionId
      ? crypto.createHash('sha256').update(JSON.stringify([submissionOwnerId, clientSubmissionId])).digest('hex')
      : '';
    if (submissionKeyHash) {
      const existingOrder = (db.orders || []).find((order: any) =>
        order.submissionKeyHash === submissionKeyHash
      );
      if (existingOrder) {
        // The idempotency key is attached to an order that has already been
        // committed. Replaying the request must return that row without starting
        // a broad snapshot write that can conflict with newer orders.
        return res.json({ success: true, order: existingOrder, idempotentReplay: true });
      }
    }

    const {
      customerId,
      customerName,
      customerShopName,
      customerMobile,
      customerCity,
      customerAddress,
      salesRepId,
      salesRepName,
      salesRepMobile,
      items,
      makePi,
      piRequired,
      piInstructions,
      factoryInstructions,
      shareInstructions,
      notes,
      readyStockQty = 0,
      toManufactureQty,
      deliveryTimeline,
      emergencyProduction,
      createdBy,
      createdRole = 'sales_rep'
    } = req.body;

    const now = new Date();
    const { dateStr, timeStr } = getIndianDateTime(now);
    let orderId: string;
    try {
      orderId = await generateEnterpriseOrderId(db, now);
    } catch (error) {
      console.error('[Order ID Allocation] Direct factory order stopped:', error);
      return res.status(503).json({ success: false, error: 'ORDER_ID_ALLOCATION_UNAVAILABLE', message: 'Order creation is temporarily unavailable. Please retry shortly.' });
    }

    let orderItems = Array.isArray(items) && items.length > 0 ? items : [];
    orderItems = orderItems.map((it: any, itemIndex: number) => ({
      id: String(it.id || `${orderId}_line_${itemIndex + 1}`),
      productName: String(it.productName || it.description || 'Custom LED Fitting').trim(),
      modelNumber: String(it.modelNumber || 'HOC-CUSTOM').trim(),
      variant: String(it.variant || it.itemType || 'Finished').trim(),
      description: it.description ? String(it.description).trim() : undefined,
      itemType: String(it.itemType || it.supplyType || 'Finish').trim(),
      supplyType: String(it.supplyType || it.itemType || 'Finish').trim(),
      isCustom: Boolean(it.isCustom || String(it.modelNumber || '').toUpperCase() === 'HOC-DIRECT'),
      quantity: Math.max(1, Number(it.quantity) || 1),
      unit: String(it.unit || 'Pcs').trim(),
      quotedPrice: it.quotedPrice !== undefined && String(it.quotedPrice).trim() !== '' ? String(it.quotedPrice).trim() : undefined,
      isRejected: Boolean(it.isRejected || it.status === 'rejected'),
      status: (it.isRejected || it.status === 'rejected') ? 'rejected' : 'active'
    }));

    if (orderItems.length === 0) {
      return res.status(400).json({ error: 'At least one item is required to place a direct factory order.' });
    }

    const activeItems = orderItems.filter((it: any) => !it.isRejected && it.status !== 'rejected');
    if (activeItems.length === 0) {
      return res.status(400).json({ error: 'At least one active item is required.' });
    }

    const totalQty = activeItems.reduce((acc: number, it: any) => acc + (Number(it.quantity) || 0), 0);
    const readyQty = Math.min(totalQty, Math.max(0, Number(readyStockQty) || 0));
    const prodQty = typeof toManufactureQty === 'number' ? Math.max(0, toManufactureQty) : Math.max(0, totalQty - readyQty);

    const isPiRequired = Boolean(makePi ?? piRequired);
    const timelineVal = deliveryTimeline !== undefined ? Number(deliveryTimeline) : 4;
    const isEmergency = Boolean(emergencyProduction);
    const orderDueDate = new Date(now.getTime() + timelineVal * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

    // Resolve Sales Rep
    const rep = (salesRepId ? db.salesReps.find(r => r.id === salesRepId || r.mobile === salesRepMobile) : null) || db.salesReps.find(r => r.status === 'active');
    if (!rep) return res.status(409).json({ error: 'No active sales representative exists in the database.' });

    const finalShopName = String(customerShopName || customerName || 'Direct Factory Order Client').trim();
    const finalCustName = String(customerName || customerShopName || 'Direct Client').trim();
    const finalMobile = String(customerMobile || '').trim();
    const finalCity = String(customerCity || 'Surat').trim();

    const newOrder: OrderRecord = {
      id: orderId,
      masterOrderId: orderId,
      version: 1,
      customerId: customerId || `cust-${Date.now()}`,
      customerName: finalCustName,
      customerShopName: finalShopName,
      customerMobile: finalMobile,
      customerCity: finalCity,
      customerAddress: customerAddress ? String(customerAddress).trim() : undefined,
      salesRepId: rep.id,
      salesRepName: salesRepName || rep.name,
      salesRepMobile: salesRepMobile || rep.mobile,
      referenceId: rep.mobile,
      items: orderItems,
      totalQuantity: `${totalQty} Units`,
      totalOrderedQty: totalQty,
      totalDeliverableQty: totalQty,
      acceptedQuantity: totalQty,
      readyStockQty: readyQty,
      toManufactureQty: prodQty,
      orderStatus: 'pending',
      date: dateStr,
      time: timeStr,
      createdAt: now.toISOString(),
      piRequired: isPiRequired,
      piStatus: isPiRequired ? 'PI_PENDING' : 'PI_NOT_REQUIRED',
      piInstructions: isPiRequired ? (piInstructions ? String(piInstructions).trim() : '') : undefined,
      factoryInstructions: factoryInstructions ? String(factoryInstructions).trim() : undefined,
      shareInstructions: shareInstructions ? String(shareInstructions).trim() : undefined,
      notes: notes || factoryInstructions || shareInstructions,
      factoryStage: isPiRequired ? 'new_order' : 'order_confirmed',
      billingStatus: 'NOT_TRIGGERED',
      approvalPendingStatus: 'NONE',
      deliveryTimeline: timelineVal,
      emergencyProduction: isEmergency,
      dueDate: orderDueDate,
      orderAuditTrail: [],
      stockJvRecords: [],
      holdHistory: []
    };

    appendWorkflowInstruction(newOrder, newOrder.piInstructions, 'ORDER_PI', 'Order PI instructions', createdBy || rep.name, createdRole === 'admin' ? 'MAIN_ADMIN' : 'SALES_REPRESENTATIVE');
    appendWorkflowInstruction(newOrder, factoryInstructions || shareInstructions || notes, 'FACTORY_ROUTING', 'Factory / delivery instructions', createdBy || rep.name, createdRole === 'admin' ? 'MAIN_ADMIN' : 'SALES_REPRESENTATIVE');
    appendOrderAudit(
      newOrder,
      'ORDER_PLACED',
      'Direct Factory Order Placed',
      `Direct Factory Order ${orderId} placed by ${createdBy || rep.name}. Client: ${finalShopName} (${finalCity}). PI Decision: ${isPiRequired ? 'PI Required (Pending)' : 'Direct to Factory Floor'}. [Ready: ${readyQty}, Fresh: ${prodQty}, Total: ${totalQty}]`,
      createdBy || rep.name,
      createdRole === 'admin' ? 'MAIN_ADMIN' : 'SALES_REPRESENTATIVE',
      { isPiRequired, piInstructions, factoryInstructions, readyQty, prodQty, totalQty, client: finalShopName }
    );

    if (submissionKeyHash) {
      Object.assign(newOrder as any, { submissionKeyHash });
    }
    if (!db.orders) db.orders = [];
    db.orders.unshift(newOrder);

    logAudit(
      db,
      createdBy || rep.name,
      createdRole === 'admin' ? 'super_admin' : 'sales_rep',
      'ORDER_PLACED',
      `Direct Factory Order ${orderId} placed for ${newOrder.customerShopName} (${totalQty} units)`,
      getClientIp(req)
    );

    // Notifications
    if (!db.notifications) db.notifications = [];
    if (isPiRequired) {
      db.notifications.unshift({
        id: `notif-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        recipientRole: 'ACCOUNTING',
        title: `Proforma Invoice Required: ${orderId}`,
        message: `Commercial PI requested for Direct Factory Order ${newOrder.customerShopName} (${totalQty} units). Instructions: ${piInstructions || 'Standard Rates'}`,
        type: 'pi',
        masterOrderId: orderId,
        read: false,
        createdAt: now.toISOString()
      });
    } else {
      db.notifications.unshift({
        id: `notif-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        recipientRole: 'FACTORY_MANAGER',
        title: `New Direct Factory Order: ${orderId}`,
        message: `Direct factory order for ${newOrder.customerShopName}. Fresh production needed: ${prodQty} pcs (Ready stock: ${readyQty} pcs).`,
        type: 'factory',
        masterOrderId: orderId,
        read: false,
        createdAt: now.toISOString()
      });
    }

    recordOrderEntryContext(db, newOrder, 'DIRECT_FACTORY', true);
    (req as any).hocOrderMutationIds = [String(orderId)];
    await saveDatabase(db);
    return res.status(201).json({ success: true, order: newOrder, message: `Direct Factory Order #${orderId} created successfully.` });
  });

  // Update Inquiry Items (Inline Edits, Adding New Item, Quantities & Strikethrough Rejections)
  router.put('/crm/enquiries/:id/items', (req: Request, res: Response) => {
    const db = ensureCrmDataInitialized(getDatabase());
    const { id } = req.params;
    const { items, newItem, orderInstructions, shareInstructions, needChangeInPi, generatePiHere, updatedBy } = req.body;

    const enquiry = (db.enquiries || []).find(e => e.id === id);
    if (!enquiry) {
      return res.status(404).json({ error: 'Inquiry record not found.' });
    }

    if (newItem) {
      if (!Array.isArray(enquiry.inquiryItems)) {
        enquiry.inquiryItems = [];
      }
      const addedItem = {
        id: newItem.id || `item-${Date.now()}-${enquiry.inquiryItems.length + 1}`,
        modelNumber: String(newItem.modelNumber || 'Model Custom').trim(),
        productName: String(newItem.productName || newItem.modelNumber || 'Custom Model').trim(),
        variant: newItem.variant ? String(newItem.variant).trim() : undefined,
        quantity: parseCleanQty(newItem.quantity, 10),
        status: newItem.status || 'active'
      };
      enquiry.inquiryItems.push(addedItem);
      const activeTotal = enquiry.inquiryItems
        .filter((it: any) => it.status !== 'rejected')
        .reduce((sum: number, it: any) => sum + parseCleanQty(it.quantity, 0), 0);
      enquiry.quantity = activeTotal;
    } else if (Array.isArray(items)) {
      enquiry.inquiryItems = items.map((it: any, idx: number) => ({
        ...it,
        id: it.id || `item-${Date.now()}-${idx + 1}`,
        quantity: parseCleanQty(it.quantity, 10),
        status: it.status || 'active'
      }));
      const activeTotal = enquiry.inquiryItems
        .filter((it: any) => it.status !== 'rejected')
        .reduce((sum: number, it: any) => sum + parseCleanQty(it.quantity, 0), 0);
      enquiry.quantity = activeTotal;
    }

    if (orderInstructions !== undefined) {
      enquiry.orderInstructions = orderInstructions ? String(orderInstructions).trim() : undefined;
    }
    if (shareInstructions !== undefined) {
      enquiry.shareInstructions = shareInstructions ? String(shareInstructions).trim() : undefined;
    }

    if (needChangeInPi || generatePiHere) {
      enquiry.inquiryPiRequired = true;
      if (needChangeInPi && !generatePiHere) {
        enquiry.inquiryPiStatus = 'PENDING';
        appendInquiryTimelineEvent(
          enquiry,
          'INQUIRY_PI_REVISION_REQUESTED',
          'Estimate PI change requested',
          `A Proforma Invoice revision was requested after inquiry edits by ${updatedBy || 'Sales Representative'}.`,
          updatedBy || 'Sales Representative',
          String((req as any).user?.role || 'SALES_REPRESENTATIVE').toUpperCase()
        );
        if (!db.notifications) db.notifications = [];
        db.notifications.unshift({
          id: `notif-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
          recipientRole: 'ACCOUNTING',
          title: 'Inquiry PI Change Requested',
          message: `Inquiry #${id} was edited. Please create a revised Estimate PI.`,
          type: 'pi',
          enquiryId: id,
          read: false,
          createdAt: new Date().toISOString()
        });
      }
    }

    logAudit(db, updatedBy || 'Sales Representative', String((req as any).user?.role || 'SALES_REPRESENTATIVE').toLowerCase(), 'ADMIN_ACTION', `Updated item rows and rejection statuses on inquiry ${id}`, getClientIp(req));
    saveDatabase(db);
    return res.json({ success: true, enquiry });
  });

  // Get Inquiries requiring Estimate PI (Pending & Done)
  router.get('/crm/inquiry-pis', (req: Request, res: Response) => {
    const db = ensureCrmDataInitialized(getDatabase());
    const { status } = req.query;
    const historyMonth = String(req.query.historyMonth || '');
    const isPending = (entry: any) => entry.status !== 'converted' && !entry.wonOrderId &&
      ['PENDING', 'NONE', 'REJECTED', ''].includes(String(entry.inquiryPiStatus || '').toUpperCase());
    const hasHistory = (entry: any) => historyMonth
      ? hasInquiryPiInMonth(entry, historyMonth) : getInquiryPiHistory(entry).length > 0;
    let pis = (db.enquiries || []).filter(e => e.inquiryPiRequired);
    if (status === 'pending') {
      pis = pis.filter(isPending);
    } else if (status === 'done') {
      pis = pis.filter(e => ['GENERATED', 'VERIFIED', 'ACCEPTED'].includes(String(e.inquiryPiStatus || '').toUpperCase()) || getInquiryPiHistory(e).length > 0);
    }
    if (historyMonth) pis = pis.filter(entry => isPending(entry) || hasHistory(entry));
    const query = String(req.query.q || '').trim().toLowerCase();
    const filtered = query ? pis.filter((record: any) => [record.customerName, record.customerShopName, record.customerMobile, record.customerEmail, record.id, record.items?.map((item: any) => item.description).join(' ')].some(value => String(value || '').toLowerCase().includes(query))) : pis;
    if (!req.query.limit) return res.json(filtered);
    const pendingTotal = filtered.filter(isPending).length;
    const doneTotal = filtered.filter(hasHistory).length;
    const limit = Math.max(1, Math.min(50, Number(req.query.limit) || 50));
    const offset = Math.max(0, Number(req.query.cursor) || 0);
    const records = filtered.slice().sort((a: any, b: any) => String(b.createdAt || '').localeCompare(String(a.createdAt || ''))).slice(offset, offset + limit);
    return res.json({ records, totalMatches: filtered.length, pendingTotal, doneTotal, hasMore: offset + records.length < filtered.length, nextCursor: offset + records.length < filtered.length ? String(offset + records.length) : null });
  });

  // Attach Estimate PI File / Mark Estimate PI Done (Supporting both POST & PUT, /inquiries and /enquiries)
  const handleAttachInquiryPi = (req: Request, res: Response) => {
    const db = ensureCrmDataInitialized(getDatabase());
    const { id } = req.params;
    const { fileUrl, fileName, notes, paymentBreakdown, accountantName = 'Accountant' } = req.body;
    const actor = (req as any).user || {};
    const actorRole = String(actor.role || '').toUpperCase();
    const generateHere = req.body.generateHere === true;

    const enquiry = (db.enquiries || []).find(e => e.id === id);
    if (!enquiry) {
      return res.status(404).json({ error: 'Inquiry not found.' });
    }
    const directGenerateRoles = ['SALES_REPRESENTATIVE', 'SALES_HEAD', 'ADMIN', 'MAIN_ADMIN'];
    if (generateHere && !directGenerateRoles.includes(actorRole)) {
      return res.status(403).json({ error: 'Generate here is available to Sales Representative, Sales Head, or Admin.' });
    }
    if (generateHere && actorRole === 'SALES_REPRESENTATIVE' &&
        String(actor.id || actor.userId || actor.memberId || '') !== String(enquiry.salesRepId || '')) {
      return res.status(403).json({ error: 'This inquiry is assigned to a different Sales Representative.' });
    }

    if ((generateHere || paymentBreakdown?.generatorSnapshot !== undefined) &&
        !hasTaxableGeneratedPi(paymentBreakdown?.generatorSnapshot)) {
      return res.status(422).json({ error: 'Generate a PI with GST. For cash-only payments, enable Force to Generate before saving.' });
    }

    enquiry.inquiryPiRequired = true;
    enquiry.inquiryPiStatus = generateHere ? 'VERIFIED' : 'GENERATED';
    const issuedAt = new Date().toISOString();
    const history = getInquiryPiHistory(enquiry);
    let snapshot: Record<string, any> | undefined;
    let cleanBreakdown: Record<string, any> | undefined;
    if (paymentBreakdown && typeof paymentBreakdown === 'object') {
      cleanBreakdown = Object.fromEntries(['paymentMode', 'bankPercent', 'bankAmount', 'cashAmount', 'totalAmount', 'billingComparableTotal', 'oldBankAmount', 'oldCashAmount', 'transportationAmount', 'bankRoundOff', 'cashRoundOff']
        .filter(key => paymentBreakdown[key] !== undefined && Number.isFinite(Number(paymentBreakdown[key])))
        .map(key => [key, Number(paymentBreakdown[key])]));
      if (typeof paymentBreakdown.paymentMode === 'string') cleanBreakdown.paymentMode = paymentBreakdown.paymentMode;
      if (typeof paymentBreakdown.generatorSnapshot === 'string' && paymentBreakdown.generatorSnapshot.length <= 100000) {
        try {
          const parsed = JSON.parse(paymentBreakdown.generatorSnapshot);
          if (parsed && typeof parsed === 'object' && Array.isArray(parsed.lines)) snapshot = parsed;
        } catch { /* Ignore malformed optional snapshot data. */ }
      }
    }
    const revision: any = {
      id: `inquiry-pi-${enquiry.id}-${Date.now()}`, previousRevisionId: history.length ? history[history.length - 1].id : undefined,
      createdById: String(actor.id || actor.userId || actor.memberId || ''),
      createdByRole: String(actor.role || 'ACCOUNTING'),
      snapshot, paymentBreakdown: cleanBreakdown,
      fileUrl: fileUrl || '', fileName: fileName || 'Proforma_Invoice_Estimate.pdf',
      notes: notes || '', issuedAt, issuedBy: actor.name || accountantName,
      status: generateHere ? 'VERIFIED' : 'GENERATED',
      ...(generateHere ? { verifiedAt: issuedAt, verifiedBy: actor.name || accountantName, isCurrentApproved: true } : {})
    };
    history.push(revision);
    enquiry.inquiryPiHistory = history;
    appendInquiryTimelineEvent(enquiry, 'INQUIRY_PI_GENERATED', 'Inquiry Estimate PI issued', `Estimate PI ${revision.fileName} generated by ${actor.name || accountantName}.`, actor.name || accountantName, generateHere ? actorRole : 'ACCOUNTING', { inquiryPiId: revision.id, fileUrl: revision.fileUrl });
    if (generateHere) {
      appendInquiryTimelineEvent(enquiry, 'INQUIRY_PI_VERIFIED', 'Inquiry Estimate PI approved', `Estimate PI approved by ${actor.name || accountantName} during generation.`, actor.name || accountantName, actorRole, { inquiryPiId: revision.id });
      enquiry.inquiryPiVerifiedAt = issuedAt;
      enquiry.inquiryPiVerifiedBy = actor.name || accountantName;
    }
    enquiry.inquiryPiFileUrl = fileUrl || enquiry.inquiryPiFileUrl;
    enquiry.inquiryPiFileName = fileName || 'Proforma_Invoice_Estimate.pdf';
    enquiry.inquiryPiDate = getIndianDateTime().dateStr;
    enquiry.inquiryPiNotes = notes || enquiry.inquiryPiNotes;
    appendWorkflowInstruction(enquiry, notes, 'INQUIRY_PI', 'Inquiry PI instructions / terms', actor.name || accountantName, generateHere ? actorRole : 'ACCOUNTING', 'ENQUIRY', enquiry.id);

    // Notify assigned sales representative with WhatsApp sharing option
    if (enquiry.salesRepId) {
      if (!db.notifications) db.notifications = [];
      const clientName = enquiry.customerShopName || enquiry.customerName || 'Trade Client';
      const cleanPhone = (enquiry.customerMobile || enquiry.customerPhone || '').replace(/[^0-9]/g, '');
      const shareMsg = encodeURIComponent(
        `Dear ${clientName},\n\nYour formal Proforma Invoice Estimate (PI) for Inquiry #${enquiry.id} is ready!\nAttached Document: ${fileUrl}\nTerms: ${notes || 'Standard Trade Terms'}\n\nWarm regards,\nHOC Lighting Solutions`
      );
      const whatsappUrl = cleanPhone ? `https://wa.me/91${cleanPhone}?text=${shareMsg}` : undefined;

      db.notifications.unshift({
        id: `notif-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        recipientId: enquiry.salesRepId,
        recipientRole: 'SALES_REPRESENTATIVE',
        title: generateHere ? `Approved Estimate PI Ready for Inquiry #${enquiry.id}` : `Estimate PI Ready for Inquiry #${enquiry.id}`,
        message: generateHere
          ? `${actor.name || accountantName} generated and approved Estimate PI for ${clientName}. File: ${fileName || 'PI.pdf'}. Ready to share on WhatsApp!`
          : `Accounting generated Estimate PI for ${clientName}. File: ${fileName || 'PI.pdf'}. Ready to share on WhatsApp!`,
        type: 'pi',
        enquiryId: enquiry.id,
        whatsappUrl,
        read: false,
        createdAt: new Date().toISOString()
      });
    }

    logAudit(
      db,
      actor.name || accountantName,
      generateHere ? actorRole.toLowerCase() : 'accounting',
      generateHere ? 'PI_GENERATED_AND_APPROVED' : 'PI_CREATED',
      `Estimate PI generated & attached for Inquiry ${id} (${enquiry.customerShopName || enquiry.customerName})`,
      getClientIp(req)
    );

    saveDatabase(db);
    return res.json({ success: true, enquiry });
  };

  router.post('/crm/inquiries/:id/pi', handleAttachInquiryPi);
  router.put('/crm/inquiries/:id/pi', handleAttachInquiryPi);
  router.post('/crm/enquiries/:id/pi', handleAttachInquiryPi);
  router.put('/crm/enquiries/:id/inquiry-pi', handleAttachInquiryPi);

  // Admin Edit Inquiry
  router.put('/crm/enquiries/:id', (req: Request, res: Response) => {
    const db = ensureCrmDataInitialized(getDatabase());
    const { id } = req.params;
    const { customerName, customerShopName, customerMobile, customerEmail, city, message, items, inquiryItems, status, orderInstructions, shareInstructions } = req.body;

    const enquiry = (db.enquiries || []).find(e => e.id === id);
    if (!enquiry) {
      return res.status(404).json({ error: 'Inquiry record not found.' });
    }

    if (customerName !== undefined) enquiry.customerName = customerName;
    if (customerShopName !== undefined) enquiry.customerShopName = customerShopName;
    if (customerMobile !== undefined) {
      enquiry.customerMobile = customerMobile;
      enquiry.customerPhone = customerMobile;
    }
    if (customerEmail !== undefined) enquiry.customerEmail = customerEmail;
    if (city !== undefined) enquiry.city = city;
    if (message !== undefined) enquiry.message = message;
    if (status !== undefined && status !== enquiry.status) {
      const previousStatus = enquiry.status;
      enquiry.status = status;
      appendInquiryTimelineEvent(enquiry, 'INQUIRY_STAGE_CHANGED', 'Inquiry stage updated', `Inquiry moved from ${previousStatus || 'unset'} to ${status}.`, 'Main Admin', 'MAIN_ADMIN', { previousStatus, status });
    }
    if (orderInstructions !== undefined) enquiry.orderInstructions = orderInstructions;
    if (shareInstructions !== undefined) enquiry.shareInstructions = shareInstructions;

    const resolvedItems = Array.isArray(items) ? items : (Array.isArray(inquiryItems) ? inquiryItems : null);
    if (resolvedItems) {
      enquiry.inquiryItems = resolvedItems;
      const totalQuantity = resolvedItems.reduce((sum: number, it: any) => sum + (Number(it.quantity) || 0), 0);
      enquiry.quantity = totalQuantity;
    }

    logAudit(db, 'Main Admin', 'super_admin', 'ADMIN_ACTION', `Edited Inquiry #${id} details`, getClientIp(req));
    saveDatabase(db);
    return res.json({ success: true, enquiry });
  });

  // Remove an inquiry only when a matching duplicate record exists.
  router.delete('/crm/enquiries/:id', requireRoles('MAIN_ADMIN', 'ADMIN'), (req: Request, res: Response) => {
    const db = ensureCrmDataInitialized(getDatabase());
    const { id } = req.params;
    const enquiryIndex = (db.enquiries || []).findIndex(record => record.id === id);
    if (enquiryIndex < 0) return res.status(404).json({ error: 'Inquiry record not found.' });
    const target: any = db.enquiries[enquiryIndex];
    const duplicate = hasDuplicateInquiryRecord(db.enquiries || [], target);
    if (!duplicate) return res.status(409).json({ error: 'This inquiry has no matching duplicate with the same customer and item details, so it was kept.' });

    const deleted = db.enquiries.splice(enquiryIndex, 1)[0];
    if (!db.deletedRecordIds) db.deletedRecordIds = [];
    if (!db.deletedRecordIds.includes(id)) db.deletedRecordIds.push(id);
    logAudit(db, 'Main Admin', 'super_admin', 'ADMIN_ACTION',
      `Removed duplicate Inquiry #${id} (${deleted.customerShopName || deleted.customerName}); matching inquiry retained.`, getClientIp(req));
    saveDatabase(db);
    if (!isCrmSqlCutoverEnabled()) deleteEnquiryFromMySQL(id).catch(() => {});
    return res.json({ success: true, message: `Duplicate inquiry #${id} removed; its matching inquiry remains.` });
  });

  // Product Compatibility Rules CRUD Endpoints
  router.get('/products/compatibility-rules', (req: Request, res: Response) => {
    const db = ensureCrmDataInitialized(getDatabase());
    return res.json(db.compatibilityRules || []);
  });

  router.post('/products/compatibility-rules', (req: Request, res: Response) => {
    const db = ensureCrmDataInitialized(getDatabase());
    const { id, wattage, allowedCCTs, allowedDrivers, cctDriverMap, notes, isActive = true } = req.body;
    if (!wattage || !Array.isArray(allowedCCTs)) {
      return res.status(400).json({ error: 'Wattage and allowedCCTs array are required.' });
    }

    if (!db.compatibilityRules) db.compatibilityRules = [];
    const existingIndex = db.compatibilityRules.findIndex(r => r.id === id || r.wattage.toLowerCase().trim() === wattage.toLowerCase().trim());
    
    const ruleRecord: ProductCompatibilityRule = {
      id: id || `rule-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      wattage: wattage.trim(),
      allowedCCTs: allowedCCTs.map((c: string) => c.trim()),
      allowedDrivers: Array.isArray(allowedDrivers) ? allowedDrivers.map((d: string) => d.trim()) : undefined,
      cctDriverMap: cctDriverMap || undefined,
      notes: notes ? String(notes).trim() : undefined,
      isActive,
      updatedAt: new Date().toISOString()
    };

    if (existingIndex >= 0) {
      ruleRecord.createdAt = db.compatibilityRules[existingIndex].createdAt || new Date().toISOString();
      db.compatibilityRules[existingIndex] = ruleRecord;
    } else {
      ruleRecord.createdAt = new Date().toISOString();
      db.compatibilityRules.unshift(ruleRecord);
    }

    saveDatabase(db);
    return res.json({ success: true, rule: ruleRecord, rules: db.compatibilityRules });
  });

  router.delete('/products/compatibility-rules/:id', (req: Request, res: Response) => {
    const db = ensureCrmDataInitialized(getDatabase());
    const { id } = req.params;
    if (!db.compatibilityRules) db.compatibilityRules = [];
    db.compatibilityRules = db.compatibilityRules.filter(r => r.id !== id);
    saveDatabase(db);
    return res.json({ success: true, rules: db.compatibilityRules });
  });

  // 5-Tier Comprehensive Compatibility Logic CRUD Endpoints
  router.get('/products/compatibility-logic', (req: Request, res: Response) => {
    const db = ensureCrmDataInitialized(getDatabase());
    
    // Proactively self-heal and assign secure unique IDs to any legacy compatibility rule records
    let databaseHealed = false;
    if (db.comprehensiveLogic) {
      if (!Array.isArray(db.comprehensiveLogic.voltageDriverRules)) {
        db.comprehensiveLogic.voltageDriverRules = [];
        databaseHealed = true;
      }
      if (!Array.isArray(db.comprehensiveLogic.wattageDriverRules)) {
        db.comprehensiveLogic.wattageDriverRules = [];
        databaseHealed = true;
      }
      db.comprehensiveLogic.wattageDriverRules.forEach((rule, idx) => {
        if (!rule.id) {
          rule.id = `rule-wd-${Date.now()}-${idx}`;
          databaseHealed = true;
        }
      });
      db.comprehensiveLogic.voltageDriverRules.forEach((rule, idx) => {
        if (!rule.id) {
          rule.id = 'rule-vd-' + Date.now() + '-' + idx;
          databaseHealed = true;
        }
      });
      if (Array.isArray(db.comprehensiveLogic.modelCctRules)) {
        db.comprehensiveLogic.modelCctRules.forEach((r, idx) => {
          if (!r.id) {
            r.id = `rule-mc-${Date.now()}-${idx}-${Math.floor(Math.random() * 1000)}`;
            databaseHealed = true;
          }
        });
      }
      if (Array.isArray(db.comprehensiveLogic.modelDriverRules)) {
        db.comprehensiveLogic.modelDriverRules.forEach((r, idx) => {
          if (!r.id) {
            r.id = `rule-md-${Date.now()}-${idx}-${Math.floor(Math.random() * 1000)}`;
            databaseHealed = true;
          }
        });
      }
      if (Array.isArray(db.comprehensiveLogic.wattageCctRules)) {
        db.comprehensiveLogic.wattageCctRules.forEach((r, idx) => {
          if (!r.id) {
            r.id = `rule-wc-${Date.now()}-${idx}-${Math.floor(Math.random() * 1000)}`;
            databaseHealed = true;
          }
        });
      }
      if (Array.isArray(db.comprehensiveLogic.cctDriverRules)) {
        db.comprehensiveLogic.cctDriverRules.forEach((r, idx) => {
          if (!r.id) {
            r.id = `rule-cd-${Date.now()}-${idx}-${Math.floor(Math.random() * 1000)}`;
            databaseHealed = true;
          }
        });
      }
    }

    if (databaseHealed) {
      saveDatabase(db);
    }

    return res.json(db.comprehensiveLogic || {
      modelCctRules: [],
      modelDriverRules: [],
      wattageCctRules: [],
      cctDriverRules: [],
      voltageDriverRules: [],
      wattageDriverRules: []
    });
  });

  router.post('/products/compatibility-logic', (req: Request, res: Response) => {
    const db = ensureCrmDataInitialized(getDatabase());
    if (!db.comprehensiveLogic) {
      db.comprehensiveLogic = {
        modelCctRules: [],
        modelDriverRules: [],
        wattageCctRules: [],
        cctDriverRules: [],
        voltageDriverRules: [],
        wattageDriverRules: []
      };
    }

    const { ruleType, rule } = req.body;
    if (!ruleType || !rule) {
      // Allow saving whole state directly if provided
      if (req.body.modelCctRules || req.body.modelDriverRules || req.body.wattageCctRules || req.body.cctDriverRules || req.body.voltageDriverRules || req.body.wattageDriverRules) {
        db.comprehensiveLogic = {
          modelCctRules: Array.isArray(req.body.modelCctRules) ? req.body.modelCctRules : [],
          modelDriverRules: Array.isArray(req.body.modelDriverRules) ? req.body.modelDriverRules : [],
          wattageCctRules: Array.isArray(req.body.wattageCctRules) ? req.body.wattageCctRules : [],
          cctDriverRules: Array.isArray(req.body.cctDriverRules) ? req.body.cctDriverRules : [],
          voltageDriverRules: db.comprehensiveLogic.voltageDriverRules || [],
          wattageDriverRules: Array.isArray(req.body.wattageDriverRules) ? req.body.wattageDriverRules : db.comprehensiveLogic.wattageDriverRules || []
        };
        saveDatabase(db);
        syncDocToFirestore('settings', 'compatibility_logic', db.comprehensiveLogic).catch(() => {});
        return res.json({ success: true, comprehensiveLogic: db.comprehensiveLogic });
      }
      return res.status(400).json({ error: 'ruleType and rule object are required.' });
    }

    const now = new Date().toISOString();
    const id = rule.id || `rule-${Date.now()}-${Math.floor(Math.random() * 1000)}`;

    if (ruleType === 'model_cct') {
      const idx = db.comprehensiveLogic.modelCctRules.findIndex(r => r.id === id || r.modelNumber.toLowerCase().trim() === String(rule.modelNumber || '').toLowerCase().trim());
      const item: ModelCctRule = {
        id,
        modelNumber: String(rule.modelNumber || '').trim(),
        allowedCcts: Array.isArray(rule.allowedCcts) ? rule.allowedCcts.map((c: string) => c.trim()) : [],
        notes: rule.notes ? String(rule.notes).trim() : undefined,
        isActive: rule.isActive !== false,
        createdAt: idx >= 0 ? (db.comprehensiveLogic.modelCctRules[idx].createdAt || now) : now,
        updatedAt: now
      };
      if (idx >= 0) db.comprehensiveLogic.modelCctRules[idx] = item;
      else db.comprehensiveLogic.modelCctRules.unshift(item);
    } else if (ruleType === 'model_driver') {
      const idx = db.comprehensiveLogic.modelDriverRules.findIndex(r => r.id === id || r.modelNumber.toLowerCase().trim() === String(rule.modelNumber || '').toLowerCase().trim());
      const item: ModelDriverRule = {
        id,
        modelNumber: String(rule.modelNumber || '').trim(),
        allowedDrivers: Array.isArray(rule.allowedDrivers) ? rule.allowedDrivers.map((d: string) => d.trim()) : [],
        notes: rule.notes ? String(rule.notes).trim() : undefined,
        isActive: rule.isActive !== false,
        createdAt: idx >= 0 ? (db.comprehensiveLogic.modelDriverRules[idx].createdAt || now) : now,
        updatedAt: now
      };
      if (idx >= 0) db.comprehensiveLogic.modelDriverRules[idx] = item;
      else db.comprehensiveLogic.modelDriverRules.unshift(item);
    } else if (ruleType === 'wattage_cct') {
      const idx = db.comprehensiveLogic.wattageCctRules.findIndex(r => r.id === id || r.wattage.toLowerCase().trim() === String(rule.wattage || '').toLowerCase().trim());
      const item: WattageCctRule = {
        id,
        wattage: String(rule.wattage || '').trim(),
        allowedCcts: Array.isArray(rule.allowedCcts) ? rule.allowedCcts.map((c: string) => c.trim()) : [],
        notes: rule.notes ? String(rule.notes).trim() : undefined,
        isActive: rule.isActive !== false,
        createdAt: idx >= 0 ? (db.comprehensiveLogic.wattageCctRules[idx].createdAt || now) : now,
        updatedAt: now
      };
      if (idx >= 0) db.comprehensiveLogic.wattageCctRules[idx] = item;
      else db.comprehensiveLogic.wattageCctRules.unshift(item);
    } else if (ruleType === 'cct_driver') {
      const idx = db.comprehensiveLogic.cctDriverRules.findIndex(r => r.id === id || r.cct.toLowerCase().trim() === String(rule.cct || '').toLowerCase().trim());
      const item: CctDriverRule = {
        id,
        cct: String(rule.cct || '').trim(),
        allowedDrivers: Array.isArray(rule.allowedDrivers) ? rule.allowedDrivers.map((d: string) => d.trim()) : [],
        notes: rule.notes ? String(rule.notes).trim() : undefined,
        isActive: rule.isActive !== false,
        createdAt: idx >= 0 ? (db.comprehensiveLogic.cctDriverRules[idx].createdAt || now) : now,
        updatedAt: now
      };
      if (idx >= 0) db.comprehensiveLogic.cctDriverRules[idx] = item;
      else db.comprehensiveLogic.cctDriverRules.unshift(item);
    } else if (ruleType === 'wattage_driver') {
      const wattage = String(rule.wattage || '').trim().toUpperCase().replace(/\s+/g, '');
      if (!UNIVERSAL_WATTAGES.includes(wattage as typeof UNIVERSAL_WATTAGES[number])) return res.status(400).json({ error: 'Choose a wattage from the universal wattage list.' });
      const idx = db.comprehensiveLogic.wattageDriverRules.findIndex(existing =>
        existing.id === id || String(existing.wattage || '').toUpperCase().replace(/\s+/g, '') === wattage
      );
      const item: WattageDriverRule = {
        id,
        wattage,
        allowedDrivers: Array.isArray(rule.allowedDrivers) ? rule.allowedDrivers.map((driver: string) => String(driver).trim()).filter(Boolean) : [],
        notes: rule.notes ? String(rule.notes).trim() : undefined,
        isActive: rule.isActive !== false,
        createdAt: idx >= 0 ? (db.comprehensiveLogic.wattageDriverRules[idx].createdAt || now) : now,
        updatedAt: now
      };
      if (idx >= 0) db.comprehensiveLogic.wattageDriverRules[idx] = item;
      else db.comprehensiveLogic.wattageDriverRules.unshift(item);
    } else {
      return res.status(400).json({ error: 'Invalid ruleType specified.' });
    }

    saveDatabase(db);
    syncDocToFirestore('settings', 'compatibility_logic', db.comprehensiveLogic).catch(() => {});
    return res.json({ success: true, comprehensiveLogic: db.comprehensiveLogic });
  });

  router.delete('/products/compatibility-logic/:ruleType/:id', (req: Request, res: Response) => {
    const db = ensureCrmDataInitialized(getDatabase());
    const { ruleType, id } = req.params;
    if (!db.comprehensiveLogic) {
      db.comprehensiveLogic = { modelCctRules: [], modelDriverRules: [], wattageCctRules: [], cctDriverRules: [], voltageDriverRules: [], wattageDriverRules: [] };
    }

    const cleanId = String(id || '').trim().toLowerCase();

    if (ruleType === 'model_cct') {
      db.comprehensiveLogic.modelCctRules = db.comprehensiveLogic.modelCctRules.filter(r =>
        String(r.id || '').trim().toLowerCase() !== cleanId && 
        String(r.modelNumber || '').trim().toLowerCase() !== cleanId
      );
    } else if (ruleType === 'model_driver') {
      db.comprehensiveLogic.modelDriverRules = db.comprehensiveLogic.modelDriverRules.filter(r =>
        String(r.id || '').trim().toLowerCase() !== cleanId && 
        String(r.modelNumber || '').trim().toLowerCase() !== cleanId
      );
    } else if (ruleType === 'wattage_cct') {
      db.comprehensiveLogic.wattageCctRules = db.comprehensiveLogic.wattageCctRules.filter(r =>
        String(r.id || '').trim().toLowerCase() !== cleanId && 
        String(r.wattage || '').trim().toLowerCase() !== cleanId
      );
    } else if (ruleType === 'cct_driver') {
      db.comprehensiveLogic.cctDriverRules = db.comprehensiveLogic.cctDriverRules.filter(r =>
        String(r.id || '').trim().toLowerCase() !== cleanId && 
        String(r.cct || '').trim().toLowerCase() !== cleanId
      );
    }
    else if (ruleType === 'voltage_driver') {
      db.comprehensiveLogic.voltageDriverRules = db.comprehensiveLogic.voltageDriverRules.filter(r =>
        String(r.id || '').trim().toLowerCase() !== cleanId &&
        String(r.voltage || '').trim().toLowerCase() !== cleanId
      );
    } else if (ruleType === 'wattage_driver') {
      db.comprehensiveLogic.wattageDriverRules = db.comprehensiveLogic.wattageDriverRules.filter(r =>
        String(r.id || '').trim().toLowerCase() !== cleanId &&
        String(r.wattage || '').trim().toLowerCase() !== cleanId
      );
    }

    saveDatabase(db);
    syncDocToFirestore('settings', 'compatibility_logic', db.comprehensiveLogic).catch(() => {});
    return res.json({ success: true, comprehensiveLogic: db.comprehensiveLogic });
  });

  router.post('/products/compatibility-logic/delete', (req: Request, res: Response) => {
    const db = ensureCrmDataInitialized(getDatabase());
    const { ruleType, id, key } = req.body || {};
    if (!db.comprehensiveLogic) {
      db.comprehensiveLogic = { modelCctRules: [], modelDriverRules: [], wattageCctRules: [], cctDriverRules: [], voltageDriverRules: [], wattageDriverRules: [] };
    }

    const cleanId = String(id || '').trim().toLowerCase();
    const cleanKey = String(key || '').trim().toLowerCase();

    const matchesTarget = (r: any, prop: string) => {
      const rId = String(r.id || '').trim().toLowerCase();
      const rProp = String(r[prop] || '').trim().toLowerCase();
      if (cleanId && rId === cleanId) return true;
      if (cleanKey && rProp === cleanKey) return true;
      if (cleanId && rProp === cleanId) return true;
      if (cleanKey && rId === cleanKey) return true;
      return false;
    };

    if (ruleType === 'model_cct') {
      db.comprehensiveLogic.modelCctRules = db.comprehensiveLogic.modelCctRules.filter(r => !matchesTarget(r, 'modelNumber'));
    } else if (ruleType === 'model_driver') {
      db.comprehensiveLogic.modelDriverRules = db.comprehensiveLogic.modelDriverRules.filter(r => !matchesTarget(r, 'modelNumber'));
    } else if (ruleType === 'wattage_cct') {
      db.comprehensiveLogic.wattageCctRules = db.comprehensiveLogic.wattageCctRules.filter(r => !matchesTarget(r, 'wattage'));
    } else if (ruleType === 'cct_driver') {
      db.comprehensiveLogic.cctDriverRules = db.comprehensiveLogic.cctDriverRules.filter(r => !matchesTarget(r, 'cct'));
    }
    else if (ruleType === 'voltage_driver') {
      db.comprehensiveLogic.voltageDriverRules = db.comprehensiveLogic.voltageDriverRules.filter(r => !matchesTarget(r, 'voltage'));
    } else if (ruleType === 'wattage_driver') {
      db.comprehensiveLogic.wattageDriverRules = db.comprehensiveLogic.wattageDriverRules.filter(r => !matchesTarget(r, 'wattage'));
    }

    saveDatabase(db);
    syncDocToFirestore('settings', 'compatibility_logic', db.comprehensiveLogic).catch(() => {});
    return res.json({ success: true, comprehensiveLogic: db.comprehensiveLogic });
  });

  // Custom Factory Order & Inquiry Creation (For extra unlisted models, bulk SKD & manual/unregistered client leads)
  router.post('/crm/custom-order', async (req: Request, res: Response) => {
    const db = ensureCrmDataInitialized(getDatabase());
    const authUser = (req as any).user;
    const authRole = String(authUser?.role || '').toUpperCase();
    if (authUser && !['MAIN_ADMIN', 'ADMIN', 'CUSTOMER'].includes(authRole) && !hasCustomFactoryOrderPermission(db, authUser)) {
      return res.status(403).json({ error: 'Unauthorized: Custom order placement permission is disabled for your account.' });
    }

    const clientSubmissionId = String(req.body?.clientSubmissionId || '').trim();
    const submissionOwnerId = String(
      authUser?.userId || authUser?.id || authUser?.identifier || authUser?.memberId || authUser?.mobile ||
      `anonymous:${getClientIp(req)}`
    ).trim().toLowerCase();
    const submissionKeyHash = clientSubmissionId
      ? crypto.createHash('sha256').update(JSON.stringify([submissionOwnerId, clientSubmissionId])).digest('hex')
      : '';
    if (submissionKeyHash) {
      const existingEnquiry = (db.enquiries || []).find((enquiry: any) => enquiry.submissionKeyHash === submissionKeyHash);
      if (existingEnquiry) {
        saveDatabase(db);
        const whatsappNumber = String(existingEnquiry.salesRepWhatsApp || existingEnquiry.salesRepMobile || '').replace(/\D/g, '');
        const normalizedWhatsappNumber = whatsappNumber.length === 10 ? `91${whatsappNumber}` : whatsappNumber;
        const whatsappUrl = normalizedWhatsappNumber
          ? `https://wa.me/${normalizedWhatsappNumber}?text=${encodeURIComponent(`Inquiry #${existingEnquiry.id} from ${existingEnquiry.customerShopName || existingEnquiry.customerName || 'customer'}. Please follow up.`)}`
          : undefined;
        return res.json({ success: true, enquiry: existingEnquiry, whatsappUrl, idempotentReplay: true });
      }
    }

    const {
      customerId,
      customerName,
      customerShopName,
      customerMobile,
      city,
      address,
      isUnregistered,
      orderItemsText,
      quantity,
      shareInstructions,
      salesRepId,
      status = 'pending',
      rejectionReason,
      rejectionNotes,
      creatorRole,
      creatorName,
      items,
      inquiryItems
    } = req.body;

    if (!orderItemsText || !String(orderItemsText).trim()) {
      return res.status(400).json({ error: 'Order details and product requirements are required.' });
    }

    const resolvedCustomItems = Array.isArray(items) && items.length > 0
      ? items.map((it: any, idx: number) => ({
          ...it,
          id: it.id || `item-${Date.now()}-${idx + 1}`,
          quantity: parseCleanQty(it.quantity, 1),
          status: it.status || 'active'
        }))
      : (Array.isArray(inquiryItems) && inquiryItems.length > 0
          ? inquiryItems.map((it: any, idx: number) => ({
              ...it,
              id: it.id || `item-${Date.now()}-${idx + 1}`,
              quantity: parseCleanQty(it.quantity, 1),
              status: it.status || 'active'
            }))
          : parseInquiryItemsFromMessage(orderItemsText));

    const totalResolvedQty = resolvedCustomItems.length > 0
      ? resolvedCustomItems.filter((i: any) => i.status !== 'rejected').reduce((sum: number, it: any) => sum + parseCleanQty(it.quantity, 0), 0)
      : (parseInt(String(quantity), 10) || 100);

    let finalCustomerId = customerId;
    let finalCustomerName = customerName || 'Valued Client';
    let finalShopName = customerShopName || 'Direct B2B Buyer';
    let finalMobile = customerMobile ? normalizeMobile(customerMobile) : '';
    let finalCity = city || 'Surat';

    let assignedRep: SalesRepresentative | undefined;

    if (customerId) {
      const existing = db.customers.find(c => c.id === customerId);
      if (existing) {
        finalCustomerName = existing.fullName;
        finalShopName = existing.shopName;
        finalMobile = existing.mobile;
        finalCity = existing.city;
        assignedRep = db.salesReps.find(r => r.id === existing.assignedSalesRepId);
      }
    }

    if (!assignedRep && salesRepId) {
      assignedRep = db.salesReps.find(r => r.id === salesRepId);
    }

    if (!assignedRep) {
      assignedRep = db.salesReps.find(r => r.status === 'active');
      if (!assignedRep) return res.status(409).json({ error: 'No active sales representative exists in the database.' });
    }

    const now = new Date();
    const { dateStr, timeStr } = getIndianDateTime(now);

    const customInstructionNote = shareInstructions && String(shareInstructions).trim() 
      ? `\n📝 Instructions: ${String(shareInstructions).trim()}` 
      : '';

    const newEnquiry: EnquiryRecord = {
      id: generateEnterpriseInquiryId(db, now),
      date: dateStr,
      time: timeStr,
      createdAt: now.toISOString(),
      source: isUnregistered ? 'Custom Order (Unregistered Client)' : 'Custom Order (B2B Member)',
      productModel: resolvedCustomItems.length > 0 ? resolvedCustomItems.map(i => i.itemType || i.modelNumber).join(', ') : 'CUSTOM-ORDER',
      modelNumber: resolvedCustomItems.length > 0 ? resolvedCustomItems.map(i => i.itemType || i.modelNumber).join(', ') : 'CUSTOM-ORDER',
      productName: resolvedCustomItems.length > 0 
        ? resolvedCustomItems.map(i => `${i.itemType || i.modelNumber || 'Finish'} ${i.productName || i.description || ''}`).join(' • ')
        : 'Custom Factory Order',
      selectedVariant: resolvedCustomItems.length > 0
        ? resolvedCustomItems.map(i => `${i.productName || i.description} (${i.quantity} ${i.unit || 'Pcs'})`).join(' • ')
        : (isUnregistered ? 'Unregistered Client Lead' : 'Registered Client Order'),
      message: `${String(orderItemsText).trim()}${customInstructionNote}`,
      shareInstructions: shareInstructions ? String(shareInstructions).trim() : undefined,
      quantity: totalResolvedQty,
      inquiryItems: resolvedCustomItems,
      status: (status === 'converted' ? 'converted' : (status === 'rejected' ? 'rejected' : 'pending')) as any,
      rejectionReason: status === 'rejected' ? (rejectionReason || 'Stock Out / Spec Mismatch') : undefined,
      rejectionNotes: status === 'rejected' ? rejectionNotes : undefined,

      // Inquiry-Stage Estimate PI Support
      inquiryPiRequired: Boolean(req.body.inquiryPiRequired),
      inquiryPiInstructions: req.body.inquiryPiInstructions ? String(req.body.inquiryPiInstructions).trim() : undefined,
      inquiryPiStatus: req.body.inquiryPiRequired ? (status === 'converted' ? 'ACCEPTED' : 'PENDING') : undefined,

      // Enquiry Creator Identity
      createdByName: req.body.createdByName || req.body.creatorName || (assignedRep?.name ? assignedRep.name : (finalCustomerName || 'Sales Desk')),
      createdByRole: req.body.createdByRole || req.body.creatorRole || 'SALES_REPRESENTATIVE',
      createdById: req.body.createdById || req.body.creatorId,
      visitorName: finalCustomerName || req.body.visitorName || 'B2B Client',

      customerId: finalCustomerId,
      customerName: finalCustomerName || req.body.customerName || 'B2B Client',
      customerShopName: finalShopName || req.body.customerShopName || req.body.shopName || 'Direct B2B Buyer',
      customerMobile: finalMobile,
      customerPhone: finalMobile,
      customerEmail: req.body.email || '',
      city: finalCity,

      salesRepId: assignedRep.id,
      salesRepName: assignedRep.name,
      salesRepMobile: assignedRep.mobile,
      salesRepWhatsApp: assignedRep.whatsappNumber,
      referenceId: assignedRep.mobile
    };
    if (submissionKeyHash) (newEnquiry as any).submissionKeyHash = submissionKeyHash;
    appendWorkflowInstruction(newEnquiry, shareInstructions, 'INQUIRY', 'Custom inquiry / delivery instructions', creatorName || assignedRep.name, creatorRole || 'SALES_REPRESENTATIVE', 'ENQUIRY', newEnquiry.id);
    appendWorkflowInstruction(newEnquiry, newEnquiry.inquiryPiInstructions, 'INQUIRY_PI', 'Inquiry PI', creatorName || assignedRep.name, creatorRole || 'SALES_REPRESENTATIVE', 'ENQUIRY', newEnquiry.id);

    if (!db.enquiries) db.enquiries = [];
    appendInquiryTimelineEvent(newEnquiry, 'INQUIRY_CREATED', 'Inquiry created', 'Inquiry was submitted from the order request flow.', creatorName || assignedRep.name, creatorRole || 'SALES_REPRESENTATIVE', { source: newEnquiry.source });
    db.enquiries.unshift(newEnquiry);
    // Match the regular CRM enquiry path: the assigned representative must
    // receive a new-inquiry notice without changing the inquiry or factory stage.
    if (newEnquiry.status === 'pending') {
      addUserNotification(db, assignedRep.id, 'SALES_REPRESENTATIVE', 'New customer inquiry',
        `New custom inquiry #${newEnquiry.id} from ${newEnquiry.customerShopName || newEnquiry.customerName} requires follow-up.`,
        { type: 'order', enquiryId: newEnquiry.id, customerShopName: newEnquiry.customerShopName, customerName: newEnquiry.customerName });
    }

    // If Estimate PI is requested for a NEW inquiry (not direct converted order), notify Accounting
    if (newEnquiry.inquiryPiRequired && status !== 'converted') {
      if (!db.notifications) db.notifications = [];
      db.notifications.unshift({
        id: `notif-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        recipientRole: 'ACCOUNTING',
        title: `Estimate PI Required: Inquiry #${newEnquiry.id}`,
        message: `Inquiry from ${newEnquiry.customerShopName || newEnquiry.customerName} requires an Estimate Proforma Invoice.`,
        type: 'pi',
        enquiryId: newEnquiry.id,
        createdAt: now.toISOString(),
        read: false
      });
    }

    let placedCustomOrder: OrderRecord | null = null;
    if (status === 'converted') {
      let orderId: string;
      try {
        orderId = await generateEnterpriseOrderId(db, now);
      } catch (error) {
        console.error('[Order ID Allocation] Inquiry order creation stopped:', error);
        return res.status(503).json({ error: 'ORDER_ID_ALLOCATION_UNAVAILABLE', message: 'Order creation is temporarily unavailable. Please retry shortly.' });
      }
      placedCustomOrder = {
        id: orderId,
        masterOrderId: orderId,
        customerId: finalCustomerId,
        customerName: finalCustomerName,
        customerShopName: finalShopName,
        customerMobile: finalMobile,
        customerCity: finalCity,
        salesRepId: assignedRep.id,
        salesRepName: assignedRep.name,
        salesRepMobile: assignedRep.mobile,
        referenceId: assignedRep.mobile,
        items: resolvedCustomItems.length > 0
          ? resolvedCustomItems.map((it: any) => {
              const supply = it.supplyType || it.itemType || (it.modelNumber === 'Housing' ? 'Housing' : (it.modelNumber === 'SKD' ? 'SKD' : 'Finish'));
              return {
                productName: it.productName || it.description || 'Custom Item',
                modelNumber: it.modelNumber || supply,
                variant: it.variant || it.description || '',
                description: it.description || it.variant || '',
                quantity: parseCleanQty(it.quantity, 1),
                unit: it.unit || 'Pcs',
                isCustom: true,
                supplyType: supply,
                itemType: supply
              };
            })
          : [{
              productName: 'Unlisted Factory Model / Special SKD Order',
              modelNumber: 'CUSTOM-FACTORY-ORDER',
              variant: String(orderItemsText).slice(0, 100),
              quantity: totalResolvedQty
            }],
        totalQuantity: `${totalResolvedQty} Units`,
        totalOrderedQty: totalResolvedQty,
        totalDeliverableQty: totalResolvedQty,
        acceptedQuantity: totalResolvedQty,
        readyStockQty: 0,
        toManufactureQty: totalResolvedQty,
        orderStatus: 'pending',
        date: dateStr,
        time: timeStr,
        notes: shareInstructions ? String(shareInstructions).trim() : undefined,
        shareInstructions: shareInstructions ? String(shareInstructions).trim() : undefined,
        factoryInstructions: shareInstructions ? String(shareInstructions).trim() : undefined,
        factoryStage: 'order_confirmed',
        billingStatus: 'NOT_TRIGGERED',
        createdAt: now.toISOString(),
        approvalPendingStatus: 'NONE',
        orderAuditTrail: [],
        stockJvRecords: [],
        holdHistory: []
      };
      if (!db.orders) db.orders = [];
      placedCustomOrder.instructionHistory = (newEnquiry.instructionHistory || []).map(entry => ({ ...entry, sourceId: newEnquiry.id, sourceType: 'ENQUIRY' as const }));
      appendWorkflowInstruction(placedCustomOrder, shareInstructions, 'FACTORY_ROUTING', 'Factory / delivery instructions', creatorName || finalCustomerName, creatorRole || 'CUSTOMER');
      appendWorkflowInstruction(placedCustomOrder, req.body.inquiryPiInstructions, 'INQUIRY_PI', 'Inquiry PI', creatorName || finalCustomerName, creatorRole || 'CUSTOMER');
      appendOrderAudit(placedCustomOrder, 'ORDER_PLACED', 'Custom Factory Order Placed', `Custom factory order created for ${finalShopName}.`, creatorName || finalCustomerName, creatorRole || 'CUSTOMER');
      db.orders.unshift(placedCustomOrder);
    }

    const auditUser = creatorName || finalCustomerName;
    const auditRole = creatorRole === 'sales_rep' ? 'sales_rep' : (creatorRole === 'admin' ? 'super_admin' : 'customer');
    logAudit(
      db, 
      auditUser, 
      auditRole, 
      'ORDER_PLACED', 
      `Custom Factory Order logged for ${finalShopName} (${finalCustomerName}) [Status: ${newEnquiry.status}${placedCustomOrder ? ` -> Order ${placedCustomOrder.id}` : ''}${newEnquiry.rejectionReason ? ` - ${newEnquiry.rejectionReason}` : ''}]`, 
      getClientIp(req)
    );
    saveDatabase(db);

    // Formatting concise WhatsApp message:
    // Format 6: Unregistered / Walk-in Client Custom Order
    // Format 1 & 5: Registered Customer Custom Order (Customer or Sales Rep)
    let waLines: string;
    if (isUnregistered) {
      const parts: string[] = [
        `🏬 *Shop:* ${finalShopName}`
      ];
      if (finalCustomerName && finalCustomerName.trim()) {
        parts.push(`👤 *Client Name:* ${finalCustomerName.trim()}`);
      }
      if (finalMobile && finalMobile.trim()) {
        parts.push(`📱 *Mobile:* +91 ${finalMobile.trim()}`);
      }
      if (finalCity && finalCity.trim()) {
        parts.push(`📍 *City:* ${finalCity.trim()}`);
      }
      if (address && address.trim()) {
        parts.push(`🏢 *Address:* ${address.trim()}`);
      }
      parts.push(``); // Blank line separation
      parts.push(String(orderItemsText).trim());
      if (shareInstructions && String(shareInstructions).trim()) {
        parts.push(``);
        parts.push(`📝 *Instructions / Notes:* ${String(shareInstructions).trim()}`);
      }
      waLines = parts.join('\n');
    } else {
      const parts: string[] = [
        `🏬 *Shop:* ${finalShopName}`
      ];
      if (finalCity && finalCity.trim()) {
        parts.push(`📍 *City:* ${finalCity.trim()}`);
      }
      parts.push(``); // Blank line separation
      parts.push(String(orderItemsText).trim());
      if (shareInstructions && String(shareInstructions).trim()) {
        parts.push(``);
        parts.push(`📝 *Instructions / Notes:* ${String(shareInstructions).trim()}`);
      }
      waLines = parts.join('\n');
    }

    // Routing destination:
    // When Sales Rep or Admin creates custom order -> forward WhatsApp message to customer's mobile
    // When Customer creates custom order -> forward to assigned Sales Rep's WhatsApp
    let targetWhatsApp = '';
    const cleanCustomerDigits = finalMobile ? normalizeMobile(finalMobile) : '';
    if ((creatorRole === 'sales_rep' || creatorRole === 'admin') && cleanCustomerDigits) {
      targetWhatsApp = `91${cleanCustomerDigits}`;
    } else {
      targetWhatsApp = assignedRep.whatsappNumber || `91${assignedRep.mobile}`;
    }
    const whatsappUrl = `https://wa.me/${targetWhatsApp}?text=${encodeURIComponent(waLines)}`;

    return res.status(201).json({
      success: true,
      enquiry: newEnquiry,
      assignedRep: {
        id: assignedRep.id,
        name: assignedRep.name,
        mobile: assignedRep.mobile,
        whatsappNumber: assignedRep.whatsappNumber
      },
      whatsappUrl,
      message: 'Custom order successfully logged in CRM and ready for WhatsApp dispatch.'
    });
  });

  // ==========================================
  // 8. ORDERS SYSTEM
  // ==========================================

  // Customer Places Order Request (Auto routed to Assigned Sales Rep)
  router.post('/orders', async (req: Request, res: Response) => {
    const db = ensureCrmDataInitialized(getDatabase());
    const { customerId, items, notes, totalQuantity, shareInstructions, deliveryTimeline, emergencyProduction } = req.body;
    const authUser = (req as any).user;
    const isCustomerSession = String(authUser?.role || '').toUpperCase() === 'CUSTOMER';
    const effectiveCustomerId = isCustomerSession && authUser?.userId ? authUser.userId : customerId;

    if (!effectiveCustomerId || !items || !Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ error: 'Customer ID and at least one order item are required.' });
    }

    const customer = db.customers.find(c => c.id === effectiveCustomerId);
    if (!customer) {
      return res.status(404).json({ error: 'Customer not found.' });
    }

    if (customer.status === 'inactive') {
      return res.status(403).json({ error: 'Your customer account is currently inactive. Please contact administration.' });
    }

    const assignedRep = db.salesReps.find(r =>
      r.id === customer.assignedSalesRepId || 
      normalizeMobile(r.mobile) === normalizeMobile(customer.referenceId)
    ) || db.salesReps.find(r => r.status === 'active');
    if (!assignedRep) return res.status(409).json({ error: 'No active sales representative exists in the database.' });

    if (assignedRep && assignedRep.status === 'inactive') {
      return res.status(403).json({ 
        error: `Ordering is temporarily paused because your assigned sales representative (${assignedRep.name}) is currently inactive. Please contact your sales representative or admin to reactivate ordering privileges.`,
        repInactive: true,
        repName: assignedRep.name
      });
    }

    const finalInstructions = shareInstructions && String(shareInstructions).trim() 
      ? String(shareInstructions).trim() 
      : (notes && String(notes).trim() ? String(notes).trim() : undefined);

    const now = new Date();
    const { dateStr, timeStr } = getIndianDateTime(now);
    let orderId: string;
    try {
      orderId = await generateEnterpriseOrderId(db, now);
    } catch (error) {
      console.error('[Order ID Allocation] Customer order stopped:', error);
      return res.status(503).json({ error: 'ORDER_ID_ALLOCATION_UNAVAILABLE', message: 'Order creation is temporarily unavailable. Please retry shortly.' });
    }
    const activeItems = (items || []).filter((it: any) => !it.isRejected && it.status !== 'rejected');
    const computedTotalQty = activeItems.reduce((acc: number, it: any) => acc + (Number(it.quantity) || 1), 0);

    const timelineVal = deliveryTimeline !== undefined ? Number(deliveryTimeline) : 4;
    const isEmergency = Boolean(emergencyProduction);
    const orderDueDate = new Date(now.getTime() + timelineVal * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

    const newOrder: OrderRecord = {
      id: orderId,
      masterOrderId: orderId,
      customerId: customer.id,
      customerName: customer.fullName,
      customerShopName: customer.shopName,
      customerMobile: customer.mobile,
      customerCity: customer.city,
      salesRepId: assignedRep.id,
      salesRepName: assignedRep.name,
      salesRepMobile: assignedRep.mobile,
      referenceId: assignedRep.mobile,
      items,
      totalQuantity: totalQuantity || `${computedTotalQty || items.length} Units`,
      totalOrderedQty: computedTotalQty,
      totalDeliverableQty: computedTotalQty,
      acceptedQuantity: computedTotalQty,
      readyStockQty: 0,
      toManufactureQty: computedTotalQty,
      orderStatus: 'pending',
      date: dateStr,
      time: timeStr,
      notes: finalInstructions,
      shareInstructions: finalInstructions,
      billingStatus: 'NOT_TRIGGERED',
      createdAt: now.toISOString(),
      approvalPendingStatus: 'NONE',
      deliveryTimeline: timelineVal,
      emergencyProduction: isEmergency,
      dueDate: orderDueDate,
      orderAuditTrail: [],
      stockJvRecords: [],
      holdHistory: []
    };

    appendWorkflowInstruction(newOrder, finalInstructions, 'ORDER_CREATION', 'Order / delivery instructions', customer.fullName, 'CUSTOMER');
    appendOrderAudit(
      newOrder,
      'ORDER_PLACED',
      'Order Placed by Customer',
      `Order placed by ${customer.shopName} (${customer.fullName}) and routed to Sales Rep ${assignedRep.name}${finalInstructions ? ` | Instructions: ${finalInstructions}` : ''}`,
      customer.fullName,
      'CUSTOMER',
      { customerShopName: customer.shopName, totalQuantity: newOrder.totalQuantity, itemsCount: items.length, shareInstructions: finalInstructions }
    );

    if (!db.orders) db.orders = [];
    db.orders.unshift(newOrder);
    addUserNotification(db, assignedRep.id, 'SALES_REPRESENTATIVE', 'New customer order', `Order #${orderId} from ${customer.shopName || customer.fullName} is ready for review.`, { masterOrderId: orderId, customerShopName: customer.shopName, customerName: customer.fullName });
    for (const member of (db.members || []).filter((m: any) => m.status !== 'inactive' && m.role === 'FACTORY_MANAGER')) {
      addUserNotification(db, member.id, member.role, 'New incoming factory order', `Order #${orderId} from ${customer.shopName || customer.fullName} is awaiting factory routing.`, { masterOrderId: orderId, customerShopName: customer.shopName, customerName: customer.fullName });
    }
    for (const member of (db.members || []).filter((m: any) => m.status !== 'inactive' && String(m.role || '').toUpperCase() === 'SALES_HEAD')) {
      addUserNotification(db, String(member.id), member.role, 'New team order', `Order #${orderId} from ${customer.shopName || customer.fullName} was placed by your sales team.`, { masterOrderId: orderId, customerShopName: customer.shopName, customerName: customer.fullName });
    }
    addUserNotification(db, 'member-admin-1', 'MAIN_ADMIN', 'New customer order', `Order #${orderId} from ${customer.shopName || customer.fullName} was created.`, { masterOrderId: orderId, customerShopName: customer.shopName, customerName: customer.fullName });

    logAudit(db, customer.username, 'customer', 'ORDER_PLACED', `Order request ${newOrder.id} placed by ${customer.shopName} (${customer.fullName}) routed to ${assignedRep.name}`, getClientIp(req));
    saveDatabase(db);
    // Instant real-time sync of order to Hostinger MySQL

    // Format WhatsApp summary
    const itemDetails = items.map((it, idx) =>
      `${idx + 1}. *Model:* ${it.modelNumber} (${it.productName}) | *Qty:* ${it.quantity}${it.variant ? ` | *Spec:* ${it.variant}` : ''}`
    ).join('\n');

    const waMsg = [
      `📦 *ORDER REQUEST - HOC LIGHTING & LACTO ENTERPRISE*`,
      `----------------------------------------`,
      `🏬 *Shop Name:* ${customer.shopName}`,
      `👤 *Customer:* ${customer.fullName}`,
      `📱 *Mobile:* ${customer.mobile}`,
      `📍 *Location:* ${customer.city}, ${customer.state}`,
      `🔖 *Assigned Rep:* ${assignedRep.name} (${assignedRep.mobile})`,
      `📅 *Date & Time:* ${newOrder.date} ${newOrder.time}`,
      `----------------------------------------`,
      `*ORDER ITEMS:*`,
      itemDetails,
      finalInstructions ? `\n📝 *Instructions:* ${finalInstructions}` : null,
      `----------------------------------------`,
      `Please confirm order dispatch and GST commercial invoice.`,
      `Thank you!`
    ].filter(Boolean).join('\n');

    const whatsappUrl = `https://wa.me/${assignedRep.whatsappNumber}?text=${encodeURIComponent(waMsg)}`;

    return res.status(201).json({
      success: true,
      order: newOrder,
      whatsappUrl,
      message: `Order request placed and assigned to ${assignedRep.name} (${assignedRep.mobile}).`
    });
  });

  // F16 — explicit optional ownership; never suppress role-wide alerts.
  // Return only an assignment-safe directory, never member credentials.
  router.get('/orders/assignable-members', requireRoles('FACTORY_MANAGER', 'PRODUCTION_TEAM'), (req: Request, res: Response) => {
    const db = ensureCrmDataInitialized(getDatabase());
    const authRole = normalizeRole((req as any).user?.role);
    const allowed = authRole === 'PRODUCTION_TEAM'
      ? ['STORE_KEEPER_WAREHOUSE']
      : ['PRODUCTION_TEAM', 'STORE_KEEPER_WAREHOUSE', 'FACTORY_MANAGER', 'ACCOUNTING'];
    return res.json((db.members || [])
      .filter((m: any) => m.status !== 'inactive' && allowed.includes(String(m.role || '').toUpperCase()))
      .map((m: any) => ({ id: m.id, name: m.name, role: m.role })));
  });

  router.post('/orders/:id/assign-responsible', requireRoles('FACTORY_MANAGER'), (req: Request, res: Response) => {
    const db = ensureCrmDataInitialized(getDatabase());
    const order = (db.orders || []).find(o => o.id === req.params.id || o.masterOrderId === req.params.id);
    if (!order) return res.status(404).json({ error: 'Order not found.' });
    const targetId = String(req.body?.memberId || '').trim();
    const member = targetId ? (db.members || []).find((m: any) =>
      String(m.id) === targetId && m.status !== 'inactive' &&
      ['PRODUCTION_TEAM', 'STORE_KEEPER_WAREHOUSE', 'FACTORY_MANAGER', 'ACCOUNTING'].includes(m.role)) : null;
    if (targetId && !member) return res.status(400).json({ error: 'Select an active operational staff member.' });
    if (member && order.factoryDivision === 'RAW_MATERIAL' && member.role === 'PRODUCTION_TEAM') {
      return res.status(400).json({ error: 'Production Team cannot be assigned a Raw Material / SKD task.' });
    }
    if (member && order.factoryDivision === 'PRODUCTION_LINE' && member.role === 'STORE_KEEPER_WAREHOUSE') {
      return res.status(400).json({ error: 'Store Keeper cannot be assigned a Production Line task.' });
    }
    if (String(order.responsibleMemberId || '') === targetId) return res.json({ success: true, order, unchanged: true });
    
    if (!checkAndBumpOrderVersionRequest(req, res, db, order)) return;
    const oldName = order.responsibleMemberName || 'unassigned';
    order.responsibleMemberId = member ? String(member.id) : undefined;
    order.responsibleMemberName = member ? String(member.name) : undefined;
    order.responsibleDepartment = member ? String(member.role) : undefined;
    const actor = String((req as any).user?.name || 'Factory Head');
    const id = order.masterOrderId || order.id;
    appendOrderAudit(order, 'RESPONSIBILITY_ASSIGNED', 'Responsible Staff Updated',
      `Responsible staff changed from ${oldName} to ${member?.name || 'unassigned'} by ${actor}.`, actor, 'FACTORY_MANAGER');
    if (member) addUserNotification(db, String(member.id), member.role,
      'You are responsible for an order', `You were assigned to Order #${id} by ${actor}. Existing department alerts remain active.`,
      { type: 'order', masterOrderId: id });
    saveDatabase(db);
    return res.json({ success: true, order });
  });

  // F17 — separate reversible archive. Existing DELETE/tombstones unchanged.
  router.get('/orders/archived', requireRoles('MAIN_ADMIN'), (req: Request, res: Response) => {
    const db = ensureCrmDataInitialized(getDatabase());
    return res.json((db.orders || []).filter(o => Boolean(o.archivedAt)));
  });
  router.post('/orders/:id/archive', requireRoles('MAIN_ADMIN'), (req: Request, res: Response) => {
    const db = ensureCrmDataInitialized(getDatabase());
    const order = (db.orders || []).find(o => o.id === req.params.id || o.masterOrderId === req.params.id);
    if (!order) return res.status(404).json({ error: 'Order not found.' });
    if (order.archivedAt) return res.json({ success: true, order, unchanged: true });
    if (!isTerminalCancelledOrder(order) && order.orderStatus !== 'completed' && order.factoryStage !== 'completed') {
      return res.status(409).json({ error: 'Only completed or cancelled orders may be archived.' });
    }
    if (!checkAndBumpOrderVersionRequest(req, res, db, order)) return;
    const actor = String((req as any).user?.name || 'Main Admin');
    order.archivedAt = new Date().toISOString();
    order.archivedBy = actor;
    order.archiveReason = String(req.body?.reason || '').trim().slice(0, 500) || 'Non-destructive administrative archive';
    appendOrderAudit(order, 'ORDER_ARCHIVED', 'Order Archived (Retained)', order.archiveReason, actor, 'MAIN_ADMIN');
    logAudit(db, actor, 'super_admin', 'ADMIN_ACTION', `Archived Order #${order.id} without deleting financial records`, getClientIp(req));
    saveDatabase(db);
    return res.json({ success: true, order });
  });
  router.post('/orders/:id/restore', requireRoles('MAIN_ADMIN'), (req: Request, res: Response) => {
    const db = ensureCrmDataInitialized(getDatabase());
    const order = (db.orders || []).find(o => o.id === req.params.id || o.masterOrderId === req.params.id);
    if (!order) return res.status(404).json({ error: 'Order not found.' });
    if (!order.archivedAt) return res.json({ success: true, order, unchanged: true });
    if (!checkAndBumpOrderVersionRequest(req, res, db, order)) return;
    const actor = String((req as any).user?.name || 'Main Admin');
    order.archivedAt = undefined;
    order.archivedBy = undefined;
    order.archiveReason = undefined;
    appendOrderAudit(order, 'ORDER_RESTORED', 'Order Restored from Archive', 'Order restored to standard dashboard lists.', actor, 'MAIN_ADMIN');
    logAudit(db, actor, 'super_admin', 'ADMIN_ACTION', `Restored Order #${order.id} from archive`, getClientIp(req));
    saveDatabase(db);
    return res.json({ success: true, order });
  });

  // Read-only Company Running Orders endpoint for Sales Representatives, Sales Head, and Staff
  // Stock Planning Reference: Strips private customer info, passwords, phones, balances, and billing documents
  router.get(
    '/company-running-orders',
    requireRoles('SALES_REPRESENTATIVE', 'SALES_HEAD', 'FACTORY_MANAGER', 'PRODUCTION_TEAM', 'STORE_KEEPER_WAREHOUSE', 'ACCOUNTING'),
    (req: Request, res: Response) => {
      const db = ensureCrmDataInitialized(getDatabase());

      const hours = Number(req.query.completedHours || 0);
      if (![0, 12, 24, 168].includes(hours)) {
        return res.status(400).json({ error: 'Invalid completed order window.' });
      }
      const now = Date.now();
      const recentCompleted: typeof db.orders = [];
      const activeRunningOrders = (db.orders || []).filter((o: any) => {
        if (o.archivedAt || o.isArchived) return false;

        const isCancelled =
          String(o.orderStatus || '').toLowerCase() === 'cancelled' ||
          String(o.status || '').toLowerCase() === 'cancelled' ||
          String(o.cancellationStatus || '').toUpperCase() === 'APPROVED';
        if (isCancelled) return false;

        const isRejected =
          String(o.orderStatus || '').toLowerCase() === 'rejected' ||
          String(o.status || '').toLowerCase() === 'rejected' ||
          Boolean(o.isRejected);
        if (isRejected) return false;

        const statuses = [o.factoryStage, o.orderStatus, o.status].map(value => String(value || '').toLowerCase());
        const completed = statuses.includes('completed') || o.isCompleted ||
          (statuses.includes('delivered') && statuses.includes('dispatched')) ||
          (o.isBilled && o.isDispatched && (o.isDelivered || statuses.includes('delivered')));
        if (!completed) return true;
        const finishedAt = Date.parse(o.completedAt || o.completionDate || o.deliveredAt || o.dispatchedAt || '');
        if (hours && finishedAt >= now - hours * 3600000 && finishedAt <= now) recentCompleted.push(o);
        return false;
      });

      // Track consolidated model demand across running orders (grouped by model & exact specifications)
      const modelMap = new Map<string, {
        modelNumber: string;
        productName: string;
        supplyType: string;
        wattage: string;
        cct: string;
        bodyColor: string;
        reflectorColor: string;
        variant: string;
        unit: string;
        totalRunningQty: number;
        readyStockQty: number;
        toManufactureQty: number;
        orderIds: Set<string>;
        stageCounts: Record<string, number>;
        variants: Set<string>;
      }>();

      const projectOrder = (o: any, completed: boolean) => {
        const orderId = String(o.id || '');
        const masterOrderId = String(o.masterOrderId || o.id || '');
        const stage = completed ? 'completed' : String(o.factoryStage || o.orderStatus || 'new_order');
        const salesRepName = String(o.salesRepName || o.createdByName || o.salesPerson || 'Sales Team');

        const activeItems = (o.items || []).filter((it: any) => !it.isRejected && it.status !== 'rejected' && !it.rejected);
        const totalRunningQty = activeItems.reduce((acc: number, it: any) => acc + (Number(it.quantity) || 0), 0);

        // Map items safely without exposing customer private info
        const sanitizedItems = (o.items || []).map((it: any, idx: number) => {
          const isRej = Boolean(it.isRejected || it.status === 'rejected' || it.rejected);
          const modelNum = String(it.modelNumber || 'HOC-CUSTOM').trim();
          const prodName = String(it.productName || it.name || 'Factory Item').trim();
          const qty = Number(it.quantity) || 0;
          const unit = String(it.unit || 'PCS').trim();
          const variant = String(it.variant || it.description || '').trim();
          const supplyType = String(it.supplyType || it.itemType || 'Finish').trim();
          const wattage = String(it.wattage || '').trim();
          const cct = String(it.cct || '').trim();
          const bodyColor = String(it.bodyColor || '').trim();
          const reflectorColor = String(it.reflectorColor || '').trim();

          // Aggregate into modelMap if active (grouped by exact model AND specifications)
          if (!isRej) {
            const mapKey = [
              modelNum.toUpperCase(),
              prodName.toUpperCase(),
              supplyType.toUpperCase(),
              wattage.toUpperCase(),
              cct.toUpperCase(),
              bodyColor.toUpperCase(),
              reflectorColor.toUpperCase(),
              variant.toUpperCase(),
              unit.toUpperCase()
            ].join('::');

            if (!modelMap.has(mapKey)) {
              modelMap.set(mapKey, {
                modelNumber: modelNum,
                productName: prodName,
                supplyType,
                wattage,
                cct,
                bodyColor,
                reflectorColor,
                variant,
                unit,
                totalRunningQty: 0,
                readyStockQty: 0,
                toManufactureQty: 0,
                orderIds: new Set<string>(),
                stageCounts: {},
                variants: new Set<string>()
              });
            }
            const m = modelMap.get(mapKey)!;
            m.totalRunningQty += qty;
            m.readyStockQty += Number(it.readyStockQty || 0);
            m.toManufactureQty += Number(it.toManufactureQty || Math.max(0, qty - Number(it.readyStockQty || 0)));
            m.orderIds.add(orderId);
            m.stageCounts[stage] = (m.stageCounts[stage] || 0) + qty;
            if (variant) m.variants.add(variant);
          }

          return {
            id: it.id || `item-${orderId}-${idx + 1}`,
            seq: idx + 1,
            modelNumber: modelNum,
            productName: prodName,
            variant: variant,
            supplyType: supplyType,
            quantity: qty,
            unit: unit,
            // Quoted reference price: ONLY when explicitly recorded
            quotedPrice: it.quotedPrice !== undefined && String(it.quotedPrice).trim() !== '' ? String(it.quotedPrice).trim() : undefined,
            wattage: wattage,
            shape: it.shape,
            bodyColor: bodyColor,
            reflectorColor: reflectorColor,
            cct: cct,
            driverType: it.driverType,
            isRejected: isRej,
            readyStockQty: it.readyStockQty,
            toManufactureQty: it.toManufactureQty
          };
        });

        return {
          id: orderId,
          masterOrderId: masterOrderId,
          factoryStage: stage,
          orderStatus: o.orderStatus || 'in_progress',
          salesRepName: salesRepName,
          salesRepId: o.salesRepId,
          createdAt: o.createdAt || o.date,
          date: o.date,
          dueDate: o.dueDate || '',
          deliveryTimeline: o.deliveryTimeline,
          emergencyProduction: Boolean(o.emergencyProduction),
          totalRunningQty: totalRunningQty || Number(o.totalOrderedQty) || 0,
          customerId: o.customerId || undefined,
          customerShopName: o.customerShopName || o.shopName || undefined,
          customerCity: o.customerCity || o.city || undefined,
          items: sanitizedItems
        };
      };
      const runningOrders = activeRunningOrders.map(order => projectOrder(order, false));
      const distinctModelsCount = modelMap.size;
      const totalRunningUnits = Array.from(modelMap.values()).reduce((sum, model) => sum + model.totalRunningQty, 0);
      const completedOrders = recentCompleted.map(order => projectOrder(order, true));

      // Convert modelMap to list
      const consolidatedModels = Array.from(modelMap.values()).map(m => ({
        modelNumber: m.modelNumber,
        productName: m.productName,
        supplyType: m.supplyType,
        wattage: m.wattage,
        cct: m.cct,
        bodyColor: m.bodyColor,
        reflectorColor: m.reflectorColor,
        variant: m.variant,
        unit: m.unit,
        totalRunningQty: m.totalRunningQty,
        readyStockQty: m.readyStockQty,
        toManufactureQty: m.toManufactureQty,
        orderCount: m.orderIds.size,
        stageCounts: m.stageCounts,
        variants: Array.from(m.variants)
      })).sort((a, b) => b.totalRunningQty - a.totalRunningQty);



      return res.json({
        success: true,
        modelFinishes: (db.products || []).filter(product => product.modelNumber).map(product => ({
          model: product.modelNumber,
          colors: [product.bodyColor, product.reflectorColor, ...(product.availableBodyColors || []),
            ...(product.availableReflectorColors || []), ...(product.variants || []).map(variant => variant.color)]
            .filter((color): color is string => typeof color === 'string' && Boolean(color.trim()))
        })),
        totalRunningOrders: runningOrders.length,
        totalRunningUnits,
        distinctModelsCount,
        completedOrders,
        runningOrders,
        consolidatedModels
      });
    }
  );

  // Get Orders
  router.get('/orders', async (req: Request, res: Response) => {
    const authUser = (req as any).user;
    if (!authUser) {
      return res.status(401).json({ error: 'Authentication required. Please log in.' });
    }

    const authRole = normalizeRole(authUser.role);
    const db = ensureCrmDataInitialized(getDatabase());
    const { salesRepId, customerId } = req.query;

    const orderWindowMode = String(req.query.window || '').toLowerCase();
    const monthlyScope = String(req.query.scope || 'all').toLowerCase();
    const orderQuery = String(req.query.q || '').trim().toLowerCase();
    const summaryLoader = ordersReadAdapter ? ordersReadAdapter.loadMonthlySummary
      : isOrdersSqlCutoverEnabled() ? loadMonthlyOrderSummaryRows : undefined;
    const isAdmin = authRole === 'MAIN_ADMIN' || authRole === 'ADMIN';
    const summary = summaryLoader && orderWindowMode === 'monthly-summary' && !orderQuery && !salesRepId && !customerId
      && (((isAdmin || authRole === 'ACCOUNTING') && monthlyScope === 'accounting')
        || ((isAdmin || authRole === 'STORE_KEEPER_WAREHOUSE') && monthlyScope === 'store'))
      ? await summaryLoader(monthlyScope) : null;
    // Duplicate legacy cancellation requests can change this flag during the
    // full read's approval reconciliation. Use that path for ambiguous rows.
    const projected = summary && !summary.orders.some(order =>
      isOrderCancelled(order) && !isOrderCancelled({ ...order, approvalPendingStatus: undefined }))
      ? summary : null;
    let scopedOrders: any[] | null = null;
    if (projected) {
      scopedOrders = projected.orders;
      res.setHeader('Server-Timing', Object.entries(projected.timing)
        .map(([phase, duration]) => `orders-${phase};dur=${duration.toFixed(1)}`).join(', '));
    } else if (authRole === 'CUSTOMER') {
      scopedOrders = await loadOrdersForCustomer(String(authUser.userId || ''));
    } else if (authRole === 'SALES_REPRESENTATIVE') {
      const rep = db.salesReps.find((r: any) =>
        r.id === authUser.userId ||
        (authUser.identifier && (r.id === authUser.identifier || r.employeeId === authUser.identifier || r.mobile === authUser.identifier))
      );
      const repMobile = rep ? normalizeMobile(rep.mobile) : '';
      const repId = String(rep?.id || authUser.userId || '');
      const repIds = salesScopeIds(db, authUser);
      if (repId) repIds.add(repId);
      const assignedCustomerIds = (db.customers || [])
        .filter((customer: any) =>
          customer.assignedSalesRepId === repId ||
          Boolean(repMobile && normalizeMobile(String(customer.referenceId || '')) === repMobile)
        )
        .map((customer: any) => String(customer.id || '').trim())
        .filter(Boolean);
      scopedOrders = await loadOrdersForSalesScope({
        salesRepIds: Array.from(repIds),
        customerIds: assignedCustomerIds,
        referenceMobiles: repMobile ? [repMobile] : []
      });
    } else if (authRole === 'SALES_HEAD') {
      scopedOrders = await loadOrdersForSalesScope({
        salesRepIds: Array.from(salesScopeIds(db, authUser))
      });
    } else {
      // Staff operations dashboards read the order domain directly after cutover.
      scopedOrders = await (ordersReadAdapter?.loadAllOrders || loadOrdersFromRelational)();
    }
    if (isOrdersSqlCutoverRequested() && scopedOrders === null) {
      return res.status(503).json({ error: 'Orders SQL read failed; refusing to serve a stale snapshot fallback.' });
    }
    if (!projected && !['CUSTOMER', 'SALES_REPRESENTATIVE', 'SALES_HEAD'].includes(authRole)) {
      // Normalize legacy approvals on an isolated read copy. The response must
      // not turn GET /orders into an Orders SQL write with a stale row version.
      const repairDb = {
        ...db,
        orders: JSON.parse(JSON.stringify(scopedOrders ?? db.orders ?? [])),
        approvalRequests: JSON.parse(JSON.stringify(db.approvalRequests || [])),
        orderRequests: JSON.parse(JSON.stringify(db.orderRequests || []))
      };
      let repairedApprovalState = false;
      for (const order of repairDb.orders || []) {
        const cancelled = String(order.orderStatus || '').toLowerCase() === 'cancelled' ||
          String(order.cancellationStatus || '').toUpperCase() === 'APPROVED';
        if (!cancelled) continue;
        const resolvedAt = order.updatedAt || order.createdAt || new Date().toISOString();
        for (const request of order.approvalHistory || []) {
          if (request.type === 'CANCEL' && request.status === 'PENDING') {
            request.status = 'APPROVED';
            request.adminDecisionAt = request.adminDecisionAt || resolvedAt;
            request.adminDecisionBy = request.adminDecisionBy || 'Admin';
            repairedApprovalState = true;
          }
        }
        if (order.pendingApproval?.type === 'CANCEL' && order.pendingApproval.status === 'PENDING') {
          order.pendingApproval.status = 'APPROVED';
          order.pendingApproval.adminDecisionAt = order.pendingApproval.adminDecisionAt || resolvedAt;
          order.pendingApproval.adminDecisionBy = order.pendingApproval.adminDecisionBy || 'Admin';
          order.pendingApproval = undefined;
          repairedApprovalState = true;
        }
        for (const request of repairDb.approvalRequests || []) {
          if ((request.orderId === order.id || request.masterOrderId === order.masterOrderId) && request.type === 'CANCEL' && request.status === 'PENDING') {
            request.status = 'APPROVED';
            request.adminDecisionAt = request.adminDecisionAt || resolvedAt;
            request.adminDecisionBy = request.adminDecisionBy || 'Admin';
            repairedApprovalState = true;
          }
        }
      }
      // Consolidate duplicate pending requests already stored by older clients.
      // Collapse same-order duplicate approved cancellation history after the order is terminal.
      for (const order of repairDb.orders || []) {
        if (deduplicatePendingCancellationRequests(repairDb, order)) repairedApprovalState = true;
        if (deduplicatePendingOrderRequests(repairDb, order)) repairedApprovalState = true;
        if (deduplicatePendingApprovalRequests(repairDb, order)) repairedApprovalState = true;

        const isCancelled = String(order.orderStatus || '').toLowerCase() === 'cancelled' ||
          String(order.cancellationStatus || '').toUpperCase() === 'APPROVED';
        if (!isCancelled) continue;

        const orderKey = order.masterOrderId || order.id;
        const approvedGateDuplicates = [
          ...(order.approvalHistory || []),
          ...(repairDb.approvalRequests || []).filter((request: any) =>
            (request.orderId === order.id || request.masterOrderId === orderKey) &&
            isCancellationType(request.type) && request.status === 'APPROVED'
          )
        ];
        const gateCopies = uniqueRequestsById(approvedGateDuplicates)
          .sort((a: any, b: any) =>
            requestCreatedAt(a, 'requestedAt') - requestCreatedAt(b, 'requestedAt') ||
            String(a.id).localeCompare(String(b.id))
          );
        const duplicateGateIds = new Set(gateCopies.slice(1).map((request: any) => request.id));
        if (duplicateGateIds.size) {
          const beforeHistory = (order.approvalHistory || []).length;
          const beforeGlobal = (repairDb.approvalRequests || []).length;
          order.approvalHistory = (order.approvalHistory || []).filter((request: any) =>
            !(isCancellationType(request.type) && request.status === 'APPROVED' && duplicateGateIds.has(request.id))
          );
          repairDb.approvalRequests = (repairDb.approvalRequests || []).filter((request: any) =>
            !((request.orderId === order.id || request.masterOrderId === orderKey) &&
              isCancellationType(request.type) && request.status === 'APPROVED' && duplicateGateIds.has(request.id))
          );
          repairedApprovalState ||= beforeHistory !== order.approvalHistory.length || beforeGlobal !== repairDb.approvalRequests.length;
        }

        const approvedRequestDuplicates = [
          ...(order.modificationRequests || []),
          ...(repairDb.orderRequests || []).filter((request: any) =>
            String(request.masterOrderId || request.orderId || '') === String(orderKey) &&
            isCancellationType(request.requestType) && request.status === 'APPROVED'
          )
        ];
        const requestCopies = uniqueRequestsById(approvedRequestDuplicates)
          .sort((a: any, b: any) =>
            requestCreatedAt(a, 'createdAt') - requestCreatedAt(b, 'createdAt') ||
            String(a.id).localeCompare(String(b.id))
          );
        const duplicateRequestIds = new Set(requestCopies.slice(1).map((request: any) => request.id));
        if (duplicateRequestIds.size) {
          const beforeHistory = (order.modificationRequests || []).length;
          const beforeGlobal = (repairDb.orderRequests || []).length;
          order.modificationRequests = (order.modificationRequests || []).filter((request: any) =>
            !(isCancellationType(request.requestType) &&
              request.status === 'APPROVED' && duplicateRequestIds.has(request.id))
          );
          repairDb.orderRequests = (repairDb.orderRequests || []).filter((request: any) =>
            !(String(request.masterOrderId || request.orderId || '') === String(orderKey) &&
              isCancellationType(request.requestType) &&
              request.status === 'APPROVED' && duplicateRequestIds.has(request.id))
          );
          repairedApprovalState ||= beforeHistory !== order.modificationRequests.length || beforeGlobal !== repairDb.orderRequests.length;
        }
      }
      if (repairedApprovalState) {
        if (!isOrdersSqlCutoverEnabled()) saveDatabase(repairDb);
        scopedOrders = repairDb.orders;
      }
    }

    let filtered = [...(scopedOrders ?? (db.orders || []))];
    if (authRole === 'CUSTOMER') {
      // Archived orders remain visible in a customer's own history.
      filtered = filtered.filter(o => o.customerId === authUser.userId);
    } else if (authRole === 'SALES_REPRESENTATIVE') {
      const rep = db.salesReps.find((r: any) => r.id === authUser.userId || (authUser.identifier && (r.id === authUser.identifier || r.employeeId === authUser.identifier || r.mobile === authUser.identifier)));
      const repMobile = rep ? normalizeMobile(rep.mobile) : '';
      const repId = rep?.id || authUser.userId;
      filtered = filtered.filter(o =>
        o.salesRepId === repId ||
        (repMobile && o.referenceId && normalizeMobile(o.referenceId) === repMobile) ||
        (db.customers || []).some((c: any) => c.id === o.customerId && (c.assignedSalesRepId === repId || (repMobile && normalizeMobile(c.referenceId) === repMobile)))
      );
      filtered = filtered.filter(o => !o.archivedAt);
    } else {
      // Archives are hidden from active staff queues; Admin can view/restore
      // them through /orders/archived. Old orders without this field unchanged.
      filtered = filtered.filter(o => !o.archivedAt);
    }

    if (authRole === 'SALES_HEAD') filtered = filtered.filter(o => canAccessSalesRecord(db, authUser, o, ['salesRepId']));

    // Keep Production Line ownership separate from the Store Keeper receiving its material request.
    // Legacy requests without a recipient stay visible to all Store Keepers for safe recovery.
    if (['PRODUCTION_TEAM', 'STORE_KEEPER_WAREHOUSE'].includes(authRole)) {
      const member = resolveMemberForAuthenticatedUser(db, authUser);
      const memberId = String(member?.id || authUser.userId || '');
      if (memberId && authRole === 'PRODUCTION_TEAM') {
        filtered = filtered.filter((order: any) =>
          !order.responsibleMemberId || String(order.responsibleMemberId) === memberId
        );
      } else if (memberId && authRole === 'STORE_KEEPER_WAREHOUSE') {
        filtered = filtered.filter((order: any) => {
          const isProductionMaterialRequest = (order.factoryDivision === 'PRODUCTION_LINE' || order.orderSource === 'PRODUCTION') &&
            ['material_requested', 'material_issued'].includes(String(order.factoryStage || '').toLowerCase());
          if (isProductionMaterialRequest) {
            const assignedStoreKeeperId = String(order.materialStoreKeeperId || '');
            return !assignedStoreKeeperId || assignedStoreKeeperId === memberId;
          }
          return !order.responsibleMemberId || String(order.responsibleMemberId) === memberId;
        });
      }
    }

    if (salesRepId) {
      const rep = db.salesReps.find(r => r.id === salesRepId);
      const repMobile = rep ? normalizeMobile(rep.mobile) : '';
      filtered = filtered.filter(o =>
        o.salesRepId === salesRepId || 
        (repMobile && o.referenceId && normalizeMobile(o.referenceId) === repMobile)
      );
    }

    if (customerId) {
      filtered = filtered.filter(o => o.customerId === customerId);
    }

    // Keep global stage badges independent from any search text entered by the user.
    const allVisibleOrders = filtered;
    if (orderQuery) {
      const digits = orderQuery.replace(/\D/g, '');
      filtered = filtered.filter((order: any) => {
        const itemText = (order.items || []).map((item: any) => [item.description, item.productName, item.modelNumber, item.sku].join(' ')).join(' ');
        const haystack = [order.id, order.masterOrderId, order.orderNumber, order.customerName, order.customerShopName, order.companyName, order.customerPhone, order.customerMobile, order.salesRepName, order.status, order.orderStatus, order.factoryStage, order.invoiceNumber, itemText].join(' ').toLowerCase();
        const phone = String(order.customerPhone || order.customerMobile || '').replace(/\D/g, '');
        return haystack.includes(orderQuery) || Boolean(digits && phone.includes(digits));
      });
    }

    const matchesMonthlyScope = (order: any) => {
      if (monthlyScope === 'accounting') return isAccountingBillingHistory(order);
      if (monthlyScope === 'production') return isProductionLineOrder(order);
      if (monthlyScope !== 'store') return true;
      const division = String(order.factoryDivision || '').toUpperCase();
      const source = String(order.orderSource || '').toUpperCase();
      const stage = normalizeOrderStage(order.factoryStage);
      const materialStatus = String(order.materialStatus || '').toUpperCase();
      if (division === 'PRODUCTION_LINE' && Number(order.toManufactureQty) === 0 && Number(order.readyStockQty || 0) > 0) return false;
      return division === 'RAW_MATERIAL' || source === 'DIRECT_SKD' ||
        ['material_requested', 'material_issued'].includes(stage) ||
        ['REQUESTED', 'PARTIAL_ISSUED', 'PARTIALLY_ISSUED', 'FULL_ISSUED', 'ISSUED'].includes(materialStatus) ||
        Boolean(order.materialAcceptedByFactory || order.storeCompleted);
    };
    if (orderWindowMode === 'monthly-summary') {
      const canViewAccountingData = hasOrderAccountingDataPermission(db, authUser);
      const monthlyCounts = new Map<string, { month: string; count: number; billedAmount: number; completedCount: number }>();
      for (const order of (filtered as any[]).filter(matchesMonthlyScope)) {
        const month = getYearMonth(order);
        if (!month) continue;
        const summary = monthlyCounts.get(month) || { month, count: 0, billedAmount: 0, completedCount: 0 };
        summary.count += 1;
        const billedAmount = Number(order.invoiceAmount || order.finalInvoiceAmount || order.billedAmount) || 0;
        const partsAmount = Array.isArray(order.deliveryParts)
          ? order.deliveryParts.reduce((sum: number, part: any) => sum + (Number(part.invoiceAmount) || 0), 0)
          : 0;
        summary.billedAmount += billedAmount || partsAmount;
        const status = String(order.orderStatus || '').toLowerCase();
        const factoryStage = String(order.factoryStage || '').toLowerCase();
        if ((status === 'completed' || status === 'confirmed' || factoryStage === 'completed') && !isOrderCancelled(order)) summary.completedCount += 1;
        monthlyCounts.set(month, summary);
      }
      const months = [...monthlyCounts.values()].sort((left, right) => right.month.localeCompare(left.month));
      return res.json({
        months: canViewAccountingData ? months : months.map(({ billedAmount, ...summary }) => summary),
        ...(monthlyScope === 'all' ? { orderCount: filtered.length } : {})
      });
    }
    if (orderWindowMode === 'monthly-report') {
      const month = String(req.query.month || '').trim();
      if (!/^\d{4}-(?:0[1-9]|1[0-2])$/.test(month)) return res.status(400).json({ error: 'A valid YYYY-MM month is required.' });
      const matchingOrders = (filtered as any[])
        .filter(order => matchesMonthlyScope(order))
        .filter(order => getYearMonth(order) === month)
        .slice()
        .sort((left, right) => {
          const leftRaw = left.createdAt || left.createdDate || left.date || '';
          const rightRaw = right.createdAt || right.createdDate || right.date || '';
          const leftTime = Date.parse(String(leftRaw));
          const rightTime = Date.parse(String(rightRaw));
          if (Number.isFinite(leftTime) && Number.isFinite(rightTime)) return rightTime - leftTime;
          return String(rightRaw).localeCompare(String(leftRaw));
        });
      const pageSize = Math.max(1, Math.min(50, Number(req.query.limit) || 50));
      const rawCursor = Number(req.query.cursor || 0);
      const offset = Number.isFinite(rawCursor) && rawCursor > 0 ? Math.floor(rawCursor) : 0;
      const page = matchingOrders.slice(offset, offset + pageSize);
      const visible = page.map((order: any) => authRole === 'CUSTOMER'
        ? projectOrderListSummary(sanitizeCustomerOrderNestedFinancials(order))
        : {
            ...projectOrderListSummary(
              presentStaffOrder(db, authUser, order, authRole),
              hasOrderHistoryTimelinePermission(db, authUser) ||
                ['ACCOUNTING', 'FACTORY_MANAGER', 'PRODUCTION_TEAM', 'STORE_KEEPER_WAREHOUSE'].includes(authRole),
              ['SALES_REPRESENTATIVE', 'SALES_HEAD', 'ACCOUNTING', 'MAIN_ADMIN', 'ADMIN'].includes(authRole)
            ),
            stagePhotoPreview: buildStagePhotoPreview(order)
          });
      const hasMore = offset + page.length < matchingOrders.length;
      return res.json({ records: visible, totalMatches: matchingOrders.length, hasMore, nextCursor: hasMore ? String(offset + page.length) : null });
    }
    if (authRole !== 'CUSTOMER') {
      filtered = filtered.map((order: any) => {
        if (!order.inquiryId || (order.sourceInquiryTimeline && order.sourceInquiryPiHistory)) return order;
        const inquiry = (db.enquiries || []).find((entry: any) => entry.id === order.inquiryId || entry.wonOrderId === order.id);
        if (!inquiry) return order;
        const sourceTimeline = Array.isArray(inquiry.timelineEvents) ? [...inquiry.timelineEvents] : [];
        if (!sourceTimeline.length) {
          if (inquiry.createdAt) sourceTimeline.push({
            id: `legacy-inquiry-created-${inquiry.id}`,
            stage: 'INQUIRY_CREATED',
            title: 'Inquiry created (legacy record)',
            description: 'Original inquiry stage events were not retained in this legacy record.',
            timestamp: inquiry.createdAt,
            actorName: inquiry.createdByName || 'Not recorded',
            actorRole: inquiry.createdByRole || 'INQUIRY'
          });
          const piHistory = getInquiryPiHistory(inquiry);
          piHistory.forEach((pi: any) => sourceTimeline.push({
            id: `legacy-inquiry-pi-${pi.id}`,
            stage: 'INQUIRY_PI_GENERATED',
            title: 'Inquiry Estimate PI issued (legacy record)',
            description: pi.fileName || 'Estimate PI file',
            timestamp: pi.issuedAt || inquiry.createdAt || order.createdAt || '',
            actorName: pi.issuedBy || 'Not recorded',
            actorRole: 'ACCOUNTING'
          }));
          sourceTimeline.push({
            id: `legacy-inquiry-converted-${inquiry.id}`,
            stage: 'INQUIRY_CONVERTED_TO_ORDER',
            title: 'Inquiry converted to order (legacy record)',
            description: `Inquiry #${inquiry.id} linked to Order #${order.id}.`,
            timestamp: inquiry.convertedAt || order.createdAt || '',
            actorName: inquiry.convertedBy || 'Not recorded',
            actorRole: 'INQUIRY'
          });
        }
        return {
          ...order,
          sourceInquiryTimeline: sourceTimeline,
          sourceInquiryPiHistory: getInquiryPiHistory(inquiry),
          sourceInquiryItems: order.sourceInquiryItems || []
        };
      });
    }

    if (orderWindowMode === 'summary') {
      if (!['ACCOUNTING', 'MAIN_ADMIN', 'ADMIN', 'SUPER_ADMIN'].includes(authRole)) {
        return res.status(403).json({ error: 'Accounting summary access required.' });
      }
      const selectedMonth = String(req.query.month || 'ALL');
      const monthOrders = allVisibleOrders.filter((order: any) => isItemInSelectedMonth(order, selectedMonth));
      // Active queue work never expires at month-end: keep pending pipeline counts global.
      const pendingOrders = allVisibleOrders;
      const orderPiPending = pendingOrders.filter(isAccountingOrderPiPending).length;
      const dispatchWithoutBill = pendingOrders.filter(isAccountingDispatchWithoutBill).length;
      const dispatchWithBill = pendingOrders.filter(order => isAccountingDispatchWithBillInMonth(order, selectedMonth)).length;
      const accountingOrderCounts = {
        orderPiPending,
        stockJvPending: pendingOrders.filter(isAccountingStockJournalPending).length,
        finishedStockChangePending: pendingOrders.filter(isAccountingFinishedStockChangePending).length,
        billingPending: pendingOrders.filter(isAccountingBillingPending).length,
        piRevisions: pendingOrders.filter(isAccountingOrderPiRevision).length,
        billingHistory: monthOrders.filter(isAccountingBillingHistory).length,
        billingTotalAmount: monthOrders
          .filter(isAccountingBillingHistory)
          .reduce((total: number, order: any) => total + (Number(order.invoiceAmount || order.finalInvoiceAmount || order.billedAmount || order.totalAmount) || 0), 0),
        dispatch: dispatchWithoutBill + dispatchWithBill,
        dispatchWithoutBill,
        dispatchWithBill
      };
      return res.json({ selectedMonth, orderCount: allVisibleOrders.length, accountingOrderCounts });
    }
    if (orderWindowMode === 'initial' || orderWindowMode === 'older') {
      const requestedOrderMonth = String(req.query.orderMonth || '');
      const orderMonth = /^\d{4}-(?:0[1-9]|1[0-2])$/.test(requestedOrderMonth) ? requestedOrderMonth : '';
      const statusCounts: Record<string, number> = {};
      const factoryOrderCounts = { total: allVisibleOrders.length, running: 0, completed: 0, cancelled: 0, rejected: 0 };
      for (const order of allVisibleOrders) {
        const bucket = classifyFactoryOrderTab(order);
        if (bucket !== 'running' && orderMonth && getYearMonth(order) !== orderMonth) continue;
        const status = String(order?.orderStatus || (order as any)?.status || order?.factoryStage || 'PENDING').toUpperCase();
        statusCounts[status] = (statusCounts[status] || 0) + 1;
        if (bucket === 'running') factoryOrderCounts.running++;
        else if (bucket === 'completed') factoryOrderCounts.completed++;
        else if (isOrderCancelled(order)) factoryOrderCounts.cancelled++;
        else factoryOrderCounts.rejected++;
      }
      const dashboardStageCounts: Record<string, number> = {};
      const incrementDashboardCount = (key: string, matches: boolean) => {
        if (matches) dashboardStageCounts[key] = (dashboardStageCounts[key] || 0) + 1;
      };
      for (const order of allVisibleOrders as any[]) {
        const cancelled = isOrderCancelled(order);
        const status = String(order?.orderStatus || order?.status || '').toLowerCase();
        const completed = cancelled || normalizeOrderStage(order.factoryStage) === 'completed' || status === 'completed';
        const rejected = status === 'rejected' || order.rejectionStatus === 'APPROVED' ||
          (Array.isArray(order.items) && order.items.length > 0 && order.items.every((item: any) => item.isRejected || item.status === 'rejected' || item.rejected));
        const terminal = completed || rejected || status === 'cancelled';
        const productionLine = isProductionLineOrder(order);
        const directSkd = order.factoryDivision === 'RAW_MATERIAL' || order.division === 'RAW_MATERIAL' || order.orderSource === 'DIRECT_SKD';

        incrementDashboardCount('factory_total', true);
        incrementDashboardCount('factory_new', !cancelled && (!(order.factoryDivision || order.division) || normalizeOrderStage(order.factoryStage) === 'new_order'));
        incrementDashboardCount('factory_running', Boolean(order.factoryDivision || order.division) && !cancelled && normalizeOrderStage(order.factoryStage) !== 'completed' && status !== 'completed' && status !== 'cancelled');
        incrementDashboardCount('factory_completed', completed);
        incrementDashboardCount('factory_production_total', !cancelled && productionLine);
        incrementDashboardCount('factory_skd_total', !cancelled && directSkd);
        if (productionLine && !terminal && order.factoryStage) {
          const stage = normalizeOrderStage(order.factoryStage);
          incrementDashboardCount(`factory_production_stage:${stage}`, true);
        }
        if (directSkd && !terminal) {
          const stage = String(order.factoryStage || '').toLowerCase();
          if (stage) incrementDashboardCount(`factory_skd_stage:${stage}`, true);
          incrementDashboardCount('factory_skd_store_issue', order.materialStatus === 'PENDING' || order.factoryStage === 'material_skd');
        }

        if (productionLine) {
          const stage = normalizeOrderStage(order.factoryStage);
          const productionStatus = normalizeOrderStage(order.productionStatus);
          const newQueue = !terminal && (stage === 'order_confirmed' || !stage || stage === 'new_order');
          const stockCheck = newQueue && !order.readyStockQty && !order.materialRequestedQty;
          incrementDashboardCount('production_total', true);
          incrementDashboardCount('production_new', newQueue);
          incrementDashboardCount('production_stock_check', stockCheck);
          incrementDashboardCount('production_material_requested', !terminal && stage === 'material_requested');
          incrementDashboardCount('production_material_issued', !terminal && (stage === 'material_issued' || (!stage && productionStatus === 'material_issued')));
          incrementDashboardCount('production_in_production', !terminal && (stage === 'in_production' || (!stage && productionStatus === 'started')));
          incrementDashboardCount('production_qc_inspection', !terminal && stage === 'qc_inspection');
          incrementDashboardCount('production_packing', !terminal && stage === 'packing');
          incrementDashboardCount('production_dispatch', !terminal && stage === 'dispatch');
          incrementDashboardCount('production_completed', cancelled || stage === 'completed' || status === 'completed');
        }

        const bypassedToQc = order.factoryDivision === 'PRODUCTION_LINE' && order.toManufactureQty === 0 && (Number(order.readyStockQty) || 0) > 0;
        const storeRelevant = !bypassedToQc && (
          order.factoryDivision === 'RAW_MATERIAL' ||
          order.orderSource === 'DIRECT_SKD' ||
          order.factoryStage === 'material_requested' ||
          order.factoryStage === 'material_issued' ||
          order.materialStatus === 'REQUESTED' ||
          order.materialStatus === 'PARTIAL_ISSUED' ||
          order.materialStatus === 'FULL_ISSUED' ||
          Boolean(order.materialAcceptedByFactory) ||
          Boolean(order.storeCompleted)
        );
        if (storeRelevant) {
          const storeDirectSkd = order.orderSource === 'DIRECT_SKD' || order.factoryDivision === 'RAW_MATERIAL';
          const storeCompleted = cancelled || (storeDirectSkd
            ? order.factoryStage === 'completed' || status === 'completed' || status === 'dispatched'
            : Boolean(order.materialAcceptedByFactory || order.storeCompleted || order.productionStatus === 'STARTED' ||
              order.productionStatus === 'COMPLETED' || ['in_production', 'qc_inspection', 'qc', 'packing', 'dispatch', 'completed'].includes(order.factoryStage) || status === 'completed'));
          const storeNew = !bypassedToQc && !storeCompleted && order.factoryStage !== 'packing' && order.factoryStage !== 'dispatch' &&
            (order.materialStatus === 'PENDING' || order.materialStatus === 'REQUESTED' || !order.materialStatus);
          const storeIssued = !storeCompleted && order.factoryStage !== 'packing' && order.factoryStage !== 'dispatch' &&
            (order.materialStatus === 'FULL_ISSUED' || order.materialStatus === 'PARTIAL_ISSUED' || order.factoryStage === 'material_issued');
          incrementDashboardCount('store_total', true);
          incrementDashboardCount('store_new', storeNew);
          incrementDashboardCount('store_issued', storeIssued);
          incrementDashboardCount('store_packing', !cancelled && storeDirectSkd && order.factoryStage === 'packing');
          incrementDashboardCount('store_dispatch', !cancelled && storeDirectSkd && order.factoryStage === 'dispatch');
          incrementDashboardCount('store_completed', storeCompleted);
        }
      }

      const factoryBucket = String(req.query.factoryBucket || '').toLowerCase();
      const windowPendingFirst = req.query.pendingFirst === '1';
      const accountingHistoryWindow = windowPendingFirst && req.query.month === orderMonth &&
        ['ACCOUNTING', 'MAIN_ADMIN', 'ADMIN', 'SUPER_ADMIN'].includes(authRole);
      const hasOutstandingAccountingAction = (order: any) =>
        isAccountingOrderPiPending(order) || isAccountingStockJournalPending(order) ||
        isAccountingFinishedStockChangePending(order) || isAccountingBillingPending(order);
      let windowOrders = filtered.filter((order: any) => {
        const bucket = classifyFactoryOrderTab(order);
        if (['running', 'completed', 'cancelled_rejected'].includes(factoryBucket) && factoryBucket !== bucket) return false;
        if (!orderMonth || getYearMonth(order) === orderMonth) return true;
        if (accountingHistoryWindow && !factoryBucket && req.query.piHistoryMonth === orderMonth
          && isAccountingOrderPiRevision(order) && hasOrderPiInMonth(order, orderMonth)) return true;
        if (accountingHistoryWindow && !factoryBucket && bucket !== 'cancelled_rejected') {
          if (isAccountingDispatchWithoutBill(order) || hasOutstandingAccountingAction(order)) return true;
          if (isAccountingDispatchWithBill(order)) return false;
        }
        return bucket === 'running';
      });
      const orderQuery = String(req.query.q || '').trim().toLowerCase();
      if (orderQuery) {
        const digits = orderQuery.replace(/\D/g, '');
        windowOrders = windowOrders.filter((order: any) => {
          const haystack = [
            order.id, order.masterOrderId, order.inquiryId, order.customerShopName, order.shopName,
            order.customerName, order.customerMobile, order.salesRepName, order.salesRepId,
            ...(order.items || []).flatMap((item: any) => [item.modelNumber, item.description, item.productName])
          ].join(' ').toLowerCase();
          const phone = String(order.customerMobile || '').replace(/\D/g, '');
          return haystack.includes(orderQuery) || Boolean(digits && phone.includes(digits));
        });
      }
      windowOrders.sort((a: any, b: any) =>
        (new Date(b.createdAt || b.updatedAt || 0).getTime() - new Date(a.createdAt || a.updatedAt || 0).getTime()) ||
        String(b.id).localeCompare(String(a.id))
      );
      const pageSize = Math.max(1, Math.min(50, Number(req.query.limit) || 50));
      const rawCursor = Number(req.query.cursor || 0);
      const offset = Number.isFinite(rawCursor) && rawCursor > 0 ? Math.floor(rawCursor) : 0;
      const stableCursor = decodeOrderListCursor(req.query.cursor);
      const loadAllRunning = factoryBucket === 'running';
      const pendingFirst = windowPendingFirst;
      let page: any[];
      let hasMore: boolean;
      let nextCursor: string | null;
      if (pendingFirst) {
        // Work queues must not hide old, still-actionable orders behind history pagination.
        // Keep all pending factory/accounting work in the first response, then page terminal history only.
        const pending: any[] = [];
        const history: any[] = [];
        for (const order of windowOrders as any[]) {
          const status = String(order?.orderStatus || order?.status || '').toLowerCase();
          const cancelled = isOrderCancelled(order);
          const rejected = status === 'rejected' || order.rejectionStatus === 'APPROVED' ||
            (Array.isArray(order.items) && order.items.length > 0 && order.items.every((item: any) => item.isRejected || item.status === 'rejected' || item.rejected));
          const completed = order.factoryStage === 'completed' || status === 'completed';
          const piPending = !cancelled && !rejected && isAccountingOrderPiPending(order);
          const stockPending = !cancelled && !rejected && isAccountingStockJournalPending(order);
          const otherAccountingPending = !cancelled && !rejected && (
            isAccountingFinishedStockChangePending(order) || isAccountingBillingPending(order) || isAccountingDispatchWithoutBill(order)
          );
          const actionable = !cancelled && !rejected && (!completed || piPending || stockPending || otherAccountingPending);
          if (actionable) pending.push(order);
          else history.push(order);
        }
        if (orderWindowMode === 'initial') {
          const initialHistory = history.slice(0, pageSize);
          page = [...pending, ...initialHistory];
          hasMore = initialHistory.length < history.length;
          nextCursor = hasMore && initialHistory.length ? orderListCursor(initialHistory[initialHistory.length - 1]) : null;
        } else {
          const remainingHistory = stableCursor
            ? history.filter((order: any) => isAfterOrderListCursor(order, stableCursor))
            : history.slice(offset);
          page = remainingHistory.slice(0, pageSize);
          hasMore = remainingHistory.length > page.length;
          nextCursor = hasMore && page.length ? orderListCursor(page[page.length - 1]) : null;
        }
      } else if (loadAllRunning) {
        page = windowOrders;
        hasMore = false;
        nextCursor = null;
      } else {
        const remaining = stableCursor
          ? windowOrders.filter((order: any) => isAfterOrderListCursor(order, stableCursor))
          : windowOrders.slice(offset);
        page = remaining.slice(0, pageSize);
        hasMore = remaining.length > page.length;
        nextCursor = hasMore && page.length ? orderListCursor(page[page.length - 1]) : null;
      }
      const visibleOrders = authRole === 'CUSTOMER'
        ? page.map((order: any) => projectOrderListSummary(sanitizeCustomerOrderNestedFinancials(order)))
        : page.map((order: any) => ({
            ...projectOrderListSummary(
              presentStaffOrder(db, authUser, order, authRole),
              hasOrderHistoryTimelinePermission(db, authUser) ||
                ['ACCOUNTING', 'FACTORY_MANAGER', 'PRODUCTION_TEAM', 'STORE_KEEPER_WAREHOUSE'].includes(authRole),
              ['SALES_REPRESENTATIVE', 'SALES_HEAD', 'ACCOUNTING', 'MAIN_ADMIN', 'ADMIN'].includes(authRole)
            ),
            // Keep list payloads small: return photo URLs and optional thumbnails only; media bytes stay lazy-loaded.
            stagePhotoPreview: buildStagePhotoPreview(order),
            ...(accountingHistoryWindow && req.query.piHistoryMonth === orderMonth && hasOrderPiInMonth(order, orderMonth)
              ? { accountingPiHistoryMonth: orderMonth } : {})
          }));
      const summaryMonth = String(req.query.month || 'ALL');
      const historyOrders = allVisibleOrders.filter((order: any) => summaryMonth === 'ALL' || getYearMonth(order) === summaryMonth);
      const dispatchWithoutBill = allVisibleOrders.filter(isAccountingDispatchWithoutBill).length;
      const dispatchWithBill = allVisibleOrders.filter(order => isAccountingDispatchWithBillInMonth(order, summaryMonth)).length;
      const accountingOrderCounts = {
        orderPiPending: allVisibleOrders.filter(isAccountingOrderPiPending).length,
        stockJvPending: allVisibleOrders.filter(isAccountingStockJournalPending).length,
        finishedStockChangePending: allVisibleOrders.filter(isAccountingFinishedStockChangePending).length,
        billingPending: allVisibleOrders.filter(isAccountingBillingPending).length,
        piRevisions: (accountingHistoryWindow && req.query.piHistoryMonth === orderMonth ? filtered : allVisibleOrders).filter(order => isAccountingOrderPiRevision(order) &&
          (!accountingHistoryWindow || req.query.piHistoryMonth !== orderMonth || hasOrderPiInMonth(order, orderMonth))).length,
        billingHistory: historyOrders.filter(isAccountingBillingHistory).length,
        billingTotalAmount: historyOrders.filter(isAccountingBillingHistory)
          .reduce((total: number, order: any) => total + (Number(order.invoiceAmount || order.finalInvoiceAmount || order.billedAmount || order.totalAmount) || 0), 0),
        dispatch: dispatchWithoutBill + dispatchWithBill,
        dispatchWithoutBill,
        dispatchWithBill
      };
      const canViewAccountingSummary = ['ACCOUNTING', 'MAIN_ADMIN', 'ADMIN', 'SUPER_ADMIN'].includes(authRole);
      return res.json({ orders: visibleOrders, totalMatches: windowOrders.length, statusCounts, factoryOrderCounts, dashboardStageCounts,
        ...(canViewAccountingSummary ? { accountingOrderCounts, orderCount: allVisibleOrders.length } : {}), hasMore, nextCursor });
    }

    res.setHeader('X-Orders-Total-Matches', String(filtered.length));
    if (authRole === 'CUSTOMER') {
      const customerFinancialMaster = db.settings?.customerFinancialDataEnabled !== false;
      const customerOrders = String(req.query.window || '').toLowerCase() === 'all'
        ? filtered
        : selectDefaultOrderListPage(filtered);
      const sanitized = customerOrders.map((order: any) => {
        const visiblePi = customerFinancialMaster
          ? (order.piRevisions || []).find((revision: any) => revision.isCurrentApproved && revision.visibleToCustomer === true)
          : undefined;
        const {
          amount, invoiceAmount, finalInvoiceAmount, billedAmount, totalAmount, invoicePdfUrl, invoiceNumber, invoiceDate,
          invoiceTotal, totalBilledAmount, taxableAmount, gstAmount, cgstAmount, sgstAmount, paymentTerms,
          deliveryParts, piRevisions, currentApprovedPi, approvedPi, customerVisiblePi, piFileUrl, piFileName, inquiryPiFileUrl,
          inquiryPiFileName, inquiryPiRequired, inquiryPiStatus, inquiryPiInstructions, sourceInquiryTimeline, sourceInquiryPiHistory, sourceInquiryItems, piRequired, piInstructions,
          piStatus, billingStatus, billingNotes, billingNotesForAccounting, accountingMessage, ...customerOrder
        } = order;
        customerOrder.items = (order.items || []).map((item: any) => {
          const { quotedPrice, unitPrice, price, totalPrice, amount: lineAmount, ...safeItem } = item;
          return safeItem;
        });
        const safeOrder = sanitizeCustomerOrderNestedFinancials(customerOrder);
        return projectOrderListSummary(visiblePi
          ? { ...safeOrder, customerVisiblePi: { revisionNumber: visiblePi.revisionNumber, piFileUrl: visiblePi.piFileUrl, createdAt: visiblePi.createdAt } }
          : safeOrder);
      });
      return res.json(sanitized);
    }
    const allRequested = String(req.query.window || '').toLowerCase() === 'all';
    const defaultOrders = allRequested ? filtered : selectDefaultOrderListPage(filtered);
    return res.json(defaultOrders.map((order: any) => projectOrderListSummary(
      presentStaffOrder(db, authUser, order, authRole),
      hasOrderHistoryTimelinePermission(db, authUser) ||
        ['ACCOUNTING', 'FACTORY_MANAGER', 'PRODUCTION_TEAM', 'STORE_KEEPER_WAREHOUSE'].includes(authRole)
    )));
  });

  router.get('/orders/master-tracking', requireRoles('ACCOUNTING'), async (req: Request, res: Response) => {
    // F14: a signed-in customer must not view staff financial/audit queues.
    // Staff response shape and customer-owned /orders projections stay unchanged.
    if (String((req as any).user?.role || '').toUpperCase() === 'CUSTOMER') {
      return res.status(403).json({ error: 'Staff operational data is not available to customer accounts.' });
    }
    const db = ensureCrmDataInitialized(getDatabase());
    const sqlOrderRows = await loadOrdersFromRelational();
    if (isOrdersSqlCutoverRequested() && !sqlOrderRows) {
      return res.status(503).json({ error: 'Orders SQL read failed; refusing to serve a stale snapshot fallback.' });
    }
    const orderRows = sqlOrderRows ?? (db.orders || []);

    const trackingList = orderRows.map((o: any) => {
      // Calculate SLA Due-date status:
      // Day 1: Normal, Day 2: Priority, Day 3: Urgent, After 3 days: Delayed
      const placedTime = new Date(o.createdAt || o.date).getTime();
      const elapsedHours = (Date.now() - placedTime) / (1000 * 60 * 60);

      let slaStatus: 'NORMAL' | 'PRIORITY' | 'URGENT' | 'DELAYED' = 'NORMAL';
      if (elapsedHours > 72) {
        slaStatus = 'DELAYED';
      } else if (elapsedHours > 48) {
        slaStatus = 'URGENT';
      } else if (elapsedHours > 24) {
        slaStatus = 'PRIORITY';
      }

      const totalOrderedQty = (o.items || []).reduce((sum: number, it: any) => {
        const q = parseInt(String(it.quantity).replace(/[^0-9]/g, '')) || 0;
        return sum + q;
      }, 0);

      const approvedPi = getApprovedPi(o);
      const biltyPhoto = (o.factoryPhotos || []).find((p: any) => p.stage === 'BILTY');

      return {
        masterOrderId: o.masterOrderId || o.id,
        orderId: o.id,
        customerName: o.customerName,
        customerShopName: o.customerShopName || o.shopName,
        salesRepName: o.salesRepName,
        orderType: o.orderType || 'FINISHED',
        products: (o.items || []).map((it: any) => `${it.modelNumber} (${it.productName})`).join(', '),
        orderedQuantity: totalOrderedQty,
        currentStage: o.factoryStage || 'order_confirmed',
        orderStatus: o.orderStatus,
        dueDate: o.dueDate || new Date(placedTime + 3 * 86400000).toISOString(),
        slaStatus,
        isHold: Boolean(o.isHold),
        holdReason: o.holdReason,
        piStatus: o.piRequired ? (o.piStatus || 'PI_PENDING') : 'PI_NOT_REQUIRED',
        hasApprovedPi: Boolean(approvedPi && (approvedPi.isCurrentApproved || approvedPi.verified)),
        piFileUrl: approvedPi ? approvedPi.piFileUrl : undefined,
        materialStatus: o.materialStatus || 'PENDING',
        hasBilty: Boolean(biltyPhoto),
        biltyUrl: biltyPhoto ? biltyPhoto.photoUrl : undefined,
        billingStatus: o.billingStatus || 'NOT_TRIGGERED',
        invoiceNumber: o.invoiceNumber,
        invoiceAmount: o.invoiceAmount,
        invoicePdfUrl: o.invoicePdfUrl,
        deliveryPartsCount: (o.deliveryParts || []).length,
        modificationStatus: (o.modificationRequests || []).length > 0 ? o.modificationRequests[0].status : 'NONE',
        cancellationStatus: o.cancellationStatus || 'NONE',
        createdAt: o.createdAt || o.date
      };
    });

    return res.json(trackingList);
  });



  // Static search must precede the /orders/:id route.
  router.get('/orders/universal-search', requireRoles('MAIN_ADMIN', 'ADMIN', 'SALES_HEAD', 'SALES_REPRESENTATIVE', 'ACCOUNTING', 'FACTORY_MANAGER', 'PRODUCTION_TEAM', 'STORE_KEEPER_WAREHOUSE'), async (req: Request, res: Response) => {
    try {
      const actor = (req as any).user || {};
      const actorRole = String(actor.role || '').toUpperCase();
      const actorId = String(actor.userId || actor.id || '');
      if (actorRole === 'SALES_REPRESENTATIVE' && !actorId) {
        return res.status(403).json({ error: 'Missing sales representative identity.' });
      }
      const query = String(req.query.q || '').trim().toLowerCase();
      const statusFilter = String(req.query.status || 'ALL').toUpperCase();
      const repFilter = String(req.query.rep || 'ALL');

      // Universal Order Search is a read-only cross-department lookup. Every authorized staff member sees all factory orders;
      // write APIs and the dedicated CRM dashboards continue to enforce their existing role and ownership scopes.
      const windowMode = String(req.query.window || '').toLowerCase();
      const isWindowRequest = (windowMode === 'initial' || windowMode === 'older') && !query && req.query.paginate !== '1';
      if (isWindowRequest && ['MAIN_ADMIN', 'ADMIN'].includes(actorRole) && statusFilter === 'ALL' && repFilter === 'ALL') {
        if (!isOrderListBackfillReady()) {
          void startOrderListColumnBackfill();
        } else {
          const sqlWindow = await loadOrderListWindow({
            window: windowMode as 'initial' | 'older',
            limit: Number(req.query.limit) || 50,
            cursor: typeof req.query.cursor === 'string' ? req.query.cursor : null
          });
          if (sqlWindow) return res.json(sqlWindow);
        }
      }
      const db = ensureCrmDataInitialized(getDatabase());
      const sqlOrders = await loadOrdersFromRelational();
      if (isOrdersSqlCutoverRequested() && !sqlOrders) {
        return res.status(503).json({ error: 'Orders SQL read failed; refusing to serve a stale snapshot fallback.' });
      }
      let allOrders = sqlOrders ?? (db.orders || []);

      if (query) {
        allOrders = allOrders.filter((ord: any) => {
          if (!ord) return false;
          // 1. Order ID & Master Order ID
          const orderId = String(ord.id || '').toLowerCase();
          const masterId = String(ord.masterOrderId || '').toLowerCase();
          if (orderId.includes(query) || masterId.includes(query)) return true;

          // 2. Customer Shop Name & Customer Name
          const shopName = String(ord.shopName || ord.customerShopName || '').toLowerCase();
          const customerName = String(ord.customerName || '').toLowerCase();
          if (shopName.includes(query) || customerName.includes(query)) return true;

          // 3. Customer Mobile Number
          const mobile = String(ord.customerMobile || ord.mobile || '').replace(/\D/g, '');
          const queryDigits = query.replace(/\D/g, '');
          if (queryDigits && mobile.includes(queryDigits)) return true;

          // 4. Sales Rep Name / ID
          const repName = String(ord.salesRepName || '').toLowerCase();
          const repId = String(ord.salesRepId || '').toLowerCase();
          if (repName.includes(query) || repId.includes(query)) return true;

          // 5. City / Location
          const city = String(ord.customerCity || ord.city || '').toLowerCase();
          if (city.includes(query)) return true;

          // 6. Items / Product Models
          if (Array.isArray(ord.items)) {
            const itemMatch = ord.items.some((it: any) => {
              const model = String(it.modelNumber || '').toLowerCase();
              const desc = String(it.productName || it.description || '').toLowerCase();
              const type = String(it.itemType || '').toLowerCase();
              return model.includes(query) || desc.includes(query) || type.includes(query);
            });
            if (itemMatch) return true;
          }

          return false;
        });
      }

      if (statusFilter && statusFilter !== 'ALL') {
        allOrders = allOrders.filter((ord: any) => {
          const s = String(ord.orderStatus || ord.status || '').toUpperCase();
          if (statusFilter === 'HOLD') return s === 'HOLD' || ord.holdStatus === 'ON_HOLD';
          return s === statusFilter;
        });
      }

      if (repFilter && repFilter !== 'ALL') {
        allOrders = allOrders.filter((ord: any) => ord.salesRepId === repFilter || ord.salesRepName === repFilter);
      }

      if (isWindowRequest) {
        const now = Date.now();
        const cutoff = now - 48 * 60 * 60 * 1000;
        const terminal = (order: any) => {
          const status = String(order?.orderStatus || (order as any)?.status || '').toUpperCase();
          const stage = String(order?.factoryStage || '').toUpperCase();
          return status === 'COMPLETED' || status === 'CANCELLED' || status === 'REJECTED' ||
            stage === 'COMPLETED' || stage === 'CANCELLED' || stage === 'REJECTED' ||
            String(order?.cancellationStatus || '').toUpperCase() === 'APPROVED' ||
            String(order?.factoryAcceptanceStatus || '').toUpperCase() === 'REJECTED';
        };
        const terminalAt = (order: any) => {
          const values = [order?.completedAt, order?.cancelledAt, order?.cancellationAt, order?.rejectedAt, order?.updatedAt];
          for (const value of values) {
            const timestamp = value ? new Date(value).getTime() : NaN;
            if (Number.isFinite(timestamp)) return timestamp;
          }
          return 0;
        };
        const factoryOrderCounts = { total: allOrders.length, running: 0, completed: 0, cancelled: 0, rejected: 0 };
        for (const order of allOrders) {
          const status = String(order?.orderStatus || (order as any)?.status || '').toUpperCase();
          const stage = String(order?.factoryStage || '').toUpperCase();
          if (status === 'CANCELLED' || stage === 'CANCELLED' || String(order?.cancellationStatus || '').toUpperCase() === 'APPROVED') factoryOrderCounts.cancelled++;
          else if (status === 'REJECTED' || stage === 'REJECTED' || String(order?.factoryAcceptanceStatus || '').toUpperCase() === 'REJECTED') factoryOrderCounts.rejected++;
          else if (status === 'COMPLETED' || stage === 'COMPLETED') factoryOrderCounts.completed++;
          else factoryOrderCounts.running++;
        }
        const statusCounts: Record<string, number> = {};
        for (const order of db.orders || []) {
          const key = String(order?.orderStatus || order?.factoryStage || 'PENDING').toUpperCase();
          statusCounts[key] = (statusCounts[key] || 0) + 1;
        }
        let selected = windowMode === 'initial'
          ? allOrders.filter((order: any) => !terminal(order) || terminalAt(order) >= cutoff)
          : allOrders.filter((order: any) => terminal(order) && terminalAt(order) > 0 && terminalAt(order) < cutoff);
        selected.sort((a: any, b: any) => terminalAt(b) - terminalAt(a) || String(b.id).localeCompare(String(a.id)));
        let cursorIndex = 0;
        if (windowMode === 'older' && typeof req.query.cursor === 'string') {
          const cursor = Number(req.query.cursor);
          if (Number.isFinite(cursor) && cursor >= 0) cursorIndex = cursor;
        }
        const totalMatches = allOrders.length;
        const pageSize = Math.max(1, Math.min(50, Number(req.query.limit) || 50));
        const page = windowMode === 'older' ? selected.slice(cursorIndex, cursorIndex + pageSize) : selected;
        const hasOlderHistory = windowMode === 'initial'
          ? allOrders.some((order: any) => terminal(order) && terminalAt(order) > 0 && terminalAt(order) < cutoff)
          : cursorIndex + pageSize < selected.length;
        const nextCursor = windowMode === 'older' && hasOlderHistory
          ? String(cursorIndex + pageSize)
          : windowMode === 'initial' && hasOlderHistory ? '0' : null;
        const visible = page.map((order: any) => presentStaffOrder(db, actor, order, actorRole, false));
        return res.json({
          totalMatches,
          statusCounts,
          factoryOrderCounts,
          orders: visible,
          hasMore: hasOlderHistory,
          nextCursor
        });
      }
      if (req.query.paginate === '1') {
        const pageSize = Math.max(1, Math.min(50, Number(req.query.limit) || 50));
        const rawCursor = Number(req.query.cursor || 0);
        const offset = Number.isFinite(rawCursor) && rawCursor > 0 ? Math.floor(rawCursor) : 0;
        const page = allOrders.slice(offset, offset + pageSize);
        const hasMore = offset + pageSize < allOrders.length;
        const visible = page.map((order: any) => presentStaffOrder(db, actor, order, actorRole, false));
        return res.json({
          totalMatches: allOrders.length,
          orders: visible,
          hasMore,
          nextCursor: hasMore ? String(offset + pageSize) : null
        });
      }
      return res.json({
        totalMatches: allOrders.length,
        orders: allOrders.map((order: any) => presentStaffOrder(db, actor, order, actorRole, false))
      });
    } catch (error: any) {
      console.error('[API Error] /orders/universal-search failed:', error);
      return res.status(500).json({ error: 'Universal order search failed', details: error.message });
    }
  });

  // Get Single Order with Full Audit Trail & Details
  router.get('/orders/:id', async (req: Request, res: Response) => {
    const db = ensureCrmDataInitialized(getDatabase());
    const { id } = req.params;
    let order: any;
    if (isOrdersSqlCutoverRequested()) {
      if (!isOrdersSqlCutoverEnabled()) {
        return res.status(503).json({ error: 'Orders SQL is requested but its schema and snapshot readiness checks are not complete.' });
      }
      const sqlResult = await loadOrderByIdFromRelational(id);
      if (!sqlResult.available) {
        return res.status(503).json({ error: 'Order SQL detail read failed; refusing to serve a stale snapshot fallback.' });
      }
      order = sqlResult.order;
    } else {
      order = (db.orders || []).find(o => o.id === id || o.masterOrderId === id);
    }
    if (!order) {
      return res.status(404).json({ error: 'Order not found.' });
    }

    const authUser = (req as any).user;
    const authRole = String(authUser?.role || '').toUpperCase();
    if (authRole === 'CUSTOMER') {
      if (order.customerId !== authUser.userId) return res.status(404).json({ error: 'Order not found.' });
      const customerFinancialMaster = db.settings?.customerFinancialDataEnabled !== false;
      const visiblePi = customerFinancialMaster
        ? (order.piRevisions || []).find((revision: any) => revision.isCurrentApproved && revision.visibleToCustomer === true)
        : undefined;
      const {
        amount, invoiceAmount, finalInvoiceAmount, billedAmount, totalAmount, invoicePdfUrl, invoiceNumber, invoiceDate,
        invoiceTotal, totalBilledAmount, taxableAmount, gstAmount, cgstAmount, sgstAmount, paymentTerms,
        deliveryParts, piRevisions, currentApprovedPi, approvedPi, customerVisiblePi, piFileUrl, piFileName, inquiryPiFileUrl,
        inquiryPiFileName, inquiryPiRequired, inquiryPiStatus, inquiryPiInstructions, sourceInquiryTimeline, sourceInquiryPiHistory, sourceInquiryItems, piRequired, piInstructions,
        piStatus, billingStatus, billingNotes, billingNotesForAccounting, accountingMessage, ...customerOrder
      } = order as any;
      customerOrder.items = (order.items || []).map((item: any) => {
        const { quotedPrice, unitPrice, price, totalPrice, amount: lineAmount, ...safeItem } = item;
        return safeItem;
      });
      customerOrder.version = Number((order as any).version) || 1;
      const safeOrder = sanitizeCustomerOrderNestedFinancials(customerOrder);
      return res.json(visiblePi
        ? { ...safeOrder, customerVisiblePi: { revisionNumber: visiblePi.revisionNumber, piFileUrl: visiblePi.piFileUrl, createdAt: visiblePi.createdAt } }
        : safeOrder);
    }

    const canViewFinancialDetails = hasOrderAccountingDataPermission(db, authUser);
    const canViewOrderHistory = hasOrderHistoryTimelinePermission(db, authUser);
    if (['SALES_HEAD', 'SALES_REPRESENTATIVE'].includes(authRole) && !canViewOrderHistory && !canAccessSalesRecord(db, authUser, order, ['salesRepId'])) return res.status(404).json({ error: 'Order not found.' });

    if (!canViewOrderHistory && authRole === 'SALES_REPRESENTATIVE') {
      const rep = db.salesReps.find((r: any) => r.id === authUser.userId || (authUser.identifier && (r.id === authUser.identifier || r.employeeId === authUser.identifier || r.mobile === authUser.identifier)));
      const repMobile = rep ? normalizeMobile(rep.mobile) : '';
      const repId = rep?.id || authUser.userId;
      const isAssigned =
        order.salesRepId === repId ||
        (repMobile && order.referenceId && normalizeMobile(order.referenceId) === repMobile) ||
        (db.customers || []).some((c: any) => c.id === order.customerId && (c.assignedSalesRepId === repId || (repMobile && normalizeMobile(c.referenceId) === repMobile)));
      if (!isAssigned) {
        return res.status(404).json({ error: 'Order not found.' });
      }
    }

    return res.json(presentStaffOrder(db, authUser, order, authRole));
  });

  // Update Order Status
  router.put('/orders/:id/status', (req: Request, res: Response) => {
    const db = ensureCrmDataInitialized(getDatabase());
    const { id } = req.params;
    const { orderStatus } = req.body;

    const order = (db.orders || []).find(o => o.id === id);
    if (!order) {
      return res.status(404).json({ error: 'Order not found.' });
    }

    const authUser = (req as any).user;
    const authRole = String(authUser?.role || '').toUpperCase();
    const versionCheck = assertAndBumpOrderVersion(order, req.body?.version ?? req.body?.expectedVersion);
    if (versionCheck.invalid) return res.status(400).json({ error: 'A valid order version is required.' });
    if (!versionCheck.matched) return res.status(409).json({
      error: 'Order was updated by another user. Please refresh.',
      currentVersion: versionCheck.currentVersion,
      order: presentStaffOrder(db, authUser, order, authRole)
    });

    const previousStatus = order.orderStatus;
    order.orderStatus = orderStatus;
    appendOrderAudit(order, 'ORDER_STATUS_UPDATED', 'Order Status Updated', `Order status changed from ${previousStatus || 'unset'} to ${orderStatus}.`, 'System', 'SYSTEM', { previousStatus, orderStatus });
    logAudit(db, 'User', 'sales_rep', 'ADMIN_ACTION', `Order ${id} status updated to ${orderStatus}`, getClientIp(req));
    saveDatabase(db);

    return res.json({ success: true, order });
  });

  // Admin Full Edit Order
  router.put('/orders/:id', async (req: Request, res: Response) => {
    const db = ensureCrmDataInitialized(getDatabase());
    const { id } = req.params;
    const { customerName, customerShopName, customerMobile, customerCity, items, orderStatus, factoryStage, piInstructions, factoryInstructions, notes } = req.body;

    const order = (db.orders || []).find(o => o.id === id);
    if (!order) {
      return res.status(404).json({ error: 'Order not found.' });
    }

    const authUser = (req as any).user;
    const authRole = String(authUser?.role || '').toUpperCase();
    const orderBefore = structuredClone(order);
    const originalAlerts = [...(db.settings?.dashboardAlerts || [])];
    const originalNotifications = [...(db.notifications || [])];
    const versionCheck = assertAndBumpOrderVersion(order, req.body?.version ?? req.body?.expectedVersion);
    if (versionCheck.invalid) return res.status(400).json({ error: 'A valid order version is required.' });
    if (!versionCheck.matched) return res.status(409).json({
      error: 'Order was updated by another user. Please refresh.',
      currentVersion: versionCheck.currentVersion,
      order: presentStaffOrder(db, authUser, order, authRole)
    });

    const previousItemSnapshot = JSON.stringify(order.items || []);
    const previousOrderRevisionSnapshot = createAccountingOrderRevisionSnapshot(order);
    if (customerName !== undefined) order.customerName = customerName;
    if (customerMobile !== undefined) order.customerMobile = customerMobile;
    if (customerCity !== undefined) order.customerCity = customerCity;
    if (orderStatus !== undefined) order.orderStatus = orderStatus;
    if (factoryStage !== undefined) order.factoryStage = factoryStage;
    if (piInstructions !== undefined) order.piInstructions = piInstructions;
    if (factoryInstructions !== undefined) order.factoryInstructions = factoryInstructions;
    if (notes !== undefined) order.notes = notes;

    applyOrderEditsAndAudit(order, { customerShopName, items }, 'Main Admin', 'MAIN_ADMIN');
    order.isModifiedByAdmin = true;
    order.isModifiedBySalesRep = false;
    order.modifiedAt = new Date().toISOString();

    if (Array.isArray(items) && items.length > 0) {
      const activeItems = (order.items || []).filter((it: any) => !it.isRejected && it.status !== 'rejected' && !it.rejected);
      const totalQty = activeItems.reduce((acc: number, it: any) => acc + (Number(it.quantity) || 0), 0);
      order.totalQuantity = `${totalQty} Units`;
      order.totalOrderedQty = totalQty;
      order.totalDeliverableQty = totalQty;
    }

    recommendPiReviewAfterChange(db, order, 'Main Admin', previousItemSnapshot);
    reopenAccountingReviewAfterOrderEdit(db, order, 'Main Admin', previousOrderRevisionSnapshot);
    appendOrderAudit(
      order,
      'STAGE_UPDATE',
      'Admin Modified Order Specs',
      `Order details modified by Main Admin.`,
      'Main Admin',
      'MAIN_ADMIN'
    );

    if (!db.settings) db.settings = {};
    if (!Array.isArray(db.settings.dashboardAlerts)) db.settings.dashboardAlerts = [];
    const division = String(order.factoryDivision || 'PRODUCTION_LINE').toUpperCase();
    const editorName = String(authUser?.name || authUser?.identifier || 'Main Admin');
    const eventId = crypto.randomUUID();
    const reviewRecipients = getOrderEditReviewRecipients(db.members || [], orderBefore, order);
    const alert = {
      id: eventId,
      eventId,
      eventType: 'ORDER_MODIFIED',
      orderId: order.id,
      masterOrderId: order.masterOrderId || order.id,
      customerShopName: order.customerShopName || order.shopName || '',
      customerName: order.customerName || '',
      title: `Order #${order.masterOrderId || order.id} changed · Review required`,
      message: `Order #${order.masterOrderId || order.id} was edited by ${editorName}. Review every listed change before continuing.`,
      division,
      targetDepartment: division === 'RAW_MATERIAL' ? 'Storehouse / Storekeeper' : 'Production Line',
      targetStage: String(order.factoryStage || 'running'),
      targetDivision: division,
      details: [`Editor: ${editorName} (${authRole || 'MAIN_ADMIN'})`, `Edited at: ${new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })} (Asia/Kolkata)`, ...describeOrderEditDiff(orderBefore, order)],
      changeRows: buildOrderEditReviewRows(orderBefore, order, true),
      colorVariant: ['MAIN_ADMIN', 'ADMIN', 'SUPER_ADMIN'].includes(authRole) ? 'admin-edit' : 'rep-edit',
      updatedBy: editorName,
      updatedByRole: authRole || 'MAIN_ADMIN',
      recipientIds: reviewRecipients.map(member => member.id),
      recipientDetails: reviewRecipients,
      createdAt: new Date().toISOString(),
      acknowledgedBy: [],
      requiresAcknowledgement: true
    };
    db.settings.dashboardAlerts.unshift(alert);
    addBlockingAlertNotifications(db as ExtendedDatabase, alert, reviewRecipients);
    logAudit(db, 'Main Admin', 'super_admin', 'ADMIN_ACTION', `Edited Order #${id} specs & details`, getClientIp(req));
    try {
      const persisted = await saveDatabase(db);
      if (persisted === false) throw new Error('saveDatabase returned false');
    } catch (error) {
      Object.assign(order, orderBefore);
      db.settings.dashboardAlerts = originalAlerts;
      db.notifications = originalNotifications;
      console.error('[Order Edit] Legacy order edit could not be committed:', error);
      return res.status(503).json({ error: 'PERSISTENCE_FAILED', message: 'Order edit was not confirmed in storage. Refresh before retrying.' });
    }
    return res.json({ success: true, order });
  });

  // Orders are permanent business records. Cancel or archive them; never delete.
  router.delete('/orders/:id', requireRoles('MAIN_ADMIN', 'ADMIN'), (_req: Request, res: Response) => {
    return res.status(409).json({ error: 'Placed orders cannot be deleted. Cancel or archive this order to preserve its history.' });
  });

  // ==========================================
  // ENTERPRISE WORKFLOW: WON & PI DECISION
  // ==========================================
  router.post('/orders/:id/won-decision', (req: Request, res: Response) => {
    const db = ensureCrmDataInitialized(getDatabase());
    const { id } = req.params;
    const { makePi, userRole, userName } = req.body;

    const order = (db.orders || []).find(o => o.id === id || o.masterOrderId === id);
    if (!order) {
      return res.status(404).json({ error: 'Master Order not found.' });
    }

    if (String(order.orderStatus || '').toLowerCase() === 'cancelled' || String(order.cancellationStatus || '').toUpperCase() === 'APPROVED') {
      return res.status(409).json({ error: 'Cancelled orders cannot be advanced.' });
    }

    if (!checkAndBumpOrderVersionRequest(req, res, db, order)) return;
    const piReq = Boolean(makePi);
    order.piRequired = piReq;
    order.orderStatus = 'confirmed';

    if (piReq) {
      order.piStatus = 'PI_PENDING';
      // Create notification for Accounting
      if (!db.notifications) db.notifications = [];
      db.notifications.unshift({
        id: `notif-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        recipientRole: 'ACCOUNTING',
        title: 'New WON Order: PI Required',
        message: `Order #${order.masterOrderId || order.id} for ${order.customerShopName || order.customerName} requires Proforma Invoice (PI).`,
        type: 'pi',
        masterOrderId: order.masterOrderId || order.id,
        read: false,
        createdAt: new Date().toISOString()
      });
    } else {
      order.piStatus = 'PI_NOT_REQUIRED';
    }

    // Direct to Factory stage: order_confirmed
    order.factoryStage = 'order_confirmed';

    const actor = userName || order.salesRepName || 'Sales Rep';
    appendOrderAudit(
      order,
      'WON_DECISION',
      `Order Confirmed WON (${piReq ? 'PI Required' : 'Direct Factory'})`,
      `Sales Rep ${actor} marked order WON. ${piReq ? 'Queued in Accounting for PI preparation.' : 'Dispatched straight to Factory queue.'}`,
      actor,
      'SALES_REPRESENTATIVE',
      { piRequired: piReq }
    );
    logAudit(db, actor, 'sales_rep', 'WON_DECISION', `Order ${order.id} marked WON. PI Required: ${piReq ? 'YES' : 'NO'}. Dispatched to factory workflow.`, getClientIp(req));
    const wonOrderId = order.masterOrderId || order.id;
    const wonCustomer = order.customerShopName || order.customerName || 'Customer';
    const wonMessage = `Order #${wonOrderId} for ${wonCustomer} was confirmed by ${actor} and is ready for factory processing.${piReq ? ' PI preparation is also pending.' : ''}`;
    if (order.salesRepId) addUserNotification(db, String(order.salesRepId), 'SALES_REPRESENTATIVE', 'Order confirmed', wonMessage, { masterOrderId: wonOrderId, customerShopName: order.customerShopName, customerName: order.customerName });
    addUserNotification(db, 'member-admin-1', 'MAIN_ADMIN', 'Order confirmed', wonMessage, { masterOrderId: wonOrderId, customerShopName: order.customerShopName, customerName: order.customerName });
    for (const member of (db.members || []).filter((m: any) => m.status !== 'inactive' && String(m.role || '').toUpperCase() === 'FACTORY_MANAGER')) {
      addUserNotification(db, String(member.id), member.role, 'New confirmed factory order', wonMessage, { masterOrderId: wonOrderId, customerShopName: order.customerShopName, customerName: order.customerName });
    }
    for (const member of (db.members || []).filter((m: any) => m.status !== 'inactive' && String(m.role || '').toUpperCase() === 'SALES_HEAD')) {
      addUserNotification(db, String(member.id), member.role, 'New team order', wonMessage, { masterOrderId: wonOrderId, customerShopName: order.customerShopName, customerName: order.customerName });
    }
    recordOrderEntryContext(db, order, 'WON', false);
    saveDatabase(db);

    return res.json({
      success: true,
      order,
      message: piReq 
        ? 'Order marked WON with PI Required. Sent to Accounting & Factory queue.' 
        : 'Order marked WON without PI. Sent directly to Factory pipeline.'
    });
  });

  // ==========================================
  // ENTERPRISE WORKFLOW: ACCOUNTING PI CREATION & REVISIONS
  // ==========================================
  router.post('/orders/:id/pi', async (req: Request, res: Response) => {
    const db = ensureCrmDataInitialized(getDatabase());
    const { id } = req.params;
    const { piFileUrl, accountingMessage, changeReason, createdBy, paymentBreakdown } = req.body;
    const actor = (req as any).user || {};
    const actorRole = String(actor.role || '').toUpperCase();
    const directGenerateRoles = ['SALES_REPRESENTATIVE', 'SALES_HEAD'];
    const canSubmitForReview = ['ACCOUNTING', 'ADMIN', 'MAIN_ADMIN'].includes(actorRole);
    const generateHere = req.body.generateHere === true;
    if (!actorRole || (!canSubmitForReview && !(generateHere && directGenerateRoles.includes(actorRole)))) {
      return res.status(403).json({ error: 'Accounting or Admin can submit a PI for review. Sales Representative and Sales Head can use Generate here.' });
    }

    if (!piFileUrl) {
      return res.status(400).json({ error: 'PI File is required.' });
    }

    const orderResult = await loadOrderForWorkflowMutation(db, id);
    if (orderResult.unavailable) return res.status(503).json({ error: 'Order SQL read failed; refusing to mutate a stale snapshot order.' });
    const order = orderResult.order;
    if (!order) {
      return res.status(404).json({ error: 'Master Order not found.' });
    }

    const linePrices: any[] = [];
    if (req.body.linePrices !== undefined) {
      if (!Array.isArray(req.body.linePrices)) return res.status(400).json({ error: 'PI line prices must be an array.' });
      const seen = new Set<string>();
      for (const entry of req.body.linePrices) {
        const item = order.items?.find(i => i.id && String(i.id) === String(entry?.itemId));
        if (!item || item.isRejected || item.rejected || item.status === 'rejected' || seen.has(String(item.id))) return res.status(400).json({ error: 'Each PI line must identify one valid active order item.' });
        if (entry.unitPrice === '' || entry.quantity === '' || entry.unitPrice === null || entry.quantity === null || !Number.isFinite(Number(entry.unitPrice)) || !Number.isFinite(Number(entry.quantity)) || Number(entry.unitPrice) < 0 || Number(entry.quantity) <= 0) return res.status(400).json({ error: 'Enter an explicit non-negative PI unit rate and positive PI quantity.' });
        const amount = Math.round(Number(entry.unitPrice) * Number(entry.quantity) * 100) / 100;
        if (!Number.isFinite(amount)) return res.status(400).json({ error: 'Invalid PI line amount.' });
        seen.add(String(item.id));
        linePrices.push({ itemId: String(item.id), specification: formatUniversalItemLine(item, { includeQuantity: false }), quantity: Number(entry.quantity), unitPrice: Number(entry.unitPrice), amount });
      }
    }

    if ((generateHere || paymentBreakdown?.generatorSnapshot !== undefined) &&
        !hasTaxableGeneratedPi(paymentBreakdown?.generatorSnapshot)) {
      return res.status(422).json({ error: 'Generate a PI with GST. For cash-only payments, enable Force to Generate before saving.' });
    }

    const createdAt = new Date().toISOString();
    if (generateHere && actorRole === 'SALES_REPRESENTATIVE' && !canAccessSalesRecord(db, actor, order, ['salesRepId'])) {
      return res.status(403).json({ error: 'This order is assigned to a different Sales Representative.' });
    }
    if (!checkAndBumpOrderVersionRequest(req, res, db, order)) return;
    if (!order.piRevisions) order.piRevisions = [];
    let generatorSnapshot: Record<string, any> | undefined;
    if (typeof paymentBreakdown?.generatorSnapshot === 'string' && paymentBreakdown.generatorSnapshot.length <= 100000) {
      try {
        const parsedSnapshot = JSON.parse(paymentBreakdown.generatorSnapshot);
        if (parsedSnapshot && typeof parsedSnapshot === 'object' && Array.isArray(parsedSnapshot.lines)) {
          generatorSnapshot = parsedSnapshot;
        }
      } catch { /* malformed client snapshot is ignored; totals remain stored separately */ }
    }
    const newRevision: PIRevision = {
      linePrices,
      id: `pi-rev-${Date.now()}-${order.piRevisions.length + 1}`,
      revisionNumber: order.piRevisions.length + 1,
      previousRevisionId: order.piRevisions.length ? order.piRevisions[order.piRevisions.length - 1].id : undefined,
      createdById: String(actor.id || actor.userId || actor.memberId || ''),
      createdByRole: String(actor.role || 'ACCOUNTING'),
      createdDate: createdAt.slice(0, 10),
      createdTime: createdAt.slice(11, 19),
      snapshot: generatorSnapshot,
      piFileUrl,
      accountingMessage: String(accountingMessage || '').trim(),
      createdBy: actor.name || (generateHere ? createdBy : 'Accounting Department') || 'Order Creator',
      createdAt,
      verified: generateHere,
      verifiedBy: generateHere ? String(actor.name || createdBy || 'Order Creator') : undefined,
      verifiedAt: generateHere ? createdAt : undefined,
      isCurrentApproved: generateHere,
      visibleToCustomer: generateHere,
      changeReason
    };

    const cleanBreakdown: Record<string, any> | undefined = paymentBreakdown && typeof paymentBreakdown === 'object' ? {
      paymentMode: String(paymentBreakdown.paymentMode || ''),
      ...Object.fromEntries(['bankPercent', 'bankAmount', 'cashAmount', 'totalAmount', 'billingComparableTotal', 'oldBankAmount', 'oldCashAmount', 'transportationAmount', 'bankRoundOff', 'cashRoundOff']
        .filter(key => Number.isFinite(Number(paymentBreakdown[key])))
        .map(key => [key, Number(paymentBreakdown[key])]))
    } : undefined;
    if (cleanBreakdown && typeof paymentBreakdown?.generatorSnapshot === 'string' && paymentBreakdown.generatorSnapshot.length <= 100000) {
      cleanBreakdown.generatorSnapshot = paymentBreakdown.generatorSnapshot;
    }
    if (cleanBreakdown && Number.isFinite(Number(cleanBreakdown.billingComparableTotal))) {
      (order as any).piPaymentBreakdown = cleanBreakdown;
      (newRevision as any).paymentBreakdown = cleanBreakdown;
    }

    const originalPiOrder = JSON.parse(JSON.stringify(order));
    const originalPiNotifications = JSON.parse(JSON.stringify(db.notifications || []));
    const originalPiAuditLogs = JSON.parse(JSON.stringify(db.auditLogs || []));
    order.piRevisions.push(newRevision);
    appendWorkflowInstruction(order, accountingMessage, 'ORDER_PI', 'Order PI instructions', newRevision.createdBy, generateHere ? actorRole : 'ACCOUNTING');
    appendWorkflowInstruction(order, changeReason, 'ORDER_PI_REVISION', 'Order PI revision reason', newRevision.createdBy, generateHere ? actorRole : 'ACCOUNTING');
    order.piRequired = true;
    order.piStatus = generateHere ? 'PI_APPROVED' : 'PI_VERIFICATION_PENDING';
    order.piRejectionReason = undefined;
    if (generateHere) {
      order.piRevisions.forEach(revision => { if (revision.id !== newRevision.id) revision.isCurrentApproved = false; });
      order.currentApprovedPi = newRevision;
      notifyFactoryPiApproved(db, order);
      appendOrderAudit(
        order,
        'PI_APPROVED',
        `PI Revision #${newRevision.revisionNumber} generated and approved`,
        'PI was generated here and approved by its creator.',
        newRevision.createdBy,
        actorRole,
        { revisionNumber: newRevision.revisionNumber, piFileUrl }
      );
    }

    // Notify assigned sales rep only when the PI needs their review.
    if (!generateHere && !db.notifications) db.notifications = [];
    if (!generateHere) db.notifications.unshift({
      id: `notif-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      recipientId: order.salesRepId,
      recipientRole: 'SALES_REPRESENTATIVE',
      title: `PI Revision #${newRevision.revisionNumber} Ready for Verification`,
      message: `Accounting prepared PI for Order #${order.masterOrderId || order.id}. Please verify amount, quantity and message.${cleanBreakdown ? ` Bank Amount: ₹${Number(cleanBreakdown.bankAmount || 0).toFixed(2)}; Cash Amount: ₹${Number(cleanBreakdown.cashAmount || 0).toFixed(2)}.` : ''}`,
      type: 'pi',
      masterOrderId: order.masterOrderId || order.id,
      read: false,
      createdAt: new Date().toISOString()
    });

    appendOrderAudit(
      order,
      'PI_CREATED',
      generateHere ? `PI Revision #${newRevision.revisionNumber} generated and approved` : `PI Revision #${newRevision.revisionNumber} Uploaded`,
      generateHere ? 'PI was generated and approved by its creator.' : `Accounting posted PI Revision #${newRevision.revisionNumber}. Message: "${newRevision.accountingMessage}"`,
      newRevision.createdBy,
      generateHere ? actorRole : 'ACCOUNTING',
      { revisionNumber: newRevision.revisionNumber, piFileUrl }
    );
    logAudit(db, newRevision.createdBy, generateHere ? actorRole.toLowerCase() : 'accounting', generateHere ? 'PI_GENERATED_AND_APPROVED' : 'PI_CREATED', `Created PI Revision #${newRevision.revisionNumber} for Order #${order.id}`, getClientIp(req));
    if (isOrdersSqlCutoverRequested()) {
      try {
        if (!isOrdersSqlCutoverEnabled()) throw new Error('Orders SQL cutover is not ready.');
        const orderIds = new Set<string>([String(order.id)]);
        await withCrmTransaction(async connection => {
          await persistOrdersWithinTransaction(db, connection, orderIds);
        });
        markRelationalSnapshotCommitted(db, orderIds);
      } catch (error) {
        const orderIndex = (db.orders || []).findIndex((entry: any) => entry.id === order.id);
        if (orderIndex >= 0) db.orders[orderIndex] = originalPiOrder;
        db.notifications = originalPiNotifications;
        db.auditLogs = originalPiAuditLogs;
        console.error('[Order PI Submission] Relational persistence failed:', error);
        return res.status(503).json({ error: 'PI submission could not be saved to the Orders database. Retry after refreshing the order.' });
      }
    }
    saveDatabase(db);

    return res.json({
      success: true,
      revision: newRevision,
      order
    });
  });

  // Sales Representative PI Decision: Approve or Reject with Revision Reason
  router.post('/orders/:id/pi-decision', async (req: Request, res: Response) => {
    const db = ensureCrmDataInitialized(getDatabase());
    const { id } = req.params;
    const { decision, reason, actorName, visibleToCustomer } = req.body;

    const orderResult = await loadOrderForWorkflowMutation(db, id);
    if (orderResult.unavailable) return res.status(503).json({ error: 'Order SQL read failed; refusing to decide on a stale snapshot order.' });
    const order = orderResult.order;
    if (!order) return res.status(404).json({ error: 'Master Order not found.' });

    const actingUser = (req as any).user;
    const actingRole = String(actingUser?.role || '').toUpperCase();
    if (!actingUser || !['SALES_REPRESENTATIVE', 'SALES_HEAD', 'MAIN_ADMIN', 'ADMIN'].includes(actingRole)) {
      return res.status(403).json({ error: 'Only the assigned Sales Representative or an administrator can approve this PI.' });
    }
    if (!canAccessSalesRecord(db, actingUser, order, ['salesRepId'])) {
      return res.status(403).json({ error: 'This order is assigned to a different Sales Representative.' });
    }
    if (!['APPROVE', 'REJECT'].includes(String(decision))) return res.status(400).json({ error: 'Invalid decision: must be APPROVE or REJECT.' });
    if (decision === 'REJECT' && (!reason || !String(reason).trim())) return res.status(400).json({ error: 'Rejection reason is mandatory.' });
    if (decision === 'APPROVE' && order.piStatus === 'PI_APPROVED') {
      return res.json({ success: true, order, message: 'PI was already approved.' });
    }

    const originalOrder = JSON.parse(JSON.stringify(order));
    const originalNotifications = JSON.parse(JSON.stringify(db.notifications || []));
    const originalAuditLogs = JSON.parse(JSON.stringify(db.auditLogs || []));
    if (!checkAndBumpOrderVersionRequest(req, res, db, order)) return;
    const repName = actingUser?.name || actorName || order.salesRepName || 'Sales Representative';
    const restoreMutation = () => {
      const index = (db.orders || []).findIndex((entry: any) => entry.id === order.id);
      if (index >= 0) db.orders[index] = originalOrder;
      db.notifications = originalNotifications;
      db.auditLogs = originalAuditLogs;
    };
    const persistDecision = async (): Promise<boolean> => {
      try {
        if (isOrdersSqlCutoverRequested()) {
          if (!isOrdersSqlCutoverEnabled()) throw new Error('Orders SQL cutover is not ready.');
          const orderIds = new Set<string>([String(order.id)]);
          await withCrmTransaction(async connection => {
            await persistOrdersWithinTransaction(db, connection, orderIds);
          });
          markRelationalSnapshotCommitted(db, orderIds);
        } else {
          saveDatabase(db);
        }
        return true;
      } catch (error) {
        restoreMutation();
        console.error('[Order PI Decision] Persistence failed:', error);
        return false;
      }
    };

    if (decision === 'APPROVE') {
      if (order.piRevisions && order.piRevisions.length > 0) {
        const latestRev = order.piRevisions[order.piRevisions.length - 1];
        latestRev.verified = true;
        latestRev.verifiedBy = repName;
        latestRev.verifiedAt = new Date().toISOString();
        latestRev.isCurrentApproved = true;
        latestRev.visibleToCustomer = Boolean(visibleToCustomer);
        order.piRevisions.forEach(r => { if (r.id !== latestRev.id) r.isCurrentApproved = false; });
        order.currentApprovedPi = latestRev;
      }
      order.piStatus = 'PI_APPROVED';
      order.piRejectionReason = undefined;
      order.piReviewRecommendedAt = undefined;
      order.piReviewReason = undefined;
      if (!(order as any).billingReviewRequired && !(order as any).stockJournalReviewRequired) {
        (order as any).accountingReviewNotice = undefined;
        (order as any).accountingReviewRequiredAt = undefined;
        (order as any).accountingReviewRequiredBy = undefined;
      }
      notifyFactoryPiApproved(db, order);
      appendOrderAudit(
        order,
        'PI_APPROVED',
        'PI Verified & Approved',
        `Sales Rep ${repName} verified and approved the PI. Ready for customer dispatch and factory production.`,
        repName,
        actingRole
      );
      logAudit(db, repName, actingRole.toLowerCase(), 'PI_VERIFIED', `Sales Rep approved PI for Order #${order.masterOrderId || order.id}`, getClientIp(req));
      if (!(await persistDecision())) return res.status(503).json({ error: 'PI approval could not be saved to the database. The order was left unchanged.' });
      return res.json({ success: true, order, message: 'PI successfully approved and unlocked for factory floor!' });
    }

    const cleanReason = String(reason).trim();
    order.piStatus = 'PI_REVISION_REQUIRED';
    order.piRejectionReason = cleanReason;
    if (order.piRevisions && order.piRevisions.length > 0) {
      const latestRev = order.piRevisions[order.piRevisions.length - 1];
      latestRev.changeReason = `Sales Rep Rejection: ${cleanReason}`;
    }
    if (!db.notifications) db.notifications = [];
    db.notifications.unshift({
      id: `notif-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      recipientRole: 'ACCOUNTING',
      title: `PI Revision Required: Order #${order.masterOrderId || order.id}`,
      message: `Sales Rep ${repName} rejected PI: "${cleanReason}". Please prepare revised PI.`,
      type: 'pi',
      masterOrderId: order.masterOrderId || order.id,
      read: false,
      createdAt: new Date().toISOString()
    });
    appendOrderAudit(
      order,
      'PI_REJECTED',
      'PI Rejected (Revision Requested)',
      `Sales Rep ${repName} requested revision for PI: "${cleanReason}". Returned to Accounting PI queue for revision.`,
      repName,
      actingRole,
      { reason: cleanReason }
    );
    logAudit(db, repName, actingRole.toLowerCase(), 'STAGE_UPDATE', `Sales Rep rejected PI for Order #${order.masterOrderId || order.id}: ${cleanReason}`, getClientIp(req));
    appendWorkflowInstruction(order, cleanReason, 'ORDER_PI_DECISION', 'Order PI decision', repName, actingRole);
    if (!(await persistDecision())) return res.status(503).json({ error: 'PI rejection could not be saved to the database. The order was left unchanged.' });
    return res.json({ success: true, order, message: 'PI rejected and returned to Accounting queue for revision.' });
  });
  // Sales Representative PI Verification (Backward compatible)
  router.post('/orders/:id/pi/verify', requireRoles('SALES_REPRESENTATIVE', 'SALES_HEAD'), (req: Request, res: Response) => {
    const db = ensureCrmDataInitialized(getDatabase());
    const { id } = req.params;
    const { verifiedBy } = req.body;

    const order = (db.orders || []).find(o => o.id === id || o.masterOrderId === id);
    if (!order || !order.piRevisions || order.piRevisions.length === 0) {
      return res.status(404).json({ error: 'Order or PI record not found.' });
    }

    if (!canAccessSalesRecord(db, (req as any).user, order, ['salesRepId'])) return res.status(403).json({ error: 'Order is outside your sales scope.' });
    if (!checkAndBumpOrderVersionRequest(req, res, db, order)) return;
    const latestRev = order.piRevisions[order.piRevisions.length - 1];
    latestRev.verified = true;
    latestRev.verifiedBy = (req as any).user?.name || order.salesRepName || 'Sales Representative';
    latestRev.verifiedAt = new Date().toISOString();
    latestRev.isCurrentApproved = true;
    // Legacy verification route cannot grant customer access; the explicit
    // sharing choice is captured by the Sales Representative approval flow.
    latestRev.visibleToCustomer = false;

    // Mark prior revisions as superseded
    order.piRevisions.forEach(r => {
      if (r.id !== latestRev.id) {
        r.isCurrentApproved = false;
      }
    });

    order.currentApprovedPi = latestRev;
    order.piStatus = 'PI_APPROVED';
    order.piRejectionReason = undefined;
    notifyFactoryPiApproved(db, order);

    appendOrderAudit(
      order,
      'PI_APPROVED',
      'PI Verified & Approved',
      `Sales Rep ${latestRev.verifiedBy || order.salesRepName || 'Sales Representative'} verified and approved PI Revision #${latestRev.revisionNumber}.`,
      latestRev.verifiedBy || order.salesRepName || 'Sales Representative',
      'SALES_REPRESENTATIVE',
      { revisionNumber: latestRev.revisionNumber }
    );
    logAudit(db, latestRev.verifiedBy || order.salesRepName || 'Sales Representative', 'sales_rep', 'PI_VERIFIED', `Approved PI Revision #${latestRev.revisionNumber} for Order #${order.id}`, getClientIp(req));
    saveDatabase(db);

    return res.json({
      success: true,
      approvedPi: latestRev,
      order
    });
  });

  // Approved PI WhatsApp Share Payload (Strictly Approved File + Exact Accounting Message)
  router.get('/orders/:id/pi/share-data', async (req: Request, res: Response) => {
    const db = ensureCrmDataInitialized(getDatabase());
    const { id } = req.params;

    const loaded = await loadOrderForWorkflowMutation(db, id);
    if (loaded.unavailable) return res.status(503).json({ error: 'ORDER_SQL_READ_UNAVAILABLE' });
    const order = loaded.order;
    if (!order) {
      return res.status(404).json({ error: 'Master Order not found.' });
    }

    if (!order.currentApprovedPi) {
      return res.status(400).json({ error: 'No approved PI is available for this order yet.' });
    }

    logAudit(db, order.salesRepName || 'Sales Rep', 'sales_rep', 'PI_SHARED', `Shared approved PI Revision #${order.currentApprovedPi.revisionNumber} to customer ${order.customerShopName}`, getClientIp(req));
    saveDatabase(db);

    const approvedPayment = (order.currentApprovedPi as any).paymentBreakdown || {};
    const paymentBreakdown = {
      paymentMode: approvedPayment.paymentMode,
      bankAmount: Number.isFinite(Number(approvedPayment.bankAmount)) ? Number(approvedPayment.bankAmount) : 0,
      cashAmount: Number.isFinite(Number(approvedPayment.cashAmount)) ? Number(approvedPayment.cashAmount) : 0,
      totalAmount: Number.isFinite(Number(approvedPayment.totalAmount)) ? Number(approvedPayment.totalAmount) : 0
    };

    return res.json({
      success: true,
      customerMobile: order.customerMobile,
      piFileUrl: order.currentApprovedPi.piFileUrl,
      accountingMessage: order.currentApprovedPi.accountingMessage,
      paymentBreakdown
    });
  });

  // ==========================================
  // FACTORY WORKFLOW & MANDATORY PHOTO VALIDATION
  // ==========================================
  router.post('/orders/:id/factory-stage', (req: Request, res: Response) => {
    const db = ensureCrmDataInitialized(getDatabase());
    const { id } = req.params;
    const { stage, newPhotos, notes, updatedBy } = req.body;

    const order = (db.orders || []).find(o => o.id === id || o.masterOrderId === id);
    if (!order) {
      return res.status(404).json({ error: 'Master Order not found.' });
    }

    if (!order.factoryPhotos) order.factoryPhotos = [];

    // Append newly uploaded photos if any
    if (newPhotos && Array.isArray(newPhotos)) {
      newPhotos.forEach((p: any) => {
        if (p.photoUrl) {
          order.factoryPhotos!.push({
            id: `photo-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
            stage: p.stage || 'SKD_HOUSING',
            photoUrl: p.photoUrl,
            uploadedBy: updatedBy || 'Factory Team',
            uploadedAt: new Date().toISOString(),
            notes: p.notes
          });
        }
      });
    }

    // Backend Validation for Mandatory Stage Photos:
    // 1. Moving to packing / packed requires min 1 SKD_HOUSING photo
    if (stage === 'packing' || stage === 'packed') {
      const hasSkdPhoto = order.factoryPhotos.some(p => p.stage === 'SKD_HOUSING');
      if (!hasSkdPhoto) {
        return res.status(400).json({
          error: 'Mandatory Photo Missing: Please upload at least 1 SKD / Housing Material Packing photo before moving to Packing stage.'
        });
      }
    }

    // 2. Moving to dispatch requires min 1 PARCEL photo
    if (stage === 'dispatch') {
      const hasParcelPhoto = order.factoryPhotos.some(p => p.stage === 'PARCEL' || p.stage === 'FINAL_PARCEL') || Boolean(order.parcelPhotoUrl) || Boolean(req.body.parcelPhotoUrl);
      if (!hasParcelPhoto) {
        return res.status(400).json({
          error: 'Mandatory Photo Missing: Please upload at least 1 clear Parcel + Label photo before moving to Dispatch stage.'
        });
      }
    }

    // 3. Moving to completed requires min 1 PARCEL photo and min 1 BILTY photo (unless Local Delivery is selected)
    if (stage === 'completed') {
      const isLocal = Boolean(order.isLocalDelivery || order.noBiltyRequired || req.body.isLocalDelivery || req.body.noBiltyRequired);
      const hasParcelPhoto = order.factoryPhotos.some(p => p.stage === 'PARCEL' || p.stage === 'FINAL_PARCEL') || Boolean(order.parcelPhotoUrl) || Boolean(req.body.parcelPhotoUrl);
      if (!hasParcelPhoto) {
        return res.status(400).json({
          error: 'Mandatory Photo Missing: Please upload at least 1 clear Parcel Box photo.'
        });
      }

      if (!isLocal) {
        const hasBiltyPhoto = order.factoryPhotos.some(p => p.stage === 'BILTY' || p.stage === 'BILTY_RECEIPT') || Boolean(order.biltyPhotoUrl) || Boolean(req.body.biltyPhotoUrl);
        if (!hasBiltyPhoto) {
          return res.status(400).json({
            error: 'Mandatory Photo Missing: Please upload at least 1 Bilty / Transport LR photo before marking order Completed (or select Local Delivery).'
          });
        }
      }

      order.isLocalDelivery = isLocal;
      order.noBiltyRequired = isLocal;
    }

    if (!checkAndBumpOrderVersionRequest(req, res, db, order)) return;
    order.factoryStage = stage;
    if (['qc', 'qc_inspection', 'billing', 'packing', 'packed', 'parcel_packed', 'dispatch', 'completed'].includes(stage)) {
      queueOrderForAccountingBilling(db, order, `entered factory stage ${stage}`);
    }

    appendOrderAudit(
      order,
      `STAGE_${stage.toUpperCase()}`,
      `Stage Moved to ${stage.replace('_', ' ').toUpperCase()}`,
      `Factory team advanced order to stage ${stage}. Notes: ${notes || 'Stage requirements verified'}`,
      updatedBy || 'Factory Manager',
      'FACTORY_MANAGER',
      { stage, notes }
    );
    logAudit(db, updatedBy || 'Factory Manager', 'factory_manager', 'STAGE_UPDATE', `Order #${order.id} factory stage updated to: ${stage}`, getClientIp(req));
    if (String(notes || '').trim()) (order as any).factoryStageInstructions = String(notes).trim();
    appendWorkflowInstruction(order, notes, 'FACTORY_STAGE', 'Factory stage', updatedBy || 'System', 'FACTORY_MANAGER');
    saveDatabase(db);

    return res.json({
      success: true,
      stage: order.factoryStage,
      factoryPhotos: order.factoryPhotos,
      order
    });
  });

  // 0. Sales Rep / Admin: Pre-Factory Order Editing (Allowed only before Factory routes or accepts order)
  const markPiRevisionPendingFromEdit = (db: any, order: any, actorName: string, actorRole: string) => {
    order.piRequired = true;
    order.piStatus = 'PI_REVISION_REQUIRED';
    const requestedAt = new Date().toISOString();
    if (!Array.isArray(order.piRevisions)) order.piRevisions = [];
    if (order.piRevisions.length === 0 && (order.currentApprovedPi || order.piFileUrl)) {
      const legacyPi = order.currentApprovedPi || {
        id: `legacy-pi-${order.id}-${Date.now()}`,
        revisionNumber: 1,
        piFileUrl: order.piFileUrl,
        paymentBreakdown: (order as any).piPaymentBreakdown,
        accountingMessage: 'Previous PI retained as history after an order change.',
        createdAt: (order as any).piGeneratedAt || requestedAt,
        verified: String(order.piStatus || '').toUpperCase() === 'PI_APPROVED'
      };
      order.piRevisions.push({ ...legacyPi, isCurrentApproved: false, supersededForOrderRevisionAt: requestedAt, supersededForOrderRevisionBy: actorName } as any);
    }
    for (const revision of order.piRevisions) {
      if (revision.isCurrentApproved) {
        revision.isCurrentApproved = false;
        (revision as any).supersededForOrderRevisionAt = requestedAt;
        (revision as any).supersededForOrderRevisionBy = actorName;
      }
    }
    order.currentApprovedPi = undefined;
    order.piFileUrl = undefined;
    (order as any).piPaymentBreakdown = undefined;
    order.piReviewRecommendedAt = new Date().toISOString();
    order.piReviewReason = 'Order was edited and the user requested a Proforma Invoice revision.';
    if (!db.notifications) db.notifications = [];
    db.notifications.unshift({
      id: `notif-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      recipientRole: 'ACCOUNTING',
      title: 'PI Change Requested',
      message: `Order #${order.masterOrderId || order.id} was edited. Please create a revised Proforma Invoice.`,
      type: 'pi',
      masterOrderId: order.masterOrderId || order.id,
      read: false,
      createdAt: new Date().toISOString()
    });
    appendOrderAudit(
      order,
      'PI_REVISION_REQUESTED',
      'Proforma Invoice change requested',
      `A revised PI was requested by ${actorName} after editing this order.`,
      actorName,
      actorRole,
      { requestedBy: actorName }
    );
  };

  const handleEditPreFactoryOrder = async (req: Request, res: Response) => {
    const db = ensureCrmDataInitialized(getDatabase());
    const { id } = req.params;
    const { items, customerId, customerShopName, factoryInstructions, piInstructions, notes, deliveryTimeline, emergencyProduction, updatedBy, needChangeInPi, generatePiHere } = req.body;

    const order = (db.orders || []).find(o => o.id === id || o.masterOrderId === id);
    if (!order) {
      return res.status(404).json({ error: 'Order not found.' });
    }

    // Permission and ownership check for Sales Representative
    const permCheck = checkSalesRepOrderEditPermission(req, db, order, true);
    if (!permCheck.allowed) {
      return res.status(403).json({ error: permCheck.error || 'Permission denied.' });
    }

    // Security check: Only allow editing BEFORE Factory accepts/routes the order
    if (order.factoryDivision || order.factoryAcceptanceStatus === 'FULL_ACCEPTED' || (order.factoryStage && order.factoryStage !== 'order_confirmed' && order.factoryStage !== 'new_order')) {
      return res.status(400).json({ error: 'This order has already been accepted/routed by the Factory and can no longer be edited.' });
    }

    const selectedCustomer = customerId
      ? (db.customers || []).find(customer => String(customer.id) === String(customerId))
      : undefined;
    if (customerId && !selectedCustomer) return res.status(400).json({ error: 'Selected customer was not found.' });
    const beforeOrderSnapshot = JSON.parse(JSON.stringify(order));
    const beforeNotifications = Array.isArray(db.notifications) ? [...db.notifications] : undefined;
    const beforeAuditLogs = Array.isArray(db.auditLogs) ? [...db.auditLogs] : undefined;
    const beforeDashboardAlerts = Array.isArray(db.settings?.dashboardAlerts) ? [...db.settings.dashboardAlerts] : undefined;
    const orderNumber = order.masterOrderId || order.id;
    const relatedJournalSnapshots = (db.stockJvRecords || [])
      .filter((record: any) => String(record.orderId || '') === String(order.id) || String(record.masterOrderId || '') === String(orderNumber))
      .map((record: any) => ({ record, snapshot: JSON.parse(JSON.stringify(record)) }));
    const editor = (req as any).user || {};
    const actorRole = String(editor.role || 'SALES_REPRESENTATIVE').toUpperCase();
    const editorName = String(editor.name || editor.identifier || editor.userId || 'Sales Representative');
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
    applyOrderEditsAndAudit(order, { customerShopName: selectedShopName, items }, editorName, actorRole);
    order.isModifiedBySalesRep = true;
    order.isModifiedByAdmin = false;
    order.modifiedAt = new Date().toISOString();
    if (order.recoveryIncomplete) {
      const activeItems = (order.items || []).filter((item: any) =>
        !item?.isRejected && item?.status !== 'rejected' && Number(item?.quantity) > 0
      );
      const hasUsableItems = activeItems.some((item: any) =>
        !item?.recoveryPlaceholder && String(item?.modelNumber || '') !== 'RECOVERY-PENDING'
      );
      const hasRecoveryPlaceholder = activeItems.some((item: any) =>
        item?.recoveryPlaceholder || String(item?.modelNumber || '') === 'RECOVERY-PENDING'
      );
      if (hasUsableItems && !hasRecoveryPlaceholder) {
        order.recoveryIncomplete = false;
        order.recoveryIncompleteAt = undefined;
        order.notes = String(order.notes || '').replace('Recovery placeholder: add order item details before routing or processing this order.', '').trim() || undefined;
      }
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

    if (Array.isArray(items) && items.length > 0) {
      // Recalculate quantities based on active (non-rejected) items
      const activeItems = (order.items || []).filter((it: any) => !it.isRejected && it.status !== 'rejected');
      const totalQty = activeItems.reduce((acc: number, it: any) => acc + (Number(it.quantity) || 0), 0);
      order.totalQuantity = `${totalQty} Units`;
      order.totalOrderedQty = totalQty;
      order.totalDeliverableQty = totalQty;
      order.acceptedQuantity = totalQty;
      order.toManufactureQty = Math.max(0, totalQty - (Number(order.readyStockQty) || 0));
    }

    if (factoryInstructions !== undefined) order.factoryInstructions = factoryInstructions ? String(factoryInstructions).trim() : undefined;
    if (piInstructions !== undefined) order.piInstructions = piInstructions ? String(piInstructions).trim() : undefined;
    if (notes !== undefined) order.notes = notes ? String(notes).trim() : undefined;

    if (deliveryTimeline !== undefined) {
      const tl = Number(deliveryTimeline);
      order.deliveryTimeline = tl;
      const orderDate = order.createdAt ? new Date(order.createdAt) : new Date();
      order.dueDate = new Date(orderDate.getTime() + tl * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
    }
    if (emergencyProduction !== undefined) {
      order.emergencyProduction = Boolean(emergencyProduction);
    }

    appendOrderAudit(
      order,
      'ORDER_UPDATED',
      'Order Edited Before Factory Acceptance',
      `Order specifications/quantities updated by ${editorName} prior to factory floor acceptance.`,
      editorName,
      actorRole,
      { itemsCount: order.items.length, totalQuantity: order.totalQuantity }
    );

    recommendPiReviewAfterChange(db, order, String(editorName), previousItemSnapshot);
    if (needChangeInPi && !generatePiHere) {
      markPiRevisionPendingFromEdit(db, order, editorName, actorRole);
    }
    reopenAccountingReviewAfterOrderEdit(db, order, String(editorName), previousOrderRevisionSnapshot);
    logAudit(db, editorName, actorRole.toLowerCase(), 'ADMIN_ACTION', `Edited pre-factory order ${id}`, getClientIp(req));
    appendWorkflowInstruction(order, factoryInstructions, 'FACTORY_ROUTING', 'Factory / delivery instructions', editorName, actorRole);
    appendWorkflowInstruction(order, piInstructions, 'ORDER_PI', 'Order PI instructions', editorName, actorRole);
    appendWorkflowInstruction(order, notes, 'ORDER_EDIT', 'Order edit instructions', editorName, actorRole);

    // Persist one recipient-scoped blocking review event with the order edit.
    const eventId = crypto.randomUUID();
    const changes = describeOrderEditDiff(beforeOrderSnapshot, order);
    const reviewRecipients = getOrderEditReviewRecipients(db.members || [], beforeOrderSnapshot, order);
    appendOrderAudit(
      order,
      'ORDER_MODIFIED',
      'Order Modified Before Factory Acceptance',
      `Order #${orderNumber} was edited by ${editorName}; assigned operational staff must review the exact changes.`,
      editorName,
      actorRole,
      { eventId, changes, itemsCount: order.items.length, totalQuantity: order.totalQuantity }
    );
    if (!db.settings) db.settings = {};
    if (!Array.isArray(db.settings.dashboardAlerts)) db.settings.dashboardAlerts = [];
    const editedAt = new Date().toISOString();
    if (reviewRecipients.length > 0) {
      if (!Array.isArray(db.notifications)) db.notifications = [];
      pendingOrderEditReviewEventIds.add(eventId);
      db.settings.dashboardAlerts.unshift({
        id: eventId,
        eventId,
        eventType: 'ORDER_MODIFIED',
        title: `Order #${orderNumber} changed · Review required`,
        orderId: orderNumber,
        masterOrderId: orderNumber,
        customerShopName: order.customerShopName || order.shopName || order.customerName || '',
        customerName: order.customerName || '',
        message: `Order #${orderNumber} was edited by ${editorName}. Review every listed change before continuing.`,
        division: String(order.factoryDivision || (order as any).division || 'PRODUCTION_LINE').toUpperCase(),
        targetDepartment: String(order.factoryDivision || '').toUpperCase() === 'RAW_MATERIAL' ? 'Storehouse / Storekeeper' : 'Production Line',
        targetStage: String(order.factoryStage || 'new_order'),
        targetDivision: String(order.factoryDivision || (order as any).division || 'PRODUCTION_LINE').toUpperCase(),
        updatedBy: editorName,
        updatedByRole: actorRole,
        createdAt: editedAt,
        details: [
          `Editor: ${editorName} (${actorRole})`,
          `Edited at: ${new Date(editedAt).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })} (Asia/Kolkata)`,
          ...(changes.length ? changes : ['No business fields changed.'])
        ],
        changeRows: buildOrderEditReviewRows(beforeOrderSnapshot, order, true),
        colorVariant: actorRole === 'MAIN_ADMIN' || actorRole === 'ADMIN' ? 'admin-edit' : 'rep-edit',
        recipientIds: reviewRecipients.map(recipient => recipient.id),
        recipientDetails: reviewRecipients,
        acknowledgedBy: [],
        requiresAcknowledgement: true
      });
      for (const recipient of reviewRecipients) {
        db.notifications.unshift({
          id: `notif-order-edit-${eventId}-${recipient.id}`,
          recipientId: recipient.id,
          recipientRole: recipient.role as AppNotificationRecord['recipientRole'],
          title: `Order #${orderNumber} changed · Review required`,
          message: `Edited by ${editorName} (${actorRole}). Review the changed order rows.`,
          type: 'modification',
          masterOrderId: orderNumber,
          customerShopName: order.customerShopName || order.customerName || '',
          customerName: order.customerName || '',
          eventKey: `order-edit:${eventId}:${recipient.id}`,
          details: changes.filter((line: string) => String(recipient.role).toUpperCase() === 'ACCOUNTING' || !/quoted price|unit price|selling price|price\s*:/i.test(line)),
          changeRows: buildOrderEditReviewRows(beforeOrderSnapshot, order, String(recipient.role).toUpperCase() === 'ACCOUNTING'),
          colorVariant: actorRole === 'MAIN_ADMIN' || actorRole === 'ADMIN' ? 'admin-edit' : 'rep-edit',
          read: false,
          readBy: [],
          acknowledgedBy: [],
          createdAt: editedAt
        });
      }
      db.notifications = (db.notifications || []).slice(0, 5000);
      db.settings.dashboardAlerts = db.settings.dashboardAlerts.slice(0, 5000);
    }
    logAudit(db, editorName, actorRole.toLowerCase(), 'ADMIN_ACTION',
      `Edited pre-factory order ${id}; review event ${eventId} targets ${reviewRecipients.length} operational user(s).`, getClientIp(req));

    try {
      const persisted = await saveDatabase(db);
      if (persisted === false) {
        rollbackEdit();
        return res.status(503).json({ error: 'PERSISTENCE_FAILED', message: 'Order edit was not confirmed in storage. Refresh before retrying.' });
      }
      return res.json({ success: true, order, reviewEventId: eventId, reviewRecipientIds: reviewRecipients.map(recipient => recipient.id) });
    } catch (saveError) {
      rollbackEdit();
      console.error('[Order Edit] Pre-factory order edit could not be committed:', saveError);
      return res.status(503).json({ error: 'PERSISTENCE_FAILED', message: 'Order edit was not confirmed in storage. Refresh before retrying.' });
    } finally {
      if (reviewRecipients.length > 0) pendingOrderEditReviewEventIds.delete(eventId);
    }

  };

  router.put('/orders/:id/edit-pre-factory', handleEditPreFactoryOrder);
  router.post('/orders/:id/edit-pre-factory', handleEditPreFactoryOrder);

  // 1. Factory Manager: Dual Division Routing ([PRODUCTION LINE] vs [RAW MATERIAL / SKD LINE])
  router.post('/orders/:id/route-division', requireRoles('FACTORY_MANAGER'), (req: Request, res: Response) => {
    const db = ensureCrmDataInitialized(getDatabase());
    const { id } = req.params;
    const { division, notes, updatedBy } = req.body;
    const requestedMemberId = String(req.body?.memberId || '').trim();

    const order = (db.orders || []).find(o => o.id === id || o.masterOrderId === id);
    if (!order) {
      return res.status(404).json({ error: 'Master Order not found.' });
    }

    if (!enforceWorkflowTransition(req, res, db, order, ['new_order', 'order_confirmed', 'material_skd'], ['FACTORY_MANAGER'])) return;
    if (division !== 'PRODUCTION_LINE' && division !== 'RAW_MATERIAL') {
      return res.status(400).json({ error: 'Invalid division. Must be PRODUCTION_LINE or RAW_MATERIAL.' });
    }
    const requiredRole = division === 'RAW_MATERIAL' ? 'STORE_KEEPER_WAREHOUSE' : 'PRODUCTION_TEAM';
    const assignedMember = requestedMemberId ? (db.members || []).find((member: any) =>
      String(member.id) === requestedMemberId && member.status !== 'inactive' && member.role === requiredRole
    ) : null;
    if (!assignedMember) return res.status(400).json({ error: 'Select an active staff member for the chosen division.' });

    if (!checkAndBumpOrderVersionRequest(req, res, db, order)) return;
    const activeItems = (order.items || []).filter((it: any) => !it.isRejected && it.status !== 'rejected');
    const totalQty = activeItems.length > 0
      ? activeItems.reduce((acc: number, it: any) => acc + (Number(it.quantity) || 0), 0)
      : (parseInt(String(order.totalQuantity).replace(/[^0-9]/g, '')) || 100);

    order.factoryDivision = division;
    order.orderSource = division === 'PRODUCTION_LINE' ? 'PRODUCTION' : 'DIRECT_SKD';
    order.responsibleMemberId = String(assignedMember.id);
    order.responsibleMemberName = String(assignedMember.name);
    order.responsibleDepartment = String(assignedMember.role);
    order.factoryAcceptanceStatus = 'FULL_ACCEPTED';
    order.acceptedQuantity = totalQty;
    order.totalOrderedQty = totalQty;
    order.totalDeliverableQty = totalQty;

    const hasZeroToMake = (order.toManufactureQty === 0 && (order.readyStockQty || 0) > 0) ||
      (order.readyStockQty !== undefined && order.readyStockQty >= totalQty && order.readyStockQty > 0) ||
      (order.items && order.items.length > 0 && order.items.every((it: any) => it.isRejected || it.toManufactureQty === 0));

    if (division === 'PRODUCTION_LINE' && hasZeroToMake) {
      // 0 to manufacture -> 100% ready stock available!
      // Bypasses SKD/Store completely and routes directly to QC stage!
      order.factoryDivision = 'PRODUCTION_LINE';
      order.orderSource = 'PRODUCTION';
      order.factoryStage = 'qc_inspection';
      queueOrderForAccountingBilling(db, order, 'entered Quality Control with ready stock');
      order.productionStatus = 'STARTED';
      order.materialStatus = 'FULL_ISSUED';
      order.toManufactureQty = 0;
      order.readyStockQty = totalQty;
      order.materialIssuedQty = totalQty;
      (order as any).materialIssuedBy = 'Auto-Bypassed (100% Ready Stock Available)';
      (order as any).materialAcceptedByFactory = true;
      (order as any).materialAcceptedAt = new Date().toISOString();
      (order as any).storeCompleted = true;
      if (db.materialRequests) {
        db.materialRequests = db.materialRequests.filter(m => m.masterOrderId !== (order.masterOrderId || order.id));
      }
    } else if (division === 'PRODUCTION_LINE') {
      order.factoryStage = 'order_confirmed';
      order.productionStatus = 'PENDING';
      order.materialStatus = 'PENDING';
    } else {
      order.factoryStage = 'material_skd';
      order.materialStatus = 'PENDING';

      const activeItemsForMat = (order.items || []).filter((i: any) => !i.isRejected && i.status !== 'rejected' && !i.rejected);
      // Create Store Keeper Material Request for SKD components
      if (!db.materialRequests) db.materialRequests = [];
      const existingSkdRequest = db.materialRequests.find(entry => entry.masterOrderId === (order.masterOrderId || order.id));
      if (existingSkdRequest) {
        existingSkdRequest.productModel = activeItemsForMat[0]?.modelNumber || order.items?.[0]?.modelNumber || 'SKD Kit Model';
        existingSkdRequest.requiredMaterial = activeItemsForMat.map(i => `${i.productName || i.modelNumber} (${i.modelNumber}): Qty ${i.quantity}`).join('; ');
        existingSkdRequest.requestedQuantity = totalQty;
        existingSkdRequest.balanceQuantity = totalQty;
        existingSkdRequest.status = 'PENDING';
        existingSkdRequest.requesterId = updatedBy || 'factory_mgr';
        existingSkdRequest.requesterName = updatedBy || 'Factory Head';
      } else db.materialRequests.unshift({
        id: `mat-req-${Date.now()}`,
        masterOrderId: order.masterOrderId || order.id,
        productModel: activeItemsForMat[0]?.modelNumber || order.items?.[0]?.modelNumber || 'SKD Kit Model',
        materialType: 'SKD',
        requiredMaterial: activeItemsForMat.map(i => `${i.productName || i.modelNumber} (${i.modelNumber}): Qty ${i.quantity}`).join('; '),
        requestedQuantity: totalQty,
        availableQuantity: totalQty,
        issuedQuantity: 0,
        balanceQuantity: totalQty,
        status: 'PENDING',
        requesterId: updatedBy || 'factory_mgr',
        requesterName: updatedBy || 'Factory Head',
        createdAt: new Date().toISOString()
      });
    }

    appendOrderAudit(
      order,
      'DIVISION_ROUTED',
      `Order Routed to ${division === 'PRODUCTION_LINE' ? 'Production Line' : 'Raw Material / SKD Line'}`,
      `Factory Head ${updatedBy || 'Kishore Patel'} routed Order #${order.masterOrderId || order.id} to ${division === 'PRODUCTION_LINE' ? 'Production Line' : 'Store Keeper (SKD Line)'}. Notes: ${notes || 'Division assigned'}`,
      updatedBy || 'Factory Head',
      'FACTORY_MANAGER',
      { division, totalQty, assignedMemberId: String(assignedMember.id), assignedMemberName: String(assignedMember.name), assignedDepartment: String(assignedMember.role) }
    );

    logAudit(db, updatedBy || 'Factory Head', 'factory_manager', 'STAGE_UPDATE', 
      `Routed Order #${order.masterOrderId || order.id} to ${division}`, 
      getClientIp(req)
    );
    const routedRole = order.factoryDivision === 'RAW_MATERIAL' ? 'STORE_KEEPER_WAREHOUSE' : (hasZeroToMake ? 'ACCOUNTING' : 'PRODUCTION_TEAM');
    const routedMessage = `Order #${order.masterOrderId || order.id} from ${order.customerShopName || order.customerName} has been routed to ${order.factoryDivision === 'RAW_MATERIAL' ? 'the SKD / Store Keeper line' : 'the Production Line'}.`;
    addUserNotification(db, String(assignedMember.id), assignedMember.role, 'New factory order assigned', routedMessage, {
      type: 'factory', masterOrderId: order.masterOrderId || order.id,
      targetStage: String(order.factoryStage || 'order_confirmed'), targetDivision: String(order.factoryDivision || division),
      customerShopName: order.customerShopName, customerName: order.customerName
    });
    if (String(notes || '').trim()) {
      (order as any).factoryRoutingNotes = String(notes).trim();
      (order as any).factoryRoutingNoteBy = String(orderAuditContext.getStore()?.actorName || updatedBy || '').trim() || undefined;
    }
    (order as any).workflowGuardVersion = 1;
    appendWorkflowInstruction(order, notes, 'FACTORY_ROUTING', 'Factory routing', updatedBy || 'System', 'FACTORY_MANAGER');
    saveDatabase(db);

    return res.json({
      success: true,
      order,
      message: `Order #${order.masterOrderId || order.id} successfully routed to ${division === 'PRODUCTION_LINE' ? 'Production Line' : 'Raw Material / SKD Line'}!`
    });
  });

  // 2. Production Manager: Check Ready Stock & Enter Manufacturing Qty
  router.post('/orders/:id/production-stock-check', async (req: Request, res: Response) => {
    const db = ensureCrmDataInitialized(getDatabase());
    const { id } = req.params;
    const { readyStockQty, manufacturingQty, itemStockSplits, notes, updatedBy, finishedStockChangeRequested, finishedStockChangeQty, finishedStockChangeNotes } = req.body;
    const requestedStoreKeeperId = String(req.body?.storeKeeperId || '').trim();

    const loaded = await loadOrderForWorkflowMutation(db, id, true);
    if (loaded.unavailable) return res.status(503).json({ error: 'Order SQL read failed. Refresh the stock check and try again.' });
    const order = loaded.order;
    const issueReadyStock = req.body.readyStockIssue === true;
    const readyStockOnly = issueReadyStock && req.body.readyStockOnly === true;
    if (!order) {
      return res.status(404).json({ error: 'Master Order not found.' });
    }
    if (order.factoryDivision && order.factoryDivision !== 'PRODUCTION_LINE' && order.orderSource !== 'PRODUCTION') return res.status(409).json({ error: 'Stock check is only valid for Production Line orders.', code: 'ORDER_WORKFLOW_STAGE_CONFLICT' });
    if (!enforceWorkflowTransition(req, res, db, order, ['order_confirmed'], ['PRODUCTION_TEAM'])) return;
    if (finishedStockChangeRequested === true && order.finishedStockChangeRequest?.status === 'POSTED') {
      return res.status(409).json({ error: 'A posted finished stock change is historical; create a new order for another conversion.' });
    }
    const activeStoreKeepers = (db.members || []).filter((member: any) =>
      member.status !== 'inactive' && normalizeRole(member.role) === 'STORE_KEEPER_WAREHOUSE'
    );
    let assignedStoreKeeper = requestedStoreKeeperId
      ? activeStoreKeepers.find((member: any) => String(member.id) === requestedStoreKeeperId)
      : undefined;
    if (requestedStoreKeeperId && !assignedStoreKeeper) {
      return res.status(400).json({ error: 'The selected Store Keeper is inactive or unavailable. Refresh the list and try again.' });
    }
    // Preserve compatibility with an already-open client while there is exactly one active Store Keeper.
    if (!requestedStoreKeeperId && activeStoreKeepers.length === 1) assignedStoreKeeper = activeStoreKeepers[0];
    const orderBeforeVersionCheck = JSON.parse(JSON.stringify(order));
    if (issueReadyStock && (!Array.isArray(itemStockSplits) || itemStockSplits.length !== (order.items || []).length ||
        itemStockSplits.some((split: any, index: number) => {
          const item = order.items[index];
          const quantity = Number(split?.readyStockQty);
          return !split || (item.id && split.id !== item.id) || !Number.isFinite(quantity) ||
            quantity < 0 || quantity > Number(item.quantity) || (split.isRejected && !(item.isRejected || item.status === 'rejected' || item.rejected));
        }))) {
      return res.status(400).json({ error: 'Enter a ready stock quantity from zero to the ordered quantity for every item.' });
    }
    if (!checkAndBumpOrderVersionRequest(req, res, db, order)) return;

    if (Array.isArray(itemStockSplits) && itemStockSplits.length > 0 && Array.isArray(order.items)) {
      // Ensure all items in order have unique, persistent ids
      order.items.forEach((it: any, iIdx: number) => {
        if (!it.id) {
          it.id = `item-${order.masterOrderId || order.id}-${iIdx + 1}`;
        }
      });

      itemStockSplits.forEach((split: any, idx: number) => {
        // Safe row-wise matching priority:
        let targetItem: any = null;
        if (split.id) {
          targetItem = order.items.find((it: any) => it.id && it.id === split.id);
        }
        if (!targetItem && typeof split.itemIndex === 'number' && order.items[split.itemIndex]) {
          targetItem = order.items[split.itemIndex];
        }
        if (!targetItem && order.items[idx]) {
          targetItem = order.items[idx];
        }
        if (!targetItem && split.modelNumber) {
          targetItem = order.items.find((it: any) =>
            it.modelNumber === split.modelNumber && 
            (it.productName === split.productName || it.variant === split.variant)
          );
        }
        if (!targetItem) {
          targetItem = order.items.find((it: any) => it.modelNumber === split.modelNumber);
        }

        if (targetItem) {
          const isRej = Boolean(split.isRejected || split.status === 'rejected' || targetItem.isRejected || targetItem.status === 'rejected' || targetItem.rejected);
          if (isRej) {
            targetItem.isRejected = true;
            targetItem.status = 'rejected';
            targetItem.rejected = true;
            targetItem.readyStockQty = 0;
            targetItem.toManufactureQty = 0;
            targetItem.materialRequestQty = 0;
            targetItem.requiresProduction = false;
            targetItem.finishedStockChangeQty = 0;
            targetItem.issuedQuantity = 0;
          } else {
            // Classify from the saved order item on the server. Client-supplied
            // flags cannot turn ready-made inventory into manufactured output.
            targetItem.requiresProduction = isProductionLineManufacturedItem(targetItem);
            const orderedItemQty = Math.max(0, Number(targetItem.quantity) || 0);
            targetItem.readyStockQty = (targetItem.requiresProduction || issueReadyStock)
              ? Math.min(orderedItemQty, Math.max(0, Number(split.readyStockQty) || 0))
              : 0;
            targetItem.toManufactureQty = targetItem.requiresProduction && !readyStockOnly
              ? Math.max(0, orderedItemQty - targetItem.readyStockQty)
              : 0;
            targetItem.materialRequestQty = targetItem.requiresProduction
              ? targetItem.toManufactureQty
              : issueReadyStock ? 0 : orderedItemQty;
            targetItem.finishedStockChangeQty = 0;
          }
        }
      });
    }

    const activeItems = (order.items || []).filter((it: any) => !it.isRejected && it.status !== 'rejected' && !it.rejected);
    const calculatedReady = activeItems.some((it: any) => it.readyStockQty !== undefined)
      ? activeItems.reduce((sum: number, it: any) => sum + (Number(it.readyStockQty) || 0), 0)
      : Math.max(0, Number(readyStockQty) || 0);

    const calculatedManufacture = activeItems.some((it: any) => it.requiresProduction !== undefined)
      ? activeItems.reduce((sum: number, it: any) => sum + (it.requiresProduction ? (Number(it.toManufactureQty) || 0) : 0), 0)
      : activeItems.some((it: any) => it.toManufactureQty !== undefined)
        ? activeItems.reduce((sum: number, it: any) => sum + (Number(it.toManufactureQty) || 0), 0)
        : Math.max(0, Number(manufacturingQty) || 0);

    const calculatedMaterialRequest = activeItems.some((it: any) => it.requiresProduction !== undefined)
      ? activeItems.reduce((sum: number, it: any) => sum + (Number(it.materialRequestQty) || 0), 0)
      : Math.max(0, Number(req.body?.materialRequestQty) || calculatedManufacture);

    const rQty = calculatedReady;
    const mQty = calculatedManufacture;
    const requestQty = calculatedMaterialRequest;
    if (requestQty > 0 && !assignedStoreKeeper) {
      Object.assign(order, orderBeforeVersionCheck);
      return res.status(400).json({ error: 'Select an active Store Keeper before submitting a production material request.' });
    }
    const totalOrderedSum = activeItems.reduce((sum: number, it: any) => sum + (Number(it.quantity) || 0
), 0);
    if (issueReadyStock) order.readyStockIssue = true;
    const directPacking = issueReadyStock && requestQty === 0 && !finishedStockChangeRequested;
    if (issueReadyStock && rQty + requestQty <= 0) {
      Object.assign(order, orderBeforeVersionCheck);
      return res.status(400).json({ error: 'Enter a ready stock quantity greater than zero before sending to Packing.' });
    }
    const delivQty = issueReadyStock ? rQty + requestQty : totalOrderedSum || (rQty + mQty);

    order.readyStockQty = rQty;
    order.toManufactureQty = mQty;
    order.materialRequestedQty = requestQty;
    if (requestQty > 0 && assignedStoreKeeper) {
      order.materialStoreKeeperId = String(assignedStoreKeeper.id);
      order.materialStoreKeeperName = String(assignedStoreKeeper.name || '');
      order.materialRequestOriginMemberId = String(order.responsibleMemberId || '');
      order.materialRequestOriginMemberName = String(order.responsibleMemberName || '');
    } else if (mQty === 0) {
      order.materialStoreKeeperId = undefined;
      order.materialStoreKeeperName = undefined;
    }
    order.totalDeliverableQty = delivQty;
    order.productionRequisitionNotes = requestQty > 0 ? String(notes || '').trim() : '';
    (order as any).productionRequisitionNoteBy = order.productionRequisitionNotes
      ? String(orderAuditContext.getStore()?.actorName || updatedBy || '').trim() || undefined
      : undefined;
    const requestFinishedChange = finishedStockChangeRequested === true;
    const cleanFinishedChangeNotes = String(finishedStockChangeNotes || '').trim();
    const requestedFinishedChangeQty = requestFinishedChange
      ? parseFinishedStockChangeQuantity(cleanFinishedChangeNotes, rQty)
      : 0;
    activeItems.forEach((item: any) => { item.finishedStockChangeQty = 0; });
    if (requestFinishedChange && rQty <= 0) {
      Object.assign(order, orderBeforeVersionCheck);
      return res.status(400).json({ error: 'Finished stock change requires at least one ready finished piece.' });
    }
    if (requestFinishedChange && (!Number.isSafeInteger(requestedFinishedChangeQty) || requestedFinishedChangeQty <= 0 || requestedFinishedChangeQty > rQty)) {
      Object.assign(order, orderBeforeVersionCheck);
      return res.status(400).json({ error: 'Include an unambiguous changed-piece quantity in the description and keep it within ready finished stock.' });
    }
    if (requestFinishedChange && cleanFinishedChangeNotes.length < 5) {
      Object.assign(order, orderBeforeVersionCheck);
      return res.status(400).json({ error: 'Describe the finished stock change (at least 5 characters).' });
    }
    const finishedOrderKey = order.masterOrderId || order.id;
    if (requestFinishedChange) {
      const finishedItems = [{
        id: `finished-change-${finishedOrderKey}`,
        modelNumber: 'Finished stock conversion',
        productName: activeItems.filter((item: any) => item.requiresProduction).map((item: any) => String(item.productName || item.modelNumber || 'Finished product')).join(', ') || 'Finished stock conversion',
        quantity: rQty,
        changeQuantity: requestedFinishedChangeQty
      }];
      order.finishedStockChangeRequest = {
        status: 'PENDING', readyStockQty: rQty, changeQuantity: requestedFinishedChangeQty, notes: cleanFinishedChangeNotes,
        items: finishedItems, requestedAt: new Date().toISOString(),
        requestedBy: String(orderAuditContext.getStore()?.actorName || updatedBy || 'Unknown').trim()
      } as any;
      if (!db.stockGeneral) db.stockGeneral = [];
      const oldFinishedEntry = db.stockGeneral.find((entry: any) => entry.masterOrderId === finishedOrderKey && entry.recordType === 'FINISHED_STOCK_CHANGE');
      const entry: any = {
        id: oldFinishedEntry?.id || `sg-finish-${Date.now()}`, masterOrderId: finishedOrderKey,
        productModel: finishedItems.map((item: any) => item.productName).join(', ') || 'Finished stock conversion',
        materialType: 'FINISHED_STOCK_CHANGE', quantity: requestedFinishedChangeQty, readyStockQty: rQty, status: 'PENDING',
        recordType: 'FINISHED_STOCK_CHANGE', finishedStockChangeNotes: cleanFinishedChangeNotes,
        finishedStockChangeNoteBy: String(orderAuditContext.getStore()?.actorName || updatedBy || 'Unknown').trim(),
        date: new Date().toLocaleDateString('en-GB'), createdAt: new Date().toISOString()
      };
      if (oldFinishedEntry) Object.assign(oldFinishedEntry, entry);
      else db.stockGeneral.unshift(entry);
    } else if (order.finishedStockChangeRequest?.status === 'PENDING') {
      order.finishedStockChangeRequest.status = 'CANCELLED';
      const oldFinishedEntry = (db.stockGeneral || []).find((entry: any) =>
        entry.masterOrderId === finishedOrderKey && entry.recordType === 'FINISHED_STOCK_CHANGE' && String(entry.status || '').toUpperCase() === 'PENDING'
      );
      if (oldFinishedEntry) {
        oldFinishedEntry.status = 'CANCELLED';
        oldFinishedEntry.terminationReason = 'Production Manager withdrew the finished stock change request.';
        oldFinishedEntry.terminatedBy = updatedBy || 'Production Manager';
        oldFinishedEntry.terminatedAt = new Date().toISOString();
      }
    }

    if (requestQty === 0) {
      // No Store Keeper materials are required; route the ready stock directly to QC.
      // Bypasses SKD/Raw Material division completely and moves directly to QC stage!
      order.factoryDivision = 'PRODUCTION_LINE';
      order.orderSource = 'PRODUCTION';
      order.factoryStage = directPacking ? 'packing' : 'qc_inspection';
      if (directPacking) {
        order.totalQuantity = `${rQty} Units`;
        for (const item of activeItems) {
          item.acceptedQuantity = Number(item.readyStockQty) || 0;
          item.issuedQuantity = 0;
          item.actualIssuedQty = 0;
        }
      }
      queueOrderForAccountingBilling(db, order, directPacking ? 'issued ready stock directly to Packing' : 'entered Quality Control with ready stock');
      order.productionStatus = directPacking ? 'COMPLETED' : 'STARTED';
      // Ready stock goes directly to QC and never represents material issued from Store.
      order.materialStatus = 'NOT_APPLICABLE';
      order.materialIssuedQty = 0;
      order.stockJournalStatus = 'NOT_APPLICABLE';
      order.stockJournalQuantity = 0;
      (order as any).materialIssuedBy = undefined;
      (order as any).materialAcceptedByFactory = undefined;
      (order as any).materialAcceptedAt = undefined;
      (order as any).storeCompleted = false;
      // Keep any mistaken legacy Stock General queue row for audit, but remove it from pending work.
      const readyOrderKey = order.masterOrderId || order.id;
      for (const stockEntry of (db.stockGeneral || []).filter((entry: any) =>
        entry.masterOrderId === readyOrderKey && entry.recordType !== 'FINISHED_STOCK_CHANGE' && String(entry.status || '').toUpperCase() === 'PENDING'
      )) {
        stockEntry.status = 'NOT_APPLICABLE';
        stockEntry.terminationReason = '100% ready stock; no material was issued.';
        stockEntry.terminatedBy = updatedBy || 'Production Supervisor';
        stockEntry.terminatedAt = new Date().toISOString();
      }
      // Preserve mistaken request records for audit, while removing them from active Store Keeper work.
      for (const request of (db.materialRequests || []).filter((entry: any) =>
        entry.masterOrderId === readyOrderKey && ['PENDING', 'REQUESTED', 'PARTIAL_ISSUED'].includes(String(entry.status || '').toUpperCase())
      )) {
        request.status = 'NOT_APPLICABLE';
        request.resolutionReason = '100% ready stock; no material required.';
        request.resolvedBy = updatedBy || 'Production Supervisor';
        request.resolvedAt = new Date().toISOString();
      }
      logAudit(db, updatedBy || 'Production Supervisor', 'production_team', 'ADMIN_ACTION', `Order #${order.masterOrderId || order.id} has 0 to manufacture (${rQty} units in ready stock). Bypassed SKD/Store and routed directly to ${directPacking ? 'Packing' : 'QC inspection'}.`, getClientIp(req));
    } else {
      order.factoryStage = 'material_requested';
      order.materialStatus = 'REQUESTED';

    const itemsDescription = activeItems.map((i: any) => {
        const needMake = i.requiresProduction ? (Number(i.toManufactureQty) || 0) : 0;
        const materialRequest = Number(i.materialRequestQty) || 0;
        const ready = Number(i.readyStockQty) || 0;
        const total = Number(i.quantity) || 0;
        return `${i.productName || i.modelNumber}: Ordered ${total} pcs (Ready ${ready} pcs, Need Make ${needMake} pcs, Store Keeper Request ${materialRequest} pcs)`;
      }).join('; ');

      // Request manufacturing material for buildable lines and full ready-made quantities for all other supply types.
      if (!db.materialRequests) db.materialRequests = [];
      const existingReq = db.materialRequests.find(m => m.masterOrderId === (order.masterOrderId || order.id));
      if (existingReq) {
        existingReq.requestedQuantity = requestQty;
        existingReq.balanceQuantity = requestQty;
        existingReq.requiredMaterial = itemsDescription;
        existingReq.productionRequisitionNotes = order.productionRequisitionNotes;
        existingReq.productionRequisitionNoteBy = (order as any).productionRequisitionNoteBy;
        existingReq.storeKeeperId = order.materialStoreKeeperId;
        existingReq.storeKeeperName = order.materialStoreKeeperName;
        existingReq.originMemberId = order.materialRequestOriginMemberId;
        existingReq.originMemberName = order.materialRequestOriginMemberName;
        existingReq.status = 'PENDING';
      } else {
        db.materialRequests.unshift({
          id: `mat-req-${Date.now()}`,
          masterOrderId: order.masterOrderId || order.id,
          productModel: (order as any).productModel || activeItems[0]?.productName || activeItems[0]?.modelNumber || 'HOC Custom',
          materialType: order.orderType === 'SKD' ? 'SKD' : 'RAW_MATERIAL',
          requiredMaterial: itemsDescription,
          requestedQuantity: requestQty,
          availableQuantity: 0,
          issuedQuantity: 0,
          balanceQuantity: requestQty,
          status: 'PENDING',
          requesterId: String(order.responsibleMemberId || 'production_team'),
          requesterName: order.responsibleMemberName || updatedBy || 'Production Team',
          storeKeeperId: order.materialStoreKeeperId,
          storeKeeperName: order.materialStoreKeeperName,
          originMemberId: order.materialRequestOriginMemberId,
          originMemberName: order.materialRequestOriginMemberName,
          productionRequisitionNotes: order.productionRequisitionNotes,
          requestedAt: new Date().toISOString()
        } as any);
      }
    }

    appendOrderAudit(
      order,
      'STOCK_CHECK_DONE',
      requestQty > 0 ? 'Ready Stock Checked & Material Requested' : 'Ready Stock Checked',
      `Production Manager checked stock: Ready Stock = ${rQty}, Manufacturing Deficit = ${mQty}, Total Deliverable = ${delivQty}. ${requestQty > 0 ? 'Material request submitted to Store Keeper.' : 'No Store Keeper issue required.'}`,
      updatedBy || 'Production Supervisor',
      'PRODUCTION_TEAM',
      { readyStockQty: rQty, manufacturingQty: mQty, totalDeliverableQty: delivQty }
    );

    logAudit(db, updatedBy || 'Production Supervisor', 'production_team', 'STAGE_UPDATE',
      `Stock check for Order #${order.masterOrderId || order.id}: Ready=${rQty}, Mfg=${mQty}, Finish change=${requestFinishedChange ? requestedFinishedChangeQty : 0}`,
      getClientIp(req)
    );
    if (requestQty > 0 && assignedStoreKeeper) {
      addUserNotification(db, assignedStoreKeeper.id, assignedStoreKeeper.role, 'New production material request',
        `Order #${order.masterOrderId || order.id} needs ${requestQty} material units following production stock check.`,
        { type: 'factory', masterOrderId: order.masterOrderId || order.id, customerShopName: order.customerShopName, customerName: order.customerName });
    }
    (order as any).workflowGuardVersion = 1;
    if (String(notes || '').trim()) (order as any).productionStockCheckInstructions = String(notes).trim();
    appendWorkflowInstruction(order, notes, 'PRODUCTION_STOCK_CHECK', 'Production stock check / material request', updatedBy || 'System', 'PRODUCTION_TEAM');
    appendWorkflowInstruction(order, finishedStockChangeNotes, 'FINISHED_STOCK_CHANGE', 'Finished stock change', updatedBy || 'System', 'PRODUCTION_TEAM');
    saveDatabase(db);

    return res.json({
      success: true,
      order,
      message: directPacking ? `${rQty} ready units sent to Packing and Billing Pending.` : requestQty > 0 ? `Material request for ${requestQty} units submitted to Store Keeper.` : 'Ready stock sent to QC.'
    });
  });

  // 3. Store Keeper: Material Issue (Full vs Partial Forward with mandatory photo)
  router.post('/orders/:id/store-issue-material', (req: Request, res: Response) => {
    const db = ensureCrmDataInitialized(getDatabase());
    const { id } = req.params;
    const { issueType, issuedQuantity, itemIssuedSplits, photoUrl, photoUrls, notes, updatedBy } = req.body;

    const order = (db.orders || []).find(o => o.id === id || o.masterOrderId === id);
    if (!order) {
      return res.status(404).json({ error: 'Master Order not found.' });
    }

    const issueStages = order.factoryDivision === 'RAW_MATERIAL' || order.orderSource === 'DIRECT_SKD' ? ['material_skd'] : ['material_requested', 'material_issued'];
    if (!enforceWorkflowTransition(req, res, db, order, issueStages, ['STORE_KEEPER_WAREHOUSE'], 'materialStoreKeeperId')) return;
    if (String(order.orderStatus || '').toLowerCase() === 'cancelled' || String(order.factoryStage || '').toLowerCase() === 'cancelled' || String(order.cancellationStatus || '').toUpperCase() === 'APPROVED') {
      return res.status(409).json({ error: 'Cancelled orders cannot issue materials.' });
    }

    const authUser = (req as any).user;
    const authRole = normalizeRole(authUser?.role);
    const actorMember = resolveMemberForAuthenticatedUser(db, authUser);
    const isProductionLineOrder = order.factoryDivision === 'PRODUCTION_LINE' || order.orderSource === 'PRODUCTION';
    const assignedStoreKeeperId = String(order.materialStoreKeeperId || '');
    if (isProductionLineOrder && authRole === 'STORE_KEEPER_WAREHOUSE' && assignedStoreKeeperId &&
        String(actorMember?.id || authUser?.userId || '') !== assignedStoreKeeperId) {
      return res.status(403).json({ error: 'This production material request is assigned to another Store Keeper.' });
    }

    const newReadyStockFlow = isProductionLineOrder && order.readyStockIssue === true;
    if (newReadyStockFlow && (issueType === 'PARTIAL' && (!Array.isArray(itemIssuedSplits) ||
        !itemIssuedSplits.some((split: any) => Number(split.issuedQty) > 0 && (order.items || []).some(item =>
          item.id === split.id && Number(item.materialRequestQty) > 0))))) {
      return res.status(400).json({ error: 'Enter an issued quantity for at least one requested manufacturing item.' });
    }
    if (!checkAndBumpOrderVersionRequest(req, res, db, order)) return;
    if (isProductionLineOrder && authRole === 'STORE_KEEPER_WAREHOUSE' && !assignedStoreKeeperId && actorMember) {
      // Claim a legacy unassigned request when its first Store Keeper starts issuing it.
      order.materialStoreKeeperId = String(actorMember.id);
      order.materialStoreKeeperName = String(actorMember.name || updatedBy || 'Store Keeper');
    }
    const isDirectSkd = order.orderSource === 'DIRECT_SKD' || order.factoryDivision === 'RAW_MATERIAL';
    (order as any).workflowGuardVersion = 1;
    const activeItems = (order.items || []).filter((i: any) => !i.isRejected && i.status !== 'rejected' && !i.rejected);
    
    // For Production Line: Target qty is ONLY the toManufactureQty (deficit material requested)!
    // Ready stock is already finished goods and does NOT require raw material issue or stock JV!
    const targetQty = isDirectSkd
      ? (activeItems.reduce((sum: number, it: any) => sum + (Number(it.quantity) || 0), 0) || order.totalOrderedQty || 100)
      : (order.materialRequestedQty !== undefined ? order.materialRequestedQty : (order.toManufactureQty !== undefined ? order.toManufactureQty : activeItems.reduce((sum: number, it: any) => sum + (it.toManufactureQty !== undefined ? it.toManufactureQty : (Number(it.quantity) || 0)), 0)));

    // Item-level issued quantities update
    if (newReadyStockFlow && issueType !== 'PARTIAL') {
      for (const item of activeItems) {
        item.issuedQuantity = Number(item.materialRequestQty) || 0;
        item.actualIssuedQty = item.issuedQuantity;
      }
    } else if (Array.isArray(itemIssuedSplits) && itemIssuedSplits.length > 0 && Array.isArray(order.items)) {
      itemIssuedSplits.forEach((split: any, idx: number) => {
        let targetItem: any = null;
        if (split.id) {
          targetItem = order.items.find((it: any) => it.id && it.id === split.id);
        }
        if (!targetItem && typeof split.itemIndex === 'number' && order.items[split.itemIndex]) {
          targetItem = order.items[split.itemIndex];
        }
        if (!targetItem && order.items[idx]) {
          targetItem = order.items[idx];
        }
        if (!targetItem && split.modelNumber) {
          targetItem = order.items.find((it: any) => it.modelNumber === split.modelNumber);
        }
        if (targetItem) {
          const isRej = Boolean(targetItem.isRejected || targetItem.status === 'rejected' || targetItem.rejected);
          if (isRej) {
            targetItem.issuedQuantity = 0;
            targetItem.actualIssuedQty = 0;
          } else {
            const quantity = Math.max(0, Number(split.issuedQty) || 0);
            const iss = order.readyStockIssue && !isDirectSkd ? Math.min(quantity, Number(targetItem.materialRequestQty) || 0) : quantity;
            targetItem.issuedQuantity = iss;
            targetItem.actualIssuedQty = iss;
          }
        }
      });
    } else {
      if (Array.isArray(order.items)) {
        order.items.forEach((it: any) => {
          const isRej = Boolean(it.isRejected || it.status === 'rejected' || it.rejected);
          if (isRej) {
            it.issuedQuantity = 0;
            it.actualIssuedQty = 0;
          } else {
            it.issuedQuantity = isDirectSkd 
              ? (Number(it.quantity) || 0)
              : (it.toManufactureQty !== undefined ? Number(it.toManufactureQty) : (Number(it.quantity) || 0));
            it.actualIssuedQty = it.issuedQuantity;
          }
        });
      }
    }

    const sumItemIssued = activeItems.reduce((acc: number, it: any) => acc + (Number(it.issuedQuantity) || 0), 0);
    const actualIssued = issueType === 'PARTIAL'
      ? (order.readyStockIssue && !isDirectSkd ? sumItemIssued : sumItemIssued > 0 ? sumItemIssued : Math.max(0, Number(issuedQuantity) || 0))
      : targetQty;

    const allMaterialPhotos: string[] = Array.isArray(photoUrls) && photoUrls.length > 0
      ? photoUrls.filter(Boolean)
      : photoUrl ? [photoUrl] : [];

    order.materialIssuedQty = actualIssued;
    const hasProductionClassifiedItems = activeItems.some((it: any) => it.requiresProduction !== undefined);
    const actualManufacturingIssuedQty = hasProductionClassifiedItems
      ? activeItems.reduce((sum: number, it: any) => sum + (it.requiresProduction ? (Number(it.issuedQuantity) || 0) : 0), 0)
      : actualIssued;
    const actualReadyMadeIssuedQty = hasProductionClassifiedItems
      ? activeItems.reduce((sum: number, it: any) => sum + (!it.requiresProduction ? (Number(it.issuedQuantity) || 0) : 0), 0)
      : 0;
    order.manufacturingIssuedQty = actualManufacturingIssuedQty;
    order.readyMadeIssuedQty = actualReadyMadeIssuedQty;
    order.materialStatus = issueType === 'PARTIAL' ? 'PARTIAL_ISSUED' : 'FULL_ISSUED';
    order.materialIssuedPhoto = allMaterialPhotos[0] || order.materialIssuedPhoto;
    order.materialIssuedPhotos = allMaterialPhotos.length > 0 ? allMaterialPhotos : (order.materialIssuedPhoto ? [order.materialIssuedPhoto] : []);
    order.materialPhotoUrls = order.materialIssuedPhotos;
    order.materialIssuedByName = String(updatedBy || '').trim() || 'Store Keeper';
    order.materialNotes = notes;

    if (!order.factoryPhotos) order.factoryPhotos = [];
    allMaterialPhotos.forEach((pUrl, idx) => {
      order.factoryPhotos.push({
        id: `photo-mat-${Date.now()}-${idx}`,
        stage: 'MATERIAL',
        photoUrl: pUrl,
        uploadedBy: updatedBy || 'Store Keeper',
        uploadedAt: new Date().toISOString(),
        notes: `Store Keeper Material Issue (${issueType}): ${notes || 'Verified'} #${idx + 1}`
      });
    });

    // Update material request status in db
    if (db.materialRequests) {
      const mReq = db.materialRequests.find(m => m.masterOrderId === (order.masterOrderId || order.id));
      if (mReq) {
        mReq.issuedQuantity = actualIssued;
        mReq.balanceQuantity = Math.max(0, mReq.requestedQuantity - actualIssued);
        mReq.status = issueType === 'PARTIAL' ? 'PARTIAL_ISSUED' : 'ISSUED';
        mReq.issuedBy = updatedBy || 'Store Keeper';
        mReq.storeKeeperId = order.materialStoreKeeperId || mReq.storeKeeperId;
        mReq.storeKeeperName = order.materialStoreKeeperName || mReq.storeKeeperName;
        mReq.originMemberId = order.materialRequestOriginMemberId || mReq.originMemberId;
        mReq.originMemberName = order.materialRequestOriginMemberName || mReq.originMemberName;
        mReq.issuedAt = new Date().toISOString();
        mReq.productionRequisitionNotes = order.productionRequisitionNotes || mReq.productionRequisitionNotes;
      }
    }

    // Branching by Source:
    if (order.factoryDivision === 'PRODUCTION_LINE' || order.orderSource === 'PRODUCTION') {
      // 1. Production Line Order:
      order.factoryStage = 'material_issued';
      order.productionStatus = 'MATERIAL_ISSUED';
      // Stock Journal is required ONLY for Finished manufactured products with actual issued pieces!
      order.stockJournalStatus = 'PENDING';
      order.stockJournalQuantity = actualIssued; // e.g. 25 pieces, not 30!

      // Billable output is ready finished stock + manufactured issue + ready-made items actually issued.
      const readyQty = Number(order.readyStockQty) || 0;
      const combinedBillingQty = readyQty + actualManufacturingIssuedQty + actualReadyMadeIssuedQty;
      order.totalDeliverableQty = combinedBillingQty;
      order.totalQuantity = `${combinedBillingQty} Units`;

      // Add to db.stockGeneral for Accounting Stock Journal Pending with actual issued quantity
      if (!db.stockGeneral) db.stockGeneral = [];
      const existingSg = db.stockGeneral.find((sg: any) => sg.masterOrderId === (order.masterOrderId || order.id) && sg.recordType !== 'FINISHED_STOCK_CHANGE');
      if (existingSg) {
        existingSg.quantity = actualIssued;
        existingSg.status = 'PENDING';
        existingSg.productionRequisitionNotes = order.productionRequisitionNotes || '';
        existingSg.productionRequisitionNoteBy = (order as any).productionRequisitionNoteBy;
      } else {
        db.stockGeneral.unshift({
          id: `sg-${Date.now()}`,
          masterOrderId: order.masterOrderId || order.id,
          productModel: activeItems[0]?.productName || activeItems[0]?.modelNumber || 'HOC Finished Product',
          materialType: 'RAW_MATERIAL',
          recordType: 'MATERIAL_ISSUE',
          quantity: actualIssued,
          status: 'PENDING',
          productionRequisitionNotes: order.productionRequisitionNotes || '',
          date: new Date().toLocaleDateString('en-GB'),
          createdAt: new Date().toISOString()
        } as any);
      }
    } else {
      // 2. Direct SKD Order (Directly routed to Storekeeper by Factory Head):
      // SKD orders do NOT need stock journal!
      order.factoryStage = 'packing';
      order.stockJournalStatus = 'NOT_APPLICABLE';
      order.stockJournalQuantity = 0;

      // In SKD, the quantity issued by Storekeeper is the MAIN quantity for billing (e.g. 35 units)!
      order.totalDeliverableQty = actualIssued;
      order.totalQuantity = `${actualIssued} Units`;

      if (order.billingStatus !== 'BILLING_COMPLETED') {
        order.billingStatus = 'BILLING_PENDING';
      }

      // Ensure no stock general record exists for SKD
      if (db.stockGeneral) {
        db.stockGeneral = db.stockGeneral.filter(sg => sg.masterOrderId !== (order.masterOrderId || order.id));
      }
    }

    appendOrderAudit(
      order,
      'MATERIAL_FORWARDED',
      `Material Issued (${issueType}): ${actualIssued} units`,
      `Store Keeper forwarded ${actualIssued} units (${issueType}). Next stage: ${order.factoryStage}.${order.stockJournalStatus === 'PENDING' ? ` Stock Journal pending in Accounting for ${actualIssued} units.` : ' (SKD Order - No Stock Journal needed).'} Deliverable Billing Quantity: ${order.totalDeliverableQty} units.`,
      updatedBy || 'Store Keeper',
      'STORE_KEEPER_WAREHOUSE',
      { issueType, actualIssued, nextStage: order.factoryStage, totalDeliverableQty: order.totalDeliverableQty }
    );

    const issuedOrderId = order.masterOrderId || order.id;
    const issuedCustomer = order.customerShopName || order.customerName || 'Customer';
    const issuedMessage = `Materials for Order #${issuedOrderId} (${issuedCustomer}) have been issued by the Store Keeper. ${actualIssued} units were issued; the order is now at ${order.factoryStage}.`;
    if (order.factoryStage !== 'packing') {
      for (const member of (db.members || []).filter((m: any) => m.status !== 'inactive' && String(m.role || '').toUpperCase() === 'PRODUCTION_TEAM')) {
        addUserNotification(db, String(member.id), member.role, 'Material issued to production', issuedMessage, { type: 'factory', masterOrderId: issuedOrderId, customerShopName: order.customerShopName, customerName: order.customerName });
      }
    }
    if (order.stockJournalStatus === 'PENDING') {
      for (const member of (db.members || []).filter((m: any) => m.status !== 'inactive' && String(m.role || '').toUpperCase() === 'ACCOUNTING')) {
        addUserNotification(db, String(member.id), member.role, 'Stock journal pending', `Order #${issuedOrderId} (${issuedCustomer}) has issued material. A stock journal is pending for ${actualIssued} units.`, { type: 'billing', masterOrderId: issuedOrderId, customerShopName: order.customerShopName, customerName: order.customerName });
      }
    }
    if (isDirectSkd && order.billingStatus === 'BILLING_PENDING') {
      for (const member of (db.members || []).filter((m: any) => m.status !== 'inactive' && m.role === 'ACCOUNTING')) {
        addUserNotification(db, member.id, member.role, 'Direct SKD billing pending',
          `Order #${issuedOrderId} (${issuedCustomer}) has ${actualIssued} SKD units issued and is ready for billing.`,
          { type: 'billing', masterOrderId: issuedOrderId, customerShopName: order.customerShopName, customerName: order.customerName });
      }
    }

    logAudit(db, updatedBy || 'Store Keeper', 'store_keeper', 'STAGE_UPDATE', 
      `Store Keeper issued ${actualIssued} units for Order #${order.masterOrderId || order.id}`, 
      getClientIp(req)
    );
    if (String(notes || '').trim()) (order as any).storeIssueInstructions = String(notes).trim();
    appendWorkflowInstruction(order, notes, 'STORE_MATERIAL_ISSUE', 'Store material issue', updatedBy || 'System', 'STORE_KEEPER_WAREHOUSE');
    saveDatabase(db);

    return res.json({
      success: true,
      order,
      message: `Materials successfully issued (${actualIssued} units). Forwarded to ${order.factoryStage === 'packing' ? 'Packing (Billing Pending)' : 'Production Manager'}!`
    });
  });

  // 4. Production Manager: Accept Material from Store Keeper
  router.post('/orders/:id/production-accept-material', (req: Request, res: Response) => {
    const db = ensureCrmDataInitialized(getDatabase());
    const { id } = req.params;
    const { notes, updatedBy } = req.body;

    const order = (db.orders || []).find(o => o.id === id || o.masterOrderId === id);
    if (!order) {
      return res.status(404).json({ error: 'Master Order not found.' });
    }

    if (!enforceWorkflowTransition(req, res, db, order, ['material_issued'], ['PRODUCTION_TEAM'])) return;
    if (!checkAndBumpOrderVersionRequest(req, res, db, order)) return;

    // Actual issued quantity becomes the new "toManufactureQty" of the order and its items!
    if (order.manufacturingIssuedQty !== undefined) {
      order.toManufactureQty = order.manufacturingIssuedQty;
    } else if (order.materialIssuedQty !== undefined) {
      order.toManufactureQty = order.materialIssuedQty;
    }

    if (Array.isArray(order.items)) {
      order.items.forEach((it: any) => {
        if (!it.isRejected && it.status !== 'rejected' && !it.rejected) {
          if (it.requiresProduction) {
            it.toManufactureQty = Number(it.issuedQuantity ?? it.actualIssuedQty) || 0;
          } else if (it.requiresProduction === false) {
            it.toManufactureQty = 0;
          } else if (it.issuedQuantity !== undefined) {
            it.toManufactureQty = it.issuedQuantity;
          } else if (it.actualIssuedQty !== undefined) {
            it.toManufactureQty = it.actualIssuedQty;
          }
        }
      });
    }

    order.factoryStage = 'in_production';
    order.productionStatus = 'STARTED';
    (order as any).materialAcceptedByFactory = true;
    (order as any).materialAcceptedAt = new Date().toISOString();
    (order as any).storeCompleted = true;

    if (db.materialRequests) {
      const mReq = db.materialRequests.find(m => m.masterOrderId === (order.masterOrderId || order.id));
      if (mReq) {
        // Accepting the delivered material is not proof that the unissued
        // remainder was supplied. Keep the Store Keeper's actual issue data.
        const issuedQty = Math.max(0, Number(mReq.issuedQuantity) || 0);
        const requestedQty = Math.max(0, Number(mReq.requestedQuantity) || 0);
        mReq.balanceQuantity = Math.max(0, requestedQty - issuedQty);
        mReq.status = mReq.balanceQuantity === 0 ? 'FULL_ISSUED' : (issuedQty > 0 ? 'PARTIAL_ISSUED' : 'PENDING');
      }
    }

    appendOrderAudit(
      order,
      'MATERIAL_ACCEPTED',
      'Material Accepted - Production Line Started',
      `Production Manager accepted materials from Store Keeper. Manufacturing assembly actively running.`,
      updatedBy || 'Production Supervisor',
      'PRODUCTION_TEAM'
    );

    if (String(notes || '').trim()) (order as any).materialAcceptanceInstructions = String(notes).trim();
    appendWorkflowInstruction(order, notes, 'MATERIAL_ACCEPTANCE', 'Material acceptance', updatedBy || 'System', 'PRODUCTION_TEAM');
    saveDatabase(db);
    return res.json({
      success: true,
      order,
      message: 'Materials accepted! Order moved into active Production.'
    });
  });

  // 5. Production Manager: Complete Production (Automatically triggers Billing Pending in Accounting)
  router.post('/orders/:id/production-complete', (req: Request, res: Response) => {
    const db = ensureCrmDataInitialized(getDatabase());
    const { id } = req.params;
    const { producedQuantity, notes, updatedBy } = req.body;

    const order = (db.orders || []).find(o => o.id === id || o.masterOrderId === id);
    if (!order) {
      return res.status(404).json({ error: 'Master Order not found.' });
    }

    if (!enforceWorkflowTransition(req, res, db, order, ['in_production'], ['PRODUCTION_TEAM'])) return;
    if (!checkAndBumpOrderVersionRequest(req, res, db, order)) return;
    order.assemblyNotes = String(notes || '').trim();

    const activeItems = (order.items || []).filter((it: any) => !it.isRejected && it.status !== 'rejected');
    const maxActive = activeItems.length > 0 
      ? activeItems.reduce((acc: number, it: any) => acc + (Number(it.quantity) || 0), 0)
      : (order.totalOrderedQty || 100);
    
    // Force the produced quantity to match the material issued by the storekeeper!
    const pQty = order.manufacturingIssuedQty !== undefined ? order.manufacturingIssuedQty : (order.materialIssuedQty !== undefined ? order.materialIssuedQty : (order.toManufactureQty || maxActive));
    order.producedQty = pQty;
    // Keep the supervisor's submitted figure as separate audit data, without
    // silently changing the established issued-based deliverable calculation.
    const reportedQty = producedQuantity !== undefined && Number.isFinite(Number(producedQuantity)) && Number(producedQuantity) >= 0
      ? Number(producedQuantity) : undefined;
    if (reportedQty !== undefined) (order as any).productionReportedQty = reportedQty;
    if (reportedQty !== undefined && reportedQty !== pQty) {
      const id = order.masterOrderId || order.id;
      const varianceMessage = `Order #${id}: Store-issued ${pQty} units; supervisor-reported ${reportedQty}; variance ${reportedQty - pQty}. Review at QC. Billable and stock quantities remain unchanged.`;
      for (const member of (db.members || []).filter((m: any) => m.status !== 'inactive' && ['PRODUCTION_TEAM', 'FACTORY_MANAGER'].includes(m.role))) {
        const seen = (db.notifications || []).some((n: any) => n.recipientId === member.id && n.title === 'Production quantity variance (review)' && n.message === varianceMessage);
        if (!seen) addUserNotification(db, String(member.id), member.role, 'Production quantity variance (review)', varianceMessage,
          { type: 'factory', masterOrderId: id });
      }
    }


    if (Array.isArray(order.items)) {
      order.items.forEach((it: any) => {
        if (!it.isRejected && it.status !== 'rejected' && !it.rejected) {
          it.producedQuantity = it.issuedQuantity !== undefined ? it.issuedQuantity : (it.toManufactureQty !== undefined ? it.toManufactureQty : it.quantity);
        }
      });
    }

    order.productionStatus = 'COMPLETED';
    order.factoryStage = 'qc_inspection';
    order.qcStatus = 'PENDING';
    order.totalDeliverableQty = (order.readyStockQty || 0) + pQty + (Number(order.readyMadeIssuedQty) || 0);
    order.totalQuantity = `${order.totalDeliverableQty} Units`;

    // Queue billing as soon as the completed order enters QC.
    queueOrderForAccountingBilling(db, order, 'completed production and entered Quality Control');

    appendOrderAudit(
      order,
      'PRODUCTION_COMPLETE',
      'Production Assembly Complete → QC Inspection',
      `Production completed: ${pQty} units manufactured (equal to material issued by storekeeper) + ${order.readyStockQty || 0} ready stock = ${order.totalDeliverableQty} Total Deliverable. Queued in Accounting Billing Pending and forwarded to QC.`,
      updatedBy || 'Production Supervisor',
      'PRODUCTION_TEAM',
      { producedQuantity: pQty, reportedProducedQuantity: reportedQty, totalDeliverableQty: order.totalDeliverableQty, assemblyNotes: order.assemblyNotes }
    );

    appendWorkflowInstruction(order, notes, 'PRODUCTION_TO_QC', 'Production to QC', updatedBy || 'System', 'PRODUCTION_TEAM');
    saveDatabase(db);
    return res.json({
      success: true,
      order,
      message: `Production completed! Order sent to QC and queued for Accounting Billing (${order.totalDeliverableQty} total units).`
    });
  });

  // 6. Packing Done with Mandatory Photo(s) (Direct SKD or Production)
  router.post('/orders/:id/packing-done', async (req: Request, res: Response) => {
    const db = ensureCrmDataInitialized(getDatabase());
    const { id } = req.params;
    const { photoUrl, photoUrls, notes, updatedBy } = req.body;

    const orderResult = await loadOrderForWorkflowMutation(db, id);
    if (orderResult.unavailable) return res.status(503).json({ error: 'Order SQL read failed; refusing to save photos to a stale snapshot order.' });
    const order = orderResult.order;
    if (!order) return res.status(404).json({ error: 'Master Order not found.' });
    const originalOrder = JSON.parse(JSON.stringify(order));

    const allPackingPhotos: string[] = Array.isArray(photoUrls) && photoUrls.length > 0 
      ? photoUrls.filter(Boolean) 
      : photoUrl ? [photoUrl] : [];

    if (!enforceWorkflowTransition(req, res, db, order, ['packing', 'packed', 'parcel_packed'], ['PRODUCTION_TEAM', 'STORE_KEEPER_WAREHOUSE', 'FACTORY_MANAGER'])) return;
    if (allPackingPhotos.length === 0) {
      return res.status(400).json({ error: 'Mandatory Packing Photo Missing: Please attach at least one photo of the packed parcel.' });
    }

    if (!checkAndBumpOrderVersionRequest(req, res, db, order)) return;
    order.packingPhotoUrl = allPackingPhotos[0];
    order.packingPhotoUrls = allPackingPhotos;
    order.factoryStage = 'dispatch';

    queueOrderForAccountingBilling(db, order, 'entered dispatch after packing');

    if (!order.factoryPhotos) order.factoryPhotos = [];
    allPackingPhotos.forEach((pUrl, idx) => {
      order.factoryPhotos.push({
        id: `photo-pck-${Date.now()}-${idx}`,
        stage: 'PACKING',
        photoUrl: pUrl,
        uploadedBy: updatedBy || 'Packaging In-Charge',
        uploadedAt: new Date().toISOString(),
        notes: notes || `Packaging photo #${idx + 1}`
      });
    });

    appendOrderAudit(
      order,
      'PACKING_DONE',
      'Packaging Completed with Verified Photo(s)',
      `Packing completed with ${allPackingPhotos.length} photo(s). Order moved to Delivery / Dispatch queue.`,
      updatedBy || 'Packaging In-Charge',
      'PRODUCTION_TEAM',
      { photoUrl: allPackingPhotos[0], photoUrls: allPackingPhotos }
    );

    if (String(notes || '').trim()) (order as any).packingInstructions = String(notes).trim();
    appendWorkflowInstruction(order, notes, 'PACKING', 'Packing', updatedBy || 'System', 'PRODUCTION_TEAM');
    if (isOrdersSqlCutoverRequested()) {
      try {
        if (!isOrdersSqlCutoverEnabled()) throw new Error('Orders SQL cutover is not ready.');
        const orderIds = new Set<string>([String(order.id)]);
        await withCrmTransaction(async connection => {
          await persistOrdersWithinTransaction(db, connection, orderIds);
        });
        markRelationalSnapshotCommitted(db, orderIds);
      } catch (error) {
        const orderIndex = (db.orders || []).findIndex((entry: any) => entry.id === order.id);
        if (orderIndex >= 0) db.orders[orderIndex] = originalOrder;
        console.error('[Order Photo Workflow] Packing persistence failed:', error);
        return res.status(503).json({ error: 'Packing could not be saved. Refresh the order and retry.' });
      }
    }
    saveDatabase(db);
    return res.json({
      success: true,
      order,
      message: 'Packing completed! Order moved to Delivery / Dispatch.'
    });
  });

  // 7. Dispatch Done with Mandatory Parcel Photo(s) (Multiple) + Bilty Photo (Single)
  router.post('/orders/:id/dispatch-done', requireRoles('FACTORY_MANAGER', 'PRODUCTION_TEAM', 'STORE_KEEPER_WAREHOUSE'), async (req: Request, res: Response) => {
    const db = ensureCrmDataInitialized(getDatabase());
    const { id } = req.params;
    const { parcelPhotoUrl, parcelPhotoUrls, biltyPhotoUrl, transporterName, lrNumber, notes, updatedBy, isLocalDelivery, noBiltyRequired } = req.body;

    const orderResult = await loadOrderForWorkflowMutation(db, id);
    if (orderResult.unavailable) return res.status(503).json({ error: 'Order SQL read failed; refusing to save photos to a stale snapshot order.' });
    const order = orderResult.order;
    if (!order) return res.status(404).json({ error: 'Master Order not found.' });
    const originalOrder = JSON.parse(JSON.stringify(order));

    const localDelivery = Boolean(isLocalDelivery || noBiltyRequired);

    const allParcelPhotos: string[] = Array.isArray(parcelPhotoUrls) && parcelPhotoUrls.length > 0 
      ? parcelPhotoUrls.filter(Boolean) 
      : parcelPhotoUrl ? [parcelPhotoUrl] : [];

    if (!enforceWorkflowTransition(req, res, db, order, ['dispatch', 'packed', 'parcel_packed'], ['PRODUCTION_TEAM', 'STORE_KEEPER_WAREHOUSE', 'FACTORY_MANAGER'])) return;

    // At least 1 Parcel Photo is ALWAYS mandatory
    if (allParcelPhotos.length === 0) {
      return res.status(400).json({ 
        error: 'Mandatory Photos Missing: At least one Parcel Box photo is strictly required.' 
      });
    }

    // Bilty is compulsory UNLESS No Bilty Required — Local Delivery is selected
    if (!localDelivery && !biltyPhotoUrl) {
      return res.status(400).json({ 
        error: 'Mandatory Photos Missing: Bilty / LR Transport Receipt Photo is strictly required unless "No Bilty Required — Local Delivery" is selected.' 
      });
    }

    if (!checkAndBumpOrderVersionRequest(req, res, db, order)) return;
    order.parcelPhotoUrl = allParcelPhotos[0];
    order.parcelPhotoUrls = allParcelPhotos;
    order.parcelLabelPhoto = allParcelPhotos[0];
    order.isLocalDelivery = localDelivery;
    order.noBiltyRequired = localDelivery;

    // Genuine user-entered values only: blank remains blank, never invent or autofill fake defaults
    order.transporterName = typeof transporterName === 'string' ? transporterName.trim() : (order.transporterName || '');
    order.lrNumber = typeof lrNumber === 'string' ? lrNumber.trim() : (order.lrNumber || '');
    order.biltyNumber = order.lrNumber;
    order.factoryStage = 'completed';
    order.orderStatus = 'completed';
    order.completedAt = new Date().toISOString();
    queueOrderForAccountingBilling(db, order, 'was dispatched and completed');

    if (!order.factoryPhotos) order.factoryPhotos = [];
    const existingPhotoUrls = new Set(order.factoryPhotos.map(p => p.photoUrl));

    allParcelPhotos.forEach((pUrl, idx) => {
      if (!existingPhotoUrls.has(pUrl)) {
        order.factoryPhotos.push({
          id: `photo-par-${Date.now()}-${idx}`,
          stage: 'FINAL_PARCEL',
          photoUrl: pUrl,
          uploadedBy: updatedBy || 'Dispatch Executive',
          uploadedAt: new Date().toISOString(),
          notes: order.transporterName 
            ? `Parcel Photo #${idx + 1}: Transporter ${order.transporterName}` 
            : (localDelivery ? `Parcel Photo #${idx + 1}: Local Delivery` : `Parcel Photo #${idx + 1}`)
        });
        existingPhotoUrls.add(pUrl);
      }
    });

    if (biltyPhotoUrl && typeof biltyPhotoUrl === 'string' && biltyPhotoUrl.trim().length > 0) {
      const bUrl = biltyPhotoUrl.trim();
      order.biltyPhotoUrl = bUrl;
      order.biltyPhoto = bUrl;
      if (!existingPhotoUrls.has(bUrl)) {
        order.factoryPhotos.push({
          id: `photo-lr-${Date.now()}`,
          stage: 'BILTY_RECEIPT',
          photoUrl: bUrl,
          uploadedBy: updatedBy || 'Dispatch Executive',
          uploadedAt: new Date().toISOString(),
          notes: order.lrNumber ? `Bilty / LR Receipt Photo: #${order.lrNumber}` : 'Bilty / LR Receipt Photo'
        });
        existingPhotoUrls.add(bUrl);
      }
    } else {
      order.biltyPhotoUrl = '';
      order.biltyPhoto = '';
    }

    const dispatchAuditTitle = localDelivery
      ? 'Order Dispatched & Completed (Local Delivery)'
      : (order.transporterName ? `Order Dispatched & Completed (${order.transporterName})` : 'Order Dispatched & Completed');

    const dispatchAuditDesc = localDelivery
      ? `Order dispatched via Local Delivery (No Bilty Required). ${allParcelPhotos.length} Parcel photo(s) verified. Order completed!`
      : `Order handed to transporter${order.transporterName ? ` ${order.transporterName}` : ''}${order.lrNumber ? `. LR #${order.lrNumber}` : ''}. ${allParcelPhotos.length} Parcel photo(s)${order.biltyPhotoUrl ? ' and Bilty photo' : ''} verified. Order completed!`;

    appendOrderAudit(
      order,
      'DISPATCHED_COMPLETED',
      dispatchAuditTitle,
      dispatchAuditDesc,
      updatedBy || 'Dispatch Executive',
      'FACTORY_MANAGER',
      { 
        isLocalDelivery: localDelivery, 
        transporterName: order.transporterName, 
        lrNumber: order.lrNumber, 
        parcelPhotoUrl: allParcelPhotos[0], 
        parcelPhotoUrls: allParcelPhotos, 
        biltyPhotoUrl: order.biltyPhotoUrl 
      }
    );

    const logAuditDesc = localDelivery
      ? `Order #${order.masterOrderId || order.id} dispatched via Local Delivery (No Bilty). Completed.`
      : `Order #${order.masterOrderId || order.id} dispatched${order.transporterName ? ` via ${order.transporterName}` : ''}${order.lrNumber ? ` (LR #${order.lrNumber})` : ''}. Completed.`;

    logAudit(db, updatedBy || 'Dispatch Executive', 'factory_manager', 'STAGE_UPDATE', 
      logAuditDesc, 
      getClientIp(req)
    );
    const completedNumber = order.masterOrderId || order.id;
    const lrText = order.lrNumber 
      ? ` (LR ${order.lrNumber})` 
      : (localDelivery ? ' via Local Delivery' : (order.transporterName ? ` via ${order.transporterName}` : ''));
    const photoText = order.biltyPhotoUrl ? 'Parcel and bilty photos' : 'Parcel photos';
    const completionMessage = `Order #${completedNumber} for ${order.customerShopName || order.customerName} has completed packing and dispatch${lrText}. ${photoText} are available in the customer account.`;
    const completedRecipients = new Map<string, string>([['member-admin-1', 'MAIN_ADMIN']]);
    if (order.salesRepId) completedRecipients.set(String(order.salesRepId), 'SALES_REPRESENTATIVE');
    if (order.customerId) completedRecipients.set(String(order.customerId), 'CUSTOMER');
    for (const member of (db.members || []).filter((m: any) => m.status !== 'inactive' && m.role === 'FACTORY_MANAGER')) completedRecipients.set(String(member.id), String(member.role));
    for (const member of (db.members || []).filter((m: any) => m.status !== 'inactive' && String(m.role || '').toUpperCase() === 'SALES_HEAD')) completedRecipients.set(String(member.id), String(member.role));
    for (const [recipientId, recipientRole] of completedRecipients) {
      addUserNotification(db, recipientId, recipientRole, 'Order completed and dispatched', completionMessage, {
        masterOrderId: completedNumber,
        customerShopName: order.customerShopName,
        customerName: order.customerName,
        eventKey: `order-dispatched:${completedNumber}:${recipientId}`
      });
    }
    // F08 / Option B: advisory only — dispatch remains permitted with pending billing.
    if (order.billingStatus !== 'BILLING_COMPLETED' && !order.invoiceNumber) {
      const warning = `Order #${completedNumber} was dispatched while Billing is pending. Please prepare/check its commercial invoice.`;
      for (const member of (db.members || []).filter((m: any) => m.status !== 'inactive' && m.role === 'ACCOUNTING')) {
        const seen = (db.notifications || []).some((n: any) => n.recipientId === member.id && n.title === 'Dispatched with billing pending' && n.masterOrderId === completedNumber);
        if (!seen) addUserNotification(db, String(member.id), member.role, 'Dispatched with billing pending',
          warning, { type: 'billing', masterOrderId: completedNumber });
      }
    }
    if (String(notes || '').trim()) (order as any).dispatchInstructions = String(notes).trim();
    appendWorkflowInstruction(order, notes, 'DISPATCH', 'Dispatch / delivery', updatedBy || 'System', 'PRODUCTION_TEAM');
    if (isOrdersSqlCutoverRequested()) {
      try {
        if (!isOrdersSqlCutoverEnabled()) throw new Error('Orders SQL cutover is not ready.');
        const orderIds = new Set<string>([String(order.id)]);
        await withCrmTransaction(async connection => {
          await persistOrdersWithinTransaction(db, connection, orderIds);
        });
        markRelationalSnapshotCommitted(db, orderIds);
      } catch (error) {
        const orderIndex = (db.orders || []).findIndex((entry: any) => entry.id === order.id);
        if (orderIndex >= 0) db.orders[orderIndex] = originalOrder;
        console.error('[Order Photo Workflow] Dispatch persistence failed:', error);
        return res.status(503).json({ error: 'Dispatch could not be saved. Refresh the order and retry.' });
      }
    }
    saveDatabase(db);

    return res.json({
      success: true,
      order,
      message: `Order #${order.masterOrderId || order.id} successfully dispatched and marked Completed!`
    });
  });

  // Authorized staff may add or remove Packing, Parcel, and Bilty photos without changing order or billing data.
  router.post('/orders/:id/replace-dispatch-photos', requireRoles('FACTORY_MANAGER', 'FACTORY_HEAD', 'STORE_KEEPER_WAREHOUSE', 'MAIN_ADMIN', 'ADMIN'), (req: Request, res: Response) => {
    const db = ensureCrmDataInitialized(getDatabase());
    const { id } = req.params;
    const { parcelPhotoUrl, parcelPhotoUrls, biltyPhotoUrl, packingPhotoUrls, materialPhotoUrls, replacementReason, updatedBy } = req.body;
    const order = (db.orders || []).find(o => o.id === id || o.masterOrderId === id);
    if (!order) return res.status(404).json({ error: 'Master Order not found.' });
    if (!replacementReason || typeof replacementReason !== 'string' || !replacementReason.trim()) {
      return res.status(400).json({ error: 'Photo update reason is required.' });
    }
    if (!checkAndBumpOrderVersionRequest(req, res, db, order)) return;

    const editorName = String(updatedBy || (req as any).user?.name || 'Factory Head').slice(0, 120);
    const nowIso = new Date().toISOString();
    const reasonText = replacementReason.trim().slice(0, 500);
    if (!Array.isArray(order.factoryPhotos)) order.factoryPhotos = [];

    const cleanPhotoList = (value: unknown): string[] => {
      if (!Array.isArray(value)) return [];
      return [...new Set(value
        .filter((url): url is string => typeof url === 'string')
        .map(url => url.trim())
        .filter(url => url.length > 0 && url.length <= 4096 && !url.startsWith('data:image/')))]
        .slice(0, 100);
    };
    const unique = (urls: unknown[]): string[] => [...new Set(urls.filter((url): url is string => typeof url === 'string').map(url => url.trim()).filter(Boolean))];
    const markRemoved = (
      category: 'MATERIAL' | 'PACKING' | 'PARCEL' | 'BILTY',
      oldUrls: string[],
      keepUrls: string[],
      stageNames: string[]
    ) => {
      const keep = new Set(keepUrls);
      const removed = oldUrls.filter(url => !keep.has(url));
      for (const photo of order.factoryPhotos) {
        const stage = String(photo?.stage || '').toUpperCase();
        if (!stageNames.includes(stage) || !removed.includes(String(photo?.photoUrl || ''))) continue;
        photo.stage = `${category}_SUPERSEDED`;
        photo.uploadedBy = editorName;
        photo.uploadedAt = nowIso;
        photo.notes = [photo.notes, `Removed from current ${category.toLowerCase()} gallery. Reason: "${reasonText}"`].filter(Boolean).join(' | ');
      }
      removed.forEach((url, index) => {
        const alreadyRecorded = order.factoryPhotos.some((photo: any) =>
          String(photo?.photoUrl || '') === url && String(photo?.stage || '').toUpperCase() === `${category}_SUPERSEDED`);
        if (alreadyRecorded) return;
        order.factoryPhotos.push({
          id: `photo-removed-${category.toLowerCase()}-${Date.now()}-${index}`,
          stage: `${category}_SUPERSEDED`,
          photoUrl: url,
          uploadedBy: editorName,
          uploadedAt: nowIso,
          notes: `Removed from current ${category.toLowerCase()} gallery. Reason: "${reasonText}"`
        });
      });
    };
    const addCurrent = (category: 'MATERIAL' | 'PACKING' | 'PARCEL' | 'BILTY', urls: string[], stageName: string) => {
      const active = new Set(order.factoryPhotos
        .filter((photo: any) => String(photo?.stage || '').toUpperCase() === stageName)
        .map((photo: any) => String(photo?.photoUrl || '')));
      urls.forEach((url, index) => {
        if (active.has(url)) return;
        order.factoryPhotos.push({
          id: `photo-${category.toLowerCase()}-${Date.now()}-${index}-${Math.random().toString(36).slice(2, 7)}`,
          stage: stageName,
          photoUrl: url,
          uploadedBy: editorName,
          uploadedAt: nowIso,
          notes: `Added to ${category.toLowerCase()} gallery. Reason: "${reasonText}"`
        });
        active.add(url);
      });
    };

    const replaceMaterial = req.body.replaceMaterialIssuePhotos === true || Array.isArray(materialPhotoUrls);
    const replacePacking = req.body.replacePackingPhotos === true || Array.isArray(packingPhotoUrls);
    const replaceParcel = req.body.replaceParcelPhotos === true || Array.isArray(parcelPhotoUrls) ||
      (typeof parcelPhotoUrl === 'string' && parcelPhotoUrl.trim().length > 0);
    const replaceBilty = req.body.replaceBiltyPhotos === true ||
      (typeof biltyPhotoUrl === 'string' && biltyPhotoUrl.trim().length > 0);

    if (replaceMaterial) {
      const oldMaterial = unique([
        ...(Array.isArray(order.materialIssuedPhotos) ? order.materialIssuedPhotos : []),
        ...(Array.isArray(order.materialPhotoUrls) ? order.materialPhotoUrls : []),
        order.materialIssuedPhoto,
        ...order.factoryPhotos.filter((photo: any) => String(photo?.stage || '').toUpperCase() === 'MATERIAL').map((photo: any) => photo.photoUrl)
      ]);
      const nextMaterial = cleanPhotoList(materialPhotoUrls);
      markRemoved('MATERIAL', oldMaterial, nextMaterial, ['MATERIAL']);
      order.materialIssuedPhotos = nextMaterial;
      order.materialPhotoUrls = nextMaterial;
      order.materialIssuedPhoto = nextMaterial[0] || '';
      addCurrent('MATERIAL', nextMaterial, 'MATERIAL');
    }

    if (replacePacking) {
      const oldPacking = unique([
        ...(Array.isArray(order.packingPhotoUrls) ? order.packingPhotoUrls : []),
        order.packingPhotoUrl,
        ...order.factoryPhotos.filter((photo: any) => ['PACKING', 'SKD_HOUSING'].includes(String(photo?.stage || '').toUpperCase())).map((photo: any) => photo.photoUrl)
      ]);
      const nextPacking = cleanPhotoList(packingPhotoUrls);
      markRemoved('PACKING', oldPacking, nextPacking, ['PACKING', 'SKD_HOUSING']);
      order.packingPhotoUrls = nextPacking;
      order.packingPhotoUrl = nextPacking[0] || '';
      addCurrent('PACKING', nextPacking, 'PACKING');
    }

    if (replaceParcel) {
      const oldParcels = unique([
        ...(Array.isArray(order.parcelPhotoUrls) ? order.parcelPhotoUrls : []),
        order.parcelPhotoUrl,
        order.parcelLabelPhoto,
        ...order.factoryPhotos.filter((photo: any) => ['PARCEL', 'FINAL_PARCEL'].includes(String(photo?.stage || '').toUpperCase())).map((photo: any) => photo.photoUrl)
      ]);
      const supplied = Array.isArray(parcelPhotoUrls) ? parcelPhotoUrls : (parcelPhotoUrl ? [parcelPhotoUrl] : []);
      const nextParcels = cleanPhotoList(supplied);
      markRemoved('PARCEL', oldParcels, nextParcels, ['PARCEL', 'FINAL_PARCEL']);
      order.parcelPhotoUrls = nextParcels;
      order.parcelPhotoUrl = nextParcels[0] || '';
      order.parcelLabelPhoto = nextParcels[0] || '';
      addCurrent('PARCEL', nextParcels, 'FINAL_PARCEL');
    }

    if (replaceBilty) {
      const oldBilty = unique([
        order.biltyPhotoUrl,
        order.biltyPhoto,
        ...order.factoryPhotos.filter((photo: any) => ['BILTY', 'BILTY_RECEIPT', 'LR'].includes(String(photo?.stage || '').toUpperCase())).map((photo: any) => photo.photoUrl)
      ]);
      const nextBilty = cleanPhotoList(biltyPhotoUrl ? [biltyPhotoUrl] : []);
      markRemoved('BILTY', oldBilty, nextBilty, ['BILTY', 'BILTY_RECEIPT', 'LR']);
      order.biltyPhotoUrl = nextBilty[0] || '';
      order.biltyPhoto = nextBilty[0] || '';
      addCurrent('BILTY', nextBilty, 'BILTY_RECEIPT');
    }

    appendOrderAudit(order, 'PHOTO_REPLACEMENT', 'Order Photos Updated',
      `Material Issue, Packing, Parcel, or Bilty photos updated by ${editorName}. Reason: "${reasonText}". Order status, quantities, and billing preserved.`,
      editorName, (req as any).user?.role || 'FACTORY_MANAGER'
    );
    saveDatabase(db);
    return res.json({ success: true, message: 'Order photos updated successfully.', order });
  });

  // Factory Head Order Acceptance (Legacy compatibility wrapper)
  router.post('/orders/:id/factory-accept', (req: Request, res: Response) => {
    const db = ensureCrmDataInitialized(getDatabase());
    const { id } = req.params;
    const { acceptanceType, acceptedQuantity, division, notes, updatedBy, isAdminApproved } = req.body;

    const order = (db.orders || []).find(o => o.id === id || o.masterOrderId === id);
    if (!order) {
      return res.status(404).json({ error: 'Master Order not found.' });
    }

    const activeItems = (order.items || []).filter((it: any) => !it.isRejected && it.status !== 'rejected');
    const totalQty = activeItems.length > 0 
      ? activeItems.reduce((acc: number, it: any) => acc + (Number(it.quantity) || 0), 0)
      : (parseInt(String(order.totalQuantity).replace(/[^0-9]/g, '')) || 100);
    const accQty = Number(acceptedQuantity) > 0 ? Math.min(Number(acceptedQuantity), totalQty) : totalQty;

    if (!checkAndBumpOrderVersionRequest(req, res, db, order)) return;
    // Admin Approval Gate: Partial acceptance requires Main Admin approval
    if (acceptanceType === 'PARTIAL' && !isAdminApproved) {
      const approvalReq: OrderApprovalRequest = {
        id: `appr-${Date.now()}`,
        orderId: order.id,
        masterOrderId: order.masterOrderId || order.id,
        type: 'PARTIAL_ACCEPT',
        requestedBy: updatedBy || 'Factory Head',
        requestedByRole: 'FACTORY_MANAGER',
        requestedAt: new Date().toISOString(),
        requestedQuantity: accQty,
        totalQuantity: totalQty,
        division: division || (order.orderType === 'FINISHED' ? 'PRODUCTION_LINE' : 'RAW_MATERIAL'),
        reason: notes || 'Partial material availability in factory warehouse',
        status: 'PENDING'
      };

      order.approvalPendingStatus = 'PENDING_PARTIAL';
      order.pendingApproval = approvalReq;
      if (!order.approvalHistory) order.approvalHistory = [];
      order.approvalHistory.push(approvalReq);
      if (!db.approvalRequests) db.approvalRequests = [];
      db.approvalRequests.unshift(approvalReq);

      appendOrderAudit(
        order,
        'ADMIN_APPROVAL_REQUESTED',
        'Admin Approval Requested: Partial Acceptance',
        `Factory Head requested Partial Acceptance of ${accQty}/${totalQty} units. Awaiting Main Admin approval. Reason: "${approvalReq.reason}"`,
        updatedBy || 'Factory Head',
        'FACTORY_MANAGER',
        { requestedQuantity: accQty, totalQuantity: totalQty, reason: approvalReq.reason, division: approvalReq.division }
      );
      logAudit(db, updatedBy || 'Factory Head', 'factory_manager', 'STAGE_UPDATE', 
        `Requested Partial Acceptance for Order #${order.masterOrderId || order.id} (${accQty}/${totalQty}), awaiting Main Admin approval`, 
        getClientIp(req)
      );
      saveDatabase(db);

      return res.json({
        success: true,
        requiresAdminApproval: true,
        order,
        message: `Partial acceptance request for ${accQty}/${totalQty} units submitted for Main Admin approval.`
      });
    }

    order.factoryAcceptanceStatus = acceptanceType === 'PARTIAL' ? 'PARTIAL_ACCEPTED' : 'FULL_ACCEPTED';
    order.acceptedQuantity = accQty;
    order.totalOrderedQty = totalQty;
    order.totalDeliverableQty = accQty;
    order.balanceQuantity = Math.max(0, totalQty - accQty);
    order.factoryDivision = division || (order.orderType === 'FINISHED' ? 'PRODUCTION_LINE' : 'RAW_MATERIAL');
    order.approvalPendingStatus = 'NONE';
    order.pendingApproval = undefined;
    
    // Set appropriate next stage
    order.factoryStage = order.factoryDivision === 'RAW_MATERIAL' ? 'material_skd' : 'material_requested';
    if (!order.materialStatus) order.materialStatus = 'REQUESTED';

    // Create a material request record for the Store Keeper
    if (!db.materialRequests) db.materialRequests = [];
    const matReqId = `mat-req-${Date.now()}`;
    db.materialRequests.unshift({
      id: matReqId,
      masterOrderId: order.masterOrderId || order.id,
      productModel: activeItems[0]?.modelNumber || order.items?.[0]?.modelNumber || 'Custom Model',
      materialType: order.factoryDivision === 'RAW_MATERIAL' ? 'SKD' : 'RAW_MATERIAL',
      requiredMaterial: (activeItems.length > 0 ? activeItems : (order.items || [])).map((i: any) => `${i.productName} (${i.modelNumber}): Qty ${i.quantity}`).join('; '),
      requestedQuantity: accQty,
      availableQuantity: accQty,
      issuedQuantity: 0,
      balanceQuantity: accQty,
      status: 'PENDING',
      requesterId: updatedBy || 'factory_mgr',
      requesterName: updatedBy || 'Factory Head',
      createdAt: new Date().toISOString()
    });

    appendOrderAudit(
      order,
      'FACTORY_ACCEPTED',
      `Factory ${order.factoryAcceptanceStatus.replace('_', ' ')}`,
      `Factory accepted order (${accQty}/${totalQty} units) and routed to ${order.factoryDivision === 'RAW_MATERIAL' ? 'Store Keeper (Raw Material)' : 'Store & Production Line'}. Notes: ${notes || 'Accepted'}`,
      updatedBy || 'Factory Head',
      'FACTORY_MANAGER',
      { acceptanceType, acceptedQuantity: accQty, totalQuantity: totalQty, division: order.factoryDivision }
    );
    logAudit(db, updatedBy || 'Factory Head', 'factory_manager', 'STAGE_UPDATE', 
      `Factory ${order.factoryAcceptanceStatus} Order #${order.masterOrderId || order.id} (Qty: ${accQty}/${totalQty}), routed to ${order.factoryDivision}`, 
      getClientIp(req)
    );
    if (String(notes || '').trim()) (order as any).factoryAcceptanceInstructions = String(notes).trim();
    appendWorkflowInstruction(order, notes, 'FACTORY_ACCEPTANCE', 'Factory acceptance', updatedBy || 'System', 'FACTORY_MANAGER');
    saveDatabase(db);

    return res.json({
      success: true,
      order,
      message: `Order successfully ${acceptanceType === 'PARTIAL' ? 'Partially Accepted' : 'Full Accepted'} and routed to ${order.factoryDivision === 'RAW_MATERIAL' ? 'Store Keeper (Raw Material)' : 'Store & Production Line'}!`
    });
  });

  // Store Keeper Material Verification & Direct Issue to Production Line (with Mandatory Photo)
  router.post('/orders/:id/store-issue', (req: Request, res: Response) => {
    const db = ensureCrmDataInitialized(getDatabase());
    const { id } = req.params;
    const { issueType, issuedQuantity, photoUrl, photoUrls, notes, updatedBy } = req.body;

    const order = (db.orders || []).find(o => o.id === id || o.masterOrderId === id);
    if (!order) {
      return res.status(404).json({ error: 'Master Order not found.' });
    }

    const allMaterialPhotos: string[] = Array.isArray(photoUrls) && photoUrls.length > 0
      ? photoUrls.filter(Boolean)
      : photoUrl ? [photoUrl] : [];

    if (allMaterialPhotos.length === 0) {
      return res.status(400).json({ error: 'Mandatory Photo Missing: Please attach a Camera / Gallery photo of the verified raw material.' });
    }

    const qty = Number(issuedQuantity) || order.acceptedQuantity || 0;
    if (!checkAndBumpOrderVersionRequest(req, res, db, order)) return;
    order.materialStatus = issueType === 'SHORTAGE' ? 'SHORTAGE' : (issueType === 'PARTIAL' ? 'PARTIAL_ISSUED' : 'FULL_ISSUED');
    order.materialIssuedPhoto = allMaterialPhotos[0];
    order.materialIssuedPhotos = allMaterialPhotos;
    order.materialPhotoUrls = allMaterialPhotos;
    order.materialNotes = notes;

    if (!order.factoryPhotos) order.factoryPhotos = [];
    allMaterialPhotos.forEach((pUrl, idx) => {
      order.factoryPhotos.push({
        id: `photo-mat-${Date.now()}-${idx}`,
        stage: 'MATERIAL',
        photoUrl: pUrl,
        uploadedBy: updatedBy || 'Store Keeper',
        uploadedAt: new Date().toISOString(),
        notes: `Store Keeper Raw Material Issue (${issueType}): ${notes || 'Materials verified'} #${idx + 1}`
      });
    });

    // Update matching material request
    if (db.materialRequests) {
      const mReq = db.materialRequests.find(m => m.masterOrderId === (order.masterOrderId || order.id));
      if (mReq) {
        mReq.issuedQuantity = qty;
        mReq.balanceQuantity = Math.max(0, mReq.requestedQuantity - qty);
        mReq.status = issueType === 'SHORTAGE' ? 'SHORTAGE' : (issueType === 'PARTIAL' ? 'PARTIAL_ISSUED' : 'ISSUED');
        mReq.issuedBy = updatedBy || 'Store Keeper';
        mReq.issuedAt = new Date().toISOString();
      }
    }

    // Dual routing:
    // If finished goods / production line: Route directly to Production Line and alert Accounting for Stock JV!
    if (order.factoryDivision === 'PRODUCTION_LINE' || order.orderType === 'FINISHED' || !order.factoryDivision) {
      order.factoryStage = 'in_production';
      order.productionStatus = 'PENDING';
      order.stockJournalStatus = 'PENDING'; // Accounting JV pending alert!

      // Add or update Stock General record
      if (!db.stockGeneral) db.stockGeneral = [];
      db.stockGeneral.unshift({
        id: `sg-${Date.now()}`,
        masterOrderId: order.masterOrderId || order.id,
        materialName: order.items?.[0]?.productName || 'Raw Material BOM Items',
        materialType: order.orderType || 'PRODUCTION_RAW_MATERIAL',
        requiredQuantity: order.acceptedQuantity || qty,
        issuedQuantity: qty,
        consumedQuantity: 0,
        balanceQuantity: Math.max(0, (order.acceptedQuantity || qty) - qty),
        updatedAt: new Date().toISOString()
      });
    } else {
      // Direct SKD / Raw Material order routes directly to Packing
      order.factoryStage = 'packing';
    }

    appendOrderAudit(
      order,
      'STORE_MATERIAL_ISSUED',
      `Store Raw Materials Issued (${issueType})`,
      `Store Keeper verified raw material and issued ${qty} units. Forwarded to ${order.factoryStage === 'in_production' ? 'Production Line & Accounting Stock JV' : 'Packaging'}. Notes: ${notes || 'Verified'}`,
      updatedBy || 'Store Keeper',
      'STORE_KEEPER_WAREHOUSE',
      { issuedQuantity: qty, issueType, photoUrl, nextStage: order.factoryStage }
    );
    const issuedOrderId = order.masterOrderId || order.id;
    const issuedCustomer = order.customerShopName || order.customerName || 'Customer';
    if (order.factoryStage === 'in_production') {
      for (const member of (db.members || []).filter((m: any) => m.status !== 'inactive' && String(m.role || '').toUpperCase() === 'PRODUCTION_TEAM')) {
        addUserNotification(db, String(member.id), member.role, 'Material issued to production', `Materials for Order #${issuedOrderId} (${issuedCustomer}) were issued by the Store Keeper.`, { type: 'factory', masterOrderId: issuedOrderId, customerShopName: order.customerShopName, customerName: order.customerName });
      }
    }
    if (order.stockJournalStatus === 'PENDING') {
      for (const member of (db.members || []).filter((m: any) => m.status !== 'inactive' && String(m.role || '').toUpperCase() === 'ACCOUNTING')) {
        addUserNotification(db, String(member.id), member.role, 'Stock journal pending', `Order #${issuedOrderId} (${issuedCustomer}) has issued raw material. A stock journal is pending.`, { type: 'billing', masterOrderId: issuedOrderId, customerShopName: order.customerShopName, customerName: order.customerName });
      }
    }
    logAudit(db, updatedBy || 'Store Keeper', 'store_keeper', 'STAGE_UPDATE', 
      `Store Keeper issued raw materials for Order #${order.masterOrderId || order.id} (Status: ${order.materialStatus})`, 
      getClientIp(req)
    );
    saveDatabase(db);

    return res.json({
      success: true,
      order,
      message: `Raw materials successfully issued and routed to ${order.factoryStage === 'in_production' ? 'Production Line & Accounting Stock JV' : 'Packing'}!`
    });
  });

  // Production Line Action: Start Production (alerts Billing Pending) & Complete Production (routes to QC)
  router.post('/orders/:id/production-action', (req: Request, res: Response) => {
    const db = ensureCrmDataInitialized(getDatabase());
    const { id } = req.params;
    const { action, producedQuantity, notes, updatedBy } = req.body;

    const order = (db.orders || []).find(o => o.id === id || o.masterOrderId === id);
    if (!order) {
      return res.status(404).json({ error: 'Master Order not found.' });
    }

    if (!['START', 'COMPLETE'].includes(String(action))) return res.status(400).json({ error: 'Production action must be START or COMPLETE.' });
    if (!checkAndBumpOrderVersionRequest(req, res, db, order)) return;
    if (action === 'START') {
      order.productionStatus = 'STARTED';
      order.factoryStage = 'in_production';
      // Automatically queues order into Billing Pending for Accounting
      if (order.billingStatus !== 'BILLING_COMPLETED') {
        order.billingStatus = 'BILLING_PENDING';
      }
      appendOrderAudit(
        order,
        'PRODUCTION_STARTED',
        'Production Line Started',
        `Production started for Order #${order.masterOrderId || order.id}. Queued for Accounting Billing. Notes: ${notes || 'Assembly running'}`,
        updatedBy || 'Production Team',
        'PRODUCTION_TEAM'
      );
      logAudit(db, updatedBy || 'Production Team', 'production_team', 'STAGE_UPDATE', 
        `Production started for Order #${order.masterOrderId || order.id}. Queued in Accounting Billing Pending.`, 
        getClientIp(req)
      );
    } else if (action === 'COMPLETE') {
      order.productionStatus = 'COMPLETED';
      order.factoryStage = 'qc_inspection'; // Routes to QC!
      order.qcStatus = 'PENDING';
      order.assemblyNotes = String(notes || '').trim();
      queueOrderForAccountingBilling(db, order, 'entered Quality Control after production');
      appendOrderAudit(
        order,
        'PRODUCTION_COMPLETED',
        'Production Assembly Completed',
        `Production completed for Order #${order.masterOrderId || order.id}. Forwarded to Quality Control (QC) inspection.`,
        updatedBy || 'Production Team',
        'PRODUCTION_TEAM',
        { producedQuantity, assemblyNotes: order.assemblyNotes, billingStatus: order.billingStatus }
      );
      logAudit(db, updatedBy || 'Production Team', 'production_team', 'STAGE_UPDATE', 
        `Production completed for Order #${order.masterOrderId || order.id}. Forwarded to Quality Control (QC).`, 
        getClientIp(req)
      );
    }

    if (String(notes || '').trim()) (order as any).productionActionInstructions = String(notes).trim();
    appendWorkflowInstruction(order, notes, 'PRODUCTION_ACTION', 'Production action', updatedBy || 'System', 'PRODUCTION_TEAM');
    saveDatabase(db);
    return res.json({
      success: true,
      order,
      message: action === 'START' ? 'Production started! Order queued for Accounting billing.' : 'Production completed and sent to QC!'
    });
  });

  // Quality Control (QC) Verification
  router.post('/orders/:id/qc-verify', (req: Request, res: Response) => {
    const db = ensureCrmDataInitialized(getDatabase());
    const { id } = req.params;
    const { status, ledTypeMatch, driverTypeMatch, threeInOneMatch, quantityMatch, mismatchReason, notes, updatedBy } = req.body;

    const order = (db.orders || []).find(o => o.id === id || o.masterOrderId === id);
    if (!order) {
      return res.status(404).json({ error: 'Master Order not found.' });
    }

    if (!enforceWorkflowTransition(req, res, db, order, ['qc_inspection', 'qc'], ['PRODUCTION_TEAM', 'FACTORY_MANAGER'])) return;
    if (!['MATCH', 'MISMATCH'].includes(String(status))) return res.status(400).json({ error: 'QC status must be MATCH or MISMATCH.' });
    if (!checkAndBumpOrderVersionRequest(req, res, db, order)) return;
    if (status === 'MATCH') {
      queueOrderForAccountingBilling(db, order, 'passed Quality Control');
      order.qcStatus = 'PASSED';
      order.factoryStage = 'packing';
      appendOrderAudit(
        order,
        'QC_PASSED',
        'QC Verification Passed ✓',
        `Technical verification matched specs (LED, CCT, Driver, Qty). Order forwarded to Packaging. Notes: ${notes || 'QC Passed'}`,
        updatedBy || 'QC Inspector',
        'FACTORY_MANAGER'
      );
    } else {
      order.qcStatus = 'REJECTED';
      order.isHold = true;
      order.holdReason = `QC Mismatch: ${mismatchReason || notes || 'Specifications do not match'}`;
      order.holdBy = updatedBy || 'QC Inspector';
      order.holdAt = new Date().toISOString();
      appendOrderAudit(
        order,
        'QC_HOLD',
        'QC Exception: Order Placed on Hold',
        `QC failed verification: "${order.holdReason}". Order placed on hold pending correction.`,
        updatedBy || 'QC Inspector',
        'FACTORY_MANAGER',
        { mismatchReason }
      );
    }

    logAudit(db, updatedBy || 'QC Inspector', 'production_team', 'STAGE_UPDATE', 
      `QC Inspection completed for Order #${order.masterOrderId || order.id}: ${order.qcStatus}`, 
      getClientIp(req)
    );
    if (String(notes || '').trim()) (order as any).qcInstructions = String(notes).trim();
    appendWorkflowInstruction(order, notes, 'QC', 'Quality control', updatedBy || 'System', 'FACTORY_MANAGER');
    if (String(mismatchReason || '').trim()) (order as any).qcMismatchInstructions = String(mismatchReason).trim();
    appendWorkflowInstruction(order, mismatchReason, 'QC_MISMATCH', 'Quality control mismatch', updatedBy || 'System', 'FACTORY_MANAGER');
    saveDatabase(db);
    return res.json({
      success: true,
      order,
      message: status === 'MATCH' ? 'QC Passed! Order moved to Packing.' : 'QC Exception logged and order put on hold.'
    });
  });

  // Accounting Stock Journal (JV) Posting & History Generation
  router.post('/accounting/stock-jv/:id/post', requireRoles('ACCOUNTING'), async (req: Request, res: Response) => {
    const db = ensureCrmDataInitialized(getDatabase());
    const { id } = req.params;
    const { updatedBy, jvNumber, notes, items, totalQuantity } = req.body;

    const orderResult = await loadOrderForWorkflowMutation(db, id, true);
    if (orderResult.unavailable) return res.status(503).json({ error: 'Order SQL read failed; refusing to mutate a stale snapshot order.' });
    const order = orderResult.order;
    if (!order) {
      return res.status(404).json({ error: 'Order not found.' });
    }
    if (isTerminalCancelledOrder(order)) {
      return res.status(409).json({ error: 'Cancelled orders cannot post stock journals.' });
    }
    if (String(order.stockJournalStatus || '').toUpperCase() === 'NOT_APPLICABLE') {
      return res.status(409).json({ error: 'This order has no material issue to journal.' });
    }

    const orderIdentityIds = new Set([order.id, order.masterOrderId].filter(Boolean).map((value: any) => String(value)));
    const posted = (db.stockJvRecords || []).find((record: any) =>
      (orderIdentityIds.has(String(record.orderId || '')) || orderIdentityIds.has(String(record.masterOrderId || ''))) &&
      record.recordType !== 'FINISHED_STOCK_CHANGE' &&
      record.postedBy !== 'Store Keeper Pending'
    );
    const isStockJournalRevision = Boolean((order as any).stockJournalReviewRequired);
    if ((posted || String(order.stockJournalStatus || '').toUpperCase() === 'POSTED') && !isStockJournalRevision) {
      // The ledger is authoritative after a post. Reconcile both the order and
      // every matching pending queue row, even when the order already says
      // POSTED; otherwise a stale queue row can reappear after refresh.
      const journalNumber = String(posted?.jvNumber || order.lastJvNumber || '').trim();
      const matchingQueueRows = ((db.stockGeneral || []) as any[]).filter((queueRow: any) =>
        (orderIdentityIds.has(String(queueRow.masterOrderId || '')) || orderIdentityIds.has(String(queueRow.orderId || ''))) &&
        queueRow.recordType !== 'FINISHED_STOCK_CHANGE'
      );
      const orderNeedsRepair =
        String(order.stockJournalStatus || '').toUpperCase() !== 'POSTED' ||
        Boolean(journalNumber && String(order.lastJvNumber || '').trim() !== journalNumber);
      const queueNeedsRepair = matchingQueueRows.some((queueRow: any) =>
        String(queueRow.status || '').toUpperCase() !== 'POSTED' ||
        String(queueRow.stockJournalStatus || '').toUpperCase() !== 'POSTED' ||
        Boolean(journalNumber && String(queueRow.jvNumber || '').trim() !== journalNumber)
      );
      if (orderNeedsRepair || queueNeedsRepair) {
        if (!checkAndBumpOrderVersionRequest(req, res, db, order)) return;
        order.stockJournalStatus = 'POSTED';
        if (journalNumber) order.lastJvNumber = journalNumber;
        const repairedAt = new Date().toISOString();
        for (const queueRow of matchingQueueRows) {
          queueRow.status = 'POSTED';
          queueRow.stockJournalStatus = 'POSTED';
          if (journalNumber) queueRow.jvNumber = journalNumber;
          queueRow.postedAt = queueRow.postedAt || posted?.timestamp || repairedAt;
        }
        // Persist the order and queue together before acknowledging the retry.
        const repaired = await saveDatabase(db);
        if (repaired === false) {
          return res.status(503).json({ error: 'Unable to persist the already-posted Stock Journal state. Refresh and retry.' });
        }
      }
      return res.json({
        success: true,
        alreadyPosted: true,
        order,
        message: 'Stock Journal was already posted. Historical ledger rows are retained.'
      });
    }

    const jvRef = jvNumber || `JV-${Date.now().toString().slice(-6)}`;
    const now = new Date();
    const { dateStr, timeStr } = getIndianDateTime(now);
    
    let resolvedItems: ReturnType<typeof verifiedStockJvItems>;
    try {
      resolvedItems = verifiedStockJvItems(order, items);
    } catch (error: any) {
      return res.status(400).json({ error: error.message });
    }

    const checkedItems = resolvedItems.filter(i => i.checked && !i.isRejected);
    if (!checkedItems.length || resolvedItems.some(i => !Number.isFinite(i.issuedQuantity) || i.issuedQuantity < 0)) return res.status(400).json({ error: 'Valid checked items and non-negative issued quantities are required.' });
    const verifiedQty = checkedItems.reduce((sum, item) => sum + item.issuedQuantity, 0);
    if (totalQuantity !== undefined && (!Number.isFinite(Number(totalQuantity)) || Math.abs(Number(totalQuantity) - verifiedQty) > 0.000001)) return res.status(400).json({ error: 'JV total must equal the checked item quantities.' });
    const checkedCount = checkedItems.length;
    if (!checkAndBumpOrderVersionRequest(req, res, db, order)) return;

    const jvRecord: StockJvRecord = {
      recordType: 'MATERIAL_ISSUE',
      id: `jv-${Date.now()}`,
      jvNumber: jvRef,
      orderId: order.id,
      masterOrderId: order.masterOrderId || order.id,
      customerShopName: order.customerShopName || order.shopName || order.customerName,
      customerCity: order.customerCity || order.city,
      date: dateStr,
      timestamp: now.toISOString(),
      formattedDate: `${dateStr} ${timeStr}`,
      approvedPiReference: approvedPiReference(order),
      postedBy: (req as any).user?.name || 'Accounting Department',
      issuedBy: order.materialIssuedByName || 'Store Keeper',
      notes: notes || 'Raw material stock consumption verified & posted to ledger',
      productionRequisitionNotes: String(order.productionRequisitionNotes || '').trim(),
      productionRequisitionNoteBy: (order as any).productionRequisitionNoteBy,
      items: resolvedItems,
      totalQuantity: verifiedQty,
      checkedCount
    };

    if (!db.stockJvRecords) db.stockJvRecords = [];
    const orderRevisionVoucherRecords = (db.stockJvRecords as any[]).filter((record: any) =>
      (record.orderId === order.id || record.masterOrderId === (order.masterOrderId || order.id)) &&
      record.orderRevisionReviewRequired
    );
    for (const previousVoucher of orderRevisionVoucherRecords) {
      previousVoucher.orderRevisionReviewRequired = false;
      previousVoucher.orderRevisionReviewResolvedAt = now.toISOString();
      previousVoucher.status = 'REVERSED';
    }
    // Posted ledger rows remain preserved for audit; revised vouchers are superseded, not deleted.
    db.stockJvRecords.unshift(jvRecord);
    if (!order.stockJvRecords) order.stockJvRecords = [];
    order.stockJvRecords.unshift(jvRecord);

    order.stockJournalStatus = 'POSTED';
    // Clear the matching pending queue row in the same persistence snapshot as
    // the order transition so stale queue data cannot make the JV reappear.
    for (const queueRow of (db.stockGeneral || []) as any[]) {
      if ((queueRow.masterOrderId === (order.masterOrderId || order.id) || queueRow.orderId === order.id) &&
          queueRow.recordType !== 'FINISHED_STOCK_CHANGE') {
        queueRow.status = 'POSTED';
        queueRow.stockJournalStatus = 'POSTED';
        queueRow.jvNumber = jvRef;
        queueRow.postedAt = now.toISOString();
      }
    }
    order.lastJvNumber = jvRef;
    (order as any).stockJournalReviewVoucherNumber = undefined;
    (order as any).stockJournalReviewVoucherDate = undefined;
    (order as any).stockJournalReviewRequired = false;
    (order as any).stockJournalReviewRequiredBy = undefined;
    (order as any).stockJournalReviewReason = undefined;
    (order as any).stockJournalReviewRequiredAt = undefined;
    (order as any).stockJournalReviewReason = undefined;
    if (!(order as any).billingReviewRequired && !['PI_REVISION_REQUIRED', 'PI_REJECTED'].includes(String(order.piStatus || '').toUpperCase())) {
      (order as any).accountingReviewNotice = undefined;
      (order as any).accountingReviewRequiredAt = undefined;
      (order as any).accountingReviewRequiredBy = undefined;
    }

    appendOrderAudit(
      order,
      'STOCK_JV_POSTED',
      `Stock Journal (JV) Posted: ${jvRef}`,
      `Accounting posted verified Stock JV #${jvRef} for ${jvRecord.totalQuantity} units (${checkedCount} checked items). Notes: ${notes || 'Stock consumption posted'}`,
      updatedBy || 'Mehul Mehta (Accounts Manager)',
      'ACCOUNTING',
      { jvNumber: jvRef, totalQuantity: jvRecord.totalQuantity, items: jvRecord.items, checkedCount }
    );

    logAudit(db, updatedBy || 'Mehul Mehta (Accounts Manager)', 'accounting', 'STAGE_UPDATE', 
      `Stock Journal JV posted for Order #${order.masterOrderId || order.id} (JV #${jvRef})`, 
      getClientIp(req)
    );
    if (String(notes || '').trim()) (order as any).stockJournalInstructions = String(notes).trim();
    appendWorkflowInstruction(order, notes, 'STOCK_JOURNAL', 'Stock journal', updatedBy || 'System', 'ACCOUNTING');
    (req as any).hocOrderMutationIds = [String(order.id)];
    const persisted = await saveDatabase(db);
    if (persisted === false) {
      return res.status(503).json({ error: 'Stock Journal could not be confirmed in persistent storage. Refresh before retrying.' });
    }
    return res.json({
      success: true,
      order,
      jvRecord,
      message: `Stock Journal JV #${jvRef} posted successfully!`
    });
  });

  // Post the opt-in finished stock conversion as a separate Accounting JV.
  router.post('/accounting/stock-jv/:id/finished-stock-change/post', requireRoles('ACCOUNTING'), async (req: Request, res: Response) => {
    const db = ensureCrmDataInitialized(getDatabase());
    const { id } = req.params;
    const { jvNumber, updatedBy } = req.body || {};
    const cleanJvNumber = String(jvNumber || '').trim();
    if (!cleanJvNumber) return res.status(400).json({ error: 'Stock JV number is required before posting.' });
    const orderResult = await loadOrderForWorkflowMutation(db, id, true);
    if (orderResult.unavailable) return res.status(503).json({ error: 'Order SQL read failed; refusing to mutate a stale snapshot order.' });
    const order = orderResult.order;
    if (!order) return res.status(404).json({ error: 'Order not found.' });
    if (isTerminalCancelledOrder(order)) return res.status(409).json({ error: 'Cancelled orders cannot post stock journals.' });
    const request = order.finishedStockChangeRequest;
    if (!request || request.status !== 'PENDING') return res.status(409).json({ error: 'No pending finished stock change request exists for this order.' });
    const changeNotes = String(request.notes || '').trim();
    const items = Array.isArray(request.items) ? request.items : [];
    const hasExplicitChangeQuantities = request.changeQuantity !== undefined || items.some((item: any) => item.changeQuantity !== undefined);
    const changeQtyForItem = (item: any) => item.changeQuantity !== undefined
      ? Math.max(0, Number(item.changeQuantity) || 0)
      : hasExplicitChangeQuantities ? 0 : Math.max(0, Number(item.quantity) || 0);
    const postingItems = items.filter((item: any) => changeQtyForItem(item) > 0);
    const qty = request.changeQuantity !== undefined
      ? Number(request.changeQuantity) || 0
      : hasExplicitChangeQuantities
        ? postingItems.reduce((sum: number, item: any) => sum + changeQtyForItem(item), 0)
        : Number(request.readyStockQty) || 0;
    const itemQty = postingItems.reduce((sum: number, item: any) => sum + changeQtyForItem(item), 0);
    const invalidItemChange = postingItems.some((item: any) => changeQtyForItem(item) > (Number(item.quantity) || 0));
    if (qty <= 0 || qty > (Number(request.readyStockQty) || 0) || changeNotes.length < 5 || invalidItemChange || Math.abs(itemQty - qty) > 0.000001) {
      return res.status(409).json({ error: 'Finished stock request is incomplete or item quantities do not match.' });
    }
    if ((db.stockJvRecords || []).some((record: any) =>
      (record.orderId === order.id || record.masterOrderId === (order.masterOrderId || order.id)) &&
      record.recordType === 'FINISHED_STOCK_CHANGE' && record.postedBy !== 'Store Keeper Pending'
    )) return res.status(409).json({ error: 'Finished stock change JV is already posted.' });
    if (!checkAndBumpOrderVersionRequest(req, res, db, order)) return;

    const now = new Date();
    const { dateStr, timeStr } = getIndianDateTime(now);
    if ((db.stockJvRecords || []).some((record: any) => String(record.jvNumber || '').trim().toUpperCase() === cleanJvNumber.toUpperCase())) {
      return res.status(409).json({ error: 'This Stock JV number is already in use.' });
    }
    const jvRef = cleanJvNumber;
    const jvRecord: StockJvRecord = {
      recordType: 'FINISHED_STOCK_CHANGE', id: `jv-finish-${Date.now()}`, jvNumber: jvRef,
      orderId: order.id, masterOrderId: order.masterOrderId || order.id,
      customerShopName: order.customerShopName || order.shopName || order.customerName,
      customerCity: order.customerCity || order.city, date: dateStr, timestamp: now.toISOString(),
      formattedDate: `${dateStr} ${timeStr}`, approvedPiReference: approvedPiReference(order),
      postedBy: (req as any).user?.name || updatedBy || 'Accounting Department',
      issuedBy: request.requestedBy, notes: 'Finished stock specification/color change verified and posted.',
      finishedStockChangeNotes: changeNotes,
      finishedStockChangeNoteBy: request.requestedBy,
      items: postingItems.map((item: any) => {
        const changedQty = changeQtyForItem(item);
        return {
          id: item.id, modelNumber: String(item.modelNumber || 'Unspecified model'),
          productName: String(item.productName || item.modelNumber || 'Finished product'),
          quantity: changedQty, orderedQuantity: Number(item.quantity) || 0,
          issuedQuantity: changedQty, unit: 'pcs',
          description: item.variant || 'Finished stock specification change', checked: true, isRejected: false
        };
      }),
      totalQuantity: qty, checkedCount: items.length
    };
    if (!db.stockJvRecords) db.stockJvRecords = [];
    db.stockJvRecords.unshift(jvRecord);
    if (!order.stockJvRecords) order.stockJvRecords = [];
    order.stockJvRecords.unshift(jvRecord);
    request.status = 'POSTED'; request.jvNumber = jvRef;
    request.postedAt = now.toISOString(); request.postedBy = jvRecord.postedBy;
    const stockEntry = (db.stockGeneral || []).find((entry: any) =>
      entry.masterOrderId === (order.masterOrderId || order.id) && entry.recordType === 'FINISHED_STOCK_CHANGE'
    );
    if (stockEntry) {
      stockEntry.status = 'POSTED'; stockEntry.jvNumber = jvRef;
      stockEntry.postedAt = now.toISOString(); stockEntry.postedBy = jvRecord.postedBy;
    }
    appendOrderAudit(order, 'FINISHED_STOCK_CHANGE_JV_POSTED', `Finished Stock Change JV Posted: ${jvRef}`,
      `Accounting posted a finished stock change JV for ${qty} pieces requiring change from ${Number(request.readyStockQty) || 0} ready pieces. Instructions: ${changeNotes}`,
      updatedBy || jvRecord.postedBy, 'ACCOUNTING', { jvNumber: jvRef, quantity: qty, items: jvRecord.items });
    saveDatabase(db);
    return res.json({ success: true, order, jvRecord, message: `Finished Stock Change JV #${jvRef} posted successfully.` });
  });

  // Close an erroneous pending Stock Journal when the full order was already fulfilled from ready stock.
  router.post('/accounting/stock-jv/:id/not-required', requireRoles('ACCOUNTING'), async (req: Request, res: Response) => {
    const db = ensureCrmDataInitialized(getDatabase());
    const { id } = req.params;
    const { reason, updatedBy } = req.body || {};
    const cleanReason = String(reason || '').trim();
    if (cleanReason.length < 5 || cleanReason.length > 500) {
      return res.status(400).json({ error: 'Enter a reason between 5 and 500 characters.' });
    }

    const orderResult = await loadOrderForWorkflowMutation(db, id, true);
    if (orderResult.unavailable) return res.status(503).json({ error: 'Order SQL read failed; refusing to mutate a stale snapshot order.' });
    const order = orderResult.order;
    if (!order) return res.status(404).json({ error: 'Order not found.' });

    const orderKey = order.masterOrderId || order.id;
    const hasPostedJournal = (db.stockJvRecords || []).some(r =>
      (r.orderId === order.id || r.masterOrderId === orderKey) && r.recordType !== 'FINISHED_STOCK_CHANGE' && r.postedBy !== 'Store Keeper Pending'
    ) || String(order.stockJournalStatus || '').toUpperCase() === 'POSTED';
    if (hasPostedJournal) {
      return res.status(409).json({ error: 'A posted Stock Journal is historical and cannot be terminated here.' });
    }

    const readyQty = Number(order.readyStockQty) || 0;
    const manufactureQty = Number(order.toManufactureQty);
    const actualItemIssue = (order.items || []).reduce((sum: number, item: any) =>
      sum + Math.max(0, Number(item.actualIssuedQty) || 0, Number(item.issuedQuantity) || 0), 0
    );
    const issueAudit = (order.orderAuditTrail || (order as any).auditLog || (order as any).auditTrail || []).some((entry: any) => {
      const data = entry.metadata || entry.data || {};
      const kind = String(entry.stage || entry.eventType || entry.action || entry.type || '').toUpperCase();
      const recordedQty = Math.max(0, Number(data.actualIssued) || 0, Number(data.issuedQuantity) || 0, Number(data.quantity) || 0);
      return ['STORE_MATERIAL_ISSUED', 'MATERIAL_FORWARDED'].includes(kind) && recordedQty > 0;
    });
    const existingIssuePhotos = Boolean(order.materialIssuedPhoto || order.materialPhotoUrls?.length || order.materialIssuedPhotos?.length);

    // Legacy 100%-ready records may falsely put ready units in materialIssuedQty.
    // Only allow termination when the actual item and issue audit evidence is zero.
    if (!(Number.isFinite(manufactureQty) && manufactureQty === 0 && readyQty > 0) ||
        actualItemIssue > 0 || issueAudit || existingIssuePhotos) {
      return res.status(409).json({ error: 'Termination is allowed only for a full-ready-stock order with no evidence of material issuance.' });
    }
    if (!checkAndBumpOrderVersionRequest(req, res, db, order)) return;

    const now = new Date().toISOString();
    order.materialStatus = 'NOT_APPLICABLE';
    order.materialIssuedQty = 0;
    order.stockJournalStatus = 'NOT_APPLICABLE';
    order.stockJournalQuantity = 0;
    (order as any).stockJournalTermination = { reason: cleanReason, by: updatedBy || 'Accounting', at: now };

    // Keep the record for audit/history, but take the erroneous pending row out of the work queue.
    for (const entry of (db.stockGeneral || []).filter((row: any) => row.masterOrderId === orderKey && row.recordType !== 'FINISHED_STOCK_CHANGE' && String(row.status || '').toUpperCase() === 'PENDING')) {
      entry.status = 'NOT_APPLICABLE';
      entry.terminationReason = cleanReason;
      entry.terminatedBy = updatedBy || 'Accounting';
      entry.terminatedAt = now;
    }

    appendOrderAudit(
      order,
      'STOCK_JV_NOT_REQUIRED',
      'Stock Journal marked not required',
      `Pending Stock Journal closed because the order was fulfilled from ready stock. Reason: ${cleanReason}`,
      updatedBy || 'Accounting',
      'ACCOUNTING',
      { reason: cleanReason, readyStockQty: readyQty, materialIssuedQty: 0, status: 'NOT_APPLICABLE' }
    );
    logAudit(db, updatedBy || 'Accounting', 'accounting', 'STAGE_UPDATE',
      `Stock Journal pending entry marked not required for Order #${orderKey}: ${cleanReason}`,
      getClientIp(req)
    );
    saveDatabase(db);
    return res.json({ success: true, order, message: 'Pending Stock Journal marked not required.' });
  });

  const mountingPcbPartyPublic = (party: any) => ({
    id: party.id,
    name: party.name,
    personName: party.personName || '',
    phone: party.phone || '',
    memberId: normalizeMobileDigits(party.memberId || party.phone),
    address: party.address || '',
    photoUrl: party.photoUrl || '',
    active: party.active !== false,
    createdAt: party.createdAt,
    hasRecoverablePassword: Boolean(party.encryptedPassword && party.passwordHash)
  });
  const mountingPcbPartyAdminMember = (party: any) => ({
    id: party.id, memberId: normalizeMobileDigits(party.memberId || party.phone),
    name: party.name || '', role: 'PCB_JOB_WORK_PARTY',
    mobile: normalizeMobileDigits(party.phone || party.memberId), email: '',
    department: 'PCB Job-work', status: party.active === false ? 'inactive' : 'active',
    photoUrl: party.photoUrl || '', personName: party.personName || '',
    address: party.address || '', hasRecoverablePassword: Boolean(party.encryptedPassword && party.passwordHash),
    createdAt: party.createdAt
  });
  const mountingPcbMobileTaken = (db: any, mobile: string, excludePartyId = '') =>
    (db.members || []).some((member: any) => member.status !== 'inactive' && normalizeMobileDigits(member.mobile) === mobile) ||
    (db.salesReps || []).some((rep: any) => rep.status !== 'inactive' && normalizeMobileDigits(rep.mobile) === mobile) ||
    (db.customers || []).some((customer: any) => customer.status !== 'inactive' && normalizeMobileDigits(customer.mobile) === mobile) ||
    (((db.mountingPcbParties || []) as any[]).some(party => party.id !== excludePartyId && party.active !== false && normalizeMobileDigits(party.phone || party.mobile) === mobile));

  // The signed-in party can read only its own PCB job-work ledger.
  const buildMountingPcbPartyDashboard = (db: any, party: any) => {
    const transactions = (((db as any).mountingPcbJobWorkTransactions || []) as any[])
      .filter(tx => tx.partyId === party.id && !tx.deletedAt)
      .sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')) || String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
    const involvedItemIds = new Set(transactions.map(tx => tx.bareItemId).filter(Boolean));
    const items = (db.mountingPcbItems || []).filter((item: any) => involvedItemIds.has(item.id));
    const partyInfo = mountingPcbPartyPublic(party);
    const pendingByModel = summarizeMountingPcbJobWork(items, [partyInfo], transactions).filter(row => row.pending > 0);
    const returnSubmissions = (((db as any).mountingPcbReturnSubmissions || []) as any[])
      .filter(record => record.partyId === party.id)
      .sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
    const notificationCutoff = Date.now() - 30 * 24 * 60 * 60 * 1000;
    const notifications = ((db.notifications || []) as any[])
      .filter(record => {
        const createdAt = Date.parse(String(record.createdAt || ''));
        return String(record.recipientId || '') === String(party.id) &&
          String(record.recipientRole || '').toUpperCase() === 'PCB_JOB_WORK_PARTY' &&
          Number.isFinite(createdAt) && createdAt >= notificationCutoff;
      })
      .sort((a, b) => Date.parse(String(b.createdAt || '')) - Date.parse(String(a.createdAt || '')))
      .map(record => ({ id: record.id, title: record.title, message: record.message, createdAt: record.createdAt, read: Array.isArray(record.readBy) ? record.readBy.includes(String(party.id)) : Boolean(record.read) }));
    const smdItems = (((db as any).mountingPcbSmdItems || []) as any[]).filter(record => record.active !== false);
    return { party: partyInfo, items, smdItems, transactions, pendingByModel, returnSubmissions, notifications };
  };

  router.get('/mounting-pcb/party-dashboard', requireRoles('PCB_JOB_WORK_PARTY'), (req: Request, res: Response) => {
    const db = ensureCrmDataInitialized(getDatabase());
    const session = (req as any).user;
    if (String(session?.role || '').toUpperCase() !== 'PCB_JOB_WORK_PARTY') {
      return res.status(403).json({ error: 'This portal is available to PCB job-work parties only.' });
    }
    const partyId = String(session?.userId || '');
    const party = ((db as any).mountingPcbParties || []).find((record: any) => record.id === partyId || normalizeMobileDigits(record.phone || record.memberId) === normalizeMobileDigits(session?.identifier));
    if (!party || party.active === false) return res.status(404).json({ error: 'Job-work party account is unavailable.' });
    return res.json(buildMountingPcbPartyDashboard(db, party));
  });

  router.get('/mounting-pcb/admin-preview/:partyId', (req: Request, res: Response) => {
    const session = (req as any).user;
    if (!['MAIN_ADMIN', 'ADMIN', 'SUPER_ADMIN'].includes(String(session?.role || '').toUpperCase())) {
      return res.status(403).json({ error: 'Main Admin access is required to preview a PCB party dashboard.' });
    }
    const db = ensureCrmDataInitialized(getDatabase());
    const partyId = String(req.params.partyId || '');
    const party = ((db as any).mountingPcbParties || []).find((record: any) => String(record.id) === partyId || String(record.memberId) === partyId);
    if (!party) return res.status(404).json({ error: 'PCB job-work party account was not found.' });
    return res.json(buildMountingPcbPartyDashboard(db, party));
  });

  // A party's declared return stays outside the ledger until Accounting verifies it.
  router.post('/mounting-pcb/party-return-submissions', requireRoles('PCB_JOB_WORK_PARTY'), (req: Request, res: Response) => {
    const db = ensureCrmDataInitialized(getDatabase());
    const session = (req as any).user || {};
    const party = (((db as any).mountingPcbParties || []) as any[]).find(record => record.active !== false && (record.id === String(session.userId || '') || normalizeMobileDigits(record.phone || record.memberId) === normalizeMobileDigits(session.identifier)));
    if (!party) return res.status(404).json({ error: 'Job-work party account is unavailable.' });
    if (!Array.isArray(db.mountingPcbItems)) db.mountingPcbItems = [];
    if (!Array.isArray((db as any).mountingPcbJobWorkTransactions)) (db as any).mountingPcbJobWorkTransactions = [];
    if (!Array.isArray((db as any).mountingPcbReturnSubmissions)) (db as any).mountingPcbReturnSubmissions = [];
    const date = String(req.body?.date || new Date().toISOString().slice(0, 10));
    const dateParts = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
    const validDate = dateParts ? new Date(Date.UTC(Number(dateParts[1]), Number(dateParts[2]) - 1, Number(dateParts[3]))).toISOString().slice(0, 10) : '';
    if (!dateParts || validDate !== date) return res.status(400).json({ error: 'Enter a valid return date.' });
    const amount = Number(req.body?.amount);
    const voucherPhotoUrl = String(req.body?.voucherPhotoUrl || '').trim();
    const voucherPhotoName = String(req.body?.voucherPhotoName || '').trim().slice(0, 255);
    if (!Number.isFinite(amount) || amount <= 0) return res.status(400).json({ error: 'Enter the full manual voucher amount.' });
    if (!voucherPhotoUrl) return res.status(400).json({ error: 'Upload a photo of the manual voucher.' });
    const inputLines = Array.isArray(req.body?.lines) ? req.body.lines : [];
    if (!inputLines.length || inputLines.length > 100) return res.status(400).json({ error: 'Add between 1 and 100 PCB return lines.' });
    const variantParent = new Map<string, string>();
    for (const item of db.mountingPcbItems) for (const finish of item.finishedItems || []) variantParent.set(finish.id, item.id);
    const seen = new Set<string>();
    const lines: any[] = [];
    for (const line of inputLines) {
      const returnType = String(line?.returnType || (line?.finishedItemId ? 'FINISHED_RETURN' : 'BARE_RETURN'));
      const finishedItemId = returnType === 'FINISHED_RETURN' ? String(line?.finishedItemId || '') : '';
      const smdItemId = returnType === 'SMD_RETURN' ? String(line?.smdItemId || '') : '';
      const bareItemId = returnType === 'BARE_RETURN' ? String(line?.bareItemId || '') : returnType === 'FINISHED_RETURN' ? variantParent.get(finishedItemId) || '' : '';
      const model = bareItemId ? db.mountingPcbItems.find(item => item.id === bareItemId) : undefined;
      const smd = smdItemId ? (((db as any).mountingPcbSmdItems || []) as any[]).find(item => item.id === smdItemId && item.active !== false) : undefined;
      const duplicateKey = returnType === 'BARE_RETURN' ? 'BARE:' + bareItemId : returnType === 'FINISHED_RETURN' ? 'FINISH:' + finishedItemId : 'SMD:' + smdItemId;
      const quantity = Number(line?.quantity);
      if (!['BARE_RETURN', 'FINISHED_RETURN', 'SMD_RETURN'].includes(returnType) ||
          (returnType === 'SMD_RETURN' ? !smd : !model) ||
          (returnType === 'FINISHED_RETURN' && !finishedItemId) || seen.has(duplicateKey)) {
        return res.status(400).json({ error: 'Choose a valid, non-duplicated Bare PCB model, Finish PCB variant, or SMD model.' });
      }
      if (!Number.isSafeInteger(quantity) || quantity <= 0) return res.status(400).json({ error: 'Each submitted quantity must be a positive whole number.' });
      seen.add(duplicateKey);
      lines.push({ id: 'mpbrl-' + crypto.randomBytes(8).toString('hex'), returnType, bareItemId, ...(finishedItemId ? { finishedItemId } : {}), ...(smdItemId ? { smdItemId } : {}), submittedQuantity: quantity });
    }
    const balances = summarizeMountingPcbJobWork(db.mountingPcbItems, [party], (db as any).mountingPcbJobWorkTransactions);
    const openSubmissions = ((db as any).mountingPcbReturnSubmissions as any[]).filter(record => record.partyId === party.id && ['SUBMITTED', 'NEEDS_CORRECTION'].includes(record.status));
    const requested: Record<string, number> = {};
    const reserved: Record<string, number> = {};
    const requestedSmd: Record<string, number> = {};
    const reservedSmd: Record<string, number> = {};
    const smdItems = (((db as any).mountingPcbSmdItems || []) as any[]);
    for (const line of lines) {
      if (line.returnType === 'SMD_RETURN') requestedSmd[line.smdItemId] = (requestedSmd[line.smdItemId] || 0) + line.submittedQuantity;
      else {
        requested[line.bareItemId] = (requested[line.bareItemId] || 0) + line.submittedQuantity;
        if (line.returnType === 'FINISHED_RETURN') {
          const finish = db.mountingPcbItems.flatMap(item => item.finishedItems || []).find((row: any) => row.id === line.finishedItemId) as any;
          for (const mapping of finish?.smdMappings || []) requestedSmd[mapping.smdItemId] = (requestedSmd[mapping.smdItemId] || 0) + Number(mapping.quantity) * line.submittedQuantity;
        }
      }
    }
    const reserveLine = (line: any, target: Record<string, number>) => {
      if (line.returnType === 'SMD_RETURN') reservedSmd[line.smdItemId] = (reservedSmd[line.smdItemId] || 0) + Number(line.submittedQuantity || 0);
      else {
        target[line.bareItemId] = (target[line.bareItemId] || 0) + Number(line.submittedQuantity || 0);
        if (line.returnType === 'FINISHED_RETURN') {
          const finish = db.mountingPcbItems.flatMap(item => item.finishedItems || []).find((row: any) => row.id === line.finishedItemId);
          for (const mapping of finish?.smdMappings || []) targetSmd(target, mapping.smdItemId, Number(mapping.quantity) * Number(line.submittedQuantity || 0));
        }
      }
    };
    const targetSmd = (target: Record<string, number>, id: string, qty: number) => { reservedSmd[id] = (reservedSmd[id] || 0) + qty; };
    for (const record of openSubmissions) for (const line of record.lines || []) reserveLine(line, reserved);
    for (const [bareItemId, quantity] of Object.entries(requested)) {
      const pending = balances.find(row => row.bareItemId === bareItemId)?.pending || 0;
      const available = Math.max(0, pending - (reserved[bareItemId] || 0));
      if (quantity > available) {
        const item = db.mountingPcbItems.find(candidate => candidate.id === bareItemId);
        return res.status(409).json({ error: 'Quantity exceeds available pending PCB for ' + (item?.name || 'this model') + '. Available: ' + available + '.' });
      }
    }
    const activeTx = (((db as any).mountingPcbJobWorkTransactions || []) as any[]).filter(tx => tx.partyId === party.id && !tx.deletedAt);
    for (const [smdId, quantity] of Object.entries(requestedSmd)) {
      const pending = activeTx.reduce((sum, tx) => sum + (tx.smdItemId === smdId ? (tx.type === 'SMD_ISSUE' ? Number(tx.quantity) : tx.type === 'SMD_RETURN' || tx.type === 'SMD_CONSUMED' ? -Number(tx.quantity) : 0) : 0), 0);
      const available = Math.max(0, pending - (reservedSmd[smdId] || 0));
      if (quantity > available) return res.status(409).json({ error: 'SMD return exceeds available pending quantity for ' + (smdItems.find(item => item.id === smdId)?.name || 'this model') + '. Available: ' + Math.max(0, available) + '.' });
    }
    const createdAt = new Date().toISOString();
    const submission = {
      id: 'mpbr-' + Date.now().toString(36) + '-' + crypto.randomBytes(4).toString('hex'),
      voucherNo: 'PCB-RET-' + new Date().toISOString().slice(0, 10).replace(/-/g, '') + '-' + crypto.randomBytes(2).toString('hex').toUpperCase(),
      partyId: party.id, date, notes: String(req.body?.notes || '').trim().slice(0, 500), amount, voucherPhotoUrl, voucherPhotoName, lines,
      status: 'SUBMITTED', createdAt, updatedAt: createdAt
    };
    (db as any).mountingPcbReturnSubmissions.unshift(submission);
    addUserNotification(db, '', 'ACCOUNTING', 'PCB job-work return submitted', party.name + ' submitted ' + submission.voucherNo + ' for quantity verification.', { type: 'factory', targetDepartment: 'ACCOUNTING' } as any);
    saveDatabase(db);
    return res.status(201).json({ success: true, submission });
  });

  router.put('/mounting-pcb/party-return-submissions/:submissionId', requireRoles('PCB_JOB_WORK_PARTY'), (req: Request, res: Response) => {
    const db = ensureCrmDataInitialized(getDatabase());
    const session = (req as any).user || {};
    const party = (((db as any).mountingPcbParties || []) as any[]).find(record => record.active !== false && (record.id === String(session.userId || '') || normalizeMobileDigits(record.phone || record.memberId) === normalizeMobileDigits(session.identifier)));
    const submissions = ((db as any).mountingPcbReturnSubmissions || []) as any[];
    const submission = submissions.find(record => record.id === String(req.params.submissionId) && record.partyId === party?.id);
    if (!party || !submission) return res.status(404).json({ error: 'Return submission not found.' });
    if (submission.status !== 'NEEDS_CORRECTION') return res.status(409).json({ error: 'Only a return sent back for correction can be resubmitted.' });
    if (!Array.isArray(db.mountingPcbItems)) db.mountingPcbItems = [];
    const amount = Number(req.body?.amount);
    const voucherPhotoUrl = String(req.body?.voucherPhotoUrl || '').trim();
    const voucherPhotoName = String(req.body?.voucherPhotoName || '').trim().slice(0, 255);
    if (!Number.isFinite(amount) || amount <= 0 || !voucherPhotoUrl) return res.status(400).json({ error: 'A valid voucher amount and voucher photo are required.' });
    const inputLines = Array.isArray(req.body?.lines) ? req.body.lines : [];
    if (!inputLines.length || inputLines.length > 100) return res.status(400).json({ error: 'Add between 1 and 100 Finish PCB lines.' });
    const variantParent = new Map<string, string>();
    for (const item of db.mountingPcbItems) for (const finish of item.finishedItems || []) variantParent.set(finish.id, item.id);
    const lines: any[] = [];
    const seen = new Set<string>();
    for (const line of inputLines) {
      const returnType = String(line?.returnType || (line?.finishedItemId ? 'FINISHED_RETURN' : 'BARE_RETURN'));
      const finishedItemId = returnType === 'FINISHED_RETURN' ? String(line?.finishedItemId || '') : '';
      const smdItemId = returnType === 'SMD_RETURN' ? String(line?.smdItemId || '') : '';
      const bareItemId = returnType === 'BARE_RETURN' ? String(line?.bareItemId || '') : returnType === 'FINISHED_RETURN' ? variantParent.get(finishedItemId) || '' : '';
      const model = bareItemId ? db.mountingPcbItems.find(item => item.id === bareItemId) : undefined;
      const smd = smdItemId ? (((db as any).mountingPcbSmdItems || []) as any[]).find(item => item.id === smdItemId && item.active !== false) : undefined;
      const duplicateKey = returnType === 'BARE_RETURN' ? 'BARE:' + bareItemId : returnType === 'FINISHED_RETURN' ? 'FINISH:' + finishedItemId : 'SMD:' + smdItemId;
      const quantity = Number(line?.quantity);
      if (!['BARE_RETURN', 'FINISHED_RETURN', 'SMD_RETURN'].includes(returnType) || (returnType === 'SMD_RETURN' ? !smd : !model) ||
          (returnType === 'FINISHED_RETURN' && !finishedItemId) || seen.has(duplicateKey) || !Number.isSafeInteger(quantity) || quantity <= 0) {
        return res.status(400).json({ error: 'Choose unique Bare PCB models, Finish PCB variants, or SMD models and enter positive whole-number quantities.' });
      }
      seen.add(duplicateKey);
      lines.push({ id: 'mpbrl-' + crypto.randomBytes(8).toString('hex'), returnType, bareItemId, ...(finishedItemId ? { finishedItemId } : {}), ...(smdItemId ? { smdItemId } : {}), submittedQuantity: quantity });
    }
    const balances = summarizeMountingPcbJobWork(db.mountingPcbItems, [party], (db as any).mountingPcbJobWorkTransactions || []);
    const openSubmissions = submissions.filter(record => record.partyId === party.id && record.id !== submission.id && ['SUBMITTED', 'NEEDS_CORRECTION'].includes(record.status));
    const totals: Record<string, number> = {};
    const reserved: Record<string, number> = {};
    const smdTotals: Record<string, number> = {};
    const smdReserved: Record<string, number> = {};
    for (const line of lines) {
      if (line.returnType === 'SMD_RETURN') smdTotals[line.smdItemId] = (smdTotals[line.smdItemId] || 0) + line.submittedQuantity;
      else {
        totals[line.bareItemId] = (totals[line.bareItemId] || 0) + line.submittedQuantity;
        if (line.returnType === 'FINISHED_RETURN') {
          const finish = db.mountingPcbItems.flatMap(item => item.finishedItems || []).find((row: any) => row.id === line.finishedItemId) as any;
          for (const mapping of finish?.smdMappings || []) smdTotals[mapping.smdItemId] = (smdTotals[mapping.smdItemId] || 0) + Number(mapping.quantity) * line.submittedQuantity;
        }
      }
    }
    const allActive = (((db as any).mountingPcbJobWorkTransactions || []) as any[]).filter(tx => tx.partyId === party.id && !tx.deletedAt);
    for (const record of openSubmissions) for (const line of record.lines || []) {
      if (line.returnType === 'SMD_RETURN') smdReserved[line.smdItemId] = (smdReserved[line.smdItemId] || 0) + Number(line.submittedQuantity || 0);
      else {
        reserved[line.bareItemId] = (reserved[line.bareItemId] || 0) + Number(line.submittedQuantity || 0);
        if ((line.returnType || 'FINISHED_RETURN') === 'FINISHED_RETURN') {
          const finish = db.mountingPcbItems.flatMap(item => item.finishedItems || []).find((row: any) => row.id === line.finishedItemId);
          for (const mapping of finish?.smdMappings || []) smdReserved[mapping.smdItemId] = (smdReserved[mapping.smdItemId] || 0) + Number(mapping.quantity) * Number(line.submittedQuantity || 0);
        }
      }
    }
    for (const [bareItemId, quantity] of Object.entries(totals)) if (quantity > Math.max(0, (balances.find(row => row.bareItemId === bareItemId)?.pending || 0) - (reserved[bareItemId] || 0))) return res.status(409).json({ error: 'Resubmitted quantity exceeds the available pending quantity for this model.' });
    for (const [smdId, quantity] of Object.entries(smdTotals)) {
      const pending = allActive.reduce((sum, tx) => sum + (tx.smdItemId === smdId ? (tx.type === 'SMD_ISSUE' ? Number(tx.quantity) : tx.type === 'SMD_RETURN' || tx.type === 'SMD_CONSUMED' ? -Number(tx.quantity) : 0) : 0), 0);
      if (quantity > Math.max(0, pending - (smdReserved[smdId] || 0))) return res.status(409).json({ error: 'Resubmitted SMD return exceeds the available pending quantity.' });
    }
    const date = String(req.body?.date || submission.date);
    const dateParts = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
    const validDate = dateParts ? new Date(Date.UTC(Number(dateParts[1]), Number(dateParts[2]) - 1, Number(dateParts[3]))).toISOString().slice(0, 10) : '';
    if (!dateParts || validDate !== date) return res.status(400).json({ error: 'Enter a valid return date.' });
    submission.date = date;
    submission.notes = String(req.body?.notes || '').trim().slice(0, 500);
    submission.amount = amount;
    submission.voucherPhotoUrl = voucherPhotoUrl;
    submission.voucherPhotoName = voucherPhotoName;
    submission.lines = lines;
    submission.status = 'SUBMITTED';
    submission.updatedAt = new Date().toISOString();
    submission.accountingNotes = '';
    addUserNotification(db, '', 'ACCOUNTING', 'PCB job-work return resubmitted', party.name + ' resubmitted ' + submission.voucherNo + ' after correction.', { type: 'factory', targetDepartment: 'ACCOUNTING' } as any);
    saveDatabase(db);
    return res.json({ success: true, submission });
  });

  router.post('/mounting-pcb/party/change-password', requireRoles('PCB_JOB_WORK_PARTY'), (req: Request, res: Response) => {
    const db = ensureCrmDataInitialized(getDatabase());
    const user = (req as any).user;
    if (String(user?.role || '').toUpperCase() !== 'PCB_JOB_WORK_PARTY') return res.status(403).json({ error: 'Party access required.' });
    const party = (((db as any).mountingPcbParties || []) as any[]).find(record => record.id === String(user.userId || '') && record.active !== false);
    if (!party) return res.status(404).json({ error: 'Job-work party account is unavailable.' });
    const newPassword = String(req.body?.newPassword || '').trim();
    if (newPassword.length < 6 || newPassword.length > 100) return res.status(400).json({ error: 'Password must be between 6 and 100 characters.' });
    party.passwordHash = hashPassword(newPassword);
    party.encryptedPassword = encryptPasswordForReveal(newPassword);
    saveDatabase(db);
    return res.json({ success: true, message: 'Your password was updated.' });
  });

  // PCB job-work tracking only. These records never change inventory or Tally stock.
  router.get('/accounting/mounting-pcb', requireRoles('ACCOUNTING', 'FACTORY_MANAGER'), (req: Request, res: Response) => {
    const db = ensureCrmDataInitialized(getDatabase());
    const canViewPaymentTracking = String((req as any).user?.role || '').toUpperCase() === 'ACCOUNTING';
    if (!Array.isArray(db.mountingPcbItems)) db.mountingPcbItems = [];
    if (!Array.isArray((db as any).mountingPcbParties)) (db as any).mountingPcbParties = [];
    if (!Array.isArray((db as any).mountingPcbJobWorkTransactions)) (db as any).mountingPcbJobWorkTransactions = [];
    if (!Array.isArray((db as any).mountingPcbSmdItems)) (db as any).mountingPcbSmdItems = [];
    const ledgerRows = (((db as any).mountingPcbJobWorkTransactions || []) as any[]);
    const groupedLedger = new Map<string, any[]>();
    for (const tx of ledgerRows) {
      const id = String(tx.voucherId || '');
      if (!id) continue;
      groupedLedger.set(id, [...(groupedLedger.get(id) || []), tx]);
    }
    const fullyDeletedVoucherIds = new Set(Array.from(groupedLedger.entries())
      .filter(([, rows]) => rows.some(tx => tx.deletedAt) && rows.every(tx => tx.deletedAt))
      .map(([id]) => id));
    const deletedSubmissionIds = new Set(ledgerRows
      .filter(tx => fullyDeletedVoucherIds.has(String(tx.voucherId || '')) && tx.sourceSubmissionId)
      .map(tx => String(tx.sourceSubmissionId)));
    let reconciledDeletedVoucherLinks = false;
    const reconcileAt = new Date().toISOString();
    for (const payable of (((db as any).mountingPcbPayables || []) as any[])) {
      const linked = fullyDeletedVoucherIds.has(String(payable.voucherId || '')) ||
        fullyDeletedVoucherIds.has(String(payable.sourceVoucherId || '')) ||
        (payable.sourceSubmissionId && deletedSubmissionIds.has(String(payable.sourceSubmissionId)));
      if (!linked || payable.status === 'CANCELLED') continue;
      payable.creditAmount = Math.max(0, Number(payable.paidAmount || 0));
      payable.status = 'CANCELLED';
      payable.pendingAmount = 0;
      payable.cancelledAt = reconcileAt;
      payable.cancelledByName = 'System reconciliation';
      payable.cancelReason = 'Linked source voucher was already deleted.';
      payable.updatedAt = reconcileAt;
      reconciledDeletedVoucherLinks = true;
    }
    for (const submission of (((db as any).mountingPcbReturnSubmissions || []) as any[])) {
      if ((!deletedSubmissionIds.has(String(submission.id)) && !fullyDeletedVoucherIds.has(String(submission.acceptedVoucherId || ''))) || submission.status === 'CANCELLED') continue;
      submission.status = 'CANCELLED';
      submission.cancelledAt = reconcileAt;
      submission.cancelledByName = 'System reconciliation';
      submission.cancellationNote = 'Linked accepted voucher was already deleted.';
      submission.updatedAt = reconcileAt;
      reconciledDeletedVoucherLinks = true;
    }
    for (const journal of (((db as any).mountingPcbStockJournals || []) as any[])) {
      const linked = fullyDeletedVoucherIds.has(String(journal.sourceVoucherId || '')) ||
        (journal.sourceSubmissionId && deletedSubmissionIds.has(String(journal.sourceSubmissionId)));
      if (!linked || ['CANCELLED', 'REVERSED', 'REVERSAL_PENDING'].includes(String(journal.status || ''))) continue;
      journal.sourceDeletedAt = reconcileAt;
      journal.sourceDeletedBy = 'System reconciliation';
      if (journal.status === 'PENDING') {
        journal.status = 'CANCELLED';
        journal.cancelledAt = reconcileAt;
        journal.cancelledBy = 'System reconciliation';
      } else if (journal.status === 'POSTED') {
        journal.status = 'REVERSAL_PENDING';
        journal.reversalRequiredAt = reconcileAt;
        journal.reversalNotice = 'Source voucher was already deleted. Verify the posted stock entry and confirm its removal or reversal.';
      }
      reconciledDeletedVoucherLinks = true;
    }
    if (reconciledDeletedVoucherLinks) saveDatabase(db);
    const requestedLimit = Number(req.query.limit);
    const allItems = (db.mountingPcbItems || []) as any[];
    const allSmdItems = ((db as any).mountingPcbSmdItems || []) as any[];
    const allParties = ((db as any).mountingPcbParties || []) as any[];
    const allPayables = ((db as any).mountingPcbPayables || []) as any[];
    const pendingReturnSubmissionCount = (((db as any).mountingPcbReturnSubmissions || []) as any[]).filter((row: any) => row.status === 'SUBMITTED').length;
    const totalPendingJobWorkAmount = allPayables.filter((row: any) => row.status !== 'CANCELLED').reduce((sum: number, row: any) => sum + Math.max(0, Number(row.amount || 0) - Number(row.paidAmount || 0)), 0);
    const cancelledVoucherCredit = allPayables.filter((row: any) => row.status === 'CANCELLED').reduce((sum: number, row: any) => sum + Math.max(0, Number(row.creditAmount || row.paidAmount || 0)), 0);
    const summaryTransactions = ledgerRows;
    const summaryBareBalances = summarizeMountingPcbJobWork(allItems, allParties, summaryTransactions as any);
    const summarySmdBalances = summarizeMountingPcbSmdStock(allSmdItems, allParties, summaryTransactions as any);
    const summaryAutomaticUsage = summarizeMountingPcbAutomaticUsage(summaryTransactions as any);
    const pagination: Record<string, any> = {};
    const pageCollection = (rows: any[], cursorKey: string, predicate?: (row: any) => boolean) => {
      const query = String(req.query.q || '').trim().toLowerCase();
      const matching = rows.filter((row: any) => {
        let searchText = JSON.stringify(row || {});
        if (cursorKey === 'transactionCursor') {
          const party = (((db as any).mountingPcbParties || []) as any[]).find((entry: any) => String(entry.id) === String(row.partyId));
          const bare = (((db as any).mountingPcbItems || []) as any[]).find((entry: any) => String(entry.id) === String(row.bareItemId));
          const finish = (bare?.finishedItems || []).find((entry: any) => String(entry.id) === String(row.finishedItemId));
          const smd = (((db as any).mountingPcbSmdItems || []) as any[]).find((entry: any) => String(entry.id) === String(row.smdItemId));
          searchText += ' ' + [party?.name, bare?.name, finish?.name, smd?.name].join(' ');
        }
        return (!query || searchText.toLowerCase().includes(query)) && (!predicate || predicate(row));
      });
      const oldestFirst = String(req.query.sort || '').toLowerCase() === 'oldest';
      const sorted = matching.slice().sort((a: any, b: any) => {
        const order = String(b.date || b.createdAt || '').localeCompare(String(a.date || a.createdAt || '')) ||
          String(b.createdAt || '').localeCompare(String(a.createdAt || ''));
        return oldestFirst ? -order : order;
      });
      if (!Number.isFinite(requestedLimit) || requestedLimit <= 0) return sorted;
      const limit = Math.max(1, Math.min(50, requestedLimit));
      const offset = Math.max(0, Number(req.query[cursorKey]) || 0);
      const records = sorted.slice(offset, offset + limit);
      pagination[cursorKey.replace(/Cursor$/, '')] = { totalMatches: sorted.length, hasMore: offset + records.length < sorted.length, nextCursor: offset + records.length < sorted.length ? String(offset + records.length) : null };
      return records;
    };
    const journalHistoryMonth = String(req.query.stockJournalHistoryMonth || '');
    const isJournalHistory = (row: any) => ['POSTED', 'REVERSED', 'CANCELLED'].includes(String(row.status || '').toUpperCase());
    const mountingPcbStockJournalRows = (((db as any).mountingPcbStockJournals || []) as any[]).filter(row =>
      !journalHistoryMonth || !isJournalHistory(row) ||
      accountingHistoryMonth(row.postedAt, row.reversedAt, row.cancelledAt, row.date, row.createdAt) === journalHistoryMonth);
    const mountingPcbHistoryTotal = mountingPcbStockJournalRows.filter(isJournalHistory).length;
    const historyOnly = String(req.query.stockJournalHistoryOnly || '') === '1';
    const visibleStockJournals = journalHistoryMonth
      ? [
          ...(!historyOnly && Number(req.query.stockJournalCursor || 0) === 0
            ? mountingPcbStockJournalRows.filter(row => !isJournalHistory(row))
            : []),
          ...pageCollection(mountingPcbStockJournalRows.filter(isJournalHistory), 'stockJournalCursor')
        ]
      : pageCollection(
          historyOnly ? mountingPcbStockJournalRows.filter(isJournalHistory) : mountingPcbStockJournalRows,
          'stockJournalCursor'
        );
    const transactionPredicate = (row: any) => {
      const date = String(req.query.date || '');
      const partyId = String(req.query.partyId || '');
      const movement = String(req.query.movement || '');
      const bareItemId = String(req.query.bareItemId || '');
      const finishedItemId = String(req.query.finishedItemId || '');
      const smdItemId = String(req.query.smdItemId || '');
      const voucherId = String(req.query.voucherId || '');
      if (date && String(row.date || '') !== date) return false;
      if (partyId && String(row.partyId || '') !== partyId) return false;
      if (movement && String(row.type || '') !== movement) return false;
      if (bareItemId && String(row.bareItemId || '') !== bareItemId) return false;
      if (finishedItemId && String(row.finishedItemId || '') !== finishedItemId) return false;
      if (smdItemId && String(row.smdItemId || '') !== smdItemId) return false;
      if (voucherId && String(row.voucherId || '') !== voucherId) return false;
      return true;
    };
    return res.json({
      items: db.mountingPcbItems,
      smdItems: (db as any).mountingPcbSmdItems.filter((item: any) => item.active !== false).sort((a: any, b: any) => a.name.localeCompare(b.name)),
      parties: (db as any).mountingPcbParties.filter((party: any) => party.active !== false).sort((a: any, b: any) => a.name.localeCompare(b.name)).map((party: any) => ({ id: party.id, name: party.name, phone: party.phone || party.mobile || '', memberId: normalizeMobileDigits(party.memberId || party.phone), active: true })),
      transactions: pageCollection((db as any).mountingPcbJobWorkTransactions || [], 'transactionCursor', transactionPredicate),
      mountingPcbPayables: canViewPaymentTracking ? pageCollection((db as any).mountingPcbPayables || [], 'payableCursor') : [],
      mountingPcbPayments: canViewPaymentTracking ? pageCollection((db as any).mountingPcbPayments || [], 'paymentCursor') : [],
      mountingPcbStockJournals: visibleStockJournals,
      mountingPcbStockJournalHistoryTotal: mountingPcbHistoryTotal,
      returnSubmissions: pageCollection((db as any).mountingPcbReturnSubmissions || [], 'returnSubmissionCursor'),
      pendingReturnSubmissionCount,
      mountingPcbSummary: { bareBalances: summaryBareBalances, smdBalances: summarySmdBalances, automaticUsage: summaryAutomaticUsage, totalPendingJobWorkAmount, cancelledVoucherCredit },
      pagination
    });
  });

  router.post('/accounting/mounting-pcb/party-return-submissions/:submissionId/review', requireRoles('ACCOUNTING', 'FACTORY_MANAGER'), (req: Request, res: Response) => {
    const db = ensureCrmDataInitialized(getDatabase());
    if (!Array.isArray(db.mountingPcbItems)) db.mountingPcbItems = [];
    if (!Array.isArray((db as any).mountingPcbJobWorkTransactions)) (db as any).mountingPcbJobWorkTransactions = [];
    const submissions = ((db as any).mountingPcbReturnSubmissions || []) as any[];
    const submission = submissions.find(record => record.id === String(req.params.submissionId));
    if (!submission) return res.status(404).json({ error: 'Party return submission not found.' });
    if (submission.status !== 'SUBMITTED') return res.status(409).json({ error: 'This return submission has already been reviewed.' });
    const action = String(req.body?.action || 'ACCEPT');
    const note = String(req.body?.accountingNotes || '').trim().slice(0, 1000);
    const actor = (req as any).user || {};
    if (action === 'NEEDS_CORRECTION') {
      if (!note) return res.status(400).json({ error: 'Add a correction note before returning this voucher.' });
      const reviewedAt = new Date().toISOString();
      submission.status = 'NEEDS_CORRECTION';
      submission.accountingNotes = note;
      submission.reviewedAt = reviewedAt;
      submission.reviewedByName = String(actor.name || actor.identifier || 'Accounting');
      submission.updatedAt = reviewedAt;
      addUserNotification(db, String(submission.partyId), 'PCB_JOB_WORK_PARTY', 'PCB return needs correction', submission.voucherNo + ': ' + note, { type: 'factory', targetDepartment: 'ACCOUNTING' } as any);
      saveDatabase(db);
      return res.json({ success: true, submission });
    }
    if (action !== 'ACCEPT') return res.status(400).json({ error: 'Choose accept or send for correction.' });
    const verifiedAmount = Number(req.body?.amount ?? submission.amount);
    if (action === 'ACCEPT' && (!Number.isFinite(verifiedAmount) || verifiedAmount <= 0)) return res.status(400).json({ error: 'Enter a valid total job-work voucher amount.' });
    const actualLines = Array.isArray(req.body?.lines) ? req.body.lines : [];
    const actualByLine = new Map<string, number>();
    for (const line of actualLines) {
      const id = String(line?.id || '');
      if (line?.acceptedQuantity === '' || line?.acceptedQuantity === null || line?.acceptedQuantity === undefined) return res.status(400).json({ error: 'Enter an actual received quantity for every submitted PCB line. Use zero if none was received.' });
      const quantity = Number(line?.acceptedQuantity);
      if (!submission.lines.some((entry: any) => entry.id === id) || actualByLine.has(id) || !Number.isSafeInteger(quantity) || quantity < 0) return res.status(400).json({ error: 'Enter a valid non-negative actual quantity for every submitted line.' });
      actualByLine.set(id, quantity);
    }
    if (actualByLine.size !== submission.lines.length) return res.status(400).json({ error: 'Review every submitted PCB line.' });
    const variantParent = new Map<string, string>();
    for (const item of db.mountingPcbItems) for (const finish of item.finishedItems || []) variantParent.set(finish.id, item.id);
    const totals: Record<string, number> = {};
    const smdUsage: Record<string, number> = {};
    const smdReturns: Record<string, number> = {};
    const finishes = db.mountingPcbItems.flatMap(item => item.finishedItems || []);
    const smdItems = (((db as any).mountingPcbSmdItems || []) as any[]);
    for (const line of submission.lines) {
      const returnType = line.returnType || 'FINISHED_RETURN';
      const acceptedQuantity = actualByLine.get(line.id) || 0;
      if (returnType === 'SMD_RETURN') {
        if (!smdItems.some(item => item.id === line.smdItemId && item.active !== false)) return res.status(409).json({ error: 'An SMD model changed. Refresh and review this voucher again.' });
        smdReturns[line.smdItemId] = (smdReturns[line.smdItemId] || 0) + acceptedQuantity;
        continue;
      }
      const modelExists = db.mountingPcbItems.some(item => item.id === line.bareItemId);
      if (!modelExists || !['BARE_RETURN', 'FINISHED_RETURN'].includes(returnType) ||
          (returnType === 'FINISHED_RETURN' && variantParent.get(line.finishedItemId) !== line.bareItemId)) {
        return res.status(409).json({ error: 'A PCB model or Finish PCB mapping changed. Refresh and review this voucher again.' });
      }
      totals[line.bareItemId] = (totals[line.bareItemId] || 0) + acceptedQuantity;
      if (returnType === 'FINISHED_RETURN' && acceptedQuantity > 0) {
        const finish = finishes.find((entry: any) => entry.id === line.finishedItemId) as any;
        for (const mapping of finish?.smdMappings || []) {
          if (!smdItems.some(item => item.id === mapping.smdItemId && item.active !== false) || !Number.isSafeInteger(Number(mapping.quantity)) || Number(mapping.quantity) <= 0) return res.status(409).json({ error: 'The SMD mapping for this Finish PCB is invalid. Refresh and correct the mapping before accepting.' });
          smdUsage[mapping.smdItemId] = (smdUsage[mapping.smdItemId] || 0) + acceptedQuantity * Number(mapping.quantity);
        }
      }
    }
    const liveTransactions = (((db as any).mountingPcbJobWorkTransactions || []) as any[]).filter(tx => !tx.deletedAt);
    const balances = summarizeMountingPcbJobWork(db.mountingPcbItems, (db as any).mountingPcbParties || [], liveTransactions);
    for (const [bareItemId, quantity] of Object.entries(totals)) {
      const pending = balances.find(row => row.partyId === submission.partyId && row.bareItemId === bareItemId)?.pending || 0;
      if (quantity > pending) return res.status(409).json({ error: 'Accepted quantity exceeds this party’s current pending quantity.' });
    }
    for (const smdId of new Set([...Object.keys(smdUsage), ...Object.keys(smdReturns)])) {
      const pending = liveTransactions.reduce((sum, tx) => sum + (tx.partyId === submission.partyId && tx.smdItemId === smdId ? (tx.type === 'SMD_ISSUE' ? Number(tx.quantity) : tx.type === 'SMD_RETURN' || tx.type === 'SMD_CONSUMED' ? -Number(tx.quantity) : 0) : 0), 0);
      if ((smdUsage[smdId] || 0) + (smdReturns[smdId] || 0) > pending) return res.status(409).json({ error: 'Accepted Finish PCB consumption and SMD returns exceed this party’s available SMD balance for ' + (smdItems.find(item => item.id === smdId)?.name || 'an SMD model') + '.' });
    }
    const hasMismatch = submission.lines.some((line: any) => Number(actualByLine.get(line.id) || 0) !== Number(line.submittedQuantity));
    if (hasMismatch && !note) return res.status(400).json({ error: 'Add an Accounting note when the received quantity differs from the submitted quantity.' });
    for (const line of submission.lines) line.acceptedQuantity = actualByLine.get(line.id) || 0;
    const acceptedTotal = submission.lines.reduce((sum: number, line: any) => sum + Number(actualByLine.get(line.id) || 0), 0);
    const voucherId = 'mpbv-' + Date.now().toString(36) + '-' + crypto.randomBytes(4).toString('hex');
    const voucherNo = 'PCB-IN-' + new Date().toISOString().slice(0, 10).replace(/-/g, '') + '-' + crypto.randomBytes(2).toString('hex').toUpperCase();
    const createdAt = new Date().toISOString();
    const acceptedTransactions: any[] = [];
    for (const line of submission.lines) {
      const quantity = Number(actualByLine.get(line.id) || 0);
      if (quantity <= 0) continue;
      const returnType = line.returnType || 'FINISHED_RETURN';
      acceptedTransactions.push({
        id: 'mpbt-' + crypto.randomBytes(8).toString('hex'), voucherId, voucherNo, partyId: submission.partyId,
        type: returnType, bareItemId: line.bareItemId || '', ...(line.finishedItemId ? { finishedItemId: line.finishedItemId } : {}), ...(line.smdItemId ? { smdItemId: line.smdItemId } : {}),
        quantity, date: submission.date, notes: [submission.voucherNo, note].filter(Boolean).join(' · '), createdAt,
        createdById: String(actor.userId || actor.identifier || ''), createdByName: String(actor.name || actor.identifier || 'Accounting'), createdByRole: String(actor.role || 'ACCOUNTING'),
        sourceSubmissionId: submission.id
      });
      if (returnType === 'FINISHED_RETURN') {
        const finish = db.mountingPcbItems.flatMap(item => item.finishedItems || []).find((entry: any) => entry.id === line.finishedItemId) as any;
        for (const mapping of finish?.smdMappings || []) acceptedTransactions.push({
          id: 'mpbt-' + crypto.randomBytes(8).toString('hex'), voucherId, voucherNo, partyId: submission.partyId,
          type: 'SMD_CONSUMED', bareItemId: line.bareItemId, finishedItemId: line.finishedItemId, smdItemId: mapping.smdItemId,
          quantity: quantity * Number(mapping.quantity), date: submission.date,
          notes: 'Consumed for accepted Finish PCB return ' + submission.voucherNo, createdAt,
          createdById: String(actor.userId || actor.identifier || ''), createdByName: String(actor.name || actor.identifier || 'Accounting'), createdByRole: String(actor.role || 'ACCOUNTING'),
          sourceSubmissionId: submission.id, sourceReturnLineId: line.id
        });
      }
    }
    (db as any).mountingPcbJobWorkTransactions.unshift(...acceptedTransactions);
    if (!Array.isArray((db as any).mountingPcbStockJournals)) (db as any).mountingPcbStockJournals = [];
    if (!((db as any).mountingPcbStockJournals as any[]).some(record => record.sourceSubmissionId === submission.id)) (db as any).mountingPcbStockJournals.unshift({ id: 'mpbj-' + crypto.randomBytes(8).toString('hex'), recordType: 'PCB_MOUNTING_USAGE', status: 'PENDING', sourceSubmissionId: submission.id, sourceVoucherId: voucherId, sourceVoucherNo: submission.voucherNo, acceptedVoucherNo: voucherNo, partyId: submission.partyId, partyName: ((db as any).mountingPcbParties || []).find((party: any) => party.id === submission.partyId)?.name || '', date: submission.date, lines: acceptedTransactions.flatMap((tx: any) => tx.type === 'FINISHED_RETURN' ? [{ type: tx.type, bareItemId: tx.bareItemId, finishedItemId: tx.finishedItemId, quantity: tx.quantity }, { type: 'BARE_USED', bareItemId: tx.bareItemId, finishedItemId: tx.finishedItemId, quantity: tx.quantity }] : [{ type: tx.type, bareItemId: tx.bareItemId, finishedItemId: tx.finishedItemId, smdItemId: tx.smdItemId, quantity: tx.quantity }]), createdAt, createdBy: String(actor.name || actor.identifier || 'Accounting') });
    submission.status = hasMismatch ? 'PARTIALLY_ACCEPTED' : 'ACCEPTED';
    submission.accountingNotes = note;
    submission.reviewedAt = createdAt;
    submission.reviewedByName = String(actor.name || actor.identifier || 'Accounting');
    submission.updatedAt = createdAt;
    submission.acceptedVoucherId = voucherId;
    submission.acceptedVoucherNo = voucherNo;
    submission.acceptedTotal = acceptedTotal;
    submission.verifiedAmount = verifiedAmount;
    if (!Array.isArray((db as any).mountingPcbPayables)) (db as any).mountingPcbPayables = [];
    const existingPayable = ((db as any).mountingPcbPayables as any[]).find(record => record.sourceSubmissionId === submission.id);
    if (!existingPayable) (db as any).mountingPcbPayables.unshift({ id: 'mpbp-' + crypto.randomBytes(8).toString('hex'), partyId: submission.partyId, partyName: ((db as any).mountingPcbParties || []).find((party: any) => party.id === submission.partyId)?.name || '', sourceSubmissionId: submission.id, voucherId, voucherNo: submission.voucherNo, acceptedVoucherNo: voucherNo, amount: verifiedAmount, paidAmount: 0, pendingAmount: verifiedAmount, status: 'PENDING', createdAt, createdBy: String(actor.name || actor.identifier || 'Accounting') });
    const detail = submission.lines.map((line: any) => {
      const returnType = line.returnType || 'FINISHED_RETURN';
      const item = returnType === 'SMD_RETURN'
        ? (((db as any).mountingPcbSmdItems || []) as any[]).find(model => model.id === line.smdItemId)
        : returnType === 'BARE_RETURN'
          ? db.mountingPcbItems.find(model => model.id === line.bareItemId)
          : db.mountingPcbItems.flatMap(model => model.finishedItems || []).find((finish: any) => finish.id === line.finishedItemId);
      const label = returnType === 'BARE_RETURN' ? 'Bare PCB' : returnType === 'SMD_RETURN' ? 'SMD' : 'Finish PCB';
      return (item?.name || label) + ' (' + label + '): ' + line.submittedQuantity + ' submitted, ' + line.acceptedQuantity + ' accepted';
    }).join('; ');
    addUserNotification(db, String(submission.partyId), 'PCB_JOB_WORK_PARTY', hasMismatch ? 'PCB return quantity updated' : 'PCB return accepted', submission.voucherNo + ': ' + detail + (note ? '. ' + note : ''), { type: 'factory', targetDepartment: 'ACCOUNTING' } as any);
    saveDatabase(db);
    return res.json({ success: true, submission, transactions: acceptedTransactions });
  });

  router.post('/accounting/mounting-pcb/payments', requireRoles('ACCOUNTING'), (req: Request, res: Response) => {
    const db = ensureCrmDataInitialized(getDatabase());
    if (!Array.isArray((db as any).mountingPcbPayables)) (db as any).mountingPcbPayables = [];
    if (!Array.isArray((db as any).mountingPcbPayments)) (db as any).mountingPcbPayments = [];
    const payable = ((db as any).mountingPcbPayables as any[]).find(row => row.id === String(req.body?.payableId || '') && row.status !== 'CANCELLED');
    if (!payable) return res.status(404).json({ error: 'Job-work payable voucher not found.' });
    const amount = Number(req.body?.amount);
    const paymentVoucherNo = String(req.body?.paymentVoucherNo || '').trim().slice(0, 100);
    const date = String(req.body?.date || '').trim();
    if (!Number.isFinite(amount) || amount <= 0) return res.status(400).json({ error: 'Enter a positive payment amount.' });
    if (!paymentVoucherNo) return res.status(400).json({ error: 'Enter the Accounting payment voucher number.' });
    const remaining = Math.max(0, Number(payable.amount || 0) - Number(payable.paidAmount || 0));
    if (amount > remaining + 0.000001) return res.status(409).json({ error: 'Payment cannot exceed this voucher’s pending amount.' });
    const dateParts = /^(\d{4})-(\\d{2})-(\\d{2})$/.exec(date);
    const validDate = dateParts ? new Date(Date.UTC(Number(dateParts[1]), Number(dateParts[2]) - 1, Number(dateParts[3]))).toISOString().slice(0, 10) : '';
    if (!dateParts || validDate !== date) return res.status(400).json({ error: 'Enter a valid payment date.' });
    const actor = (req as any).user || {};
    const payment = { id: 'mpbm-' + crypto.randomBytes(8).toString('hex'), payableId: payable.id, partyId: payable.partyId, sourceVoucherNo: payable.voucherNo, paymentVoucherNo, date, amount, reference: String(req.body?.reference || '').trim().slice(0, 300), createdAt: new Date().toISOString(), createdBy: String(actor.name || actor.identifier || 'Accounting') };
    (db as any).mountingPcbPayments.unshift(payment);
    payable.paidAmount = Number(payable.paidAmount || 0) + amount;
    payable.pendingAmount = Math.max(0, Number(payable.amount || 0) - payable.paidAmount);
    payable.status = payable.pendingAmount <= 0.000001 ? 'PAID' : 'PARTIALLY_PAID';
    payable.updatedAt = payment.createdAt;
    saveDatabase(db);
    return res.status(201).json({ success: true, payment, payable });
  });

  router.post('/accounting/mounting-pcb/payments/consolidated', requireRoles('ACCOUNTING'), (req: Request, res: Response) => {
    const db = ensureCrmDataInitialized(getDatabase());
    if (!Array.isArray((db as any).mountingPcbPayables)) (db as any).mountingPcbPayables = [];
    if (!Array.isArray((db as any).mountingPcbPayments)) (db as any).mountingPcbPayments = [];

    const amount = Number(req.body?.amount);
    const paymentVoucherNo = String(req.body?.paymentVoucherNo || '').trim().slice(0, 100);
    const date = String(req.body?.date || '').trim();
    const reference = String(req.body?.reference || '').trim().slice(0, 300);
    if (!Number.isFinite(amount) || amount <= 0) return res.status(400).json({ error: 'Enter a positive payment amount.' });
    if (!paymentVoucherNo) return res.status(400).json({ error: 'Enter the Accounting payment voucher number.' });
    const amountPaise = Math.round(amount * 100);
    if (Math.abs(amount - amountPaise / 100) > 0.000001) return res.status(400).json({ error: 'Payment amount cannot have more than two decimal places.' });

    const dateParts = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
    const validDate = dateParts ? new Date(Date.UTC(Number(dateParts[1]), Number(dateParts[2]) - 1, Number(dateParts[3]))).toISOString().slice(0, 10) : '';
    if (!dateParts || validDate !== date) return res.status(400).json({ error: 'Enter a valid payment date.' });

    const payables = (db as any).mountingPcbPayables as any[];
    const pendingPayables = payables
      .map(payable => ({ payable, pendingPaise: Math.max(0, Math.round(Number(payable.amount || 0) * 100) - Math.round(Number(payable.paidAmount || 0) * 100)) }))
      .filter(row => row.pendingPaise > 0 && row.payable.status !== 'CANCELLED')
      .sort((a, b) => String(a.payable.createdAt || '').localeCompare(String(b.payable.createdAt || '')) || String(a.payable.id || '').localeCompare(String(b.payable.id || '')));
    const totalPendingPaise = pendingPayables.reduce((sum, row) => sum + row.pendingPaise, 0);
    if (amountPaise > totalPendingPaise) return res.status(409).json({ error: 'Payment cannot exceed the total pending job-work amount.' });

    let remainingPaise = amountPaise;
    const allocations: { payableId: string; partyId: string; sourceVoucherNo: string; amount: number }[] = [];
    const createdAt = new Date().toISOString();
    for (const row of pendingPayables) {
      if (remainingPaise <= 0) break;
      const allocatedPaise = Math.min(remainingPaise, row.pendingPaise);
      const paidPaise = Math.round(Number(row.payable.paidAmount || 0) * 100) + allocatedPaise;
      row.payable.paidAmount = paidPaise / 100;
      row.payable.pendingAmount = Math.max(0, Math.round(Number(row.payable.amount || 0) * 100) - paidPaise) / 100;
      row.payable.status = row.payable.pendingAmount <= 0 ? 'PAID' : 'PARTIALLY_PAID';
      row.payable.updatedAt = createdAt;
      allocations.push({
        payableId: String(row.payable.id),
        partyId: String(row.payable.partyId || ''),
        sourceVoucherNo: String(row.payable.voucherNo || ''),
        amount: allocatedPaise / 100
      });
      remainingPaise -= allocatedPaise;
    }

    const actor = (req as any).user || {};
    const payment = {
      id: 'mpbm-' + crypto.randomBytes(8).toString('hex'),
      paymentVoucherNo,
      date,
      amount: amountPaise / 100,
      reference,
      allocations,
      createdAt,
      createdBy: String(actor.name || actor.identifier || 'Accounting')
    };
    (db as any).mountingPcbPayments.unshift(payment);
    saveDatabase(db);
    return res.status(201).json({
      success: true,
      payment,
      totalPendingAmount: pendingPayables.reduce((sum, row) => sum + Math.max(0, Math.round(Number(row.payable.amount || 0) * 100) - Math.round(Number(row.payable.paidAmount || 0) * 100)), 0) / 100
    });
  });

  router.post('/accounting/mounting-pcb/stock-journals/:journalId/post', requireRoles('ACCOUNTING', 'FACTORY_MANAGER'), (req: Request, res: Response) => {
    const db = ensureCrmDataInitialized(getDatabase());
    const journals = ((db as any).mountingPcbStockJournals || []) as any[];
    const journal = journals.find(row => row.id === String(req.params.journalId));
    if (!journal) return res.status(404).json({ error: 'PCB mounting journal not found.' });
    if (journal.status !== 'PENDING') return res.status(409).json({ error: 'This PCB mounting journal has already been posted.' });
    const actor = (req as any).user || {};
    journal.status = 'POSTED';
    journal.postedAt = new Date().toISOString();
    journal.postedBy = String(actor.name || actor.identifier || 'Accounting');
    journal.notes = String(req.body?.notes || '').trim().slice(0, 500);
    saveDatabase(db);
    return res.json({ success: true, journal });
  });

  router.post('/accounting/mounting-pcb/stock-journals/:journalId/acknowledge-reversal', requireRoles('ACCOUNTING', 'FACTORY_MANAGER'), (req: Request, res: Response) => {
    const db = ensureCrmDataInitialized(getDatabase());
    const journals = ((db as any).mountingPcbStockJournals || []) as any[];
    const journal = journals.find(row => row.id === String(req.params.journalId));
    if (!journal) return res.status(404).json({ error: 'PCB mounting journal not found.' });
    if (journal.status !== 'REVERSAL_PENDING') return res.status(409).json({ error: 'This journal is not waiting for a deleted-voucher reversal acknowledgement.' });
    if (req.body?.verified !== true) return res.status(400).json({ error: 'Confirm that the posted stock entry was checked and reversed or removed.' });
    const actor = (req as any).user || {};
    journal.status = 'REVERSED';
    journal.reversedAt = new Date().toISOString();
    journal.reversedBy = String(actor.name || actor.identifier || 'Accounting');
    journal.reversalReference = String(req.body?.reference || '').trim().slice(0, 300);
    journal.reversalNote = String(req.body?.note || '').trim().slice(0, 500);
    saveDatabase(db);
    return res.json({ success: true, journal });
  });

  router.post('/accounting/mounting-pcb/parties', requireRoles('MAIN_ADMIN'), (req: Request, res: Response) => {
    const db = ensureCrmDataInitialized(getDatabase());
    if (!Array.isArray((db as any).mountingPcbParties)) (db as any).mountingPcbParties = [];
    const name = String(req.body?.name || '').trim();
    const rawPhone = String(req.body?.phone || '').trim();
    const personName = String(req.body?.personName || name).trim();
    const mobile = normalizeMobileDigits(rawPhone);
    const address = String(req.body?.address || '').trim();
    const photoUrl = String(req.body?.photoUrl || '').trim();
    const requestedPassword = String(req.body?.password || '').trim();
    const credentialPassword = requestedPassword || mobile;
    if (!name) return res.status(400).json({ error: 'Enter a job-work party name.' });
    if (rawPhone.replace(/\D/g, '').length !== 10 || mobile.length !== 10) return res.status(400).json({ error: 'Enter a valid 10-digit mobile number for the party login ID.' });
    if (credentialPassword.length < 6 || credentialPassword.length > 100) return res.status(400).json({ error: 'Password must be between 6 and 100 characters.' });
    if (((db as any).mountingPcbParties || []).some((party: any) => String(party.name).toLocaleLowerCase() === name.toLocaleLowerCase())) {
      return res.status(409).json({ error: 'A job-work party with this name already exists.' });
    }
    if (mountingPcbMobileTaken(db, mobile)) return res.status(409).json({ error: 'This mobile number is already used by another login account.' });
    const party = {
      id: 'mparty-' + Date.now().toString(36) + '-' + crypto.randomBytes(3).toString('hex'),
      name, personName, phone: mobile, memberId: mobile, address, photoUrl,
      passwordHash: hashPassword(credentialPassword),
      encryptedPassword: encryptPasswordForReveal(credentialPassword),
      active: true, createdAt: new Date().toISOString()
    };
    (db as any).mountingPcbParties.push(party);
    saveDatabase(db);
    return res.json({ success: true, party: mountingPcbPartyPublic(party), credentialPassword });
  });

  router.get('/accounting/mounting-pcb/parties/:id/password', requireRoles('MAIN_ADMIN'), (req: Request, res: Response) => {
    const db = ensureCrmDataInitialized(getDatabase());
    const party = (((db as any).mountingPcbParties || []) as any[]).find(record => record.id === req.params.id && record.active !== false);
    if (!party) return res.status(404).json({ error: 'Active job-work party not found.' });
    const password = decryptPasswordForReveal(party.encryptedPassword);
    if (!password || !verifyPassword(password, party.passwordHash)) {
      return res.json({ available: false, message: 'This older login password cannot be displayed. Reset the password to save a recoverable one.' });
    }
    return res.json({ available: true, password, party: mountingPcbPartyPublic(party) });
  });

  router.post('/accounting/mounting-pcb/parties/:id/reset-login', requireRoles('MAIN_ADMIN'), (req: Request, res: Response) => {
    const db = ensureCrmDataInitialized(getDatabase());
    const party = (((db as any).mountingPcbParties || []) as any[]).find(record => record.id === req.params.id && record.active !== false);
    if (!party) return res.status(404).json({ error: 'Active job-work party not found.' });
    const mobile = normalizeMobileDigits(party.memberId || party.phone);
    if (mobile.length !== 10) return res.status(409).json({ error: 'Add a valid 10-digit mobile number before creating a party login.' });
    if (mountingPcbMobileTaken(db, mobile, party.id)) return res.status(409).json({ error: 'This mobile number is already used by another login account.' });
    const requestedPassword = String(req.body?.password || '').trim();
    const credentialPassword = requestedPassword || mobile;
    if (credentialPassword.length < 6 || credentialPassword.length > 100) return res.status(400).json({ error: 'Password must be between 6 and 100 characters.' });
    party.phone = mobile; party.memberId = mobile;
    party.passwordHash = hashPassword(credentialPassword);
    party.encryptedPassword = encryptPasswordForReveal(credentialPassword);
    delete party.plainPassword;
    saveDatabase(db);
    return res.json({ success: true, party: mountingPcbPartyPublic(party), credentialPassword });
  });

  router.post('/accounting/mounting-pcb/smd-items', requireRoles('ACCOUNTING', 'FACTORY_MANAGER'), (req: Request, res: Response) => {
    const db = ensureCrmDataInitialized(getDatabase());
    if (!Array.isArray((db as any).mountingPcbSmdItems)) (db as any).mountingPcbSmdItems = [];
    const name = String(req.body?.name || '').trim();
    if (!name) return res.status(400).json({ error: 'Enter an SMD model name.' });
    if ((db as any).mountingPcbSmdItems.some((item: any) => item.active !== false && item.name.toLocaleLowerCase() === name.toLocaleLowerCase())) return res.status(409).json({ error: 'An SMD model with this name already exists.' });
    const item = { id: 'mps-' + Date.now().toString(36) + '-' + crypto.randomBytes(4).toString('hex'), name, active: true, createdAt: new Date().toISOString() };
    (db as any).mountingPcbSmdItems.push(item);
    saveDatabase(db);
    return res.json({ success: true, item });
  });

  router.put('/accounting/mounting-pcb/smd-items/:smdItemId', requireRoles('ACCOUNTING', 'FACTORY_MANAGER'), (req: Request, res: Response) => {
    const db = ensureCrmDataInitialized(getDatabase());
    const items = ((db as any).mountingPcbSmdItems || []) as any[];
    const item = items.find(record => record.id === String(req.params.smdItemId) && record.active !== false);
    if (!item) return res.status(404).json({ error: 'SMD model not found.' });
    const name = String(req.body?.name || '').trim();
    if (!name) return res.status(400).json({ error: 'Enter an SMD model name.' });
    if (items.some(record => record.id !== item.id && record.active !== false && record.name.toLocaleLowerCase() === name.toLocaleLowerCase())) return res.status(409).json({ error: 'An SMD model with this name already exists.' });
    item.name = name;
    item.updatedAt = new Date().toISOString();
    saveDatabase(db);
    return res.json({ success: true, item });
  });

  router.delete('/accounting/mounting-pcb/smd-items/:smdItemId', requireRoles('ACCOUNTING', 'FACTORY_MANAGER'), (req: Request, res: Response) => {
    const db = ensureCrmDataInitialized(getDatabase());
    const id = String(req.params.smdItemId);
    const items = ((db as any).mountingPcbSmdItems || []) as any[];
    const item = items.find(record => record.id === id && record.active !== false);
    if (!item) return res.status(404).json({ error: 'SMD model not found.' });
    const referenced = (((db as any).mountingPcbJobWorkTransactions || []) as any[]).some(tx => tx.smdItemId === id && !tx.deletedAt) ||
      ((db.mountingPcbItems || []) as any[]).some(bare => (bare.finishedItems || []).some((finish: any) => (finish.smdMappings || []).some((row: any) => row.smdItemId === id)));
    if (referenced) return res.status(409).json({ error: 'This SMD model is used in PCB mappings or job-work history. Rename it or remove its references first.' });
    item.active = false;
    item.deletedAt = new Date().toISOString();
    saveDatabase(db);
    return res.json({ success: true });
  });

  router.put('/accounting/mounting-pcb/items/:id/finished-items/:finishId/smd-mappings', requireRoles('ACCOUNTING', 'FACTORY_MANAGER'), (req: Request, res: Response) => {
    const db = ensureCrmDataInitialized(getDatabase());
    if (!Array.isArray((db as any).mountingPcbSmdItems)) (db as any).mountingPcbSmdItems = [];
    const item = ((db.mountingPcbItems || []) as any[]).find(record => record.id === String(req.params.id));
    const finish = item?.finishedItems?.find((record: any) => record.id === String(req.params.finishId));
    if (!item || !finish) return res.status(404).json({ error: 'Finish PCB variant not found.' });
    const input = Array.isArray(req.body?.mappings) ? req.body.mappings : [];
    if (input.length > 50) return res.status(400).json({ error: 'Add no more than 50 SMD model mappings per Finish PCB variant.' });
    const smdItems = ((db as any).mountingPcbSmdItems || []).filter((record: any) => record.active !== false);
    const seen = new Set<string>();
    const mappings: { smdItemId: string; quantity: number }[] = [];
    for (const row of input) {
      const smdItemId = String(row?.smdItemId || '');
      const quantity = Number(row?.quantity);
      if (!smdItems.some((record: any) => record.id === smdItemId) || seen.has(smdItemId) || !Number.isSafeInteger(quantity) || quantity <= 0) {
        return res.status(400).json({ error: 'Choose a unique active SMD model and enter a positive whole-number quantity for each mapping.' });
      }
      seen.add(smdItemId);
      mappings.push({ smdItemId, quantity });
    }
    finish.smdMappings = mappings;
    finish.smdMappingsUpdatedAt = new Date().toISOString();
    saveDatabase(db);
    return res.json({ success: true, item, finish });
  });

  router.post('/accounting/mounting-pcb/items/:id/duplicate', requireRoles('ACCOUNTING', 'FACTORY_MANAGER'), (req: Request, res: Response) => {
    const db = ensureCrmDataInitialized(getDatabase());
    if (!Array.isArray(db.mountingPcbItems)) db.mountingPcbItems = [];
    const source = db.mountingPcbItems.find(item => item.id === String(req.params.id));
    if (!source) return res.status(404).json({ error: 'Source Bare PCB model not found.' });
    const name = String(req.body?.name || '').trim();
    if (!name) return res.status(400).json({ error: 'Enter a name for the copied Bare PCB model.' });
    if (db.mountingPcbItems.some(item => item.name.toLocaleLowerCase() === name.toLocaleLowerCase())) return res.status(409).json({ error: 'A Bare PCB with this name already exists.' });
    const requestedVariants = Array.isArray(req.body?.variants) ? req.body.variants : [];
    const sourceVariants = source.finishedItems || [];
    if (requestedVariants.length !== sourceVariants.length) return res.status(400).json({ error: 'Provide a new name for every Finish PCB variant in the source model.' });
    const sourceById = new Map(sourceVariants.map(finish => [finish.id, finish]));
    const seenSource = new Set<string>();
    const seenNames = new Set<string>();
    const variants: any[] = [];
    for (const requested of requestedVariants) {
      const sourceFinishId = String(requested?.sourceFinishId || '');
      const newName = String(requested?.name || '').trim();
      const original = sourceById.get(sourceFinishId);
      const nameKey = newName.toLocaleLowerCase();
      if (!original || seenSource.has(sourceFinishId) || !newName || seenNames.has(nameKey)) return res.status(400).json({ error: 'Each source variant needs a unique, non-empty new Finish PCB name.' });
      const mappings = (original as any).smdMappings || [];
      variants.push({
        id: 'mpf-' + Date.now().toString(36) + '-' + crypto.randomBytes(4).toString('hex'),
        name: newName,
        smdMappings: mappings.map((mapping: any) => ({ smdItemId: String(mapping.smdItemId), quantity: Number(mapping.quantity) }))
      });
      seenSource.add(sourceFinishId);
      seenNames.add(nameKey);
    }
    const duplicate = {
      id: 'mpb-' + Date.now().toString(36) + '-' + crypto.randomBytes(4).toString('hex'),
      name,
      finishedItems: variants,
      copiedFromBareItemId: source.id,
      createdAt: new Date().toISOString()
    };
    db.mountingPcbItems.push(duplicate);
    saveDatabase(db);
    return res.status(201).json({ success: true, item: duplicate, copiedFrom: source.id });
  });

  router.post('/accounting/mounting-pcb/items', requireRoles('ACCOUNTING', 'FACTORY_MANAGER'), (req: Request, res: Response) => {
    const db = ensureCrmDataInitialized(getDatabase());
    if (!Array.isArray(db.mountingPcbItems)) db.mountingPcbItems = [];
    const name = String(req.body?.name || '').trim();
    const names = Array.from(new Set((Array.isArray(req.body?.finishedItems) ? req.body.finishedItems : [])
      .map((value: unknown) => String(value || '').trim()).filter(Boolean)));
    if (!name) return res.status(400).json({ error: 'Enter a Bare PCB name.' });
    if (db.mountingPcbItems.some(item => item.name.toLocaleLowerCase() === name.toLocaleLowerCase())) {
      return res.status(409).json({ error: 'A Bare PCB with this name already exists.' });
    }
    const item = {
      id: 'mpb-' + Date.now().toString(36) + '-' + crypto.randomBytes(4).toString('hex'),
      name,
      finishedItems: names.map((finishName: string) => ({
        id: 'mpf-' + Date.now().toString(36) + '-' + crypto.randomBytes(4).toString('hex'),
        name: finishName,
        smdMappings: []
      }))
    };
    db.mountingPcbItems.push(item);
    saveDatabase(db);
    return res.json({ success: true, item });
  });

  router.post('/accounting/mounting-pcb/items/:id/finished-items', requireRoles('ACCOUNTING', 'FACTORY_MANAGER'), (req: Request, res: Response) => {
    const db = ensureCrmDataInitialized(getDatabase());
    if (!Array.isArray(db.mountingPcbItems)) db.mountingPcbItems = [];
    const item = db.mountingPcbItems.find(candidate => candidate.id === req.params.id);
    const name = String(req.body?.name || '').trim();
    if (!item) return res.status(404).json({ error: 'Bare PCB item not found.' });
    if (!name) return res.status(400).json({ error: 'Enter a Finish PCB variant name.' });
    if (item.finishedItems.some(finish => finish.name.toLocaleLowerCase() === name.toLocaleLowerCase())) {
      return res.status(409).json({ error: 'This Finish PCB variant is already mapped to the Bare PCB.' });
    }
    const finish = { id: 'mpf-' + Date.now().toString(36) + '-' + crypto.randomBytes(4).toString('hex'), name, smdMappings: [] };
    item.finishedItems.push(finish);
    saveDatabase(db);
    return res.json({ success: true, item, finish });
  });

  router.put('/accounting/mounting-pcb/parties/:id', requireRoles('MAIN_ADMIN'), (req: Request, res: Response) => {
    const db = ensureCrmDataInitialized(getDatabase());
    const parties = ((db as any).mountingPcbParties || []) as any[];
    const party = parties.find(record => record.id === req.params.id && record.active !== false);
    if (!party) return res.status(404).json({ error: 'Job-work party not found.' });
    const name = String(req.body?.name || '').trim();
    const rawPhone = String(req.body?.phone || '').trim();
    const mobile = normalizeMobileDigits(rawPhone);
    const personName = String(req.body?.personName || party.personName || name).trim();
    const address = req.body?.address === undefined ? String(party.address || '') : String(req.body?.address || '').trim();
    const photoUrl = req.body?.photoUrl === undefined ? String(party.photoUrl || '') : String(req.body?.photoUrl || '').trim();
    const requestedPassword = String(req.body?.password || '').trim();
    if (!name) return res.status(400).json({ error: 'Enter a job-work party name.' });
    if (rawPhone.replace(/\D/g, '').length !== 10 || mobile.length !== 10) return res.status(400).json({ error: 'Enter a valid 10-digit mobile number for the party login ID.' });
    if (requestedPassword && (requestedPassword.length < 6 || requestedPassword.length > 100)) return res.status(400).json({ error: 'Password must be between 6 and 100 characters.' });
    if (parties.some(record => record.id !== party.id && record.active !== false && String(record.name).toLocaleLowerCase() === name.toLocaleLowerCase())) {
      return res.status(409).json({ error: 'A job-work party with this name already exists.' });
    }
    if (mountingPcbMobileTaken(db, mobile, party.id)) return res.status(409).json({ error: 'This mobile number is already used by another login account.' });
    party.name = name; party.personName = personName; party.phone = mobile; party.memberId = mobile;
    party.address = address; party.photoUrl = photoUrl;
    if (requestedPassword) {
      party.passwordHash = hashPassword(requestedPassword);
      party.encryptedPassword = encryptPasswordForReveal(requestedPassword);
    } else if (!party.passwordHash) {
      party.passwordHash = hashPassword(mobile);
      party.encryptedPassword = encryptPasswordForReveal(mobile);
    }
    saveDatabase(db);
    return res.json({ success: true, party: mountingPcbPartyPublic(party), ...(requestedPassword ? { credentialPassword: requestedPassword } : {}) });
  });

  router.delete('/accounting/mounting-pcb/parties/:id', requireRoles('MAIN_ADMIN'), (req: Request, res: Response) => {
    const db = ensureCrmDataInitialized(getDatabase());
    const parties = ((db as any).mountingPcbParties || []) as any[];
    const party = parties.find(record => record.id === req.params.id && record.active !== false);
    if (!party) return res.status(404).json({ error: 'Job-work party not found.' });
    const used = ((db as any).mountingPcbJobWorkTransactions || []).some((tx: any) => tx.partyId === party.id);
    if (used) return res.status(409).json({ error: 'This party is referenced by PCB vouchers and cannot be deleted.' });
    (db as any).mountingPcbParties = parties.filter(record => record.id !== party.id);
    saveDatabase(db);
    return res.json({ success: true });
  });

  router.put('/accounting/mounting-pcb/items/:id', requireRoles('ACCOUNTING', 'FACTORY_MANAGER'), (req: Request, res: Response) => {
    const db = ensureCrmDataInitialized(getDatabase());
    if (!Array.isArray(db.mountingPcbItems)) db.mountingPcbItems = [];
    const item = db.mountingPcbItems.find(record => record.id === req.params.id);
    const name = String(req.body?.name || '').trim();
    if (!item) return res.status(404).json({ error: 'Bare PCB item not found.' });
    if (!name) return res.status(400).json({ error: 'Enter a Bare PCB name.' });
    if (db.mountingPcbItems.some(record => record.id !== item.id && record.name.toLocaleLowerCase() === name.toLocaleLowerCase())) {
      return res.status(409).json({ error: 'A Bare PCB with this name already exists.' });
    }
    item.name = name;
    saveDatabase(db);
    return res.json({ success: true, item });
  });

  router.delete('/accounting/mounting-pcb/items/:id', requireRoles('ACCOUNTING', 'FACTORY_MANAGER'), (req: Request, res: Response) => {
    const db = ensureCrmDataInitialized(getDatabase());
    if (!Array.isArray(db.mountingPcbItems)) db.mountingPcbItems = [];
    const item = db.mountingPcbItems.find(record => record.id === req.params.id);
    if (!item) return res.status(404).json({ error: 'Bare PCB item not found.' });
    const finishIds = new Set((item.finishedItems || []).map((finish: any) => finish.id));
    const used = ((db as any).mountingPcbJobWorkTransactions || []).some((tx: any) =>
      tx.bareItemId === item.id || (tx.finishedItemId && finishIds.has(tx.finishedItemId))
    );
    if (used) return res.status(409).json({ error: 'This Bare PCB or one of its variants is referenced by PCB vouchers and cannot be deleted.' });
    db.mountingPcbItems = db.mountingPcbItems.filter(record => record.id !== item.id);
    saveDatabase(db);
    return res.json({ success: true });
  });

  router.put('/accounting/mounting-pcb/items/:id/finished-items/:finishId', requireRoles('ACCOUNTING', 'FACTORY_MANAGER'), (req: Request, res: Response) => {
    const db = ensureCrmDataInitialized(getDatabase());
    const item = (db.mountingPcbItems || []).find(record => record.id === req.params.id);
    const finish = item?.finishedItems?.find(record => record.id === req.params.finishId);
    const name = String(req.body?.name || '').trim();
    if (!item || !finish) return res.status(404).json({ error: 'Finish PCB variant not found.' });
    if (!name) return res.status(400).json({ error: 'Enter a Finish PCB variant name.' });
    if (item.finishedItems.some(record => record.id !== finish.id && record.name.toLocaleLowerCase() === name.toLocaleLowerCase())) {
      return res.status(409).json({ error: 'This Finish PCB variant name already exists on the Bare PCB.' });
    }
    finish.name = name;
    saveDatabase(db);
    return res.json({ success: true, item, finish });
  });

  router.delete('/accounting/mounting-pcb/items/:id/finished-items/:finishId', requireRoles('ACCOUNTING', 'FACTORY_MANAGER'), (req: Request, res: Response) => {
    const db = ensureCrmDataInitialized(getDatabase());
    const item = (db.mountingPcbItems || []).find(record => record.id === req.params.id);
    const finish = item?.finishedItems?.find(record => record.id === req.params.finishId);
    if (!item || !finish) return res.status(404).json({ error: 'Finish PCB variant not found.' });
    const used = ((db as any).mountingPcbJobWorkTransactions || []).some((tx: any) => tx.finishedItemId === finish.id);
    if (used) return res.status(409).json({ error: 'This Finish PCB variant is referenced by PCB vouchers and cannot be deleted.' });
    item.finishedItems = item.finishedItems.filter(record => record.id !== finish.id);
    saveDatabase(db);
    return res.json({ success: true, item });
  });

  router.post('/accounting/mounting-pcb/transactions', requireRoles('ACCOUNTING', 'FACTORY_MANAGER'), (req: Request, res: Response) => {
    const db = ensureCrmDataInitialized(getDatabase());
    if (!Array.isArray(db.mountingPcbItems)) db.mountingPcbItems = [];
    if (!Array.isArray((db as any).mountingPcbParties)) (db as any).mountingPcbParties = [];
    if (!Array.isArray((db as any).mountingPcbJobWorkTransactions)) (db as any).mountingPcbJobWorkTransactions = [];

    const direction = String(req.body?.direction || '');
    const voucherAmount = req.body?.amount === undefined || req.body?.amount === null || req.body?.amount === '' ? NaN : Number(req.body.amount);
    const voucherPhotoUrl = String(req.body?.voucherPhotoUrl || '').trim();
    const voucherPhotoName = String(req.body?.voucherPhotoName || '').trim().slice(0, 255);
    if (direction === 'INWARD' && (!Number.isFinite(voucherAmount) || voucherAmount <= 0)) return res.status(400).json({ error: 'Enter the total Inward voucher amount.' });
    const partyId = String(req.body?.partyId || '');
    const date = String(req.body?.date || '');
    const notes = String(req.body?.notes || '').trim();
    const inputLines = Array.isArray(req.body?.lines) ? req.body.lines : [];
    if (!['OUTWARD', 'INWARD'].includes(direction)) return res.status(400).json({ error: 'Select Outward or Inward.' });
    const dateParts = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
    const normalizedDate = dateParts
      ? new Date(Date.UTC(Number(dateParts[1]), Number(dateParts[2]) - 1, Number(dateParts[3]))).toISOString().slice(0, 10)
      : '';
    if (!dateParts || normalizedDate !== date) {
      return res.status(400).json({ error: 'Enter a valid voucher date.' });
    }
    const party = (db as any).mountingPcbParties.find((record: any) => record.id === partyId && record.active !== false);
    if (!party) return res.status(404).json({ error: 'Select an active job-work party.' });
    if (!inputLines.length || inputLines.length > 100) return res.status(400).json({ error: 'Add between 1 and 100 PCB lines to the voucher.' });

    const variantParent = new Map<string, string>();
    for (const item of db.mountingPcbItems) {
      for (const finish of item.finishedItems || []) variantParent.set(finish.id, item.id);
    }
    const normalizedLines: any[] = [];
    const returnTotals: Record<string, number> = {};
    const smdReturnTotals: Record<string, number> = {};
    const smdUsageTotals: Record<string, number> = {};
    for (const line of inputLines) {
      const type = String(line?.type || '');
      const quantity = Number(line?.quantity);
      if (!Number.isSafeInteger(quantity) || quantity <= 0) return res.status(400).json({ error: 'Each PCB quantity must be a positive whole number.' });

      if (direction === 'OUTWARD') {
        if (type === 'SMD_ISSUE') {
          const smdItemId = String(line?.smdItemId || '');
          const smd = (((db as any).mountingPcbSmdItems || []) as any[]).find(record => record.id === smdItemId && record.active !== false);
          if (!smd) return res.status(400).json({ error: 'Select a valid SMD model for the outward issue.' });
          normalizedLines.push({ type, bareItemId: '', smdItemId, quantity });
          continue;
        }
        const bareItemId = String(line?.bareItemId || '');
        const item = db.mountingPcbItems.find(candidate => candidate.id === bareItemId);
        if (type !== 'BARE_ISSUE' || !item) return res.status(400).json({ error: 'Outward lines must select a valid Bare PCB or SMD model.' });
        normalizedLines.push({ type, bareItemId: item.id, quantity });
        continue;
      }

      if (type === 'FINISHED_RETURN') {
        const finishedItemId = String(line?.finishedItemId || '');
        const bareItemId = variantParent.get(finishedItemId);
        if (!bareItemId) return res.status(400).json({ error: 'Select a Finish PCB variant linked to a Bare PCB.' });
        if (line?.bareItemId && String(line.bareItemId) !== bareItemId) return res.status(400).json({ error: 'Finish PCB variant does not match the selected Bare PCB.' });
        normalizedLines.push({ type, bareItemId, finishedItemId, quantity });
        returnTotals[bareItemId] = (returnTotals[bareItemId] || 0) + quantity;
        const finish = db.mountingPcbItems.flatMap(item => item.finishedItems || []).find((entry: any) => entry.id === finishedItemId) as any;
        for (const mapping of finish?.smdMappings || []) smdUsageTotals[mapping.smdItemId] = (smdUsageTotals[mapping.smdItemId] || 0) + quantity * Number(mapping.quantity);
        continue;
      }

      if (type === 'BARE_RETURN') {
        const bareItemId = String(line?.bareItemId || '');
        if (!db.mountingPcbItems.some(candidate => candidate.id === bareItemId)) return res.status(400).json({ error: 'Select a valid Bare PCB model for the return.' });
        normalizedLines.push({ type, bareItemId, quantity });
        returnTotals[bareItemId] = (returnTotals[bareItemId] || 0) + quantity;
        continue;
      }
      if (type === 'SMD_RETURN') {
        const smdItemId = String(line?.smdItemId || '');
        const smd = (((db as any).mountingPcbSmdItems || []) as any[]).find(record => record.id === smdItemId && record.active !== false);
        if (!smd) return res.status(400).json({ error: 'Select a valid SMD model for the return.' });
        normalizedLines.push({ type, bareItemId: '', smdItemId, quantity });
        smdReturnTotals[smdItemId] = (smdReturnTotals[smdItemId] || 0) + quantity;
        continue;
      }
      return res.status(400).json({ error: 'Inward lines must be Finish PCB, Bare PCB, or SMD returns.' });
    }

    if (direction === 'INWARD') {
      const balances = summarizeMountingPcbJobWork(db.mountingPcbItems, (db as any).mountingPcbParties, (db as any).mountingPcbJobWorkTransactions);
      for (const [bareItemId, quantity] of Object.entries(returnTotals)) {
        const pending = balances.find(row => row.partyId === partyId && row.bareItemId === bareItemId)?.pending || 0;
        if (quantity > pending) {
          const item = db.mountingPcbItems.find(candidate => candidate.id === bareItemId);
          return res.status(409).json({ error: 'Return exceeds this party’s pending quantity for ' + (item?.name || 'the Bare PCB') + '. Pending: ' + pending + '.' });
        }
      }
      const liveTransactions = (((db as any).mountingPcbJobWorkTransactions || []) as any[]).filter(tx => tx.partyId === partyId && !tx.deletedAt);
      for (const smdItemId of new Set([...Object.keys(smdReturnTotals), ...Object.keys(smdUsageTotals)])) {
        const pending = liveTransactions.reduce((total, tx) => total + (tx.partyId === partyId && tx.smdItemId === smdItemId ? (tx.type === 'SMD_ISSUE' ? Number(tx.quantity) : tx.type === 'SMD_RETURN' || tx.type === 'SMD_CONSUMED' ? -Number(tx.quantity) : 0) : 0), 0);
        const required = (smdReturnTotals[smdItemId] || 0) + (smdUsageTotals[smdItemId] || 0);
        if (required > pending) {
          const smd = (((db as any).mountingPcbSmdItems || []) as any[]).find(record => record.id === smdItemId);
          return res.status(409).json({ error: 'Finish PCB consumption and SMD returns exceed this party’s pending quantity for ' + (smd?.name || 'the SMD model') + '. Pending: ' + Math.max(0, pending) + '.' });
        }
      }
    }

    const voucherId = 'mpbv-' + Date.now().toString(36) + '-' + crypto.randomBytes(4).toString('hex');
    const voucherNo = 'PCB-' + (direction === 'OUTWARD' ? 'OUT' : 'IN') + '-' + new Date().toISOString().slice(0, 10).replace(/-/g, '') + '-' + crypto.randomBytes(2).toString('hex').toUpperCase();
    const createdAt = new Date().toISOString();
    const actor = (req as any).user || {};
    const transactions: any[] = normalizedLines.flatMap(line => {
      const base = {
        voucherId, voucherNo, partyId, bareItemId: line.bareItemId, finishedItemId: line.finishedItemId, smdItemId: line.smdItemId,
        quantity: line.quantity, date, notes, ...(direction === 'INWARD' ? { voucherAmount, voucherPhotoUrl: voucherPhotoUrl || undefined, voucherPhotoName: voucherPhotoName || undefined } : {}), createdAt,
        createdById: String(actor.userId || actor.id || ''),
        createdByName: String(actor.name || actor.identifier || 'Accounting'),
        createdByRole: String(actor.role || 'ACCOUNTING')
      };
      const rows: any[] = [{ ...base, id: 'mpbt-' + crypto.randomBytes(8).toString('hex'), type: line.type }];
      if (line.type === 'FINISHED_RETURN') {
        const finish = db.mountingPcbItems.flatMap(item => item.finishedItems || []).find((entry: any) => entry.id === line.finishedItemId) as any;
        for (const mapping of finish?.smdMappings || []) rows.push({
          ...base, id: 'mpbt-' + crypto.randomBytes(8).toString('hex'), type: 'SMD_CONSUMED',
          smdItemId: mapping.smdItemId, quantity: line.quantity * Number(mapping.quantity),
          notes: ['Consumed for Finish PCB', notes].filter(Boolean).join(' · '), sourceReturnLineId: rows[0].id
        });
      }
      return rows;
    });
    (db as any).mountingPcbJobWorkTransactions.unshift(...transactions);
    if (direction === 'INWARD') {
      if (!Array.isArray((db as any).mountingPcbPayables)) (db as any).mountingPcbPayables = [];
      (db as any).mountingPcbPayables.unshift({ id: 'mpbp-' + crypto.randomBytes(8).toString('hex'), partyId, partyName: party.name, sourceVoucherId: voucherId, voucherId, voucherNo, amount: voucherAmount, paidAmount: 0, pendingAmount: voucherAmount, status: 'PENDING', createdAt, createdBy: String(actor.name || actor.identifier || 'Accounting'), voucherPhotoUrl: voucherPhotoUrl || undefined, voucherPhotoName: voucherPhotoName || undefined });
      if (!Array.isArray((db as any).mountingPcbStockJournals)) (db as any).mountingPcbStockJournals = [];
      (db as any).mountingPcbStockJournals.unshift({ id: 'mpbj-' + crypto.randomBytes(8).toString('hex'), recordType: 'PCB_MOUNTING_USAGE', status: 'PENDING', sourceVoucherId: voucherId, sourceVoucherNo: voucherNo, partyId, partyName: party.name, date, lines: transactions.flatMap((tx: any) => tx.type === 'FINISHED_RETURN' ? [{ type: tx.type, bareItemId: tx.bareItemId, finishedItemId: tx.finishedItemId, quantity: tx.quantity }, { type: 'BARE_USED', bareItemId: tx.bareItemId, finishedItemId: tx.finishedItemId, quantity: tx.quantity }] : [{ type: tx.type, bareItemId: tx.bareItemId, finishedItemId: tx.finishedItemId, smdItemId: tx.smdItemId, quantity: tx.quantity }]), createdAt, createdBy: String(actor.name || actor.identifier || 'Accounting') });
    }
    saveDatabase(db);
    return res.json({ success: true, voucherId, voucherNo, transactions });
  });

  // Edit an entire voucher atomically. Removed lines are retained as deleted
  // history, but are excluded from pending job-work balances.
  router.put('/accounting/mounting-pcb/vouchers/:voucherId', requireRoles('ACCOUNTING', 'FACTORY_MANAGER'), (req: Request, res: Response) => {
    const db = ensureCrmDataInitialized(getDatabase());
    const records = ((db as any).mountingPcbJobWorkTransactions || []) as any[];
    const voucherId = String(req.params.voucherId || '');
    const existing = records.filter(tx => tx.voucherId === voucherId && !tx.deletedAt);
    if (!existing.length) return res.status(404).json({ error: 'Active PCB voucher not found.' });
    if (!Array.isArray(db.mountingPcbItems)) db.mountingPcbItems = [];
    if (!Array.isArray((db as any).mountingPcbParties)) (db as any).mountingPcbParties = [];

    const partyId = String(req.body?.partyId || '');
    const date = String(req.body?.date || '');
    const notes = String(req.body?.notes || '').trim();
    const inputLines = Array.isArray(req.body?.lines) ? req.body.lines : [];
    const party = (db as any).mountingPcbParties.find((record: any) => record.id === partyId && record.active !== false);
    if (!party) return res.status(404).json({ error: 'Select an active job-work party.' });
    const dateParts = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
    const normalizedDate = dateParts ? new Date(Date.UTC(Number(dateParts[1]), Number(dateParts[2]) - 1, Number(dateParts[3]))).toISOString().slice(0, 10) : '';
    if (!dateParts || normalizedDate !== date) return res.status(400).json({ error: 'Enter a valid voucher date.' });
    if (!inputLines.length || inputLines.length > 100) return res.status(400).json({ error: 'Keep between 1 and 100 PCB lines in the voucher.' });

    if (existing.some(tx => tx.sourceSubmissionId || tx.type === 'SMD_CONSUMED')) return res.status(409).json({ error: 'Verified party return vouchers are retained as immutable audit records.' });
    const isOutward = existing.every(tx => tx.type === 'BARE_ISSUE' || tx.type === 'SMD_ISSUE');
    const isInward = existing.every(tx => tx.type !== 'BARE_ISSUE' && tx.type !== 'SMD_ISSUE');
    if (!isOutward && !isInward) return res.status(409).json({ error: 'This voucher contains mixed movement types and cannot be edited as one challan.' });
    const expectedDirection = isOutward ? 'OUTWARD' : 'INWARD';
    const variantParent = new Map<string, string>();
    for (const item of db.mountingPcbItems) for (const finish of item.finishedItems || []) variantParent.set(finish.id, item.id);
    const normalizedLines: any[] = [];
    const seenIds = new Set<string>();
    const existingById = new Map(existing.map(tx => [String(tx.id), tx]));
    for (const line of inputLines) {
      const type = String(line?.type || '');
      const quantity = Number(line?.quantity);
      if (!Number.isSafeInteger(quantity) || quantity <= 0) return res.status(400).json({ error: 'Each PCB quantity must be a positive whole number.' });
      const requestedId = String(line?.id || '');
      if (requestedId && (!existingById.has(requestedId) || seenIds.has(requestedId))) return res.status(400).json({ error: 'A voucher line is invalid or duplicated.' });
      if (requestedId) seenIds.add(requestedId);

      if (expectedDirection === 'OUTWARD' && type === 'SMD_ISSUE') {
        const smdItemId = String(line?.smdItemId || '');
        const smd = (((db as any).mountingPcbSmdItems || []) as any[]).find(record => record.id === smdItemId && record.active !== false);
        if (!smd) return res.status(400).json({ error: 'Select a valid SMD model for the outward issue.' });
        normalizedLines.push({ id: requestedId, type, bareItemId: '', smdItemId, quantity });
      } else if (expectedDirection === 'OUTWARD') {
        const item = db.mountingPcbItems.find(candidate => candidate.id === String(line?.bareItemId || ''));
        if (type !== 'BARE_ISSUE' || !item) return res.status(400).json({ error: 'Outward lines must select a valid Bare PCB or SMD model.' });
        normalizedLines.push({ id: requestedId, type, bareItemId: item.id, quantity });
      } else if (type === 'SMD_RETURN') {
        const smdItemId = String(line?.smdItemId || '');
        const smd = (((db as any).mountingPcbSmdItems || []) as any[]).find(record => record.id === smdItemId && record.active !== false);
        if (!smd) return res.status(400).json({ error: 'Select a valid SMD model for the return.' });
        normalizedLines.push({ id: requestedId, type, bareItemId: '', smdItemId, quantity });
      } else if (type === 'FINISHED_RETURN') {
        const finishedItemId = String(line?.finishedItemId || '');
        const bareItemId = variantParent.get(finishedItemId);
        if (!bareItemId || (line?.bareItemId && String(line.bareItemId) !== bareItemId)) return res.status(400).json({ error: 'Select a Finish variant linked to its correct Bare PCB model.' });
        normalizedLines.push({ id: requestedId, type, bareItemId, finishedItemId, quantity });
      } else if (type === 'BARE_RETURN') {
        const bareItemId = String(line?.bareItemId || '');
        if (!db.mountingPcbItems.some(candidate => candidate.id === bareItemId)) return res.status(400).json({ error: 'Select a valid Bare PCB model for the return.' });
        normalizedLines.push({ id: requestedId, type, bareItemId, quantity });
      } else {
        return res.status(400).json({ error: 'Inward lines must be Finish PCB, Bare PCB, or SMD returns.' });
      }
    }

    const otherTransactions = records.filter(tx => tx.voucherId !== voucherId && !tx.deletedAt);
    const signedBalances = new Map<string, { partyId: string; bareItemId: string; pending: number }>();
    const signedSmdBalances = new Map<string, { partyId: string; smdItemId: string; pending: number }>();
    for (const tx of [...otherTransactions, ...normalizedLines.map(line => ({ ...line, partyId }))]) {
      const quantity = Number(tx.quantity);
      if (tx.type === 'SMD_ISSUE' || tx.type === 'SMD_RETURN' || tx.type === 'SMD_CONSUMED') {
        const key = String(tx.partyId) + '\u0000' + String(tx.smdItemId);
        const balance = signedSmdBalances.get(key) || { partyId: String(tx.partyId), smdItemId: String(tx.smdItemId), pending: 0 };
        balance.pending += tx.type === 'SMD_ISSUE' ? quantity : -quantity;
        signedSmdBalances.set(key, balance);
      } else {
        const key = String(tx.partyId) + '\u0000' + String(tx.bareItemId);
        const balance = signedBalances.get(key) || { partyId: String(tx.partyId), bareItemId: String(tx.bareItemId), pending: 0 };
        balance.pending += tx.type === 'BARE_ISSUE' ? quantity : -quantity;
        signedBalances.set(key, balance);
      }
    }
    for (const balance of signedBalances.values()) {
      if (balance.pending < 0) {
        const item = db.mountingPcbItems.find(candidate => candidate.id === balance.bareItemId);
        return res.status(409).json({ error: 'This edit would make returns exceed the issued quantity for ' + (item?.name || 'the Bare PCB') + '.' });
      }
    }
    for (const balance of signedSmdBalances.values()) if (balance.pending < 0) {
      const smd = (((db as any).mountingPcbSmdItems || []) as any[]).find(record => record.id === balance.smdItemId);
      return res.status(409).json({ error: 'This edit would make SMD returns exceed the issued quantity for ' + (smd?.name || 'the SMD model') + '.' });
    }

    const actor = (req as any).user || {};
    const now = new Date().toISOString();
    const updatedById = String(actor.userId || actor.id || '');
    const updatedByName = String(actor.name || actor.identifier || 'Accounting');
    const updatedByRole = String(actor.role || 'ACCOUNTING');
    const nextLines = normalizedLines.map(line => {
      const old = line.id ? existingById.get(line.id) : undefined;
      return {
        ...(old || {}),
        id: old?.id || 'mpbt-' + crypto.randomBytes(8).toString('hex'),
        voucherId, voucherNo: existing[0].voucherNo, partyId, type: line.type,
        bareItemId: line.bareItemId, finishedItemId: line.finishedItemId, smdItemId: line.smdItemId,
        quantity: line.quantity, date, notes,
        createdAt: old?.createdAt || now,
        createdById: old?.createdById || updatedById,
        createdByName: old?.createdByName || updatedByName,
        createdByRole: old?.createdByRole || updatedByRole,
        updatedAt: old ? now : undefined,
        updatedById: old ? updatedById : undefined,
        updatedByName: old ? updatedByName : undefined,
        updatedByRole: old ? updatedByRole : undefined,
        deletedAt: undefined, deletedById: undefined, deletedByName: undefined, deletedByRole: undefined
      };
    });
    const removedIds = new Set(existing.filter(tx => !seenIds.has(String(tx.id))).map(tx => String(tx.id)));
    const deletedLines = records.filter(tx => removedIds.has(String(tx.id))).map(tx => ({
      ...tx, deletedAt: now, deletedById: updatedById, deletedByName: updatedByName, deletedByRole: updatedByRole
    }));
    (db as any).mountingPcbJobWorkTransactions = [
      ...nextLines,
      ...deletedLines,
      ...records.filter(tx => tx.voucherId !== voucherId || tx.deletedAt)
    ];
    saveDatabase(db);
    return res.json({ success: true, voucherId, voucherNo: existing[0].voucherNo, transactions: nextLines, deletedLineCount: deletedLines.length });
  });

  router.delete('/accounting/mounting-pcb/vouchers/:voucherId', requireRoles('ACCOUNTING', 'FACTORY_MANAGER'), (req: Request, res: Response) => {
    const db = ensureCrmDataInitialized(getDatabase());
    const records = ((db as any).mountingPcbJobWorkTransactions || []) as any[];
    const voucherId = String(req.params.voucherId || '');
    const active = records.filter(tx => tx.voucherId === voucherId && !tx.deletedAt);
    if (!active.length) return res.status(404).json({ error: 'Active PCB voucher not found.' });
    const actor = (req as any).user || {};
    const deletedAt = new Date().toISOString();
    const actorId = String(actor.userId || actor.id || '');
    const actorName = String(actor.name || actor.identifier || 'Accounting');
    const actorRole = String(actor.role || 'ACCOUNTING');
    const sourceSubmissionIds = new Set(active.map(tx => String(tx.sourceSubmissionId || '')).filter(Boolean));
    const voucherNo = String(active[0].voucherNo || voucherId);

    (db as any).mountingPcbJobWorkTransactions = records.map(tx => tx.voucherId === voucherId && !tx.deletedAt ? {
      ...tx, deletedAt, deletedById: actorId, deletedByName: actorName, deletedByRole: actorRole
    } : tx);

    const payables = (((db as any).mountingPcbPayables || []) as any[]);
    for (const payable of payables) {
      const isLinked = String(payable.voucherId || '') === voucherId ||
        String(payable.sourceVoucherId || '') === voucherId ||
        (payable.sourceSubmissionId && sourceSubmissionIds.has(String(payable.sourceSubmissionId)));
      if (!isLinked || payable.status === 'CANCELLED') continue;
      payable.creditAmount = Math.max(0, Number(payable.paidAmount || 0));
      payable.status = 'CANCELLED';
      payable.pendingAmount = 0;
      payable.cancelledAt = deletedAt;
      payable.cancelledById = actorId;
      payable.cancelledByName = actorName;
      payable.cancelReason = String(req.body?.reason || 'Source voucher deleted.').trim().slice(0, 500);
      payable.updatedAt = deletedAt;
    }

    const submissions = (((db as any).mountingPcbReturnSubmissions || []) as any[]);
    for (const submission of submissions) {
      if (!sourceSubmissionIds.has(String(submission.id)) && String(submission.acceptedVoucherId || '') !== voucherId) continue;
      submission.status = 'CANCELLED';
      submission.cancelledAt = deletedAt;
      submission.cancelledById = actorId;
      submission.cancelledByName = actorName;
      submission.cancellationNote = String(req.body?.reason || 'Accepted return voucher deleted.').trim().slice(0, 500);
      submission.updatedAt = deletedAt;
    }

    const journals = (((db as any).mountingPcbStockJournals || []) as any[]);
    for (const journal of journals) {
      const isLinked = String(journal.sourceVoucherId || '') === voucherId ||
        String(journal.sourceSubmissionId || '') !== '' && sourceSubmissionIds.has(String(journal.sourceSubmissionId));
      if (!isLinked || ['CANCELLED', 'REVERSED'].includes(String(journal.status || ''))) continue;
      journal.sourceDeletedAt = deletedAt;
      journal.sourceDeletedBy = actorName;
      journal.sourceDeletedVoucherNo = voucherNo;
      if (journal.status === 'PENDING') {
        journal.status = 'CANCELLED';
        journal.cancelledAt = deletedAt;
        journal.cancelledBy = actorName;
      } else if (journal.status === 'POSTED') {
        journal.status = 'REVERSAL_PENDING';
        journal.reversalRequiredAt = deletedAt;
        journal.reversalNotice = 'Source voucher deleted. Verify the posted stock entry and confirm its removal or reversal.';
      }
    }

    saveDatabase(db);
    return res.json({
      success: true,
      voucherId,
      deletedLineCount: active.length,
      cancelledPayableCount: payables.filter(row => row.status === 'CANCELLED' && row.cancelledAt === deletedAt).length,
      reversalPendingCount: journals.filter(row => row.status === 'REVERSAL_PENDING' && row.reversalRequiredAt === deletedAt).length
    });
  });

  // Accounting Stock Journal (JV) History
  router.get('/accounting/stock-jv-history', requireRoles('ACCOUNTING'), async (req: Request, res: Response) => {
    // F14: a signed-in customer must not view staff financial/audit queues.
    // Staff response shape and customer-owned /orders projections stay unchanged.
    if (String((req as any).user?.role || '').toUpperCase() === 'CUSTOMER') {
      return res.status(403).json({ error: 'Staff operational data is not available to customer accounts.' });
    }
    const db = ensureCrmDataInitialized(getDatabase());
    let stockJvRecords = db.stockJvRecords || [];
    if (isOrdersSqlCutoverRequested()) {
      if (!isOrdersSqlCutoverEnabled()) return res.status(503).json({ error: 'Orders SQL is requested but its schema and snapshot readiness checks are not complete.' });
      const sqlRecords = await loadOrderSideEffectRecordsFromMySQL('stockJvRecords');
      if (!sqlRecords) return res.status(503).json({ error: 'Stock JV SQL read failed; refusing to serve a stale snapshot fallback.' });
      stockJvRecords = mergeSqlRowsOverSnapshot(sqlRecords, stockJvRecords);
    }
    // Only return posted records (ignore any store keeper pending drafts).
    const validRecords = stockJvRecords.filter((r: any) => r.postedBy !== 'Store Keeper Pending' && !r.orderRevisionReviewRequired && !['REVERSAL_PENDING', 'REVERSED', 'CANCELLED'].includes(String(r.status || '').toUpperCase()));
    const recordType = String(req.query.recordType || '').trim().toUpperCase();
    const typedRecords = recordType === 'MATERIAL_ISSUE'
      ? validRecords.filter((record: any) => !['FINISHED_STOCK_CHANGE', 'PCB_MOUNTING_USAGE'].includes(String(record.recordType || '').toUpperCase()))
      : recordType === 'FINISHED_STOCK_CHANGE'
        ? validRecords.filter((record: any) => String(record.recordType || '').toUpperCase() === 'FINISHED_STOCK_CHANGE')
        : validRecords;
    const month = String(req.query.historyMonth || '');
    const monthRecords = month ? typedRecords.filter((record: any) => accountingHistoryMonth(record.postedAt, record.timestamp, record.createdAt, record.date) === month) : typedRecords;
    const query = String(req.query.q || '').trim().toLowerCase();
    const filtered = query ? monthRecords.filter((record: any) => [record.orderId, record.masterOrderId, record.productName, record.itemName, record.model, record.createdBy, record.postedBy, record.notes].some(value => String(value || '').toLowerCase().includes(query))) : monthRecords;
    if (!req.query.limit) return res.json(filtered);
    const limit = Math.max(1, Math.min(50, Number(req.query.limit) || 50));
    const offset = Math.max(0, Number(req.query.cursor) || 0);
    const records = filtered.slice().sort((a: any, b: any) => String(b.createdAt || '').localeCompare(String(a.createdAt || ''))).slice(offset, offset + limit);
    return res.json({ records, totalMatches: filtered.length, hasMore: offset + records.length < filtered.length, nextCursor: offset + records.length < filtered.length ? String(offset + records.length) : null });
  });

  // ==========================================
  // BILLING WORKFLOW & SPLIT DELIVERY
  // ==========================================
  router.post('/orders/:id/billing', requireRoles('ACCOUNTING'), async (req: Request, res: Response) => {
    const db = ensureCrmDataInitialized(getDatabase());
    const { id } = req.params;
    const { invoiceNumber, invoiceAmount, invoicePdfUrl, isSplitDelivery, deliveryPart, updatedBy, forceToSave } = req.body;

    const orderResult = await loadOrderForWorkflowMutation(db, id);
    if (orderResult.unavailable) return res.status(503).json({ error: 'Order SQL read failed; refusing to mutate a stale snapshot order.' });
    const order = orderResult.order;
    if (!order) {
      return res.status(404).json({ error: 'Master Order not found.' });
    }

    // Strict validation: Invoice Number and Invoice Amount are mandatory
    if (!invoiceNumber || typeof invoiceNumber !== 'string' || !invoiceNumber.trim()) {
      return res.status(400).json({ error: 'Invoice Number and Invoice Amount are required before completing billing.' });
    }

    const cleanAmount = Number(invoiceAmount);
    if (!Number.isFinite(cleanAmount) || cleanAmount <= 0) {
      return res.status(400).json({ error: 'Invoice Number and Invoice Amount are required before completing billing.' });
    }

    const splitDelivery = Boolean(isSplitDelivery || deliveryPart);
    const existingDeliveryParts = Array.isArray(order.deliveryParts) ? order.deliveryParts : [];
    let candidateDeliveryParts = existingDeliveryParts;
    let preparedDeliveryPart: DeliveryPart | undefined;
    let splitDeliveryComplete = true;
    let splitInvoiceAmount = cleanAmount;
    let splitBilledQuantity = 0;
    const piBreakdown = getApprovedPiPaymentBreakdown(order);
    const expectedPayments = getPiBillingPaymentExpectation(piBreakdown);
    const recordedPayments = getBillingPaymentAmounts(req.body.billingPaymentAmounts);
    if ((expectedPayments || req.body.billingPaymentAmounts != null) &&
        (!recordedPayments || !compareFinalInvoiceToPi(cleanAmount, recordedPayments.cashAmount + recordedPayments.bankAmount).matched)) {
      return res.status(400).json({ error: 'Enter cash and bank amounts that add up to this invoice amount.' });
    }
    let splitTargetQuantity = 0;
    let splitProgress: ReturnType<typeof calculateSplitBillingProgress> | undefined;

    if (splitDelivery) {
      const partQty = Number(deliveryPart?.quantity ?? deliveryPart?.dispatchedQuantity ?? deliveryPart?.qty ?? 1);
      if (!Number.isFinite(partQty) || partQty <= 0) {
        return res.status(400).json({ error: 'Enter a valid positive quantity for this split-delivery invoice.' });
      }
      preparedDeliveryPart = {
        id: `part-${Date.now()}-${existingDeliveryParts.length + 1}`,
        partNumber: existingDeliveryParts.length + 1,
        quantity: partQty,
        invoiceNumber: invoiceNumber.trim(),
        invoiceAmount: cleanAmount,
        billingPaymentAmounts: recordedPayments || undefined,
        invoicePdfUrl: invoicePdfUrl || undefined,
        status: 'billed',
        createdAt: new Date().toISOString()
      };
      candidateDeliveryParts = [...existingDeliveryParts, preparedDeliveryPart];
      splitTargetQuantity = Math.max(0, Number(order.totalDeliverableQty) || (order.items || [])
        .filter((item: any) => !item.isRejected && item.status !== 'rejected')
        .reduce((sum: number, item: any) => sum + Math.max(0, Number(item.acceptedQuantity ?? item.quantity) || 0), 0));
      splitProgress = calculateSplitBillingProgress(candidateDeliveryParts, splitTargetQuantity);
      splitBilledQuantity = splitProgress.billedQuantity;
      splitInvoiceAmount = splitProgress.totalInvoiceAmount;
      splitDeliveryComplete = splitProgress.complete;
    }

    // Preflight the final bill before mutating delivery parts, history, or order status.
    const billedParts = candidateDeliveryParts.filter(part => ['billed', 'dispatched'].includes(part.status));
    const finalPayments = splitDelivery ? (billedParts.every(part => part.billingPaymentAmounts)
      ? billedParts.reduce((total, part) => ({
          cashAmount: total.cashAmount + part.billingPaymentAmounts!.cashAmount,
          bankAmount: total.bankAmount + part.billingPaymentAmounts!.bankAmount
        }), { cashAmount: 0, bankAmount: 0 })
      : null) : recordedPayments;
    const paymentComparison = compareBillingPaymentAmounts(expectedPayments, finalPayments);
    let preflightReconciliation: ReturnType<typeof compareFinalInvoiceToPi> | undefined;
    if ((!splitDelivery || splitDeliveryComplete) && piBreakdown && Number.isFinite(Number(piBreakdown.billingComparableTotal))) {
      preflightReconciliation = compareFinalInvoiceToPi(Number(piBreakdown.billingComparableTotal), splitDelivery ? splitInvoiceAmount : cleanAmount);
      preflightReconciliation.matched = preflightReconciliation.matched && (paymentComparison?.matched ?? true);
      if (!preflightReconciliation.matched && forceToSave !== true) {
        return res.status(409).json({
          success: false,
          error: paymentComparison?.matched === false ? 'The cash/bank split does not match the approved PI.' : 'PI Amount and Billing Amount do not match.',
          requiresForceSave: true,
          billingReconciliation: {
            expectedPiAmount: preflightReconciliation.expected,
            finalInvoiceAmount: preflightReconciliation.actual,
            difference: preflightReconciliation.difference,
            matched: false,
            paymentComparison,
            splitDelivery
          }
        });
      }
    }

    if (!checkAndBumpOrderVersionRequest(req, res, db, order)) return;
    if (splitDelivery) {
      order.deliveryParts = candidateDeliveryParts;
      (order as any).billingReconciliationProgress = {
        pending: !splitDeliveryComplete, billedQuantity: splitBilledQuantity,
        totalQuantity: splitTargetQuantity, cumulativeInvoiceAmount: splitInvoiceAmount,
        partCount: candidateDeliveryParts.length, updatedAt: new Date().toISOString()
      };
    }

    if (!Array.isArray(order.billingHistory)) {
      order.billingHistory = [];
      if (order.invoiceNumber) order.billingHistory.push({ invoiceNumber: order.invoiceNumber, invoiceAmount: order.invoiceAmount, invoicePdfUrl: order.invoicePdfUrl, approvedPiReference: null, recordedAt: order.invoiceDate || '', actorId: undefined });
    }
    order.billingHistory.push({ invoiceNumber: invoiceNumber.trim(), invoiceAmount: cleanAmount, billingPaymentAmounts: recordedPayments || undefined, invoicePdfUrl, approvedPiReference: approvedPiReference(order), recordedAt: new Date().toISOString(), actorId: (req as any).user?.userId });
    order.invoiceNumber = splitDelivery
      ? (order.deliveryParts || []).filter(part => part.status === 'billed' || part.status === 'dispatched').map(part => part.invoiceNumber).join(', ')
      : invoiceNumber.trim();
    order.billingPaymentAmounts = getBillingPaymentAmounts(finalPayments) || undefined;
    order.invoiceAmount = splitDelivery ? splitInvoiceAmount : cleanAmount;
    order.finalInvoiceAmount = !splitDelivery || splitDeliveryComplete ? order.invoiceAmount : undefined;
    order.billedAmount = order.invoiceAmount;
    order.totalAmount = order.invoiceAmount;
    order.invoicePdfUrl = invoicePdfUrl || undefined;
    order.billingStatus = !splitDelivery || splitDeliveryComplete ? 'BILLING_COMPLETED' : 'BILLING_IN_PROGRESS';
    let billingReconciliation: any;
    if (preflightReconciliation) {
      const reconciliation = preflightReconciliation;
      billingReconciliation = { expectedPiAmount: reconciliation.expected, finalInvoiceAmount: reconciliation.actual, difference: reconciliation.difference, matched: reconciliation.matched, paymentComparison, forced: !reconciliation.matched && forceToSave === true, checkedAt: new Date().toISOString(), invoiceNumber: splitDelivery ? (order.deliveryParts || []).filter(part => part.status === 'billed' || part.status === 'dispatched').map(part => part.invoiceNumber).join(', ') : invoiceNumber.trim(), splitDelivery, billedQuantity: splitDelivery ? splitBilledQuantity : undefined, totalQuantity: splitDelivery ? splitTargetQuantity : undefined };
      (order as any).billingReconciliation = billingReconciliation;
      if (!Array.isArray((order as any).billingReconciliationHistory)) (order as any).billingReconciliationHistory = [];
      (order as any).billingReconciliationHistory.push(billingReconciliation);
      if (!billingReconciliation.matched) {
        if (!Array.isArray(db.notifications)) db.notifications = [];
        for (const recipientRole of ['ACCOUNTING', 'MAIN_ADMIN', 'ADMIN']) {
          db.notifications.unshift({
            id: `billing-mismatch-${Date.now()}-${recipientRole}`, recipientRole,
            title: 'PI and Final Billing Amount Mismatch',
            message: `Order #${order.masterOrderId || order.id}: PI/order value ₹${billingReconciliation.expectedPiAmount.toFixed(2)} (old outstanding excluded; transportation included) differs from final bill ₹${billingReconciliation.finalInvoiceAmount.toFixed(2)} by ₹${billingReconciliation.difference.toFixed(2)}.`,
            type: 'billing', masterOrderId: order.masterOrderId || order.id, read: false, createdAt: new Date().toISOString()
          } as any);
        }
      }
    }
    (order as any).billingReviewRequired = false;
    (order as any).billingReviewRequiredAt = undefined;
    (order as any).billingReviewReason = undefined;
    if (!(order as any).stockJournalReviewRequired && !['PI_REVISION_REQUIRED', 'PI_REJECTED'].includes(String(order.piStatus || '').toUpperCase())) {
      (order as any).accountingReviewNotice = undefined;
      (order as any).accountingReviewRequiredAt = undefined;
      (order as any).accountingReviewRequiredBy = undefined;
    }

    appendOrderAudit(
      order,
      'BILLING_COMPLETED',
      splitDelivery && !splitDeliveryComplete ? 'Split Delivery Invoice Recorded' : `Commercial Tax Billing Completed (Bill #${order.invoiceNumber})`,
      splitDelivery && !splitDeliveryComplete
        ? `Split invoice ${invoiceNumber.trim()} recorded for ₹${cleanAmount.toFixed(2)}; ${splitBilledQuantity}/${splitTargetQuantity} units billed. Final PI reconciliation is pending.`
        : `Tax Invoice No. ${order.invoiceNumber} recorded for ₹${Number(order.invoiceAmount || cleanAmount).toFixed(2)}. Billing status marked BILLING_COMPLETED.`,
      updatedBy || 'Accounting Department',
      'ACCOUNTING_TEAM',
      { invoiceNumber: order.invoiceNumber, invoiceAmount: cleanAmount, invoicePdfUrl: order.invoicePdfUrl }
    );

    logAudit(db, updatedBy || 'Accounting', 'accounting', 'BILLING_COMPLETED', `Completed billing for Order #${order.id}. Invoice: ${order.invoiceNumber}, Final Billed Amount: ₹${cleanAmount.toLocaleString()}${invoicePdfUrl ? ' (PDF Attached)' : ''}`, getClientIp(req));
    saveDatabase(db);

    return res.json({
      success: true,
      billingStatus: order.billingStatus,
      invoiceNumber: order.invoiceNumber,
      invoiceAmount: order.invoiceAmount,
      invoicePdfUrl: order.invoicePdfUrl,
      billingReconciliation,
      billingReconciliationProgress: (order as any).billingReconciliationProgress,
      deliveryParts: order.deliveryParts,
      order
    });
  });

  router.put('/orders/:id/billing', requireRoles('ACCOUNTING'), (req: Request, res: Response) => {
    const db = ensureCrmDataInitialized(getDatabase());
    const { id } = req.params;
    const { invoiceNumber, invoiceAmount, invoicePdfUrl, invoiceDate, billingNotes, updatedBy, forceToSave } = req.body;

    const order = (db.orders || []).find(o => o.id === id || o.masterOrderId === id);
    if (!order) {
      return res.status(404).json({ error: 'Order not found.' });
    }

    if (!invoiceNumber || typeof invoiceNumber !== 'string' || !invoiceNumber.trim()) {
      return res.status(400).json({ error: 'Invoice Number is required.' });
    }

    const cleanAmount = Number(invoiceAmount);
    if (!Number.isFinite(cleanAmount) || cleanAmount <= 0) {
      return res.status(400).json({ error: 'A valid invoice amount is required.' });
    }

    const approvedBreakdown = getApprovedPiPaymentBreakdown(order);
    const expectedPayments = getPiBillingPaymentExpectation(approvedBreakdown);
    const recordedPayments = getBillingPaymentAmounts(req.body.billingPaymentAmounts);
    if ((expectedPayments || req.body.billingPaymentAmounts != null) &&
        (!recordedPayments || !compareFinalInvoiceToPi(cleanAmount, recordedPayments.cashAmount + recordedPayments.bankAmount).matched)) {
      return res.status(400).json({ error: 'Enter cash and bank amounts that add up to this invoice amount.' });
    }
    const paymentComparison = compareBillingPaymentAmounts(expectedPayments, recordedPayments);
    let billingReconciliation: any;
    if (approvedBreakdown && Number.isFinite(Number(approvedBreakdown.billingComparableTotal))) {
      const comparison = compareFinalInvoiceToPi(Number(approvedBreakdown.billingComparableTotal), cleanAmount);
      comparison.matched = comparison.matched && (paymentComparison?.matched ?? true);
      billingReconciliation = {
        paymentComparison,
        expectedPiAmount: comparison.expected,
        finalInvoiceAmount: comparison.actual,
        difference: comparison.difference,
        matched: comparison.matched,
        forced: !comparison.matched && forceToSave === true,
        checkedAt: new Date().toISOString(),
        invoiceNumber: invoiceNumber.trim()
      };
      if (!comparison.matched && forceToSave !== true) {
        return res.status(409).json({
          success: false,
          error: paymentComparison?.matched === false ? 'The cash/bank split does not match the approved PI.' : 'PI Amount and Billing Amount do not match.',
          requiresForceSave: true,
          billingReconciliation
        });
      }
    }

    if (!checkAndBumpOrderVersionRequest(req, res, db, order)) return;
    const oldInvoiceNumber = order.invoiceNumber;
    const oldAmount = order.invoiceAmount || order.billedAmount || order.totalAmount;

    if (!Array.isArray(order.billingHistory)) {
      order.billingHistory = [];
      if (order.invoiceNumber) order.billingHistory.push({ invoiceNumber: order.invoiceNumber, invoiceAmount: order.invoiceAmount, invoicePdfUrl: order.invoicePdfUrl, approvedPiReference: null, recordedAt: order.invoiceDate || '', actorId: undefined });
    }
    order.billingHistory.push({ invoiceNumber: invoiceNumber.trim(), invoiceAmount: cleanAmount, billingPaymentAmounts: recordedPayments || undefined, invoicePdfUrl, approvedPiReference: approvedPiReference(order), recordedAt: new Date().toISOString(), actorId: (req as any).user?.userId });
    order.invoiceNumber = invoiceNumber.trim();
    order.billingPaymentAmounts = recordedPayments || undefined;
    order.invoiceAmount = cleanAmount;
    order.finalInvoiceAmount = cleanAmount;
    order.billedAmount = cleanAmount;
    order.totalAmount = cleanAmount;
    if (invoicePdfUrl !== undefined) {
      order.invoicePdfUrl = invoicePdfUrl || undefined;
    }
    if (invoiceDate) {
      order.invoiceDate = invoiceDate;
    }
    if (billingNotes !== undefined) {
      order.billingNotes = billingNotes;
    }
    order.billingStatus = 'BILLING_COMPLETED';
    (order as any).billingReviewRequired = false;
    (order as any).billingReviewRequiredAt = undefined;
    (order as any).billingReviewRequiredBy = undefined;
    (order as any).billingReviewReason = undefined;
    if (billingReconciliation) {
      (order as any).billingReconciliation = billingReconciliation;
      if (!Array.isArray((order as any).billingReconciliationHistory)) (order as any).billingReconciliationHistory = [];
      (order as any).billingReconciliationHistory.push(billingReconciliation);
      if (!billingReconciliation.matched) {
        if (!Array.isArray(db.notifications)) db.notifications = [];
        for (const recipientRole of ['ACCOUNTING', 'MAIN_ADMIN']) {
          db.notifications.unshift({
            id: `billing-mismatch-${Date.now()}-${recipientRole}`, recipientRole,
            title: 'PI and Final Billing Amount Mismatch',
            message: `Order #${order.masterOrderId || order.id}: approved PI value ₹${billingReconciliation.expectedPiAmount.toFixed(2)} differs from edited final bill ₹${billingReconciliation.finalInvoiceAmount.toFixed(2)} by ₹${billingReconciliation.difference.toFixed(2)}.`,
            type: 'billing', masterOrderId: order.masterOrderId || order.id, read: false, createdAt: new Date().toISOString()
          } as any);
        }
      }
    }
    (order as any).billingReviewRequired = false;
    (order as any).billingReviewRequiredAt = undefined;
    (order as any).billingReviewReason = undefined;
    if (!(order as any).stockJournalReviewRequired && !['PI_REVISION_REQUIRED', 'PI_REJECTED'].includes(String(order.piStatus || '').toUpperCase())) {
      (order as any).accountingReviewNotice = undefined;
      (order as any).accountingReviewRequiredAt = undefined;
      (order as any).accountingReviewRequiredBy = undefined;
    }

    appendOrderAudit(
      order,
      'BILLING_EDITED',
      `Billing Details Updated (Bill #${order.invoiceNumber})`,
      `Tax Invoice edited from #${oldInvoiceNumber || 'N/A'} (₹${Number(oldAmount || 0).toLocaleString('en-IN')}) to #${order.invoiceNumber} (₹${cleanAmount.toLocaleString('en-IN')}).`,
      updatedBy || 'Accounting Department',
      'ACCOUNTING_TEAM',
      { invoiceNumber: order.invoiceNumber, invoiceAmount: cleanAmount, invoicePdfUrl: order.invoicePdfUrl, billingNotes }
    );

    logAudit(db, updatedBy || 'Accounting', 'accounting', 'BILLING_EDITED', `Updated billing for Order #${order.id}. Invoice: ${order.invoiceNumber}, Amount: ₹${cleanAmount.toLocaleString()}`, getClientIp(req));
    appendWorkflowInstruction(order, billingNotes, 'BILLING', 'Billing', updatedBy || 'System', 'ACCOUNTING');
    saveDatabase(db);

    return res.json({
      success: true,
      billingStatus: order.billingStatus,
      billingReconciliation,
      order,
      message: 'Billing details updated successfully.'
    });
  });

  // ==========================================
  // MODIFICATION & CANCELLATION REQUESTS CENTER
  // ==========================================
  const requestCreatedAt = (request: any, field: 'createdAt' | 'requestedAt') => {
    const timestamp = Date.parse(String(request?.[field] || ''));
    return Number.isFinite(timestamp) ? timestamp : Number.MAX_SAFE_INTEGER;
  };

  const uniqueRequestsById = (requests: any[]) => {
    const unique: any[] = [];
    for (const request of requests) {
      if (request && !unique.some(existing => existing.id === request.id)) unique.push(request);
    }
    return unique;
  };

  // Keep one pending request per order and request type in the two serialized stores.
  // The oldest request remains canonical so its original reason and audit identity survive.
  const deduplicatePendingOrderRequests = (db: any, order: any, requestType?: string) => {
    let changed = false;
    const orderKey = order.masterOrderId || order.id;
    if (!Array.isArray(order.modificationRequests)) order.modificationRequests = [];
    if (!Array.isArray(db.orderRequests)) db.orderRequests = [];
    const types = new Set(
      [...db.orderRequests, ...order.modificationRequests]
        .filter((request: any) =>
          request?.status === 'PENDING' &&
          String(request.masterOrderId || request.orderId || '') === String(orderKey) &&
          (!requestType || String(request.requestType || '').toUpperCase() === requestType.toUpperCase())
        )
        .map((request: any) => String(request.requestType || '').toUpperCase())
    );

    for (const type of types) {
      const matches = [...db.orderRequests, ...order.modificationRequests].filter((request: any) =>
        request?.status === 'PENDING' &&
        String(request.masterOrderId || request.orderId || '') === String(orderKey) &&
        String(request.requestType || '').toUpperCase() === type
      );
      const unique = uniqueRequestsById(matches);
      unique.sort((a: any, b: any) =>
        requestCreatedAt(a, 'createdAt') - requestCreatedAt(b, 'createdAt') ||
        String(a.id).localeCompare(String(b.id))
      );
      const canonical = unique[0];
      if (!canonical) continue;
      const duplicateIds = new Set(unique.slice(1).map((request: any) => request.id));
      if (!duplicateIds.size) continue;

      const beforeGlobal = db.orderRequests.length;
      const beforeOrder = order.modificationRequests.length;
      db.orderRequests = db.orderRequests.filter((request: any) =>
        !(request?.status === 'PENDING' &&
          String(request.masterOrderId || request.orderId || '') === String(orderKey) &&
          String(request.requestType || '').toUpperCase() === type &&
          request.id !== canonical.id)
      );
      order.modificationRequests = order.modificationRequests.filter((request: any) =>
        !(request?.status === 'PENDING' &&
          String(request.masterOrderId || request.orderId || '') === String(orderKey) &&
          String(request.requestType || '').toUpperCase() === type &&
          request.id !== canonical.id)
      );
      changed ||= beforeGlobal !== db.orderRequests.length || beforeOrder !== order.modificationRequests.length;
    }
    return changed;
  };

  // Admin gate requests are copied to pendingApproval, order.approvalHistory and
  // db.approvalRequests. Reconcile those copies around the oldest pending request.
  const deduplicatePendingApprovalRequests = (db: any, order: any, requestType?: string) => {
    let changed = false;
    const orderKey = order.masterOrderId || order.id;
    if (!Array.isArray(order.approvalHistory)) order.approvalHistory = [];
    if (!Array.isArray(db.approvalRequests)) db.approvalRequests = [];
    const belongsToOrder = (request: any) =>
      String(request?.orderId || '') === String(order.id) ||
      String(request?.masterOrderId || '') === String(orderKey);
    const matchesType = (request: any) =>
      request?.status === 'PENDING' && belongsToOrder(request) &&
      (!requestType || String(request.type || '').toUpperCase() === requestType.toUpperCase());
    const types = new Set(
      [...db.approvalRequests, ...order.approvalHistory, order.pendingApproval]
        .filter(matchesType)
        .map((request: any) => String(request.type || '').toUpperCase())
    );

    for (const type of types) {
      const matches = [...db.approvalRequests, ...order.approvalHistory, order.pendingApproval]
        .filter((request: any) => matchesType(request) && String(request.type || '').toUpperCase() === type);
      const unique = uniqueRequestsById(matches);
      unique.sort((a: any, b: any) =>
        requestCreatedAt(a, 'requestedAt') - requestCreatedAt(b, 'requestedAt') ||
        String(a.id).localeCompare(String(b.id))
      );
      const canonical = unique[0];
      if (!canonical) continue;
      const duplicateIds = new Set(unique.slice(1).map((request: any) => request.id));
      if (duplicateIds.size) {
        const beforeGlobal = db.approvalRequests.length;
        const beforeHistory = order.approvalHistory.length;
        db.approvalRequests = db.approvalRequests.filter((request: any) =>
          !(matchesType(request) && String(request.type || '').toUpperCase() === type && request.id !== canonical.id)
        );
        order.approvalHistory = order.approvalHistory.filter((request: any) =>
          !(matchesType(request) && String(request.type || '').toUpperCase() === type && request.id !== canonical.id)
        );
        if (order.pendingApproval && matchesType(order.pendingApproval) &&
            String(order.pendingApproval.type || '').toUpperCase() === type &&
            order.pendingApproval.id !== canonical.id) {
          order.pendingApproval = { ...canonical };
        }
        changed ||= beforeGlobal !== db.approvalRequests.length || beforeHistory !== order.approvalHistory.length;
        if (order.pendingApproval?.id !== canonical.id && order.pendingApproval?.type?.toUpperCase() === type) {
          order.pendingApproval = { ...canonical };
          changed = true;
        }
      }
    }
    return changed;
  };

  const isCancellationType = (value: unknown) =>
    ['CANCEL', 'CANCELLATION', 'CANCEL_ORDER'].includes(String(value || '').trim().toUpperCase());

  const createCancellationReviewAlert = (db: any, order: any, request: any) => {
    if (!db.settings) db.settings = {};
    if (!Array.isArray(db.settings.dashboardAlerts)) db.settings.dashboardAlerts = [];
    const operational = getOrderEditReviewRecipients(db.members || [], order, order);
    const salesHeads = (db.members || [])
      .filter((member: any) => member && member.status !== 'inactive' && String(member.role || '').toUpperCase() === 'SALES_HEAD')
      .map((member: any) => ({ id: String(member.id), role: String(member.role), name: String(member.name || member.memberId || member.id) }));
    const recipients = Array.from(new Map([...operational, ...salesHeads].filter(member => member.id).map(member => [member.id, member])).values());
    const eventId = crypto.randomUUID();
    const orderNumber = order.masterOrderId || order.id;
    const requestedAt = request.requestedAt || request.createdAt || new Date().toISOString();
    const requestor = request.requestedBy || request.requesterName || 'Order requester';
    const requestorRole = request.requestedByRole || request.requesterRole || 'Staff';
    const details = [
      `Customer: ${order.customerShopName || order.customerName || 'Customer'}`,
      `Requested by: ${requestor} (${requestorRole})`,
      `Requested at: ${new Date(requestedAt).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })} (Asia/Kolkata)`,
      `Reason: ${request.reason || 'No reason recorded'}`,
      `Current stage: ${order.factoryStage || 'unknown'} · ${order.factoryDivision || 'operations'}`,
      'Order processing is paused until Admin decides this request.'
    ];
    const alert = {
      id: eventId, eventId, eventType: 'ORDER_CANCELLATION_REQUESTED',
      title: `Order #${orderNumber} cancellation requested · Review required`,
      orderId: orderNumber, masterOrderId: orderNumber,
      customerShopName: order.customerShopName || order.customerName || 'Customer',
      customerName: order.customerName || '', updatedBy: requestor, updatedByRole: requestorRole,
      message: `Cancellation requested for Order #${orderNumber}. The order is paused pending Admin approval.`,
      details, division: order.factoryDivision || 'PRODUCTION_LINE',
      targetDivision: order.factoryDivision || 'PRODUCTION_LINE',
      targetDepartment: 'Sales Head and assigned operational teams',
      targetStage: order.factoryStage || 'running', createdAt: requestedAt,
      colorVariant: 'cancel-request', recipientIds: recipients.map(member => member.id),
      recipientDetails: recipients, acknowledgedBy: [], requiresAcknowledgement: true,
      requestId: request.id
    };
    db.settings.dashboardAlerts.unshift(alert);
    addBlockingAlertNotifications(db as ExtendedDatabase, alert, recipients);
    db.settings.dashboardAlerts = db.settings.dashboardAlerts.slice(0, 5000);
    return eventId;
  };

  const createFinalCancellationAlert = (db: any, order: any, actorName: string, actorRole: string, request: any, previousStage: string, previousDivision: string, notes = '') => {
    if (!db.settings) db.settings = {};
    if (!Array.isArray(db.settings.dashboardAlerts)) db.settings.dashboardAlerts = [];
    const orderNumber = order.masterOrderId || order.id;
    const operational = getOrderEditReviewRecipients(db.members || [], order, order);
    const salesHeads = (db.members || [])
      .filter((member: any) => member && member.status !== 'inactive' && String(member.role || '').toUpperCase() === 'SALES_HEAD')
      .map((member: any) => ({ id: String(member.id), role: String(member.role), name: String(member.name || member.memberId || member.id) }));
    const related = new Map<string, { id: string; role: string; name: string }>();
    for (const member of [...operational, ...salesHeads]) related.set(member.id, member);
    if (order.salesRepId) {
      const owner = (db.members || []).find((member: any) => member.status !== 'inactive' && String(member.id) === String(order.salesRepId));
      const salesRep = (db.salesReps || []).find((rep: any) => rep.status !== 'inactive' && String(rep.id) === String(order.salesRepId));
      if (owner) related.set(String(owner.id), { id: String(owner.id), role: String(owner.role), name: String(owner.name || owner.memberId || owner.id) });
      else if (salesRep) related.set(String(order.salesRepId), { id: String(order.salesRepId), role: 'SALES_REPRESENTATIVE', name: String(salesRep.name || order.salesRepId) });
    }
    const eventId = crypto.randomUUID();
    const details = [
      `Customer: ${order.customerShopName || order.customerName || 'Customer'}`,
      `Order items: ${(order.items || []).map((item: any) => `${item.productName || item.modelNumber || item.itemName || 'Item'} · ${item.quantity || 0} ${item.unit || 'pcs'}`).join('; ') || 'No item details recorded'}`,
      `Cancellation requested by: ${request?.requestedBy || request?.requesterName || request?.requesterRole || 'Staff'}`,
      `Cancellation reason: ${request?.reason || order.cancellationReason || 'No reason recorded'}`,
      `Admin approved by: ${actorName} (${actorRole})`,
      `Admin note: ${notes || '—'}`,
      `Active stage before cancellation: ${previousStage || 'unknown'} · ${previousDivision || 'operations'}`,
      'This order is cancelled. Do not produce, issue material, bill, dispatch, edit, or forward it.'
    ];
    const alert = {
      id: eventId, eventId, eventType: 'ORDER_CANCELLED',
      title: `Order #${orderNumber} cancelled · Review required`,
      orderId: orderNumber, masterOrderId: orderNumber,
      customerShopName: order.customerShopName || order.customerName || 'Customer',
      customerName: order.customerName || '', updatedBy: actorName, updatedByRole: actorRole,
      message: `Order #${orderNumber} was cancelled by ${actorName} after Admin approval.`,
      details, division: previousDivision || order.factoryDivision || 'PRODUCTION_LINE',
      targetDivision: previousDivision || order.factoryDivision || 'PRODUCTION_LINE',
      targetDepartment: 'Sales Head and assigned operational teams',
      targetStage: previousStage || 'running', createdAt: new Date().toISOString(),
      colorVariant: 'cancellation', recipientIds: Array.from(related.keys()),
      recipientDetails: Array.from(related.values()), acknowledgedBy: [], requiresAcknowledgement: true
    };
    db.settings.dashboardAlerts.unshift(alert);
    addBlockingAlertNotifications(db as ExtendedDatabase, alert, Array.from(related.values()));
    db.settings.dashboardAlerts = db.settings.dashboardAlerts.slice(0, 5000);
    return eventId;
  };

  // A cancellation has one pending request per order across both legacy request stores.
  // This prevents different dashboards/endpoints from creating parallel cancellation cards.
  const deduplicatePendingCancellationRequests = (db: any, order: any) => {
    const orderKey = order.masterOrderId || order.id;
    if (!Array.isArray(order.modificationRequests)) order.modificationRequests = [];
    if (!Array.isArray(db.orderRequests)) db.orderRequests = [];
    if (!Array.isArray(order.approvalHistory)) order.approvalHistory = [];
    if (!Array.isArray(db.approvalRequests)) db.approvalRequests = [];

    const orderRequests = [...db.orderRequests, ...order.modificationRequests].filter((request: any) =>
      request?.status === 'PENDING' &&
      String(request.masterOrderId || request.orderId || '') === String(orderKey) &&
      isCancellationType(request.requestType)
    );
    const gateRequests = [...db.approvalRequests, ...order.approvalHistory, order.pendingApproval].filter((request: any) =>
      request?.status === 'PENDING' &&
      isCancellationType(request.type) &&
      (String(request.orderId || '') === String(order.id) || String(request.masterOrderId || '') === String(orderKey))
    );
    const candidates = uniqueRequestsById([...orderRequests, ...gateRequests]);
    candidates.sort((a: any, b: any) =>
      Math.min(requestCreatedAt(a, 'createdAt'), requestCreatedAt(a, 'requestedAt')) -
      Math.min(requestCreatedAt(b, 'createdAt'), requestCreatedAt(b, 'requestedAt')) ||
      String(a.id).localeCompare(String(b.id))
    );
    const canonical = candidates[0];
    if (!canonical || candidates.length < 2) return false;

    const removedIds = new Set(candidates.slice(1).map((request: any) => request.id));
    order.modificationRequests = order.modificationRequests.filter((request: any) => !removedIds.has(request.id));
    db.orderRequests = db.orderRequests.filter((request: any) => !removedIds.has(request.id));
    order.approvalHistory = order.approvalHistory.filter((request: any) => !removedIds.has(request.id));
    db.approvalRequests = db.approvalRequests.filter((request: any) => !removedIds.has(request.id));

    const canonicalIsGate = Boolean(canonical.type && isCancellationType(canonical.type));
    if (canonicalIsGate) {
      if (!order.approvalHistory.some((request: any) => request.id === canonical.id)) {
        order.approvalHistory.unshift({ ...canonical });
      }
      if (!db.approvalRequests.some((request: any) => request.id === canonical.id)) {
        db.approvalRequests.unshift({ ...canonical });
      }
      if (!order.pendingApproval || isCancellationType(order.pendingApproval.type)) {
        order.pendingApproval = { ...canonical };
        order.approvalPendingStatus = canonical.type === 'CANCEL' ? 'PENDING_CANCELLATION' : order.approvalPendingStatus;
      }
    } else {
      if (!order.modificationRequests.some((request: any) => request.id === canonical.id)) {
        order.modificationRequests.unshift({ ...canonical });
      }
      if (!db.orderRequests.some((request: any) => request.id === canonical.id)) {
        db.orderRequests.unshift({ ...canonical });
      }
      if (isCancellationType(order.pendingApproval?.type) && order.pendingApproval?.status === 'PENDING') {
        order.pendingApproval = undefined;
        order.approvalPendingStatus = 'NONE';
      }
    }
    return true;
  };

  // Submit Request (Customer or Factory Manager)
  router.post('/orders/:id/requests', async (req: Request, res: Response) => {
    const db = ensureCrmDataInitialized(getDatabase());
    const { id } = req.params;
    const { requestType, requestedData, reason, priority, requesterId, requesterName, requesterRole } = req.body;

    if (!requestType || !reason) {
      return res.status(400).json({ error: 'Request Type and Reason are mandatory.' });
    }

    const order = (db.orders || []).find(o => o.id === id || o.masterOrderId === id);
    if (!order) {
      return res.status(404).json({ error: 'Master Order not found.' });
    }

    const authUser = (req as any).user;
    if (String(authUser?.role || '').toUpperCase() === 'CUSTOMER') {
      if (order.customerId !== authUser.userId) {
        return res.status(404).json({ error: 'Master Order not found.' });
      }
    }

    const requestCommitSnapshot = {
      order: structuredClone(order),
      orderRequests: structuredClone(db.orderRequests || []),
      notifications: structuredClone(db.notifications || []),
      dashboardAlerts: structuredClone(db.settings?.dashboardAlerts || []),
      auditLogs: structuredClone(db.auditLogs || [])
    };
    if (!checkAndBumpOrderVersionRequest(req, res, db, order)) return;
    if (!order.modificationRequests) order.modificationRequests = [];
    if (!db.orderRequests) db.orderRequests = [];

    const isCancellationRequest = isCancellationType(requestType);
    const cancellationCleanup = isCancellationRequest ? deduplicatePendingCancellationRequests(db, order) : false;
    const pendingRequestCleanup = deduplicatePendingOrderRequests(db, order, String(requestType));
    const orderKey = order.masterOrderId || order.id;
    const existingPendingRequest = [
      ...db.orderRequests,
      ...order.modificationRequests,
      ...(isCancellationRequest ? (order.approvalHistory || []).filter((request: any) => isCancellationType(request.type)) : []),
      ...(isCancellationRequest ? (db.approvalRequests || []).filter((request: any) => isCancellationType(request.type)) : []),
      ...(isCancellationRequest && order.pendingApproval ? [order.pendingApproval] : [])
    ].find((request: any) =>
      request?.status === 'PENDING' &&
      (isCancellationRequest
        ? (isCancellationType(request.requestType || request.type) &&
          (String(request.masterOrderId || request.orderId || '') === String(orderKey) || String(request.orderId || '') === String(order.id)))
        : String(request.masterOrderId || request.orderId || '') === String(orderKey) &&
          String(request.requestType || '').toUpperCase() === String(requestType).toUpperCase())
    );
    if (existingPendingRequest) {
      if (pendingRequestCleanup || cancellationCleanup) await saveDatabase(db);
      return res.status(409).json({
        success: false,
        error: 'Request already submitted. Please wait for Admin approval.',
        request: existingPendingRequest
      });
    }

    const newRequest: OrderRequestRecord = {
      id: `req-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      masterOrderId: order.masterOrderId || order.id,
      requestType,
      requesterId: requesterId || 'anonymous',
      requesterName: requesterName || 'User',
      requesterRole: requesterRole || 'CUSTOMER',
      currentData: {
        totalQuantity: order.totalQuantity,
        items: order.items,
        orderStatus: order.orderStatus,
        factoryStage: order.factoryStage
      },
      requestedData: requestedData || {},
      reason: String(reason).trim(),
      priority: priority === 'URGENT' ? 'URGENT' : 'NORMAL',
      status: 'PENDING',
      createdAt: new Date().toISOString()
    };

    order.modificationRequests.unshift(newRequest);
    db.orderRequests.unshift(newRequest);

    if (isCancellationRequest) {
      order.cancellationStatus = 'PENDING';
      order.cancellationReason = newRequest.reason;
      const actor = (req as any).user || {};
      newRequest.requesterId = String(actor.userId || newRequest.requesterId || '');
      newRequest.requesterName = String(actor.name || actor.identifier || newRequest.requesterName || 'Order requester');
      newRequest.requesterRole = String(actor.role || newRequest.requesterRole || 'CUSTOMER') as OrderRequestRecord['requesterRole'];
      createCancellationReviewAlert(db, order, newRequest);
    }

    // Notify Main Admin
    if (!db.notifications) db.notifications = [];
    db.notifications.unshift({
      id: `notif-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      recipientRole: 'MAIN_ADMIN',
      title: `New Order ${isCancellationRequest ? 'Cancellation' : 'Modification'} Request`,
      message: `${newRequest.requesterName} requested ${requestType.toLowerCase()} for Order #${order.masterOrderId || order.id}. Reason: ${newRequest.reason}`,
      type: isCancellationRequest ? 'cancellation' : 'modification',
      masterOrderId: order.masterOrderId || order.id,
      requestId: newRequest.id,
      read: false,
      createdAt: new Date().toISOString()
    });

    logAudit(db, newRequest.requesterName, 'customer', 'REQUEST_CREATED', `Submitted ${requestType} request for Order #${order.id}`, getClientIp(req));
    let requestPersisted: boolean | void;
    try { requestPersisted = await saveDatabase(db); } catch { requestPersisted = false; }
    if (requestPersisted === false) {
      Object.assign(order, requestCommitSnapshot.order);
      db.orderRequests = requestCommitSnapshot.orderRequests;
      db.notifications = requestCommitSnapshot.notifications;
      if (!db.settings) db.settings = {};
      db.settings.dashboardAlerts = requestCommitSnapshot.dashboardAlerts;
      db.auditLogs = requestCommitSnapshot.auditLogs;
      return res.status(503).json({ error: 'PERSISTENCE_FAILED', message: 'The request was not confirmed in storage. Refresh before retrying.' });
    }

    return res.status(201).json({
      success: true,
      request: newRequest,
      message: `Your ${requestType.toLowerCase()} request has been submitted to Main Admin for approval.`
    });
  });

  // Main Admin Decision: Approve or Reject Request
  router.post('/orders/requests/:reqId/decision', requireRoles('MAIN_ADMIN', 'ADMIN'), async (req: Request, res: Response) => {
    const db = ensureCrmDataInitialized(getDatabase());
    const { reqId } = req.params;
    const { decision, adminNotes } = req.body;
    const adminActor = (req as any).user || {};
    const decisionBy = String(adminActor.name || adminActor.identifier || 'Main Admin');

    if (!decision || (decision !== 'APPROVE' && decision !== 'REJECT')) {
      return res.status(400).json({ error: 'Valid decision (APPROVE or REJECT) is required.' });
    }

    const request = (db.orderRequests || []).find(r => r.id === reqId);
    if (!request) {
      return res.status(404).json({ error: 'Order request not found.' });
    }

    const order = (db.orders || []).find(o => o.id === request.masterOrderId || o.masterOrderId === request.masterOrderId);
    if (!order) {
      return res.status(404).json({ error: 'Associated Master Order not found.' });
    }
    const requestDecisionSnapshot = {
      order: structuredClone(order), request: structuredClone(request),
      orderRequests: structuredClone(db.orderRequests || []), approvalRequests: structuredClone(db.approvalRequests || []),
      notifications: structuredClone(db.notifications || []), dashboardAlerts: structuredClone(db.settings?.dashboardAlerts || []),
      materialRequests: structuredClone(db.materialRequests || []), auditLogs: structuredClone(db.auditLogs || [])
    };
    if (!checkAndBumpOrderVersionRequest(req, res, db, order)) return;
    // Capture the department position before cancellation makes it terminal.
    const previousStage = String(order.factoryStage || '');
    const previousDivision = String(order.factoryDivision || '');

    request.status = decision === 'APPROVE' ? 'APPROVED' : 'REJECTED';
    request.adminDecisionBy = decisionBy;
    request.adminDecisionAt = new Date().toISOString();
    request.adminNotes = adminNotes;

    // Sync in order.modificationRequests
    if (order.modificationRequests) {
      const match = order.modificationRequests.find(r => r.id === reqId);
      if (match) {
        match.status = request.status;
        match.adminDecisionBy = request.adminDecisionBy;
        match.adminDecisionAt = request.adminDecisionAt;
        match.adminNotes = adminNotes;
      }
    }

    if (decision === 'APPROVE') {
      if (isCancellationType(request.requestType)) {
        order.orderStatus = 'cancelled';
        order.factoryStage = 'cancelled';
        order.cancellationStatus = 'APPROVED';
        (db.materialRequests || []).filter((r: any) => r.masterOrderId === (order.masterOrderId || order.id) && r.status !== 'ISSUED' && r.status !== 'COMPLETED').forEach((r: any) => { r.status = 'CANCELLED'; });
        notifyCustomerRequestCancellation(db, order, previousStage, previousDivision, request.reason, adminNotes || '');
        createFinalCancellationAlert(db, order, decisionBy, String(adminActor.role || 'MAIN_ADMIN'), request, previousStage, previousDivision, adminNotes || '');
      } else if (request.requestType === 'MODIFICATION') {
        // Apply changes
        if (request.requestedData?.totalQuantity) {
          order.totalQuantity = request.requestedData.totalQuantity;
        }
        if (request.requestedData?.items && Array.isArray(request.requestedData.items)) {
          order.items = request.requestedData.items;
        }
        if (request.requestedData?.notes) {
          order.notes = request.requestedData.notes;
        }

        // Automatic PI Impact Check: If order already has PI, flag PI Revision Required!
        if (order.piStatus === 'PI_APPROVED' || order.piStatus === 'PI_CREATED' || order.piStatus === 'PI_VERIFICATION_PENDING') {
          order.piStatus = 'PI_REVISION_REQUIRED';
          if (!db.notifications) db.notifications = [];
          db.notifications.unshift({
            id: `notif-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
            recipientRole: 'ACCOUNTING',
            title: 'PI Revision Required (Order Modified)',
            message: `Admin approved modification on Order #${order.masterOrderId || order.id}. Please upload updated PI Revision.`,
            type: 'pi',
            masterOrderId: order.masterOrderId || order.id,
            read: false,
            createdAt: new Date().toISOString()
          });
        }
      }

      logAudit(db, request.adminDecisionBy || 'Super Admin', 'super_admin', 'REQUEST_APPROVED', `Admin approved ${request.requestType} request #${reqId} for Order #${order.id}`, getClientIp(req));
    } else {
      if (isCancellationType(request.requestType)) {
        order.cancellationStatus = 'REJECTED';
      }
      logAudit(db, request.adminDecisionBy || 'Super Admin', 'super_admin', 'REQUEST_REJECTED', `Admin rejected ${request.requestType} request #${reqId} for Order #${order.id}`, getClientIp(req));
    }

    let decisionPersisted: boolean | void;
    try { decisionPersisted = await saveDatabase(db); } catch { decisionPersisted = false; }
    if (decisionPersisted === false) {
      Object.assign(order, requestDecisionSnapshot.order);
      Object.assign(request, requestDecisionSnapshot.request);
      db.orderRequests = requestDecisionSnapshot.orderRequests;
      db.approvalRequests = requestDecisionSnapshot.approvalRequests;
      db.notifications = requestDecisionSnapshot.notifications;
      db.materialRequests = requestDecisionSnapshot.materialRequests;
      if (!db.settings) db.settings = {};
      db.settings.dashboardAlerts = requestDecisionSnapshot.dashboardAlerts;
      db.auditLogs = requestDecisionSnapshot.auditLogs;
      return res.status(503).json({ error: 'PERSISTENCE_FAILED', message: 'The Admin decision was not confirmed in storage. Refresh before retrying.' });
    }

    return res.json({
      success: true,
      request,
      order,
      message: `Request has been successfully ${decision.toLowerCase()}d.`
    });
  });

  router.get('/orders/requests', (req: Request, res: Response) => {
    // F14: a signed-in customer must not view staff financial/audit queues.
    // Staff response shape and customer-owned /orders projections stay unchanged.
    if (String((req as any).user?.role || '').toUpperCase() === 'CUSTOMER') {
      return res.status(403).json({ error: 'Staff operational data is not available to customer accounts.' });
    }
    const db = ensureCrmDataInitialized(getDatabase());
    const { status, type } = req.query;
    let repairedRequests = false;
    for (const order of db.orders || []) {
      if (deduplicatePendingCancellationRequests(db, order)) repairedRequests = true;
      if (deduplicatePendingOrderRequests(db, order)) repairedRequests = true;
    }
    if (repairedRequests) saveDatabase(db);

    let requests = [...(db.orderRequests || [])];
    if (status && typeof status === 'string') {
      requests = requests.filter(r => r.status.toUpperCase() === status.toUpperCase());
    }
    if (type && typeof type === 'string') {
      requests = requests.filter(r => r.requestType.toUpperCase() === type.toUpperCase());
    }

    return res.json(requests);
  });
  // Get all modification and cancellation requests


  // ==========================================
  // MEMBERS & ROLES MANAGEMENT
  // ==========================================
  router.get('/members/me', (req: Request, res: Response) => {
    const authHeader = req.headers.authorization;
    const token = authHeader && authHeader.startsWith('Bearer ') ? authHeader.substring(7).trim() : '';
    if (!token) {
      return res.status(401).json({ success: false, error: 'UNAUTHORIZED', message: 'Token required' });
    }
    const session = (req as any).user as any;
    if (!session) {
      return res.status(401).json({ success: false, error: 'UNAUTHORIZED', message: 'Invalid or expired session' });
    }
    const db = ensureCrmDataInitialized(getDatabase());
    const canCustom = hasCustomFactoryOrderPermission(db, session);
    const canDirect = hasDirectFactoryOrderPermission(db, session);

    return res.json({
      success: true,
      canPlaceCustomOrder: canCustom,
      canPlaceDirectFactoryOrder: canDirect,
      canViewAccountingData: hasOrderAccountingDataPermission(db, session),
      role: session.role,
      id: session.id,
      name: session.name
    });
  });

  router.get('/members', requireRoles('MAIN_ADMIN', 'ADMIN', 'SALES_HEAD'), (req: Request, res: Response) => {
    const db = ensureCrmDataInitialized(getDatabase());
    const safeMembers = (db.members || []).map(({ passwordHash: _, plainPassword: __, encryptedPassword: ___, resetOtp: ____, ...m }: any) => ({ ...m }));
    const viewerRole = String((req as any).user?.role || '').toUpperCase();
    const safeParties = ['MAIN_ADMIN', 'ADMIN'].includes(viewerRole)
      ? (((db as any).mountingPcbParties || []) as any[]).map(mountingPcbPartyAdminMember)
      : [];
    return res.json([...safeMembers, ...safeParties]);
  });

  // Dedicated Server-Authorized Password Reveal for Staff Member (MAIN_ADMIN / ADMIN Only)
  router.get('/members/:id/reveal-password', requireRoles('MAIN_ADMIN', 'ADMIN'), (req: Request, res: Response) => {
    const db = ensureCrmDataInitialized(getDatabase());
    const { id } = req.params;
    const authUser = (req as any).user;

    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');

    const party = (((db as any).mountingPcbParties || []) as any[]).find(record => record.id === id || normalizeMobileDigits(record.memberId || record.phone) === normalizeMobileDigits(id));
    if (party) {
      const password = decryptPasswordForReveal(party.encryptedPassword);
      const available = Boolean(password && verifyPassword(password, party.passwordHash));
      logAudit(db, authUser?.name || 'Administrator', 'super_admin', 'SECURITY_AUDIT', `Admin revealed PCB job-work party password for ${party.name} (Available: ${available})`, getClientIp(req));
      saveDatabase(db);
      return res.json({ success: true, isAvailable: available, password: available ? password : undefined, message: available ? 'Password available.' : 'Password cannot be recovered; reset it to set a new one.', version: party.passwordVersion || 1, updatedAt: party.passwordUpdatedAt || party.createdAt });
    }

    const result = getRevealedPassword(db, { id });

    logAudit(
      db,
      authUser?.name || 'Administrator',
      'super_admin',
      'SECURITY_AUDIT',
      `Admin revealed password for member ${id} (Available: ${result.isAvailable})`,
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

  // Dedicated Canonical Password Reveal for Any Account (MAIN_ADMIN / ADMIN Only)
  router.get('/admin/reveal-credential', requireRoles('MAIN_ADMIN', 'ADMIN'), (req: Request, res: Response) => {
    const db = ensureCrmDataInitialized(getDatabase());
    const { id, role, memberId, email, mobile } = req.query;
    const authUser = (req as any).user;

    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');

    const result = getRevealedPassword(db, {
      id: id ? String(id).trim() : undefined,
      role: role ? String(role).trim() : undefined,
      memberId: memberId ? String(memberId).trim() : undefined,
      email: email ? String(email).trim() : undefined,
      mobile: mobile ? String(mobile).trim() : undefined
    });

    logAudit(
      db,
      authUser?.name || 'Administrator',
      'super_admin',
      'SECURITY_AUDIT',
      `Admin revealed credential for account ${id || memberId || email || 'unknown'} (Available: ${result.isAvailable})`,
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

  router.post('/members', requireRoles('MAIN_ADMIN', 'ADMIN'), (req: Request, res: Response) => {
    const db = ensureCrmDataInitialized(getDatabase());
    const { 
      memberId, name, role, mobile, email, department, password, photoUrl, avatarUrl, 
      monthlyTarget, monthlyVisitTarget, monthlyInquiryTarget, monthlyOrderTarget, monthlyAmountTarget,
      canPlaceDirectFactoryOrder, canPlaceCustomOrder, canViewOrderHistoryTimeline, canViewAccountingData, canEditOrders
    } = req.body;

    if (String(role || '').toUpperCase() === 'PCB_JOB_WORK_PARTY') {
      const partyName = String(req.body?.partyName || name || '').trim();
      const rawPhone = String(mobile || '').trim();
      const cleanPartyMobile = normalizeMobileDigits(rawPhone);
      const personName = String(req.body?.personName || '').trim();
      const address = String(req.body?.address || '').trim();
      const photo = String(photoUrl || avatarUrl || '').trim();
      const credentialPassword = String(password || '').trim() || cleanPartyMobile;
      if (!partyName) return res.status(400).json({ error: 'Party name is required.' });
      if (rawPhone.replace(/\D/g, '').length !== 10 || cleanPartyMobile.length !== 10) return res.status(400).json({ error: 'Enter a valid 10-digit mobile number. It is also the login ID.' });
      if (credentialPassword.length < 6 || credentialPassword.length > 100) return res.status(400).json({ error: 'Password must be between 6 and 100 characters.' });
      if (!Array.isArray((db as any).mountingPcbParties)) (db as any).mountingPcbParties = [];
      if ((db as any).mountingPcbParties.some((p: any) => String(p.name || '').trim().toLowerCase() === partyName.toLowerCase())) return res.status(409).json({ error: 'A PCB job-work party with this name already exists.' });
      const mobileUsed = (db.members || []).some((m: any) => String(m.role).toUpperCase() !== 'PCB_JOB_WORK_PARTY' && normalizeMobileDigits(m.mobile || m.memberId) === cleanPartyMobile) ||
        (db.salesReps || []).some((r: any) => normalizeMobileDigits(r.mobile) === cleanPartyMobile) ||
        (db.customers || []).some((c: any) => normalizeMobileDigits(c.mobile) === cleanPartyMobile) ||
        (db as any).mountingPcbParties.some((p: any) => normalizeMobileDigits(p.phone || p.mobile || p.memberId) === cleanPartyMobile);
      if (mobileUsed) return res.status(409).json({ error: 'This mobile number is already used by another login account.' });
      const now = new Date().toISOString();
      const party = { id: 'mparty-' + Date.now().toString(36) + '-' + crypto.randomBytes(3).toString('hex'), name: partyName, personName, phone: cleanPartyMobile, memberId: cleanPartyMobile, address, photoUrl: photo, passwordHash: hashPassword(credentialPassword), encryptedPassword: encryptPasswordForReveal(credentialPassword), passwordVersion: 1, passwordUpdatedAt: now, active: true, createdAt: now };
      (db as any).mountingPcbParties.push(party);
      logAudit(db, 'Administrator', 'super_admin', 'ADMIN_ACTION', `Created PCB job-work party: ${partyName} (${cleanPartyMobile})`, getClientIp(req));
      saveDatabase(db);
      return res.status(201).json({ success: true, member: mountingPcbPartyAdminMember(party), credentialPassword });
    }

    if (!memberId || !name || !role || !password) {
      return res.status(400).json({ error: 'Member ID, Name, Role, and Password are required.' });
    }

    const cleanMobile = normalizeMobileDigits(mobile);
    if (role !== 'MAIN_ADMIN' && cleanMobile.length !== 10) {
      return res.status(400).json({ error: 'A valid 10-digit registered mobile number is required for staff account creation.' });
    }

    const cleanMemberId = String(memberId || '').trim();
    const effectiveMemberId = role === 'MAIN_ADMIN' ? (cleanMemberId || 'admin') : cleanMobile;

    const existingPcbPartyMobile = role !== 'MAIN_ADMIN' && (((db as any).mountingPcbParties || []) as any[]).some(party => normalizeMobileDigits(party.phone || party.mobile || party.memberId) === cleanMobile);
    if (existingPcbPartyMobile || db.members.some(m => m.memberId.toLowerCase() === effectiveMemberId.toLowerCase() || (m.role !== 'MAIN_ADMIN' && normalizeMobileDigits(m.mobile) === cleanMobile))) {
      return res.status(400).json({ error: 'A member with this registered Mobile / Login ID already exists.' });
    }

    const isSalesRole = role === 'SALES_REPRESENTATIVE' || role === 'SALES_HEAD';
    const targetVal = isSalesRole ? (Number(monthlyTarget) || 30) : 0;
    const visitVal = isSalesRole ? (Number(monthlyVisitTarget) || 0) : 0;
    const inquiryVal = isSalesRole ? (Number(monthlyInquiryTarget) || 50) : 0;
    const orderVal = isSalesRole ? (Number(monthlyOrderTarget) || 20) : 0;
    const amountVal = isSalesRole ? (Number(monthlyAmountTarget) || 500000) : 0;

    const defaultHistoryAccess = role === 'MAIN_ADMIN' || role === 'ADMIN';
    const rawPassword = String(password).trim();
    const newHash = hashPassword(rawPassword);
    const encryptedPass = encryptPasswordForReveal(rawPassword);
    const nowIso = new Date().toISOString();

    const newMember: any = {
      id: `member-${Date.now()}`,
      memberId: effectiveMemberId,
      name: String(name).trim(),
      role: role as MemberRole,
      mobile: role === 'MAIN_ADMIN' ? String(mobile || '').replace(/[^0-9]/g, '') : cleanMobile,
      email: email ? String(email).trim() : undefined,
      department: department ? String(department).trim() : undefined,
      status: 'active',
      passwordHash: newHash,
      encryptedPassword: encryptedPass,
      passwordVersion: 1,
      passwordUpdatedAt: nowIso,
      photoUrl: photoUrl ? String(photoUrl).trim() : undefined,
      avatarUrl: avatarUrl ? String(avatarUrl).trim() : undefined,
      canPlaceDirectFactoryOrder: Boolean(canPlaceDirectFactoryOrder),
      canPlaceCustomOrder: Boolean(canPlaceCustomOrder),
      canViewOrderHistoryTimeline: canViewOrderHistoryTimeline !== undefined ? Boolean(canViewOrderHistoryTimeline) : defaultHistoryAccess,
      canViewAccountingData: Boolean(canViewAccountingData),
      canEditOrders: Boolean(canEditOrders),
      createdAt: nowIso,
      monthlyTarget: targetVal,
      monthlyVisitTarget: visitVal,
      monthlyInquiryTarget: inquiryVal,
      monthlyOrderTarget: orderVal,
      monthlyAmountTarget: amountVal
    };

    db.members.push(newMember);

    // Sales Representatives and Sales Heads share the sales identity/profile record.
    if (isSalesRole) {
      if (!db.salesReps) db.salesReps = [];
      const existingRep = db.salesReps.find(r => normalizeMobile(r.mobile) === cleanMobile || r.id === newMember.id.replace('member-', ''));
      if (!existingRep) {
        const cleanWhatsApp = cleanMobile.startsWith('91') ? cleanMobile : `91${cleanMobile}`;
        const newRep = {
          id: newMember.id.replace('member-', ''),
          role,
          name: newMember.name,
          employeeId: cleanMobile,
          mobile: cleanMobile,
          whatsappNumber: cleanWhatsApp,
          email: newMember.email || `${cleanMobile}@lactoenterprise.com`,
          city: 'Surat',
          status: 'active',
          passwordHash: newHash,
          encryptedPassword: encryptedPass,
          passwordVersion: 1,
          passwordUpdatedAt: nowIso,
          monthlyTarget: targetVal,
          monthlyVisitTarget: visitVal,
          monthlyInquiryTarget: inquiryVal,
          monthlyOrderTarget: orderVal,
          monthlyAmountTarget: amountVal,
          photoUrl: newMember.photoUrl,
          avatarUrl: newMember.avatarUrl,
          canPlaceDirectFactoryOrder: newMember.canPlaceDirectFactoryOrder,
          canPlaceCustomOrder: newMember.canPlaceCustomOrder,
          canViewOrderHistoryTimeline: newMember.canViewOrderHistoryTimeline,
          canViewAccountingData: newMember.canViewAccountingData,
          createdAt: nowIso
        };
        db.salesReps.push(newRep as any);
      }
    }

    logAudit(db, 'Super Admin', 'super_admin', 'ADMIN_ACTION', `Created Member: ${newMember.name} (${newMember.role})`, getClientIp(req));
    saveDatabase(db);

    const { passwordHash: _, plainPassword: __, encryptedPassword: ___, ...safeMember } = newMember;
    return res.status(201).json({ success: true, member: safeMember });
  });

  router.put('/members/:id/status', requireRoles('MAIN_ADMIN', 'ADMIN'), async (req: Request, res: Response) => {
    const db = ensureCrmDataInitialized(getDatabase());
    const { id } = req.params;
    const { status } = req.body;

    const party = (((db as any).mountingPcbParties || []) as any[]).find(record => record.id === id || normalizeMobileDigits(record.memberId || record.phone) === normalizeMobileDigits(id));
    if (party) {
      party.active = status !== 'inactive';
      if (!party.active) await revokeMatchingSessions(session => String(session.role || '').toUpperCase() === 'PCB_JOB_WORK_PARTY' && (session.userId === party.id || normalizeMobileDigits(session.identifier) === normalizeMobileDigits(party.phone)));
      saveDatabase(db);
      return res.json({ success: true, member: mountingPcbPartyAdminMember(party) });
    }
    const member = (db.members || []).find(m => m.id === id || m.memberId === id);
    if (!member) {
      return res.status(404).json({ error: 'Member not found.' });
    }

    if (member.role === 'MAIN_ADMIN' || member.memberId === 'admin') {
      member.status = 'active';
      saveDatabase(db);
      return res.json({ success: true, member });
    }

    const newStatus = status === 'inactive' ? 'inactive' : 'active';
    member.status = newStatus;

    // Synchronize to db.salesReps if this member is or is linked to a sales representative
    const matchingRep = (db.salesReps || []).find(r =>
      r.id === member.id || 
      r.id === member.id.replace('member-', '') || 
      (r.mobile && normalizeMobile(r.mobile) === normalizeMobile(member.mobile)) ||
      (r.email && member.email && r.email.toLowerCase() === member.email.toLowerCase())
    );
    if (matchingRep) {
      matchingRep.status = newStatus;
    }

    // If deactivated, invalidate all active sessions immediately for this user across all devices
    if (newStatus === 'inactive') {
      await revokeMatchingSessions(session => Boolean(
          session.userId === member.id || 
          session.userId === member.memberId ||
          (matchingRep && (session.userId === matchingRep.id || session.userId === `member-${matchingRep.id}`))
        ));
    }

    logAudit(db, 'Super Admin', 'super_admin', 'ADMIN_ACTION', `Member ${member.name} status updated to ${member.status}`, getClientIp(req));
    saveDatabase(db);

    return res.json({ success: true, member });
  });

  router.put('/members/bulk-status', async (req: Request, res: Response) => {
    const db = ensureCrmDataInitialized(getDatabase());
    const { status } = req.body;
    const targetStatus = status === 'inactive' ? 'inactive' : 'active';

    if (!db.members) db.members = [];
    db.members.forEach((m: any) => {
      const role = String(m.role || '').toUpperCase();
      if (!['MAIN_ADMIN', 'ADMIN', 'CUSTOMER'].includes(role) && m.memberId !== 'admin') {
        m.status = targetStatus;
      } else {
        m.status = 'active';
      }
    });
    (db.salesReps || []).forEach((rep: any) => { rep.status = targetStatus; });
    (db as any).mountingPcbParties = (db as any).mountingPcbParties || [];
    (db as any).mountingPcbParties.forEach((party: any) => { party.active = targetStatus === 'active'; });

    if (targetStatus === 'inactive') {
      // Clear all active sessions except admin
      await revokeMatchingSessions(session => Boolean(session.role !== 'MAIN_ADMIN' && session.role !== 'admin' && session.userId !== 'admin' && session.userId !== 'member-admin-1'));
    }

    logAudit(db, 'Super Admin', 'super_admin', 'ADMIN_ACTION', `All staff members bulk status updated to ${targetStatus}`, getClientIp(req));
    saveDatabase(db);
    const safeMembers = db.members.map(({ passwordHash: _, plainPassword: __, ...m }: any) => m);
    return res.json({ success: true, members: safeMembers });
  });

  // ==========================================
  // NOTIFICATIONS SYSTEM & 72-HOUR CLEANUP
  // ==========================================
  router.get('/notifications', async (req: Request, res: Response) => {
    const retentionCutoff = Date.now() - (72 * 60 * 60 * 1000);
    const isWithinRetention = (value: any) => {
      const raw = value?.createdAt ?? value?.created_at ?? value?.timestamp ?? value?.date;
      if (raw == null || raw === '') return false;
      const time = typeof raw === 'number' ? raw : Date.parse(String(raw));
      return Number.isFinite(time) && time >= retentionCutoff;
    };
    const db = ensureCrmDataInitialized(getDatabase());
    const user = (req as any).user;
    if (!user?.userId) return res.status(401).json({ error: 'Authentication required.' });
    const role = String(user.role || '').toUpperCase();
    const userId = String(user.userId);
    const limit = Math.max(1, Math.min(100, Number(req.query.limit) || 100));
    const offset = Math.max(0, Math.floor(Number(req.query.offset) || 0));
    const encodeCursor = (value: { createdAt: string | null; id: string } | null) =>
      value ? Buffer.from(JSON.stringify(value), 'utf8').toString('base64url') : '';
    let cursor: { createdAt: string | null; id: string } | null = null;
    if (req.query.cursor) {
      try {
        const parsed = JSON.parse(Buffer.from(String(req.query.cursor), 'base64url').toString('utf8'));
        if (!parsed || typeof parsed.id !== 'string' || !(parsed.createdAt === null || typeof parsed.createdAt === 'string')) {
          return res.status(400).json({ error: 'Invalid notification cursor.' });
        }
        cursor = { createdAt: parsed.createdAt, id: parsed.id };
      } catch {
        return res.status(400).json({ error: 'Invalid notification cursor.' });
      }
    }

    const cancellationCandidatesSql = await loadCancellationNotificationCandidates(userId, role);
    const cancellationCandidates = cancellationCandidatesSql || (db.notifications || []).filter((n: any) =>
      n?.type === 'cancellation' && !n?.requestId && isWithinRetention(n) &&
      (!n.recipientId || String(n.recipientId) === userId) &&
      (!n.recipientRole || String(n.recipientRole).toUpperCase() === 'ALL' || String(n.recipientRole).toUpperCase() === role)
    );
    const excludedCancellationIds: string[] = [];
    for (const n of cancellationCandidates) {
      let visible = !['MAIN_ADMIN', 'ADMIN', 'SUPER_ADMIN', 'CUSTOMER'].includes(role);
      if (visible) {
        const cancelledOrder = (db.orders || []).find(order =>
          String(order.masterOrderId || order.id) === String(n.masterOrderId || '') &&
          (String(order.orderStatus || '').toLowerCase() === 'cancelled' || String(order.cancellationStatus || '').toUpperCase() === 'APPROVED')
        );
        if (cancelledOrder) {
          const alert = (db.settings?.dashboardAlerts || []).find((item: any) =>
            item?.eventType === 'ORDER_CANCELLED' && String(item.orderId || item.masterOrderId) === String(n.masterOrderId)
          );
          visible = Boolean(alert && Array.isArray(alert.recipientIds) && alert.recipientIds.includes(userId));
        }
      }
      if (!visible && n.id) excludedCancellationIds.push(String(n.id));
    }
    const sqlPage = await loadNotificationPageForUser(userId, role, limit, cursor, offset, excludedCancellationIds);
    let notifs = [...(sqlPage?.records || db.notifications || [])].filter((n: any) => {
      const roleAllowed = !n.recipientRole || String(n.recipientRole).toUpperCase() === 'ALL' || String(n.recipientRole).toUpperCase() === role;
      const userAllowed = !n.recipientId || String(n.recipientId) === userId;
      if (!roleAllowed || !userAllowed || !isWithinRetention(n)) return false;
      // Completed-order cancellation alerts are scoped to their assigned departments.
      if (n.type === 'cancellation' && !n.requestId) {
        if (['MAIN_ADMIN', 'ADMIN', 'SUPER_ADMIN', 'CUSTOMER'].includes(role)) return false;
        const cancelledOrder = (db.orders || []).find(order =>
          String(order.masterOrderId || order.id) === String(n.masterOrderId || '') &&
          (String(order.orderStatus || '').toLowerCase() === 'cancelled' || String(order.cancellationStatus || '').toUpperCase() === 'APPROVED')
        );
        if (cancelledOrder) {
          const alert = (db.settings?.dashboardAlerts || []).find((item: any) => item?.eventType === 'ORDER_CANCELLED' && String(item.orderId || item.masterOrderId) === String(n.masterOrderId));
          if (!alert || !Array.isArray(alert.recipientIds) || !alert.recipientIds.includes(userId)) return false;
        }
      }
      return true;
    });
    notifs.sort((a: any, b: any) =>
      (new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime()) ||
      String(b.id || '').localeCompare(String(a.id || ''))
    );
    const unreadCount = sqlPage
      ? sqlPage.unreadCount
      : notifs.filter((n: any) => Array.isArray(n.readBy) ? !n.readBy.map(String).includes(userId) : !Boolean(n.read)).length;

    let hasMore = Boolean(sqlPage?.hasMore);
    let pageRows: any[];
    let nextCursor = sqlPage?.nextCursor || null;
    if (sqlPage) {
      pageRows = notifs.slice(0, limit);
    } else {
      if (cursor) {
        const cursorTime = cursor.createdAt ? Date.parse(cursor.createdAt) : Number.NEGATIVE_INFINITY;
        notifs = notifs.filter((n: any) => {
          const time = Date.parse(String(n.createdAt || ''));
          const normalizedTime = Number.isFinite(time) ? time : Number.NEGATIVE_INFINITY;
          return normalizedTime < cursorTime ||
            (normalizedTime === cursorTime && String(n.id || '').localeCompare(cursor.id) < 0);
        });
      }
      hasMore = notifs.length > limit + (cursor ? 0 : offset);
      pageRows = notifs.slice(cursor ? 0 : offset, (cursor ? 0 : offset) + limit);
      const last = pageRows[pageRows.length - 1];
      nextCursor = hasMore && last
        ? { createdAt: last.createdAt ? new Date(last.createdAt).toISOString() : null, id: String(last.id || '') }
        : null;
    }
    res.setHeader('X-Notification-Unread-Count', String(unreadCount));
    res.setHeader('X-Notification-Has-More', String(hasMore));
    res.setHeader('X-Notification-Next-Cursor', encodeCursor(nextCursor));
    return res.json(pageRows.map((n: any) => {
      const eventId = getNotificationAlertEventId(n);
      const acknowledgedByLedger = eventId && hasDashboardAlertAcknowledgement(db.settings, eventId, userId);
      return {
        ...n,
        read: Array.isArray(n.readBy) ? n.readBy.map(String).includes(userId) : Boolean(n.read),
        acknowledged: Boolean(acknowledgedByLedger ||
          (String(n.recipientId || '') === userId && n.acknowledged === true) ||
          (Array.isArray(n.acknowledgedBy) && n.acknowledgedBy.map(String).includes(userId)))
      };
    }));
  });

  // VAPID Public Key & Push Subscriptions
  router.get('/push/vapid-public-key', (req: Request, res: Response) => {
    const db = ensureCrmDataInitialized(getDatabase());
    if (!db.settings) db.settings = {} as any;
    if (!db.settings.vapidKeys || !db.settings.vapidKeys.publicKey || !db.settings.vapidKeys.privateKey) {
      if (process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY) {
        db.settings.vapidKeys = {
          publicKey: process.env.VAPID_PUBLIC_KEY,
          privateKey: process.env.VAPID_PRIVATE_KEY
        };
      } else {
        db.settings.vapidKeys = webpush.generateVAPIDKeys();
      }
      saveDatabase(db);
    }
    return res.json({ publicKey: db.settings.vapidKeys.publicKey });
  });

  router.post('/push/subscribe', (req: Request, res: Response) => {
    const user = (req as any).user;
    if (!user?.userId) return res.status(401).json({ error: 'Authentication required.' });
    const { subscription } = req.body;
    if (!subscription || !subscription.endpoint) return res.status(400).json({ error: 'Invalid subscription.' });
    const db = ensureCrmDataInitialized(getDatabase());
    if (!db.pushSubscriptions) db.pushSubscriptions = [];
    db.pushSubscriptions = db.pushSubscriptions.filter((sub: any) => sub.subscription?.endpoint !== subscription.endpoint);
    db.pushSubscriptions.push({
      id: `sub_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      userId: String(user.userId),
      role: String(user.role || '').toUpperCase(),
      subscription,
      createdAt: new Date().toISOString()
    });
    saveDatabase(db);
    return res.json({ success: true, message: 'Push subscription registered.' });
  });

  router.post('/push/unsubscribe', (req: Request, res: Response) => {
    const user = (req as any).user;
    if (!user?.userId) return res.status(401).json({ error: 'Authentication required.' });
    const { endpoint } = req.body;
    const db = ensureCrmDataInitialized(getDatabase());
    if (db.pushSubscriptions && endpoint) {
      db.pushSubscriptions = db.pushSubscriptions.filter((sub: any) => sub.subscription?.endpoint !== endpoint);
      saveDatabase(db);
    }
    return res.json({ success: true });
  });

  router.post('/push/test-notification', (req: Request, res: Response) => {
    const user = (req as any).user;
    if (!user?.userId) return res.status(401).json({ error: 'Authentication required.' });
    const db = ensureCrmDataInitialized(getDatabase());
    addUserNotification(db, String(user.userId), user.role || 'ALL', 'Test Push Notification', 'Android & Web Push notification test passed successfully!', {
      type: 'system',
      targetDepartment: 'ALL'
    });
    return res.json({ success: true, message: 'Test push notification sent successfully.' });
  });

  // Batch Mark Notifications as Read by Context / Section
  router.post('/notifications/mark-read-by-context', async (req: Request, res: Response) => {
    const user = (req as any).user;
    const userId = String(user?.userId || user?.id || '');
    const role = String(user?.role || '').toUpperCase();
    if (!userId) return res.status(401).json({ error: 'Authentication required.' });
    const { orderId, enquiryId, targetDepartment, targetStage } = req.body || {};
    const hasCriteria = Boolean(orderId || enquiryId || targetDepartment || targetStage);
    if (!hasCriteria) return res.status(400).json({ error: 'At least one notification context is required.' });
    const notificationDb = ensureCrmDataInitialized(getDatabase());
    const useNotificationSql = isSnapshotDomainCutoverEnabled();
    const records = useNotificationSql
      ? await loadNotificationsForUser(userId, role)
      : (notificationDb.notifications || []).filter((notif: any) =>
          (!notif.recipientId || String(notif.recipientId) === userId) &&
          (!notif.recipientRole || String(notif.recipientRole).toUpperCase() === 'ALL' || String(notif.recipientRole).toUpperCase() === role)
        );
    if (!records) return res.status(503).json({ error: 'Notification storage is not ready for targeted updates.' });
    const ids = records.filter((notif: any) =>
      (orderId && (String(notif.masterOrderId || '') === String(orderId) || String(notif.orderId || '') === String(orderId))) ||
      (enquiryId && String(notif.enquiryId || '') === String(enquiryId)) ||
      (targetDepartment && String(notif.targetDepartment || '') === String(targetDepartment)) ||
      (targetStage && String(notif.targetStage || '') === String(targetStage))
    ).filter((notif: any) => !Array.isArray(notif.readBy) || !notif.readBy.map(String).includes(userId))
      .map((notif: any) => String(notif.id || '')).filter(Boolean);
    let markedCount: number;
    if (useNotificationSql) {
      const updated = await updateNotificationsReadStateInSql(ids, userId, role);
      if (updated === null) return res.status(503).json({ error: 'Notification storage is not ready for targeted updates.' });
      markedCount = updated;
    } else {
      const selected = new Set(ids);
      markedCount = 0;
      for (const notification of notificationDb.notifications || []) {
        if (!selected.has(String(notification.id || ''))) continue;
        const readBy = Array.isArray(notification.readBy) ? notification.readBy : (notification.readBy = []);
        if (!readBy.map(String).includes(userId)) {
          readBy.push(userId);
          markedCount++;
        }
      }
      if (markedCount) saveDatabase(notificationDb);
    }
    return res.json({ success: true, markedCount });
  });

  router.post('/notifications/mark-read-by-category', async (req: Request, res: Response) => {
    const user = (req as any).user;
    const userId = String(user?.userId || user?.id || '');
    const role = String(user?.role || '').toUpperCase();
    const category = String(req.body?.category || '');
    const allowedCategories = new Set([
      'orders', 'inquiries', 'inquiry_pi', 'order_pi', 'stock_jv', 'billing', 'factory_orders',
      'production_orders', 'production_material', 'production_qc', 'store_orders', 'store_issued',
      'factory_running', 'dispatch'
    ]);
    if (!userId) return res.status(401).json({ error: 'Authentication required.' });
    if (!allowedCategories.has(category)) return res.status(400).json({ error: 'Invalid notification category.' });
    const notificationDb = ensureCrmDataInitialized(getDatabase());
    const useNotificationSql = isSnapshotDomainCutoverEnabled();
    const records = useNotificationSql
      ? await loadNotificationsForUser(userId, role)
      : (notificationDb.notifications || []).filter((notif: any) =>
          (!notif.recipientId || String(notif.recipientId) === userId) &&
          (!notif.recipientRole || String(notif.recipientRole).toUpperCase() === 'ALL' || String(notif.recipientRole).toUpperCase() === role)
        );
    if (!records) return res.status(503).json({ error: 'Notification storage is not ready for targeted updates.' });
    const matchesCategory = (notif: any): boolean => {
      const type = String(notif.type || '').toLowerCase();
      const title = String(notif.title || '').toLowerCase();
      const hasOrder = Boolean(notif.masterOrderId || notif.orderId);
      const hasEnquiry = Boolean(notif.enquiryId);
      switch (category) {
        case 'inquiry_pi': return role === 'ACCOUNTING' && type === 'pi' && hasEnquiry;
        case 'order_pi': return role === 'ACCOUNTING' && type === 'pi' && hasOrder;
        case 'stock_jv': return role === 'ACCOUNTING' && type === 'billing' && /stock\s*(journal|jv)|journal pending/.test(title);
        case 'billing': return role === 'ACCOUNTING' && type === 'billing' && !/stock\s*(journal|jv)|journal pending/.test(title);
        case 'inquiries': return hasEnquiry && (type === 'order' || type === 'pi');
        case 'orders': return hasOrder && (type === 'order' || type === 'modification' || type === 'cancellation');
        case 'production_qc': return role === 'PRODUCTION_TEAM' && (/qc|quality/.test(String(notif.targetStage || '').toLowerCase()) || /qc|quality/.test(title));
        case 'production_material': return role === 'PRODUCTION_TEAM' && (/material\s*(request|issue|issued)|stock check|ready stock/.test(title) || ['material_requested', 'material_issued'].includes(String(notif.targetStage || '').toLowerCase()));
        case 'production_orders': return (role === 'PRODUCTION_TEAM' && !/qc|quality/.test(title) && !/material\s*(request|issue|issued)|stock check|ready stock/.test(title) && (type === 'order' || type === 'factory')) || (role === 'FACTORY_MANAGER' && String(notif.targetDivision || '').toLowerCase().includes('production'));
        case 'store_issued': return role === 'STORE_KEEPER_WAREHOUSE' && (/issued|issue/.test(title) || String(notif.targetStage || '').toLowerCase() === 'material_issued');
        case 'store_orders': return role === 'STORE_KEEPER_WAREHOUSE' && (type === 'order' || type === 'factory') && !/issued|issue/.test(title);
        case 'factory_orders': return role === 'FACTORY_MANAGER' && type === 'order' && !/dispatch|delivery/.test(title);
        case 'factory_running': return role === 'FACTORY_MANAGER' && type === 'factory';
        case 'dispatch': return role === 'FACTORY_MANAGER' && /dispatch|delivery/.test(title);
        default: return false;
      }
    };
    const ids = records.filter(matchesCategory)
      .filter((notif: any) => !Array.isArray(notif.readBy) || !notif.readBy.map(String).includes(userId))
      .map((notif: any) => String(notif.id || '')).filter(Boolean);
    let markedCount: number;
    if (useNotificationSql) {
      const updated = await updateNotificationsReadStateInSql(ids, userId, role);
      if (updated === null) return res.status(503).json({ error: 'Notification storage is not ready for targeted updates.' });
      markedCount = updated;
    } else {
      const selected = new Set(ids);
      markedCount = 0;
      for (const notification of notificationDb.notifications || []) {
        if (!selected.has(String(notification.id || ''))) continue;
        const readBy = Array.isArray(notification.readBy) ? notification.readBy : (notification.readBy = []);
        if (!readBy.map(String).includes(userId)) {
          readBy.push(userId);
          markedCount++;
        }
      }
      if (markedCount) saveDatabase(notificationDb);
    }
    return res.json({ success: true, markedCount, category });
  });

  // Admin Read-Only Active Sessions Monitor
  router.get('/admin/active-sessions', async (req: Request, res: Response) => {
    const authUser = (req as any).user;
    if (!authUser || String(authUser.role || '').trim().toUpperCase() !== 'MAIN_ADMIN') {
      return res.status(403).json({ error: 'Access denied. Main Administrator privilege required.' });
    }
    const db = ensureCrmDataInitialized(getDatabase());
    const sessionsList: any[] = [];
    const allSessions = await listSessions();
    const explicitDevicesBySignature = new Map<string, Set<string>>();
    const deviceSignature = (session: any) => `${String(session.userAgent || '').trim().toLowerCase().replace(/\s+/g, ' ')}|${String(session.ipAddress || '').trim()}`;

    for (const session of allSessions) {
      const deviceId = String((session as any).deviceId || '').trim();
      if (!deviceId) continue;
      const signature = deviceSignature(session);
      const deviceIds = explicitDevicesBySignature.get(signature) || new Set<string>();
      deviceIds.add(deviceId);
      explicitDevicesBySignature.set(signature, deviceIds);
    }

    const accountMap = new Map<string, {
      userId: string;
      role: string;
      name: string;
      identifier: string;
      deviceIds: Set<string>;
      earliestCreated: number;
      latestCreated: number;
      ipAddresses: Set<string>;
      userAgents: Set<string>;
    }>();

    for (const session of allSessions) {
      const key = `${session.role}:${session.userId}`;
      const signature = deviceSignature(session);
      const explicitId = String((session as any).deviceId || '').trim();
      const knownDeviceIds = explicitDevicesBySignature.get(signature);
      const deviceKey = explicitId
        ? `device:${explicitId}`
        : knownDeviceIds?.size === 1
          ? `device:${Array.from(knownDeviceIds)[0]}`
          : `legacy:${signature || 'unknown'}`;
      const existing = accountMap.get(key);
      if (existing) {
        existing.deviceIds.add(deviceKey);
        existing.earliestCreated = Math.min(existing.earliestCreated, session.createdAt);
        existing.latestCreated = Math.max(existing.latestCreated, session.createdAt);
        if (session.ipAddress) existing.ipAddresses.add(session.ipAddress);
        if (session.userAgent) existing.userAgents.add(session.userAgent);
      } else {
        accountMap.set(key, {
          userId: session.userId,
          role: session.role,
          name: sessionDisplayName(db, session),
          identifier: session.identifier,
          deviceIds: new Set([deviceKey]),
          earliestCreated: session.createdAt,
          latestCreated: session.createdAt,
          ipAddresses: new Set(session.ipAddress ? [session.ipAddress] : []),
          userAgents: new Set(session.userAgent ? [session.userAgent] : [])
        });
      }

      sessionsList.push({
        userId: session.userId,
        role: session.role,
        name: sessionDisplayName(db, session),
        identifier: session.identifier,
        createdAt: session.createdAt,
        ipAddress: session.ipAddress || '127.0.0.1',
        userAgent: session.userAgent || 'Web Browser'
      });
    }

    const accounts = Array.from(accountMap.values()).map(acc => ({
      userId: acc.userId,
      role: acc.role,
      name: acc.name,
      identifier: acc.identifier,
      sessionCount: acc.deviceIds.size,
      createdAt: new Date(acc.earliestCreated).toISOString(),
      ipAddresses: Array.from(acc.ipAddresses),
      userAgents: Array.from(acc
.userAgents)
    }));

    return res.json({
      success: true,
      totalActiveSessions: Array.from(accountMap.values()).reduce((total, account) => total + account.deviceIds.size, 0),
      totalAccounts: accounts.length,
      accounts,
      sessions: sessionsList
    });
  });

  router.post('/notifications/:id/read', async (req: Request, res: Response) => {
    const user = (req as any).user;
    if (!user?.userId) return res.status(401).json({ error: 'Authentication required.' });
    const userId = String(user.userId);
    const role = String(user.role || '').toUpperCase();
    const found = await loadNotificationForUserInSql(req.params.id, userId, role);
    if (!found) return res.status(503).json({ error: 'Notification storage is not ready for targeted updates.' });
    if (!found.record) return res.status(404).json({ error: 'Notification not found.' });
    const markedCount = await updateNotificationsReadStateInSql([String(found.record.id)], userId, role);
    if (markedCount === null) return res.status(503).json({ error: 'Notification storage is not ready for targeted updates.' });
    return res.json({ success: true, markedCount });
  });

  router.post('/notifications/:id/acknowledge', async (req: Request, res: Response) => {
    const user = (req as any).user;
    if (!user?.userId) return res.status(401).json({ error: 'Authentication required.' });
    const userId = String(user.userId);
    const role = String(user.role || '').toUpperCase();
    const found = await loadNotificationForUserInSql(req.params.id, userId, role);
    if (!found) return res.status(503).json({ error: 'Notification storage is not ready for targeted updates.' });
    if (!found.record) return res.status(404).json({ error: 'Notification not found.' });
    const markedCount = await updateNotificationsReadStateInSql([String(found.record.id)], userId, role, true);
    if (markedCount === null) return res.status(503).json({ error: 'Notification storage is not ready for targeted updates.' });
    return res.json({ success: true, markedCount });
  });

  // Document & Photo Upload endpoints
  router.post('/upload/factory-photo', (req: Request, res: Response) => {
    const { photoData, stage } = req.body;
    if (!photoData) {
      return res.status(400).json({ error: 'No photo data provided.' });
    }
    if (!isValidStagePhotoUpload(photoData)) return res.status(422).json({ error: STAGE_PHOTO_ERROR });
    // Return the validated original JPEG.
    return res.json({
      success: true,
      photoUrl: photoData,
      stage: stage || 'SKD_HOUSING'
    });
  });

  router.post('/upload/document', (req: Request, res: Response) => {
    const { documentData, documentName } = req.body;
    if (!documentData) {
      return res.status(400).json({ error: 'No document data provided.' });
    }
    return res.json({
      success: true,
      documentUrl: documentData,
      documentName: documentName || 'Document.pdf'
    });
  });

  // ==========================================
  // ACCOUNTING CUSTOMER DIRECTORY & MANAGEMENT
  // ==========================================

  const accountingCustomerManager = requireRoles('ACCOUNTING', 'MAIN_ADMIN', 'ADMIN');

  router.get('/accounting/customer-directory', accountingCustomerManager, (req: Request, res: Response) => {
    const db = ensureCrmDataInitialized(getDatabase());
    const reps = (db.salesReps || [])
      .map((rep: any) => ({ rep, member: findMemberForSalesRep(db, rep) }))
      .filter(({ rep, member }: any) => rep.status === 'active' && member?.status !== 'inactive')
      .map(({ rep, member }: any) => ({
        id: String(rep.id),
        name: String(member?.name || rep.name || ''),
        mobile: String(member?.mobile || rep.mobile || ''),
        role: member?.role === 'SALES_HEAD' || rep.role === 'SALES_HEAD' ? 'SALES_HEAD' : 'SALES_REPRESENTATIVE'
      }));
    const customers = (db.customers || []).map((customer: any) => {
      const rep = (db.salesReps || []).find((candidate: any) => candidate.id === customer.assignedSalesRepId);
      const member = rep ? findMemberForSalesRep(db, rep) : null;
      const { passwordHash: _passwordHash, plainPassword: _plainPassword, resetOtp: _resetOtp, ...safeCustomer } = customer;
      return {
        ...safeCustomer,
        assignedSalesRepRole: member?.role === 'SALES_HEAD' || rep?.role === 'SALES_HEAD' ? 'SALES_HEAD' : 'SALES_REPRESENTATIVE'
      };
    });
    const accountTotals = {
      total: customers.length,
      active: customers.filter((customer: any) => customer.status !== 'inactive').length,
      reps: new Set(customers.map((customer: any) => customer.assignedSalesRepId).filter(Boolean)).size
    };
    const query = String(req.query.q || '').trim().toLowerCase();
    const filteredCustomers = query
      ? customers.filter((customer: any) => [
          customer.id, customer.fullName, customer.shopName, customer.mobile, customer.email,
          customer.address, customer.city, customer.businessType, customer.assignedSalesRepId
        ].join(' ').toLowerCase().includes(query))
      : customers;
    if (req.query.limit !== undefined || req.query.cursor !== undefined) {
      const pageSize = Math.max(1, Math.min(50, Number(req.query.limit) || 50));
      const rawCursor = Number(req.query.cursor || 0);
      const offset = Number.isFinite(rawCursor) && rawCursor > 0 ? Math.floor(rawCursor) : 0;
      const page = filteredCustomers.slice(offset, offset + pageSize);
      const hasMore = offset + pageSize < filteredCustomers.length;
      return res.json({ customers: page, salesReps: reps, totalMatches: filteredCustomers.length, accountTotals, hasMore, nextCursor: hasMore ? String(offset + pageSize) : null });
    }
    return res.json({ customers, salesReps: reps, accountTotals });
  });

  const saveAccountingCustomer = async (req: Request, res: Response, isNew: boolean) => {
    const db = ensureCrmDataInitialized(getDatabase());
    const body = req.body || {};
    const id = String(req.params.id || '');
    const customer = isNew ? null : (db.customers || []).find((entry: any) => entry.id === id);
    if (!isNew && !customer) return res.status(404).json({ error: 'Customer not found.' });

    const fullName = String(body.fullName ?? customer?.fullName ?? '').trim();
    const shopName = String(body.shopName ?? customer?.shopName ?? '').trim();
    const address = String(body.address ?? customer?.address ?? '').trim();
    const city = String(body.city ?? customer?.city ?? '').trim();
    const businessType = String(body.businessType ?? customer?.businessType ?? '').trim();
    const cleanMobile = normalizeMobile(body.mobile ?? customer?.mobile ?? '');
    const email = String(body.email ?? customer?.email ?? '').trim().toLowerCase();
    const salesRepId = String(body.salesRepId ?? customer?.assignedSalesRepId ?? '').trim();
    const salesRep = (db.salesReps || []).find((rep: any) => {
      if (rep.id !== salesRepId || rep.status !== 'active') return false;
      return findMemberForSalesRep(db, rep)?.status !== 'inactive';
    });
    const salesRepMember = salesRep ? findMemberForSalesRep(db, salesRep) : null;
    const salesRepRole = salesRepMember?.role === 'SALES_HEAD' || salesRep?.role === 'SALES_HEAD' ? 'SALES_HEAD' : 'SALES_REPRESENTATIVE';

    if (!shopName || !cleanMobile || !address || !city || !businessType) {
      return res.status(400).json({ error: 'Shop name, 10-digit mobile, address, city, business type, and Sales Representative are required.' });
    }
    if (cleanMobile.length !== 10) return res.status(400).json({ error: 'Please enter a valid 10-digit mobile number.' });
    if (!salesRep) return res.status(400).json({ error: 'Select an active Sales Representative or Sales Head.' });
    let validatedDeliveryAddresses: any[] | undefined;
    if (body.deliveryAddresses !== undefined) {
      if (!Array.isArray(body.deliveryAddresses)) {
        return res.status(400).json({ error: 'Additional delivery addresses must be a list.' });
      }
      validatedDeliveryAddresses = [];
      for (let index = 0; index < body.deliveryAddresses.length; index++) {
        const entry = body.deliveryAddresses[index] || {};
        const deliveryMobile = normalizeMobile(entry.mobile || '');
        const deliveryAddress = {
          id: String(entry.id || `delivery-${Date.now()}-${index}`).trim(),
          shopName: entry.useMainShopName === true ? shopName : String(entry.shopName || '').trim(),
          useMainShopName: entry.useMainShopName === true,
          contactPerson: String(entry.contactPerson || '').trim(),
          mobile: deliveryMobile,
          address: String(entry.address || '').trim(),
          area: String(entry.area || '').trim(),
          pincode: String(entry.pincode || '').replace(/[^0-9]/g, '').slice(0, 6),
          city: String(entry.city || '').trim(),
          state: String(entry.state || '').trim()
        };
        if (!deliveryAddress.shopName || !deliveryAddress.contactPerson || deliveryMobile.length !== 10 || !deliveryAddress.address || !deliveryAddress.city || !deliveryAddress.state) {
          return res.status(400).json({ error: `Complete all required fields for delivery address ${index + 1} and enter a valid 10-digit contact mobile.` });
        }
        validatedDeliveryAddresses.push(deliveryAddress);
      }
    }
    const currentDeliveryAddresses = validatedDeliveryAddresses ?? (customer?.deliveryAddresses || []);
    const requestedDefaultDeliveryAddressKey = String(body.defaultDeliveryAddressKey ?? customer?.defaultDeliveryAddressKey ?? 'main').trim();
    const validDefaultDeliveryAddressKey =
      requestedDefaultDeliveryAddressKey === 'main' ||
      currentDeliveryAddresses.some((entry: any) => `delivery:${String(entry.id || '').trim()}` === requestedDefaultDeliveryAddressKey);
    if (body.defaultDeliveryAddressKey !== undefined && !validDefaultDeliveryAddressKey) {
      return res.status(400).json({ error: 'Choose Main Address or one of the saved delivery addresses as the default.' });
    }
    const duplicate = (db.customers || []).find((entry: any) => entry.id !== customer?.id && normalizeMobile(entry.mobile) === cleanMobile);
    if (duplicate) return res.status(409).json({ error: `Mobile/login ID ${cleanMobile} is already used by ${duplicate.shopName}.` });

    const reportingHeadId = salesRepRole === 'SALES_HEAD' ? '' : String(salesRep.salesHeadId || '');
    const assignedSalesHead = reportingHeadId
      ? (db.members || []).find((member: any) => member.role === 'SALES_HEAD' && (member.id === reportingHeadId || member.id.replace(/^member-/, '') === reportingHeadId.replace(/^member-/, '')))
        || (db.salesReps || []).find((rep: any) => rep.id === reportingHeadId && (rep.role === 'SALES_HEAD' || findMemberForSalesRep(db, rep)?.role === 'SALES_HEAD'))
      : null;
    const password = String(body.password || '').trim();
    if (isNew && password.length < 8) return res.status(400).json({ error: 'Set a customer password with at least 8 characters.' });
    const saved: any = customer || {
      id: String(body.customId || '').trim().toUpperCase() || `CUST-${cleanMobile.slice(-4)}-${Math.floor(10 + Math.random() * 90)}`,
      username: cleanMobile,
      passwordHash: password ? hashPassword(password) : '',
      isVerified: true,
      status: 'active',
      createdAt: new Date().toISOString()
    };
    saved.fullName = fullName;
    saved.shopName = shopName;
    if (Array.isArray(saved.deliveryAddresses)) {
      saved.deliveryAddresses = saved.deliveryAddresses.map((entry: any) => entry?.useMainShopName
        ? { ...entry, shopName }
        : entry);
    }
    saved.mobile = cleanMobile;
    saved.username = cleanMobile;
    saved.email = email;
    saved.address = address;
    saved.area = String(body.area ?? customer?.area ?? '').trim();
    saved.city = city;
    saved.state = String(body.state ?? customer?.state ?? '').trim();
    saved.pincode = String(body.pincode ?? customer?.pincode ?? '').trim();
    saved.gstNumber = String(body.gstNumber ?? customer?.gstNumber ?? '').trim().toUpperCase();
    saved.businessType = businessType;
    if (validatedDeliveryAddresses !== undefined) saved.deliveryAddresses = validatedDeliveryAddresses;
    else if (isNew) saved.deliveryAddresses = [];
    saved.defaultDeliveryAddressKey = validDefaultDeliveryAddressKey ? requestedDefaultDeliveryAddressKey : 'main';
    saved.referenceId = salesRep.mobile;
    saved.assignedSalesRepId = salesRep.id;
    saved.assignedSalesRepName = salesRepMember?.name || salesRep.name;
    saved.assignedSalesRepRole = salesRepRole;
    saved.assignedSalesRepMobile = salesRepMember?.mobile || salesRep.mobile;
    saved.assignedSalesRepWhatsApp = String(salesRep.whatsappNumber || salesRepMember?.mobile || salesRep.mobile || '');
    saved.assignedSalesHeadId = assignedSalesHead ? String(assignedSalesHead.id) : '';
    saved.assignedSalesHeadName = assignedSalesHead ? String(assignedSalesHead.name || 'Sales Head') : '';
    if (body.photoUrl !== undefined) {
      saved.photoUrl = body.photoUrl ? String(body.photoUrl).trim() : undefined;
    }
    if (body.shopLogoUrl !== undefined) {
      saved.shopLogoUrl = body.shopLogoUrl ? String(body.shopLogoUrl).trim() : undefined;
    } else if (body.photoUrl !== undefined) {
      saved.shopLogoUrl = body.photoUrl ? String(body.photoUrl).trim() : undefined;
    }
    if (body.avatarUrl !== undefined) {
      saved.avatarUrl = body.avatarUrl ? String(body.avatarUrl).trim() : undefined;
    }
    if (password) {
      saved.passwordHash = hashPassword(password);
      saved.plainPassword = password;
    }
    if (isNew) {
      if ((db.customers || []).some((entry: any) => entry.id === saved.id)) return res.status(409).json({ error: 'Customer ID already exists. Please try again.' });
      db.customers.unshift(saved);
    }

    // Keep active inquiry responsibility aligned with the customer account owner.
    // Preserve each inquiry's current stage and all historic/closed order ownership.
    let reroutedInquiryCount = 0;
    if (!isNew && customer?.assignedSalesRepId !== salesRep.id) {
      const activeInquiryStages = new Set(['pending', 'contacted', 'pricing_shared', 'followup_1', 'followup_2', 'followup_3']);
      for (const inquiry of db.enquiries || []) {
        if (inquiry.customerId !== saved.id || !activeInquiryStages.has(String(inquiry.status || '').toLowerCase())) continue;
        inquiry.salesRepId = salesRep.id;
        inquiry.salesRepName = salesRep.name;
        inquiry.referenceId = salesRep.mobile;
        reroutedInquiryCount++;
      }
    }
    const actor = (req as any).user;
    logAudit(db, actor?.name || 'Accounting Department', 'accounting', 'ADMIN_ACTION',
      `Accounting ${isNew ? 'created' : 'updated'} customer ${saved.shopName} (ID: ${saved.id}) assigned to ${saved.assignedSalesRepName}${saved.assignedSalesHeadName ? ` under ${saved.assignedSalesHeadName}` : ''}. Active follow-ups moved: ${reroutedInquiryCount}.`,
      getClientIp(req));
    await saveDatabase(db);
    const { passwordHash: _passwordHash, plainPassword: _plainPassword, ...safeCustomer } = saved;
    return res.status(isNew ? 201 : 200).json({ success: true, customer: safeCustomer, message: `Customer ${isNew ? 'created' : 'updated'} successfully.` });
  };

  router.post('/accounting/customers', accountingCustomerManager, async (req: Request, res: Response) => saveAccountingCustomer(req, res, true));
  router.put('/accounting/customers/:id', accountingCustomerManager, async (req: Request, res: Response) => saveAccountingCustomer(req, res, false));

  // ==========================================
  // 9. ADMIN & SALES REP CUSTOMER CREATION & MANAGEMENT
  // ==========================================

  // Sales Representative or Admin: Create a verified customer directly
  router.post('/customers', async (req: Request, res: Response) => {
    const db = ensureCrmDataInitialized(getDatabase());
    const { 
      fullName, 
      shopName, 
      mobile, 
      salesRepId, 
      customId, 
      password, 
      email, 
      address, 
      area, 
      city, 
      state, 
      pincode, 
      gstNumber, 
      businessType 
    } = req.body;

    // Customer full name is intentionally optional; many retailer records are
    // created before the contact person's name is available. The internal
    // Customer/Shop record ID is generated below when one is not supplied.
    if (!shopName || !mobile) {
      return res.status(400).json({ error: 'Shop / Firm Name and 10-digit WhatsApp Mobile / Login ID are required.' });
    }

    if (!String(address || '').trim() || !String(city || '').trim() || !String(businessType || '').trim()) {
      return res.status(400).json({ error: 'Shop Address, City, and Business Type are required.' });
    }

    const allowedBusinessTypes = [
      'Retailer / Dealer',
      'Electrical Contractor',
      'Architect / Interior Designer',
      'Wholesaler / Distributor',
      'Corporate / Project Client'
    ];
    if (!allowedBusinessTypes.includes(String(businessType).trim())) {
      return res.status(400).json({ error: 'Please select a valid Business Type.' });
    }

    const cleanMobile = normalizeMobile(mobile);
    if (!cleanMobile || cleanMobile.length !== 10) {
      return res.status(400).json({ error: 'Please enter a valid 10-digit mobile number.' });
    }

    // Check if customer with this mobile exists
    const existingCust = db.customers.find(c => normalizeMobile(c.mobile) === cleanMobile);
    if (existingCust) {
      return res.status(400).json({ 
        error: `A customer with mobile ${cleanMobile} is already registered (${existingCust.shopName} - ${existingCust.fullName}). Customer ID: ${existingCust.id}` 
      });
    }

    // Find assigned sales rep
    const assignedRep = db.salesReps.find(r => r.id === salesRepId && r.status === 'active');
    if (!assignedRep) return res.status(400).json({ error: 'Select an active Sales Representative before creating a customer account.' });

    const assignedId = customId && String(customId).trim() 
      ? String(customId).trim().toUpperCase() 
      : `CUST-${cleanMobile.slice(-4)}-${Math.floor(10 + Math.random() * 90)}`;
    const finalPassword = String(password || '').trim();
    if (finalPassword.length < 8) return res.status(400).json({ error: 'Set a customer password with at least 8 characters.' });
    const cleanUsername = cleanMobile; // Customer can log in with their 10-digit mobile or assigned ID!

    const newCustomer: Customer = {
      id: assignedId,
      fullName: String(fullName || '').trim(),
      shopName: String(shopName).trim(),
      mobile: cleanMobile,
      // Email is optional. Preserve it only when the user explicitly provides one;
      // customer login already uses the mobile number, so do not synthesize an address.
      email: email ? String(email).trim().toLowerCase() : '',
      address: address ? String(address).trim() : '',
      area: area ? String(area).trim() : '',
      city: city ? String(city).trim() : (assignedRep.city || ''),
      state: state ? String(state).trim() : '',
      pincode: pincode ? String(pincode).trim() : '',
      gstNumber: gstNumber ? String(gstNumber).trim().toUpperCase() : '',
      businessType: String(businessType || '').trim(),
      username: cleanUsername,
      passwordHash: hashPassword(finalPassword),
      referenceId: assignedRep.mobile,
      assignedSalesRepId: assignedRep.id,
      assignedSalesRepName: assignedRep.name,
      assignedSalesRepMobile: assignedRep.mobile,
      assignedSalesRepWhatsApp: String(assignedRep.whatsappNumber || assignedRep.mobile),
      isVerified: true,
      status: 'active',
      photoUrl: req.body.photoUrl ? String(req.body.photoUrl).trim() : undefined,
      shopLogoUrl: req.body.shopLogoUrl ? String(req.body.shopLogoUrl).trim() : (req.body.photoUrl ? String(req.body.photoUrl).trim() : undefined),
      avatarUrl: req.body.avatarUrl ? String(req.body.avatarUrl).trim() : undefined,
      createdAt: new Date().toISOString(),
      plainPassword: finalPassword
    };

    (newCustomer as any).initialPassword = finalPassword;

    db.customers.unshift(newCustomer);

    logAudit(
      db, 
      assignedRep ? assignedRep.name : 'Sales Rep', 
      'sales_rep', 
      'CUSTOMER_REGISTRATION', 
      `Customer created by Sales Rep: ${newCustomer.fullName} (${newCustomer.shopName}) [ID: ${newCustomer.id}, Mobile: ${newCustomer.mobile}] linked to Rep ${newCustomer.assignedSalesRepName}`, 
      getClientIp(req)
    );
    await saveDatabase(db);

    // Build pre-filled WhatsApp message for rep to send to customer
    const portalUrl = req.headers.origin || 'https://hoclight.in';
    const waText = encodeURIComponent(
      `*Lacto Enterprise & HOC Lighting - Official B2B Trade Portal*\n` +
      `----------------------------------------\n` +
      `Hello *${newCustomer.shopName}* (${newCustomer.fullName}),\n` +
      `Your official B2B trade account has been activated.\n\n` +
      `👤 *Login ID / Mobile:* ${newCustomer.mobile}\n` +
      `🔑 *Login Password:* ${finalPassword}\n` +
      `🆔 *Customer ID:* ${newCustomer.id}\n` +
      `👨‍💼 *Assigned Sales Rep:* ${newCustomer.assignedSalesRepName} (${newCustomer.assignedSalesRepMobile})\n` +
      `----------------------------------------\n` +
      `🌐 *Login Link:* ${portalUrl}#auth\n\n` +
      `Log in to view our live product catalogues, specifications, and instant B2B quotations.`
    );
    const whatsappUrl = `https://wa.me/91${cleanMobile}?text=${waText}`;

    const { passwordHash: _, ...safeCustomer } = newCustomer;
    return res.status(201).json({
      success: true,
      customer: {
        ...safeCustomer,
      },
      credentials: {
        loginId: newCustomer.mobile,
        customerId: newCustomer.id,
        password: finalPassword,
        shopName: newCustomer.shopName,
        customerName: newCustomer.fullName
      },
      whatsappUrl,
      whatsappShareUrl: whatsappUrl,
      message: `Customer ${newCustomer.shopName} created successfully!`
    });
  });

  // Admin & Staff: List Customers with Search & Rep Filter
  router.get('/customers', (req: Request, res: Response) => {
    const authUser = (req as any).user;
    if (!authUser) {
      return res.status(401).json({ error: 'Authentication required. Please log in.' });
    }
    const authRole = String(authUser.role || '').toUpperCase();
    if (authRole === 'CUSTOMER') {
      return res.status(403).json({ error: 'Access denied: Customers cannot view customer directory.' });
    }

    const db = ensureCrmDataInitialized(getDatabase());
    const search = req.query.search || req.query.q;
    const { salesRepId, status } = req.query;

    let list = [...db.customers];

    if (authRole === 'SALES_REPRESENTATIVE') {
      const rep = db.salesReps.find((r: any) => r.id === authUser.userId || (authUser.identifier && (r.id === authUser.identifier || r.employeeId === authUser.identifier || r.mobile === authUser.identifier)));
      const repMobile = rep ? normalizeMobile(rep.mobile) : '';
      const repId = rep?.id || authUser.userId;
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

