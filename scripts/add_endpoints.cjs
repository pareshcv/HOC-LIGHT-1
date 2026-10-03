const fs = require('fs');

let code = fs.readFileSync('server/crmServer.ts', 'utf8');

const newEndpoints = `
  // ==========================================
  // ENTERPRISE MEMBER MANAGEMENT (MAIN ADMIN ONLY)
  // ==========================================
  
  // Update Member Details
  router.put('/members/:id', requireRoles('MAIN_ADMIN'), (req: Request, res: Response) => {
    const db = ensureCrmDataInitialized(getDatabase());
    const { id } = req.params;
    const { name, role, mobile, email, department } = req.body;

    const member = (db.members || []).find(m => m.id === id || m.memberId === id);
    if (!member) {
      return res.status(404).json({ error: 'Member not found.' });
    }

    if (name) member.name = String(name).trim();
    if (role) member.role = role as MemberRole;
    if (mobile) {
      const cleanMobile = String(mobile).replace(/[^0-9]/g, '').slice(-10);
      // Check duplicate mobile with other members
      const dup = (db.members || []).some(m => m.id !== member.id && m.mobile.slice(-10) === cleanMobile);
      if (dup) {
        return res.status(400).json({ error: 'Another member is already registered with this mobile number.' });
      }
      member.mobile = cleanMobile;
    }
    if (email !== undefined) member.email = email ? String(email).trim().toLowerCase() : undefined;
    if (department !== undefined) member.department = department ? String(department).trim() : undefined;

    logAudit(db, 'Super Admin', 'super_admin', 'ADMIN_ACTION', \`Admin updated member details: \${member.name} (\${member.role})\`, getClientIp(req));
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

    logAudit(db, 'Super Admin', 'super_admin', 'PASSWORD_CHANGE', \`Admin reset password for member: \${member.name} (\${member.memberId})\`, getClientIp(req));
    saveDatabase(db);

    // Format one-time WhatsApp message link for credentials dispatch
    const cleanMobile = (member.mobile || '').replace(/[^0-9]/g, '');
    const targetMobile = cleanMobile.startsWith('91') ? cleanMobile : \`91\${cleanMobile.slice(-10)}\`;
    const waText = \`*Lacto Enterprise • HOC Lighting*\\n*Staff Member Access Reset*\\n\\n👤 *Name:* \${member.name}\\n🆔 *Member ID:* \${member.memberId}\\n🔑 *New Password:* \${trimmedPass}\\n🏢 *Role:* \${member.role}\\n\\n🔗 *Login Portal:* https://hoclight.ai.studio/#auth\`;
    const waShareUrl = \`https://wa.me/\${targetMobile}?text=\${encodeURIComponent(waText)}\`;

    return res.json({
      success: true,
      message: \`Password for \${member.name} updated successfully.\`,
      member: sanitizeUser(member),
      waShareUrl
    });
  });

  // Delete / Permanent Deactivate Member
  router.delete('/members/:id', requireRoles('MAIN_ADMIN'), (req: Request, res: Response) => {
    const db = ensureCrmDataInitialized(getDatabase());
    const { id } = req.params;

    const idx = (db.members || []).findIndex(m => m.id === id || m.memberId === id);
    if (idx === -1) {
      return res.status(404).json({ error: 'Member not found.' });
    }

    const member = db.members[idx];
    if (member.memberId === 'admin') {
      return res.status(403).json({ error: 'Primary Master Admin account cannot be deleted.' });
    }

    member.status = 'inactive';
    logAudit(db, 'Super Admin', 'super_admin', 'ADMIN_ACTION', \`Deactivated member: \${member.name} (\${member.memberId})\`, getClientIp(req));
    saveDatabase(db);

    return res.json({ success: true, message: \`Member \${member.name} deactivated.\` });
  });

  // ==========================================
  // FACTORY WORKFLOW: ORDER HOLD & RESUME ENGINE
  // ==========================================
  router.post('/orders/:id/hold', (req: Request, res: Response) => {
    const db = ensureCrmDataInitialized(getDatabase());
    const { id } = req.params;
    const { reason, heldBy } = req.body;

    if (!reason || !String(reason).trim()) {
      return res.status(400).json({ error: 'Hold reason is mandatory.' });
    }

    const order = (db.orders || []).find(o => o.id === id || o.masterOrderId === id);
    if (!order) {
      return res.status(404).json({ error: 'Master Order not found.' });
    }

    order.isHold = true;
    order.holdReason = String(reason).trim();
    order.holdBy = heldBy || 'Factory Operations';
    order.holdAt = new Date().toISOString();

    logAudit(db, order.holdBy, 'factory_manager', 'ADMIN_ACTION', \`Order \${order.id} placed ON HOLD: \${order.holdReason}\`, getClientIp(req));
    saveDatabase(db);

    return res.json({ success: true, order });
  });

  router.post('/orders/:id/resume', (req: Request, res: Response) => {
    const db = ensureCrmDataInitialized(getDatabase());
    const { id } = req.params;
    const { resumedBy } = req.body;

    const order = (db.orders || []).find(o => o.id === id || o.masterOrderId === id);
    if (!order) {
      return res.status(404).json({ error: 'Master Order not found.' });
    }

    const oldReason = order.holdReason;
    order.isHold = false;
    order.holdReason = undefined;
    order.holdBy = undefined;
    order.holdAt = undefined;

    logAudit(db, resumedBy || 'Factory Operations', 'factory_manager', 'ADMIN_ACTION', \`Order \${order.id} RESUMED from hold (Previous reason: \${oldReason || 'N/A'})\`, getClientIp(req));
    saveDatabase(db);

    return res.json({ success: true, order });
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
      id: \`mat-req-\${Date.now()}-\${Math.floor(Math.random() * 1000)}\`,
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
      id: \`notif-\${Date.now()}\`,
      recipientRole: 'STORE_KEEPER_WAREHOUSE',
      title: 'New Material / SKD Requisition',
      message: \`Requisition for \${newReq.requestedQuantity} \${newReq.requiredMaterial} on Order #\${order.masterOrderId || order.id}\`,
      type: 'factory',
      masterOrderId: order.masterOrderId || order.id,
      read: false,
      createdAt: new Date().toISOString()
    });

    logAudit(db, newReq.requesterName, 'factory_manager', 'ADMIN_ACTION', \`Created material requisition for Order \${order.id}: \${newReq.requiredMaterial} (\${newReq.requestedQuantity})\`, getClientIp(req));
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
        id: \`stock-\${Date.now()}-\${Math.floor(Math.random() * 1000)}\`,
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
      id: \`notif-\${Date.now()}\`,
      recipientRole: 'PRODUCTION_TEAM',
      title: 'Material Issued / Production Ready',
      message: \`\${issueQty} \${reqItem.requiredMaterial} issued for Order #\${reqItem.masterOrderId}.\`,
      type: 'factory',
      masterOrderId: reqItem.masterOrderId,
      read: false,
      createdAt: new Date().toISOString()
    });

    logAudit(db, reqItem.issuedBy, 'store_keeper', 'ADMIN_ACTION', \`Store issued \${issueQty} of \${reqItem.requiredMaterial} for Order #\${reqItem.masterOrderId}\`, getClientIp(req));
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
  // QC VERIFICATION ENGINE
  // ==========================================
  router.post('/orders/:id/qc-verify', (req: Request, res: Response) => {
    const db = ensureCrmDataInitialized(getDatabase());
    const { id } = req.params;
    const { 
      verifiedBy, 
      ledTypeMatch, actualLedType, 
      ledColorMatch, actualLedColor, 
      driverTypeMatch, actualDriverType, 
      threeInOneMatch, actualThreeInOne, 
      quantityMatch, actualQuantity,
      mismatchReason 
    } = req.body;

    const order = (db.orders || []).find(o => o.id === id || o.masterOrderId === id);
    if (!order) {
      return res.status(404).json({ error: 'Master Order not found.' });
    }

    const allMatch = Boolean(ledTypeMatch && ledColorMatch && driverTypeMatch && threeInOneMatch && quantityMatch);
    const qcRecord: QCRecord = {
      verifiedBy: verifiedBy || 'QC Inspector',
      verifiedAt: new Date().toISOString(),
      ledTypeMatch: Boolean(ledTypeMatch),
      actualLedType,
      ledColorMatch: Boolean(ledColorMatch),
      actualLedColor,
      driverTypeMatch: Boolean(driverTypeMatch),
      actualDriverType,
      threeInOneMatch: Boolean(threeInOneMatch),
      actualThreeInOne,
      quantityMatch: Boolean(quantityMatch),
      actualQuantity: actualQuantity ? Number(actualQuantity) : undefined,
      status: allMatch ? 'MATCH' : 'MISMATCH',
      mismatchReason: allMatch ? undefined : String(mismatchReason || 'Configuration mismatch detected')
    };

    if (order.items && order.items.length > 0) {
      order.items[0].qcRecord = qcRecord;
      if (allMatch) {
        order.items[0].qcPassedQuantity = order.items[0].acceptedQuantity || order.items[0].orderedQuantity || 50;
      }
    }

    if (allMatch) {
      order.factoryStage = 'qc_inspection';
    }

    logAudit(db, qcRecord.verifiedBy, 'production_team', 'ADMIN_ACTION', \`QC inspection executed for Order \${order.id}: \${qcRecord.status}\`, getClientIp(req));
    saveDatabase(db);

    return res.json({ success: true, qcRecord, order });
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
        products: (o.items || []).map((it: any) => \`\${it.modelNumber} (\${it.productName})\`).join(', '),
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
        billingStatus: o.billingStatus || 'BILLING_PENDING',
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
`;

// Insert new endpoints right before `return router;`
const retIdx = code.lastIndexOf('return router;');
if (retIdx !== -1) {
  code = code.substring(0, retIdx) + newEndpoints + '\n  return router;' + code.substring(retIdx + 'return router;'.length);
}

fs.writeFileSync('server/crmServer.ts', code);
console.log('Appended enterprise endpoints to crmServer.ts');
