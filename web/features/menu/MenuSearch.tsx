import { useId, type Ref } from "react";
import { Icon } from "@/components/ui/Icon";

interface MenuSearchProps {
  text: string;
  onType: (text: string) => void;
  onClear: () => void;
  inputRef: Ref<HTMLInputElement>;
}

export function MenuSearch({ text, onType, onClear, inputRef }: MenuSearchProps) {
  const id = useId();
  return (
    <div className="relative min-w-0 flex-1">
      <label htmlFor={id} className="sr-only">Search this menu</label>
      <Icon name="search" className="pointer-events-none absolute top-1/2 left-3 size-5 -translate-y-1/2 text-aubergine-soft" />
      <input ref={inputRef} id={id} type="search" enterKeyHint="search" autoComplete="off" maxLength={100} value={text} onChange={(event) => onType(event.target.value)}
        placeholder="Search this menu" className="min-h-11 w-full rounded-sm border border-edge bg-ticket py-2 pr-12 pl-10 placeholder:text-aubergine-soft [&::-webkit-search-cancel-button]:hidden" />
      {text && (
        <button type="button" aria-label="Clear menu search" onClick={onClear} className="absolute top-0 right-0 flex size-11 items-center justify-center"><Icon name="close" /></button>
      )}
    </div>
  );
}
