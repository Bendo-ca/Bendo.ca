"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { toast } from "sonner";
import {
  RefreshCw,
  Mail,
  Download,
  Trash2,
  MoreHorizontal,
  UserCheck,
  UserX,
  Clock,
  CheckCircle,
  XCircle,
} from "lucide-react";

import { useLocalizationContext } from "@/components/providers/LocalizationProvider";
interface TenantBulkActionsProps {
  selectedTenants: string[];
  onClearSelection: () => void;
  onStatusChange: (tenantIds: string[], newStatus: string) => void;
  onDelete: (tenantIds: string[]) => void;
  onSendEmail: (tenantIds: string[]) => void;
  onExport: (tenantIds: string[]) => void;
}

export default function TenantBulkActions({
  selectedTenants,
  onClearSelection,
  onStatusChange,
  onDelete,
  onSendEmail,
  onExport,
}: TenantBulkActionsProps) {
  const { t } = useLocalizationContext();
  const [showStatusDialog, setShowStatusDialog] = useState(false);
  const [showDeleteDialog, setShowDeleteDialog] = useState(false);
  const [selectedStatus, setSelectedStatus] = useState("");
  const [isLoading, setIsLoading] = useState(false);

  const statusOptions = [
    {
      value: "application_submitted",
      label: t("tenants.filters.status.applicationSubmitted"),
      icon: Clock,
    },
    { value: "under_review", label: t("tenants.applications.status.underReview"), icon: Clock },
    { value: "approved", label: t("expenses.status.approved"), icon: CheckCircle },
    { value: "active", label: t("admin.roles.userAssignment.active"), icon: UserCheck },
    { value: "inactive", label: t("admin.roles.userAssignment.inactive"), icon: UserX },
    { value: "moved_out", label: t("tenants.filters.status.movedOut"), icon: UserX },
    { value: "terminated", label: t("dashboard.tenant.status.terminated"), icon: XCircle },
  ];

  const handleStatusChange = async () => {
    if (!selectedStatus) {
      toast.error(t("tenants.statusManager.dialog.selectStatus"));
      return;
    }

    try {
      setIsLoading(true);
      await onStatusChange(selectedTenants, selectedStatus);
      toast.success(t("pages.comp.tenants.TenantBulkActions.statusUpdatedForTenantS", { count: selectedTenants.length }));
      setShowStatusDialog(false);
      setSelectedStatus("");
    } catch (error) {
      toast.error(t("tenants.bulkStatusDialog.error"));
    } finally {
      setIsLoading(false);
    }
  };

  const handleDelete = async () => {
    try {
      setIsLoading(true);
      await onDelete(selectedTenants);
      toast.success(t("pages.comp.tenants.TenantBulkActions.tenantSDeletedSuccessfully", { count: selectedTenants.length }));
      setShowDeleteDialog(false);
    } catch (error) {
      toast.error(t("pages.comp.tenants.TenantBulkActions.failedToDeleteTenants"));
    } finally {
      setIsLoading(false);
    }
  };

  const handleSendEmail = async () => {
    try {
      setIsLoading(true);
      await onSendEmail(selectedTenants);
      toast.success(t("pages.comp.tenants.TenantBulkActions.emailSentToTenantS", { count: selectedTenants.length }));
    } catch (error) {
      toast.error(t("pages.comp.tenants.TenantBulkActions.failedToSendEmails"));
    } finally {
      setIsLoading(false);
    }
  };

  const handleExport = async () => {
    try {
      setIsLoading(true);
      await onExport(selectedTenants);
      toast.success(t("pages.comp.tenants.TenantBulkActions.exportedTenantS", { count: selectedTenants.length }));
    } catch (error) {
      toast.error(t("pages.comp.tenants.TenantBulkActions.failedToExportTenants"));
    } finally {
      setIsLoading(false);
    }
  };

  if (selectedTenants.length === 0) {
    return null;
  }

  return (
    <>
      <div className="flex items-center justify-between p-4 bg-muted/50 border-b">
        <div className="flex items-center gap-3">
          <Badge variant="secondary" className="text-sm">
            {t("announcements.selection.selectedCount", { count: selectedTenants.length })}
          </Badge>
          <Button
            variant="ghost"
            size="sm"
            onClick={onClearSelection}
            className="text-muted-foreground hover:text-foreground"
          >
            {t("inspections.bulk.clearSelection")}
          </Button>
        </div>

        <div className="flex items-center gap-2">
          {/* Quick Actions */}
          <Button
            variant="outline"
            size="sm"
            onClick={() => setShowStatusDialog(true)}
            disabled={isLoading}
          >
            <RefreshCw className="h-4 w-4 mr-2" />
            {t("leases.details.status.dialog.confirm")}
          </Button>

          <Button
            variant="outline"
            size="sm"
            onClick={handleSendEmail}
            disabled={isLoading}
          >
            <Mail className="h-4 w-4 mr-2" />
            {t("admin.bulk.sendEmail.label")}
          </Button>

          <Button
            variant="outline"
            size="sm"
            onClick={handleExport}
            disabled={isLoading}
          >
            <Download className="h-4 w-4 mr-2" />
            {t("calendar.header.export")}
          </Button>

          {/* More Actions Dropdown */}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="sm">
                <MoreHorizontal className="h-4 w-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuLabel>{t("admin.usersPage.bulkActions")}</DropdownMenuLabel>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={() => setShowStatusDialog(true)}>
                <RefreshCw className="mr-2 h-4 w-4" />
                {t("leases.details.status.dialog.confirm")}
              </DropdownMenuItem>
              <DropdownMenuItem onClick={handleSendEmail}>
                <Mail className="mr-2 h-4 w-4" />
                {t("admin.bulk.sendEmail.label")}
              </DropdownMenuItem>
              <DropdownMenuItem onClick={handleExport}>
                <Download className="mr-2 h-4 w-4" />
                {t("pages.comp.tenants.TenantBulkActions.exportData")}
              </DropdownMenuItem>
              {/* DISABLED: Delete functionality temporarily disabled */}
              {/* <DropdownMenuSeparator />
              <DropdownMenuItem
                onClick={() => setShowDeleteDialog(true)}
                className="text-red-600 focus:text-red-600"
              >
                <Trash2 className="mr-2 h-4 w-4" />
                Delete Selected
              </DropdownMenuItem> */}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      {/* Status Change Dialog */}
      <AlertDialog open={showStatusDialog} onOpenChange={setShowStatusDialog}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("tenants.statusDialog.title")}</AlertDialogTitle>
            <AlertDialogDescription>
              {t("pages.comp.tenants.TenantBulkActions.changeTheStatusForSelected", { count: selectedTenants.length })}
            </AlertDialogDescription>
          </AlertDialogHeader>

          <div className="py-4">
            <Select value={selectedStatus} onValueChange={setSelectedStatus}>
              <SelectTrigger>
                <SelectValue placeholder={t("tenants.bulkStatusDialog.selectStatus")} />
              </SelectTrigger>
              <SelectContent>
                {statusOptions.map((option) => {
                  const Icon = option.icon;
                  return (
                    <SelectItem key={option.value} value={option.value}>
                      <div className="flex items-center">
                        <Icon className="h-4 w-4 mr-2" />
                        {option.label}
                      </div>
                    </SelectItem>
                  );
                })}
              </SelectContent>
            </Select>
          </div>

          <AlertDialogFooter>
            <AlertDialogCancel>{t("common.cancel")}</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleStatusChange}
              disabled={!selectedStatus || isLoading}
            >
              {isLoading ? t("calendar.eventForm.updating") : t("maintenance.emergency.list.bulk.updateStatus")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* DISABLED: Delete functionality temporarily disabled */}
      {/* <AlertDialog open={showDeleteDialog} onOpenChange={setShowDeleteDialog}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Tenants</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to delete {selectedTenants.length} selected
              tenant(s)? This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDelete}
              disabled={isLoading}
              className="bg-red-600 hover:bg-red-700"
            >
              {isLoading ? "Deleting..." : "Delete"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog> */}
    </>
  );
}
