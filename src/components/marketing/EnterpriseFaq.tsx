import type { FaqCategoryContent } from "@/lib/public-site/content";

export function EnterpriseFaq({ heading, categories }: { heading: string; categories: FaqCategoryContent[] }) {
  const items = categories.flatMap((category) => category.items);
  if (!items.length) return null;
  return <section id="faq" className="scroll-mt-24 bg-[#f3f5fa] px-6 py-20 sm:py-24">
    <div className="mx-auto max-w-3xl">
      <h2 className="mb-8 text-center text-3xl font-semibold tracking-tight sm:text-4xl">{heading}</h2>
      <div className="border-t border-slate-300">
        {items.map((item, index) => <details key={index} className="group border-b border-slate-300 py-5" open={index === 0 ? true : undefined}>
          <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-semibold text-slate-900 marker:content-none focus-visible:outline-2 focus-visible:outline-blue-600"><span>{item.q}</span><span aria-hidden="true" className="text-xl font-normal transition-transform group-open:rotate-180">⌄</span></summary>
          <p className="max-w-2xl pt-4 text-sm leading-7 text-slate-600">{item.a}</p>
        </details>)}
      </div>
    </div>
  </section>;
}
