import React from 'react';
import { ArrowLeft, ArrowRight, Check } from 'lucide-react';

export interface WizardStepDef {
  id: string;
  label: string;
  title: string;
  description: string;
  complete?: boolean;
  skipped?: boolean;
}

interface WizardFrameProps {
  groupLabel: string;
  title: string;
  steps: WizardStepDef[];
  activeStep: number;
  onSelectStep: (idx: number) => void;
  onNext?: () => void;
  primaryNextLabel?: string;
  secondaryAction?: {
    label: string;
    onClick: () => void;
  };
  onBackToHub: () => void;
  onFinish: () => void;
  finishLabel: string;
  hideFooterPrimary?: boolean;
  showTopActions?: boolean;
  children: React.ReactNode;
}

export const WizardFrame: React.FC<WizardFrameProps> = ({
  groupLabel,
  title,
  steps,
  activeStep,
  onSelectStep,
  onNext,
  primaryNextLabel = 'Save and continue',
  secondaryAction,
  onBackToHub,
  onFinish,
  finishLabel,
  hideFooterPrimary = false,
  showTopActions = false,
  children,
}) => {
  const current = steps[activeStep] ?? steps[0];
  const isFirst = activeStep === 0;
  const isLast = activeStep === steps.length - 1;

  const handleNext = () => {
    if (onNext) {
      onNext();
    } else {
      onSelectStep(Math.min(steps.length - 1, activeStep + 1));
    }
  };

  const renderNavActions = (compact = false) => (
    <div className={`flex flex-wrap items-center gap-2 ${compact ? 'shrink-0' : ''}`}>
      <button
        type="button"
        disabled={isFirst}
        onClick={() => onSelectStep(Math.max(0, activeStep - 1))}
        className={`${
          compact ? 'min-h-[36px] px-3 py-1.5' : 'min-h-[40px] px-4 py-2'
        } text-xs font-medium text-[#334155] bg-white border border-[#D0D5DD] hover:border-[#0F5C4D] rounded-lg inline-flex items-center gap-1.5 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F5C4D]/30`}
      >
        <ArrowLeft className="w-3.5 h-3.5" />
        Back
      </button>

      {secondaryAction && (
        <button
          type="button"
          onClick={secondaryAction.onClick}
          className={`${
            compact ? 'min-h-[36px] px-3 py-1.5' : 'min-h-[40px] px-4 py-2'
          } text-xs font-medium text-[#475569] bg-white border border-[#D0D5DD] hover:border-[#0F5C4D] hover:text-[#0F5C4D] rounded-lg cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F5C4D]/30`}
        >
          {secondaryAction.label}
        </button>
      )}

      {!hideFooterPrimary &&
        (isLast ? (
          <button
            type="button"
            onClick={onFinish}
            className={`${
              compact ? 'min-h-[36px] px-4 py-1.5' : 'min-h-[40px] px-5 py-2'
            } text-xs font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B4A3E] rounded-lg inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F5C4D]/40`}
          >
            {finishLabel}
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        ) : (
          <button
            type="button"
            onClick={handleNext}
            className={`${
              compact ? 'min-h-[36px] px-4 py-1.5' : 'min-h-[40px] px-5 py-2'
            } text-xs font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B4A3E] rounded-lg inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F5C4D]/40`}
          >
            {primaryNextLabel}
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        ))}
    </div>
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-3">
        <div className="space-y-0.5">
          <button
            type="button"
            onClick={onBackToHub}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#475569] hover:text-[#0F5C4D] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F5C4D]/30 rounded"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            All setup wizards
          </button>
          <p className="text-xs text-[#64748B] pt-1">
            {groupLabel} <span aria-hidden="true">·</span> Step {activeStep + 1} of {steps.length}
          </p>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-[#0F172A]">
            {title}
          </h1>
        </div>

        {showTopActions && renderNavActions(true)}
      </div>

      <div className="bg-white border border-[#E4E7EC] rounded-2xl overflow-hidden">
        {/* Horizontal accessible stepper */}
        <nav aria-label={`${title} steps`} className="border-b border-[#E4E7EC] overflow-x-auto overflow-y-hidden">
          <ol className="grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-[#E4E7EC] min-w-[320px]">
            {steps.map((step, idx) => {
              const active = idx === activeStep;
              const isCompleted = Boolean(step.complete) && !active;
              const isSkipped = Boolean(step.skipped) && !active && !isCompleted;
              return (
                <li key={step.id}>
                  <button
                    type="button"
                    aria-current={active ? 'step' : undefined}
                    onClick={() => onSelectStep(idx)}
                    className={`w-full min-h-[68px] px-4 py-3 text-left flex items-center justify-between gap-2 transition-colors cursor-pointer border-b-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#0F5C4D]/30 ${
                      active
                        ? 'bg-[#EAF3F1] border-[#0F5C4D]'
                        : isCompleted
                        ? 'bg-white border-transparent hover:bg-[#F7F8FA]'
                        : 'bg-white border-transparent hover:bg-[#F7F8FA]'
                    }`}
                  >
                    <div className="min-w-0 flex items-center gap-2.5">
                      <span
                        className={`w-6 h-6 rounded-full text-[11px] font-mono tabular-nums font-semibold flex items-center justify-center shrink-0 ${
                          active
                            ? 'bg-[#0F5C4D] text-white'
                            : isCompleted
                            ? 'bg-[#EAF3F1] text-[#0F5C4D] border border-[#0F5C4D]/30'
                            : 'bg-[#F2F4F7] text-[#64748B]'
                        }`}
                      >
                        {isCompleted ? (
                          <Check className="w-3.5 h-3.5" aria-label="Step completed" />
                        ) : (
                          idx + 1
                        )}
                      </span>
                      <div className="min-w-0">
                        <p
                          className={`text-xs truncate ${
                            active
                              ? 'font-semibold text-[#0F172A]'
                              : isCompleted
                              ? 'font-medium text-[#0F172A]'
                              : 'font-medium text-[#64748B]'
                          }`}
                        >
                          {step.label}
                        </p>
                        <p className="text-[11px] text-[#64748B] truncate">
                          {active
                            ? 'Current step'
                            : isCompleted
                            ? 'Done'
                            : isSkipped
                            ? 'Skipped'
                            : 'Not started'}
                        </p>
                      </div>
                    </div>
                  </button>
                </li>
              );
            })}
          </ol>
        </nav>

        {/* Active step content */}
        <div className="p-6 md:p-8 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
            <div className="max-w-2xl space-y-1">
              <h2 className="font-display text-lg md:text-xl font-semibold text-[#0F172A]">
                {current.title}
              </h2>
              <p className="text-sm text-[#475569] leading-relaxed">{current.description}</p>
            </div>
          </div>

          <div className="space-y-5">{children}</div>

          {/* Wizard footer controls */}
          <div className="pt-5 border-t border-[#E4E7EC] flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                disabled={isFirst}
                onClick={() => onSelectStep(Math.max(0, activeStep - 1))}
                className="min-h-[40px] px-4 py-2 text-xs font-medium text-[#334155] bg-white border border-[#D0D5DD] hover:border-[#0F5C4D] rounded-lg inline-flex items-center gap-1.5 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F5C4D]/30"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Back
              </button>
              <span className="text-xs text-[#64748B] font-mono tabular-nums">
                Changes save automatically
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {secondaryAction && (
                <button
                  type="button"
                  onClick={secondaryAction.onClick}
                  className="min-h-[40px] px-4 py-2 text-xs font-medium text-[#475569] bg-white border border-[#D0D5DD] hover:border-[#0F5C4D] hover:text-[#0F5C4D] rounded-lg cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F5C4D]/30"
                >
                  {secondaryAction.label}
                </button>
              )}

              {!hideFooterPrimary &&
                (isLast ? (
                  <button
                    type="button"
                    onClick={onFinish}
                    className="min-h-[40px] px-5 py-2 text-xs font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B4A3E] rounded-lg inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F5C4D]/40"
                  >
                    {finishLabel}
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={handleNext}
                    className="min-h-[40px] px-5 py-2 text-xs font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B4A3E] rounded-lg inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F5C4D]/40"
                  >
                    {primaryNextLabel}
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
