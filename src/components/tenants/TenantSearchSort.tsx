"use client";

import { useState } from "react";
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
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Badge } from "@/components/ui/badge";
import {
  Search,
  SortAsc,
  SortDesc,
  Filter,
  X,
  Calendar,
  DollarSign,
  User,
  Mail,
  Phone,
} from "lucide-react";

import { useLocalizationContext } from "@/components/providers/LocalizationProvider";
interface SortOption {
  field: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}

interface TenantSearchSortProps {
  searchTerm: string;
  onSearchChange: (value: string) => void;
  sortField: string;
  sortDirection: "asc" | "desc";
  onSortChange: (field: string, direction: "asc" | "desc") => void;
  statusFilter: string;
  onStatusFilterChange: (value: string) => void;
  totalCount: number;
  filteredCount: number;
}

export default function TenantSearchSort({
  searchTerm,
  onSearchChange,
  sortField,
  sortDirection,
  onSortChange,
  statusFilter,
  onStatusFilterChange,
  totalCount,
  filteredCount,
}: TenantSearchSortProps) {
  const { t } = useLocalizationContext();
  const [showAdvancedSearch, setShowAdvancedSearch] = useState(false);

  const sortOptions: SortOption[] = [
    { field: "name", label: t("auth.signup.field.emergencyName"), icon: User },
    { field: "email", label: t("admin.roles.userAssignment.table.email"), icon: Mail },
    { field: "phone", label: t("admin.userDetail.accountInfo.phone"), icon: Phone },
    { field: "applicationDate", label: t("tenants.applications.table.applicationDate"), icon: Calendar },
    { field: "moveInDate", label: t("tenants.details.moveDates.moveInDate"), icon: Calendar },
    { field: "creditScore", label: t("tenants.card.creditScore"), icon: DollarSign },
    { field: "income", label: t("transactions.types.income"), icon: DollarSign },
    { field: "createdAt", label: t("maintenance.emergency.list.filters.createdDate"), icon: Calendar },
  ];

  const statusOptions = [
    { value: "all", label: t("announcements.filter.status.all") },
    { value: "application_submitted", label: t("tenants.filters.status.applicationSubmitted") },
    { value: "under_review", label: t("tenants.applications.status.underReview") },
    { value: "approved", label: t("expenses.status.approved") },
    { value: "active", label: t("admin.roles.userAssignment.active") },
    { value: "inactive", label: t("admin.roles.userAssignment.inactive") },
    { value: "moved_out", label: t("tenants.filters.status.movedOut") },
    { value: "terminated", label: t("dashboard.tenant.status.terminated") },
  ];

  const handleSortClick = (field: string) => {
    if (sortField === field) {
      onSortChange(field, sortDirection === "asc" ? "desc" : "asc");
    } else {
      onSortChange(field, "asc");
    }
  };

  const clearSearch = () => {
    onSearchChange("");
  };

  const clearAllFilters = () => {
    onSearchChange("");
    onStatusFilterChange("all");
    onSortChange("name", "asc");
  };

  const hasActiveFilters = searchTerm || statusFilter !== "all";
  const isFiltered = filteredCount !== totalCount;

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row gap-4">
        <div className="flex-1 relative">
          <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder={t("pages.comp.tenants.TenantSearchSort.searchTenantsByNameEmail")}
            value={searchTerm}
            onChange={(e) => onSearchChange(e.target.value)}
            className="pl-10 pr-10"
          />
          {searchTerm && (
            <Button
              variant="ghost"
              size="sm"
              onClick={clearSearch}
              className="absolute right-1 top-1/2 transform -translate-y-1/2 h-8 w-8 p-0"
            >
              <X className="h-4 w-4" />
            </Button>
          )}
        </div>

        <Select value={statusFilter} onValueChange={onStatusFilterChange}>
          <SelectTrigger className="w-full sm:w-48">
            <SelectValue placeholder={t("admin.usersPage.filters.statusFilterPlaceholder")} />
          </SelectTrigger>
          <SelectContent>
            {statusOptions.map((option) => (
              <SelectItem key={option.value} value={option.value}>
                {option.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="outline" className="w-full sm:w-auto">
              {sortDirection === "asc" ? (
                <SortAsc className="h-4 w-4 mr-2" />
              ) : (
                <SortDesc className="h-4 w-4 mr-2" />
              )}
              {t("leases.filters.sortBy")}
              {sortOptions.find((opt) => opt.field === sortField)?.label ||
                t("auth.signup.field.emergencyName")}
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-56">
            <DropdownMenuLabel>{t("pages.comp.tenants.TenantSearchSort.sortOptions")}</DropdownMenuLabel>
            <DropdownMenuSeparator />
            {sortOptions.map((option) => {
              const Icon = option.icon;
              const isActive = sortField === option.field;
              return (
                <DropdownMenuItem
                  key={option.field}
                  onClick={() => handleSortClick(option.field)}
                  className={isActive ? "bg-muted" : ""}
                >
                  <Icon className="h-4 w-4 mr-2" />
                  {option.label}
                  {isActive && (
                    <div className="ml-auto">
                      {sortDirection === "asc" ? (
                        <SortAsc className="h-4 w-4" />
                      ) : (
                        <SortDesc className="h-4 w-4" />
                      )}
                    </div>
                  )}
                </DropdownMenuItem>
              );
            })}
          </DropdownMenuContent>
        </DropdownMenu>

        <Button
          variant="outline"
          onClick={() => setShowAdvancedSearch(!showAdvancedSearch)}
          className="w-full sm:w-auto"
        >
          <Filter className="h-4 w-4 mr-2" />
          {t("pages.comp.tenants.TenantSearchSort.advanced")}
        </Button>
      </div>

      {(hasActiveFilters || isFiltered) && (
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            {isFiltered && (
              <Badge variant="secondary" className="text-xs">
                {t("pages.comp.tenants.TenantSearchSort.showingOfTenants", { filteredCount, totalCount })}
              </Badge>
            )}
            {searchTerm && (
              <Badge variant="outline" className="text-xs">
                {t("pages.comp.tenants.TenantSearchSort.search", { searchTerm })}
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={clearSearch}
                  className="ml-1 h-4 w-4 p-0"
                >
                  <X className="h-3 w-3" />
                </Button>
              </Badge>
            )}
            {statusFilter !== "all" && (
              <Badge variant="outline" className="text-xs">
                {t("leases.details.status.label")}
                {statusOptions.find((opt) => opt.value === statusFilter)?.label}
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => onStatusFilterChange("all")}
                  className="ml-1 h-4 w-4 p-0"
                >
                  <X className="h-3 w-3" />
                </Button>
              </Badge>
            )}
          </div>

          {hasActiveFilters && (
            <Button
              variant="ghost"
              size="sm"
              onClick={clearAllFilters}
              className="text-muted-foreground hover:text-foreground"
            >
              {t("tenants.filters.clearAll")}
            </Button>
          )}
        </div>
      )}

      {showAdvancedSearch && (
        <div className="p-4 rounded-lg bg-muted/20 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_6px_18px_rgba(15,23,42,0.025)] dark:shadow-none">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            <div>
              <label className="text-sm font-medium mb-2 block">
                {t("pages.comp.tenants.TenantSearchSort.creditScoreRange")}
              </label>
              <div className="flex gap-2">
                <Input placeholder={t("pages.comp.tenants.TenantSearchSort.min")} type="number" />
                <Input placeholder={t("pages.comp.tenants.TenantSearchSort.max")} type="number" />
              </div>
            </div>

            <div>
              <label className="text-sm font-medium mb-2 block">
                {t("pages.comp.tenants.TenantSearchSort.incomeRange")}
              </label>
              <div className="flex gap-2">
                <Input placeholder={t("pages.comp.tenants.TenantSearchSort.min")} type="number" />
                <Input placeholder={t("pages.comp.tenants.TenantSearchSort.max")} type="number" />
              </div>
            </div>

            <div>
              <label className="text-sm font-medium mb-2 block">
                {t("tenants.applications.table.applicationDate")}
              </label>
              <div className="flex gap-2">
                <Input placeholder={t("inquiries.table.sender")} type="date" />
                <Input placeholder={t("pages.comp.tenants.TenantSearchSort.to")} type="date" />
              </div>
            </div>
          </div>

          <div className="flex justify-end gap-2 mt-4">
            <Button
              variant="outline"
              onClick={() => setShowAdvancedSearch(false)}
            >
              {t("common.cancel")}
            </Button>
            <Button>{t("pages.comp.tenants.TenantSearchSort.applyFilters")}</Button>
          </div>
        </div>
      )}
    </div>
  );
}
