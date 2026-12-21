// @emkit/core 包统一导出入口：暴露 kit 单例与工厂、数据层类型、内置插件、位置常量及全部 catalog 契约。

export {
  createKit,
  defaultKit,
  KIT_VERSION,
  satisfiesRange,
  setBuiltinPluginsProvider,
  Ops,
  Intents,
  PageIds,
  EventNames,
  ActionListIds,
  FlowNames,
  ConnectionState,
  EmCancelError,
  EmKitError,
  errorCodeOf,
  errorMessageOf,
  createEmFlow,
  StepResult,
  pageOk,
  pageBack,
} from './kit'

export type {
  Kit,
  KitInternals,
  SetupOptions,
  ActionTransformer,
  AfterReceiveFn,
  BeforeSendFn,
  Ctx,
  EmAction,
  EmFlow,
  EmFlowSession,
  EmFlowStep,
  EmkitApi,
  EmPlugin,
  EventHandler,
  FlowOutcome,
  IntentHandler,
  KitData,
  MessageWindowListener,
  ConversationListener,
  NavAdapter,
  OpImpl,
  OpInterceptor,
  OpListener,
  PageContext,
  PageDescriptor,
  PageResult,
  ProfileProvider,
  RenderContext,
  RendererFn,
  SlotFn,
  UsersMapListener,
  ActionPlacement,
  ActionStyle,
} from './kit'

export {
  setupDataLayer,
  registerLocalFile,
  getLocalFile,
  parseQuoteFromExt,
  formatMessagePreview,
  type SdkClientLike,
  type SdkConversationLike,
  type SdkMessageLike,
  type SdkEventHandlersLike,
  type DataLayerConfig,
  type DataLayerHandle,
} from './data-layer'

export {
  createBuiltinPlugins,
  createBuiltinLocationPlugin,
  createBuiltinContactPlugin,
  createBuiltinMediaPlugin,
  createBuiltinVoicePlugin,
  createBuiltinDialogPlugin,
  createBuiltinQuotePlugin,
  createBuiltinEditPlugin,
  createBuiltinPinPlugin,
  createBuiltinForwardPlugin,
  createBuiltinReportPlugin,
  headlessBuiltinUi,
  type BuiltinUiBindings,
} from './plugins/builtin'

export { EXAMPLE_LOCATION, LOCATION_COORD_TYPE } from './location'

export {
  CONTACT_INDEX_LETTERS,
  getContactIndexLetter,
  groupContactsByLetter,
  type ContactLetterGroup,
} from './contactIndex'

export * from './generated/catalog'
export type { Op, Intent } from './generated/op'
