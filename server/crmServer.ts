Warning: truncated output (original token count: 102634)
Total output lines: 9573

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
        const qNum = parseInt(String(it.quantity).rep…82634 tokens truncated…t.adminDecisionBy = reviewer;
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
