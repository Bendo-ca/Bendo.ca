"use client";

import React, { useState, useEffect, useCallback, useMemo } from "react";
import Link from "next/link";
import Image from "next/image";
import { toast } from "sonner";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  CardFooter,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Building2,
  CheckCircle,
  XCircle,
  Clock,
  Search,
  ExternalLink,
  Eye,
  AlertTriangle,
  RefreshCw,
  MapPin,
  DollarSign,
  Layers,
  ShieldCheck,
} from "lucide-react";
import { PropertyApprovalStatus } from "@/types";

interface PropertyItem {
  id: string;
  _id?: string;
  name: string;
  type: string;
  address?: any;
  city?: string;
  state?: string;
  postalCode?: string;
  status?: string;
  approvalStatus?: PropertyApprovalStatus;
  rejectionReason?: string | null;
  ownerId?: string;
  rentMin?: number;
  rentMax?: number;
  bedsMin?: number;
  bedsMax?: number;
  totalUnits?: number;
  images?: string[];
  image?: string;
  detailsJson?: string;
  createdAt?: string;
}

export default function AdminPropertiesModerationPage() {
  const [properties, setProperties] = useState<PropertyItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [activeTab, setActiveTab] = useState("pending");

  // Approval / Rejection action state
  const [processingId, setProcessingId] = useState<string | null>(null);
  const [rejectDialogProp, setRejectDialogProp] = useState<PropertyItem | null>(null);
  const [rejectReason, setRejectReason] = useState("");

  const fetchProperties = useCallback(async () => {
    try {
      setLoading(true);
      const res = await fetch("/api/properties?limit=200", {
        headers: { "Cache-Control": "no-cache" },
      });
      if (!res.ok) {
        throw new Error("Impossible de charger les propriétés");
      }
      const data = await res.json();
      const list: PropertyItem[] = Array.isArray(data.data)
        ? data.data
        : Array.isArray(data)
        ? data
        : [];
      setProperties(list);
    } catch (err: any) {
      toast.error(err.message || "Erreur lors du chargement des propriétés");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchProperties();
  }, [fetchProperties]);

  const handleApprove = async (prop: PropertyItem) => {
    const propId = prop.id || prop._id;
    if (!propId) return;

    try {
      setProcessingId(propId);
      const res = await fetch(`/api/properties/${propId}/approve`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.message || "Erreur lors de l'approbation");
      }

      toast.success(`La propriété "${prop.name}" a été approuvée et publiée avec succès.`);
      await fetchProperties();
    } catch (err: any) {
      toast.error(err.message || "Erreur lors de l'approbation");
    } finally {
      setProcessingId(null);
    }
  };

  const handleOpenRejectDialog = (prop: PropertyItem) => {
    setRejectDialogProp(prop);
    setRejectReason(
      prop.rejectionReason ||
        "La propriété ne respecte pas les critères requis de conformité ou les informations fournies sont incomplètes."
    );
  };

  const handleConfirmReject = async () => {
    if (!rejectDialogProp) return;
    const propId = rejectDialogProp.id || rejectDialogProp._id;
    if (!propId) return;

    try {
      setProcessingId(propId);
      const res = await fetch(`/api/properties/${propId}/reject`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason: rejectReason.trim() }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.message || "Erreur lors du refus");
      }

      toast.success(`La propriété "${rejectDialogProp.name}" a été refusée.`);
      setRejectDialogProp(null);
      setRejectReason("");
      await fetchProperties();
    } catch (err: any) {
      toast.error(err.message || "Erreur lors du refus");
    } finally {
      setProcessingId(null);
    }
  };

  // Metrics
  const pendingCount = useMemo(
    () => properties.filter((p) => p.approvalStatus === PropertyApprovalStatus.PENDING).length,
    [properties]
  );
  const approvedCount = useMemo(
    () => properties.filter((p) => p.approvalStatus === PropertyApprovalStatus.APPROVED).length,
    [properties]
  );
  const rejectedCount = useMemo(
    () => properties.filter((p) => p.approvalStatus === PropertyApprovalStatus.REJECTED).length,
    [properties]
  );

  // Filtered properties
  const filteredProperties = useMemo(() => {
    return properties.filter((p) => {
      // Tab filter
      if (activeTab === "pending" && p.approvalStatus !== PropertyApprovalStatus.PENDING) {
        return false;
      }
      if (activeTab === "approved" && p.approvalStatus !== PropertyApprovalStatus.APPROVED) {
        return false;
      }
      if (activeTab === "rejected" && p.approvalStatus !== PropertyApprovalStatus.REJECTED) {
        return false;
      }

      // Search filter
      if (searchQuery.trim()) {
        const query = searchQuery.toLowerCase();
        const name = (p.name || "").toLowerCase();
        const city = (p.city || (typeof p.address === "object" ? p.address?.city : "") || "").toLowerCase();
        const address = (typeof p.address === "string" ? p.address : p.address?.street || "").toLowerCase();
        return name.includes(query) || city.includes(query) || address.includes(query);
      }

      return true;
    });
  }, [properties, activeTab, searchQuery]);

  return (
    <div className="container mx-auto p-6 space-y-6 max-w-7xl">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-8 w-8 text-primary" />
            <h1 className="text-3xl font-bold tracking-tight">Modération des Propriétés</h1>
          </div>
          <p className="text-muted-foreground mt-1">
            Validez ou refusez les annonces de propriétés soumises par les propriétaires avant leur publication sur Bendo.ca.
          </p>
        </div>

        <Button
          variant="outline"
          onClick={fetchProperties}
          disabled={loading}
          className="self-start md:self-auto"
        >
          <RefreshCw className={`h-4 w-4 mr-2 ${loading ? "animate-spin" : ""}`} />
          Actualiser
        </Button>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card
          className={`cursor-pointer transition-all ${activeTab === "pending" ? "border-amber-500 shadow-sm" : ""}`}
          onClick={() => setActiveTab("pending")}
        >
          <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
            <CardTitle className="text-sm font-medium">En attente de validation</CardTitle>
            <Clock className="h-4 w-4 text-amber-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-amber-600">{pendingCount}</div>
            <p className="text-xs text-muted-foreground mt-1">Nécessitent une action</p>
          </CardContent>
        </Card>

        <Card
          className={`cursor-pointer transition-all ${activeTab === "approved" ? "border-emerald-500 shadow-sm" : ""}`}
          onClick={() => setActiveTab("approved")}
        >
          <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
            <CardTitle className="text-sm font-medium">Approuvées & Publiques</CardTitle>
            <CheckCircle className="h-4 w-4 text-emerald-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-emerald-600">{approvedCount}</div>
            <p className="text-xs text-muted-foreground mt-1">Visibles sur le portail</p>
          </CardContent>
        </Card>

        <Card
          className={`cursor-pointer transition-all ${activeTab === "rejected" ? "border-rose-500 shadow-sm" : ""}`}
          onClick={() => setActiveTab("rejected")}
        >
          <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
            <CardTitle className="text-sm font-medium">Refusées</CardTitle>
            <XCircle className="h-4 w-4 text-rose-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-rose-600">{rejectedCount}</div>
            <p className="text-xs text-muted-foreground mt-1">Non publiées</p>
          </CardContent>
        </Card>

        <Card
          className={`cursor-pointer transition-all ${activeTab === "all" ? "border-primary shadow-sm" : ""}`}
          onClick={() => setActiveTab("all")}
        >
          <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
            <CardTitle className="text-sm font-medium">Total Propriétés</CardTitle>
            <Building2 className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{properties.length}</div>
            <p className="text-xs text-muted-foreground mt-1">Toutes les soumissions</p>
          </CardContent>
        </Card>
      </div>

      {/* Tabs & Search */}
      <div className="space-y-4">
        <div className="flex flex-col sm:flex-row gap-4 items-center justify-between">
          <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full sm:w-auto">
            <TabsList className="grid grid-cols-4 w-full sm:w-[480px]">
              <TabsTrigger value="pending">
                En attente ({pendingCount})
              </TabsTrigger>
              <TabsTrigger value="approved">
                Approuvées ({approvedCount})
              </TabsTrigger>
              <TabsTrigger value="rejected">
                Refusées ({rejectedCount})
              </TabsTrigger>
              <TabsTrigger value="all">
                Toutes ({properties.length})
              </TabsTrigger>
            </TabsList>
          </Tabs>

          <div className="relative w-full sm:w-72">
            <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              type="text"
              placeholder="Rechercher nom, ville..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-8"
            />
          </div>
        </div>

        {/* Property Cards Grid */}
        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 pt-4">
            {[1, 2, 3].map((n) => (
              <Card key={n} className="animate-pulse">
                <div className="h-48 bg-muted rounded-t-lg" />
                <CardHeader>
                  <div className="h-5 bg-muted rounded w-2/3 mb-2" />
                  <div className="h-4 bg-muted rounded w-1/2" />
                </CardHeader>
                <CardContent>
                  <div className="h-4 bg-muted rounded w-full mb-2" />
                  <div className="h-4 bg-muted rounded w-3/4" />
                </CardContent>
              </Card>
            ))}
          </div>
        ) : filteredProperties.length === 0 ? (
          <Card className="p-12 text-center border-dashed">
            <Building2 className="h-12 w-12 mx-auto text-muted-foreground mb-4 opacity-50" />
            <h3 className="text-lg font-medium">Aucune propriété trouvée</h3>
            <p className="text-sm text-muted-foreground mt-1 max-w-sm mx-auto">
              {activeTab === "pending"
                ? "Il n'y a aucune propriété en attente de validation pour le moment. Bon travail !"
                : "Aucune propriété ne correspond aux critères sélectionnés."}
            </p>
          </Card>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 pt-4">
            {filteredProperties.map((prop) => {
              const propId = prop.id || prop._id;
              const isPending = prop.approvalStatus === PropertyApprovalStatus.PENDING;
              const isApproved = prop.approvalStatus === PropertyApprovalStatus.APPROVED;
              const isRejected = prop.approvalStatus === PropertyApprovalStatus.REJECTED;

              // Image handling
              const image =
                prop.image ||
                (Array.isArray(prop.images) && prop.images[0]) ||
                "/landing/property-placeholder.svg";

              // Address handling
              const addressStr =
                typeof prop.address === "string"
                  ? prop.address
                  : [prop.address?.street, prop.address?.city || prop.city, prop.address?.state || prop.state]
                      .filter(Boolean)
                      .join(", ") || "Adresse non spécifiée";

              return (
                <Card key={propId} className="flex flex-col overflow-hidden hover:shadow-md transition-shadow">
                  {/* Image & Badges */}
                  <div className="relative h-48 w-full bg-muted">
                    <img
                      src={image}
                      alt={prop.name}
                      className="w-full h-full object-cover"
                      onError={(e) => {
                        (e.target as HTMLImageElement).src = "/landing/property-placeholder.svg";
                      }}
                    />
                    <div className="absolute top-2 right-2 flex flex-col gap-1 items-end">
                      {isPending && (
                        <Badge variant="outline" className="bg-amber-100 text-amber-800 border-amber-300 font-medium">
                          🟡 En attente de validation
                        </Badge>
                      )}
                      {isApproved && (
                        <Badge variant="outline" className="bg-emerald-100 text-emerald-800 border-emerald-300 font-medium">
                          🟢 Approuvée & Publique
                        </Badge>
                      )}
                      {isRejected && (
                        <Badge variant="outline" className="bg-rose-100 text-rose-800 border-rose-300 font-medium">
                          🔴 Refusée
                        </Badge>
                      )}
                    </div>
                    <div className="absolute bottom-2 left-2">
                      <Badge variant="secondary" className="bg-background/90 backdrop-blur-xs font-semibold capitalize">
                        {prop.type || "Logement"}
                      </Badge>
                    </div>
                  </div>

                  {/* Property Details */}
                  <CardHeader className="pb-2">
                    <CardTitle className="text-xl line-clamp-1">{prop.name}</CardTitle>
                    <CardDescription className="flex items-center gap-1 text-xs">
                      <MapPin className="h-3.5 w-3.5 shrink-0" />
                      <span className="line-clamp-1">{addressStr}</span>
                    </CardDescription>
                  </CardHeader>

                  <CardContent className="space-y-3 grow text-sm">
                    {/* Rejection alert if rejected */}
                    {isRejected && prop.rejectionReason && (
                      <div className="p-3 bg-rose-50 border border-rose-200 rounded-md text-rose-800 text-xs space-y-1">
                        <div className="font-semibold flex items-center gap-1">
                          <AlertTriangle className="h-3.5 w-3.5" /> Motif du refus :
                        </div>
                        <p>{prop.rejectionReason}</p>
                      </div>
                    )}

                    <div className="grid grid-cols-2 gap-2 text-xs py-2 border-y">
                      <div>
                        <span className="text-muted-foreground">Unités : </span>
                        <span className="font-medium">{prop.totalUnits || 1}</span>
                      </div>
                      <div>
                        <span className="text-muted-foreground">Soumise le : </span>
                        <span className="font-medium">
                          {prop.createdAt
                            ? new Date(prop.createdAt).toLocaleDateString("fr-CA")
                            : "N/A"}
                        </span>
                      </div>
                    </div>
                  </CardContent>

                  {/* Actions Footer */}
                  <CardFooter className="pt-2 border-t flex flex-col gap-2">
                    <div className="flex w-full gap-2">
                      {isPending ? (
                        <>
                          <Button
                            className="flex-1 bg-emerald-600 hover:bg-emerald-700 text-white"
                            onClick={() => handleApprove(prop)}
                            disabled={processingId === propId}
                          >
                            <CheckCircle className="h-4 w-4 mr-1.5" />
                            Approuver
                          </Button>

                          <Button
                            variant="destructive"
                            className="flex-1"
                            onClick={() => handleOpenRejectDialog(prop)}
                            disabled={processingId === propId}
                          >
                            <XCircle className="h-4 w-4 mr-1.5" />
                            Refuser
                          </Button>
                        </>
                      ) : isRejected ? (
                        <>
                          <Button
                            className="flex-1 bg-emerald-600 hover:bg-emerald-700 text-white"
                            onClick={() => handleApprove(prop)}
                            disabled={processingId === propId}
                          >
                            <CheckCircle className="h-4 w-4 mr-1.5" />
                            Réapprouver
                          </Button>
                          <Button
                            variant="outline"
                            className="flex-1"
                            onClick={() => handleOpenRejectDialog(prop)}
                            disabled={processingId === propId}
                          >
                            Modifier motif
                          </Button>
                        </>
                      ) : (
                        <>
                          <Button
                            asChild
                            variant="outline"
                            className="flex-1"
                          >
                            <Link href={`/properties/${propId}`} target="_blank">
                              <ExternalLink className="h-4 w-4 mr-1.5" />
                              Voir en ligne
                            </Link>
                          </Button>
                          <Button
                            variant="ghost"
                            className="text-rose-600 hover:text-rose-700 hover:bg-rose-50"
                            onClick={() => handleOpenRejectDialog(prop)}
                            disabled={processingId === propId}
                          >
                            Révoquer
                          </Button>
                        </>
                      )}
                    </div>
                  </CardFooter>
                </Card>
              );
            })}
          </div>
        )}
      </div>

      {/* Rejection Dialog */}
      <Dialog open={!!rejectDialogProp} onOpenChange={(open) => !open && setRejectDialogProp(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-destructive">
              <AlertTriangle className="h-5 w-5" />
              Refuser la propriété
            </DialogTitle>
            <DialogDescription>
              Veuillez indiquer le motif du refus pour la propriété &quot;{rejectDialogProp?.name}&quot;. 
              Ce message sera envoyé au bailleur sous forme de notification.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2">
            <div className="space-y-2">
              <label htmlFor="reason" className="text-sm font-medium">
                Motif du refus
              </label>
              <Textarea
                id="reason"
                rows={4}
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
                placeholder="Explication claire du refus (ex: photos floues, prix non conforme, adresse invalide...)"
              />
            </div>
          </div>

          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setRejectDialogProp(null)}
              disabled={!!processingId}
            >
              Annuler
            </Button>
            <Button
              variant="destructive"
              onClick={handleConfirmReject}
              disabled={!rejectReason.trim() || !!processingId}
            >
              <XCircle className="h-4 w-4 mr-1.5" />
              Confirmer le refus
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
