const SUPPORT_EMAIL = "jobtechuko.support@gmail.com";

export function SupportEmail() {
  return (
    <a
      href={`mailto:${SUPPORT_EMAIL}`}
      className="inline-flex min-h-11 max-w-full items-center font-medium text-primary underline underline-offset-4"
    >
      <span className="wrap-anywhere">{SUPPORT_EMAIL}</span>
    </a>
  );
}
