"use client";

import { useCallback, useEffect, useState } from "react";
import {
  ShieldCheck,
  DollarSign,
  RefreshCw,
  AlertTriangle,
  Plus,
} from "lucide-react";
import { StatusBadge } from "@/components/ui/status-badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  SecurityDepositStatus,
  DeductionCategory,
  PaymentMethod,
} from "@/types";
import { useLocalizationContext } from "@/components/providers/LocalizationProvider";
import { toast } from "sonner";

interface Deduction {
  _id: string;
  category: string;
  description: string;
  amount: number;
  createdAt: string;
}

interface Deposit {
  _id: string;
  amount: number;
  collectedAmount?: number;
  status: SecurityDepositStatus;
  invoiceId?:
    | string
    | {
        _id: string;
        invoiceNumber: string;
        balanceRemaining: number;
      };
  collectedDate?: string;
  deductions: Deduction[];
  refundAmount?: number;
  refundDate?: string;
  refundMethod?: string;
  accountingSyncStatus?: "synced" | "reconciliation_required";
  accountingSyncError?: string;
  notes?: string;
}

interface LeaseDepositCardProps {
  leaseId: string;
  fallbackAmount: number;
}

export function LeaseDepositCard({
  leaseId,
  fallbackAmount,
}: LeaseDepositCardProps) {
  const { t } = useLocalizationContext();
  const { formatCurrency } = useLocalizationContext();
  const [deposit, setDeposit] = useState<Deposit | null>(null);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);
  const [showCreate, setShowCreate] = useState(false);
  const [showCollect, setShowCollect] = useState(false);
  const [showDeduction, setShowDeduction] = useState(false);
  const [showRefund, setShowRefund] = useState(false);

  const [deductionForm, setDeductionForm] = useState({
    category: DeductionCategory.DAMAGE as string,
    description: "",
    amount: "",
  });
  const [refundMethod, setRefundMethod] = useState("bank_transfer");
  const [refundNotes, setRefundNotes] = useState("");
  const [refundExternalReference, setRefundExternalReference] = useState("");
  const [refundConfirmed, setRefundConfirmed] = useState(false);
  const [collectionMethod, setCollectionMethod] = useState<PaymentMethod>(
    PaymentMethod.BANK_TRANSFER,
  );

  const fetchDeposit = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/security-deposits?leaseId=${leaseId}`);
      const data = await res.json();
      if (data.success) {
        setDeposit(data.data.deposits?.[0] || null);
      }
    } catch {
      toast.error(t("pages.comp.leases.LeaseDepositCard.failedToLoadDeposit"));
    } finally {
      setLoading(false);
    }
  }, [leaseId]);

  useEffect(() => {
    fetchDeposit();
  }, [fetchDeposit]);

  const handleCreate = async () => {
    setActionLoading(true);
    try {
      const res = await fetch(`/api/security-deposits`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ leaseId }),
      });
      const data = await res.json();
      if (data.success) {
        toast.success(t("pages.comp.leases.LeaseDepositCard.depositRecordCreated"));
        setShowCreate(false);
        fetchDeposit();
      } else {
        toast.error(data.error || "Failed to create deposit");
      }
    } catch {
      toast.error(t("leases.details.status.toasts.updateErrorDescription"));
    } finally {
      setActionLoading(false);
    }
  };

  const handleAction = async (action: string, body: any) => {
    if (!deposit) return;
    setActionLoading(true);
    try {
      const res = await fetch(`/api/security-deposits/${deposit._id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, ...body }),
      });
      const data = await res.json();
      if (data.success) {
        toast.success(data.message || "Action completed");
        setShowCollect(false);
        setShowDeduction(false);
        setShowRefund(false);
        fetchDeposit();
      } else {
        toast.error(data.error || "Action failed");
      }
    } catch {
      toast.error(t("leases.details.status.toasts.updateErrorDescription"));
    } finally {
      setActionLoading(false);
    }
  };

  const getStatusBadge = (status: SecurityDepositStatus) => {
    const labels: Record<SecurityDepositStatus, string> = {
      [SecurityDepositStatus.PENDING]: "Pending",
      [SecurityDepositStatus.PARTIALLY_COLLECTED]: "Partially Collected",
      [SecurityDepositStatus.COLLECTED]: "Held",
      [SecurityDepositStatus.PARTIALLY_REFUNDED]: "Partial Refund",
      [SecurityDepositStatus.FULLY_REFUNDED]: "Refunded",
      [SecurityDepositStatus.FORFEITED]: "Forfeited",
    };

    return <StatusBadge status={status} label={labels[status]} />;
  };

  const totalDeductions =
    deposit?.deductions?.reduce((s, d) => s + d.amount, 0) || 0;
  const collectedAmount = deposit?.collectedAmount || 0;
  const refundAvailable = deposit
    ? Math.max(
        0,
        Math.round(
          (collectedAmount - totalDeductions - (deposit.refundAmount || 0)) *
            100,
        ) / 100,
      )
    : 0;
  const amountRemaining = deposit
    ? Math.max(0, Math.round((deposit.amount - collectedAmount) * 100) / 100)
    : 0;
  const accountingReady = Boolean(
    deposit?.invoiceId &&
    deposit.accountingSyncStatus !== "reconciliation_required",
  );
  const isExternalRefund =
    refundAvailable > 0 && refundMethod !== "original_method";

  const changeRefundDialog = (open: boolean) => {
    setShowRefund(open);
    if (!open) {
      setRefundMethod("bank_transfer");
      setRefundNotes("");
      setRefundExternalReference("");
      setRefundConfirmed(false);
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5" />
            {t("transactions.categories.security_deposit")}
          </div>
          {deposit && getStatusBadge(deposit.status)}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        {loading ? (
          <p className="text-sm text-muted-foreground">{t("pages.comp.leases.LeaseDepositCard.loadingDeposit")}</p>
        ) : !deposit ? (
          <div className="space-y-3">
            <p className="text-sm text-muted-foreground">
              {t("pages.comp.leases.LeaseDepositCard.noDepositRecordHasBeen")}
            </p>
            <Button size="sm" onClick={() => setShowCreate(true)}>
              <Plus className="h-4 w-4 mr-2" />
              {t("pages.comp.leases.LeaseDepositCard.createDepositRecord")}
            </Button>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-3 text-sm">
              <div>
                <p className="text-muted-foreground">{t("pages.comp.leases.LeaseDepositCard.invoicedDeposit")}</p>
                <p className="font-semibold text-base">
                  {formatCurrency(deposit.amount)}
                </p>
              </div>
              <div>
                <p className="text-muted-foreground">{t("pages.comp.leases.LeaseDepositCard.collectedCash")}</p>
                <p className="font-semibold text-base">
                  {formatCurrency(collectedAmount)}
                </p>
              </div>
              {deposit.collectedDate && (
                <div>
                  <p className="text-muted-foreground">{t("dashboard.paymentStatus.collected")}</p>
                  <p>{new Date(deposit.collectedDate).toLocaleDateString()}</p>
                </div>
              )}
              {totalDeductions > 0 && (
                <div>
                  <p className="text-muted-foreground">{t("pages.comp.leases.LeaseDepositCard.totalDeductions")}</p>
                  <p className="font-semibold text-red-600">
                    -{formatCurrency(totalDeductions)}
                  </p>
                </div>
              )}
              {deposit.refundAmount && deposit.refundAmount > 0 && (
                <div>
                  <p className="text-muted-foreground">{t("transactions.status.refunded")}</p>
                  <p className="font-semibold text-green-600">
                    {formatCurrency(deposit.refundAmount)}
                  </p>
                </div>
              )}
            </div>

            {!accountingReady && (
              <div className="rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
                {t("pages.comp.leases.LeaseDepositCard.thisLegacyDepositIsNot")}
              </div>
            )}

            {deposit.deductions.length > 0 && (
              <div className="space-y-2">
                <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">
                  {t("pages.comp.leases.LeaseDepositCard.deductions")}
                </p>
                {deposit.deductions.map((d) => (
                  <div
                    key={d._id}
                    className="flex justify-between items-center p-2 rounded bg-muted text-sm"
                  >
                    <div>
                      <span className="font-medium capitalize">
                        {d.category.replace("_", " ")}
                      </span>
                      <span className="text-muted-foreground ml-2">
                        {d.description}
                      </span>
                    </div>
                    <span className="text-red-600 font-medium">
                      -{formatCurrency(d.amount)}
                    </span>
                  </div>
                ))}
              </div>
            )}

            <div className="flex flex-wrap gap-2 pt-2">
              {accountingReady &&
                [
                  SecurityDepositStatus.PENDING,
                  SecurityDepositStatus.PARTIALLY_COLLECTED,
                ].includes(deposit.status) && (
                  <Button size="sm" onClick={() => setShowCollect(true)}>
                    <DollarSign className="h-4 w-4 mr-2" />
                    {t("pages.comp.leases.LeaseDepositCard.recordOfflineCollection")}
                  </Button>
                )}
              {accountingReady &&
                deposit.status === SecurityDepositStatus.COLLECTED && (
                  <>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        setDeductionForm({
                          category: DeductionCategory.DAMAGE,
                          description: "",
                          amount: "",
                        });
                        setShowDeduction(true);
                      }}
                    >
                      <AlertTriangle className="h-4 w-4 mr-2" />
                      {t("pages.comp.leases.LeaseDepositCard.addDeduction")}
                    </Button>
                    <Button size="sm" onClick={() => changeRefundDialog(true)}>
                      <RefreshCw className="h-4 w-4 mr-2" />
                      {t("pages.comp.leases.LeaseDepositCard.recordRefund")}
                    </Button>
                  </>
                )}
            </div>
          </>
        )}
      </CardContent>

      {/* Create Dialog */}
      <Dialog open={showCreate} onOpenChange={setShowCreate}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("pages.comp.leases.LeaseDepositCard.createSecurityDepositRecord")}</DialogTitle>
            <DialogDescription>
              {t("pages.comp.leases.LeaseDepositCard.linkThisLeaseSCanonical")}
            </DialogDescription>
          </DialogHeader>
          <div className="rounded-lg bg-muted p-4">
            <p className="text-sm text-muted-foreground">
              {t("pages.comp.leases.LeaseDepositCard.leaseDepositCharge")}
            </p>
            <p className="text-lg font-semibold">
              {formatCurrency(fallbackAmount)}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              {t("pages.comp.leases.LeaseDepositCard.theServerWillUseThe")}
            </p>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowCreate(false)}>
              {t("common.cancel")}
            </Button>
            <Button onClick={handleCreate} disabled={actionLoading}>
              {actionLoading ? t("pages.comp.leases.LeaseDepositCard.creating") : t("pages.comp.leases.LeaseDepositCard.create")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Collect Dialog */}
      <Dialog open={showCollect} onOpenChange={setShowCollect}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("pages.comp.leases.LeaseDepositCard.recordOfflineDepositCollection")}</DialogTitle>
            <DialogDescription>
              {t("pages.comp.leases.LeaseDepositCard.confirmThatHasAlreadyBeen", { formatCurrency: formatCurrency(amountRemaining) })}
            </DialogDescription>
          </DialogHeader>
          <div>
            <Label>{t("leases.details.payments.fields.paymentMethod")}</Label>
            <Select
              value={collectionMethod}
              onValueChange={(value) =>
                setCollectionMethod(value as PaymentMethod)
              }
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={PaymentMethod.BANK_TRANSFER}>
                  {t("leases.details.payments.methods.bank_transfer")}
                </SelectItem>
                <SelectItem value={PaymentMethod.ACH}>ACH</SelectItem>
                <SelectItem value={PaymentMethod.CHECK}>{t("leases.details.payments.methods.check")}</SelectItem>
                <SelectItem value={PaymentMethod.CASH}>{t("financial.cash")}</SelectItem>
                <SelectItem value={PaymentMethod.MONEY_ORDER}>
                  {t("payments.filters.moneyOrder")}
                </SelectItem>
                <SelectItem value={PaymentMethod.OTHER}>{t("calendar.platform.other")}</SelectItem>
              </SelectContent>
            </Select>
            <p className="mt-2 text-xs text-muted-foreground">
              {t("pages.comp.leases.LeaseDepositCard.useThisForFundsAlready")}
            </p>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowCollect(false)}>
              {t("common.cancel")}
            </Button>
            <Button
              onClick={() =>
                handleAction("collect", { paymentMethod: collectionMethod })
              }
              disabled={actionLoading}
            >
              {actionLoading ? t("pages.comp.leases.LeaseDepositCard.processing") : t("pages.comp.leases.LeaseDepositCard.saveOfflineCollection")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Deduction Dialog */}
      <Dialog open={showDeduction} onOpenChange={setShowDeduction}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("pages.comp.leases.LeaseDepositCard.addDeduction")}</DialogTitle>
            <DialogDescription>
              {t("pages.comp.leases.LeaseDepositCard.recordADeductionAgainstThe")}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <Label>{t("expenses.table.category")}</Label>
              <Select
                value={deductionForm.category}
                onValueChange={(v) =>
                  setDeductionForm({ ...deductionForm, category: v })
                }
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="damage">{t("pages.comp.leases.LeaseDepositCard.propertyDamage")}</SelectItem>
                  <SelectItem value="unpaid_rent">{t("pages.comp.leases.LeaseDepositCard.unpaidRent")}</SelectItem>
                  <SelectItem value="cleaning">{t("expenses.categories.cleaning")}</SelectItem>
                  <SelectItem value="key_replacement">
                    {t("pages.comp.leases.LeaseDepositCard.keyReplacement")}
                  </SelectItem>
                  <SelectItem value="lease_break">{t("pages.comp.leases.LeaseDepositCard.leaseBreakFee")}</SelectItem>
                  <SelectItem value="other">{t("calendar.platform.other")}</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>{t("admin.roles.dialog.description")}</Label>
              <Textarea
                value={deductionForm.description}
                onChange={(e) =>
                  setDeductionForm({
                    ...deductionForm,
                    description: e.target.value,
                  })
                }
                placeholder={t("pages.comp.leases.LeaseDepositCard.describeTheDeduction")}
              />
            </div>
            <div>
              <Label>{t("expenses.table.amount")}</Label>
              <Input
                type="number"
                min="0"
                step="0.01"
                value={deductionForm.amount}
                onChange={(e) =>
                  setDeductionForm({
                    ...deductionForm,
                    amount: e.target.value,
                  })
                }
                placeholder="0.00"
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowDeduction(false)}>
              {t("common.cancel")}
            </Button>
            <Button
              onClick={() =>
                handleAction("add-deduction", {
                  category: deductionForm.category,
                  description: deductionForm.description,
                  amount: parseFloat(deductionForm.amount),
                })
              }
              disabled={
                actionLoading ||
                !deductionForm.description ||
                !deductionForm.amount
              }
            >
              {actionLoading ? t("pages.comp.leases.LeaseDepositCard.adding") : t("pages.comp.leases.LeaseDepositCard.addDeduction")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Refund Dialog */}
      <Dialog open={showRefund} onOpenChange={changeRefundDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("pages.comp.leases.LeaseDepositCard.recordSecurityDepositRefund")}</DialogTitle>
            <DialogDescription>
              {t("pages.comp.leases.LeaseDepositCard.originalMethodReturnsAreSent")}
            </DialogDescription>
          </DialogHeader>
          {deposit && (
            <div className="space-y-4">
              <div className="rounded-lg bg-muted p-4 space-y-2">
                <div className="flex justify-between">
                  <span>{t("pages.comp.leases.LeaseDepositCard.collectedCash")}</span>
                  <span className="font-medium">
                    {formatCurrency(collectedAmount)}
                  </span>
                </div>
                {deposit.deductions.map((d) => (
                  <div
                    key={d._id}
                    className="flex justify-between text-sm text-red-600"
                  >
                    <span>
                      {d.category.replace("_", " ")} — {d.description}
                    </span>
                    <span>-{formatCurrency(d.amount)}</span>
                  </div>
                ))}
                <div className="border-t pt-2 flex justify-between font-bold">
                  <span>{t("pages.comp.leases.LeaseDepositCard.refundAmount")}</span>
                  <span className="text-green-600">
                    {formatCurrency(refundAvailable)}
                  </span>
                </div>
              </div>
              <div>
                <Label>{t("pages.comp.leases.LeaseDepositCard.refundMethod")}</Label>
                <Select value={refundMethod} onValueChange={setRefundMethod}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="bank_transfer">{t("leases.details.payments.methods.bank_transfer")}</SelectItem>
                    <SelectItem value="check">{t("leases.details.payments.methods.check")}</SelectItem>
                    <SelectItem value="original_method">
                      {t("pages.comp.leases.LeaseDepositCard.originalPaymentMethod")}
                    </SelectItem>
                  </SelectContent>
                </Select>
              </div>
              {isExternalRefund && (
                <div>
                  <Label htmlFor="refund-reference">{t("pages.comp.leases.LeaseDepositCard.bankCheckReference")}</Label>
                  <Input
                    id="refund-reference"
                    value={refundExternalReference}
                    onChange={(event) =>
                      setRefundExternalReference(event.target.value)
                    }
                    placeholder={t("pages.comp.leases.LeaseDepositCard.transactionOrCheckNumber")}
                  />
                </div>
              )}
              <div>
                <Label>{t("pages.comp.leases.LeaseDepositCard.refundReason")}</Label>
                <Textarea
                  value={refundNotes}
                  onChange={(e) => setRefundNotes(e.target.value)}
                  placeholder={t("pages.comp.leases.LeaseDepositCard.whyThisDepositIsBeing")}
                />
              </div>
              {isExternalRefund && (
                <label className="flex items-start gap-2 text-sm">
                  <input
                    type="checkbox"
                    className="mt-1"
                    checked={refundConfirmed}
                    onChange={(event) =>
                      setRefundConfirmed(event.target.checked)
                    }
                  />
                  <span>
                    {t("pages.comp.leases.LeaseDepositCard.iConfirmThatTheExternal")}
                  </span>
                </label>
              )}
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => changeRefundDialog(false)}>
              {t("common.cancel")}
            </Button>
            <Button
              onClick={() =>
                handleAction("refund", {
                  refundMethod,
                  refundNotes,
                  externalReference: refundExternalReference,
                  confirmExternalRefund: refundConfirmed,
                })
              }
              disabled={
                actionLoading ||
                refundNotes.trim().length < 3 ||
                (isExternalRefund &&
                  (refundExternalReference.trim().length < 3 ||
                    !refundConfirmed))
              }
            >
              {actionLoading
                ? t("pages.comp.leases.LeaseDepositCard.processing")
                : refundAvailable > 0
                  ? t("pages.comp.leases.LeaseDepositCard.processRefund")
                  : t("pages.comp.leases.LeaseDepositCard.finalizeForfeiture")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}
