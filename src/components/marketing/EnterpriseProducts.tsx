import { Factory, Hotel, House, Store } from "lucide-react";
export { ESG } from "./ESG";
export { Core } from "./Core";

const heading =
  "mt-3 text-balance text-4xl font-semibold leading-[1.08] tracking-tight sm:text-5xl";
const shell = "mx-auto max-w-[1160px] px-6 py-16 sm:py-20";
type Props = { fr: boolean };

export function Industries({ fr }: Props) {
  return (
    <div className="mx-auto flex max-w-[1160px] flex-wrap justify-center gap-x-10 gap-y-5 border-b border-slate-100 px-6 py-9 text-slate-600 lg:justify-between">
      {[House, Store, Factory, Hotel].map((Icon, i) => (
        <span key={i} className="flex items-center gap-2 text-sm font-semibold">
          <Icon aria-hidden size={21} strokeWidth={1.6} />
          {
            (fr
              ? ["Habitation", "Commerce et bureaux", "Industrie", "Hôtellerie"]
              : ["Housing", "Retail & offices", "Industrial", "Hospitality"])[i]
          }
        </span>
      ))}
    </div>
  );
}

export function Portfolio({ fr }: Props) {
  const months = fr
    ? ["Janv.", "Févr.", "Mars", "Avr.", "Mai", "Juin"]
    : ["Jan", "Feb", "Mar", "Apr", "May", "Jun"];
  const revenue = [89000, 96000, 98000, 105000, 108050, 115000];
  const expenses = [27000, 31000, 28400, 35000, 32000, 29000];
  const sum = (values: number[]) => values.reduce((a, b) => a + b, 0);
  const money = (value: number) =>
    value.toLocaleString(fr ? "fr-CA" : "en-CA", {
      style: "currency",
      currency: "CAD",
      maximumFractionDigits: 0,
    });
  const labels = fr ? ["Revenus", "Dépenses"] : ["Revenue", "Expenses"];
  return (
    <section id="portfolio" className="bg-[#f3f7fd]">
      <div
        className={
          shell +
          " grid items-center gap-10 lg:grid-cols-[0.85fr_1.15fr] lg:gap-14"
        }
      >
        <div>
          <p className="text-sm font-semibold text-blue-700">
            {fr ? "Performance du portefeuille" : "Portfolio performance"}
          </p>
          <h2 className={heading}>
            {fr
              ? "Vos données immobilières au service de vos finances."
              : "Turn property data into financial intelligence."}
          </h2>
          <ul className="mt-7 space-y-3 text-slate-700">
            {(fr
              ? [
                  "Prévisions de trésorerie",
                  "Analyse du registre des loyers",
                  "Évaluation par actualisation des flux de trésorerie",
                  "Planification des dépenses en capital",
                ]
              : [
                  "Cash flow forecasting",
                  "Rent roll analytics",
                  "Discounted cash flow (DCF) and valuation",
                  "Capital expenditure planning",
                ]
            ).map((item) => (
              <li className="flex items-center gap-3" key={item}>
                <span className="size-2 shrink-0 rounded-full bg-blue-600" />
                {item}
              </li>
            ))}
          </ul>
        </div>
        <figure className="min-w-0 rounded-2xl bg-white p-4 shadow-[0_16px_48px_#254e9012] sm:p-7">
          <figcaption className="text-sm font-semibold">
            {fr
              ? "Portefeuille fictif · Janvier à juin · CAD"
              : "Illustrative portfolio · January–June · CAD"}
          </figcaption>
          <dl className="my-6 flex flex-wrap justify-between gap-4">
            {[
              [
                fr ? "Revenu net d’exploitation" : "Net operating income",
                money(sum(revenue) - sum(expenses)),
              ],
              [fr ? "Occupation" : "Occupancy rate", fr ? "96,8 %" : "96.8%"],
              [fr ? "Charges" : "Operating expenses", money(sum(expenses))],
            ].map(([name, value]) => (
              <div key={name}>
                <dt className="text-xs text-slate-500">{name}</dt>
                <dd className="mt-1 text-xl font-semibold tracking-tight">
                  {value}
                </dd>
              </div>
            ))}
          </dl>
          <div className="mb-5 flex gap-5 text-xs text-slate-600">
            <span>
              <span className="mr-2 inline-block size-2 rounded-full bg-blue-600" />
              {labels[0]}
            </span>
            <span>
              <span className="mr-2 inline-block size-2 rounded-full bg-emerald-500" />
              {labels[1]}
            </span>
          </div>
          <div className="relative ml-10 h-44">
            {[0, 40, 80, 120].map((n) => (
              <div
                key={n}
                className="absolute w-full border-t border-slate-100"
                style={{ bottom: (n / 120) * 100 + "%" }}
              >
                <span className="absolute right-full -translate-y-1/2 pr-2 text-[10px] text-slate-500">
                  {n}k
                </span>
              </div>
            ))}
            <div className="relative grid h-full grid-cols-6">
              {months.map((month, i) => (
                <div
                  key={month}
                  className="relative flex items-end justify-center gap-1"
                >
                  {[revenue[i], expenses[i]].map((v, j) => (
                    <div
                      key={j}
                      title={labels[j] + " " + money(v)}
                      className={
                        "w-1/4 max-w-5 rounded-t-sm " +
                        (j ? "bg-emerald-500" : "bg-blue-600")
                      }
                      style={{ height: (v / 120000) * 100 + "%" }}
                    >
                      <span className="sr-only">
                        {month} {labels[j]} {money(v)}
                      </span>
                    </div>
                  ))}
                  <span
                    aria-hidden
                    className="absolute top-full mt-2 text-[10px] text-slate-500"
                  >
                    {month}
                  </span>
                </div>
              ))}
            </div>
          </div>
          <div className="h-7" />
        </figure>
      </div>
    </section>
  );
}
