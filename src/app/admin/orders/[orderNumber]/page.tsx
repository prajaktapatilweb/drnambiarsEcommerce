import { AdminOrderDetailClient } from "@/components/admin/AdminOrderDetailClient";

export default async function AdminOrderDetailPage({
  params,
}: {
  params: Promise<{ orderNumber: string }>;
}) {
  const { orderNumber } = await params;
  return <AdminOrderDetailClient orderNumber={orderNumber} />;
}
