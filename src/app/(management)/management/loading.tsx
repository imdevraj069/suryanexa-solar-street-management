import { CardSkeleton } from "@/components/ui/Skeleton";

export default function VendorRouteLoading() {
  return (
    <div className="space-y-4">
      <CardSkeleton />
      <CardSkeleton />
    </div>
  );
}
