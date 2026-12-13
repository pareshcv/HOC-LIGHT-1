Warning: truncated output (original token count: 254162)
Total output lines: 18429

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
import { createMixedPartOrderItems } from './persistenceUtils';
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
import { buildOrderEditReviewRows, describeOrderEditDiff, getOrderEditReviewRecipients, getOrderEditReviewRowsForRecipient, type OrderEditReviewRow } from '../src/utils/orderEditReview';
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
    // The configured delivery SLA is operational metadata required by every order dashboard. Keep it visible even when detailed order history is restricted for the current role.
    if (key.toLowerCase() !== 'deliverytimeline' && key.toLowerCase() !== 'instructionhistory' && /(?:timeline|history|auditlog)/i.test(key)) continue;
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
  if (!Array.isArray(db.dele…229162 tokens truncated…t resolvedCustomerId = customerId || linkedContact?.id || '';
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

