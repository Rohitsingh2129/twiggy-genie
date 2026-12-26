import { AddControl } from "@/components/AddControl";
import { DishRow } from "@/components/DishRow";
import { ButtonLink } from "@/components/ui/Button";
import { EmptyState, ErrorNote } from "@/components/ui/States";
import { CardGrid, CardGridSkeleton } from "@/features/search/CardGrid";
import { searchHref } from "@/lib/search";
import type { City, Dish } from "@/lib/types";

interface SuitableDishesProps {
  city: City;
  dishes: Dish[] | undefined;
  error: string | undefined;
  onRetry: () => void;
}

export function SuitableDishes({ city, dishes, error, onRetry }: SuitableDishesProps) {
  if (error) return <ErrorNote message={`These dishes didn't load. ${error}`} onRetry={onRetry} />;
  if (!dishes) return <DishesSkeleton />;
  if (dishes.length === 0) {
    return (
      <EmptyState title="Nothing suits you right now">
        <p>No open restaurant in {city} has a dish that fits your diet and allergies.</p>
        <ButtonLink href={searchHref({ tab: "restaurants" })}>See all restaurants</ButtonLink>
      </EmptyState>
    );
  }
  return <CardGrid isStrip>{dishes.map((dish) => <DishRow key={dish.id} dish={dish} look="card" action={<AddControl dish={dish} />} />)}</CardGrid>;
}

export const DishesSkeleton = () => <CardGridSkeleton isStrip look="dish" label="Loading dishes that suit you" />;
