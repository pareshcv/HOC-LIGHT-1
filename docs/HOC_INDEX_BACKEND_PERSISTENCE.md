# Source/Function Index — Backend, Persistence, Media and Types

Baseline: `583d553475cc779cf9cc72d0f907429288316e4e`. Static line-number index; use the complete route catalog in `docs/HOC_API_ROUTE_BASELINE.md`.

## `server.ts` (3005 lines)

**Named functions (70):** `requireAdminAuth` L147; `isMasterAdminToken` L167; `isAdminRole` L187; `requireMainAdminAuth` L206; `simulatorSceneFromRow` L222; `simulatorFromRows` L235; `validSimulatorId` L257; `getSimulatorRows` L261; `updates` L439; `isCredentialLogin` L509; `verifyUploadStorage` L557; `envPath` L558; `resolved` L567; `isOutsideDeploymentFolder` L572; `markerPath` L618; `markerRaw` L621; `markerData` L622; `markerPayload` L630; `sanitizedDirectoryLabel` L692; `determineUploadsDir` L701; `getAllCandidateUploadDirs` L722; `getWritableUploadsDir` L743; `syncLegacyUploadsToPersistentDirectory` L778; `calculatedSize` L853; `saveBase64Image` L912; `cleanPrefix` L942; `normalizeProductImages` L984; `prefix` L987; `normalizeSettings` L1008; `deleteUnusedImage` L1029; `getDatabase` L1109; `parsed` L1116; `getDbRevisionInfo` L1180; `saveDatabase` L1187; `createLocalSnapshot` L1232; `initHostingerMySQLSync` L1264; `isConfigured` L1324; `isConnected` L1334; `updated` L1385; `adminUser` L1500; `mergedDb` L1602; `isRequestAdmin` L1640; `isAdmin` L1661; `q` L1684; `savedUrl` L1765; `isR2` L1768; `warningMessage` L1770; `migrateLocalUrl` L1835; `normalized` L1909; `name` L2035; `buildPwaManifest` L2127; `summarizeStaffAccess` L2180; `nonAdminMembers` L2181; `previousMembers` L2220; `previousSalesReps` L2221; `saved` L2234; `isCustom` L2301; `updatedSettings` L2318; `isLastChunk` L2434; `rawFileName` L2448; `cleanFileSize` L2453; `cleanFileName` L2512; `mainAdminMember` L2644; `adminDbEmail` L2648; `adminMemberId` L2651; `isIdentifierValid` L2655; `hashedInput` L2668; `isPasswordValid` L2669; `start` L2897; `flushOnShutdown` L2980

**Exported types (1):** `StorageDiagnostics` L532

## `server.js` (31 lines)

**Named functions (0):** No named functions matched.

**Exported types (0):** None.

## `server/crmServer.ts` (9587 lines)

**Named functions (154):** `hashPassword` L165; `generateOtp` L719; `getIndianDateTime` L723; `generateEnterpriseOrderId` L735; `formatter` L737; `hh` L750; `min` L751; `dd` L752; `mm` L753; `yy` L754; `generateEnterpriseInquiryId` L786; `logAudit` L836; `appendOrderAudit` L864; `formattedDate` L876; `normalizeMobile` L892; `findMemberForSalesRep` L899; `findSalesRepForMember` L910; `syncSalesRepNameReferences` L921; `belongsToRep` L936; `ensureCrmDataInitialized` L954; `migratePass` L1042; `healPlainPassword` L1069; `mainAdminMember` L1091; `cleanStalePlainPassword` L1106; `isTest` L1129; `isRej` L1176; `revokeStaffSessions` L1225; `globalAccessLockDurationMs` L1231; `isGlobalAccessLockActive` L1236; `getSessionFilePath` L1241; `saveSessionsToDisk` L1250; `loadPersistedSessions` L1264; `generateSecureToken` L1293; `registerSession` L1297; `authenticateToken` L1319; `isCustomerVerificationRoute` L1330; `getDb` L1332; `isMemberInactive` L1429; `isRepInactive` L1430; `isCustInactive` L1431; `requireRoles` L1452; `user` L1454; `normalizeRole` L1458; `createCrmRouter` L1470; `addUserNotification` L1481; `requesterRole` L1503; `order` L1510; `isCancelledStatus` L1511; `getClientIp` L1524; `member` L1890; `isMobile` L1962; `isCustPassValid` L2250; `isRepValid` L2428; `isMemberValid` L2429; `matchUser` L2676; `isValidPass` L2684; `adminEmail` L2727; `adminMobile` L2728; `adminCustomUser` L2729; `isAdminIdentifier` L2731; `isPassValid` L2742; `isMemPass` L2790; `isCustomerPassValid` L2854; `isMatch` L2904; `sessionRole` L2949; `linkedRep` L3061; `actor` L3114; `actorMember` L3116; `isMainAdmin` L3120; `customers` L3125; `reps` L3126; `inquiries` L3135; `orders` L3140; `assignedInquiries` L3211; `assignedOrders` L3218; `convertedInquiries` L3224; `parseCleanQty` L3264; `parseInquiryItemsFromMessage` L3277; `isCustom` L3287; `resolvedSupply` L3290; `sanitizeInquiryMessage` L3433; `resolvedInstructions` L3490; `resolvedItems` L3496; `item` L3676; `isPiVerified` L3747; `enquiry` L3789; `existingOrder` L3872; `assignedRep` L3930; `isPiRequired` L3932; `isEmergency` L3934; `isLineList` L3968; `rep` L4176; `handleAttachInquiryPi` L4343; `cleanPhone` L4364; `enquiryIndex` L4443; `matchesTarget` L4696; `resolvedCustomItems` L4749; `activeItems` L5046; `resolvedAt` L5158; `authUser` L5186; `orderIndex` L5333; `actingUser` L5504; `handleEditPreFactoryOrder` L5761; `hasZeroToMake` L5853; `activeItemsForMat` L5883; `calculatedReady` L5990; `calculatedManufacture` L5994; `isDirectSkd` L6102; `iss` L6133; `issuedOrderId` L6260; `issuedCustomer` L6261; `issuedMessage` L6262; `checkedCount` L6946; `validRecords` L7005; `request` L7221; `safeMembers` L7321; `isSalesRole` L7345; `defaultHistoryAccess` L7351; `matchingRep` L7439; `cancelledOrder` L7523; `alert` L7528; `notif` L7549; `actorRole` L7859; `rows` L8057; `totalInquiries` L8090; `totalOrders` L8091; `totalConverted` L8092; `repEnqs` L8102; `repOrds` L8107; `convertedCount` L8113; `isUpdatingCredentials` L8285; `hashedCurrent` L8292; `isCurrentValid` L8293; `duplicate` L8309; `dup` L8341; `salesRep` L8432; `cleanMobile` L8443; `idx` L8461; `isApprove` L8695; `affectedMembers` L8809; `requests` L8894; `reqItem` L8975; `issueQty` L8980; `trackingList` L9063; `elapsedHours` L9067; `totalOrderedQty` L9078; `approvedPi` L9083; `biltyPhoto` L9084; `isCancelledValue` L9157; `isRepEdit` L9186; `eligibleOrders` L9338; `eligibleInquiries` L9354; `eligibleLogs` L9369; `eligibleAlerts` L9376

**Exported types (3):** `AppNotificationRecord` L44; `ExtendedDatabase` L68; `AuthSession` L1214

## `server/mysqlAdapter.ts` (2228 lines)

**Named functions (48):** `collectDeletedOrderIdsFromAuditLogs` L43; `resetMySQLPool` L53; `getMySQLConfig` L65; `parsed` L84; `isMySQLConfigured` L105; `testMySQLConnection` L111; `initMySQLPool` L198; `primaryHost` L211; `getMySQLStatusInfo` L491; `searchOrderItemSuggestions` L505; `saveOrderItemSuggestions` L525; `normalized` L537; `logAdminAuditAction` L554; `syncRelationalTables` L579; `saveToMySQL` L795; `saveToMySQLNow` L807; `isHocTest002` L847; `syncSingleProductToMySQL` L964; `markRecordAsDeleted` L1003; `unmarkRecordAsDeleted` L1028; `getDeletedRecordIds` L1039; `deleteProductFromMySQL` L1058; `syncSingleOrderToMySQL` L1072; `syncSingleEnquiryToMySQL` L1106; `syncSingleMemberToMySQL` L1139; `deleteEnquiryFromMySQL` L1192; `loadRelationalProducts` L1206; `loadRelationalEnquiries` L1266; `createdAt` L1286; `loadFullRelationalDatabase` L1316; `readJsonRows` L1371; `mergedProductsMap` L1465; `mergedProducts` L1508; `mergedEnquiriesMap` L1512; `mergedEnquiries` L1536; `mergedOrders` L1538; `recoverMissingMySQLRecords` L1596; `isTargeted` L1656; `maskName` L1831; `maskMobile` L1840; `maskEmail` L1847; `runMySQLReconciliationDiagnostic` L1858; `snapshotProducts` L1936; `snapshotEnquiries` L1937; `localProducts` L1938; `localEnquiries` L1939; `isTarget002` L2054; `isDivergent` L2095

**Exported types (6):** `MySQLConfig` L28; `ProductReconciliationDiff` L1735; `EnquiryReconciliationDiff` L1745; `FieldMismatch` L1756; `SpecialVerificationItem` L1764; `ReconciliationDiagnosticReport` L1776

## `server/mysqlConfigStore.ts` (118 lines)

**Named functions (6):** `getConfigDir` L13; `loadPersistentMySQLConfig` L31; `parsed` L36; `rawPortStr` L57; `savePersistentMySQLConfig` L94; `updated` L101

**Exported types (1):** `PersistentMySQLConfig` L4

## `server/firestoreSync.ts` (51 lines)

**Named functions (9):** `isQuotaExceeded` L3; `getFirestoreDb` L7; `syncDocToFirestore` L11; `deleteDocFromFirestore` L15; `batchSyncCollection` L19; `pullDatabaseFromFirestore` L23; `pushDatabaseToFirestore` L27; `scheduleFirestoreSync` L31; `getFirestoreSyncStatus` L35

**Exported types (0):** None.

## `server/persistenceUtils.ts` (46 lines)

**Named functions (4):** `flushMySQLWriteQueue` L10; `mergeRecordWithSnapshot` L24; `mergeRelationalRecords` L29; `mergeRelationalSettings` L43

**Exported types (0):** None.

## `server/r2Storage.ts` (164 lines)

**Named functions (11):** `getR2Config` L12; `accountId` L13; `accessKeyId` L14; `secretAccessKey` L15; `bucketName` L16; `publicUrl` L17; `isR2Configured` L25; `getS3Client` L31; `uploadToR2` L52; `deleteFromR2ByKey` L128; `isR2Url` L158

**Exported types (1):** `R2Config` L4

## `server/uploadStorageUtils.ts` (49 lines)

**Named functions (5):** `resolveHostingerPersistentUploadsDir` L8; `resolved` L9; `resolveHostingerDeploymentId` L24; `isPreviousDeploymentMarker` L44; `deploymentId` L46

**Exported types (0):** None.

## `server/orderItemSuggestionSeed.ts` (2085 lines)

**Named functions (0):** No named functions matched.

**Exported types (0):** None.

## `server/orderItemSuggestionUtils.ts` (16 lines)

**Named functions (3):** `normalizeOrderSuggestionType` L4; `normalized` L5; `normalizeOrderSuggestionValue` L12

**Exported types (1):** `OrderSuggestionType` L2

## `server/brochureGenerator.ts` (297 lines)

**Named functions (1):** `ensureDefaultBrochureExists` L5

**Exported types (0):** None.

## `server/customerDeletionUtils.ts` (24 lines)

**Named functions (2):** `addDeletedRecordIds` L1; `normalized` L5

**Exported types (0):** None.

## `server/lightingSimulatorUtils.ts` (95 lines)

**Named functions (7):** `hasEightValidSimulatorScenes` L5; `readJpegDimensions` L25; `marker` L32; `readPngDimensions` L47; `readWebpDimensions` L52; `validateSceneImageDataUrl` L73; `formats` L81

**Exported types (1):** `ValidatedSceneImage` L16

## `server/productPdfGenerator.ts` (386 lines)

**Named functions (2):** `generateProductPdf` L4; `isEven` L171

**Exported types (0):** None.

## `server/pwaIconGenerator.ts` (213 lines)

**Named functions (8):** `getDbDir` L115; `hasCustomIconSource` L123; `deleteCustomIconSource` L127; `getCustomIconSource` L137; `saveCustomIconSource` L148; `generatePwaIcons` L156; `isCustom` L180; `syncManifestFiles` L194

**Exported types (2):** `GeneratedIconsResult` L98; `GeneratorOptions` L107

## `src/types.ts` (1213 lines)

**Named functions (0):** No named functions matched.

**Exported types (45):** `ProductSpec` L1; `ProductVariant` L7; `ProductCustomBlock` L26; `Product` L36; `Category` L172; `ProductCategory` L181; `WhyChooseFeatureItem` L183; `AdvantageCardItem` L193; `ValueHighlightItem` L201; `CustomerReview` L209; `FooterCustomLink` L225; `WebsiteSettings` L233; `EnquiryStatus` L531; `EnquiryRecord` L541; `AdminUser` L606; `SalesRepresentative` L614; `Customer` L639; `OrderType` L670; `QCRecord` L672; `OrderItem` L689; `InquiryItemRow` L740; `OrderRecord` L765; `OrderApprovalRequest` L888; `OrderAuditTrailItem` L906; `StockJvRecord` L919; `HoldRecord` L949; `MaterialRequest` L962; `StockGeneralItem` L981; `MemberRole` L998; `MemberUser` L1007; `PIRevision` L1028; `DeliveryPart` L1043; `FactoryPhoto` L1054; `OrderRequestRecord` L1063; `AuditLogRecord` L1081; `OtpLogRecord` L1096; `RepPerformanceStats` L1107; `CrmStats` L1123; `WishlistItem` L1135; `ProductCompatibilityRule` L1154; `ModelCctRule` L1166; `ModelDriverRule` L1176; `WattageCctRule` L1186; `CctDriverRule` L1196; `ComprehensiveCompatibilityLogic` L1206

## Backend contract note

The router includes inline middleware and potentially anonymous route handlers omitted from this name-only index. Treat MySQL write and read-hydration checks, deletion tombstones, session revocation and all order lifecycle gates as protected dependencies.
