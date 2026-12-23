"use client";

import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import {
  CheckCircle,
  XCircle,
  CreditCard,
  DollarSign,
} from "lucide-react";
import { toast } from "sonner";

import { useLocalizationContext } from "@/components/providers/LocalizationProvider";
const bulkOperationSchema = z.object({
  operation: z.enum([
    "mark_paid",
    "add_late_fees",
  ]),
  paymentMethod: z.string().optional(),
  lateFeeAmount: z.number().optional(),
  notes: z.string().optional(),
});

type BulkOperationForm = z.infer<typeof bulkOperationSchema>;

interface BulkOperationsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  selectedInvoices: string[];
  onOperationComplete: () => void;
}

interface OperationResult {
  successful: Array<{
    invoiceId: string;
    invoiceNumber?: string;
    [key: string]: any;
  }>;
  failed: Array<{
    invoiceId: string;
    error: string;
  }>;
  totalProcessed: number;
}

export default function BulkOperationsDialog({
  open,
  onOpenChange,
  selectedInvoices,
  onOperationComplete,
}: BulkOperationsDialogProps) {
  const { t } = useLocalizationContext();
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<OperationResult | null>(null);

  const form = useForm<BulkOperationForm>({
    resolver: zodResolver(bulkOperationSchema),
    defaultValues: {
      operation: "mark_paid",
      paymentMethod: "manual",
      lateFeeAmount: 50,
      notes: "",
    },
  });

  const selectedOperation = form.watch("operation");

  const onSubmit = async (data: BulkOperationForm) => {
    try {
      setSubmitting(true);
      setResult(null);

      const requestData: any = {
        operation: data.operation,
        invoiceIds: selectedInvoices,
        data: {},
      };

      // Add operation-specific data
      switch (data.operation) {
        case "mark_paid":
          requestData.data.paymentMethod = data.paymentMethod;
          break;
        case "add_late_fees":
          requestData.data.amount = data.lateFeeAmount;
          requestData.data.reason = data.notes || "Late payment fee";
          break;
      }

      const response = await fetch("/api/invoices/bulk", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(requestData),
      });

      const responseData = await response.json();
      if (responseData.success) {
        setResult(responseData.data);
        toast.success(t("pages.comp.invoice.BulkOperationsDialog.bulkOperationCompletedSuccessfully"));
        onOperationComplete();
      } else {
        toast.error(responseData.error || "Failed to perform bulk operation");
      }
    } catch (error) {
      console.error("Error performing bulk operation:", error);
      toast.error(t("pages.comp.invoice.BulkOperationsDialog.failedToPerformBulkOperation"));
    } finally {
      setSubmitting(false);
    }
  };

  const getOperationIcon = (operation: string) => {
    switch (operation) {
      case "mark_paid":
        return <CreditCard className="h-4 w-4" />;
      case "add_late_fees":
        return <DollarSign className="h-4 w-4" />;
      default:
        return <CheckCircle className="h-4 w-4" />;
    }
  };

  const getOperationDescription = (operation: string) => {
    switch (operation) {
      case "mark_paid":
        return "Mark selected invoices as paid with manual payment entries";
      case "add_late_fees":
        return "Add late fees to selected overdue invoices";
      default:
        return "Perform bulk operation on selected invoices";
    }
  };

  const handleClose = () => {
    setResult(null);
    form.reset();
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="sm:max-w-[600px] max-h-[80vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{t("admin.bulk.title")}</DialogTitle>
          <DialogDescription>
            {t("pages.comp.invoice.BulkOperationsDialog.performOperationsOnSelectedInvoice", { count: selectedInvoices.length })}
          </DialogDescription>
        </DialogHeader>

        {!result ? (
          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
              <FormField
                control={form.control}
                name="operation"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t("pages.comp.invoice.BulkOperationsDialog.operation")}</FormLabel>
                    <Select
                      onValueChange={field.onChange}
                      defaultValue={field.value}
                    >
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue placeholder={t("pages.comp.invoice.BulkOperationsDialog.selectOperation")} />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        <SelectItem value="mark_paid">
                          <div className="flex items-center gap-2">
                            <CreditCard className="h-4 w-4" />
                            {t("leases.invoices.bulk.markAsPaid")}
                          </div>
                        </SelectItem>
                        <SelectItem value="add_late_fees">
                          <div className="flex items-center gap-2">
                            <DollarSign className="h-4 w-4" />
                            {t("pages.comp.invoice.BulkOperationsDialog.addLateFees")}
                          </div>
                        </SelectItem>
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <div className="bg-blue-50 p-3 rounded-lg">
                <div className="flex items-start gap-2">
                  {getOperationIcon(selectedOperation)}
                  <div>
                    <p className="text-sm font-medium text-blue-900">
                      {selectedOperation.replace("_", " ").toUpperCase()}
                    </p>
                    <p className="text-xs text-blue-700">
                      {getOperationDescription(selectedOperation)}
                    </p>
                  </div>
                </div>
              </div>

              {/* Operation-specific fields */}
              {selectedOperation === "mark_paid" && (
                <FormField
                  control={form.control}
                  name="paymentMethod"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{t("leases.details.payments.fields.paymentMethod")}</FormLabel>
                      <Select
                        onValueChange={field.onChange}
                        defaultValue={field.value}
                      >
                        <FormControl>
                          <SelectTrigger>
                            <SelectValue placeholder={t("payments.new.form.paymentDetails.methodPlaceholder")} />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          <SelectItem value="cash">{t("financial.cash")}</SelectItem>
                          <SelectItem value="check">{t("leases.details.payments.methods.check")}</SelectItem>
                          <SelectItem value="bank_transfer">
                            {t("leases.details.payments.methods.bank_transfer")}
                          </SelectItem>
                          <SelectItem value="credit_card">
                            {t("leases.details.payments.methods.credit_card")}
                          </SelectItem>
                          <SelectItem value="manual">{t("pages.comp.invoice.BulkOperationsDialog.manualEntry")}</SelectItem>
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              )}

              {selectedOperation === "add_late_fees" && (
                <>
                  <FormField
                    control={form.control}
                    name="lateFeeAmount"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>{t("leases.new.form.sections.lateFees.labels.amount")}</FormLabel>
                        <FormControl>
                          <Input
                            type="number"
                            step="0.01"
                            min="0"
                            placeholder="50.00"
                            {...field}
                            onChange={(e) =>
                              field.onChange(parseFloat(e.target.value) || 0)
                            }
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="notes"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>{t("tenants.bulkStatusDialog.reason.label")}</FormLabel>
                        <FormControl>
                          <Input placeholder={t("payments.new.form.paymentTypeDescriptions.lateFee")} {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </>
              )}

              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  onClick={handleClose}
                  disabled={submitting}
                >
                  {t("common.cancel")}
                </Button>
                <Button type="submit" disabled={submitting}>
                  {submitting ? t("leases.invoices.details.quickActions.processing") : t("pages.comp.invoice.BulkOperationsDialog.executeOperation")}
                </Button>
              </DialogFooter>
            </form>
          </Form>
        ) : (
          // Results display
          <div className="space-y-4">
            <div className="text-center">
              <h3 className="text-lg font-semibold">{t("pages.comp.invoice.BulkOperationsDialog.operationComplete")}</h3>
              <p className="text-sm text-gray-600">
                {t("pages.comp.invoice.BulkOperationsDialog.processedInvoiceS", { totalProcessed: result.totalProcessed })}
              </p>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="bg-green-50 p-3 rounded-lg">
                <div className="flex items-center gap-2 mb-2">
                  <CheckCircle className="h-4 w-4 text-green-600" />
                  <span className="text-sm font-medium text-green-900">
                    {t("pages.comp.invoice.BulkOperationsDialog.successful")}
                  </span>
                </div>
                <p className="text-lg font-bold text-green-600">
                  {result.successful.length}
                </p>
              </div>

              <div className="bg-red-50 p-3 rounded-lg">
                <div className="flex items-center gap-2 mb-2">
                  <XCircle className="h-4 w-4 text-red-600" />
                  <span className="text-sm font-medium text-red-900">
                    {t("transactions.status.failed")}
                  </span>
                </div>
                <p className="text-lg font-bold text-red-600">
                  {result.failed.length}
                </p>
              </div>
            </div>

            {result.failed.length > 0 && (
              <div>
                <h4 className="font-medium text-red-900 mb-2">
                  {t("pages.comp.invoice.BulkOperationsDialog.failedOperations")}
                </h4>
                <div className="space-y-1 max-h-32 overflow-y-auto">
                  {result.failed.map((failure, index) => (
                    <div key={index} className="text-xs bg-red-50 p-2 rounded">
                      <span className="font-mono">{failure.invoiceId}</span>:{" "}
                      {failure.error}
                    </div>
                  ))}
                </div>
              </div>
            )}

            <DialogFooter>
              <Button onClick={handleClose}>{t("leases.documents.actions.close")}</Button>
            </DialogFooter>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
