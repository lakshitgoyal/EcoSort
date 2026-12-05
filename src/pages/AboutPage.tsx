import { AlertTriangle, Cpu, ShieldCheck } from 'lucide-react';
import { MATERIAL_META, MaterialIcon } from '../components/MaterialIcon';
import { getMessages } from '../lib/i18n';
import { lookupDisposalTip } from '../lib/tips';
import {
  WASTE_CLASSES,
  type LanguageCode,
  type MetricsConfig,
  type RegionCode,
  type TipsConfig,
} from '../types';

interface AboutPageProps {
  metrics: MetricsConfig | null;
  metricsLoading: boolean;
  metricsError: string | null;
  tipsConfig: TipsConfig;
  region: RegionCode;
  language: LanguageCode;
}

export function AboutPage({
  metrics,
  metricsLoading,
  metricsError,
  tipsConfig,
  region,
  language,
}: AboutPageProps) {
  const msg = getMessages(language);

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 lg:py-10 space-y-10">
      <div className="max-w-2xl">
        <h1 className="text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-50 sm:text-4xl">
          How EcoSort works
        </h1>
        <p className="mt-2.5 text-base leading-relaxed text-slate-600 dark:text-slate-300">
          EcoSort runs our own fine-tuned MobileNetV2 material classifier trained specifically on everyday household waste items so you can choose the right bin with confidence.
        </p>
      </div>

      {/* Plain-language model overview + limitations */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <section className="lg:col-span-7 rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151F1B] p-6 sm:p-8">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-[#1E8E5A] dark:bg-emerald-950/60 dark:text-[#34B377]">
              <Cpu className="h-5 w-5" aria-hidden="true" />
            </div>
            <h2 className="text-xl font-bold text-slate-900 dark:text-slate-50">
              From photo to recycling bin
            </h2>
          </div>

          <ol className="mt-5 space-y-4 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
            <li>
              <strong className="text-slate-900 dark:text-slate-100">
                1. Validation and resizing:
              </strong>{' '}
              Your photo is validated for file type (JPG, PNG, or HEIC) and size (under 10 MB), then resized to a standard 224×224 pixel RGB input and normalized before inference.
            </li>
            <li>
              <strong className="text-slate-900 dark:text-slate-100">
                2. Custom-trained 6-class scoring:
              </strong>{' '}
              Our dedicated MobileNetV2 neural network, fine-tuned on labeled recycling photography, computes probabilities across all six material classes in a single forward pass.
            </li>
            <li>
              <strong className="text-slate-900 dark:text-slate-100">
                3. Confidence threshold and local rules:
              </strong>{' '}
              When top confidence reaches at least 60%, EcoSort matches the predicted material to your selected regional recycling guide. Below 60%, it asks you to check the label instead of guessing.
            </li>
          </ol>

          <div className="mt-6 flex items-start gap-3 border-t border-slate-100 dark:border-slate-800 pt-5 text-sm text-slate-600 dark:text-slate-300">
            <ShieldCheck
              className="mt-0.5 h-5 w-5 shrink-0 text-[#1E8E5A] dark:text-[#34B377]"
              aria-hidden="true"
            />
            <p>
              Privacy by default: uploaded photos are analyzed in memory and discarded immediately unless you sign in and explicitly opt in to save thumbnails in your private history.
            </p>
          </div>
        </section>

        <section className="lg:col-span-5 rounded-3xl border border-slate-200 dark:border-slate-800 bg-[#F7F9F8] dark:bg-[#151F1B] p-6 sm:p-8">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-100/80 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300">
              <AlertTriangle className="h-5 w-5" aria-hidden="true" />
            </div>
            <h2 className="text-xl font-bold text-slate-900 dark:text-slate-50">
              Known limitations
            </h2>
          </div>

          <ul className="mt-5 space-y-3.5 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
            <li>
              <strong className="text-slate-900 dark:text-slate-100">Single items only:</strong>{' '}
              Photos showing multiple mixed materials at once reduce accuracy.
            </li>
            <li>
              <strong className="text-slate-900 dark:text-slate-100">Lighting matters:</strong>{' '}
              Dim lighting, strong reflections on clear glass or plastic, or heavy blur can cause low-confidence results.
            </li>
            <li>
              <strong className="text-slate-900 dark:text-slate-100">
                Not for hazardous or electronic waste:
              </strong>{' '}
              Do not rely on EcoSort for batteries, light bulbs, paint, medications, chemicals, or electronics—take those to designated drop-off facilities.
            </li>
            <li>
              <strong className="text-slate-900 dark:text-slate-100">
                Always verify local bylaws:
              </strong>{' '}
              Municipal recycling rules change by city; check packaging symbols if unsure.
            </li>
          </ul>
        </section>
      </div>

      {/* The 6 Material Classes */}
      <section aria-label="Six waste material classes">
        <h2 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-50">
          The six material classes
        </h2>
        <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-300">
          Ordered exactly as predicted by the EcoSort trained classifier.
        </p>

        <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {WASTE_CLASSES.map((cls, index) => {
            const meta = MATERIAL_META[cls];
            const tip = lookupDisposalTip(tipsConfig, cls, region, language);
            return (
              <article
                key={cls}
                className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151F1B] p-5"
              >
                <div className="flex items-center gap-3">
                  <div
                    className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${meta.bgLight} ${meta.bgDark} ${meta.textLight} ${meta.textDark}`}
                  >
                    <MaterialIcon material={cls} className="h-5 w-5" />
                  </div>
                  <div>
                    <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                      0{index + 1}. {msg.classes[cls]}
                    </h3>
                    <p className="text-xs font-medium text-[#1E8E5A] dark:text-[#34B377]">
                      {tip.binName}
                    </p>
                  </div>
                </div>
                <p className="mt-3 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                  {meta.description}
                </p>
              </article>
            );
          })}
        </div>
      </section>

      {/* Model Metrics read dynamically from config/metrics.json */}
      <section
        aria-label="Model performance metrics"
        className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151F1B] p-6 sm:p-8"
      >
        <div className="flex flex-col gap-2 sm:flex-row sm:items-baseline sm:justify-between">
          <div>
            <h2 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-50">
              Model performance metrics
            </h2>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
              Loaded directly from <code className="font-mono-tabular text-xs">config/metrics.json</code> so evaluation numbers update without code changes.
            </p>
          </div>
          {metrics && (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Evaluated {metrics.last_evaluated} · {metrics.eval_samples.toLocaleString()} test images
            </p>
          )}
        </div>

        {metricsLoading ? (
          <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
            {[0, 1, 2].map((i) => (
              <div
                key={i}
                className="h-24 animate-pulse rounded-2xl bg-slate-100 dark:bg-slate-800"
              />
            ))}
          </div>
        ) : metricsError || !metrics ? (
          <p role="alert" className="mt-5 text-sm text-rose-600 dark:text-rose-400">
            {metricsError || 'Metrics data is currently unavailable.'}
          </p>
        ) : (
          <>
            <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div className="rounded-2xl bg-[#F7F9F8] dark:bg-[#0D1411] p-5">
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  Test accuracy
                </p>
                <p
                  data-testid="metric-test-accuracy"
                  className="mt-1.5 font-mono-tabular text-3xl font-bold text-[#1E8E5A] dark:text-[#34B377]"
                >
                  {(metrics.test_accuracy * 100).toFixed(1)}%
                </p>
              </div>
              <div className="rounded-2xl bg-[#F7F9F8] dark:bg-[#0D1411] p-5">
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  Macro-F1 score
                </p>
                <p
                  data-testid="metric-macro-f1"
                  className="mt-1.5 font-mono-tabular text-3xl font-bold text-slate-900 dark:text-slate-50"
                >
                  {(metrics.macro_f1 * 100).toFixed(1)}%
                </p>
              </div>
              <div className="rounded-2xl bg-[#F7F9F8] dark:bg-[#0D1411] p-5">
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  Architecture &amp; input
                </p>
                <p className="mt-1.5 text-base font-semibold text-slate-900 dark:text-slate-100">
                  {metrics.model_name}
                </p>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  {metrics.input_resolution} · {metrics.num_classes} classes
                </p>
              </div>
            </div>

            <div className="mt-6 overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-500 dark:text-slate-400">
                    <th className="py-3 pr-4">Material class</th>
                    <th className="py-3 px-4 text-right">Precision</th>
                    <th className="py-3 px-4 text-right">Recall</th>
                    <th className="py-3 px-4 text-right">F1 score</th>
                    <th className="py-3 pl-4 text-right">Test samples</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                  {metrics.per_class_metrics.map((row) => (
                    <tr key={row.class} className="text-slate-700 dark:text-slate-200">
                      <td className="py-3 pr-4 font-medium">{msg.classes[row.class]}</td>
                      <td className="py-3 px-4 text-right font-mono-tabular">
                        {(row.precision * 100).toFixed(1)}%
                      </td>
                      <td className="py-3 px-4 text-right font-mono-tabular">
                        {(row.recall * 100).toFixed(1)}%
                      </td>
                      <td className="py-3 px-4 text-right font-mono-tabular font-semibold text-[#1E8E5A] dark:text-[#34B377]">
                        {(row.f1 * 100).toFixed(1)}%
                      </td>
                      <td className="py-3 pl-4 text-right font-mono-tabular text-slate-500 dark:text-slate-400">
                        {row.support}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>
    </div>
  );
}
