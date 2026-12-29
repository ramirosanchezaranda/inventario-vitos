import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import type { Session } from "@supabase/supabase-js";
import { supabase } from "../lib/supabase";
import { Button } from "./ui/button";
import { Input } from "./ui/input";

// Hay un solo usuario, así que la pantalla pide solo la contraseña. El mail es
// un identificador fijo: `.invalid` es un dominio reservado que no puede existir.
// Tiene que coincidir con el de supabase/01_solo_con_contrasena.sql.
const USUARIO = "mostrador@heladoscan.invalid";

export default function Acceso({ children }: { children: ReactNode }) {
  // undefined: todavía no se sabe si hay una sesión guardada.
  const [session, setSession] = useState<Session | null | undefined>(undefined);
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = supabase.auth.onAuthStateChange((_event, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);

  async function ingresar(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const { error } = await supabase.auth.signInWithPassword({ email: USUARIO, password });
    if (error) {
      setError(
        error.message === "Invalid login credentials"
          ? "Contraseña incorrecta."
          : "No se pudo entrar. Revisá la conexión y probá de nuevo."
      );
    }
    setPassword("");
    setBusy(false);
  }

  if (session === undefined) return null;
  if (session) return <>{children}</>;

  return (
    <main className="min-h-screen flex items-center justify-center p-4">
      <form onSubmit={ingresar} className="w-full max-w-sm rounded-xl border border-border bg-card p-6">
        <h1 className="text-lg font-bold">Helado Scan</h1>
        <input type="text" name="username" autoComplete="username" value={USUARIO} readOnly hidden />
        <label htmlFor="password" className="mt-4 mb-2 block text-sm font-medium">
          Contraseña
        </label>
        <Input
          id="password"
          type="password"
          autoComplete="current-password"
          required
          autoFocus
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          aria-describedby={error ? "password-error" : undefined}
        />
        {error && (
          <p id="password-error" role="alert" className="mt-2 text-sm font-medium text-red-600">
            {error}
          </p>
        )}
        <Button type="submit" className="mt-4 w-full" disabled={busy}>
          {busy ? "Entrando…" : "Entrar"}
        </Button>
      </form>
    </main>
  );
}
