import { CardSkeleton } from "@/components/ui/Skeleton";

export default function TraderRouteLoading() {
  return (
    <div className="space-y-4">
      <CardSkeleton />
      <CardSkeleton />
    </div>
  );
}
