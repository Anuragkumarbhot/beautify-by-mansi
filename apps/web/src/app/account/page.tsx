import { StoreHeader } from "@/components/store-header";
import { CustomerAccountDashboard } from "@/components/customer-account-dashboard";

export default function AccountPage() {
  return (
    <>
      <StoreHeader />
      <main className="account-page">
        <CustomerAccountDashboard />
      </main>
    </>
  );
}
