import { useMemo, useState } from "react";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import type { Flavor } from "../lib/types";

type Props = {
  flavors: Flavor[];
  selected: string | null;
  onSelect: (name: string) => void;
};

export default function FlavorPicker({ flavors, selected, onSelect }: Props) {
  const [q, setQ] = useState("");

  const filtered = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (!s) return flavors;
    return flavors.filter(f => f.name.toLowerCase().includes(s));
  }, [q, flavors]);

  return (
    <div className="space-y-2">
      <Input
        placeholder="Buscar gusto… ( / )"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        aria-label="Buscar gusto"
        className="h-8 text-sm"
      />

      {/* Botones más compactos */}
      <div className="flex flex-wrap gap-1.5">
        {filtered.map(f => (
          <Button
            key={f.id}
            type="button"
            variant={selected === f.name ? "success" : "secondary"}
            size="sm"
            className="h-7 px-2.5 text-xs min-w-[90px]"
            onClick={() => onSelect(f.name)}
          >
            {selected === f.name ? "✓ " : ""}{f.name}
          </Button>
        ))}
      </div>

      <div className="text-[10px] text-muted-foreground leading-tight">
        Tip: elegí gusto y escaneá.
      </div>
    </div>
  );
}
