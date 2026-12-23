"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { signOut, useSession } from "@/lib/auth-client";
import {
  AlertTriangle,
  Archive,
  DatabaseBackup,
  Download,
  FileArchive,
  Loader2,
  LockKeyhole,
  RotateCcw,
  ShieldCheck,
  Upload,
} from "lucide-react";
import { toast } from "sonner";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { ConfirmationDialog } from "@/components/ui/confirmation-dialog";
import { useAuthorization } from "@/hooks/useAuthorization";

import { useLocalizationContext } from "@/components/providers/LocalizationProvider";
type BackupType = "database" | "application";

interface RestoreResult {
  targetDatabaseName: string;
  collectionCount: number;
  documentCount: number;
  warnings?: string[];
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const units = ["KB", "MB", "GB", "TB"];
  let value = bytes / 1024;
  let unit = units[0];
  for (let index = 1; index < units.length && value >= 1024; index += 1) {
    value /= 1024;
    unit = units[index];
  }
  return `${value.toFixed(value >= 10 ? 1 : 2)} ${unit}`;
}

export default function BackupSettingsPage() {
  const { t } = useLocalizationContext();
  const router = useRouter();
  const { status } = useSession();
  const { permissions, isLoading: permissionsLoading } = useAuthorization();
  const canBackupRestore = permissions.includes("backup_restore");
  const [loading, setLoading] = useState<BackupType | null>(null);
  const [restoreFile, setRestoreFile] = useState<File | null>(null);
  const [restoreConfirmation, setRestoreConfirmation] = useState("");
  const [restoring, setRestoring] = useState(false);
  const [restoreResult, setRestoreResult] = useState<RestoreResult | null>(null);

  useEffect(() => {
    if (
      status === "authenticated" &&
      !permissionsLoading &&
      !canBackupRestore
    ) {
      router.replace("/dashboard/settings/profile");
    }
  }, [status, permissionsLoading, canBackupRestore, router]);

  async function startBackup(type: BackupType) {
    setLoading(type);
    try {
      const response = await fetch(`/api/backups/${type}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          confirmation:
            type === "database" ? "BACKUP_DATABASE" : "BACKUP_APPLICATION",
        }),
      });
      const payload = await response.json();
      if (!response.ok) {
        throw new Error(payload?.error || "Could not start the backup");
      }

      const downloadUrl = payload?.data?.downloadUrl;
      const ticket = payload?.data?.ticket;
      if (typeof downloadUrl !== "string" || typeof ticket !== "string") {
        throw new Error("The server did not return a backup download link");
      }

      // A normal form POST lets the browser stream the response straight to
      // disk without buffering a Blob. Keeping the ticket in the request body
      // also prevents it from appearing in access logs and referrer URLs.
      const form = document.createElement("form");
      form.method = "POST";
      form.action = downloadUrl;
      form.style.display = "none";
      const ticketInput = document.createElement("input");
      ticketInput.type = "hidden";
      ticketInput.name = "ticket";
      ticketInput.value = ticket;
      form.appendChild(ticketInput);
      document.body.appendChild(form);
      form.submit();
      window.setTimeout(() => form.remove(), 0);

      toast.success(
        type === "database"
          ? "Database backup is being prepared. Keep this tab open until the download starts."
          : "Full application backup is being prepared. Large media libraries can take several minutes.",
      );
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Could not start the backup",
      );
      throw error;
    } finally {
      setLoading(null);
    }
  }

  async function restoreDatabase() {
    if (!restoreFile) throw new Error("Select a database backup ZIP");
    setRestoring(true);
    setRestoreResult(null);
    try {
      const authorizationResponse = await fetch(
        "/api/backups/restore/authorize",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            confirmation: restoreConfirmation,
            fileName: restoreFile.name,
            fileSize: restoreFile.size,
          }),
        },
      );
      const authorization = await authorizationResponse.json();
      if (!authorizationResponse.ok) {
        throw new Error(
          authorization?.error || "Could not authorize the database restore",
        );
      }

      const ticket = authorization?.data?.ticket;
      const uploadUrl = authorization?.data?.uploadUrl;
      if (typeof ticket !== "string" || typeof uploadUrl !== "string") {
        throw new Error("The server did not return a secure restore ticket");
      }

      const response = await fetch(uploadUrl, {
        method: "PUT",
        headers: {
          "Content-Type": restoreFile.type || "application/zip",
          "X-Restore-Ticket": ticket,
          "X-Restore-Size": String(restoreFile.size),
        },
        body: restoreFile,
      });
      const payload = await response.json();
      if (!response.ok) {
        throw new Error(payload?.error || "Database restore failed");
      }

      setRestoreResult(payload.data as RestoreResult);
      setRestoreConfirmation("");
      toast.success(t("pages.dash.settings.backups.databaseRestoreCompletedSuccessfully"));
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Database restore failed",
      );
    } finally {
      setRestoring(false);
    }
  }

  if (
    status === "loading" ||
    permissionsLoading ||
    (status === "authenticated" && !canBackupRestore)
  ) {
    return (
      <div className="flex h-[60vh] items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="container mx-auto max-w-5xl space-y-6 p-4 sm:p-6">
      <div className="space-y-1">
        <div className="flex items-center gap-3">
          <div className="rounded-xl bg-primary/10 p-2.5 text-primary">
            <Archive className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">{t("nav.settings.backups")}</h1>
            <p className="text-sm text-muted-foreground">
              {t("pages.dash.settings.backups.downloadPortableRestoreDocumentedCopies")}
            </p>
          </div>
        </div>
      </div>

      <Alert className="border-amber-500/40 bg-amber-500/5">
        <AlertTriangle className="h-4 w-4 text-amber-600" />
        <AlertTitle>{t("pages.dash.settings.backups.sensitiveAdministrativeExport")}</AlertTitle>
        <AlertDescription>
          {t("pages.dash.settings.backups.backupFilesCanContainPersonal")}
        </AlertDescription>
      </Alert>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="flex flex-col">
          <CardHeader>
            <div className="mb-2 flex items-center justify-between gap-3">
              <div className="rounded-lg bg-blue-500/10 p-2 text-blue-600">
                <DatabaseBackup className="h-5 w-5" />
              </div>
              <Badge variant="secondary">{t("pages.dash.settings.backups.usuallyFaster")}</Badge>
            </div>
            <CardTitle>{t("pages.dash.settings.backups.databaseBackup")}</CardTitle>
            <CardDescription>
              {t("pages.dash.settings.backups.aStreamedZipOfThe")}
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-1 flex-col gap-5">
            <ul className="space-y-2 text-sm text-muted-foreground">
              <li className="flex gap-2">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                {t("pages.dash.settings.backups.allCollectionsDocumentsViewsAnd")}
              </li>
              <li className="flex gap-2">
                <FileArchive className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                {t("pages.dash.settings.backups.canonicalMongodbExtendedJsonPreserves")}
              </li>
              <li className="flex gap-2">
                <Download className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                {t("pages.dash.settings.backups.includesAManifestRestoreScript")}
              </li>
            </ul>

            <ConfirmationDialog
              title={t("pages.dash.settings.backups.downloadDatabaseBackup")}
              description={t("pages.dash.settings.backups.thisCreatesALiveLogical")}
              confirmText={t("pages.dash.settings.backups.createDownload")}
              onConfirm={() => startBackup("database")}
              loading={loading === "database"}
              disabled={loading !== null}
            >
              <Button className="mt-auto w-full" disabled={loading !== null}>
                {loading === "database" ? (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                ) : (
                  <Download className="mr-2 h-4 w-4" />
                )}
                {t("pages.dash.settings.backups.downloadDatabaseBackup2")}
              </Button>
            </ConfirmationDialog>
          </CardContent>
        </Card>

        <Card className="flex flex-col">
          <CardHeader>
            <div className="mb-2 flex items-center justify-between gap-3">
              <div className="rounded-lg bg-violet-500/10 p-2 text-violet-600">
                <FileArchive className="h-5 w-5" />
              </div>
              <Badge variant="secondary">{t("pages.dash.settings.backups.completePackage")}</Badge>
            </div>
            <CardTitle>{t("pages.dash.settings.backups.fullApplicationBackup")}</CardTitle>
            <CardDescription>
              {t("pages.dash.settings.backups.aPortableZipContainingThe")}
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-1 flex-col gap-5">
            <ul className="space-y-2 text-sm text-muted-foreground">
              <li className="flex gap-2">
                <DatabaseBackup className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                {t("pages.dash.settings.backups.includesTheSameCompleteDatabase")}
              </li>
              <li className="flex gap-2">
                <Archive className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                {t("pages.dash.settings.backups.sourceLockfilesPublicAssetsAnd")}
              </li>
              <li className="flex gap-2">
                <LockKeyhole className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                {t("pages.dash.settings.backups.r2MediaIsIncludedRuntime")}
              </li>
            </ul>

            <ConfirmationDialog
              title={t("pages.dash.settings.backups.downloadFullApplicationBackup")}
              description={t("pages.dash.settings.backups.thisExportCanBeLarge")}
              confirmText={t("pages.dash.settings.backups.createDownload")}
              onConfirm={() => startBackup("application")}
              loading={loading === "application"}
              disabled={loading !== null}
            >
              <Button className="mt-auto w-full" disabled={loading !== null}>
                {loading === "application" ? (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                ) : (
                  <Download className="mr-2 h-4 w-4" />
                )}
                {t("pages.dash.settings.backups.downloadFullApplicationBackup2")}
              </Button>
            </ConfirmationDialog>
          </CardContent>
        </Card>
      </div>

      <Alert>
        <ShieldCheck className="h-4 w-4" />
        <AlertTitle>{t("pages.dash.settings.backups.recommendedProductionStrategy")}</AlertTitle>
        <AlertDescription>
          {t("pages.dash.settings.backups.useTheseDownloadsForMigrations")}
        </AlertDescription>
      </Alert>

      <Card className="border-red-500/40">
        <CardHeader>
          <div className="mb-2 flex items-center justify-between gap-3">
            <div className="rounded-lg bg-red-500/10 p-2 text-red-600">
              <RotateCcw className="h-5 w-5" />
            </div>
            <Badge variant="destructive">{t("pages.dash.settings.backups.dangerZone")}</Badge>
          </div>
          <CardTitle>{t("pages.dash.settings.backups.restoreDatabase")}</CardTitle>
          <CardDescription>
            {t("pages.dash.settings.backups.replaceThisInstallationSDatabase")}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          <Alert variant="destructive">
            <AlertTriangle className="h-4 w-4" />
            <AlertTitle>{t("pages.dash.settings.backups.thisReplacesAllCurrentApplication")}</AlertTitle>
            <AlertDescription>
              {t("pages.dash.settings.backups.takeAFreshBackupFirst")}
            </AlertDescription>
          </Alert>

          <div className="grid gap-5 md:grid-cols-2">
            <div className="space-y-2">
              <label className="text-sm font-medium" htmlFor="restore-file">
                {t("pages.dash.settings.backups.databaseBackupZip")}
              </label>
              <label
                htmlFor="restore-file"
                className="flex min-h-28 cursor-pointer flex-col items-center justify-center rounded-lg border border-dashed px-4 py-5 text-center transition-colors hover:bg-muted/50"
              >
                <Upload className="mb-2 h-5 w-5 text-muted-foreground" />
                <span className="max-w-full truncate text-sm font-medium">
                  {restoreFile?.name || t("pages.dash.settings.backups.chooseDatabaseBackup")}
                </span>
                <span className="mt-1 text-xs text-muted-foreground">
                  {restoreFile
                    ? formatBytes(restoreFile.size)
                    : t("pages.dash.settings.backups.bendoDatabaseZipFilesOnly")}
                </span>
              </label>
              <input
                id="restore-file"
                type="file"
                accept=".zip,application/zip,application/x-zip-compressed"
                className="sr-only"
                disabled={restoring || loading !== null}
                onChange={(event) => {
                  setRestoreFile(event.target.files?.[0] || null);
                  setRestoreResult(null);
                }}
              />
            </div>

            <div className="space-y-2">
              <label
                className="text-sm font-medium"
                htmlFor="restore-confirmation"
              >
                {t("pages.dash.settings.backups.typeToContinuePre")} <code>{t("pages.dash.settings.backups.restoreDatabase2")}</code> {t("pages.dash.settings.backups.typeToContinuePost")}
              </label>
              <input
                id="restore-confirmation"
                value={restoreConfirmation}
                onChange={(event) => setRestoreConfirmation(event.target.value)}
                placeholder={t("pages.dash.settings.backups.restoreDatabase2")}
                autoComplete="off"
                spellCheck={false}
                disabled={restoring || loading !== null}
                className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
              />
              <p className="text-xs leading-relaxed text-muted-foreground">
                {t("pages.dash.settings.backups.invalidOrIncompleteArchivesAre")}
              </p>
            </div>
          </div>

          <ConfirmationDialog
            title={t("pages.dash.settings.backups.replaceTheEntireDatabase")}
            description={t("pages.dash.settings.backups.thisIsTheFinalConfirmation")}
            confirmText={t("pages.dash.settings.backups.restoreEntireDatabase")}
            variant="destructive"
            onConfirm={restoreDatabase}
            loading={restoring}
            disabled={
              !restoreFile ||
              restoreConfirmation !== "RESTORE DATABASE" ||
              restoring ||
              loading !== null
            }
          >
            <Button
              variant="destructive"
              disabled={
                !restoreFile ||
                restoreConfirmation !== "RESTORE DATABASE" ||
                restoring ||
                loading !== null
              }
            >
              {restoring ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <RotateCcw className="mr-2 h-4 w-4" />
              )}
              {restoring ? t("pages.dash.settings.backups.stagingAndRestoring") : t("pages.dash.settings.backups.restoreDatabase")}
            </Button>
          </ConfirmationDialog>

          {restoring && (
            <Alert className="border-blue-500/40 bg-blue-500/5">
              <Loader2 className="h-4 w-4 animate-spin text-blue-600" />
              <AlertTitle>{t("pages.dash.settings.backups.restoreInProgress")}</AlertTitle>
              <AlertDescription>
                {t("pages.dash.settings.backups.theServerIsStreamingAnd")}
              </AlertDescription>
            </Alert>
          )}

          {restoreResult && (
            <Alert className="border-emerald-500/40 bg-emerald-500/5">
              <ShieldCheck className="h-4 w-4 text-emerald-600" />
              <AlertTitle>{t("pages.dash.settings.backups.databaseRestoredSuccessfully")}</AlertTitle>
              <AlertDescription className="space-y-3">
                <p>
                  {t("pages.dash.settings.backups.restoredMongodbObjectsAndDocuments", { value: restoreResult.collectionCount.toLocaleString(), value2: restoreResult.documentCount.toLocaleString(), targetDatabaseName: restoreResult.targetDatabaseName })}
                </p>
                {restoreResult.warnings?.map((warning) => (
                  <p key={warning} className="text-amber-700 dark:text-amber-400">
                    {warning}
                  </p>
                ))}
                <Button
                  size="sm"
                  onClick={() =>
                    void signOut({ callbackUrl: "/auth/signin?restored=1" })
                  }
                >
                  {t("pages.dash.settings.backups.signInToTheRestored")}
                </Button>
              </AlertDescription>
            </Alert>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
