export interface GeneratorFile {
  path: string;
  content: string;
}

export interface GeneratorContext {
  projectId: string;
  variables: Record<string, unknown>;
}
