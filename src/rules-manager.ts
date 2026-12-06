import {
  casesOf,
  ruleCatalog,
  type RuleCase,
  type RuleInfo,
} from "@textoic/enlint/catalog";
import {
  ignoredCasesIn,
  presetOf,
  resolveConfig,
  severityIn,
  severityInPreset,
  withSeverity,
  type Severity,
  type TextoicConfig,
} from "@textoic/enlint-lsp/config";
import { QuickPickItemKind, window, type QuickPickItem } from "vscode";
import { editUserRules, readSettings } from "./configuration.js";
import { configOf } from "./settings.js";

type RulePick = QuickPickItem & { rule?: RuleInfo };
type SeverityPick = QuickPickItem & { severity: Severity | "cases" | "preset" };
type CasePick = QuickPickItem & { key: string };

const severities: Severity[] = ["off", "hint", "info", "warn", "error"];

const groups = [
  { category: "structure", label: "Sentence structure" },
  { category: "words", label: "Words and phrases" },
] as const;

const currentSeverity = (config: TextoicConfig, rule: RuleInfo): Severity =>
  resolveConfig(config).rules[rule.id]?.severity ?? "off";

const presetSeverityOf = (config: TextoicConfig, rule: RuleInfo) =>
  severityInPreset(presetOf([config]), rule.id);

const levelLabel = (config: TextoicConfig, rule: RuleInfo) =>
  severityIn({ rules: config.rules }, rule.id) == null
    ? `preset (${presetSeverityOf(config, rule)})`
    : currentSeverity(config, rule);

const examplesOf = (rule: RuleInfo) =>
  rule.examples
    .map(({ text, suggestion }) =>
      suggestion == null ? `“${text}”` : `“${text}” → ${suggestion}`,
    )
    .join("   ");

const rulePick =
  (config: TextoicConfig) =>
  (rule: RuleInfo): RulePick => ({
    label: rule.name,
    description: `${rule.id} · ${levelLabel(config, rule)}`,
    detail: `${rule.summary} ${examplesOf(rule)}`,
    rule,
  });

const rulePicks = (config: TextoicConfig): RulePick[] =>
  groups.flatMap(({ category, label }) => [
    { label, kind: QuickPickItemKind.Separator },
    ...ruleCatalog
      .filter((rule) => rule.category === category)
      .map(rulePick(config)),
  ]);

const casesPick = (rule: RuleInfo, config: TextoicConfig): SeverityPick[] =>
  rule.hasCases
    ? [
        {
          label: "Choose ignored cases…",
          description: `${ignoredCasesIn(config, rule.id).length} ignored`,
          severity: "cases",
        },
      ]
    : [];

const severityPicks = (
  rule: RuleInfo,
  config: TextoicConfig,
): SeverityPick[] => {
  const own = severityIn({ rules: config.rules }, rule.id);
  return [
    {
      label: `preset (${presetSeverityOf(config, rule)})`,
      description: own == null ? "current" : "drop your own level",
      severity: "preset",
    },
    ...severities.map((severity) => ({
      label: severity,
      description: own === severity ? "current" : "",
      severity,
    })),
    ...casesPick(rule, config),
  ];
};

const casePick =
  (ignored: string[]) =>
  ({ key, label, suggestions, group }: RuleCase): CasePick => ({
    label,
    description: `→ ${suggestions.join(", ")}`,
    detail: group,
    picked: ignored.includes(key),
    key,
  });

const chooseIgnoredCases = async (rule: RuleInfo) => {
  const settings = readSettings();
  const ignored = ignoredCasesIn({ rules: settings.rules }, rule.id);
  const chosen = await window.showQuickPick(
    casesOf(rule.id).map(casePick(ignored)),
    {
      canPickMany: true,
      matchOnDescription: true,
      title: `${rule.name}: tick the cases to ignore`,
    },
  );
  if (chosen == null) {
    return;
  }

  const severity = currentSeverity(configOf(settings), rule);
  await editUserRules((config) => ({
    rules: {
      ...config.rules,
      [rule.id]: [severity, { ignore: chosen.map(({ key }) => key) }],
    },
  }));
};

const withoutRule = (config: TextoicConfig, id: string): TextoicConfig => ({
  rules: Object.fromEntries(
    Object.entries(config.rules ?? {}).filter(([rule]) => rule !== id),
  ),
});

const applyChoice = async (rule: RuleInfo, choice: SeverityPick) => {
  const { severity } = choice;
  if (severity === "cases") {
    await chooseIgnoredCases(rule);
    return;
  }

  await editUserRules((config) =>
    severity === "preset"
      ? withoutRule(config, rule.id)
      : withSeverity(config, rule.id, severity),
  );
};

export const manageRules = async () => {
  const config = configOf(readSettings());
  const picked = await window.showQuickPick(rulePicks(config), {
    title: `Textoic rules · preset: ${presetOf([config])}`,
    matchOnDetail: true,
    placeHolder: "Pick a rule to change its severity or its ignored cases",
  });
  if (picked?.rule == null) {
    return;
  }

  const choice = await window.showQuickPick(
    severityPicks(picked.rule, config),
    { title: `${picked.rule.name}: ${picked.rule.description}` },
  );
  if (choice != null) {
    await applyChoice(picked.rule, choice);
  }
};
