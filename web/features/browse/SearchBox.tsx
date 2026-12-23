import { Icon } from "@/components/ui/Icon";

export function SearchBox({ text, onType }: { text: string; onType: (text: string) => void }) {
  return (
    <form role="search" onSubmit={(event) => event.preventDefault()} className="relative mt-5">
      <label htmlFor="restaurant-search" className="mb-1.5 block font-semibold">Restaurant or dish</label>
      <Icon name="search" className="pointer-events-none absolute bottom-3 left-3 size-6" />
      <input id="restaurant-search" type="search" value={text} onChange={(event) => onType(event.target.value)}
        placeholder="Try dosa or biryani" autoComplete="off" enterKeyHint="search"
        className="h-12 w-full rounded-sm border border-edge bg-ticket pr-3 pl-11 text-lg placeholder:text-aubergine-soft" />
    </form>
  );
}
