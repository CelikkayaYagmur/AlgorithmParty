// Small shared UI pieces.

export function Card({
  children,
  className = "",
  id,
}: {
  children: React.ReactNode;
  className?: string;
  id?: string;
}) {
  return (
    <section id={id} data-card className={`rounded-2xl border border-line bg-card p-6 shadow-xl shadow-navy/10 ${className}`}>
      {children}
    </section>
  );
}

export function Button({
  variant = "primary",
  className = "",
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "ghost" }) {
  const styles =
    variant === "primary"
      ? "bg-accent text-accent-fg hover:brightness-110 shadow-lg shadow-accent/25"
      : "border border-line text-muted hover:text-foreground hover:border-foreground/30";
  return (
    <button
      {...props}
      className={`rounded-xl px-5 py-3 font-semibold transition disabled:cursor-not-allowed disabled:opacity-50 ${styles} ${className}`}
    />
  );
}

export function TextInput(props: React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      {...props}
      className={`w-full rounded-xl border border-line bg-surface px-4 py-3 outline-none transition placeholder:text-muted/60 focus:border-accent ${props.className ?? ""}`}
    />
  );
}

export function ErrorText({ children }: { children: React.ReactNode }) {
  if (!children) return null;
  return (
    <p role="alert" className="text-sm text-danger">
      {children}
    </p>
  );
}

export function Logo() {
  return (
    <span className="text-xl font-black tracking-tight">
      Algorithm<span className="text-accent">Party</span>
    </span>
  );
}
