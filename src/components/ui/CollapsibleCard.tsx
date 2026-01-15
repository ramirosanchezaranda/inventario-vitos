import { useState } from "react";
import { Card, CardHeader, CardTitle, CardContent } from "./card";

interface CollapsibleCardProps {
  title: string;
  children: React.ReactNode;
}

export function CollapsibleCard({ title, children }: CollapsibleCardProps) {
  const [open, setOpen] = useState(false);
  return (
    <Card>
      <CardHeader className="flex items-center justify-between cursor-pointer select-none" onClick={() => setOpen(o => !o)}>
        <CardTitle>{open ? "▼" : "▶"} {title}</CardTitle>
      </CardHeader>
      {open && <CardContent>{children}</CardContent>}
    </Card>
  );
}
