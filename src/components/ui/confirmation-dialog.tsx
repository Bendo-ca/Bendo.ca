/**
 * Bendo - Confirmation Dialog Component
 * Reusable confirmation dialog for destructive actions
 */

"use client";

import React from "react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Loader2 } from "lucide-react";

import { useLocalizationContext } from "@/components/providers/LocalizationProvider";
interface ConfirmationDialogProps {
  children: React.ReactNode;
  title: string;
  description: string;
  confirmText?: string;
  cancelText?: string;
  variant?: "default" | "destructive";
  onConfirm: () => void | Promise<void>;
  loading?: boolean;
  disabled?: boolean;
}

export function ConfirmationDialog({
  children,
  title,
  description,
  confirmText = "Confirm",
  cancelText = "Cancel",
  variant = "default",
  onConfirm,
  loading = false,
  disabled = false,
}: ConfirmationDialogProps) {
  const [open, setOpen] = React.useState(false);

  const handleConfirm = async () => {
    try {
      await onConfirm();
      setOpen(false);
    } catch (error) {
      // Error handling is done in the parent component
      console.error("Confirmation action failed:", error);
    }
  };

  return (
    <AlertDialog open={open} onOpenChange={setOpen}>
      <AlertDialogTrigger asChild disabled={disabled}>
        {children}
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{description}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={loading}>{cancelText}</AlertDialogCancel>
          <AlertDialogAction
            onClick={handleConfirm}
            disabled={loading}
            className={
              variant === "destructive"
                ? "bg-red-600 hover:bg-red-700 text-white focus:ring-red-600"
                : ""
            }
          >
            {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            {confirmText}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

// Specific confirmation dialogs for common actions
interface DeleteConfirmationDialogProps {
  children: React.ReactNode;
  itemName: string;
  itemType?: string;
  onConfirm: () => void | Promise<void>;
  loading?: boolean;
  disabled?: boolean;
  /**
   * Extra consequence to spell out beneath the standard warning — for deletes
   * that also remove related records, so the user learns that before
   * confirming rather than from the result toast.
   */
  extraWarning?: string;
}

export function DeleteConfirmationDialog({
  children,
  itemName,
  itemType = "item",
  onConfirm,
  loading = false,
  disabled = false,
  extraWarning,
}: DeleteConfirmationDialogProps) {
  const { t } = useLocalizationContext();
  return (
    <ConfirmationDialog
      title={t("pages.comp.ui.confirmationDialog.delete", { itemType })}
      description={`Are you sure you want to delete "${itemName}"? This action cannot be undone.${
        extraWarning ? ` ${extraWarning}` : ""
      }`}
      confirmText={t("admin.usersPage.deleteDialog.confirm")}
      variant="destructive"
      onConfirm={onConfirm}
      loading={loading}
      disabled={disabled}
    >
      {children}
    </ConfirmationDialog>
  );
}

interface CancelConfirmationDialogProps {
  children: React.ReactNode;
  itemName: string;
  itemType?: string;
  onConfirm: () => void | Promise<void>;
  loading?: boolean;
  disabled?: boolean;
}

export function CancelConfirmationDialog({
  children,
  itemName,
  itemType = "request",
  onConfirm,
  loading = false,
  disabled = false,
}: CancelConfirmationDialogProps) {
  const { t } = useLocalizationContext();
  return (
    <ConfirmationDialog
      title={t("pages.comp.ui.confirmationDialog.cancel", { itemType })}
      description={t("pages.comp.ui.confirmationDialog.areYouSureYouWant", { itemName })}
      confirmText={t("maintenance.actions.cancelRequest")}
      variant="destructive"
      onConfirm={onConfirm}
      loading={loading}
      disabled={disabled}
    >
      {children}
    </ConfirmationDialog>
  );
}

interface CompleteConfirmationDialogProps {
  children: React.ReactNode;
  itemName: string;
  itemType?: string;
  onConfirm: () => void | Promise<void>;
  loading?: boolean;
  disabled?: boolean;
}

export function CompleteConfirmationDialog({
  children,
  itemName,
  itemType = "request",
  onConfirm,
  loading = false,
  disabled = false,
}: CompleteConfirmationDialogProps) {
  const { t } = useLocalizationContext();
  return (
    <ConfirmationDialog
      title={t("pages.comp.ui.confirmationDialog.complete", { itemType })}
      description={t("pages.comp.ui.confirmationDialog.areYouSureYouWant2", { itemName })}
      confirmText={t("maintenance.actions.markComplete")}
      onConfirm={onConfirm}
      loading={loading}
      disabled={disabled}
    >
      {children}
    </ConfirmationDialog>
  );
}

interface AssignConfirmationDialogProps {
  children: React.ReactNode;
  itemName: string;
  technicianName: string;
  onConfirm: () => void | Promise<void>;
  loading?: boolean;
  disabled?: boolean;
}

export function AssignConfirmationDialog({
  children,
  itemName,
  technicianName,
  onConfirm,
  loading = false,
  disabled = false,
}: AssignConfirmationDialogProps) {
  const { t } = useLocalizationContext();
  return (
    <ConfirmationDialog
      title={t("maintenance.actions.assignTechnician")}
      description={t("pages.comp.ui.confirmationDialog.areYouSureYouWant3", { itemName, technicianName })}
      confirmText={t("maintenance.details.dialogs.assign")}
      onConfirm={onConfirm}
      loading={loading}
      disabled={disabled}
    >
      {children}
    </ConfirmationDialog>
  );
}
