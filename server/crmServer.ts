Warning: truncated output (original token count: 247604)
Total output lines: 18114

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
    if (e…197604 tokens truncated…gs.dashboardAlerts = db.settings.dashboardAlerts.slice(0, 5000);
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

