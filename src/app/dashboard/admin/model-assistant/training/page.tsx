"use client";

import { useEffect, useState } from "react";
import { Download, RefreshCw, ShieldCheck, ShieldX } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

type Turn = {
  _id: string;
  conversationId: string;
  turnIndex: number;
  userRole: string;
  locale: string;
  trainingAllowed: boolean;
  messages: Array<{ role: string; content: string }>;
  tools: Array<{ name: string }>;
  labels: { reviewed: boolean; approvedForTraining: boolean; quality?: string };
  createdAt: string;
};

function date(value: string) {
  return new Intl.DateTimeFormat("en-CA", { dateStyle: "medium", timeStyle: "short" }).format(new Date(value));
}

export default function TrainingReviewPage() {
  const [turns, setTurns] = useState<Turn[]>([]);
  const [status, setStatus] = useState("pending");
  const [selected, setSelected] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [retentionDays, setRetentionDays] = useState(90);

  const load = async () => {
    setLoading(true);
    try {
      const response = await fetch(`/api/admin/model-assistant/training-turns?status=${status}`, { cache: "no-store" });
      const body = await response.json();
      setTurns(body.data?.turns || []);
      setSelected([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, [status]);

  const review = async (approvedForTraining: boolean) => {
    if (!selected.length) return;
    await fetch("/api/admin/model-assistant/training-turns", {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        ids: selected,
        approvedForTraining,
        quality: approvedForTraining ? "good" : "bad",
      }),
    });
    await load();
  };

  const deleteSelected = async () => {
    if (!selected.length) return;
    await fetch("/api/admin/model-assistant/training-turns", {
      method: "DELETE",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ ids: selected }),
    });
    await load();
  };

  const cleanupOld = async () => {
    await fetch("/api/admin/model-assistant/training-turns", {
      method: "DELETE",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ olderThanDays: retentionDays }),
    });
    await load();
  };

  return (
    <div className="space-y-6 p-6">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Bendo AI Training Review</h1>
          <p className="text-muted-foreground">
            Review redacted financial assistant turns before exporting JSONL for ML training.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" asChild>
            <a href="/api/admin/model-assistant/training-export">
              <Download className="mr-2 h-4 w-4" />
              Export Approved JSONL
            </a>
          </Button>
          <Button variant="outline" onClick={load} disabled={loading}>
            <RefreshCw className={`mr-2 h-4 w-4 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </Button>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Review Queue</CardTitle>
          <CardDescription>
            Only turns with user training consent can be exported. Approval is separate from consent.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap gap-2">
            {["pending", "training", "approved"].map((item) => (
              <Button key={item} variant={status === item ? "default" : "outline"} size="sm" onClick={() => setStatus(item)}>
                {item}
              </Button>
            ))}
            <Button variant="outline" size="sm" disabled={!selected.length} onClick={() => review(true)}>
              <ShieldCheck className="mr-2 h-4 w-4" />
              Approve
            </Button>
            <Button variant="outline" size="sm" disabled={!selected.length} onClick={() => review(false)}>
              <ShieldX className="mr-2 h-4 w-4" />
              Reject
            </Button>
            <Button variant="outline" size="sm" disabled={!selected.length} onClick={deleteSelected}>
              Delete Selected
            </Button>
            <label className="flex items-center gap-2 text-sm">
              Retention days
              <input
                className="h-9 w-20 rounded-md border bg-background px-2"
                type="number"
                min={30}
                value={retentionDays}
                onChange={(event) => setRetentionDays(Number(event.target.value))}
              />
            </label>
            <Button variant="outline" size="sm" onClick={cleanupOld}>
              Delete old unapproved
            </Button>
          </div>

          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-10" />
                <TableHead>Created</TableHead>
                <TableHead>User Prompt</TableHead>
                <TableHead>Assistant</TableHead>
                <TableHead>Tools</TableHead>
                <TableHead>Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {turns.map((turn) => {
                const user = turn.messages.find((message) => message.role === "user")?.content || "";
                const assistant = turn.messages.find((message) => message.role === "assistant")?.content || "";
                return (
                  <TableRow key={turn._id}>
                    <TableCell>
                      <input
                        type="checkbox"
                        checked={selected.includes(turn._id)}
                        onChange={() =>
                          setSelected((current) =>
                            current.includes(turn._id)
                              ? current.filter((id) => id !== turn._id)
                              : [...current, turn._id],
                          )
                        }
                      />
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
                      {date(turn.createdAt)}
                    </TableCell>
                    <TableCell className="max-w-xs truncate">{user}</TableCell>
                    <TableCell className="max-w-md truncate">{assistant}</TableCell>
                    <TableCell>
                      <div className="flex flex-wrap gap-1">
                        {turn.tools.map((tool) => (
                          <Badge key={tool.name} variant="outline">{tool.name}</Badge>
                        ))}
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-wrap gap-1">
                        <Badge variant={turn.trainingAllowed ? "default" : "outline"}>consent</Badge>
                        <Badge variant={turn.labels.approvedForTraining ? "default" : "secondary"}>
                          {turn.labels.approvedForTraining ? "approved" : turn.labels.reviewed ? "reviewed" : "pending"}
                        </Badge>
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
