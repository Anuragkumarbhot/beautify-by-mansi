import { StoreHeader } from "@/components/store-header";
import { CustomerOrdersDashboard } from "@/components/customer-orders-dashboard";

export default function CustomerOrdersPage() {
  return (
    <>
      <StoreHeader />
      <main className="account-page">
        <CustomerOrdersDashboard />
      </main>
    </>
  );
}
