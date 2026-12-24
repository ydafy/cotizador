/**
 * The panel's save of a mix design, new or edited
 * (odd/tasks/admin-mix-designs.md, S5 and S6). It reads around the save: before
 * an edit, to see whether it changed somewhere else, and after a save with no
 * answer, because it may have reached the server.
 */
import type { AppSupabaseClient } from '@cotizador/auth/types';
import type {
  MixDesignErrorKey,
  MixDesignFailureReport,
} from '@cotizador/costs/mix-design-error';
import type { MixDesignInput } from '@cotizador/costs/mix-design-form';
import type {
  MixDesign,
  MixDesignLine,
} from '@cotizador/costs/mix-design-rows';
import {
  sameMixDesign,
  sentMixDesign,
  type MixDesignVersion,
} from '@cotizador/costs/mix-design-version';
import {
  loadMixDesign,
  loadMixDesigns,
  saveMixDesign,
} from '@cotizador/costs/mix-designs-api';
import { unansweredMixDesignSave } from '@cotizador/costs/unanswered-save';

import {
  mayHaveSaved,
  settleSave,
  type SaveResult,
} from '@/shared/materials/save-materials';

/** `unconfirmed`: neither the save nor the read after it had an answer. */
export type MixSaveError = MixDesignErrorKey | 'unconfirmed';

export type MixSaveResult =
  | SaveResult<MixDesignVersion, MixSaveError>
  /** Nothing was sent: the read before the save failed. */
  | { ok: false; error: MixSaveError; sent: false }
  /** Nothing was sent: somebody saved `stored` since the form opened. */
  | { ok: false; error: 'changed'; stored: MixDesignVersion };

export interface MixSaveTarget {
  /**
   * The version that an edit replaces: the one the form opened with, or the
   * one the owner chose to replace. Null for a new mix design.
   */
  base: MixDesignVersion | null;
  /** What earlier saves of the same form sent and had no answer (unansweredAfter). */
  unanswered: readonly MixDesignInput[];
}

interface Context {
  client: AppSupabaseClient;
  companyId: string;
  report: (report: MixDesignFailureReport | undefined) => void;
}

/** The mix design with that id, or every one without an id. Null when the read fails. */
const readBack = async (
  { client, companyId, report }: Context,
  mixDesignId: string | null,
): Promise<{ mixes: MixDesign[]; lines: MixDesignLine[] } | null> => {
  if (mixDesignId === null) {
    const read = await loadMixDesigns(client, companyId);
    if (read.ok) {
      return read;
    }
    report(read.report);
    return null;
  }
  const read = await loadMixDesign(client, companyId, mixDesignId);
  if (read.ok) {
    return { mixes: [read.mix], lines: read.lines };
  }
  report(read.report);
  return null;
};

/** Sends it over `mix`, or as a new one. */
const send = async (
  context: Context,
  mix: MixDesign | null,
  input: MixDesignInput,
  mayBeOwn = false,
): Promise<SaveResult<MixDesignVersion, MixSaveError>> => {
  const id = mix?.id ?? null;
  const saved = await saveMixDesign(
    context.client,
    context.companyId,
    id,
    input,
  );
  if (saved.ok) {
    return {
      ok: true,
      row: sentMixDesign(
        { id: saved.id, archivedAt: mix?.archivedAt ?? null },
        input,
      ),
    };
  }
  context.report(saved.report);
  return settleSave(saved.error, {
    duplicate: 'duplicateName',
    mayBeOwn,
    readBack: async () =>
      unansweredMixDesignSave(input, id, await readBack(context, id)),
  });
};

/**
 * A new one. After a save with no answer it looks first for the one that may
 * have arrived: that one is edited, so a retry with another name or another
 * quantity never makes a second one, nor is it refused by its own name.
 */
const create = async (
  context: Context,
  unanswered: readonly MixDesignInput[],
  input: MixDesignInput,
): Promise<MixSaveResult> => {
  if (unanswered.length > 0) {
    const stored = await readBack(context, null);
    if (!stored) {
      return { ok: false, error: 'unconfirmed', sent: false };
    }
    for (const sent of unanswered) {
      const found = unansweredMixDesignSave(sent, null, stored);
      if (found.kind === 'saved') {
        return replace(context, found.row, input);
      }
    }
  }
  return send(context, null, input, unanswered.length > 0);
};

/** Over the version just read, unless it already says the same. */
const replace = async (
  context: Context,
  stored: MixDesignVersion,
  input: MixDesignInput,
): Promise<MixSaveResult> =>
  sameMixDesign(stored, sentMixDesign(stored.mix, input))
    ? { ok: true, row: stored }
    : send(context, stored.mix, input);

/** Whether a failed read says nothing about the mix design it asked for. */
const saysNothing = (error: MixDesignErrorKey): boolean =>
  error === 'network' || error === 'timeout' || error === 'unknown';

/**
 * An edit, over `base` or over what this same form sent before with no
 * answer. A change that somebody else makes in the moment between this read
 * and the save is still lost: closing that window needs a version check in
 * save_mix_design, which L1 leaves out.
 */
const edit = async (
  context: Context,
  base: MixDesignVersion,
  unanswered: readonly MixDesignInput[],
  input: MixDesignInput,
): Promise<MixSaveResult> => {
  const read = await loadMixDesign(
    context.client,
    context.companyId,
    base.mix.id,
  );
  if (!read.ok) {
    context.report(read.report);
    // This one was not sent, but an earlier one may be stored.
    const error =
      unanswered.length > 0 && saysNothing(read.error)
        ? 'unconfirmed'
        : read.error;
    return { ok: false, error, sent: false };
  }
  const stored: MixDesignVersion = { mix: read.mix, lines: read.lines };
  const known = [
    base,
    ...unanswered.map((sent) => sentMixDesign(base.mix, sent)),
    // Somebody already made this same change.
    sentMixDesign(stored.mix, input),
  ];
  return known.some((version) => sameMixDesign(stored, version))
    ? replace(context, stored, input)
    : { ok: false, error: 'changed', stored };
};

export const saveMix = (
  context: Context,
  { base, unanswered }: MixSaveTarget,
  input: MixDesignInput,
): Promise<MixSaveResult> =>
  base
    ? edit(context, base, unanswered, input)
    : create(context, unanswered, input);

/**
 * `unanswered` after one more save of the form. A version that was never sent is
 * not one of them: when the database has it, somebody else stored it.
 */
export const unansweredAfter = (
  unanswered: readonly MixDesignInput[],
  input: MixDesignInput,
  result: MixSaveResult,
): readonly MixDesignInput[] =>
  !result.ok && !('sent' in result) && mayHaveSaved(result.error)
    ? [input, ...unanswered]
    : unanswered;
