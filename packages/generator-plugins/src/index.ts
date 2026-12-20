import type { GeneratorContext, GeneratorFile } from '@codeforge/generator-core';

export interface GeneratorPlugin {
  name: string;
  version: string;
  generate(context: GeneratorContext): Promise<GeneratorFile[]>;
}

export const BUILTIN_PLUGINS: readonly GeneratorPlugin[] = [];
