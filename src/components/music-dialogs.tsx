import { useEffect, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { useMusicSession } from "./music-session";
import { PasswordField } from "./password-field";
import { Headphones, LoaderCircle } from "lucide-react";

export function AccountDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { user } = useMusicSession();
  const [signup, setSignup] = useState(false);
  const [busy, setBusy] = useState(false);
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [feedback, setFeedback] = useState<{ text: string; error: boolean } | null>(null);
  useEffect(() => {
    if (!open) return;
    setPassword("");
    setFeedback(null);
    setName(user ? String(user.user_metadata?.["display_name"] || "") : "");
  }, [open, user]);
  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setFeedback(null);
    try {
      if (user) {
        const { error } = await supabase
          .from("profiles")
          .update({ display_name: name.trim() })
          .eq("id", user.id);
        if (error) throw error;
        const { error: authError } = await supabase.auth.updateUser({
          data: { display_name: name.trim() },
        });
        if (authError) throw authError;
        toast.success("Perfil atualizado");
        onClose();
      } else if (signup) {
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: { emailRedirectTo: window.location.origin, data: { display_name: name } },
        });
        if (error) throw error;
        toast.success(data.session ? "Conta criada" : "Confira seu e-mail para confirmar a conta.");
        setFeedback({ text: "Confira seu e-mail para confirmar a conta.", error: false });
        if (data.session) onClose();
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
        toast.success("Bem-vindo de volta");
        onClose();
      }
    } catch (error) {
      const text = error instanceof Error ? error.message : "Não foi possível acessar a conta.";
      setFeedback({ text, error: true });
      toast.error(text);
    } finally {
      setBusy(false);
    }
  }
  async function reset() {
    if (!email) {
      setFeedback({ text: "Informe seu e-mail primeiro.", error: true });
      toast.error("Informe seu e-mail primeiro.");
      return;
    }
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/reset-password`,
    });
    if (error) {
      setFeedback({ text: error.message, error: true });
      toast.error(error.message);
    } else {
      setFeedback({ text: "Enviamos o link para redefinir sua senha.", error: false });
      toast.success("Enviamos o link para redefinir sua senha.");
    }
  }
  return (
    <Dialog
      open={open}
      onOpenChange={(v) => {
        if (!v) onClose();
      }}
    >
      <DialogContent className="max-w-sm">
        <div className="account-mark" aria-hidden="true">
          <Headphones />
        </div>
        <DialogHeader>
          <DialogTitle>
            {user ? "Seu perfil" : signup ? "Crie sua conta" : "Entrar na sua conta"}
          </DialogTitle>
          <DialogDescription>
            {user ? user.email : "Suas músicas e álbuns, em todos os seus dispositivos."}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-4" aria-busy={busy}>
          {(signup || user) && (
            <label className="block text-sm">
              Nome de exibição
              <Input
                required
                autoComplete="nickname"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={user?.user_metadata?.["display_name"] || "Seu nome"}
                className="mt-2"
              />
            </label>
          )}
          {!user && (
            <>
              <label className="block text-sm">
                E-mail
                <Input
                  required
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="mt-2"
                />
              </label>
              <div>
                <label className="block text-sm" htmlFor="account-password">
                  Senha
                </label>
                <PasswordField
                  id="account-password"
                  required
                  minLength={6}
                  autoComplete={signup ? "new-password" : "current-password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </div>
            </>
          )}
          {feedback && (
            <p className="form-feedback" role={feedback.error ? "alert" : "status"}>
              {feedback.text}
            </p>
          )}
          <Button type="submit" disabled={busy} className="w-full">
            {busy && <LoaderCircle className="animate-spin" />}
            {busy ? "Aguarde…" : user ? "Salvar perfil" : signup ? "Criar conta" : "Entrar"}
          </Button>
        </form>
        {!user && (
          <div className="flex flex-col gap-1">
            <Button
              variant="ghost"
              disabled={busy}
              onClick={() => {
                setSignup(!signup);
                setFeedback(null);
              }}
            >
              {signup ? "Já tenho uma conta" : "Criar uma conta"}
            </Button>
            {!signup && (
              <Button variant="link" onClick={reset}>
                Esqueci minha senha
              </Button>
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
