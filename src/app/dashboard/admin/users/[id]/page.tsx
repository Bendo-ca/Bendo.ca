"use client";

import React, { useState, useEffect, useCallback, use } from "react";
import { useRouter } from "next/navigation";
import { useSession } from "@/lib/auth-client";
import { toast } from "sonner";
import { useLocalizationContext } from "@/components/providers/LocalizationProvider";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Separator } from "@/components/ui/separator";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ConfirmationDialog } from "@/components/ui/confirmation-dialog";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import {
  ArrowLeft,
  Edit,
  Shield,
  Mail,
  Phone,
  Calendar,
  User,
  Building2,
  FileText,
  CheckCircle,
  XCircle,
  Clock,
  DollarSign,
  ShieldCheck,
  Camera,
  Eye,
  ExternalLink,
  AlertTriangle,
} from "lucide-react";
import { UserRole, IUser } from "@/types";
import { formatDate } from "@/lib/utils";
import { UserActivityLog } from "@/components/users/user-activity-log";
import { UserSessionManagement } from "@/components/users/user-session-management";
import { formatCurrency } from "@/lib/utils/formatting";
import { useAuthorization } from "@/hooks/useAuthorization";

interface UserDetailPageProps {
  params: Promise<{ id: string }>;
}

interface UserPropertyPreview {
  _id: string;
  name: string;
  address: string;
  status?: string;
}

interface UserStats {
  propertiesCount: number;
  leasesCount: number;
  totalPayments: number;
  maintenanceRequests: number;
  properties: UserPropertyPreview[];
}

export default function UserDetailPage({ params }: UserDetailPageProps) {
  const { id } = use(params);
  const router = useRouter();
  const { data: session, status: sessionStatus } = useSession();
  const { t } = useLocalizationContext();
  const { canManageUsers, canViewUsers } = useAuthorization();
  const [user, setUser] = useState<IUser | null>(null);
  const [userStats, setUserStats] = useState<UserStats>({
    propertiesCount: 0,
    leasesCount: 0,
    totalPayments: 0,
    maintenanceRequests: 0,
    properties: [],
  });
  const [isLoading, setIsLoading] = useState(true);
  const [isStatsLoading, setIsStatsLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState<
    "reset" | "lock" | "verify" | null
  >(null);
  // const [showDeleteDialog, setShowDeleteDialog] = useState(false);
  // const [isDeleting, setIsDeleting] = useState(false);
  const [userId, setUserId] = useState<string>("");
  const [activeTab, setActiveTab] = useState("overview");

  // KYC Review & Preview States
  const [rejectDialogOpen, setRejectDialogOpen] = useState(false);
  const [rejectionReason, setRejectionReason] = useState("");
  const [isRejecting, setIsRejecting] = useState(false);
  const [previewImage, setPreviewImage] = useState<{ url: string; title: string } | null>(null);

  // Check permissions for single company architecture
  // Fetch user details
  const fetchUser = useCallback(
    async (id: string) => {
      try {
        setIsLoading(true);
        const response = await fetch(`/api/users/${id}`);

        if (!response.ok) {
          throw new Error("Failed to fetch user details");
        }

        const data = await response.json();
        const normalizedUser = (data?.data?.data ?? data?.data ?? data) as
          | IUser
          | undefined;

        if (!normalizedUser || typeof normalizedUser !== "object") {
          throw new Error("Invalid user data received");
        }

        setUser(normalizedUser);
        if (normalizedUser._id) {
          const resolvedId =
            typeof normalizedUser._id === "string"
              ? normalizedUser._id
              : normalizedUser._id.toString();
          setUserId(resolvedId);
        }
      } catch (error) {
        console.error("Error fetching user:", error);
        toast.error(t("admin.userDetail.toast.loadFailed"));
        router.push("/dashboard/admin/users");
      } finally {
        setIsLoading(false);
      }
    },
    [router, t],
  );

  // Fetch user statistics from the real aggregation endpoint
  const fetchUserStats = useCallback(
    async (id: string) => {
      try {
        setIsStatsLoading(true);

        const response = await fetch(`/api/users/${id}/stats`);
        if (!response.ok) {
          throw new Error("Failed to fetch user stats");
        }

        const json = await response.json();
        const stats = (json?.data ?? json) as Partial<UserStats>;

        setUserStats({
          propertiesCount: stats.propertiesCount ?? 0,
          leasesCount: stats.leasesCount ?? 0,
          totalPayments: stats.totalPayments ?? 0,
          maintenanceRequests: stats.maintenanceRequests ?? 0,
          properties: stats.properties ?? [],
        });
      } catch (error) {
        console.error("Error fetching user stats:", error);
        toast.error(t("admin.userDetail.toast.statsFailed"));
      } finally {
        setIsStatsLoading(false);
      }
    },
    [t],
  );

  // Admin action: send a password reset email to the user
  const handleResetPassword = async () => {
    if (!user?.email) return;
    try {
      setActionLoading("reset");
      const response = await fetch("/api/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: user.email }),
      });
      if (!response.ok) {
        throw new Error("Failed to send reset email");
      }
      toast.success(t("admin.userDetail.adminActions.resetPasswordToast"));
    } catch (error) {
      console.error("Error sending reset email:", error);
      toast.error(t("admin.userDetail.toast.actionFailed"));
    } finally {
      setActionLoading(null);
    }
  };

  // Admin action: mark the user's email as verified
  const handleVerifyEmail = async () => {
    try {
      setActionLoading("verify");
      const response = await fetch(`/api/users/${userId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ emailVerified: new Date().toISOString() }),
      });
      if (!response.ok) {
        throw new Error("Failed to verify email");
      }
      toast.success(t("admin.userDetail.adminActions.verifyEmailToast"));
      await fetchUser(userId);
    } catch (error) {
      console.error("Error verifying email:", error);
      toast.error(t("admin.userDetail.toast.actionFailed"));
    } finally {
      setActionLoading(null);
    }
  };

  // Admin action: block or unblock account access
  const handleToggleAccountLock = async () => {
    if (!user || !userId) return;

    const shouldLockAccount = !user.isLocked;

    try {
      setActionLoading("lock");
      const response = await fetch(`/api/users/${userId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          shouldLockAccount
            ? { isLocked: true, lockedUntil: null }
            : {
                isLocked: false,
                lockedUntil: null,
                failedLoginAttempts: 0,
              },
        ),
      });
      if (!response.ok) {
        throw new Error("Failed to update account lock state");
      }
      toast.success(
        t(
          shouldLockAccount
            ? "admin.userDetail.adminActions.lockAccountToast"
            : "admin.userDetail.adminActions.unlockAccountToast",
        ),
      );
      await fetchUser(userId);
    } catch (error) {
      console.error("Error updating account lock state:", error);
      toast.error(t("admin.userDetail.toast.actionFailed"));
    } finally {
      setActionLoading(null);
    }
  };

  // Admin action: approve and activate account with KYC
  const handleApproveUser = async () => {
    if (!userId) return;
    try {
      setActionLoading("verify");
      const response = await fetch(`/api/users/${userId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kycAction: "approve",
          isActive: true,
          status: "ACTIVE",
          tenantStatus: "approved",
        }),
      });
      if (!response.ok) {
        throw new Error("Failed to activate user");
      }
      toast.success("Dossier KYC validé et compte activé ! Un courriel de confirmation a été envoyé à l'utilisateur.");
      await fetchUser(userId);
    } catch (err) {
      toast.error("Erreur lors de la validation du compte");
    } finally {
      setActionLoading(null);
    }
  };

  // Admin action: reject KYC with documented reason
  const handleRejectKyc = async () => {
    if (!userId) return;
    if (!rejectionReason.trim()) {
      toast.error("Veuillez indiquer un motif de refus pour informer l'utilisateur.");
      return;
    }
    try {
      setIsRejecting(true);
      const response = await fetch(`/api/users/${userId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kycAction: "reject",
          rejectionReason: rejectionReason.trim(),
        }),
      });
      if (!response.ok) {
        throw new Error("Failed to reject KYC");
      }
      toast.success("Dossier KYC refusé. Un courriel explicatif a été expédié à l'utilisateur.");
      setRejectDialogOpen(false);
      setRejectionReason("");
      await fetchUser(userId);
    } catch (err) {
      toast.error("Erreur lors du refus du dossier KYC");
    } finally {
      setIsRejecting(false);
    }
  };

  // Handle user deletion
  // DISABLED: Delete functionality temporarily disabled
  // const handleDeleteUser = async () => {
  //   try {
  //     setIsDeleting(true);
  //     const response = await fetch(`/api/users/${userId}`, {
  //       method: "DELETE",
  //     });

  //     if (!response.ok) {
  //       throw new Error("Failed to delete user");
  //     }

  //     toast.success("User deactivated successfully");
  //     router.push("/dashboard/admin/users");
  //   } catch (error) {
  //     console.error("Error deleting user:", error);
  //     toast.error("Failed to deactivate user");
  //   } finally {
  //     setIsDeleting(false);
  //     setShowDeleteDialog(false);
  //   }
  // };

  // Role badge color
  const getRoleColor = (
    role: UserRole,
  ):
    | "default"
    | "secondary"
    | "destructive"
    | "outline"
    | "success"
    | "warning"
    | "info" => {
    switch (role) {
      case UserRole.ADMIN:
        return "destructive";
      case UserRole.MANAGER:
        return "default";
      case UserRole.TENANT:
        return "outline";
      default:
        return "outline";
    }
  };

  // Format role display
  const formatRole = (role: UserRole) => {
    if (!role) return "Unknown Role";
    return role.replace("_", " ").replace(/\b\w/g, (l) => l.toUpperCase());
  };

  // Initialize component
  useEffect(() => {
    if (!id) {
      return;
    }

    setUserId(id);

    if (sessionStatus === "loading") {
      return;
    }

    if (!canViewUsers) {
      setIsLoading(false);
      return;
    }

    fetchUser(id);
  }, [id, canViewUsers, fetchUser, sessionStatus]);

  // Fetch stats when user data is loaded
  useEffect(() => {
    if (user && userId) {
      fetchUserStats(userId);
    }
  }, [user, userId, fetchUserStats]);

  if (sessionStatus === "loading" || isLoading) {
    return (
      <div className="space-y-6">
        {/* Header Skeleton */}
        <div className="flex items-center gap-4">
          <div className="h-9 w-16 bg-muted rounded animate-pulse" />
          <div className="space-y-2">
            <div className="h-8 w-64 bg-muted rounded animate-pulse" />
            <div className="h-4 w-48 bg-muted rounded animate-pulse" />
          </div>
        </div>

        {/* User Info Skeleton */}
        <div className="grid gap-6 lg:grid-cols-3">
          <div className="lg:col-span-1">
            <div className="h-96 bg-muted rounded-lg animate-pulse" />
          </div>
          <div className="lg:col-span-2">
            <div className="h-96 bg-muted rounded-lg animate-pulse" />
          </div>
        </div>
      </div>
    );
  }

  if (!canViewUsers) {
    return (
      <div className="flex items-center justify-center h-96">
        <div className="text-center">
          <Shield className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
          <h3 className="text-lg font-semibold">
            {t("admin.userDetail.accessDenied.title")}
          </h3>
          <p className="text-muted-foreground">
            {t("admin.userDetail.accessDenied.description")}
          </p>
          <Button
            variant="outline"
            onClick={() => router.back()}
            className="mt-4"
          >
            <ArrowLeft className="h-4 w-4 mr-2" />
            {t("admin.userDetail.accessDenied.goBack")}
          </Button>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="flex items-center justify-center h-96">
        <div className="text-center">
          <User className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
          <h3 className="text-lg font-semibold">
            {t("admin.userDetail.notFound.title")}
          </h3>
          <p className="text-muted-foreground">
            {t("admin.userDetail.notFound.description")}
          </p>
          <Button
            variant="outline"
            onClick={() => router.push("/dashboard/admin/users")}
            className="mt-4"
          >
            <ArrowLeft className="h-4 w-4 mr-2" />
            {t("admin.userDetail.notFound.backToUsers")}
          </Button>
        </div>
      </div>
    );
  }

  const isViewingSelf = userId === session?.user?.id;
  const isLockActionDisabled =
    actionLoading === "lock" || (!user.isLocked && isViewingSelf);
  const userDisplayName =
    [user.firstName, user.lastName].filter(Boolean).join(" ") || user.email;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="space-y-2">
          <h1 className="text-2xl font-semibold tracking-tight">
            {user?.firstName} {user?.lastName}
          </h1>
          <p className="text-sm text-muted-foreground">
            {t("admin.userDetail.title")}
          </p>
        </div>

        <div className="flex items-center gap-2">
          {canManageUsers && (
            <div className="flex items-center gap-2">
              {(!user?.isActive || (user as any)?.status === "PENDING_VERIFICATION") && (
                <Button
                  size="sm"
                  className="bg-emerald-600 hover:bg-emerald-700 text-white font-medium"
                  onClick={handleApproveUser}
                  disabled={actionLoading !== null}
                >
                  <CheckCircle className="h-4 w-4 mr-2" />
                  Valider le compte
                </Button>
              )}
              <Button
                size="sm"
                variant="outline"
                onClick={() =>
                  router.push(`/dashboard/admin/users/${userId}/edit`)
                }
              >
                <Edit className="h-4 w-4 mr-2" />
                {t("admin.userDetail.editUser")}
              </Button>
            </div>
          )}
          <Button variant="outline" size="sm" onClick={() => router.back()}>
            <ArrowLeft className="h-4 w-4 mr-2" />
            {t("admin.userDetail.back")}
          </Button>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        {/* User Profile Card */}
        <div className="lg:col-span-1">
          <Card>
            <CardHeader className="text-center">
              <div className="flex justify-center mb-4">
                <Avatar className="h-24 w-24">
                  <AvatarImage src={user?.avatar || ""} />
                  <AvatarFallback className="text-2xl">
                    {user?.firstName?.[0]}
                    {user?.lastName?.[0]}
                  </AvatarFallback>
                </Avatar>
              </div>
              <CardTitle className="text-xl">
                {user?.firstName} {user?.lastName}
              </CardTitle>
              <CardDescription className="flex items-center justify-center gap-2">
                <Badge variant={getRoleColor(user?.role as UserRole)}>
                  {formatRole(user?.role as UserRole)}
                </Badge>
                <Badge variant={user?.isActive ? "default" : "secondary"}>
                  {user?.isActive ? "Active" : "Inactive"}
                </Badge>
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-3">
                <div className="flex items-center gap-3">
                  <Mail className="h-4 w-4 text-muted-foreground" />
                  <span className="text-sm">{user?.email}</span>
                </div>
                {user?.phone && (
                  <div className="flex items-center gap-3">
                    <Phone className="h-4 w-4 text-muted-foreground" />
                    <span className="text-sm">{user?.phone}</span>
                  </div>
                )}
                <div className="flex items-center gap-3">
                  <Calendar className="h-4 w-4 text-muted-foreground" />
                  <span className="text-sm">
                    {t("admin.userDetail.joined")} {formatDate(user?.createdAt)}
                  </span>
                </div>
                {user?.lastLogin && (
                  <div className="flex items-center gap-3">
                    <Clock className="h-4 w-4 text-muted-foreground" />
                    <span className="text-sm">
                      {t("admin.userDetail.lastLogin")}{" "}
                      {formatDate(user?.lastLogin)}
                    </span>
                  </div>
                )}
              </div>

              <Separator />

              <div className="space-y-3">
                {(!user?.isActive || (user as any)?.status === "PENDING_VERIFICATION") && (
                  <div className="rounded-lg bg-amber-50 dark:bg-amber-950/40 p-3.5 border border-amber-200 dark:border-amber-800 text-sm text-amber-800 dark:text-amber-200 space-y-2">
                    <div className="font-semibold flex items-center gap-1.5">
                      <Clock className="h-4 w-4" />
                      Compte en attente de validation
                    </div>
                    <p className="text-xs">
                      Ce profil n&apos;a pas encore été activé. Vérifiez les informations ci-dessous puis validez l&apos;accès.
                    </p>
                    <Button
                      size="sm"
                      className="w-full bg-emerald-600 hover:bg-emerald-700 text-white text-xs"
                      onClick={handleApproveUser}
                      disabled={actionLoading !== null}
                    >
                      <CheckCircle className="h-3.5 w-3.5 mr-1.5" />
                      Valider et activer ce compte
                    </Button>
                  </div>
                )}

                <h4 className="text-sm font-medium">
                  {t("admin.userDetail.accountStatus")}
                </h4>
                <div className="flex items-center gap-2">
                  {user?.isActive ? (
                    <CheckCircle className="h-4 w-4 text-green-600" />
                  ) : (
                    <XCircle className="h-4 w-4 text-amber-600" />
                  )}
                  <span className="text-sm">
                    {user?.isActive
                      ? t("admin.userDetail.accountActive")
                      : "En attente de validation"}
                  </span>
                </div>
                {Boolean(user?.avatar || (user as any)?.image) && (
                  <div className="space-y-1.5 pt-2 border-t border-muted">
                    <h5 className="text-xs font-medium text-muted-foreground">Pièce justificative fournie</h5>
                    <a
                      href={user?.avatar || (user as any)?.image}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 text-xs text-blue-600 dark:text-blue-400 hover:underline font-medium"
                    >
                      <FileText className="h-3.5 w-3.5" />
                      Afficher la pièce d&apos;identité téléversée
                    </a>
                  </div>
                )}
                {!!user?.emailVerified && (
                  <div className="flex items-center gap-2">
                    <CheckCircle className="h-4 w-4 text-green-600" />
                    <span className="text-sm">
                      {t("admin.userDetail.emailVerified")}
                    </span>
                  </div>
                )}
              </div>
            </CardContent>
          </Card>
        </div>

        {/* User Details Tabs & KYC Module */}
        <div className="lg:col-span-2 space-y-6">
          {/* KYC Inspection Card */}
          {Boolean((user as any)?.kyc || user?.avatar || (user as any)?.image) && (
            <Card className="border-2 border-primary/20 shadow-sm overflow-hidden">
              <CardHeader className="bg-muted/30 pb-4">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <ShieldCheck className="h-6 w-6 text-primary shrink-0" />
                    <div>
                      <CardTitle className="text-lg font-bold">
                        Dossier de Vérification d&apos;Identité (KYC)
                      </CardTitle>
                      <CardDescription className="text-xs">
                        Inspectez les pièces officielles et comparez le selfie biométrique pour valider ou refuser l&apos;identité du titulaire.
                      </CardDescription>
                    </div>
                  </div>
                  <div>
                    {(user as any)?.kyc?.status === "APPROVED" || (user?.isActive && !(user as any)?.kyc?.status) ? (
                      <Badge className="bg-emerald-600 text-white font-semibold">
                        <CheckCircle className="h-3.5 w-3.5 mr-1" />
                        KYC VALIDÉ & ACTIF
                      </Badge>
                    ) : (user as any)?.kyc?.status === "REJECTED" ? (
                      <Badge className="bg-red-600 text-white font-semibold">
                        <XCircle className="h-3.5 w-3.5 mr-1" />
                        KYC REFUSÉ
                      </Badge>
                    ) : (
                      <Badge className="bg-amber-500 text-white font-semibold animate-pulse">
                        <Clock className="h-3.5 w-3.5 mr-1" />
                        EN ATTENTE DE VALIDATION
                      </Badge>
                    )}
                  </div>
                </div>
              </CardHeader>
              <CardContent className="space-y-6 pt-5">
                {/* Document Metadata */}
                {(user as any)?.kyc && (
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 p-4 rounded-xl bg-muted/40 text-xs">
                    <div>
                      <span className="text-muted-foreground block font-medium">Type de document :</span>
                      <span className="font-semibold text-foreground text-sm">
                        {(user as any).kyc.documentType === "driver_license"
                          ? "Permis de conduire"
                          : (user as any).kyc.documentType === "passport"
                          ? "Passeport"
                          : (user as any).kyc.documentType === "national_id"
                          ? "Carte d'identité"
                          : (user as any).kyc.documentType === "residence_permit"
                          ? "Résidence permanente"
                          : (user as any).kyc.documentType || "Non spécifié"}
                      </span>
                    </div>
                    <div>
                      <span className="text-muted-foreground block font-medium">Numéro de document :</span>
                      <span className="font-mono font-bold text-foreground text-sm">
                        {(user as any).kyc.documentNumber || "N/A"}
                      </span>
                    </div>
                    <div>
                      <span className="text-muted-foreground block font-medium">Date d&apos;expiration :</span>
                      <span className="font-semibold text-foreground text-sm">
                        {(user as any).kyc.expiryDate || "N/A"}
                      </span>
                    </div>
                    <div>
                      <span className="text-muted-foreground block font-medium">Pays émetteur :</span>
                      <span className="font-semibold text-foreground text-sm">
                        {(user as any).kyc.issuingCountry || "Canada"}
                      </span>
                    </div>
                    {(user as any).kyc.rejectionReason && (
                      <div className="col-span-2 sm:col-span-4 mt-2 p-3 rounded-lg bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-800 text-red-800 dark:text-red-300">
                        <strong>Motif du refus enregistré :</strong> {(user as any).kyc.rejectionReason}
                      </div>
                    )}
                  </div>
                )}

                {/* Side-by-Side Face Comparison */}
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between text-xs font-bold text-muted-foreground uppercase tracking-wider">
                    <span>Comparaison Faciale Biométrique (Pièce vs Selfie)</span>
                    <span className="text-[11px] font-normal text-muted-foreground">Cliquez sur une image pour l&apos;agrandir</span>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    {/* ID Front */}
                    <div className="space-y-1.5 rounded-xl border border-muted p-3 bg-card shadow-xs">
                      <div className="text-xs font-semibold flex items-center justify-between">
                        <span>Pièce — Recto</span>
                        <Badge variant="outline" className="text-[10px]">Officiel</Badge>
                      </div>
                      {((user as any)?.kyc?.idFrontUrl || user?.avatar || (user as any)?.image) ? (
                        <div
                          className="relative aspect-[4/3] w-full overflow-hidden rounded-lg bg-black/5 cursor-pointer group border hover:border-primary transition-all"
                          onClick={() =>
                            setPreviewImage({
                              url: (user as any)?.kyc?.idFrontUrl || user?.avatar || (user as any)?.image,
                              title: "Pièce d'identité — Recto",
                            })
                          }
                        >
                          <img
                            src={(user as any)?.kyc?.idFrontUrl || user?.avatar || (user as any)?.image}
                            alt="Pièce Recto"
                            className="h-full w-full object-cover transition-transform group-hover:scale-105"
                          />
                          <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity text-white text-xs font-medium gap-1.5">
                            <Eye className="h-4 w-4" /> Agrandir
                          </div>
                        </div>
                      ) : (
                        <div className="flex items-center justify-center aspect-[4/3] rounded-lg bg-muted/20 text-xs text-muted-foreground">
                          Non fourni
                        </div>
                      )}
                    </div>

                    {/* ID Back */}
                    <div className="space-y-1.5 rounded-xl border border-muted p-3 bg-card shadow-xs">
                      <div className="text-xs font-semibold flex items-center justify-between">
                        <span>Pièce — Verso</span>
                        <Badge variant="outline" className="text-[10px]">Officiel</Badge>
                      </div>
                      {(user as any)?.kyc?.idBackUrl ? (
                        <div
                          className="relative aspect-[4/3] w-full overflow-hidden rounded-lg bg-black/5 cursor-pointer group border hover:border-primary transition-all"
                          onClick={() =>
                            setPreviewImage({
                              url: (user as any)?.kyc?.idBackUrl,
                              title: "Pièce d'identité — Verso",
                            })
                          }
                        >
                          <img
                            src={(user as any)?.kyc?.idBackUrl}
                            alt="Pièce Verso"
                            className="h-full w-full object-cover transition-transform group-hover:scale-105"
                          />
                          <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity text-white text-xs font-medium gap-1.5">
                            <Eye className="h-4 w-4" /> Agrandir
                          </div>
                        </div>
                      ) : (
                        <div className="flex items-center justify-center aspect-[4/3] rounded-lg bg-muted/20 text-xs text-muted-foreground text-center p-2">
                          {(user as any)?.kyc?.documentType === "passport" ? "Non requis (Passeport)" : "Non fourni"}
                        </div>
                      )}
                    </div>

                    {/* Face Selfie */}
                    <div className="space-y-1.5 rounded-xl border-2 border-primary/40 p-3 bg-primary/5 dark:bg-primary/10 shadow-xs">
                      <div className="text-xs font-bold text-primary flex items-center justify-between">
                        <span className="flex items-center gap-1.5">
                          <Camera className="h-3.5 w-3.5" />
                          Selfie du Visage
                        </span>
                        <Badge className="text-[10px] bg-primary text-primary-foreground font-bold">Biométrie</Badge>
                      </div>
                      {(user as any)?.kyc?.selfieUrl ? (
                        <div
                          className="relative aspect-[4/3] w-full overflow-hidden rounded-lg bg-black/5 cursor-pointer group border border-primary/40 hover:border-primary transition-all"
                          onClick={() =>
                            setPreviewImage({
                              url: (user as any)?.kyc?.selfieUrl,
                              title: "Selfie du visage (Vérification Biométrique)",
                            })
                          }
                        >
                          <img
                            src={(user as any)?.kyc?.selfieUrl}
                            alt="Selfie visage"
                            className="h-full w-full object-cover transition-transform group-hover:scale-105"
                          />
                          <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity text-white text-xs font-medium gap-1.5">
                            <Eye className="h-4 w-4" /> Agrandir
                          </div>
                        </div>
                      ) : (
                        <div className="flex items-center justify-center aspect-[4/3] rounded-lg bg-muted/20 text-xs text-muted-foreground">
                          Selfie non fourni
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                {/* Proof of ownership if landlord */}
                {(user as any)?.kyc?.proofOfOwnershipUrl && (
                  <div className="p-3.5 rounded-xl border bg-muted/20 flex items-center justify-between text-xs">
                    <span className="font-semibold flex items-center gap-2">
                      <FileText className="h-4 w-4 text-primary" /> Justificatif de propriété du bailleur
                    </span>
                    <a
                      href={(user as any).kyc.proofOfOwnershipUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-primary hover:underline font-bold"
                    >
                      <ExternalLink className="h-3.5 w-3.5" /> Ouvrir le document
                    </a>
                  </div>
                )}

                {/* Action Bar */}
                <div className="flex flex-wrap items-center justify-end gap-3 pt-4 border-t border-muted">
                  <Button
                    variant="destructive"
                    size="sm"
                    onClick={() => setRejectDialogOpen(true)}
                    disabled={actionLoading !== null || isRejecting}
                  >
                    <XCircle className="h-4 w-4 mr-1.5" />
                    Refuser le KYC...
                  </Button>
                  <Button
                    className="bg-emerald-600 hover:bg-emerald-700 text-white font-semibold"
                    size="sm"
                    onClick={handleApproveUser}
                    disabled={actionLoading !== null || isRejecting}
                  >
                    <CheckCircle className="h-4 w-4 mr-1.5" />
                    Valider le KYC & Activer le compte
                  </Button>
                </div>
              </CardContent>
            </Card>
          )}

          <Tabs
            value={activeTab}
            onValueChange={setActiveTab}
            className="space-y-4"
          >
            <TabsList>
              <TabsTrigger value="overview">
                {t("admin.userDetail.tabs.overview")}
              </TabsTrigger>
              <TabsTrigger value="activity">
                {t("admin.userDetail.tabs.activity")}
              </TabsTrigger>
              <TabsTrigger value="properties">
                {t("admin.userDetail.tabs.properties")}
              </TabsTrigger>
              <TabsTrigger value="settings">
                {t("admin.userDetail.tabs.settings")}
              </TabsTrigger>
            </TabsList>

            <TabsContent value="overview" className="space-y-4">
              <Card>
                <CardHeader>
                  <CardTitle>
                    {t("admin.userDetail.accountInfo.title")}
                  </CardTitle>
                  <CardDescription>
                    {t("admin.userDetail.accountInfo.description")}
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className="text-sm font-medium text-muted-foreground">
                        {t("admin.userDetail.accountInfo.userId")}
                      </label>
                      <p className="text-sm font-mono">
                        {user?._id?.toString() || "N/A"}
                      </p>
                    </div>
                    <div>
                      <label className="text-sm font-medium text-muted-foreground">
                        {t("admin.userDetail.accountInfo.role")}
                      </label>
                      <p className="text-sm">
                        {formatRole(user?.role as UserRole)}
                      </p>
                    </div>
                    <div>
                      <label className="text-sm font-medium text-muted-foreground">
                        {t("admin.userDetail.accountInfo.email")}
                      </label>
                      <p className="text-sm">{user?.email}</p>
                    </div>
                    <div>
                      <label className="text-sm font-medium text-muted-foreground">
                        {t("admin.userDetail.accountInfo.phone")}
                      </label>
                      <p className="text-sm">
                        {user?.phone ||
                          t("admin.userDetail.accountInfo.phoneNotProvided")}
                      </p>
                    </div>
                    <div>
                      <label className="text-sm font-medium text-muted-foreground">
                        {t("admin.userDetail.accountInfo.accountCreated")}
                      </label>
                      <p className="text-sm">{formatDate(user?.createdAt)}</p>
                    </div>
                    <div>
                      <label className="text-sm font-medium text-muted-foreground">
                        {t("admin.userDetail.accountInfo.lastUpdated")}
                      </label>
                      <p className="text-sm">{formatDate(user?.updatedAt)}</p>
                    </div>
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle>
                    {t("admin.userDetail.quickStats.title")}
                  </CardTitle>
                  <CardDescription>
                    {t("admin.userDetail.quickStats.description")}
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div className="text-center p-4 rounded-lg shadow-[0_1px_2px_rgba(15,23,42,0.04),0_6px_18px_rgba(15,23,42,0.025)] dark:shadow-none">
                      <Building2 className="h-8 w-8 text-blue-600 mx-auto mb-2" />
                      <div className="text-2xl font-bold">
                        {isStatsLoading ? (
                          <div className="h-8 w-8 bg-muted rounded animate-pulse mx-auto" />
                        ) : (
                          userStats.propertiesCount
                        )}
                      </div>
                      <div className="text-sm text-muted-foreground">
                        {t("admin.userDetail.quickStats.properties")}
                      </div>
                    </div>
                    <div className="text-center p-4 rounded-lg shadow-[0_1px_2px_rgba(15,23,42,0.04),0_6px_18px_rgba(15,23,42,0.025)] dark:shadow-none">
                      <FileText className="h-8 w-8 text-green-600 mx-auto mb-2" />
                      <div className="text-2xl font-bold">
                        {isStatsLoading ? (
                          <div className="h-8 w-8 bg-muted rounded animate-pulse mx-auto" />
                        ) : (
                          userStats.leasesCount
                        )}
                      </div>
                      <div className="text-sm text-muted-foreground">
                        {t("admin.userDetail.quickStats.leases")}
                      </div>
                    </div>
                    <div className="text-center p-4 rounded-lg shadow-[0_1px_2px_rgba(15,23,42,0.04),0_6px_18px_rgba(15,23,42,0.025)] dark:shadow-none">
                      <DollarSign className="h-8 w-8 text-purple-600 mx-auto mb-2" />
                      <div className="text-2xl font-bold">
                        {isStatsLoading ? (
                          <div className="h-8 w-8 bg-muted rounded animate-pulse mx-auto" />
                        ) : (
                          formatCurrency(userStats.totalPayments)
                        )}
                      </div>
                      <div className="text-sm text-muted-foreground">
                        {t("admin.userDetail.quickStats.payments")}
                      </div>
                    </div>
                  </div>
                </CardContent>
              </Card>
            </TabsContent>

            <TabsContent value="activity" className="space-y-4">
              <div className="grid gap-6 lg:grid-cols-1">
                <UserActivityLog userId={userId} />
                <UserSessionManagement userId={userId} />
              </div>
            </TabsContent>

            <TabsContent value="properties" className="space-y-4">
              <div className="grid gap-4 md:grid-cols-2">
                <Card>
                  <CardHeader>
                    <CardTitle>
                      {t("admin.userDetail.properties.title")}
                    </CardTitle>
                    <CardDescription>
                      {t("admin.userDetail.properties.description")}
                    </CardDescription>
                  </CardHeader>
                  <CardContent>
                    {isStatsLoading ? (
                      <div className="space-y-3">
                        {[1, 2, 3].map((i) => (
                          <div
                            key={i}
                            className="h-16 bg-muted rounded animate-pulse"
                          />
                        ))}
                      </div>
                    ) : userStats.properties.length > 0 ? (
                      <div className="space-y-3">
                        {userStats.properties.map((property) => (
                          <div
                            key={property._id}
                            className="flex items-center gap-3 p-3 rounded-lg cursor-pointer hover:bg-muted/50 transition-colors shadow-[0_1px_2px_rgba(15,23,42,0.04),0_6px_18px_rgba(15,23,42,0.025)] dark:shadow-none"
                            onClick={() =>
                              router.push(
                                `/dashboard/properties/${property._id}`,
                              )
                            }
                          >
                            <Building2 className="h-8 w-8 text-blue-600 shrink-0" />
                            <div className="flex-1 min-w-0">
                              <p className="font-medium truncate">
                                {property.name}
                              </p>
                              {property.address && (
                                <p className="text-sm text-muted-foreground truncate">
                                  {property.address}
                                </p>
                              )}
                            </div>
                            {property.status && (
                              <Badge variant="outline" className="capitalize">
                                {property.status}
                              </Badge>
                            )}
                          </div>
                        ))}
                        {userStats.propertiesCount >
                          userStats.properties.length && (
                          <p className="text-sm text-muted-foreground text-center">
                            {t("admin.userDetail.properties.andMore", {
                              values: {
                                count:
                                  userStats.propertiesCount -
                                  userStats.properties.length,
                              },
                            })}
                          </p>
                        )}
                      </div>
                    ) : (
                      <div className="text-center py-8 text-muted-foreground">
                        <Building2 className="h-8 w-8 mx-auto mb-2" />
                        <p className="text-sm">
                          {t("admin.userDetail.properties.noProperties")}
                        </p>
                      </div>
                    )}
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <CardTitle>
                      {t("admin.userDetail.propertyStats.title")}
                    </CardTitle>
                    <CardDescription>
                      {t("admin.userDetail.propertyStats.description")}
                    </CardDescription>
                  </CardHeader>
                  <CardContent>
                    <div className="space-y-4">
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-medium">
                          {t("admin.userDetail.propertyStats.totalProperties")}
                        </span>
                        <span className="text-sm">
                          {isStatsLoading ? (
                            <div className="h-4 w-8 bg-muted rounded animate-pulse" />
                          ) : (
                            userStats.propertiesCount
                          )}
                        </span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-medium">
                          {t("admin.userDetail.propertyStats.activeLeases")}
                        </span>
                        <span className="text-sm">
                          {isStatsLoading ? (
                            <div className="h-4 w-8 bg-muted rounded animate-pulse" />
                          ) : (
                            userStats.leasesCount
                          )}
                        </span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-medium">
                          {t(
                            "admin.userDetail.propertyStats.maintenanceRequests",
                          )}
                        </span>
                        <span className="text-sm">
                          {isStatsLoading ? (
                            <div className="h-4 w-8 bg-muted rounded animate-pulse" />
                          ) : (
                            userStats.maintenanceRequests
                          )}
                        </span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-medium">
                          {t("admin.userDetail.propertyStats.totalRevenue")}
                        </span>
                        <span className="text-sm">
                          {isStatsLoading ? (
                            <div className="h-4 w-12 bg-muted rounded animate-pulse" />
                          ) : (
                            formatCurrency(userStats.totalPayments)
                          )}
                        </span>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              </div>
            </TabsContent>

            <TabsContent value="settings" className="space-y-4">
              <div className="grid gap-4 md:grid-cols-2">
                <Card>
                  <CardHeader>
                    <CardTitle>
                      {t("admin.userDetail.accountSettings.title")}
                    </CardTitle>
                    <CardDescription>
                      {t("admin.userDetail.accountSettings.description")}
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="space-y-3">
                      <div className="flex items-center justify-between">
                        <div>
                          <p className="text-sm font-medium">
                            {t(
                              "admin.userDetail.accountSettings.accountStatus",
                            )}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            {t(
                              "admin.userDetail.accountSettings.accountStatusDesc",
                            )}
                          </p>
                        </div>
                        <Badge
                          variant={user?.isActive ? "default" : "secondary"}
                        >
                          {user?.isActive
                            ? t("admin.userDetail.accountSettings.active")
                            : t("admin.userDetail.accountSettings.inactive")}
                        </Badge>
                      </div>
                      <div className="flex items-center justify-between">
                        <div>
                          <p className="text-sm font-medium">
                            {t(
                              "admin.userDetail.accountSettings.emailVerification",
                            )}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            {t(
                              "admin.userDetail.accountSettings.emailVerificationDesc",
                            )}
                          </p>
                        </div>
                        <Badge
                          variant={
                            !!user?.emailVerified ? "default" : "secondary"
                          }
                        >
                          {!!user?.emailVerified
                            ? t("admin.userDetail.accountSettings.verified")
                            : t("admin.userDetail.accountSettings.unverified")}
                        </Badge>
                      </div>
                      <div className="flex items-center justify-between">
                        <div>
                          <p className="text-sm font-medium">
                            {t("admin.userDetail.accountSettings.userRole")}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            {t("admin.userDetail.accountSettings.userRoleDesc")}
                          </p>
                        </div>
                        <Badge variant={getRoleColor(user?.role as UserRole)}>
                          {formatRole(user?.role as UserRole)}
                        </Badge>
                      </div>
                      {/* Two-Factor Auth omitted: 2FA is not implemented yet,
                          so we don't show a placeholder "Disabled" status. */}
                    </div>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <CardTitle>
                      {t("admin.userDetail.security.title")}
                    </CardTitle>
                    <CardDescription>
                      {t("admin.userDetail.security.description")}
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="space-y-3">
                      <div className="flex items-center justify-between">
                        <div>
                          <p className="text-sm font-medium">
                            {t("admin.userDetail.security.lastLogin")}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            {t("admin.userDetail.security.lastLoginDesc")}
                          </p>
                        </div>
                        <span className="text-sm">
                          {user?.lastLogin
                            ? formatDate(user.lastLogin)
                            : t("admin.userDetail.security.never")}
                        </span>
                      </div>
                      <div className="flex items-center justify-between">
                        <div>
                          <p className="text-sm font-medium">
                            {t("admin.userDetail.security.passwordChanged")}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            {t("admin.userDetail.security.passwordChangedDesc")}
                          </p>
                        </div>
                        <span className="text-sm">
                          {user?.passwordChangedAt
                            ? formatDate(user.passwordChangedAt)
                            : t("admin.userDetail.security.unknown")}
                        </span>
                      </div>
                      <div className="flex items-center justify-between">
                        <div>
                          <p className="text-sm font-medium">
                            {t("admin.userDetail.security.loginAttempts")}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            {t("admin.userDetail.security.loginAttemptsDesc")}
                          </p>
                        </div>
                        <span className="text-sm">
                          {user?.failedLoginAttempts ?? 0}
                        </span>
                      </div>
                      <div className="flex items-center justify-between">
                        <div>
                          <p className="text-sm font-medium">
                            {t("admin.userDetail.security.accountLocked")}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            {t("admin.userDetail.security.accountLockedDesc")}
                          </p>
                        </div>
                        <Badge
                          variant={user?.isLocked ? "destructive" : "default"}
                        >
                          {user?.isLocked
                            ? t("admin.userDetail.security.locked")
                            : t("admin.userDetail.security.unlocked")}
                        </Badge>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              </div>

              {canManageUsers && (
                <Card>
                  <CardHeader>
                    <CardTitle>
                      {t("admin.userDetail.adminActions.title")}
                    </CardTitle>
                    <CardDescription>
                      {t("admin.userDetail.adminActions.description")}
                    </CardDescription>
                  </CardHeader>
                  <CardContent>
                    <div className="flex flex-wrap gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() =>
                          router.push(`/dashboard/admin/users/${userId}/edit`)
                        }
                      >
                        <Edit className="h-4 w-4 mr-2" />
                        {t("admin.userDetail.adminActions.editProfile")}
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={handleResetPassword}
                        disabled={actionLoading === "reset"}
                      >
                        <Mail className="h-4 w-4 mr-2" />
                        {t("admin.userDetail.adminActions.resetPassword")}
                      </Button>
                      <ConfirmationDialog
                        title={t(
                          user?.isLocked
                            ? "admin.userDetail.adminActions.unlockAccountDialogTitle"
                            : "admin.userDetail.adminActions.lockAccountDialogTitle",
                        )}
                        description={t(
                          user?.isLocked
                            ? "admin.userDetail.adminActions.unlockAccountDialogDescription"
                            : "admin.userDetail.adminActions.lockAccountDialogDescription",
                          { values: { name: userDisplayName } },
                        )}
                        confirmText={t(
                          user?.isLocked
                            ? "admin.userDetail.adminActions.unlockAccountDialogConfirm"
                            : "admin.userDetail.adminActions.lockAccountDialogConfirm",
                        )}
                        cancelText={t("common.cancel", {
                          defaultValue: "Cancel",
                        })}
                        variant={user?.isLocked ? "default" : "destructive"}
                        onConfirm={handleToggleAccountLock}
                        loading={actionLoading === "lock"}
                        disabled={isLockActionDisabled}
                      >
                        <Button
                          variant={user?.isLocked ? "outline" : "destructive"}
                          size="sm"
                          disabled={isLockActionDisabled}
                        >
                          <Shield className="h-4 w-4 mr-2" />
                          {user?.isLocked
                            ? t("admin.userDetail.adminActions.unlockAccount")
                            : t("admin.userDetail.adminActions.lockAccount")}
                        </Button>
                      </ConfirmationDialog>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={handleVerifyEmail}
                        disabled={
                          !!user?.emailVerified || actionLoading === "verify"
                        }
                      >
                        <CheckCircle className="h-4 w-4 mr-2" />
                        {t("admin.userDetail.adminActions.verifyEmail")}
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              )}
            </TabsContent>
          </Tabs>
        </div>
      </div>

      {/* Delete Confirmation Dialog */}
      {/* <AlertDialog open={showDeleteDialog} onOpenChange={setShowDeleteDialog}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Deactivate User</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to deactivate {user?.firstName}{" "}
              {user?.lastName}? This action will disable their access to the
              system but preserve their data.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isDeleting}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDeleteUser}
              disabled={isDeleting}
              className="bg-red-600 hover:bg-red-700"
            >
              {isDeleting ? (
                <>
                  <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white mr-2" />
                  Deactivating...
                </>
              ) : (
                "Deactivate"
              )}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog> */}
      {/* Image Preview Lightbox Dialog */}
      <Dialog open={Boolean(previewImage)} onOpenChange={(open) => !open && setPreviewImage(null)}>
        <DialogContent className="max-w-4xl p-2 bg-black/95 text-white border-zinc-800">
          <DialogHeader className="p-4 pb-2 text-white">
            <DialogTitle className="text-white text-base font-bold">{previewImage?.title}</DialogTitle>
          </DialogHeader>
          <div className="relative w-full h-[70vh] flex items-center justify-center overflow-hidden p-2">
            {previewImage && (
              <img
                src={previewImage.url}
                alt={previewImage.title}
                className="max-h-full max-w-full object-contain rounded-lg shadow-2xl"
              />
            )}
          </div>
          <DialogFooter className="p-3 pt-0">
            <Button variant="outline" className="text-black bg-white hover:bg-zinc-200" onClick={() => setPreviewImage(null)}>
              Fermer
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Rejection Reason Dialog */}
      <Dialog open={rejectDialogOpen} onOpenChange={setRejectDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-destructive">
              <AlertTriangle className="h-5 w-5" />
              Refuser le KYC de l&apos;utilisateur
            </DialogTitle>
            <DialogDescription>
              Veuillez indiquer le motif du refus. Un courriel explicatif sera automatiquement envoyé à l&apos;utilisateur ({user?.email}).
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <Textarea
              placeholder="ex: Le selfie est flou et ne permet pas d'identifier le titulaire. Veuillez soumettre une nouvelle photo bien éclairée."
              value={rejectionReason}
              onChange={(e) => setRejectionReason(e.target.value)}
              rows={4}
            />
            <div className="flex flex-wrap gap-1.5 text-xs text-muted-foreground">
              <span className="font-semibold">Motifs rapides :</span>
              <button
                type="button"
                className="underline hover:text-foreground"
                onClick={() => setRejectionReason("La photo de la pièce d'identité est floue, coupée ou illisible.")}
              >
                Pièce illisible
              </button>
              <span>•</span>
              <button
                type="button"
                className="underline hover:text-foreground"
                onClick={() => setRejectionReason("Le selfie du visage ne concorde pas avec la photo du document officiel fourni.")}
              >
                Visage non concordant
              </button>
              <span>•</span>
              <button
                type="button"
                className="underline hover:text-foreground"
                onClick={() => setRejectionReason("Le document d'identité présenté est expiré.")}
              >
                Document expiré
              </button>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setRejectDialogOpen(false)} disabled={isRejecting}>
              Annuler
            </Button>
            <Button variant="destructive" onClick={handleRejectKyc} disabled={isRejecting || !rejectionReason.trim()}>
              {isRejecting ? "Envoi en cours..." : "Confirmer le refus"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
