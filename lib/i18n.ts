import type { FoodCategory, GroceryUnit, StorageLocation } from './types';

export type Locale = 'en' | 'vi';

export const LOCALE_STORAGE_KEY = 'fridgekeeper_locale_v1';

export function getInitialLocale(): Locale {
  if (typeof window === 'undefined') return 'en';
  try {
    const saved = window.localStorage.getItem(LOCALE_STORAGE_KEY);
    if (saved === 'en' || saved === 'vi') return saved;
  } catch {
    // Ignore storage access errors
  }
  if (typeof navigator !== 'undefined' && navigator.language?.toLowerCase().startsWith('vi')) {
    return 'vi';
  }
  return 'en';
}

export function saveLocale(locale: Locale): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(LOCALE_STORAGE_KEY, locale);
  } catch {
    // Ignore storage access errors
  }
}

const en = {
  // Brand & common
  'app.name': 'FridgeKeeper',
  'app.tagline': 'Shared household fridge and pantry tracker',
  'app.loadingKitchen': 'Loading kitchen...',
  'common.cancel': 'Cancel',
  'common.close': 'Close',
  'common.dismiss': 'Dismiss',
  'common.undo': 'Undo',
  'common.add': 'Add',
  'common.empty': 'Empty',
  'common.packShort': 'pk',
  'common.today': 'Today',
  'common.daysAgo': '{days}d ago',
  'common.itemsCount': '{count} items',
  'common.perDay': '/day',
  'common.perWeek': '/wk',

  // Navigation
  'nav.primaryAria': 'Primary navigation',
  'nav.mobileAria': 'Mobile navigation',
  'nav.kitchen': 'Kitchen',
  'nav.shopping': 'Shopping',
  'nav.insights': 'Insights',
  'nav.history': 'History',
  'nav.scanReceipt': 'Scan Receipt',

  // Kitchen hero & toolbar
  'kitchen.title': 'Your Visual Fridge & Pantry',
  'kitchen.summary':
    '{active} stocked · {low} low stock · {expiring} expiring soon · {empty} empty',
  'kitchen.addItemBtn': 'Add Item',
  'kitchen.emptyTitle': 'Your kitchen is empty',
  'kitchen.emptyBody':
    'Scan a supermarket receipt or add individual groceries bought at the market.',
  'kitchen.useTodayOn': 'Use Today: On',
  'kitchen.useTodayMode': 'Use Today Mode',
  'kitchen.settingsBtn': 'Settings & Data',
  'kitchen.settingsAria': 'Open kitchen settings and export data',
  'kitchen.filterGroupAria': 'Filter items by stock status',
  'kitchen.filterAll': 'All',
  'kitchen.filterLow': 'Low ({count})',
  'kitchen.filterExpiring': 'Expiring ({count})',
  'kitchen.filterEmpty': 'Empty ({count})',
  'kitchen.paneGroupAria': 'Storage section view',
  'kitchen.paneBoth': 'Both',
  'kitchen.paneFridge': 'Fridge',
  'kitchen.paneCabinet': 'Cabinet',
  'kitchen.searchLabel': 'Search groceries',
  'kitchen.searchPlaceholder': 'Search item or translation...',
  'kitchen.alertExpiringOne': '1 item nearing estimated expiry',
  'kitchen.alertExpiringMany': '{count} items nearing estimated expiry',
  'kitchen.alertShoppingOne': '1 item ready for shopping list',
  'kitchen.alertShoppingMany': '{count} items ready for shopping list',
  'kitchen.viewShoppingList': 'View Shopping List',
  'kitchen.noFilterMatch': 'No items match your current search or filter.',
  'kitchen.resetFilters': 'Reset filters',
  'kitchen.loggedUsage': 'Logged {amount} of {name}',
  'kitchen.restockedToast': 'Restocked {name} to full',
  'kitchen.corruptBackupWarning':
    'Saved browser data could not be read and was backed up locally. Started with an empty kitchen.',
  'kitchen.saveFailedWarning':
    'Could not save changes to browser storage (storage may be full or blocked).',

  // VisualKitchen
  'vk.fridgeAria': 'Virtual Fridge and Freezer',
  'vk.fridgeTitle': 'Fridge & Freezer',
  'vk.fridgeSub': '{count} items · Drag items onto any shelf to move',
  'vk.fridgeSubTouch': '{count} items · Tap any item to view or move shelves',
  'vk.tapToLog': 'Tap any item to log use',
  'vk.freezer': 'Freezer',
  'vk.freezerHint': 'Drop frozen food or ice cream here',
  'vk.fridgeHeader': 'Fridge',
  'vk.shelfTop': 'Top Shelf · Dairy & Chilled',
  'vk.shelfTopHint': 'Milk, yogurt, cheese',
  'vk.shelfMid': 'Middle Shelf · Meat & Seafood',
  'vk.shelfMidHint': 'Chicken, beef, fish',
  'vk.shelfCrisper': 'Crisper Drawer · Fresh Veg & Fruit',
  'vk.shelfCrisperHint': 'Apples, greens, tomatoes',
  'vk.openDoor': 'Open Door',
  'vk.doorSub': 'Eggs · Drinks',
  'vk.doorRack': 'Door Rack {num}',
  'vk.emptyRack': 'Empty rack',
  'vk.cabinetAria': 'Wooden Pantry Cabinet',
  'vk.cabinetTitle': 'Wooden Pantry Cabinet',
  'vk.cabinetSub': '{count} dry & pantry items',
  'vk.roomTemp': 'Room Temp',
  'vk.cabTop': 'Shelf 1 · Rice, Bread & Noodles',
  'vk.cabTopHint': 'Drop rice, pasta, bread, instant noodles',
  'vk.cabMid': 'Shelf 2 · Canned Goods, Oil & Spices',
  'vk.cabMidHint': 'Drop canned goods, sauces, cooking oil, spices',
  'vk.cabBottom': 'Shelf 3 · Snacks, Cereal & Household',
  'vk.cabBottomHint': 'Drop cereal, snacks, cleaning supplies',
  'vk.tileAriaUse': '{name}, {qty} remaining, tap to log daily use',
  'vk.tileAriaDetail': '{name}, {qty} remaining, open details',
  'vk.pastShelfLifeTitle': 'Past estimated shelf life',
  'vk.estDaysLeftTitle': 'Est. {days}d left',
  'vk.tooltipLeft': 'Left: {qty}',
  'vk.tooltipBought': 'Bought: {date}',
  'vk.tooltipExpired': 'Past est. shelf life ({days}d)',

  // ItemDetailModal
  'detail.closeAria': 'Close item details',
  'detail.receiptLabel': 'On receipt:',
  'detail.outOfStockAlert': 'Out of stock. Added to Shopping List.',
  'detail.lowStockAlert': 'Low stock ({pct}% left)',
  'detail.expiredAlert': 'Past estimated shelf life ({days}d ago)',
  'detail.useSoonAlert': 'Use soon: about {days}d left (est. {shelfLife}d shelf life)',
  'detail.remaining': 'Remaining',
  'detail.ofInitial': 'of {qty}',
  'detail.pricePaid': 'Price Paid',
  'detail.purchased': 'Purchased',
  'detail.stockLevel': 'Stock level',
  'detail.quickDailyUse': 'Quick Daily Use',
  'detail.decreaseAria': 'Decrease {name} by {amount} {unit}',
  'detail.increaseAria': 'Increase {name} by {amount} {unit}',
  'detail.useAmount': 'Use {label}',
  'detail.restockFull': 'Restock full',
  'detail.customAmountLabel': 'Custom amount to use',
  'detail.unitLabel': 'Unit',
  'detail.logPartialUse': 'Log Partial Use',
  'detail.storageLocation': 'Storage Location',
  'detail.shelfZone': 'Shelf',
  'detail.locFridge': 'Fridge',
  'detail.locFreezer': 'Freezer (Top)',
  'detail.locCabinet': 'Wooden Cabinet',
  'detail.editItem': 'Edit details',
  'detail.saveChanges': 'Save changes',
  'detail.editNameEn': 'English Name',
  'detail.editNameVi': 'Vietnamese Name (optional)',
  'detail.editOriginalName': 'Receipt / Original Name',
  'detail.editQuantity': 'Remaining Qty',
  'detail.editInitialQuantity': 'Full / Initial Qty',
  'detail.editUnit': 'Unit',
  'detail.editCategory': 'Category',
  'detail.editPurchaseDate': 'Purchase Date',
  'detail.editShelfLifeDays': 'Est. Shelf Life (days)',
  'detail.editLineTotal': 'Total Price ({currency})',
  'detail.freezerShelfLifeNote': 'Freezer items automatically use frozen shelf life (90d).',
  'detail.removeConfirmPrompt': 'Remove this item?',
  'detail.confirmRemove': 'Confirm remove',
  'detail.removeItem': 'Remove item',
  'detail.done': 'Done',

  // QuickAddItemModal
  'quickAdd.title': 'Add Grocery Item',
  'quickAdd.subtitle':
    'Add an item directly to your fridge, freezer, or cabinet without creating a receipt',
  'quickAdd.closeAria': 'Close add item dialog',
  'quickAdd.nameLabel': 'Item Name',
  'quickAdd.namePlaceholder': 'e.g. Avocado, Chicken Breast, Soy Sauce',
  'quickAdd.priceOptional': 'Price (optional, {currency})',
  'quickAdd.submitBtn': 'Add to Kitchen',
  'quickAdd.errNameRequired': 'Please enter an item name.',
  'quickAdd.addedToast': 'Added {name} to {location}',

  // ReceiptScannerModal
  'scan.titleUpload': 'Upload Grocery Receipt',
  'scan.titleReview': 'Review & Edit Receipt Items',
  'scan.subUpload':
    'Photos are resized before upload and sent to our server and Google (Gemini) to read. Images are not saved.',
  'scan.subReview':
    'Check product names, quantities, and fridge or cabinet placement before stocking',
  'scan.closeAria': 'Close receipt scanner',
  'scan.step1': '1. Upload & Crop Photo',
  'scan.step2': '2. Review & Categorize',
  'scan.dropzoneTitle': 'Drop receipt photo here or click to browse',
  'scan.dropzoneSub': 'Photos are automatically resized (up to 4 MB upload)',
  'scan.uploadPhoto': 'Upload Photo',
  'scan.takePhoto': 'Take Photo',
  'scan.sortingRulesTitle': 'Sorting rules applied automatically',
  'scan.sortingRulesBody':
    'Fresh meat, fish, eggs, fresh dairy, fruit and vegetables go to the Fridge. Frozen items and ice cream go to the Freezer. Dry goods, noodles, spices, sauces, UHT/canned drinks, onions, garlic, potatoes and household items go to the Cabinet.',
  'scan.manualEntryLink': 'Skip photo and type receipt items manually',
  'scan.previewPlaceholder': 'Receipt Preview',
  'scan.rotateLeft': 'Rotate left',
  'scan.rotateRight': 'Rotate right',
  'scan.rotateLeftAria': 'Rotate receipt left 90 degrees',
  'scan.rotateRightAria': 'Rotate receipt right 90 degrees',
  'scan.crop': 'Crop',
  'scan.cropTop': 'Top {pct}%',
  'scan.cropBottom': 'Bottom {pct}%',
  'scan.cropLeft': 'Left {pct}%',
  'scan.cropRight': 'Right {pct}%',
  'scan.resetCrop': 'Reset crop',
  'scan.heicNote':
    'Preview and crop are unavailable for HEIC in this browser, but you can still scan it directly if under 4 MB.',
  'scan.noImageTitle': 'No receipt image yet',
  'scan.noImageSub': 'Choose a receipt photo or take one with your camera on the left',
  'scan.readingReceipt': 'Reading receipt...',
  'scan.scanReceiptBtn': 'Scan receipt',
  'scan.storeName': 'Store Name',
  'scan.storePlaceholder': "e.g. Jaya Grocer, Lotus's, AEON",
  'scan.purchaseDate': 'Purchase Date',
  'scan.currency': 'Currency',
  'scan.receiptTotal': 'Receipt Total',
  'scan.itemsSumMatch': 'Items sum ({sum}) matches receipt total ({total})',
  'scan.itemsSumDiff':
    'Items sum: {sum} | Receipt total: {total} (difference of {diff} is normal with tax, bags, or rounding)',
  'scan.colProductName': 'Product Name',
  'scan.colQty': 'Qty',
  'scan.colUnit': 'Unit',
  'scan.colUnitPrice': 'Unit Price',
  'scan.colLineTotal': 'Line Total',
  'scan.colStorage': 'Storage',
  'scan.colCategory': 'Category',
  'scan.colAction': 'Remove',
  'scan.itemNumber': 'Item #{num}',
  'scan.removeLine': 'Remove',
  'scan.removeLineAria': 'Remove line {name}',
  'scan.receiptPrintLabel': 'Receipt Print Name',
  'scan.receiptPrintPlaceholder': 'Receipt print name (e.g. MAGGI AYAM)',
  'scan.englishNameLabel': 'English Name',
  'scan.englishNamePlaceholder': 'English display name',
  'scan.vietnameseNameLabel': 'Vietnamese Name (optional)',
  'scan.vietnameseNamePlaceholder': 'Vietnamese name (optional)',
  'scan.addMissingItem': 'Add Missing Item',
  'scan.backToPhoto': 'Back to Photo',
  'scan.confirmStock': 'Confirm & Stock Kitchen ({count})',
  'scan.duplicateAlert':
    'This receipt matches an existing one ({store}, {date}, {total}). Add anyway?',
  'scan.addAnyway': 'Add anyway',
  'scan.errImageOnly': 'Please select an image file (JPG, PNG, WebP, or HEIC).',
  'scan.errReadFailed': 'Could not read that image file.',
  'scan.errRotateFailed': 'Could not rotate this image format in your browser.',
  'scan.errNoImage': 'Please upload or take a photo of a receipt first.',
  'scan.errHeicTooLarge':
    'This HEIC file is larger than 4 MB and could not be resized in this browser. Please retake or screenshot the receipt.',
  'scan.errTooLarge': 'Receipt image is too large (max 4 MB). Please crop or retake the photo.',
  'scan.errUnexpected': 'The server returned an unexpected response while scanning. Please try again.',
  'scan.errExtractFailed': 'Could not extract items from this receipt.',
  'scan.errTimeout': 'Scanning timed out after 60 seconds. Please try again or enter items manually.',
  'scan.errNetwork': 'Network error while scanning receipt. Check your connection and try again.',
  'scan.errDailyLimit':
    'You have reached today\'s receipt scan limit ({limit} scans/day). Please try again tomorrow.',
  'scan.errApiKeyMissing':
    'Receipt scanning is not configured on this server yet. You can still enter items manually.',
  'scan.errRateLimited':
    'Receipt scanning is temporarily busy. Please wait a moment and try again.',
  'scan.errEmptyResponse':
    'Could not read any text from this receipt photo. Please try a clearer photo.',
  'scan.errInvalidResponse':
    'Could not interpret the scan result. Please try again with a clearer photo.',
  'scan.errEmptyScan':
    'No grocery items were found in this receipt photo. Please try a clearer photo or enter items manually.',
  'scan.errUnsupportedFormat':
    'Unsupported image format. Please upload JPG, PNG, WebP, or HEIC.',
  'scan.errScanFailed':
    'Could not read this receipt image. Please try again or enter items manually.',
  'scan.errNoItems': 'Add at least one grocery item before confirming.',
  'scan.storageFridge': 'Fridge',
  'scan.storageFreezer': 'Freezer',
  'scan.storageCabinet': 'Cabinet',
  'scan.quotaLoading': 'Checking daily scan quota...',
  'scan.quotaRemaining': '{remaining}/{limit} receipt scans left today',
  'scan.quotaLimitReached':
    'Daily scan limit reached (0/{limit} left today). You can still enter items manually.',

  // SettingsModal
  'settings.title': 'Kitchen Settings & Data',
  'settings.subtitle':
    'Synced privately to your Google account with an offline copy on this browser',
  'settings.closeAria': 'Close settings',
  'settings.signedInAs': 'Signed in as',
  'settings.accountIsolationNote':
    'Private cloud kitchen for this account. Signing out clears this browser cache.',
  'settings.signOut': 'Sign out',
  'settings.signingOut': 'Signing out...',
  'settings.signOutError': 'Could not sign out. Please try again.',
  'settings.signOutUnsyncedWarn':
    'You have unsynced changes saved only on this device. Signing out clears browser storage and those changes will be lost. Export JSON or retry sync first.',
  'settings.confirmSignOutLoseData': 'Sign out anyway',
  'settings.displayPrefs': 'Display Preferences',
  'settings.languageTitle': 'Language',
  'settings.languageSub': 'Saved on this device only',
  'settings.visualsTitle': 'Shelf Item Visuals',
  'settings.visualsSub': 'Switch between flat cartoon illustrations and emoji icons',
  'settings.illustrated': 'Illustrated',
  'settings.emoji': 'Emoji',
  'settings.defaultCurrency': 'Default Currency (Manual Entry)',
  'settings.exportImportTitle': 'Export & Import Inventory',
  'settings.exportImportSub':
    'Back up your kitchen as JSON, or export items to CSV. Importing JSON replaces all current items, receipts, and logs; importing CSV adds items to your existing kitchen.',
  'settings.exportJson': 'Export JSON',
  'settings.exportCsv': 'Export CSV',
  'settings.importBtn': 'Import JSON (replace) / CSV (add)',
  'settings.exportedJson': 'Exported full inventory backup as JSON.',
  'settings.exportedCsv': 'Exported inventory items as CSV.',
  'settings.importedCsv': 'Added {count} items from CSV into your kitchen.',
  'settings.importedJson': 'Restored {count} items from JSON backup.',
  'settings.importJsonConfirm':
    'Replace the entire kitchen with {items} items and {receipts} receipts from this JSON file? Export JSON first if you want a backup of current data.',
  'settings.confirmReplace': 'Confirm replace',
  'settings.shelfOverridesTitle': 'Expiry Alert Overrides (Days)',
  'settings.shelfOverridesSub':
    "Leave empty to use each item's own estimate. Enter a number to override all items in that category; clear the box to remove the override.",
  'settings.defaultDaysPlaceholder': 'Default {days}d',
  'settings.showAllCategories': 'Show all {count} categories',
  'settings.showFewerCategories': 'Show fewer categories',
  'settings.resetTitle': 'Kitchen Data Reset',
  'settings.resetConfirm':
    'Clear all items, receipts, usage history, and manual shopping list from both this device and your synced cloud storage? Export JSON first if you want a backup.',
  'settings.confirmClear': 'Confirm clear kitchen',
  'settings.clearKitchen': 'Clear Kitchen',
  'settings.clearedMsg':
    'Cleared all inventory items, receipts, shopping list, and usage logs from this device and cloud storage.',
  'settings.errInvalidJson': 'Invalid JSON file. Please export a fresh backup first.',
  'settings.errInvalidJsonShape': 'JSON file does not match FridgeKeeper backup format.',
  'settings.errCsvEmpty': 'CSV file must include a header row and at least one item.',
  'settings.errCsvMissingName': 'CSV file needs a Name or English Name column.',
  'settings.errCsvNoItems': 'No valid grocery rows found in this CSV.',
  'settings.errImportRead': 'Could not read that file. Please try again.',
  'settings.errImportTooLarge': 'Import file is too large (max 5 MB).',

  // ShoppingListView
  'shop.title': 'Shopping List',
  'shop.subtitle': 'Automatically built from empty and low-stock items ·',
  'shop.leftToBuy': '{count} left to buy',
  'shop.copyList': 'Copy list',
  'shop.copiedList': 'Copied list',
  'shop.copyError': 'Could not copy to clipboard. Check browser clipboard permissions.',
  'shop.autoAria': 'Auto-generated restock items',
  'shop.autoTitle': 'Running Low & Empty',
  'shop.autoSub': 'Items below 20% or 1 unit remaining in your fridge or cabinet',
  'shop.wellStocked': 'Everything is well stocked',
  'shop.wellStockedSub': 'Items will appear here automatically as you log daily usage.',
  'shop.markInCartAria': 'Mark {name} as in cart',
  'shop.emptyLeft': 'Empty (0 left)',
  'shop.lowLeft': 'Low ({qty} left)',
  'shop.suggested': 'Suggested {qty}',
  'shop.restock': 'Restock',
  'shop.restockAria': 'Restock {name} back to full',
  'shop.extraAria': 'Extra shopping items',
  'shop.extraTitle': 'Extra Items to Buy',
  'shop.extraSub': 'Add one-off groceries not currently in your kitchen',
  'shop.clearChecked': 'Clear checked ({count})',
  'shop.itemNameLabel': 'Item name',
  'shop.itemNamePlaceholder': 'e.g. Avocados, Paper Towels',
  'shop.qtyLabel': 'Quantity',
  'shop.qtyPlaceholder': 'Qty',
  'shop.defaultQty': '1 pack',
  'shop.noExtras': 'No extra items added yet.',
  'shop.markBoughtAria': 'Mark {name} bought',
  'shop.removeManualAria': 'Remove {name} from shopping list',

  // InsightsDashboard
  'insights.title': 'Spending & Usage Insights',
  'insights.subtitleOne':
    'Grocery spend across 1 {currency} receipt · Updated automatically as you scan and use items',
  'insights.subtitleMany':
    'Grocery spend across {count} {currency} receipts · Updated automatically as you scan and use items',
  'insights.currencyFilterAria': 'Filter insights by currency',
  'insights.kpiWeek': 'Spent Last 7 Days',
  'insights.kpiWeekSub': 'Last 7 days',
  'insights.kpi30d': 'Spent Last 30 Days',
  'insights.kpi30dSub': 'Last 30 days',
  'insights.kpiTotal': 'Total Tracked Spend',
  'insights.kpiReceipts': '{count} receipts logged',
  'insights.kpiStock': 'Kitchen Stock',
  'insights.kpiAttention': '{count} need attention soon',
  'insights.spendingOverTimeAria': 'Spending over time',
  'insights.spendingBreakdown': 'Spending Breakdown',
  'insights.timeframeAria': 'Spending timeframe',
  'insights.perReceipt': 'Per Receipt',
  'insights.weekly': 'Weekly',
  'insights.monthly': 'Monthly',
  'insights.weeklyTotal': 'Weekly total',
  'insights.monthlyTotal': 'Monthly total',
  'insights.emptyChart': 'Scan your first receipt to chart grocery spending.',
  'insights.byCategoryAria': 'Spending by category',
  'insights.byCategoryTitle': 'Spending by Category',
  'insights.noCategoryData': 'No category spending data yet.',
  'insights.pieAria': 'Pie chart of grocery spending by category',
  'insights.totalLabel': 'Total',
  'insights.topUsedAria': 'Most used items and usage rate',
  'insights.topUsedTitle': 'Most-Used Items & Usage Rate',
  'insights.topUsedSub': 'Calculated from your daily usage logs',
  'insights.topUsedEmpty':
    'Use the +/- controls or "Use Today" mode on your kitchen shelves to track how fast you go through groceries.',
  'insights.usedTotalOne': '{amount} used total · 1 log',
  'insights.usedTotalMany': '{amount} used total · {count} logs',

  // HistoryView
  'history.title': 'Usage Log & Receipt History',
  'history.subtitle':
    'Every daily consumption entry and uploaded grocery bill saved in your kitchen',
  'history.usageAria': 'Daily usage log',
  'history.usageTitle': 'Daily Usage Log',
  'history.entriesCount': '{count} entries',
  'history.usageEmpty':
    'No usage logged yet. Tap any item in "Use Today" mode or use the +/- buttons to start logging.',
  'history.usedLine': 'Used {amount} · {date}',
  'history.undoAria': 'Undo usage of {name}',
  'history.itemRemovedNote': 'Item removed from shelves',
  'history.receiptsAria': 'Past grocery receipts',
  'history.receiptsTitle': 'Uploaded Receipts',
  'history.billsCount': '{count} bills',
  'history.receiptsEmpty':
    'No receipts uploaded yet. Click "Scan Receipt" to add your first grocery bill.',
  'history.itemsSumLabel': 'Items subtotal: {sum}',
  'history.deleteReceipt': 'Delete receipt',
  'history.deleteReceiptConfirm':
    'Delete this receipt from history? Items on shelves stay unchanged.',
  'history.confirmDelete': 'Confirm delete',

  // SignInGate
  'auth.checking': 'Checking sign-in status...',
  'auth.deniedTitle': 'Account not on the household allow-list',
  'auth.deniedWithEmail':
    '{email} is not allowed to open this kitchen. Ask the owner to add this Gmail address in Vercel settings.',
  'auth.deniedGeneric':
    'That Google account is not allowed to open this kitchen. Ask the owner to add your Gmail address in Vercel settings, or sign in with an approved account.',
  'auth.errorGeneric': 'Sign-in could not be completed ({code}). Please try again.',
  'auth.signOutSwitch': 'Sign out and switch account',
  'auth.signInGoogle': 'Sign in with Google',
  'auth.browserTipPrefix': 'Open this page in ',
  'auth.browserTipMiddle': ' or ',
  'auth.browserTipSuffix':
    '. Google blocks sign-in inside built-in browsers of chat apps like Zalo or Messenger.',
  'auth.errStartSignIn': 'Could not start Google sign-in. Please try again.',
  'auth.errMissingToken': 'Missing sign-in security token. Please try again.',
  'auth.errSignOut': 'Could not sign out. Please try again.',
  'auth.errPopupBlocked':
    'The Google sign-in window was blocked by your browser. Allow popups for this site or open it in Safari or Chrome.',
  'auth.errUnauthorizedDomain':
    'This web address is not yet authorized in Firebase Console (Authentication -> Settings -> Authorized domains).',
  'auth.errNotConfigured':
    'Firebase sign-in is not configured yet. Add the NEXT_PUBLIC_FIREBASE_* variables in Vercel settings.',
  'auth.errServerNotConfigured':
    'Server session secret is missing. Add AUTH_SESSION_SECRET in Vercel settings and redeploy.',

  // Cloud sync & legacy migration
  'sync.statusAria': 'Cloud sync status',
  'sync.syncing': 'Syncing...',
  'sync.synced': 'Synced to cloud',
  'sync.syncedTime': 'Synced at {time}',
  'sync.offline': 'Offline, saved on this device',
  'sync.pending': 'Changes waiting to sync',
  'sync.error': 'Sync failed, changes saved locally',
  'sync.payloadTooLarge':
    'Data exceeds cloud limit (900 KB). Export JSON backup and clear old receipts to resume sync.',
  'sync.retry': 'Retry sync',
  'sync.syncNow': 'Sync now',
  'sync.legacyTitle': 'Unsynced local kitchen data found',
  'sync.legacyConflictBody':
    'This browser has {localItems} local items from before cloud sync, while your Google account already has {cloudItems} items in the cloud. Export a JSON backup first, then choose how to continue.',
  'sync.legacyEmptyCloudBody':
    'This browser has {localItems} local items from before cloud sync. Export a JSON backup first if you like, then upload them to your private cloud kitchen or discard them.',
  'sync.legacyExportBtn': 'Export JSON backup',
  'sync.legacyExported': 'Backup exported',
  'sync.legacyMergeBtn': 'Merge with cloud',
  'sync.legacyUploadBtn': 'Upload to cloud',
  'sync.legacyUseCloudBtn': 'Use cloud data',
  'sync.legacyDiscardBtn': 'Discard local data',

  // Error boundary
  'error.title': 'Something went wrong',
  'error.body':
    'FridgeKeeper ran into an unexpected error while rendering this view. Reload to try again.',
  'error.tryAgain': 'Try again',
  'error.reloadPage': 'Reload page',
} as const;

export type TranslationKey = keyof typeof en;

const vi: Record<TranslationKey, string> = {
  // Brand & common
  'app.name': 'FridgeKeeper',
  'app.tagline': 'Quản lý tủ lạnh và tủ đồ khô cho gia đình',
  'app.loadingKitchen': 'Đang tải tủ bếp...',
  'common.cancel': 'Hủy',
  'common.close': 'Đóng',
  'common.dismiss': 'Ẩn',
  'common.undo': 'Hoàn tác',
  'common.add': 'Thêm',
  'common.empty': 'Hết',
  'common.packShort': 'gói',
  'common.today': 'Hôm nay',
  'common.daysAgo': '{days} ngày trước',
  'common.itemsCount': '{count} món',
  'common.perDay': '/ngày',
  'common.perWeek': '/tuần',

  // Navigation
  'nav.primaryAria': 'Điều hướng chính',
  'nav.mobileAria': 'Điều hướng điện thoại',
  'nav.kitchen': 'Tủ bếp',
  'nav.shopping': 'Cần mua',
  'nav.insights': 'Thống kê',
  'nav.history': 'Lịch sử',
  'nav.scanReceipt': 'Quét hóa đơn',

  // Kitchen hero & toolbar
  'kitchen.title': 'Tủ Lạnh & Ngăn Tủ Khô',
  'kitchen.summary':
    '{active} còn hàng · {low} sắp hết · {expiring} sắp hết hạn · {empty} đã hết',
  'kitchen.addItemBtn': 'Thêm món',
  'kitchen.emptyTitle': 'Tủ bếp của bạn đang trống',
  'kitchen.emptyBody':
    'Quét hóa đơn siêu thị hoặc thêm nhanh từng món bạn vừa mua ngoài chợ.',
  'kitchen.useTodayOn': 'Dùng hôm nay: Bật',
  'kitchen.useTodayMode': 'Dùng hôm nay',
  'kitchen.settingsBtn': 'Cài đặt & Dữ liệu',
  'kitchen.settingsAria': 'Mở cài đặt tủ bếp và xuất dữ liệu',
  'kitchen.filterGroupAria': 'Lọc món theo trạng thái',
  'kitchen.filterAll': 'Tất cả',
  'kitchen.filterLow': 'Sắp hết ({count})',
  'kitchen.filterExpiring': 'Sắp hết hạn ({count})',
  'kitchen.filterEmpty': 'Đã hết ({count})',
  'kitchen.paneGroupAria': 'Chọn khu vực hiển thị',
  'kitchen.paneBoth': 'Cả hai',
  'kitchen.paneFridge': 'Tủ lạnh',
  'kitchen.paneCabinet': 'Tủ khô',
  'kitchen.searchLabel': 'Tìm món trong bếp',
  'kitchen.searchPlaceholder': 'Tìm tên món hoặc tên gốc...',
  'kitchen.alertExpiringOne': '1 món sắp đến hạn ước tính',
  'kitchen.alertExpiringMany': '{count} món sắp đến hạn ước tính',
  'kitchen.alertShoppingOne': '1 món cần mua thêm',
  'kitchen.alertShoppingMany': '{count} món cần mua thêm',
  'kitchen.viewShoppingList': 'Xem danh sách cần mua',
  'kitchen.noFilterMatch': 'Không có món nào khớp với từ khóa hoặc bộ lọc đang chọn.',
  'kitchen.resetFilters': 'Xóa bộ lọc',
  'kitchen.loggedUsage': 'Đã ghi dùng {amount} {name}',
  'kitchen.restockedToast': 'Đã nạp đầy lại {name}',
  'kitchen.corruptBackupWarning':
    'Dữ liệu lưu trên trình duyệt bị lỗi và đã được sao lưu cục bộ. Tủ bếp bắt đầu lại từ trống.',
  'kitchen.saveFailedWarning':
    'Không thể lưu thay đổi vào bộ nhớ trình duyệt (bộ nhớ có thể đầy hoặc bị chặn).',

  // VisualKitchen
  'vk.fridgeAria': 'Tủ lạnh và ngăn đá',
  'vk.fridgeTitle': 'Tủ lạnh & Ngăn đá',
  'vk.fridgeSub': '{count} món · Kéo thả món sang kệ khác để di chuyển',
  'vk.fridgeSubTouch': '{count} món · Chạm vào món để xem hoặc chuyển kệ',
  'vk.tapToLog': 'Chạm vào món để trừ số lượng',
  'vk.freezer': 'Ngăn đá',
  'vk.freezerHint': 'Kéo đồ đông lạnh hoặc kem vào đây',
  'vk.fridgeHeader': 'Ngăn mát',
  'vk.shelfTop': 'Kệ trên · Sữa & Đồ mát',
  'vk.shelfTopHint': 'Sữa tươi, sữa chua, phô mai',
  'vk.shelfMid': 'Kệ giữa · Thịt & Hải sản',
  'vk.shelfMidHint': 'Thịt gà, thịt bò, cá tươi',
  'vk.shelfCrisper': 'Ngăn rau · Rau củ & Trái cây',
  'vk.shelfCrisperHint': 'Táo, rau xanh, cà chua',
  'vk.openDoor': 'Cánh cửa tủ',
  'vk.doorSub': 'Trứng · Đồ uống',
  'vk.doorRack': 'Kệ cửa {num}',
  'vk.emptyRack': 'Kệ trống',
  'vk.cabinetAria': 'Ngăn tủ đồ khô',
  'vk.cabinetTitle': 'Ngăn tủ đồ khô',
  'vk.cabinetSub': '{count} món khô & gia vị',
  'vk.roomTemp': 'Nhiệt độ phòng',
  'vk.cabTop': 'Kệ 1 · Gạo, Bánh mì & Mì khô',
  'vk.cabTopHint': 'Kéo gạo, mì gói, bún khô, bánh mì vào đây',
  'vk.cabMid': 'Kệ 2 · Đồ hộp, Dầu ăn & Gia vị',
  'vk.cabMidHint': 'Kéo nước tương, dầu ăn, gia vị, đồ hộp vào đây',
  'vk.cabBottom': 'Kệ 3 · Đồ ăn vặt & Gia dụng',
  'vk.cabBottomHint': 'Kéo ngũ cốc, bánh kẹo, đồ gia dụng vào đây',
  'vk.tileAriaUse': '{name}, còn {qty}, chạm để ghi đã dùng',
  'vk.tileAriaDetail': '{name}, còn {qty}, mở chi tiết',
  'vk.pastShelfLifeTitle': 'Quá hạn ước tính',
  'vk.estDaysLeftTitle': 'Còn khoảng {days} ngày',
  'vk.tooltipLeft': 'Còn: {qty}',
  'vk.tooltipBought': 'Mua: {date}',
  'vk.tooltipExpired': 'Quá hạn ước tính ({days} ngày)',

  // ItemDetailModal
  'detail.closeAria': 'Đóng chi tiết món',
  'detail.receiptLabel': 'Tên trên hóa đơn:',
  'detail.outOfStockAlert': 'Đã hết hàng. Đã thêm vào danh sách cần mua.',
  'detail.lowStockAlert': 'Sắp hết (còn {pct}%)',
  'detail.expiredAlert': 'Đã quá hạn ước tính ({days} ngày trước)',
  'detail.useSoonAlert': 'Nên dùng sớm: còn khoảng {days} ngày (hạn ước tính {shelfLife} ngày)',
  'detail.remaining': 'Còn lại',
  'detail.ofInitial': 'trên {qty}',
  'detail.pricePaid': 'Giá mua',
  'detail.purchased': 'Ngày mua',
  'detail.stockLevel': 'Lượng còn lại',
  'detail.quickDailyUse': 'Cập nhật nhanh',
  'detail.decreaseAria': 'Giảm {name} đi {amount} {unit}',
  'detail.increaseAria': 'Tăng {name} thêm {amount} {unit}',
  'detail.useAmount': 'Dùng {label}',
  'detail.restockFull': 'Nạp đầy lại',
  'detail.customAmountLabel': 'Nhập lượng muốn dùng',
  'detail.unitLabel': 'Đơn vị',
  'detail.logPartialUse': 'Ghi lượng đã dùng',
  'detail.storageLocation': 'Nơi cất giữ',
  'detail.shelfZone': 'Kệ cụ thể',
  'detail.locFridge': 'Ngăn mát tủ lạnh',
  'detail.locFreezer': 'Ngăn đá (trên)',
  'detail.locCabinet': 'Ngăn tủ đồ khô',
  'detail.editItem': 'Chỉnh sửa',
  'detail.saveChanges': 'Lưu thay đổi',
  'detail.editNameEn': 'Tên tiếng Anh',
  'detail.editNameVi': 'Tên tiếng Việt (tùy chọn)',
  'detail.editOriginalName': 'Tên gốc / trên hóa đơn',
  'detail.editQuantity': 'SL còn lại',
  'detail.editInitialQuantity': 'SL đầy ban đầu',
  'detail.editUnit': 'Đơn vị',
  'detail.editCategory': 'Nhóm hàng',
  'detail.editPurchaseDate': 'Ngày mua',
  'detail.editShelfLifeDays': 'Hạn dùng ước tính (ngày)',
  'detail.editLineTotal': 'Thành tiền ({currency})',
  'detail.freezerShelfLifeNote': 'Đồ trong ngăn đá tự động dùng hạn bảo quản đông lạnh (90 ngày).',
  'detail.removeConfirmPrompt': 'Xóa món này khỏi tủ?',
  'detail.confirmRemove': 'Xác nhận xóa',
  'detail.removeItem': 'Xóa món',
  'detail.done': 'Xong',

  // QuickAddItemModal
  'quickAdd.title': 'Thêm món nhanh',
  'quickAdd.subtitle':
    'Thêm trực tiếp 1 món vào tủ lạnh, ngăn đá hoặc tủ khô mà không tạo hóa đơn trong lịch sử',
  'quickAdd.closeAria': 'Đóng hộp thêm món',
  'quickAdd.nameLabel': 'Tên món',
  'quickAdd.namePlaceholder': 'VD: Bơ sáp, Ức gà, Nước tương',
  'quickAdd.priceOptional': 'Giá mua (tùy chọn, {currency})',
  'quickAdd.submitBtn': 'Thêm vào tủ',
  'quickAdd.errNameRequired': 'Vui lòng nhập tên món.',
  'quickAdd.addedToast': 'Đã thêm {name} vào {location}',

  // ReceiptScannerModal
  'scan.titleUpload': 'Tải lên hóa đơn đi chợ',
  'scan.titleReview': 'Kiểm tra & Chỉnh sửa món từ hóa đơn',
  'scan.subUpload':
    'Ảnh được thu nhỏ trước khi tải lên và gửi tới máy chủ của chúng tôi cùng Google (Gemini) để đọc. Ảnh không được lưu lại.',
  'scan.subReview':
    'Kiểm tra tên sản phẩm, số lượng và nơi cất (tủ lạnh / ngăn đá / tủ khô) trước khi lưu',
  'scan.closeAria': 'Đóng hộp quét hóa đơn',
  'scan.step1': '1. Tải & Cắt ảnh',
  'scan.step2': '2. Kiểm tra & Phân loại',
  'scan.dropzoneTitle': 'Thả ảnh hóa đơn vào đây hoặc bấm để chọn',
  'scan.dropzoneSub': 'Ảnh được tự động thu nhỏ (tối đa 4 MB khi tải lên)',
  'scan.uploadPhoto': 'Chọn ảnh',
  'scan.takePhoto': 'Chụp ảnh',
  'scan.sortingRulesTitle': 'Quy tắc phân loại tự động',
  'scan.sortingRulesBody':
    'Thịt tươi, cá, trứng, sữa tươi, rau củ và trái cây vào Tủ lạnh. Đồ đông lạnh và kem vào Ngăn đá. Đồ khô, mì gói, gia vị, nước tương, nước đóng chai, hành tỏi khoai tây và đồ gia dụng vào Tủ khô.',
  'scan.manualEntryLink': 'Bỏ qua ảnh và nhập tay danh sách món',
  'scan.previewPlaceholder': 'Xem trước hóa đơn',
  'scan.rotateLeft': 'Xoay trái',
  'scan.rotateRight': 'Xoay phải',
  'scan.rotateLeftAria': 'Xoay ảnh hóa đơn sang trái 90 độ',
  'scan.rotateRightAria': 'Xoay ảnh hóa đơn sang phải 90 độ',
  'scan.crop': 'Cắt ảnh',
  'scan.cropTop': 'Trên {pct}%',
  'scan.cropBottom': 'Dưới {pct}%',
  'scan.cropLeft': 'Trái {pct}%',
  'scan.cropRight': 'Phải {pct}%',
  'scan.resetCrop': 'Đặt lại khung cắt',
  'scan.heicNote':
    'Trình duyệt này không xem trước hoặc cắt được ảnh HEIC, nhưng bạn vẫn có thể quét trực tiếp nếu ảnh dưới 4 MB.',
  'scan.noImageTitle': 'Chưa có ảnh hóa đơn',
  'scan.noImageSub': 'Chọn ảnh hóa đơn hoặc chụp bằng camera ở bên trái',
  'scan.readingReceipt': 'Đang đọc hóa đơn...',
  'scan.scanReceiptBtn': 'Quét hóa đơn',
  'scan.storeName': 'Tên cửa hàng',
  'scan.storePlaceholder': "VD: Jaya Grocer, Lotus's, AEON",
  'scan.purchaseDate': 'Ngày mua',
  'scan.currency': 'Tiền tệ',
  'scan.receiptTotal': 'Tổng hóa đơn',
  'scan.itemsSumMatch': 'Tổng các món ({sum}) khớp với tổng hóa đơn ({total})',
  'scan.itemsSumDiff':
    'Tổng các món: {sum} | Tổng hóa đơn: {total} (chênh {diff} là bình thường do thuế, túi hoặc làm tròn)',
  'scan.colProductName': 'Tên sản phẩm',
  'scan.colQty': 'SL',
  'scan.colUnit': 'Đơn vị',
  'scan.colUnitPrice': 'Đơn giá',
  'scan.colLineTotal': 'Thành tiền',
  'scan.colStorage': 'Nơi cất',
  'scan.colCategory': 'Nhóm hàng',
  'scan.colAction': 'Xóa',
  'scan.itemNumber': 'Món #{num}',
  'scan.removeLine': 'Xóa',
  'scan.removeLineAria': 'Xóa dòng {name}',
  'scan.receiptPrintLabel': 'Tên in trên hóa đơn',
  'scan.receiptPrintPlaceholder': 'Tên in trên bill (VD: MAGGI AYAM)',
  'scan.englishNameLabel': 'Tên tiếng Anh',
  'scan.englishNamePlaceholder': 'Tên hiển thị tiếng Anh',
  'scan.vietnameseNameLabel': 'Tên tiếng Việt (tùy chọn)',
  'scan.vietnameseNamePlaceholder': 'Tên tiếng Việt (tùy chọn)',
  'scan.addMissingItem': 'Thêm món còn thiếu',
  'scan.backToPhoto': 'Quay lại ảnh',
  'scan.confirmStock': 'Xác nhận & Lưu vào tủ ({count})',
  'scan.duplicateAlert':
    'Hóa đơn này giống một hóa đơn đã lưu ({store}, {date}, {total}). Vẫn thêm tiếp?',
  'scan.addAnyway': 'Vẫn thêm',
  'scan.errImageOnly': 'Vui lòng chọn tệp ảnh (JPG, PNG, WebP hoặc HEIC).',
  'scan.errReadFailed': 'Không thể đọc tệp ảnh này.',
  'scan.errRotateFailed': 'Trình duyệt không xoay được định dạng ảnh này.',
  'scan.errNoImage': 'Vui lòng chọn hoặc chụp ảnh hóa đơn trước.',
  'scan.errHeicTooLarge':
    'Tệp HEIC này lớn hơn 4 MB và trình duyệt không thu nhỏ được. Vui lòng chụp lại hoặc chụp màn hình hóa đơn.',
  'scan.errTooLarge': 'Ảnh hóa đơn quá lớn (tối đa 4 MB). Vui lòng cắt bớt hoặc chụp lại.',
  'scan.errUnexpected': 'Máy chủ trả về phản hồi không hợp lệ khi quét. Vui lòng thử lại.',
  'scan.errExtractFailed': 'Không trích xuất được món nào từ hóa đơn này.',
  'scan.errTimeout': 'Quá 60 giây khi đọc hóa đơn. Vui lòng thử lại hoặc nhập tay.',
  'scan.errNetwork': 'Lỗi mạng khi quét hóa đơn. Vui lòng kiểm tra kết nối rồi thử lại.',
  'scan.errDailyLimit':
    'Bạn đã dùng hết lượt quét hóa đơn hôm nay ({limit} lượt/ngày). Vui lòng thử lại vào ngày mai.',
  'scan.errApiKeyMissing':
    'Máy chủ chưa cấu hình khóa quét hóa đơn. Bạn vẫn có thể nhập tay danh sách món.',
  'scan.errRateLimited':
    'Hệ thống quét hóa đơn đang tạm bận. Vui lòng đợi một lát rồi thử lại.',
  'scan.errEmptyResponse':
    'Không đọc được chữ từ ảnh hóa đơn này. Vui lòng chụp rõ hơn.',
  'scan.errInvalidResponse':
    'Không thể phân tích kết quả quét. Vui lòng thử lại với ảnh rõ hơn.',
  'scan.errEmptyScan':
    'Không tìm thấy món hàng nào trên hóa đơn này. Vui lòng chụp rõ hơn hoặc nhập tay.',
  'scan.errUnsupportedFormat':
    'Định dạng ảnh không được hỗ trợ. Vui lòng chọn JPG, PNG, WebP hoặc HEIC.',
  'scan.errScanFailed':
    'Không thể đọc ảnh hóa đơn này. Vui lòng thử lại hoặc nhập tay.',
  'scan.errNoItems': 'Hãy thêm ít nhất một món trước khi xác nhận.',
  'scan.storageFridge': 'Tủ lạnh',
  'scan.storageFreezer': 'Ngăn đá',
  'scan.storageCabinet': 'Tủ khô',
  'scan.quotaLoading': 'Đang kiểm tra lượt quét hôm nay...',
  'scan.quotaRemaining': 'Còn {remaining}/{limit} lượt quét hôm nay',
  'scan.quotaLimitReached':
    'Đã hết lượt quét hôm nay (còn 0/{limit}). Bạn vẫn có thể nhập tay danh sách món.',

  // SettingsModal
  'settings.title': 'Cài đặt & Dữ liệu tủ bếp',
  'settings.subtitle':
    'Đồng bộ riêng theo tài khoản Google và lưu bản đệm ngoại tuyến trên trình duyệt này',
  'settings.closeAria': 'Đóng cài đặt',
  'settings.signedInAs': 'Đang đăng nhập',
  'settings.accountIsolationNote':
    'Tủ mây riêng của tài khoản này. Khi đăng xuất, bản đệm trên trình duyệt sẽ được xóa sạch.',
  'settings.signOut': 'Đăng xuất',
  'settings.signingOut': 'Đang đăng xuất...',
  'settings.signOutError': 'Không thể đăng xuất. Vui lòng thử lại.',
  'settings.signOutUnsyncedWarn':
    'Bạn đang có thay đổi chưa đồng bộ lên đám mây. Nếu đăng xuất ngay, bộ nhớ cục bộ trên trình duyệt sẽ bị xóa và các thay đổi này sẽ mất. Hãy xuất sao lưu JSON hoặc thử đồng bộ lại trước.',
  'settings.confirmSignOutLoseData': 'Vẫn đăng xuất',
  'settings.displayPrefs': 'Tùy chọn hiển thị',
  'settings.languageTitle': 'Ngôn ngữ giao diện',
  'settings.languageSub': 'Chỉ lưu riêng trên thiết bị này',
  'settings.visualsTitle': 'Biểu tượng trên kệ',
  'settings.visualsSub': 'Chọn giữa hình vẽ minh họa và biểu tượng emoji',
  'settings.illustrated': 'Hình vẽ',
  'settings.emoji': 'Emoji',
  'settings.defaultCurrency': 'Tiền tệ mặc định (nhập tay)',
  'settings.exportImportTitle': 'Xuất & Nhập dữ liệu',
  'settings.exportImportSub':
    'Sao lưu toàn bộ tủ bếp ra JSON hoặc xuất danh sách món ra CSV. Nhập JSON sẽ thay thế toàn bộ dữ liệu hiện có; nhập CSV sẽ thêm món vào tủ hiện tại.',
  'settings.exportJson': 'Xuất JSON',
  'settings.exportCsv': 'Xuất CSV',
  'settings.importBtn': 'Nhập JSON (thay thế) / CSV (thêm)',
  'settings.exportedJson': 'Đã xuất tệp sao lưu JSON đầy đủ.',
  'settings.exportedCsv': 'Đã xuất danh sách món ra tệp CSV.',
  'settings.importedCsv': 'Đã thêm {count} món từ tệp CSV vào tủ bếp.',
  'settings.importedJson': 'Đã khôi phục {count} món từ bản sao lưu JSON.',
  'settings.importJsonConfirm':
    'Thay thế toàn bộ tủ bếp bằng {items} món và {receipts} hóa đơn từ tệp JSON này? Hãy xuất JSON trước nếu muốn giữ bản sao lưu hiện tại.',
  'settings.confirmReplace': 'Xác nhận thay thế',
  'settings.shelfOverridesTitle': 'Tùy chỉnh hạn dùng ước tính (ngày)',
  'settings.shelfOverridesSub':
    'Để trống để dùng hạn dùng riêng của từng món. Nhập số ngày để áp dụng cho cả nhóm; xóa trắng ô để bỏ ghi đè.',
  'settings.defaultDaysPlaceholder': 'Mặc định {days} ngày',
  'settings.showAllCategories': 'Hiện tất cả {count} nhóm hàng',
  'settings.showFewerCategories': 'Thu gọn nhóm hàng',
  'settings.resetTitle': 'Đặt lại dữ liệu tủ bếp',
  'settings.resetConfirm':
    'Xóa toàn bộ món ăn, hóa đơn, danh sách mua thêm và lịch sử dùng khỏi cả thiết bị này và bộ nhớ đám mây đã đồng bộ? Hãy xuất JSON trước nếu muốn sao lưu.',
  'settings.confirmClear': 'Xác nhận xóa hết',
  'settings.clearKitchen': 'Xóa sạch tủ bếp',
  'settings.clearedMsg':
    'Đã xóa toàn bộ món ăn, hóa đơn, danh sách mua thêm và lịch sử dùng khỏi thiết bị này và đám mây.',
  'settings.errInvalidJson': 'Tệp JSON không hợp lệ. Vui lòng xuất bản sao lưu mới.',
  'settings.errInvalidJsonShape': 'Tệp JSON không đúng định dạng sao lưu của FridgeKeeper.',
  'settings.errCsvEmpty': 'Tệp CSV cần có dòng tiêu đề và ít nhất một món.',
  'settings.errCsvMissingName': 'Tệp CSV cần cột Name hoặc English Name.',
  'settings.errCsvNoItems': 'Không tìm thấy dòng món hợp lệ nào trong tệp CSV này.',
  'settings.errImportRead': 'Không thể đọc tệp này. Vui lòng thử lại.',
  'settings.errImportTooLarge': 'Tệp nhập quá lớn (tối đa 5 MB).',

  // ShoppingListView
  'shop.title': 'Danh sách cần mua',
  'shop.subtitle': 'Tự động tạo từ các món đã hết hoặc sắp hết ·',
  'shop.leftToBuy': 'còn {count} món cần mua',
  'shop.copyList': 'Sao chép',
  'shop.copiedList': 'Đã sao chép',
  'shop.copyError': 'Không thể sao chép vào bộ nhớ tạm. Hãy kiểm tra quyền trình duyệt.',
  'shop.autoAria': 'Món tự động đề xuất mua lại',
  'shop.autoTitle': 'Sắp hết & Đã hết',
  'shop.autoSub': 'Các món còn dưới 20% hoặc còn 1 đơn vị trong tủ lạnh và tủ khô',
  'shop.wellStocked': 'Tủ bếp đang đầy đủ',
  'shop.wellStockedSub': 'Các món sẽ tự hiện ở đây khi bạn ghi dùng hằng ngày.',
  'shop.markInCartAria': 'Đánh dấu đã cho {name} vào giỏ',
  'shop.emptyLeft': 'Đã hết (còn 0)',
  'shop.lowLeft': 'Sắp hết (còn {qty})',
  'shop.suggested': 'Gợi ý mua {qty}',
  'shop.restock': 'Nạp đầy',
  'shop.restockAria': 'Nạp đầy lại {name}',
  'shop.extraAria': 'Món cần mua thêm',
  'shop.extraTitle': 'Món mua thêm ngoài danh sách',
  'shop.extraSub': 'Thêm nhanh đồ cần mua chưa có trong tủ',
  'shop.clearChecked': 'Xóa đã mua ({count})',
  'shop.itemNameLabel': 'Tên món cần mua',
  'shop.itemNamePlaceholder': 'VD: Bơ sáp, Khăn giấy bếp',
  'shop.qtyLabel': 'Số lượng',
  'shop.qtyPlaceholder': 'SL',
  'shop.defaultQty': '1 gói',
  'shop.noExtras': 'Chưa có món mua thêm nào.',
  'shop.markBoughtAria': 'Đánh dấu đã mua {name}',
  'shop.removeManualAria': 'Xóa {name} khỏi danh sách cần mua',

  // InsightsDashboard
  'insights.title': 'Thống kê Chi tiêu & Tiêu thụ',
  'insights.subtitleOne':
    'Chi tiêu từ 1 hóa đơn ({currency}) · Tự cập nhật khi bạn quét bill và ghi dùng món',
  'insights.subtitleMany':
    'Chi tiêu từ {count} hóa đơn ({currency}) · Tự cập nhật khi bạn quét bill và ghi dùng món',
  'insights.currencyFilterAria': 'Lọc thống kê theo đơn vị tiền tệ',
  'insights.kpiWeek': 'Chi tiêu 7 ngày qua',
  'insights.kpiWeekSub': '7 ngày gần nhất',
  'insights.kpi30d': 'Chi tiêu 30 ngày qua',
  'insights.kpi30dSub': '30 ngày gần nhất',
  'insights.kpiTotal': 'Tổng chi đã ghi',
  'insights.kpiReceipts': '{count} hóa đơn đã lưu',
  'insights.kpiStock': 'Món đang có',
  'insights.kpiAttention': '{count} món cần chú ý sớm',
  'insights.spendingOverTimeAria': 'Chi tiêu theo thời gian',
  'insights.spendingBreakdown': 'Biểu đồ chi tiêu',
  'insights.timeframeAria': 'Khung thời gian chi tiêu',
  'insights.perReceipt': 'Theo hóa đơn',
  'insights.weekly': 'Theo tuần',
  'insights.monthly': 'Theo tháng',
  'insights.weeklyTotal': 'Tổng tuần',
  'insights.monthlyTotal': 'Tổng tháng',
  'insights.emptyChart': 'Hãy quét hóa đơn đầu tiên để xem biểu đồ chi tiêu.',
  'insights.byCategoryAria': 'Chi tiêu theo nhóm hàng',
  'insights.byCategoryTitle': 'Chi tiêu theo nhóm hàng',
  'insights.noCategoryData': 'Chưa có dữ liệu chi tiêu theo nhóm hàng.',
  'insights.pieAria': 'Biểu đồ tròn chi tiêu theo nhóm hàng',
  'insights.totalLabel': 'Tổng cộng',
  'insights.topUsedAria': 'Món dùng nhiều và tốc độ tiêu thụ',
  'insights.topUsedTitle': 'Món dùng nhiều & Tần suất',
  'insights.topUsedSub': 'Tính từ lịch sử dùng hằng ngày',
  'insights.topUsedEmpty':
    'Dùng nút +/- hoặc bật chế độ "Dùng hôm nay" trên kệ để theo dõi tốc độ tiêu thụ.',
  'insights.usedTotalOne': 'Đã dùng {amount} · 1 lần ghi',
  'insights.usedTotalMany': 'Đã dùng {amount} · {count} lần ghi',

  // HistoryView
  'history.title': 'Lịch sử Dùng & Hóa đơn',
  'history.subtitle': 'Mọi lượt ghi dùng hằng ngày và hóa đơn đi chợ đã lưu trong tủ bếp',
  'history.usageAria': 'Lịch sử dùng hằng ngày',
  'history.usageTitle': 'Lịch sử dùng hằng ngày',
  'history.entriesCount': '{count} lượt',
  'history.usageEmpty':
    'Chưa có lượt dùng nào. Chạm món trong chế độ "Dùng hôm nay" hoặc dùng nút +/- để bắt đầu ghi.',
  'history.usedLine': 'Đã dùng {amount} · {date}',
  'history.undoAria': 'Hoàn tác lượt dùng {name}',
  'history.itemRemovedNote': 'Món không còn trên kệ',
  'history.receiptsAria': 'Hóa đơn đã tải lên',
  'history.receiptsTitle': 'Hóa đơn đã lưu',
  'history.billsCount': '{count} hóa đơn',
  'history.receiptsEmpty':
    'Chưa có hóa đơn nào. Bấm "Quét hóa đơn" để thêm hóa đơn đi chợ đầu tiên.',
  'history.itemsSumLabel': 'Tổng các món: {sum}',
  'history.deleteReceipt': 'Xóa hóa đơn',
  'history.deleteReceiptConfirm':
    'Xóa hóa đơn này khỏi lịch sử? Các món đang có trên kệ vẫn giữ nguyên.',
  'history.confirmDelete': 'Xác nhận xóa',

  // SignInGate
  'auth.checking': 'Đang kiểm tra trạng thái đăng nhập...',
  'auth.deniedTitle': 'Tài khoản chưa nằm trong danh sách gia đình',
  'auth.deniedWithEmail':
    '{email} chưa được cấp quyền mở tủ bếp này. Hãy nhờ chủ bếp thêm địa chỉ Gmail này trong cài đặt Vercel.',
  'auth.deniedGeneric':
    'Tài khoản Google này chưa được cấp quyền mở tủ bếp. Hãy nhờ chủ bếp thêm Gmail trong cài đặt Vercel, hoặc đăng nhập bằng tài khoản khác.',
  'auth.errorGeneric': 'Không thể hoàn tất đăng nhập ({code}). Vui lòng thử lại.',
  'auth.signOutSwitch': 'Đăng xuất và đổi tài khoản',
  'auth.signInGoogle': 'Đăng nhập bằng Google',
  'auth.browserTipPrefix': 'Hãy mở trang này bằng ',
  'auth.browserTipMiddle': ' hoặc ',
  'auth.browserTipSuffix':
    '. Google chặn đăng nhập bên trong trình duyệt tích hợp của Zalo hoặc Messenger.',
  'auth.errStartSignIn': 'Không thể bắt đầu đăng nhập Google. Vui lòng thử lại.',
  'auth.errMissingToken': 'Thiếu mã bảo mật đăng nhập. Vui lòng thử lại.',
  'auth.errSignOut': 'Không thể đăng xuất. Vui lòng thử lại.',
  'auth.errPopupBlocked':
    'Trình duyệt đang chặn cửa sổ đăng nhập Google. Hãy cho phép mở cửa sổ bật lên hoặc mở trang bằng Safari / Chrome.',
  'auth.errUnauthorizedDomain':
    'Tên miền này chưa được thêm vào Firebase Console (Authentication -> Settings -> Authorized domains).',
  'auth.errNotConfigured':
    'Chưa cấu hình đăng nhập Firebase. Hãy điền các biến NEXT_PUBLIC_FIREBASE_* trên Vercel.',
  'auth.errServerNotConfigured':
    'Thiếu khóa phiên phía máy chủ. Hãy thêm biến AUTH_SESSION_SECRET trên Vercel rồi Redeploy.',

  // Cloud sync & legacy migration
  'sync.statusAria': 'Trạng thái đồng bộ đám mây',
  'sync.syncing': 'Đang đồng bộ...',
  'sync.synced': 'Đã đồng bộ đám mây',
  'sync.syncedTime': 'Đã đồng bộ lúc {time}',
  'sync.offline': 'Ngoại tuyến, đã lưu trên máy',
  'sync.pending': 'Có thay đổi chờ đồng bộ',
  'sync.error': 'Đồng bộ lỗi, đã lưu trên máy',
  'sync.payloadTooLarge':
    'Dữ liệu vượt giới hạn đám mây (900 KB). Hãy xuất sao lưu JSON và xóa bớt hóa đơn cũ để tiếp tục đồng bộ.',
  'sync.retry': 'Thử đồng bộ lại',
  'sync.syncNow': 'Đồng bộ ngay',
  'sync.legacyTitle': 'Phát hiện dữ liệu bếp cũ trên trình duyệt',
  'sync.legacyConflictBody':
    'Trình duyệt này có {localItems} món lưu cục bộ từ trước khi bật đồng bộ mây, trong khi tài khoản Google của bạn đã có {cloudItems} món trên mây. Hãy xuất tệp sao lưu JSON trước rồi chọn cách tiếp tục.',
  'sync.legacyEmptyCloudBody':
    'Trình duyệt này có {localItems} món lưu cục bộ từ trước khi bật đồng bộ mây. Bạn có thể xuất tệp sao lưu JSON trước, rồi tải lên tủ mây riêng hoặc bỏ dữ liệu cũ.',
  'sync.legacyExportBtn': 'Xuất sao lưu JSON',
  'sync.legacyExported': 'Đã xuất bản sao lưu',
  'sync.legacyMergeBtn': 'Gộp với dữ liệu mây',
  'sync.legacyUploadBtn': 'Tải lên đám mây',
  'sync.legacyUseCloudBtn': 'Dùng dữ liệu trên mây',
  'sync.legacyDiscardBtn': 'Bỏ dữ liệu cũ',

  // Error boundary
  'error.title': 'Đã xảy ra lỗi',
  'error.body':
    'FridgeKeeper gặp sự cố ngoài ý muốn khi hiển thị màn hình này. Hãy tải lại để thử tiếp.',
  'error.tryAgain': 'Thử lại',
  'error.reloadPage': 'Tải lại trang',
};

export const TRANSLATIONS: Record<Locale, Record<TranslationKey, string>> = {
  en,
  vi,
};

export function t(
  locale: Locale,
  key: TranslationKey,
  vars?: Record<string, string | number>
): string {
  const template = TRANSLATIONS[locale][key] ?? TRANSLATIONS.en[key];
  if (!vars) return template;
  return template.replace(/\{(\w+)\}/g, (match, varName: string) =>
    vars[varName] !== undefined ? String(vars[varName]) : match
  );
}

const CATEGORY_LABELS_VI: Record<FoodCategory, string> = {
  dairy: 'Sữa & Chế phẩm sữa',
  meat: 'Thịt & Gia cầm',
  seafood: 'Hải sản',
  produce: 'Rau củ & Trái cây',
  eggs: 'Trứng',
  drinks: 'Đồ uống',
  frozen: 'Đông lạnh & Kem',
  grains: 'Gạo, Mì & Ngũ cốc',
  bakery: 'Bánh mì & Bánh',
  canned: 'Đồ hộp & Đóng lọ',
  sauces: 'Nước chấm & Sốt',
  snacks: 'Đồ ăn vặt',
  spices_oil: 'Dầu ăn & Gia vị',
  household: 'Đồ gia dụng',
  other: 'Khác',
};

const CATEGORY_LABELS_EN: Record<FoodCategory, string> = {
  dairy: 'Dairy & Cheese',
  meat: 'Meat & Poultry',
  seafood: 'Seafood',
  produce: 'Fruits & Vegetables',
  eggs: 'Eggs',
  drinks: 'Drinks & Juice',
  frozen: 'Frozen & Ice Cream',
  grains: 'Rice, Pasta & Grains',
  bakery: 'Bakery & Bread',
  canned: 'Canned & Jarred',
  sauces: 'Sauces & Condiments',
  snacks: 'Snacks & Cereal',
  spices_oil: 'Oil & Spices',
  household: 'Household & Supplies',
  other: 'Other Groceries',
};

export function getCategoryLabel(category: FoodCategory, locale: Locale): string {
  return locale === 'vi'
    ? (CATEGORY_LABELS_VI[category] ?? category)
    : (CATEGORY_LABELS_EN[category] ?? category);
}

export function getLocationLabel(location: StorageLocation, locale: Locale): string {
  if (locale === 'vi') {
    if (location === 'FRIDGE') return 'Tủ lạnh';
    if (location === 'FREEZER') return 'Ngăn đá';
    return 'Tủ khô';
  }
  if (location === 'FRIDGE') return 'Fridge';
  if (location === 'FREEZER') return 'Freezer';
  return 'Cabinet';
}

export function getUnitLabel(unit: GroceryUnit, locale: Locale): string {
  if (locale === 'vi') {
    if (unit === 'pack') return 'gói';
    if (unit === 'pcs') return 'cái';
  }
  return unit;
}

const LANGUAGE_LABELS_VI: Record<string, string> = {
  en: 'Tiếng Anh',
  vi: 'Tiếng Việt',
  ja: 'Tiếng Nhật',
  ko: 'Tiếng Hàn',
  zh: 'Tiếng Trung',
  ms: 'Tiếng Mã Lai',
  th: 'Tiếng Thái',
  es: 'Tiếng Tây Ban Nha',
  fr: 'Tiếng Pháp',
  de: 'Tiếng Đức',
  id: 'Tiếng Indonesia',
};

const LANGUAGE_LABELS_EN: Record<string, string> = {
  en: 'English',
  vi: 'Vietnamese',
  ja: 'Japanese',
  ko: 'Korean',
  zh: 'Chinese',
  ms: 'Malay',
  th: 'Thai',
  es: 'Spanish',
  fr: 'French',
  de: 'German',
  id: 'Indonesian',
};

export function getLanguageLabel(code: string, locale: Locale): string {
  const key = (code || 'en').toLowerCase();
  if (locale === 'vi') {
    return LANGUAGE_LABELS_VI[key] ?? key.toUpperCase();
  }
  return LANGUAGE_LABELS_EN[key] ?? key.toUpperCase();
}

export function getShelfZoneLabel(zone: string, locale: Locale): string {
  if (locale === 'vi') {
    const viMap: Record<string, string> = {
      freezer: 'Ngăn đá',
      fridge_top: 'Kệ trên (Sữa & Đồ mát)',
      fridge_mid: 'Kệ giữa (Thịt & Hải sản)',
      fridge_crisper: 'Ngăn rau (Rau củ & Trái cây)',
      fridge_door: 'Cánh cửa tủ (Trứng & Đồ uống)',
      cabinet_top: 'Kệ 1 (Gạo, Bánh mì & Mì khô)',
      cabinet_mid: 'Kệ 2 (Đồ hộp, Dầu ăn & Gia vị)',
      cabinet_bottom: 'Kệ 3 (Đồ ăn vặt & Gia dụng)',
    };
    return viMap[zone] ?? zone;
  }
  const enMap: Record<string, string> = {
    freezer: 'Freezer',
    fridge_top: 'Top Shelf (Dairy & Chilled)',
    fridge_mid: 'Middle Shelf (Meat & Seafood)',
    fridge_crisper: 'Crisper Drawer (Veg & Fruit)',
    fridge_door: 'Door Rack (Eggs & Drinks)',
    cabinet_top: 'Shelf 1 (Rice, Bread & Noodles)',
    cabinet_mid: 'Shelf 2 (Canned, Oil & Spices)',
    cabinet_bottom: 'Shelf 3 (Snacks & Household)',
  };
  return enMap[zone] ?? zone;
}

