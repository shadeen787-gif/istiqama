import { Alert } from "../Alert/Alert";
import { Button } from "../Button/Button";

import { tr } from "../../i18n";
/** حالة الخطأ الموحّدة لصفحات الأدمن: رسالة واضحة + زر إعادة المحاولة. */
export function LoadError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div
      role="alert"
      style={{ display: "flex", flexDirection: "column", alignItems: "flex-start", gap: "var(--space-4)", maxWidth: 560 }}
    >
      <Alert tone="danger">{message}</Alert>
      <Button variant="ghost" onClick={onRetry}>
        {tr("إعادة المحاولة")}
      </Button>
    </div>
  );
}
