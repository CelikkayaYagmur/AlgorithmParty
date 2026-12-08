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
    <section id={id} data-card className={`pixel-frame bg-card p-6 ${className}`}>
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
      ? "pixel-button bg-accent text-accent-fg enabled:hover:brightness-125"
      : "pixel-button-ghost bg-surface text-muted enabled:hover:text-foreground";
  return (
    <button
      {...props}
      className={`px-5 py-3 font-semibold disabled:cursor-not-allowed disabled:opacity-50 ${styles} ${className}`}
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
    <span className="font-pixel text-2xl font-bold">
      Algorithm<span className="text-accent">Party</span>
    </span>
  );
}
