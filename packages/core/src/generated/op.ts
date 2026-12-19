// Op / Intent 类：生成的 catalog.ts 通过 `new Op<I, O>(name)` / `new Intent<P>(name)` 创建常量。
// 名称来自 spec/catalog.json，由 tools/catalog/gen.mjs 生成到 src/generated/catalog.ts。

export class Op<I, O> {
  // Phantom type markers: never assigned at runtime, only used for inference.
  declare readonly _input: I
  declare readonly _output: O
  constructor(public readonly name: string) {}
}

export class Intent<P> {
  declare readonly _payload: P
  constructor(public readonly name: string) {}
}
