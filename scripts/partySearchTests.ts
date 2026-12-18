import assert from 'node:assert/strict';
import { matchesPartySearch, matchesCustomerSearch } from '../src/utils/partySearch';
import { resolveInquiryCustomerAssignment } from '../server/inquiryCustomerAssignment';
import { buildCrmListQuery } from '../server/crmSqlRepo';
for (const query of ['J.J. Enterprise', 'J J Enterprise', 'JJEnterprise', 'jj enterprise']) {
  assert(matchesCustomerSearch(query, { shopName: 'J. J. Enterprise' }));
}
assert(matchesCustomerSearch('Ramesh Patel', { fullName: 'Ramesh Patel' }));
assert(matchesCustomerSearch('+91 98765 43210', { mobile: '9876543210' }));
assert(matchesCustomerSearch('Surat 395003', { city: 'Surat', pincode: '395003' }) === false);
assert(matchesCustomerSearch('395003', { deliveryAddresses: [{ pincode: '395003' }] }));
assert(!matchesPartySearch('Other', 'J J Enterprise'));
const customer = { id: 'c2', shopName: 'New Shop', fullName: 'New Person', mobile: '9876543210', assignedSalesRepId: 'r2' };
const inquiry = { id: 'i1', customerId: 'c1', shopName: 'Old Shop' };
const result = resolveInquiryCustomerAssignment(inquiry, 'c2', [customer], { role: 'ADMIN' }, [{ id: 'r2', name: 'Rep', mobile: '9999999999' }]);
assert('patch' in result && result.patch?.customerId === 'c2' && result.patch?.shopName === 'New Shop' && result.patch?.salesRepId === 'r2');
assert('error' in resolveInquiryCustomerAssignment(inquiry, 'c2', [customer], { role: 'SALES_REPRESENTATIVE', userId: 'r1' }));
assert('patch' in resolveInquiryCustomerAssignment(inquiry, 'c2', [customer], { role: 'SALES_REPRESENTATIVE', userId: 'member2' }, [{ id: 'r2', memberId: 'member2' }]));
assert('error' in resolveInquiryCustomerAssignment({ ...inquiry, status: 'converted' }, 'c2', [customer], { role: 'ADMIN' }));
const sql = buildCrmListQuery({ collection: 'enquiries', actor: { role: 'ADMIN' }, query: 'J.J. Enterprise' });
assert(sql.sql.includes('REGEXP_REPLACE') && sql.params.includes('%jjenterprise%'));
console.log('Party search and reassignment checks passed.');
