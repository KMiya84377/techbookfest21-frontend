import { CheckIcon } from "lucide-react";
import { useId, useState } from "react";
import { Toggle } from "@base-ui/react/toggle";
import { Button } from "../ui/button";
import { Field, FieldDescription, FieldError, FieldLabel, FieldLegend, FieldSet } from "../ui/field";
import { Input } from "../ui/input";
import { ToggleGroup } from "../ui/toggle-group";
import {
  DEFAULT_LEARNING_REVIEW_EVERY,
  LEARNING_TOPICS,
  MAX_LEARNING_REVIEW_EVERY,
  MIN_LEARNING_REVIEW_EVERY,
  type UserSettings,
} from "../../lib/userSettings/model";

// 説明つきの選択肢から 1 つを選ぶ欄(難易度、回答の詳しさ)
export function ChoiceFieldset<T extends string>({
  legend,
  options,
  value,
  disabled,
  onChange,
}: {
  legend: string;
  options: readonly { id: T; label: string; description: string }[];
  value: T;
  disabled: boolean;
  onChange: (value: T) => void;
}) {
  const legendId = useId();

  return (
    <FieldSet disabled={disabled} data-disabled={disabled}>
      <FieldLegend id={legendId}>{legend}</FieldLegend>
      <ToggleGroup
        aria-labelledby={legendId}
        className="mt-3 grid grid-cols-3 items-stretch gap-2 max-[420px]:grid-cols-1"
        disabled={disabled}
        value={[value]}
        onValueChange={([nextValue]) => {
          // 選択済みの項目を押しても、未選択にはしない。
          const next = options.find((option) => option.id === nextValue);
          if (next) onChange(next.id);
        }}
      >
        {options.map((option) => (
          <Toggle
            key={option.id}
            value={option.id}
            render={<Button type="button" variant="settingChoice" size="custom" />}
          >
            <span className="font-semibold">{option.label}</span>
            <span className="text-xs font-normal text-quest-card-muted">
              {option.description}
            </span>
          </Toggle>
        ))}
      </ToggleGroup>
    </FieldSet>
  );
}

export function LearningTopicsFieldset({
  topics,
  disabled,
  onToggle,
}: {
  topics: UserSettings["learningTopics"];
  disabled: boolean;
  onToggle: (topicId: UserSettings["learningTopics"][number]) => void;
}) {
  return (
    <FieldSet disabled={disabled} data-disabled={disabled}>
      <FieldLegend>学びたい分野</FieldLegend>
      <FieldDescription className="mt-1">
        何も選ばない場合は、AWS全般を対象にします。
      </FieldDescription>
      <div className="mt-3 flex flex-wrap gap-2">
        {LEARNING_TOPICS.map((topic) => {
          const selected = topics.includes(topic.id);
          return (
            <Button
              key={topic.id}
              type="button"
              variant="settingTopic"
              size="sm"
              aria-pressed={selected}
              onClick={() => onToggle(topic.id)}
            >
              {selected && (
                <CheckIcon data-icon="inline-start" aria-hidden="true" />
              )}
              {topic.label}
            </Button>
          );
        })}
      </div>
    </FieldSet>
  );
}

export function LearningReviewIntervalFieldset({
  value,
  disabled,
  onChange,
}: {
  value: number;
  disabled: boolean;
  onChange: (value: number) => void;
}) {
  const [showValidation, setShowValidation] = useState(false);
  const invalid = showValidation && !disabled && (
    !Number.isInteger(value) ||
    value < MIN_LEARNING_REVIEW_EVERY ||
    value > MAX_LEARNING_REVIEW_EVERY
  );

  return (
    <Field data-disabled={disabled} data-invalid={invalid || undefined}>
      <FieldLabel htmlFor="learning-review-every">
        図解を提案する学習件数
      </FieldLabel>
      <div className="mt-3 flex items-center gap-2">
        <Input
          id="learning-review-every"
          name="learningReviewEvery"
          type="number"
          min={MIN_LEARNING_REVIEW_EVERY}
          max={MAX_LEARNING_REVIEW_EVERY}
          step={1}
          required
          disabled={disabled}
          aria-invalid={invalid || undefined}
          aria-describedby={invalid ? "learning-review-help learning-review-error" : "learning-review-help"}
          value={Number.isFinite(value) ? value : ""}
          onBlur={() => setShowValidation(true)}
          onInvalid={() => setShowValidation(true)}
          onChange={(event) => {
            onChange(event.currentTarget.valueAsNumber);
          }}
          className="w-24"
        />
        <span className="text-sm">件ごと</span>
      </div>
      <FieldDescription
        id="learning-review-help"
        className="mt-2"
      >
        学習したニュースのつながりを分析して図解を提案します。
        {MIN_LEARNING_REVIEW_EVERY}〜{MAX_LEARNING_REVIEW_EVERY}
        件で設定できます（初期値：{DEFAULT_LEARNING_REVIEW_EVERY}件）。
        少なくすると分析の頻度が上がります。
      </FieldDescription>
      {invalid && (
        <FieldError id="learning-review-error" className="mt-2">
          {MIN_LEARNING_REVIEW_EVERY}〜{MAX_LEARNING_REVIEW_EVERY}件の整数を入力してください。
        </FieldError>
      )}
    </Field>
  );
}
