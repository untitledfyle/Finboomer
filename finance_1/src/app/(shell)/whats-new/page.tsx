import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

const RELEASES = [
  {
    version: "v1.0.0",
    date: "December 2026",
    tag: "Initial Release",
    items: [
      {
        title: "Overview & Wealth Tracking",
        desc: "Net worth dashboard, asset & liability tracking, historical snapshots, and target allocation insights with INR (en-IN) formatting.",
      },
      {
        title: "Daily Live Price & FX Sync",
        desc: "Live market quotes for NSE/BSE stocks, AMFI mutual fund NAVs, spot Gold/Silver prices, and multi-currency FX rates.",
      },
      {
        title: "Money, Budgets & Rules",
        desc: "Accounts, income/expense/transfer ledger, monthly budgets, recurring payments, and keyword-based auto-categorisation rules.",
      },
      {
        title: "CSV / TSV Importer with Undo",
        desc: "Preset-aware imports for Indian brokers and banks plus standard CSV templates, preview tables, and 1-click batch undo.",
      },
      {
        title: "Indian Financial Calculators & PWA",
        desc: "Built-in SIP (step-up + chart), FD, PPF, EMI, Emergency Fund, and Retirement Corpus calculators with installable PWA manifest.",
      },
    ],
  },
];

export default function WhatsNewPage() {
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 pb-10">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">What&apos;s New</h1>
        <p className="text-sm text-[var(--muted-foreground)]">
          Release notes and product updates for FinBoomer Wealth Tracker.
        </p>
      </div>

      {RELEASES.map((release) => (
        <Card key={release.version}>
          <CardHeader>
            <div className="flex flex-wrap items-center gap-2">
              <CardTitle>{release.version}</CardTitle>
              <Badge variant="primary">{release.tag}</Badge>
              <span className="text-xs text-[var(--muted-foreground)]">
                · {release.date}
              </span>
            </div>
            <CardDescription>
              Full local-first personal finance suite built for Indian &amp;
              global portfolios.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            {release.items.map((item) => (
              <div
                key={item.title}
                className="rounded-lg border border-[var(--border)] bg-[var(--surface-muted)] p-3.5"
              >
                <p className="text-sm font-semibold">{item.title}</p>
                <p className="mt-1 text-xs text-[var(--muted-foreground)]">
                  {item.desc}
                </p>
              </div>
            ))}
          </CardContent>
        </Card>
      ))}
    </div>
  );
}
