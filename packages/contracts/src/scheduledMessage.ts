import * as Schema from "effect/Schema";

import {
  IsoDateTime,
  PlanId,
  ScheduledMessageId,
  ThreadId,
  TrimmedNonEmptyString,
} from "./baseSchemas.ts";
import { ChatAttachment } from "./chatAttachment.ts";
import { OrchestrationMessageContext } from "./composerContext.ts";
import { ModelSelection } from "./modelSelection.ts";
import {
  PromptSuggestionPreference,
  ProviderInteractionMode,
  RuntimeMode,
} from "./providerPolicy.ts";

export const ScheduledMessageDeliveryMode = Schema.Literals(["steer", "queue"]);
export type ScheduledMessageDeliveryMode = typeof ScheduledMessageDeliveryMode.Type;
export const ScheduledMessageStatus = Schema.Literals([
  "pending",
  "dispatched",
  "cancelled",
  "failed",
]);
export type ScheduledMessageStatus = typeof ScheduledMessageStatus.Type;
export const ScheduledMessage = Schema.Struct({
  id: ScheduledMessageId,
  threadId: ThreadId,
  sendAt: IsoDateTime,
  deliveryMode: ScheduledMessageDeliveryMode,
  text: Schema.String,
  attachmentCount: Schema.Number,
  status: ScheduledMessageStatus,
  errorMessage: Schema.NullOr(Schema.String),
  createdAt: IsoDateTime,
  updatedAt: IsoDateTime,
});
export type ScheduledMessage = typeof ScheduledMessage.Type;

export const ThreadScheduledMessagesListInput = Schema.Struct({ threadId: ThreadId });
export type ThreadScheduledMessagesListInput = typeof ThreadScheduledMessagesListInput.Type;
export const ThreadScheduledMessagesListResult = Schema.Struct({
  messages: Schema.Array(ScheduledMessage),
});
export type ThreadScheduledMessagesListResult = typeof ThreadScheduledMessagesListResult.Type;
export const ThreadScheduledMessagesScheduleInput = Schema.Struct({
  threadId: ThreadId,
  sendAt: IsoDateTime,
  deliveryMode: ScheduledMessageDeliveryMode,
  text: Schema.String,
  attachments: Schema.optional(Schema.Array(ChatAttachment)),
  context: Schema.optional(OrchestrationMessageContext),
  modelSelection: Schema.optional(ModelSelection),
  titleSeed: Schema.optional(TrimmedNonEmptyString),
  promptSuggestion: Schema.optional(PromptSuggestionPreference),
  sourcePlanRef: Schema.optional(Schema.Struct({ threadId: ThreadId, planId: PlanId })),
  interactionMode: Schema.optional(ProviderInteractionMode),
  runtimeMode: Schema.optional(RuntimeMode),
  /** Retrying with the same id returns the first request's message instead of a duplicate. */
  clientRequestId: Schema.optional(TrimmedNonEmptyString),
});
export type ThreadScheduledMessagesScheduleInput = typeof ThreadScheduledMessagesScheduleInput.Type;
export const ThreadScheduledMessagesScheduleResult = Schema.Struct({ message: ScheduledMessage });
export type ThreadScheduledMessagesScheduleResult =
  typeof ThreadScheduledMessagesScheduleResult.Type;
export const ThreadScheduledMessagesCancelInput = Schema.Struct({
  threadId: ThreadId,
  scheduledMessageId: ScheduledMessageId,
});
export type ThreadScheduledMessagesCancelInput = typeof ThreadScheduledMessagesCancelInput.Type;
export const ThreadScheduledMessagesCancelResult = Schema.Struct({ cancelled: Schema.Boolean });
export type ThreadScheduledMessagesCancelResult = typeof ThreadScheduledMessagesCancelResult.Type;
export const ThreadScheduledMessagesSendNowInput = Schema.Struct({
  threadId: ThreadId,
  scheduledMessageId: ScheduledMessageId,
});
export type ThreadScheduledMessagesSendNowInput = typeof ThreadScheduledMessagesSendNowInput.Type;
export const ThreadScheduledMessagesSendNowResult = Schema.Struct({ dispatched: Schema.Boolean });
export type ThreadScheduledMessagesSendNowResult = typeof ThreadScheduledMessagesSendNowResult.Type;
