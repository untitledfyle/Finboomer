import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

const FAQS = [
  {
    q: "Where is my financial data stored?",
    a: "Everything is stored locally in your browser via localStorage. Use Settings → Export JSON Backup regularly to keep a safe copy.",
  },
  {
    q: "How do I undo an accidental CSV import?",
    a: "Open Import → Recent Imports accordion and click Undo batch next to the file to cleanly remove every record created by that batch.",
  },
  {
    q: "How does automatic transaction categorisation work?",
    a: "Keyword rules configured in Money Settings → Rules automatically match blank categories during bank and standard CSV imports.",
  },
  {
    q: "How do I switch base currency or blur amounts?",
    a: "Visit Settings to change your default base currency (INR, AED, USD, etc.), enable Privacy Mode by default, or toggle Light/Dark theme.",
  },
];

const SYNC_NOTES = [
  {
    source: "NSE / BSE Stocks & ETFs",
    detail:
      "Powered by Yahoo Finance. Use symbols ending in .NS (NSE, e.g., HDFCBANK.NS) or .BO (BSE, e.g., RELIANCE.BO).",
  },
  {
    source: "AMFI Mutual Funds",
    detail:
      "Fetched via mfapi.in using the AMFI scheme code. Search by scheme name when adding or updating a mutual fund holding.",
  },
  {
    source: "Spot Gold & Silver",
    detail:
      "Uses live spot precious-metal rates adjusted for weight and purity (24K, 22K, 18K, 999) when spot pricing is enabled on an asset.",
  },
];

export default function HelpPage() {
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 pb-10">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Help &amp; FAQ</h1>
        <p className="text-sm text-[var(--muted-foreground)]">
          Quick-start answers and live price sync notes.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Live Price Sync Notes</CardTitle>
          <CardDescription>
            Reference guide for keeping portfolio valuations current.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          {SYNC_NOTES.map((note) => (
            <div
              key={note.source}
              className="rounded-lg border border-[var(--border)] bg-[var(--surface-muted)] p-3.5"
            >
              <p className="text-sm font-semibold">{note.source}</p>
              <p className="mt-1 text-xs text-[var(--muted-foreground)]">
                {note.detail}
              </p>
            </div>
          ))}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Frequently Asked Questions</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col divide-y divide-[var(--border)]">
          {FAQS.map((item) => (
            <div key={item.q} className="py-3.5 first:pt-0 last:pb-0">
              <p className="text-sm font-medium">{item.q}</p>
              <p className="mt-1 text-xs text-[var(--muted-foreground)]">
                {item.a}
              </p>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
