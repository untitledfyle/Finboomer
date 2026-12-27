import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import { Button } from "./button";
import { Card } from "./card";

interface EmptyStateAction {
  label: string;
  href?: string;
  onClick?: () => void;
  icon?: LucideIcon;
}

interface EmptyStateProps {
  icon: LucideIcon;
  title: string;
  description: string;
  primaryAction?: EmptyStateAction;
  secondaryAction?: EmptyStateAction;
}

export function EmptyState({
  icon: Icon,
  title,
  description,
  primaryAction,
  secondaryAction,
}: EmptyStateProps) {
  const renderAction = (action: EmptyStateAction, variant: "default" | "secondary") => {
    const ActionIcon = action.icon;
    const content = (
      <>
        {ActionIcon ? <ActionIcon className="h-4 w-4" /> : null}
        {action.label}
      </>
    );
    if (action.href) {
      return (
        <Link href={action.href}>
          <Button variant={variant} size="lg">
            {content}
          </Button>
        </Link>
      );
    }
    return (
      <Button variant={variant} size="lg" onClick={action.onClick}>
        {content}
      </Button>
    );
  };

  return (
    <Card className="flex flex-col items-center justify-center text-center py-16 px-6">
      <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-[var(--surface-muted)] text-[var(--muted-foreground)]">
        <Icon className="h-5 w-5" />
      </div>
      <h3 className="text-base font-semibold text-[var(--foreground)]">
        {title}
      </h3>
      <p className="mt-1.5 max-w-sm text-sm text-[var(--muted-foreground)] leading-relaxed">
        {description}
      </p>
      {(primaryAction || secondaryAction) && (
        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          {primaryAction ? renderAction(primaryAction, "default") : null}
          {secondaryAction ? renderAction(secondaryAction, "secondary") : null}
        </div>
      )}
    </Card>
  );
}
