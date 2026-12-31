/** Errors thrown by the cube engine. */
export type CubeEngineErrorCode = 'INVALID_MOVE' | 'INVALID_SERIALISATION';

export class CubeEngineError extends Error {
  readonly code: CubeEngineErrorCode;

  constructor(code: CubeEngineErrorCode, message: string) {
    super(message);
    this.name = 'CubeEngineError';
    this.code = code;
  }
}
