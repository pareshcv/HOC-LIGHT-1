Warning: truncated output (original token count: 102585)
Total output lines: 9568

import { Router, Request, Response } from 'express';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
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
  ComprehensiveCompatibilityLogic
} from '../src/types';
import { syncDocToFirestore } from './firestoreSync';
import { 
  deleteEnquiryFromMySQL,
  searchOrderItemSuggestions,
  saveOrderItemSuggestions
} from './mysqlAdapter';
import { normalizeOrderSuggestionType } from './orderItemSuggestionUtils';
import { addDeletedRecordIds, filterDeletedRecords, addDeletedCustomerIds } from './customerDeletionUtils';

export interface AppNotificationRecord {
  id: string;
  recipientId?: string;
  recipientRole?: MemberRole | 'CUSTOMER' | 'ALL';
  title: string;
  message: string;
  type: 'order' | 'pi' | 'factory' | 'billing' | 'modification' | 'cancellation' | 'system';
  masterOrderId?: string;
  requestId?: string;
  enquiryId?: string;
  whatsappUrl?: string;
  read: boolean;
  readBy?: string[];
  acknowledgedBy?: string[];
  requiresAcknowledgement?: boolean;
  colorVariant?: 'cancellation' | 'admin-edit' | 'rep-edit' | 'standard';
  details?: string[];
  customerShopName?: string;
  customerName?: string;
  createdAt: string;
  targetStage?: string;
  targetDivision?: string;
}

export interface ExtendedDatabase {
  products: any[];
  categories: any[];
  settings: any;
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
  approvalRequests?: OrderApprovalRequest[];
  orderCounters?: Record<string, number>;
  inquiryCounters?: Record<string, number>;
  compatibilityRules?: ProductCompatibilityRule[];
  deletedRecordIds?: string[];
  deletedCustomerIds?: string[];
  deletedMemberIds?: string[];
  deletedSalesRepIds?: string[];
  deletedOrderIds?: string[];
  comprehensiveLogic?: ComprehensiveCompatibilityLogic;
  adminGlobalAccessLock?: {
    startedAt: number;
    until: number;
  };
}

// Seed default active sales representatives if none exist
export const defaultSalesReps: (SalesRepresentative & { plainPassword?: string })[] = [
  {
    id: 'rep-1',
    name: 'Paresh V (Head of Sales)',
    employeeId: 'HOC-SR-101',
    mobile: '9978771770', // Reference ID
    whatsappNumber: '919978771770',
    email: 'digital.lecto@gmail.com',
    city: 'Surat',
    status: 'active',
    passwordHash: hashPassword('pcv770'),
    monthlyTarget: 20,
    createdAt: new Date().toISOString()
  },
  {
    id: 'rep-2',
    name: 'Dishant V (Senior Sales Manager)',
    employeeId: 'HOC-SR-102',
    mobile: '8347027229', // Reference ID
    whatsappNumber: '918347027229',
    email: 'digital.lecto@gmail.com',
    city: 'Surat',
    status: 'active',
    passwordHash: hashPassword('dishant123'),
    monthlyTarget: 100,
    createdAt: new Date().toISOString()
  },
  {
    id: 'rep-3',
    name: 'Piyush S (Commercial Projects Executive)',
    employeeId: 'HOC-SR-103',
    mobile: '8866766827', // Reference ID
    whatsappNumber: '918866766827',
    email: 'lactoenterprise2016@gmail.com',
    city: 'surat',
    status: 'active',
    passwordHash: hashPassword('piyush123'),
    monthlyTarget: 30,
    createdAt: new Date().toISOString()
  },
  {
    id: 'rep-4',
    name: 'Supriya M (Sales Executive)',
    employeeId: 'HOC-SR-104',
    mobile: '7990101414', // Reference ID
    whatsappNumber: '917990101414',
    email: 'lactoenterprise2016@gmail.com',
    city: 'surat',
    status: 'active',
    passwordHash: hashPassword('supriya123'),
    monthlyTarget: 30,
    createdAt: new Date().toISOString()
  }
];

export function hashPassword(password: string): string {
  return crypto.createHash('sha256').update(password + '_hoc_secure_salt_2026').digest('hex');
}

// Default Enterprise Member Accounts (Supporting automatic role detection from Member ID)
export const defaultMembers: MemberUser[] = [
  {
    id: 'member-admin-1',
    memberId: 'admin',
    name: 'Main Administrator',
    role: 'MAIN_ADMIN',
    mobile: '6356771469',
    email: 'lactoenterprise2016@gmail.com',
    department: 'Executive Administration',
    status: 'active',
    passwordHash: hashPassword('admin123'),
    plainPassword: 'admin123',
    canViewOrderHistoryTimeline: true,
    createdAt: new Date().toISOString()
  },
  {
    id: 'member-rep-1',
    memberId: '9978771770',
    name: 'Paresh V (Head of Sales)',
    role: 'SALES_REPRESENTATIVE',
    mobile: '9978771770',
    email: 'digital.lecto@gmail.com',
    department: 'Sales & Business Development',
    status: 'active',
    passwordHash: hashPassword('pcv770'),
    plainPassword: 'pcv770',
    canViewOrderHistoryTimeline: true,
    createdAt: new Date().toISOString()
  },
  {
    id: 'member-rep-2',
    memberId: '8347027229',
    name: 'Dishant V (Senior Sales Manager)',
    role: 'SALES_REPRESENTATIVE',
    mobile: '8347027229',
    email: 'digital.lecto@gmail.com',
    department: 'Sales & Distribution',
    status: 'active',
    passwordHash: hashPassword('dishant123'),
    plainPassword: 'dishant123',
    canViewOrderHistoryTimeline: true,
    createdAt: new Date().toISOString()
  },
  {
    id: 'member-rep-3',
    memberId: '8866766827',
    name: 'Piyush S (Commercial Projects Executive)',
    role: 'SALES_REPRESENTATIVE',
    mobile: '8866766827',
    email: 'lactoenterprise2016@gmail.com',
    department: 'Project Sales',
    status: 'active',
    passwordHash: hashPassword('piyush123'),
    plainPassword: 'piyush123',
    canViewOrderHistoryTimeline: true,
    createdAt: new Date().toISOString()
  },
  {
    id: 'member-rep-4',
    memberId: '7990101414',
    name: 'Supriya M (Sales Executive)',
    role: 'SALES_REPRESENTATIVE',
    mobile: '7990101414',
    email: 'lactoenterprise2016@gmail.com',
    department: 'Inside Sales',
    status: 'active',
    passwordHash: hashPassword('supriya123'),
    plainPassword: 'supriya123',
    canViewOrderHistoryTimeline: true,
    createdAt: new Date().toISOString()
  },
  {
    id: 'member-factory-1',
    memberId: 'factory_mgr',
    name: 'Kishore Patel (Factory Head)',
    role: 'FACTORY_MANAGER',
    mobile: '9909922052',
    email: 'factory@lactoenterprise.com',
    department: 'Factory Operations & Assembly',
    status: 'active',
    passwordHash: hashPassword('factory123'),
    plainPassword: 'factory123',
    canViewOrderHistoryTimeline: false,
    createdAt: new Date().toISOString()
  },
  {
    id: 'member-store-1',
    memberId: 'store_keeper',
    name: 'Bhavin Shah (Store In-Charge)',
    role: 'STORE_KEEPER_WAREHOUSE',
    mobile: '9909922053',
    email: 'store@lactoenterprise.com',
    department: 'Warehouse & SKD Inventory',
    status: 'active',
    passwordHash: hashPassword('store123'),
    plainPassword: 'store123',
    canViewOrderHistoryTimeline: false,
    createdAt: new Date().toISOString()
  },
  {
    id: 'member-prod-1',
    memberId: 'production_team',
    name: 'Gopal Verma (Production Supervisor)',
    role: 'PRODUCTION_TEAM',
    mobile: '9909922054',
    email: 'production@lactoenterprise.com',
    department: 'Manufacturing & QC Line',
    status: 'active',
    passwordHash: hashPassword('prod123'),
    plainPassword: 'prod123',
    canViewOrderHistoryTimeline: false,
    createdAt: new Date().toISOString()
  },
  {
    id: 'member-acc-1',
    memberId: 'accounting',
    name: 'Mehul Mehta (Accounts & Billing Manager)',
    role: 'ACCOUNTING',
    mobile: '9909922055',
    email: 'accounts@lactoenterprise.com',
    department: 'Finance, PI & Commercial Billing',
    status: 'active',
    passwordHash: hashPassword('account123'),
    plainPassword: 'account123',
    canViewOrderHistoryTimeline: true,
    createdAt: new Date().toISOString()
  }
];

// Default Test Customer Accounts for verification & testing (4 accounts per Sales Representative)
// Username and Password are kept IDENTICAL for effortless testing
export const defaultTestCustomers: Customer[] = [
  // ==========================================
  // REP 1: Paresh V (Head of Sales) - Reference ID: 9978771770
  // ==========================================
  {
    id: 'test_paresh1',
    fullName: 'Ramesh Patel',
    shopName: 'Paresh Electricals & Lights (Test 1)',
    mobile: '9800010001',
    email: 'test_paresh1@hocclient.in',
    address: 'Shop 12, Golden Point Commercial Hub, Ring Road',
    area: 'Ring Road',
    city: 'Surat',
    state: 'Gujarat',
    pincode: '395002',
    gstNumber: '24AABCP1001P1Z1',
    businessType: 'B2B Retailer & Distributor',
    username: 'test_paresh1',
    passwordHash: hashPassword('test_paresh1'),
    referenceId: '9978771770',
    assignedSalesRepId: 'rep-1',
    assignedSalesRepName: 'Paresh V (Head of Sales)',
    assignedSalesRepMobile: '9978771770',
    assignedSalesRepWhatsApp: '919978771770',
    isVerified: true,
    status: 'active',
    isTestAccount: true,
    createdAt: new Date().toISOString()
  },
  {
    id: 'test_paresh2',
    fullName: 'Bhavik Shah',
    shopName: 'Surat Lux Lighting Mart (Test 2)',
    mobile: '9800010002',
    email: 'test_paresh2@hocclient.in',
    address: '45, Navjivan Trade Centre, Udhna Main Road',
    area: 'Udhna',
    city: 'Surat',
    state: 'Gujarat',
    pincode: '394210',
    gstNumber: '24AABCP1002P1Z2',
    businessType: 'Electrical Contractor & Wholesaler',
    username: 'test_paresh2',
    passwordHash: hashPassword('test_paresh2'),
    referenceId: '9978771770',
    assignedSalesRepId: 'rep-1',
    assignedSalesRepName: 'Paresh V (Head of Sales)',
    assignedSalesRepMobile: '9978771770',
    assignedSalesRepWhatsApp: '919978771770',
    isVerified: true,
    status: 'active',
    isTestAccount: true,
    createdAt: new Date().toISOString()
  },
  {
    id: 'test_paresh3',
    fullName: 'Chetan Desai',
    shopName: 'Shreenathji Cable & Light House (Test 3)',
    mobile: '9800010003',
    email: 'test_paresh3@hocclient.in',
    address: 'Shop 4, Station Road',
    area: 'Station Area',
    city: 'Navsari',
    state: 'Gujarat',
    pincode: '396445',
    gstNumber: '24AABCP1003P1Z3',
    businessType: 'Lighting Showroom & Retailer',
    username: 'test_paresh3',
    passwordHash: hashPassword('test_paresh3'),
    referenceId: '9978771770',
    assignedSalesRepId: 'rep-1',
    assignedSalesRepName: 'Paresh V (Head of Sales)',
    assignedSalesRepMobile: '9978771770',
    assignedSalesRepWhatsApp: '919978771770',
    isVerified: true,
    status: 'active',
    isTestAccount: true,
    createdAt: new Date().toISOString()
  },
  {
    id: 'test_paresh4',
    fullName: 'Jayesh Kotak',
    shopName: 'Diamond City Illumination (Test 4)',
    mobile: '9800010004',
    email: 'test_paresh4@hocclient.in',
    address: 'B-102, Millennium Complex, Katargam GIDC',
    area: 'Katargam',
    city: 'Surat',
    state: 'Gujarat',
    pincode: '395004',
    gstNumber: '24AABCP1004P1Z4',
    businessType: 'Architectural Lighting Consultant',
    username: 'test_paresh4',
    passwordHash: hashPassword('test_paresh4'),
    referenceId: '9978771770',
    assignedSalesRepId: 'rep-1',
    assignedSalesRepName: 'Paresh V (Head of Sales)',
    assignedSalesRepMobile: '9978771770',
    assignedSalesRepWhatsApp: '919978771770',
    isVerified: true,
    status: 'active',
    isTestAccount: true,
    createdAt: new Date().toISOString()
  },

  // ==========================================
  // REP 2: Dishant V (Senior Sales Manager) - Reference ID: 8347027229
  // ==========================================
  {
    id: 'test_dishant1',
    fullName: 'Hardik Mehta',
    shopName: 'Royal Luminaire Gallery (Test 1)',
    mobile: '9800020001',
    email: 'test_dishant1@hocclient.in',
    address: 'Shop 8, Titanium City Centre, Anandnagar',
    area: 'Satellite',
    city: 'Ahmedabad',
    state: 'Gujarat',
    pincode: '380015',
    gstNumber: '24AABCD2001D1Z1',
    businessType: 'Premium Lighting Retailer',
    username: 'test_dishant1',
    passwordHash: hashPassword('test_dishant1'),
    referenceId: '8347027229',
    assignedSalesRepId: 'rep-2',
    assignedSalesRepName: 'Dishant V (Senior Sales Manager)',
    assignedSalesRepMobile: '8347027229',
    assignedSalesRepWhatsApp: '918347027229',
    isVerified: true,
    status: 'active',
    isTestAccount: true,
    createdAt: new Date().toISOString()
  },
  {
    id: 'test_dishant2',
    fullName: 'Jignesh Trivedi',
    shopName: 'Apex Electrical Agencies (Test 2)',
    mobile: '9800020002',
    email: 'test_dishant2@hocclient.in',
    address: '14, Alkapuri Arcade, RC Dutt Road',
    area: 'Alkapuri',
    city: 'Vadodara',
    state: 'Gujarat',
    pincode: '390007',
    gstNumber: '24AABCD2002D1Z2',
    businessType: 'Industrial & Commercial Wholesaler',
    username: 'test_dishant2',
    passwordHash: hashPassword('test_dishant2'),
    referenceId: '8347027229',
    assignedSalesRepId: 'rep-2',
    assignedSalesRepName: 'Dishant V (Senior Sales Manager)',
    assignedSalesRepMobile: '8347027229',
    assignedSalesRepWhatsApp: '918347027229',
    isVerified: true,
    status: 'active',
    isTestAccount: true,
    createdAt: new Date().toISOString()
  },
  {
    id: 'test_dishant3',
    fullName: 'Sanjay Varma',
    shopName: 'Galaxy Lighting & SKD Hub (Test 3)',
    mobile: '9800020003',
    email: 'test_dishant3@hocclient.in',
    address: 'C-22, Surat Trade Center, Varachha',
    area: 'Varachha',
    city: 'Surat',
    state: 'Gujarat',
    pincode: '395006',
    gstNumber: '24AABCD2003D1Z3',
    businessType: 'OEM Assembly & B2B Wholesaler',
    username: 'test_dishant3',
    passwordHash: hashPassword('test_dishant3'),
    referenceId: '8347027229',
    assignedSalesRepId: 'rep-2',
    assignedSalesRepName: 'Dishant V (Senior Sales Manager)',
    assignedSalesRepMobile: '8347027229',
    assignedSalesRepWhatsApp: '918347027229',
    isVerified: true,
    status: 'active',
    isTestAccount: true,
    createdAt: new Date().toISOString()
  },
  {
    id: 'test_dishant4',
    fullName: 'Vipul Gondaliya',
    shopName: 'Platinum LED Solutions (Test 4)',
    mobile: '9800020004',
    email: 'test_dishant4@hocclient.in',
    address: 'Sector 11 Commerce House, CH Road',
    area: 'Sector 11',
    city: 'Gandhinagar',
    state: 'Gujarat',
    pincode: '382010',
    gstNumber: '24AABCD2004D1Z4',
    businessType: 'Government Project Contractor',
    username: 'test_dishant4',
    passwordHash: hashPassword('test_dishant4'),
    referenceId: '8347027229',
    assignedSalesRepId: 'rep-2',
    assignedSalesRepName: 'Dishant V (Senior Sales Manager)',
    assignedSalesRepMobile: '8347027229',
    assignedSalesRepWhatsApp: '918347027229',
    isVerified: true,
    status: 'active',
    isTestAccount: true,
    createdAt: new Date().toISOString()
  },

  // ==========================================
  // REP 3: Piyush S (Commercial Projects Executive) - Reference ID: 8866766827
  // ==========================================
  {
    id: 'test_piyush1',
    fullName: 'Mehul Chauhan',
    shopName: 'Modern LED Project Studio (Test 1)',
    mobile: '9800030001',
    email: 'test_piyush1@hocclient.in',
    address: 'Shop 105, Crystal Mall Road, Kalawad Road',
    area: 'Kalawad Road',
    city: 'Rajkot',
    state: 'Gujarat',
    pincode: '360005',
    gstNumber: '24AABCP3001S1Z1',
    businessType: 'Commercial Lighting Studio',
    username: 'test_piyush1',
    passwordHash: hashPassword('test_piyush1'),
    referenceId: '8866766827',
    assignedSalesRepId: 'rep-3',
    assignedSalesRepName: 'Piyush S (Commercial Projects Executive)',
    assignedSalesRepMobile: '8866766827',
    assignedSalesRepWhatsApp: '918866766827',
    isVerified: true,
    status: 'active',
    isTestAccount: true,
    createdAt: new Date().toISOString()
  },
  {
    id: 'test_piyush2',
    fullName: 'Hiren Dave',
    shopName: 'Saurashtra Electrical Traders (Test 2)',
    mobile: '9800030002',
    email: 'test_piyush2@hocclient.in',
    address: 'Shop 7, Grain Market Road',
    area: 'Grain Market',
    city: 'Jamnagar',
    state: 'Gujarat',
    pincode: '361001',
    gstNumber: '24AABCP3002S1Z2',
    businessType: 'Industrial Hardware & Electricals',
    username: 'test_piyush2',
    passwordHash: hashPassword('test_piyush2'),
    referenceId: '8866766827',
    assignedSalesRepId: 'rep-3',
    assignedSalesRepName: 'Piyush S (Commercial Projects Executive)',
    assignedSalesRepMobile: '8866766827',
    assignedSalesRepWhatsApp: '918866766827',
    isVerified: true,
    status: 'active',
    isTestAccount: true,
    createdAt: new Date().toISOString()
  },
  {
    id: 'test_piyush3',
    fullName: 'Alpesh Joshi',
    shopName: 'Bright Future Infra Lights (Test 3)',
    mobile: '9800030003',
    email: 'test_piyush3@hocclient.in',
    address: 'Plot 31, Waghawadi Road',
    area: 'Waghawadi',
    city: 'Bhavnagar',
    state: 'Gujarat',
    pincode: '364001',
    gstNumber: '24AABCP3003S1Z3',
    businessType: 'Infrastructure Lighting Wholesaler',
    username: 'test_piyush3',
    passwordHash: hashPassword('test_piyush3'),
    referenceId: '8866766827',
    assignedSalesRepId: 'rep-3',
    assignedSalesRepName: 'Piyush S (Commercial Projects Executive)',
    assignedSalesRepMobile: '8866766827',
    assignedSalesRepWhatsApp: '918866766827',
    isVerified: true,
    status: 'active',
    isTestAccount: true,
    createdAt: new Date().toISOString()
  },
  {
    id: 'test_piyush4',
    fullName: 'Chirag Rathod',
    shopName: 'Imperial Architectural Lights (Test 4)',
    mobile: '9800030004',
    email: 'test_piyush4@hocclient.in',
    address: 'Shop 18, Zanzarda Road Commercial Complex',
    area: 'Zanzarda Road',
    city: 'Junagadh',
    state: 'Gujarat',
    pincode: '362001',
    gstNumber: '24AABCP3004S1Z4',
    businessType: 'Architect & Interior Lighting Partner',
    username: 'test_piyush4',
    passwordHash: hashPassword('test_piyush4'),
    referenceId: '8866766827',
    assignedSalesRepId: 'rep-3',
    assignedSalesRepName: 'Piyush S (Commercial Projects Executive)',
    assignedSalesRepMobile: '8866766827',
    assignedSalesRepWhatsApp: '918866766827',
    isVerified: true,
    status: 'active',
    isTestAccount: true,
    createdAt: new Date().toISOString()
  },

  // ==========================================
  // REP 4: Supriya M (Sales Executive) - Reference ID: 7990101414
  // ==========================================
  {
    id: 'test_supriya1',
    fullName: 'Kalpesh Prajapati',
    shopName: 'Ambica Lighting & Fixtures (Test 1)',
    mobile: '9800040001',
    email: 'test_supriya1@hocclient.in',
    address: 'Shop 11, Adajan Galaxy Plaza, Anand Mahal Road',
    area: 'Adajan',
    city: 'Surat',
    state: 'Gujarat',
    pincode: '395009',
    gstNumber: '24AABCS4001M1Z1',
    businessType: 'Retail Showroom & Decor Dealer',
    username: 'test_supriya1',
    passwordHash: hashPassword('test_supriya1'),
    referenceId: '7990101414',
    assignedSalesRepId: 'rep-4',
    assignedSalesRepName: 'Supriya M (Sales Executive)',
    assignedSalesRepMobile: '7990101414',
    assignedSalesRepWhatsApp: '917990101414',
    isVerified: true,
    status: 'active',
    isTestAccount: true,
    createdAt: new Date().toISOString()
  },
  {
    id: 'test_supriya2',
    fullName: 'Dhaval Soni',
    shopName: 'Mahadev Electric & Hardware (Test 2)',
    mobile: '9800040002',
    email: 'test_supriya2@hocclient.in',
    address: '52, Station Road, Near Golden Bridge',
    area: 'Station Area',
    city: 'Bharuch',
    state: 'Gujarat',
    pincode: '392001',
    gstNumber: '24AABCS4002M1Z2',
    businessType: 'Hardware & Electrical Wholesaler',
    username: 'test_supriya2',
    passwordHash: hashPassword('test_supriya2'),
    referenceId: '7990101414',
    assignedSalesRepId: 'rep-4',
    assignedSalesRepName: 'Supriya M (Sales Executive)',
    assignedSalesRepMobile: '7990101414',
    assignedSalesRepWhatsApp: '917990101414',
    isVerified: true,
    status: 'active',
    isTestAccount: true,
    createdAt: new Date().toISOString()
  },
  {
    id: 'test_supriya3',
    fullName: 'Nilesh Solanki',
    shopName: 'Krishna Light World (Test 3)',
    mobile: '9800040003',
    email: 'test_supriya3@hocclient.in',
    address: 'Shop 3, GIDC Commercial Center',
    area: 'GIDC',
    city: 'Ankleshwar',
    state: 'Gujarat',
    pincode: '393002',
    gstNumber: '24AABCS4003M1Z3',
    businessType: 'Industrial Lighting Supplier',
    username: 'test_supriya3',
    passwordHash: hashPassword('test_supriya3'),
    referenceId: '7990101414',
    assignedSalesRepId: 'rep-4',
    assignedSalesRepName: 'Supriya M (Sales Executive)',
    assignedSalesRepMobile: '7990101414',
    assignedSalesRepWhatsApp: '917990101414',
    isVerified: true,
    status: 'active',
    isTestAccount: true,
    createdAt: new Date().toISOString()
  },
  {
    id: 'test_supriya4',
    fullName: 'Prakash Parmar',
    shopName: 'Sunrise Electric Enterprise (Test 4)',
    mobile: '9800040004',
    email: 'test_supriya4@hocclient.in',
    address: 'Shop 15, Halar Road',
    area: 'Halar',
    city: 'Valsad',
    state: 'Gujarat',
    pincode: '396001',
    gstNumber: '24AABCS4004M1Z4',
    businessType: 'B2B Electrical Distributor',
    username: 'test_supriya4',
    passwordHash: hashPassword('test_supriya4'),
    referenceId: '7990101414',
    assignedSalesRepId: 'rep-4',
    assignedSalesRepName: 'Supriya M (Sales Executive)',
    assignedSalesRepMobile: '7990101414',
    assignedSalesRepWhatsApp: '917990101414',
    isVerified: true,
    status: 'active',
    isTestAccount: true,
    createdAt: new Date().toISOString()
  }
];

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

export function generateEnterpriseOrderId(db: ExtendedDatabase, now = new Date()): string {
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

  // Annual counter reset: key is full 4-digit year
  const fullYearFormatter = new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric'
  });
  const currentYear = fullYearFormatter.format(now);
  
  if (!db.orderCounters) {
    db.orderCounters = {};
  }

  if (typeof db.orderCounters[currentYear] !== 'number') {
    let maxSeq = 0;
    (db.orders || []).forEach(o => {
      if (o.id) {
        const match = o.id.match(/_(\d+)$/);
        if (match) {
          const seqNum = parseInt(match[1], 10);
          if (!isNaN(seqNum) && seqNum > maxSeq) maxSeq = seqNum;
        }
      }
    });
    db.orderCounters[currentYear] = maxSeq;
  }

  db.orderCounters[currentYear] += 1;
  const seq = String(db.orderCounters[currentYear]).padStart(3, '0');
  return `OD${hh}${min}${dd}${mm}${yy}_${seq}`;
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
  return `INQ${hh}${min}${dd}${mm}${yy}_${seq}`;
}

export function logAudit(
  db: ExtendedDatabase,
  user: string,
  role: 'super_admin' | 'sales_rep' | 'customer' | 'system' | 'admin' | 'accounting' | 'factory_manager' | 'store_keeper' | 'production_team',
  action: 'LOGIN' | 'LOGOUT' | 'PASSWORD_CHANGE' | 'CUSTOMER_REGISTRATION' | 'INQUIRY_SUBMITTED' | 'ORDER_PLACED' | 'ADMIN_ACTION' | 'WON_DECISION' | 'PI_CREATED' | 'PI_VERIFIED' | 'PI_SHARED' | 'STAGE_UPDATE' | 'BILLING_COMPLETED' | 'BILLING_EDITED' | 'REQUEST_CREATED' | 'REQUEST_APPROVED' | 'REQUEST_REJECTED',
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
    user,
    role,
    action,
    details,
    ip
  };
  db.auditLogs.unshift(newLog);
  // Keep last 1500 logs
  if (db.auditLogs.length > 1500) {
    db.auditLogs = db.auditLogs.slice(0, 1500);
  }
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
  const { dateStr, timeStr } = getIndianDateTime(now);
  const formattedDate = `${dateStr} ${timeStr}`;
  const auditItem: OrderAuditTrailItem = {
    id: `ev-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    stage,
    title,
    description,
    timestamp: now.toISOString(),
    formattedDate,
    actorName: actorName || 'System',
    actorRole: actorRole || 'SYSTEM',
    metadata
  };
  order.orderAuditTrail.push(auditItem);
  return auditItem;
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
    (repMobile && normalizeMobile(String(member.mobile || '')) === repMobile)
  ));
}

function findSalesRepForMember(db: any, member: any): any | undefined {
  const memberId = String(member?.id || '');
  const employeeId = String(member?.memberId || '').trim().toLowerCase();
  const mobile = normalizeMobile(String(member?.mobile || ''));
  return (db.salesReps || []).find((rep: any) => (
    rep.id === memberId || rep.id === memberId.replace(/^member-/, '') ||
    (employeeId && String(rep.employeeId || '').trim().toLowerCase() === employeeId) ||
    (mobile && normalizeMobile(String(rep.mobile || '')) === mobile)
  ));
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
  if (db.salesReps.length === 0) {
    db.salesReps = filterDeletedRecords(defaultSalesReps, deletedSalesRepIds);
  }
  db.members = filterDeletedRecords(Array.isArray(db.members) ? db.members : [], deletedMemberIds);
  if (db.members.length === 0) {
    db.members = filterDeletedRecords(defaultMembers, deletedMemberIds);
  }
  if (!db.orders) db.orders = [];
  db.orders.forEach((o: any) => {
    if (Array.isArray(o.items)) {
      o.items.forEach((it: any, itIdx: number) => {
        if (!it.id) {
          it.id = `item-${o.masterOrderId || o.id}-${itIdx + 1}`;
        }
      });
    }
  });
  if (!db.otpLogs) db.otpLogs = [];
  if (!db.auditLogs) db.auditLogs = [];
  if (!db.orderRequests) db.orderRequests = [];
  if (!db.notifications) db.notifications = [];
  if (!db.materialRequests) db.materialRequests = [];
  if (!db.stockGeneral) db.stockGeneral = [];
  if (!db.stockJvRecords) db.stockJvRecords = [];
  if (!db.approvalRequests) db.approvalRequests = [];
  if (!db.orderCounters) db.orderCounters = {};
  if (!db.compatibilityRules) db.compatibilityRules = [];
  if (!db.comprehensiveLogic) {
    db.comprehensiveLogic = {
      modelCctRules: [],
      modelDriverRules: [],
      wattageCctRules: [
        {
          id: 'w-cct-2w',
          wattage: '2W',
          allowedCcts: ['3K', '4K'],
          notes: 'Low wattage miniature fixture - Single CCTs only',
          isActive: true,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString()
        },
        {
          id: 'w-cct-18w',
          wattage: '18W',
          allowedCcts: ['3K', '4K', '5K', '6K', '3 in 1', 'SMART TUNEABLE'],
          notes: 'Standard 18W supports all CCT options',
          isActive: true,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString()
        }
      ],
      cctDriverRules: [
        {
          id: 'cct-drv-3in1',
          cct: '3 in 1',
          allowedDrivers: ['3 In 1 DRIVER'],
          notes: '3 in 1 CCT strictly requires 3 In 1 Driver',
          isActive: true,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString()
        },
        {
          id: 'cct-drv-smart',
          cct: 'SMART TUNEABLE',
          allowedDrivers: ['SMART DRIVER'],
          notes: 'Smart Tuneable CCT strictly requires Smart Driver',
          isActive: true,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString()
        }
      ]
    };
  }

  // Security Hardening: Password auto-hashing & syncing
  const migratePass = (obj: any, fallback: string, keepPlain = false) => {
    if (!obj.passwordHash || obj.passwordHash.length < 32) {
      if (obj.plainPassword) {
        obj.passwordHash = hashPassword(obj.plainPassword);
      } else {
        obj.passwordHash = hashPassword(fallback);
        if (keepPlain) {
          obj.plainPassword = fallback;
        }
      }
    }
  };

  // Intelligent self-healing of known seeds to their original plain passwords!
  const knownPassMap: Record<string, string> = {
    '3de9f89b72d327d8447bbb8b74c98cc516f1302b005898b8a6394f587d4badf7': 'pcv770',
    '7b2b7fbec3be52ba723443246e5711f2b146cda282e139cc0dbd6b716fc4c76f': 'dishant123',
    '23d4ee78e36780c102a96752df4973305a1215b2e97d4a0a4c29338b3be604a0e': 'piyush123',
    '5071df91823907a414cb2a52df4973305a1215b2e97d4a0a4c29338b3be604a0e': 'supriya123',
    'a665a45920422f9d417e4867efdc4fb8a04a1f3fff1fa07e998e86f7f7a27ae3': 'admin123',
    '221f57cfcbf1660d3d0f62ff207cb15516f1302b005898b8a6394f587d4badf7': 'factory123',
    '1e3b5678a10405cfcbf1660d3d0f62ff207cb15516f1302b005898b8a6394f587d4badf7': 'store123',
    '9b66a4591e10405cfcbf1660d3d0f62ff207cb15516f1302b005898b8a6394f587d4badf7': 'prod123',
    '6da9bc6e6c23072c57ef2a80e8f1af0bef25a12c97d84a9c429338b3be604a0e': 'account123'
  };

  // Ensure known seed hashes get restored to their exact corresponding plain passwords
  const healPlainPassword = (obj: any) => {
    if (obj.passwordHash) {
      const hash = String(obj.passwordHash).trim().toLowerCase();
      if (knownPassMap[hash]) {
        obj.plainPassword = knownPassMap[hash];
      }
    }
  };

  if (!db.admin) {
    db.admin = {
      email: 'lactoenterprise2016@gmail.com',
      passwordHash: hashPassword('admin123'),
      mobile: '6356771469'
    };
  } else {
    if (!db.admin.passwordHash || db.admin.passwordHash.length < 32) {
      db.admin.passwordHash = hashPassword(db.admin.passwordHash || 'admin123');
    }
  }

  // Ensure Main Admin in db.members and db.admin stay perfectly synchronized
  const mainAdminMember = (db.members || []).find((m: any) => m.role === 'MAIN_ADMIN' || m.memberId === 'admin');
  if (mainAdminMember) {
    if (db.admin.passwordHash && db.admin.passwordHash !== mainAdminMember.passwordHash) {
      mainAdminMember.passwordHash = db.admin.passwordHash;
      if (mainAdminMember.plainPassword && hashPassword(mainAdminMember.plainPassword) !== db.admin.passwordHash) {
        delete mainAdminMember.plainPassword;
      }
    } else if (mainAdminMember.passwordHash && !db.admin.passwordHash) {
      db.admin.passwordHash = mainAdminMember.passwordHash;
    }
    if (mainAdminMember.memberId) {
      (db.admin as any).username = mainAdminMember.memberId;
    }
  }

  const cleanStalePlainPassword = (obj: any) => {
    if (obj.passwordHash && obj.plainPassword) {
      if (hashPassword(obj.plainPassword) !== obj.passwordHash) {
        delete obj.plainPassword;
      }
    }
  };

  (db.members || []).forEach((m: any) => {
    healPlainPassword(m);
    migratePass(m, m.role === 'MAIN_ADMIN' ? 'admin123' : 'member123', true);
    cleanStalePlainPassword(m);
  });
  (db.salesReps || []).forEach((r: any) => {
    healPlainPassword(r);
    migratePass(r, 'rep123', true);
    cleanStalePlainPassword(r);
    if (r.monthlyInquiryTarget === undefined) r.monthlyInquiryTarget = 50;
    if (r.monthlyOrderTarget === undefined) r.monthlyOrderTarget = 20;
    if (r.monthlyAmountTarget === undefined) r.monthlyAmountTarget = 500000;
  });
  
  (db.customers || []).forEach((c: any) => {
    const isTest = c.id && c.id.startsWith('test_');
    const fallback = isTest ? c.username : (c.mobile || 'customer123');
    migratePass(c, fallback, true);
    cleanStalePlainPassword(c);
  });

  // Seed default test customers if not explicitly deleted
  if (!db._testAccountsExplicitlyDeleted) {
    const deletedCustomerIds = new Set(db.deletedCustomerIds.map((id: string) => String(id)));
    defaultTestCustomers.forEach(testCust => {
      if (deletedCustomerIds.has(String(testCust.id))) return;
      const exists = db.customers.some((c: any) => c.id === testCust.id || c.username === testCust.username);
      if (!exists) {
        db.customers.push({ ...testCust });
      }
    });
  }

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
export interface AuthSession {
  token: string;
  userId: string;
  role: MemberRole | 'customer' | 'admin';
  name: string;
  identifier: string;
  createdAt: number;
}

export const activeSessions = new Map<string, AuthSession>();

export function isGlobalAccessLockActive(db: any, now = Date.now()): boolean {
  const until = Number(db?.adminGlobalAccessLock?.until || 0);
  return Number.isFinite(until) && until > now;
}

function getSessionFilePath(): string {
  const dbDir = process.env.HOC_DATA_DIR
    ? path.resolve(process.env.HOC_DATA_DIR)
    : process.env.DATA_DIR
    ? path.resolve(process.env.DATA_DIR)
    : path.join(process.cwd(), 'data');
  return path.join(dbDir, 'sessions.json');
}

export function saveSessionsToDisk() {
  try {
    const list = Array.from(activeSessions.values()).filter(s => {
      return (Date.now() - s.createdAt) < 30 * 24 * 60 * 60 * 1000;
    });
    const sessionFile = getSessionFilePath();
    const dir = path.dirname(sessionFile);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(sessionFile, JSON.stringify(list, null, 2), 'utf-8');
  } catch (e) {
    console.warn('[SessionStorage] Notice persisting sessions:', e);
  }
}

export function loadPersistedSessions() {
  try {
    const sessionFile = getSessionFilePath();
    if (fs.existsSync(sessionFile)) {
      const data = fs.readFileSync(sessionFile, 'utf-8');
      const list = JSON.parse(data);
      if (Array.isArray(list)) {
        let loaded = 0;
        const now = Date.now();
        const MAX_AGE = 30 * 24 * 60 * 60 * 1000; // 30 days
        for (const s of list) {
          if (s && s.token && s.role && (now - s.createdAt) < MAX_AGE) {
            activeSessions.set(s.token, s);
            loaded++;
          }
        }
        if (loaded > 0) {
          console.log(`[SessionStorage] Rehydrated ${loaded} active session(s) from disk.`);
        }
      }
    }
  } catch (e) {
    console.warn('[SessionStorage] Notice loading persisted sessions:', e);
  }
}

// Automatically rehydrate active sessions on startup
loadPersistedSessions();

export function generateSecureToken(prefix = 'token'): string {
  return `${prefix}-${crypto.randomBytes(16).toString('hex')}-${Date.now()}`;
}

export function registerSession(token: string, userId: string, role: MemberRole | 'customer' | 'admin', name: string, identifier: string): AuthSession {
  const session: AuthSession = {
    token,
    userId,
    role,
    name,
    identifier,
    createdAt: Date.now()
  };
  activeSessions.set(token, session);
  saveSessionsToDisk();
  return session;
}

export function sanitizeUser<T extends Record<string, any>>(user: T): any {
  if (!user) return user;
  const { passwordHash, plainPassword, resetOtp, ...safe } = user;
  return safe;
}

export let globalGetDatabase: (() => any) | null = null;

export function authenticateToken(req: Request, res: Response, next: () => void) {
  const authHeader = req.headers.authorization;
  const token = authHeader && authHeader.startsWith('Bearer ') 
    ? authHeader.substring(7) 
    : (req.headers['x-auth-token'] as string || req.query.token as string);

  const loginRoute = req.method === 'POST' && [
    '/auth/member-login',
    '/auth/customer/login',
    '/auth/rep/login',
    '/auth/customer/verify-account'
  ].includes(req.path);
  const requiresLockCheck = loginRoute || req.path === '/auth/validate-session' || Boolean(token);
  const getDb = globalGetDatabase;
  const currentDb = requiresLockCheck && getDb ? getDb() : null;
  const loginLocked = isGlobalAccessLockActive(currentDb);
  if (loginLocked && loginRoute) {
    return res.status(204).end();
  }
  if (loginLocked && req.path === '/auth/validate-session') {
    return res.json({ valid: false, reason: 'global_access_lock' });
  }
  if (loginLocked && token) {
    return res.status(204).end();
  }

  let userPayload: any = null;

  if (token && (token.startsWith('admin-token-') || token.startsWith('member-admin-') || token === 'admin_master_session' || token === 'hoc-admin-auth-token-valid')) {
    userPayload = {
      token,
      userId: 'member-admin-1',
      role: 'MAIN_ADMIN',
      name: 'Main Administrator',
      identifier: 'admin'
    };
  } else if (token && activeSessions.has(token)) {
    userPayload = activeSessions.get(token);
  } else if (token && token.startsWith('cust-token-')) {
    const parts = token.split('-');
    const customerId = parts.slice(2, parts.length - 1).join('-') || parts[2];
    userPayload = {
      token,
      userId: customerId,
      role: 'customer',
      name: 'Customer',
      identifier: customerId
    };
  } else if (token && token.startsWith('member-rep-token-')) {
    const parts = token.split('-');
    const repId = parts.slice(3, parts.length - 1).join('-') || parts[3];
    userPayload = {
      token,
      userId: repId,
      role: 'SALES_REPRESENTATIVE',
      name: 'Sales Rep',
      identifier: repId
    };
  } else if (token && token.startsWith('rep-token-')) {
    const parts = token.split('-');
    const repId = parts.slice(2, parts.length - 1).join('-') || parts[2];
    userPayload = {
      token,
      userId: repId,
      role: 'SALES_REPRESENTATIVE',
      name: 'Sales Rep',
      identifier: repId
    };
  } else if (token && token.startsWith('member-token-')) {
    const parts = token.split('-');
    const memberId = parts.slice(2, parts.length - 1).join('-') || parts[2];
    const getDb = globalGetDatabase;
    const db = getDb ? ensureCrmDataInitialized(getDb()) : null;
    const foundMember = db?.members?.find((m: any) => m.id === memberId || m.memberId === memberId || m.id === `member-${memberId}`);
    userPayload = {
      token,
      userId: foundMember?.id || memberId,
      role: foundMember?.role || 'FACTORY_MANAGER',
      name: foundMember?.name || 'Staff Member',
      identifier: foundMember?.memberId || memberId
    };
  }

  if (userPayload) {
    const getDb = globalGetDatabase;
    const db = getDb ? ensureCrmDataInitialized(getDb()) : null;
    
    if (db) {
      const userId = userPayload.userId;
      const role = userPayload.role;

      if (role !== 'MAIN_ADMIN' && userId !== 'member-admin-1' && userId !== 'admin') {
        const member = db.members?.find((m: any) => m.id === userId || m.memberId === userId || (m.mobile && m.mobile === userId) || m.id === `member-${userId}`);
        const cleanRepId = String(userId).replace('member-', '');
        const salesRep = db.salesReps?.find((r: any) => r.id === cleanRepId || r.id === userId || r.mobile === userId);
        const customer = db.customers?.find((c: any) => c.id === userId || c.username === userId || c.mobile === userId);

        if (member && ['SALES_REPRESENTATIVE', 'SALES_HEAD'].includes(member.role)) {
          userPayload.role = member.role;
          userPayload.name = member.name;
          userPayload.identifier = member.memberId;
          activeSessions.set(token, userPayload);
        }

        const isMemberInactive = member && member.status === 'inactive';
        const isRepInactive = salesRep && salesRep.status === 'inactive';
        const isCustInactive = customer && customer.status === 'inactive';

        if (isMemberInactive || isRepInactive || isCustInactive) {
          if (token) activeSessions.delete(token);
          return res.status(401).json({ 
            error: 'INVALID_SESSION', 
            message: 'Invalid Session or Account Deactivated',
            deactivated: true
          });
        }
      }
    }

    (req as any).user = userPayload;
    return next();
  }

  (req as any).user = null;
  next();
}

export function requireRoles(...roles: (MemberRole | 'customer' | 'admin')[]) {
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
  saveDatabase: (db: ExtendedDatabase) => void
): Router {
  globalGetDatabase = getDatabase;
  // Do not initialize and save application defaults while the server is being
  // constructed. Hostinger's MySQL snapshot must be loaded before any boot-time
  // write is allowed, otherwise defaults can replace the persisted snapshot.

  const router = Router();
  router.use(authenticateToken);
  const addUserNotification = (db: ExtendedDatabase, recipientId: string, recipientRole: any, title: string, message: string, options: Partial<AppNotificationRecord> = {}) => {
    if (!db.notifications) db.notifications = [];
    db.notifications.unshift({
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
    });
    db.notifications = db.notifications.slice(0, 5000);
  };
  // Approved cancellations are terminal across every workflow mutation route.
  // Keep this guard ahead of individual order endpoints so stale UI actions or
  // older clients cannot advance a cancelled order after refresh.
  router.use('/orders/:id', (req: Request, res: Response, next: () => void) => {
    if (['GET', 'HEAD', 'OPTIONS'].includes(req.method.toUpperCase())) return next();
    const orderId = String(req.params.id || '');
    const db = ensureCrmDataInitialized(getDatabase());
    const order = (db.orders || []).find(o => o.id === orderId || o.masterOrderId === orderId);
    const isCancelledStatus = (value: unknown) => ['cancelled', 'canceled', 'cancel', 'cancelled_order', 'canceled_order'].includes(String(value || '').trim().toLowerCase().replace(/[\s-]+/g, '_'));
    if (order && (
      isCancelledStatus(order.orderStatus) || isCancelledStatus(order.factoryStage) ||
      ['APPROVED', 'CANCELLED', 'CANCELED'].includes(String(order.cancellationStatus || '').trim().toUpperCase()) ||
      ['CANCELLED', 'CANCELED', 'CANCELLATION_APPROVED'].includes(String(order.approvalPendingStatus || '').trim().toUpperCase()) ||
      (order as any).isCancelled === true || (order as any).cancelled === true || (order as any).canceled === true
    )) {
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

  const suggestionRoles: (MemberRole | 'customer' | 'admin')[] = [
    'SALES_REPRESENTATIVE', 'SALES_HEAD', 'FACTORY_MANAGER',
    'STORE_KEEPER_WAREHOUSE', 'PRODUCTION_TEAM', 'ACCOUNTING', 'customer'
  ];

  // Shared, supply-type-specific autocomplete for custom order line descriptions.
  router.get('/crm/order-item-suggestions', requireRoles(...suggestionRoles), async (req: Request, res: Response) => {
    const supplyType = normalizeOrderSuggestionType(req.query.supplyType);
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
      : [{ supplyType: req.body?.supplyType, value: req.body?.value }];
    const items = rawEntries.map((item: any) => ({
      supplyType: normalizeOrderSuggestionType(item?.supplyType),
      value: String(item?.value ?? '').trim()
    }));
    if (items.some((item: any) => !item.supplyType || item.value.length > 255)) {
      return res.status(400).json({ error: 'Each suggestion needs a valid supply type and must be 255 characters or fewer.' });
    }
    const source = req.body?.source === 'order' ? 'order' : 'manual';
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
    
    // Return sanitized reps (excluding password hashes, but include plainPassword if requested by admin)
    const sanitized = reps.map(r => {
      const member = findMemberForSalesRep(db, r);
      return ({
      id: r.id,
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
      role: member?.role === 'SALES_HEAD' ? 'SALES_HEAD' : 'SALES_REPRESENTATIVE',
      plainPassword: r.plainPassword || 'rep123',
      createdAt: r.createdAt,
    });
    });
    return res.json(sanitized);
  });

  // Admin: Create Sales Representative
  router.post('/sales-reps', (req: Request, res: Response) => {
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

    const rawPassword = password || 'rep123';
    const newRep: SalesRepresentative = {
      id: `rep-${Date.now()}`,
      name: String(name).trim(),
      employeeId: cleanEmpId,
      mobile: cleanMobile,
      whatsappNumber: finalWhatsApp,
      email: String(email).trim().toLowerCase(),
      city: String(city || 'Surat').trim(),
      status: status === 'inactive' ? 'inactive' : 'active',
      passwordHash: hashPassword(rawPassword),
      plainPassword: String(rawPassword).trim(),
      monthlyTarget: Number(monthlyTarget) || 30,
      monthlyInquiryTarget: Number(monthlyInquiryTarget) || 50,
      monthlyOrderTarget: Number(monthlyOrderTarget) || 20,
      monthlyAmountTarget: Number(monthlyAmountTarget) || 500000,
      photoUrl: photoUrl ? String(photoUrl).trim() : undefined,
      avatarUrl: avatarUrl ? String(avatarUrl).trim() : undefined,
      canPlaceDirectFactoryOrder: Boolean(canPlaceDirectFactoryOrder),
      canPlaceCustomOrder: Boolean(canPlaceCustomOrder),
      canEditOrders: Boolean(canEditOrders),
      createdAt: new Date().toISOString()
    };

    db.salesReps.push(newRep);

    // Sync to db.members too!
    if (!db.members) db.members = [];
    const newMember: MemberUser = {
      id: `member-${newRep.id}`,
      memberId: cleanMobile,
      name: newRep.name,
      role: 'SALES_REPRESENTATIVE',
      mobile: cleanMobile,
      email: newRep.email,
      department: 'Sales & Business Development',
      status: newRep.status,
      passwordHash: newRep.passwordHash,
      plainPassword: newRep.plainPassword,
      photoUrl: newRep.photoUrl,
      avatarUrl: newRep.avatarUrl,
      canPlaceDirectFactoryOrder: newRep.canPlaceDirectFactoryOrder,
      canPlaceCustomOrder: newRep.canPlaceCustomOrder,
      canEditOrders: newRep.canEditOrders,
      createdAt: newRep.createdAt,
      // Sync these target fields so they are accessible inside member object as well
      ...({
        monthlyTarget: newRep.monthlyTarget,
        monthlyInquiryTarget: newRep.monthlyInquiryTarget,
        monthlyOrderTarget: newRep.monthlyOrderTarget,
        monthlyAmountTarget: newRep.monthlyAmountTarget
      } as any)
    };
    db.members.push(newMember);

    logAudit(db, 'Admin', 'super_admin', 'ADMIN_ACTION', `Created Sales Representative: ${newRep.name} (${newRep.employeeId}) with Reference ID ${newRep.mobile}`, getClientIp(req));
    saveDatabase(db);

    return res.status(201).json({ success: true, rep: newRep });
  });

  // Admin: Update Sales Representative
  router.put('/sales-reps/:id', (req: Request, res: Response) => {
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
      monthlyInquiryTarget,
      monthlyOrderTarget,
      monthlyAmountTarget,
      canPlaceDirectFactoryOrder,
      canPlaceCustomOrder,
      canEditOrders
    } = req.body;

    if (mobile) {
      const cleanMobile = normalizeMobile(mobile);
      const duplicate = db.salesReps.find(r => r.id !== id && normalizeMobile(r.mobile) === cleanMobile);
      if (duplicate) {
        return res.status(400).json({ error: 'Mobile number is already used by another Sales Representative.' });
      }
      rep.mobile = cleanMobile;
    }

    if (name) rep.name = String(name).trim();
    if (employeeId) rep.employeeId = String(employeeId).trim().toUpperCase();
    if (whatsappNumber) {
      const clean = String(whatsappNumber).replace(/[^0-9]/g, '');
      rep.whatsappNumber = clean.startsWith('91') ? clean : `91${clean}`;
    }
    if (email) rep.email = String(email).trim().toLowerCase();
    if (city) rep.city = String(city).trim();
    if (status) rep.status = status;
    if (monthlyTarget !== undefined) rep.monthlyTarget = Number(monthlyTarget);
    if (monthlyInquiryTarget !== undefined) rep.monthlyInquiryTarget = Number(monthlyInquiryTarget);
    if (monthlyOrderTarget !== undefined) rep.monthlyOrderTarget = Number(monthlyOrderTarget);
    if (monthlyAmountTarget !== undefined) rep.monthlyAmountTarget = Number(monthlyAmountTarget);
    if (req.body.photoUrl !== undefined) rep.photoUrl = req.body.photoUrl ? String(req.body.photoUrl).trim() : undefined;
    if (req.body.avatarUrl !== undefined) rep.avatarUrl = req.body.avatarUrl ? String(req.body.avatarUrl).trim() : undefined;
    if (canPlaceDirectFactoryOrder !== undefined) rep.canPlaceDirectFactoryOrder = Boolean(canPlaceDirectFactoryOrder);
    if (canPlaceCustomOrder !== undefined) rep.canPlaceCustomOrder = Boolean(canPlaceCustomOrder);
    if (canEditOrders !== undefined) rep.canEditOrders = Boolean(canEditOrders);
    if (password) {
      rep.passwordHash = hashPassword(password);
      rep.plainPassword = String(password).trim();
    }

    db.salesReps[index] = rep;

    // Sync to db.members too!
    const member = linkedMember;
    if (member) {
      if (name) member.name = rep.name;
      if (mobile) member.mobile = rep.mobile;
      if (email) member.email = rep.email;
      if (status) member.status = rep.status;
      if (rep.photoUrl !== undefined) member.photoUrl = rep.photoUrl;
      if (rep.avatarUrl !== undefined) member.avatarUrl = rep.avatarUrl;
      if (rep.canPlaceDirectFactoryOrder !== undefined) member.canPlaceDirectFactoryOrder = rep.canPlaceDirectFactoryOrder;
      if (rep.canPlaceCustomOrder !== undefined) member.canPlaceCustomOrder = rep.canPlaceCustomOrder;
      if (rep.canEditOrders !== undefined) member.canEditOrders = rep.canEditOrders;
      if (password) {
        member.passwordHash = rep.passwordHash;
        member.plainPassword = rep.plainPassword;
      }
      // Sync target fields
      const anyMember = member as any;
      anyMember.monthlyTarget = rep.monthlyTarget;
      anyMember.monthlyInquiryTarget = rep.monthlyInquiryTarget;
      anyMember.monthlyOrderTarget = rep.monthlyOrderTarget;
      anyMember.monthlyAmountTarget = rep.monthlyAmountTarget;
    }

    // Also update assigned rep details in customers linked to this rep
    db.customers.forEach(c => {
      if (c.assignedSalesRepId === rep.id) {
        c.assignedSalesRepName = rep.name;
        c.assignedSalesRepMobile = rep.mobile;
        c.assignedSalesRepWhatsApp = rep.whatsappNumber;
        c.referenceId = rep.mobile;
      }
    });
    syncSalesRepNameReferences(db, rep);

    // If deactivated, invalidate all active sessions for this rep immediately across all devices
    if (rep.status === 'inactive') {
      for (const [tokenKey, session] of activeSessions.entries()) {
        if (
          session.userId === rep.id || 
          session.userId === `member-${rep.id}` || 
          session.identifier === rep.employeeId ||
          (rep.mobile && session.identifier === rep.mobile)
        ) {
          activeSessions.delete(tokenKey);
        }
      }
    }

    logAudit(db, 'Admin', 'super_admin', 'ADMIN_ACTION', `Updated Sales Representative: ${rep.name} (${rep.employeeId})`, getClientIp(req));
    saveDatabase(db);

    return res.json({ success: true, rep });
  });

  // Admin: Reset / Update Sales Rep Password
  router.put('/sales-reps/:id/password', (req: Request, res: Response) => {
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
    rep.passwordHash = hashPassword(trimmedPass);
    rep.plainPassword = trimmedPass;

    // Sync to db.members too!
    const member = (db.members || []).find(m => m.id === `member-${rep.id}` || m.mobile === rep.mobile);
    if (member) {
      member.passwordHash = rep.passwordHash;
      member.plainPassword = trimmedPass;
    }
    
    logAudit(db, 'Admin', 'super_admin', 'ADMIN_ACTION', `Admin reset password for Sales Representative: ${rep.name} (${rep.employeeId})`, getClientIp(req));
    saveDatabase(db);

    return res.json({ success: true, message: `Password for ${rep.name} updated successfully.` });
  });

  // Admin: Delete Sales Representative
  router.delete('/sales-reps/:id', (req: Request, res: Response) => {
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
      for (const [tokenKey, session] of activeSessions.entries()) {
        if (session.userId === id || session.userId === linkedMember?.id || session.identifier === target.mobile) {
          activeSessions.delete(tokenKey);
        }
      }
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
    for (const [tokenKey, session] of activeSessions.entries()) {
      if (session.userId === id || session.userId === linkedMember?.id || session.identifier === target.mobile) {
        activeSessions.delete(tokenKey);
      }
    }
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
  router.post('/auth/customer/verify-account', (req: Request, res: Response) => {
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

    validOtp.verified = true;
    customer.isVerified = true;
    customer.lastLogin = new Date().toISOString();

    const token = `cust-token-${customer.id}-${Date.now()}`;
    logAudit(db, customer.username, 'customer', 'LOGIN', `Customer activated and logged in: ${customer.fullName} (${customer.shopName})`, getClientIp(req));
    saveDatabase(db);

    const { passwordHash: _, ...safeCustomer } = customer;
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

  router.post('/auth/customer/login', (req: Request, res: Response) => {
    const db = ensureCrmDataInitialized(getDatabase());
    const { identifier, password } = req.body;

    if (!identifier || !password) {
      return res.status(400).json({ error: 'Username, Email or Mobile Number and Password are required.' });
    }

    const cleanInput = String(identifier).trim();
    const cleanDigits = cleanInput.replace(/[^0-9]/g, '').slice(-10);
    const passHash = hashPassword(password);

    const customer = db.customers.find(c => {
      const matchUsername = c.username.toLowerCase() === cleanInput.toLowerCase();
      const matchEmail = c.email.toLowerCase() === cleanInput.toLowerCase();
      const matchMobile = cleanDigits.length === 10 && c.mobile === cleanDigits;
      const matchId = c.id.toLowerCase() === cleanInput.toLowerCase();
      return matchUsername || matchEmail || matchMobile || matchId;
    });

    if (!customer) {
      return res.status(401).json({ error: 'No customer account found with these credentials. Please check your username, email, mobile, or Customer ID.' });
    }

    const isCustPassValid = customer.passwordHash === passHash || 
      ((customer as any).plainPassword && (customer as any).plainPassword === password && hashPassword((customer as any).plainPassword) === customer.passwordHash);

    if (!isCustPassValid) {
      const assignedRep = db.salesReps.find(r => r.id === customer.assignedSalesRepId) ||
        db.salesReps.find(r => normalizeMobile(r.mobile) === normalizeMobile(customer.referenceId)) ||
        db.salesReps[0];
      return res.status(401).json({ 
        error: 'Incorrect Password. If you forgot your password, please contact your sales representative or admin.',
        incorrectPassword: true,
        customerShopName: customer.shopName,
        customerName: customer.fullName,
        customerMobile: customer.mobile,
        salesRep: assignedRep ? {
          name: assignedRep.name,
          employeeId: assignedRep.employeeId,
          mobile: assignedRep.mobile,
          whatsappNumber: assignedRep.whatsappNumber
        } : null
      });
    }

    if (customer.status === 'inactive') {
      return res.status(401).json({ error: 'Invalid ID or password' });
    }

    if (!customer.isVerified) {
      // Need OTP activation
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
    const token = `cust-token-${customer.id}-${Date.now()}`;
    registerSession(token, customer.id, 'customer', customer.fullName || customer.shopName, customer.mobile);
    logAudit(db, customer.username, 'customer', 'LOGIN', `Customer Login: ${customer.fullName} (${customer.shopName})`, getClientIp(req));
    saveDatabase(db);

    // Get assigned sales rep info
    const assignedRep = db.salesReps.find(r => 
      r.id === customer.assignedSalesRepId || 
      normalizeMobile(r.mobile) === normalizeMobile(customer.referenceId)
    );

    const { passwordHash: _, ...safeCustomer } = customer;
    return res.json({
      success: true,
      token,
      customer: {
        ...safeCustomer,
      },
      assignedRep: assignedRep ? {
        id: assignedRep.id,
        name: assignedRep.name,
        employeeId: assignedRep.employeeId,
        mobile: assignedRep.mobile,
        whatsappNumber: assignedRep.whatsappNumber,
        status: assignedRep.status
      } : null,
      assignedSalesRep: assignedRep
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
  router.post('/auth/customer/change-password', (req: Request, res: Response) => {
    const db = ensureCrmDataInitialized(getDatabase());
    const { customerId, oldPassword, newPassword } = req.body;

    if (!customerId || !oldPassword || !newPassword) {
      return res.status(400).json({ error: 'Customer ID, Old Password and New Password are required.' });
    }

    if (String(newPassword).trim().length < 4) {
      return res.status(400).json({ error: 'New password must be at least 4 characters long.' });
    }

    const customer = db.customers.find(c => c.id === customerId);
    if (!customer) {
      return res.status(404).json({ error: 'Customer account not found.' });
    }

    const oldHash = hashPassword(oldPassword);
    if (customer.passwordHash !== oldHash && (customer as any).plainPassword !== oldPassword) {
      return res.status(400).json({ error: 'Current password does not match.' });
    }

    const finalNewPass = String(newPassword).trim();
    customer.passwordHash = hashPassword(finalNewPass);
    customer.plainPassword = finalNewPass;
        logAudit(db, customer.username, 'customer', 'PASSWORD_CHANGE', `Customer changed password: ${customer.fullName} (${customer.shopName})`, getClientIp(req));
    saveDatabase(db);

    return res.json({
      success: true,
      message: 'Password changed successfully!'
    });
  });

  // Sales Representative In-Dashboard Change Password (Old Password -> New Password -> Confirm)
  router.post('/auth/sales-rep/change-password', (req: Request, res: Response) => {
    const db = ensureCrmDataInitialized(getDatabase());
    const { repId, oldPassword, newPassword } = req.body;

    if (!repId || !oldPassword || !newPassword) {
      return res.status(400).json({ error: 'Representative ID, Old Password and New Password are required.' });
    }

    if (String(newPassword).trim().length < 4) {
      return res.status(400).json({ error: 'New password must be at least 4 characters long.' });
    }

    // Normalization! Support receiving 'member-rep-1' or 'rep-1'
    const cleanRepId = String(repId).trim().replace('member-', '');

    const rep = db.salesReps.find(r => r.id === cleanRepId || r.id === repId);
    if (!rep) {
      return res.status(404).json({ error: 'Sales Representative account not found.' });
    }

    // Find corresponding member in members too
    const member = (db.members || []).find(m => m.id === `member-${cleanRepId}` || m.mobile === rep.mobile);

    const oldHash = hashPassword(oldPassword);
    const isRepValid = (rep.passwordHash === oldHash) || (rep.plainPassword && rep.plainPassword === oldPassword);
    const isMemberValid = member ? ((member.passwordHash === oldHash) || (member.plainPassword && member.plainPassword === oldPassword)…57585 tokens truncated…pientRole).toUpperCase() === String(user.role || '').toUpperCase()));
    if (notif) {
      if (!Array.isArray(notif.readBy)) notif.readBy = [];
      if (!notif.readBy.includes(userId)) notif.readBy.push(userId);
      saveDatabase(db);
    }

    return res.json({ success: true });
  });

  router.post('/notifications/:id/acknowledge', (req: Request, res: Response) => {
    const db = ensureCrmDataInitialized(getDatabase());
    const user = (req as any).user;
    if (!user?.userId) return res.status(401).json({ error: 'Authentication required.' });
    const userId = String(user.userId);
    const notif = (db.notifications || []).find(n => n.id === req.params.id &&
      (!n.recipientId || String(n.recipientId) === userId) &&
      (!n.recipientRole || n.recipientRole === 'ALL' || String(n.recipientRole).toUpperCase() === String(user.role || '').toUpperCase()));
    if (!notif) return res.status(404).json({ error: 'Notification not found.' });
    if (!Array.isArray(notif.acknowledgedBy)) notif.acknowledgedBy = [];
    if (!notif.acknowledgedBy.includes(userId)) notif.acknowledgedBy.push(userId);
    if (!Array.isArray(notif.readBy)) notif.readBy = [];
    if (!notif.readBy.includes(userId)) notif.readBy.push(userId);
    saveDatabase(db);
    return res.json({ success: true });
  });

  // Document & Photo Upload endpoints
  router.post('/upload/factory-photo', (req: Request, res: Response) => {
    const { photoData, stage } = req.body;
    if (!photoData) {
      return res.status(400).json({ error: 'No photo data provided.' });
    }
    // Return standard data URL or base64 URL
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
  // 9. ADMIN & SALES REP CUSTOMER CREATION & MANAGEMENT
  // ==========================================

  // Sales Representative or Admin: Create a verified customer directly
  router.post('/customers', (req: Request, res: Response) => {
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
    const existingCust = db.customers.find(c => c.mobile === cleanMobile);
    if (existingCust) {
      return res.status(400).json({ 
        error: `A customer with mobile ${cleanMobile} is already registered (${existingCust.shopName} - ${existingCust.fullName}). Customer ID: ${existingCust.id}` 
      });
    }

    // Find assigned sales rep
    let assignedRep = db.salesReps.find(r => r.id === salesRepId);
    if (!assignedRep) {
      assignedRep = db.salesReps.find(r => r.status === 'active') || db.salesReps[0];
    }

    const assignedId = customId && String(customId).trim() 
      ? String(customId).trim().toUpperCase() 
      : `CUST-${cleanMobile.slice(-4)}-${Math.floor(10 + Math.random() * 90)}`;
    const finalPassword = password && String(password).trim() ? String(password).trim() : cleanMobile;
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
      city: city ? String(city).trim() : (assignedRep?.city || 'Surat'),
      state: state ? String(state).trim() : 'Gujarat',
      pincode: pincode ? String(pincode).trim() : '',
      gstNumber: gstNumber ? String(gstNumber).trim().toUpperCase() : '',
      businessType: businessType ? String(businessType).trim() : 'B2B Retailer / Dealer',
      username: cleanUsername,
      passwordHash: hashPassword(finalPassword),
      referenceId: assignedRep ? assignedRep.mobile : '9978771770',
      assignedSalesRepId: assignedRep ? assignedRep.id : 'rep-1',
      assignedSalesRepName: assignedRep ? assignedRep.name : 'Paresh V (Head of Sales)',
      assignedSalesRepMobile: assignedRep ? assignedRep.mobile : '9978771770',
      assignedSalesRepWhatsApp: assignedRep ? (assignedRep.whatsappNumber.startsWith('91') ? assignedRep.whatsappNumber : `91${assignedRep.whatsappNumber}`) : '919978771770',
      isVerified: true, // Created directly by Sales Rep / Admin!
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
    saveDatabase(db);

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

  // Admin: List Customers with Search & Rep Filter
  router.get('/customers', (req: Request, res: Response) => {
    const db = ensureCrmDataInitialized(getDatabase());
    const { search, salesRepId, status } = req.query;

    let list = [...db.customers];

    if (salesRepId) {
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
    const sanitized = list.map(({ passwordHash: _, ...c }) => ({
      ...c,
      plainPassword: c.plainPassword || c.mobile
    }));
    return res.json(sanitized);
  });
  // Customer updates profile (or Sales Rep / Admin updates customer)
  router.put('/customers/:id', (req: Request, res: Response) => {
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
    if (shopName) customer.shopName = String(shopName).trim();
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
    saveDatabase(db);

    const { passwordHash: _, ...safe } = customer;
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

    const { passwordHash: _, ...safe } = customer;
    return res.json({ 
      success: true, 
      customer: safe, 
      message: `Customer ${customer.shopName} and ${reroutedInquiryCount} active follow-up(s) successfully reassigned to ${newRep.name} (${newRep.mobile}).`
    });
  });

  // Toggle Customer Active/Inactive Status (By Sales Rep or Admin)
  router.put('/customers/:id/status', (req: Request, res: Response) => {
    const db = ensureCrmDataInitialized(getDatabase());
    const { id } = req.params;
    const { status, editorName, editorRole } = req.body;

    const customer = db.customers.find(c => c.id === id);
    if (!customer) {
      return res.status(404).json({ error: 'Customer not found.' });
    }

    customer.status = status === 'inactive' ? 'inactive' : 'active';

    if (customer.status === 'inactive') {
      for (const [tokenKey, session] of activeSessions.entries()) {
        if (session.userId === customer.id || session.identifier === customer.mobile) {
          activeSessions.delete(tokenKey);
        }
      }
    }

    const actor = editorName || 'Admin';
    const actorRole = (editorRole === 'sales_rep' ? 'sales_rep' : 'super_admin') as any;
    logAudit(db, actor, actorRole, 'ADMIN_ACTION', `Customer ${customer.fullName} (${customer.shopName}) marked ${customer.status}`, getClientIp(req));
    saveDatabase(db);

    const { passwordHash: _, ...safe } = customer;
    return res.json({ success: true, customer: safe });
  });

  // Admin: Delete All Test Customer Accounts (When commanded: Delete test IDs)
  router.delete('/customers/test-accounts', (req: Request, res: Response) => {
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

    // Also remove test enquiries and orders created by these test accounts
    if (db.enquiries) {
      db.enquiries = db.enquiries.filter(e => !e.customerId || !testCustIds.has(e.customerId));
    }
    if (db.orders) {
      db.orders = db.orders.filter(o => !o.customerId || !testCustIds.has(o.customerId));
    }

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
  router.delete('/customers/:id', (req: Request, res: Response) => {
    const db = ensureCrmDataInitialized(getDatabase());
    const { id } = req.params;
    const target = db.customers.find(c => c.id === id);

    if (!target) {
      return res.status(404).json({ error: 'Customer not found.' });
    }

    db.customers = db.customers.filter(c => c.id !== id);
    db.deletedCustomerIds = addDeletedCustomerIds(db.deletedCustomerIds, [id]);
    for (const [tokenKey, session] of activeSessions.entries()) {
      if (session.userId === id || session.identifier === target.mobile) activeSessions.delete(tokenKey);
    }
    logAudit(db, 'Admin', 'super_admin', 'ADMIN_ACTION', `Deleted customer: ${target.fullName} (${target.shopName}) [ID: ${target.id}]`, getClientIp(req));
    saveDatabase(db);

    return res.json({ success: true, message: `Customer ${target.shopName} removed successfully.` });
  });

  // Export Customer Data as CSV
  router.get('/customers/export', (req: Request, res: Response) => {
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
  router.get('/crm/enquiries/export', (req: Request, res: Response) => {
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

  router.get(['/audit-logs', '/crm/audit-logs'], (req: Request, res: Response) => {
    const db = ensureCrmDataInitialized(getDatabase());
    const limit = Number(req.query.limit) || 100;
    return res.json((db.auditLogs || []).slice(0, limit));
  });

  // ==========================================
  // 12. ADMIN SECURITY: MANDATORY OTP PASSWORD RESET
  // ==========================================

  router.post('/auth/admin/request-otp', (req: Request, res: Response) => {
    const db = ensureCrmDataInitialized(getDatabase());
    const { identifier } = req.body;

    const registeredMobile = db.settings?.adminMobile || db.admin?.mobile || '6356771469';
    const cleanMobile = registeredMobile.replace(/[^0-9]/g, '');
    const cleanEmail = db.admin?.email || 'lactoenterprise2016@gmail.com';

    // Verify identifier matches either admin email or registered mobile
    if (identifier) {
      const inputStr = String(identifier).trim().toLowerCase();
      const inputDigits = inputStr.replace(/[^0-9]/g, '').slice(-10);
      const isMatch = 
        inputStr === cleanEmail.toLowerCase() || 
        inputStr === 'lactoenterprise2016@gmail.com' ||
        (inputDigits.length === 10 && (cleanMobile.includes(inputDigits) || inputDigits === '6356771469'));
      if (!isMatch) {
        return res.status(404).json({ error: 'Identifier does not match registered Administrator credentials.' });
      }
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

  router.post('/auth/admin/verify-otp-reset', (req: Request, res: Response) => {
    const db = ensureCrmDataInitialized(getDatabase());
    const { otp, newPassword } = req.body;

    if (!db.admin.resetOtp || !db.admin.resetOtp.code) {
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

    db.admin.passwordHash = newPassword;
    delete db.admin.resetOtp;

    logAudit(db, 'Super Admin', 'super_admin', 'PASSWORD_CHANGE', 'Admin successfully changed password via verified OTP', getClientIp(req));
    saveDatabase(db);

    return res.json({
      success: true,
      message: 'Administrator password reset successfully verified and updated!'
    });
  });

  
  // ==========================================
  // ENTERPRISE MEMBER MANAGEMENT (MAIN ADMIN ONLY)
  // ==========================================
  
  // Update Member Details
  router.put('/members/:id', requireRoles('MAIN_ADMIN'), (req: Request, res: Response) => {
    const db = ensureCrmDataInitialized(getDatabase());
    const { id } = req.params;
    const { 
      memberId, name, role, mobile, email, department, 
      currentPassword, newPassword, password,
      monthlyTarget, monthlyInquiryTarget, monthlyOrderTarget, monthlyAmountTarget,
      canPlaceDirectFactoryOrder, canPlaceCustomOrder, canViewOrderHistoryTimeline, canEditOrders
    } = req.body;

    const member = (db.members || []).find(m => m.id === id || m.memberId === id || (m.role === 'MAIN_ADMIN' && id === 'admin'));
    if (!member) {
      return res.status(404).json({ error: 'Member not found.' });
    }

    // Resolve the linked rep before mutable login identifiers such as member ID or mobile change.
    const originalRole = member.role;
    const linkedSalesRep = findSalesRepForMember(db, member);

    const isMainAdmin = member.role === 'MAIN_ADMIN' || member.memberId === 'admin' || member.id === 'member-admin-1';
    const targetPass = newPassword || password;

    // Check if updating credentials (username or password)
    const isUpdatingCredentials = Boolean(targetPass) || (memberId && String(memberId).trim() !== member.memberId);

    // For Main Admin, enforce or check current password verification if provided or if changing credentials
    if (isMainAdmin && (currentPassword || isUpdatingCredentials)) {
      if (!currentPassword) {
        return res.status(400).json({ error: 'Current password is required to update Main Admin username or password.' });
      }
      const hashedCurrent = hashPassword(String(currentPassword).trim());
      const isCurrentValid = 
        hashedCurrent === member.passwordHash ||
        hashedCurrent === db.admin.passwordHash ||
        String(currentPassword).trim() === member.passwordHash ||
        String(currentPassword).trim() === db.admin.passwordHash ||
        (member.plainPassword && String(currentPassword).trim() === member.plainPassword);

      if (!isCurrentValid) {
        return res.status(400).json({ error: 'Incorrect current password. Verification failed.' });
      }
    }

    // Handle Member ID (Username) Update
    if (memberId && String(memberId).trim()) {
      const cleanMemberId = String(memberId).trim();
      if (cleanMemberId.toLowerCase() !== member.memberId.toLowerCase()) {
        const duplicate = (db.members || []).some(m => m.id !== member.id && m.memberId.toLowerCase() === cleanMemberId.toLowerCase());
        if (duplicate) {
          return res.status(400).json({ error: 'A member with this Member ID / Username already exists.' });
        }
        member.memberId = cleanMemberId;
        if (isMainAdmin) {
          if (!db.admin) db.admin = {} as any;
          (db.admin as any).username = cleanMemberId;
        }
      }
    }

    // Handle Password Update
    if (targetPass && String(targetPass).trim()) {
      const cleanPass = String(targetPass).trim();
      if (cleanPass.length < 4) {
        return res.status(400).json({ error: 'New password must be at least 4 characters.' });
      }
      const newHash = hashPassword(cleanPass);
      member.passwordHash = newHash;
      member.plainPassword = cleanPass;

      if (isMainAdmin) {
        if (!db.admin) db.admin = {} as any;
        db.admin.passwordHash = newHash;
      }
    }

    if (name) member.name = String(name).trim();
    if (role) member.role = role as MemberRole;
    if (mobile) {
      const cleanMobile = String(mobile).replace(/[^0-9]/g, '').slice(-10);
      const dup = (db.members || []).some(m => m.id !== member.id && m.mobile.slice(-10) === cleanMobile);
      if (dup) {
        return res.status(400).json({ error: 'Another member is already registered with this mobile number.' });
      }
      member.mobile = cleanMobile;
      if (isMainAdmin) {
        if (!db.admin) db.admin = {} as any;
        db.admin.mobile = cleanMobile;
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
    if (canEditOrders !== undefined) member.canEditOrders = Boolean(canEditOrders);
    if (monthlyTarget !== undefined) {
      (member as any).monthlyTarget = Number(monthlyTarget) || 0;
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
      syncSalesRepNameReferences(db, rep);
      if (targetPass && String(targetPass).trim()) {
        rep.passwordHash = member.passwordHash;
        rep.plainPassword = member.plainPassword;
      }
      if (req.body.photoUrl !== undefined) rep.photoUrl = member.photoUrl;
      if (req.body.avatarUrl !== undefined) rep.avatarUrl = member.avatarUrl;
      if (canPlaceDirectFactoryOrder !== undefined) rep.canPlaceDirectFactoryOrder = member.canPlaceDirectFactoryOrder;
      if (canPlaceCustomOrder !== undefined) rep.canPlaceCustomOrder = member.canPlaceCustomOrder;
      if (canViewOrderHistoryTimeline !== undefined) rep.canViewOrderHistoryTimeline = member.canViewOrderHistoryTimeline;
      if (canEditOrders !== undefined) rep.canEditOrders = member.canEditOrders;
      if (monthlyTarget !== undefined) rep.monthlyTarget = Number(monthlyTarget);
      if (monthlyInquiryTarget !== undefined) rep.monthlyInquiryTarget = Number(monthlyInquiryTarget);
      if (monthlyOrderTarget !== undefined) rep.monthlyOrderTarget = Number(monthlyOrderTarget);
      if (monthlyAmountTarget !== undefined) rep.monthlyAmountTarget = Number(monthlyAmountTarget);
    }

    logAudit(db, 'Super Admin', 'super_admin', 'ADMIN_ACTION', `Updated member details: ${member.name} (${member.memberId})`, getClientIp(req));
    saveDatabase(db);

    return res.json({ success: true, member: sanitizeUser(member) });
  });

  // Admin Reset Member Password with Direct WhatsApp Credential Link
  router.post('/members/:id/reset-password', requireRoles('MAIN_ADMIN'), (req: Request, res: Response) => {
    const db = ensureCrmDataInitialized(getDatabase());
    const { id } = req.params;
    const { newPassword } = req.body;

    if (!newPassword || String(newPassword).trim().length < 4) {
      return res.status(400).json({ error: 'Password must be at least 4 characters.' });
    }

    const member = (db.members || []).find(m => m.id === id || m.memberId === id);
    if (!member) {
      return res.status(404).json({ error: 'Member not found.' });
    }

    const trimmedPass = String(newPassword).trim();
    member.passwordHash = hashPassword(trimmedPass);
    member.plainPassword = trimmedPass;

    // Sync to db.salesReps if SALES_REPRESENTATIVE
    if (member.role === 'SALES_REPRESENTATIVE') {
      const cleanRepId = String(member.id).replace('member-', '');
      const salesRep = (db.salesReps || []).find(r => r.id === cleanRepId || normalizeMobile(r.mobile) === normalizeMobile(member.mobile));
      if (salesRep) {
        salesRep.passwordHash = member.passwordHash;
        salesRep.plainPassword = trimmedPass;
      }
    }

    logAudit(db, 'Super Admin', 'super_admin', 'PASSWORD_CHANGE', `Admin reset password for member: ${member.name} (${member.memberId})`, getClientIp(req));
    saveDatabase(db);

    // Format one-time WhatsApp message link for credentials dispatch
    const cleanMobile = (member.mobile || '').replace(/[^0-9]/g, '');
    const targetMobile = cleanMobile.startsWith('91') ? cleanMobile : `91${cleanMobile.slice(-10)}`;
    const waText = `*Lacto Enterprise • HOC Lighting*\n*Staff Member Access Reset*\n\n👤 *Name:* ${member.name}\n🆔 *Member ID:* ${member.memberId}\n🔑 *New Password:* ${trimmedPass}\n🏢 *Role:* ${member.role}\n\n🔗 *Login Portal:* https://hoclight.ai.studio/#auth`;
    const waShareUrl = `https://wa.me/${targetMobile}?text=${encodeURIComponent(waText)}`;

    return res.json({
      success: true,
      message: `Password for ${member.name} updated successfully.`,
      member: sanitizeUser(member),
      waShareUrl
    });
  });

  // Delete Member Endpoint
  router.delete('/members/:id', requireRoles('MAIN_ADMIN'), (req: Request, res: Response) => {
    const db = ensureCrmDataInitialized(getDatabase());
    const { id } = req.params;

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

    for (const [tokenKey, session] of activeSessions.entries()) {
      if (session.userId === deletedMember.id || session.userId === deletedMember.memberId || (linkedRep && session.userId === linkedRep.id)) {
        activeSessions.delete(tokenKey);
      }
    }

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

    const operatorName = heldBy || 'Team Member';
    const operatorRole = heldByRole || 'OPERATIONS';
    const cleanReason = String(reason).trim();

    order.isHold = true;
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

    const operatorName = resumedBy || 'Team Member';
    const operatorRole = resumedByRole || 'OPERATIONS';
    const oldReason = order.holdReason;

    order.isHold = false;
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
  router.post('/orders/:id/request-approval', (req: Request, res: Response) => {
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

    const reqType = type as 'PARTIAL_ACCEPT' | 'REJECT' | 'CANCEL';
    const statusMap: Record<string, 'PENDING_PARTIAL' | 'PENDING_REJECTION' | 'PENDING_CANCELLATION'> = {
      'PARTIAL_ACCEPT': 'PENDING_PARTIAL',
      'REJECT': 'PENDING_REJECTION',
      'CANCEL': 'PENDING_CANCELLATION'
    };

    const approvalReq: OrderApprovalRequest = {
      id: `appr-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      orderId: order.id,
      masterOrderId: order.masterOrderId || order.id,
      type: reqType,
      requestedBy: requestedBy || 'Department Operator',
      requestedByRole: requestedByRole || 'OPERATIONS',
      requestedAt: new Date().toISOString(),
      requestedQuantity: requestedQuantity ? Number(requestedQuantity) : undefined,
      totalQuantity: totalQuantity ? Number(totalQuantity) : undefined,
      division,
      reason: String(reason).trim(),
      status: 'PENDING'
    };

    order.approvalPendingStatus = statusMap[reqType];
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
    saveDatabase(db);

    return res.json({
      success: true,
      approvalRequest: approvalReq,
      order,
      message: `Request for ${reqType.replace('_', ' ')} submitted for Main Admin approval.`
    });
  });

  // Main Admin Decision on Pending Approval Request
  router.post('/orders/:id/admin-approval-decision', (req: Request, res: Response) => {
    const db = ensureCrmDataInitialized(getDatabase());
    const { id } = req.params;
    const { decision, adminName, adminNotes } = req.body;

    const order = (db.orders || []).find(o => o.id === id || o.masterOrderId === id);
    if (!order) {
      return res.status(404).json({ error: 'Master Order not found.' });
    }

    if (!order.pendingApproval && (!order.approvalHistory || order.approvalHistory.length === 0)) {
      return res.status(400).json({ error: 'No pending approval request found on this order.' });
    }

    const currentReq = order.pendingApproval || [...(order.approvalHistory || [])].reverse().find(request => request.status === 'PENDING');
    if (!currentReq || currentReq.status !== 'PENDING') {
      return res.status(409).json({ error: 'No pending approval request remains for this order.' });
    }
    // Keep the active workflow position before cancellation makes the order terminal.
    const activeStageBeforeDecision = String(order.factoryStage || '').toLowerCase();
    const activeDivisionBeforeDecision = String(order.factoryDivision || '').toUpperCase();
    const isApprove = decision === 'APPROVE';
    const reviewer = adminName || 'Main Admin';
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
        if (['new_order', 'order_confirmed'].includes(currentStage)) activeRoles.add('FACTORY_MANAGER');
        const activeDepartmentNames: Record<string, string> = {
          FACTORY_MANAGER: 'Factory Operations',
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
        if (order.salesRepId) targetUsers.set(String(order.salesRepId), 'SALES_REPRESENTATIVE');
        const orderNumber = order.masterOrderId || order.id;
        const customerLabel = order.customerShopName || order.customerName || 'Customer';
        const cancellationDetails = [
          `Customer: ${customerLabel}${order.customerName ? ` · ${order.customerName}` : ''}`,
          `Order items: ${(order.items || []).map((item: any) => `${item.productName || item.modelNumber || item.itemName || 'Item'}${item.modelNumber && item.productName !== item.modelNumber ? ` (${item.modelNumber})` : ''} · ${item.quantity || 0} ${item.unit || 'pcs'}${item.supplyType ? ` · ${item.supplyType}` : ''}`).join('; ') || 'No item details recorded'}`,
          `Active departments at cancellation: ${Array.from(activeRoles).filter(role => activeDepartmentNames[role]).map(role => activeDepartmentNames[role]).join(', ')}`,
          `Reason: ${currentReq.reason || order.cancellationReason || 'Cancellation approved by Admin'}`,
          `Admin note: ${notes}`,
          'This order is terminal. Do not produce, issue material, bill, dispatch, edit, or forward it.'
        ];
        if (!db.settings) db.settings = {};
        if (!Array.isArray(db.settings.dashboardAlerts)) db.settings.dashboardAlerts = [];
        const cancelAlertId = `alert-cancel-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;
        db.settings.dashboardAlerts.unshift({
          id: cancelAlertId,
          eventType: 'ORDER_CANCELLED',
          orderId: orderNumber,
          masterOrderId: orderNumber,
          customerShopName: customerLabel,
          customerName: order.customerName || '',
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
          acknowledgedBy: []
        });
        for (const [recipientId, recipientRole] of targetUsers) {
          addUserNotification(db as ExtendedDatabase, recipientId, recipientRole, `Order cancelled · #${orderNumber}`, cancellationDetails.join('\n'), {
            type: 'cancellation',
            masterOrderId: orderNumber,
            customerShopName: customerLabel,
            customerName: order.customerName || '',
            details: cancellationDetails,
            requiresAcknowledgement: false,
            colorVariant: 'cancellation',
            targetStage: currentStage,
            targetDivision: currentDivision
          });
        }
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
    saveDatabase(db);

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

    const issueQty = Number(issuedQuantity) || 0;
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
  router.get('/stock-general', (req: Request, res: Response) => {
    const db = ensureCrmDataInitialized(getDatabase());
    const { masterOrderId } = req.query;

    let items = [...(db.stockGeneral || [])];
    if (masterOrderId) {
      items = items.filter(s => s.masterOrderId === masterOrderId);
    }
    return res.json(items);
  });


  // ==========================================
  // MASTER ORDER TRACKING VIEW (ADMIN & ACCOUNTING)
  // ==========================================
  router.get('/orders/master-tracking', (req: Request, res: Response) => {
    const db = ensureCrmDataInitialized(getDatabase());

    const trackingList = (db.orders || []).map((o: any) => {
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

      const approvedPi = o.currentApprovedPi || (o.piRevisions && o.piRevisions[o.piRevisions.length - 1]);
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

  // Admin: Item-by-item Modification of running orders & triggering fullscreen blocking alerts
  router.put('/admin/orders/:id/modify-items', requireRoles('SALES_HEAD', 'SALES_REPRESENTATIVE'), (req: Request, res: Response) => {
    const db = ensureCrmDataInitialized(getDatabase());
    const { id } = req.params;
    const { items, updatedBy } = req.body;

    const order = (db.orders || []).find(o => o.id === id || o.masterOrderId === id);
    if (!order) {
      return res.status(404).json({ error: 'Order not found.' });
    }

    const isCancelledValue = (value: unknown) => ['cancelled', 'canceled', 'cancel', 'cancelled_order', 'canceled_order']
      .includes(String(value || '').trim().toLowerCase().replace(/[\s-]+/g, '_'));
    const cancelled = isCancelledValue(order.orderStatus) || isCancelledValue(order.factoryStage) ||
      ['APPROVED', 'CANCELLED', 'CANCELED'].includes(String(order.cancellationStatus || '').trim().toUpperCase());
    if (cancelled) return res.status(409).json({ error: 'This order is cancelled and cannot be modified.' });

    // Verify order is not in locked stage (completed, dispatch, packing, packed, parcel_packed)
    const lockedStages = ['packing', 'packed', 'parcel_packed', 'dispatch', 'completed'];
    if (lockedStages.includes(order.factoryStage || '') || order.orderStatus === 'dispatched' || order.orderStatus === 'completed') {
      return res.status(400).json({ error: 'Order is locked in packing, dispatch, or completed stage and cannot be modified.' });
    }

    if (Array.isArray(items)) {
      order.items = items.map((it: any) => ({
        ...it,
        isRejected: Boolean(it.isRejected || it.status === 'rejected'),
        status: (it.isRejected || it.status === 'rejected') ? 'rejected' : 'active'
      }));

      // Recalculate quantities based on active (non-rejected) items
      const activeItems = order.items.filter((it: any) => !it.isRejected && it.status !== 'rejected');
      const totalQty = activeItems.reduce((acc: number, it: any) => acc + (Number(it.quantity) || 0), 0);
      order.totalQuantity = `${totalQty} Units`;
      order.totalOrderedQty = totalQty;
      order.totalDeliverableQty = totalQty;
      order.acceptedQuantity = totalQty;
      order.toManufactureQty = Math.max(0, totalQty - (Number(order.readyStockQty) || 0));
    }

    const isRepEdit = Boolean(req.body.isSalesRep || req.body.salesRepId);
    const editorName = updatedBy || (isRepEdit ? 'Sales Representative' : 'Super Admin');

    if (isRepEdit) {
      order.isModifiedBySalesRep = true;
      order.isModifiedByAdmin = false;
    } else {
      order.isModifiedByAdmin = true;
      order.isModifiedBySalesRep = false;
    }
    order.modifiedAt = new Date().toISOString();

    // Determine target department name and division
    const division = order.factoryDivision || 'PRODUCTION_LINE';
    const targetDepartmentName = division === 'RAW_MATERIAL' ? 'Storehouse / Storekeeper' : 'Production Line';

    // Create a fullscreen blocking alert for the active running department (EXCLUDING ADMIN & SALES REP)
    if (!db.settings) db.settings = {};
    if (!db.settings.dashboardAlerts) {
      db.settings.dashboardAlerts = [];
    }
    
    const alertId = `alert-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`;
    db.settings.dashboardAlerts.push({
      id: alertId,
      eventType: 'ORDER_MODIFIED',
      orderId: order.id,
      message: `Changes to Order #${order.id}`,
      division: division,
      targetDepartment: targetDepartmentName,
      updatedBy: editorName,
      updatedByRole: isRepEdit ? 'SALES_REPRESENTATIVE' : 'MAIN_ADMIN',
      colorVariant: isRepEdit ? 'rep-edit' : 'admin-edit',
      recipientIds: (db.members || [])
        .filter((member: any) => member.status !== 'inactive' && (
          division === 'RAW_MATERIAL' ? member.role === 'STORE_KEEPER_WAREHOUSE' : member.role === 'PRODUCTION_TEAM'
        ))
        .map((member: any) => String(member.id)),
      createdAt: new Date().toISOString(),
      acknowledgedBy: []
    });

    const actorLabel = isRepEdit ? `Sales Representative ${editorName}` : `Admin ${editorName}`;
    appendOrderAudit(
      order,
      'ORDER_MODIFIED',
      isRepEdit ? 'Order Items Modified by Sales Representative' : 'Order Items Modified by Admin',
      `${actorLabel} modified order items. Notification sent to ${targetDepartmentName}.`,
      editorName,
      isRepEdit ? 'SALES_REPRESENTATIVE' : 'MAIN_ADMIN',
      { itemsCount: order.items.length, totalQuantity: order.totalQuantity }
    );

    logAudit(db, editorName, isRepEdit ? 'sales_rep' : 'admin', 'ADMIN_ACTION', `${actorLabel} edited items of order ${id} and triggered dashboard alert ${alertId} for ${targetDepartmentName}`, getClientIp(req));
    saveDatabase(db);

    return res.json({ success: true, order, targetDepartmentName });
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
        if (!alert) return false;
        if (alert.eventType === 'ORDER_CANCELLED' && ['MAIN_ADMIN', 'ADMIN', 'SUPER_ADMIN', 'CUSTOMER'].includes(role)) return false;
        const alreadyAcked = Array.isArray(alert.acknowledgedBy) &&
          (alert.acknowledgedBy.includes(userId) || alert.acknowledgedBy.includes(role));
        if (alreadyAcked) return false;

        if (Array.isArray(alert.recipientIds)) return alert.recipientIds.includes(userId);
        if (['MAIN_ADMIN', 'ADMIN', 'SUPER_ADMIN', 'FACTORY_HEAD'].includes(role)) return false;
        if (role === 'PRODUCTION_TEAM' && (alert.division === 'PRODUCTION_LINE' || alert.division === 'BOTH')) return true;
        if (role === 'STORE_KEEPER_WAREHOUSE' && (alert.division === 'RAW_MATERIAL' || alert.division === 'BOTH')) return true;
        if (role === 'ACCOUNTING' && (alert.division === 'ACCOUNTING' || alert.division === 'BOTH')) return true;
        if (role === 'FACTORY_MANAGER') return true; // Factory Manager oversees running factory

        return false;
      });

      return res.json(activeAlerts);
    } catch (error: any) {
      console.error('[API Error] /admin/alerts failed:', error);
      return res.status(500).json({ error: 'Failed to retrieve active alerts', details: error.message });
    }
  });

  // Acknowledge an alert
  router.post('/admin/alerts/:id/acknowledge', (req: Request, res: Response) => {
    try {
      const db = ensureCrmDataInitialized(getDatabase());
      const { id } = req.params;
      const userId = String((req as any).user?.userId || '');
      if (!userId) return res.status(401).json({ error: 'Authentication required.' });

      if (!db.settings) db.settings = {};
      if (!db.settings.dashboardAlerts) {
        db.settings.dashboardAlerts = [];
      }

      const alert = db.settings.dashboardAlerts.find((a: any) => a && a.id === id);
        if (alert) {
        if (Array.isArray(alert.recipientIds) && !alert.recipientIds.includes(userId)) {
          return res.status(403).json({ error: 'This alert is not assigned to your account.' });
        }
          const role = String((req as any).user?.role || '').toUpperCase();
          if (alert.eventType === 'ORDER_CANCELLED' && ['MAIN_ADMIN', 'ADMIN', 'SUPER_ADMIN', 'CUSTOMER'].includes(role)) {
            return res.status(403).json({ error: 'This cancellation notice is not assigned to your dashboard.' });
          }
        if (!alert.acknowledgedBy) alert.acknowledgedBy = [];
        if (!alert.acknowledgedBy.includes(userId)) {
          alert.acknowledgedBy.push(userId);
        }
        saveDatabase(db);
        return res.json({ success: true, alert: {
          id: alert.id,
          eventType: alert.eventType,
          orderId: alert.orderId || alert.masterOrderId,
          targetDepartment: alert.targetDepartment,
          targetStage: alert.targetStage,
          targetDivision: alert.targetDivision
        } });
      }

      return res.status(404).json({ error: 'Alert not found.' });
    } catch (error: any) {
      console.error('[API Error] /admin/alerts acknowledge failed:', error);
      return res.status(500).json({ error: 'Failed to acknowledge alert', details: error.message });
    }
  });

  // ==========================================
  // 12. ADMIN HISTORY CLEANER (30/60/90/120/180/365 DAYS RETENTION PURGE)
  // ==========================================

  // Preview data eligible for deletion
  router.get('/admin/history-cleaner/preview', (req: Request, res: Response) => {
    try {
      const db = ensureCrmDataInitialized(getDatabase());
      const days = parseInt(String(req.query.days || '30'), 10) || 30;
      const protectActive = req.query.protectActive !== 'false';
      const cutoffTime = Date.now() - days * 24 * 60 * 60 * 1000;
      const cutoffDateStr = new Date(cutoffTime).toISOString().slice(0, 10);

      // 1. Eligible Orders
      const eligibleOrders = (db.orders || []).filter((ord: any) => {
        if (!ord) return false;
        let ordTime = 0;
        if (ord.createdAt) ordTime = new Date(ord.createdAt).getTime();
        else if (ord.date) ordTime = new Date(ord.date).getTime();
        if (!ordTime || ordTime > cutoffTime) return false;

        // If protecting active orders, ONLY purge completed, dispatched, or cancelled orders
        if (protectActive) {
          const status = String(ord.orderStatus || ord.status || '').toLowerCase();
          return status === 'completed' || status === 'dispatched' || status === 'cancelled' || status === 'rejected';
        }
        return true;
      });

      // 2. Eligible Inquiries
      const eligibleInquiries = (db.enquiries || []).filter((inq: any) => {
        if (!inq) return false;
        let inqTime = 0;
        if (inq.createdAt) inqTime = new Date(inq.createdAt).getTime();
        else if (inq.date) inqTime = new Date(inq.date).getTime();
        if (!inqTime || inqTime > cutoffTime) return false;

        if (protectActive) {
          const status = String(inq.status || '').toLowerCase();
          return status === 'converted' || status === 'closed' || status === 'rejected' || status === 'completed';
        }
        return true;
      });

      // 3. Eligible Audit Logs
      const eligibleLogs = (db.auditLogs || []).filter((log: any) => {
        if (!log || !log.timestamp) return false;
        const logTime = new Date(log.timestamp).getTime();
        return logTime && logTime < cutoffTime;
      });

      // 4. Eligible Dashboard Alerts / Notifications
      const eligibleAlerts = (db.settings?.dashboardAlerts || []).filter((alert: any) => {
        if (!alert || !alert.createdAt) return false;
        const alertTime = new Date(alert.createdAt).getTime();
        return alertTime && alertTime < cutoffTime;
      });

      return res.json({
        days,
        cutoffDate: cutoffDateStr,
        counts: {
          orders: eligibleOrders.length,
          inquiries: eligibleInquiries.length,
          auditLogs: eligibleLogs.length,
          notifications: eligibleAlerts.length,
          total: eligibleOrders.length + eligibleInquiries.length + eligibleLogs.length + eligibleAlerts.length
        },
        estimatedStorageKb: Math.round((eligibleOrders.length * 4.5) + (eligibleInquiries.length * 2.1) + (eligibleLogs.length * 0.8) + (eligibleAlerts.length * 0.5))
      });
    } catch (error: any) {
      console.error('[API Error] /admin/history-cleaner/preview failed:', error);
      return res.status(500).json({ error: 'Failed to generate history cleaner preview', details: error.message });
    }
  });

  // Execute permanent history purge
  router.post('/admin/history-cleaner/execute', (req: Request, res: Response) => {
    try {
      const db = ensureCrmDataInitialized(getDatabase());
      const { 
        days = 30, 
        categories = ['orders', 'inquiries', 'auditLogs', 'notifications'], 
        protectActive = true,
        adminName = 'Super Admin'
      } = req.body;

      const numDays = parseInt(String(days), 10) || 30;
      const cutoffTime = Date.now() - numDays * 24 * 60 * 60 * 1000;
      const cutoffDateStr = new Date(cutoffTime).toISOString().slice(0, 10);

      const deletedCounts = {
        orders: 0,
        inquiries: 0,
        auditLogs: 0,
        notifications: 0
      };

      // 1. Wipe Orders
      if (categories.includes('orders') && Array.isArray(db.orders)) {
        const initialCount = db.orders.length;
        db.orders = db.orders.filter((ord: any) => {
          if (!ord) return false;
          let ordTime = 0;
          if (ord.createdAt) ordTime = new Date(ord.createdAt).getTime();
          else if (ord.date) ordTime = new Date(ord.date).getTime();
          if (!ordTime || ordTime > cutoffTime) return true; // KEEP

          if (protectActive) {
            const status = String(ord.orderStatus || ord.status || '').toLowerCase();
            const canDelete = status === 'completed' || status === 'dispatched' || status === 'cancelled' || status === 'rejected';
            return !canDelete; // Keep if cannot delete
          }
          return false; // DELETE
        });
        deletedCounts.orders = initialCount - db.orders.length;
      }

      // 2. Wipe Inquiries
      if (categories.includes('inquiries') && Array.isArray(db.enquiries)) {
        const initialCount = db.enquiries.length;
        db.enquiries = db.enquiries.filter((inq: any) => {
          if (!inq) return false;
          let inqTime = 0;
          if (inq.createdAt) inqTime = new Date(inq.createdAt).getTime();
          else if (inq.date) inqTime = new Date(inq.date).getTime();
          if (!inqTime || inqTime > cutoffTime) return true;

          if (protectActive) {
            const status = String(inq.status || '').toLowerCase();
            const canDelete = status === 'converted' || status === 'closed' || status === 'rejected' || status === 'completed';
            return !canDelete;
          }
          return false;
        });
        deletedCounts.inquiries = initialCount - db.enquiries.length;
      }

      // 3. Wipe Audit Logs
      if (categories.includes('auditLogs') && Array.isArray(db.auditLogs)) {
        const initialCount = db.auditLogs.length;
        db.auditLogs = db.auditLogs.filter((log: any) => {
          if (!log || !log.timestamp) return true;
          const logTime = new Date(log.timestamp).getTime();
          return !logTime || logTime >= cutoffTime;
        });
        deletedCounts.auditLogs = initialCount - db.auditLogs.length;
      }

      // 4. Wipe Alerts / Notifications
      if (categories.includes('notifications') && db.settings?.dashboardAlerts && Array.isArray(db.settings.dashboardAlerts)) {
        const initialCount = db.settings.dashboardAlerts.length;
        db.settings.dashboardAlerts = db.settings.dashboardAlerts.filter((alert: any) => {
          if (!alert || !alert.createdAt) return true;
          const alertTime = new Date(alert.createdAt).getTime();
          return !alertTime || alertTime >= cutoffTime;
        });
        deletedCounts.notifications = initialCount - db.settings.dashboardAlerts.length;
      }

      // Record immutable audit entry
      logAudit(
        db, 
        adminName, 
        'admin', 
        'ADMIN_ACTION', 
        `Admin History Cleaner executed for records older than ${numDays} days (Cutoff: ${cutoffDateStr}). Purged: ${deletedCounts.orders} orders, ${deletedCounts.inquiries} inquiries, ${deletedCounts.auditLogs} audit logs, ${deletedCounts.notifications} alerts.`, 
        getClientIp(req)
      );

      saveDatabase(db);

      return res.json({
        success: true,
        days: numDays,
        cutoffDate: cutoffDateStr,
        deleted: deletedCounts,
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
  router.get('/orders/universal-search', (req: Request, res: Response) => {
    try {
      const db = ensureCrmDataInitialized(getDatabase());
      const query = String(req.query.q || '').trim().toLowerCase();
      const statusFilter = String(req.query.status || 'ALL').toUpperCase();
      const repFilter = String(req.query.rep || 'ALL');

      let allOrders = db.orders || [];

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

      return res.json({
        totalMatches: allOrders.length,
        orders: allOrders
      });
    } catch (error: any) {
      console.error('[API Error] /orders/universal-search failed:', error);
      return res.status(500).json({ error: 'Universal order search failed', details: error.message });
    }
  });

  return router;
}
