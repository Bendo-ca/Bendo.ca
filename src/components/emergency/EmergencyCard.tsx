"use client";

import Link from "next/link";
import { formatDistanceToNow } from "date-fns";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { StatusBadge } from "@/components/ui/status-badge";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  AlertTriangle,
  Clock,
  User,
  Building,
  Phone,
  Mail,
  AlertCircle,
  CheckCircle,
  XCircle,
  Zap,
  Timer,
  MapPin,
} from "lucide-react";
import { MaintenanceStatus } from "@/types";
import { formatAddress } from "@/lib/utils";

import { useLocalizationContext } from "@/components/providers/LocalizationProvider";
interface EmergencyRequest {
  _id: string;
  title: string;
  description: string;
  priority: string;
  status: MaintenanceStatus;
  category: string;
  createdAt: string;
  updatedAt: string;
  hoursSinceCreation: number;
  isOverdue: boolean;
  urgencyLevel: "normal" | "overdue" | "critical" | "completed";
  property: {
    _id: string;
    name: string;
    address:
      | string
      | {
          street: string;
          city: string;
          state: string;
          zipCode: string;
          country: string;
        };
  };
  tenant: {
    _id: string;
    firstName: string;
    lastName: string;
    email: string;
    phone: string;
  };
  assignedUser?: {
    _id: string;
    firstName: string;
    lastName: string;
    email: string;
  };
  estimatedCost?: number;
  actualCost?: number;
}

interface EmergencyCardProps {
  request: EmergencyRequest;
  onEdit?: (requestId: string) => void;
  onDelete?: (requestId: string) => void;
  showActions?: boolean;
}

export default function EmergencyCard({
  request,
  onEdit,
  onDelete,
  showActions = true,
}: EmergencyCardProps) {
  const { t, dateFnsLocale } = useLocalizationContext();
  const getUrgencyBadge = (urgencyLevel: string, isOverdue: boolean) => {
    if (urgencyLevel === "completed") {
      return <StatusBadge status="completed" label={t("calendar.status.completed")} />;
    }
    if (urgencyLevel === "critical" || isOverdue) {
      return (
        <StatusBadge status="critical" label={t("leases.active.urgency.critical")} className="animate-pulse" />
      );
    }
    if (urgencyLevel === "overdue") {
      return <StatusBadge status="overdue" label={t("nav.payments.overdue")} />;
    }
    return <StatusBadge status="normal" label={t("announcements.filter.priority.normal")} />;
  };

  const getStatusBadge = (status: MaintenanceStatus) => {
    return (
      <StatusBadge
        status={status}
        label={status
          .replace(/_/g, " ")
          .toLowerCase()
          .replace(/\b\w/g, (l) => l.toUpperCase())}
      />
    );
  };

  return (
    <Card className="hover:shadow-md transition-shadow">
      <CardHeader className="pb-3">
        <div className="flex items-start justify-between">
          <div className="space-y-2">
            <CardTitle className="text-lg text-red-700 dark:text-red-400">
              <Link
                href={`/dashboard/maintenance/${request._id}`}
                className="hover:underline"
              >
                {request.title}
              </Link>
            </CardTitle>
            <div className="flex items-center gap-2 flex-wrap">
              {getUrgencyBadge(request.urgencyLevel, request.isOverdue)}
              {getStatusBadge(request.status)}
              <Badge variant="outline">{request.category}</Badge>
            </div>
          </div>
          <div className="text-right text-sm text-muted-foreground">
            <div>
              {t("pages.comp.emergency.EmergencyCard.createdAgo", { value: formatDistanceToNow(new Date(request.createdAt), { addSuffix: true, locale: dateFnsLocale }) })}
            </div>
            <div className="font-medium">
              {t("pages.comp.emergency.EmergencyCard.hElapsed", { value: Math.round(request.hoursSinceCreation) })}
            </div>
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        {/* Description */}
        <CardDescription className="line-clamp-2">
          {request.description}
        </CardDescription>

        {/* Property and Tenant Info */}
        <div className="grid gap-4 md:grid-cols-2">
          <div className="flex items-center gap-2">
            <Building className="h-4 w-4 text-muted-foreground" />
            <div>
              <div className="font-medium text-sm">{request.property.name}</div>
              <div className="text-xs text-muted-foreground">
                {formatAddress(request.property.address)}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Avatar className="h-8 w-8">
              <AvatarFallback className="bg-primary/10 text-xs">
                {request.tenant.firstName[0]}
                {request.tenant.lastName[0]}
              </AvatarFallback>
            </Avatar>
            <div>
              <div className="font-medium text-sm">
                {request.tenant.firstName} {request.tenant.lastName}
              </div>
              <div className="flex items-center gap-1 text-xs text-muted-foreground">
                <Phone className="h-3 w-3" />
                {request.tenant.phone}
              </div>
            </div>
          </div>
        </div>

        {/* Assignment and Actions */}
        <div className="flex items-center justify-between pt-2 border-t">
          <div className="flex items-center gap-2">
            {request.assignedUser ? (
              <div className="flex items-center gap-2">
                <User className="h-4 w-4 text-green-600" />
                <span className="text-sm">
                  {request.assignedUser.firstName}{" "}
                  {request.assignedUser.lastName}
                </span>
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <AlertCircle className="h-4 w-4 text-orange-600" />
                <span className="text-sm text-orange-600">{t("maintenance.emergency.list.filters.unassigned")}</span>
              </div>
            )}
            {request.estimatedCost && (
              <div className="text-sm text-muted-foreground">
                ${request.estimatedCost.toLocaleString()}
              </div>
            )}
          </div>

          {showActions && (
            <div className="flex items-center gap-2">
              <Link href={`/dashboard/maintenance/${request._id}`}>
                <Button variant="outline" size="sm">
                  {t("admin.users.viewDetails")}
                </Button>
              </Link>
              {request.status !== MaintenanceStatus.COMPLETED && (
                <Button size="sm" className="bg-red-600 hover:bg-red-700">
                  {t("pages.comp.emergency.EmergencyCard.takeAction")}
                </Button>
              )}
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
