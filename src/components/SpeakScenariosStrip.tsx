import { ArrowRight } from 'lucide-react';
import { useUiLocale } from '../contexts/UiLocaleContext';
import { EDITORIAL_PHOTOS, type OpenSourcePhotoAsset } from '../data/openSourceAssets';
import { OpenSourcePhotoFrame } from './OpenSourceMedia';

interface SpeakScenariosStripProps {
  onOpenInterpret: () => void;
  onOpenDualView: () => void;
  onOpenOfflinePacks: () => void;
}

interface ScenarioItem {
  id: string;
  photo: OpenSourcePhotoAsset;
  heading: string;
  summary: string;
  cta: string;
  onClick: () => void;
}

export function SpeakScenariosStrip({
  onOpenInterpret,
  onOpenDualView,
  onOpenOfflinePacks,
}: SpeakScenariosStripProps) {
  const { t } = useUiLocale();

  const scenarios: ScenarioItem[] = [
    {
      id: 'interpret',
      photo: EDITORIAL_PHOTOS.business,
      heading: t.speak.scenarioInterpretTitle,
      summary: t.speak.scenarioInterpretBody,
      cta: t.speak.scenarioInterpretCta,
      onClick: onOpenInterpret,
    },
    {
      id: 'dual-view',
      photo: EDITORIAL_PHOTOS.transit,
      heading: t.speak.scenarioDualTitle,
      summary: t.speak.scenarioDualBody,
      cta: t.speak.scenarioDualCta,
      onClick: onOpenDualView,
    },
    {
      id: 'offline',
      photo: EDITORIAL_PHOTOS.aviation,
      heading: t.speak.scenarioOfflineTitle,
      summary: t.speak.scenarioOfflineBody,
      cta: t.speak.scenarioOfflineCta,
      onClick: onOpenOfflinePacks,
    },
  ];

  return (
    <section
      aria-label={t.speak.scenariosHeading}
      data-testid="speak-scenarios-strip"
      className="w-full space-y-3"
    >
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-1">
        <div>
          <h2 className="font-display text-base font-bold tracking-[-0.005em] text-[#111110] dark:text-[#F3F2EE]">
            {t.speak.scenariosHeading}
          </h2>
          <p className="text-xs sm:text-sm text-[#595751] dark:text-[#A3A19A]">
            {t.speak.scenariosSubheading}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 rounded-[2px] border border-[#D1CEC6] dark:border-[#2A2A27] divide-y md:divide-y-0 md:divide-x divide-[#D1CEC6] dark:divide-[#2A2A27] bg-[#FAFAF7] dark:bg-[#141413] overflow-hidden">
        {scenarios.map((item, idx) => (
          <button
            key={item.id}
            type="button"
            onClick={item.onClick}
            aria-labelledby={`scenario-card-loc-${item.id} scenario-card-body-${item.id}`}
            data-testid={`scenario-card-${item.id}`}
            className="group text-left bg-transparent hover:bg-[#EFECE6]/70 dark:hover:bg-[#1A1A18] transition-colors flex flex-col cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#D9381E]"
          >
            <OpenSourcePhotoFrame
              photo={item.photo}
              className="w-full aspect-[16/9]"
              imgClassName="group-hover:scale-[1.03]"
            >
              <span
                id={`scenario-card-loc-${item.id}`}
                className="absolute bottom-2 left-3 right-3 text-[11px] font-mono text-white/90 truncate"
              >
                {item.photo.location}
              </span>
            </OpenSourcePhotoFrame>

            <span
              id={`scenario-card-body-${item.id}`}
              className="p-4 sm:p-5 flex-1 flex flex-col justify-between gap-4"
            >
              <span className="space-y-1.5 block">
                <span className="font-mono text-[11px] text-[#595751] dark:text-[#A3A19A] block">
                  0{idx + 1}.
                </span>
                <span className="font-display text-sm font-bold tracking-normal text-[#111110] dark:text-[#F3F2EE] block">
                  {item.heading}
                </span>
                <span className="text-xs leading-relaxed text-[#595751] dark:text-[#A3A19A] block">
                  {item.summary}
                </span>
              </span>
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#111110] dark:text-[#F3F2EE] group-hover:text-[#D9381E] dark:group-hover:text-[#F04E32] transition-colors">
                <span>{item.cta}</span>
                <ArrowRight className="w-3.5 h-3.5 transition-transform duration-150 group-hover:translate-x-0.5" />
              </span>
            </span>
          </button>
        ))}
      </div>
    </section>
  );
}
