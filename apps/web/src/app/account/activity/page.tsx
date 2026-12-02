import { StoreHeader } from "@/components/store-header";
import { CustomerActivityDashboard } from "@/components/customer-activity-dashboard";

export default function CustomerActivityPage() {
  return (
    <>
      <StoreHeader />
      <main className="account-page">
        <CustomerActivityDashboard />
      </main>
    </>
  );
}
