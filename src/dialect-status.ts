import { dialectNames } from "@textoic/enlint";
import type { LintStats } from "@textoic/enlint-lsp/protocol";
import {
  StatusBarAlignment,
  window,
  type Disposable,
  type StatusBarItem,
} from "vscode";

const nameOf = (locale: string) =>
  dialectNames[locale as keyof typeof dialectNames] ?? locale;

export const dialectText = ({ locale, localeDetected }: LintStats) =>
  locale == null
    ? undefined
    : `${nameOf(locale)}${localeDetected ? " (detected)" : ""}`;

const show = (item: StatusBarItem, stats: LintStats) => {
  const text = dialectText(stats);
  if (text == null) {
    item.hide();
    return;
  }

  item.text = `$(globe) ${text}`;
  item.tooltip = stats.localeDetected
    ? "Textoic picked this dialect for Mixed dialects: it gives the fewest issues. Set textoic.locale to choose one."
    : "The dialect Textoic's Mixed dialects rule enforces (textoic.locale).";
  item.show();
};

export const createDialectStatus = (): {
  update: (stats: LintStats) => void;
  disposable: Disposable;
} => {
  const item = window.createStatusBarItem(StatusBarAlignment.Right, 100);
  item.command = {
    title: "Choose the dialect",
    command: "workbench.action.openSettings",
    arguments: ["textoic.locale"],
  };
  return { update: (stats) => show(item, stats), disposable: item };
};
