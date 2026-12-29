"use client";
import { useTransition, useState } from "react";
import { Button } from "@/components/ui/button";
import { deleteExportTokenAction } from "./actions";
import type { icalExportToken } from "@/db/schema";

type Token = typeof icalExportToken.$inferSelect;

function CopyButton({ value }: { value: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <Button
      variant="ghost"
      size="sm"
      onClick={() => {
        void navigator.clipboard.writeText(value).then(() => {
          setCopied(true);
          setTimeout(() => setCopied(false), 2000);
        });
      }}
    >
      {copied ? "Gekopieerd!" : "URL kopiëren"}
    </Button>
  );
}

function TokenRow({ token, appUrl }: { token: Token; appUrl: string }) {
  const [isPending, startTransition] = useTransition();
  const feedUrl = `${appUrl}/api/ical/${token.token}.ics`;

  return (
    <li className="space-y-2 rounded-md border border-stone-200 bg-cream-50 p-4">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0 space-y-1">
          <p className="text-sm font-medium">{token.name}</p>
          <p className="truncate font-mono text-xs text-stone-500">{feedUrl}</p>
          {token.lastAccessedAt ? (
            <p
              className="text-xs text-stone-500"
              title="Wordt alleen bijgewerkt wanneer een poll de origin bereikt (cache-miss); bij een cache-hit blijft deze waarde staan."
            >
              Laatst opgehaald door platform (cache-miss):{" "}
              {token.lastAccessedAt.toLocaleString("nl-NL")}
            </p>
          ) : (
            <p
              className="text-xs text-stone-400"
              title="Nog geen enkele poll heeft de origin bereikt."
            >
              Nog niet opgehaald
            </p>
          )}
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <CopyButton value={feedUrl} />
          <Button
            variant="ghost"
            size="sm"
            disabled={isPending}
            onClick={() => {
              if (
                !confirm(
                  `Token voor "${token.name}" intrekken? De feed-URL werkt dan niet meer.`,
                )
              )
                return;
              startTransition(() => {
                void deleteExportTokenAction(token.id);
              });
            }}
          >
            Intrekken
          </Button>
        </div>
      </div>
    </li>
  );
}

export function TokenList({
  tokens,
  appUrl,
}: {
  tokens: Token[];
  appUrl: string;
}) {
  if (tokens.length === 0) {
    return (
      <p className="text-sm text-stone-500">
        Nog geen exporttokens. Voeg er hieronder een toe om te beginnen.
      </p>
    );
  }
  return (
    <ul className="space-y-2">
      {tokens.map((t) => (
        <TokenRow key={t.id} token={t} appUrl={appUrl} />
      ))}
    </ul>
  );
}
