"use client";

import React, { useEffect, useState } from "react";
import { Send } from "lucide-react";
import { useToast } from "@/components/providers/toast-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input, Label, Select, Textarea } from "@/components/ui/input";
import { formatDate } from "@/lib/formatters";
import { generateId } from "@/lib/utils";

interface LocalFeedbackItem {
  id: string;
  category: string;
  message: string;
  email?: string;
  createdAt: string;
}

const FEEDBACK_KEY = "finboomer_local_feedback_v1";

export default function FeedbackPage() {
  const { toast } = useToast();
  const [category, setCategory] = useState("Feature Request");
  const [message, setMessage] = useState("");
  const [email, setEmail] = useState("");
  const [items, setItems] = useState<LocalFeedbackItem[]>([]);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(FEEDBACK_KEY);
      if (raw) setItems(JSON.parse(raw) as LocalFeedbackItem[]);
    } catch {
      // ignore
    }
  }, []);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = message.trim();
    if (!trimmed) {
      toast({
        title: "Message required",
        description: "Please write a short note before submitting.",
        variant: "warning",
      });
      return;
    }

    const entry: LocalFeedbackItem = {
      id: generateId("fb"),
      category,
      message: trimmed,
      email: email.trim() || undefined,
      createdAt: new Date().toISOString(),
    };

    const next = [entry, ...items];
    setItems(next);
    try {
      window.localStorage.setItem(FEEDBACK_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }

    setMessage("");
    setEmail("");
    toast({
      title: "Feedback saved",
      description: "Thank you! Your note was recorded locally.",
      variant: "success",
    });
  };

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-6 pb-10">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Feedback</h1>
        <p className="text-sm text-[var(--muted-foreground)]">
          Share ideas, bug reports, or calculator requests (saved locally in
          this browser).
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Send a Note</CardTitle>
          <CardDescription>No external network call is made.</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="flex flex-col gap-4">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="fb-cat">Category</Label>
              <Select
                id="fb-cat"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
              >
                <option value="Feature Request">Feature Request</option>
                <option value="Bug Report">Bug Report</option>
                <option value="UI / UX">UI / UX</option>
                <option value="Import / Preset">Import / Preset</option>
                <option value="Other">Other</option>
              </Select>
            </div>

            <div className="flex flex-col gap-1.5">
              <Label htmlFor="fb-msg">Message</Label>
              <Textarea
                id="fb-msg"
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Tell us what would make FinBoomer better..."
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <Label htmlFor="fb-email">Email (optional)</Label>
              <Input
                id="fb-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
              />
            </div>

            <Button type="submit" className="w-fit">
              <Send className="h-4 w-4" />
              Submit Feedback
            </Button>
          </form>
        </CardContent>
      </Card>

      {items.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Saved Notes ({items.length})</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col divide-y divide-[var(--border)]">
            {items.map((item) => (
              <div key={item.id} className="py-3 first:pt-0 last:pb-0">
                <div className="flex items-center gap-2">
                  <Badge variant="neutral">{item.category}</Badge>
                  <span className="text-[11px] text-[var(--muted-foreground)]">
                    {formatDate(item.createdAt, "DD/MM/YYYY")}
                  </span>
                </div>
                <p className="mt-1.5 text-sm">{item.message}</p>
              </div>
            ))}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
