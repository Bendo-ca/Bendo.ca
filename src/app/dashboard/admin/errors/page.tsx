"use client";

import { ErrorMonitoringDashboard } from "@/components/admin/error-monitoring-dashboard";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { 
  Bug, 
  AlertCircle, 
  Wifi, 
  Database, 
  Shield,
  FileWarning,
} from "lucide-react";
import { errorLogger, ErrorCategory, ErrorSeverity } from "@/lib/error-logger";
import { toast } from "sonner";

import { useLocalizationContext } from "@/components/providers/LocalizationProvider";
export default function ErrorMonitoringPage() {
  const { t } = useLocalizationContext();
  // Test error functions for demonstration
  const triggerNetworkError = () => {
    const error = new Error("Failed to fetch data from server");
    errorLogger.logError({
      error,
      category: ErrorCategory.NETWORK,
      severity: ErrorSeverity.HIGH,
      context: {
        endpoint: "/api/test",
        method: "GET",
      },
    });
    toast.error(t("pages.dash.admin.errors.networkErrorLogged"));
  };

  const triggerAuthError = () => {
    const error = new Error("Unauthorized access attempt");
    errorLogger.logError({
      error,
      category: ErrorCategory.AUTHENTICATION,
      severity: ErrorSeverity.HIGH,
      context: {
        attemptedAction: "access_admin_panel",
      },
    });
    toast.error(t("pages.dash.admin.errors.authErrorLogged"));
  };

  const triggerDatabaseError = () => {
    const error = new Error("Database connection timeout");
    errorLogger.logError({
      error,
      category: ErrorCategory.DATABASE,
      severity: ErrorSeverity.CRITICAL,
      context: {
        operation: "query",
        collection: "properties",
      },
    });
    toast.error(t("pages.dash.admin.errors.databaseErrorLogged"));
  };

  const triggerValidationError = () => {
    const error = new Error("Invalid email format");
    errorLogger.logError({
      error,
      category: ErrorCategory.VALIDATION,
      severity: ErrorSeverity.MEDIUM,
      context: {
        field: "email",
        value: "invalid-email",
      },
    });
    toast.error(t("pages.dash.admin.errors.validationErrorLogged"));
  };

  const triggerCriticalError = () => {
    const error = new Error("Critical system failure");
    errorLogger.logError({
      error,
      category: ErrorCategory.UNKNOWN,
      severity: ErrorSeverity.CRITICAL,
      context: {
        system: "core",
      },
    });
    toast.error(t("pages.dash.admin.errors.criticalErrorLogged"));
  };

  const triggerComponentError = () => {
    // This will be caught by the error boundary
    throw new Error("Component rendering error");
  };

  return (
    <div className="space-y-8 p-6">
      {/* Page Header */}
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{t("pages.comp.admin.errorMonitoringDashboard.errorMonitoring")}</h1>
        <p className="text-sm text-muted-foreground">
          {t("pages.dash.admin.errors.monitorAndTrackApplicationErrors")}
        </p>
      </div>

      {/* Test Error Triggers (Development Only) */}
      {process.env.NODE_ENV === "development" && (
        <Card className="border-orange-200 bg-orange-50/50">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-orange-800">
              <Bug className="size-5" />
              {t("pages.dash.admin.errors.testingTools")}
              <Badge variant="outline" className="ml-2">{t("pages.dash.admin.errors.developmentOnly")}</Badge>
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-sm text-orange-700 mb-4">
              {t("pages.dash.admin.errors.useTheseButtonsToTest")}
            </p>
            <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
              <Button
                onClick={triggerNetworkError}
                variant="outline"
                className="gap-2 border-blue-300 hover:bg-blue-50"
              >
                <Wifi className="size-4" />
                {t("pages.dash.admin.errors.networkError")}
              </Button>
              <Button
                onClick={triggerAuthError}
                variant="outline"
                className="gap-2 border-purple-300 hover:bg-purple-50"
              >
                <Shield className="size-4" />
                {t("pages.dash.admin.errors.authError")}
              </Button>
              <Button
                onClick={triggerDatabaseError}
                variant="outline"
                className="gap-2 border-red-300 hover:bg-red-50"
              >
                <Database className="size-4" />
                {t("errorPage.database.title")}
              </Button>
              <Button
                onClick={triggerValidationError}
                variant="outline"
                className="gap-2 border-yellow-300 hover:bg-yellow-50"
              >
                <FileWarning className="size-4" />
                {t("errorPage.validation.title")}
              </Button>
              <Button
                onClick={triggerCriticalError}
                variant="outline"
                className="gap-2 border-red-500 hover:bg-red-50"
              >
                <AlertCircle className="size-4" />
                {t("pages.dash.admin.errors.criticalError")}
              </Button>
              <Button
                onClick={triggerComponentError}
                variant="outline"
                className="gap-2 border-orange-300 hover:bg-orange-50"
              >
                <Bug className="size-4" />
                {t("pages.dash.admin.errors.componentError")}
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Error Monitoring Dashboard */}
      <ErrorMonitoringDashboard />

      {/* Error Handling Guide */}
      <Card>
        <CardHeader>
          <CardTitle>{t("pages.dash.admin.errors.errorHandlingGuide")}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div>
            <h3 className="font-semibold mb-2">{t("pages.dash.admin.errors.errorSeverityLevels")}</h3>
            <div className="space-y-2 text-sm">
              <div className="flex items-center gap-2">
                <Badge variant="destructive">{t("leases.active.urgency.critical")}</Badge>
                <span className="text-muted-foreground">
                  {t("pages.dash.admin.errors.requiresImmediateAttentionSystemIs")}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <Badge variant="destructive">{t("announcements.filter.priority.high")}</Badge>
                <span className="text-muted-foreground">
                  {t("pages.dash.admin.errors.shouldBeAddressedSoonMajor")}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <Badge variant="default">{t("calendar.settings.events.priorityMedium")}</Badge>
                <span className="text-muted-foreground">
                  {t("pages.dash.admin.errors.shouldBeMonitoredMinorFunctionality")}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <Badge variant="secondary">{t("announcements.filter.priority.low")}</Badge>
                <span className="text-muted-foreground">
                  {t("pages.dash.admin.errors.informationalNoImmediateActionRequired")}
                </span>
              </div>
            </div>
          </div>

          <div>
            <h3 className="font-semibold mb-2">{t("pages.dash.admin.errors.errorCategories")}</h3>
            <div className="grid gap-2 md:grid-cols-2 text-sm">
              <div className="flex items-center gap-2">
                <Shield className="size-4 text-muted-foreground" />
                <span><strong>{t("pages.dash.admin.errors.authentication")}</strong> {t("pages.dash.admin.errors.catAuth")}</span>
              </div>
              <div className="flex items-center gap-2">
                <Shield className="size-4 text-muted-foreground" />
                <span><strong>{t("pages.dash.admin.errors.authorization")}</strong> {t("pages.dash.admin.errors.catAuthz")}</span>
              </div>
              <div className="flex items-center gap-2">
                <Wifi className="size-4 text-muted-foreground" />
                <span><strong>{t("pages.dash.admin.errors.network")}</strong> {t("pages.dash.admin.errors.catNetwork")}</span>
              </div>
              <div className="flex items-center gap-2">
                <Database className="size-4 text-muted-foreground" />
                <span><strong>{t("pages.dash.admin.errors.database")}</strong> {t("pages.dash.admin.errors.catDatabase")}</span>
              </div>
              <div className="flex items-center gap-2">
                <FileWarning className="size-4 text-muted-foreground" />
                <span><strong>{t("pages.dash.admin.errors.validation")}</strong> {t("pages.dash.admin.errors.catValidation")}</span>
              </div>
              <div className="flex items-center gap-2">
                <Bug className="size-4 text-muted-foreground" />
                <span><strong>{t("pages.dash.admin.errors.ui")}</strong> {t("pages.dash.admin.errors.catUi")}</span>
              </div>
            </div>
          </div>

        </CardContent>
      </Card>
    </div>
  );
}

