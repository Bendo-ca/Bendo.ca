"use client";

/**
 * Bendo - Property Configuration settings form
 *
 * Admin management of the properties module vocabulary: offered property
 * types, unit types, the amenity quick-pick catalog, and new-unit defaults.
 * Follows the storage settings exemplar (self-contained load/save/toast)
 * plus the payment page's snapshot-based dirty state.
 */

import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import {
  Building2,
  DoorOpen,
  Loader2,
  Plus,
  Save,
  Sparkles,
  SlidersHorizontal,
  Trash2,
} from "lucide-react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Separator } from "@/components/ui/separator";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  AMENITY_CATEGORIES,
  ConfigurableAmenity,
  ConfigurableTypeOption,
  PropertyConfiguration,
  slugifyVocabularyValue,
} from "@/lib/properties/property-config";
import { clearPropertyConfigClientCache } from "@/hooks/usePropertyConfig";
import { securityDepositsAllowed } from "@/lib/legal/quebec-policy";

import { useLocalizationContext } from "@/components/providers/LocalizationProvider";
type FormState = PropertyConfiguration;

function snapshot(state: FormState | null): string {
  return JSON.stringify(state);
}

interface TypeListEditorProps {
  title: string;
  description: string;
  icon: React.ReactNode;
  options: ConfigurableTypeOption[];
  addPlaceholder: string;
  onChange: (next: ConfigurableTypeOption[]) => void;
}

function TypeListEditor({
  title,
  description,
  icon,
  options,
  addPlaceholder,
  onChange,
}: TypeListEditorProps) {
  const { t } = useLocalizationContext();
  const [newLabel, setNewLabel] = useState("");

  const enabledCount = options.filter((option) => option.enabled).length;

  const handleToggle = (value: string, enabled: boolean) => {
    if (!enabled && enabledCount <= 1) {
      toast.error(t("pages.comp.settings.properties.propertyConfigurationForm.atLeastOneTypeMust"));
      return;
    }
    onChange(
      options.map((option) =>
        option.value === value ? { ...option, enabled } : option
      )
    );
  };

  const handleRemove = (value: string) => {
    const target = options.find((option) => option.value === value);
    if (!target || target.builtIn) return;
    if (target.enabled && enabledCount <= 1) {
      toast.error(t("pages.comp.settings.properties.propertyConfigurationForm.atLeastOneTypeMust"));
      return;
    }
    onChange(options.filter((option) => option.value !== value));
  };

  const handleAdd = () => {
    const label = newLabel.trim();
    if (!label) return;
    const value = slugifyVocabularyValue(label);
    if (!value) {
      toast.error(t("pages.comp.settings.properties.propertyConfigurationForm.typeNameMustContainLetters"));
      return;
    }
    if (options.some((option) => option.value === value)) {
      toast.error(`"${label}" already exists in this list`);
      return;
    }
    onChange([...options, { value, label, builtIn: false, enabled: true }]);
    setNewLabel("");
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          {icon}
          {title}
        </CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="space-y-2">
          {options.map((option) => (
            <div
              key={option.value}
              className="flex items-center justify-between rounded-md px-3 py-2 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_6px_18px_rgba(15,23,42,0.025)] dark:shadow-none"
            >
              <div className="flex items-center gap-2">
                <span className="text-sm font-medium">{option.label}</span>
                {option.builtIn ? (
                  <Badge variant="outline" className="text-xs">
                    {t("pages.comp.settings.properties.propertyConfigurationForm.builtIn")}
                  </Badge>
                ) : (
                  <Badge variant="secondary" className="text-xs">
                    {t("pages.comp.settings.properties.propertyConfigurationForm.custom")}
                  </Badge>
                )}
              </div>
              <div className="flex items-center gap-2">
                <Switch
                  checked={option.enabled}
                  onCheckedChange={(checked) =>
                    handleToggle(option.value, checked)
                  }
                  aria-label={t("pages.comp.settings.properties.propertyConfigurationForm.toggle", { label: option.label })}
                />
                {!option.builtIn && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8 text-muted-foreground hover:text-destructive"
                    onClick={() => handleRemove(option.value)}
                    aria-label={t("pages.comp.settings.properties.propertyConfigurationForm.remove", { label: option.label })}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                )}
              </div>
            </div>
          ))}
        </div>

        <Separator />

        <div className="flex items-end gap-2">
          <div className="flex-1 space-y-1.5">
            <Label htmlFor={`add-${title}`}>{t("pages.comp.settings.properties.propertyConfigurationForm.addCustomType")}</Label>
            <Input
              id={`add-${title}`}
              value={newLabel}
              placeholder={addPlaceholder}
              maxLength={50}
              onChange={(event) => setNewLabel(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  handleAdd();
                }
              }}
            />
          </div>
          <Button type="button" variant="outline" onClick={handleAdd}>
            <Plus className="mr-1 h-4 w-4" /> {" "}{t("properties.actions.addProperty.short")}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

export function PropertyConfigurationForm() {
  const { t } = useLocalizationContext();
  const [form, setForm] = useState<FormState | null>(null);
  const [saved, setSaved] = useState<string>("null");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [newAmenity, setNewAmenity] = useState<ConfigurableAmenity>({
    name: "",
    category: "Other",
  });

  const isDirty = useMemo(
    () => form !== null && snapshot(form) !== saved,
    [form, saved]
  );

  const loadSettings = useCallback(async () => {
    try {
      const response = await fetch("/api/settings/property-configuration", {
        cache: "no-store",
        credentials: "include",
      });
      const json = await response.json();
      if (!response.ok) {
        throw new Error(json.error || "Failed to load property configuration");
      }
      const data = json.data ?? json;
      const settings: FormState = data.settings;
      setForm(settings);
      setSaved(snapshot(settings));
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "Failed to load property configuration"
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSettings();
  }, [loadSettings]);

  const handleSave = async () => {
    if (!form) return;
    if (!form.propertyTypes.some((option) => option.enabled)) {
      toast.error(t("pages.comp.settings.properties.propertyConfigurationForm.atLeastOnePropertyType"));
      return;
    }
    if (!form.unitTypes.some((option) => option.enabled)) {
      toast.error(t("pages.comp.settings.properties.propertyConfigurationForm.atLeastOneUnitType"));
      return;
    }

    try {
      setSaving(true);
      const response = await fetch("/api/settings/property-configuration", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify(form),
      });
      const json = await response.json();
      if (!response.ok) {
        throw new Error(json.error || "Failed to save property configuration");
      }
      const data = json.data ?? json;
      toast.success(data.message || "Property configuration saved");
      const settings: FormState = data.settings;
      setForm(settings);
      setSaved(snapshot(settings));
      // Forms/filters across the app pick up the new vocabulary on next load.
      clearPropertyConfigClientCache();
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "Failed to save property configuration"
      );
    } finally {
      setSaving(false);
    }
  };

  const handleAddAmenity = () => {
    if (!form) return;
    const name = newAmenity.name.trim();
    if (!name) return;
    if (
      form.amenities.some(
        (amenity) => amenity.name.toLowerCase() === name.toLowerCase()
      )
    ) {
      toast.error(t("pages.comp.settings.properties.propertyConfigurationForm.isAlreadyInTheAmenity", { name }));
      return;
    }
    setForm({
      ...form,
      amenities: [...form.amenities, { ...newAmenity, name }],
    });
    setNewAmenity({ name: "", category: newAmenity.category });
  };

  if (loading || !form) {
    return (
      <div className="flex h-48 items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-primary" />
      </div>
    );
  }

  const enabledUnitTypes = form.unitTypes.filter((option) => option.enabled);

  return (
    <div className="space-y-6">
      <div className="grid gap-6 lg:grid-cols-2">
        <TypeListEditor
          title={t("pages.comp.settings.properties.propertyConfigurationForm.propertyTypes")}
          description={t("pages.comp.settings.properties.propertyConfigurationForm.typesOfferedWhenCreatingOr")}
          icon={<Building2 className="h-4 w-4 text-primary" />}
          options={form.propertyTypes}
          addPlaceholder="e.g. Warehouse"
          onChange={(propertyTypes) => setForm({ ...form, propertyTypes })}
        />

        <TypeListEditor
          title={t("pages.comp.settings.properties.propertyConfigurationForm.unitTypes")}
          description={t("pages.comp.settings.properties.propertyConfigurationForm.typesOfferedWhenCreatingOr2")}
          icon={<DoorOpen className="h-4 w-4 text-primary" />}
          options={form.unitTypes}
          addPlaceholder="e.g. Duplex"
          onChange={(unitTypes) => setForm({ ...form, unitTypes })}
        />
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Sparkles className="h-4 w-4 text-primary" />
            {t("pages.comp.settings.properties.propertyConfigurationForm.amenityCatalog")}
          </CardTitle>
          <CardDescription>
            {t("pages.comp.settings.properties.propertyConfigurationForm.theQuickPickAmenitiesOffered")}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {form.amenities.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              {t("pages.comp.settings.properties.propertyConfigurationForm.noQuickPickAmenitiesConfigured")}
            </p>
          ) : (
            <div className="space-y-2">
              {form.amenities.map((amenity, index) => (
                <div
                  key={`${amenity.name}-${index}`}
                  className="flex items-center gap-2 rounded-md px-3 py-2 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_6px_18px_rgba(15,23,42,0.025)] dark:shadow-none"
                >
                  <span className="flex-1 text-sm font-medium">
                    {amenity.name}
                  </span>
                  <Select
                    value={amenity.category}
                    onValueChange={(category) =>
                      setForm({
                        ...form,
                        amenities: form.amenities.map((item, itemIndex) =>
                          itemIndex === index
                            ? { ...item, category: category as any }
                            : item
                        ),
                      })
                    }
                  >
                    <SelectTrigger className="w-40">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {AMENITY_CATEGORIES.map((category) => (
                        <SelectItem key={category} value={category}>
                          {category}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8 text-muted-foreground hover:text-destructive"
                    onClick={() =>
                      setForm({
                        ...form,
                        amenities: form.amenities.filter(
                          (_, itemIndex) => itemIndex !== index
                        ),
                      })
                    }
                    aria-label={t("properties.form.amenities.selected.remove", { name: amenity.name })}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              ))}
            </div>
          )}

          <Separator />

          <div className="flex items-end gap-2">
            <div className="flex-1 space-y-1.5">
              <Label htmlFor="new-amenity">{t("pages.comp.settings.properties.propertyConfigurationForm.addAmenity")}</Label>
              <Input
                id="new-amenity"
                value={newAmenity.name}
                placeholder={t("pages.comp.settings.properties.propertyConfigurationForm.eGRooftopDeck")}
                maxLength={100}
                onChange={(event) =>
                  setNewAmenity({ ...newAmenity, name: event.target.value })
                }
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    event.preventDefault();
                    handleAddAmenity();
                  }
                }}
              />
            </div>
            <Select
              value={newAmenity.category}
              onValueChange={(category) =>
                setNewAmenity({ ...newAmenity, category: category as any })
              }
            >
              <SelectTrigger className="w-40">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {AMENITY_CATEGORIES.map((category) => (
                  <SelectItem key={category} value={category}>
                    {category}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button type="button" variant="outline" onClick={handleAddAmenity}>
              <Plus className="mr-1 h-4 w-4" /> {" "}{t("properties.actions.addProperty.short")}
            </Button>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <SlidersHorizontal className="h-4 w-4 text-primary" />
            {t("pages.comp.settings.properties.propertyConfigurationForm.newUnitDefaults")}
          </CardTitle>
          <CardDescription>
            {t("pages.comp.settings.properties.propertyConfigurationForm.preFilledValuesWhenStaff")}
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <div className="space-y-1.5">
            <Label>{t("pages.comp.settings.properties.propertyConfigurationForm.defaultUnitType")}</Label>
            <Select
              value={form.unitDefaults.unitType}
              onValueChange={(unitType) =>
                setForm({
                  ...form,
                  unitDefaults: { ...form.unitDefaults, unitType },
                })
              }
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {enabledUnitTypes.map((option) => (
                  <SelectItem key={option.value} value={option.value}>
                    {option.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          {(
            [
              { key: "bedrooms", label: t("leases.details.property.bedrooms"), min: 0, max: 20 },
              { key: "bathrooms", label: t("leases.details.property.bathrooms"), min: 0, max: 20 },
              {
                key: "squareFootage",
                label: t("properties.form.units.fields.squareFootage"),
                min: 50,
                max: 50000,
              },
              { key: "rentAmount", label: t("properties.form.units.fields.rentAmount"), min: 0, max: 100000 },
              {
                key: "securityDeposit",
                label: t("properties.form.units.fields.securityDeposit"),
                min: 0,
                max: 50000,
              },
            ] as const
          )
            .filter(
              (field) =>
                field.key !== "securityDeposit" || securityDepositsAllowed()
            )
            .map((field) => (
            <div key={field.key} className="space-y-1.5">
              <Label htmlFor={`default-${field.key}`}>{field.label}</Label>
              <Input
                id={`default-${field.key}`}
                type="number"
                min={field.min}
                max={field.max}
                value={form.unitDefaults[field.key]}
                onChange={(event) =>
                  setForm({
                    ...form,
                    unitDefaults: {
                      ...form.unitDefaults,
                      [field.key]: Number(event.target.value),
                    },
                  })
                }
              />
            </div>
          ))}
          <div className="space-y-1.5">
            <Label htmlFor="default-country">{t("pages.comp.settings.properties.propertyConfigurationForm.defaultAddressCountry")}</Label>
            <Input
              id="default-country"
              value={form.defaultCountry}
              maxLength={100}
              onChange={(event) =>
                setForm({ ...form, defaultCountry: event.target.value })
              }
            />
          </div>
        </CardContent>
      </Card>

      <div className="flex items-center justify-end gap-3">
        {isDirty && (
          <span className="text-sm text-muted-foreground">
            {t("pages.comp.settings.properties.propertyConfigurationForm.unsavedChanges")}
          </span>
        )}
        <Button onClick={handleSave} disabled={saving || !isDirty}>
          {saving ? (
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
          ) : (
            <Save className="mr-2 h-4 w-4" />
          )}
          {t("pages.comp.settings.properties.propertyConfigurationForm.saveConfiguration")}
        </Button>
      </div>
    </div>
  );
}
