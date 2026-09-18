import { FinancialEntry, RecurringFinancialEntry } from "@/models";

function addMonths(date: Date, months: number) {
  const day = date.getUTCDate();
  const next = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + months, 1));
  const lastDay = new Date(Date.UTC(next.getUTCFullYear(), next.getUTCMonth() + 1, 0)).getUTCDate();
  next.setUTCDate(Math.min(day, lastDay));
  return next;
}

export function nextRecurringDate(date: Date, frequency: string) {
  const next = new Date(date);
  if (frequency === "weekly") next.setUTCDate(next.getUTCDate() + 7);
  else if (frequency === "biweekly") next.setUTCDate(next.getUTCDate() + 14);
  else if (frequency === "semimonthly") next.setUTCDate(next.getUTCDate() + 15);
  else return addMonths(next, frequency === "quarterly" ? 3 : frequency === "annual" ? 12 : 1);
  return next;
}

export async function generateRecurringEntries(organizationKey: string, throughDate: Date) {
  const templates = await RecurringFinancialEntry.find({
    organizationKey,
    status: "active",
    nextGenerationDate: { $lte: throughDate },
  });
  let created = 0;
  for (const template of templates) {
    let due = template.nextGenerationDate;
    while (due <= throughDate && (!template.endDate || due <= template.endDate)) {
      const recurringKey = `${template._id}:${due.toISOString().slice(0, 10)}`;
      const result = await FinancialEntry.updateOne(
        { organizationKey, recurringKey },
        {
          $setOnInsert: {
            organizationKey,
            propertyId: template.propertyId,
            unitId: template.unitId,
            categoryId: template.categoryId,
            classification: template.classification,
            transactionType: "recurring",
            description: template.description,
            transactionDate: due,
            dueDate: due,
            amountBeforeTaxMinor: template.amountBeforeTaxMinor,
            taxMinor: template.taxMinor,
            totalMinor: template.totalMinor,
            amountPaidMinor: 0,
            currency: template.currency,
            baseCurrency: template.currency,
            exchangeRateMicros: 1_000_000,
            baseAmountBeforeTaxMinor: template.amountBeforeTaxMinor,
            baseTaxMinor: template.taxMinor,
            baseTotalMinor: template.totalMinor,
            baseAmountPaidMinor: 0,
            status: template.creationMode,
            basis: "accrual",
            valueKind: "actual",
            source: "recurring_template",
            sourceRecordId: template._id,
            recurringKey,
            createdBy: template.createdBy,
            ...(template.creationMode === "posted" ? { postedAt: new Date() } : {}),
          },
        },
        { upsert: true },
      );
      if (result.upsertedCount) created++;
      template.lastGeneratedDate = due;
      due = nextRecurringDate(due, template.frequency);
    }
    template.nextGenerationDate = due;
    if (template.endDate && due > template.endDate) template.status = "paused";
    await template.save();
  }
  return { created, templates: templates.length };
}
