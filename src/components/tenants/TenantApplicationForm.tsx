"use client";

import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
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
import { Checkbox } from "@/components/ui/checkbox";
import { Progress } from "@/components/ui/progress";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { toast } from "sonner";
import { isValidPhoneNumber } from "@/lib/phone";
import {
  User,
  Briefcase,
  Phone,
  FileText,
  Upload,
  CheckCircle,
  AlertCircle,
  Info,
} from "lucide-react";

import { useLocalizationContext } from "@/components/providers/LocalizationProvider";
const tenantApplicationSchema = z.object({
  firstName: z.string().min(2, "First name must be at least 2 characters"),
  lastName: z.string().min(2, "Last name must be at least 2 characters"),
  email: z.string().email("Invalid email address"),
  phone: z.string().refine(isValidPhoneNumber, "Enter a valid phone number"),
  dateOfBirth: z.string().min(1, "Date of birth is required"),
  ssn: z.string().optional(),

  employmentInfo: z.object({
    employer: z.string().min(1, "Employer is required"),
    position: z.string().min(1, "Position is required"),
    income: z.number().min(0, "Income must be positive"),
    startDate: z.string().min(1, "Employment start date is required"),
  }),

  emergencyContacts: z
    .array(
      z.object({
        name: z.string().min(1, "Emergency contact name is required"),
        relationship: z.string().min(1, "Relationship is required"),
        phone: z
          .string()
          .refine(isValidPhoneNumber, "Enter a valid phone number"),
        email: z.string().email().optional().or(z.literal("")),
      })
    )
    .min(1, "At least one emergency contact is required"),

  creditScore: z.number().min(300).max(850).optional(),
  applicationNotes: z.string().optional(),
  preferredContactMethod: z.enum(["email", "phone", "text", "app"]),

  backgroundCheckConsent: z.boolean().refine((val) => val === true, {
    message: "Background check consent is required",
  }),
  termsAccepted: z.boolean().refine((val) => val === true, {
    message: "Terms and conditions must be accepted",
  }),
});

type TenantApplicationData = z.infer<typeof tenantApplicationSchema>;

interface TenantApplicationFormProps {
  onSubmit: (data: TenantApplicationData) => Promise<void>;
  initialData?: Partial<TenantApplicationData>;
  isEditing?: boolean;
}

export default function TenantApplicationForm({
  onSubmit,
  initialData,
  isEditing = false,
}: TenantApplicationFormProps) {
  const { t } = useLocalizationContext();
  const [currentStep, setCurrentStep] = useState(1);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [uploadedDocuments, setUploadedDocuments] = useState<string[]>([]);

  const totalSteps = 5;
  const progress = (currentStep / totalSteps) * 100;

  const {
    register,
    handleSubmit,
    formState: { errors },
    watch,
    setValue,
    trigger,
  } = useForm<TenantApplicationData>({
    resolver: zodResolver(tenantApplicationSchema),
    defaultValues: {
      emergencyContacts: [{ name: "", relationship: "", phone: "", email: "" }],
      preferredContactMethod: "email",
      backgroundCheckConsent: false,
      termsAccepted: false,
      ...initialData,
    },
  });

  const watchedValues = watch();

  const handleStepSubmit = async () => {
    const fieldsToValidate = getFieldsForStep(currentStep);
    const isValid = await trigger(fieldsToValidate);

    if (isValid) {
      if (currentStep < totalSteps) {
        setCurrentStep(currentStep + 1);
      } else {
        await handleFinalSubmit();
      }
    }
  };

  const handleFinalSubmit = async () => {
    setIsSubmitting(true);
    try {
      await onSubmit(watchedValues);
      toast.success(
        isEditing
          ? "Application updated successfully"
          : "Application submitted successfully"
      );
    } catch (error) {
      toast.error(t("pages.comp.tenants.TenantApplicationForm.failedToSubmitApplication"), {
        description:
          error instanceof Error ? error.message : "Please try again",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const getFieldsForStep = (step: number): (keyof TenantApplicationData)[] => {
    switch (step) {
      case 1:
        return ["firstName", "lastName", "email", "phone", "dateOfBirth"];
      case 2:
        return ["employmentInfo"];
      case 3:
        return ["emergencyContacts"];
      case 4:
        return ["creditScore", "applicationNotes", "preferredContactMethod"];
      case 5:
        return ["backgroundCheckConsent", "termsAccepted"];
      default:
        return [];
    }
  };

  const renderStep = () => {
    switch (currentStep) {
      case 1:
        return (
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <User className="h-5 w-5" />
                {t("admin.createUser.personalInfo.title")}
              </CardTitle>
              <CardDescription>
                {t("pages.comp.tenants.TenantApplicationForm.pleaseProvideYourBasicPersonal")}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <Label htmlFor="firstName">{t("admin.createUser.personalInfo.firstName")}</Label>
                  <Input
                    id="firstName"
                    {...register("firstName")}
                    className={errors.firstName ? "border-red-500" : ""}
                  />
                  {errors.firstName && (
                    <p className="text-sm text-red-500 mt-1">
                      {errors.firstName.message}
                    </p>
                  )}
                </div>
                <div>
                  <Label htmlFor="lastName">{t("admin.createUser.personalInfo.lastName")}</Label>
                  <Input
                    id="lastName"
                    {...register("lastName")}
                    className={errors.lastName ? "border-red-500" : ""}
                  />
                  {errors.lastName && (
                    <p className="text-sm text-red-500 mt-1">
                      {errors.lastName.message}
                    </p>
                  )}
                </div>
              </div>

              <div>
                <Label htmlFor="email">{t("admin.createUser.personalInfo.email")}</Label>
                <Input
                  id="email"
                  type="email"
                  {...register("email")}
                  className={errors.email ? "border-red-500" : ""}
                />
                {errors.email && (
                  <p className="text-sm text-red-500 mt-1">
                    {errors.email.message}
                  </p>
                )}
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <Label htmlFor="phone">{t("tenants.form.fields.phone.label")}</Label>
                  <Input
                    id="phone"
                    {...register("phone")}
                    placeholder="+1 (555) 123-4567"
                    className={errors.phone ? "border-red-500" : ""}
                  />
                  {errors.phone && (
                    <p className="text-sm text-red-500 mt-1">
                      {errors.phone.message}
                    </p>
                  )}
                </div>
                <div>
                  <Label htmlFor="dateOfBirth">{t("tenants.form.fields.dateOfBirth.label")}</Label>
                  <Input
                    id="dateOfBirth"
                    type="date"
                    {...register("dateOfBirth")}
                    className={errors.dateOfBirth ? "border-red-500" : ""}
                  />
                  {errors.dateOfBirth && (
                    <p className="text-sm text-red-500 mt-1">
                      {errors.dateOfBirth.message}
                    </p>
                  )}
                </div>
              </div>

              <div>
                <Label htmlFor="ssn">{t("pages.comp.tenants.TenantApplicationForm.socialSecurityNumberOptional")}</Label>
                <Input
                  id="ssn"
                  {...register("ssn")}
                  placeholder={t("tenants.form.fields.ssn.placeholder")}
                  type="password"
                />
                <p className="text-xs text-muted-foreground mt-1">
                  {t("pages.comp.tenants.TenantApplicationForm.thisInformationIsEncryptedAnd")}
                </p>
              </div>
            </CardContent>
          </Card>
        );

      case 2:
        return (
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Briefcase className="h-5 w-5" />
                {t("tenants.details.employmentInfo.title")}
              </CardTitle>
              <CardDescription>
                {t("pages.comp.tenants.TenantApplicationForm.pleaseProvideYourCurrentEmployment")}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <Label htmlFor="employer">{t("pages.comp.tenants.TenantApplicationForm.employer")}</Label>
                  <Input
                    id="employer"
                    {...register("employmentInfo.employer")}
                    className={
                      errors.employmentInfo?.employer ? "border-red-500" : ""
                    }
                  />
                  {errors.employmentInfo?.employer && (
                    <p className="text-sm text-red-500 mt-1">
                      {errors.employmentInfo.employer.message}
                    </p>
                  )}
                </div>
                <div>
                  <Label htmlFor="position">{t("pages.comp.tenants.TenantApplicationForm.position")}</Label>
                  <Input
                    id="position"
                    {...register("employmentInfo.position")}
                    className={
                      errors.employmentInfo?.position ? "border-red-500" : ""
                    }
                  />
                  {errors.employmentInfo?.position && (
                    <p className="text-sm text-red-500 mt-1">
                      {errors.employmentInfo.position.message}
                    </p>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <Label htmlFor="income">{t("pages.comp.tenants.TenantApplicationForm.annualIncome")}</Label>
                  <Input
                    id="income"
                    type="number"
                    {...register("employmentInfo.income", {
                      valueAsNumber: true,
                    })}
                    placeholder="50000"
                    className={
                      errors.employmentInfo?.income ? "border-red-500" : ""
                    }
                  />
                  {errors.employmentInfo?.income && (
                    <p className="text-sm text-red-500 mt-1">
                      {errors.employmentInfo.income.message}
                    </p>
                  )}
                </div>
                <div>
                  <Label htmlFor="startDate">{t("pages.comp.tenants.TenantApplicationForm.employmentStartDate")}</Label>
                  <Input
                    id="startDate"
                    type="date"
                    {...register("employmentInfo.startDate")}
                    className={
                      errors.employmentInfo?.startDate ? "border-red-500" : ""
                    }
                  />
                  {errors.employmentInfo?.startDate && (
                    <p className="text-sm text-red-500 mt-1">
                      {errors.employmentInfo.startDate.message}
                    </p>
                  )}
                </div>
              </div>
            </CardContent>
          </Card>
        );

      case 3:
        return (
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Phone className="h-5 w-5" />
                {t("settings.profile.emergencyContact.title")}
              </CardTitle>
              <CardDescription>
                {t("pages.comp.tenants.TenantApplicationForm.pleaseProvideAtLeastOne")}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {watchedValues.emergencyContacts?.map((_, index) => (
                <div
                  key={index}
                  className="space-y-4 p-4 rounded-lg shadow-[0_1px_2px_rgba(15,23,42,0.04),0_6px_18px_rgba(15,23,42,0.025)] dark:shadow-none"
                >
                  <div className="flex items-center justify-between">
                    <h4 className="font-medium">
                      {t("pages.comp.tenants.TenantApplicationForm.emergencyContact", { value: index + 1 })}
                    </h4>
                    {index > 0 && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          const contacts = [
                            ...(watchedValues.emergencyContacts || []),
                          ];
                          contacts.splice(index, 1);
                          setValue("emergencyContacts", contacts);
                        }}
                      >
                        {t("tenants.details.documents.actions.remove")}
                      </Button>
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <Label htmlFor={`contact-name-${index}`}>{t("pages.comp.tenants.TenantApplicationForm.name")}</Label>
                      <Input
                        id={`contact-name-${index}`}
                        {...register(`emergencyContacts.${index}.name`)}
                        className={
                          errors.emergencyContacts?.[index]?.name
                            ? "border-red-500"
                            : ""
                        }
                      />
                      {errors.emergencyContacts?.[index]?.name && (
                        <p className="text-sm text-red-500 mt-1">
                          {errors.emergencyContacts[index]?.name?.message}
                        </p>
                      )}
                    </div>
                    <div>
                      <Label htmlFor={`contact-relationship-${index}`}>
                        {t("pages.comp.tenants.TenantApplicationForm.relationship")}
                      </Label>
                      <Select
                        onValueChange={(value) =>
                          setValue(
                            `emergencyContacts.${index}.relationship`,
                            value
                          )
                        }
                        defaultValue={
                          watchedValues.emergencyContacts?.[index]?.relationship
                        }
                      >
                        <SelectTrigger>
                          <SelectValue placeholder={t("tenants.form.emergencyContact.relationship.placeholder")} />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="parent">{t("tenants.form.emergencyContact.relationship.parent")}</SelectItem>
                          <SelectItem value="sibling">{t("auth.signup.field.relationshipPh")}</SelectItem>
                          <SelectItem value="spouse">{t("tenants.form.emergencyContact.relationship.spouse")}</SelectItem>
                          <SelectItem value="friend">{t("tenants.form.emergencyContact.relationship.friend")}</SelectItem>
                          <SelectItem value="other">{t("calendar.platform.other")}</SelectItem>
                        </SelectContent>
                      </Select>
                      {errors.emergencyContacts?.[index]?.relationship && (
                        <p className="text-sm text-red-500 mt-1">
                          {
                            errors.emergencyContacts[index]?.relationship
                              ?.message
                          }
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <Label htmlFor={`contact-phone-${index}`}>{t("pages.comp.tenants.TenantApplicationForm.phone")}</Label>
                      <Input
                        id={`contact-phone-${index}`}
                        {...register(`emergencyContacts.${index}.phone`)}
                        placeholder="+1 (555) 123-4567"
                        className={
                          errors.emergencyContacts?.[index]?.phone
                            ? "border-red-500"
                            : ""
                        }
                      />
                      {errors.emergencyContacts?.[index]?.phone && (
                        <p className="text-sm text-red-500 mt-1">
                          {errors.emergencyContacts[index]?.phone?.message}
                        </p>
                      )}
                    </div>
                    <div>
                      <Label htmlFor={`contact-email-${index}`}>
                        {t("pages.comp.tenants.TenantApplicationForm.emailOptional")}
                      </Label>
                      <Input
                        id={`contact-email-${index}`}
                        type="email"
                        {...register(`emergencyContacts.${index}.email`)}
                        className={
                          errors.emergencyContacts?.[index]?.email
                            ? "border-red-500"
                            : ""
                        }
                      />
                      {errors.emergencyContacts?.[index]?.email && (
                        <p className="text-sm text-red-500 mt-1">
                          {errors.emergencyContacts[index]?.email?.message}
                        </p>
                      )}
                    </div>
                  </div>
                </div>
              ))}

              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  const contacts = [...(watchedValues.emergencyContacts || [])];
                  contacts.push({
                    name: "",
                    relationship: "",
                    phone: "",
                    email: "",
                  });
                  setValue("emergencyContacts", contacts);
                }}
              >
                {t("pages.comp.tenants.TenantApplicationForm.addAnotherContact")}
              </Button>
            </CardContent>
          </Card>
        );

      case 4:
        return (
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <FileText className="h-5 w-5" />
                {t("payments.detail.additional.title")}
              </CardTitle>
              <CardDescription>
                {t("pages.comp.tenants.TenantApplicationForm.optionalInformationToHelpProcess")}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div>
                <Label htmlFor="creditScore">{t("pages.comp.tenants.TenantApplicationForm.creditScoreOptional")}</Label>
                <Input
                  id="creditScore"
                  type="number"
                  min="300"
                  max="850"
                  {...register("creditScore", { valueAsNumber: true })}
                  placeholder="700"
                  className={errors.creditScore ? "border-red-500" : ""}
                />
                {errors.creditScore && (
                  <p className="text-sm text-red-500 mt-1">
                    {errors.creditScore.message}
                  </p>
                )}
                <p className="text-xs text-muted-foreground mt-1">
                  {t("pages.comp.tenants.TenantApplicationForm.ifYouKnowYourCredit")}
                </p>
              </div>

              <div>
                <Label htmlFor="preferredContactMethod">
                  {t("tenants.applicationForm.preferredContact.label")}
                </Label>
                <Select
                  onValueChange={(value) =>
                    setValue("preferredContactMethod", value as any)
                  }
                  defaultValue={watchedValues.preferredContactMethod}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="email">{t("admin.roles.userAssignment.table.email")}</SelectItem>
                    <SelectItem value="phone">{t("pages.comp.tenants.TenantApplicationForm.phoneCall")}</SelectItem>
                    <SelectItem value="text">{t("pages.comp.tenants.TenantApplicationForm.textMessage")}</SelectItem>
                    <SelectItem value="app">{t("pages.comp.tenants.TenantApplicationForm.inAppNotification")}</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div>
                <Label htmlFor="applicationNotes">
                  {t("tenants.statusManager.dialog.notes.label")}
                </Label>
                <Textarea
                  id="applicationNotes"
                  {...register("applicationNotes")}
                  placeholder={t("pages.comp.tenants.TenantApplicationForm.anyAdditionalInformationYouD")}
                  rows={4}
                />
              </div>
            </CardContent>
          </Card>
        );

      case 5:
        return (
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <CheckCircle className="h-5 w-5" />
                {t("tenants.applicationForm.steps.review")}
              </CardTitle>
              <CardDescription>
                {t("pages.comp.tenants.TenantApplicationForm.pleaseReviewYourInformationAnd")}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              {/* Application Summary */}
              <div className="space-y-4">
                <h4 className="font-medium">{t("pages.comp.tenants.TenantApplicationForm.applicationSummary")}</h4>
                <div className="grid grid-cols-2 gap-4 text-sm">
                  <div>
                    <span className="text-muted-foreground">{t("pages.dash.applications.id.name")}</span>
                    <p>
                      {watchedValues.firstName} {watchedValues.lastName}
                    </p>
                  </div>
                  <div>
                    <span className="text-muted-foreground">{t("pages.dash.applications.id.email")}</span>
                    <p>{watchedValues.email}</p>
                  </div>
                  <div>
                    <span className="text-muted-foreground">{t("pages.dash.applications.id.phone")}</span>
                    <p>{watchedValues.phone}</p>
                  </div>
                  <div>
                    <span className="text-muted-foreground">{t("pages.comp.tenants.TenantApplicationForm.employer2")}</span>
                    <p>{watchedValues.employmentInfo?.employer}</p>
                  </div>
                </div>
              </div>

              <Separator />

              {/* Consent and Terms */}
              <div className="space-y-4">
                <div className="flex items-start space-x-2">
                  <Checkbox
                    id="backgroundCheckConsent"
                    checked={watchedValues.backgroundCheckConsent}
                    onCheckedChange={(checked) =>
                      setValue("backgroundCheckConsent", checked as boolean)
                    }
                  />
                  <div className="grid gap-1.5 leading-none">
                    <Label
                      htmlFor="backgroundCheckConsent"
                      className="text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70"
                    >
                      {t("pages.comp.tenants.TenantApplicationForm.backgroundCheckConsent")}
                    </Label>
                    <p className="text-xs text-muted-foreground">
                      {t("pages.comp.tenants.TenantApplicationForm.iConsentToABackground")}
                    </p>
                  </div>
                </div>
                {errors.backgroundCheckConsent && (
                  <p className="text-sm text-red-500">
                    {errors.backgroundCheckConsent.message}
                  </p>
                )}

                <div className="flex items-start space-x-2">
                  <Checkbox
                    id="termsAccepted"
                    checked={watchedValues.termsAccepted}
                    onCheckedChange={(checked) =>
                      setValue("termsAccepted", checked as boolean)
                    }
                  />
                  <div className="grid gap-1.5 leading-none">
                    <Label
                      htmlFor="termsAccepted"
                      className="text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70"
                    >
                      {t("pages.comp.tenants.TenantApplicationForm.termsAndConditions")}
                    </Label>
                    <p className="text-xs text-muted-foreground">
                      {t("pages.comp.tenants.TenantApplicationForm.iAgreeToTheTerms")}
                    </p>
                  </div>
                </div>
                {errors.termsAccepted && (
                  <p className="text-sm text-red-500">
                    {errors.termsAccepted.message}
                  </p>
                )}
              </div>
            </CardContent>
          </Card>
        );

      default:
        return null;
    }
  };

  return (
    <div className="max-w-2xl mx-auto space-y-6">
      {/* Progress Bar */}
      <Card>
        <CardContent className="pt-6">
          <div className="space-y-2">
            <div className="flex justify-between text-sm">
              <span>
                {t("pages.comp.tenants.TenantApplicationForm.stepOf", { currentStep, totalSteps })}
              </span>
              <span>{t("pages.comp.tenants.TenantApplicationForm.complete", { value: Math.round(progress) })}</span>
            </div>
            <Progress value={progress} className="w-full" />
          </div>
        </CardContent>
      </Card>

      {/* Current Step */}
      {renderStep()}

      {/* Navigation */}
      <div className="flex justify-between">
        <Button
          type="button"
          variant="outline"
          onClick={() => setCurrentStep(Math.max(1, currentStep - 1))}
          disabled={currentStep === 1}
        >
          {t("common.previous")}
        </Button>

        <Button
          type="button"
          onClick={handleStepSubmit}
          disabled={isSubmitting}
        >
          {isSubmitting
            ? t("tickets.new.submitting")
            : currentStep === totalSteps
            ? t("tenants.applicationForm.submit")
            : t("common.next")}
        </Button>
      </div>
    </div>
  );
}
