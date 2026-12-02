import { Routes, Route, Navigate } from 'react-router';
import { AuthProvider } from './AuthContext';
import { AdminGuard, SuperAdminGuard, VillageAdminGuard } from './AdminGuard';
import { AdminLayout } from './AdminLayout';
import { AdminLoginPage } from './AdminLoginPage';
import { AdminResetPage } from './AdminResetPage';
import { AdminSummaryPage } from './AdminSummaryPage';
import { AdminProductsPage } from './AdminProductsPage';
import { AdminCategoriesPage } from './AdminCategoriesPage';
import { AdminSettingsPage } from './AdminSettingsPage';
import { AdminWilayahPage } from './AdminWilayahPage';
import { AdminUnitsPage } from './AdminUnitsPage';
import { AdminOrdersPage } from './AdminOrdersPage';
import { AdminOrderFormPage } from './AdminOrderFormPage';
import { AdminPosPage } from './AdminPosPage';
import { AdminPurchaseOrdersPage } from './AdminPurchaseOrdersPage';
import { PurchaseOrderFormPage } from './PurchaseOrderFormPage';
import { AdminStockOpnamePage } from './AdminStockOpnamePage';
import { StockOpnameWorkPage } from './StockOpnameWorkPage';
import { AdminReportsPage } from './AdminReportsPage';
import { AdminPromoPage } from './AdminPromoPage';

export default function AdminApp({
  initialAuthState = null,
  initialSummary = null,
  initialStats = null,
  initialSalesReport = null,
  initialInventoryReport = null,
  initialReport = null,
  initialReportSection = null,
  initialOrders = null,
  initialOrderPage = 1,
  initialOrderStatus = 'all',
  initialOrderSearch = '',
  initialSelectedOrder = null,
  initialPosShift = undefined,
  initialPurchaseOrders = null,
  initialSuppliers = null,
  initialPurchaseOrder = null,
  initialStockOpnames = null,
  initialStockOpname = null,
  initialProducts = null,
  initialMasterProducts = null,
  initialProductTab = 'kdkmp',
  initialCategories = null,
  initialQuickPriceMode = false,
  initialVillage = null,
  initialQrDataUrl = '',
  initialSubdistricts = null,
  initialVillages = null,
  initialVillageAdmins = null,
  initialUnits = null,
  initialWilayahTab = 'kecamatan',
  initialPasswordModalOpen = false,
  initialVillagePage = 1,
  initialSubdistrictPage = 1,
  initialAdminPage = 1,
  initialProductPage = 1,
  initialCategoryPage = 1,
  initialUnitPage = 1,
}) {
  return (
    <AuthProvider initialState={initialAuthState}>
      <Routes>
        <Route path="login" element={<AdminLoginPage />} />
        <Route path="reset" element={<AdminResetPage />} />

        <Route
          element={
            <AdminGuard>
              <AdminLayout
                initialPasswordModalOpen={initialPasswordModalOpen}
              />
            </AdminGuard>
          }
        >
          <Route
            index
            element={
              <AdminSummaryPage
                initialSummary={initialSummary}
                initialStats={initialStats}
                initialSalesReport={initialSalesReport}
                initialInventoryReport={initialInventoryReport}
              />
            }
          />
          <Route
            path="pos"
            element={
              <VillageAdminGuard>
                <AdminPosPage
                  initialProducts={initialProducts}
                  initialVillage={initialVillage}
                  initialShift={initialPosShift}
                />
              </VillageAdminGuard>
            }
          />
          <Route
            path="transaksi"
            element={
              <AdminOrdersPage
                initialOrders={initialOrders}
                initialPage={initialOrderPage}
                initialStatus={initialOrderStatus}
                initialSearch={initialOrderSearch}
                initialSelectedOrder={initialSelectedOrder}
              />
            }
          />
          <Route
            path="transaksi/tambah"
            element={
              <VillageAdminGuard>
                <AdminOrderFormPage mode="create" />
              </VillageAdminGuard>
            }
          />
          <Route
            path="transaksi/:orderId/edit"
            element={
              <VillageAdminGuard>
                <AdminOrderFormPage mode="edit" />
              </VillageAdminGuard>
            }
          />
          <Route
            path="produk"
            element={
              <AdminProductsPage
                initialProducts={initialProducts}
                initialMasterProducts={initialMasterProducts}
                initialCategories={initialCategories}
                initialQuickPriceMode={initialQuickPriceMode}
                initialPage={initialProductPage}
                initialTab={initialProductTab}
              />
            }
          />
          <Route
            path="pembelian"
            element={
              <AdminPurchaseOrdersPage
                initialPurchaseOrders={initialPurchaseOrders}
                initialSuppliers={initialSuppliers}
              />
            }
          />
          <Route
            path="pembelian/tambah"
            element={
              <VillageAdminGuard>
                <PurchaseOrderFormPage
                  initialProducts={initialProducts}
                  initialSuppliers={initialSuppliers}
                />
              </VillageAdminGuard>
            }
          />
          <Route
            path="pembelian/:poId"
            element={
              <PurchaseOrderFormPage
                initialPo={initialPurchaseOrder}
                initialProducts={initialProducts}
                initialSuppliers={initialSuppliers}
              />
            }
          />
          <Route
            path="stock-opname"
            element={
              <AdminStockOpnamePage
                initialStockOpnames={initialStockOpnames}
                initialProducts={initialProducts}
              />
            }
          />
          <Route
            path="stock-opname/:opnameId"
            element={<StockOpnameWorkPage initialOpname={initialStockOpname} />}
          />
          <Route
            path="laporan"
            element={
              <AdminReportsPage
                initialReport={initialReport}
                initialSection={initialReportSection}
              />
            }
          />
          <Route
            path="promosi"
            element={
              <AdminPromoPage
                initialProducts={initialProducts}
                initialVillage={initialVillage}
              />
            }
          />
          <Route
            path="kategori"
            element={
              <AdminCategoriesPage
                initialCategories={initialCategories}
                initialProducts={initialProducts}
                initialPage={initialCategoryPage}
              />
            }
          />
          <Route
            path="pengaturan"
            element={
              <VillageAdminGuard>
                <AdminSettingsPage
                  initialVillage={initialVillage}
                  initialQrDataUrl={initialQrDataUrl}
                />
              </VillageAdminGuard>
            }
          />
          <Route
            path="satuan"
            element={
              <SuperAdminGuard>
                <AdminUnitsPage
                  initialUnits={initialUnits}
                  initialPage={initialUnitPage}
                />
              </SuperAdminGuard>
            }
          />
          <Route
            path="wilayah"
            element={
              <SuperAdminGuard>
                <AdminWilayahPage
                  initialSubdistricts={initialSubdistricts}
                  initialVillages={initialVillages}
                  initialVillageAdmins={initialVillageAdmins}
                  initialTab={initialWilayahTab}
                  initialVillagePage={initialVillagePage}
                  initialSubdistrictPage={initialSubdistrictPage}
                  initialAdminPage={initialAdminPage}
                />
              </SuperAdminGuard>
            }
          />
          <Route path="*" element={<Navigate to="/admin" replace />} />
        </Route>
      </Routes>
    </AuthProvider>
  );
}
