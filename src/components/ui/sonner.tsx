import { Toaster as SonnerToaster, toast as sonnerToast } from "sonner";

export function Toaster() {
  return <SonnerToaster richColors closeButton position="bottom-right" expand={true} />;
}

export function toast(title: string, opts?: { description?: string }) {
  sonnerToast(title, { description: opts?.description });
}
