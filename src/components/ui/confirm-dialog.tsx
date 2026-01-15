import * as React from "react"
import { Button } from "./button"

type ConfirmDialogProps = {
  open: boolean
  title: string
  description: string | React.ReactNode
  confirmLabel?: string
  cancelLabel?: string
  variant?: "default" | "destructive"
  onConfirm: () => void
  onCancel: () => void
}

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel = "Confirmar",
  cancelLabel = "Cancelar",
  variant = "default",
  onConfirm,
  onCancel
}: ConfirmDialogProps) {
  if (!open) return null

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      {/* Backdrop */}
      <div 
        className="fixed inset-0 bg-black/50 backdrop-blur-sm"
        onClick={onCancel}
      />
      
      {/* Dialog */}
      <div className="relative z-50 w-full max-w-md mx-4 bg-card border border-border rounded-lg shadow-lg">
        <div className="p-6">
          <h2 className="text-lg font-semibold text-foreground mb-2">{title}</h2>
          <div className="text-sm text-muted-foreground mb-6">
            {description}
          </div>
          
          <div className="flex justify-end gap-3">
            <Button variant="secondary" onClick={onCancel}>
              {cancelLabel}
            </Button>
            <Button 
              variant={variant === "destructive" ? "danger" : "default"}
              onClick={onConfirm}
            >
              {confirmLabel}
            </Button>
          </div>
        </div>
      </div>
    </div>
  )
}

// Hook para manejar el estado del diálogo de confirmación
type ConfirmState = {
  open: boolean
  title: string
  description: string | React.ReactNode
  confirmLabel?: string
  cancelLabel?: string
  variant?: "default" | "destructive"
  onConfirm: () => void
}

export function useConfirmDialog() {
  const [state, setState] = React.useState<ConfirmState>({
    open: false,
    title: "",
    description: "",
    onConfirm: () => {}
  })

  const confirm = React.useCallback((options: Omit<ConfirmState, "open">) => {
    return new Promise<boolean>((resolve) => {
      setState({
        ...options,
        open: true,
        onConfirm: () => {
          options.onConfirm?.()
          setState(s => ({ ...s, open: false }))
          resolve(true)
        }
      })
    })
  }, [])

  const cancel = React.useCallback(() => {
    setState(s => ({ ...s, open: false }))
  }, [])

  const DialogComponent = React.useCallback(() => (
    <ConfirmDialog
      {...state}
      onCancel={cancel}
    />
  ), [state, cancel])

  return { confirm, cancel, DialogComponent, state }
}
