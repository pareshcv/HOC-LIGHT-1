with open('server/crmServer.ts', 'r') as f:
    text = f.read()

# 1. Update /orders/:id/production-stock-check for mQty === 0 bypass
old_check_marker = "    order.readyStockQty = rQty;\n    order.toManufactureQty = mQty;\n    order.materialRequestedQty = mQty;\n    order.totalDeliverableQty = delivQty;\n    order.factoryStage = 'material_requested';\n    order.materialStatus = 'REQUESTED';"

if old_check_marker in text:
    p = text.find(old_check_marker)
    # Find the end of this block
    p_end = text.find("      });\n    }\n", p)
    if p_end != -1:
        p_end += len("      });\n    }\n")
        new_block = """    order.readyStockQty = rQty;
    order.toManufactureQty = mQty;
    order.materialRequestedQty = mQty;
    order.totalDeliverableQty = delivQty;

    if (mQty === 0) {
      // 0 to manufacture -> 100% ready stock available!
      // Bypasses SKD/Raw Material division completely and moves directly to QC stage!
      order.factoryStage = 'qc_queue';
      order.productionStatus = 'READY_STOCK_INSPECT';
      order.materialStatus = 'AVAILABLE_IN_STOCK';
      order.materialIssuedAt = new Date().toISOString();
      order.materialIssuedBy = 'Auto-Bypassed (Full Ready Stock)';
      logAudit(db, updatedBy || 'Production Supervisor', 'production_head', 'STOCK_CHECK_QC_BYPASS', `Order #${order.masterOrderId || order.id} has 0 to manufacture (${rQty} units in ready stock). Bypassed SKD/Store and routed directly to QC inspection.`, getClientIp(req));
    } else {
      order.factoryStage = 'material_requested';
      order.materialStatus = 'REQUESTED';

      const itemsDescription = activeItems.map((i: any) => {
        const needMake = i.toManufactureQty !== undefined ? i.toManufactureQty : mQty;
        const ready = i.readyStockQty || 0;
        return `${i.modelNumber} (${i.productName}): Ready ${ready} pcs, Need Make ${needMake} pcs`;
      }).join('; ');

      // Submit material request to Store Keeper for manufacturing qty ONLY
      if (!db.materialRequests) db.materialRequests = [];
      const existingReq = db.materialRequests.find(m => m.masterOrderId === (order.masterOrderId || order.id));
      if (existingReq) {
        existingReq.requestedQuantity = mQty;
        existingReq.balanceQuantity = mQty;
        existingReq.requiredMaterial = itemsDescription;
        existingReq.status = 'PENDING';
      } else {
        db.materialRequests.unshift({
          id: `mat-req-${Date.now()}`,
          masterOrderId: order.masterOrderId || order.id,
          productModel: order.productModel || activeItems[0]?.modelNumber || 'HOC Custom',
          materialType: order.orderType === 'SKD' ? 'SKD Kit / Housing' : 'Raw Materials & Components',
          requiredMaterial: itemsDescription,
          requestedQuantity: mQty,
          issuedQuantity: 0,
          balanceQuantity: mQty,
          status: 'PENDING',
          requestedBy: updatedBy || 'Production Team',
          requestedAt: new Date().toISOString()
        });
      }
    }
"""
        text = text[:p] + new_block + text[p_end:]
        print('Updated stock check bypass in server/crmServer.ts!')
    else:
        print('Could not find p_end')
else:
    print('Could not find old_check_marker')

# 2. Add reminder endpoints & clear-all endpoint before router.put('/crm/enquiries/:id/status'
anchor = "router.put('/crm/enquiries/:id/status'"
p_status = text.find(anchor)
if p_status != -1 and '/crm/enquiries/:id/reminder' not in text:
    reminder_endpoints = """  // ==========================================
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

  // WIPE ALL ORDERS & RESET DATA TO ZERO
  router.post('/crm/clear-all-orders-enquiries', (req: Request, res: Response) => {
    const db = ensureCrmDataInitialized(getDatabase());
    db.orders = [];
    db.enquiries = [];
    db.orderRequests = [];
    db.materialRequests = [];
    db.stockGeneral = [];
    db.stockJvRecords = [];
    db.approvalRequests = [];
    db.orderCounters = {};
    db.notifications = [];
    saveDatabase(db);
    return res.json({ success: true, message: 'All orders and test data reset to 0.' });
  });

  """
    text = text[:p_status] + reminder_endpoints + text[p_status:]
    print('Added reminder and clear endpoints to server/crmServer.ts!')

with open('server/crmServer.ts', 'w') as f:
    f.write(text)
print('Successfully saved server/crmServer.ts')
