import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState, type FormEvent } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { PasswordField } from "@/components/password-field";
import { Headphones, LoaderCircle } from "lucide-react";

export const Route = createFileRoute("/reset-password")({
  head: () => ({
    meta: [
      { title: "Redefinir senha — Music Online" },
      { name: "description", content: "Redefina a senha da sua conta Music Online." },
      { property: "og:title", content: "Redefinir senha — Music Online" },
      { property: "og:description", content: "Recupere o acesso à sua biblioteca de músicas." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ResetPassword,
});
function ResetPassword() {
  const [recovery, setRecovery] = useState(false);
  const [password, setPassword] = useState("");
  const [again, setAgain] = useState("");
  const [message, setMessage] = useState("");
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    // The auth client may consume the link's hash before this effect runs, so also
    // listen for its recovery event.
    const params = new URLSearchParams(window.location.hash.slice(1));
    if (params.get("type") === "recovery") setRecovery(true);
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event) => {
      if (event === "PASSWORD_RECOVERY") setRecovery(true);
    });
    return () => subscription.unsubscribe();
  }, []);
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (password !== again) {
      setMessage("As senhas precisam ser iguais.");
      return;
    }
    setBusy(true);
    setMessage("");
    try {
      const { error } = await supabase.auth.updateUser({ password });
      if (error) setMessage(error.message);
      else {
        setDone(true);
        setMessage("Senha atualizada com sucesso.");
      }
    } catch {
      setMessage("Não foi possível atualizar a senha. Verifique a conexão e tente novamente.");
    } finally { setBusy(false); }
  }
  return (
    <main className="min-h-screen flex items-center justify-center p-6">
      <div className="recovery-screen w-full">
        <Headphones className="text-primary mb-6" size={34} />
        <h1 className="text-3xl mb-3">Nova senha</h1>
        <p className="text-muted-foreground text-sm mb-6">Music Online · Sua conta</p>
        {!recovery ? (
          <p className="text-sm text-muted-foreground">
            Abra o link de recuperação enviado ao seu e-mail.
          </p>
        ) : !done ? (
          <form onSubmit={submit} className="space-y-4" aria-busy={busy}>
            <div>
              <label className="block text-sm" htmlFor="new-password">
                Nova senha
              </label>
              <PasswordField
                id="new-password"
                minLength={6}
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="new-password"
              />
            </div>
            <div>
              <label className="block text-sm" htmlFor="confirm-password">
                Confirmar senha
              </label>
              <PasswordField
                id="confirm-password"
                minLength={6}
                required
                value={again}
                onChange={(e) => setAgain(e.target.value)}
                autoComplete="new-password"
              />
            </div>
            <Button type="submit" className="w-full" disabled={busy}>
              {busy && <LoaderCircle className="animate-spin" />}
              {busy ? "Salvando…" : "Salvar nova senha"}
            </Button>
          </form>
        ) : null}
        {message && (
          <p className="form-feedback mt-4" role={done ? "status" : "alert"}>
            {message}
          </p>
        )}
        <Button asChild variant="link" className="mt-5 p-0">
          <Link to="/">Voltar para a biblioteca</Link>
        </Button>
      </div>
    </main>
  );
}
